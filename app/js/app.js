// Telas e navegação do Jardim Digital
JD.app = {
  tela: "hoje",
  perfil: {},
  dados: { plantas: [], ambientes: [], eventos: [], adubos: [] },
  clima: null,

  async iniciar() {
    this.perfil = await JD.db.ler("perfil", { xp: 0, sequencia: 0, contagem: {} });
    document.querySelectorAll(".abas button").forEach((b) => b.addEventListener("click", () => this.ir(b.dataset.tela)));
    document.getElementById("btn-ajustes").addEventListener("click", () => this.modalAjustes());
    this.ligarArrasto();
    this.ligarAtualizacao();
    await Promise.all([this.recarregar(), JD.mini.carregar()]);
    this.ir("hoje");
    // Em segundo plano, depois que a tela aparece: miniaturas das fotos e fichas técnicas que faltam no aparelho
    setTimeout(() => {
      JD.mini.preparar([...this.dados.plantas, ...this.dados.ambientes].flatMap((o) => [o.foto, ...(o.fotos || []).map((f) => f.img)]).filter(Boolean));
      this.aquecerFichas().catch(() => {});
    }, 1500);
    if (!this.perfil.local) this.tentarLocal();
    // Diagnósticos que ficaram pela metade (app fechado ou sem rede) retomam sozinhos
    this.processarDiagnosticos();
    window.addEventListener("online", () => { this._diagFalhou?.clear(); this.processarDiagnosticos(); });
    document.getElementById("pill-nuvem").addEventListener("click", () => this.modalAjustes());
    JD.sync.iniciar().then(() => { JD.sync._avisarTela(); if (JD.sync.pedirNovaSenha || JD.sync.linkEmail || JD.sync.avisoConta) { this.modalAjustes(); this.$("#aj-conta")?.previousElementSibling?.scrollIntoView({ block: "start" }); } });
  },

  async recarregar() {
    for (const s of ["plantas", "ambientes", "eventos", "adubos"]) this.dados[s] = await JD.db.todos(s);
    this.clima = await JD.clima.previsao(this.perfil.local);
    const resumo = JD.clima.resumo(this.clima);
    this.agenda = JD.rega.agenda(this.dados.plantas, this.dados.ambientes, this.dados.eventos, resumo);
    const atrasadas = this.agenda.filter((i) => i.data < JD.util.hoje()).length;
    if (this.dados.plantas.length) await JD.game.atualizarSequencia(this.perfil, atrasadas);
    this.atualizarTopo();
    JD.avisos?.atualizar();
  },

  atualizarTopo() {
    document.getElementById("pill-seq").textContent = `🔥 ${this.perfil.sequencia || 0}`;
    document.getElementById("pill-nivel").textContent = JD.game.nivel(this.perfil.xp || 0).nome;
  },

  especieDa(p) {
    return JD.especiePorId(p.especieId) || (p.ficha ? JD.especieDeFicha(p.ficha) : JD.especies[0]);
  },

  ir(tela) {
    if (this.tela === "jardim" && tela !== "jardim") JD.jardim3d.destruir();
    this.tela = tela;
    if (tela !== "plantas") this.pl.sel = null;
    // Clima não tem aba própria: abre pelo Hoje e deixa o Hoje aceso
    document.querySelectorAll(".abas button").forEach((b) => b.classList.toggle("on", b.dataset.tela === (tela === "clima" ? "hoje" : tela)));
    this["tela_" + tela]();
    scrollTo(0, 0);
  },

  render(html) { document.getElementById("tela").innerHTML = html; },
  $: (sel) => document.querySelector(sel),

  // ======================= HOJE =======================
  // Ordem: o que fazer agora (ponto de partida, regas e adubos por cômodo, ações do diagnóstico), depois clima e nível.
  tela_hoje() {
    const u = JD.util, r = JD.clima.resumo(this.clima), d = this.clima?.daily, c = this.clima?.current;
    const nv = JD.game.nivel(this.perfil.xp || 0);
    const itens = this.agenda;
    // Sem registro nenhum a planta vai para o "ponto de partida", não para a lista do dia
    const regas = itens.filter((i) => i.tipo === "rega" && !i.calc.regaPendente);
    const adubos = itens.filter((i) => i.tipo === "adubo" && !i.calc.aduboPendente);
    const tarefas = this.tarefasDiagnostico();
    // Na agenda só entram avisos que mudam com o tempo (frio previsto); luz e vaso ficam na ficha
    const alertas = this.dados.plantas.flatMap((p) => (p._calc?.alertas || []).filter((a) => /^frio/.test(a)).map((a) => ({ p, a })));
    const nada = !regas.length && !adubos.length && !tarefas.length;
    const partida = this.blocoPontoDePartida();

    this.render(`
      <div class="linha"><h2 class="cresce">${this.saudacao()}</h2>${this.dados.plantas.length ? `<button class="btn mini" onclick="JD.app.modalFotoRapida()">📷 Foto rápida</button>` : ""}</div>
      <p class="sub">${this.perfil.local?.cidade ? u.esc(this.perfil.local.cidade) + (c ? ` · ${JD.clima.icone(c.weather_code)} ${Math.round(c.temperature_2m)}°` : "") : "Defina seu local em ⚙️ para ajustar a rega ao clima"}</p>
      ${!this.dados.plantas.length ? `<div class="vazio"><div class="grande">🪴</div><p>Nenhuma planta ainda.<br>Fotografe a primeira para começar.</p>
          <button class="btn" onclick="JD.app.modalNovaPlanta()">📷 Adicionar planta</button></div>` : ""}
      ${partida}
      ${this.convidarAvisos()}
      ${this.dados.plantas.length && nada && !partida ? `<div class="card vazio"><div class="grande">✅</div>Tudo em dia! Próxima rega: ${this.proximaGeral()}</div>` : ""}
      ${tarefas.length ? `<div class="card"><h3>🩺 O diagnóstico pediu (${tarefas.length})</h3>
          ${tarefas.map((t) => this.itemTarefaDiag(t)).join("")}</div>` : ""}
      ${regas.length ? this.blocoAgenda("rega", regas) : ""}
      ${adubos.length ? this.blocoAgenda("adubo", adubos) : ""}
      ${(() => { const fs = partida ? [] : this.fotosAtrasadas(); return fs.length ? `<div class="card"><h3>📸 Hora de uma foto nova (${fs.length})</h3>
          <p class="sub">Uma foto por mês mostra a evolução e mantém o diagnóstico em dia.</p>
          ${fs.slice(0, 3).map(({ p, ult }) => `<div class="linha item-tarefa">${this.thumb(p)}<div class="cresce"><b class="nome-curto">${u.esc(p.apelido)}</b>
            <span class="sub">${ult ? `última foto há ${u.difDias(u.hoje(), ult)} dias` : "sem foto"}</span></div>
            <button class="btn mini sec" onclick="JD.app.modalDiagnostico('${p.id}')">📷 Examinar</button></div>`).join("")}
          ${fs.length > 3 ? `<p class="sub" style="margin-top:8px">e mais ${fs.length - 3}.</p>` : ""}</div>` : ""; })()}
      ${alertas.length ? `<div class="card"><h3>❄️ Atenção ao frio</h3><ul class="lista">${alertas.map((x) => `<li><b>${u.esc(x.p.apelido)}:</b> ${u.esc(x.a)}</li>`).join("")}</ul></div>` : ""}

      <div class="grade2" style="margin-top:14px">
        <div class="tile tile-toque" role="button" tabindex="0" onclick="JD.app.ir('clima')"><span>Hoje ›</span><b>${d ? `${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}°` : "—"}</b>
          <small>${c ? `umidade ${c.relative_humidity_2m}%` : "sem dados de clima"}</small></div>
        <div class="tile tile-toque" role="button" tabindex="0" onclick="JD.app.ir('clima')"><span>Chuva (3 dias) ›</span><b>💧 ${r.ok ? Math.round(r.chuva3d) + " mm" : "—"}</b>
          <small>${r.ok ? (r.chuva3d >= 5 ? "regas de áreas abertas adiadas" : "sem chuva relevante") : ""}</small></div>
      </div>
      <div class="card nivel-linha"><div class="linha"><b class="cresce">Nível ${nv.n + 1} · ${nv.nome}</b><span class="sub">${nv.noNivel}/${nv.precisa} XP</span></div>
        <div class="xp"><i style="width:${nv.pct}%"></i></div></div>
    `);
  },

  nomeAmbiente(id) { return this.dados.ambientes.find((a) => a.id === id)?.nome || "Sem ambiente"; },

  // Agrupa itens por cômodo, na ordem dos ambientes cadastrados ("Sem ambiente" por último)
  porComodo(lista, plantaDe = (x) => x.planta) {
    const g = new Map();
    for (const x of lista) { const k = plantaDe(x).ambienteId || ""; if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
    const ordem = [...this.dados.ambientes.map((a) => a.id), ""];
    return [...g.entries()].sort((a, b) => ordem.indexOf(a[0]) - ordem.indexOf(b[0]));
  },

  blocoAgenda(tipo, itens) {
    const rega = tipo === "rega", u = JD.util;
    const grupos = this.porComodo(itens);
    const verbo = rega ? "Reguei" : "Adubei";
    return `<div class="card"><div class="linha"><h3 class="cresce">${rega ? "💧 Regar" : "🧪 Adubar"} (${itens.length})</h3>
        <button class="btn mini" onclick="JD.app.registrarLote(JD.app.idsAgenda('${tipo}'),'${tipo}')">${verbo} todas</button></div>
      ${rega ? "" : this.sugestaoAdubo()}
      ${grupos.map(([amb, xs]) => `<div class="grupo-comodo">
        ${grupos.length > 1 || amb ? `<div class="linha grupo-tit"><span class="cresce">📍 ${u.esc(this.nomeAmbiente(amb))} <span class="sub">(${xs.length})</span></span>
          ${xs.length > 1 ? `<button class="btn mini sec" onclick="JD.app.registrarLote(JD.app.idsAgenda('${tipo}','${amb}'),'${tipo}')">${verbo} ${xs.length}</button>` : ""}</div>` : ""}
        ${xs.map((i) => this.itemTarefa(i)).join("")}</div>`).join("")}
    </div>`;
  },

  idsAgenda(tipo, amb) {
    return this.agenda.filter((i) => i.tipo === tipo && !(tipo === "rega" ? i.calc.regaPendente : i.calc.aduboPendente) && (amb == null || (i.planta.ambienteId || "") === amb)).map((i) => i.planta.id);
  },

  itemTarefa(i) {
    const p = i.planta, u = JD.util, c = i.calc;
    const ev = i.tipo === "rega" ? this.ultimoEvento(p.id, "rega") : null;
    const extra = ev?.estimado ? "estimado, confira a terra" : c.motivos.length && i.tipo === "rega" ? c.motivos.slice(0, 2).join(", ") : "";
    return `<div class="linha item-tarefa">
      ${this.thumb(p)}
      <div class="cresce"><b class="nome-curto">${u.esc(p.apelido)}</b><span class="sub">${u.quando(i.data)}${extra ? " · " + u.esc(extra) : ""}</span></div>
      <div class="item-acoes"><button class="btn mini ${i.tipo === "rega" ? "" : "sec"}" onclick="JD.app.registrarLote(['${p.id}'],'${i.tipo}')">${i.tipo === "rega" ? "💧" : "🧪"} Feito</button>
        ${i.tipo === "rega" ? `<button class="btn mini sec" onclick="JD.app.adiarRega('${p.id}')" title="A terra ainda está úmida: adia e o app aprende o ritmo dela">Ainda úmida</button>` : ""}</div>
    </div>`;
  },

  ultimoEvento(plantaId, tipo) {
    return this.dados.eventos.filter((e) => e.plantaId === plantaId && e.tipo === tipo).sort((a, b) => (a.data < b.data ? 1 : -1))[0];
  },

  // ---------- Foto rápida: fotografa qualquer planta e o app descobre qual é ----------
  // A espécie vem da identificação (Pl@ntNet + IA) e é cruzada com as plantas cadastradas. Planta já cadastrada: a foto
  // entra na galeria e (se a pessoa quiser) o diagnóstico roda em segundo plano. Planta nova: abre o cadastro com a foto.
  modalFotoRapida() {
    const u = JD.util;
    this.modal(`<h2>📷 Foto rápida</h2>
      <p class="sub">Fotografe qualquer planta da casa. O app reconhece qual é, guarda a foto na galeria dela e atualiza o diagnóstico.</p>
      ${this.campoFoto("fr-foto", "📷 Fotografar a planta")}
      <div id="fr-res" aria-live="polite"></div>
      <div class="acoes"><button class="btn sec" onclick="JD.app.fechar()">Fechar</button></div>`);
    const curto = (s) => JD.busca.norm(String(s || "").split(/\s+/).slice(0, 2).join(" "));
    this.previewFoto("fr-foto", async (img, geo) => {
      const res = this.$("#fr-res"), foto = { img, geo };
      res.innerHTML = `<p class="sub"><i class="giro"></i> Reconhecendo a planta…</p>`;
      let cands = [];
      try { cands = (await Promise.race([JD.ia.identificar([img]), new Promise((_, nao) => setTimeout(() => nao(new Error("demorou demais")), 45000))])).candidatos || []; }
      catch (e) { console.warn("Foto rápida: identificação falhou", e); }
      if (!this.$("#fr-res")) return;
      // Pontua cada planta pela confiança da espécie dela entre os candidatos
      const pontos = new Map();
      for (const c of cands) {
        const alvo = curto(c.nomeCientifico);
        for (const p of this.dados.plantas) if (alvo && curto(this.especieDa(p).cient) === alvo) pontos.set(p.id, Math.max(pontos.get(p.id) || 0, c.confianca || 1));
      }
      const achadas = this.dados.plantas.filter((p) => pontos.has(p.id)).sort((a, b) => pontos.get(b.id) - pontos.get(a.id));
      const outras = this.dados.plantas.filter((p) => !pontos.has(p.id));
      const top = cands[0];
      const item = (p) => `<button class="card linha fr-planta" data-id="${p.id}">${this.thumb(p)}<span class="cresce"><b class="nome-curto">${u.esc(p.apelido)}</b>
        <span class="sub">${u.esc([this.especieDa(p).nome, p.ambienteId && this.nomeAmbiente(p.ambienteId)].filter(Boolean).join(" · "))}</span></span></button>`;
      res.innerHTML = `${top ? `<p class="sub" style="margin-top:10px">Parece <b>${u.esc(top.nomesPopulares?.[0] || top.nomeCientifico)}</b> <i>(${u.esc(top.nomeCientifico)})</i>${top.confianca ? `, ${top.confianca}%` : ""}.</p>` : `<p class="sub" style="margin-top:10px">Não reconheci a espécie. Escolha a planta abaixo.</p>`}
        ${achadas.length ? `<h3 style="margin-top:10px">${achadas.length === 1 ? "É esta?" : "É uma destas?"}</h3>${achadas.map(item).join("")}` : ""}
        <button class="btn sec larga" id="fr-nova">🪴 É uma planta nova: cadastrar</button>
        ${outras.length ? `<details class="ficha-det"><summary><b>Outra planta já cadastrada</b>&nbsp;<span class="sub">(${outras.length})</span></summary>${outras.map(item).join("")}</details>` : ""}
        <label class="np-diag"><input type="checkbox" id="fr-diag" checked style="width:auto;min-height:0"> 🩺 Atualizar o diagnóstico com a foto (em segundo plano)</label>`;
      this.$("#fr-nova").onclick = () => this.modalNovaPlanta({ img, geo });
      res.scrollIntoView({ behavior: "smooth", block: "start" });
      res.querySelectorAll(".fr-planta").forEach((b) => (b.onclick = async () => {
        const p = this.dados.plantas.find((x) => x.id === b.dataset.id), diag = this.$("#fr-diag")?.checked;
        const [f] = this.novasFotos({ inteira: foto });
        this.juntarFotos(p, [f], "inteira");
        await JD.db.salvar("plantas", this.limpa(p));
        await JD.db.salvar("eventos", { id: u.id(), plantaId: p.id, tipo: "foto", data: u.hoje(), detalhe: "inteira", geo: f.geo });
        await JD.game.ganhar("foto", this.perfil, true);
        await this.recarregar();
        this.fechar();
        this.redesenhar();
        if (diag) this.reanalisar(p.id); else u.toast(`📷 Foto guardada em ${p.apelido}`);
      }));
    });
  },

  // ---------- Ponto de partida: plantas sem nenhum registro ----------
  // Em vez de 26 "pendentes", um cartão pergunta uma vez por cômodo quando foi a última rega, e uma vez o adubo.
  // A resposta grava um evento marcado como estimado (nada é contado a partir da data do cadastro).
  OPCOES_REGA: [["hoje", "Hoje", 0], ["dias", "2 ou 3 dias", 2], ["semana", "1 semana", 7], ["naosei", "Não sei", null]],
  blocoPontoDePartida() {
    const u = JD.util;
    const semRega = this.dados.plantas.filter((p) => p._calc?.regaPendente);
    const semAdubo = this.dados.plantas.filter((p) => p._calc?.aduboPendente);
    if (!semRega.length && !semAdubo.length) return "";
    const grupos = this.porComodo(semRega, (p) => p);
    const chips = (amb) => this.OPCOES_REGA.map(([k, t]) => `<button class="chip" onclick="JD.app.pontoDePartidaRega('${amb}','${k}')">${t}</button>`).join("");
    return `<div class="card partida"><h3>🌱 Ponto de partida</h3>
      <p class="sub">${Math.max(semRega.length, semAdubo.length)} planta(s) ainda sem nenhum cuidado registrado. Responda uma vez e o app monta a agenda.</p>
      ${grupos.map(([amb, ps]) => `<div class="partida-linha"><b>💧 Última rega · ${u.esc(this.nomeAmbiente(amb))} <span class="sub">(${ps.length})</span></b>
        <div class="chips">${chips(amb)}</div></div>`).join("")}
      ${semAdubo.length ? `<div class="partida-linha"><b>🧪 Último adubo · todas <span class="sub">(${semAdubo.length})</span></b>
        <div class="chips dois"><button class="chip" onclick="JD.app.pontoDePartidaAdubo('mes')">Neste mês</button>
          <button class="chip" onclick="JD.app.pontoDePartidaAdubo('naosei')">Faz tempo ou não sei</button></div>
        <p class="sub">"Faz tempo" espalha as adubações pelas próximas 2 semanas, sem todas no mesmo dia.</p></div>` : ""}
    </div>`;
  },

  async pontoDePartidaRega(amb, opcao) {
    const u = JD.util, hoje = u.hoje();
    const ps = this.dados.plantas.filter((p) => p._calc?.regaPendente && (p.ambienteId || "") === amb);
    const op = this.OPCOES_REGA.find((o) => o[0] === opcao);
    // "Não sei": conta como se a rega vencesse hoje (conferir a terra); o próximo "Feito" já vale de verdade
    const datas = Object.fromEntries(ps.map((p) => [p.id, op[2] == null ? u.somaDias(hoje, -(p._calc.intervalo || 7)) : u.somaDias(hoje, -op[2])]));
    await this.registrarLote(ps.map((p) => p.id), "rega", { datas, estimado: true, xp: false, detalhe: `ponto de partida: ${op[1].toLowerCase()} (estimado)`,
      aviso: `💧 Agenda de rega montada para ${ps.length} planta(s) de ${this.nomeAmbiente(amb)}` });
  },

  async pontoDePartidaAdubo(opcao) {
    const u = JD.util, hoje = u.hoje();
    const ps = this.dados.plantas.filter((p) => p._calc?.aduboPendente);
    // Espalha: a planta i fica para daqui a i×14/n dias
    const datas = Object.fromEntries(ps.map((p, i) => [p.id, opcao === "mes" ? u.somaDias(hoje, -15)
      : u.somaDias(hoje, -(p._calc.intAdubo || 30) + Math.round((i * 14) / Math.max(1, ps.length)))]));
    await this.registrarLote(ps.map((p) => p.id), "adubo", { datas, estimado: true, xp: false,
      detalhe: `ponto de partida: ${opcao === "mes" ? "neste mês" : "faz tempo"} (estimado)`, aviso: `🧪 Adubação agendada para ${ps.length} planta(s)` });
  },

  // ---------- Ações do diagnóstico como tarefas ----------
  // Cada problema com ação "hoje" ou "esta semana" vira item no Hoje até ser marcado como feito (p.diagnostico.feitas).
  tarefasDiagnostico() {
    const hoje = JD.util.hoje(), out = [];
    for (const p of this.dados.plantas) {
      const d = p.diagnostico;
      if (!d || !Array.isArray(d.problemas)) continue;
      const idade = d.data ? JD.util.difDias(hoje, d.data) : 0;
      d.problemas.forEach((x, i) => {
        if (!x.acao || (d.feitas || []).includes(i)) return;
        if (x.quando === "hoje" || (x.quando === "esta semana" && idade <= 14)) out.push({ p, i, x });
      });
    }
    const ordem = { hoje: 0, "esta semana": 1 }, grav = { alta: 0, media: 1, baixa: 2 };
    return out.sort((a, b) => (ordem[a.x.quando] - ordem[b.x.quando]) || ((grav[a.x.gravidade] ?? 3) - (grav[b.x.gravidade] ?? 3)));
  },

  itemTarefaDiag(t) {
    const u = JD.util;
    return `<div class="linha item-tarefa">
      <span onclick="JD.app.modalPlanta('${t.p.id}')" style="cursor:pointer">${this.thumb(t.p)}</span>
      <div class="cresce"><b class="nome-curto">${u.esc(t.p.apelido)}</b><span class="sub">${u.esc(t.x.acao)}</span>
        <span class="tag quando-${t.x.quando.replace(/\s/g, "-")}">${u.esc(t.x.quando)}</span></div>
      <button class="btn mini sec" onclick="JD.app.concluirAcaoDiag('${t.p.id}',${t.i})">✅ Feito</button>
    </div>`;
  },

  async concluirAcaoDiag(id, i) {
    const p = this.dados.plantas.find((x) => x.id === id);
    const x = p?.diagnostico?.problemas?.[i];
    if (!x) return;
    const antes = this.limpa(p);
    p.diagnostico.feitas = [...new Set([...(p.diagnostico.feitas || []), i])];
    await JD.db.salvar("plantas", this.limpa(p));
    const ev = { id: JD.util.id(), plantaId: id, tipo: "cuidado", data: JD.util.hoje(), detalhe: x.acao };
    await JD.db.salvar("eventos", ev);
    const perfilAntes = { xp: this.perfil.xp || 0, contagem: { ...(this.perfil.contagem || {}) } };
    await JD.game.ganhar("cuidado", this.perfil, true);
    await this.depoisDeRegistrar({ eventos: [ev.id], plantas: [antes], perfilAntes }, `✅ Feito: ${x.titulo}`);
  },

  sugestaoAdubo() {
    const a = this.dados.adubos[0];
    return a ? `<p class="sub">Usar: <b>${JD.util.esc(a.nome)}</b> (NPK ${JD.util.esc(a.npk)}), ${JD.util.esc(a.doseRecomendada || "")} <button class="btn mini sec" onclick="JD.app.modalAdubo()">📷 Outro adubo</button></p>`
      : `<p class="sub">Fotografe o rótulo do adubo que você tem para receber a dose certa. <button class="btn mini sec" onclick="JD.app.modalAdubo()">📷 Ler rótulo</button></p>`;
  },

  proximaGeral() {
    const datas = this.dados.plantas.map((p) => p._calc?.proxima).filter(Boolean).sort();
    return datas.length ? JD.util.quando(datas[0]) : "—";
  },

  saudacao() {
    const h = new Date().getHours();
    return (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + (this.perfil.nome ? ", " + JD.util.esc(this.perfil.nome) : "") + " 🌱";
  },

  // ---------- Registro de cuidados (um ou vários) com Desfazer ----------
  async registrar(plantaId, tipo) { return this.registrarLote([plantaId], tipo); },

  // ids: plantas; opts.datas: { plantaId: data } (padrão hoje); opts.estimado/detalhe vão no evento; opts.xp=false não pontua
  async registrarLote(ids, tipo, opts = {}) {
    ids = [...new Set(ids)].filter((id) => this.dados.plantas.some((p) => p.id === id));
    if (!ids.length) return;
    const perfilAntes = { xp: this.perfil.xp || 0, contagem: { ...(this.perfil.contagem || {}) } };
    const plantasAntes = [];
    const eventos = [];
    let subiu = null;
    for (const id of ids) {
      const pl = this.dados.plantas.find((x) => x.id === id);
      if (tipo === "rega" && !opts.estimado && pl?._calc && !pl._calc.regaPendente && pl._calc.proxima > JD.util.somaDias(JD.util.hoje(), 1)) {
        plantasAntes.push(this.limpa(pl));
        pl.ajusteRega = Math.max(0.5, (pl.ajusteRega || 1) * 0.93);
        await JD.db.salvar("plantas", this.limpa(pl));
      }
      const ev = { id: JD.util.id(), plantaId: id, tipo, data: opts.datas?.[id] || JD.util.hoje(), detalhe: opts.detalhe || "" };
      if (opts.estimado) ev.estimado = true;
      await JD.db.salvar("eventos", ev);
      eventos.push(ev.id);
      if (opts.xp !== false) { const g = await JD.game.ganhar(tipo, this.perfil, true); subiu = g.subiu || subiu; }
    }
    const nome = { rega: ["rega", "regas"], adubo: ["adubação", "adubações"], poda: ["poda", "podas"], replantio: ["replantio", "replantios"] }[tipo] || [tipo, tipo];
    const icone = { rega: "💧", adubo: "🧪", poda: "✂️", replantio: "🪴" }[tipo] || "✅";
    const msg = opts.aviso || (ids.length === 1 ? `${icone} ${nome[0][0].toUpperCase() + nome[0].slice(1)} de ${this.dados.plantas.find((p) => p.id === ids[0]).apelido} registrada`
      : `${icone} ${ids.length} ${nome[1]} registradas`);
    await this.depoisDeRegistrar({ eventos, plantas: plantasAntes, perfilAntes }, subiu ? `🎉 Subiu para ${subiu}! ${msg}` : msg);
  },

  // "Ainda úmida": adia a rega uns 30% do intervalo e alonga o intervalo aprendido desta planta
  async adiarRega(id) {
    const p = this.dados.plantas.find((x) => x.id === id), c = p?._calc;
    if (!p || !c) return;
    const dias = Math.max(1, Math.round((c.intervalo || 7) * 0.3));
    const antes = this.limpa(p);
    p.ajusteRega = Math.min(2, (p.ajusteRega || 1) * 1.1);
    await JD.db.salvar("plantas", this.limpa(p));
    const ev = { id: JD.util.id(), plantaId: id, tipo: "adiada", data: JD.util.hoje(), dias, detalhe: `terra ainda úmida, rega adiada ${dias} dia(s)` };
    await JD.db.salvar("eventos", ev);
    await this.depoisDeRegistrar({ eventos: [ev.id], plantas: [antes] }, `⏭️ Rega de ${p.apelido} adiada, próxima ${JD.util.quando(JD.util.somaDias(JD.util.hoje(), dias))}`);
  },

  // Recarrega, redesenha o que está aberto e oferece Desfazer
  async depoisDeRegistrar(lote, msg) {
    await this.recarregar();
    this.redesenhar();
    JD.util.toast(msg, { texto: "Desfazer", fn: () => this.desfazerLote(lote) });
  },

  async desfazerLote(lote) {
    for (const id of lote.eventos) await JD.db.apagar("eventos", id);
    for (const p of lote.plantas || []) await JD.db.salvar("plantas", p);
    if (lote.perfilAntes) { this.perfil.xp = lote.perfilAntes.xp; this.perfil.contagem = lote.perfilAntes.contagem; await JD.db.gravar("perfil", this.perfil); }
    await this.recarregar();
    this.redesenhar();
    JD.util.toast("Desfeito");
  },

  // Tela atual e, se a ficha de uma planta estiver aberta, a ficha também
  redesenhar() {
    const aberta = this.$("#modal")?.open && this._fichaAberta;
    if (this.tela === "plantas") this.desenharListaPlantas();
    else if (this.tela !== "jardim") this["tela_" + this.tela](); // sem voltar ao topo; o 3D não precisa remontar
    if (aberta && this.dados.plantas.some((p) => p.id === aberta)) this.modalPlanta(aberta);
  },

  thumb(p) {
    return p.foto ? `<img class="thumb" ${JD.mini.attrs(p.foto)} alt="">` : `<div class="thumb">${this.especieDa(p).emoji}</div>`;
  },

  // ======================= PLANTAS =======================
  // Busca, filtros, agrupamento (local, rega, adubo) e seleção de várias plantas para registrar cuidados ou mudar de lugar.
  pl: { busca: "", agrupar: "local", filtro: "todas", sel: null },
  FILTROS_PL: [["todas", "Todas"], ["regar", "💧 Regar"], ["adubar", "🧪 Adubar"], ["atencao", "⚠️ Atenção"], ["semreg", "Sem registro"]],
  AGRUPAR_PL: [["local", "📍 Local"], ["rega", "💧 Rega"], ["adubo", "🧪 Adubo"], ["nenhum", "Nenhum"]],

  tela_plantas() {
    const s = this.pl;
    this.render(`
      <div class="linha"><h2 class="cresce">Minhas plantas (${this.dados.plantas.length})</h2>
        ${this.dados.plantas.length ? `<button class="btn mini sec" id="pl-modo">${s.sel ? "Cancelar" : "☑️ Selecionar"}</button>` : ""}</div>
      ${this.dados.plantas.length ? `<input id="pl-busca" class="busca" type="search" placeholder="Buscar por nome, espécie ou local" value="${JD.util.esc(s.busca)}" autocomplete="off">
      <div class="faixa" role="group" aria-label="Filtro">${this.FILTROS_PL.map(([k, t]) => `<button class="chip ${s.filtro === k ? "on" : ""}" data-filtro="${k}">${t}</button>`).join("")}</div>
      <div class="faixa" role="group" aria-label="Agrupar por"><span class="sub faixa-rot">Agrupar:</span>${this.AGRUPAR_PL.map(([k, t]) => `<button class="chip ${s.agrupar === k ? "on" : ""}" data-agrupar="${k}">${t}</button>`).join("")}</div>` : ""}
      <div id="pl-lista"></div>
      <button class="btn fab" onclick="JD.app.modalNovaPlanta()" aria-label="Nova planta" ${s.sel ? "hidden" : ""}>📷 Nova</button>
      <div id="pl-barra" class="barra-sel" ${s.sel ? "" : "hidden"}></div>
      <div class="fab-folga"></div>
    `);
    if (!this.dados.plantas.length) {
      this.$("#pl-lista").innerHTML = `<div class="vazio"><div class="grande">📷</div>Tire uma foto da planta: o app identifica a espécie e monta a ficha técnica.</div>`;
      return;
    }
    this.$("#pl-busca").addEventListener("input", (ev) => { s.busca = ev.target.value; this.desenharListaPlantas(); });
    this.$("#tela").querySelectorAll("[data-filtro]").forEach((b) => (b.onclick = () => { s.filtro = b.dataset.filtro; this.tela_plantas(); }));
    this.$("#tela").querySelectorAll("[data-agrupar]").forEach((b) => (b.onclick = () => { s.agrupar = b.dataset.agrupar; this.tela_plantas(); }));
    this.$("#pl-modo").onclick = () => { s.sel = s.sel ? null : new Set(); this.tela_plantas(); };
    this.desenharListaPlantas();
  },

  // Plantas que passam pela busca e pelo filtro, já ordenadas por urgência (mais sede, menos saúde primeiro)
  plantasFiltradas() {
    const s = this.pl, hoje = JD.util.hoje(), q = JD.busca?.norm ? JD.busca.norm(s.busca.trim()) : s.busca.trim().toLowerCase();
    const norm = (t) => (JD.busca?.norm ? JD.busca.norm(t || "") : String(t || "").toLowerCase());
    return this.dados.plantas.filter((p) => {
      const c = p._calc || {};
      if (q && !norm([p.apelido, this.especieDa(p).nome, this.especieDa(p).cient, this.nomeAmbiente(p.ambienteId)].join(" ")).includes(q)) return false;
      if (s.filtro === "regar") return c.proxima && c.proxima <= hoje;
      if (s.filtro === "adubar") return c.proximoAdubo && c.proximoAdubo <= hoje;
      if (s.filtro === "atencao") return (p.saude ?? 80) < 60 || (c.alertas || []).length || this.tarefasDiagnostico().some((t) => t.p.id === p.id);
      if (s.filtro === "semreg") return c.regaPendente || c.aduboPendente;
      return true;
    }).sort((a, b) => String(a._calc?.proxima || "9").localeCompare(String(b._calc?.proxima || "9")) || (a.saude ?? 80) - (b.saude ?? 80));
  },

  // Grupos: [chave, título, plantas]
  gruposPlantas(lista) {
    const s = this.pl, hoje = JD.util.hoje(), u = JD.util;
    if (s.agrupar === "local") return this.porComodo(lista, (p) => p).map(([k, ps]) => [k, "📍 " + this.nomeAmbiente(k), ps]);
    if (s.agrupar === "nenhum") return [["", "", lista]];
    const campo = s.agrupar === "rega" ? "proxima" : "proximoAdubo", pend = s.agrupar === "rega" ? "regaPendente" : "aduboPendente";
    const faixas = [["sem", "Sem registro"], ["hoje", "Hoje ou atrasada"], ["amanha", "Amanhã"], ["semana", "Nesta semana"], ["depois", "Mais adiante"]];
    const faixa = (p) => {
      const c = p._calc || {};
      if (c[pend]) return "sem";
      const n = u.difDias(c[campo] || hoje, hoje);
      return n <= 0 ? "hoje" : n === 1 ? "amanha" : n <= 7 ? "semana" : "depois";
    };
    const ic = s.agrupar === "rega" ? "💧 " : "🧪 ";
    return faixas.map(([k, t]) => [k, ic + t, lista.filter((p) => faixa(p) === k)]).filter(([, , ps]) => ps.length);
  },

  desenharListaPlantas() {
    const alvo = this.$("#pl-lista");
    if (!alvo) return;
    const s = this.pl, u = JD.util, lista = this.plantasFiltradas();
    const grupos = this.gruposPlantas(lista);
    alvo.innerHTML = !lista.length ? `<p class="sub" style="margin-top:14px">Nenhuma planta com esse filtro${s.busca ? " e essa busca" : ""}.</p>`
      : grupos.map(([k, titulo, ps]) => `<section class="grupo-pl">
        ${titulo ? `<div class="linha grupo-tit"><h3 class="cresce">${u.esc(titulo)} <span class="sub">(${ps.length})</span></h3>
          <button class="btn mini sec" data-grupo="${u.esc(k)}">${s.sel ? (ps.every((p) => s.sel.has(p.id)) ? "Desmarcar" : "Marcar todas") : "Selecionar"}</button></div>` : ""}
        ${ps.map((p) => this.cartaoPlanta(p)).join("")}</section>`).join("");
    alvo.querySelectorAll(".pcard").forEach((el) => (el.onclick = () => {
      const id = el.dataset.id;
      if (!s.sel) return this.modalPlanta(id);
      s.sel.has(id) ? s.sel.delete(id) : s.sel.add(id);
      this.desenharListaPlantas();
    }));
    alvo.querySelectorAll("[data-grupo]").forEach((b) => (b.onclick = () => {
      const ps = grupos.find((g) => g[0] === b.dataset.grupo)?.[2] || [];
      if (!s.sel) { s.sel = new Set(ps.map((p) => p.id)); return this.tela_plantas(); }
      const todas = ps.every((p) => s.sel.has(p.id));
      ps.forEach((p) => (todas ? s.sel.delete(p.id) : s.sel.add(p.id)));
      this.desenharListaPlantas();
    }));
    this.desenharBarraSel(lista);
  },

  cartaoPlanta(p) {
    const u = JD.util, c = p._calc || {}, s = this.pl, esp = this.especieDa(p);
    const mesmoNome = JD.busca?.norm ? JD.busca.norm(esp.nome || "") === JD.busca.norm(p.apelido || "") : esp.nome === p.apelido;
    const linha2 = [!mesmoNome && esp.nome, s.agrupar !== "local" && p.ambienteId && this.nomeAmbiente(p.ambienteId)].filter(Boolean).map(u.esc).join(" · ");
    const marcado = s.sel?.has(p.id);
    const quando = (t) => (t === "rega" ? c.regaPendente : c.aduboPendente) ? "sem registro" : this.quandoCuidado(c, t);
    const hoje = u.hoje();
    const nAlerta = (c.alertas || []).length + this.tarefasDiagnostico().filter((t) => t.p.id === p.id).length;
    return `<div class="card pcard ${marcado ? "marcado" : ""}" data-id="${p.id}" role="button" tabindex="0" ${s.sel ? `aria-pressed="${!!marcado}"` : ""}>
      <div class="pcard-foto">${this.thumb(p)}${s.sel ? `<i class="check" aria-hidden="true">${marcado ? "✓" : ""}</i>` : ""}</div>
      <div class="cresce">
        <b class="pnome">${u.esc(p.apelido)}</b>
        ${linha2 ? `<span class="sub plinha2">${linha2}</span>` : ""}
        <div class="ptags"><span class="tag agua ${c.proxima && c.proxima <= hoje && !c.regaPendente ? "urgente" : ""}">💧 ${quando("rega")}</span><span class="tag adubo">🧪 ${quando("adubo")}</span>${nAlerta ? `<span class="tag alerta">⚠️ ${nAlerta}</span>` : ""}${this.tagDiag(p)}</div>
        <div class="saude" title="Saúde ${p.saude ?? 80}/100"><i style="width:${p.saude ?? 80}%;background:${u.corSaude(p.saude ?? 80)}"></i></div>
      </div>
    </div>`;
  },

  desenharBarraSel(lista) {
    const barra = this.$("#pl-barra"), s = this.pl;
    if (!barra) return;
    barra.hidden = !s.sel;
    if (!s.sel) return;
    const n = s.sel.size;
    barra.innerHTML = `<div class="linha"><b class="cresce">${n} selecionada(s)</b>
        <button class="btn mini sec" id="sel-todas">${lista.every((p) => s.sel.has(p.id)) && lista.length ? "Limpar" : `Todas (${lista.length})`}</button></div>
      <div class="barra-acoes">
        <button class="btn mini" data-acao="rega" ${n ? "" : "disabled"}>💧 Reguei</button>
        <button class="btn mini sec" data-acao="adubo" ${n ? "" : "disabled"}>🧪 Adubei</button>
        <button class="btn mini sec" data-acao="poda" ${n ? "" : "disabled"}>✂️ Podei</button>
        <button class="btn mini sec" data-acao="mover" ${n ? "" : "disabled"}>📍 Mover</button>
      </div>`;
    barra.querySelector("#sel-todas").onclick = () => {
      if (lista.length && lista.every((p) => s.sel.has(p.id))) s.sel.clear(); else lista.forEach((p) => s.sel.add(p.id));
      this.desenharListaPlantas();
    };
    barra.querySelectorAll("[data-acao]").forEach((b) => (b.onclick = async () => {
      const ids = [...s.sel], acao = b.dataset.acao;
      if (acao === "mover") return this.modalMoverPlantas(ids);
      s.sel = null; this.tela_plantas();
      await this.registrarLote(ids, acao);
    }));
  },

  modalMoverPlantas(ids) {
    const u = JD.util;
    this.modal(`<h2>📍 Mover ${ids.length} planta(s)</h2><p class="sub">Para qual ambiente?</p>
      <div class="lista-escolha">${[...this.dados.ambientes.map((a) => [a.id, a.nome]), ["", "Sem ambiente"]].map(([id, nome]) =>
        `<button class="btn sec larga" data-amb="${u.esc(id)}">${u.esc(nome)}</button>`).join("")}</div>
      <div class="acoes"><button class="btn sec" onclick="JD.app.fechar()">Cancelar</button></div>`);
    this.$("#modal-corpo").querySelectorAll("[data-amb]").forEach((b) => (b.onclick = async () => {
      const amb = b.dataset.amb || null, antes = [], eventos = [];
      for (const id of ids) {
        const p = this.dados.plantas.find((x) => x.id === id);
        if (!p || (p.ambienteId || null) === amb) continue;
        antes.push(this.limpa(p));
        p.ambienteId = amb; delete p.pos;
        await JD.db.salvar("plantas", this.limpa(p));
        const ev = { id: u.id(), plantaId: id, tipo: "mudanca", data: u.hoje(), detalhe: `mudou para ${this.nomeAmbiente(amb)}` };
        await JD.db.salvar("eventos", ev); eventos.push(ev.id);
      }
      this.fechar(); this.pl.sel = null; this.tela_plantas();
      await this.depoisDeRegistrar({ eventos, plantas: antes }, `📍 ${antes.length} planta(s) em ${this.nomeAmbiente(amb)}`);
    }));
  },

  modal(html) {
    this._fichaAberta = null;
    const corpo = this.$("#modal-corpo"); corpo.innerHTML = html; delete corpo.dataset.autosalva; this._modalSujo = false;
    const m = this.$("#modal"); m.style.transition = ""; m.style.transform = "";
    if (!m.open) m.showModal();
  },
  fechar() { this.$("#modal").close(); },

  // Gesto de folha do iPhone: puxar a janela para baixo fecha. Vale pela alça a qualquer momento
  // ou pelo conteúdo quando a rolagem interna está no topo. A janela acompanha o dedo e volta se o
  // puxão for curto. Se algo foi digitado ou escolhido na janela, pergunta antes de descartar.
  ligarArrasto() {
    const m = this.$("#modal"), corpo = this.$("#modal-corpo");
    const IGNORAR = "canvas, svg, textarea, select, input[type=range], [data-sem-arrasto]";
    corpo.addEventListener("input", () => { if (!corpo.dataset.autosalva) this._modalSujo = true; });
    m.addEventListener("close", () => { m.style.transition = ""; m.style.transform = ""; });
    let g = null; // gesto em andamento
    const mover = (dy) => { m.style.transform = dy > 0 ? `translateY(${dy}px)` : ""; };
    const voltar = () => { m.style.transition = "transform .22s ease-out"; mover(0); };
    m.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) { if (g?.ativo) voltar(); g = null; return; }
      const alvo = e.target, pelaAlca = !!alvo.closest(".alca");
      if (!pelaAlca && alvo.closest(IGNORAR)) { g = null; return; }
      const t = e.touches[0];
      g = { x0: t.clientX, y0: t.clientY, t0: e.timeStamp, pelaAlca, ativo: false, desistiu: false, dy: 0, ultY: t.clientY, ultT: e.timeStamp, v: 0 };
    }, { passive: true });
    m.addEventListener("touchmove", (e) => {
      if (!g || g.desistiu) return;
      if (e.touches.length !== 1) { g.desistiu = true; if (g.ativo) voltar(); return; }
      const t = e.touches[0], dx = t.clientX - g.x0, dy = t.clientY - g.y0;
      if (!g.ativo) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // Só vira arrasto se for para baixo, mais vertical que horizontal, com a rolagem no topo
        // (ou pela alça) e antes de o navegador começar a rolar por conta própria.
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || !e.cancelable || (!g.pelaAlca && corpo.scrollTop > 0)) { g.desistiu = true; return; }
        g.ativo = true; g.base = dy; m.style.transition = "none";
      }
      e.preventDefault();
      const dt = e.timeStamp - g.ultT;
      if (dt > 0) g.v = 0.6 * ((t.clientY - g.ultY) / dt) + 0.4 * g.v; // px/ms, suavizada
      g.ultY = t.clientY; g.ultT = e.timeStamp;
      g.dy = Math.max(0, dy - g.base);
      mover(g.dy);
    }, { passive: false });
    const soltar = () => {
      const ge = g; g = null;
      if (!ge?.ativo) return;
      const altura = m.getBoundingClientRect().height;
      const fecha = ge.dy > Math.min(140, altura * 0.3) || (ge.dy > 40 && ge.v > 0.5);
      if (!fecha) return voltar();
      if (this._modalSujo) {
        voltar();
        setTimeout(() => { if (m.open && confirm("Fechar e descartar o que foi preenchido nesta janela?")) m.close(); }, 240);
        return;
      }
      m.style.transition = "transform .2s ease-in";
      mover(window.innerHeight);
      setTimeout(() => { if (m.open) m.close(); }, 200);
    };
    m.addEventListener("touchend", soltar);
    m.addEventListener("touchcancel", () => { const ge = g; g = null; if (ge?.ativo) voltar(); });
  },

  campoFoto(id, texto) {
    return `<div class="foto-alvo" id="${id}-alvo"><span>${texto}</span>
      <input type="file" accept="image/*" capture="environment" id="${id}"></div>
      <div class="geo-vivo" id="${id}-geo"></div>`;
  },

  async lerFoto(id) {
    const f = this.$("#" + id)?.files?.[0];
    return f ? JD.ia.reduzirImagem(f) : null;
  },

  // Foto + localização + direção da câmera. aoEscolher(img, geo): geo pode ser null.
  // multi = true: o campo continua ativo para mais fotos (quem chama mostra as miniaturas)
  previewFoto(id, aoEscolher, comGeo = true, multi = false) {
    if (!comGeo) {
      this.$("#" + id).addEventListener("change", async () => { const img = await this.lerFoto(id); this.$(`#${id}-alvo`).innerHTML = `<img src="${img}" alt="">`; aoEscolher && aoEscolher(img, null); });
      return;
    }
    const S = JD.sensores, local = this.perfil.local;
    let noToque = null, pronto = false;
    const mostrar = () => {
      const el = this.$(`#${id}-geo`);
      if (!el || pronto) return;
      const g = S.leitura(local);
      const partes = [];
      if (g?.rumo != null) partes.push(`<span class="rosa" style="transform:rotate(${g.rumo}deg)">⬆️</span> Câmera para <b>${JD.sol.ponto8(g.rumo)}</b> (${g.rumo}°)`);
      else if (S.permissao === "pedir") partes.push(`<button class="btn mini sec" id="${id}-bus">🧭 Ativar bússola</button>`);
      // A explicação longa só no primeiro campo de foto da janela; nos outros, o aviso curto
      else if (S.permissao === "negada") partes.push(this.$("#modal-corpo .geo-vivo") === el ? "🧭 Bússola sem permissão. Libere os sensores de movimento nas permissões do site (no iPhone: Ajustes › Apps › Safari › Movimento e orientação)" : "🧭 Bússola sem permissão");
      else if (S.permissao === "sem-sensor") partes.push("🧭 Sem bússola neste aparelho");
      else partes.push("🧭 Lendo a bússola…");
      partes.push(g?.lat != null ? (g.fonte === "cidade" ? "📍 local aproximado (cidade)" : `📍 GPS ±${g.precisaoM} m`) : "📍 buscando GPS…");
      el.innerHTML = partes.join(" · ") + (g?.rumo != null ? `<br><small class="sub">Aponte o celular para a planta e toque na área da foto.</small>` : "");
      const b = this.$(`#${id}-bus`);
      if (b) b.onclick = () => S.iniciar().then(mostrar);
    };
    S.aoMudar(() => { clearTimeout(this._geoT); this._geoT = setTimeout(mostrar, 150); });
    S.iniciar().then(mostrar); // dentro do toque que abriu a tela (exigência do iPhone)
    this.$("#modal").addEventListener("close", () => { if (!this.$("#modal").open) S.parar(); }, { once: true });
    mostrar();
    this.$("#" + id).addEventListener("click", () => { noToque = S.leitura(local); });
    this.$("#" + id).addEventListener("change", async () => {
      const arquivo = this.$("#" + id).files[0];
      const img = await this.lerFoto(id);
      const geo = await S.daFoto(arquivo, noToque, local);
      if (multi) { this.$("#" + id).value = ""; aoEscolher && aoEscolher(img, geo); return; }
      pronto = true;
      this.$(`#${id}-alvo`).innerHTML = `<img src="${img}" alt="">`;
      const el = this.$(`#${id}-geo`);
      if (el) el.innerHTML = geo ? this.textoGeo(geo) : "Foto sem localização nem direção.";
      aoEscolher && aoEscolher(img, geo);
    });
  },

  // Texto curto: "🧭 câmera para NE (47°) · 📍 GPS ±8 m"
  textoGeo(g) {
    if (!g) return "";
    const p = [];
    if (g.rumo != null) p.push(`🧭 câmera para <b>${JD.sol.ponto8(g.rumo)}</b> (${g.rumo}°${g.norteVerdadeiro === false ? ", norte magnético" : ""})`);
    if (g.lat != null) p.push(g.fonte === "cidade" ? "📍 local da cidade" : `📍 ${g.fonte === "exif" ? "GPS da foto" : "GPS"}${g.precisaoM ? " ±" + g.precisaoM + " m" : ""}`);
    return p.join(" · ");
  },

  // Tabela de horas de sol direto. modo "planta": face fotografada × lado oposto; "ambiente": sol pela janela.
  blocoExposicao(g, modo = "planta") {
    const e = JD.sol.exposicao(g);
    if (!e) return g ? `<p class="sub">${this.textoGeo(g)}</p>` : "";
    const h = (x) => x.toFixed(1).replace(".", ",") + " h", nome = (r) => JD.sol.nomePonto[JD.sol.ponto8(r)].toLowerCase();
    const linha = (rot, x) => `<tr><td>${rot}</td><td>${h(x.hoje)}</td><td>${h(x.junho)}</td><td>${h(x.dezembro)}</td></tr>`;
    const mapa = `https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lon}#map=19/${g.lat}/${g.lon}`;
    return `<p class="sub">${this.textoGeo(g)} · <a href="${mapa}" target="_blank" rel="noopener" style="color:var(--acc-tx)">ver no mapa</a></p>
      <table class="expo"><tr><th>Sol direto possível</th><th>hoje</th><th>21/jun</th><th>21/dez</th></tr>
      ${modo === "ambiente" ? linha(`Pela janela (${nome(e.ladoOposto.rumo)})`, e.ladoOposto)
        : linha(`Frente da planta (${nome(e.faceFotografada.rumo)})`, e.faceFotografada) + linha(`Fundo da planta (${nome(e.ladoOposto.rumo)})`, e.ladoOposto)}</table>
      <p class="aviso">Pela posição do sol neste local, sem contar prédios, muros, árvores e beirais. ${modo === "ambiente" ? "Vale se a foto foi tirada de dentro, apontando para a janela." : "Frente = lado que aparece na foto."}</p>`;
  },

  opcoesAmbientes(sel) {
    return `<option value="">— sem ambiente —</option>` + this.dados.ambientes.map((a) => `<option value="${a.id}" ${a.id === sel ? "selected" : ""}>${JD.util.esc(a.nome)}</option>`).join("");
  },

  // ---------- Distância da planta até a janela ou fonte de luz ----------
  // Campos do formulário (cadastro e ficha). px = prefixo dos ids; f = planta.fonteLuz atual
  campoFonteLuz(px, f = {}) {
    const S = JD.sol, sel = (v, atual) => (v === (atual || "") ? "selected" : "");
    const atalhos = [0.3, 0.5, 1, 1.5, 2, 3];
    return `<div class="card fonte-luz">
      <b>📏 Distância até a luz</b>
      <p class="sub">Quanto mais longe da janela, menos luz: a 2&nbsp;m chega só uns 15% do que bate junto ao vidro.</p>
      <label>Fonte de luz mais próxima<select id="${px}-fl-tipo">
        <option value="" ${sel("", f.tipo)}>Não informar</option>
        ${Object.entries(S.FONTES).map(([k, x]) => `<option value="${k}" ${sel(k, f.tipo)}>${x.icone} ${x.nome}</option>`).join("")}</select></label>
      <div class="grade2"><label>Distância<input id="${px}-fl-dist" type="text" inputmode="decimal" autocomplete="off" placeholder="ex.: 1,2 m ou 80 cm"
          value="${f.distanciaM != null ? JD.util.metros(f.distanciaM) : ""}"></label>
        <label id="${px}-fl-lado-l">Voltada para<select id="${px}-fl-lado"><option value="">do ambiente</option>
          ${Object.keys(S.RUMO4).map((k) => `<option value="${k}" ${sel(k, f.lado)}>${S.nomePonto[k]}</option>`).join("")}</select></label></div>
      <div class="chips">${atalhos.map((m) => `<button type="button" class="chip" data-m="${m}">${JD.util.metros(m)}</button>`).join("")}</div>
      <div class="sub" id="${px}-fl-res" style="margin-top:6px"></div>
    </div>`;
  },

  // Lê os campos. Sem tipo e sem distância = null (não informado). Distância sem tipo = janela.
  lerFonteLuz(px) {
    const tipo = this.$(`#${px}-fl-tipo`).value, dist = JD.util.lerMetros(this.$(`#${px}-fl-dist`).value);
    if (!tipo && dist == null) return null;
    const f = { tipo: tipo || "janela", distanciaM: dist };
    const lado = this.$(`#${px}-fl-lado`).value;
    if (lado && f.tipo !== "artificial") f.lado = lado;
    return f;
  },

  // Liga os campos: atalhos, prévia da estimativa e aoMudar(fonteLuz) (debounce)
  ligarFonteLuz(px, planta, ambienteAtual, aoMudar) {
    let t = null;
    const atualizar = (salvar) => {
      const f = this.lerFonteLuz(px), art = f?.tipo === "artificial";
      this.$(`#${px}-fl-lado-l`).style.visibility = art ? "hidden" : "";
      const r = f ? JD.sol.naPlanta({ ...planta, fonteLuz: f }, ambienteAtual(), this.perfil.local) : null;
      const txt = this.$(`#${px}-fl-dist`).value.trim();
      this.$(`#${px}-fl-res`).innerHTML = f && f.distanciaM == null && txt ? "Não entendi a distância. Use algo como 1,2 m ou 80 cm."
        : r ? this.textoLuzPlanta(r) : f ? "Informe a distância." : "";
      if (salvar && aoMudar) { clearTimeout(t); t = setTimeout(() => aoMudar(f), 600); }
    };
    this.$(`#${px}-fl-tipo`).onchange = () => atualizar(true);
    this.$(`#${px}-fl-lado`).onchange = () => atualizar(true);
    this.$(`#${px}-fl-dist`).oninput = () => atualizar(false);
    this.$(`#${px}-fl-dist`).onchange = () => atualizar(true);
    for (const b of this.$(`#${px}-fl-dist`).closest(".fonte-luz").querySelectorAll(".chip"))
      b.onclick = () => {
        this.$(`#${px}-fl-dist`).value = JD.util.metros(+b.dataset.m);
        if (!this.$(`#${px}-fl-tipo`).value) this.$(`#${px}-fl-tipo`).value = "janela";
        atualizar(true);
      };
    atualizar(false);
    return atualizar;
  },

  // "🪟 a 1,2 m da janela (norte) · ~39% da luz junto à abertura · luz indireta · sol direto na planta: 2,5 h hoje"
  textoLuzPlanta(r) {
    if (!r) return "";
    const u = JD.util, h = (x) => x.toFixed(1).replace(".", ",") + " h";
    const lado = r.rumo != null && r.tipo !== "artificial" ? ` (${JD.sol.nomePonto[JD.sol.ponto8(r.rumo)].toLowerCase()})` : "";
    const p = [`${r.fonte.icone} a <b>${u.metros(r.distanciaM)}</b> ${r.fonte.de}${lado}`,
      `~${r.percentual}% da luz que há ${r.fonte.junto}`, `estimativa: <b>${r.nivel}</b>`];
    if (r.sol) p.push(`☀️ sol direto na planta: ${h(r.sol.hoje)} hoje, ${h(r.sol.junho)} em 21/jun, ${h(r.sol.dezembro)} em 21/dez`);
    else if (r.tipo !== "artificial") p.push(r.rumo == null ? "marque para onde a abertura está voltada para calcular o sol direto" : "defina seu local em ⚙️ para calcular o sol direto");
    return p.join(" · ");
  },

  // Resumo para a IA (diagnóstico e afins)
  contextoLuzPlanta(r) {
    if (!r) return null;
    const c = { fonte: r.fonte.nome, distanciaM: r.distanciaM, luzRelativaPct: r.percentual, nivelEstimadoNaPlanta: r.nivel,
      obs: "distância informada pela pessoa entre a planta e a fonte de luz; luzRelativaPct = fração da luz que há junto à fonte (janela: cai rápido com a distância dentro de casa; lâmpada: em relação a 30 cm dela)" };
    if (r.rumo != null) c.aberturaVoltadaPara = JD.sol.nomePonto[JD.sol.ponto8(r.rumo)];
    if (r.sol) c.solDiretoNaPlantaHoras = { hoje: +r.sol.hoje.toFixed(1), junho21: +r.sol.junho.toFixed(1), dezembro21: +r.sol.dezembro.toFixed(1) };
    return c;
  },

  // ---------- Várias fotos (planta e ambiente) ----------
  TIPOS_FOTO_PLANTA: [["inteira", "🪴 Planta inteira", "a planta toda, com o vaso"], ["folhas", "🔍 Folhas de perto", "frente e verso, manchas, pontas. Pode tirar várias", 6],
    ["local", "🌤️ Local e luz", "panorâmica mostrando onde ela fica e de onde vem a luz"]],
  TIPOS_FOTO_AMBIENTE: [["geral", "🏠 Visão geral", "de um canto, pegando o máximo do espaço"], ["janela", "🪟 Janela ou entrada de luz", "aponte para a janela, de dentro"],
    ["parede", "🧱 Outra parede ou canto", "o lado que não apareceu"], ["piso", "⬇️ Piso e plantas", "onde as plantas ficam"]],
  MAX_FOTOS: 12,

  // Fotos guardadas (planta ou ambiente). Dados antigos só tinham "foto": vira a primeira da lista.
  fotosDe(o, tipoPadrao = "inteira") {
    if (Array.isArray(o.fotos) && o.fotos.length) return o.fotos;
    return o.foto ? [{ id: "antiga", img: o.foto, tipo: tipoPadrao, geo: o.fotoGeo || null, data: o.criadoEm || null }] : [];
  },

  // Campos de foto, um por tipo. O 4º item do tipo (ex.: 6 em "folhas") faz o campo aceitar várias fotos,
  // com miniaturas e botão de remover. Devolve um objeto que vai sendo preenchido:
  // { tipo: { img, geo } } ou, no campo de várias fotos, { tipo: [{ id, img, geo }] }
  slotsFotos(prefixo, tipos) {
    return `<div class="slots">${tipos.map(([t, rot, dica, max]) => `<div class="slot"><b>${rot}</b><small class="sub">${dica}</small>
      ${max ? `<div class="miniaturas" id="${prefixo}-${t}-mini"></div>` : ""}
      ${this.campoFoto(`${prefixo}-${t}`, "📷 Fotografar")}</div>`).join("")}</div>`;
  },
  ligarSlots(prefixo, tipos, aoMudar) {
    const coleta = {};
    for (const [t, , , max] of tipos) {
      const id = `${prefixo}-${t}`;
      if (!max) { this.previewFoto(id, (img, geo) => { coleta[t] = { img, geo }; aoMudar && aoMudar(t, coleta); }); continue; }
      const desenhar = () => {
        const lista = coleta[t] || [], alvo = this.$(`#${id}-alvo`), mini = this.$(`#${id}-mini`), cheio = lista.length >= max;
        if (!alvo || !mini) return;
        mini.innerHTML = lista.map((f) => `<div class="mfoto"><img src="${f.img}" alt="">${f.geo?.rumo != null ? `<span>🧭 ${JD.sol.ponto8(f.geo.rumo)}</span>` : ""}
          <button type="button" class="mini-x" data-id="${f.id}" aria-label="Remover esta foto"><i>✕</i></button></div>`).join("");
        mini.querySelectorAll(".mini-x").forEach((b) => (b.onclick = () => {
          coleta[t] = (coleta[t] || []).filter((f) => f.id !== b.dataset.id);
          if (!coleta[t].length) delete coleta[t];
          desenhar(); aoMudar && aoMudar(t, coleta);
        }));
        alvo.querySelector("span").innerHTML = cheio ? `Limite de ${max} fotos. Remova uma para trocar.`
          : lista.length ? `➕ Adicionar outra (${lista.length} de ${max})` : "📷 Fotografar";
        alvo.classList.toggle("cheio", cheio);
        alvo.querySelector("input").disabled = cheio;
      };
      this.previewFoto(id, (img, geo) => {
        if ((coleta[t] || []).length >= max) return;
        (coleta[t] = coleta[t] || []).push({ id: JD.util.id(), img, geo });
        desenhar(); aoMudar && aoMudar(t, coleta);
      }, true, true);
    }
    return coleta;
  },
  novasFotos: (coleta) => Object.entries(coleta).flatMap(([tipo, f]) => (Array.isArray(f) ? f : [f])
    .map((x) => ({ id: JD.util.id(), img: x.img, tipo, geo: x.geo || null, data: JD.util.hoje(), hora: new Date().toISOString() }))),

  galeria(fotos, dono) {
    if (!fotos.length) return `<p class="sub">Nenhuma foto ainda.</p>`;
    const rot = Object.fromEntries([...this.TIPOS_FOTO_PLANTA, ...this.TIPOS_FOTO_AMBIENTE].map(([t, r]) => [t, r]));
    return `<div class="galeria">${fotos.slice().reverse().map((f) => `<button class="gfoto" onclick="JD.app.verFoto('${dono}','${f.id}')">
      <img ${JD.mini.attrs(f.img)} alt=""><span>${rot[f.tipo] || "📷"}${f.geo?.rumo != null ? " · 🧭" + JD.sol.ponto8(f.geo.rumo) : ""}</span></button>`).join("")}</div>`;
  },

  // ---------- Linha do tempo da planta: fotos por data e curva de saúde dos diagnósticos ----------
  dataFoto: (f) => f.data || (f.hora ? JD.util.iso(new Date(f.hora)) : f.geo?.quando ? JD.util.iso(new Date(f.geo.quando)) : ""),
  ultimaFoto(p) { return this.fotosDe(p).map((f) => this.dataFoto(f)).filter(Boolean).sort().pop() || null; },

  linhaDoTempo(p) {
    const u = JD.util, fotos = this.fotosDe(p), id = p.id;
    const saudes = [...(p.diagnosticos || []), ...(p.diagnostico ? [p.diagnostico] : [])].filter((d) => d.data && d.saude != null)
      .sort((a, b) => (a.data < b.data ? -1 : 1));
    const porData = new Map();
    for (const f of fotos) { const d = this.dataFoto(f) || "?"; if (!porData.has(d)) porData.set(d, []); porData.get(d).push(f); }
    const saudeEm = (d) => saudes.filter((s) => s.data === d).pop()?.saude;
    let curva = "";
    if (saudes.length >= 2) {
      const W = 300, H = 64, n = saudes.length;
      const pts = saudes.map((s, i) => [8 + (i * (W - 16)) / (n - 1), H - 8 - (s.saude / 100) * (H - 16)]);
      curva = `<div class="curva"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Saúde nos diagnósticos">
          <polyline points="${pts.map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="var(--acc)" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
        </svg><div class="curva-pts">${saudes.map((s) => `<span style="color:${u.corSaude(s.saude)}">${s.saude}</span>`).join("")}</div>
        <div class="linha sub curva-eixo"><span class="cresce">${u.dataBR(saudes[0].data)}</span><span>${u.dataBR(saudes[n - 1].data)}</span></div></div>`;
    }
    const datas = [...porData.keys()].sort().reverse();
    return `${curva}${datas.map((d) => `<div class="tl-dia"><div class="tl-data"><b>${d === "?" ? "Sem data" : u.dataBR(d)}</b>${saudeEm(d) != null ? ` <span class="tag" style="color:${u.corSaude(saudeEm(d))}">saúde ${saudeEm(d)}</span>` : ""}</div>
      <div class="tl-fotos">${porData.get(d).map((f) => `<button class="gfoto" onclick="JD.app.verFoto('p:${id}','${f.id}')"><img ${JD.mini.attrs(f.img)} alt=""></button>`).join("")}</div></div>`).join("") || '<p class="sub">Nenhuma foto ainda.</p>'}`;
  },

  // Plantas sem foto há mais de 30 dias (ou sem foto nenhuma): lembrete no Hoje para acompanhar a evolução
  fotosAtrasadas() {
    const hoje = JD.util.hoje();
    return this.dados.plantas.map((p) => ({ p, ult: this.ultimaFoto(p) }))
      .filter((x) => !x.ult || JD.util.difDias(hoje, x.ult) > 30)
      .sort((a, b) => String(a.ult || "").localeCompare(String(b.ult || "")));
  },

  // dono = "p:<id>" (planta) ou "a:<id>" (ambiente)
  async verFoto(dono, fotoId) {
    const [k, id] = dono.split(":"), store = k === "p" ? "plantas" : "ambientes";
    const o = this.dados[store].find((x) => x.id === id), fotos = this.fotosDe(o, k === "p" ? "inteira" : "geral");
    const f = fotos.find((x) => x.id === fotoId); if (!f) return;
    const voltarJs = k === "p" ? `JD.app.modalPlanta('${id}')` : `JD.app.modalAmbiente('${id}')`;
    const voltar = () => (k === "p" ? this.modalPlanta(id) : this.modalAmbiente(id));
    this.modal(`<h2>📷 Foto ${f.data ? JD.util.dataBR(f.data) : ""}</h2><img src="${f.img}" alt="" style="width:100%;border-radius:14px">
      ${f.geo ? this.blocoExposicao(f.geo, k === "p" ? "planta" : "ambiente") : '<p class="sub">Sem localização nem direção.</p>'}
      <div class="acoes"><button class="btn sec" id="vf-del">🗑️ Apagar foto</button><button class="btn" onclick="${voltarJs}">Voltar</button></div>`);
    this.$("#vf-del").onclick = async () => {
      if (!confirm("Apagar esta foto?")) return;
      o.fotos = fotos.filter((x) => x.id !== fotoId);
      this.atualizarCapa(o, k === "p" ? "inteira" : "geral");
      await JD.db.salvar(store, this.limpa(o)); await this.recarregar(); voltar();
    };
  },

  // Junta fotos novas às guardadas (máx. 12) e atualiza a capa (foto/fotoGeo) com a melhor foto do tipo principal
  juntarFotos(o, novas, tipoCapa) {
    o.fotos = [...this.fotosDe(o, tipoCapa), ...novas].slice(-this.MAX_FOTOS);
    this.atualizarCapa(o, tipoCapa);
  },
  atualizarCapa(o, tipoCapa) {
    const fs = o.fotos || [];
    const capa = [...fs].reverse().find((f) => f.tipo === tipoCapa) || fs[fs.length - 1];
    o.foto = capa ? capa.img : null;
    o.fotoGeo = [...fs].reverse().find((f) => f.geo?.rumo != null)?.geo || capa?.geo || null;
  },

  // Fotos para a IA, até "max": uma nova de cada tipo, depois as outras novas (ex.: mais folhas de perto),
  // depois a guardada mais recente de cada tipo que ainda não entrou e, por fim, as demais guardadas
  fotosParaIA(guardadas, novas, max = 5) {
    const lista = [], tipos = new Set();
    const umaPorTipo = (fs) => { for (const f of fs) if (lista.length < max && !tipos.has(f.tipo)) { lista.push(f); tipos.add(f.tipo); } };
    const resto = (fs) => { for (const f of fs) if (lista.length < max && !lista.includes(f)) lista.push(f); };
    const antigas = [...guardadas].reverse();
    umaPorTipo(novas); resto(novas); umaPorTipo(antigas); resto(antigas);
    return lista.map((f) => ({ imagem: f.img, tipo: f.tipo }));
  },

  // Texto do próximo cuidado: "pendente" quando nunca foi registrado
  quandoCuidado(c, tipo) {
    if (tipo === "rega" ? c.regaPendente : c.aduboPendente) return "pendente";
    return JD.util.quando(tipo === "rega" ? c.proxima : c.proximoAdubo);
  },

  // ---------- Campo Espécie com busca (catálogo + texto livre + palpites da foto) ----------
  campoEspecie(pref, rotulo = "Espécie") {
    return `<label for="${pref}-esp">${rotulo}</label>
      <div class="campo-ia esp-busca" id="${pref}-esp-box">
        <input id="${pref}-esp" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false"
          placeholder="Busque pelo nome popular ou científico" role="combobox" aria-expanded="false" aria-controls="${pref}-esp-lista">
        <span class="ia-sobre" aria-hidden="true"><i class="giro"></i>Identificando pela foto…</span>
      </div>
      <div class="esp-lista" id="${pref}-esp-lista" role="listbox" hidden></div>
      <div class="esp-cands" id="${pref}-esp-cands"></div>`;
  },

  // Liga o campo. aoEscolher(escolha) recebe { esp } (catálogo) ou { livre: { cient, nome } } (fora do catálogo).
  ligarEspecie(pref, aoEscolher) {
    const u = JD.util, inp = this.$(`#${pref}-esp`), lista = this.$(`#${pref}-esp-lista`), cands = this.$(`#${pref}-esp-cands`);
    let escolha = null, palpites = [];
    const rotulo = (e) => `${e.nome}${e.cient && e.cient !== e.nome ? ` (${e.cient})` : ""}`;
    const linha = (e, i, extra = "") => `<button type="button" class="esp-op" data-i="${i}">${e.emoji || "🌿"}<span><b>${u.esc(e.nome)}</b>${extra}<br>
      <i>${u.esc(e.cient || "")}</i>${e.apelidos?.length ? `<small> · ${u.esc(e.apelidos.slice(0, 3).join(", "))}</small>` : ""}</span></button>`;
    let opcoes = [];
    const fechar = () => { lista.hidden = true; inp.setAttribute("aria-expanded", "false"); };
    const desenhar = () => {
      const q = escolha ? "" : inp.value.trim(), achados = q ? JD.busca.especies(q, 40) : [];
      opcoes = [];
      let h = "";
      // Palpites da foto entram no topo enquanto a busca está vazia (ou batem com o texto)
      const daFoto = q ? [] : palpites;
      if (daFoto.length) {
        h += `<p class="esp-titulo">Palpites pela foto</p>`;
        for (const c of daFoto) { opcoes.push(c); h += linha(c.esp || { nome: c.nome, cient: c.cient, emoji: "📷" }, opcoes.length - 1, ` <span class="tag">${c.confianca}%</span>`); }
      }
      if (q) {
        if (achados.length) h += `<p class="esp-titulo">No catálogo</p>`;
        for (const e of achados) { opcoes.push({ esp: e }); h += linha(e, opcoes.length - 1); }
        opcoes.push({ livre: { cient: q, nome: q } });
        h += `<button type="button" class="esp-op livre" data-i="${opcoes.length - 1}">✍️<span><b>Usar “${u.esc(q)}”</b><br><small>${achados.length ? "Não é nenhuma dessas? " : "Fora do catálogo: "}a IA confere o nome e monta a ficha</small></span></button>`;
      } else {
        h += `<p class="esp-titulo">${JD.especies.length} espécies no catálogo. Digite parte do nome (aceita sem acento e com erro)</p>`;
        const todas = [...JD.especies].sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
        for (const e of todas) { opcoes.push({ esp: e }); h += linha(e, opcoes.length - 1); }
      }
      lista.innerHTML = h;
      lista.hidden = false; inp.setAttribute("aria-expanded", "true");
    };
    const escolher = (op, avisar = true) => {
      escolha = op.esp ? { esp: op.esp } : { livre: op.livre || { cient: op.cient, nome: op.nome } };
      inp.value = op.esp ? rotulo(op.esp) : rotulo(escolha.livre);
      fechar();
      cands.querySelectorAll(".esp-chip").forEach((b) => b.classList.toggle("on", b.dataset.cient === (op.esp?.cient || escolha.livre?.cient)));
      if (avisar) aoEscolher?.(escolha, true);
    };
    inp.addEventListener("focus", () => { if (escolha) inp.select(); desenhar(); setTimeout(() => inp.scrollIntoView({ block: "start", behavior: "smooth" }), 250); });
    inp.addEventListener("input", () => { escolha = null; desenhar(); });
    inp.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); if (opcoes.length) escolher(opcoes[0]); inp.blur(); } if (ev.key === "Escape") fechar(); });
    // Escolher na lista sem perder o foco antes do toque (o blur fecharia a lista)
    lista.addEventListener("mousedown", (ev) => ev.preventDefault());
    lista.addEventListener("click", (ev) => { const b = ev.target.closest(".esp-op"); if (b) { escolher(opcoes[+b.dataset.i]); inp.blur(); } });
    inp.addEventListener("blur", () => setTimeout(() => {
      fechar();
      // Digitou e saiu sem escolher: vale como texto livre (a IA confere o nome)
      const q = inp.value.trim();
      if (!escolha && q) { const exato = JD.busca.especies(q, 1)[0]; const ok = exato && JD.busca.norm(rotulo(exato)).startsWith(JD.busca.norm(q)) && JD.busca.norm(q).length > 3; escolher(ok ? { esp: exato } : { livre: { cient: q, nome: q } }); }
    }, 150));
    cands.addEventListener("click", (ev) => {
      const b = ev.target.closest(".esp-chip");
      if (b?.dataset.buscar) { inp.value = ""; escolha = null; inp.focus(); return; }
      if (b) escolher(palpites[+b.dataset.i]);
    });
    return {
      valor: () => escolha,
      definir: (op, avisar = false) => escolher(op, avisar),
      // candidatos = [{ nomeCientifico, nomesPopulares, confianca, fonte }] → chips "É uma destas?"
      palpites(lista2, titulo) {
        palpites = (lista2 || []).filter((c) => c.nomeCientifico).slice(0, 4).map((c) => {
          const esp = JD.busca.porCientifico(c.nomeCientifico);
          return { esp, cient: c.nomeCientifico, nome: esp?.nome || c.nomesPopulares?.[0] || c.nomeCientifico, confianca: c.confianca, fonte: c.fonte };
        });
        if (!palpites.length) { cands.innerHTML = ""; return palpites; }
        const atual = escolha?.esp?.cient || escolha?.livre?.cient;
        cands.innerHTML = `<p class="sub">${u.esc(titulo || "É uma destas? Toque para trocar:")}</p>` + palpites.map((c, i) =>
          `<button type="button" class="esp-chip ${(c.esp?.cient || c.cient) === atual ? "on" : ""}" data-i="${i}" data-cient="${u.esc(c.esp?.cient || c.cient)}"><b>${u.esc(c.nome)}</b> <span>${c.confianca}%</span><br><i>${u.esc(c.cient)}</i>${c.fonte === "ia" ? " · IA" : c.fonte === "ambos" ? " · IA e Pl@ntNet" : ""}</button>`).join("")
          + `<button type="button" class="esp-chip buscar" data-buscar="1">🔎 Nenhuma: buscar pelo nome</button>`;
        return palpites;
      },
      carregando(on) { this.$box?.classList.toggle("ia-carregando", on); inp.disabled = on; },
      $box: this.$(`#${pref}-esp-box`),
    };
  },

  // Escolha do campo Espécie → { especieId, ficha }. Fora do catálogo busca a ficha na IA (com cache).
  async fichaDaEscolha(escolha) {
    if (!escolha) return { especieId: null, ficha: null };
    if (escolha.esp) return { especieId: escolha.esp.id, ficha: null };
    const { cient, nome } = escolha.livre;
    let ficha;
    try { ficha = await Promise.race([JD.ia.ficha(cient, nome !== cient ? nome : undefined), new Promise((_, n) => setTimeout(() => n(new Error("demorou")), 30000))]); }
    catch (e) { console.warn("ficha", e); ficha = { nomePopular: nome, nomeCientifico: cient, semFicha: true }; }
    // A IA corrigiu a grafia e a espécie existe no catálogo: usa a do catálogo
    const local = JD.busca.porCientifico(ficha.nomeCientifico);
    return local ? { especieId: local.id, ficha: null } : { especieId: null, ficha };
  },

  modalNovaPlanta(fotoInicial = null) {
    const extras = this.TIPOS_FOTO_PLANTA.filter(([t]) => t !== "inteira");
    const [, rotInteira] = this.TIPOS_FOTO_PLANTA[0];
    const carregando = (txt) => `<span class="ia-sobre" aria-hidden="true"><i class="giro"></i>${txt}</span>`;
    this.modal(`
      <h2>Nova planta</h2>
      <p class="sub">Tire as fotos agora e o app faz o resto: identifica a espécie, guarda tudo na galeria e já faz o primeiro diagnóstico. Só a planta inteira é necessária; as outras ajudam a IA.</p>
      <div class="slots"><div class="slot"><b>${rotInteira}</b><small class="sub">a planta toda, com o vaso. Folha ou flor bem visível ajuda a identificar</small>
        ${this.campoFoto("np-foto", "📷 Fotografar")}</div></div>
      ${this.slotsFotos("np", extras)}
      <div id="np-id" class="sub" style="margin-top:8px" aria-live="polite">${JD.ia.demo() ? "Modo demo: a identificação é simulada até você ligar a IA em ⚙️." : ""}</div>
      ${this.campoEspecie("np")}
      <label>Apelido<div class="campo-ia" id="np-nome-box"><input id="np-nome" placeholder="ex.: Costela da sala">${carregando("Preenchendo pela foto…")}</div></label>
      <div id="np-sug" class="sub np-sug" aria-live="polite"></div>
      <details class="ficha-det np-det" id="np-det"><summary><span><b>📍 Local e vaso</b><br><small class="sub" id="np-resumo">sugeridos pelas fotos e pelas outras plantas</small></span></summary>
      <label>Ambiente<select id="np-amb">${this.opcoesAmbientes()}</select></label>
      ${this.campoFonteLuz("np")}
      <div class="grade2"><label>Vaso (diâmetro cm)<input id="np-diam" type="number" inputmode="numeric" value="20"></label>
        <label>Material<select id="np-mat"><option value="plastico">Plástico</option><option value="barro">Barro</option><option value="ceramica">Cerâmica</option><option value="canteiro">Canteiro</option></select></label></div>
      <label><input type="checkbox" id="np-dren" checked style="width:auto;min-height:0"> Vaso com furo de drenagem</label>
      </details>
      <p class="sub" style="margin-top:12px">Já cuidou dela? Toque numa opção. Sem resposta, ela entra no "Ponto de partida" do Hoje.</p>
      ${this.campoDataCuidado("np-rega", "💧 Última rega", "rega")}
      ${this.campoDataCuidado("np-adubo", "🧪 Último adubo", "adubo")}
      <label class="np-diag"><input type="checkbox" id="np-diag" checked style="width:auto;min-height:0"> 🩺 Fazer o primeiro diagnóstico com as fotos ao salvar (em segundo plano)</label>
      <p class="erro-form" id="np-erro" role="alert"></p>
      <div class="acoes"><button class="btn sec" onclick="JD.app.fechar()">Cancelar</button><button class="btn" id="np-ok">Salvar</button></div>
    `);
    this.ligarDataCuidado("np-rega"); this.ligarDataCuidado("np-adubo");
    const coleta = this.ligarSlots("np", extras, (t) => { if (t === "folhas") agendar(); if (t === "local") agendarEst(); });
    const prevNp = this.ligarFonteLuz("np", {}, () => this.dados.ambientes.find((a) => a.id === this.$("#np-amb").value));
    this.$("#np-amb").addEventListener("change", () => prevNp(false));

    // ---------- Pré-preenchimento: pelas outras plantas e pelas fotos ----------
    // Valor sugerido fica com borda tracejada; o campo que a pessoa mexe não é mais trocado.
    // As fotos valem mais que as outras plantas (falam desta planta), e o digitado vale mais que tudo.
    const CAMPOS = ["np-amb", "np-fl-tipo", "np-fl-dist", "np-fl-lado", "np-diam", "np-mat", "np-dren"];
    const PADRAO = { "np-amb": "", "np-fl-tipo": "", "np-fl-dist": "", "np-fl-lado": "", "np-diam": "20", "np-mat": "plastico", "np-dren": true };
    const tocado = new Set(), origem = {};
    const alvoVisual = (id) => { const el = this.$("#" + id); return el?.type === "checkbox" ? el.closest("label") : el; };
    const marcar = (id, on) => alvoVisual(id)?.classList.toggle("sugerido", on);
    const pulsar = (on) => CAMPOS.forEach((id) => alvoVisual(id)?.classList.toggle("ia-pulsando", on && !tocado.has(id)));
    // Resumo de uma linha do que está dentro de "Local e vaso" (o bloco fica fechado; toque para conferir)
    const resumoNp = () => {
      const el = this.$("#np-resumo"); if (!el) return;
      const txt = (id) => { const s = this.$("#" + id); return s?.tagName === "SELECT" ? (s.value ? s.selectedOptions[0]?.textContent.trim() : "") : (s?.value || "").trim(); };
      const fl = this.$("#np-fl-tipo")?.value ? [txt("np-fl-tipo").replace(/^\S+\s/, ""), txt("np-fl-dist") && "a " + txt("np-fl-dist")].filter(Boolean).join(" ") : "";
      el.textContent = [txt("np-amb") || "sem ambiente", fl, `vaso ${txt("np-diam") || "?"} cm, ${txt("np-mat").toLowerCase()}${this.$("#np-dren")?.checked ? "" : ", sem furo"}`].filter(Boolean).join(" · ");
    };
    this.$("#np-det").addEventListener("input", () => setTimeout(resumoNp));
    this.$("#np-det").addEventListener("change", () => setTimeout(resumoNp));
    this.$("#np-det").addEventListener("click", () => setTimeout(resumoNp, 50));
    const mostrarOrigem = (extra = "") => {
      resumoNp();
      const el = this.$("#np-sug"); if (!el) return;
      const fontes = new Set(CAMPOS.filter((id) => origem[id] && !tocado.has(id)).map((id) => origem[id]));
      const de = [fontes.has("fotos") && "pelas fotos", fontes.has("plantas") && "pelas suas outras plantas"].filter(Boolean).join(" e ");
      el.innerHTML = (de ? `✨ Local e vaso sugeridos ${de}. Toque em "Local e vaso" para conferir; os campos sugeridos têm borda tracejada.` : "") + extra;
    };
    const sugerir = (id, valor, fonte) => {
      const el = this.$("#" + id);
      if (!el || tocado.has(id) || valor == null || valor === "") return false;
      if (fonte === "plantas" && origem[id] === "fotos") return false;
      if (el.type === "checkbox") el.checked = !!valor;
      else { el.value = valor; if (el.tagName === "SELECT" && el.value !== String(valor)) { el.value = PADRAO[id]; return false; } }
      origem[id] = fonte; marcar(id, true);
      return true;
    };
    const limpar = (id) => {
      const el = this.$("#" + id); if (!el || tocado.has(id) || !origem[id]) return;
      if (el.type === "checkbox") el.checked = PADRAO[id]; else el.value = PADRAO[id];
      delete origem[id]; marcar(id, false);
    };
    for (const id of CAMPOS) {
      const tocar = () => { tocado.add(id); marcar(id, false); alvoVisual(id)?.classList.remove("ia-pulsando"); mostrarOrigem(); };
      this.$("#" + id).addEventListener("input", tocar);
      this.$("#" + id).addEventListener("change", tocar);
    }
    // Os atalhos de distância (30 cm, 1 m…) também contam como escolha da pessoa
    this.$("#np-fl-dist").closest(".fonte-luz").addEventListener("click", (ev) => {
      if (!ev.target.closest(".chip")) return;
      tocado.add("np-fl-dist"); marcar("np-fl-dist", false);
      if (!origem["np-fl-tipo"]) marcar("np-fl-tipo", false);
      mostrarOrigem();
    });
    const moda = (xs) => {
      const c = new Map(); let m = null, n = 0;
      for (const x of xs) { if (x == null || x === "") continue; const k = String(x), v = (c.get(k) || 0) + 1; c.set(k, v); if (v > n) { n = v; m = x; } }
      return m;
    };
    // Luz: o que as plantas do mesmo cômodo já têm (fonte e lado mais comuns, distância do meio)
    const sugerirLuzVizinhas = () => {
      for (const id of ["np-fl-tipo", "np-fl-dist", "np-fl-lado"]) if (origem[id] === "plantas") limpar(id);
      const amb = this.$("#np-amb").value;
      const viz = amb ? this.dados.plantas.filter((p) => p.ambienteId === amb && p.fonteLuz) : [];
      if (viz.length) {
        sugerir("np-fl-tipo", moda(viz.map((p) => p.fonteLuz.tipo)), "plantas");
        const ds = viz.map((p) => p.fonteLuz.distanciaM).filter((d) => d != null).sort((a, b) => a - b);
        if (ds.length) sugerir("np-fl-dist", JD.util.metros(ds[Math.floor(ds.length / 2)]), "plantas");
        sugerir("np-fl-lado", moda(viz.map((p) => p.fonteLuz.lado)), "plantas");
      }
      prevNp(false); mostrarOrigem();
    };
    this.$("#np-amb").addEventListener("change", sugerirLuzVizinhas);
    // Outras plantas: cômodo da última cadastrada e o vaso mais usado
    const outras = [...this.dados.plantas].sort((a, b) => (b._t || 0) - (a._t || 0) || String(b.criadoEm || "").localeCompare(String(a.criadoEm || "")));
    if (outras.length) {
      sugerir("np-amb", outras.find((p) => p.ambienteId && this.dados.ambientes.some((a) => a.id === p.ambienteId))?.ambienteId, "plantas");
      sugerir("np-diam", moda(outras.map((p) => p.vaso?.diametroCm)), "plantas");
      sugerir("np-mat", moda(outras.map((p) => p.vaso?.material)), "plantas");
      const dren = moda(outras.map((p) => (p.vaso ? (p.vaso.drenagem ? "sim" : "nao") : null)));
      if (dren) sugerir("np-dren", dren === "sim", "plantas");
      sugerirLuzVizinhas();
    }
    // Fotos: a IA olha a planta inteira e o local (até 3 fotos pequenas) e estima vaso, luz e cômodo
    let seqEst = 0, tempoEst = null;
    const estimar = async () => {
      const fotos = [["inteira", coleta.inteira], ["local", coleta.local], ["folhas", (coleta.folhas || [])[0]]].filter(([, f]) => f).slice(0, 3);
      if (!fotos.length || !this.$("#np-sug")) return;
      const minha = ++seqEst;
      mostrarOrigem(`<div><i class="giro"></i> Estimando ambiente, luz e vaso pelas fotos…</div>`); pulsar(true);
      let extra = "";
      try {
        const imagens = [];
        for (const [tipo, f] of fotos) imagens.push({ imagem: await JD.ia.reduzirDataUrl(f.img, 800), tipo, ...this.condicaoFoto({ geo: f.geo, hora: new Date().toISOString() }) });
        const ambs = this.dados.ambientes.map((a) => ({ id: a.id, nome: a.nome, tipo: a.tipo, interno: a.interno, luz: a.luz, janelaVoltadaPara: a.orientacao }));
        const rumos = fotos.map(([tipo, f], i) => (f.geo?.rumo != null ? { foto: i + 1, tipo, rumo: f.geo.rumo } : null)).filter(Boolean);
        const r = await Promise.race([JD.ia.estimarCadastro(imagens, ambs, rumos.length ? rumos : null), new Promise((_, nao) => setTimeout(() => nao(new Error("demorou demais")), 40000))]);
        if (minha !== seqEst || !this.$("#np-sug")) return;
        if (r.ambienteId && this.dados.ambientes.some((a) => a.id === r.ambienteId) && sugerir("np-amb", r.ambienteId, "fotos")) sugerirLuzVizinhas();
        if (r.fonteLuz && r.fonteLuz !== "nenhuma_visivel") sugerir("np-fl-tipo", r.fonteLuz, "fotos");
        if (r.distanciaM > 0) sugerir("np-fl-dist", JD.util.metros(Math.round(r.distanciaM * 10) / 10), "fotos");
        // Para onde a abertura está voltada: rumo da foto do local + onde a luz aparece nela
        const giro = { frente: 0, direita: 90, atras: 180, esquerda: 270 }[r.fonteNaFoto], rumoLocal = coleta.local?.geo?.rumo;
        if (giro != null && rumoLocal != null && r.fonteLuz !== "artificial") sugerir("np-fl-lado", JD.sol.ponto8(rumoLocal + giro), "fotos");
        if (r.vasoDiametroCm > 0) sugerir("np-diam", Math.round(r.vasoDiametroCm), "fotos");
        if (r.vasoMaterial && r.vasoMaterial !== "desconhecido") sugerir("np-mat", r.vasoMaterial, "fotos");
        if (r.drenagem === "sim" || r.drenagem === "nao") sugerir("np-dren", r.drenagem === "sim", "fotos");
        prevNp(false);
        if (r.resumo) extra = `<div>📷 ${JD.util.esc(r.resumo)}${r.demo ? " · demo" : ""}</div>`;
      } catch (e) {
        console.warn("Estimativa pelas fotos falhou", e);
        if (minha === seqEst) extra = `<div>Não consegui estimar pelas fotos agora. Preencha o que souber.</div>`;
      } finally {
        if (minha === seqEst) { pulsar(false); mostrarOrigem(extra); }
      }
    };
    const agendarEst = () => { clearTimeout(tempoEst); tempoEst = setTimeout(estimar, 1200); };
    // Identificação pela planta inteira e pelas folhas de perto (até 5 fotos; o servidor junta Pl@ntNet e a leitura da IA).
    // Folha nova refaz a consulta, a não ser que a pessoa já tenha escolhido a espécie no campo.
    let identificando = false, espManual = false, nomeAuto = "", seq = 0, tempo = null, preFicha = null;
    // A ficha da espécie escolhida já começa a ser buscada na hora, para o Salvar não esperar
    const prepararFicha = (esc) => { preFicha = esc ? { esc, prom: this.fichaDaEscolha(esc) } : null; };
    // Escolha na mão (palpite ou busca): o apelido acompanha, se ainda for o nome automático, e o aviso de cima diz o que foi escolhido
    let topCient = "";
    const esp = this.ligarEspecie("np", (esc, manual) => {
      prepararFicha(esc);
      if (!manual) return;
      espManual = true;
      const nome = esc.esp?.nome || esc.livre?.nome || "", cient = esc.esp?.cient || esc.livre?.cient || "";
      const nomeEl = this.$("#np-nome");
      if (nomeEl && nome && (!nomeEl.value.trim() || nomeEl.value === nomeAuto)) nomeEl.value = nomeAuto = nome;
      const alvo = this.$("#np-id");
      if (alvo && topCient)
        alvo.innerHTML = `Você escolheu <b>${JD.util.esc(nome)}</b>${cient && cient !== nome ? ` <i>(${JD.util.esc(cient)})</i>` : ""}${JD.busca.norm(cient) === JD.busca.norm(topCient) ? ", o palpite mais provável" : ""}. A ficha de cuidados segue esta espécie.`;
    });
    const box = (id, on) => { const b = this.$(`#${id}-box`); if (!b) return; b.classList.toggle("ia-carregando", on); b.querySelector("select,input").disabled = on; };
    const carregandoCampos = (on, comNome) => { identificando = on; box("np-esp", on); box("np-nome", on && comNome); };
    const identificar = async () => {
      const fotos = [coleta.inteira, ...(coleta.folhas || [])].filter(Boolean).slice(0, 5);
      if (!fotos.length || espManual || !this.$("#np-id")) return;
      const minha = ++seq, alvo = this.$("#np-id"), nomeEl = this.$("#np-nome"), u = JD.util;
      const comNome = !nomeEl.value || nomeEl.value === nomeAuto;
      alvo.innerHTML = `<i class="giro"></i> Identificando pela${fotos.length > 1 ? `s ${fotos.length} fotos` : " foto"}…`;
      carregandoCampos(true, comNome);
      try {
        // Pl@ntNet responde em poucos segundos; quando ela fica em dúvida a IA confere as fotos (mais uns segundos)
        const r = await Promise.race([JD.ia.identificar(fotos.map((f) => f.img)), new Promise((_, nao) => setTimeout(() => nao(new Error("demorou demais")), 45000))]);
        if (minha !== seq || !this.$("#np-id")) return; // chegou uma foto nova no meio ou o formulário fechou
        const ps = esp.palpites(r.candidatos || [], "Não tenho certeza. É uma destas? Toque para trocar:");
        if (!ps.length) { alvo.textContent = "Não reconheci a espécie. Busque pelo nome no campo abaixo ou tente outra foto."; return; }
        const [top, seg] = ps;
        const alta = top.confianca >= 60 && (!seg || top.confianca - seg.confianca >= 20);
        if (alta && ps.length > 1) esp.palpites(r.candidatos, "Outras possibilidades:");
        const quem = `<b>${u.esc(top.nome)}</b> <i>(${u.esc(top.cient)})</i>`;
        const extra = `${fotos.length > 1 ? ` · ${fotos.length} fotos` : ""}${r.revisadoPorIA ? " · conferido pela IA" : ""}${r.demo ? " · demo" : ""}`;
        alvo.innerHTML = alta ? `Identifiquei ${quem}, ${top.confianca}% de confiança${extra}`
          : `Não tenho certeza. O mais provável é ${quem} (${top.confianca}%)${extra}. Se não for, toque na certa abaixo ou busque pelo nome.`;
        esp.definir(top); topCient = top.cient;
        prepararFicha(esp.valor());
        if (comNome && (!nomeEl.value || nomeEl.value === nomeAuto)) nomeEl.value = nomeAuto = top.nome;
      } catch (e) {
        if (minha === seq && this.$("#np-id")) alvo.textContent = "Não consegui identificar agora (" + e.message + "). Busque a espécie pelo nome ou tente de novo.";
      } finally {
        if (minha === seq) carregandoCampos(false);
      }
    };
    const agendar = () => { clearTimeout(tempo); tempo = setTimeout(identificar, 900); };
    this.previewFoto("np-foto", (img, geo) => { coleta.inteira = { img, geo }; clearTimeout(tempo); identificar(); agendarEst(); });
    // Veio da foto rápida: a foto da planta inteira já entra e a identificação começa sozinha
    if (fotoInicial) {
      coleta.inteira = fotoInicial;
      const alvo = this.$("#np-foto-alvo"); if (alvo) alvo.innerHTML = `<img src="${fotoInicial.img}" alt="">`;
      identificar(); agendarEst();
    }
    this.$("#np-ok").onclick = async () => {
      const btn = this.$("#np-ok"), erroEl = this.$("#np-erro");
      if (btn.disabled) return;
      erroEl.textContent = "";
      // Identificação em andamento: espera ela terminar (até 45 s) e salva sozinho, sem pedir para tocar de novo
      if (identificando) {
        btn.disabled = true; btn.textContent = "Identificando…";
        for (let k = 0; k < 90 && identificando; k++) await new Promise((ok) => setTimeout(ok, 500));
        btn.disabled = false; btn.textContent = "Salvar";
        if (!this.$("#np-ok")) return;
      }
      // O iPhone ignora o "max" do campo de data: confere aqui
      const datas = { rega: this.$("#np-rega").value, adubo: this.$("#np-adubo").value };
      const fonteLuz = this.lerFonteLuz("np");
      if (fonteLuz && fonteLuz.distanciaM == null && this.$("#np-fl-dist").value.trim()) { erroEl.textContent = "Não entendi a distância até a luz. Use algo como 1,2 m ou 80 cm."; return; }
      if (Object.values(datas).some((d) => d && d > JD.util.hoje())) { erroEl.textContent = "A data do último cuidado não pode ser no futuro."; return; }
      btn.disabled = true; btn.textContent = "Salvando…";
      const diagnosticar = this.$("#np-diag").checked;
      let novoId = null, nFotos = 0;
      try {
        // Espécie: catálogo ou ficha da IA (já em andamento desde a escolha). Sem escolha, fica a genérica.
        const esc = esp.valor();
        if (esc?.livre) btn.textContent = "Buscando a ficha…";
        const { especieId: idEsc, ficha } = preFicha && preFicha.esc === esc ? await preFicha.prom : await this.fichaDaEscolha(esc);
        btn.textContent = "Salvando…";
        const especieId = idEsc || (ficha ? null : JD.especies[0].id);
        const p = {
          id: JD.util.id(), apelido: this.$("#np-nome").value.trim() || "Minha planta", especieId, ficha,
          ambienteId: this.$("#np-amb").value || null, saude: 80, criadoEm: JD.util.hoje(),
          vaso: { diametroCm: +this.$("#np-diam").value || 20, material: this.$("#np-mat").value, drenagem: this.$("#np-dren").checked },
        };
        if (fonteLuz) p.fonteLuz = fonteLuz;
        const novas = this.novasFotos(coleta);
        this.juntarFotos(p, novas, "inteira");
        await JD.db.salvar("plantas", p);
        novoId = p.id; nFotos = novas.length;
        for (const f of novas) await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: p.id, tipo: "foto", data: JD.util.hoje(), detalhe: f.tipo, geo: f.geo });
        // Cuidados informados pela pessoa (sem XP: não foram feitos agora)
        for (const [tipo, data] of Object.entries(datas))
          if (data) await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: p.id, tipo, data, detalhe: "informado no cadastro" });
      } catch (e) {
        console.error("Falha ao salvar planta", e);
        erroEl.textContent = "Não consegui salvar: " + (e?.message || e) + ". Tente de novo.";
        btn.disabled = false; btn.textContent = "Salvar";
        return;
      }
      // A planta já está gravada: daqui em diante um erro não pode prender a pessoa no formulário
      this.fechar();
      try { await JD.game.ganhar("planta", this.perfil); } catch (e) { console.error(e); }
      try { await this.recarregar(); } catch (e) { console.error(e); }
      this.ir("plantas");
      // Primeiro diagnóstico com todas as fotos do cadastro, para não precisar fotografar de novo
      if (diagnosticar && nFotos) this.reanalisar(novoId, true);
    };
  },

  // Ficha técnica da espécie: a da própria planta, a do cache do aparelho ou a da IA (pedida uma vez por espécie).
  // Lembra a promessa em memória para não repetir o pedido enquanto ele anda. Nunca espera mais que `limiteMs`.
  fichaDa(p, limiteMs = 25000) {
    if (p.ficha) return Promise.resolve(p.ficha);
    const esp = this.especieDa(p);
    if (!esp.cient) return Promise.resolve(null);
    const k = esp.cient.toLowerCase(), memo = (this._fichas = this._fichas || new Map());
    if (!memo.has(k)) {
      const prom = JD.ia.ficha(esp.cient, esp.nome).catch(() => null);
      memo.set(k, prom);
      prom.then((f) => { if (!f || f.demo) memo.delete(k); }); // falhou ou é demo: pode tentar de novo depois
    }
    return Promise.race([memo.get(k), new Promise((ok) => setTimeout(() => ok(null), limiteMs))]);
  },

  // Fichas que ainda não estão no aparelho são buscadas em segundo plano, uma por vez, depois que o app abre.
  // Assim a ficha já aparece completa quando a planta é aberta (cada espécie custa uma chamada, uma vez só).
  async aquecerFichas() {
    if (JD.ia.demo() || !navigator.onLine) return;
    const vistos = new Set();
    for (const p of this.dados.plantas) {
      const esp = this.especieDa(p);
      if (p.ficha || !esp.cient || vistos.has(esp.cient)) continue;
      vistos.add(esp.cient);
      if (await JD.db.pegar("cacheFichas", esp.cient.toLowerCase()).catch(() => null)) continue;
      await this.fichaDa(p, 60000);
    }
  },

  htmlFicha(f, p, amb, luzP) {
    const u = JD.util;
    return `<h3 style="margin-top:16px">Ficha técnica ${f?.demo ? '<span class="tag">demo</span>' : ""}</h3>
      ${f ? `<ul class="lista">
        <li><b>Luz:</b> ${u.esc(f.luz)}${luzP ? ` · local atual: ${u.esc(luzP.nivel)} (a ${u.metros(luzP.distanciaM)} ${luzP.fonte.de}${amb ? ", " + u.esc(amb.nome) : ""})` : amb ? ` · local atual: ${u.esc(amb.luz || "?")}` : ""}</li>
        <li><b>Rega:</b> ${u.esc(f.regaComo)}</li>
        <li><b>Umidade do ar:</b> ${u.esc(f.umidadeAr)} · <b>Temperatura:</b> ${f.temperaturaMinC} a ${f.temperaturaMaxC} °C</li>
        <li><b>Adubo:</b> ${u.esc(f.aduboTipo)} · a cada ${f.aduboIntervaloDias} dias</li>
        <li><b>Substrato:</b> ${u.esc(f.substrato)}</li>
        <li><b>Tóxica para pets:</b> ${f.toxicaPets ? "sim ⚠️" : "não"}</li>
        ${(f.cuidadosEspeciais || []).map((x) => `<li>${u.esc(x)}</li>`).join("")}
        ${(f.problemasComuns || []).map((x) => `<li>🔎 ${u.esc(x)}</li>`).join("")}
      </ul>` : `<p class="sub">Ficha indisponível no momento (sem conexão ou servidor fora). Ela aparece aqui quando a conexão voltar.</p>`}`;
  },

  // Abre na hora: tudo o que já está no aparelho entra direto; a ficha técnica, se ainda não estiver guardada,
  // chega depois sem segurar a janela (antes a janela só abria quando a IA respondia, vários segundos).
  // Data do último cuidado por toque (Hoje, 2 ou 3 dias...), com a data exata como opção. Grava no campo de data.
  campoDataCuidado(id, rotulo, tipo, valor = "") {
    const ops = tipo === "rega" ? [["Hoje", 0], ["2 ou 3 dias", 2], ["1 semana", 7]] : [["Neste mês", 15], ["1 a 2 meses", 45], ["Faz tempo", 90]];
    return `<div class="data-cuidado"><b>${rotulo}</b>
      <div class="chips">${ops.map(([t, d]) => `<button type="button" class="chip" data-alvo="${id}" data-dias="${d}">${t}</button>`).join("")}<button type="button" class="chip" data-alvo="${id}" data-dias="">Não sei</button></div>
      <label class="data-outra">Ou a data exata<input id="${id}" type="date" max="${JD.util.hoje()}" value="${valor || ""}"></label></div>`;
  },
  ligarDataCuidado(id) {
    const campo = this.$("#" + id), chips = [...this.$("#modal-corpo").querySelectorAll(`[data-alvo="${id}"]`)];
    const marcar = (b) => chips.forEach((c) => c.classList.toggle("on", c === b));
    chips.forEach((b) => (b.onclick = () => {
      campo.value = b.dataset.dias === "" ? "" : JD.util.somaDias(JD.util.hoje(), -+b.dataset.dias);
      marcar(b); this._modalSujo = true;
    }));
    campo.addEventListener("change", () => marcar(null));
  },

  modalPlanta(id) {
    const u = JD.util, p = this.dados.plantas.find((x) => x.id === id);
    if (!p) return;
    const esp = this.especieDa(p), c = p._calc || {};
    const amb = this.dados.ambientes.find((a) => a.id === p.ambienteId);
    const hist = this.dados.eventos.filter((e) => e.plantaId === id && e.tipo !== "chat").sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 12);
    const nChat = this.mensagensChat(id).length;
    const fotosNovas = this.fotosSemDiagnostico(p);
    const icone = { rega: "💧", adubo: "🧪", poda: "✂️", replantio: "🪴", foto: "📷", diagnostico: "🩺", mudanca: "📍", cuidado: "✅", adiada: "⏭️" };
    const luzP = JD.sol.naPlanta(p, amb, this.perfil.local);
    const fotos = this.fotosDe(p);
    const resumoLuz = [amb?.nome, luzP ? `${luzP.nivel}, a ${u.metros(luzP.distanciaM)} ${luzP.fonte.de}` : amb?.luz].filter(Boolean).join(" · ") || "informar";
    const tileCuidado = (tipo) => {
      const rega = tipo === "rega", pend = rega ? c.regaPendente : c.aduboPendente;
      return `<div class="tile tile-cuidado"><span>${rega ? "Próxima rega" : "Próximo adubo"}</span>
        <b>${rega ? "💧" : "🧪"} ${pend ? "sem registro" : u.dataBR(rega ? c.proxima : c.proximoAdubo)}</b>
        <small>${pend ? "toque abaixo quando fizer" : rega ? `última ${u.dataBR(c.ultimaRega)} · a cada ~${c.intervalo} dias${c.adiadaPorChuva ? " · adiada pela chuva" : ""}`
          : `último ${u.dataBR(c.ultimoAdubo)} · a cada ~${c.intAdubo} dias${c.crescendo ? "" : " (inverno)"}`}</small>
        <button class="btn mini ${rega ? "" : "sec"}" onclick="JD.app.registrar('${id}','${tipo}')">${rega ? "💧 Reguei" : "🧪 Adubei"}</button></div>`;
    };
    this.modal(`
      <div class="linha">${this.thumb(p)}<div class="cresce"><h2 style="margin:0">${u.esc(p.apelido)}</h2>
        <p class="sub">${u.esc(esp.nome || "")} · <i>${u.esc(esp.cient || "")}</i></p></div><button class="btn mini sec" style="flex:none" onclick="JD.app.modalEditarPlanta('${id}')" aria-label="Editar dados da planta">✏️ Editar</button></div>
      <div class="saude"><i style="width:${p.saude ?? 80}%;background:${u.corSaude(p.saude ?? 80)}"></i></div>
      <p class="sub">Saúde ${p.saude ?? 80}/100${p.diagnostico ? "" : " · ainda sem diagnóstico"}</p>
      <div class="ficha-acoes">
        <button class="btn" onclick="JD.app.modalDiagnostico('${id}')">🩺 Examinar${fotos.length && fotosNovas.length && p.diagnostico ? ` <span class="contador">${fotosNovas.length} nova(s)</span>` : ""}</button>
        <button class="btn sec" onclick="JD.app.modalChat('${id}')">💬 Perguntar${nChat ? ` <span class="contador">${nChat}</span>` : ""}</button>
      </div>
      <div id="diag-${id}">${this.blocoDiagnostico(p)}</div>

      <h3 class="ficha-sec">Cuidados</h3>
      <div class="grade2">${tileCuidado("rega")}${tileCuidado("adubo")}</div>
      <div class="acoes" style="justify-content:flex-start;margin-top:6px;align-items:center">
        <button class="btn mini sec" onclick="JD.app.registrar('${id}','poda')">✂️ Podei</button>
        <button class="btn mini sec" onclick="JD.app.registrar('${id}','replantio')">🪴 Replantei</button>
        ${c.ultimaPoda ? `<span class="sub">última poda ${u.dataBR(c.ultimaPoda)}</span>` : ""}
      </div>
      ${(c.alertas || []).length ? `<div class="card"><b>⚠️ Alertas</b><ul class="lista">${c.alertas.map((a) => `<li>${u.esc(a)}</li>`).join("")}</ul></div>` : ""}

      <div class="linha ficha-sec"><h3 class="cresce">📸 Fotos (${fotos.length})</h3><button class="btn mini sec" onclick="JD.app.modalFotosPlanta('${id}')">＋ Fotos</button></div>
      ${fotos.length ? `<div class="seg-fotos" role="tablist"><button class="chip ${this._vistaFotos === "tempo" ? "" : "on"}" data-vista="grade">Grade</button><button class="chip ${this._vistaFotos === "tempo" ? "on" : ""}" data-vista="tempo">Linha do tempo</button></div>` : ""}
      <div id="pl-fotos">${this._vistaFotos === "tempo" && fotos.length ? this.linhaDoTempo(p) : this.galeria(fotos, "p:" + id)}</div>

      <div id="pl-ficha" data-planta="${id}">${p.ficha || !esp.cient ? this.htmlFicha(p.ficha, p, amb, luzP)
        : `<h3 style="margin-top:16px">Ficha técnica</h3><p class="sub carregando">Carregando a ficha técnica…</p>`}</div>

      <details class="ficha-det"><summary><span><b>☀️ Luz e local</b><br><small class="sub">${u.esc(resumoLuz)}</small></span></summary>
        ${luzP ? `<p class="sub" id="pl-luz-resumo">${this.textoLuzPlanta(luzP)}</p>` : `<p class="sub" id="pl-luz-resumo">Informe abaixo a distância até a janela ou a fonte de luz para o app estimar a luz que chega nela.</p>`}
        <label>Ambiente<select id="pl-amb">${this.opcoesAmbientes(p.ambienteId)}</select></label>
        ${this.campoFonteLuz("pl", p.fonteLuz || {})}
        <h3 style="margin-top:14px;font-size:15px">📷 Direção da foto</h3>
        ${p.fotoGeo ? this.blocoExposicao(p.fotoGeo) : `<p class="sub">Nenhuma foto com localização e direção. Tire uma foto "🌤️ Local e luz" apontando o celular para a planta.</p>`}
      </details>

      <details class="ficha-det"><summary><b>🕘 Histórico</b>&nbsp;<span class="sub">(${hist.length})</span></summary>
        ${hist.map((e) => `<div class="sub">${icone[e.tipo] || "•"} ${u.dataBR(e.data)} · ${e.tipo}${e.tipo !== "foto" && e.detalhe ? ": " + u.esc(String(e.detalhe).slice(0, 80)) : ""}${e.geo?.rumo != null ? ` · 🧭 ${JD.sol.ponto8(e.geo.rumo)} ${e.geo.rumo}°` : ""}</div>`).join("") || '<p class="sub">Nada registrado ainda.</p>'}
      </details>

      <div class="acoes"><button class="btn sec" onclick="JD.app.apagarPlanta('${id}')">🗑️ Remover</button><button class="btn" onclick="JD.app.fechar()">Fechar</button></div>
    `);
    this._fichaAberta = id;
    this.$("#modal-corpo").querySelectorAll("[data-vista]").forEach((b) => (b.onclick = () => {
      this._vistaFotos = b.dataset.vista;
      this.$("#modal-corpo").querySelectorAll("[data-vista]").forEach((x) => x.classList.toggle("on", x === b));
      this.$("#pl-fotos").innerHTML = this._vistaFotos === "tempo" ? this.linhaDoTempo(p) : this.galeria(fotos, "p:" + id);
    }));
    this.$("#modal-corpo").dataset.autosalva = "1"; // a ficha grava cada campo sozinha: nada a perder ao fechar
    if (!p.ficha && esp.cient) this.fichaDa(p).then((f) => {
      const alvo = this.$("#pl-ficha");
      if (alvo && alvo.dataset.planta === id && this.$("#modal").open) alvo.innerHTML = this.htmlFicha(f, p, amb, luzP);
    });
    this.$("#pl-amb").onchange = async (ev) => {
      p.ambienteId = ev.target.value || null; delete p.pos;
      await JD.db.salvar("plantas", this.limpa(p));
      await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: id, tipo: "mudanca", data: JD.util.hoje(), detalhe: "mudou de ambiente" });
      await this.recarregar(); JD.util.toast("Ambiente atualizado"); prevPl(false);
    };
    // Distância até a luz: salva sozinha ao mudar (e anota no histórico quando a distância muda)
    const prevPl = this.ligarFonteLuz("pl", p, () => this.dados.ambientes.find((a) => a.id === p.ambienteId), async (fl) => {
      if (fl && fl.distanciaM == null && this.$("#pl-fl-dist")?.value.trim()) return; // texto inválido: só avisa
      const antes = p.fonteLuz?.distanciaM ?? null;
      if (fl) p.fonteLuz = fl; else delete p.fonteLuz;
      await JD.db.salvar("plantas", this.limpa(p));
      const depois = fl?.distanciaM ?? null;
      if (depois !== antes && depois != null)
        await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: id, tipo: "mudanca", data: JD.util.hoje(), detalhe: `a ${JD.util.metros(depois)} ${JD.sol.FONTES[fl.tipo].de}` });
      await this.recarregar();
      const r = JD.sol.naPlanta(p, this.dados.ambientes.find((a) => a.id === p.ambienteId), this.perfil.local);
      const resumo = this.$("#pl-luz-resumo"); if (resumo && r) resumo.innerHTML = this.textoLuzPlanta(r);
      JD.util.toast(fl ? "Distância até a luz salva" : "Distância removida");
    });
  },

  modalFotosPlanta(id) {
    const p = this.dados.plantas.find((x) => x.id === id);
    this.modal(`<h2>📷 Fotos de ${JD.util.esc(p.apelido)}</h2>
      <p class="sub">Tire quantas quiser: folhas de perto aceitam várias de uma vez (até 6), os outros tipos uma por vez. A planta guarda as 12 mais recentes. Elas ficam na galeria e entram no diagnóstico.</p>
      ${this.slotsFotos("pf", this.TIPOS_FOTO_PLANTA)}
      <div class="acoes"><button class="btn sec" onclick="JD.app.modalPlanta('${id}')">Voltar</button><button class="btn" id="pf-ok" disabled>Salvar fotos</button></div>`);
    const coleta = this.ligarSlots("pf", this.TIPOS_FOTO_PLANTA, () => (this.$("#pf-ok").disabled = false));
    this.$("#pf-ok").onclick = async () => {
      const novas = this.novasFotos(coleta);
      this.juntarFotos(p, novas, "inteira");
      await JD.db.salvar("plantas", this.limpa(p));
      for (const f of novas) await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: id, tipo: "foto", data: JD.util.hoje(), detalhe: f.tipo, geo: f.geo });
      for (let k = 0; k < novas.length; k++) await JD.game.ganhar("foto", this.perfil);
      await this.recarregar(); JD.util.toast(`${novas.length} foto(s) salvas`); this.modalPlanta(id);
    };
  },

  limpa(p) { const c = { ...p }; delete c._calc; delete c._grupo; delete c._dim; return c; },

  // Editar o cadastro: espécie (mesma busca do cadastro), apelido, ambiente, vaso e últimos cuidados.
  // Trocar a espécie recalcula ficha, rega, adubo, alertas e o modelo 3D (tudo sai de especieDa) e oferece novo diagnóstico.
  modalEditarPlanta(id) {
    const u = JD.util, p = this.dados.plantas.find((x) => x.id === id);
    if (!p) return;
    const esp = this.especieDa(p), c = p._calc || {}, v = p.vaso || {};
    const mats = { plastico: "Plástico", barro: "Barro", ceramica: "Cerâmica", canteiro: "Canteiro" };
    this.modal(`
      <h2>✏️ Editar ${u.esc(p.apelido)}</h2>
      ${this.campoEspecie("ed", "Espécie (toque para buscar e trocar)")}
      <label>Apelido<input id="ed-nome" value="${u.esc(p.apelido)}"></label>
      <label>Ambiente<select id="ed-amb">${this.opcoesAmbientes(p.ambienteId)}</select></label>
      <div class="grade2"><label>Vaso (diâmetro cm)<input id="ed-diam" type="number" inputmode="numeric" value="${v.diametroCm || 20}"></label>
        <label>Material<select id="ed-mat">${Object.entries(mats).map(([k, t]) => `<option value="${k}" ${v.material === k ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
      <label><input type="checkbox" id="ed-dren" ${v.drenagem !== false ? "checked" : ""} style="width:auto;min-height:0"> Vaso com furo de drenagem</label>
      <p class="sub" style="margin-top:12px">Últimos cuidados. Mudou? Entra no histórico como informado.</p>
      ${this.campoDataCuidado("ed-rega", "💧 Última rega", "rega", c.ultimaRega)}
      ${this.campoDataCuidado("ed-adubo", "🧪 Último adubo", "adubo", c.ultimoAdubo)}
      <label class="np-diag" id="ed-diag-box" hidden><input type="checkbox" id="ed-diag" checked style="width:auto;min-height:0"> 🩺 Refazer o diagnóstico com a espécie nova</label>
      <p class="erro-form" id="ed-erro" role="alert"></p>
      <div class="acoes"><button class="btn sec" onclick="JD.app.modalPlanta('${id}')">Cancelar</button><button class="btn" id="ed-ok">Salvar</button></div>`);
    this.ligarDataCuidado("ed-rega"); this.ligarDataCuidado("ed-adubo");
    const espIni = JD.especiePorId(p.especieId);
    let preFicha = null;
    // Apelido acompanha a espécie enquanto for o nome padrão da anterior (apelido próprio não é trocado)
    let nomeAutoEd = esp.nome || "";
    const campo = this.ligarEspecie("ed", (esc) => {
      preFicha = { esc, prom: this.fichaDaEscolha(esc) };
      const nomeEl = this.$("#ed-nome"), novo = esc.esp?.nome || esc.livre?.nome || "";
      if (nomeEl && novo && (!nomeEl.value.trim() || JD.busca.norm(nomeEl.value) === JD.busca.norm(nomeAutoEd))) nomeEl.value = nomeAutoEd = novo;
      const mudou = esc.esp ? esc.esp.cient !== esp.cient : JD.busca.norm(esc.livre.cient) !== JD.busca.norm(esp.cient);
      this.$("#ed-diag-box").hidden = !(mudou && this.fotosDe(p).length);
    });
    if (espIni) campo.definir({ esp: espIni }); else if (esp.cient) campo.definir({ livre: { cient: esp.cient, nome: esp.nome || esp.cient } });
    const escIni = campo.valor();
    this.$("#ed-ok").onclick = async () => {
      const btn = this.$("#ed-ok"), erroEl = this.$("#ed-erro");
      if (btn.disabled) return;
      const datas = { rega: this.$("#ed-rega").value, adubo: this.$("#ed-adubo").value };
      if (Object.values(datas).some((d) => d && d > u.hoje())) { erroEl.textContent = "A data do último cuidado não pode ser no futuro."; return; }
      btn.disabled = true; btn.textContent = "Salvando…";
      try {
        const esc = campo.valor(), eventos = [];
        if (esc && esc !== escIni) {
          btn.textContent = esc.livre ? "Buscando a ficha…" : "Salvando…";
          const r = preFicha && preFicha.esc === esc ? await preFicha.prom : await this.fichaDaEscolha(esc);
          const nova = r.especieId ? JD.especiePorId(r.especieId) : JD.especieDeFicha(r.ficha);
          if (nova.cient !== esp.cient) {
            p.especieAnterior = { nome: esp.nome, cient: esp.cient, em: u.hoje() };
            p.especieId = r.especieId; if (r.ficha) p.ficha = r.ficha; else delete p.ficha;
            eventos.push({ tipo: "mudanca", detalhe: `espécie corrigida: ${esp.nome} → ${nova.nome} (${nova.cient})` });
          }
        }
        p.apelido = this.$("#ed-nome").value.trim() || p.apelido;
        const amb = this.$("#ed-amb").value || null;
        if (amb !== (p.ambienteId || null)) { p.ambienteId = amb; delete p.pos; eventos.push({ tipo: "mudanca", detalhe: "mudou de ambiente" }); }
        p.vaso = { ...v, diametroCm: +this.$("#ed-diam").value || 20, material: this.$("#ed-mat").value, drenagem: this.$("#ed-dren").checked };
        await JD.db.salvar("plantas", this.limpa(p));
        for (const e of eventos) await JD.db.salvar("eventos", { id: u.id(), plantaId: id, data: u.hoje(), ...e });
        const antes = { rega: c.ultimaRega || "", adubo: c.ultimoAdubo || "" };
        for (const [tipo, data] of Object.entries(datas))
          if (data && data !== antes[tipo]) await JD.db.salvar("eventos", { id: u.id(), plantaId: id, tipo, data, detalhe: "informado na edição" });
        const refazer = !this.$("#ed-diag-box").hidden && this.$("#ed-diag").checked && eventos.some((e) => e.detalhe.startsWith("espécie"));
        await this.recarregar();
        JD.util.toast("Dados da planta atualizados");
        if (refazer) await this.reanalisar(id); // roda em segundo plano; a ficha mostra "analisando"
        this.modalPlanta(id);
      } catch (e) {
        console.error(e); erroEl.textContent = "Não consegui salvar: " + (e?.message || e);
        btn.disabled = false; btn.textContent = "Salvar";
      }
    };
  },

  async apagarPlanta(id) {
    if (!confirm("Remover esta planta e o histórico dela?")) return;
    await JD.db.apagar("plantas", id);
    for (const e of this.dados.eventos.filter((x) => x.plantaId === id)) await JD.db.apagar("eventos", e.id);
    this.fechar(); await this.recarregar(); this.ir(this.tela);
  },

  modalDiagnostico(id) {
    const p = this.dados.plantas.find((x) => x.id === id), u = JD.util, MAX = this.MAX_FOTOS_REANALISE;
    const guardadas = this.fotosDe(p).slice(-MAX).reverse(); // mais recentes primeiro
    const rot = Object.fromEntries(this.TIPOS_FOTO_PLANTA.map(([t, r]) => [t, r]));
    const fora = new Set(); // fotos salvas que a pessoa desmarcou
    // Comentário não enviado: volta se a pessoa saiu por "Voltar"/"Só guardar" ou se a última análise falhou
    const rascunhos = (this._comentarios = this._comentarios || new Map());
    const rascunho = rascunhos.get(id) ?? p.diagPendente?.comentario ?? "";
    this.modal(`
      <h2>🩺 Examinar</h2>
      ${guardadas.length ? `<p class="sub">A IA usa as fotos que você já enviou. Toque numa foto para tirar ou pôr de volta. Fotos novas são opcionais e se somam a estas (até ${MAX} no total).</p>
        <h3 style="margin-top:12px">📸 Fotos já salvas</h3>
        <div class="dg-salvas">${guardadas.map((f) => `<button type="button" class="dg-salva on" data-id="${f.id}" aria-pressed="true">
          <img ${JD.mini.attrs(f.img)} alt=""><span>${rot[f.tipo] || "📷"}</span><i aria-hidden="true">✓</i></button>`).join("")}</div>`
        : `<p class="sub">Quanto mais ângulos, melhor: planta inteira, folhas de perto e o local com a luz.</p>`}
      <label class="dg-coment"><b>💬 Seu comentário (opcional)</b>
        <textarea id="dg-coment" rows="3" maxlength="${this.MAX_COMENTARIO}" placeholder="Ex.: as folhas de baixo amarelaram faz uma semana, troquei de lugar no sábado">${u.esc(rascunho)}</textarea>
        <small class="sub">Conte o que a foto não mostra: desde quando, rega, adubo, mudança de lugar, bichinhos, ou faça uma pergunta. A IA leva em conta e responde.</small></label>
      <div class="acoes"><button class="btn sec" id="dg-voltar">Voltar</button>
        <button class="btn sec" id="dg-guardar" hidden>💾 Só guardar as fotos</button>
        <button class="btn" id="dg-ok" disabled>🔎 Analisar</button></div>
      <div id="dg-res"></div>
      <details id="dg-novas" ${guardadas.length ? "" : "open"}><summary><b>➕ ${guardadas.length ? "Acrescentar fotos novas (opcional)" : "Tirar as fotos"}</b></summary>
        ${this.slotsFotos("dg", this.TIPOS_FOTO_PLANTA)}
      </details>
    `);
    const botao = this.$("#dg-ok");
    const comentario = () => this.$("#dg-coment").value.trim();
    const guardarRascunho = () => rascunhos.set(id, comentario());
    this.$("#dg-voltar").onclick = () => { guardarRascunho(); this.modalPlanta(id); };
    let coleta = {};
    // Novas primeiro; depois as salvas marcadas, das mais recentes para as mais antigas, até o limite
    const escolha = () => {
      const novas = this.novasFotos(coleta).slice(0, MAX);
      const salvas = guardadas.filter((f) => !fora.has(f.id)).slice(0, MAX - novas.length);
      return { novas, salvas };
    };
    const atualizar = () => {
      const { novas, salvas } = escolha(), n = novas.length + salvas.length;
      this.$("#dg-guardar").hidden = !novas.length;
      botao.disabled = !n;
      botao.textContent = !n ? "🔎 Analisar" : novas.length && salvas.length ? `🔎 Analisar ${n} fotos (${salvas.length} salvas + ${novas.length} novas)`
        : novas.length ? `🔎 Analisar ${n} foto(s) nova(s)` : `🔎 Analisar com ${n} foto(s) salva(s)`;
      // Marca como "fica de fora pelo limite" as salvas marcadas que não couberam
      const usadas = new Set(salvas.map((f) => f.id));
      this.$("#modal-corpo").querySelectorAll(".dg-salva").forEach((b) => b.classList.toggle("limite", !fora.has(b.dataset.id) && !usadas.has(b.dataset.id)));
    };
    this.$("#modal-corpo").querySelectorAll(".dg-salva").forEach((b) => (b.onclick = () => {
      const k = b.dataset.id, sai = !fora.has(k);
      sai ? fora.add(k) : fora.delete(k);
      b.classList.toggle("on", !sai); b.setAttribute("aria-pressed", String(!sai));
      atualizar();
    }));
    coleta = this.ligarSlots("dg", this.TIPOS_FOTO_PLANTA, atualizar);
    atualizar();

    // Fotos novas sem análise: só entram na galeria
    this.$("#dg-guardar").onclick = async () => {
      const novas = this.novasFotos(coleta);
      if (!novas.length) return;
      guardarRascunho();
      this.juntarFotos(p, novas, "inteira");
      await JD.db.salvar("plantas", this.limpa(p));
      for (const f of novas) await JD.db.salvar("eventos", { id: u.id(), plantaId: id, tipo: "foto", data: u.hoje(), detalhe: f.tipo, geo: f.geo });
      for (let k = 0; k < novas.length; k++) await JD.game.ganhar("foto", this.perfil, true);
      await this.recarregar(); JD.util.toast(`${novas.length} foto(s) guardadas`); this.modalPlanta(id);
    };
    // A análise roda em segundo plano: as fotos novas entram na galeria agora e a ficha mostra "analisando"
    botao.onclick = async () => {
      const { novas, salvas } = escolha();
      if (!novas.length && !salvas.length) return;
      if (this._diagAtual === id) return u.toast("Já estou analisando esta planta. Espere terminar para mandar outra análise.");
      const texto = comentario();
      botao.disabled = true;
      try {
        if (novas.length) {
          this.juntarFotos(p, novas, "inteira");
          await JD.db.salvar("plantas", this.limpa(p));
          for (const f of novas) await JD.db.salvar("eventos", { id: u.id(), plantaId: id, tipo: "foto", data: u.hoje(), detalhe: f.tipo, geo: f.geo });
          await this.recarregar();
        }
        await this.reanalisar(id, false, [...novas, ...salvas].map((f) => f.id), texto);
        rascunhos.delete(id);
        this.modalPlanta(id);
      } catch (e) { this.$("#dg-res").innerHTML = `<p class="sub">Falha: ${u.esc(e.message)}</p>`; botao.disabled = false; }
    };
  },

  // ---------- Diagnóstico: compartilhado entre "Diagnóstico com fotos" e "Reanalisar com IA" ----------
  MAX_FOTOS_REANALISE: 12,
  MAX_COMENTARIO: 1000, // mesmo limite no servidor (nucleo.js)

  // Fotos da galeria que entraram depois do último diagnóstico (pelo id; diagnósticos antigos, pela data)
  fotosSemDiagnostico(p) {
    const fotos = this.fotosDe(p), d = p.diagnostico;
    if (!d) return fotos;
    if (Array.isArray(d.fotosIds)) return fotos.filter((f) => !d.fotosIds.includes(f.id));
    return fotos.filter((f) => f.data && d.data && f.data > d.data);
  },

  // Chama a IA, guarda o resultado na planta e manda o diagnóstico anterior para o histórico (p.diagnosticos, até 10)
  // comentario = o que a pessoa escreveu na tela Examinar (fica em diagnostico.comentario)
  async rodarDiagnostico(p, fotosIA, novas, geo, comentario = "") {
    const amb = this.dados.ambientes.find((a) => a.id === p.ambienteId), esp = this.especieDa(p);
    const ctxAmb = amb ? { nome: amb.nome, luz: amb.luz, interno: amb.interno, orientacao: amb.orientacao } : {};
    const expo = JD.sol.exposicao(geo);
    const posicao = this.contextoLuzPlanta(JD.sol.naPlanta(p, amb, this.perfil.local));
    if (posicao) ctxAmb.posicaoDaPlanta = posicao;
    if (expo) ctxAmb.solDiretoEstimado = { obs: "horas de sol direto por posição solar, sem obstáculos; rumos em graus a partir do norte verdadeiro", ...expo };
    const ant = p.diagnostico;
    const anterior = ant ? { data: ant.data, saude: ant.saude, resumo: ant.resumo, ...(ant.comentario ? { comentarioDaPessoa: ant.comentario.slice(0, 400) } : {}), sinais: ant.sinais, acoes: ant.acoes } : null;
    // Espécie corrigida depois do último diagnóstico: avisa a IA para não herdar a análise da espécie errada
    if (anterior && p.especieAnterior && ant.data <= p.especieAnterior.em)
      anterior.obs = `Este diagnóstico foi feito quando a espécie estava cadastrada errada (${p.especieAnterior.cient}). A espécie certa é ${esp.cient}: reavalie tudo para ela.`;
    const d = await JD.ia.diagnosticar(fotosIA, { apelido: p.apelido, especie: esp.cient, vaso: p.vaso }, Object.keys(ctxAmb).length ? ctxAmb : null, anterior, comentario);
    // Enquanto a IA pensava a pessoa pode ter mexido na planta (ou apagado): grava sobre a versão atual
    const atual = this.dados.plantas.find((x) => x.id === p.id);
    if (!atual) return null;
    p = atual; delete p.diagPendente;
    const noturnas = fotosIA.filter((f) => f.luzNatural && f.luzNatural !== "dia").length;
    const usadas = d._fotos || fotosIA.length;
    delete d._uso; delete d._fotos;
    if (comentario) d.comentario = comentario; else delete d.respostaComentario;
    // Formato novo (problemas ligando sinal, causa e ação): preenche os campos antigos para histórico, chat e comparação
    if (Array.isArray(d.problemas)) {
      d.sinais = d.problemas.map((x) => x.sinal); d.causasProvaveis = d.problemas.map((x) => x.causa); d.acoes = d.problemas.map((x) => x.acao);
    }
    // O que foi medido (não é palpite da IA): distância até a luz, luz relativa, sol direto
    if (posicao) d.medidas = { fonte: posicao.fonte, distanciaM: posicao.distanciaM, luzRelativaPct: posicao.luzRelativaPct, nivel: posicao.nivelEstimadoNaPlanta, solHoje: posicao.solDiretoNaPlantaHoras?.hoje ?? null };
    if (ant) p.diagnosticos = [...(p.diagnosticos || []), { data: ant.data, saude: ant.saude, urgencia: ant.urgencia, resumo: ant.resumo, acoes: ant.acoes, fotos: ant.fotos, ...(ant.comentario ? { comentario: ant.comentario } : {}), ...(ant.problemas ? { problemas: ant.problemas.map((x) => x.titulo) } : {}) }].slice(-10);
    this.juntarFotos(p, novas, "inteira");
    // Ids das fotos da galeria que já passaram pela IA (para avisar quando houver fotos novas)
    const ids = new Set(fotosIA.map((f) => f.id).filter(Boolean));
    for (const f of novas) ids.add(f.id);
    p.saude = Math.round(d.saude);
    p.diagnostico = { ...d, data: JD.util.hoje(), fotos: usadas, ...(noturnas ? { fotosNoite: noturnas } : {}),fotosIds: this.fotosDe(p).filter((f) => ids.has(f.id) || !fotosIA[0]?.id).map((f) => f.id) };
    await JD.db.salvar("plantas", this.limpa(p));
    await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: p.id, tipo: "diagnostico", data: JD.util.hoje(), detalhe: d.resumo, geo });
    await JD.game.ganhar("diagnostico", this.perfil);
    await this.recarregar();
    return p.diagnostico;
  },

  // Último diagnóstico na ficha da planta, com os anteriores recolhidos
  blocoDiagnostico(p) {
    const d = p.diagnostico, u = JD.util;
    const estado = this.diagEmAndamento(p)
      ? `<div class="card diag-on"><b><i class="giro"></i> Analisando em segundo plano…</b><p class="sub">A IA está olhando as fotos. Pode fechar e cadastrar outra planta: o resultado aparece aqui sozinho.</p></div>`
      : p.diagPendente ? `<div class="card"><b>🩺 Análise pendente</b><p class="sub">Não deu para analisar agora${p.diagPendente.erro ? " (" + u.esc(p.diagPendente.erro) + ")" : ""}. O app tenta de novo ao abrir ou quando a internet voltar.</p>
          <button class="btn mini" onclick="JD.app.tentarDiagDeNovo('${p.id}')">🔄 Tentar agora</button></div>` : "";
    if (!d) return estado;
    const ants = (p.diagnosticos || []).slice().reverse();
    const historico = ants.length ? `<details><summary>Diagnósticos anteriores (${ants.length})</summary>
        ${ants.map((a) => `<div class="hist-diag"><b>${u.dataBR(a.data)} · saúde ${a.saude}/100</b><span class="sub">${u.esc(a.resumo || "")}</span>${a.comentario ? `<span class="sub">💬 Você: ${u.esc(a.comentario)}</span>` : ""}</div>`).join("")}
      </details>` : "";
    const noite = d.fotosNoite ? `<p class="sub">🌙 ${d.fotosNoite} foto(s) tirada(s) à noite ou no fim do dia, com luz artificial: a luz do local foi avaliada pela distância até a janela, pela orientação e pelas horas de sol, não pela foto.</p>` : "";
    const lista = (xs) => (xs || []).map((x) => `<li>${u.esc(x)}</li>`).join("");
    const urg = { nenhuma: "sem urgência", baixa: "urgência baixa", media: "urgência média", alta: "urgência alta" };
    const evo = { melhorou: "📈 melhorou", piorou: "📉 piorou", igual: "➖ igual ao anterior" };
    const topo = `<div class="diag-topo">
        <div class="diag-nota" style="--cor:${u.corSaude(d.saude)}"><b>${d.saude}</b><small>/100</small></div>
        <div class="cresce"><p class="diag-veredito">${u.esc(d.resumo || "")}</p>
          <span class="tag diag-urg-${u.esc(d.urgencia || "")}">${urg[d.urgencia] || "urgência ?"}</span>${evo[d.evolucao] ? `<span class="tag">${evo[d.evolucao]}</span>` : ""}</div>
      </div>`;
    const cab = `<h3>🩺 Diagnóstico · ${u.dataBR(d.data)} ${d.demo ? '<span class="tag">demo</span>' : ""}</h3>
      <p class="sub">${d.fotos || 1} foto(s) analisadas</p>`;
    const coment = d.comentario ? `<div class="diag-coment"><p><b>💬 Você comentou:</b> ${u.esc(d.comentario)}</p>${d.respostaComentario ? `<p><b>🌿 Resposta:</b> ${u.esc(d.respostaComentario)}</p>` : ""}</div>` : "";
    const conversar = `<button class="btn mini sec diag-chat" onclick="JD.app.modalChat('${p.id}', { data: '${d.data}' })">💬 Conversar sobre este diagnóstico</button>`;

    // Diagnóstico antigo (antes de 12/12/2026): listas soltas, mostradas como antes
    if (!Array.isArray(d.problemas)) {
      return `${estado}<div class="card">${cab}${topo}${coment}${noite}${conversar}
        ${(d.acoes || []).length ? `<b>O que fazer</b><ul class="lista">${lista(d.acoes)}</ul>` : ""}
        <details><summary>Ver sinais, causas e local</summary>
          <b>Sinais</b><ul class="lista">${lista(d.sinais)}</ul>
          <b>Causas prováveis</b><ul class="lista">${lista(d.causasProvaveis)}</ul>
          ${d.localComentario ? `<p>${d.localAdequado ? "✅" : "⚠️"} <b>Local:</b> ${u.esc(d.localComentario)}</p>` : ""}
        </details>${historico}</div>`;
    }

    const ordem = { alta: 0, media: 1, baixa: 2 };
    const probs = d.problemas.slice().sort((a, b) => (ordem[a.gravidade] ?? 3) - (ordem[b.gravidade] ?? 3));
    const certeza = { alta: "certeza alta", media: "certeza média", baixa: "certeza baixa" };
    const grav = { alta: "grave", media: "moderado", baixa: "leve" };
    const m = d.medidas;
    const medidas = m ? `<p class="diag-medido">📏 <b>Medido:</b> ${u.esc(m.fonte || "fonte de luz")} a ${u.metros(m.distanciaM)}, chega ~${m.luzRelativaPct}% da luz de junto dela (${u.esc(m.nivel || "")})${m.solHoje != null ? `, ${m.solHoje} h de sol direto hoje` : ""}.</p>` : "";
    return `${estado}<div class="card">${cab}${topo}${coment}${noite}${conversar}
      ${probs.length ? `<h4 class="diag-sec">O que precisa de atenção (${probs.length})</h4>
        ${probs.map((x, i) => `<div class="diag-prob grav-${u.esc(x.gravidade)}">
          <div class="diag-prob-tit"><b>${i + 1}. ${u.esc(x.titulo)}</b><span class="tag">${grav[x.gravidade] || ""}</span></div>
          <p><span class="diag-rot">👁️ Sinal</span> ${u.esc(x.sinal)}${x.base ? ` <small class="sub">(${u.esc(x.base)})</small>` : ""}</p>
          <p><span class="diag-rot">🔎 Causa</span> ${u.esc(x.causa)} <small class="sub">(${certeza[x.certeza] || "certeza ?"})</small></p>
          <p class="diag-acao"><span class="diag-rot">✅ Fazer</span> ${u.esc(x.acao)} <span class="tag quando-${(x.quando || "").replace(/\s/g, "-")}">${u.esc(x.quando || "")}</span>${(d.feitas || []).includes(d.problemas.indexOf(x)) ? `<span class="tag feito">✓ feito</span>` : ""}</p>
          <button class="diag-perguntar" onclick="JD.app.modalChat('${p.id}', { data: '${d.data}', item: ${d.problemas.indexOf(x)} })">💬 Perguntar sobre isto</button>
        </div>`).join("")}`
        : `<p class="diag-ok">✅ Nenhum problema visível agora.</p>`}
      <h4 class="diag-sec">Local e luz</h4>
      <p>${d.localAdequado ? "✅" : "⚠️"} ${u.esc(d.localComentario || "")}</p>${medidas}
      ${(d.pontosBons || []).length ? `<h4 class="diag-sec">O que está bem</h4><ul class="diag-bons">${lista(d.pontosBons)}</ul>` : ""}
      ${(d.riscos || []).length ? `<h4 class="diag-sec">Para ficar de olho <small class="sub">(sem sinal por enquanto)</small></h4>
        ${d.riscos.map((r) => `<div class="diag-risco"><b>${u.esc(r.titulo)}</b><span class="sub">${u.esc(r.porque)}</span><span>🛡️ ${u.esc(r.prevencao)}</span></div>`).join("")}` : ""}
      ${historico}
    </div>`;
  },

  // ---------- Diagnóstico em segundo plano ----------
  // O pedido fica gravado na planta (p.diagPendente = { desde, primeiro?, fotosIds?, comentario? }) e uma fila roda um por vez.
  // Se o app fechar ou a conexão cair, o pedido continua gravado e a fila retoma ao abrir o app ou ao voltar a rede.
  // Sem comentário informado (foto rápida, troca de espécie), mantém o de um pedido que ainda não foi analisado.
  async reanalisar(id, primeiro = false, fotosIds = null, comentario = null) {
    const p = this.dados.plantas.find((x) => x.id === id);
    if (!p) return;
    if (!this.fotosDe(p).length) return JD.util.toast("Adicione fotos primeiro");
    if (this._diagAtual === id) return JD.util.toast("Já estou analisando esta planta.");
    const texto = comentario ?? p.diagPendente?.comentario;
    p.diagPendente = { desde: new Date().toISOString(), ...(texto ? { comentario: texto } : {}), ...(primeiro ? { primeiro: true } : {}), ...(fotosIds?.length ? { fotosIds } : {}) };
    await JD.db.salvar("plantas", this.limpa(p));
    this._diagFalhou?.delete(id);
    JD.util.toast(`🩺 Analisando ${p.apelido} em segundo plano. Pode continuar usando o app.`);
    this.atualizarDiagNaTela(id);
    this.processarDiagnosticos();
  },

  diagEmAndamento(p) { return !!p?.diagPendente && !this._diagFalhou?.has(p.id); },
  tentarDiagDeNovo(id) { this._diagFalhou?.delete(id); this.atualizarDiagNaTela(id); this.processarDiagnosticos(); },

  async processarDiagnosticos() {
    if (this._diagRodando) return;
    this._diagRodando = true; this._diagFalhou = this._diagFalhou || new Set();
    try {
      for (;;) {
        if (navigator.onLine === false && !JD.ia.demo()) break; // retoma no evento "online"
        const p = this.dados.plantas.find((x) => x.diagPendente && !this._diagFalhou.has(x.id));
        if (!p) break;
        const pend = p.diagPendente;
        this._diagAtual = p.id;
        this.atualizarDiagNaTela(p.id);
        try {
          let fotos = this.fotosDe(p);
          if (pend.fotosIds?.length) { const escolhidas = fotos.filter((f) => pend.fotosIds.includes(f.id)); if (escolhidas.length) fotos = escolhidas; }
          fotos = fotos.slice(-this.MAX_FOTOS_REANALISE);
          if (!fotos.length) throw new Error("planta sem fotos");
          const fotosIA = [];
          for (const f of fotos) fotosIA.push({ id: f.id, imagem: await JD.ia.reduzirDataUrl(f.img, 800), tipo: f.tipo, ...this.condicaoFoto(f) });
          const geo = [...fotos].reverse().find((f) => f.geo?.rumo != null)?.geo || null;
          const d = await this.rodarDiagnostico(p, fotosIA, [], geo, pend.comentario);
          if (!d) continue; // planta apagada no meio
          JD.util.toast(`🩺 Diagnóstico de ${p.apelido} pronto: saúde ${d.saude}/100`);
        } catch (e) {
          console.error("Diagnóstico em segundo plano falhou", e);
          this._diagFalhou.add(p.id);
          const atual = this.dados.plantas.find((x) => x.id === p.id);
          if (atual?.diagPendente) { atual.diagPendente = { ...atual.diagPendente, erro: String(e?.message || e).slice(0, 200) }; await JD.db.salvar("plantas", this.limpa(atual)); }
          JD.util.toast(`Não consegui analisar ${p.apelido} agora. Tento de novo depois.`);
        }
        this._diagAtual = null;
        this.atualizarDiagNaTela(p.id);
      }
    } finally { this._diagRodando = false; this._diagAtual = null; }
  },

  // Atualiza só o que mostra o diagnóstico (lista e ficha abertas), sem fechar o que a pessoa está fazendo
  atualizarDiagNaTela(id) {
    const p = this.dados.plantas.find((x) => x.id === id);
    const bloco = document.getElementById("diag-" + id);
    if (bloco && p) bloco.innerHTML = this.blocoDiagnostico(p);
    const tag = document.getElementById("diag-tag-" + id);
    if (tag && p) tag.outerHTML = this.tagDiag(p);
  },
  tagDiag(p) {
    if (this.diagEmAndamento(p)) return `<span class="tag diag-on" id="diag-tag-${p.id}"><i class="giro"></i> analisando</span>`;
    if (p.diagPendente) return `<span class="tag alerta" id="diag-tag-${p.id}">🩺 análise pendente</span>`;
    return `<span id="diag-tag-${p.id}" hidden></span>`;
  },

  // Horário da foto e se havia luz natural, pela posição do sol no lugar da foto (ou no local do perfil).
  // Foto noturna ou no crepúsculo está com luz artificial: a IA não deve julgar a luz do local por ela.
  condicaoFoto(f) {
    const quando = f.geo?.quando || f.hora;
    if (!quando) return {};
    const d = new Date(quando);
    if (isNaN(d)) return {};
    const hora = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const lat = f.geo?.lat ?? this.perfil.local?.lat, lon = f.geo?.lon ?? this.perfil.local?.lon;
    if (lat == null || lon == null) return { hora };
    const elev = JD.sol.posicao(d, lat, lon).elevacao;
    return { hora, luzNatural: elev > 6 ? "dia" : elev > -6 ? "crepúsculo" : "noite", elevacaoSol: Math.round(elev) };
  },

  // ======================= CHAT COM A IA (por planta) =======================
  // Cada mensagem é um evento { tipo: "chat", papel: "eu" | "ia", texto, fotos: [dataURL], criadoEm }:
  // assim sincroniza com o servidor como os outros eventos e some junto se a planta for removida.
  CHAT_MAX_FOTOS: 4,
  mensagensChat(id) {
    return this.dados.eventos.filter((e) => e.plantaId === id && e.tipo === "chat").sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
  },

  // O que a IA precisa saber da planta (só texto; as fotos vão à parte)
  async contextoChat(p) {
    const esp = this.especieDa(p), c = p._calc || {}, amb = this.dados.ambientes.find((a) => a.id === p.ambienteId);
    const f = await this.fichaDa(p, 8000); // sem ficha em 8 s, a conversa segue sem ela
    const semUso = (d) => { if (!d) return null; const { _uso, _fotos, fotosIds, ...resto } = d; return resto; };
    const eventos = this.dados.eventos.filter((e) => e.plantaId === p.id && e.tipo !== "chat").sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 15)
      .map((e) => ({ data: e.data, tipo: e.tipo, detalhe: e.tipo === "foto" ? e.detalhe : String(e.detalhe || "").slice(0, 120) }));
    const fotos = this.fotosDe(p);
    return {
      hoje: JD.util.hoje(), apelido: p.apelido, especie: { nome: esp.nome, cientifico: esp.cient }, cadastradaEm: p.criadoEm, vaso: p.vaso,
      ambiente: amb ? { id: amb.id, nome: amb.nome, tipo: amb.tipo, luz: amb.luz, interno: amb.interno, orientacao: amb.orientacao } : null,
      ambientesDisponiveis: this.dados.ambientes.map((a) => ({ id: a.id, nome: a.nome })),
      fonteLuz: p.fonteLuz || null,
      cuidados: {
        rega: c.regaPendente ? "nenhuma rega registrada" : { ultima: c.ultimaRega, proxima: c.proxima, intervaloDias: c.intervalo },
        adubo: c.aduboPendente ? "nenhuma adubação registrada" : { ultimo: c.ultimoAdubo, proximo: c.proximoAdubo },
        ultimaPoda: c.ultimaPoda || null, alertas: c.alertas || [],
      },
      eventosRecentes: eventos,
      ficha: f ? { luz: f.luz, rega: f.regaComo, umidadeAr: f.umidadeAr, temperatura: `${f.temperaturaMinC} a ${f.temperaturaMaxC} °C`, adubo: f.aduboTipo, substrato: f.substrato, toxicaPets: f.toxicaPets } : null,
      saude: p.saude, diagnosticoAtual: semUso(p.diagnostico), diagnosticosAnteriores: (p.diagnosticos || []).slice(-3),
      fotosNaGaleria: { total: fotos.length, tipos: fotos.map((x) => x.tipo) },
      sol: JD.sol.exposicao(p.fotoGeo),
      luzNaPlanta: this.contextoLuzPlanta(JD.sol.naPlanta(p, amb, this.perfil.local)),
      clima: this.clima ? JD.clima.resumo(this.clima) : null, cidade: this.perfil.local?.cidade || null,
    };
  },

  // Texto da IA: escapa e aceita só **negrito** e listas com "- "
  formatarIA(texto) {
    const linhas = JD.util.esc(texto).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").split("\n");
    let html = "", lista = false;
    for (const l of linhas) {
      const item = /^\s*[-•*]\s+(.*)/.exec(l);
      if (item) { if (!lista) { html += "<ul>"; lista = true; } html += `<li>${item[1]}</li>`; continue; }
      if (lista) { html += "</ul>"; lista = false; }
      if (l.trim()) html += `<p>${l}</p>`;
    }
    return html + (lista ? "</ul>" : "");
  },

  htmlMensagem(m, hora = "") {
    const u = JD.util;
    const fotos = (m.fotos || []).map((img) => `<img src="${img}" alt="foto enviada">`).join("");
    const corpo = m.papel === "ia" ? this.formatarIA(m.texto || "") : (m.texto ? `<p>${u.esc(m.texto)}</p>` : "");
    let alt = "";
    if ((m.alteracoes || []).length)
      alt += `<div class="ch-alt${m.desfeito ? " desfeito" : ""}"><b>${m.desfeito ? "↩️ Desfeito" : "✏️ Alterei na planta"}</b>
        <ul>${m.alteracoes.map((x) => `<li>${u.esc(x)}</li>`).join("")}</ul>
        ${m.desfeito ? "" : `<button type="button" class="btn mini sec" data-acao="desfazer" data-msg="${m.id}">↩️ Desfazer</button>`}</div>`;
    if (m.especiePendente)
      alt += `<div class="ch-alt pendente"><b>🌿 Trocar a espécie para <i>${u.esc(m.especiePendente.cient)}</i>?</b>
        <p class="sub">A ficha, a rega, os alertas e a miniatura 3D passam a seguir a espécie nova, e o diagnóstico é refeito.</p>
        <div class="acoes" style="justify-content:flex-start;margin-top:6px"><button type="button" class="btn mini" data-acao="especie-sim" data-msg="${m.id}">Trocar</button>
        <button type="button" class="btn mini sec" data-acao="especie-nao" data-msg="${m.id}">Manter como está</button></div></div>`;
    if (m.especieResposta) alt += `<div class="ch-alt desfeito"><b>${u.esc(m.especieResposta)}</b></div>`;
    if ((m.naoAplicadas || []).length) alt += `<p class="sub">⚠️ Não consegui alterar: ${m.naoAplicadas.map((x) => u.esc(x)).join("; ")}</p>`;
    const origem = m.origem ? `<span class="msg-origem">🩺 ${m.origem.titulo ? u.esc(m.origem.titulo) : "diagnóstico de " + u.dataBR(m.origem.data)}</span>` : "";
    return `<div class="msg ${m.papel === "ia" ? "ia" : "eu"}">${origem}${fotos ? `<div class="msg-fotos">${fotos}</div>` : ""}${corpo}${alt}
      <span class="msg-pe">${m.demo ? "demo · " : ""}${hora}</span></div>`;
  },

  // ---------- Alterações pedidas no chat ----------
  // Aplica na planta o que a IA entendeu do pedido. Devolve { feitas: [texto], naoAplicadas: [texto], antes, eventos: [ids], especie }
  // "antes" guarda só os campos mexidos, para o Desfazer. Troca de espécie não é aplicada aqui: volta em "especie" para a pessoa confirmar.
  async aplicarAlteracoesChat(p, lista) {
    const u = JD.util, S = JD.sol, r = { feitas: [], naoAplicadas: [], antes: {}, eventos: [], especie: null };
    const guardar = (k) => { if (!(k in r.antes)) r.antes[k] = p[k] === undefined ? null : JSON.parse(JSON.stringify(p[k])); };
    const mats = { plastico: "plástico", barro: "barro", ceramica: "cerâmica", canteiro: "canteiro" };
    const nomeCuidado = { rega: "Rega", adubo: "Adubo", poda: "Poda", replantio: "Replantio" };
    let mudouPlanta = false;
    for (const a of lista || []) {
      const valor = String(a.valor ?? "").trim(), rot = a.resumo || `${a.campo}: ${valor}`;
      try {
        switch (a.campo) {
          case "especie": {
            const esp = this.especieDa(p);
            if (valor && JD.busca.norm(valor) !== JD.busca.norm(esp.cient || "")) r.especie = { cient: valor };
            break;
          }
          case "apelido":
            if (!valor) throw 0;
            guardar("apelido"); p.apelido = valor.slice(0, 60); r.feitas.push(`Apelido: ${p.apelido}`); mudouPlanta = true; break;
          case "ambiente": {
            const amb = this.dados.ambientes.find((x) => x.id === valor) || this.dados.ambientes.find((x) => JD.busca.norm(x.nome) === JD.busca.norm(valor));
            if (!amb) throw 0;
            if (amb.id === p.ambienteId) break;
            guardar("ambienteId"); guardar("pos"); p.ambienteId = amb.id; delete p.pos;
            r.feitas.push(`Ambiente: ${amb.nome}`); mudouPlanta = true;
            r.eventos.push({ tipo: "mudanca", detalhe: `mudou para ${amb.nome} (pelo chat)` });
            break;
          }
          case "vasoDiametroCm": case "vasoMaterial": case "vasoDrenagem": {
            const v = { ...(p.vaso || { diametroCm: 20, material: "plastico", drenagem: true }) };
            if (a.campo === "vasoDiametroCm") { const n = Math.round(parseFloat(valor.replace(",", "."))); if (!(n >= 3 && n <= 300)) throw 0; v.diametroCm = n; r.feitas.push(`Vaso: ${n} cm`); }
            if (a.campo === "vasoMaterial") { const k = JD.busca.norm(valor).replace(/[^a-z]/g, ""); if (!mats[k]) throw 0; v.material = k; r.feitas.push(`Vaso: ${mats[k]}`); }
            if (a.campo === "vasoDrenagem") { v.drenagem = !/^n/i.test(valor); r.feitas.push(v.drenagem ? "Vaso com furo de drenagem" : "Vaso sem furo de drenagem"); }
            guardar("vaso"); p.vaso = v; mudouPlanta = true;
            break;
          }
          case "fonteLuzTipo": case "fonteLuzDistanciaM": case "fonteLuzLado": {
            const f = { ...(p.fonteLuz || { tipo: "janela", distanciaM: null }) };
            if (a.campo === "fonteLuzTipo") { if (!S.FONTES[valor]) throw 0; f.tipo = valor; if (valor === "artificial") delete f.lado; r.feitas.push(`Fonte de luz: ${S.FONTES[valor].nome}`); }
            if (a.campo === "fonteLuzDistanciaM") { const d = u.lerMetros(valor); if (d == null) throw 0; f.distanciaM = d; r.feitas.push(`Distância até a luz: ${u.metros(d)}`); }
            if (a.campo === "fonteLuzLado") { const k = valor.toUpperCase(); if (!(k in S.RUMO4)) throw 0; f.lado = k; r.feitas.push(`Janela voltada para ${S.nomePonto[k]}`); }
            guardar("fonteLuz"); p.fonteLuz = f; mudouPlanta = true;
            break;
          }
          case "rega": case "adubo": case "poda": case "replantio": {
            const data = /^\d{4}-\d{2}-\d{2}$/.test(a.data || "") ? a.data : u.hoje();
            if (data > u.hoje()) throw 0;
            r.eventos.push({ tipo: a.campo, data, detalhe: "informado no chat" });
            r.feitas.push(`${nomeCuidado[a.campo]} registrada em ${u.dataBR(data)}`.replace("Adubo registrada", "Adubo registrado").replace("Replantio registrada", "Replantio registrado"));
            break;
          }
          default: throw 0;
        }
      } catch { r.naoAplicadas.push(rot); }
    }
    if (mudouPlanta) await JD.db.salvar("plantas", this.limpa(p));
    const ids = [];
    for (const e of r.eventos) {
      const ev = { id: u.id(), plantaId: p.id, data: u.hoje(), ...e };
      await JD.db.salvar("eventos", ev); ids.push(ev.id);
      if (["rega", "adubo", "poda", "replantio"].includes(e.tipo) && e.data === u.hoje()) await JD.game.ganhar(e.tipo, this.perfil);
    }
    r.eventos = ids;
    return r;
  },

  // Desfazer: volta os campos guardados e apaga os registros criados
  async desfazerAlteracoesChat(msg) {
    const p = this.dados.plantas.find((x) => x.id === msg.plantaId);
    if (p && msg.antes) {
      for (const [k, v] of Object.entries(msg.antes)) { if (v === null) delete p[k]; else p[k] = v; }
      await JD.db.salvar("plantas", this.limpa(p));
    }
    for (const id of msg.eventosCriados || []) await JD.db.apagar("eventos", id);
    await JD.db.salvar("eventos", { ...msg, desfeito: true });
    await this.recarregar();
  },

  // Troca de espécie confirmada no chat: mesma lógica do "Editar dados"
  async trocarEspecieChat(msg) {
    const u = JD.util, p = this.dados.plantas.find((x) => x.id === msg.plantaId);
    if (!p || !msg.especiePendente) return;
    const esp = this.especieDa(p), cient = msg.especiePendente.cient;
    const local = JD.busca.porCientifico(cient);
    const r = await this.fichaDaEscolha(local ? { esp: local } : { livre: { cient, nome: cient } });
    const nova = r.especieId ? JD.especiePorId(r.especieId) : JD.especieDeFicha(r.ficha);
    const antes = { especieId: p.especieId ?? null, ficha: p.ficha ? JSON.parse(JSON.stringify(p.ficha)) : null, especieAnterior: p.especieAnterior || null };
    p.especieAnterior = { nome: esp.nome, cient: esp.cient, em: u.hoje() };
    p.especieId = r.especieId; if (r.ficha) p.ficha = r.ficha; else delete p.ficha;
    // Apelido ainda era o nome da espécie antiga: passa a ser o da nova (Desfazer volta o antigo)
    const trocaApelido = !!(esp.nome && nova.nome && JD.busca.norm(p.apelido) === JD.busca.norm(esp.nome));
    if (trocaApelido) { antes.apelido = p.apelido; p.apelido = nova.nome; }
    await JD.db.salvar("plantas", this.limpa(p));
    const ev = { id: u.id(), plantaId: p.id, tipo: "mudanca", data: u.hoje(), detalhe: `espécie corrigida pelo chat: ${esp.nome} → ${nova.nome} (${nova.cient})` };
    await JD.db.salvar("eventos", ev);
    const { especiePendente, ...resto } = msg;
    await JD.db.salvar("eventos", { ...resto, alteracoes: [...(msg.alteracoes || []), `Espécie: ${nova.nome} (${nova.cient})`, ...(trocaApelido ? [`Apelido: ${nova.nome}`] : [])],
      antes: { ...(msg.antes || {}), ...antes }, eventosCriados: [...(msg.eventosCriados || []), ev.id] });
    await this.recarregar();
    if (this.fotosDe(p).length) await this.reanalisar(p.id);
  },

  // origem (opcional) = { data, item }: o chat foi aberto a partir do diagnóstico dessa data (e do problema "item", índice em d.problemas)
  modalChat(id, origem = null) {
    const u = JD.util, planta = () => this.dados.plantas.find((x) => x.id === id);
    const p = planta();
    if (!p) return;
    let anexos = [], enviando = false;
    // Foco vindo do diagnóstico (vale enquanto a pessoa não fechar o aviso)
    let foco = null;
    const d = p.diagnostico;
    if (origem && d && (!origem.data || origem.data === d.data)) {
      const prob = origem.item != null && Array.isArray(d.problemas) ? d.problemas[origem.item] : null;
      foco = { data: d.data, resumo: d.resumo, saude: d.saude, problema: prob || null };
    }
    this.modal(`
      <div class="ch-tela" id="ch-tela">
        <header class="ch-topo">
          <button class="ico ch-voltar" onclick="JD.app.modalPlanta('${id}')" aria-label="Voltar para a planta">‹</button>
          ${this.thumb(p)}
          <div class="cresce"><b class="ch-nome">${u.esc(p.apelido)}</b><small class="sub">IA do Jardim · conhece a ficha, os cuidados e os diagnósticos</small></div>
          <button class="ico" id="ch-limpar" aria-label="Apagar a conversa">🗑️</button>
        </header>
        <div class="ch-origem" id="ch-origem" hidden></div>
        <div class="chat" id="ch-lista" aria-live="polite" data-sem-arrasto></div>
        <div class="ch-rodape">
          <div class="ch-atalhos" id="ch-atalhos" data-sem-arrasto></div>
          <div class="ch-anexos" id="ch-anexos"></div>
          <label class="ch-galeria" id="ch-gal-l" hidden><input type="checkbox" id="ch-gal"> Guardar estas fotos na galeria da planta</label>
          <div class="ch-caixa">
            <label class="ch-foto" aria-label="Anexar fotos">📷<input type="file" accept="image/*" multiple id="ch-arq"></label>
            <textarea id="ch-texto" rows="1" placeholder="Mensagem" aria-label="Mensagem"></textarea>
            <button class="ch-enviar" id="ch-enviar" aria-label="Enviar">➤</button>
          </div>
        </div>
      </div>`);
    const tela = this.$("#ch-tela"), lista = this.$("#ch-lista"), texto = this.$("#ch-texto"), botao = this.$("#ch-enviar");
    this.$("#modal").classList.add("modal-chat");
    const aoFechar = () => { this.$("#modal").classList.remove("modal-chat"); window.visualViewport?.removeEventListener("resize", ajustarAltura); };
    this.$("#modal").addEventListener("close", aoFechar, { once: true });
    // Some com a classe também quando outra tela usa o mesmo modal (ex.: Voltar para a planta)
    const obs = new MutationObserver(() => { if (!document.getElementById("ch-tela")) { obs.disconnect(); aoFechar(); } });
    obs.observe(this.$("#modal-corpo"), { childList: true });

    // iPhone: com o teclado aberto, a área visível encolhe; a conversa acompanha para o campo ficar junto ao teclado
    const ajustarAltura = () => {
      const vv = window.visualViewport, h = vv ? vv.height : innerHeight;
      tela.style.height = Math.round(Math.min(h * 0.94, innerHeight * 0.92)) + "px";
      rolarFim();
    };
    window.visualViewport?.addEventListener("resize", ajustarAltura);

    const rolarFim = () => { lista.scrollTop = lista.scrollHeight; requestAnimationFrame(() => { lista.scrollTop = lista.scrollHeight; }); };
    const hora = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const rotDia = (iso) => (iso === u.hoje() ? "Hoje" : iso === u.somaDias(u.hoje(), -1) ? "Ontem" : u.dataBR(iso));

    const desenharOrigem = () => {
      const el = this.$("#ch-origem");
      el.hidden = !foco;
      if (!foco) return;
      el.innerHTML = `<div class="cresce"><b>🩺 Sobre o diagnóstico de ${u.dataBR(foco.data)}${foco.problema ? ` · ${u.esc(foco.problema.titulo)}` : ""}</b>
        <span class="sub">${u.esc(foco.problema ? `${foco.problema.sinal}. Fazer: ${foco.problema.acao}` : foco.resumo || "")}</span></div>
        <button class="ico" id="ch-origem-x" aria-label="Parar de falar sobre o diagnóstico">✕</button>`;
      this.$("#ch-origem-x").onclick = () => { foco = null; desenharOrigem(); desenharAtalhos(); };
    };

    // Atalhos de pergunta: do problema, do diagnóstico ou, em conversa vazia, os mais comuns
    const desenharAtalhos = () => {
      const msgs = this.mensagensChat(id);
      const op = foco?.problema ? ["Por que isso acontece?", "Como faço isso na prática?", "É grave? Quanto tempo eu tenho?", "📷 Mandar foto para conferir"]
        : foco ? ["O que faço primeiro?", "Explique o diagnóstico em palavras simples", "Isso é grave?", "Quando devo reanalisar?"]
        : !msgs.length ? ["Como ela está?", "Quando devo regar?", "Reguei hoje", "📷 Mandar uma foto"] : [];
      const el = this.$("#ch-atalhos");
      el.innerHTML = op.map((t) => `<button type="button" class="chip">${u.esc(t)}</button>`).join("");
      el.querySelectorAll(".chip").forEach((b, i) => (b.onclick = () => {
        if (op[i].startsWith("📷")) return this.$("#ch-arq").click();
        texto.value = op[i]; botao.click();
      }));
    };

    const desenhar = (extra = "") => {
      const msgs = this.mensagensChat(id);
      let html = "", dia = null;
      for (const m of msgs) {
        const dm = m.data || u.hoje();
        if (dm !== dia) { dia = dm; html += `<div class="ch-dia"><span>${rotDia(dm)}</span></div>`; }
        html += this.htmlMensagem(m, hora(m.criadoEm || Date.now()));
      }
      if (!msgs.length) html = `<div class="msg ia"><p>Oi! Sou a IA do Jardim. Me conte o que está acontecendo com a ${u.esc(planta().apelido)}, mande fotos (até ${this.CHAT_MAX_FOTOS} por mensagem) ou peça para mudar os dados dela, como "reguei ontem" ou "o vaso é de 25 cm".</p></div>`;
      lista.innerHTML = html + extra;
      rolarFim();
    };

    // Botões dentro das mensagens (Desfazer, confirmar espécie)
    lista.addEventListener("click", async (ev) => {
      const b = ev.target.closest("button[data-acao]");
      if (!b || b.disabled) return;
      const msg = this.mensagensChat(id).find((m) => m.id === b.dataset.msg);
      if (!msg) return;
      b.disabled = true;
      try {
        if (b.dataset.acao === "desfazer") { await this.desfazerAlteracoesChat(msg); u.toast("Alteração desfeita"); }
        if (b.dataset.acao === "especie-sim") { b.textContent = "Trocando…"; await this.trocarEspecieChat(msg); u.toast("Espécie trocada"); }
        if (b.dataset.acao === "especie-nao") {
          const { especiePendente, ...resto } = msg;
          await JD.db.salvar("eventos", { ...resto, especieResposta: `Espécie mantida (${this.especieDa(planta()).cient})` });
          await this.recarregar();
        }
      } catch (e) { u.toast("Não consegui: " + (e?.message || e)); }
      desenhar();
    });

    const desenharAnexos = () => {
      this.$("#ch-anexos").innerHTML = anexos.map((a, i) => `<div class="ch-mfoto"><img src="${a.img}" alt=""><button type="button" class="ch-x" data-i="${i}" aria-label="Tirar esta foto"><i>✕</i></button></div>`).join("");
      this.$("#ch-anexos").querySelectorAll(".ch-x").forEach((b) => (b.onclick = () => { anexos.splice(+b.dataset.i, 1); desenharAnexos(); }));
      this.$("#ch-gal-l").hidden = !anexos.length;
    };

    // Caixa de texto cresce até 5 linhas
    const crescer = () => { texto.style.height = "auto"; texto.style.height = Math.min(texto.scrollHeight, 130) + "px"; };
    texto.addEventListener("input", crescer);
    texto.addEventListener("focus", () => setTimeout(rolarFim, 300));

    this.$("#ch-arq").addEventListener("change", async (ev) => {
      const arqs = [...ev.target.files];
      ev.target.value = "";
      const vagas = this.CHAT_MAX_FOTOS - anexos.length;
      if (arqs.length > vagas) u.toast(`Até ${this.CHAT_MAX_FOTOS} fotos por mensagem`);
      for (const a of arqs.slice(0, Math.max(0, vagas))) {
        try {
          const img = await JD.ia.reduzirImagem(a);
          const geo = await JD.sensores.daFoto(a, null, this.perfil.local).catch(() => null);
          anexos.push({ img, geo });
        } catch { u.toast("Não consegui abrir uma das fotos"); }
      }
      desenharAnexos();
      if (anexos.length) texto.focus();
    });

    // Manda a conversa para a IA. Sempre continua o mesmo fio: vão as últimas mensagens e,
    // quando a conversa é mais longa que isso, o resumo do que veio antes (a IA devolve um resumo atualizado a cada resposta).
    const JANELA = 16;
    const perguntar = async () => {
      enviando = true; botao.disabled = true;
      desenhar(`<div class="msg ia digitando" aria-label="A IA está escrevendo"><i></i><i></i><i></i></div>`);
      try {
        const todas = this.mensagensChat(id), msgs = todas.slice(-JANELA), ultima = msgs[msgs.length - 1];
        const anteriores = todas.slice(0, -JANELA);
        const resumo = anteriores.length ? [...todas].reverse().find((m) => m.papel === "ia" && m.resumoConversa)?.resumoConversa || "" : "";
        const mensagens = [];
        for (const m of msgs) {
          const imagens = [];
          if (m === ultima) for (const img of (m.fotos || []).slice(0, this.CHAT_MAX_FOTOS)) imagens.push(await JD.ia.reduzirDataUrl(img, 800));
          else for (const _ of m.fotos || []) imagens.push(""); // só a contagem: o servidor avisa que já foram vistas
          mensagens.push({ papel: m.papel, texto: m.texto || "", imagens });
        }
        const atual = planta();
        const fotosPlanta = [];
        for (const f of this.fotosDe(atual).slice(-3).reverse()) fotosPlanta.push({ imagem: await JD.ia.reduzirDataUrl(f.img, 512), tipo: f.tipo });
        const ctx = await this.contextoChat(atual);
        const focoMsg = ultima?.origem && atual.diagnostico?.data === ultima.origem.data ? ultima.origem : null;
        if (focoMsg) {
          const dg = atual.diagnostico, pr = focoMsg.item != null && Array.isArray(dg.problemas) ? dg.problemas[focoMsg.item] : null;
          ctx.focoDaConversa = { diagnosticoDe: dg.data, resumo: dg.resumo, saude: dg.saude, ...(pr ? { problema: pr } : {}) };
        }
        const r = await JD.ia.conversar(ctx, mensagens, fotosPlanta, resumo);
        const msgIA = { id: u.id(), plantaId: id, tipo: "chat", papel: "ia", texto: r.texto + (r.cortada ? "\n(resposta cortada; peça para continuar)" : ""), demo: !!r.demo, data: u.hoje(), criadoEm: Date.now() };
        if (r.resumoConversa) msgIA.resumoConversa = r.resumoConversa;
        if ((r.alteracoes || []).length) {
          const a = await this.aplicarAlteracoesChat(planta(), r.alteracoes);
          if (a.feitas.length) Object.assign(msgIA, { alteracoes: a.feitas, antes: a.antes, eventosCriados: a.eventos });
          if (a.naoAplicadas.length) msgIA.naoAplicadas = a.naoAplicadas;
          if (a.especie) msgIA.especiePendente = a.especie;
        }
        await JD.db.salvar("eventos", msgIA);
        await this.recarregar();
        desenhar(); desenharAtalhos();
      } catch (e) {
        desenhar(`<div class="msg ia erro"><p>Não consegui responder: ${u.esc(e.message)}</p>
          <button class="btn mini sec" id="ch-de-novo">Tentar de novo</button></div>`);
        const b = this.$("#ch-de-novo"); if (b) b.onclick = () => perguntar();
      } finally { enviando = false; botao.disabled = false; }
    };

    botao.onclick = async () => {
      if (enviando) return;
      const t = texto.value.trim();
      if (!t && !anexos.length) return texto.focus();
      const msg = { id: u.id(), plantaId: id, tipo: "chat", papel: "eu", texto: t.slice(0, 2000), fotos: anexos.map((a) => a.img), data: u.hoje(), criadoEm: Date.now() };
      if (anexos.some((a) => a.geo)) msg.geo = anexos.find((a) => a.geo).geo;
      if (foco) msg.origem = { data: foco.data, ...(origem?.item != null && foco.problema ? { item: origem.item, titulo: foco.problema.titulo } : {}) };
      botao.disabled = true;
      try {
        await JD.db.salvar("eventos", msg);
        if (anexos.length && this.$("#ch-gal").checked) {
          const atual = planta();
          const novas = anexos.map((a) => ({ id: u.id(), img: a.img, tipo: "outra", geo: a.geo || null, data: u.hoje(), hora: new Date().toISOString() }));
          this.juntarFotos(atual, novas, "inteira");
          await JD.db.salvar("plantas", this.limpa(atual));
        }
        await this.recarregar();
      } catch (e) { botao.disabled = false; return u.toast("Não consegui salvar a mensagem: " + e.message); }
      texto.value = ""; crescer(); anexos = []; desenharAnexos();
      this.$("#ch-atalhos").innerHTML = "";
      perguntar();
    };
    texto.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && !ev.shiftKey && !("ontouchstart" in window)) { ev.preventDefault(); botao.click(); } });

    this.$("#ch-limpar").onclick = async () => {
      const msgs = this.mensagensChat(id);
      if (!msgs.length || !confirm("Apagar toda a conversa desta planta?")) return;
      for (const m of msgs) await JD.db.apagar("eventos", m.id);
      await this.recarregar(); desenhar(); desenharAtalhos();
    };

    desenharOrigem(); desenharAtalhos(); desenhar(); ajustarAltura();
    if (foco) texto.focus();
  },

  // ======================= JARDIM 3D =======================
  tela_jardim() {
    const u = JD.util, j = JD.jardim3d;
    const dicas = {
      ver: "Gire com um dedo, aproxime com dois. Toque numa planta para ver a ficha. Anel azul = regar hoje.",
      plantas: "Arraste uma planta para outro lugar ou outro cômodo. A posição fica salva.",
      comodos: "Arraste um cômodo: ele gruda na parede do vizinho. O jeito certo é 📸 Fotos dos cômodos: a casa se monta pelas fotos.",
    };
    const hAgora = new Date().getHours() + new Date().getMinutes() / 60;
    this.render(`
      <div class="linha"><h2 class="cresce">Casa</h2>
        <button class="btn mini" onclick="JD.app.modalAmbiente()">＋ Ambiente</button></div>
      ${(() => { const t = this.dados.ambientes.length, f = this.dados.ambientes.filter((a) => a.vistoria).length;
        return !t || f < t ? `<div class="card" style="margin-top:8px"><b>📸 ${!t ? "Monte sua casa pelas fotos" : f ? `Faltam ${t - f} cômodo(s)` : "O 3D ainda é um palpite"}</b><p class="sub">Fotografe as paredes de cada cômodo: a IA mede, acha janelas e portas e monta a casa sozinha.</p>
          <div class="acoes" style="justify-content:flex-start;margin-top:8px"><button class="btn mini" onclick="JD.vistoria.abrir()">📸 Montar pelas fotos</button></div></div>` : "";
      })()}
      <div class="seg3d" role="tablist">
        <button data-modo="ver">👁️ Ver</button><button data-modo="plantas">🪴 Plantas</button><button data-modo="comodos">📐 Cômodos</button>
      </div>
      <p class="sub" id="j-dica"></p>
      <div id="cena3d"></div>
      <div class="sol3d"><span>☀️</span><input type="range" id="j-hora" min="5" max="19.5" step="0.25" value="${j.hora ?? Math.min(19.5, Math.max(5, hAgora))}" aria-label="Hora do sol">
        <b id="j-hora-tx"></b><button class="btn mini sec" id="j-agora">Agora</button></div>
      <div id="j-org" class="acoes" style="justify-content:flex-start;margin-top:8px"></div>
      <div class="acoes" style="justify-content:flex-start;margin-top:4px"><button class="btn mini sec" onclick="JD.vistoria.abrir()">📸 Fotos dos cômodos</button><button class="btn mini sec" onclick="JD.editorCasa.abrir()">📐 Ajuste fino</button></div>
      <h2>Ambientes</h2>
      ${this.dados.ambientes.map((a) => `<div class="card linha" onclick="JD.app.modalAmbiente('${a.id}')" style="cursor:pointer">
        ${a.foto ? `<img class="thumb" src="${a.foto}" alt="">` : `<div class="thumb">${a.interno === false ? "🌤️" : "🏠"}</div>`}
        <div class="cresce"><b>${u.esc(a.nome)}</b><br><span class="tag">${u.esc(a.luz || "?")}</span><span class="tag">${a.interno === false ? "externo" : "interno"}</span>
        <span class="tag">${a.largura || "?"}×${a.profundidade || "?"} m</span><span class="tag">janela ${a.orientacao || "?"}</span>
        <span class="tag">${this.dados.plantas.filter((p) => p.ambienteId === a.id).length} plantas</span>${(a.fotos || []).length ? `<span class="tag">📸 ${a.fotos.length}</span>` : ""}${a.modelo ? `<span class="tag">🪟 ${a.modelo.janelas.length} · 🛋️ ${a.modelo.objetos.length}</span>` : ""}</div></div>`).join("") ||
        `<div class="vazio">Fotografe a sala, a varanda ou o quintal: a IA estima luz, tamanho e os melhores pontos para cada planta.</div>`}
    `);
    const fixados = () => this.dados.ambientes.some((a) => a.casa);
    const mostrarModo = (m) => {
      j.modo = m;
      document.querySelectorAll(".seg3d button").forEach((b) => b.classList.toggle("on", b.dataset.modo === m));
      this.$("#j-dica").textContent = dicas[m];
      this.$("#j-org").innerHTML = m === "comodos" && fixados() ? `<button class="btn mini sec" id="j-auto">🔄 Organizar automático</button>` : "";
      const auto = this.$("#j-auto");
      if (auto) auto.onclick = async () => {
        for (const a of this.dados.ambientes.filter((x) => x.casa)) { delete a.casa; await JD.db.salvar("ambientes", this.limpa(a)); }
        await this.recarregar(); montar(true); mostrarModo("comodos"); JD.util.toast("Cômodos organizados de novo");
      };
    };
    document.querySelectorAll(".seg3d button").forEach((b) => (b.onclick = () => mostrarModo(b.dataset.modo)));
    mostrarModo(j.modo || "ver");

    const fmtHora = (h) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
    const textoSol = () => {
      const s = j.solInfo, h = +this.$("#j-hora").value;
      this.$("#j-hora-tx").textContent = j.hora == null ? "agora" + (s && !s.dia ? " (noite)" : "") : fmtHora(h) + (s && !s.dia ? " (noite)" : "");
    };
    this.$("#j-hora").oninput = (ev) => { j.definirHora(+ev.target.value); textoSol(); };
    this.$("#j-agora").onclick = () => { j.definirHora(null); this.$("#j-hora").value = Math.min(19.5, Math.max(5, hAgora)); textoSol(); };

    const montar = (manter) => JD.jardim3d.montar(this.$("#cena3d"), this.dados.ambientes, this.dados.plantas, {
      aoTocar: (p) => this.modalPlanta(p.id),
      aoTocarComodo: (a) => this.modalAmbiente(a.id),
      aoMover: async (p, pos, amb) => {
        p.pos = pos; if (amb && amb.id !== "_") p.ambienteId = amb.id;
        // cômodo levantado na planta: a distância até a janela sai da posição (sem apagar o que a pessoa digitou)
        if (!p.fonteLuz || p.fonteLuz.auto) { const f = JD.casa.luzDaPosicao(pos, amb, JD.casa.montar(this.dados.ambientes, { norte: this.perfil.casaNorte }).norte); if (f) p.fonteLuz = f; }
        await JD.db.salvar("plantas", this.limpa(p));
        await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: p.id, tipo: "mudanca", data: JD.util.hoje(), detalhe: `posição ${amb?.nome || ""}` });
        await this.recarregar(); JD.util.toast("Posição salva");
      },
      aoMoverComodos: async (lista) => {
        for (const a of lista) await JD.db.salvar("ambientes", this.limpa(a)); // cada um já vem com a posição (a.casa)
        await this.recarregar(); mostrarModo("comodos"); JD.util.toast("Planta da casa salva");
      },
    }, { local: this.perfil.local, manterCamera: manter, norte: this.perfil.casaNorte });
    requestAnimationFrame(() => { montar(false); textoSol(); });
  },

  modalAmbiente(id) {
    const a = this.dados.ambientes.find((x) => x.id === id) || { id: JD.util.id(), nome: "", tipo: "sala", interno: true, luz: "luz indireta", orientacao: "N", largura: 3, profundidade: 3 };
    const guardadas = this.fotosDe(a, "geral");
    const sel = (v, o) => o.map(([k, t]) => `<option value="${k}" ${String(v) === String(k) ? "selected" : ""}>${t}</option>`).join("");
    const m = a.modelo;
    this.modal(`
      <h2>${id ? "Editar" : "Novo"} ambiente</h2>
      <p class="sub">Fotografe o espaço de vários ângulos. A cada análise a IA junta as fotos novas com as anteriores e vai completando o modelo 3D (medidas, janelas e móveis).</p>
      ${guardadas.length ? `<h3 style="margin-top:10px">📸 Fotos salvas (${guardadas.length})</h3>${this.galeria(guardadas, "a:" + a.id)}` : ""}
      ${this.slotsFotos("am", this.TIPOS_FOTO_AMBIENTE)}
      <div class="acoes" style="justify-content:flex-start"><button class="btn mini" id="am-analisar" ${guardadas.length ? "" : "disabled"}>🔎 Analisar fotos com a IA</button></div>
      <div id="am-ia" class="sub" style="margin-top:8px">${m ? `Modelo atual: ${m.janelas?.length || 0} janela(s), ${m.objetos?.length || 0} móvel(is), pé-direito ${m.peDireitoM || "?"} m · ${m.fotos || 0} foto(s) analisadas` : ""}</div>
      <div id="am-expo">${a.fotoGeo ? this.blocoExposicao(a.fotoGeo, "ambiente") : ""}</div>
      <label>Nome<input id="am-nome" value="${JD.util.esc(a.nome)}" placeholder="ex.: Varanda gourmet"></label>
      <div class="grade2">
        <label>Tipo<select id="am-tipo">${sel(a.tipo, [["sala", "Sala"], ["quarto", "Quarto"], ["cozinha", "Cozinha"], ["banheiro", "Banheiro"], ["escritorio", "Escritório"], ["varanda", "Varanda"], ["quintal", "Quintal/jardim"], ["outro", "Outro (corredor, área de serviço)"]])}</select></label>
        <label>Área<select id="am-int">${sel(a.interno, [[true, "Interna"], [false, "Externa"]])}</select></label>
        <label>Luz<select id="am-luz">${sel(a.luz, [["sombra", "Sombra"], ["meia-sombra", "Meia-sombra"], ["luz indireta", "Luz indireta"], ["sol pleno", "Sol pleno"]])}</select></label>
        <label>Janela voltada para<select id="am-ori">${sel(a.orientacao, [["N", "Norte"], ["L", "Leste"], ["S", "Sul"], ["O", "Oeste"]])}</select></label>
        <label>Largura (m)<input id="am-l" type="number" step="0.5" value="${a.largura}"></label>
        <label>Profundidade (m)<input id="am-p" type="number" step="0.5" value="${a.profundidade}"></label>
      </div>
      <label><input type="checkbox" id="am-cob" ${a.coberto ? "checked" : ""} style="width:auto;min-height:0"> Área coberta (chuva não molha)</label>
      <div class="grade2">
        <label>Encostado em<select id="am-viz"><option value="">automático</option>${this.dados.ambientes.filter((x) => x.id !== a.id).map((x) => `<option value="${x.id}" ${a.vizinho?.id === x.id ? "selected" : ""}>${JD.util.esc(x.nome)}</option>`).join("")}</select></label>
        <label>Deste lado dele<select id="am-lado">${sel(a.vizinho?.lado || "direita", [["direita", "À direita"], ["esquerda", "À esquerda"], ["frente", "Na frente"], ["fundo", "Atrás"]])}</select></label>
      </div>
      <p class="sub" style="margin-top:4px">Monta a planta da casa na aba Casa. Também dá para arrastar os cômodos lá, no modo 📐 Cômodos.</p>
      <p class="aviso">No hemisfério sul, janela para o norte recebe mais sol o ano todo; oeste pega o sol forte da tarde.</p>
      <div class="acoes">${id ? `<button class="btn sec" onclick="JD.app.apagarAmbiente('${id}')">🗑️</button>` : ""}
        <button class="btn sec" onclick="JD.app.fechar()">Cancelar</button><button class="btn" id="am-ok">Salvar</button></div>
    `);
    // Foto apontando para a janela: o rumo da câmera é a orientação da janela (mais confiável que o palpite da IA)
    const rumoJanela = (fotos) => (fotos.filter((f) => f.tipo === "janela" && f.geo?.rumo != null).pop() || fotos.filter((f) => f.geo?.rumo != null).pop())?.geo || null;
    const usarRumo = (geo) => {
      if (geo?.rumo == null) return false;
      this.$("#am-ori").value = JD.sol.ponto4(geo.rumo); return true;
    };
    let pendentes = [];
    const coleta = this.ligarSlots("am", this.TIPOS_FOTO_AMBIENTE, () => {
      pendentes = this.novasFotos(coleta);
      const geo = rumoJanela([...guardadas, ...pendentes]);
      if (usarRumo(geo)) this.$("#am-expo").innerHTML = this.blocoExposicao(geo, "ambiente");
      this.$("#am-analisar").disabled = false;
    });
    const aplicarForm = () => Object.assign(a, {
      nome: this.$("#am-nome").value || "Ambiente", tipo: this.$("#am-tipo").value, interno: this.$("#am-int").value === "true",
      luz: this.$("#am-luz").value, orientacao: this.$("#am-ori").value, largura: +this.$("#am-l").value || 3,
      profundidade: +this.$("#am-p").value || 3, coberto: this.$("#am-cob").checked,
    }, (() => {
      // vizinho escolhido no formulário: solta a posição fixa deste cômodo para o encaixe valer
      const id = this.$("#am-viz").value, viz = id ? { id, lado: this.$("#am-lado").value } : null;
      if (JSON.stringify(viz) !== JSON.stringify(a.vizinho || null)) { delete a.casa; if (!viz) delete a.vizinho; }
      return viz ? { vizinho: viz } : {};
    })());
    const guardarFotos = () => { if (pendentes.length) { this.juntarFotos(a, pendentes, "geral"); pendentes = []; for (const k in coleta) delete coleta[k]; } };

    this.$("#am-analisar").onclick = async () => {
      const info = this.$("#am-ia"), botao = this.$("#am-analisar");
      const todas = [...this.fotosDe(a, "geral"), ...pendentes];
      const fotosIA = this.fotosParaIA(this.fotosDe(a, "geral"), pendentes, 6);
      botao.disabled = true; info.textContent = `🔎 Analisando ${fotosIA.length} foto(s) do ambiente…`;
      try {
        const rumos = todas.filter((f) => f.geo?.rumo != null).slice(-6).map((f) => ({ tipo: f.tipo, rumo: f.geo.rumo }));
        const anterior = a.analiseIA ? { resumo: a.analiseIA.resumo, larguraM: a.analiseIA.larguraM, profundidadeM: a.analiseIA.profundidadeM, modelo: a.modelo } : null;
        const r = await JD.ia.analisarAmbiente(fotosIA, this.$("#am-tipo").value, anterior, rumos.length ? rumos : null);
        a.analiseIA = r;
        a.modelo = { peDireitoM: r.peDireitoM, janelas: r.janelasModelo || [], objetos: r.objetos || [], fotos: fotosIA.length, data: JD.util.hoje() };
        this.$("#am-luz").value = r.luz; this.$("#am-int").value = String(r.interno);
        if (r.orientacaoProvavel !== "indefinida") this.$("#am-ori").value = r.orientacaoProvavel;
        if (r.larguraM) this.$("#am-l").value = r.larguraM; if (r.profundidadeM) this.$("#am-p").value = r.profundidadeM;
        const geo = rumoJanela(todas), pelaBussola = usarRumo(geo);
        aplicarForm(); guardarFotos(); delete a._grupo; delete a._dim;
        await JD.db.salvar("ambientes", this.limpa(a)); // a análise já fica salva
        const u = JD.util;
        info.innerHTML = `${u.esc(r.resumo)}${r.demo ? " (demo)" : ""}${pelaBussola ? `<br>🧭 Janela marcada como ${JD.sol.nomePonto[JD.sol.ponto4(geo.rumo)]} pela bússola` : ""}
          <br>📐 ${r.larguraM || "?"} × ${r.profundidadeM || "?"} m, pé-direito ${r.peDireitoM || "?"} m · 🪟 ${a.modelo.janelas.length} janela(s) · 🛋️ ${a.modelo.objetos.length} móvel(is)
          <br>✅ ${r.pontosBonsParaPlantas.map(u.esc).join("; ")}<br>⚠️ ${r.riscos.map(u.esc).join("; ")}
          <br><small>Salvo. Tire mais fotos de outros ângulos e analise de novo para refinar.</small>`;
        botao.disabled = false;
      } catch (e) { info.textContent = "Falha na análise: " + e.message; botao.disabled = false; }
    };
    this.$("#am-ok").onclick = async () => {
      const novo = !this.dados.ambientes.some((x) => x.id === a.id);
      aplicarForm(); guardarFotos(); delete a._grupo; delete a._dim;
      await JD.db.salvar("ambientes", this.limpa(a));
      if (novo) await JD.game.ganhar("ambiente", this.perfil);
      this.fechar(); await this.recarregar(); this.ir("jardim");
    };
  },

  async apagarAmbiente(id) {
    if (!confirm("Remover este ambiente? As plantas ficam sem ambiente.")) return;
    await JD.db.apagar("ambientes", id);
    for (const p of this.dados.plantas.filter((x) => x.ambienteId === id)) { p.ambienteId = null; delete p.pos; await JD.db.salvar("plantas", this.limpa(p)); }
    this.fechar(); await this.recarregar(); this.ir("jardim");
  },

  // ======================= CLIMA =======================
  tela_clima() {
    const d = this.clima?.daily, c = this.clima?.current;
    if (!d) return this.render(`<button class="btn mini sec voltar" onclick="JD.app.ir('hoje')">‹ Hoje</button><h2>Clima</h2><div class="vazio"><div class="grande">📍</div>Defina seu local para ver a previsão e ajustar as regas.<br><br>
      <button class="btn" onclick="JD.app.tentarLocal(true)">Usar minha localização</button> <button class="btn sec" onclick="JD.app.modalAjustes()">Buscar cidade</button></div>`);
    const dia = (iso) => ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][new Date(iso + "T12:00").getDay()];
    const r = JD.clima.resumo(this.clima);
    this.render(`
      <button class="btn mini sec voltar" onclick="JD.app.ir('hoje')">‹ Hoje</button>
      <h2>Clima · ${JD.util.esc(this.perfil.local.cidade || "")}</h2>
      <div class="card linha"><div style="font-size:46px">${JD.clima.icone(c.weather_code)}</div>
        <div class="cresce"><b style="font-size:30px">${Math.round(c.temperature_2m)}°C</b><br><span class="sub">umidade ${c.relative_humidity_2m}% · vento ${Math.round(c.wind_speed_10m)} km/h</span></div></div>
      <div class="dias">${d.time.map((t, i) => `<div>${dia(t)}<b>${JD.clima.icone(d.weather_code[i])}</b>${Math.round(d.temperature_2m_max[i])}°<br><span class="sub">${Math.round(d.temperature_2m_min[i])}°</span>
        <br><span style="color:var(--agua)">${d.precipitation_sum[i] ? d.precipitation_sum[i].toFixed(0) + "mm" : "—"}</span></div>`).join("")}</div>
      <div class="card"><h3>O que isso muda no jardim</h3><ul class="lista">
        <li>Evapotranspiração média ${r.et0.toFixed(1)} mm/dia ${r.et0 > 4.5 ? "— alta: as plantas externas vão pedir água antes" : r.et0 < 3 ? "— baixa: dá para espaçar as regas" : "— normal"}.</li>
        <li>${r.chuva3d >= 5 ? `Chuva de ${Math.round(r.chuva3d)} mm nos próximos 3 dias: regas de áreas descobertas foram adiadas.` : "Sem chuva relevante: regas externas seguem a agenda."}</li>
        ${r.tMax >= 32 ? `<li>Calor de ${Math.round(r.tMax)}°C: regue cedo ou no fim da tarde e proteja do sol da tarde.</li>` : ""}
        ${r.tMin <= 8 ? `<li>Frio de ${Math.round(r.tMin)}°C: recolha as tropicais da varanda à noite.</li>` : ""}
        ${r.uv >= 8 ? `<li>UV ${Math.round(r.uv)}: folhagens de sombra podem queimar ao sol direto.</li>` : ""}
      </ul><p class="aviso">Dados: Open-Meteo.com (CC BY 4.0)</p></div>
    `);
  },

  async tentarLocal(avisar) {
    try {
      const l = await JD.clima.localAtual();
      l.cidade = await JD.clima.nomeDoLocal(l.lat, l.lon);
      this.perfil.local = l; await JD.db.gravar("perfil", this.perfil);
      await this.recarregar(); this.ir(this.tela);
    } catch { if (avisar) JD.util.toast("Não consegui a localização — busque a cidade em ⚙️"); }
  },

  // ======================= PERFIL =======================
  tela_perfil() {
    const u = JD.util, nv = JD.game.nivel(this.perfil.xp || 0);
    const st = JD.game.estatisticas(this.perfil, this.dados.plantas, this.dados.ambientes);
    this.render(`
      <h2>🏅 ${nv.nome}</h2>
      <div class="card"><div class="linha"><b class="cresce">${this.perfil.xp || 0} XP</b><span class="sub">nível ${nv.n + 1} de ${JD.game.NIVEIS.length}</span></div>
        <div class="xp"><i style="width:${nv.pct}%"></i></div></div>
      <div class="grade2" style="margin-top:10px">
        <div class="tile"><span>Regas</span><b>💧 ${st.rega}</b></div><div class="tile"><span>Adubações</span><b>🧪 ${st.adubo}</b></div>
        <div class="tile"><span>Sequência atual</span><b>🔥 ${this.perfil.sequencia || 0}</b><small>recorde ${st.melhorSeq}</small></div>
        <div class="tile"><span>Diagnósticos</span><b>🩺 ${st.diagnostico}</b></div>
      </div>
      <h2>Conquistas</h2>
      <div class="conq">${JD.game.CONQUISTAS.map((c) => `<div class="${c.ok(st) ? "" : "off"}"><b>${c.ok(st) ? "🏆" : "🔒"} ${c.nome}</b>${c.desc}</div>`).join("")}</div>

      <div class="linha"><h2 class="cresce">Meus adubos</h2><button class="btn mini" onclick="JD.app.modalAdubo()">📷 Ler rótulo</button></div>
      ${this.dados.adubos.map((a) => `<div class="card"><b>${u.esc(a.nome)}</b> <span class="tag adubo">NPK ${u.esc(a.npk)}</span><span class="tag">${u.esc(a.tipo)}</span>
        <p class="sub">${u.esc(a.doseRecomendada)} · ${u.esc(a.frequencia)}</p>
        <button class="btn mini sec" onclick="JD.app.apagarAdubo('${a.id}')">Remover</button></div>`).join("") || '<p class="sub">Fotografe a embalagem do adubo que você tem em casa.</p>'}
    `);
  },

  modalAdubo() {
    this.modal(`<h2>🧪 Ler adubo</h2>${this.campoFoto("ad-foto", "📷 Fotografe o rótulo (NPK e modo de uso)")}<div id="ad-res"></div>
      <div class="acoes"><button class="btn sec" onclick="JD.app.fechar()">Fechar</button></div>`);
    this.previewFoto("ad-foto", async (img) => {
      const res = this.$("#ad-res"); res.innerHTML = '<p class="sub">🔎 Lendo o rótulo…</p>';
      try {
        const a = await JD.ia.lerAdubo(img);
        const ad = { id: JD.util.id(), ...a, foto: img }; delete ad._uso;
        await JD.db.salvar("adubos", ad); await this.recarregar();
        res.innerHTML = `<div class="card"><b>${JD.util.esc(a.nome)}</b> · NPK ${JD.util.esc(a.npk)}<br><span class="sub">${JD.util.esc(a.doseRecomendada)} · ${JD.util.esc(a.frequencia)}</span><br>✅ Salvo${a.demo ? " (demo)" : ""}</div>`;
        if (this.tela !== "jardim") this["tela_" + this.tela]();
      } catch (e) { res.innerHTML = `<p class="sub">Falha: ${JD.util.esc(e.message)}</p>`; }
    }, false);
  },

  async apagarAdubo(id) { await JD.db.apagar("adubos", id); await this.recarregar(); this.tela_perfil(); },

  // ---------- Conta (login) e sincronização ----------
  // As mensagens ficam dentro do bloco (o toast fica atrás do modal de Ajustes).
  blocoConta(aviso = "") {
    const S = JD.sync, u = JD.util;
    const msg = `<div id="aj-conta-msg" class="sub" role="status" style="color:var(--tx);font-size:15px;margin-top:8px">${u.esc(aviso)}</div>`;
    if (!S.disponivel()) return `<p class="sub">A cópia no servidor funciona no app publicado (com o servidor ligado). Aqui os dados ficam só neste aparelho.</p>`;
    // Veio pelo link de um e-mail: o código só é gasto no toque (o leitor de links do provedor de e-mail não gasta antes)
    // Aparelho conectado em outra conta: avisa antes, porque ao continuar ele passa para a conta do link
    const L = S.linkEmail, outra = L && S.logado() && (!L.email || L.email !== String(S.conta.email || "").toLowerCase())
      ? `<p class="sub" style="color:var(--tx)">⚠️ Este aparelho está conectado como <b>${u.esc(S.conta.email)}</b>. Ao continuar, ele passa para a conta do link${L.email ? " (" + u.esc(L.email) + ")" : ""} e o que está aqui é enviado para ela.</p>` : "";
    if (L?.tipo === "recovery") {
      return `<p class="sub">Você veio pelo link do e-mail. Escolha a senha nova${L.email ? " de <b>" + u.esc(L.email) + "</b>" : ""}: ela vale para o Jardim, o Treino e o Próspero.</p>${outra}
        <div id="aj-troca">
          <input type="email" autocomplete="username" value="${u.esc(L.email || "")}" hidden>
          <label>Nova senha<input id="aj-nova" type="password" autocomplete="new-password" enterkeyhint="go"></label>
          <small class="aviso" style="display:block">8 caracteres ou mais.</small>
          <label class="linha" style="min-height:44px"><input type="checkbox" id="aj-ver" style="width:22px;height:22px;flex:none;margin:0"> Mostrar a senha</label>
        </div>
        ${msg}
        <button class="btn larga" id="aj-salvar-senha">Salvar nova senha</button>
        <button class="btn-link" id="aj-largar-link">Agora não</button>`;
    }
    if (S.linkEmail) {
      return `<p class="sub">Falta um toque para confirmar o seu e-mail${L.email ? " (<b>" + u.esc(L.email) + "</b>)" : ""} e entrar na conta.</p>${outra}
        ${msg}
        <button class="btn larga" id="aj-confirmar">Confirmar e-mail</button>
        <button class="btn-link" id="aj-largar-link">Agora não</button>`;
    }
    if (S.logado()) {
      const quando = S.conta.ultimaSinc ? new Date(S.conta.ultimaSinc).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "ainda não";
      return `<p class="sub">Conectado como <b>${u.esc(S.conta.email)}</b>. Tudo o que você lança é salvo no servidor e aparece nos outros aparelhos em que entrar com a mesma conta.</p>
        <p class="sub">Última cópia no servidor: ${quando}${S.estado === "erro" ? ` · ⚠️ ${u.esc(S.erro)}` : ""}</p>
        <div id="aj-troca" style="display:${S.pedirNovaSenha ? "" : "none"}">
          <input type="email" autocomplete="username" value="${u.esc(S.conta.email)}" hidden>
          <label id="aj-atual-l" style="display:${S.pedirNovaSenha ? "none" : ""}">Senha atual<input id="aj-atual" type="password" autocomplete="current-password" enterkeyhint="next"></label>
          <label>Nova senha<input id="aj-nova" type="password" autocomplete="new-password" enterkeyhint="go"></label>
          <small class="aviso" style="display:block">8 caracteres ou mais.</small>
          <label class="linha" style="min-height:44px"><input type="checkbox" id="aj-ver" style="width:22px;height:22px;flex:none;margin:0"> Mostrar a senha</label>
        </div>
        ${msg}
        <button class="btn larga" id="aj-salvar-senha" style="display:${S.pedirNovaSenha ? "" : "none"}">Salvar nova senha</button>
        <button class="btn sec larga" id="aj-sinc">🔄 Enviar agora</button>
        <button class="btn sec larga" id="aj-trocar" style="display:${S.pedirNovaSenha ? "none" : ""}">Trocar a senha</button>
        <button class="btn sec larga" id="aj-sair">Sair da conta</button>`;
    }
    return `<p class="sub">Entre para guardar plantas, cuidados, fotos e ambientes no servidor. O que já está neste celular é enviado e nada se perde.</p>
      <label>E-mail<input id="aj-email" type="email" autocomplete="username" inputmode="email" autocapitalize="off" enterkeyhint="next"></label>
      <label>Senha<input id="aj-senha" type="password" autocomplete="current-password" enterkeyhint="go"></label>
      <small class="aviso" style="display:block">Para criar a conta: 8 caracteres ou mais.</small>
      ${msg}
      <button class="btn sec larga" id="aj-reenviar" style="display:none">Reenviar e-mail</button>
      <button class="btn larga" id="aj-entrar">Entrar</button>
      <button class="btn sec larga" id="aj-criar">Criar conta</button>
      <button class="btn sec larga" id="aj-google" style="display:none">Entrar com Google</button>
      <button class="btn-link" id="aj-esqueci">Esqueci a senha</button>`;
  },

  ligarConta() {
    const S = JD.sync, msg = (t) => { const el = this.$("#aj-conta-msg"); if (el) el.textContent = t; };
    const frase = (e) => { const t = String(e?.message || e || ""); if (!t || /failed to fetch|^erro \d+|\b(is|not|the|invalid|error)\b/i.test(t)) return "Não foi possível agora. Tente de novo em instantes."; return t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : "."); };
    // Redesenha vazio e escreve o aviso depois, para o leitor de tela anunciar
    const redesenhar = (aviso) => { this.$("#aj-conta").innerHTML = this.blocoConta(); this.ligarConta(); if (aviso) msg(aviso); };
    const travar = (sim) => ["#aj-entrar", "#aj-criar", "#aj-google", "#aj-reenviar", "#aj-esqueci", "#aj-sinc", "#aj-trocar", "#aj-salvar-senha", "#aj-sair", "#aj-confirmar", "#aj-largar-link"].forEach((s) => { const b = this.$(s); if (b) b.disabled = sim; });
    const entrar = (criar) => async () => {
      const email = this.$("#aj-email").value.trim(), senha = this.$("#aj-senha").value;
      if (!email || !senha) { msg("⚠️ Informe e-mail e senha."); return; }
      this.$("#aj-senha").blur();
      msg(criar ? "Criando a conta…" : "Entrando…"); travar(true);
      try {
        const r = await S.entrar(email, senha, criar);
        if (r?.confirmar) {
          // Conta criada, mas só entra depois do clique no link do e-mail
          travar(false);
          msg(`Enviamos um e-mail para ${r.email}. Toque no link de confirmação e depois volte aqui e toque em Entrar.`);
          this.$("#aj-criar").style.display = "none"; this.$("#aj-google").style.display = "none";
          const re = this.$("#aj-reenviar"); re.style.display = "";
          re.onclick = async () => {
            re.disabled = true;
            try { await S.reenviarConfirmacao(r.email); msg(`E-mail reenviado para ${r.email}. Olhe também a caixa de spam.`); }
            catch (e) { msg("⚠️ " + frase(e)); }
            re.disabled = false;
          };
          return;
        }
        redesenhar("✅ Conectado. Seus dados já estão no servidor.");
      } catch (e) { travar(false); msg("⚠️ " + frase(e)); }
    };
    if (this.$("#aj-entrar")) {
      this.$("#aj-entrar").onclick = entrar(false); this.$("#aj-criar").onclick = entrar(true);
      this.$("#aj-senha").onkeydown = (ev) => { if (ev.key === "Enter") this.$("#aj-entrar").click(); };
      // O botão do Google só aparece quando o provedor está ligado no servidor
      S.opcoes().then((o) => {
        const b = this.$("#aj-google"); if (!b || !o.google) return;
        b.style.display = "";
        b.onclick = () => { msg("Abrindo o Google…"); S.entrarGoogle().catch((e) => msg("⚠️ " + frase(e))); };
      });
    }
    if (this.$("#aj-esqueci")) this.$("#aj-esqueci").onclick = async () => {
      const email = this.$("#aj-email").value.trim();
      if (!email) { msg("⚠️ Escreva o seu e-mail no campo acima e toque de novo em Esqueci a senha."); this.$("#aj-email").focus(); return; }
      msg("Enviando o e-mail…"); travar(true);
      try { await S.recuperarSenha(email); msg(`Se houver conta com ${email}, o e-mail com o link para criar outra senha chega em instantes. Olhe também a caixa de spam.`); }
      catch (e) { msg("⚠️ " + frase(e)); }
      travar(false);
    };
    if (this.$("#aj-trocar")) this.$("#aj-trocar").onclick = () => {
      // O mesmo botão abre e recolhe a troca de senha
      const abrir = this.$("#aj-troca").style.display === "none";
      this.$("#aj-troca").style.display = abrir ? "" : "none"; this.$("#aj-salvar-senha").style.display = abrir ? "" : "none";
      this.$("#aj-trocar").textContent = abrir ? "Cancelar a troca" : "Trocar a senha";
      this.$("#aj-atual").value = ""; this.$("#aj-nova").value = ""; msg("");
      if (abrir) this.$("#aj-atual").focus();
    };
    if (this.$("#aj-ver")) this.$("#aj-ver").onchange = (ev) => ["#aj-atual", "#aj-nova"].forEach((s) => { if (this.$(s)) this.$(s).type = ev.target.checked ? "text" : "password"; });
    if (this.$("#aj-salvar-senha")) {
      const salvar = async () => {
        if (this._salvandoSenha) return;
        const senha = this.$("#aj-nova").value, peloLink = S.pedirNovaSenha, comCodigo = !!S.linkEmail, atual = peloLink ? "" : this.$("#aj-atual").value;
        if (!peloLink && !atual) { msg("⚠️ Informe a senha atual."); this.$("#aj-atual").focus(); return; }
        if (senha.length < 8) { msg("⚠️ A senha nova precisa de 8 caracteres ou mais."); this.$("#aj-nova").focus(); return; }
        this.$("#aj-nova").blur(); msg("Salvando a senha…"); travar(true); this._salvandoSenha = true;
        try { await S.trocarSenha(senha, atual); redesenhar("✅ Senha nova salva. Ela vale para o Jardim, o Treino e o Próspero. Entre com ela nos apps instalados."); }
        catch (e) {
          // Link vencido (volta a tela de entrar) ou senha recusada depois de entrar (volta a tela da conta): redesenha
          if (comCodigo && !S.linkEmail) {
            this._salvandoSenha = false;
            redesenhar(S.logado() && !S.pedirNovaSenha && /venceu/.test(e.message) ? "⚠️ O link do e-mail venceu ou já foi usado. Você continua conectado: use Trocar a senha, ou saia da conta e peça outro e-mail em Esqueci a senha." : "⚠️ " + frase(e));
            return;
          }
          travar(false);
          msg(/sessão expirada/i.test(e.message) ? "⚠️ O link venceu. Toque em Sair da conta e peça outro e-mail em Esqueci a senha." : "⚠️ " + frase(e));
        }
        this._salvandoSenha = false;
      };
      this.$("#aj-salvar-senha").onclick = salvar;
      this.$("#aj-nova").onkeydown = (ev) => { if (ev.key === "Enter") salvar(); };
      if (this.$("#aj-atual")) this.$("#aj-atual").onkeydown = (ev) => { if (ev.key === "Enter") this.$("#aj-nova").focus(); };
      if (S.pedirNovaSenha && !S.linkEmail && !this.$("#aj-conta-msg").textContent) msg("Você voltou pelo link do e-mail. Escolha a senha nova.");
    }
    if (this.$("#aj-confirmar")) this.$("#aj-confirmar").onclick = async () => {
      msg("Confirmando…"); travar(true);
      try { await S.confirmarEmail(); redesenhar("✅ E-mail confirmado. Conta conectada."); }
      catch (e) { if (S.linkEmail) { travar(false); msg("⚠️ " + frase(e)); } else redesenhar(/venceu/.test(e.message) ? "⚠️ Este link já foi usado ou venceu. Se você já confirmou o e-mail, é só entrar com e-mail e senha." : "⚠️ " + frase(e)); }
    };
    if (this.$("#aj-largar-link")) this.$("#aj-largar-link").onclick = () => { S.linkEmail = null; redesenhar("O link do e-mail continua valendo: é só tocar nele de novo quando quiser."); };
    if (this.$("#aj-sinc")) this.$("#aj-sinc").onclick = async () => {
      msg("Enviando…"); travar(true);
      let aviso;
      try { const r = await S.sincronizar(); aviso = `✅ Cópia em dia: ${r?.enviados || 0} enviado(s), ${r?.recebidos || 0} recebido(s).`; }
      catch (e) { aviso = "⚠️ " + frase(e); }
      redesenhar(aviso);
    };
    if (this.$("#aj-sair")) this.$("#aj-sair").onclick = async () => {
      if (!confirm("Sair da conta? Os dados continuam neste aparelho e no servidor.")) return;
      await S.sair(); redesenhar(); JD.sync._avisarTela();
    };
  },

  // ---------- Avisos diários ----------
  blocoAvisos(msg = "") {
    const A = JD.avisos, imp = A.impedimento();
    const corpo = A.ligado()
      ? `<p class="sub">Ligado neste aparelho: todo dia às 8h chega um aviso com as regas, os adubos e o que o diagnóstico pediu. Sem tarefas, não chega nada.</p>
        <div class="acoes" style="justify-content:flex-start"><button class="btn mini sec" id="av-teste">📨 Mandar um teste</button><button class="btn mini sec" id="av-desligar">Desligar</button></div>`
      : imp ? `<p class="sub">${JD.util.esc(imp)}</p>`
      : `<p class="sub">Receba às 8h um aviso com as tarefas do dia, sem precisar abrir o app.</p>
        <div class="acoes" style="justify-content:flex-start"><button class="btn mini" id="av-ligar">🔔 Ligar avisos</button></div>`;
    return corpo + `<p class="sub" id="av-msg" aria-live="polite">${JD.util.esc(msg)}</p>`;
  },
  ligarAvisos() {
    const alvo = this.$("#aj-avisos");
    if (!alvo) return;
    const redesenhar = (m) => { alvo.innerHTML = this.blocoAvisos(m); this.ligarAvisos(); };
    const rodar = (id, fn, ok) => { const b = alvo.querySelector(id); if (b) b.onclick = async () => {
      b.disabled = true; alvo.querySelector("#av-msg").textContent = "Um momento…";
      try { const r = await fn(); redesenhar(ok(r)); } catch (e) { redesenhar("Não deu: " + (e?.message || e)); }
    }; };
    rodar("#av-ligar", () => JD.avisos.ligar(), () => "Pronto! Toque em \"Mandar um teste\" para conferir.");
    rodar("#av-desligar", () => JD.avisos.desligar(), () => "Avisos desligados neste aparelho.");
    rodar("#av-teste", () => JD.avisos.testar(), (r) => r.enviados ? "Teste enviado. Deve chegar em alguns segundos." : `O teste não saiu${r.erro ? ": " + r.erro : ""}.`);
  },
  convidarAvisos() {
    const A = JD.avisos;
    if (!this.dados.plantas.length || A.ligado() || this.perfil.avisosDispensado || A.impedimento()) return "";
    return `<div class="card convite-avisos"><div class="linha"><span class="cresce"><b>🔔 Aviso às 8h com as tarefas do dia?</b><br><span class="sub">Chega no celular, sem abrir o app.</span></span></div>
      <div class="acoes" style="justify-content:flex-start;margin-top:8px"><button class="btn mini" onclick="JD.app.ligarAvisosHoje(this)">Ligar avisos</button>
        <button class="btn mini sec" onclick="JD.app.dispensarAvisos()">Agora não</button></div></div>`;
  },
  async ligarAvisosHoje(b) {
    b.disabled = true;
    try { await JD.avisos.ligar(); JD.util.toast("🔔 Avisos ligados para as 8h"); }
    catch (e) { JD.util.toast(String(e?.message || e)); }
    this.tela_hoje();
  },
  async dispensarAvisos() {
    this.perfil.avisosDispensado = true; await JD.db.gravar("perfil", this.perfil);
    JD.util.toast("Ok. Dá para ligar depois em ⚙️ Ajustes."); this.tela_hoje();
  },

  // ======================= AJUSTES =======================
  // Atualização do app: o service worker novo assume sozinho (skipWaiting + claim). Quando ele assume, a
  // página recarrega para usar os arquivos novos; se houver uma janela aberta, espera ela fechar para não
  // perder o que está sendo preenchido. Ao voltar para o app, confere se há versão nova no servidor.
  ligarAtualizacao() {
    if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http")) return;
    const sw = navigator.serviceWorker, tinha = !!sw.controller;
    sw.register("sw.js").then((reg) => {
      this._swReg = reg;
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    }).catch(() => {});
    let feito = false;
    sw.addEventListener("controllerchange", () => {
      if (!tinha || feito) return;
      const recarregar = () => { if (feito) return; feito = true; location.reload(); };
      const m = this.$("#modal");
      if (m?.open) { JD.util.toast("Versão nova do app: atualiza ao fechar esta janela"); m.addEventListener("close", recarregar, { once: true }); }
      else recarregar();
    });
  },
  async versaoApp() {
    try { return (await caches.keys()).filter((k) => k.startsWith("jd-v")).sort().pop()?.replace("jd-", "") || "sem cache"; }
    catch { return "?"; }
  },
  async buscarAtualizacao() {
    const el = this.$("#aj-versao"); if (el) el.textContent = "procurando…";
    try { await this._swReg?.update(); } catch {}
    setTimeout(() => location.reload(), 1500);
  },

  modalAjustes() {
    const p = this.perfil;
    this.modal(`
      <h2>⚙️ Ajustes</h2>
      <label>Seu nome<input id="aj-nome" value="${JD.util.esc(p.nome || "")}"></label>
      <label>Cidade (para o clima)<input id="aj-cidade" placeholder="ex.: Vitória" value="${JD.util.esc(p.local?.cidade || "")}"></label>
      <div class="acoes" style="justify-content:flex-start"><button class="btn mini sec" id="aj-buscar">🔎 Buscar</button>
        <button class="btn mini sec" onclick="JD.app.tentarLocal(true)">📍 Usar GPS</button></div>
      <div id="aj-res"></div>
      <h3 style="margin:16px 0 6px">☁️ Conta e cópia no servidor</h3>
      <div id="aj-conta">${this.blocoConta(JD.sync.avisoConta || "")}</div>
      <h3 style="margin:16px 0 6px">🔔 Avisos diários</h3>
      <div id="aj-avisos">${this.blocoAvisos()}</div>
      <label>URL do servidor de IA <small>(vazio = padrão do app; "demo" = modo demo)</small><input id="aj-worker" placeholder="https://SEU-PROJETO.supabase.co/functions/v1/ia" value="${JD.util.esc(p.workerUrl || "")}"></label>
      <div class="acoes" style="justify-content:flex-start">
        <button class="btn mini sec" id="aj-exp">⬇️ Exportar backup</button>
        <label class="btn mini sec" style="margin:0">⬆️ Importar<input type="file" id="aj-imp" accept=".json" hidden></label></div>
      <p class="sub" style="margin-top:12px">Versão do app: <b id="aj-versao">…</b> <button class="btn mini sec" style="margin-left:6px" onclick="JD.app.buscarAtualizacao()">🔄 Atualizar</button></p>
      <div class="acoes"><button class="btn sec" onclick="JD.app.fechar()">Cancelar</button><button class="btn" id="aj-ok">Salvar</button></div>
    `);
    this.ligarConta(); JD.sync.avisoConta = "";
    this.ligarAvisos();
    this.versaoApp().then((v) => { const el = this.$("#aj-versao"); if (el) el.textContent = v; });
    this.$("#aj-buscar").onclick = async () => {
      const lista = await JD.clima.buscarCidade(this.$("#aj-cidade").value);
      this.$("#aj-res").innerHTML = lista.map((l, i) => `<button class="btn mini sec" style="margin:4px 4px 0 0" data-i="${i}">${JD.util.esc(l.cidade)}</button>`).join("") || '<p class="sub">Nada encontrado.</p>';
      this.$("#aj-res").querySelectorAll("button").forEach((b) => (b.onclick = async () => {
        p.local = lista[+b.dataset.i]; this.$("#aj-cidade").value = p.local.cidade; await JD.db.gravar("perfil", p); JD.util.toast("Local definido");
      }));
    };
    this.$("#aj-exp").onclick = async () => {
      const blob = new Blob([JSON.stringify({ perfil: p, ...(await JD.db.exportar()) })], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `jardim-digital-${JD.util.hoje()}.json`; a.click();
    };
    this.$("#aj-imp").onchange = async (ev) => {
      const d = JSON.parse(await ev.target.files[0].text());
      await JD.db.importar(d); if (d.perfil) { this.perfil = d.perfil; await JD.db.gravar("perfil", d.perfil); }
      this.fechar(); await this.recarregar(); this.ir(this.tela); JD.util.toast("Backup importado");
    };
    this.$("#aj-ok").onclick = async () => {
      // Senha nova digitada e ainda não gravada: não fechar sem avisar
      const nova = this.$("#aj-nova");
      if (nova && nova.value && this.$("#aj-troca").style.display !== "none") {
        const m = this.$("#aj-conta-msg"); if (m) m.textContent = "⚠️ Toque em Salvar nova senha para gravar a senha antes de sair.";
        this.$("#aj-salvar-senha").scrollIntoView({ block: "center" }); return;
      }
      p.nome = this.$("#aj-nome").value.trim(); p.workerUrl = this.$("#aj-worker").value.trim();
      await JD.db.gravar("perfil", p); this.fechar(); await this.recarregar(); this.ir(this.tela);
    };
  },
};

document.addEventListener("DOMContentLoaded", () => JD.app.iniciar());
