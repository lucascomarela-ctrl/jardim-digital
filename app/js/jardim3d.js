// Jardim 3D (Three.js r147): ambientes como pisos com paredes baixas, plantas como vaso + copa.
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

  planta(p) {
    const g = new THREE.Group();
    const esp = JD.app.especieDa(p);
    const d = Math.max(0.3, ((p.vaso?.diametroCm || 20) / 100) * 2);
    const corVaso = p.vaso?.material === "barro" ? 0xb5653a : p.vaso?.material === "ceramica" ? 0xe8e2d6 : 0x3b3f3a;
    const vaso = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2.6, d * 0.8, 20), new THREE.MeshStandardMaterial({ color: corVaso }));
    vaso.position.y = d * 0.4; vaso.castShadow = true; g.add(vaso);
    const saude = p.saude ?? 80;
    const cor = new THREE.Color(esp.cor || 0x3f9f5a).lerp(new THREE.Color(JD.util.corSaude(saude)), 0.45);
    const copa = new THREE.Mesh(new THREE.IcosahedronGeometry(d * 0.75, 1), new THREE.MeshStandardMaterial({ color: cor, flatShading: true }));
    copa.position.y = d * 0.8 + d * 0.6; copa.scale.y = 1.2; copa.castShadow = true; g.add(copa);
    // anel de alerta se precisa de água hoje
    if (p._calc && p._calc.proxima <= JD.util.hoje()) {
      const anel = new THREE.Mesh(new THREE.TorusGeometry(d * 0.7, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: 0x6fc3ff }));
      anel.rotation.x = Math.PI / 2; anel.position.y = 0.05; g.add(anel);
    }
    return g;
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
