// GPS e bússola na hora da foto, para saber de onde e para onde a câmera apontava.
// - Bússola: Android usa "deviceorientationabsolute"; iPhone usa webkitCompassHeading e exige permissão por toque.
// - O rumo guardado é o da câmera traseira, já corrigido para o norte verdadeiro (JD.magnetico).
// - Foto da galeria: tenta ler GPS e direção gravados no EXIF do arquivo (o sensor de agora não vale para foto antiga).
JD.sensores = {
  bussola: null,   // { rumoMag, inclinacao, precisao, t }
  posicao: null,   // { lat, lon, precisaoM, t }
  ligado: false,
  permissao: "?",  // "?" | "ok" | "pedir" | "negada" | "sem-sensor"
  _ouvintes: [],
  _gps: null,

  precisaPermissao: () => typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function",

  // Chamar dentro de um toque (clique), por causa do iPhone
  iniciar() {
    if (!this._gps && navigator.geolocation) {
      this._gps = navigator.geolocation.watchPosition(
        (p) => { this.posicao = { lat: p.coords.latitude, lon: p.coords.longitude, precisaoM: Math.round(p.coords.accuracy), t: Date.now() }; this._avisar(); },
        () => {}, { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 });
    }
    if (this.ligado) return Promise.resolve(this.permissao);
    if (this._pedido) return this._pedido; // várias telas de foto ao mesmo tempo: um pedido só
    if (typeof DeviceOrientationEvent === "undefined") { this.permissao = "sem-sensor"; return Promise.resolve(this.permissao); }
    if (this.precisaPermissao()) {
      let pedido;
      try { pedido = DeviceOrientationEvent.requestPermission(); } catch (e) { pedido = Promise.reject(e); }
      return (this._pedido = pedido.then((r) => {
        if (r === "granted") { this.permissao = "ok"; this._ligar(); } else this.permissao = "negada";
        this._avisar(); return this.permissao;
      }).catch(() => { this.permissao = "pedir"; this._avisar(); return this.permissao; }).finally(() => { this._pedido = null; })); // sem gesto: mostra botão
    }
    this.permissao = "ok"; this._ligar();
    // Se em 2 s nenhum evento com norte de verdade chegar, o aparelho não tem bússola (ex.: computador)
    setTimeout(() => { if (!this.bussola && this.permissao === "ok") { this.permissao = "sem-sensor"; this._avisar(); } }, 2000);
    return Promise.resolve(this.permissao);
  },

  _ligar() {
    if (this.ligado) return;
    this.ligado = true;
    const absoluto = "ondeviceorientationabsolute" in window;
    this._fn = (ev) => {
      let rumoMag = null;
      if (typeof ev.webkitCompassHeading === "number" && ev.webkitCompassHeading >= 0) rumoMag = ev.webkitCompassHeading; // iPhone
      else if ((absoluto || ev.absolute) && ev.alpha != null) rumoMag = this.rumoDaCamera(ev.alpha, ev.beta, ev.gamma);
      if (rumoMag == null) return;
      const r = Math.PI / 180;
      const inclinacao = ev.beta != null ? Math.asin(-Math.cos(ev.beta * r) * Math.cos((ev.gamma || 0) * r)) / r : null;
      this.bussola = { rumoMag, inclinacao, precisao: ev.webkitCompassAccuracy ?? null, t: Date.now() };
      this._avisar();
    };
    window.addEventListener(absoluto ? "deviceorientationabsolute" : "deviceorientation", this._fn);
    this._evento = absoluto ? "deviceorientationabsolute" : "deviceorientation";
  },

  parar() {
    if (this._gps != null) { navigator.geolocation.clearWatch(this._gps); this._gps = null; }
    if (this._fn) window.removeEventListener(this._evento, this._fn);
    this._fn = null; this.ligado = false; this.bussola = null; this._ouvintes = [];
    if (this.permissao === "ok") this.permissao = "?";
  },

  // Rumo da câmera traseira (eixo -z do aparelho) a partir dos ângulos alpha/beta/gamma (fórmula da especificação W3C).
  // Com o celular deitado a câmera aponta para o chão; aí vale o rumo do topo do aparelho.
  rumoDaCamera(alpha, beta, gamma) {
    const r = Math.PI / 180, cX = Math.cos(beta * r), cY = Math.cos(gamma * r), cZ = Math.cos(alpha * r);
    const sX = Math.sin(beta * r), sY = Math.sin(gamma * r), sZ = Math.sin(alpha * r);
    const vx = -cZ * sY - sZ * sX * cY, vy = -sZ * sY + cZ * sX * cY;
    if (Math.hypot(vx, vy) < 0.25) return (360 - alpha) % 360;
    return (Math.atan2(vx, vy) / r + 360) % 360;
  },

  aoMudar(fn) { this._ouvintes.push(fn); },
  _avisar() { for (const f of this._ouvintes) try { f(); } catch {} },

  // Leitura do momento (rumo já corrigido para o norte verdadeiro)
  leitura(local) {
    const agora = Date.now(), b = this.bussola, p = this.posicao && agora - this.posicao.t < 10 * 60000 ? this.posicao : null;
    const base = p || (local ? { lat: local.lat, lon: local.lon, precisaoM: null } : null);
    const geo = { quando: new Date().toISOString(), fonte: p ? "sensores" : base ? "cidade" : "sensores" };
    if (base) Object.assign(geo, { lat: +base.lat.toFixed(6), lon: +base.lon.toFixed(6), precisaoM: base.precisaoM ?? null });
    if (b && agora - b.t < 5000) {
      const dec = base ? JD.magnetico.declinacao(base.lat, base.lon) : 0;
      Object.assign(geo, {
        rumoMag: Math.round(b.rumoMag), declinacao: +dec.toFixed(1), rumo: Math.round((b.rumoMag + dec + 360) % 360),
        inclinacao: b.inclinacao == null ? null : Math.round(b.inclinacao), norteVerdadeiro: !!base,
      });
    }
    return geo.lat != null || geo.rumo != null ? geo : null;
  },

  // Junta tudo na hora em que a foto chega: EXIF do arquivo > leitura no toque > leitura agora
  async daFoto(arquivo, noToque, local) {
    const exif = await this.lerExif(arquivo).catch(() => null);
    const recente = arquivo && Date.now() - (arquivo.lastModified || 0) < 3 * 60000; // tirada agora pela câmera
    let geo = recente ? noToque || this.leitura(local) : null;
    if (exif && (exif.lat != null || exif.rumo != null)) {
      geo = { ...(geo || {}), ...exif, fonte: "exif" };
      if (exif.lat != null && exif.rumoMag != null) { // direção magnética no EXIF: corrige pela declinação
        geo.declinacao = +JD.magnetico.declinacao(exif.lat, exif.lon).toFixed(1);
        geo.rumo = Math.round((exif.rumoMag + geo.declinacao + 360) % 360);
      }
    }
    return geo && (geo.lat != null || geo.rumo != null) ? geo : null;
  },

  // Leitor mínimo de EXIF (JPEG): GPS, direção da imagem e data original
  async lerExif(arquivo) {
    if (!arquivo || !/jpe?g/i.test(arquivo.type || "")) return null;
    const v = new DataView(await arquivo.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return null;
    let o = 2;
    while (o + 4 < v.byteLength) {
      const marca = v.getUint16(o), tam = v.getUint16(o + 2);
      if (marca === 0xffe1 && v.getUint32(o + 4) === 0x45786966) return this._tiff(v, o + 10);
      if ((marca & 0xff00) !== 0xff00) return null;
      o += 2 + tam;
    }
    return null;
  },

  _tiff(v, t) {
    const le = v.getUint16(t) === 0x4949;
    const u16 = (p) => v.getUint16(p, le), u32 = (p) => v.getUint32(p, le);
    const racional = (p) => { const d = u32(p + 4); return d ? u32(p) / d : 0; };
    const ler = (ifd) => {
      const tags = {}, n = u16(ifd);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12, tag = u16(e), tipo = u16(e + 2), qtd = u32(e + 4);
        const dado = (tipo === 5 ? qtd * 8 : tipo === 2 ? qtd : tipo === 3 ? qtd * 2 : qtd * 4) > 4 ? t + u32(e + 8) : e + 8;
        if (tipo === 2) { let s = ""; for (let k = 0; k < qtd - 1; k++) s += String.fromCharCode(v.getUint8(dado + k)); tags[tag] = s; }
        else if (tipo === 5) { tags[tag] = []; for (let k = 0; k < qtd; k++) tags[tag].push(racional(dado + k * 8)); }
        else if (tipo === 3) tags[tag] = u16(dado);
        else if (tipo === 4) tags[tag] = u32(dado);
      }
      return tags;
    };
    const ifd0 = ler(t + u32(t + 4)), out = {};
    if (ifd0[0x8769]) { const ex = ler(t + ifd0[0x8769]); if (ex[0x9003]) out.quando = ex[0x9003].replace(/^(\d+):(\d+):(\d+) /, "$1-$2-$3T"); }
    if (ifd0[0x8825]) {
      const g = ler(t + ifd0[0x8825]), gms = (a) => a && a[0] + a[1] / 60 + a[2] / 3600;
      if (g[2] && g[4]) {
        out.lat = +(gms(g[2]) * (g[1] === "S" ? -1 : 1)).toFixed(6);
        out.lon = +(gms(g[4]) * (g[3] === "W" ? -1 : 1)).toFixed(6);
        if (g[31]) out.precisaoM = Math.round(g[31][0]);
      }
      if (g[17]) { // GPSImgDirection; ref "T" = norte verdadeiro, "M" = magnético
        if (g[16] === "M") out.rumoMag = Math.round(g[17][0]); else { out.rumo = Math.round(g[17][0]); out.norteVerdadeiro = true; }
      }
    }
    return out;
  },
};
