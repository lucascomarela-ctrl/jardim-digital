// Editor da planta da casa (vista de cima, em metros): levantamento preciso para o Jardim 3D.
// 1) Foto da planta baixa (folheto ou rascunho com medidas): a IA devolve cômodos, medidas, portas e janelas.
// 2) Correção à mão: arrastar cômodos (ímã nas paredes), medidas exatas e aberturas por parede.
// 3) Norte pela bússola: de pé no cômodo, celular apontado para uma parede, toque "Estou de frente".
// Grava em cada ambiente: casa {x,z}, largura, profundidade, aberturas [] (modo preciso: nada é presumido)
// e no perfil: casaNorte (graus do vetor norte a partir da parede de cima do desenho, sentido horário).
JD.editorCasa = {
  PAREDES: [["fundo", "De cima"], ["direita", "Da direita"], ["frente", "De baixo"], ["esquerda", "Da esquerda"]],
  ANGULO: { fundo: 0, direita: 90, frente: 180, esquerda: 270 }, // normal para fora, a partir da parede de cima
  ICONE: { janela: "🪟", porta: "🚪", vidro: "🔲" },
  NOME: { janela: "Janela", porta: "Porta", vidro: "Porta de vidro" },
  COR: { sala: "#e9dcc6", quarto: "#e6e0f0", cozinha: "#dfe9e4", banheiro: "#dce9f2", escritorio: "#efe3d3", varanda: "#d9e6c8", quintal: "#cfe3b8", outro: "#e8e4dc" },
  TIPOS: [["sala", "Sala"], ["quarto", "Quarto"], ["cozinha", "Cozinha"], ["banheiro", "Banheiro"], ["escritorio", "Escritório"], ["varanda", "Varanda"], ["quintal", "Quintal/jardim"], ["outro", "Outro (corredor, área de serviço)"]],

  abrir() {
    const app = JD.app, amb = app.dados.ambientes;
    const casa = JD.casa.montar(amb, { norte: app.perfil.casaNorte });
    // Ponto de partida: o que o 3D mostra hoje (posições, portas e janelas), para corrigir em vez de começar do zero
    this.comodos = casa.comodos.map((c) => ({
      id: c.a.id, nome: c.a.nome || "Ambiente", tipo: c.a.tipo || "sala", interno: c.a.interno !== false,
      L: c.L, P: c.P, x: c.x, z: c.z, aberturas: Array.isArray(c.a.aberturas) ? c.a.aberturas.map((o) => ({ ...o })) : this.aberturasDoLayout(c, casa),
    }));
    this.norte = casa.norte;
    this.sel = this.comodos[0]?.id || null;
    this.editando = null;
    app.modal(`
      <h2>📐 Planta da casa</h2>
      <p class="sub">Levante a casa uma vez e o 3D fica fiel: posição dos cômodos, medidas, portas e janelas. Arraste os cômodos no desenho; toque num cômodo para ajustar.</p>
      <div class="acoes" style="justify-content:flex-start;margin-top:8px">
        <label class="btn mini" style="position:relative;overflow:hidden">📷 Ler planta baixa<input type="file" accept="image/*" id="ec-foto" style="position:absolute;inset:0;opacity:0"></label>
        <button class="btn mini sec" id="ec-novo">＋ Cômodo</button>
      </div>
      <p class="sub" id="ec-info" style="margin-top:6px">Foto da planta do folheto do apartamento ou um rascunho à mão com as medidas de cada cômodo.</p>
      <div class="ec-desenho"><svg id="ec-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
      <div id="ec-painel"></div>
      <div class="acoes"><button class="btn sec" onclick="JD.app.fechar()">Cancelar</button><button class="btn" id="ec-salvar">Salvar planta</button></div>
    `);
    document.querySelector("#modal").classList.add("largo");
    const fechar = () => document.querySelector("#modal").classList.remove("largo");
    document.querySelector("#modal").addEventListener("close", fechar, { once: true });
    this.ligarDesenho();
    this.$("#ec-foto").onchange = (ev) => this.lerFoto(ev.target.files[0]);
    this.$("#ec-novo").onclick = () => this.novoComodo();
    this.$("#ec-salvar").onclick = () => this.salvar();
    this.desenhar(); this.painel();
  },

  $: (s) => document.querySelector(s),
  fmt: (m) => (Math.round(m * 100) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),

  // Converte as aberturas que o 3D calculou de volta para "posição na parede" de cada cômodo
  aberturasDoLayout(c, casa) {
    const r = JD.casa.ret(c), out = [];
    for (const s of casa.paredes) {
      if (s.c !== c && s.outro !== c) continue;
      for (const a of s.aberturas) {
        // de qual lado deste cômodo está essa parede
        let lado;
        if (s.eixo === "z") lado = Math.abs(s.em - r.z0) < 0.03 ? "fundo" : Math.abs(s.em - r.z1) < 0.03 ? "frente" : null;
        else lado = Math.abs(s.em - r.x0) < 0.03 ? "esquerda" : Math.abs(s.em - r.x1) < 0.03 ? "direita" : null;
        if (!lado) continue;
        if (s.c !== c && (a.tipo === "porta" || a.tipo === "vidro")) continue; // porta entre dois cômodos fica só no dono
        const posicao = lado === "fundo" || lado === "frente" ? (a.c - r.x0) / c.L : (r.z1 - a.c) / c.P;
        if (posicao < 0 || posicao > 1) continue;
        out.push({ parede: lado, tipo: a.tipo === "janela-porta" ? "vidro" : a.tipo, posicao: +posicao.toFixed(3), larguraM: +a.w.toFixed(2), alturaM: a.altura, peitorilM: a.peitoril });
      }
    }
    return out;
  },

  // ---------- Desenho ----------
  ligarDesenho() {
    const svg = this.$("#ec-svg");
    let arr = null;
    const metros = (ev) => { const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
    svg.addEventListener("pointerdown", (ev) => {
      const g = ev.target.closest("[data-id]"); if (!g) return;
      const c = this.comodos.find((x) => x.id === g.dataset.id); if (!c) return;
      const p = metros(ev);
      arr = { c, dx: c.x - p.x, dz: c.z - p.y, moveu: false, x0: ev.clientX, y0: ev.clientY, vb: svg.getAttribute("viewBox") };
      svg.setPointerCapture(ev.pointerId);
      if (this.sel !== c.id) { this.sel = c.id; this.editando = null; this.painel(); }
      this.desenhar(arr.vb);
    });
    svg.addEventListener("pointermove", (ev) => {
      if (!arr) return;
      if (!arr.moveu && Math.hypot(ev.clientX - arr.x0, ev.clientY - arr.y0) < 5) return;
      arr.moveu = true;
      const p = metros(ev), outros = this.comodos.filter((x) => x !== arr.c);
      const q = JD.casa.encaixar(arr.c, p.x + arr.dx, p.y + arr.dz, outros);
      arr.c.x = q.x; arr.c.z = q.z;
      this.desenhar(arr.vb); // mantém o enquadramento durante o arraste
    });
    const fim = () => { if (arr) { arr = null; this.desenhar(); } };
    svg.addEventListener("pointerup", fim); svg.addEventListener("pointercancel", fim);
  },

  desenhar(viewBox) {
    const svg = this.$("#ec-svg"); if (!svg) return;
    const cs = this.comodos;
    let x0 = -3, x1 = 3, z0 = -3, z1 = 3;
    if (cs.length) {
      x0 = Math.min(...cs.map((c) => c.x - c.L / 2)); x1 = Math.max(...cs.map((c) => c.x + c.L / 2));
      z0 = Math.min(...cs.map((c) => c.z - c.P / 2)); z1 = Math.max(...cs.map((c) => c.z + c.P / 2));
    }
    const m = 1.2;
    svg.setAttribute("viewBox", viewBox || `${x0 - m} ${z0 - m} ${x1 - x0 + 2 * m} ${z1 - z0 + 2 * m}`);
    const vb = svg.getAttribute("viewBox").split(" ").map(Number);
    const esc = JD.util.esc;
    let h = "";
    // grade de 1 m
    for (let x = Math.floor(vb[0]); x <= vb[0] + vb[2]; x++) h += `<line x1="${x}" y1="${vb[1]}" x2="${x}" y2="${vb[1] + vb[3]}" class="ec-grade"/>`;
    for (let z = Math.floor(vb[1]); z <= vb[1] + vb[3]; z++) h += `<line x1="${vb[0]}" y1="${z}" x2="${vb[0] + vb[2]}" y2="${z}" class="ec-grade"/>`;
    for (const c of cs) {
      const rx = c.x - c.L / 2, rz = c.z - c.P / 2, ext = c.tipo === "varanda" || c.tipo === "quintal" || !c.interno;
      h += `<g data-id="${c.id}" class="ec-comodo${c.id === this.sel ? " on" : ""}">
        <rect x="${rx}" y="${rz}" width="${c.L}" height="${c.P}" fill="${this.COR[c.tipo] || "#e8e4dc"}" class="${ext ? "ec-ext" : ""}"/>
        <text x="${c.x}" y="${c.z - 0.05}" class="ec-nome">${esc(c.nome)}</text>
        <text x="${c.x}" y="${c.z + 0.38}" class="ec-med">${this.fmt(c.L)} × ${this.fmt(c.P)} m</text></g>`;
      for (const a of c.aberturas || []) {
        const s = this.segmento(c, a);
        h += `<line x1="${s[0]}" y1="${s[1]}" x2="${s[2]}" y2="${s[3]}" class="ec-ab ec-${a.tipo}"/>`;
        if (a.tipo === "porta") { // arco de abrir, para dentro do cômodo
          const n = JD.casa.LADOS[a.parede], w = a.larguraM, ax = s[0], az = s[1];
          const bx = ax - n[0] * w, bz = az - n[1] * w;
          h += `<path d="M ${s[2]} ${s[3]} A ${w} ${w} 0 0 ${a.parede === "fundo" || a.parede === "direita" ? 1 : 0} ${bx} ${bz} L ${ax} ${az}" class="ec-arco"/>`;
        }
      }
    }
    // rosa dos ventos (norte da casa)
    const r = Math.min(vb[2], vb[3]) * 0.07, cx = vb[0] + vb[2] - r * 1.6, cz = vb[1] + r * 1.6, a = (this.norte * Math.PI) / 180;
    h += `<g transform="translate(${cx} ${cz}) rotate(${this.norte})"><circle r="${r * 1.2}" class="ec-bus"/><path d="M 0 ${-r} L ${r * 0.35} ${r * 0.4} L 0 ${r * 0.15} L ${-r * 0.35} ${r * 0.4} Z" fill="#e5484d"/>
      <text y="${-r * 1.35}" class="ec-n" style="font-size:${r * 0.7}px">N</text></g>`;
    void a;
    svg.innerHTML = h;
  },

  // Extremos da abertura em metros (coordenadas da planta)
  segmento(c, a) {
    const t = Math.min(1, Math.max(0, a.posicao ?? 0.5)), w = a.larguraM || 1;
    const x0 = c.x - c.L / 2, x1 = c.x + c.L / 2, z0 = c.z - c.P / 2, z1 = c.z + c.P / 2;
    if (a.parede === "fundo" || a.parede === "frente") { const z = a.parede === "fundo" ? z0 : z1, m = x0 + t * c.L; return [m - w / 2, z, m + w / 2, z]; }
    const x = a.parede === "esquerda" ? x0 : x1, m = z1 - t * c.P; return [x, m + w / 2, x, m - w / 2];
  },

  // ---------- Painel do cômodo selecionado ----------
  painel() {
    const el = this.$("#ec-painel"); if (!el) return;
    const c = this.comodos.find((x) => x.id === this.sel);
    if (!c) { el.innerHTML = `<p class="sub">Toque num cômodo do desenho.</p>`; return; }
    const esc = JD.util.esc, sel = (v, o) => o.map(([k, t]) => `<option value="${k}" ${v === k ? "selected" : ""}>${t}</option>`).join("");
    const bussola = JD.sensores && typeof DeviceOrientationEvent !== "undefined";
    el.innerHTML = `<div class="card">
      <div class="grade2">
        <label>Nome<input id="ec-nome" value="${esc(c.nome)}"></label>
        <label>Tipo<select id="ec-tipo">${sel(c.tipo, this.TIPOS)}</select></label>
        <label>Largura (m)<input id="ec-l" type="number" inputmode="decimal" step="0.05" min="0.8" value="${+c.L.toFixed(2)}"></label>
        <label>Profundidade (m)<input id="ec-p" type="number" inputmode="decimal" step="0.05" min="0.8" value="${+c.P.toFixed(2)}"></label>
      </div>
      <p class="sub" style="margin-top:8px">Largura = de um lado ao outro no desenho; profundidade = de cima para baixo.</p>
      ${this.PAREDES.map(([p, nome]) => {
        const lista = c.aberturas.map((a, i) => [a, i]).filter(([a]) => a.parede === p);
        return `<div class="ec-parede"><div class="linha"><b class="cresce">Parede ${nome.toLowerCase()} <span class="sub">(${this.fmt(p === "fundo" || p === "frente" ? c.L : c.P)} m)</span></b>
            ${bussola ? `<button class="btn mini sec" data-norte="${p}" title="Norte pela bússola">🧭</button>` : ""}</div>
          <div class="ec-chips">${lista.map(([a, i]) => `<button class="tag ec-chip${this.editando === i ? " on" : ""}" data-ab="${i}">${this.ICONE[a.tipo]} ${this.fmt(a.larguraM)} m</button>`).join("")}
            <button class="tag" data-add="${p}:janela">＋ 🪟</button><button class="tag" data-add="${p}:porta">＋ 🚪</button><button class="tag" data-add="${p}:vidro">＋ 🔲</button></div>
          ${lista.some(([, i]) => i === this.editando) ? this.formAbertura(c, c.aberturas[this.editando]) : ""}</div>`;
      }).join("")}
      <p class="sub" style="margin-top:8px">🪟 janela · 🚪 porta · 🔲 porta de vidro ou sacada. 🧭: fique dentro do cômodo, aponte o celular para essa parede e toque; a casa inteira gira para o norte certo.</p>
    </div>`;
    const atual = () => this.comodos.find((x) => x.id === this.sel);
    this.$("#ec-nome").oninput = (ev) => { atual().nome = ev.target.value || "Ambiente"; this.desenhar(); };
    this.$("#ec-tipo").onchange = (ev) => { const k = atual(); k.tipo = ev.target.value; k.interno = !["varanda", "quintal"].includes(k.tipo); this.desenhar(); };
    const medida = (campo, chave) => { this.$(campo).onchange = (ev) => { const v = parseFloat(String(ev.target.value).replace(",", ".")); if (v >= 0.8 && v <= 40) { atual()[chave] = v; this.desenhar(); this.painel(); } }; };
    medida("#ec-l", "L"); medida("#ec-p", "P");
    el.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => {
      const [parede, tipo] = b.dataset.add.split(":"), k = atual();
      k.aberturas.push({ parede, tipo, posicao: 0.5, larguraM: tipo === "porta" ? 0.8 : tipo === "vidro" ? 1.6 : 1.2, alturaM: tipo === "janela" ? 1.2 : 2.1, peitorilM: tipo === "janela" ? 1.0 : 0 });
      this.editando = k.aberturas.length - 1; this.desenhar(); this.painel();
    }));
    el.querySelectorAll("[data-ab]").forEach((b) => (b.onclick = () => { this.editando = this.editando === +b.dataset.ab ? null : +b.dataset.ab; this.painel(); }));
    el.querySelectorAll("[data-norte]").forEach((b) => (b.onclick = () => this.norteDaParede(b.dataset.norte)));
    const f = this.$("#ec-ab-form");
    if (f) {
      const a = atual().aberturas[this.editando], comp = a.parede === "fundo" || a.parede === "frente" ? atual().L : atual().P;
      const num = (s) => parseFloat(String(s).replace(",", "."));
      this.$("#ec-ab-tipo").onchange = (ev) => { a.tipo = ev.target.value; if (a.tipo !== "janela") { a.peitorilM = 0; a.alturaM = 2.1; } else if (!a.peitorilM) { a.peitorilM = 1; a.alturaM = 1.2; } this.desenhar(); this.painel(); };
      this.$("#ec-ab-w").onchange = (ev) => { const v = num(ev.target.value); if (v > 0.2 && v < comp) { a.larguraM = v; this.desenhar(); this.painel(); } };
      this.$("#ec-ab-d").oninput = (ev) => { const v = num(ev.target.value); if (v >= 0 && v <= comp) { a.posicao = +((v + a.larguraM / 2) / comp).toFixed(3); this.desenhar(); } };
      const pe = this.$("#ec-ab-pe"); if (pe) pe.onchange = (ev) => { const v = num(ev.target.value); if (v >= 0 && v < 2.2) { a.peitorilM = v; } };
      const al = this.$("#ec-ab-al"); if (al) al.onchange = (ev) => { const v = num(ev.target.value); if (v > 0.2 && v < 2.5) { a.alturaM = v; } };
      this.$("#ec-ab-del").onclick = () => { atual().aberturas.splice(this.editando, 1); this.editando = null; this.desenhar(); this.painel(); };
    }
  },

  formAbertura(c, a) {
    const comp = a.parede === "fundo" || a.parede === "frente" ? c.L : c.P;
    const dist = Math.max(0, a.posicao * comp - a.larguraM / 2);
    const canto = a.parede === "fundo" || a.parede === "frente" ? "do canto esquerdo" : "do canto de baixo";
    return `<div class="ec-form" id="ec-ab-form"><div class="grade2">
      <label>Tipo<select id="ec-ab-tipo">${Object.entries(this.NOME).map(([k, t]) => `<option value="${k}" ${a.tipo === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Largura (m)<input id="ec-ab-w" type="number" inputmode="decimal" step="0.05" value="${+a.larguraM.toFixed(2)}"></label>
      <label>Distância ${canto} (m)<input id="ec-ab-d" type="number" inputmode="decimal" step="0.05" value="${+dist.toFixed(2)}"></label>
      ${a.tipo === "janela" ? `<label>Peitoril (m)<input id="ec-ab-pe" type="number" inputmode="decimal" step="0.05" value="${+(a.peitorilM ?? 1).toFixed(2)}"></label>
      <label>Altura da janela (m)<input id="ec-ab-al" type="number" inputmode="decimal" step="0.05" value="${+(a.alturaM ?? 1.2).toFixed(2)}"></label>` : ""}
    </div><div class="acoes" style="margin-top:8px"><button class="btn mini sec" id="ec-ab-del">🗑️ Remover</button></div></div>`;
  },

  // Bússola: a câmera aponta para a parede, então a normal dessa parede (para fora) tem o rumo da câmera
  async norteDaParede(parede) {
    const info = this.$("#ec-info");
    const perm = await JD.sensores.iniciar();
    if (perm === "negada" || perm === "sem-sensor") { info.textContent = "Sem bússola neste aparelho (ou permissão negada). No iPhone: Ajustes › Safari › Movimento e orientação."; return; }
    info.textContent = "🧭 Segure o celular em pé, apontando para a parede…";
    const t0 = Date.now();
    while (Date.now() - t0 < 2500) {
      const g = JD.sensores.leitura(JD.app.perfil.local);
      if (g && g.rumo != null) {
        this.norte = ((this.ANGULO[parede] - g.rumo) % 360 + 360) % 360;
        info.textContent = `🧭 Parede ${this.PAREDES.find((p) => p[0] === parede)[1].toLowerCase()} voltada para ${JD.sol.nomePonto[JD.sol.ponto8(g.rumo)]} (${g.rumo}°). A casa toda foi girada.`;
        this.desenhar(); return;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    info.textContent = "A bússola não respondeu. Tente de novo segurando o celular em pé.";
  },

  novoComodo() {
    const cs = this.comodos, x1 = cs.length ? Math.max(...cs.map((c) => c.x + c.L / 2)) : 0;
    const c = { id: JD.util.id(), nome: "Novo cômodo", tipo: "quarto", interno: true, L: 3, P: 3, x: x1 + 1.5, z: cs[0]?.z || 0, aberturas: [], novo: true };
    const q = JD.casa.encaixar(c, c.x, c.z, cs); c.x = q.x; c.z = q.z;
    cs.push(c); this.sel = c.id; this.editando = null; this.desenhar(); this.painel();
  },

  // ---------- Foto da planta baixa ----------
  async lerFoto(arquivo) {
    if (!arquivo) return;
    const info = this.$("#ec-info");
    info.textContent = "🔎 Lendo a planta baixa…";
    try {
      const imagem = await JD.ia.reduzirImagem(arquivo, 1024);
      const r = await JD.ia.lerPlantaCasa(imagem, this.comodos.map((c) => ({ nome: c.nome, tipo: c.tipo })));
      if (!r.comodos?.length) { info.textContent = "Não encontrei cômodos nessa imagem. Tente uma foto de frente, com boa luz, pegando a planta inteira."; return; }
      const usados = new Set(), norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
      const novos = r.comodos.map((k) => {
        const tipo = this.TIPOS.some(([t]) => t === k.tipo) ? k.tipo : "outro";
        let c = this.comodos.find((x) => !usados.has(x.id) && norm(x.nome) === norm(k.nome)) || this.comodos.find((x) => !usados.has(x.id) && x.tipo === tipo && tipo !== "outro");
        const L = Math.max(0.8, +k.largura || 3), P = Math.max(0.8, +k.profundidade || 3);
        const base = { L, P, x: (+k.x || 0) + L / 2, z: (+k.z || 0) + P / 2, tipo, interno: !["varanda", "quintal"].includes(tipo),
          aberturas: (k.aberturas || []).filter((a) => JD.casa.LADOS[a.parede] && this.NOME[a.tipo]).map((a) => ({
            parede: a.parede, tipo: a.tipo, posicao: Math.min(1, Math.max(0, +a.posicao || 0.5)), larguraM: Math.max(0.4, +a.larguraM || 1),
            alturaM: a.tipo === "janela" ? 1.2 : 2.1, peitorilM: a.tipo === "janela" ? (k.tipo === "banheiro" ? 1.5 : 1.0) : 0 })) };
        if (c) { usados.add(c.id); return Object.assign(c, base); }
        return { id: JD.util.id(), nome: k.nome || "Cômodo", novo: true, ...base };
      });
      // cômodos que já existiam e não estão na planta ficam ao lado, para você encaixar
      const sobra = this.comodos.filter((c) => !usados.has(c.id));
      const x1 = Math.max(...novos.map((c) => c.x + c.L / 2));
      sobra.forEach((c, i) => { c.x = x1 + 1 + c.L / 2; c.z = i * 3.5; });
      this.comodos = [...novos, ...sobra];
      if (r.norteGraus != null && r.norteGraus >= 0) this.norte = ((+r.norteGraus % 360) + 360) % 360;
      this.sel = this.comodos[0].id; this.editando = null;
      info.innerHTML = `✅ ${novos.length} cômodo(s) lidos${r.demo ? " (demo)" : ""}. ${JD.util.esc(r.resumo || "")}${sobra.length ? `<br>${sobra.length} cômodo(s) seus não estavam na planta e ficaram à direita: arraste ou ignore.` : ""}${r.escalaConfiavel === false ? "<br>⚠️ A planta não tinha cotas: confira as medidas." : ""}`;
      this.desenhar(); this.painel();
    } catch (e) { info.textContent = "Falha ao ler a planta: " + e.message; }
  },

  // ---------- Salvar ----------
  async salvar() {
    const app = JD.app, botao = this.$("#ec-salvar");
    botao.disabled = true; botao.textContent = "Salvando…";
    try {
      for (const c of this.comodos) {
        let a = app.dados.ambientes.find((x) => x.id === c.id);
        if (!a) a = { id: c.id, luz: "luz indireta", coberto: false };
        Object.assign(a, { nome: c.nome, tipo: c.tipo, interno: c.interno, largura: +c.L.toFixed(2), profundidade: +c.P.toFixed(2),
          casa: { x: +c.x.toFixed(2), z: +c.z.toFixed(2) }, aberturas: c.aberturas });
        delete a.vizinho;
        // "Janela voltada para" sai da maior janela ou porta de vidro, já com o norte certo
        const maior = c.aberturas.filter((o) => o.tipo !== "porta").sort((p, q) => q.larguraM - p.larguraM)[0];
        if (maior) a.orientacao = JD.sol.ponto4(((this.ANGULO[maior.parede] - this.norte) % 360 + 360) % 360);
        else if (!a.orientacao) a.orientacao = "N";
        const novo = !app.dados.ambientes.some((x) => x.id === a.id);
        await JD.db.salvar("ambientes", app.limpa(a));
        if (novo) await JD.game.ganhar("ambiente", app.perfil);
      }
      app.perfil.casaNorte = +this.norte.toFixed(1);
      await JD.db.gravar("perfil", app.perfil);
      app.fechar(); await app.recarregar(); app.ir("jardim");
      JD.util.toast("Planta da casa salva");
    } catch (e) { botao.disabled = false; botao.textContent = "Salvar planta"; this.$("#ec-info").textContent = "Não salvou: " + e.message; }
  },
};
