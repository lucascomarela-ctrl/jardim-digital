// Chamadas de IA. Com servidor configurado → IA real. Sem servidor → modo demo (respostas plausíveis).
// No app publicado, o servidor do Supabase já vem como padrão; em Ajustes dá para trocar ou escrever "demo".
JD.ia = {
  URL_PADRAO: "https://jlsgozzuoakjfiqzatid.supabase.co/functions/v1/ia",
  url() {
    const u = (JD.app?.perfil?.workerUrl || "").trim();
    if (u.toLowerCase() === "demo") return "";
    if (u) return u.replace(/\/+$/, "");
    return location.hostname === "lucascomarela-ctrl.github.io" ? this.URL_PADRAO : "";
  },
  demo() { return !this.url(); },

  // Reduz a foto no aparelho (≤ 1024 px, JPEG 0,8) — corta custo de IA e espaço no IndexedDB
  reduzirImagem(arquivo, max = 1024) {
    return new Promise((ok, erro) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        ok(c.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = erro;
      img.src = URL.createObjectURL(arquivo);
    });
  },

  // Reduz uma foto já guardada (data URL) para mandar à IA mais leve. Se já for pequena, devolve a mesma.
  reduzirDataUrl(dataUrl, max = 800) {
    return new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        if (k >= 1) return ok(dataUrl);
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = () => ok(dataUrl);
      img.src = dataUrl;
    });
  },

  async chamar(rota, corpo) {
    if (this.demo()) return this.respostaDemo(rota, corpo);
    const r = await fetch(`${this.url()}/${rota}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.erro || `Erro ${r.status}`);
    return d;
  },

  // Uma foto ou uma lista (até 5 da mesma planta: inteira e folhas). "imagem" vai junto para servidores antigos.
  // Devolve { candidatos: [{ nomeCientifico, nomesPopulares, confianca, fonte: plantnet | ia | ambos }], revisadoPorIA? }
  identificar: (imgs) => { const l = [].concat(imgs).slice(0, 5); return JD.ia.chamar("identificar", { imagem: l[0], imagens: l }); },
  // fotos = [{ imagem, tipo }] (até 6). "imagem" vai junto para servidores antigos.
  // fotos = [{ imagem, tipo }] (até 12). "anterior" = último diagnóstico, para a IA comparar a evolução.
  // "comentario" = o que a pessoa contou ou perguntou na tela Examinar (opcional); volta em respostaComentario.
  diagnosticar: (fotos, planta, ambiente, anterior, comentario) => JD.ia.chamar("diagnostico", { imagens: fotos, imagem: fotos[0]?.imagem, planta, ambiente, anterior, ...(comentario ? { comentario } : {}) }),
  // Chat por planta. mensagens = [{ papel: "eu" | "ia", texto, imagens: [dataURL] }]; só as fotos da última mensagem vão como imagem.
  // fotosPlanta = até 3 fotos da galeria (reduzidas), para a IA conhecer a planta. Devolve { texto }.
  conversar: (planta, mensagens, fotosPlanta, resumoConversa) => JD.ia.chamar("chat", { planta, mensagens, fotosPlanta, resumoConversa }),
  // Cadastro: vaso, fonte de luz, distância e cômodo provável pelas fotos (até 3). ambientes = [{ id, nome, tipo, ... }]
  estimarCadastro: (imagens, ambientes, rumos) => JD.ia.chamar("estimarCadastro", { imagens, ambientes, rumos }),
  lerAdubo: (imagem) => JD.ia.chamar("adubo", { imagem }),
  analisarAmbiente: (fotos, tipo, anterior, rumos) => JD.ia.chamar("ambiente", { imagens: fotos, imagem: fotos[0]?.imagem, tipo, anterior, rumos }),
  // Planta baixa por foto: cômodos (retângulos em metros), portas e janelas por parede, seta do norte se houver
  lerPlantaCasa: (imagem, existentes) => JD.ia.chamar("plantaCasa", { imagem, existentes }),
  // Vistoria: fotos das paredes de um cômodo (com o rumo da bússola) → medidas, aberturas, móveis e para onde as portas levam
  vistoriar: (imagens, tipo, outros) => JD.ia.chamar("vistoria", { imagens, imagem: imagens[0]?.imagem, tipo, outros }),

  async ficha(nomeCientifico, nomePopular) {
    const id = nomeCientifico.toLowerCase();
    const cache = await JD.db.pegar("cacheFichas", id);
    if (cache) return cache.ficha;
    const ficha = await this.chamar("ficha", { nomeCientifico, nomePopular });
    if (!this.demo()) await JD.db.salvar("cacheFichas", { id, ficha });
    return ficha;
  },

  // ---------- modo demo ----------
  async respostaDemo(rota, corpo) {
    await new Promise((r) => setTimeout(r, 700));
    const sorteio = JD.especies[Math.floor(Math.random() * JD.especies.length)];
    switch (rota) {
      case "identificar": { // dúvida de propósito: mostra os palpites para tocar
        const i = JD.especies.indexOf(sorteio), outros = [JD.especies[(i + 7) % JD.especies.length], JD.especies[(i + 23) % JD.especies.length]];
        return { demo: true, revisadoPorIA: true, candidatos: [sorteio, ...outros].map((e, k) => ({
          nomeCientifico: e.cient, nomesPopulares: [e.nome], confianca: [46, 27, 12][k], fonte: k ? "plantnet" : "ambos" })) };
      }
      case "ficha": { // espécie fora do catálogo: devolve o próprio nome pedido com cuidados genéricos
        const e = JD.busca.porCientifico(corpo.nomeCientifico) || { nome: corpo.nomePopular || corpo.nomeCientifico, cient: corpo.nomeCientifico,
          luz: "luz indireta", rega: 7, adubo: 30, umidade: "média", tMin: 12, toxica: false, forma: JD.adivinharForma(corpo.nomeCientifico) };
        return { demo: true, nomePopular: e.nome, nomeCientifico: e.cient, familia: "—", luz: e.luz, regaIntervaloDias: e.rega,
          regaComo: "Regar quando os 2–3 cm de cima do substrato estiverem secos, até escorrer pelo furo.", umidadeAr: e.umidade,
          temperaturaMinC: e.tMin, temperaturaMaxC: 32, aduboIntervaloDias: e.adubo, aduboTipo: "NPK 10-10-10 diluído ou húmus de minhoca",
          substrato: "Terra vegetal + fibra de coco + perlita", toxicaPets: e.toxica, porteAdulto: "—", crescimento: "médio",
          cuidadosEspeciais: ["Girar o vaso a cada 15 dias", "Limpar as folhas com pano úmido"], problemasComuns: ["Folhas amarelas: excesso de água", "Pontas secas: ar seco"],
          forma: e.forma || "arbusto", corFolhas: "#" + (e.cor || 0x3f9f5a).toString(16).padStart(6, "0"), corFlores: e.corFlor != null ? "#" + e.corFlor.toString(16).padStart(6, "0") : "", alturaTipicaVasoM: 0.6 };
      }
      case "diagnostico":
        return { demo: true, saude: 78, resumo: "Planta em bom estado; o único ponto de atenção são pontas levemente secas.", urgencia: "baixa",
          evolucao: corpo.anterior ? "igual" : "primeiro",
          respostaComentario: corpo.comentario ? "Levei em conta o que você contou. Pelas fotos a planta segue firme; continue observando as folhas nos próximos dias." : "",
          problemas: [{ titulo: "Pontas secas", gravidade: "baixa", sinal: "Pontas de duas folhas levemente secas", base: "foto 1", causa: "Ar seco ou rega irregular",
            certeza: "media", acao: "Regar sempre que os 2 cm de cima do substrato secarem e borrifar as folhas nos dias secos", quando: "esta semana" }],
          riscos: [{ titulo: "Encharcamento", porque: "Se a água acumular no prato, a raiz pode apodrecer", prevencao: "Esvaziar o prato 15 minutos depois de regar" }],
          pontosBons: ["Folha nova se abrindo", "Sem sinais de pragas"],
          localAdequado: true,
          localComentario: (corpo.imagens || []).length && corpo.imagens.every((f) => f.luzNatural && f.luzNatural !== "dia")
            ? "As fotos foram tiradas à noite, com luz artificial, então a luz do local foi estimada pela distância até a janela e pela orientação, não pela foto."
            : corpo.ambiente?.posicaoDaPlanta
            ? `A ${JD.util.metros(corpo.ambiente.posicaoDaPlanta.distanciaM)} da fonte de luz chega cerca de ${corpo.ambiente.posicaoDaPlanta.luzRelativaPct}% da luz que há junto à fonte (${corpo.ambiente.posicaoDaPlanta.nivelEstimadoNaPlanta}).`
            : "Luz indireta adequada para a espécie." };
      case "chat": {
        const ultima = (corpo.mensagens || []).slice(-1)[0] || {}, nFotos = (ultima.imagens || []).length;
        const nome = corpo.planta?.apelido || "sua planta", pergunta = String(ultima.texto || "").toLowerCase();
        let texto = nFotos ? `Recebi ${nFotos} foto(s) da ${nome}. As folhas parecem firmes; se houver manchas marrons nas pontas, costuma ser ar seco ou rega irregular.` : `Sobre a ${nome}: `;
        if (/reg|água|agua/.test(pergunta)) texto += " Regue quando os 2 a 3 cm de cima do substrato estiverem secos, até escorrer pelo furo do vaso.";
        else if (/adub/.test(pergunta)) texto += " Na primavera e no verão, adube a cada 30 dias com NPK 10-10-10 diluído, sempre com o substrato úmido.";
        else if (/amarel|mancha|seca|marrom/.test(pergunta)) texto += " Folha amarela ou com ponta seca geralmente vem de excesso de água ou de ar seco. Confira se o vaso drena bem.";
        else if (!nFotos) texto += "posso ajudar com rega, adubo, luz, pragas ou replantio. Se quiser, mande uma foto de perto da parte que preocupa.";
        // Pedidos simples de alteração, para testar sem servidor
        const alteracoes = [], hoje = JD.util.hoje(), ontem = JD.util.somaDias(hoje, -1), data = /ontem/.test(pergunta) ? ontem : hoje;
        for (const [re, campo] of [[/\breguei\b/, "rega"], [/\badubei\b/, "adubo"], [/\bpodei\b/, "poda"], [/\breplantei\b/, "replantio"]])
          if (re.test(pergunta)) alteracoes.push({ campo, valor: "", data, resumo: `${campo} em ${data}` });
        let m;
        if ((m = /vaso\D{0,20}(\d{1,3})\s*cm/.exec(pergunta))) alteracoes.push({ campo: "vasoDiametroCm", valor: m[1], data: "", resumo: `vaso de ${m[1]} cm` });
        if ((m = /(cer[aâ]mica|barro|pl[aá]stico)/.exec(pergunta))) alteracoes.push({ campo: "vasoMaterial", valor: JD.busca.norm(m[1]), data: "", resumo: `vaso de ${m[1]}` });
        if ((m = /(\d+(?:[.,]\d+)?)\s*(m|cm)\s+(?:d[ae]\s+)?janela/.exec(pergunta))) alteracoes.push({ campo: "fonteLuzDistanciaM", valor: m[1] + " " + m[2], data: "", resumo: `a ${m[1]} ${m[2]} da janela` });
        if ((m = /esp[eé]cie (?:certa |correta )?[eé] ([a-z]+ [a-z-]+)/.exec(pergunta))) alteracoes.push({ campo: "especie", valor: m[1][0].toUpperCase() + m[1].slice(1), data: "", resumo: "espécie" });
        if (alteracoes.length) texto = `Anotei na ${nome}.`;
        return { demo: true, texto: texto + "\n\n(resposta de exemplo do modo demo)", alteracoes, resumoConversa: `Conversa sobre a ${nome}: ${(corpo.mensagens || []).filter((x) => x.papel === "eu").length} pergunta(s); última: ${String(ultima.texto || "").slice(0, 80)}` };
      }
      case "estimarCadastro": { // vaso médio de plástico perto de uma janela à frente da câmera
        const amb = (corpo.ambientes || [])[0];
        return { demo: true, vasoDiametroCm: 22, vasoMaterial: "plastico", drenagem: "sim", fonteLuz: "janela", distanciaM: 1.2,
          fonteNaFoto: (corpo.imagens || []).some((f) => f.tipo === "local") ? "frente" : "nao_aparece", ambienteId: amb ? amb.id : "", resumo: "Estimativa de exemplo (modo demo)." };
      }
      case "adubo":
        return { demo: true, nome: "Adubo exemplo", marca: "—", npk: "10-10-10", tipo: "mineral", doseRecomendada: "1 colher de chá por litro de água",
          frequencia: "a cada 30 dias", indicadoPara: ["folhagens", "flores"], cuidados: ["Aplicar com o substrato úmido"] };
      case "vistoria": { // cômodo plausível: janela na 1ª parede e uma porta para um cômodo que já existe
        const n = (corpo.imagens || []).length || 4, outros = corpo.outros || [];
        const tam = { sala: [4.2, 3.6], quarto: [3.2, 3], cozinha: [2.8, 2.6], banheiro: [2.2, 1.6], escritorio: [2.8, 2.6], varanda: [3.4, 1.5], quintal: [6, 4], outro: [1.2, 3.5] }[corpo.tipo] || [3.2, 3];
        const varanda = outros.find((o) => o.tipo === "varanda"), sala = outros.find((o) => o.tipo === "sala"), destino = corpo.tipo === "varanda" ? sala : outros[0];
        const paredes = Array.from({ length: n }, (_, i) => ({ foto: i + 1, larguraM: i % 2 ? tam[1] : tam[0], aberturas: [], objetos: [] }));
        if (corpo.tipo === "sala" && varanda) paredes[0].aberturas.push({ tipo: "vidro", posicao: 0.5, larguraM: 2, alturaM: 2.1, peitorilM: 0, levaPara: varanda.id });
        else if (corpo.tipo !== "varanda" && corpo.tipo !== "quintal") paredes[0].aberturas.push({ tipo: "janela", posicao: 0.5, larguraM: corpo.tipo === "banheiro" ? 0.6 : 1.2, alturaM: 1.2, peitorilM: corpo.tipo === "banheiro" ? 1.5 : 1, levaPara: "" });
        const iPorta = Math.min(n - 1, 2);
        if (destino && iPorta > 0) paredes[iPorta].aberturas.push({ tipo: corpo.tipo === "varanda" ? "vidro" : "porta", posicao: 0.3, larguraM: corpo.tipo === "varanda" ? 2 : 0.8, alturaM: 2.1, peitorilM: 0, levaPara: destino.id });
        if (corpo.tipo === "sala" && n > 1) paredes[1].objetos.push({ nome: "sofá", posicao: 0.5, larguraM: 2, profundidadeM: 0.9, alturaM: 0.85 });
        if (corpo.tipo === "quarto" && n > 1) paredes[1].objetos.push({ nome: "cama de casal", posicao: 0.5, larguraM: 1.4, profundidadeM: 1.95, alturaM: 0.55 });
        return { demo: true, resumo: `Leitura de exemplo (modo demo) com ${n} parede(s).`, interno: !["varanda", "quintal"].includes(corpo.tipo), luz: "luz indireta",
          larguraM: tam[0], profundidadeM: tam[1], peDireitoM: 2.6, paredes };
      }
      case "plantaCasa": { // apartamento de 2 quartos plausível; nomes dos cômodos que a pessoa já tem, quando batem
        const nome = (tipo, padrao) => (corpo.existentes || []).find((e) => e.tipo === tipo)?.nome || padrao;
        return { demo: true, escalaConfiavel: true, norteGraus: -1, resumo: "Planta de exemplo (modo demo): ligue a IA para ler a sua.",
          comodos: [
            { nome: nome("sala", "Sala"), tipo: "sala", x: 0, z: 0, largura: 4.2, profundidade: 5, aberturas: [{ parede: "frente", tipo: "vidro", posicao: 0.5, larguraM: 2.4 }, { parede: "direita", tipo: "porta", posicao: 0.85, larguraM: 0.8 }] },
            { nome: nome("varanda", "Varanda"), tipo: "varanda", x: 0, z: 5, largura: 4.2, profundidade: 1.5, aberturas: [] },
            { nome: nome("cozinha", "Cozinha"), tipo: "cozinha", x: 0, z: -2.8, largura: 2.6, profundidade: 2.8, aberturas: [{ parede: "fundo", tipo: "janela", posicao: 0.5, larguraM: 1.2 }, { parede: "frente", tipo: "porta", posicao: 0.5, larguraM: 0.8 }] },
            { nome: nome("outro", "Corredor"), tipo: "outro", x: 4.2, z: 0, largura: 1.1, profundidade: 5, aberturas: [{ parede: "direita", tipo: "porta", posicao: 0.25, larguraM: 0.8 }, { parede: "direita", tipo: "porta", posicao: 0.75, larguraM: 0.8 }] },
            { nome: nome("quarto", "Quarto"), tipo: "quarto", x: 5.3, z: 0, largura: 3.2, profundidade: 3.1, aberturas: [{ parede: "fundo", tipo: "janela", posicao: 0.5, larguraM: 1.5 }] },
            { nome: nome("banheiro", "Banheiro"), tipo: "banheiro", x: 5.3, z: 3.1, largura: 2.2, profundidade: 1.9, aberturas: [{ parede: "direita", tipo: "janela", posicao: 0.5, larguraM: 0.6 }] },
          ] };
      }
      case "ambiente":
        return { demo: true, tipo: corpo.tipo || "varanda", interno: corpo.tipo !== "varanda" && corpo.tipo !== "quintal", luz: "luz indireta",
          orientacaoProvavel: "N", larguraM: 3, profundidadeM: 2, janelas: ["parede do fundo"], pontosBonsParaPlantas: ["perto da janela, a 1 m do vidro"],
          riscos: ["sol forte da tarde no verão"], resumo: `Ambiente claro, bom para folhagens de luz indireta (${(corpo.imagens || [1]).length} foto(s) analisadas).`,
          peDireitoM: 2.6, janelasModelo: [{ parede: "fundo", posicao: 0.5, larguraM: 1.5, alturaM: 1.2, peitorilM: 0.9 }],
          objetos: [{ nome: "sofá", parede: "esquerda", posicao: 0.5, larguraM: 1.8, profundidadeM: 0.8, alturaM: 0.8 }] };
    }
  },
};
