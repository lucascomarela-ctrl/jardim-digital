// Texturas desenhadas no próprio aparelho (canvas), sem baixar imagens: pisos, terra, vasos, folhas e flores.
// Cada textura é feita uma vez e fica em cache enquanto o app está aberto.
JD.tex = {
  _cache: {},

  // Gerador pseudoaleatório com semente (a mesma textura sai sempre igual)
  rnd(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; },

  canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; },

  textura(chave, w, h, desenhar, { repetir = false, cor = true } = {}) {
    if (this._cache[chave]) return this._cache[chave];
    const c = this.canvas(w, h);
    desenhar(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c);
    if (cor) t.encoding = THREE.sRGBEncoding;
    if (repetir) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = 4;
    return (this._cache[chave] = t);
  },

  // Cópia com repetição própria (cada piso tem tamanho diferente)
  repetida(base, rx, ry) { const t = base.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return t; },

  ruido(k, w, h, n, cores, tam, r) {
    for (let i = 0; i < n; i++) { k.fillStyle = cores[Math.floor(r() * cores.length)]; const s = tam * (0.5 + r()); k.fillRect(r() * w, r() * h, s, s); }
  },

  // ---------- Pisos (cada textura cobre "metros" x "metros") ----------
  piso(tipo) {
    const defs = {
      // taco / laminado de madeira: tábuas de 20 cm, emendas desencontradas
      madeira: { m: 1.6, d: (k, w, h) => this.tabuas(k, w, h, 8, ["#a77b4f", "#9c7147", "#b0855a", "#946a42", "#a9804f"], 3) },
      madeiraClara: { m: 1.6, d: (k, w, h) => this.tabuas(k, w, h, 8, ["#c9a77d", "#bf9b70", "#d1b088", "#c4a074"], 4) },
      madeiraEscura: { m: 1.6, d: (k, w, h) => this.tabuas(k, w, h, 8, ["#6f4a2e", "#7a5335", "#664329", "#80583a"], 5) },
      // porcelanato 60 x 60 com rejunte fino
      porcelanato: { m: 1.2, d: (k, w, h) => this.ladrilhos(k, w, h, 2, ["#d9d4cb", "#d3cec4", "#dedad1"], "#b8b1a5", 6) },
      // cerâmica de banheiro 30 x 30
      ceramica: { m: 1.2, d: (k, w, h) => this.ladrilhos(k, w, h, 4, ["#e8ecec", "#e2e7e8", "#edf0f0"], "#c3cacc", 7) },
      // deck de madeira da varanda: réguas estreitas
      deck: { m: 1.2, d: (k, w, h) => this.tabuas(k, w, h, 10, ["#8a6a4c", "#7f6146", "#957454", "#86664a"], 8, true) },
      grama: { m: 2, d: (k, w, h) => this.grama(k, w, h, ["#4f7d33", "#5a8a3a", "#45702c", "#679843"], 9) },
      gramaFora: { m: 4, d: (k, w, h) => this.grama(k, w, h, ["#2f4a23", "#35522a", "#2a4220", "#3b5a2e"], 10) },
    };
    const def = defs[tipo] || defs.madeira;
    return { tex: this.textura("piso:" + tipo, 512, 512, def.d, { repetir: true }), metros: def.m };
  },

  tabuas(k, w, h, n, cores, seed, deck) {
    const r = this.rnd(seed), lw = w / n;
    for (let i = 0; i < n; i++) {
      let y = -r() * h;
      while (y < h) {
        const comp = h * (deck ? 1 : 0.35 + r() * 0.45);
        const cor = cores[Math.floor(r() * cores.length)];
        k.fillStyle = cor; k.fillRect(i * lw, y, lw, comp);
        // veios
        k.globalAlpha = 0.18;
        for (let v = 0; v < 6; v++) {
          k.strokeStyle = r() > 0.5 ? "#3b2615" : "#f3dcb8"; k.lineWidth = 0.6 + r();
          k.beginPath(); const x = i * lw + r() * lw; k.moveTo(x, y);
          k.bezierCurveTo(x + (r() - 0.5) * 8, y + comp * 0.3, x + (r() - 0.5) * 8, y + comp * 0.7, x + (r() - 0.5) * 6, y + comp); k.stroke();
        }
        k.globalAlpha = 1;
        k.fillStyle = "rgba(40,25,12,.55)"; k.fillRect(i * lw, y, lw, 1.5); // emenda
        y += comp;
      }
      k.fillStyle = deck ? "rgba(30,20,10,.75)" : "rgba(40,25,12,.45)"; k.fillRect(i * lw, 0, deck ? 3 : 1.5, h);
    }
  },

  ladrilhos(k, w, h, n, cores, rejunte, seed) {
    const r = this.rnd(seed), s = w / n;
    k.fillStyle = rejunte; k.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      k.fillStyle = cores[Math.floor(r() * cores.length)]; k.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
      // leve marmorizado
      k.globalAlpha = 0.07;
      for (let v = 0; v < 5; v++) {
        k.strokeStyle = "#7d7568"; k.lineWidth = 1 + r() * 2; k.beginPath();
        k.moveTo(i * s + r() * s, j * s); k.quadraticCurveTo(i * s + r() * s, j * s + r() * s, i * s + r() * s, j * s + s); k.stroke();
      }
      k.globalAlpha = 1;
    }
  },

  grama(k, w, h, cores, seed) {
    const r = this.rnd(seed);
    k.fillStyle = cores[0]; k.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      k.strokeStyle = cores[Math.floor(r() * cores.length)]; k.lineWidth = 1 + r();
      const x = r() * w, y = r() * h; k.beginPath(); k.moveTo(x, y); k.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 6); k.stroke();
    }
  },

  terra() {
    return this.textura("terra", 128, 128, (k, w, h) => {
      k.fillStyle = "#3b2a1d"; k.fillRect(0, 0, w, h);
      this.ruido(k, w, h, 900, ["#2c1f15", "#4a3524", "#54402c", "#241910", "#6b5440"], 2.5, this.rnd(11));
    });
  },

  // Barro com manchas e marcas do torno, para o vaso de terracota
  barro() {
    return this.textura("barro", 128, 128, (k, w, h) => {
      k.fillStyle = "#b5643c"; k.fillRect(0, 0, w, h);
      const r = this.rnd(12);
      for (let y = 0; y < h; y += 2) { k.fillStyle = `rgba(${r() > 0.5 ? "255,220,190" : "90,40,20"},${0.04 + r() * 0.05})`; k.fillRect(0, y, w, 2); }
      this.ruido(k, w, h, 300, ["rgba(240,210,180,.25)", "rgba(80,35,15,.2)"], 3, r);
    }, { repetir: true });
  },

  // Tapete com borda e desenho simples
  tapete(cor = "#8c7a6b", seed = 1) {
    return this.textura("tapete:" + cor + seed, 256, 256, (k, w, h) => {
      k.fillStyle = cor; k.fillRect(0, 0, w, h);
      k.strokeStyle = "rgba(255,255,255,.35)"; k.lineWidth = 6; k.strokeRect(14, 14, w - 28, h - 28);
      k.lineWidth = 2; k.strokeRect(26, 26, w - 52, h - 52);
      const r = this.rnd(seed); k.globalAlpha = 0.2;
      for (let i = 0; i < 3000; i++) { k.fillStyle = r() > 0.5 ? "#fff" : "#000"; k.fillRect(r() * w, r() * h, 1, 1); }
      k.globalAlpha = 1;
    });
  },

  lombadas() { // livros da estante
    return this.textura("livros", 256, 64, (k, w, h) => {
      const r = this.rnd(13), cores = ["#8b3a3a", "#2f5d7c", "#c9a227", "#3e6b48", "#6b4f8a", "#d9d2c3", "#22313f", "#a0522d"];
      let x = 0; while (x < w) { const lw = 6 + r() * 10, lh = h * (0.7 + r() * 0.3); k.fillStyle = cores[Math.floor(r() * cores.length)]; k.fillRect(x, h - lh, lw - 1, lh); x += lw; if (r() > 0.9) x += 12; }
    });
  },

  // ---------- Folhas (desenhadas em pé: base no meio de baixo, ponta em cima; fundo transparente) ----------
  folha(tipo) {
    const W = 256, H = 512;
    const d = this.FOLHAS[tipo] || this.FOLHAS.oval;
    return this.textura("folha:" + tipo, d.w || W, d.h || H, (k, w, h) => d.f.call(this, k, w, h));
  },

  // Contorno simétrico a partir de uma função de largura (0..1 ao longo da folha)
  contorno(k, w, h, larg, { base = 0, topo = 1 } = {}) {
    const cx = w / 2, N = 48;
    k.beginPath();
    for (let i = 0; i <= N; i++) { const t = i / N; k.lineTo(cx + larg(t) * w / 2, h - (base + t * (topo - base)) * h); }
    for (let i = N; i >= 0; i--) { const t = i / N; k.lineTo(cx - larg(t) * w / 2, h - (base + t * (topo - base)) * h); }
    k.closePath();
  },

  degrade(k, h, c1, c2) { const g = k.createLinearGradient(0, h, 0, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; },

  nervuras(k, w, h, { base = 0, topo = 1, n = 8, cor = "rgba(220,240,200,.45)", larg = 0.4, curva = 0.15, espessura = 4 } = {}) {
    const cx = w / 2;
    k.strokeStyle = cor; k.lineWidth = espessura; k.beginPath(); k.moveTo(cx, h - base * h); k.lineTo(cx, h - topo * h); k.stroke();
    k.lineWidth = espessura * 0.45;
    for (let i = 1; i <= n; i++) {
      const t = base + (i / (n + 1)) * (topo - base), y = h - t * h;
      for (const s of [-1, 1]) { k.beginPath(); k.moveTo(cx, y); k.quadraticCurveTo(cx + s * w * larg * 0.5, y - h * curva * 0.5, cx + s * w * larg, y - h * curva); k.stroke(); }
    }
  },

  FOLHAS: {
    // Costela-de-adão: coração largo, recortes da borda até perto da nervura e furos
    monstera: { f(k, w, h) {
      const larg = (t) => t < 0.12 ? 0.55 + t * 3.2 : Math.sin(Math.min(1, (t - 0.02) / 0.98) * Math.PI) ** 0.75 * 0.97 * (1 - Math.max(0, t - 0.8) * 1.2);
      this.contorno(k, w, h, larg, { base: 0.06, topo: 0.99 });
      k.fillStyle = this.degrade(k, h, "#1d5a2c", "#2e7d3f"); k.fill();
      // seio da base (recorte em V onde entra o pecíolo)
      k.globalCompositeOperation = "destination-out";
      k.beginPath(); k.moveTo(w / 2 - w * 0.2, h); k.lineTo(w / 2, h - h * 0.13); k.lineTo(w / 2 + w * 0.2, h); k.fill();
      // recortes laterais em cunha
      for (let i = 0; i < 7; i++) {
        const t = 0.2 + i * 0.105, y = h - t * h;
        for (const s of [-1, 1]) {
          k.beginPath(); k.moveTo(w / 2 + s * w * 0.13, y - h * 0.01);
          k.lineTo(w / 2 + s * w * 0.6, y - h * 0.075); k.lineTo(w / 2 + s * w * 0.6, y - h * 0.03); k.closePath(); k.fill();
          if (i % 2 === 0 && i < 6) { k.beginPath(); k.ellipse(w / 2 + s * w * 0.12, y - h * 0.045, w * 0.025, h * 0.016, s * 0.4, 0, Math.PI * 2); k.fill(); }
        }
      }
      k.globalCompositeOperation = "source-atop";
      this.nervuras(k, w, h, { base: 0.1, topo: 0.97, n: 7, cor: "rgba(160,210,140,.5)", larg: 0.45, curva: 0.1, espessura: 5 });
      k.globalCompositeOperation = "source-over";
    } },

    // Coração com ponta (jiboia): verde com estrias amarelas
    coracao: { f(k, w, h) {
      const larg = (t) => (t < 0.2 ? 0.7 + t * 1.5 : 1 - ((t - 0.2) / 0.8) ** 1.6) * 0.95;
      this.contorno(k, w, h, larg, { base: 0.08, topo: 1 });
      k.fillStyle = this.degrade(k, h, "#3f8a32", "#5aa443"); k.fill();
      k.globalCompositeOperation = "source-atop";
      const r = this.rnd(21); k.strokeStyle = "rgba(235,220,110,.55)";
      for (let i = 0; i < 14; i++) { k.lineWidth = 2 + r() * 6; k.beginPath(); const x = w * (0.2 + r() * 0.6), y = h * (0.2 + r() * 0.7); k.moveTo(x, y); k.quadraticCurveTo(x + (r() - 0.5) * 50, y - 40, x + (r() - 0.5) * 70, y - 90); k.stroke(); }
      this.nervuras(k, w, h, { base: 0.08, topo: 0.95, n: 4, cor: "rgba(210,235,170,.45)", larg: 0.35, curva: 0.18, espessura: 4 });
      k.globalCompositeOperation = "destination-out";
      k.beginPath(); k.moveTo(w / 2 - w * 0.1, h); k.lineTo(w / 2, h - h * 0.1); k.lineTo(w / 2 + w * 0.1, h); k.fill();
      k.globalCompositeOperation = "source-over";
    } },

    // Calatéia: oval comprida com desenho de pena escura e nervura clara
    calathea: { f(k, w, h) {
      const larg = (t) => Math.sin(t * Math.PI) ** 0.8 * 0.8;
      this.contorno(k, w, h, larg, { base: 0.02, topo: 0.99 });
      k.fillStyle = "#83b77a"; k.fill();
      k.globalCompositeOperation = "source-atop";
      k.strokeStyle = "#2c5a33"; k.lineWidth = 16; k.stroke();
      k.fillStyle = "#2f6a3a";
      for (let i = 0; i < 9; i++) {
        const y = h * (0.12 + i * 0.09);
        for (const s of [-1, 1]) { k.beginPath(); k.ellipse(w / 2 + s * w * 0.17, y, w * 0.13, h * 0.022, s * -0.5, 0, Math.PI * 2); k.fill(); }
      }
      k.strokeStyle = "#d9ecc8"; k.lineWidth = 4; k.beginPath(); k.moveTo(w / 2, h); k.lineTo(w / 2, 0); k.stroke();
      k.globalCompositeOperation = "source-over";
    } },

    // Figueira-lira: forma de violino, nervuras claras marcadas
    lira: { f(k, w, h) {
      const larg = (t) => (0.35 + 0.55 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.9) ** 1.2 - 0.12 * Math.exp(-((t - 0.35) ** 2) / 0.01)) * (t > 0.92 ? (1 - t) / 0.08 : 1) * (t < 0.06 ? t / 0.06 : 1);
      this.contorno(k, w, h, larg, { base: 0.02, topo: 1 });
      k.fillStyle = this.degrade(k, h, "#24592c", "#2f7238"); k.fill();
      k.globalCompositeOperation = "source-atop";
      this.nervuras(k, w, h, { base: 0.03, topo: 0.95, n: 8, cor: "rgba(190,225,150,.6)", larg: 0.42, curva: 0.08, espessura: 5 });
      k.globalCompositeOperation = "source-over";
    } },

    // Espada-de-são-jorge: lâmina comprida com faixas e borda amarela
    espada: { w: 128, h: 512, f(k, w, h) {
      const larg = (t) => (t < 0.85 ? 0.75 + Math.sin(t * Math.PI) * 0.2 : 0.95 * (1 - (t - 0.85) / 0.15)) * 0.9;
      this.contorno(k, w, h, larg);
      k.fillStyle = "#2c5e2c"; k.fill();
      k.globalCompositeOperation = "source-atop";
      const r = this.rnd(22); k.strokeStyle = "rgba(160,200,130,.45)";
      for (let y = 10; y < h; y += 14 + r() * 10) { k.lineWidth = 3 + r() * 4; k.beginPath(); k.moveTo(0, y); for (let x = 0; x <= w; x += 16) k.lineTo(x, y + (x / 16 % 2 ? 6 : -6)); k.stroke(); }
      k.strokeStyle = "#d8c84a"; k.lineWidth = 14; this.contorno(k, w, h, larg); k.stroke();
      k.globalCompositeOperation = "source-over";
    } },

    // Zamioculca: haste com folíolos ovais e brilhantes, em pares
    zamio: { w: 256, h: 512, f(k, w, h) {
      k.strokeStyle = "#3c6a2a"; k.lineWidth = 9; k.lineCap = "round";
      k.beginPath(); k.moveTo(w / 2, h); k.quadraticCurveTo(w / 2 + 6, h * 0.5, w / 2, h * 0.03); k.stroke();
      for (let i = 0; i < 7; i++) {
        const t = 0.25 + i * 0.105, y = h - t * h, comp = w * (0.36 - i * 0.025);
        for (const s of [-1, 1]) {
          k.save(); k.translate(w / 2, y); k.rotate(s * (1.05 - i * 0.06));
          const g = k.createLinearGradient(0, 0, 0, -comp); g.addColorStop(0, "#1c5326"); g.addColorStop(1, "#2f7a36");
          k.fillStyle = g; k.beginPath(); k.ellipse(0, -comp / 2, comp * 0.28, comp / 2, 0, 0, Math.PI * 2); k.fill();
          k.fillStyle = "rgba(255,255,255,.18)"; k.beginPath(); k.ellipse(-comp * 0.08, -comp * 0.55, comp * 0.07, comp * 0.25, 0, 0, Math.PI * 2); k.fill();
          k.restore();
        }
      }
      k.fillStyle = "#2b7333"; k.beginPath(); k.ellipse(w / 2, h * 0.07, w * 0.07, h * 0.06, 0, 0, Math.PI * 2); k.fill();
    } },

    // Lança brilhante (lírio-da-paz, orquídea, antúrio)
    lanca: { f(k, w, h) {
      const larg = (t) => Math.sin(t * Math.PI) ** 0.9 * (1 - t * 0.25) * 0.62;
      this.contorno(k, w, h, larg, { base: 0.02, topo: 1 });
      k.fillStyle = this.degrade(k, h, "#1f5a2c", "#2c7a3a"); k.fill();
      k.globalCompositeOperation = "source-atop";
      this.nervuras(k, w, h, { base: 0.03, topo: 0.97, n: 9, cor: "rgba(150,200,140,.35)", larg: 0.3, curva: 0.16, espessura: 4 });
      k.fillStyle = "rgba(255,255,255,.12)"; k.beginPath(); k.ellipse(w * 0.42, h * 0.45, w * 0.06, h * 0.3, 0.05, 0, Math.PI * 2); k.fill();
      k.globalCompositeOperation = "source-over";
    } },

    // Orquídea: folha larga, grossa e arredondada
    orquideaFolha: { f(k, w, h) {
      const larg = (t) => Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.5 * 0.85;
      this.contorno(k, w, h, larg, { base: 0.02, topo: 0.98 });
      k.fillStyle = this.degrade(k, h, "#2c6a36", "#3c8a45"); k.fill();
      k.globalCompositeOperation = "source-atop";
      k.strokeStyle = "rgba(20,60,25,.5)"; k.lineWidth = 5; k.beginPath(); k.moveTo(w / 2, h); k.lineTo(w / 2, 0); k.stroke();
      k.fillStyle = "rgba(255,255,255,.14)"; k.beginPath(); k.ellipse(w * 0.38, h * 0.5, w * 0.1, h * 0.3, 0, 0, Math.PI * 2); k.fill();
      k.globalCompositeOperation = "source-over";
    } },

    // Clorofito: fita fina com faixa branca no meio
    fita: { w: 64, h: 512, f(k, w, h) {
      const larg = (t) => (t < 0.9 ? 0.85 : 0.85 * (1 - (t - 0.9) / 0.1));
      this.contorno(k, w, h, larg);
      k.fillStyle = "#4f9a3c"; k.fill();
      k.globalCompositeOperation = "source-atop";
      k.fillStyle = "#eef3dc"; k.fillRect(w * 0.36, 0, w * 0.28, h);
      k.globalCompositeOperation = "source-over";
    } },

    // Capim liso (sem faixa)
    capim: { w: 64, h: 512, f(k, w, h) {
      this.contorno(k, w, h, (t) => (1 - t) ** 0.7 * 0.8);
      k.fillStyle = this.degrade(k, h, "#3f7a2e", "#79b04e"); k.fill();
    } },

    // Samambaia: fronde com folíolos que diminuem até a ponta
    fronde: { f(k, w, h) {
      k.strokeStyle = "#4c7a2e"; k.lineWidth = 4; k.beginPath(); k.moveTo(w / 2, h); k.lineTo(w / 2, 4); k.stroke();
      for (let i = 0; i < 26; i++) {
        const t = 0.05 + i * 0.036, y = h - t * h, comp = w * 0.46 * Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.7 + 4;
        for (const s of [-1, 1]) {
          k.save(); k.translate(w / 2, y); k.rotate(s * 1.25);
          k.fillStyle = i % 2 ? "#4f9a3a" : "#468f34"; k.beginPath(); k.ellipse(0, -comp / 2, 6, comp / 2, 0, 0, Math.PI * 2); k.fill();
          k.restore();
        }
      }
    } },

    // Palmeira: fronde com folíolos compridos e estreitos
    palma: { f(k, w, h) {
      k.strokeStyle = "#5b7a34"; k.lineWidth = 5; k.beginPath(); k.moveTo(w / 2, h); k.lineTo(w / 2, 4); k.stroke();
      for (let i = 0; i < 18; i++) {
        const t = 0.08 + i * 0.05, y = h - t * h, comp = w * 0.5 * Math.sin(Math.min(1, t * 1.08) * Math.PI) ** 0.5;
        for (const s of [-1, 1]) {
          k.save(); k.translate(w / 2, y); k.rotate(s * 0.9);
          k.fillStyle = i % 2 ? "#4c8a3c" : "#3f7d33"; k.beginPath(); k.ellipse(0, -comp / 2, 4, comp / 2, 0, 0, Math.PI * 2); k.fill();
          k.restore();
        }
      }
    } },

    // Raminho com folhinhas ovais alternadas (arbustos, ervas, roseira, árvores)
    ramo: { f(k, w, h) {
      k.strokeStyle = "#5a4a2a"; k.lineWidth = 5; k.beginPath(); k.moveTo(w / 2, h); k.quadraticCurveTo(w / 2 - 10, h / 2, w / 2 + 4, 10); k.stroke();
      const r = this.rnd(23);
      for (let i = 0; i < 16; i++) {
        const t = 0.1 + i * 0.056, y = h - t * h, s = i % 2 ? 1 : -1, comp = 46 + r() * 26;
        k.save(); k.translate(w / 2 + (r() - 0.5) * 6, y); k.rotate(s * (0.7 + r() * 0.4));
        const g = k.createLinearGradient(0, 0, 0, -comp); g.addColorStop(0, "#3e7a32"); g.addColorStop(1, "#5ea24a");
        k.fillStyle = g; k.beginPath(); k.ellipse(0, -comp / 2, comp * 0.32, comp / 2, 0, 0, Math.PI * 2); k.fill();
        k.strokeStyle = "rgba(220,240,190,.4)"; k.lineWidth = 1.5; k.beginPath(); k.moveTo(0, 0); k.lineTo(0, -comp * 0.9); k.stroke();
        k.restore();
      }
      k.fillStyle = "#62a84e"; k.beginPath(); k.ellipse(w / 2 + 4, 26, 18, 28, 0, 0, Math.PI * 2); k.fill();
    } },

    // Alecrim: raminho com agulhas
    agulha: { w: 128, h: 512, f(k, w, h) {
      k.strokeStyle = "#6b5a3a"; k.lineWidth = 4; k.beginPath(); k.moveTo(w / 2, h); k.lineTo(w / 2, 6); k.stroke();
      const r = this.rnd(24);
      for (let i = 0; i < 60; i++) {
        const y = h - (0.06 + i * 0.0155) * h, s = i % 2 ? 1 : -1;
        k.strokeStyle = r() > 0.4 ? "#4f7a5a" : "#6d9a74"; k.lineWidth = 3.5;
        k.beginPath(); k.moveTo(w / 2, y); k.lineTo(w / 2 + s * (24 + r() * 14), y - 16 - r() * 8); k.stroke();
      }
    } },
  },

  // ---------- Flores (por cor) ----------
  flor(tipo, cor) {
    const hex = "#" + new THREE.Color(cor).getHexString();
    return this.textura(`flor:${tipo}:${hex}`, 128, 128, (k, w, h) => {
      const cx = w / 2, cy = h / 2, c = new THREE.Color(cor), esc = "#" + c.clone().multiplyScalar(0.7).getHexString();
      if (tipo === "orquidea") {
        // duas pétalas grandes nas laterais, três sépalas e o labelo
        k.fillStyle = hex;
        for (const a of [Math.PI / 2, -Math.PI / 2]) { k.save(); k.translate(cx, cy); k.rotate(a); k.beginPath(); k.ellipse(0, -30, 26, 32, 0, 0, Math.PI * 2); k.fill(); k.restore(); }
        for (const a of [0, 2.3, -2.3]) { k.save(); k.translate(cx, cy); k.rotate(a); k.beginPath(); k.ellipse(0, -30, 14, 30, 0, 0, Math.PI * 2); k.fill(); k.restore(); }
        k.fillStyle = esc; k.beginPath(); k.ellipse(cx, cy + 14, 10, 14, 0, 0, Math.PI * 2); k.fill();
        k.fillStyle = "#f4d23c"; k.beginPath(); k.arc(cx, cy, 6, 0, Math.PI * 2); k.fill();
      } else if (tipo === "rosa") {
        for (let i = 6; i > 0; i--) {
          const r = i * 9.5;
          k.fillStyle = i % 2 ? hex : esc;
          k.beginPath(); for (let a = 0; a <= 6.3; a += 0.3) { const rr = r * (0.9 + 0.12 * Math.sin(a * 5 + i)); k.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } k.fill();
        }
        k.strokeStyle = "rgba(0,0,0,.25)"; k.lineWidth = 2; k.beginPath(); for (let a = 0; a < 12; a += 0.2) k.lineTo(cx + Math.cos(a) * a * 2.2, cy + Math.sin(a) * a * 2.2); k.stroke();
      } else if (tipo === "espata") { // lírio-da-paz: espata branca em gota
        k.fillStyle = hex; k.beginPath(); k.moveTo(cx, 4); k.bezierCurveTo(cx + 50, 40, cx + 34, 110, cx, 124); k.bezierCurveTo(cx - 34, 110, cx - 50, 40, cx, 4); k.fill();
        k.strokeStyle = "rgba(0,0,0,.08)"; k.lineWidth = 2; k.beginPath(); k.moveTo(cx, 10); k.lineTo(cx, 120); k.stroke();
      } else { // cinco pétalas
        k.fillStyle = hex;
        for (let i = 0; i < 5; i++) { k.save(); k.translate(cx, cy); k.rotate((i / 5) * Math.PI * 2); k.beginPath(); k.ellipse(0, -28, 20, 30, 0, 0, Math.PI * 2); k.fill(); k.restore(); }
        k.fillStyle = esc; k.beginPath(); k.arc(cx, cy, 16, 0, Math.PI * 2); k.fill();
        k.fillStyle = "#f2c94c"; k.beginPath(); k.arc(cx, cy, 9, 0, Math.PI * 2); k.fill();
      }
    });
  },
};
