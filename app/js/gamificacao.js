// Gamificação: XP, níveis, sequência de dias e conquistas
JD.game = {
  XP: { rega: 10, adubo: 20, poda: 15, replantio: 40, foto: 15, diagnostico: 15, planta: 25, ambiente: 20 },
  NIVEIS: ["Semente", "Broto", "Muda", "Folhagem", "Florada", "Jardineiro", "Paisagista", "Botânico", "Mestre Jardineiro"],
  CONQUISTAS: [
    { id: "primeira", nome: "Primeira muda", desc: "Cadastrou a 1ª planta", ok: (s) => s.plantas >= 1 },
    { id: "colecao", nome: "Colecionador", desc: "10 plantas no jardim", ok: (s) => s.plantas >= 10 },
    { id: "regador", nome: "Regador fiel", desc: "50 regas registradas", ok: (s) => s.rega >= 50 },
    { id: "seq7", nome: "Semana verde", desc: "7 dias de sequência", ok: (s) => s.melhorSeq >= 7 },
    { id: "seq30", nome: "Mês impecável", desc: "30 dias de sequência", ok: (s) => s.melhorSeq >= 30 },
    { id: "nutri", nome: "Nutricionista", desc: "10 adubações", ok: (s) => s.adubo >= 10 },
    { id: "medico", nome: "Doutor das plantas", desc: "5 diagnósticos", ok: (s) => s.diagnostico >= 5 },
    { id: "arquiteto", nome: "Arquiteto", desc: "3 ambientes mapeados", ok: (s) => s.ambientes >= 3 },
    { id: "replantio", nome: "Mãos na terra", desc: "1º replantio", ok: (s) => s.replantio >= 1 },
  ],

  nivel(xp) {
    // Cada nível pede 30% mais XP que o anterior, começando em 100
    let n = 0, falta = 100, base = 0;
    while (xp >= base + falta && n < this.NIVEIS.length - 1) { base += falta; falta = Math.round(falta * 1.3); n++; }
    return { n, nome: this.NIVEIS[n], noNivel: xp - base, precisa: falta, pct: Math.min(100, ((xp - base) / falta) * 100) };
  },

  async ganhar(tipo, perfil, silencioso = false) {
    const pontos = this.XP[tipo] || 5;
    const antes = this.nivel(perfil.xp || 0).n;
    perfil.xp = (perfil.xp || 0) + pontos;
    perfil.contagem = perfil.contagem || {};
    perfil.contagem[tipo] = (perfil.contagem[tipo] || 0) + 1;
    const depois = this.nivel(perfil.xp);
    await JD.db.gravar("perfil", perfil);
    if (!silencioso) JD.util.toast(depois.n > antes ? `🎉 Subiu para ${depois.nome}!` : `+${pontos} XP`);
    return { pontos, subiu: depois.n > antes ? depois.nome : null };
  },

  // Sequência: dias seguidos sem nenhuma tarefa atrasada no fim do dia
  async atualizarSequencia(perfil, atrasadas) {
    const hoje = JD.util.hoje();
    if (perfil.seqData === hoje) return;
    const ontem = JD.util.somaDias(hoje, -1);
    if (atrasadas === 0) {
      perfil.sequencia = perfil.seqData === ontem ? (perfil.sequencia || 0) + 1 : 1;
      perfil.seqData = hoje;
      perfil.melhorSeq = Math.max(perfil.melhorSeq || 0, perfil.sequencia);
      await JD.db.gravar("perfil", perfil);
    }
  },

  estatisticas(perfil, plantas, ambientes) {
    const c = perfil.contagem || {};
    return { plantas: plantas.length, ambientes: ambientes.length, rega: c.rega || 0, adubo: c.adubo || 0,
      diagnostico: c.diagnostico || 0, replantio: c.replantio || 0, melhorSeq: perfil.melhorSeq || 0 };
  },
};
