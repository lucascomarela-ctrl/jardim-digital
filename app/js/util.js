// Utilidades gerais — tudo pendurado em window.JD (scripts clássicos, sem build)
window.JD = window.JD || {};

JD.util = {
  id: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
  hoje: () => JD.util.iso(new Date()),
  iso: (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
  somaDias: (isoData, n) => { const d = new Date(isoData + "T12:00:00"); d.setDate(d.getDate() + Math.round(n)); return JD.util.iso(d); },
  difDias: (a, b) => Math.round((new Date(a + "T12:00:00") - new Date(b + "T12:00:00")) / 86400000),
  dataBR: (isoData) => { if (!isoData) return "—"; const [a, m, d] = isoData.split("-"); return `${d}/${m}`; },
  quando(isoData) {
    const n = JD.util.difDias(isoData, JD.util.hoje());
    if (n < -1) return `atrasada ${-n} dias`;
    if (n === -1) return "atrasada 1 dia";
    if (n === 0) return "hoje";
    if (n === 1) return "amanhã";
    return `em ${n} dias`;
  },
  esc: (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
  corSaude: (v) => (v >= 75 ? "#7BD88F" : v >= 50 ? "#F2C14E" : v >= 30 ? "#FF8A65" : "#FF6B6B"),
  // Aviso rápido no rodapé. Com acao = { texto, fn } mostra um botão (ex.: Desfazer) e fica mais tempo na tela.
  // Usa o popover (camada de cima) para aparecer também por cima de uma janela aberta.
  toast(msg, acao) {
    const t = document.getElementById("toast");
    // Janela modal aberta deixa o resto da página inerte: o aviso vai para dentro dela para o botão funcionar
    const m = document.getElementById("modal"), pai = m?.open ? m : document.body;
    if (t.parentElement !== pai) { try { t.hidePopover?.(); } catch {} pai.append(t); }
    t.textContent = msg;
    t.classList.toggle("com-acao", !!acao);
    if (acao) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = acao.texto;
      b.onclick = () => { t.classList.remove("on"); clearTimeout(t._t); acao.fn(); };
      t.append(b);
    }
    try { if (t.showPopover) { if (t.matches(":popover-open")) t.hidePopover(); t.showPopover(); } } catch {}
    t.classList.add("on");
    clearTimeout(t._t); t._t = setTimeout(() => { t.classList.remove("on"); try { t.hidePopover?.(); } catch {} }, acao ? 7000 : 2600);
  },
  // 1.2 → "1,2 m"; 0.4 → "40 cm"
  metros: (m) => (m < 1 ? Math.round(m * 100) + " cm" : (Math.round(m * 10) / 10).toString().replace(".", ",") + " m"),
  // Lê "1,5", "1.5", "80 cm", "1,2 m" → metros (null se vazio ou inválido)
  lerMetros(txt) {
    const s = String(txt ?? "").trim().toLowerCase().replace(",", ".");
    if (!s) return null;
    const n = parseFloat(s);
    if (!isFinite(n) || n < 0) return null;
    const m = /cm/.test(s) || (!/m/.test(s) && n > 20) ? n / 100 : n; // "80" sem unidade = 80 cm
    return Math.min(50, Math.round(m * 100) / 100);
  },
  // Hemisfério sul: primavera/verão = set–mar
  estacaoDeCrescimento(lat = -23) {
    const m = new Date().getMonth() + 1;
    const quente = m >= 9 || m <= 3;
    return lat < 0 ? quente : !quente;
  },
};
