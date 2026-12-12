// Jardim 3D (Three.js r147): a casa montada a partir dos ambientes (JD.casa), com pisos de verdade, paredes com espessura,
// portas, janelas, móveis (JD.moveis), plantas por espécie (JD.plantas3d) e luz do sol pela posição real.
// Modos: "ver" (girar e tocar), "plantas" (arrastar plantas) e "comodos" (arrastar cômodos, com ímã nas paredes).
// Paredes de fachada viradas para a câmera abaixam sozinhas para não tapar a vista; divisórias ficam a meia altura.
JD.jardim3d = {
  modo: "ver",
  hora: null, // hora do sol simulada (null = agora)
  ALTURA_DIVISORIA: 1.1,

  // cb: { aoTocar(planta), aoMover(planta, pos, ambiente), aoMoverComodos([ambiente com .casa]), aoTocarComodo(ambiente) }
  // opts: { local: {lat, lon}, manterCamera }
  montar(container, ambientes, plantas, cb = {}, opts = {}) {
    if (!window.THREE) { container.innerHTML = '<p class="vazio">Sem internet para carregar o 3D.</p>'; return; }
    if (typeof cb === "function") cb = { aoTocar: arguments[3], aoMover: arguments[4] }; // assinatura antiga
    this.destruir();
    this._args = [container, ambientes, plantas, cb, opts];
    const W = container.clientWidth, H = container.clientHeight;

    // Um único renderer para o app todo (o iPhone limita os contextos WebGL)
    const renderer = this._renderer || (this._renderer = new THREE.WebGLRenderer({ antialias: true }));
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(W, H);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = ""; container.style.position = "relative";
    container.appendChild(renderer.domElement);
    const camada = document.createElement("div"); camada.className = "rot3d-camada"; container.appendChild(camada);

    const cena = new THREE.Scene();
    cena.background = new THREE.Color(0x0d1813);
    const cam = new THREE.PerspectiveCamera(40, W / H, 0.1, 300);
    const ctrl = new THREE.OrbitControls(cam, renderer.domElement);
    ctrl.enableDamping = true; ctrl.dampingFactor = 0.12; ctrl.maxPolarAngle = 1.42; ctrl.minDistance = 1.2;
    ctrl.rotateSpeed = 0.7;
    this._cena = cena; this._cam = cam; this._ctrl = ctrl;

    // ---------- Casa ----------
    const lista = ambientes.length ? ambientes : [{ id: "_", nome: "Meu jardim", tipo: "quintal", largura: 4, profundidade: 3, interno: false }];
    const casa = JD.casa.montar(lista, { norte: opts.norte });
    this._casa = casa;
    const cx = (casa.caixa.x0 + casa.caixa.x1) / 2, cz = (casa.caixa.z0 + casa.caixa.z1) / 2;
    const diag = Math.hypot(casa.caixa.x1 - casa.caixa.x0, casa.caixa.z1 - casa.caixa.z0);

    // Terreno em volta, com névoa para sumir no fundo
    const Rt = Math.max(30, diag * 4);
    const chao = JD.tex.piso("gramaFora");
    const terreno = new THREE.Mesh(new THREE.CircleGeometry(Rt, 48), new THREE.MeshStandardMaterial({ map: JD.tex.repetida(chao.tex, (Rt * 2) / chao.metros, (Rt * 2) / chao.metros), roughness: 1 }));
    terreno.rotation.x = -Math.PI / 2; terreno.position.set(cx, -0.13, cz); terreno.receiveShadow = true; cena.add(terreno);
    cena.fog = new THREE.Fog(0x0d1813, diag * 2.2 + 14, Rt * 1.05);

    // Luz: céu + sol direcional com sombra suave
    const ceu = new THREE.HemisphereLight(0xe8f1ff, 0x4a3f2c, 0.55); cena.add(ceu);
    const sol = new THREE.DirectionalLight(0xfff0d6, 1.7);
    sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048);
    const sc = sol.shadow.camera, meia = diag / 2 + 2.5;
    sc.left = -meia; sc.right = meia; sc.top = meia; sc.bottom = -meia; sc.near = 0.5; sc.far = diag * 3 + 40;
    sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    sol.target.position.set(cx, 0, cz); cena.add(sol, sol.target);
    this._sol = sol; this._ceu = ceu; this._centro = new THREE.Vector3(cx, 0, cz); this._diag = diag; this._local = opts.local;
    this.posicionarSol();

    const pisos = [], objetosPlanta = [], paredes = [], aneis = [];
    const grupoParedes = new THREE.Group(); cena.add(grupoParedes);
    this._grupoParedes = grupoParedes;

    for (const c of casa.comodos) {
      const g = new THREE.Group(); g.position.set(c.x, 0, c.z); cena.add(g);
      c.grupo = g; c.ocupado = [];
      const piso = this.piso(c); piso.userData.manter = true; g.add(piso); pisos.push(piso);
      g.add(this.base(c));
    }
    for (const s of casa.paredes) { const w = this.parede(s); this.fundir(w.g); grupoParedes.add(w.g); paredes.push(w); }
    for (const p of casa.portas) if (p.tipo === "porta") grupoParedes.add(this.arcoPorta(p));
    for (const c of casa.comodos) { this.mobiliar(c, casa); this.fundir(c.grupo); }
    this._paredes = paredes;

    // ---------- Plantas ----------
    // planta sem ambiente (ou de ambiente apagado) fica no cômodo principal
    const principal = casa.comodos.find((c) => c.a.tipo === "sala") || casa.comodos.find((c) => !c.ext) || casa.comodos[0];
    const comodoDa = (p) => casa.comodos.find((x) => x.a.id === p.ambienteId) || principal;
    for (const p of plantas) {
      const c = comodoDa(p);
      const obj = JD.plantas3d.criar(p, JD.app.especieDa(p));
      const pos = p.pos ? { x: Math.max(-c.L / 2 + 0.15, Math.min(c.L / 2 - 0.15, +p.pos.x || 0)), z: Math.max(-c.P / 2 + 0.15, Math.min(c.P / 2 - 0.15, +p.pos.z || 0)) } : this.lugarLivre(c, p, casa);
      obj.position.set(pos.x, 0.005, pos.z);
      obj.userData.planta = p;
      c.ocupado.push({ x0: pos.x - 0.25, x1: pos.x + 0.25, z0: pos.z - 0.25, z1: pos.z + 0.25, planta: true });
      if (p._calc && p._calc.proxima <= JD.util.hoje()) {
        const rr = obj.userData.raio * 1.35 + 0.06;
        const anel = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.016, 8, 40), new THREE.MeshBasicMaterial({ color: 0x3aa8ff, transparent: true, opacity: 0.9, toneMapped: false }));
        anel.rotation.x = Math.PI / 2; anel.position.y = 0.02; obj.add(anel); aneis.push(anel);
      }
      c.grupo.add(obj); objetosPlanta.push(obj);
    }

    // ---------- Rótulos (HTML por cima do canvas: sempre nítidos) ----------
    const rotulos = casa.comodos.map((c) => {
      const el = document.createElement("div"); el.className = "rot3d";
      const n = plantas.filter((p) => comodoDa(p) === c).length;
      el.innerHTML = `<b>${JD.util.esc(c.a.nome || "Ambiente")}</b><span>${(c.L * c.P).toFixed(c.L * c.P < 10 ? 1 : 0).replace(".", ",")} m²${n ? ` · ${n} 🪴` : ""}</span>`;
      camada.appendChild(el); return { el, c };
    });
    const bussola = document.createElement("div"); bussola.className = "bussola3d"; bussola.innerHTML = "<i></i><b>N</b>"; camada.appendChild(bussola);

    // ---------- Câmera ----------
    if (opts.manterCamera && this._ultimaCam) { cam.position.copy(this._ultimaCam.pos); ctrl.target.copy(this._ultimaCam.alvo); }
    else this.enquadrar(cam, ctrl, casa.caixa, W / H);
    ctrl.maxDistance = Math.max(12, diag * 3);
    ctrl.update();

    // ---------- Toque e arraste ----------
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), planoChao = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let arrastando = null, comodo = null, moveu = false, toques = 0;
    const alvo = (ev) => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, cam);
    };
    const achaPlanta = () => {
      const hit = ray.intersectObjects(objetosPlanta, true)[0];
      let o = hit && hit.object; while (o && !o.userData.planta) o = o.parent; return o;
    };
    const achaComodo = () => { const hit = ray.intersectObjects(pisos)[0]; return hit && casa.comodos.find((c) => c.grupo === hit.object.parent); };
    const pontoChao = () => { const v = new THREE.Vector3(); return ray.ray.intersectPlane(planoChao, v) ? v : null; };
    const el = renderer.domElement;
    const onDown = (ev) => {
      toques++;
      if (toques > 1) { // segundo dedo: cancela arraste e deixa o gesto de aproximar
        if (arrastando || comodo) { arrastando = null; comodo = null; ctrl.enabled = true; grupoParedes.visible = true; }
        this._down = null; return;
      }
      alvo(ev); moveu = false;
      const o = achaPlanta();
      if (o && this.modo === "plantas") { arrastando = o; ctrl.enabled = false; }
      else if (this.modo === "comodos") {
        const c = achaComodo(), pt = pontoChao();
        if (c && pt) { comodo = { c, dx: c.x - pt.x, dz: c.z - pt.z }; ctrl.enabled = false; }
      }
      this._down = { x: ev.clientX, y: ev.clientY, o, c: this.modo === "comodos" ? achaComodo() : null };
    };
    const onMove = (ev) => {
      if (!arrastando && !comodo) return;
      if (this._down && Math.hypot(ev.clientX - this._down.x, ev.clientY - this._down.y) < 6 && !moveu) return;
      alvo(ev); moveu = true; this._sujo = true;
      if (arrastando) {
        const hit = ray.intersectObjects(pisos)[0];
        if (hit) {
          const grupo = hit.object.parent;
          if (grupo !== arrastando.parent) grupo.add(arrastando);
          const local = grupo.worldToLocal(hit.point.clone());
          arrastando.position.set(local.x, 0.005, local.z);
        }
      } else if (comodo) {
        const pt = pontoChao(); if (!pt) return;
        grupoParedes.visible = false;
        const outros = casa.comodos.filter((c) => c !== comodo.c);
        const pos = JD.casa.encaixar(comodo.c, pt.x + comodo.dx, pt.z + comodo.dz, outros);
        comodo.c.x = pos.x; comodo.c.z = pos.z; comodo.c.grupo.position.set(pos.x, 0, pos.z);
      }
    };
    const onUp = (ev) => {
      toques = Math.max(0, toques - 1);
      if (arrastando) {
        const c = casa.comodos.find((x) => x.grupo === arrastando.parent);
        if (moveu && cb.aoMover) cb.aoMover(arrastando.userData.planta, { x: +arrastando.position.x.toFixed(2), z: +arrastando.position.z.toFixed(2) }, c && c.a);
        arrastando = null; ctrl.enabled = true; return;
      }
      if (comodo) {
        const fim = comodo; comodo = null; ctrl.enabled = true;
        if (moveu) {
          // fixa todos os cômodos onde estão (assim os outros não pulam de lugar) e remonta paredes e portas
          for (const c of casa.comodos) c.a.casa = { x: c.x, z: c.z };
          if (cb.aoMoverComodos) cb.aoMoverComodos(casa.comodos.filter((c) => c.a.id !== "_").map((c) => c.a));
          this.remontar();
          return;
        }
        grupoParedes.visible = true;
      }
      const d = this._down;
      if (d && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 8) {
        if (d.o && cb.aoTocar) cb.aoTocar(d.o.userData.planta);
        else if (d.c && cb.aoTocarComodo && d.c.a.id !== "_") cb.aoTocarComodo(d.c.a);
      }
    };
    const onCancel = () => { toques = 0; if (arrastando || comodo) { arrastando = null; comodo = null; ctrl.enabled = true; this.remontar(); } };
    el.addEventListener("pointerdown", onDown); el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp); el.addEventListener("pointercancel", onCancel);
    this._tirar = () => { el.removeEventListener("pointerdown", onDown); el.removeEventListener("pointermove", onMove); el.removeEventListener("pointerup", onUp); el.removeEventListener("pointercancel", onCancel); };
    ctrl.addEventListener("change", () => { this._sujo = true; });

    // ---------- Laço de desenho (só redesenha quando algo muda) ----------
    const v = new THREE.Vector3(), camXZ = new THREE.Vector2();
    const loop = (t) => {
      this._raf = requestAnimationFrame(loop);
      ctrl.update();
      // paredes: fachada virada para a câmera abaixa; as outras sobem; divisórias a meia altura
      camXZ.set(cam.position.x, cam.position.z);
      let animando = false;
      for (const w of paredes) {
        let alvoY = 1;
        if (w.tipo === "interna") alvoY = this.ALTURA_DIVISORIA / JD.casa.PE_DIREITO;
        else if (w.tipo === "externa") {
          const dx = camXZ.x - w.meio.x, dz = camXZ.y - w.meio.y;
          alvoY = (dx * w.n[0] + dz * w.n[1]) / Math.hypot(dx, dz) > 0.2 ? 0.1 : 1;
        }
        if (Math.abs(w.g.scale.y - alvoY) > 0.004) { w.g.scale.y += (alvoY - w.g.scale.y) * 0.22; animando = true; }
      }
      if (aneis.length) { const k = 0.5 + 0.5 * Math.sin(t / 380); for (const a of aneis) { a.material.opacity = 0.45 + 0.5 * k; a.scale.setScalar(1 + 0.08 * k); } animando = true; }
      if (!this._sujo && !animando) return;
      this._sujo = false;
      renderer.render(cena, cam);
      // rótulos e bússola
      const r = el.clientWidth, h = el.clientHeight;
      for (const { el: e, c } of rotulos) {
        // rótulo perto da parede do fundo (visto da câmera), para não tapar as plantas do meio
        const ddx = c.x - cam.position.x, ddz = c.z - cam.position.z, dd = Math.hypot(ddx, ddz) || 1, k = Math.min(c.L, c.P) * 0.32;
        v.set(c.x + (ddx / dd) * k, 0.05, c.z + (ddz / dd) * k).project(cam);
        if (v.z > 1) { e.style.display = "none"; continue; }
        e.style.display = ""; e.style.transform = `translate(-50%,-50%) translate(${((v.x + 1) / 2) * r}px,${((1 - v.y) / 2) * h}px)`;
      }
      const nAng = (casa.norte * Math.PI) / 180, nv = new THREE.Vector3(Math.sin(nAng), 0, -Math.cos(nAng));
      const a0 = this._centro.clone().project(cam), a1 = this._centro.clone().add(nv).project(cam);
      bussola.style.transform = `rotate(${Math.atan2((a1.x - a0.x) * r, (a1.y - a0.y) * h)}rad)`;
    };
    this._sujo = true;
    this._raf = requestAnimationFrame(loop);
    this._onResize = () => { const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; cam.aspect = w / h; cam.updateProjectionMatrix(); renderer.setSize(w, h); this._sujo = true; };
    addEventListener("resize", this._onResize);
  },

  // Remonta a cena com os mesmos dados, sem mexer na câmera
  remontar() {
    if (!this._args) return;
    const [c, a, p, cb, o] = this._args;
    this.montar(c, a, p, cb, { ...o, manterCamera: true });
  },

  // Câmera em 3/4 pelo lado da frente, no ângulo que deixa a casa maior na tela (preenchendo o quadro)
  enquadrar(cam, ctrl, cx, aspecto) {
    const alvo = new THREE.Vector3((cx.x0 + cx.x1) / 2, 0.5, (cx.z0 + cx.z1) / 2);
    const tv = Math.tan((cam.fov * Math.PI) / 360), th = tv * aspecto, up = new THREE.Vector3(0, 1, 0);
    const distancia = (az, el) => {
      const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      const f = dir.clone().negate(), dx = new THREE.Vector3().crossVectors(f, up).normalize(), dy = new THREE.Vector3().crossVectors(dx, f);
      let D = 2;
      for (const x of [cx.x0, cx.x1]) for (const y of [0, 1.2]) for (const z of [cx.z0, cx.z1]) {
        const q = new THREE.Vector3(x, y, z).sub(alvo);
        D = Math.max(D, Math.abs(q.dot(dx)) / th - q.dot(f), Math.abs(q.dot(dy)) / tv - q.dot(f));
      }
      return { D, dir };
    };
    let melhor = null;
    for (const el of [0.95, 1.08, 1.2]) for (let g = -70; g <= 70; g += 5) {
      const az = (g * Math.PI) / 180, r = distancia(az, el);
      // de frente demais fica chapado; de cima demais perde a profundidade
      const nota = r.D * (Math.abs(g) < 15 ? 1.06 : 1) * (1 + (el - 0.95) * 0.25);
      if (!melhor || nota < melhor.nota) melhor = { ...r, nota };
    }
    cam.position.copy(alvo).addScaledVector(melhor.dir, melhor.D * 1.04);
    ctrl.target.copy(alvo);
  },

  // Sol pela posição real (latitude/longitude do perfil) na hora escolhida; a casa gira conforme o norte
  posicionarSol() {
    const sol = this._sol; if (!sol) return;
    const loc = this._local || { lat: -15.8, lon: -47.9 };
    const data = new Date();
    if (this.hora != null) data.setHours(Math.floor(this.hora), Math.round((this.hora % 1) * 60), 0, 0); // hora do relógio do aparelho
    const s = JD.sol.posicao(data, loc.lat, loc.lon);
    const norte = this._casa ? this._casa.norte : 0;
    const dia = s.elevacao > 2;
    const az = ((s.azimute + norte) * Math.PI) / 180, el = (Math.max(dia ? s.elevacao : 55, 4) * Math.PI) / 180;
    const R = this._diag + 12, c = this._centro;
    sol.position.set(c.x + Math.sin(az) * Math.cos(el) * R, Math.sin(el) * R, c.z - Math.cos(az) * Math.cos(el) * R);
    // fim de tarde mais alaranjado; à noite, luz fria e fraca (luar)
    const quente = dia ? Math.max(0, 1 - s.elevacao / 25) : 0;
    sol.color.set(dia ? 0xfff2dc : 0x9fb4ff).lerp(new THREE.Color(0xffb36b), quente * 0.7);
    sol.intensity = dia ? 1.25 + Math.min(0.6, s.elevacao / 60) : 0.35;
    this._ceu.intensity = dia ? 0.55 : 0.32;
    this._ceu.color.set(dia ? 0xe8f1ff : 0x8090c0);
    this.solInfo = { ...s, dia };
    this._sujo = true;
  },

  definirHora(h) { this.hora = h; this.posicionarSol(); },

  // ---------- Peças da casa ----------
  PISO_DO_TIPO: { sala: "madeira", quarto: "madeiraClara", escritorio: "madeiraEscura", cozinha: "porcelanato", banheiro: "ceramica", varanda: "deck", quintal: "grama" },

  piso(c) {
    const tipo = this.PISO_DO_TIPO[c.a.tipo] || (c.ext ? "deck" : "madeira");
    const { tex, metros } = JD.tex.piso(tipo);
    const rough = { porcelanato: 0.35, ceramica: 0.3, grama: 1, deck: 0.85 }[tipo] ?? 0.62;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(c.L, c.P), new THREE.MeshStandardMaterial({ map: JD.tex.repetida(tex, c.L / metros, c.P / metros), roughness: rough }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.002; m.receiveShadow = true; m.userData.ambiente = c.a;
    return m;
  },

  base(c) { // laje/contrapiso aparente na borda
    const quintal = c.a.tipo === "quintal";
    const m = new THREE.Mesh(new THREE.BoxGeometry(c.L + (quintal ? 0 : 0.1), quintal ? 0.1 : 0.14, c.P + (quintal ? 0 : 0.1)),
      new THREE.MeshStandardMaterial({ color: quintal ? 0x4a3a2a : 0xbdb6aa, roughness: 0.95 }));
    m.position.y = quintal ? -0.05 : -0.07; m.receiveShadow = true; return m;
  },

  _matsParede: null,
  matsParede() {
    if (this._matsParede) return this._matsParede;
    const reboco = new THREE.MeshStandardMaterial({ color: 0xece7dc, roughness: 0.92 });
    const fachada = new THREE.MeshStandardMaterial({ color: 0xd9d0c0, roughness: 0.95 });
    const corte = new THREE.MeshStandardMaterial({ color: 0x3c3f3d, roughness: 0.9 });
    const vidro = new THREE.MeshStandardMaterial({ color: 0xbfe3f5, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false });
    const caixilho = new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.45, metalness: 0.5 });
    const branco = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.5 });
    const porta = new THREE.MeshStandardMaterial({ color: 0xb08a62, roughness: 0.6 });
    const pedra = new THREE.MeshStandardMaterial({ color: 0x9d968a, roughness: 0.7 });
    const cerca = new THREE.MeshStandardMaterial({ color: 0x3f6a2f, roughness: 1, map: JD.tex.repetida(JD.tex.piso("grama").tex, 3, 1) });
    return (this._matsParede = { reboco, fachada, corte, vidro, caixilho, branco, porta, pedra, cerca });
  },

  // Um trecho de parede no seu próprio sistema: u ao longo do trecho, y para cima, z atravessando (dentro = zIn)
  parede(s) {
    const M = this.matsParede(), H = JD.casa.PE_DIREITO, t = JD.casa.ESPESSURA;
    const len = s.ate - s.de, g = new THREE.Group();
    if (s.eixo === "z") { g.position.set(s.de, 0, s.em); g.rotation.y = 0; }
    else { g.position.set(s.em, 0, s.de); g.rotation.y = -Math.PI / 2; }
    // lado de dentro do cômodo "dono" no eixo z local
    const zIn = s.eixo === "z" ? -s.n[1] : s.n[0];
    const meio = s.eixo === "z" ? new THREE.Vector2((s.de + s.ate) / 2, s.em) : new THREE.Vector2(s.em, (s.de + s.ate) / 2);
    const caixa = (u0, u1, y0, y1, mats, z = 0, esp = t) => {
      if (u1 - u0 < 0.005 || y1 - y0 < 0.005) return null;
      const o = new THREE.Mesh(new THREE.BoxGeometry(u1 - u0, y1 - y0, esp), mats);
      o.position.set((u0 + u1) / 2, (y0 + y1) / 2, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
    };
    // faces da caixa: +x, -x, topo, base, +z, -z  → topo escuro (corte), fachada do lado de fora
    const fora = s.tipo === "externa" ? M.fachada : M.reboco;
    const mats = zIn > 0 ? [M.reboco, M.reboco, M.corte, M.reboco, M.reboco, fora] : [M.reboco, M.reboco, M.corte, M.reboco, fora, M.reboco];

    if (s.tipo === "guarda") { // guarda-corpo de vidro com corrimão
      caixa(0, len, 0, 0.1, [M.pedra, M.pedra, M.pedra, M.pedra, M.pedra, M.pedra], 0, 0.14);
      const vid = caixa(0.04, len - 0.04, 0.1, 1.0, M.vidro, 0, 0.02); if (vid) vid.castShadow = false;
      caixa(0, len, 1.0, 1.06, M.caixilho, 0, 0.06);
      const n = Math.max(1, Math.round(len / 1.2));
      for (let i = 0; i <= n; i++) { const u = Math.min(len - 0.02, Math.max(0.02, (len * i) / n)); caixa(u - 0.02, u + 0.02, 0.1, 1.0, M.caixilho, 0, 0.04); }
      return { g, tipo: "guarda", n: s.n, meio };
    }
    if (s.tipo === "cerca") { // cerca viva baixa
      caixa(0, len, 0, 0.55, M.cerca, 0, 0.3);
      return { g, tipo: "cerca", n: s.n, meio };
    }

    const abs = [...s.aberturas].sort((a, b) => a.c - b.c);
    let cur = 0;
    const rodape = (u0, u1) => { caixa(u0, u1, 0, 0.07, M.branco, 0, t + 0.016); };
    for (const a of abs) {
      const u0 = Math.max(0, a.c - s.de - a.w / 2), u1 = Math.min(len, a.c - s.de + a.w / 2);
      caixa(cur, u0, 0, H, mats); rodape(cur, u0);
      if (a.tipo === "porta") {
        caixa(u0, u1, 2.1, H, mats);
        for (const u of [u0, u1]) caixa(u - 0.025, u + 0.025, 0, 2.1, M.branco, 0, t + 0.03);
        caixa(u0, u1, 2.08, 2.12, M.branco, 0, t + 0.03);
        caixa(u0, u1, 0, 0.012, M.pedra, 0, t);
        // folha aberta a 90° para dentro do cômodo dono
        const folha = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.05, u1 - u0 - 0.04), M.porta);
        folha.position.set(u0 + 0.03, 1.025, zIn * ((u1 - u0) / 2 + t / 2)); folha.castShadow = true; g.add(folha);
        const mac = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), M.caixilho);
        mac.position.set(u0 + 0.07, 1.0, zIn * (u1 - u0 - 0.05 + t / 2)); g.add(mac);
      } else if (a.tipo === "vidro" || a.tipo === "janela-porta") { // porta de vidro de correr
        const topo = a.tipo === "vidro" ? 2.2 : Math.min(H - 0.1, a.peitoril + a.altura);
        caixa(u0, u1, topo, H, mats);
        caixa(u0, u1, 0, 0.015, M.caixilho, 0, t);
        caixa(u0, u1, topo - 0.05, topo, M.caixilho, 0, t * 0.8);
        for (const u of [u0, u1]) caixa(u - 0.03, u + 0.03, 0, topo, M.caixilho, 0, t * 0.8);
        const meioU = (u0 + u1) / 2;
        const f1 = caixa(u0 + 0.03, meioU + 0.03, 0.015, topo - 0.05, M.vidro, -0.02, 0.012), f2 = caixa(meioU - 0.03, u1 - 0.03, 0.015, topo - 0.05, M.vidro, 0.02, 0.012);
        if (f1) f1.castShadow = false; if (f2) f2.castShadow = false;
        caixa(meioU - 0.03, meioU - 0.005, 0, topo - 0.05, M.caixilho, -0.02, 0.03); caixa(meioU + 0.005, meioU + 0.03, 0, topo - 0.05, M.caixilho, 0.02, 0.03);
      } else { // janela com peitoril de pedra
        const y0 = a.peitoril, y1 = Math.min(H - 0.05, a.peitoril + a.altura);
        caixa(u0, u1, 0, y0, mats); rodape(u0, u1);
        caixa(u0, u1, y1, H, mats);
        caixa(u0 - 0.05, u1 + 0.05, y0 - 0.03, y0, M.pedra, -zIn * 0.04, t + 0.08);
        caixa(u0, u1, y0, y0 + 0.04, M.branco, 0, t * 0.7); caixa(u0, u1, y1 - 0.04, y1, M.branco, 0, t * 0.7);
        for (const u of [u0, u1]) caixa(u - 0.025, u + 0.025, y0, y1, M.branco, 0, t * 0.7);
        const panos = a.w > 1.1 ? 2 : 1;
        for (let i = 1; i < panos; i++) { const u = u0 + ((u1 - u0) * i) / panos; caixa(u - 0.02, u + 0.02, y0, y1, M.branco, 0, t * 0.5); }
        const v = caixa(u0, u1, y0 + 0.04, y1 - 0.04, M.vidro, 0, 0.01); if (v) v.castShadow = false;
      }
      cur = u1;
    }
    caixa(cur, len, 0, H, mats); rodape(cur, len);
    return { g, tipo: s.tipo, n: s.n, meio };
  },

  // Arco no chão mostrando por onde a porta abre (como na planta baixa)
  arcoPorta(p) {
    const r = p.w - 0.04;
    const geo = new THREE.RingGeometry(r - 0.012, r, 20, 1, 0, Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    // porta abre para dentro do cômodo "a" (dono da parede): dobradiça na ponta inicial do vão
    const ra = JD.casa.ret(p.a), u0 = p.centro - p.w / 2;
    if (p.eixo === "z") {
      const dentro = p.em <= ra.z0 + 0.03 ? 1 : -1; // parede no fundo do cômodo a → abre para +z
      m.position.set(u0 + 0.03, 0.006, p.em + dentro * JD.casa.ESPESSURA / 2);
      m.rotation.z = dentro > 0 ? -Math.PI / 2 : 0;
    } else {
      const dentro = p.em <= ra.x0 + 0.03 ? 1 : -1;
      m.position.set(p.em + dentro * JD.casa.ESPESSURA / 2, 0.006, u0 + 0.03);
      m.rotation.z = dentro > 0 ? 0 : Math.PI / 2;
    }
    return m;
  },

  // Móveis do modelo da IA (fotos) ou mobília típica do tipo de cômodo, encostados nas paredes e longe das portas
  mobiliar(c, casa) {
    const objs = c.a.modelo?.objetos?.length ? c.a.modelo.objetos : JD.moveis.padraoDoTipo(c.a.tipo, c.L, c.P);
    if (!objs.length) return;
    const t = JD.casa.ESPESSURA / 2, r = JD.casa.ret(c);
    // vãos de porta em cada lado do cômodo, em coordenada local ao longo do lado
    const vaos = { fundo: [], frente: [], esquerda: [], direita: [] };
    for (const p of casa.portas) {
      if (p.a !== c && p.b !== c) continue;
      const lado = p.eixo === "z" ? (Math.abs(p.em - r.z0) < 0.03 ? "fundo" : Math.abs(p.em - r.z1) < 0.03 ? "frente" : null)
        : (Math.abs(p.em - r.x0) < 0.03 ? "esquerda" : Math.abs(p.em - r.x1) < 0.03 ? "direita" : null);
      if (!lado) continue;
      const centro = p.eixo === "z" ? p.centro - c.x : p.centro - c.z;
      vaos[lado].push([centro - p.w / 2 - (p.tipo === "porta" ? p.w : 0.15), centro + p.w / 2 + 0.15]);
    }
    for (const ob of objs) {
      const tipo = JD.moveis.criar(ob.nome, 1, 1, 1).userData.tipoMovel, pad = JD.moveis.PADRAO[tipo] || [0.8, 0.5, 0.8];
      let w = +ob.larguraM || pad[0], d = +ob.profundidadeM || pad[1];
      const h = +ob.alturaM || pad[2];
      const parede = vaos[ob.parede] ? ob.parede : "centro";
      const lateral = parede === "esquerda" || parede === "direita";
      const compLado = lateral ? c.P : c.L;
      w = Math.min(w, compLado - 0.3); d = Math.min(d, (lateral ? c.L : c.P) * 0.6);
      if (w < 0.25) continue;
      const tt = Math.min(1, Math.max(0, ob.posicao ?? 0.5));
      // posição ao longo do lado (local, do meio do cômodo)
      let s = lateral ? c.P / 2 - tt * c.P : -c.L / 2 + tt * c.L;
      s = Math.min(compLado / 2 - w / 2 - 0.05, Math.max(-compLado / 2 + w / 2 + 0.05, s));
      if (parede !== "centro") {
        const livre = (x) => !vaos[parede].some(([a, b]) => x + w / 2 > a && x - w / 2 < b);
        if (!livre(s)) {
          let achou = null;
          for (let k = 1; k < 40 && achou == null; k++) for (const sg of [1, -1]) {
            const x = s + sg * k * 0.1;
            if (Math.abs(x) <= compLado / 2 - w / 2 - 0.05 && livre(x)) { achou = x; break; }
          }
          if (achou == null) continue;
          s = achou;
        }
      }
      const m = JD.moveis.criar(ob.nome, w, d, h);
      let x = 0, z = 0, ry = 0;
      if (parede === "fundo") { x = s; z = -c.P / 2 + t + d / 2 + 0.02; }
      else if (parede === "frente") { x = s; z = c.P / 2 - t - d / 2 - 0.02; ry = Math.PI; }
      else if (parede === "esquerda") { z = s; x = -c.L / 2 + t + d / 2 + 0.02; ry = Math.PI / 2; }
      else if (parede === "direita") { z = s; x = c.L / 2 - t - d / 2 - 0.02; ry = -Math.PI / 2; }
      else { x = (tt - 0.5) * c.L * 0.3; z = 0; }
      m.position.set(x, 0.003, z); m.rotation.y = ry; c.grupo.add(m);
      if (tipo !== "tapete") {
        const ww = lateral ? d : w, dd = lateral ? w : d;
        c.ocupado.push({ x0: x - ww / 2 - 0.1, x1: x + ww / 2 + 0.1, z0: z - dd / 2 - 0.1, z1: z + dd / 2 + 0.1 });
      }
    }
  },

  // Lugar para planta sem posição salva: perto da janela, fora dos móveis, sempre o mesmo para a mesma planta
  lugarLivre(c, p, casa) {
    let semente = [...String(p.id)].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 3);
    const R = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 4294967296; };
    const r = JD.casa.ret(c), janelas = [];
    for (const s of casa.paredes) for (const a of s.aberturas) {
      if (a.tipo === "porta") continue;
      const px = s.eixo === "z" ? a.c : s.em, pz = s.eixo === "z" ? s.em : a.c;
      if (px >= r.x0 - 0.05 && px <= r.x1 + 0.05 && pz >= r.z0 - 0.05 && pz <= r.z1 + 0.05) janelas.push([px - c.x, pz - c.z]);
    }
    const m = 0.35;
    let melhor = null;
    for (let i = 0; i < 40; i++) {
      const x = -c.L / 2 + m + R() * (c.L - 2 * m), z = -c.P / 2 + m + R() * (c.P - 2 * m);
      if (c.ocupado.some((o) => x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1)) continue;
      const dj = janelas.length ? Math.min(...janelas.map(([jx, jz]) => Math.hypot(jx - x, jz - z))) : Math.min(c.L / 2 - Math.abs(x), c.P / 2 - Math.abs(z)) * 2;
      const nota = dj + R() * 0.5;
      if (!melhor || nota < melhor.nota) melhor = { x, z, nota };
    }
    return melhor ? { x: +melhor.x.toFixed(2), z: +melhor.z.toFixed(2) } : { x: 0, z: 0 };
  },

  // Junta as malhas de um grupo numa malha por material (bem menos chamadas de desenho no iPhone).
  // Mantém de fora o que tem userData.manter e as malhas invisíveis (áreas de toque).
  fundir(raiz) {
    raiz.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(raiz.matrixWorld).invert(), m = new THREE.Matrix4();
    const baldes = new Map(), tirar = [];
    raiz.traverse((o) => {
      if (!o.isMesh || o.userData.manter || o.material.visible === false) return;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
      const nomes = ["position", "normal", "uv", "color"].filter((n) => g.attributes[n]);
      const partes = Array.isArray(o.material)
        ? (o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }]).map((gr) => [o.material[gr.materialIndex], gr.start, gr.count])
        : [[o.material, 0, g.attributes.position.count]];
      for (const [mat, ini, n] of partes) {
        if (!mat) continue;
        const chave = mat.uuid + "|" + nomes.join(",");
        if (!baldes.has(chave)) baldes.set(chave, { mat, nomes, dados: Object.fromEntries(nomes.map((k) => [k, []])), sombra: o.castShadow });
        const b = baldes.get(chave);
        for (const k of nomes) { const a = g.attributes[k], t = a.itemSize; b.dados[k].push(a.array.slice(ini * t, (ini + n) * t)); }
        b.sombra = b.sombra || o.castShadow;
      }
      g.dispose(); tirar.push(o);
    });
    for (const o of tirar) o.parent.remove(o);
    for (const b of baldes.values()) {
      const geo = new THREE.BufferGeometry();
      for (const k of b.nomes) {
        const partes = b.dados[k], tam = partes.reduce((s, p) => s + p.length, 0), arr = new Float32Array(tam);
        let off = 0; for (const p of partes) { arr.set(p, off); off += p.length; }
        geo.setAttribute(k, new THREE.BufferAttribute(arr, { position: 3, normal: 3, uv: 2, color: 3 }[k]));
      }
      geo.computeBoundingSphere();
      const malha = new THREE.Mesh(geo, b.mat);
      malha.castShadow = b.sombra && !(b.mat.transparent && !b.mat.alphaTest);
      malha.receiveShadow = true;
      if (b.mat._depth) malha.customDepthMaterial = b.mat._depth;
      raiz.add(malha);
    }
    return raiz;
  },

  destruir() {
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._tirar) this._tirar();
    if (this._onResize) removeEventListener("resize", this._onResize);
    if (this._cam && this._ctrl) this._ultimaCam = { pos: this._cam.position.clone(), alvo: this._ctrl.target.clone() };
    if (this._ctrl) this._ctrl.dispose();
    if (this._cena) this._cena.traverse((o) => { if (o.geometry && !Object.values(JD.plantas3d._geo).includes(o.geometry)) o.geometry.dispose(); });
    if (this._renderer) this._renderer.domElement.remove();
    this._raf = this._cena = this._ctrl = this._tirar = this._onResize = null;
  },
};
