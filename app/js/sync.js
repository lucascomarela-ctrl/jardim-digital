// Conta e sincronização com o servidor (Supabase, via função "ia": rotas conta/*, dados/*, fotos/*).
// - Cada registro salvo ganha "_t" (hora da mudança, em JD.db.salvar). Vale o mais novo (último a gravar).
// - Apagados viram "lápide" (kv "sync:apagados") até o servidor confirmar.
// - Fotos (data URL) saem do registro e vão uma vez só para o servidor, pelo hash SHA-256: no JSON fica "jdimg:<hash>".
// - Primeiro login num aparelho: manda tudo o que já existe nele e recebe o que está no servidor, sem apagar nada.
// - Sem servidor (modo demo, localhost) a sincronização fica desligada e o app segue só com o IndexedDB.
JD.sync = {
  conta: null,        // { email, uid, access, refresh, expira, desde, ultimoEnvio, ultimaSinc }
  estado: "off",      // off | ok | sincronizando | erro
  erro: "",
  _timer: null,
  _rodando: null,

  disponivel: () => !!JD.ia.url(),
  logado() { return !!this.conta?.refresh; },

  async iniciar() {
    this.conta = await JD.db.ler("conta", null);
    const volta = this._lerVolta();
    if (volta && this.disponivel()) await this._entrarComVolta(volta);
    if (!this.disponivel() || !this.logado()) { this.estado = "off"; return; }
    this._ligarRotina();
    this.agendar(1500);
  },

  _ligarRotina() {
    if (this._rotina) return;
    this._rotina = true;
    this.estado = "ok";
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") this.agendar(500); });
    setInterval(() => this.agendar(0), 3 * 60000);
  },

  // ---------- volta do Google ou do link de confirmação do e-mail ----------
  // O Supabase devolve a pessoa para o app com a sessão no fim do endereço (#access_token=...&refresh_token=...).
  // Lê, limpa o endereço (para a sessão não ficar no histórico) e devolve { access, refresh, expira } ou { erro }.
  _lerVolta() {
    const h = (location.hash || "").replace(/^#/, "");
    if (!/(^|&)(access_token|error_description|error|th)=/.test(h)) return null;
    const p = new URLSearchParams(h.replace(/&amp;/g, "&")); // há leitor de e-mail que escreve o & como &amp;
    history.replaceState(null, "", location.pathname + location.search);
    // Link novo dos e-mails: traz só um código (#th=...&tipo=recovery ou signup), gasto depois do toque da pessoa
    if (p.get("th")) return { th: p.get("th"), tipo: p.get("tipo") === "recovery" ? "recovery" : "signup", email: (p.get("email") || "").trim().toLowerCase() };
    if (p.get("access_token") && p.get("refresh_token"))
      return { access: p.get("access_token"), refresh: p.get("refresh_token"), expira: Number(p.get("expires_at")) || 0, tipo: p.get("type") || "" };
    return { erro: p.get("error_description") || p.get("error") || "não foi possível entrar", codigo: p.get("error_code") || p.get("error") || "" };
  },

  async _entrarComVolta(v) {
    if (v.th) { this.linkEmail = { th: v.th, tipo: v.tipo, email: v.email }; return; } // a tela da conta abre e pede o toque
    if (v.erro) {
      // Link do e-mail vencido ou já usado (o Auth responde em inglês): frase clara e a tela da conta aberta
      if (/otp_expired|access_denied/.test(v.codigo) || /expired|invalid/i.test(v.erro)) this.avisoConta = "⚠️ O link do e-mail venceu ou já foi usado. Peça outro em Esqueci a senha.";
      else JD.util.toast("Não foi possível entrar: " + v.erro);
      return;
    }
    const anterior = this.conta;
    try {
      this.conta = { access: v.access, refresh: v.refresh, expira: v.expira };
      const eu = await this._post("conta/sessao", {});
      const mesmo = anterior?.uid === eu.uid;
      this.conta = { ...(mesmo ? anterior : {}), ...this.conta, uid: eu.uid, email: eu.email, desde: mesmo ? anterior.desde || 0 : 0, ultimoEnvio: mesmo ? anterior.ultimoEnvio || 0 : 0 };
      await this._guardarConta();
      this.estado = "ok"; this.erro = "";
      // Veio do link "esqueci a senha": o app abre a troca de senha (a marca vale 1 hora, mesmo se recarregar)
      if (v.tipo === "recovery") { this.conta.novaSenhaAte = Date.now() + 3600000; await this._guardarConta(); }
      else JD.util.toast(v.tipo === "signup" ? "E-mail confirmado. Conta conectada." : "Conectado como " + eu.email);
    } catch (e) {
      this.conta = anterior; this.estado = anterior ? "erro" : "off"; this.erro = e.message;
      if (v.tipo === "recovery") this.avisoConta = "⚠️ O link do e-mail venceu ou já foi usado. Peça outro em Esqueci a senha.";
      else JD.util.toast("Não foi possível entrar: " + e.message);
    }
  },

  // O que a tela de login mostra (botão do Google, aviso de confirmação). Guardado enquanto o app está aberto.
  async opcoes() {
    if (!this._opcoes) {
      try { this._opcoes = await this._post("conta/opcoes", {}, false); }
      catch { return { google: false, confirmarEmail: false }; } // servidor antigo ou sem internet: só e-mail e senha
    }
    return this._opcoes;
  },

  async entrarGoogle() {
    const o = await this.opcoes();
    if (!o.google || !o.auth) throw new Error("a entrada com Google ainda não está ligada");
    const voltar = location.origin + location.pathname;
    location.href = `${o.auth}/authorize?provider=google&redirect_to=${encodeURIComponent(voltar)}`;
  },

  reenviarConfirmacao(email) { return this._post("conta/reenviar", { email, voltar: location.origin + location.pathname }, false); },

  // Esqueci a senha: o servidor manda um e-mail com um link que volta para este app já conectado.
  recuperarSenha(email) { return this._post("conta/recuperar", { email, voltar: location.origin + location.pathname }, false); },
  get pedirNovaSenha() { return this.linkEmail?.tipo === "recovery" || (this.conta?.novaSenhaAte || 0) > Date.now(); },
  // Guarda a sessão que o servidor devolveu (confirmação do e-mail, senha nova pelo link)
  async _receberSessao(sessao) {
    const mesmo = this.conta?.uid === sessao.uid;
    this.conta = { ...(mesmo ? this.conta : {}), ...sessao, desde: mesmo ? this.conta.desde || 0 : 0, ultimoEnvio: mesmo ? this.conta.ultimoEnvio || 0 : 0 };
    delete this.conta.novaSenhaAte;
    await this._guardarConta();
    this.estado = "ok"; this.erro = "";
    this._ligarRotina();
    this.sincronizar().catch(() => {});
  },
  // Gasta o código do link do e-mail no servidor. Link vencido: esquece o código, para a tela voltar ao login.
  async _usarLink(rota, corpo) {
    const L = this.linkEmail;
    try { const r = await this._post(rota, { th: L.th, ...corpo }, false); this.linkEmail = null; return r; }
    catch (e) {
      if (/venceu|usado/i.test(e.message)) {
        this.linkEmail = null;
        // Uma tentativa anterior ficou sem resposta (rede caiu, app suspenso): pode ter dado certo no servidor
        if (L.semResposta) throw new Error(L.tipo === "recovery" ? "a senha pode já ter sido salva na tentativa anterior. Tente entrar com a senha nova; se não der, peça outro e-mail em Esqueci a senha" : "o e-mail pode já ter sido confirmado na tentativa anterior. Tente entrar com e-mail e senha");
      } else if (!/\d caracteres/.test(e.message)) L.semResposta = true;
      throw e;
    }
  },
  // Link de confirmação do cadastro: confirma o e-mail e entra
  async confirmarEmail() { await this._receberSessao((await this._usarLink("conta/verificar", {})).sessao); },
  async trocarSenha(senha, atual) {
    if (this.linkEmail?.tipo === "recovery") {
      const r = await this._usarLink("conta/senha-pelo-link", { senha });
      await this._receberSessao(r.sessao);
      // O servidor recusou a senha depois de gastar o link: a pessoa já está dentro e escolhe outra
      if (r.aviso) { this.conta.novaSenhaAte = Date.now() + 3600000; await this._guardarConta(); throw new Error(r.aviso); }
      return;
    }
    await this._post("conta/nova-senha", { senha, atual });
    if (this.conta) { delete this.conta.novaSenhaAte; await this._guardarConta(); }
  },

  async _guardarConta() { await JD.db.salvarBruto("kv", { id: "conta", valor: this.conta }); },

  async _post(rota, corpo, autenticado = true) {
    const h = { "Content-Type": "application/json" };
    if (autenticado) h.Authorization = "Bearer " + (await this._token());
    const r = await fetch(`${JD.ia.url()}/${rota}`, { method: "POST", headers: h, body: JSON.stringify(corpo) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && autenticado) { this.estado = "erro"; this.erro = d.erro || "sessão expirada"; }
    if (!r.ok) throw new Error(d.erro || `Erro ${r.status}`);
    return d;
  },

  async _token() {
    const c = this.conta;
    if (!c) throw new Error("faça login");
    if (!c.expira || c.expira * 1000 - Date.now() < 60000) {
      const { sessao } = await this._post("conta/renovar", { refresh: c.refresh }, false);
      Object.assign(c, sessao); await this._guardarConta();
    }
    return c.access;
  },

  // ---------- conta ----------
  async entrar(email, senha, criar = false) {
    const r = await this._post(criar ? "conta/criar" : "conta/entrar", { email, senha, voltar: location.origin + location.pathname }, false);
    if (r.confirmar) return { confirmar: true, email: r.email || email }; // falta clicar no link do e-mail
    const { sessao } = r;
    const mesmoUsuario = this.conta?.uid === sessao.uid;
    this.conta = { ...(mesmoUsuario ? this.conta : {}), ...sessao, desde: mesmoUsuario ? this.conta.desde || 0 : 0, ultimoEnvio: mesmoUsuario ? this.conta.ultimoEnvio || 0 : 0 };
    await this._guardarConta();
    this.estado = "ok"; this.erro = "";
    this._ligarRotina();
    return this.sincronizar();
  },

  async sair() {
    try { await this.sincronizar(); } catch {}
    this.conta = null; this.estado = "off";
    await JD.db.apagarBruto("kv", "conta");
  },

  agendar(ms = 4000) {
    if (!this.disponivel() || !this.logado()) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.sincronizar().catch(() => {}), ms);
  },

  // ---------- fotos ----------
  async _hash(texto) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  },
  // Troca as data URLs por "jdimg:<hash>" e devolve { dado, fotos: Map(hash → dataURL) }
  async _semFotos(obj) {
    const fotos = new Map();
    const andar = async (v) => {
      if (typeof v === "string" && v.startsWith("data:image")) { const h = await this._hash(v); fotos.set(h, v); return "jdimg:" + h; }
      if (Array.isArray(v)) { const out = []; for (const x of v) out.push(await andar(x)); return out; }
      if (v && typeof v === "object") {
        const out = {};
        for (const [k, x] of Object.entries(v)) if (!k.startsWith("_")) out[k] = await andar(x);
        return out;
      }
      return v;
    };
    return { dado: await andar(obj), fotos };
  },
  // Caminho inverso: "jdimg:<hash>" → data URL (do registro local, se já tiver, ou baixando)
  async _comFotos(dado, local) {
    const conhecidas = local ? (await this._semFotos(local)).fotos : new Map();
    const andar = async (v) => {
      if (typeof v === "string" && v.startsWith("jdimg:")) {
        const h = v.slice(6);
        if (!conhecidas.has(h)) conhecidas.set(h, (await this._post("fotos/baixar", { hash: h })).imagem);
        return conhecidas.get(h);
      }
      if (Array.isArray(v)) { const out = []; for (const x of v) out.push(await andar(x)); return out; }
      if (v && typeof v === "object") { const out = {}; for (const [k, x] of Object.entries(v)) out[k] = await andar(x); return out; }
      return v;
    };
    return andar(dado);
  },

  // ---------- sincronização ----------
  sincronizar() {
    if (!this.disponivel() || !this.logado()) return Promise.resolve(null);
    if (this._rodando) return this._rodando;
    this._rodando = this._sincronizar().finally(() => { this._rodando = null; });
    return this._rodando;
  },

  async _sincronizar() {
    const c = this.conta, inicio = Date.now();
    this.estado = "sincronizando"; this._avisarTela();
    try {
      // 1) O que mudou aqui desde o último envio (no primeiro, tudo)
      const registros = [], fotos = new Map();
      for (const store of [...JD.db.STORES_SINC, "kv"]) {
        const lista = store === "kv" ? [await JD.db.pegar("kv", "perfil")].filter(Boolean) : await JD.db.todos(store);
        for (const o of lista) {
          const t = o._t || 1; // registro antigo, de antes da sincronização: perde para o servidor
          if (c.ultimoEnvio && t <= c.ultimoEnvio) continue;
          if (o._srv && o._srv === o._t) continue; // veio do servidor e não mudou aqui
          const s = await this._semFotos(o);
          s.fotos.forEach((v, k) => fotos.set(k, v));
          registros.push({ store, id: o.id, t, dado: s.dado });
        }
      }
      const apagados = await JD.db.ler("sync:apagados", []);
      for (const a of apagados) registros.push({ store: a.store, id: a.id, t: a.t, apagado: true });

      // 2) Fotos que o servidor ainda não tem (antes dos registros que apontam para elas)
      if (fotos.size) {
        const { faltando } = await this._post("fotos/faltando", { hashes: [...fotos.keys()] });
        for (const h of faltando) await this._post("fotos/enviar", { hash: h, imagem: fotos.get(h) });
      }

      // 3) Troca: manda o que mudou aqui e recebe o que mudou lá
      const r = await this._post("dados/sincronizar", { desde: c.desde || 0, registros });
      await JD.db.salvarBruto("kv", { id: "sync:apagados", valor: (await JD.db.ler("sync:apagados", [])).slice(apagados.length) });

      // 4) Aplica o que veio do servidor, se for mais novo que o daqui
      let mudou = 0;
      for (const x of r.registros || []) {
        const local = x.store === "kv" ? await JD.db.pegar("kv", x.id) : await JD.db.pegar(x.store, x.id);
        if (local && (local._t || 1) > x.t) continue; // daqui é mais novo: vai no próximo envio
        if (x.apagado) { if (local) { await JD.db.apagarBruto(x.store, x.id); mudou++; } continue; }
        const dado = await this._comFotos(x.dado, local);
        await JD.db.salvarBruto(x.store, { ...dado, _t: x.t, _srv: x.t });
        mudou++;
      }
      c.desde = r.agora; c.ultimoEnvio = inicio; c.ultimaSinc = Date.now();
      await this._guardarConta();
      this.estado = "ok"; this.erro = "";
      if (mudou) await this._recarregarApp();
      return { enviados: registros.length, recebidos: mudou };
    } catch (e) {
      this.estado = "erro"; this.erro = e.message;
      throw e;
    } finally { this._avisarTela(); }
  },

  async _recarregarApp() {
    const app = JD.app;
    app.perfil = await JD.db.ler("perfil", app.perfil);
    await app.recarregar();
    if (!document.querySelector("#modal")?.open) app.ir(app.tela);
  },

  // Ícone de nuvem no topo
  _avisarTela() {
    const el = document.getElementById("pill-nuvem");
    if (!el) return;
    el.hidden = !this.logado();
    el.textContent = { sincronizando: "🔄", erro: "⚠️" }[this.estado] || "☁️";
    el.title = this.estado === "erro" ? "Erro na sincronização: " + this.erro : this.conta?.ultimaSinc ? "Sincronizado " + new Date(this.conta.ultimaSinc).toLocaleTimeString("pt-BR") : "";
  },
};
