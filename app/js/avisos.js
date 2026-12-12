// Avisos diários (Web Push): às 8h o servidor manda as tarefas do dia para os aparelhos inscritos.
// O motor de rega roda só no app, então é o app que calcula a agenda dos próximos 14 dias e manda ao servidor
// sempre que ela muda (avisos/agenda). No iPhone só funciona com o app instalado na tela de início (iOS 16.4+).
JD.avisos = {
  DIAS: 14,
  suportado: () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window,
  instalado: () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
  ligado: () => localStorage.getItem("jd-avisos") === "1" && "Notification" in window && Notification.permission === "granted",

  // O que impede ligar agora (texto para a tela) ou "" se dá para ligar
  impedimento() {
    if (!JD.sync.disponivel()) return "Os avisos funcionam no app publicado, com o servidor ligado.";
    if (!this.suportado()) return this.instalado() ? "Este aparelho não aceita avisos." : "No iPhone, os avisos só funcionam com o app na tela de início: no Safari, toque em Compartilhar › Adicionar à Tela de Início e abra o Jardim por lá.";
    if (!JD.sync.logado()) return "Entre na sua conta (em ⚙️ Ajustes) para receber avisos.";
    if (Notification.permission === "denied") return "Os avisos foram bloqueados. Libere em Ajustes do iPhone › Notificações › Jardim.";
    return "";
  },

  // Agenda: para cada um dos próximos dias, quantas regas, adubos e tarefas do diagnóstico estariam pendentes
  // se nada fosse feito até lá (o que já venceu continua contando nos dias seguintes)
  agenda() {
    const u = JD.util, hoje = u.hoje(), app = JD.app, out = {};
    const tarefas = app.tarefasDiagnostico().length;
    for (let i = 0; i < this.DIAS; i++) {
      const d = u.somaDias(hoje, i);
      const regas = app.dados.plantas.filter((p) => p._calc && !p._calc.regaPendente && p._calc.proxima <= d);
      const adubos = app.dados.plantas.filter((p) => p._calc && !p._calc.aduboPendente && p._calc.proximoAdubo <= d);
      out[d] = { r: regas.length, a: adubos.length, t: tarefas, nomes: regas.slice(0, 3).map((p) => p.apelido) };
    }
    return out;
  },

  fuso: () => -new Date().getTimezoneOffset(),

  async ligar() {
    const motivo = this.impedimento();
    if (motivo) throw new Error(motivo);
    const perm = await Notification.requestPermission(); // precisa vir de um toque
    if (perm !== "granted") throw new Error("Permissão de avisos não concedida.");
    const { chave } = await JD.sync._post("avisos/chave", {}, false);
    if (!chave) throw new Error("O servidor ainda não tem as chaves dos avisos. Tente de novo em alguns minutos.");
    const reg = await navigator.serviceWorker.ready;
    let ins = await reg.pushManager.getSubscription();
    if (!ins) ins = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this._bytes(chave) });
    const agenda = this.agenda();
    await JD.sync._post("avisos/inscrever", { inscricao: ins.toJSON(), agenda, fusoMin: this.fuso() });
    localStorage.setItem("jd-avisos", "1"); // por aparelho: o perfil sincroniza entre aparelhos e a inscrição não
    this._ultima = JSON.stringify(agenda);
  },

  async desligar() {
    try {
      const reg = await navigator.serviceWorker.ready, ins = await reg.pushManager.getSubscription();
      if (ins) { await JD.sync._post("avisos/cancelar", { endpoint: ins.endpoint }).catch(() => {}); await ins.unsubscribe(); }
    } finally {
      localStorage.removeItem("jd-avisos");
    }
  },

  testar() { return JD.sync._post("avisos/testar", {}); },

  // Chamado depois de cada recálculo: manda a agenda só quando muda (e no máximo a cada 20 s)
  atualizar() {
    if (!this.ligado() || !JD.sync.logado()) return;
    clearTimeout(this._t);
    this._t = setTimeout(async () => {
      const agenda = this.agenda(), txt = JSON.stringify(agenda);
      if (txt === this._ultima) return;
      try { await JD.sync._post("avisos/agenda", { agenda, fusoMin: this.fuso() }); this._ultima = txt; }
      catch (e) { console.warn("Avisos: não consegui atualizar a agenda", e); }
    }, 20000);
  },

  _bytes(b64) {
    const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64.length % 4)) % 4));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  },
};
