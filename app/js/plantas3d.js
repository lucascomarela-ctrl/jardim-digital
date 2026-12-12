// Miniaturas 3D das plantas: vaso no material e diâmetro do cadastro e um modelo por espécie
// (costela-de-adão com folhas recortadas, espada-de-são-jorge com lâminas listradas, jiboia pendente etc.).
// Folhas são "cartões" curvos com textura desenhada no aparelho (JD.tex.FOLHAS), o que fica leve no iPhone.
// Espécies da IA sem modelo próprio caem no modelo da "forma" (JD.FORMAS).
JD.plantas3d = {
  ESCALA: 1.4, // exagero visual: plantas e vasos um pouco maiores que o real para ler bem no celular
  _geo: {}, _mat: {},

  // Modelo por espécie da base local; o resto vai pelo nome científico ou pela forma
  ALTURA: { monstera: 0.8, calathea: 0.5, "figueira-lira": 1.3, arvore: 1.2, espada: 0.65, zamioculca: 0.6, jiboia: 0.35, lirio: 0.5,
    clorofito: 0.3, orquidea: 0.4, babosa: 0.38, echeveria: 0.1, erva: 0.4, alecrim: 0.5, buxinho: 0.45, roseira: 0.6, samambaia: 0.45,
    palmeira: 1.1, capim: 0.4, cacto: 0.45, florifera: 0.4, "folhas-largas": 0.6, arbusto: 0.5 },

  modeloDe(esp) {
    if (esp.modelo3d) return esp.modelo3d;
    const t = `${esp.nome || ""} ${esp.cient || ""}`.toLowerCase();
    const regras = [[/monstera|costela/, "monstera"], [/calathea|goeppertia|maranta|ctenanthe/, "calathea"], [/lyrata|figueira-lira/, "figueira-lira"],
      [/sansevieria|trifasciata|espada/, "espada"], [/zamioculca/, "zamioculca"], [/epipremnum|jiboia|philodendron hederaceum|scindapsus/, "jiboia"],
      [/spathiphyllum|lírio-da-paz|lirio-da-paz|anthurium|antúrio/, "lirio"], [/chlorophytum|clorofito/, "clorofito"], [/orqu|phalaenopsis|dendrobium|cattleya/, "orquidea"],
      [/aloe|babosa|agave/, "babosa"], [/echeveria|graptopetalum|sedum|suculenta/, "echeveria"], [/rosmarinus|alecrim|lavand/, "alecrim"],
      [/ocimum|manjeric|hortel|mentha|salsa|cebolinha/, "erva"], [/buxus|buxinho/, "buxinho"], [/rosa |roseira|rosa sp/, "roseira"]];
    for (const [re, m] of regras) if (re.test(t)) return m;
    const porForma = { "folhas-largas": "folhas-largas", "folhas-espada": "espada", pendente: "jiboia", roseta: "echeveria", arbusto: "arbusto",
      arvore: "arvore", capim: "capim", cacto: "cacto", florifera: "florifera", palmeira: "palmeira", samambaia: "samambaia" };
    return porForma[esp.forma || JD.adivinharForma(t)] || "arbusto";
  },

  // ---------- Peças compartilhadas (geometria e material em cache) ----------
  // Cartão de folha: base na origem, cresce em +y, curva para +z (cai para fora) e forma uma calha (concha)
  cartao(curva, concha) {
    const k = `c:${curva.toFixed(2)}:${concha.toFixed(2)}`;
    if (this._geo[k]) return this._geo[k];
    const g = new THREE.PlaneGeometry(1, 1, 4, 8); g.translate(0, 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, curva * y * y + concha * (0.25 - x * x)); }
    g.computeVertexNormals();
    return (this._geo[k] = g);
  },

  matFolha(tipo, tint) {
    const k = `f:${tipo}:${tint.getHexString()}`;
    if (this._mat[k]) return this._mat[k];
    const map = JD.tex.folha(tipo);
    const m = new THREE.MeshStandardMaterial({ map, color: tint, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 });
    m._depth = this._mat["d:" + tipo] || (this._mat["d:" + tipo] = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide }));
    return (this._mat[k] = m);
  },

  matFlor(tipo, cor) {
    const k = `fl:${tipo}:${cor}`;
    if (this._mat[k]) return this._mat[k];
    const map = JD.tex.flor(tipo, cor);
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 });
    m._depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4 });
    return (this._mat[k] = m);
  },

  mat(cor, extra = {}) {
    const k = `m:${cor}:${JSON.stringify(extra)}`;
    return this._mat[k] || (this._mat[k] = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.8, ...extra }));
  },

  // ---------- Planta completa ----------
  criar(p, esp) {
    const g = new THREE.Group();
    let semente = [...String(p.id)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);
    const R = (a, b) => { semente = (semente * 1664525 + 1013904223) >>> 0; return a + (semente / 4294967296) * (b - a); };
    const diam = Math.min(120, Math.max(8, +p.vaso?.diametroCm || 20));
    const r = (diam / 200) * this.ESCALA;
    const vaso = this.vaso(g, p.vaso?.material || "plastico", r, p.vaso?.drenagem !== false, R);
    const modelo = this.modeloDe(esp);
    const fator = Math.min(1.7, Math.max(0.6, Math.sqrt(diam / 22)));
    const A = (esp.alturaM ? Math.min(2.2, Math.max(0.08, +esp.alturaM)) : this.ALTURA[modelo] || 0.5) * fator * this.ESCALA;
    // saúde: abaixo de 80 as folhas amarelam e caem um pouco
    const saude = Math.max(0, Math.min(100, p.saude ?? 80));
    const fraca = Math.max(0, (80 - saude) / 80);
    const tint = new THREE.Color(0xffffff).lerp(new THREE.Color(0xd9b24a), fraca * 0.85);
    const ctx = { g, R, y0: vaso.solo, r, A, tint, murcha: fraca * 0.6, esp, p };
    (this.MODELOS[modelo] || this.MODELOS.arbusto).call(this, ctx);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material._depth) o.customDepthMaterial = o.material._depth; } });
    JD.jardim3d.fundir(g);
    // área de toque invisível (alvo grande para o dedo)
    const alvo = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(0.22, r * 1.4), Math.max(0.22, r * 1.4), vaso.solo + A, 8), new THREE.MeshBasicMaterial({ visible: false }));
    alvo.position.y = (vaso.solo + A) / 2; alvo.castShadow = false; g.add(alvo);
    g.userData.raio = r; g.userData.altura = vaso.solo + A;
    return g;
  },

  // Vaso por material: plástico (grafite fosco), barro (terracota com borda), cerâmica (bojudo e esmaltado), canteiro (terra no chão)
  vaso(g, material, r, prato, R) {
    const add = (geo, m, y = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const V = (x, y) => new THREE.Vector2(x, y);
    if (material === "canteiro") {
      const rr = Math.max(0.25, r * 1.5);
      const solo = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr * 1.05, 0.05, 28), this.mat(0xffffff, { map: JD.tex.terra(), roughness: 1 }));
      solo.position.y = 0.025; solo.receiveShadow = true; g.add(solo);
      const pedra = new THREE.DodecahedronGeometry(1, 0);
      const n = Math.round(10 + rr * 20);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, s = 0.035 + R(0, 0.025);
        const o = add(pedra, this.mat([0x8d8a84, 0x77736c, 0xa19d95][i % 3], { flatShading: true }), s * 0.6);
        o.position.x = Math.cos(a) * rr; o.position.z = Math.sin(a) * rr; o.scale.set(s, s * 0.7, s * 1.2); o.rotation.y = R(0, 3);
      }
      return { solo: 0.05 };
    }
    let perfil, h, mat;
    if (material === "barro") {
      h = r * 1.6;
      perfil = [V(0, 0), V(r * 0.68, 0), V(r * 0.86, h * 0.78), V(r * 1.04, h * 0.79), V(r * 1.05, h), V(r * 0.93, h), V(r * 0.9, h * 0.86), V(0, h * 0.86)];
      mat = this.mat(0xffffff, { map: JD.tex.barro(), roughness: 0.95 });
    } else if (material === "ceramica") {
      h = r * 1.5;
      perfil = [V(0, 0), V(r * 0.55, 0), V(r * 0.6, h * 0.03), V(r * 0.92, h * 0.25), V(r * 1.0, h * 0.5), V(r * 0.93, h * 0.82), V(r * 0.86, h * 0.97), V(r * 0.88, h), V(r * 0.8, h), V(r * 0.78, h * 0.9), V(0, h * 0.9)];
      mat = this.mat(0xe9e3d6, { roughness: 0.22, metalness: 0.05 });
    } else {
      h = r * 1.55;
      perfil = [V(0, 0), V(r * 0.72, 0), V(r * 0.95, h * 0.9), V(r * 1.03, h * 0.91), V(r * 1.03, h), V(r * 0.95, h), V(r * 0.93, h * 0.9), V(0, h * 0.9)];
      mat = this.mat(0x2f3331, { roughness: 0.55 });
    }
    add(new THREE.LatheGeometry(perfil, 28), mat);
    const yTerra = perfil[perfil.length - 1].y + 0.005, rTerra = perfil[perfil.length - 2].x;
    const terra = new THREE.Mesh(new THREE.CircleGeometry(rTerra, 24), this.mat(0xffffff, { map: JD.tex.terra(), roughness: 1 }));
    terra.rotation.x = -Math.PI / 2; terra.position.y = yTerra; terra.receiveShadow = true; g.add(terra);
    if (prato && material !== "ceramica") {
      add(new THREE.CylinderGeometry(r * 0.95, r * 0.85, 0.03, 28), material === "barro" ? mat : this.mat(0x3a3e3c, { roughness: 0.5 }), 0.015);
      g.children[0].position.y = 0.03; terra.position.y += 0.03;
      return { solo: yTerra + 0.03 };
    }
    return { solo: yTerra };
  },

  // ---------- Ferramentas de montagem ----------
  // Folha num pivô: gira no eixo vertical (ang), inclina para fora (incl, 0 = em pé), curva (cai na ponta)
  folha(ctx, tipo, { x = 0, y, z = 0, ang, incl, comp, larg, curva = 0.15, concha = 0.15, torcao = 0, mat }) {
    const piv = new THREE.Group(); piv.position.set(x, y ?? ctx.y0, z); piv.rotation.order = "YXZ"; piv.rotation.set(incl, ang, 0);
    const m = new THREE.Mesh(this.cartao(Math.min(1.2, curva + ctx.murcha), concha), mat || this.matFolha(tipo, ctx.tint));
    m.scale.set(larg, comp, comp); m.rotation.y = torcao;
    piv.add(m); ctx.g.add(piv); return piv;
  },

  // Haste curva (pecíolo, caule, rama) entre três pontos
  haste(ctx, a, b, c, raio, cor = 0x4f7a34, seg = 6) {
    const curva = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b), new THREE.Vector3(...c));
    const o = new THREE.Mesh(new THREE.TubeGeometry(curva, seg, raio, 4), this.mat(cor));
    ctx.g.add(o); return o;
  },

  // Ponta de um pecíolo que sai do centro do vaso, sobe e abre para fora
  peciolo(ctx, ang, alt, raio, grossura, cor) {
    const ox = Math.sin(ang), oz = Math.cos(ang), y0 = ctx.y0;
    const fim = [ox * raio, y0 + alt, oz * raio];
    this.haste(ctx, [ox * ctx.r * 0.1, y0, oz * ctx.r * 0.1], [ox * raio * 0.2, y0 + alt * 0.8, oz * raio * 0.2], fim, grossura, cor);
    return fim;
  },

  // Tufo de cartões em domo (arbustos e copas): cada cartão aponta para fora do centro
  domo(ctx, tipo, { n, cx = 0, cy, cz = 0, raio, comp, larg, mat, curva = 0.2 }) {
    const ouro = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const yv = 1 - (i / (n - 1 || 1)) * 1.3, rad = Math.sqrt(Math.max(0, 1 - Math.min(1, yv) ** 2)), th = i * ouro;
      const px = Math.cos(th) * rad, pz = Math.sin(th) * rad, py = Math.max(-0.3, yv);
      const ang = Math.atan2(px, pz), incl = Math.acos(Math.max(-1, Math.min(1, py))) * 0.9 + ctx.R(-0.15, 0.15);
      this.folha(ctx, tipo, { x: cx + px * raio * 0.45, y: cy + py * raio * 0.45, z: cz + pz * raio * 0.45, ang, incl, comp: comp * ctx.R(0.8, 1.15), larg, curva, concha: 0.1, mat });
    }
  },

  // Flor em cartão virado para fora
  flor(ctx, tipo, cor, pos, ang, tam, incl = 1.2) {
    const piv = new THREE.Group(); piv.position.set(...pos); piv.rotation.order = "YXZ"; piv.rotation.set(incl, ang, 0);
    const m = new THREE.Mesh(this.cartao(0, 0.08), this.matFlor(tipo, cor));
    m.scale.set(tam, tam, tam); m.position.y = -tam / 2; piv.add(m); ctx.g.add(piv); return piv;
  },

  // ---------- Modelos ----------
  MODELOS: {
    monstera(c) {
      const n = Math.round(c.R(7, 10)), ouro = 2.4;
      for (let i = 0; i < n; i++) {
        const ang = i * ouro + c.R(-0.3, 0.3), alt = c.A * c.R(0.4, 0.85), raio = c.A * c.R(0.18, 0.42);
        const fim = this.peciolo(c, ang, alt, raio, 0.008 * this.ESCALA, 0x3f6f2e);
        const comp = c.A * c.R(0.4, 0.55);
        this.folha(c, "monstera", { x: fim[0], y: fim[1], z: fim[2], ang, incl: c.R(1.0, 1.45), comp, larg: comp * 0.95, curva: 0.28, concha: 0.12, torcao: c.R(-0.3, 0.3) });
      }
    },
    "folhas-largas"(c) {
      const n = Math.round(c.R(7, 10));
      for (let i = 0; i < n; i++) {
        const ang = i * 2.4, alt = c.A * c.R(0.35, 0.8), raio = c.A * c.R(0.15, 0.35);
        const fim = this.peciolo(c, ang, alt, raio, 0.006 * this.ESCALA, 0x3f6f2e);
        const comp = c.A * c.R(0.35, 0.5);
        this.folha(c, "coracao", { x: fim[0], y: fim[1], z: fim[2], ang, incl: c.R(0.9, 1.35), comp, larg: comp * 0.8, curva: 0.25, mat: this.matFolha("coracao", c.tint.clone().multiplyScalar(0.8)) });
      }
    },
    calathea(c) {
      const n = Math.round(c.R(8, 12));
      for (let i = 0; i < n; i++) {
        const ang = i * 2.4 + c.R(-0.2, 0.2), alt = c.A * c.R(0.3, 0.6), raio = c.A * c.R(0.05, 0.18);
        const fim = this.peciolo(c, ang, alt, raio, 0.005 * this.ESCALA, 0x6a4a5a);
        const comp = c.A * c.R(0.38, 0.5);
        this.folha(c, "calathea", { x: fim[0], y: fim[1], z: fim[2], ang, incl: c.R(0.35, 0.85), comp, larg: comp * 0.55, curva: 0.2, concha: 0.2 });
      }
    },
    "figueira-lira"(c) {
      const h = c.A * 0.78, inc = c.R(-0.08, 0.08);
      this.haste(c, [0, c.y0, 0], [inc * h, c.y0 + h * 0.5, 0], [inc * h * 1.5, c.y0 + h, 0], 0.014 * this.ESCALA, 0x6b5a3e);
      const n = Math.round(c.R(14, 18));
      for (let i = 0; i < n; i++) {
        const t = 0.35 + (i / n) * 0.65, ang = i * 2.4, y = c.y0 + h * t;
        const comp = c.A * c.R(0.2, 0.27) * (1.1 - t * 0.3);
        this.folha(c, "lira", { x: inc * h * 1.5 * t, y, z: 0, ang, incl: c.R(0.5, 1.1) - (t - 0.5) * 0.4, comp, larg: comp * 0.75, curva: 0.12, concha: 0.15, torcao: c.R(-0.4, 0.4) });
      }
    },
    arvore(c) {
      const h = c.A * 0.6;
      this.haste(c, [0, c.y0, 0], [0.02, c.y0 + h * 0.5, 0], [0, c.y0 + h, 0], 0.016 * this.ESCALA, 0x6b4a2f);
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1 + c.R(0, 1), x = Math.sin(a) * c.A * 0.18, z = Math.cos(a) * c.A * 0.18, y = c.y0 + h + c.A * c.R(0.05, 0.2);
        this.haste(c, [0, c.y0 + h * 0.85, 0], [x * 0.5, y - 0.05, z * 0.5], [x, y, z], 0.008 * this.ESCALA, 0x6b4a2f);
        this.domo(c, "ramo", { n: 14, cx: x, cy: y, cz: z, raio: c.A * 0.3, comp: c.A * 0.2, larg: c.A * 0.1 });
      }
    },
    espada(c) {
      const n = Math.round(c.R(7, 11));
      for (let i = 0; i < n; i++) {
        const ang = i * 2.4 + c.R(-0.3, 0.3), rr = c.r * c.R(0.05, 0.5);
        const comp = c.A * c.R(0.6, 1.0);
        this.folha(c, "espada", { x: Math.sin(ang) * rr, z: Math.cos(ang) * rr, ang, incl: c.R(0.04, 0.3), comp, larg: comp * 0.14, curva: 0.04, concha: 0.25, torcao: c.R(-1.2, 1.2) });
      }
    },
    zamioculca(c) {
      const n = Math.round(c.R(7, 10));
      for (let i = 0; i < n; i++) {
        const ang = i * 2.4 + c.R(-0.2, 0.2), comp = c.A * c.R(0.65, 1.0);
        this.folha(c, "zamio", { ang, incl: c.R(0.15, 0.55), comp, larg: comp * 0.55, curva: 0.12, concha: 0.1, torcao: c.R(-0.5, 0.5) });
      }
    },
    jiboia(c) {
      // tufo no vaso
      for (let i = 0; i < 9; i++) {
        const ang = i * 2.4, fim = this.peciolo(c, ang, c.A * c.R(0.25, 0.7), c.r * c.R(0.2, 0.6), 0.004 * this.ESCALA, 0x6a8a3a);
        const comp = c.A * c.R(0.35, 0.45);
        this.folha(c, "coracao", { x: fim[0], y: fim[1], z: fim[2], ang, incl: c.R(0.9, 1.4), comp, larg: comp * 0.8, curva: 0.2 });
      }
      // ramas que caem pela borda do vaso e se espalham no chão
      const ramas = Math.round(c.R(4, 6));
      for (let k = 0; k < ramas; k++) {
        const ang = (k / ramas) * Math.PI * 2 + c.R(-0.3, 0.3), ox = Math.sin(ang), oz = Math.cos(ang);
        const L = c.r + c.A * c.R(0.8, 1.6);
        const pts = [[0, c.y0 + 0.02, 0], [ox * c.r * 1.05, c.y0 + 0.03, oz * c.r * 1.05], [ox * (c.r * 1.25), c.y0 * 0.4, oz * (c.r * 1.25)], [ox * L * 0.7 + oz * 0.08, 0.02, oz * L * 0.7 - ox * 0.08], [ox * L, 0.02, oz * L]]
          .map((q) => new THREE.Vector3(...q));
        const curva = new THREE.CatmullRomCurve3(pts);
        c.g.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 16, 0.004 * this.ESCALA, 4), this.mat(0x6a8a3a)));
        const nf = Math.round(L / (0.07 * this.ESCALA));
        for (let i = 1; i <= nf; i++) {
          const t = i / (nf + 1), q = curva.getPoint(t), lado = i % 2 ? 1 : -1;
          const comp = c.A * 0.32 * (1.1 - t * 0.5);
          this.folha(c, "coracao", { x: q.x, y: q.y + 0.005, z: q.z, ang: ang + lado * 1.2, incl: q.y > 0.05 ? 1.9 : 1.45, comp, larg: comp * 0.8, curva: 0.1 });
        }
      }
    },
    lirio(c) {
      const n = Math.round(c.R(10, 13));
      for (let i = 0; i < n; i++) {
        const ang = i * 2.4 + c.R(-0.2, 0.2), fim = this.peciolo(c, ang, c.A * c.R(0.25, 0.5), c.A * c.R(0.08, 0.2), 0.004 * this.ESCALA, 0x2f6a34);
        const comp = c.A * c.R(0.38, 0.5);
        this.folha(c, "lanca", { x: fim[0], y: fim[1], z: fim[2], ang, incl: c.R(0.5, 1.0), comp, larg: comp * 0.42, curva: 0.3, concha: 0.2 });
      }
      const flores = Math.round(c.R(2, 4)), cor = c.esp.corFlor ?? 0xf6f6ef;
      for (let i = 0; i < flores; i++) {
        const ang = i * 2.1 + 0.5, h = c.A * c.R(0.85, 1.1), ox = Math.sin(ang) * c.A * 0.1, oz = Math.cos(ang) * c.A * 0.1;
        this.haste(c, [0, c.y0, 0], [ox * 0.5, c.y0 + h * 0.6, oz * 0.5], [ox, c.y0 + h, oz], 0.003 * this.ESCALA, 0x3f7a3a);
        const tam = c.A * 0.2;
        this.flor(c, "espata", cor, [ox, c.y0 + h + tam * 0.9, oz], ang, tam, 0.35);
        const esp = new THREE.Mesh(new THREE.CylinderGeometry(0.006 * this.ESCALA, 0.008 * this.ESCALA, tam * 0.4, 6), this.mat(0xefe3b0));
        esp.position.set(ox + Math.sin(ang) * 0.012, c.y0 + h + tam * 0.25, oz + Math.cos(ang) * 0.012); c.g.add(esp);
      }
    },
    clorofito(c) {
      const n = Math.round(c.R(24, 30));
      for (let i = 0; i < n; i++) {
        const ang = i * 2.4 + c.R(-0.2, 0.2), comp = c.A * c.R(0.8, 1.3);
        this.folha(c, "fita", { ang, incl: c.R(0.35, 1.2), comp, larg: 0.022 * this.ESCALA, curva: c.R(0.5, 0.9), concha: 0.02, torcao: c.R(-0.4, 0.4) });
      }
      // estolões com mudinhas penduradas
      for (let k = 0; k < 2; k++) {
        const ang = k * 3 + c.R(0, 1), ox = Math.sin(ang), oz = Math.cos(ang), L = c.r + c.A * 1.2;
        const fim = [ox * L, Math.max(0.06, c.y0 * 0.5), oz * L];
        this.haste(c, [0, c.y0 + 0.02, 0], [ox * L * 0.6, c.y0 + c.A * 0.6, oz * L * 0.6], fim, 0.003 * this.ESCALA, 0xc9c79a, 10);
        for (let i = 0; i < 7; i++) this.folha(c, "fita", { x: fim[0], y: fim[1], z: fim[2], ang: i * 0.9, incl: c.R(0.6, 1.2), comp: c.A * 0.35, larg: 0.016 * this.ESCALA, curva: 0.6, concha: 0 });
      }
    },
    orquidea(c) {
      const n = Math.round(c.R(4, 6));
      for (let i = 0; i < n; i++) {
        const ang = (i % 2 ? Math.PI : 0) + c.R(-0.4, 0.4), comp = c.A * c.R(0.38, 0.5);
        this.folha(c, "orquideaFolha", { y: c.y0 + 0.01 + i * 0.008, ang, incl: c.R(1.1, 1.4), comp, larg: comp * 0.42, curva: 0.25, concha: 0.18 });
      }
      // tutor e haste floral em arco, com flores na ponta
      const cor = c.esp.corFlor ?? 0xe58fc4, h = c.A * 1.4, ang = c.R(0, 6);
      const tutor = new THREE.Mesh(new THREE.CylinderGeometry(0.003 * this.ESCALA, 0.003 * this.ESCALA, h * 0.75, 4), this.mat(0x9a8a6a));
      tutor.position.y = c.y0 + h * 0.375; c.g.add(tutor);
      const ox = Math.sin(ang), oz = Math.cos(ang);
      const curva = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, c.y0, 0), new THREE.Vector3(0, c.y0 + h * 1.05, 0), new THREE.Vector3(ox * c.A * 0.45, c.y0 + h * 0.8, oz * c.A * 0.45));
      c.g.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 10, 0.003 * this.ESCALA, 4), this.mat(0x4f6a3a)));
      const nf = Math.round(c.R(5, 8));
      for (let i = 0; i < nf; i++) {
        const q = curva.getPoint(0.55 + (i / nf) * 0.45), tam = c.A * 0.2;
        this.flor(c, "orquidea", cor, [q.x, q.y - 0.01, q.z], ang + (i % 2 ? 0.5 : -0.5), tam, 1.45);
      }
    },
    babosa(c) {
      const geo = this._geo.babosa || (this._geo.babosa = (() => {
        const g = new THREE.BoxGeometry(1, 1, 1, 2, 10, 1); g.translate(0, 0.5, 0);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i), x = p.getX(i), z = p.getZ(i), t = (1 - y) ** 0.9;
          p.setX(i, x * t); p.setZ(i, z * t * 0.35 + x * x * 0.5 * t + 0.3 * y * y);
        }
        g.computeVertexNormals(); return g;
      })());
      const n = Math.round(c.R(10, 15));
      for (let i = 0; i < n; i++) {
        const ang = i * 2.4, comp = c.A * c.R(0.7, 1.05), piv = new THREE.Group();
        piv.position.y = c.y0; piv.rotation.order = "YXZ"; piv.rotation.set(c.R(0.25, 1.0) + (i < 4 ? -0.15 : 0), ang, 0);
        const m = new THREE.Mesh(geo, this.mat(new THREE.Color(0x7ea67a).multiply(c.tint).getHex(), { roughness: 0.45 }));
        m.scale.set(comp * 0.2, comp, comp * 0.2); piv.add(m); c.g.add(piv);
      }
    },
    echeveria(c) {
      const geo = this._geo.eche || (this._geo.eche = (() => {
        const g = new THREE.SphereGeometry(0.5, 10, 8); g.scale(0.45, 1, 0.16); g.translate(0, 0.5, 0);
        const p = g.attributes.position, cores = [];
        const base = new THREE.Color(0x9cc3b0), ponta = new THREE.Color(0xd98a9a);
        for (let i = 0; i < p.count; i++) { const k = Math.max(0, (p.getY(i) - 0.75) / 0.25); const cc = base.clone().lerp(ponta, k); cores.push(cc.r, cc.g, cc.b); }
        g.setAttribute("color", new THREE.Float32BufferAttribute(cores, 3)); g.computeVertexNormals(); return g;
      })());
      const mat = this._mat.eche || (this._mat.eche = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
      const rosetas = c.r > 0.12 ? Math.round(c.R(2, 4)) : 1;
      for (let k = 0; k < rosetas; k++) {
        const ox = k ? Math.sin(k * 2.2) * c.r * 0.5 : 0, oz = k ? Math.cos(k * 2.2) * c.r * 0.5 : 0, esc = k ? 0.7 : 1;
        for (const [n, incl, comp] of [[13, 1.35, 1], [10, 1.0, 0.85], [7, 0.6, 0.65], [4, 0.25, 0.45]]) {
          for (let i = 0; i < n; i++) {
            const piv = new THREE.Group(); piv.position.set(ox, c.y0, oz); piv.rotation.order = "YXZ"; piv.rotation.set(incl, (i / n) * Math.PI * 2 + n, 0);
            const m = new THREE.Mesh(geo, mat); const L = Math.max(0.05, c.A * 0.9) * comp * esc; m.scale.set(L, L, L); piv.add(m); c.g.add(piv);
          }
        }
      }
    },
    cacto(c) {
      const geo = (h, r) => {
        const g = new THREE.CylinderGeometry(r, r * 1.05, h, 32, 8, false); const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), k = 1 + 0.12 * Math.cos(a * 8);
          const topo = y > h / 2 - r ? Math.sqrt(Math.max(0.05, 1 - ((y - (h / 2 - r)) / r) ** 2)) : 1;
          p.setX(i, x * k * topo); p.setZ(i, z * k * topo);
        }
        g.computeVertexNormals(); g.translate(0, h / 2, 0); return g;
      };
      const mat = this.mat(new THREE.Color(0x4f8a4a).multiply(c.tint).getHex(), { roughness: 0.7 });
      const h = c.A, r = Math.max(0.03, c.r * 0.45);
      const corpo = new THREE.Mesh(geo(h, r), mat); corpo.position.y = c.y0; c.g.add(corpo);
      for (const s of [-1, 1]) {
        const braco = new THREE.Mesh(geo(h * 0.35, r * 0.6), mat);
        braco.position.set(s * r * 1.4, c.y0 + h * c.R(0.35, 0.55), 0); c.g.add(braco);
        const liga = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, r * 1.4, 10), mat);
        liga.rotation.z = Math.PI / 2; liga.position.set(s * r * 0.75, braco.position.y + r * 0.2, 0); c.g.add(liga);
      }
    },
    erva(c) { // manjericão e outras ervas: folhas largas e claras
      this.domo(c, "ramo", { n: 22, cy: c.y0 + c.A * 0.35, raio: c.A * 0.9, comp: c.A * 0.55, larg: c.A * 0.32, mat: this.matFolha("ramo", c.tint.clone().lerp(new THREE.Color(0xc8f0a0), 0.35)) });
    },
    arbusto(c) {
      for (let k = 0; k < 4; k++) { const a = k * 1.6; this.haste(c, [0, c.y0, 0], [Math.sin(a) * 0.03, c.y0 + c.A * 0.3, Math.cos(a) * 0.03], [Math.sin(a) * c.A * 0.15, c.y0 + c.A * 0.55, Math.cos(a) * c.A * 0.15], 0.005 * this.ESCALA, 0x5a4a2a); }
      this.domo(c, "ramo", { n: 26, cy: c.y0 + c.A * 0.55, raio: c.A * 0.9, comp: c.A * 0.45, larg: c.A * 0.25 });
      if (c.esp.corFlor != null) for (let i = 0; i < 6; i++) { const a = i * 2.4; this.flor(c, "cinco", c.esp.corFlor, [Math.sin(a) * c.A * 0.3, c.y0 + c.A * c.R(0.7, 0.95), Math.cos(a) * c.A * 0.3], a, c.A * 0.13, 0.9); }
    },
    buxinho(c) {
      this.domo(c, "ramo", { n: 40, cy: c.y0 + c.A * 0.5, raio: c.A * 0.95, comp: c.A * 0.32, larg: c.A * 0.2, curva: 0.05, mat: this.matFolha("ramo", c.tint.clone().multiplyScalar(0.72)) });
    },
    alecrim(c) {
      const n = 22;
      for (let i = 0; i < n; i++) this.folha(c, "agulha", { ang: i * 2.4, incl: c.R(0.05, 0.6), comp: c.A * c.R(0.7, 1.05), larg: c.A * 0.18, curva: 0.08, concha: 0, torcao: c.R(-1, 1) });
    },
    roseira(c) {
      this.MODELOS.arbusto.call(this, { ...c, esp: { ...c.esp, corFlor: null } });
      const cor = c.esp.corFlor ?? 0xd8344a;
      for (let i = 0; i < 5; i++) {
        const a = i * 2.4, x = Math.sin(a) * c.A * 0.25, z = Math.cos(a) * c.A * 0.25, y = c.y0 + c.A * c.R(0.85, 1.1);
        this.flor(c, "rosa", cor, [x, y, z], a, c.A * 0.17, 0.5);
        this.flor(c, "rosa", cor, [x, y, z], a + 1.57, c.A * 0.17, 0.5);
      }
    },
    samambaia(c) {
      const n = Math.round(c.R(16, 22));
      for (let i = 0; i < n; i++) {
        const ang = i * 2.4 + c.R(-0.2, 0.2), comp = c.A * c.R(0.75, 1.15);
        this.folha(c, "fronde", { ang, incl: c.R(0.55, 1.15), comp, larg: comp * 0.38, curva: c.R(0.45, 0.75), concha: 0.05, torcao: c.R(-0.3, 0.3) });
      }
    },
    palmeira(c) {
      for (const [dx, dz, h] of [[0, 0, 0.75], [0.15, 0.1, 0.58], [-0.12, 0.12, 0.45]]) {
        const top = [dx * c.A * 0.3, c.y0 + c.A * h, dz * c.A * 0.3];
        this.haste(c, [dx * c.r, c.y0, dz * c.r], [top[0] * 0.6, top[1] * 0.7, top[2] * 0.6], top, 0.006 * this.ESCALA, 0x6a7a3a);
        for (let i = 0; i < 6; i++) this.folha(c, "palma", { x: top[0], y: top[1], z: top[2], ang: i * 1.05 + h * 3, incl: c.R(0.6, 1.1), comp: c.A * 0.45, larg: c.A * 0.22, curva: 0.4, concha: 0.05 });
      }
    },
    capim(c) {
      for (let i = 0; i < 30; i++) this.folha(c, "capim", { ang: i * 2.4, incl: c.R(0.1, 0.9), comp: c.A * c.R(0.7, 1.1), larg: 0.02 * this.ESCALA, curva: 0.4, concha: 0 });
    },
    florifera(c) {
      for (let i = 0; i < 7; i++) {
        const ang = i * 2.4, comp = c.A * c.R(0.4, 0.55);
        this.folha(c, "lanca", { ang, incl: c.R(0.6, 1.1), comp, larg: comp * 0.4, curva: 0.3 });
      }
      const cor = c.esp.corFlor ?? 0xf2c14e;
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7, h = c.A * c.R(0.8, 1.1), x = Math.sin(a) * c.A * 0.15, z = Math.cos(a) * c.A * 0.15;
        this.haste(c, [0, c.y0, 0], [x * 0.5, c.y0 + h * 0.6, z * 0.5], [x, c.y0 + h, z], 0.003 * this.ESCALA, 0x3f7a3a);
        this.flor(c, "cinco", cor, [x, c.y0 + h + 0.005, z], a, c.A * 0.2, 0.9);
      }
    },
  },
};
