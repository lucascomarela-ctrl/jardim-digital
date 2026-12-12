// Vistoria por fotos: o 3D se monta sozinho, sem desenhar planta.
// Em cada cômodo a pessoa fica de pé no meio e fotografa as paredes girando para a direita (uma foto por parede).
// - A bússola grava para onde cada foto aponta: isso orienta as paredes e dá o norte da casa.
// - A IA lê cada parede: largura, janelas, portas, portas de vidro, móveis e para qual cômodo cada porta leva.
// - As portas ligam os cômodos: quem é vizinho de quem e de que lado (JD.vistoria.montarCasa).
// O editor da planta (js/editorCasa.js) fica só como ajuste opcional.
JD.vistoria = {
  ORDEM: ["fundo", "direita", "frente", "esquerda"], // girando para a direita, a partir da 1ª parede
  ANGULO: { fundo: 0, direita: 90, frente: 180, esquerda: 270 },
  TIPOS: [["sala", "Sala"], ["quarto", "Quarto"], ["cozinha", "Cozinha"], ["banheiro", "Banheiro"], ["escritorio", "Escritório"], ["varanda", "Varanda"], ["quintal", "Quintal/jardim"], ["outro", "Outro (corredor, área de serviço)"]],
  PAREDES_FOTO: [["p1", "🧱 Parede 1", "comece pela parede da janela principal"], ["p2", "🧱 Parede 2", "gire para a direita"],
    ["p3", "🧱 Parede 3", "continue girando para a direita"], ["p4", "🧱 Parede 4", "a última, antes de voltar à primeira"]],

  // ---------- Lista de cômodos ----------
  abrir() {
    const app = JD.app, esc = JD.util.esc, amb = app.dados.ambientes;
    const feitos = amb.filter((a) => a.vistoria).length;
    app.modal(`
      <h2>📸 Montar a casa pelas fotos</h2>
      <p class="sub">Em cada cômodo, fique de pé no meio e tire uma foto de cada parede, girando para a direita. A IA mede as paredes, acha janelas e portas e liga os cômodos pelas portas. A bússola acerta a direção de cada parede.</p>
      <p class="sub" style="margin-top:6px"><b>${feitos} de ${amb.length}</b> cômodo(s) fotografados.</p>
      ${amb.map((a) => `<div class="card linha" style="cursor:pointer" onclick="JD.vistoria.abrirComodo('${a.id}')">
        <div class="thumb">${a.vistoria ? "✅" : a.interno === false ? "🌤️" : "🏠"}</div>
        <div class="cresce"><b>${esc(a.nome || "Ambiente")}</b><br><span class="sub">${a.vistoria ? `${a.vistoria.paredes.length} paredes · ${JD.util.dataBR(a.vistoria.data)}` : "falta fotografar"}</span></div>
        <span class="tag">${a.vistoria ? "Refazer" : "Fotografar"}</span></div>`).join("")}
      <div class="acoes" style="justify-content:flex-start"><button class="btn sec" onclick="JD.vistoria.abrirComodo()">＋ Outro cômodo</button></div>
      <div class="acoes"><button class="btn" onclick="JD.app.fechar(); JD.app.ir('jardim')">Ver no 3D</button></div>
    `);
  },

  // ---------- Um cômodo ----------
  abrirComodo(id) {
    const app = JD.app, esc = JD.util.esc;
    const a = app.dados.ambientes.find((x) => x.id === id) || { id: JD.util.id(), nome: "", tipo: "sala", interno: true, luz: "luz indireta", largura: 3, profundidade: 3, _novo: true };
    const sel = (v, o) => o.map(([k, t]) => `<option value="${k}" ${v === k ? "selected" : ""}>${t}</option>`).join("");
    app.modal(`
      <h2>📸 ${a._novo ? "Novo cômodo" : esc(a.nome)}</h2>
      <p class="sub">De pé no meio do cômodo, com o celular em pé. Pegue a parede inteira, de canto a canto, com um pouco do chão e do teto. Varanda ou cômodo pequeno: 2 ou 3 fotos bastam.</p>
      <div class="grade2">
        <label>Nome<input id="vs-nome" value="${esc(a.nome || "")}" placeholder="ex.: Sala"></label>
        <label>Tipo<select id="vs-tipo">${sel(a.tipo || "sala", this.TIPOS)}</select></label>
      </div>
      ${app.slotsFotos("vs", this.PAREDES_FOTO)}
      <div id="vs-info" class="sub" style="margin-top:8px"></div>
      <div class="acoes"><button class="btn sec" onclick="JD.vistoria.abrir()">Voltar</button><button class="btn" id="vs-ok" disabled>🔎 Montar este cômodo</button></div>
    `);
    const coleta = app.ligarSlots("vs", this.PAREDES_FOTO, () => {
      const n = Object.keys(coleta).length;
      this.$("#vs-ok").disabled = n < 2;
      const semRumo = Object.values(coleta).some((f) => f.geo?.rumo == null);
      this.$("#vs-info").textContent = n < 2 ? "Tire pelo menos 2 fotos." : semRumo ? "Alguma foto ficou sem bússola: vale a ordem das fotos (girando para a direita)." : `${n} paredes com direção da bússola.`;
    });
    this.$("#vs-ok").onclick = () => this.analisar(a, coleta);
  },

  $: (s) => document.querySelector(s),

  async analisar(a, coleta) {
    const app = JD.app, info = this.$("#vs-info"), botao = this.$("#vs-ok");
    const fotos = this.PAREDES_FOTO.map(([t]) => coleta[t] && { ...coleta[t], tipo: t }).filter(Boolean);
    a.nome = this.$("#vs-nome").value.trim() || this.TIPOS.find(([t]) => t === this.$("#vs-tipo").value)[1];
    a.tipo = this.$("#vs-tipo").value;
    const outros = app.dados.ambientes.filter((x) => x.id !== a.id).map((x) => ({ id: x.id, nome: x.nome, tipo: x.tipo }));
    botao.disabled = true; info.textContent = `🔎 Lendo ${fotos.length} parede(s)…`;
    try {
      const r = await JD.ia.vistoriar(fotos.map((f, i) => ({ imagem: f.img, rumo: f.geo?.rumo ?? null, ordem: i + 1 })), a.tipo, outros);
      this.aplicar(a, r, fotos);
      const novo = !!a._novo; delete a._novo;
      app.juntarFotos(a, fotos.map((f) => ({ id: JD.util.id(), img: f.img, tipo: "parede", geo: f.geo || null, data: JD.util.hoje() })), "parede");
      await JD.db.salvar("ambientes", app.limpa(a));
      if (novo) await JD.game.ganhar("ambiente", app.perfil);
      await app.recarregar();
      // remonta a casa com o que já foi fotografado (posições pelas portas)
      await this.montarCasa();
      await app.recarregar();
      const u = JD.util, ab = a.aberturas || [];
      const nome = (id) => app.dados.ambientes.find((x) => x.id === id)?.nome;
      const ligacoes = ab.filter((o) => o.levaPara && nome(o.levaPara)).map((o) => `${o.tipo === "vidro" ? "porta de vidro" : "porta"} para ${u.esc(nome(o.levaPara))}`);
      info.innerHTML = `✅ ${u.esc(a.nome)}: ${String(a.largura).replace(".", ",")} × ${String(a.profundidade).replace(".", ",")} m · 🪟 ${ab.filter((o) => o.tipo === "janela").length} janela(s) · 🚪 ${ab.filter((o) => o.tipo !== "janela").length} porta(s)${r.demo ? " (demo)" : ""}
        ${ligacoes.length ? `<br>🔗 ${ligacoes.join(", ")}` : ""}<br>${u.esc(r.resumo || "")}`;
      botao.textContent = "Próximo cômodo"; botao.disabled = false; botao.onclick = () => this.abrir();
    } catch (e) { info.textContent = "Falha na leitura: " + e.message; botao.disabled = false; }
  },

  // Converte a resposta da IA (por foto) em medidas, aberturas e móveis do cômodo, no sistema da planta
  aplicar(a, r, fotos) {
    const app = JD.app;
    // norte da casa: se ainda não foi medido, a 1ª parede fotografada vira a "de cima" da planta
    const i1 = fotos.findIndex((f) => f.geo?.rumo != null);
    if (app.perfil.casaNorte == null && i1 >= 0) {
      app.perfil.casaNorte = (((this.ANGULO[this.ORDEM[i1 % 4]] - fotos[i1].geo.rumo) % 360) + 360) % 360;
      JD.db.gravar("perfil", app.perfil);
    }
    const norte = app.perfil.casaNorte;
    // lado de cada foto: pela bússola (com o norte da casa) ou pela ordem, girando para a direita
    const lados = fotos.map((f, i) => {
      if (f.geo?.rumo != null && norte != null) return this.ORDEM[Math.round((((f.geo.rumo + norte) % 360) + 360) % 360 / 90) % 4];
      return this.ORDEM[i % 4];
    });
    const paredes = (r.paredes || []).map((p) => ({ ...p, lado: lados[(p.foto || 1) - 1] || this.ORDEM[((p.foto || 1) - 1) % 4] }));
    const media = (ls) => { const v = paredes.filter((p) => ls.includes(p.lado) && +p.larguraM > 0.5).map((p) => +p.larguraM); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
    const L = media(["fundo", "frente"]) || +r.larguraM || a.largura || 3, P = media(["esquerda", "direita"]) || +r.profundidadeM || a.profundidade || 3;
    // posição: a IA mede da esquerda para a direita como se vê na foto; a planta mede x da esquerda e, nas laterais, da frente para o fundo
    const conv = (lado, t) => (lado === "frente" || lado === "direita" ? 1 - t : t);
    const aberturas = [], objetos = [];
    for (const p of paredes) {
      for (const o of p.aberturas || []) {
        const tipo = o.tipo === "passagem" ? "porta" : o.tipo;
        if (!["janela", "porta", "vidro"].includes(tipo)) continue;
        aberturas.push({ parede: p.lado, tipo, posicao: +conv(p.lado, Math.min(1, Math.max(0, +o.posicao || 0.5))).toFixed(3), larguraM: Math.max(0.4, +o.larguraM || (tipo === "porta" ? 0.8 : 1.2)),
          alturaM: tipo === "janela" ? +o.alturaM || 1.2 : 2.1, peitorilM: tipo === "janela" ? (o.peitorilM ?? 1) : 0, levaPara: JD.app.dados.ambientes.some((x) => x.id === o.levaPara) ? o.levaPara : null });
      }
      for (const m of p.objetos || []) objetos.push({ nome: m.nome, parede: p.lado, posicao: conv(p.lado, Math.min(1, Math.max(0, +m.posicao || 0.5))), larguraM: +m.larguraM || null, profundidadeM: +m.profundidadeM || null, alturaM: +m.alturaM || null });
    }
    Object.assign(a, { largura: +L.toFixed(2), profundidade: +P.toFixed(2), aberturas, interno: r.interno ?? !["varanda", "quintal"].includes(a.tipo), luz: r.luz || a.luz,
      modelo: { peDireitoM: r.peDireitoM || 2.6, janelas: [], objetos, fotos: fotos.length, data: JD.util.hoje() },
      vistoria: { data: JD.util.hoje(), paredes: paredes.map((p, i) => ({ lado: p.lado, rumo: fotos[(p.foto || i + 1) - 1]?.geo?.rumo ?? null, larguraM: +p.larguraM || null })) } });
    if (a.tipo === "varanda" || a.tipo === "quintal") a.interno = false;
    const maior = aberturas.filter((o) => o.tipo !== "porta").sort((x, y) => y.larguraM - x.larguraM)[0];
    if (maior && norte != null) a.orientacao = JD.sol.ponto4(((this.ANGULO[maior.parede] - norte) % 360 + 360) % 360);
    delete a.vizinho;
  },

  // ---------- Casa montada pelas portas ----------
  // Parte do cômodo principal fotografado e vai encostando os vizinhos do lado da porta que leva a eles,
  // alinhando as duas portas quando os dois cômodos já foram fotografados. Grava ambiente.casa.
  async montarCasa() {
    const app = JD.app, amb = app.dados.ambientes;
    const feitos = amb.filter((a) => a.vistoria);
    if (!feitos.length) return;
    const dim = (a) => ({ L: +a.largura || 3, P: +a.profundidade || 3 });
    const oposto = { fundo: "frente", frente: "fundo", esquerda: "direita", direita: "esquerda" };
    // centro da abertura ao longo da parede, em coordenada local (x para fundo/frente, z para as laterais)
    const offset = (a, o) => { const { L, P } = dim(a); return o.parede === "fundo" || o.parede === "frente" ? -L / 2 + o.posicao * L : P / 2 - o.posicao * P; };
    const raiz = feitos.find((a) => a.tipo === "sala") || feitos[0];
    const pos = new Map([[raiz.id, raiz.casa && isFinite(raiz.casa.x) ? { x: raiz.casa.x, z: raiz.casa.z } : { x: 0, z: 0 }]]);
    const fila = [raiz];
    while (fila.length) {
      const A = fila.shift(), pa = pos.get(A.id), da = dim(A);
      for (const o of A.aberturas || []) {
        const B = o.levaPara && amb.find((x) => x.id === o.levaPara);
        if (!B || pos.has(B.id)) continue;
        const db = dim(B), volta = (B.aberturas || []).find((q) => q.levaPara === A.id && q.parede === oposto[o.parede]);
        const desloc = offset(A, o) - (volta ? offset(B, volta) : 0);
        let x, z;
        if (o.parede === "fundo") { x = pa.x + desloc; z = pa.z - da.P / 2 - db.P / 2; }
        else if (o.parede === "frente") { x = pa.x + desloc; z = pa.z + da.P / 2 + db.P / 2; }
        else if (o.parede === "esquerda") { z = pa.z + desloc; x = pa.x - da.L / 2 - db.L / 2; }
        else { z = pa.z + desloc; x = pa.x + da.L / 2 + db.L / 2; }
        // não deixa sobrepor quem já está colocado
        const outros = [...pos.entries()].map(([id, p]) => ({ ...dim(amb.find((y) => y.id === id)), x: p.x, z: p.z }));
        const q = JD.casa.encaixar({ ...db, x, z }, x, z, outros);
        pos.set(B.id, q); fila.push(B);
      }
    }
    for (const a of amb) {
      const p = pos.get(a.id);
      if (p) { a.casa = { x: +p.x.toFixed(2), z: +p.z.toFixed(2) }; delete a.vizinho; await JD.db.salvar("ambientes", app.limpa(a)); }
    }
  },
};
