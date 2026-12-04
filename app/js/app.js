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
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
    await this.recarregar();
    this.ir("hoje");
    if (!this.perfil.local) this.tentarLocal();
  },

  async recarregar() {
    for (const s of ["plantas", "ambientes", "eventos", "adubos"]) this.dados[s] = await JD.db.todos(s);
    this.clima = await JD.clima.previsao(this.perfil.local);
    const resumo = JD.clima.resumo(this.clima);
    this.agenda = JD.rega.agenda(this.dados.plantas, this.dados.ambientes, this.dados.eventos, resumo);
    const atrasadas = this.agenda.filter((i) => i.data < JD.util.hoje()).length;
    if (this.dados.plantas.length) await JD.game.atualizarSequencia(this.perfil, atrasadas);
    this.atualizarTopo();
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
    document.querySelectorAll(".abas button").forEach((b) => b.classList.toggle("on", b.dataset.tela === tela));
    this["tela_" + tela]();
    scrollTo(0, 0);
  },

  render(html) { document.getElementById("tela").innerHTML = html; },
  $: (sel) => document.querySelector(sel),

  // ======================= HOJE =======================
  tela_hoje() {
    const u = JD.util, r = JD.clima.resumo(this.clima), d = this.clima?.daily, c = this.clima?.current;
    const nv = JD.game.nivel(this.perfil.xp || 0);
    const itens = this.agenda;
    const regas = itens.filter((i) => i.tipo === "rega"), adubos = itens.filter((i) => i.tipo === "adubo");
    const alertas = this.dados.plantas.flatMap((p) => (p._calc?.alertas || []).map((a) => ({ p, a })));

    this.render(`
      <h2>${this.saudacao()}</h2>
      <p class="sub">${this.perfil.local?.cidade || "Defina seu local em ⚙️ para ajustar a rega ao clima"}</p>
      <div class="grade2" style="margin-top:10px">
        <div class="tile"><span>Agora</span><b>${c ? JD.clima.icone(c.weather_code) + " " + Math.round(c.temperature_2m) + "°" : "—"}</b>
          <small>${d ? `${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}° · umidade ${c.relative_humidity_2m}%` : "sem dados de clima"}</small></div>
        <div class="tile"><span>Chuva (3 dias)</span><b>💧 ${r.ok ? Math.round(r.chuva3d) + " mm" : "—"}</b>
          <small>${r.ok ? `ET0 ${r.et0.toFixed(1)} mm/dia · UV ${Math.round(r.uv)}` : ""}</small></div>
      </div>

      <div class="card">
        <div class="linha"><div class="cresce"><h3>Nível ${nv.n + 1} · ${nv.nome}</h3>
          <p class="sub">${nv.noNivel} / ${nv.precisa} XP para o próximo</p></div><span class="pill">🔥 ${this.perfil.sequencia || 0} dias</span></div>
        <div class="xp"><i style="width:${nv.pct}%"></i></div>
      </div>

      <h2>Tarefas de hoje</h2>
      ${!this.dados.plantas.length ? `<div class="vazio"><div class="grande">🪴</div><p>Nenhuma planta ainda.<br>Fotografe a primeira para começar.</p>
          <button class="btn" onclick="JD.app.modalNovaPlanta()">📷 Adicionar planta</button></div>` :
        !itens.length ? `<div class="card vazio"><div class="grande">✅</div>Tudo em dia! Próxima rega: ${this.proximaGeral()}</div>` : ""}
      ${regas.length ? `<div class="card"><div class="linha"><h3 class="cresce">💧 Regar (${regas.length})</h3>
          <button class="btn mini" onclick="JD.app.registrarTodas('rega')">Reguei todas</button></div>
          ${regas.map((i) => this.itemTarefa(i)).join("")}</div>` : ""}
      ${adubos.length ? `<div class="card"><div class="linha"><h3 class="cresce">🧪 Adubar (${adubos.length})</h3>
          <button class="btn mini" onclick="JD.app.registrarTodas('adubo')">Adubei todas</button></div>
          ${this.sugestaoAdubo()}
          ${adubos.map((i) => this.itemTarefa(i)).join("")}</div>` : ""}
      ${alertas.length ? `<div class="card"><h3>⚠️ Atenção</h3><ul class="lista">${alertas.map((x) => `<li><b>${u.esc(x.p.apelido)}:</b> ${u.esc(x.a)}</li>`).join("")}</ul></div>` : ""}
    `);
  },

  itemTarefa(i) {
    const p = i.planta, u = JD.util;
    return `<div class="linha" style="margin-top:10px">
      ${this.thumb(p)}
      <div class="cresce"><b>${u.esc(p.apelido)}</b><br><span class="sub">${u.quando(i.data)}${i.calc.motivos.length && i.tipo === "rega" ? " · " + i.calc.motivos.slice(0, 2).join(", ") : ""}</span></div>
      <button class="btn mini ${i.tipo === "rega" ? "" : "sec"}" onclick="JD.app.registrar('${p.id}','${i.tipo}')">${i.tipo === "rega" ? "💧" : "🧪"} Feito</button>
    </div>`;
  },

  sugestaoAdubo() {
    const a = this.dados.adubos[0];
    return a ? `<p class="sub">Usar: <b>${JD.util.esc(a.nome)}</b> (NPK ${JD.util.esc(a.npk)}) — ${JD.util.esc(a.doseRecomendada || "")}</p>`
      : `<p class="sub">Fotografe o rótulo do seu adubo em 🏅 Perfil para receber a dose certa.</p>`;
  },

  proximaGeral() {
    const datas = this.dados.plantas.map((p) => p._calc?.proxima).filter(Boolean).sort();
    return datas.length ? JD.util.quando(datas[0]) : "—";
  },

  saudacao() {
    const h = new Date().getHours();
    return (h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite") + (this.perfil.nome ? ", " + JD.util.esc(this.perfil.nome) : "") + " 🌱";
  },

  async registrar(plantaId, tipo, detalhe = "") {
    await JD.db.salvar("eventos", { id: JD.util.id(), plantaId, tipo, data: JD.util.hoje(), detalhe });
    await JD.game.ganhar(tipo, this.perfil);
    await this.recarregar();
    this.ir(this.tela);
  },

  async registrarTodas(tipo) {
    for (const i of this.agenda.filter((x) => x.tipo === tipo))
      await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: i.planta.id, tipo, data: JD.util.hoje() });
    const n = this.agenda.filter((x) => x.tipo === tipo).length;
    for (let k = 0; k < n; k++) await JD.game.ganhar(tipo, this.perfil);
    await this.recarregar(); this.ir(this.tela);
  },

  thumb(p) {
    return p.foto ? `<img class="thumb" src="${p.foto}" alt="">` : `<div class="thumb">${this.especieDa(p).emoji}</div>`;
  },

  // ======================= PLANTAS =======================
  tela_plantas() {
    const u = JD.util;
    this.render(`
      <div class="linha"><h2 class="cresce">Minhas plantas (${this.dados.plantas.length})</h2>
        <button class="btn mini" onclick="JD.app.modalNovaPlanta()">📷 Nova</button></div>
      ${this.dados.plantas.map((p) => {
        const c = p._calc || {}, amb = this.dados.ambientes.find((a) => a.id === p.ambienteId);
        return `<div class="card linha" onclick="JD.app.modalPlanta('${p.id}')" style="cursor:pointer">
          ${this.thumb(p)}
          <div class="cresce"><b>${u.esc(p.apelido)}</b> <span class="sub">${u.esc(this.especieDa(p).nome || "")}</span><br>
            <span class="tag agua">💧 ${u.quando(c.proxima)}</span><span class="tag adubo">🧪 ${u.quando(c.proximoAdubo)}</span>
            ${amb ? `<span class="tag">📍 ${u.esc(amb.nome)}</span>` : ""}${(c.alertas || []).length ? `<span class="tag alerta">⚠️ ${c.alertas.length}</span>` : ""}
            <div class="saude"><i style="width:${p.saude ?? 80}%;background:${u.corSaude(p.saude ?? 80)}"></i></div></div>
        </div>`;
      }).join("") || `<div class="vazio"><div class="grande">📷</div>Tire uma foto da planta: o app identifica a espécie e monta a ficha técnica.</div>`}
    `);
  },

  modal(html) { this.$("#modal-corpo").innerHTML = html; const m = this.$("#modal"); if (!m.open) m.showModal(); },
  fechar() { this.$("#modal").close(); },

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
  previewFoto(id, aoEscolher, comGeo = true) {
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
      else if (S.permissao === "negada") partes.push("🧭 Bússola sem permissão. Libere os sensores de movimento nas permissões do site (no iPhone: Ajustes › Apps › Safari › Movimento e orientação)");
      else if (S.permissao === "sem-sensor") partes.push("🧭 Sem bússola neste aparelho");
      else partes.push("🧭 Lendo a bússola…");
      partes.push(g?.lat != null ? (g.fonte === "cidade" ? "📍 local aproximado (cidade)" : `📍 GPS ±${g.precisaoM} m`) : "📍 buscando GPS…");
      el.innerHTML = partes.join(" · ") + (g?.rumo != null ? `<br><small class="sub">Aponte o celular para a planta e toque na área da foto.</small>` : "");
      const b = this.$(`#${id}-bus`);
      if (b) b.onclick = () => S.iniciar().then(mostrar);
    };
    S.aoMudar(() => { clearTimeout(this._geoT); this._geoT = setTimeout(mostrar, 150); });
    S.iniciar().then(mostrar); // dentro do toque que abriu a tela (exigência do iPhone)
    this.$("#modal").addEventListener("close", () => S.parar(), { once: true });
    mostrar();
    this.$("#" + id).addEventListener("click", () => { noToque = S.leitura(local); });
    this.$("#" + id).addEventListener("change", async () => {
      const arquivo = this.$("#" + id).files[0];
      const img = await this.lerFoto(id);
      const geo = await S.daFoto(arquivo, noToque, local);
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

  modalNovaPlanta() {
    let foto = null, ficha = null, fotoGeo = null;
    this.modal(`
      <h2>Nova planta</h2>
      ${this.campoFoto("np-foto", "📷 Toque para fotografar a planta<br><small>folha ou flor bem visível</small>")}
      <div id="np-id" class="sub" style="margin-top:8px">${JD.ia.demo() ? "Modo demo: a identificação é simulada até você ligar a IA em ⚙️." : ""}</div>
      <label>Espécie<select id="np-esp"><option value="">— identificar pela foto ou escolher —</option>
        ${JD.especies.map((e) => `<option value="${e.id}">${e.emoji} ${e.nome} (${e.cient})</option>`).join("")}</select></label>
      <label>Apelido<input id="np-nome" placeholder="ex.: Costela da sala"></label>
      <label>Ambiente<select id="np-amb">${this.opcoesAmbientes()}</select></label>
      <div class="grade2"><label>Vaso (diâmetro cm)<input id="np-diam" type="number" inputmode="numeric" value="20"></label>
        <label>Material<select id="np-mat"><option value="plastico">Plástico</option><option value="barro">Barro</option><option value="ceramica">Cerâmica</option><option value="canteiro">Canteiro</option></select></label></div>
      <label><input type="checkbox" id="np-dren" checked style="width:auto;min-height:0"> Vaso com furo de drenagem</label>
      <div class="acoes"><button class="btn sec" onclick="JD.app.fechar()">Cancelar</button><button class="btn" id="np-ok">Salvar</button></div>
    `);
    this.previewFoto("np-foto", async (img, geo) => {
      foto = img; fotoGeo = geo;
      const alvo = this.$("#np-id"); alvo.textContent = "🔎 Identificando…";
      try {
        const r = await JD.ia.identificar(img);
        const c = r.candidatos?.[0];
        if (!c) { alvo.textContent = "Não reconheci a espécie. Escolha na lista ou tente outra foto."; return; }
        alvo.innerHTML = `Parece <b>${JD.util.esc(c.nomesPopulares?.[0] || c.nomeCientifico)}</b> <i>(${JD.util.esc(c.nomeCientifico)})</i> — ${c.confianca}% de confiança${r.demo ? " · demo" : ""}`;
        const local = JD.especies.find((e) => e.cient.toLowerCase() === c.nomeCientifico.toLowerCase());
        if (local) this.$("#np-esp").value = local.id;
        else ficha = await JD.ia.ficha(c.nomeCientifico, c.nomesPopulares?.[0]);
        if (!this.$("#np-nome").value) this.$("#np-nome").value = c.nomesPopulares?.[0] || c.nomeCientifico;
      } catch (e) { alvo.textContent = "Falha na identificação: " + e.message; }
    });
    this.$("#np-ok").onclick = async () => {
      const especieId = this.$("#np-esp").value || (ficha ? null : JD.especies[0].id);
      const p = {
        id: JD.util.id(), apelido: this.$("#np-nome").value || "Minha planta", especieId, ficha, foto, fotoGeo,
        ambienteId: this.$("#np-amb").value || null, saude: 80, criadoEm: JD.util.hoje(),
        vaso: { diametroCm: +this.$("#np-diam").value || 20, material: this.$("#np-mat").value, drenagem: this.$("#np-dren").checked },
      };
      await JD.db.salvar("plantas", p);
      if (foto) await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: p.id, tipo: "foto", data: JD.util.hoje(), detalhe: foto, geo: fotoGeo });
      await JD.game.ganhar("planta", this.perfil);
      this.fechar(); await this.recarregar(); this.ir("plantas");
    };
  },

  async modalPlanta(id) {
    const u = JD.util, p = this.dados.plantas.find((x) => x.id === id);
    const esp = this.especieDa(p), c = p._calc || {};
    const amb = this.dados.ambientes.find((a) => a.id === p.ambienteId);
    let f = p.ficha;
    if (!f && esp.cient) { try { f = await JD.ia.ficha(esp.cient, esp.nome); } catch { f = null; } }
    const hist = this.dados.eventos.filter((e) => e.plantaId === id).sort((a, b) => (a.data < b.data ? 1 : -1)).slice(0, 12);
    const icone = { rega: "💧", adubo: "🧪", poda: "✂️", replantio: "🪴", foto: "📷", diagnostico: "🩺", mudanca: "📍" };
    this.modal(`
      <div class="linha">${this.thumb(p)}<div class="cresce"><h2 style="margin:0">${u.esc(p.apelido)}</h2>
        <p class="sub">${u.esc(esp.nome || "")} · <i>${u.esc(esp.cient || "")}</i></p></div></div>
      <div class="saude"><i style="width:${p.saude ?? 80}%;background:${u.corSaude(p.saude ?? 80)}"></i></div>
      <p class="sub">Saúde ${p.saude ?? 80}/100 ${p.diagnostico ? "· " + u.esc(p.diagnostico.resumo) : ""}</p>

      <div class="grade2" style="margin-top:10px">
        <div class="tile"><span>Próxima rega</span><b>💧 ${u.dataBR(c.proxima)}</b><small>a cada ~${c.intervalo} dias${c.adiadaPorChuva ? " · adiada pela chuva" : ""}</small></div>
        <div class="tile"><span>Próximo adubo</span><b>🧪 ${u.dataBR(c.proximoAdubo)}</b><small>a cada ~${c.intAdubo} dias${c.crescendo ? "" : " (inverno)"}</small></div>
      </div>
      ${(c.alertas || []).length ? `<div class="card"><b>⚠️ Alertas</b><ul class="lista">${c.alertas.map((a) => `<li>${u.esc(a)}</li>`).join("")}</ul></div>` : ""}

      <div class="acoes" style="justify-content:flex-start">
        ${["rega", "adubo", "poda", "replantio"].map((t) => `<button class="btn mini sec" onclick="JD.app.registrar('${id}','${t}').then(()=>JD.app.modalPlanta('${id}'))">${icone[t]} ${t}</button>`).join("")}
        <button class="btn mini" onclick="JD.app.modalDiagnostico('${id}')">🩺 Diagnóstico por foto</button>
      </div>

      <h3 style="margin-top:16px">Ficha técnica ${f?.demo ? '<span class="tag">demo</span>' : ""}</h3>
      ${f ? `<ul class="lista">
        <li><b>Luz:</b> ${u.esc(f.luz)}${amb ? ` · local atual: ${u.esc(amb.luz || "?")}` : ""}</li>
        <li><b>Rega:</b> ${u.esc(f.regaComo)}</li>
        <li><b>Umidade do ar:</b> ${u.esc(f.umidadeAr)} · <b>Temperatura:</b> ${f.temperaturaMinC}–${f.temperaturaMaxC} °C</li>
        <li><b>Adubo:</b> ${u.esc(f.aduboTipo)} · a cada ${f.aduboIntervaloDias} dias</li>
        <li><b>Substrato:</b> ${u.esc(f.substrato)}</li>
        <li><b>Tóxica para pets:</b> ${f.toxicaPets ? "sim ⚠️" : "não"}</li>
        ${(f.cuidadosEspeciais || []).map((x) => `<li>${u.esc(x)}</li>`).join("")}
        ${(f.problemasComuns || []).map((x) => `<li>🔎 ${u.esc(x)}</li>`).join("")}
      </ul>` : `<p class="sub">Ficha indisponível offline.</p>`}

      <h3 style="margin-top:16px">☀️ Luz e direção da foto</h3>
      ${p.fotoGeo ? this.blocoExposicao(p.fotoGeo) : `<p class="sub">Esta foto não tem localização nem direção. Faça um 🩺 Diagnóstico por foto apontando o celular para a planta para registrar.</p>`}

      <label>Ambiente<select id="pl-amb">${this.opcoesAmbientes(p.ambienteId)}</select></label>

      <h3 style="margin-top:16px">Histórico</h3>
      ${hist.map((e) => `<div class="sub">${icone[e.tipo] || "•"} ${u.dataBR(e.data)} · ${e.tipo}${e.tipo !== "foto" && e.detalhe ? ": " + u.esc(String(e.detalhe).slice(0, 80)) : ""}${e.geo?.rumo != null ? ` · 🧭 ${JD.sol.ponto8(e.geo.rumo)} ${e.geo.rumo}°` : ""}</div>`).join("") || '<p class="sub">Nada registrado ainda.</p>'}

      <div class="acoes"><button class="btn sec" onclick="JD.app.apagarPlanta('${id}')">🗑️ Remover</button><button class="btn" onclick="JD.app.fechar()">Fechar</button></div>
    `);
    this.$("#pl-amb").onchange = async (ev) => {
      p.ambienteId = ev.target.value || null; delete p.pos;
      await JD.db.salvar("plantas", this.limpa(p));
      await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: id, tipo: "mudanca", data: JD.util.hoje(), detalhe: "mudou de ambiente" });
      await this.recarregar(); JD.util.toast("Ambiente atualizado");
    };
  },

  limpa(p) { const c = { ...p }; delete c._calc; return c; },

  async apagarPlanta(id) {
    if (!confirm("Remover esta planta e o histórico dela?")) return;
    await JD.db.apagar("plantas", id);
    for (const e of this.dados.eventos.filter((x) => x.plantaId === id)) await JD.db.apagar("eventos", e.id);
    this.fechar(); await this.recarregar(); this.ir(this.tela);
  },

  modalDiagnostico(id) {
    const p = this.dados.plantas.find((x) => x.id === id);
    const amb = this.dados.ambientes.find((a) => a.id === p.ambienteId);
    this.modal(`
      <h2>🩺 Diagnóstico</h2>
      <p class="sub">Foto atual da planta inteira, com boa luz. A IA avalia saúde e se o local é adequado.</p>
      ${this.campoFoto("dg-foto", "📷 Fotografar agora")}
      <div id="dg-res"></div>
      <div class="acoes"><button class="btn sec" onclick="JD.app.modalPlanta('${id}')">Voltar</button></div>
    `);
    this.previewFoto("dg-foto", async (img, geo) => {
      const res = this.$("#dg-res"); res.innerHTML = '<p class="sub">🔎 Analisando…</p>';
      try {
        const esp = this.especieDa(p);
        const ctxAmb = amb ? { nome: amb.nome, luz: amb.luz, interno: amb.interno, orientacao: amb.orientacao } : {};
        const expo = JD.sol.exposicao(geo);
        if (expo) ctxAmb.solDiretoEstimado = { obs: "horas de sol direto por posição solar, sem obstáculos; rumos em graus a partir do norte verdadeiro", ...expo };
        const d = await JD.ia.diagnosticar(img, { apelido: p.apelido, especie: esp.cient, vaso: p.vaso }, Object.keys(ctxAmb).length ? ctxAmb : null);
        p.saude = Math.round(d.saude); p.diagnostico = { ...d, data: JD.util.hoje() }; p.foto = img; if (geo) p.fotoGeo = geo;
        await JD.db.salvar("plantas", this.limpa(p));
        await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: id, tipo: "diagnostico", data: JD.util.hoje(), detalhe: d.resumo, geo });
        await JD.game.ganhar("diagnostico", this.perfil);
        await this.recarregar();
        const u = JD.util;
        res.innerHTML = `<div class="card"><h3>Saúde ${d.saude}/100 · urgência ${u.esc(d.urgencia)} ${d.demo ? '<span class="tag">demo</span>' : ""}</h3>
          <p>${u.esc(d.resumo)}</p>
          <b>Sinais</b><ul class="lista">${d.sinais.map((x) => `<li>${u.esc(x)}</li>`).join("")}</ul>
          <b>Causas prováveis</b><ul class="lista">${d.causasProvaveis.map((x) => `<li>${u.esc(x)}</li>`).join("")}</ul>
          <b>O que fazer</b><ul class="lista">${d.acoes.map((x) => `<li>${u.esc(x)}</li>`).join("")}</ul>
          <p>${d.localAdequado ? "✅" : "⚠️"} <b>Local:</b> ${u.esc(d.localComentario)}</p></div>${geo ? `<div class="card"><h3>☀️ Luz e direção</h3>${this.blocoExposicao(geo)}</div>` : ""}`;
      } catch (e) { res.innerHTML = `<p class="sub">Falha: ${JD.util.esc(e.message)}</p>`; }
    });
  },

  // ======================= JARDIM 3D =======================
  tela_jardim() {
    const u = JD.util;
    this.render(`
      <div class="linha"><h2 class="cresce">Jardim 3D</h2>
        <button class="btn mini sec" id="j-mover">✋ Mover plantas</button>
        <button class="btn mini" onclick="JD.app.modalAmbiente()">＋ Ambiente</button></div>
      <p class="sub">Gire com um dedo, aproxime com dois. Toque numa planta para ver a ficha. Anel azul = regar hoje.</p>
      <div id="cena3d"></div>
      <h2>Ambientes</h2>
      ${this.dados.ambientes.map((a) => `<div class="card linha" onclick="JD.app.modalAmbiente('${a.id}')" style="cursor:pointer">
        ${a.foto ? `<img class="thumb" src="${a.foto}" alt="">` : `<div class="thumb">${a.interno === false ? "🌤️" : "🏠"}</div>`}
        <div class="cresce"><b>${u.esc(a.nome)}</b><br><span class="tag">${u.esc(a.luz || "?")}</span><span class="tag">${a.interno === false ? "externo" : "interno"}</span>
        <span class="tag">${a.largura || "?"}×${a.profundidade || "?"} m</span><span class="tag">janela ${a.orientacao || "?"}</span>
        <span class="tag">${this.dados.plantas.filter((p) => p.ambienteId === a.id).length} plantas</span></div></div>`).join("") ||
        `<div class="vazio">Fotografe a sala, a varanda ou o quintal: a IA estima luz, tamanho e os melhores pontos para cada planta.</div>`}
    `);
    JD.jardim3d.modoMover = false;
    this.$("#j-mover").onclick = (ev) => {
      JD.jardim3d.modoMover = !JD.jardim3d.modoMover;
      ev.target.classList.toggle("sec", !JD.jardim3d.modoMover);
      JD.util.toast(JD.jardim3d.modoMover ? "Arraste as plantas para reposicionar" : "Modo de visualização");
    };
    requestAnimationFrame(() => JD.jardim3d.montar(this.$("#cena3d"), this.dados.ambientes, this.dados.plantas,
      (p) => this.modalPlanta(p.id),
      async (p, pos, amb) => {
        p.pos = pos; if (amb && amb.id !== "_") p.ambienteId = amb.id;
        await JD.db.salvar("plantas", this.limpa(p));
        await JD.db.salvar("eventos", { id: JD.util.id(), plantaId: p.id, tipo: "mudanca", data: JD.util.hoje(), detalhe: `posição ${amb?.nome || ""}` });
        await this.recarregar(); JD.util.toast("Posição salva");
      }));
  },

  modalAmbiente(id) {
    const a = this.dados.ambientes.find((x) => x.id === id) || { id: JD.util.id(), nome: "", tipo: "sala", interno: true, luz: "luz indireta", orientacao: "N", largura: 3, profundidade: 3 };
    const sel = (v, o) => o.map(([k, t]) => `<option value="${k}" ${String(v) === String(k) ? "selected" : ""}>${t}</option>`).join("");
    this.modal(`
      <h2>${id ? "Editar" : "Novo"} ambiente</h2>
      ${this.campoFoto("am-foto", a.foto ? `<img src="${a.foto}" alt="">` : "📷 Fotografe o ambiente inteiro<br><small>de preferência mostrando a janela</small>")}
      <div id="am-ia" class="sub" style="margin-top:8px"></div>
      <div id="am-expo">${a.fotoGeo ? this.blocoExposicao(a.fotoGeo, "ambiente") : ""}</div>
      <label>Nome<input id="am-nome" value="${JD.util.esc(a.nome)}" placeholder="ex.: Varanda gourmet"></label>
      <div class="grade2">
        <label>Tipo<select id="am-tipo">${sel(a.tipo, [["sala", "Sala"], ["quarto", "Quarto"], ["cozinha", "Cozinha"], ["banheiro", "Banheiro"], ["escritorio", "Escritório"], ["varanda", "Varanda"], ["quintal", "Quintal/jardim"]])}</select></label>
        <label>Área<select id="am-int">${sel(a.interno, [[true, "Interna"], [false, "Externa"]])}</select></label>
        <label>Luz<select id="am-luz">${sel(a.luz, [["sombra", "Sombra"], ["meia-sombra", "Meia-sombra"], ["luz indireta", "Luz indireta"], ["sol pleno", "Sol pleno"]])}</select></label>
        <label>Janela voltada para<select id="am-ori">${sel(a.orientacao, [["N", "Norte"], ["L", "Leste"], ["S", "Sul"], ["O", "Oeste"]])}</select></label>
        <label>Largura (m)<input id="am-l" type="number" step="0.5" value="${a.largura}"></label>
        <label>Profundidade (m)<input id="am-p" type="number" step="0.5" value="${a.profundidade}"></label>
      </div>
      <label><input type="checkbox" id="am-cob" ${a.coberto ? "checked" : ""} style="width:auto;min-height:0"> Área coberta (chuva não molha)</label>
      <p class="aviso">No hemisfério sul, janela para o norte recebe mais sol o ano todo; oeste pega o sol forte da tarde.</p>
      <div class="acoes">${id ? `<button class="btn sec" onclick="JD.app.apagarAmbiente('${id}')">🗑️</button>` : ""}
        <button class="btn sec" onclick="JD.app.fechar()">Cancelar</button><button class="btn" id="am-ok">Salvar</button></div>
    `);
    // Foto apontando para a janela: o rumo da câmera é a orientação da janela (mais confiável que o palpite da IA)
    const usarRumo = (geo) => {
      if (geo?.rumo == null) return false;
      this.$("#am-ori").value = JD.sol.ponto4(geo.rumo); return true;
    };
    this.previewFoto("am-foto", async (img, geo) => {
      a.foto = img; a.fotoGeo = geo || null; usarRumo(geo);
      this.$("#am-expo").innerHTML = geo ? this.blocoExposicao(geo, "ambiente") : "";
      const info = this.$("#am-ia"); info.textContent = "🔎 Analisando o ambiente…";
      try {
        const r = await JD.ia.analisarAmbiente(img, this.$("#am-tipo").value);
        a.analiseIA = r;
        this.$("#am-luz").value = r.luz; this.$("#am-int").value = String(r.interno);
        if (r.orientacaoProvavel !== "indefinida") this.$("#am-ori").value = r.orientacaoProvavel;
        const pelaBussola = usarRumo(geo);
        if (r.larguraM) this.$("#am-l").value = r.larguraM; if (r.profundidadeM) this.$("#am-p").value = r.profundidadeM;
        info.innerHTML = `${JD.util.esc(r.resumo)}${r.demo ? " (demo)" : ""}${pelaBussola ? `<br>🧭 Janela marcada como ${JD.sol.nomePonto[JD.sol.ponto4(geo.rumo)]} pela bússola` : ""}<br>✅ ${r.pontosBonsParaPlantas.map(JD.util.esc).join("; ")}<br>⚠️ ${r.riscos.map(JD.util.esc).join("; ")}`;
      } catch (e) { info.textContent = "Falha na análise: " + e.message; }
    });
    this.$("#am-ok").onclick = async () => {
      Object.assign(a, {
        nome: this.$("#am-nome").value || "Ambiente", tipo: this.$("#am-tipo").value, interno: this.$("#am-int").value === "true",
        luz: this.$("#am-luz").value, orientacao: this.$("#am-ori").value, largura: +this.$("#am-l").value || 3,
        profundidade: +this.$("#am-p").value || 3, coberto: this.$("#am-cob").checked,
      });
      delete a._grupo; delete a._dim;
      await JD.db.salvar("ambientes", a);
      if (!id) await JD.game.ganhar("ambiente", this.perfil);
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
    if (!d) return this.render(`<h2>Clima</h2><div class="vazio"><div class="grande">📍</div>Defina seu local para ver a previsão e ajustar as regas.<br><br>
      <button class="btn" onclick="JD.app.tentarLocal(true)">Usar minha localização</button> <button class="btn sec" onclick="JD.app.modalAjustes()">Buscar cidade</button></div>`);
    const dia = (iso) => ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][new Date(iso + "T12:00").getDay()];
    const r = JD.clima.resumo(this.clima);
    this.render(`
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
        res.innerHTML = `<div class="card"><b>${JD.util.esc(a.nome)}</b> — NPK ${JD.util.esc(a.npk)}<br><span class="sub">${JD.util.esc(a.doseRecomendada)} · ${JD.util.esc(a.frequencia)}</span><br>✅ Salvo${a.demo ? " (demo)" : ""}</div>`;
        this.tela_perfil();
      } catch (e) { res.innerHTML = `<p class="sub">Falha: ${JD.util.esc(e.message)}</p>`; }
    }, false);
  },

  async apagarAdubo(id) { await JD.db.apagar("adubos", id); await this.recarregar(); this.tela_perfil(); },

  // ======================= AJUSTES =======================
  modalAjustes() {
    const p = this.perfil;
    this.modal(`
      <h2>⚙️ Ajustes</h2>
      <label>Seu nome<input id="aj-nome" value="${JD.util.esc(p.nome || "")}"></label>
      <label>Cidade (para o clima)<input id="aj-cidade" placeholder="ex.: Vitória" value="${JD.util.esc(p.local?.cidade || "")}"></label>
      <div class="acoes" style="justify-content:flex-start"><button class="btn mini sec" id="aj-buscar">🔎 Buscar</button>
        <button class="btn mini sec" onclick="JD.app.tentarLocal(true)">📍 Usar GPS</button></div>
      <div id="aj-res"></div>
      <label>URL do servidor de IA <small>(vazio = padrão do app; "demo" = modo demo)</small><input id="aj-worker" placeholder="https://SEU-PROJETO.supabase.co/functions/v1/ia" value="${JD.util.esc(p.workerUrl || "")}"></label>
      <div class="acoes" style="justify-content:flex-start">
        <button class="btn mini sec" id="aj-exp">⬇️ Exportar backup</button>
        <label class="btn mini sec" style="margin:0">⬆️ Importar<input type="file" id="aj-imp" accept=".json" hidden></label></div>
      <div class="acoes"><button class="btn sec" onclick="JD.app.fechar()">Cancelar</button><button class="btn" id="aj-ok">Salvar</button></div>
    `);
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
      p.nome = this.$("#aj-nome").value.trim(); p.workerUrl = this.$("#aj-worker").value.trim();
      await JD.db.gravar("perfil", p); this.fechar(); await this.recarregar(); this.ir(this.tela);
    };
  },
};

document.addEventListener("DOMContentLoaded", () => JD.app.iniciar());
