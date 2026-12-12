// Móveis do Jardim 3D: cada um montado com algumas peças (assento, encosto, pés, tampo) em vez de um caixote.
// Origem no chão, no meio do móvel; a frente olha para +z; largura em x, profundidade em z.
JD.moveis = {
  _mat: {},
  mat(cor, rough = 0.8, extra = {}) {
    const k = cor + ":" + rough + JSON.stringify(extra);
    return this._mat[k] || (this._mat[k] = new THREE.MeshStandardMaterial({ color: cor, roughness: rough, ...extra }));
  },

  // Caixa com cantos arredondados (estofados)
  caixaRedonda(w, h, d, r) {
    r = Math.min(r, w / 2 - 0.001, d / 2 - 0.001, h / 2 - 0.001);
    const s = new THREE.Shape(), x = -w / 2 + r, y = -d / 2 + r, W = w - 2 * r, D = d - 2 * r;
    s.moveTo(x, y - r); s.lineTo(x + W, y - r); s.quadraticCurveTo(x + W + r, y - r, x + W + r, y);
    s.lineTo(x + W + r, y + D); s.quadraticCurveTo(x + W + r, y + D + r, x + W, y + D + r);
    s.lineTo(x, y + D + r); s.quadraticCurveTo(x - r, y + D + r, x - r, y + D); s.lineTo(x - r, y); s.quadraticCurveTo(x - r, y - r, x, y - r);
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.6, bevelSegments: 2, curveSegments: 3 });
    g.rotateX(-Math.PI / 2); g.translate(0, r, 0);
    return g;
  },

  peca(g, geo, m, x, y, z) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; },
  caixa(g, w, h, d, m, x, y, z) { return this.peca(g, new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z); },
  pes(g, w, d, h, m, raio = 0.02, rec = 0.05) {
    const geo = new THREE.CylinderGeometry(raio, raio * 0.8, h, 8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.peca(g, geo, m, sx * (w / 2 - rec), h / 2, sz * (d / 2 - rec));
  },

  // Escolhe o móvel pelo nome que a IA deu (ou pelo tipo padrão)
  criar(nome, w, d, h) {
    const n = String(nome || "").toLowerCase();
    const tabela = [
      [/sof[aá]/, "sofa"], [/poltrona|cadeira de balan|pufe|puff/, "poltrona"], [/cama|beliche/, "cama"], [/criado|mesa de cabeceira/, "criado"],
      [/escrivaninha|mesa de (escrit|trabalho|estudo)|home office/, "escrivaninha"], [/mesa de centro|mesinha|mesa lateral/, "mesaCentro"],
      [/mesa/, "mesa"], [/cadeira|banqueta|banco/, "cadeira"], [/estante|prateleira|livr/, "estante"], [/guarda-roupa|arm[aá]rio|roupeiro|c[oô]moda/, "armario"],
      [/rack|tv|televis|painel/, "rack"], [/geladeira|refrigerador/, "geladeira"], [/fog[aã]o|cooktop/, "fogao"],
      [/bancada|balc[aã]o|pia|gabinete|cuba/, "bancada"], [/tapete/, "tapete"], [/vaso sanit|privada/, "sanitario"], [/churrasq/, "churrasqueira"],
    ];
    const tipo = (tabela.find(([re]) => re.test(n)) || [])[1] || "generico";
    const g = new THREE.Group();
    this.TIPOS[tipo].call(this, g, w, d, h);
    g.userData.tipoMovel = tipo;
    return g;
  },

  // Medidas padrão (m) quando a IA não mediu
  PADRAO: {
    sofa: [2, 0.9, 0.85], poltrona: [0.8, 0.8, 0.85], cama: [1.4, 1.95, 0.55], criado: [0.45, 0.4, 0.55], escrivaninha: [1.2, 0.6, 0.75],
    mesaCentro: [0.9, 0.55, 0.4], mesa: [1.4, 0.85, 0.76], cadeira: [0.45, 0.5, 0.85], estante: [1.0, 0.35, 1.8], armario: [1.6, 0.6, 2.1],
    rack: [1.6, 0.45, 0.5], geladeira: [0.7, 0.7, 1.8], fogao: [0.6, 0.6, 0.9], bancada: [1.8, 0.6, 0.9], tapete: [2, 1.4, 0.01], sanitario: [0.4, 0.65, 0.4],
  },

  TIPOS: {
    sofa(g, w, d, h) {
      const tecido = this.mat(0x6f7f8c, 0.95), pe = this.mat(0x3b2a1e, 0.6), braco = Math.min(0.2, w * 0.1);
      this.pes(g, w, d, 0.08, pe, 0.02, 0.08);
      this.peca(g, this.caixaRedonda(w, 0.22, d, 0.04), tecido, 0, 0.08, 0);
      const assentos = w > 1.6 ? 3 : w > 1 ? 2 : 1, aw = (w - 2 * braco) / assentos;
      const almofada = this.caixaRedonda(aw - 0.02, 0.14, d - 0.28, 0.05);
      for (let i = 0; i < assentos; i++) this.peca(g, almofada, this.mat(0x7d8d99, 0.95), -w / 2 + braco + aw * (i + 0.5), 0.3, 0.08);
      const enc = this.caixaRedonda(aw - 0.02, h - 0.42, 0.18, 0.06);
      for (let i = 0; i < assentos; i++) { const o = this.peca(g, enc, this.mat(0x7d8d99, 0.95), -w / 2 + braco + aw * (i + 0.5), 0.36, -d / 2 + 0.17); o.rotation.x = -0.12; }
      this.peca(g, this.caixaRedonda(w, h - 0.08, 0.16, 0.05), tecido, 0, 0.08, -d / 2 + 0.08);
      for (const s of [-1, 1]) this.peca(g, this.caixaRedonda(braco, h * 0.62, d, 0.05), tecido, s * (w / 2 - braco / 2), 0.08, 0);
    },
    poltrona(g, w, d, h) { this.TIPOS.sofa.call(this, g, w, d, h); },
    cama(g, w, d, h) {
      const madeira = this.mat(0x8a6a4c, 0.7);
      this.caixa(g, w, 0.3, d, madeira, 0, 0, 0);
      this.peca(g, this.caixaRedonda(w - 0.06, 0.22, d - 0.06, 0.06), this.mat(0xf2f0ea, 0.95), 0, 0.3, 0);
      this.peca(g, this.caixaRedonda(w - 0.02, 0.06, d * 0.62, 0.03), this.mat(0x6a8caf, 0.95), 0, 0.5, d * 0.17);
      const trav = this.caixaRedonda(w * 0.38, 0.12, 0.32, 0.05);
      for (const s of w > 1.1 ? [-1, 1] : [0]) this.peca(g, trav, this.mat(0xffffff, 0.95), s * w * 0.23, 0.5, -d / 2 + 0.25);
      this.caixa(g, w + 0.04, 1.0, 0.06, madeira, 0, 0, -d / 2 - 0.02);
    },
    criado(g, w, d, h) {
      const m = this.mat(0x9a7a58, 0.6);
      this.caixa(g, w, h, d, m, 0, 0, 0);
      this.caixa(g, w * 0.9, 0.01, 0.01, this.mat(0x333333, 0.4), 0, h * 0.55, d / 2);
      this.peca(g, new THREE.CylinderGeometry(0.06, 0.08, 0.2, 12), this.mat(0xf5ecd0, 0.6, { emissive: 0x332a10 }), 0, h + 0.1, 0);
    },
    mesa(g, w, d, h) {
      const tampo = this.mat(0x9c7650, 0.55), pe = this.mat(0x2e2e2e, 0.5);
      this.peca(g, this.caixaRedonda(w, 0.04, d, 0.015), tampo, 0, h - 0.04, 0);
      this.pes(g, w, d, h - 0.04, pe, 0.022, 0.08);
      // cadeiras em volta
      if (w >= 1) for (const s of [-1, 1]) for (let i = 0; i < Math.max(1, Math.floor(w / 0.7)); i++) {
        const c = new THREE.Group(); this.TIPOS.cadeira.call(this, c, 0.45, 0.48, 0.85);
        const n = Math.max(1, Math.floor(w / 0.7)); c.position.set(-w / 2 + (w / n) * (i + 0.5), 0, s * (d / 2 + 0.12)); c.rotation.y = s > 0 ? Math.PI : 0; g.add(c);
      }
    },
    mesaCentro(g, w, d, h) {
      this.peca(g, this.caixaRedonda(w, 0.04, d, 0.02), this.mat(0x7a5a3e, 0.5), 0, h - 0.04, 0);
      this.pes(g, w, d, h - 0.04, this.mat(0x2e2e2e, 0.5), 0.015, 0.06);
      this.peca(g, new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16), this.mat(0xe8e2d6, 0.3), w * 0.2, h + 0.01, 0);
    },
    escrivaninha(g, w, d, h) {
      this.peca(g, this.caixaRedonda(w, 0.03, d, 0.01), this.mat(0xd8cfc0, 0.5), 0, h - 0.03, 0);
      this.caixa(g, 0.4, h - 0.03, d - 0.04, this.mat(0xcfc6b6, 0.6), w / 2 - 0.22, 0, 0);
      for (const s of [-1]) this.caixa(g, 0.03, h - 0.03, d - 0.04, this.mat(0xcfc6b6, 0.6), s * (w / 2 - 0.03), 0, 0);
      this.caixa(g, 0.5, 0.3, 0.02, this.mat(0x1a1a1a, 0.3), -0.1, h + 0.08, -d / 2 + 0.12);
      this.caixa(g, 0.08, 0.08, 0.02, this.mat(0x222222, 0.3), -0.1, h, -d / 2 + 0.12);
      const c = new THREE.Group(); this.TIPOS.cadeira.call(this, c, 0.5, 0.5, 0.95, true); c.position.set(-0.1, 0, d / 2 + 0.1); c.rotation.y = Math.PI; g.add(c);
    },
    cadeira(g, w, d, h, giratoria) {
      const m = giratoria ? this.mat(0x2a2d30, 0.7) : this.mat(0x9c7650, 0.6);
      this.peca(g, this.caixaRedonda(w, 0.05, d, 0.02), m, 0, 0.44, 0);
      this.peca(g, this.caixaRedonda(w, h - 0.5, 0.04, 0.015), m, 0, 0.49, -d / 2 + 0.03);
      if (giratoria) { this.peca(g, new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8), this.mat(0x888888, 0.3, { metalness: 0.6 }), 0, 0.22, 0); this.peca(g, new THREE.CylinderGeometry(0.28, 0.28, 0.03, 5), m, 0, 0.03, 0); }
      else this.pes(g, w, d, 0.44, m, 0.015, 0.04);
    },
    estante(g, w, d, h) {
      const m = this.mat(0xb8956a, 0.6), n = Math.max(3, Math.round(h / 0.38));
      for (const s of [-1, 1]) this.caixa(g, 0.025, h, d, m, s * (w / 2 - 0.0125), 0, 0);
      this.caixa(g, w, h, 0.015, m, 0, 0, -d / 2 + 0.008);
      const livros = new THREE.MeshStandardMaterial({ map: JD.tex.lombadas(), roughness: 0.8, transparent: true, alphaTest: 0.1 });
      for (let i = 0; i <= n; i++) {
        const y = (h - 0.025) * (i / n);
        this.caixa(g, w - 0.05, 0.025, d, m, 0, y, 0);
        if (i < n) { const l = this.peca(g, new THREE.PlaneGeometry(w - 0.08, (h / n) * 0.8), livros, 0, y + 0.025 + (h / n) * 0.4, 0.02); l.castShadow = false; }
      }
    },
    armario(g, w, d, h) {
      const m = this.mat(0xe6e0d4, 0.6), linha = this.mat(0x8a857a, 0.6);
      this.caixa(g, w, h, d, m, 0, 0, 0);
      const portas = Math.max(2, Math.round(w / 0.5));
      for (let i = 1; i < portas; i++) this.caixa(g, 0.008, h - 0.04, 0.005, linha, -w / 2 + (w / portas) * i, 0.02, d / 2 + 0.002);
      for (let i = 0; i < portas; i++) this.caixa(g, 0.015, 0.25, 0.02, this.mat(0x777777, 0.3, { metalness: 0.7 }), -w / 2 + (w / portas) * (i + 0.5) + (i % 2 ? -1 : 1) * (w / portas) * 0.35, h * 0.5, d / 2 + 0.01);
    },
    rack(g, w, d, h) {
      this.caixa(g, w, h * 0.8, d, this.mat(0x5a4636, 0.55), 0, h * 0.2, 0);
      this.pes(g, w, d, h * 0.2, this.mat(0x222222, 0.4), 0.015, 0.06);
      const tv = Math.min(1.4, w * 0.8);
      this.caixa(g, tv, tv * 0.58, 0.04, this.mat(0x111111, 0.2, { metalness: 0.3 }), 0, h + 0.15, -d / 2 + 0.1);
      this.caixa(g, 0.3, 0.15, 0.15, this.mat(0x222222, 0.4), 0, h, -d / 2 + 0.1);
    },
    geladeira(g, w, d, h) {
      const m = this.mat(0xd9dcdf, 0.25, { metalness: 0.5 });
      this.peca(g, this.caixaRedonda(w, h, d, 0.03), m, 0, 0, 0);
      this.caixa(g, w - 0.02, 0.008, 0.005, this.mat(0x666666, 0.5), 0, h * 0.65, d / 2 + 0.003);
      for (const y of [h * 0.75, h * 0.35]) this.caixa(g, 0.02, 0.3, 0.03, this.mat(0x555555, 0.3, { metalness: 0.7 }), -w / 2 + 0.07, y, d / 2 + 0.015);
    },
    fogao(g, w, d, h) {
      this.caixa(g, w, h - 0.02, d, this.mat(0xe0e0e0, 0.35, { metalness: 0.4 }), 0, 0, 0);
      this.caixa(g, w, 0.02, d, this.mat(0x111111, 0.2), 0, h - 0.02, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.peca(g, new THREE.TorusGeometry(0.06, 0.008, 6, 16), this.mat(0x444444, 0.4), sx * w * 0.22, h + 0.004, sz * d * 0.22).rotation.x = Math.PI / 2;
    },
    bancada(g, w, d, h) {
      const base = this.mat(0xeeeae2, 0.6);
      this.caixa(g, w, h - 0.04, d - 0.03, base, 0, 0, -0.015);
      const n = Math.max(1, Math.round(w / 0.6));
      for (let i = 1; i < n; i++) this.caixa(g, 0.006, h - 0.1, 0.005, this.mat(0x9a958a, 0.6), -w / 2 + (w / n) * i, 0.05, d / 2 - 0.028);
      this.caixa(g, w + 0.02, 0.04, d + 0.01, this.mat(0x3c3c3c, 0.3), 0, h - 0.04, 0);
      if (w > 0.8) {
        this.caixa(g, 0.5, 0.005, 0.38, this.mat(0xb5b8bb, 0.2, { metalness: 0.8 }), w * 0.15, h + 0.001, 0);
        this.peca(g, new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), this.mat(0xb5b8bb, 0.2, { metalness: 0.8 }), w * 0.15, h + 0.14, -d / 2 + 0.06);
      }
    },
    tapete(g, w, d) {
      const t = this.peca(g, new THREE.BoxGeometry(w, 0.012, d), new THREE.MeshStandardMaterial({ map: JD.tex.tapete("#8f7f6e", Math.round(w * 10)), roughness: 1 }), 0, 0.006, 0);
      t.castShadow = false;
    },
    sanitario(g, w, d) {
      const m = this.mat(0xf7f7f5, 0.2);
      this.peca(g, new THREE.CylinderGeometry(w * 0.45, w * 0.35, 0.4, 16), m, 0, 0.2, d * 0.1).scale.z = 1.3;
      this.caixa(g, w, 0.35, 0.18, m, 0, 0.4, -d / 2 + 0.09);
    },
    churrasqueira(g, w, d, h) {
      this.caixa(g, w, h, d, this.mat(0xa0522d, 0.9), 0, 0, 0);
      this.caixa(g, w * 0.7, 0.4, 0.02, this.mat(0x111111, 0.9), 0, h * 0.55, d / 2);
    },
    generico(g, w, d, h) {
      this.peca(g, this.caixaRedonda(w, Math.max(0.05, h), d, 0.03), this.mat(0xb8afa2, 0.7), 0, 0, 0);
    },
  },

  // Mobília típica para cômodo que ainda não teve as fotos analisadas pela IA
  padraoDoTipo(tipo, L, P) {
    const cabe = (w, d) => w <= L - 0.3 && d <= P - 0.3;
    const lista = [];
    const add = (nome, parede, posicao, w, d, h) => { if (cabe(w, d)) lista.push({ nome, parede, posicao, larguraM: w, profundidadeM: d, alturaM: h }); };
    if (tipo === "sala") {
      const sw = Math.min(2.2, L * 0.55);
      add("sofá", "fundo", 0.5, sw, 0.9, 0.85); add("rack com tv", "frente", 0.5, Math.min(1.8, L * 0.5), 0.45, 0.5);
      if (P >= 3.2) { add("tapete", "centro", 0.5, Math.min(2.2, L * 0.55), Math.min(1.6, P * 0.35), 0.01); add("mesa de centro", "centro", 0.5, 0.9, 0.5, 0.4); }
    } else if (tipo === "quarto") {
      const cw = L >= 3 ? 1.4 : 0.9;
      add("cama", "fundo", 0.45, cw, 1.95, 0.55); add("criado-mudo", "fundo", 0.45 + (cw / 2 + 0.3) / L, 0.45, 0.4, 0.55);
      if (L >= 3) add("guarda-roupa", "esquerda", 0.35, Math.min(1.8, P * 0.5), 0.6, 2.1);
    } else if (tipo === "escritorio") {
      add("escrivaninha", "fundo", 0.4, Math.min(1.4, L * 0.5), 0.6, 0.75); add("estante", "direita", 0.6, Math.min(1.2, P * 0.4), 0.35, 1.8);
    } else if (tipo === "cozinha") {
      add("bancada com pia", "fundo", 0.42, Math.min(2.4, L - 1.1), 0.6, 0.9); add("geladeira", "fundo", 0.95 - 0.4 / L, 0.7, 0.7, 1.8);
      if (P >= 3) add("mesa", "centro", 0.5, Math.min(1.2, L * 0.4), 0.8, 0.76);
    } else if (tipo === "banheiro") {
      add("bancada com pia", "fundo", 0.3, Math.min(0.9, L * 0.45), 0.5, 0.85); add("vaso sanitário", "fundo", 0.8, 0.4, 0.65, 0.4);
    } else if (tipo === "varanda") {
      if (P >= 1.2) { add("mesinha", "centro", 0.5, 0.6, 0.6, 0.45); add("poltrona", "esquerda", 0.5, 0.7, 0.7, 0.8); }
    }
    return lista;
  },
};
