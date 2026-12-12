// Posição do sol e horas de sol direto por direção (fórmulas da NOAA, precisão de ~1°).
// Usado para transformar "foto tirada em tal lugar, apontando para tal rumo" em horas de sol.
JD.sol = {
  // Azimute (graus a partir do norte verdadeiro, sentido horário) e elevação (graus acima do horizonte)
  posicao(data, lat, lon) {
    const r = Math.PI / 180;
    const jd = data.getTime() / 86400000 + 2440587.5, t = (jd - 2451545) / 36525;
    const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
    const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
    const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
    const c = Math.sin(m * r) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m * r) * (0.019993 - 0.000101 * t) + Math.sin(3 * m * r) * 0.000289;
    const lonSol = l0 + c - 0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * t) * r);
    const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
    const eps = eps0 + 0.00256 * Math.cos((125.04 - 1934.136 * t) * r);
    const dec = Math.asin(Math.sin(eps * r) * Math.sin(lonSol * r));
    const y = Math.tan((eps / 2) * r) ** 2;
    const eqTempo = 4 / r * (y * Math.sin(2 * l0 * r) - 2 * e * Math.sin(m * r) + 4 * e * y * Math.sin(m * r) * Math.cos(2 * l0 * r)
      - 0.5 * y * y * Math.sin(4 * l0 * r) - 1.25 * e * e * Math.sin(2 * m * r)); // minutos
    const minUTC = data.getUTCHours() * 60 + data.getUTCMinutes() + data.getUTCSeconds() / 60;
    let ha = (minUTC + eqTempo + 4 * lon) / 4 - 180; // ângulo horário, graus
    if (ha < -180) ha += 360;
    const la = lat * r, h = ha * r;
    const cosZen = Math.max(-1, Math.min(1, Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(h)));
    const zen = Math.acos(cosZen);
    const az = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) / r + 180;
    return { azimute: (az + 360) % 360, elevacao: 90 - zen / r };
  },

  // Diferença angular entre dois rumos (0 a 180)
  difAngulo: (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; },

  // Horas de sol direto, num dia, vindo do semiplano centrado em "rumo" (±90°).
  // Elevação mínima de 5° para descontar o horizonte. Não considera prédios, muros nem beirais.
  horas(lat, lon, rumo, isoData = JD.util.hoje(), passoMin = 5) {
    const [a, m, d] = isoData.split("-").map(Number);
    // Meia-noite solar local aproximada, em UTC
    const inicio = Date.UTC(a, m - 1, d) - (lon / 15) * 3600000;
    let min = 0, nascer = null, por = null;
    for (let k = 0; k < 1440; k += passoMin) {
      const s = this.posicao(new Date(inicio + k * 60000), lat, lon);
      if (s.elevacao > 0) { if (nascer === null) nascer = k; por = k; }
      if (s.elevacao > 5 && this.difAngulo(s.azimute, rumo) < 90) min += passoMin;
    }
    return { horas: min / 60, horasDeLuz: nascer === null ? 0 : (por - nascer) / 60 };
  },

  // Resumo para a foto: lado fotografado da planta (virado para a câmera) e lado de trás (para onde a câmera aponta)
  exposicao(geo, isoData = JD.util.hoje()) {
    if (!geo || geo.rumo == null || geo.lat == null) return null;
    const ano = +isoData.slice(0, 4), frente = (geo.rumo + 180) % 360;
    const calc = (dir) => ({
      hoje: this.horas(geo.lat, geo.lon, dir, isoData).horas,
      junho: this.horas(geo.lat, geo.lon, dir, `${ano}-06-21`).horas,
      dezembro: this.horas(geo.lat, geo.lon, dir, `${ano}-12-21`).horas,
    });
    return { rumoCamera: Math.round(geo.rumo), faceFotografada: { rumo: Math.round(frente), ...calc(frente) }, ladoOposto: { rumo: Math.round(geo.rumo), ...calc(geo.rumo) } };
  },

  // Nome do rumo em 8 pontos (N, NE, L, SE, S, SO, O, NO) e em 4 pontos (para o campo "janela voltada para")
  // ---------- Distância da planta até a fonte de luz ----------
  // topo = altura do alto da abertura (m), usada para saber até onde o sol direto entra no cômodo
  FONTES: {
    janela: { nome: "Janela", icone: "🪟", de: "da janela", junto: "junto à janela", topo: 2.1 },
    porta: { nome: "Porta de vidro", icone: "🚪", de: "da porta de vidro", junto: "junto à porta", topo: 2.2 },
    varanda: { nome: "Varanda ou vão", icone: "🌇", de: "da borda da varanda", junto: "na borda da varanda", topo: 2.6 },
    artificial: { nome: "Lâmpada ou LED", icone: "💡", de: "da lâmpada", junto: "a 30 cm da lâmpada" },
  },
  NIVEIS: ["sombra", "meia-sombra", "luz indireta", "sol pleno"],
  ALTURA_PLANTA: 0.5, // altura média do miolo da planta (m)
  RUMO4: { N: 0, NE: 45, L: 90, SE: 135, S: 180, SO: 225, O: 270, NO: 315 },

  // Horas de sol direto que alcançam um ponto a "dist" metros da abertura voltada para "rumo".
  // O sol entra até (topo da abertura − altura da planta) ÷ tan(elevação), medido na perpendicular da parede.
  horasNaDistancia(lat, lon, rumo, dist, desnivel, isoData = JD.util.hoje(), passoMin = 5) {
    const [a, m, d] = isoData.split("-").map(Number), r = Math.PI / 180;
    const inicio = Date.UTC(a, m - 1, d) - (lon / 15) * 3600000;
    let min = 0;
    for (let k = 0; k < 1440; k += passoMin) {
      const s = this.posicao(new Date(inicio + k * 60000), lat, lon), dAz = this.difAngulo(s.azimute, rumo);
      if (s.elevacao <= 5 || dAz >= 90) continue;
      const alcance = (desnivel / Math.tan(s.elevacao * r)) * Math.cos(dAz * r);
      if (dist <= alcance) min += passoMin;
    }
    return min / 60;
  },

  // Luz que chega à planta. f = planta.fonteLuz { tipo, distanciaM, lado? }; amb = ambiente; local = { lat, lon }.
  // Devolve null se a distância não foi informada (plantas antigas seguem só com a luz do ambiente).
  _cache: new Map(),
  naPlanta(planta, amb, local, isoData = JD.util.hoje()) {
    const f = planta?.fonteLuz;
    if (!f || f.distanciaM == null || !isFinite(f.distanciaM)) return null;
    const fonte = this.FONTES[f.tipo] || this.FONTES.janela, d = Math.max(0, +f.distanciaM);
    // Rumo da abertura: o que a pessoa marcou na planta, senão a foto da janela do ambiente, senão a orientação do ambiente
    const fotoJanela = (amb?.fotos || []).filter((x) => x.tipo === "janela" && x.geo?.rumo != null).pop()?.geo;
    const rumo = f.tipo === "artificial" ? null : f.lado ? this.RUMO4[f.lado] : fotoJanela ? fotoJanela.rumo : amb?.orientacao ? this.RUMO4[amb.orientacao] : null;
    const geo = fotoJanela || amb?.fotoGeo || planta.fotoGeo || local;
    const chave = [isoData, f.tipo, d, rumo, geo?.lat, geo?.lon, amb?.luz].join("|");
    if (this._cache.has(chave)) return this._cache.get(chave);

    let fator, cap, sol = null;
    if (f.tipo === "artificial") {
      // Lâmpada: cai com o quadrado da distância, a partir de 30 cm. Nunca equivale a sol.
      fator = Math.min(1, (0.3 / Math.max(d, 0.3)) ** 2);
      cap = d <= 0.3 ? 2 : d <= 0.6 ? 1 : 0;
    } else {
      // Luz natural dentro de casa: regra prática, cai rápido com a distância (≈ metade a 0,8 m, ≈ 15% a 2 m)
      fator = 1 / (1 + (d / 0.8) ** 2);
      cap = fator >= 0.6 ? 3 : fator >= 0.3 ? 2 : fator >= 0.12 ? 1 : 0;
      if (rumo != null && geo?.lat != null) {
        const ano = +isoData.slice(0, 4), desnivel = fonte.topo - this.ALTURA_PLANTA;
        const h = (data) => this.horasNaDistancia(geo.lat, geo.lon, rumo, d, desnivel, data);
        sol = { hoje: h(isoData), junho: h(`-06-21`), dezembro: h(`-12-21`), rumo };
      }
    }
    // Não passa da luz do ambiente (se conhecida); sol direto batendo na planta sobe o nível
    const base = amb?.luz ? this.NIVEIS.indexOf(amb.luz) : 3;
    let idx = Math.min(cap, base < 0 ? 3 : base);
    // Com a geometria do sol conhecida, "sol pleno" só se o sol direto alcançar a planta hoje
    if (sol) idx = Math.min(idx, 2);
    if (sol && sol.hoje >= 4) idx = 3; else if (sol && sol.hoje >= 1.5) idx = Math.max(idx, 2); else if (sol && sol.hoje >= 0.5) idx = Math.max(idx, 1);
    const r = { tipo: f.tipo, fonte, distanciaM: d, lado: f.lado || null, rumo, fator, percentual: Math.round(fator * 100), nivel: this.NIVEIS[idx], sol };
    this._cache.set(chave, r);
    return r;
  },

  ponto8: (g) => ["N", "NE", "L", "SE", "S", "SO", "O", "NO"][Math.round((((g % 360) + 360) % 360) / 45) % 8],
  ponto4: (g) => ["N", "L", "S", "O"][Math.round((((g % 360) + 360) % 360) / 90) % 4],
  nomePonto: { N: "Norte", NE: "Nordeste", L: "Leste", SE: "Sudeste", S: "Sul", SO: "Sudoeste", O: "Oeste", NO: "Noroeste" },
};
