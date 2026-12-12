// Planta da casa: encaixa os ambientes como cômodos encostados, com paredes compartilhadas, portas e janelas.
// Coordenadas em metros, vista de cima: x para a direita, z para a "frente" (lado da câmera inicial).
// Cada ambiente pode ter:
//   casa:    { x, z }            centro fixado pelo usuário no modo "Mover cômodos"
//   vizinho: { id, lado }        "fica à direita/esquerda/frente/fundo de" outro cômodo (formulário do ambiente)
// Sem nada disso, o arranjo automático junta os cômodos de forma compacta, com a sala no meio
// e a varanda ou o quintal do lado de fora.
JD.casa = {
  PE_DIREITO: 2.6,
  ESPESSURA: 0.12,
  PRIORIDADE: { sala: 0, cozinha: 1, escritorio: 2, quarto: 3, banheiro: 4, varanda: 5, quintal: 6 },
  LADOS: { fundo: [0, -1], frente: [0, 1], esquerda: [-1, 0], direita: [1, 0] },
  COMPASSO: { N: 0, L: 90, S: 180, O: 270 },

  externo: (a) => a.interno === false || a.tipo === "varanda" || a.tipo === "quintal",

  // Retângulo de um cômodo pelo centro
  ret(c) { return { x0: c.x - c.L / 2, x1: c.x + c.L / 2, z0: c.z - c.P / 2, z1: c.z + c.P / 2 }; },
  sobrepoe(a, b, e = 0.02) { return a.x0 < b.x1 - e && b.x0 < a.x1 - e && a.z0 < b.z1 - e && b.z0 < a.z1 - e; },

  // Monta a planta completa: posições, portas, paredes, janelas, norte
  // opts.norte: norte medido (perfil.casaNorte, editor da planta); sem ele, o norte sai da orientação do cômodo principal
  montar(ambientes, opts = {}) {
    const cs = ambientes.map((a, i) => ({ a, i, L: Math.max(1, +a.largura || 3), P: Math.max(1, +a.profundidade || 3), ext: this.externo(a) }));
    this.posicionar(cs);
    const portas = this.portas(cs);
    const paredes = this.paredes(cs, portas);
    const norte = opts.norte != null && isFinite(opts.norte) ? +opts.norte : this.norte(cs, paredes);
    this.janelas(cs, paredes, norte);
    this.explicitas(cs, paredes, portas);
    const caixa = cs.reduce((b, c) => {
      const r = this.ret(c);
      return { x0: Math.min(b.x0, r.x0), x1: Math.max(b.x1, r.x1), z0: Math.min(b.z0, r.z0), z1: Math.max(b.z1, r.z1) };
    }, { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
    return { comodos: cs, portas, paredes, norte, caixa };
  },

  // ---------- Posicionamento ----------
  posicionar(cs) {
    const postos = [];
    // 1) fixados pelo usuário
    for (const c of cs) if (c.a.casa && isFinite(c.a.casa.x) && isFinite(c.a.casa.z)) { const q = this.encaixar(c, +c.a.casa.x, +c.a.casa.z, postos); c.x = q.x; c.z = q.z; c.fixo = true; postos.push(c); }
    const resto = cs.filter((c) => !c.fixo).sort((a, b) =>
      (this.PRIORIDADE[a.a.tipo] ?? 3) - (this.PRIORIDADE[b.a.tipo] ?? 3) || (a.ext - b.ext) || b.L * b.P - a.L * a.P);
    // 2) quem tem vizinho declarado entra depois do vizinho
    this._externoPendente = cs.some((c) => c.ext && !c.fixo);
    const fila = [];
    const pendentes = [...resto];
    let guarda = 0;
    while (pendentes.length && guarda++ < 200) {
      const k = pendentes.findIndex((c) => !c.a.vizinho || !cs.some((v) => v.a.id === c.a.vizinho.id && v !== c) ||
        postos.concat(fila).some((v) => v.a.id === c.a.vizinho.id) || !pendentes.some((v) => v.a.id === c.a.vizinho.id));
      fila.push(pendentes.splice(k < 0 ? 0 : k, 1)[0]);
    }
    for (const c of fila) {
      if (!postos.length) { c.x = 0; c.z = 0; postos.push(c); continue; }
      const viz = c.a.vizinho && postos.find((v) => v.a.id === c.a.vizinho.id);
      let melhor = viz ? this.melhorLugar(c, postos, [viz], c.a.vizinho.lado) : null;
      if (!melhor) melhor = this.melhorLugar(c, postos, postos, null);
      c.x = melhor.x; c.z = melhor.z; postos.push(c);
    }
  },

  // Testa encostar o cômodo c em cada lado dos cômodos "base", alinhado nas quinas e no meio
  melhorLugar(c, postos, bases, ladoFixo) {
    const sala = postos.find((p) => p.a.tipo === "sala") || postos[0];
    const xs = postos.flatMap((p) => { const r = this.ret(p); return [r.x0 + c.L / 2, r.x1 - c.L / 2]; });
    const zs = postos.flatMap((p) => { const r = this.ret(p); return [r.z0 + c.P / 2, r.z1 - c.P / 2]; });
    let melhor = null;
    for (const b of bases) {
      const r = this.ret(b);
      const lados = ladoFixo ? [ladoFixo] : ["direita", "esquerda", "frente", "fundo"];
      for (const lado of lados) {
        const cand = [];
        if (lado === "direita" || lado === "esquerda") {
          const x = lado === "direita" ? r.x1 + c.L / 2 : r.x0 - c.L / 2;
          for (const z of [b.z, r.z0 + c.P / 2, r.z1 - c.P / 2, ...zs]) if (Math.min(z + c.P / 2, r.z1) - Math.max(z - c.P / 2, r.z0) > 0.8) cand.push({ x, z, lado });
        } else {
          const z = lado === "frente" ? r.z1 + c.P / 2 : r.z0 - c.P / 2;
          for (const x of [b.x, r.x0 + c.L / 2, r.x1 - c.L / 2, ...xs]) if (Math.min(x + c.L / 2, r.x1) - Math.max(x - c.L / 2, r.x0) > 0.8) cand.push({ x, z, lado });
        }
        for (const k of cand) {
          const rr = this.ret({ ...c, x: k.x, z: k.z });
          if (postos.some((p) => this.sobrepoe(rr, this.ret(p)))) continue;
          const s = this.nota(c, rr, k.lado, postos, sala);
          if (!melhor || s < melhor.s) melhor = { x: k.x, z: k.z, s };
        }
      }
    }
    if (!melhor && ladoFixo) return null;
    if (!melhor) { // sem encaixe: põe à direita de tudo
      const x1 = Math.max(...postos.map((p) => this.ret(p).x1));
      melhor = { x: x1 + c.L / 2 + 0.5, z: 0 };
    }
    return melhor;
  },

  // Nota (menor = melhor): casa compacta, sem buracos, com proporção agradável, cômodos ligados à sala,
  // área externa do lado da frente e sem ficar entre dois cômodos
  nota(c, rr, lado, postos, sala) {
    const todos = postos.map((p) => this.ret(p)).concat([rr]);
    const x0 = Math.min(...todos.map((r) => r.x0)), x1 = Math.max(...todos.map((r) => r.x1));
    const z0 = Math.min(...todos.map((r) => r.z0)), z1 = Math.max(...todos.map((r) => r.z1));
    const w = x1 - x0, d = z1 - z0, area = w * d;
    const ocupada = postos.reduce((s, p) => s + p.L * p.P, 0) + c.L * c.P;
    let s = (area - ocupada) * 0.8 + area * 0.15 + Math.abs(Math.log(w / d)) * 10;
    const comSala = this.encosto(rr, this.ret(sala));
    s -= comSala * (c.ext ? 1.5 : 1.2);
    if (c.ext) {
      if (lado === "frente") s -= 10; else if (lado === "fundo") s += 3;
      const internos = postos.filter((p) => !p.ext && this.encosto(rr, this.ret(p)) > 0.1).length;
      if (internos > 1) s += 2.5 * (internos - 1);
    } else {
      // cômodo interno não deve ficar do lado de fora da varanda
      for (const p of postos) if (p.ext && this.encosto(rr, this.ret(p)) > 0.1) s += 4;
      // a frente da sala fica reservada para a varanda ou o quintal
      if (this._externoPendente) s += 2.5 * Math.max(0, rr.z1 - this.ret(sala).z1);
    }
    return s;
  },

  // Comprimento de parede encostada entre dois retângulos
  encosto(a, b, e = 0.03) {
    if (Math.abs(a.x1 - b.x0) < e || Math.abs(b.x1 - a.x0) < e) return Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
    if (Math.abs(a.z1 - b.z0) < e || Math.abs(b.z1 - a.z0) < e) return Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
    return 0;
  },

  // ---------- Portas ----------
  // Cada par de cômodos encostados (≥ 0,7 m de parede em comum) ganha uma passagem:
  // porta comum entre internos, porta de vidro de correr entre interno e externo, vão aberto entre externos.
  portas(cs) {
    const out = [];
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = this.ret(cs[i]), b = this.ret(cs[j]), e = 0.03;
      let seg = null;
      if (Math.abs(a.x1 - b.x0) < e || Math.abs(b.x1 - a.x0) < e) {
        const x = Math.abs(a.x1 - b.x0) < e ? a.x1 : a.x0, z0 = Math.max(a.z0, b.z0), z1 = Math.min(a.z1, b.z1);
        if (z1 - z0 >= 0.7) seg = { eixo: "x", em: x, de: z0, ate: z1 };
      } else if (Math.abs(a.z1 - b.z0) < e || Math.abs(b.z1 - a.z0) < e) {
        const z = Math.abs(a.z1 - b.z0) < e ? a.z1 : a.z0, x0 = Math.max(a.x0, b.x0), x1 = Math.min(a.x1, b.x1);
        if (x1 - x0 >= 0.7) seg = { eixo: "z", em: z, de: x0, ate: x1 };
      }
      if (!seg) continue;
      // cômodo levantado no editor (aberturas definidas): só vale a porta que a pessoa marcou
      const levantado = Array.isArray(cs[i].a.aberturas) || Array.isArray(cs[j].a.aberturas);
      if (levantado && cs[i].ext + cs[j].ext < 2) continue;
      const ext = cs[i].ext + cs[j].ext, len = seg.ate - seg.de;
      let tipo, w, centro;
      if (ext === 2) { tipo = "aberto"; w = len; centro = (seg.de + seg.ate) / 2; }
      else if (ext === 1) { tipo = "vidro"; w = Math.min(2.4, Math.max(0.9, len * 0.6)); centro = (seg.de + seg.ate) / 2; }
      else {
        tipo = "porta"; w = len >= 1.1 ? 0.8 : Math.max(0.6, len - 0.2);
        // porta perto de uma quina (sobra parede para móveis), do lado mais perto do centro da casa
        centro = seg.de + 0.15 + w / 2;
        if (len > 1.6) { const outro = seg.ate - 0.15 - w / 2; if (Math.abs(outro) < Math.abs(centro)) centro = outro; }
      }
      out.push({ ...seg, tipo, w, centro, a: cs[i], b: cs[j] });
    }
    return out;
  },

  // ---------- Paredes ----------
  // Cada lado de cada cômodo vira trechos de parede. O trecho compartilhado é desenhado uma vez só.
  // tipo: externa (fachada, alta), interna (divisória), guarda (guarda-corpo da varanda), cerca (quintal)
  paredes(cs, portas) {
    const out = [];
    const lados = (c) => {
      const r = this.ret(c);
      return [
        { lado: "fundo", eixo: "z", em: r.z0, de: r.x0, ate: r.x1, n: [0, -1] },
        { lado: "frente", eixo: "z", em: r.z1, de: r.x0, ate: r.x1, n: [0, 1] },
        { lado: "esquerda", eixo: "x", em: r.x0, de: r.z0, ate: r.z1, n: [-1, 0] },
        { lado: "direita", eixo: "x", em: r.x1, de: r.z0, ate: r.z1, n: [1, 0] },
      ];
    };
    const todos = cs.map((c) => lados(c).map((l) => ({ ...l, c })));
    for (let i = 0; i < cs.length; i++) {
      for (const l of todos[i]) {
        // pedaços deste lado encostados em outros cômodos
        const encostos = [];
        for (let j = 0; j < cs.length; j++) {
          if (j === i) continue;
          for (const o of todos[j]) {
            if (o.eixo !== l.eixo || Math.abs(o.em - l.em) > 0.03 || o.n[0] === l.n[0] && o.n[1] === l.n[1]) continue;
            const de = Math.max(l.de, o.de), ate = Math.min(l.ate, o.ate);
            if (ate - de > 0.05) encostos.push({ de, ate, j });
          }
        }
        encostos.sort((p, q) => p.de - q.de);
        // percorre o lado: trechos livres e trechos compartilhados
        let cur = l.de;
        const add = (de, ate, outro) => {
          if (ate - de < 0.05) return;
          const c = cs[i];
          let tipo;
          if (!outro) tipo = c.ext ? (c.a.tipo === "quintal" ? "cerca" : "guarda") : "externa";
          else {
            if (outro.i < i) return; // o outro cômodo já desenhou este trecho
            const ext = c.ext + outro.ext;
            tipo = ext === 2 ? null : ext === 1 ? "externa" : "interna";
            if (!tipo) return;
          }
          // normal para fora da casa: num trecho entre interno e externo aponta para o externo
          let n = l.n;
          if (outro && !c.ext && outro.ext) n = l.n; else if (outro && c.ext && !outro.ext) n = [-l.n[0], -l.n[1]];
          out.push({ eixo: l.eixo, em: l.em, de, ate, n, tipo, lado: l.lado, c, outro: outro || null, aberturas: [] });
        };
        for (const e of encostos) { add(cur, e.de, null); add(Math.max(cur, e.de), e.ate, cs[e.j]); cur = Math.max(cur, e.ate); }
        add(cur, l.ate, null);
      }
    }
    // portas recortam as paredes
    for (const p of portas) {
      if (p.tipo === "aberto") continue;
      const w = out.find((s) => s.eixo === p.eixo && Math.abs(s.em - p.em) < 0.03 && p.centro > s.de && p.centro < s.ate && s.outro);
      if (w) w.aberturas.push({ tipo: p.tipo, c: p.centro, w: Math.min(p.w, w.ate - w.de - 0.1), peitoril: 0, altura: p.tipo === "vidro" ? 2.2 : 2.1 });
    }
    return out;
  },

  // Rumo (graus, norte = 0, sentido horário) para onde aponta uma normal da planta, dado o norte da casa
  // norte: ângulo em graus do vetor "norte" medido a partir do -z (fundo), sentido horário visto de cima
  rumoDe(n, norte) { const a = Math.atan2(n[0], -n[1]) * 180 / Math.PI; return ((a - norte) % 360 + 360) % 360; },

  // Norte da casa: o cômodo principal tem a janela voltada para "orientacao" (formulário do ambiente).
  // A janela dele fica na parede da 1ª janela do modelo da IA ou no maior trecho de fachada (preferindo o fundo).
  norte(cs, paredes) {
    const prin = cs.filter((c) => !c.ext).sort((a, b) => (b.a.modelo?.janelas?.length ? 1 : 0) - (a.a.modelo?.janelas?.length ? 1 : 0) ||
      (this.PRIORIDADE[a.a.tipo] ?? 3) - (this.PRIORIDADE[b.a.tipo] ?? 3))[0] || cs[0];
    if (!prin) return 0;
    let lado = prin.a.modelo?.janelas?.[0]?.parede;
    if (!this.LADOS[lado]) {
      const fach = paredes.filter((s) => s.c === prin && s.tipo === "externa" && !s.outro);
      fach.sort((a, b) => (b.ate - b.de + (b.lado === "fundo" ? 0.5 : 0)) - (a.ate - a.de + (a.lado === "fundo" ? 0.5 : 0)));
      lado = fach[0]?.lado || "fundo";
    }
    prin.ladoJanela = lado;
    const alvo = this.COMPASSO[prin.a.orientacao] ?? 0;
    const n = this.LADOS[lado];
    const a = Math.atan2(n[0], -n[1]) * 180 / Math.PI; // ângulo da normal a partir do fundo
    return ((a - alvo) % 360 + 360) % 360;
  },

  // Janelas: as do modelo da IA (fotos) e, nos cômodos internos sem modelo, uma janela padrão na fachada
  // que fica voltada para a orientação informada (ou no maior trecho de fachada).
  janelas(cs, paredes, norte) {
    const ondeNoLado = (c, lado, t) => {
      const r = this.ret(c), tt = Math.min(0.95, Math.max(0.05, t ?? 0.5));
      if (lado === "fundo" || lado === "frente") return r.x0 + tt * c.L;
      return r.z1 - tt * c.P; // esquerda/direita: posicao 0 = frente
    };
    for (const c of cs) {
      if (c.ext || Array.isArray(c.a.aberturas)) continue; // levantado no editor: usa só as aberturas marcadas
      const doCom = paredes.filter((s) => s.c === c || (s.outro === c && s.tipo === "externa"));
      const fachadas = doCom.filter((s) => s.tipo === "externa" && (s.c === c ? !s.outro || s.outro.ext : true));
      const ladoDe = (s) => s.c === c ? s.lado : { fundo: "frente", frente: "fundo", esquerda: "direita", direita: "esquerda" }[s.lado];
      const jm = c.a.modelo?.janelas || [];
      const lista = jm.length ? jm : (() => {
        if (!fachadas.length) return [];
        const alvo = this.COMPASSO[c.a.orientacao];
        let s = c.ladoJanela && fachadas.find((f) => ladoDe(f) === c.ladoJanela && !f.outro);
        if (!s && alvo != null) s = fachadas.filter((f) => !f.outro && this.dif(this.rumoDe(f.n, norte), alvo) < 46).sort((a, b) => (b.ate - b.de) - (a.ate - a.de))[0];
        if (!s) s = fachadas.filter((f) => !f.outro).sort((a, b) => (b.ate - b.de) - (a.ate - a.de))[0];
        if (!s || s.ate - s.de < 1) return [];
        const largura = Math.min(c.a.tipo === "sala" ? 2 : 1.5, (s.ate - s.de) - 0.6);
        return [{ parede: ladoDe(s), _seg: s, _c: (s.de + s.ate) / 2, larguraM: largura, alturaM: c.a.tipo === "banheiro" ? 0.6 : 1.2, peitorilM: c.a.tipo === "banheiro" ? 1.5 : c.a.tipo === "sala" ? 0.9 : 1.0 }];
      })();
      for (const j of lista) {
        if (!this.LADOS[j.parede]) continue;
        const r = this.ret(c), n = this.LADOS[j.parede];
        const eixo = n[1] ? "z" : "x", em = n[1] ? (n[1] < 0 ? r.z0 : r.z1) : (n[0] < 0 ? r.x0 : r.x1);
        const pos = j._c ?? ondeNoLado(c, j.parede, j.posicao);
        const s = j._seg || doCom.find((q) => q.eixo === eixo && Math.abs(q.em - em) < 0.03 && pos > q.de && pos < q.ate && q.tipo === "externa");
        if (!s) continue; // janela cairia numa parede interna: ignora
        const w = Math.min(j.larguraM || 1.2, s.ate - s.de - 0.3);
        if (w < 0.4) continue;
        const cc = Math.min(s.ate - w / 2 - 0.1, Math.max(s.de + w / 2 + 0.1, pos));
        if (s.aberturas.some((o) => Math.abs(o.c - cc) < (o.w + w) / 2)) continue;
        const peit = Math.min(1.8, Math.max(0, j.peitorilM ?? 0.9)), alt = Math.min(this.PE_DIREITO - 0.2 - peit, Math.max(0.4, j.alturaM || 1.2));
        s.aberturas.push({ tipo: peit < 0.2 ? "janela-porta" : "janela", c: cc, w, peitoril: peit, altura: alt });
      }
    }
  },

  // Aberturas marcadas no editor da planta (ambiente.aberturas): entram exatamente onde a pessoa pôs.
  // Porta ou porta de vidro numa parede entre dois cômodos vira passagem (e entra na lista de portas, para os móveis desviarem).
  explicitas(cs, paredes, portas) {
    // portas primeiro (ligam os cômodos), janelas depois; janela que cairia numa divisória entre dois cômodos internos é ignorada
    for (const fase of ["porta", "janela"]) for (const c of cs) {
      if (!Array.isArray(c.a.aberturas)) continue;
      const r = this.ret(c);
      for (const ab of c.a.aberturas) {
        if ((ab.tipo === "janela") !== (fase === "janela")) continue;
        const n = this.LADOS[ab.parede]; if (!n) continue;
        const eixo = n[1] ? "z" : "x", em = n[1] ? (n[1] < 0 ? r.z0 : r.z1) : (n[0] < 0 ? r.x0 : r.x1);
        const t = Math.min(1, Math.max(0, ab.posicao ?? 0.5));
        const pos = eixo === "z" ? r.x0 + t * c.L : r.z1 - t * c.P;
        const s = paredes.find((q) => (q.c === c || q.outro === c) && q.eixo === eixo && Math.abs(q.em - em) < 0.03 && pos > q.de - 0.01 && pos < q.ate + 0.01);
        if (!s || s.tipo === "cerca") continue;
        if (fase === "janela" && s.tipo === "interna") continue;
        const w = Math.min(+ab.larguraM || 1, s.ate - s.de - 0.05);
        if (w < 0.3) continue;
        const cc = Math.min(s.ate - w / 2 - 0.02, Math.max(s.de + w / 2 + 0.02, pos));
        if (s.aberturas.some((o) => Math.abs(o.c - cc) < (o.w + w) / 2 - 0.01)) continue;
        if (ab.tipo === "porta" || ab.tipo === "vidro") {
          const tipo = ab.tipo === "vidro" ? "vidro" : "porta";
          s.aberturas.push({ tipo, c: cc, w, peitoril: 0, altura: tipo === "vidro" ? 2.2 : 2.1 });
          portas.push({ eixo, em, de: s.de, ate: s.ate, tipo, w, centro: cc, a: s.c, b: s.outro || s.c, marcada: true });
        } else {
          const peit = Math.min(1.8, Math.max(0, ab.peitorilM ?? 1)), alt = Math.min(this.PE_DIREITO - 0.2 - peit, Math.max(0.3, ab.alturaM || 1.2));
          s.aberturas.push({ tipo: peit < 0.2 ? "janela-porta" : "janela", c: cc, w, peitoril: peit, altura: alt });
        }
      }
    }
  },

  // Distância da planta (pos local ao centro do cômodo) até a janela ou porta de vidro mais próxima do cômodo levantado.
  // Devolve { tipo, distanciaM, lado, auto: true } no formato de planta.fonteLuz, ou null.
  luzDaPosicao(pos, a, norte) {
    if (!pos || !a || !Array.isArray(a.aberturas)) return null;
    const L = +a.largura || 3, P = +a.profundidade || 3, ang = { fundo: 0, direita: 90, frente: 180, esquerda: 270 };
    let melhor = null;
    for (const ab of a.aberturas) {
      if (ab.tipo !== "janela" && ab.tipo !== "vidro") continue;
      const t = Math.min(1, Math.max(0, ab.posicao ?? 0.5)), w = (+ab.larguraM || 1) / 2;
      let d;
      if (ab.parede === "fundo" || ab.parede === "frente") {
        const cx = -L / 2 + t * L, z = ab.parede === "fundo" ? -P / 2 : P / 2;
        d = Math.hypot(Math.max(0, Math.abs(pos.x - cx) - w), pos.z - z);
      } else {
        const cz = P / 2 - t * P, x = ab.parede === "esquerda" ? -L / 2 : L / 2;
        d = Math.hypot(Math.max(0, Math.abs(pos.z - cz) - w), pos.x - x);
      }
      if (!melhor || d < melhor.d) melhor = { d, ab };
    }
    if (!melhor) return null;
    const rumo = (((ang[melhor.ab.parede] ?? 0) - (norte || 0)) % 360 + 360) % 360;
    return { tipo: melhor.ab.tipo === "vidro" ? "porta" : "janela", distanciaM: +melhor.d.toFixed(2), lado: JD.sol.ponto8(rumo), auto: true };
  },

  dif: (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; },

  // ---------- Arraste de cômodos ----------
  // Encaixa o retângulo nas bordas dos outros (ímã de 35 cm) e empurra para fora se sobrepor
  encaixar(c, x, z, outros) {
    const ima = 0.35;
    let bx = x, bz = z, dx = ima, dz = ima;
    for (const o of outros) {
      const r = this.ret(o);
      for (const alvo of [r.x0 - c.L / 2, r.x1 + c.L / 2, r.x0 + c.L / 2, r.x1 - c.L / 2]) if (Math.abs(alvo - x) < dx) { dx = Math.abs(alvo - x); bx = alvo; }
      for (const alvo of [r.z0 - c.P / 2, r.z1 + c.P / 2, r.z0 + c.P / 2, r.z1 - c.P / 2]) if (Math.abs(alvo - z) < dz) { dz = Math.abs(alvo - z); bz = alvo; }
    }
    // tira sobreposição pelo menor caminho
    for (let k = 0; k < 6; k++) {
      const rr = this.ret({ ...c, x: bx, z: bz });
      const o = outros.find((q) => this.sobrepoe(rr, this.ret(q)));
      if (!o) break;
      const r = this.ret(o);
      const op = [[r.x0 - c.L / 2 - bx, 0], [r.x1 + c.L / 2 - bx, 0], [0, r.z0 - c.P / 2 - bz], [0, r.z1 + c.P / 2 - bz]]
        .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
      bx += op[0]; bz += op[1];
    }
    return { x: +bx.toFixed(2), z: +bz.toFixed(2) };
  },
};
