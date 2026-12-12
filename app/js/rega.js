// Motor de rega e adubação: intervalo da espécie × clima × vaso × ambiente × estação
JD.rega = {
  ET0_REF: 4, // mm/dia considerado "clima ameno"

  calcular(planta, especie, ambiente, clima, eventos) {
    const u = JD.util, motivos = [];
    let f = 1;
    const externo = ambiente && ambiente.interno === false;

    // Clima: só pesa inteiro em área externa; dentro de casa pesa pela metade
    const razao = Math.min(2, Math.max(0.5, clima.et0 / this.ET0_REF));
    const peso = externo ? 1 : 0.5;
    const fClima = 1 / (1 + (razao - 1) * peso);
    if (Math.abs(fClima - 1) > 0.08) motivos.push(fClima < 1 ? "dias quentes/secos" : "dias amenos");
    f *= fClima;
    if (clima.tMax >= 32) { f *= externo ? 0.8 : 0.9; motivos.push(`máxima de ${Math.round(clima.tMax)}°C`); }
    if (clima.umidade < 40) { f *= 0.9; motivos.push("ar seco"); }

    // Vaso
    const v = planta.vaso || {};
    if (v.material === "barro") { f *= 0.85; motivos.push("vaso de barro"); }
    if (v.diametroCm && v.diametroCm < 15) { f *= 0.8; motivos.push("vaso pequeno"); }
    if (v.diametroCm && v.diametroCm > 40) { f *= 1.15; }

    // Ambiente e luz que chega à planta (distância até a janela, se informada; senão a luz do ambiente)
    const naPlanta = JD.sol.naPlanta(planta, ambiente, JD.app?.perfil?.local);
    const luzLocal = naPlanta ? naPlanta.nivel : ambiente?.luz;
    if (ambiente?.interno) f *= 1.15;
    if (luzLocal === "sol pleno") { f *= 0.85; if (especie.luz !== "sol pleno") motivos.push("sol direto"); }
    if (luzLocal === "sombra") f *= 1.2;
    if (naPlanta && luzLocal !== ambiente?.luz) motivos.push(`a ${JD.util.metros(naPlanta.distanciaM)} ${naPlanta.fonte.de}`);

    // Aprendido com a pessoa: "ainda úmida" alonga, regar antes da hora encurta (planta.ajusteRega, 0,5 a 2)
    const ajuste = Math.min(2, Math.max(0.5, planta.ajusteRega || 1));
    if (ajuste > 1.05) motivos.push("pelo que você notou, a terra demora a secar");
    if (ajuste < 0.95) motivos.push("pelo que você notou, ela seca antes");
    const intervalo = Math.max(1, Math.round(especie.rega * f * ajuste));
    // Sem rega registrada: fica pendente (para hoje), nada é dado como feito na data do cadastro
    const ultimaRega = this.ultimo(eventos, planta.id, "rega");
    const regaPendente = !ultimaRega;
    let proxima = regaPendente ? u.hoje() : u.somaDias(ultimaRega, intervalo);
    // "Ainda úmida": adiamento registrado depois da última rega empurra a próxima
    const adiada = eventos.filter((x) => x.plantaId === planta.id && x.tipo === "adiada" && (!ultimaRega || x.data >= ultimaRega)).sort((a, b) => (a.data < b.data ? 1 : -1))[0];
    if (adiada && !regaPendente) { const ate = u.somaDias(adiada.data, adiada.dias || 2); if (ate > proxima) { proxima = ate; motivos.unshift("terra estava úmida"); } }

    // Chuva adia a rega de planta exposta
    let adiadaPorChuva = false;
    if (externo && ambiente.coberto !== true && clima.chuva3d >= 5 && u.difDias(proxima, u.hoje()) <= 1 && !regaPendente) {
      proxima = u.somaDias(u.hoje(), 2); adiadaPorChuva = true;
      motivos.push(`chuva prevista (${Math.round(clima.chuva3d)} mm)`);
    }

    // Adubo
    const crescendo = u.estacaoDeCrescimento(JD.app?.perfil?.local?.lat);
    const intAdubo = Math.round(especie.adubo * (crescendo ? 1 : 2));
    const ultimoAdubo = this.ultimo(eventos, planta.id, "adubo");
    const aduboPendente = !ultimoAdubo;
    const proximoAdubo = aduboPendente ? u.hoje() : u.somaDias(ultimoAdubo, intAdubo);
    const ultimaPoda = this.ultimo(eventos, planta.id, "poda") || null;

    // Alertas
    const alertas = [];
    if (v.drenagem === false) alertas.push("vaso sem furo: risco de encharcar");
    if (clima.tMin < (especie.tMin ?? 10) && (externo || ambiente?.luz === "sol pleno")) alertas.push(`frio abaixo de ${especie.tMin}°C previsto`);
    if (luzLocal && this.luzRuim(especie.luz, luzLocal)) alertas.push(naPlanta
      ? `luz onde ela está (${luzLocal}, a ${JD.util.metros(naPlanta.distanciaM)} ${naPlanta.fonte.de}) diferente do ideal (${especie.luz})`
      : `luz do local (${luzLocal}) diferente do ideal (${especie.luz})`);

    return { luz: naPlanta, intervalo, ultimaRega, regaPendente, proxima, adiadaPorChuva, motivos, intAdubo, ultimoAdubo, aduboPendente, proximoAdubo, ultimaPoda, crescendo, alertas };
  },

  ultimo(eventos, plantaId, tipo) {
    const e = eventos.filter((x) => x.plantaId === plantaId && x.tipo === tipo).sort((a, b) => (a.data < b.data ? 1 : -1))[0];
    return e && e.data;
  },

  luzRuim(ideal, local) {
    const ordem = ["sombra", "meia-sombra", "luz indireta", "sol pleno"];
    return Math.abs(ordem.indexOf(ideal) - ordem.indexOf(local)) >= 2;
  },

  // Agenda do dia: tudo vencido ou para hoje
  agenda(plantas, ambientes, eventos, clima) {
    const hoje = JD.util.hoje(), itens = [];
    for (const p of plantas) {
      const esp = JD.app.especieDa(p);
      const amb = ambientes.find((a) => a.id === p.ambienteId);
      const c = this.calcular(p, esp, amb, clima, eventos);
      p._calc = c;
      if (c.proxima <= hoje) itens.push({ tipo: "rega", planta: p, data: c.proxima, calc: c });
      if (c.proximoAdubo <= hoje) itens.push({ tipo: "adubo", planta: p, data: c.proximoAdubo, calc: c });
    }
    return itens.sort((a, b) => (a.data > b.data ? 1 : -1));
  },
};
