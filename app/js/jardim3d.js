// Jardim 3D (Three.js r147): ambientes como pisos com paredes baixas, janelas e móveis estimados pela IA,
// plantas como vaso + miniatura no formato da espécie.
// Cor da copa = saúde. Toque abre a ficha. No modo "mover", arrastar reposiciona a planta.
JD.jardim3d = {
  montar(container, ambientes, plantas, aoTocar, aoMover) {
    if (!window.THREE) { container.innerHTML = '<p class="vazio">Sem internet para carregar o 3D.</p>'; return; }
    this.destruir();
    const W = container.clientWidth, H = container.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(W, H);
    renderer.shadowMap.enabled = true;
    container.innerHTML = ""; container.appendChild(renderer.domElement);

    const cena = new THREE.Scene();
    cena.background = new THREE.Color(0x0a1410);
    const cam = new THREE.PerspectiveCamera(45, W / H, 0.1, 200);
    const ctrl = new THREE.OrbitControls(cam, renderer.domElement);
    ctrl.enableDamping = true; ctrl.maxPolarAngle = Math.PI / 2.1;

    cena.add(new THREE.HemisphereLight(0xdff5e3, 0x1b2a20, 0.75));
    const sol = new THREE.DirectionalLight(0xfff1c9, 0.9);
    sol.position.set(6, 10, 4); sol.castShadow = true; cena.add(sol);

    // Distribui os ambientes lado a lado
    const objetosPlanta = [], pisos = [];
    let x0 = 0;
    const lista = ambientes.length ? ambientes : [{ id: "_", nome: "Meu jardim", largura: 4, profundidade: 3, interno: false }];
    for (const a of lista) {
      const L = a.largura || 3, P = a.profundidade || 3;
      const g = new THREE.Group(); g.position.set(x0 + L / 2, 0, 0);
      const corPiso = a.interno === false ? 0x3a5a2e : 0x6b5440;
      const piso = new THREE.Mesh(new THREE.BoxGeometry(L, 0.08, P), new THREE.MeshStandardMaterial({ color: corPiso }));
      piso.receiveShadow = true; piso.userData.ambiente = a; g.add(piso); pisos.push(piso);
      const matParede = new THREE.MeshStandardMaterial({ color: 0xcfd8cc, transparent: true, opacity: 0.35 });
      const hP = a.interno === false ? 0.25 : 0.9;
      [[L, hP, 0.05, 0, hP / 2, -P / 2], [0.05, hP, P, -L / 2, hP / 2, 0], [0.05, hP, P, L / 2, hP / 2, 0]].forEach(([w, h, d, x, y, z]) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matParede); m.position.set(x, y, z); g.add(m);
      });
      this.modeloAmbiente(g, a, L, P, hP);
      g.add(this.rotulo(a.nome, 0, 1.3, -P / 2));
      // seta do norte do ambiente
      const giro = { N: 0, L: -Math.PI / 2, S: Math.PI, O: Math.PI / 2 }[a.orientacao] ?? 0;
      const seta = new THREE.ArrowHelper(new THREE.Vector3(Math.sin(giro), 0, -Math.cos(giro)), new THREE.Vector3(L / 2 - 0.3, 0.1, P / 2 - 0.3), 0.5, 0xf2c14e);
      g.add(seta);
      cena.add(g);
      a._grupo = g; a._dim = { L, P, x0 };
      x0 += L + 0.6;
    }

    for (const p of plantas) {
      const a = lista.find((x) => x.id === p.ambienteId) || lista[0];
      const obj = this.planta(p);
      const pos = p.pos || { x: (Math.random() - 0.5) * (a._dim.L - 0.6), z: (Math.random() - 0.5) * (a._dim.P - 0.6) };
      obj.position.set(pos.x, 0.04, pos.z);
      obj.userData.planta = p;
      a._grupo.add(obj); objetosPlanta.push(obj);
    }

    const cx = x0 / 2;
    cam.position.set(cx, Math.max(5, x0 * 0.7), Math.max(6, x0 * 0.8));
    ctrl.target.set(cx, 0, 0);

    // Toque / arraste
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let arrastando = null, moveu = false;
    const alvo = (ev) => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, cam);
    };
    const achaPlanta = () => {
      const hit = ray.intersectObjects(objetosPlanta, true)[0];
      let o = hit && hit.object; while (o && !o.userData.planta) o = o.parent; return o;
    };
    renderer.domElement.addEventListener("pointerdown", (ev) => {
      alvo(ev); moveu = false;
      const o = achaPlanta();
      if (o && this.modoMover) { arrastando = o; ctrl.enabled = false; }
      this._down = { x: ev.clientX, y: ev.clientY, o };
    });
    renderer.domElement.addEventListener("pointermove", (ev) => {
      if (!arrastando) return;
      alvo(ev); moveu = true;
      const hit = ray.intersectObjects(pisos)[0];
      if (hit) {
        const grupo = hit.object.parent;
        if (grupo !== arrastando.parent) grupo.add(arrastando);
        const local = grupo.worldToLocal(hit.point.clone());
        arrastando.position.set(local.x, 0.04, local.z);
      }
    });
    renderer.domElement.addEventListener("pointerup", (ev) => {
      if (arrastando) {
        const amb = arrastando.parent.children.find((c) => c.userData.ambiente)?.userData.ambiente;
        if (moveu) aoMover(arrastando.userData.planta, { x: +arrastando.position.x.toFixed(2), z: +arrastando.position.z.toFixed(2) }, amb);
        arrastando = null; ctrl.enabled = true; return;
      }
      const d = this._down;
      if (d && d.o && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) aoTocar(d.o.userData.planta);
    });

    const loop = () => { this._raf = requestAnimationFrame(loop); ctrl.update(); renderer.render(cena, cam); };
    loop();
    this._renderer = renderer;
    this._onResize = () => { const w = container.clientWidth, h = container.clientHeight; cam.aspect = w / h; cam.updateProjectionMatrix(); renderer.setSize(w, h); };
    addEventListener("resize", this._onResize);
  },

  // Miniatura 3D parecida com a espécie: o formato vem de especie.forma (ver JD.FORMAS)
  planta(p) {
    const g = new THREE.Group();
    const esp = JD.app.especieDa(p);
    const forma = esp.forma || JD.adivinharForma(`${esp.nome} ${esp.cient}`);
    const d = Math.max(0.3, ((p.vaso?.diametroCm || 20) / 100) * 2);
    const corVaso = p.vaso?.material === "barro" ? 0xb5653a : p.vaso?.material === "ceramica" ? 0xe8e2d6 : 0x3b3f3a;
    const canteiro = p.vaso?.material === "canteiro";
    const vaso = new THREE.Mesh(canteiro ? new THREE.CylinderGeometry(d / 2, d / 2, 0.06, 20) : new THREE.CylinderGeometry(d / 2, d / 2.6, d * 0.8, 20),
      new THREE.MeshStandardMaterial({ color: canteiro ? 0x4a3526 : corVaso }));
    const y0 = canteiro ? 0.06 : d * 0.8;
    vaso.position.y = y0 / 2; vaso.castShadow = true; g.add(vaso);
    const terra = new THREE.Mesh(new THREE.CylinderGeometry(d / 2.1, d / 2.1, 0.02, 20), new THREE.MeshStandardMaterial({ color: 0x3a2a1e }));
    terra.position.y = y0; g.add(terra);

    const saude = p.saude ?? 80;
    const cor = new THREE.Color(esp.cor || 0x3f9f5a).lerp(new THREE.Color(JD.util.corSaude(saude)), 0.35);
    const mat = new THREE.MeshStandardMaterial({ color: cor, flatShading: true, side: THREE.DoubleSide });
    const matEsc = new THREE.MeshStandardMaterial({ color: cor.clone().multiplyScalar(0.7), flatShading: true });
    const matFlor = new THREE.MeshStandardMaterial({ color: esp.corFlor ?? 0xf2c14e, flatShading: true });
    const matTronco = new THREE.MeshStandardMaterial({ color: 0x6b4a2f });
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, s) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
      if (s) o.scale.set(...s); o.castShadow = true; g.add(o); return o;
    };
    // Folha: elipsoide achatado preso num pivô, inclinado para fora
    const folha = (ang, incl, comp, larg, alt = y0, m = mat) => {
      const piv = new THREE.Group(); piv.position.y = alt; piv.rotation.y = ang;
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), m);
      f.scale.set(larg, 0.03, comp); f.position.set(0, 0, comp / 2);
      const braco = new THREE.Group(); braco.rotation.x = -incl; braco.add(f); piv.add(braco);
      f.castShadow = true; g.add(piv); return piv;
    };
    // Sorteio com semente no id: a mesma planta sai sempre igual
    let semente = [...String(p.id)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
    const R = (a, b) => { semente = (semente * 1664525 + 1013904223) >>> 0; return a + (semente / 4294967296) * (b - a); };

    switch (forma) {
      case "folhas-largas":
        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * Math.PI * 2 + R(-0.2, 0.2), alt = y0 + R(0.15, 0.55) * d;
          add(new THREE.CylinderGeometry(0.012, 0.016, alt - y0 + 0.05, 5), matEsc, Math.sin(ang) * 0.05, (alt + y0) / 2, Math.cos(ang) * 0.05, 0, 0, 0);
          folha(ang, R(0.2, 0.7), d * R(0.7, 0.95), d * R(0.55, 0.75), alt);
        }
        break;
      case "folhas-espada":
        for (let i = 0; i < 9; i++) {
          const ang = (i / 9) * Math.PI * 2, r = d * R(0.05, 0.2), h = d * R(1.1, 1.8);
          add(new THREE.ConeGeometry(d * 0.09, h, 4), mat, Math.sin(ang) * r, y0 + h / 2, Math.cos(ang) * r, R(-0.15, 0.15), ang, R(-0.15, 0.15), [1, 1, 0.3]);
        }
        break;
      case "pendente":
        add(new THREE.IcosahedronGeometry(d * 0.35, 1), mat, 0, y0 + d * 0.15, 0, 0, 0, 0, [1, 0.6, 1]);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + R(-0.3, 0.3), n = Math.round(R(5, 9));
          for (let k = 0; k < n; k++) {
            const r = d * (0.48 + k * 0.035), y = y0 + d * 0.1 - k * d * 0.16;
            add(new THREE.SphereGeometry(d * 0.09, 6, 4), mat, Math.sin(ang) * r, y, Math.cos(ang) * r, 0, 0, 0, [1, 0.35, 1.2]);
          }
        }
        break;
      case "roseta":
        for (const [n, incl, comp] of [[10, 1.1, 0.7], [7, 0.6, 0.6], [4, 0.25, 0.45]]) {
          for (let i = 0; i < n; i++) {
            const piv = new THREE.Group(); piv.position.y = y0; piv.rotation.y = (i / n) * Math.PI * 2 + incl;
            const c = new THREE.Mesh(new THREE.ConeGeometry(d * 0.09, d * comp, 5), mat);
            c.position.y = (d * comp) / 2; c.scale.z = 0.5;
            const b = new THREE.Group(); b.rotation.x = incl; b.add(c); piv.add(b); c.castShadow = true; g.add(piv);
          }
        }
        break;
      case "arvore":
        add(new THREE.CylinderGeometry(d * 0.05, d * 0.07, d * 1.6, 6), matTronco, 0, y0 + d * 0.8, 0);
        add(new THREE.IcosahedronGeometry(d * 0.6, 1), mat, 0, y0 + d * 1.9, 0, 0, 0, 0, [1, 1.1, 1]);
        for (let i = 0; i < 4; i++) { const a = i * 1.6; add(new THREE.IcosahedronGeometry(d * 0.32, 1), mat, Math.sin(a) * d * 0.4, y0 + d * R(1.5, 2.2), Math.cos(a) * d * 0.4); }
        break;
      case "capim":
        for (let i = 0; i < 18; i++) folha((i / 18) * Math.PI * 2 + R(-0.2, 0.2), R(0.5, 1.3), d * R(0.6, 1.0), d * 0.07, y0);
        break;
      case "cacto":
        add(new THREE.CylinderGeometry(d * 0.2, d * 0.22, d * 1.4, 8), mat, 0, y0 + d * 0.7, 0);
        add(new THREE.SphereGeometry(d * 0.2, 8, 6), mat, 0, y0 + d * 1.4, 0);
        for (const s of [-1, 1]) {
          add(new THREE.CylinderGeometry(d * 0.1, d * 0.1, d * 0.3, 6), mat, s * d * 0.32, y0 + d * 0.7, 0, 0, 0, Math.PI / 2);
          add(new THREE.CylinderGeometry(d * 0.1, d * 0.1, d * 0.45, 6), mat, s * d * 0.45, y0 + d * 0.95, 0);
        }
        break;
      case "florifera":
        for (let i = 0; i < 6; i++) folha((i / 6) * Math.PI * 2, R(0.6, 1.1), d * R(0.5, 0.7), d * 0.3, y0 + 0.02);
        for (let i = 0; i < 3; i++) {
          const a = i * 2.1, h = d * R(0.9, 1.4), x = Math.sin(a) * d * 0.15, z = Math.cos(a) * d * 0.15;
          add(new THREE.CylinderGeometry(0.008, 0.01, h, 4), matEsc, x, y0 + h / 2, z);
          add(new THREE.IcosahedronGeometry(d * 0.11, 0), matFlor, x, y0 + h, z);
        }
        break;
      case "palmeira":
        for (const [dx, dz, h] of [[0, 0, 1.6], [0.12, 0.08, 1.2], [-0.1, 0.1, 1.0]]) {
          add(new THREE.CylinderGeometry(d * 0.03, d * 0.04, d * h, 5), matEsc, dx * d, y0 + (d * h) / 2, dz * d);
          for (let i = 0; i < 6; i++) folha((i / 6) * Math.PI * 2 + h, R(-0.5, -0.1), d * 0.75, d * 0.16, y0 + d * h);
        }
        break;
      case "samambaia":
        for (let i = 0; i < 14; i++) folha((i / 14) * Math.PI * 2 + R(-0.2, 0.2), R(-0.4, 0.3), d * R(0.8, 1.15), d * 0.16, y0 + d * 0.15);
        break;
      default: // arbusto
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2, r = i ? d * 0.25 : 0;
          add(new THREE.IcosahedronGeometry(d * R(0.25, 0.38), 1), mat, Math.sin(a) * r, y0 + d * R(0.35, 0.75), Math.cos(a) * r);
        }
        if (esp.corFlor != null) for (let i = 0; i < 6; i++) add(new THREE.IcosahedronGeometry(d * 0.06, 0), matFlor, R(-0.3, 0.3) * d, y0 + d * R(0.7, 1), R(-0.3, 0.3) * d);
    }
    // anel de alerta se precisa de água hoje
    if (p._calc && p._calc.proxima <= JD.util.hoje()) {
      const anel = new THREE.Mesh(new THREE.TorusGeometry(d * 0.7, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: 0x6fc3ff }));
      anel.rotation.x = Math.PI / 2; anel.position.y = 0.05; g.add(anel);
    }
    return g;
  },

  // Janelas e móveis estimados pela IA a partir das fotos do ambiente (a.modelo)
  modeloAmbiente(g, a, L, P, hP) {
    const m = a.modelo; if (!m) return;
    const k = hP / (m.peDireitoM || 2.6); // paredes do 3D são baixas: escala vertical
    const naParede = (parede, pos, larg) => {
      const t = Math.min(1, Math.max(0, pos ?? 0.5));
      if (parede === "fundo") return { x: -L / 2 + t * L, z: -P / 2, ry: 0 };
      if (parede === "frente") return { x: -L / 2 + t * L, z: P / 2, ry: 0 };
      if (parede === "esquerda") return { x: -L / 2, z: P / 2 - t * P, ry: Math.PI / 2 };
      if (parede === "direita") return { x: L / 2, z: P / 2 - t * P, ry: Math.PI / 2 };
      return { x: (t - 0.5) * L * 0.5, z: 0, ry: 0 };
    };
    const vidro = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.6, emissive: 0x2a5a7a });
    for (const j of m.janelas || []) {
      const p = naParede(j.parede, j.posicao), w = Math.min(j.larguraM || 1.2, j.parede === "esquerda" || j.parede === "direita" ? P : L);
      const h = (j.alturaM || 1.2) * k, y = (j.peitorilM ?? 0.9) * k + h / 2;
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, Math.max(0.05, h), 0.07), vidro);
      o.position.set(p.x, y, p.z); o.rotation.y = p.ry; g.add(o);
    }
    const movel = new THREE.MeshStandardMaterial({ color: 0x8a8f86, transparent: true, opacity: 0.8 });
    for (const ob of m.objetos || []) {
      const p = naParede(ob.parede, ob.posicao), w = ob.larguraM || 0.8, dp = ob.profundidadeM || 0.5, h = Math.max(0.04, (ob.alturaM || 0.8) * k);
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, dp), movel);
      const dentro = p.ry ? (p.x < 0 ? dp / 2 : -dp / 2) : 0, dentroZ = p.ry ? 0 : p.z < 0 ? dp / 2 : p.z > 0 ? -dp / 2 : 0;
      o.position.set(p.x + dentro, h / 2 + 0.04, p.z + dentroZ); o.rotation.y = p.ry; o.receiveShadow = true; g.add(o);
    }
  },

  rotulo(texto, x, y, z) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 96;
    const k = c.getContext("2d"); k.font = "600 44px system-ui"; k.fillStyle = "#EEF5EC"; k.textAlign = "center"; k.fillText(texto, 256, 62);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
    s.scale.set(2, 0.375, 1); s.position.set(x, y, z); return s;
  },

  destruir() {
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._renderer) { this._renderer.dispose(); this._renderer.domElement.remove(); }
    if (this._onResize) removeEventListener("resize", this._onResize);
    this._raf = this._renderer = null;
  },
};
