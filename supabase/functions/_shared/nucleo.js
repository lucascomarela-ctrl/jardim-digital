// Jardim Digital — núcleo do servidor de IA (usado pelo Supabase e pela Cloudflare)
// Guarda as chaves e expõe 5 rotas JSON para o app:
//   POST /identificar  { imagem, imagens? }             → candidatos de espécie (Pl@ntNet grátis; com dúvida, a IA confere as fotos)
//   POST /ficha        { nomeCientifico, imagem? }      → ficha técnica (Claude Haiku 5.5)
//   POST /diagnostico  { imagens | imagem, planta, ambiente, anterior?, comentario? } → saúde + local adequado (até 12 fotos)
//   POST /adubo        { imagem }                       → leitura do rótulo do adubo
//   POST /ambiente     { imagens | imagem, tipo, anterior } → luz, orientação, dimensões, janelas e móveis (modelo 3D)
//   POST /plantaCasa   { imagem, existentes } → cômodos da planta baixa (retângulos em metros), portas, janelas e norte
//   POST /vistoria     { imagens [{ imagem, rumo }], tipo, outros } → uma leitura por parede: medidas, aberturas, móveis e para onde cada porta leva
//   POST /estimarCadastro { imagens, ambientes, rumos? } → vaso, fonte de luz e distância, cômodo provável (pré-preenche o cadastro)
//   POST /chat         { planta, mensagens, fotosPlanta? } → { texto } (conversa sobre uma planta, com fotos)
//   POST /refeicao     { imagens (até 3), nota?, tipo?, objetivo?, meta?, consumido? } → alimentos com porção e macros (app Treino, página Dieta)
// "imagem" = data URL JPEG já reduzida no aparelho (≤ 1024 px). "imagens" = [{ imagem, tipo }], até 12 no diagnóstico e 6 no ambiente.

// O SDK da Anthropic é injetado por quem usa o núcleo (npm: no Supabase, pacote na Cloudflare).
let Anthropic;

const MODELO = "claude-haiku-5-5"; // o mais barato com visão — ver docs/IA-E-CUSTOS.md

// Só o app publicado (e o teste em localhost) pode chamar o Worker, para outro site não gastar
// a cota de IA. A lista pode ser trocada pela variável ORIGENS_PERMITIDAS (separada por vírgula).
const ORIGENS_PADRAO = ["https://lucascomarela-ctrl.github.io"];
const ehLocalhost = (o) => /^http:\/\/localhost(:\d+)?$/.test(o);

function origemPermitida(request, env) {
  const origem = request.headers.get("Origin") || "";
  const lista = env.ORIGENS_PERMITIDAS
    ? env.ORIGENS_PERMITIDAS.split(",").map((s) => s.trim())
    : ORIGENS_PADRAO;
  return lista.includes(origem) || ehLocalhost(origem) ? origem : "";
}

const cabecalhosCors = (origem) =>
  origem
    ? {
        "Access-Control-Allow-Origin": origem,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        Vary: "Origin",
      }
    : {};

const json = (dado, status = 200, cors = {}) =>
  new Response(JSON.stringify(dado), { status, headers: { "Content-Type": "application/json", ...cors } });

function separarDataUrl(dataUrl) {
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(dataUrl || "");
  if (!m) throw new Error("imagem inválida (esperado data URL base64)");
  return { mediaType: m[1], base64: m[2] };
}

// ---------- Esquemas de saída (structured outputs) ----------
const S = (props) => ({ type: "object", properties: props, required: Object.keys(props), additionalProperties: false });
const str = { type: "string" };
const num = { type: "number" };
const lista = { type: "array", items: str };
const FORMAS = ["folhas-largas", "folhas-espada", "pendente", "roseta", "arbusto", "arvore", "capim", "cacto", "florifera", "palmeira", "samambaia"];
const PAREDE = { type: "string", enum: ["fundo", "esquerda", "direita", "frente"] };
const POSICAO = { type: "number", description: "0 a 1 ao longo da parede: no fundo e na frente, da esquerda para a direita; nas laterais, da frente (perto da câmera) para o fundo" };
const POSICAO_FOTO = { type: "number", description: "0 a 1 ao longo da parede, da esquerda para a direita como aparece na foto" };

const ESQUEMAS = {
  ficha: S({
    nomePopular: str, nomeCientifico: str, familia: str,
    luz: { type: "string", enum: ["sombra", "meia-sombra", "luz indireta", "sol pleno"] },
    regaIntervaloDias: num, regaComo: str, umidadeAr: str,
    temperaturaMinC: num, temperaturaMaxC: num,
    aduboIntervaloDias: num, aduboTipo: str, substrato: str,
    toxicaPets: { type: "boolean" }, porteAdulto: str, crescimento: str,
    cuidadosEspeciais: lista, problemasComuns: lista,
    forma: { type: "string", enum: FORMAS, description: "formato visual da planta adulta em vaso" },
    corFolhas: { type: "string", description: "cor típica das folhas em hexadecimal, ex. #2f8f4e" },
    corFlores: { type: "string", description: "cor típica das flores em hexadecimal, ou vazio se não floresce em casa" },
    alturaTipicaVasoM: num,
  }),
  // Diagnóstico organizado: veredito, problemas atuais (cada um liga sinal → causa → ação), riscos sem sinal e o que está bem
  diagnostico: S({
    saude: { type: "number", description: "0 a 100, coerente com a gravidade dos problemas" },
    resumo: { type: "string", description: "veredito em 1 ou 2 frases: estado geral e o problema principal (ou que está tudo bem)" },
    urgencia: { type: "string", enum: ["nenhuma", "baixa", "media", "alta"] },
    evolucao: { type: "string", enum: ["primeiro", "melhorou", "igual", "piorou"], description: "comparado ao diagnóstico anterior; 'primeiro' se não houver" },
    respostaComentario: { type: "string", description: "resposta direta, em 1 a 3 frases, ao comentário da pessoa; vazio se ela não comentou" },
    problemas: {
      type: "array",
      description: "só problemas ATUAIS, com sinal visto nas fotos, dado medido ou relatado pela pessoa; do mais grave para o menos grave; vazio se não houver",
      items: S({
        titulo: { type: "string", description: "nome curto do problema, ex. 'Luz insuficiente'" },
        gravidade: { type: "string", enum: ["alta", "media", "baixa"] },
        sinal: { type: "string", description: "o que foi observado de fato" },
        base: { type: "string", description: "onde se viu: 'foto 2', 'fotos 1 e 3', o dado medido usado ou 'seu relato'" },
        causa: { type: "string", description: "causa provável desse sinal" },
        certeza: { type: "string", enum: ["alta", "media", "baixa"] },
        acao: { type: "string", description: "uma ação concreta que resolve a causa" },
        quando: { type: "string", enum: ["hoje", "esta semana", "acompanhar"] },
      }),
    },
    riscos: {
      type: "array",
      description: "riscos possíveis SEM sinal atual (ex. substrato que pode reter água); não repetir o que já está em problemas",
      items: S({ titulo: str, porque: str, prevencao: str }),
    },
    pontosBons: { type: "array", items: str, description: "o que está bem (folha nova, sem pragas...), frases curtas" },
    localAdequado: { type: "boolean" },
    localComentario: { type: "string", description: "uma frase sobre o local, citando os dados medidos se houver" },
  }),
  adubo: S({
    nome: str, marca: str, npk: str,
    tipo: { type: "string", enum: ["mineral", "organico", "organomineral", "foliar", "desconhecido"] },
    doseRecomendada: str, frequencia: str, indicadoPara: lista, cuidados: lista,
  }),
  // Cadastro de planta: o que dá para deduzir das fotos para pré-preencher vaso, luz e ambiente
  estimarCadastro: S({
    vasoDiametroCm: { type: "number", description: "diâmetro da boca do vaso em cm; 0 se não dá para ver o vaso" },
    vasoMaterial: { type: "string", enum: ["plastico", "barro", "ceramica", "canteiro", "desconhecido"], description: "barro = terracota sem esmalte; ceramica = esmaltada; canteiro = plantada no chão ou jardineira de alvenaria" },
    drenagem: { type: "string", enum: ["sim", "nao", "desconhecido"], description: "sim se há prato embaixo, furo visível ou vaso de barro comum; nao se é cachepô fechado sem furo" },
    fonteLuz: { type: "string", enum: ["janela", "porta", "varanda", "artificial", "nenhuma_visivel"], description: "fonte de luz natural mais próxima da planta (porta = porta de vidro ou sacada); artificial só se não houver luz natural perto" },
    distanciaM: { type: "number", description: "distância aproximada da planta até essa fonte, em metros; -1 se não dá para estimar" },
    fonteNaFoto: { type: "string", enum: ["frente", "esquerda", "direita", "atras", "nao_aparece"], description: "onde fica a fonte de luz em relação a quem tirou a foto do local (frente = para onde a câmera aponta)" },
    ambienteId: { type: "string", description: "id do cômodo da lista que combina com o que aparece nas fotos; vazio se nenhum combina ou não dá para saber" },
    resumo: { type: "string", description: "uma frase curta e natural, em português correto, dizendo o que foi visto (ex.: \"o vaso aparece só em parte, então não dá para medir\")" },
  }),
  ambiente: S({
    tipo: str, interno: { type: "boolean" },
    luz: { type: "string", enum: ["sombra", "meia-sombra", "luz indireta", "sol pleno"] },
    orientacaoProvavel: { type: "string", enum: ["N", "S", "L", "O", "indefinida"] },
    larguraM: num, profundidadeM: num,
    janelas: lista, pontosBonsParaPlantas: lista, riscos: lista, resumo: str,
    peDireitoM: num,
    janelasModelo: { type: "array", items: S({ parede: PAREDE, posicao: POSICAO, larguraM: num, alturaM: num, peitorilM: num }) },
    objetos: { type: "array", items: S({ nome: str, parede: { type: "string", enum: ["fundo", "esquerda", "direita", "frente", "centro"] }, posicao: POSICAO, larguraM: num, profundidadeM: num, alturaM: num }) },
  }),
  plantaCasa: S({
    resumo: str,
    escalaConfiavel: { type: "boolean", description: "true se havia cotas ou escala legíveis; false se as medidas foram estimadas" },
    norteGraus: { type: "number", description: "ângulo da seta do norte desenhada, em graus no sentido horário a partir do topo da imagem; -1 se não houver seta" },
    comodos: { type: "array", items: S({
      nome: str,
      tipo: { type: "string", enum: ["sala", "quarto", "cozinha", "banheiro", "escritorio", "varanda", "quintal", "outro"] },
      x: { type: "number", description: "metros, canto superior esquerdo do cômodo, a partir da esquerda do desenho" },
      z: { type: "number", description: "metros, canto superior esquerdo do cômodo, a partir do topo do desenho" },
      largura: { type: "number", description: "metros, medida horizontal no desenho" },
      profundidade: { type: "number", description: "metros, medida vertical no desenho" },
      aberturas: { type: "array", items: S({
        parede: { type: "string", enum: ["fundo", "frente", "esquerda", "direita"], description: "fundo = lado de cima do retângulo no desenho, frente = lado de baixo" },
        tipo: { type: "string", enum: ["janela", "porta", "vidro"], description: "vidro = porta de vidro de correr ou sacada" },
        posicao: { type: "number", description: "0 a 1 do centro da abertura ao longo da parede: em cima e embaixo da esquerda para a direita; nas laterais de baixo para cima" },
        larguraM: num,
      }) },
    }) },
  }),
  vistoria: S({
    resumo: str, interno: { type: "boolean" },
    luz: { type: "string", enum: ["sombra", "meia-sombra", "luz indireta", "sol pleno"] },
    larguraM: num, profundidadeM: num, peDireitoM: num,
    paredes: { type: "array", items: S({
      foto: { type: "number", description: "número da foto (1, 2, 3...) que mostra esta parede" },
      larguraM: { type: "number", description: "comprimento da parede de canto a canto, em metros" },
      aberturas: { type: "array", items: S({
        tipo: { type: "string", enum: ["janela", "porta", "vidro", "passagem"], description: "vidro = porta de vidro de correr ou sacada; passagem = vão sem porta" },
        posicao: { type: "number", description: "0 a 1: centro da abertura ao longo da parede, da esquerda para a direita como aparece na foto" },
        larguraM: num, alturaM: num, peitorilM: { type: "number", description: "altura do chão até a base da janela; 0 para portas" },
        levaPara: { type: "string", description: "id do cômodo para onde a porta ou passagem leva (da lista), \"externo\" se dá para fora, ou vazio para janela ou se não souber" },
      }) },
      objetos: { type: "array", items: S({ nome: str, posicao: POSICAO_FOTO, larguraM: num, profundidadeM: num, alturaM: num }) },
    }) },
  }),
  // App Treino (página Dieta): alimentos de uma refeição com porção estimada e macronutrientes
  refeicao: S({
    itens: { type: "array", items: S({
      nome: { type: "string", description: "alimento em português do Brasil, com o preparo (ex.: \"arroz branco cozido\", \"peito de frango grelhado\")" },
      porcaoG: { type: "number", description: "peso estimado da porção em gramas; para bebidas, o volume em ml" },
      medida: { type: "string", description: "medida caseira equivalente (ex.: \"4 colheres de sopa\", \"1 filé médio\")" },
      kcal: num, proteinaG: num, carboidratoG: num, gorduraG: num, fibraG: num,
      alcoolG: { type: "number", description: "gramas de álcool etílico (bebida alcoólica: ml × teor × 0,789); 0 para o resto" },
      confianca: { type: "string", enum: ["alta", "media", "baixa"], description: "quanto dá para ter certeza do alimento e da porção pela foto" },
    }) },
    descricao: { type: "string", description: "nome curto da refeição (ex.: \"Arroz, feijão, frango e salada\")" },
    observacao: { type: "string", description: "uma ou duas frases curtas sobre a refeição frente ao objetivo e à meta do dia, em tom de parceiro de treino, sem sermão" },
    duvidas: { type: "string", description: "o que não deu para ver e pode mudar a conta (óleo, molho, açúcar, o que está escondido); vazio se nada" },
  }),
};

// Comentário livre da tela Examinar (limite igual ao MAX_COMENTARIO do app)
const comentarioDe = (b) => String(b.comentario || "").trim().slice(0, 1000);

const PROMPTS = {
  refeicao: (b) =>
    `Você é nutricionista esportivo no Brasil. Identifique cada alimento desta refeição` + (b.tipo ? ` (${String(b.tipo).slice(0, 30)})` : "") + ` e estime a porção em gramas. ` +
    `As fotos (até 3) são da MESMA refeição, de ângulos diferentes: não conte o mesmo alimento duas vezes. ` +
    `Estime o peso pelo tamanho do prato (prato raso comum tem 26 cm), dos talheres, copos e mãos. ` +
    `Calcule kcal, proteína, carboidrato, gordura e fibra de cada item pela Tabela TACO (ou USDA quando não houver na TACO), já considerando o preparo ` +
    `e o óleo ou manteiga provável do preparo (fritura, refogado). Não invente alimento que não aparece.\n` +
    (b.nota ? `O que a pessoa escreveu sobre a refeição (vale mais que a foto para quantidades e ingredientes): ${String(b.nota).slice(0, 600)}\n` : "") +
    (b.objetivo ? `Objetivo atual: ${String(b.objetivo).slice(0, 80)}.\n` : "") +
    (b.meta ? `Meta do dia: ${JSON.stringify(b.meta).slice(0, 300)}.\n` : "") +
    (b.consumido ? `Já consumido hoje antes desta refeição: ${JSON.stringify(b.consumido).slice(0, 300)}.\n` : "") +
    `Bebida alcoólica: leia marca e teor no rótulo (ex.: 4,3%) e informe alcoolG; latão = 473 ml, lata = 350 ml, long neck = 330 ml, taça de vinho = 150 ml. ` +
    `Números coerentes: kcal ≈ 4 × proteína + 4 × carboidrato + 9 × gordura + 7 × álcool. Sem foto, use só o texto. Português do Brasil correto, frases curtas, sem travessões.`,
  vistoria: (b) =>
    `Estas fotos foram tiradas do meio de um cômodo (${b.tipo || "cômodo"}), uma por parede, girando para a direita (sentido horário visto de cima). ` +
    `Para cada foto descreva a parede que ela mostra: comprimento de canto a canto, janelas, portas, portas de vidro e vãos, com a posição ao longo da parede como aparece na foto, ` +
    `e os móveis grandes encostados nela. Use referências de tamanho: porta comum 0,80 x 2,10 m, tomada a 0,30 m, bancada 0,90 m de altura, pé-direito perto de 2,60 m, ` +
    `piso cerâmico 60 x 60 cm, tábuas e rodapés. Paredes opostas do mesmo cômodo devem ter o mesmo comprimento. Uma parede que aparece em duas fotos entra uma vez só. ` +
    `Para cada porta ou passagem, diga para qual cômodo ela leva, escolhendo pelo que aparece através dela (ex.: azulejo = banheiro, cama = quarto, bancada e fogão = cozinha, céu ou guarda-corpo = varanda).` +
    `\nCômodos da casa (use o id em levaPara): ${JSON.stringify((b.outros || []).slice(0, 20))}` +
    `\nDireção da câmera em cada foto, pela bússola (graus a partir do norte; null = sem bússola): ${JSON.stringify((b.imagens || []).map((f, i) => ({ foto: i + 1, rumo: f.rumo ?? null })))}` +
    `\nPortuguês do Brasil.`,
  plantaCasa: (b) =>
    `Esta imagem é a planta baixa de uma casa ou apartamento (desenho de arquiteto, folheto de lançamento ou rascunho à mão). ` +
    `Leia cada cômodo como um retângulo alinhado ao desenho, com coordenadas em metros: origem no canto superior esquerdo da planta, x para a direita, z para baixo. ` +
    `Os cômodos vizinhos devem encostar (a mesma coordenada na parede comum), sem sobrepor e sem vãos que não existam. ` +
    `Use as cotas escritas (ex.: 3,20 x 4,10) ou a escala; sem cotas, estime pelo tamanho das portas (0,80 m) e marque escalaConfiavel = false. ` +
    `Cômodo em L ou irregular: use o retângulo principal. Inclua varanda, área de serviço e corredor (tipo "outro" para corredor, hall e área de serviço). ` +
    `Aberturas: janelas, portas e portas de vidro/sacada. Uma porta entre dois cômodos aparece só uma vez, em um deles. ` +
    `Se houver uma seta do norte, informe o ângulo; senão -1.` +
    (Array.isArray(b.existentes) && b.existentes.length ? `\nCômodos que a pessoa já cadastrou (use estes nomes quando forem o mesmo cômodo): ${JSON.stringify(b.existentes).slice(0, 800)}` : "") +
    `\nPortuguês do Brasil.`,
  ficha: (b) =>
    `Você é agrônomo especialista em plantas ornamentais e de vaso no Brasil. Monte a ficha técnica da espécie "${b.nomeCientifico}"` +
    (b.nomePopular ? ` (conhecida como ${b.nomePopular})` : "") +
    ` para cultivo doméstico. Intervalos em dias para clima ameno; textos curtos, em português do Brasil. ` +
    `Em "forma", escolha o formato visual que mais lembra a planta em vaso (usado para desenhar a miniatura 3D).`,
  estimarCadastro: (b) =>
    `A pessoa está cadastrando uma planta de vaso e mandou estas fotos (planta inteira e, se houver, o local onde ela fica). ` +
    `Estime pelo que aparece: o vaso (diâmetro da boca em cm, comparando com folhas, piso, rodapé, tomadas e móveis; material; se drena), ` +
    `a fonte de luz natural mais próxima da planta, a distância aproximada até ela e onde ela fica em relação à câmera na foto do local. ` +
    `Escolha o cômodo da lista abaixo que combina com o que se vê (piso, móveis, janelas, tipo de cômodo); deixe vazio se não tiver segurança.\n` +
    `Cômodos já cadastrados: ${JSON.stringify((b.ambientes || []).slice(0, 20)).slice(0, 3000)}\n` +
    (b.rumos ? `Direção da câmera em cada foto (graus a partir do norte verdadeiro): ${JSON.stringify(b.rumos).slice(0, 300)}\n` : "") +
    `Se uma foto foi tirada à noite, a claridade dela vem de lâmpada: não confunda com luz natural. Não invente: use "desconhecido", 0, -1 ou vazio quando não der para ver. Português do Brasil correto e natural, revise a frase do resumo antes de responder, sem travessões.`,
  diagnostico: (b) =>
    `Você é agrônomo. Avalie a saúde desta planta pelas fotos (podem ser várias: planta inteira, folhas de perto, local e iluminação). ` +
    `Use os detalhes das folhas para sinais de praga, doença ou falta de nutriente, e as fotos do local para julgar luz e exposição.\n` +
    `Cada foto pode vir com o horário e a luz natural daquela hora. Foto tirada à noite ou no crepúsculo está com luz artificial ou flash: ` +
    `não conclua que o local tem pouca luz por ela, nem julgue a cor das folhas pelo tom da lâmpada. Nesse caso avalie a luz pela posição da planta ` +
    `(ambiente.posicaoDaPlanta: distância até a janela ou fonte, nível estimado; orientação; solDiretoEstimado) e, se todas as fotos do local forem noturnas, ` +
    `diga em localComentario que a luz foi estimada por esses dados e não pela foto.\n` +
    `Planta: ${JSON.stringify(b.planta || {})}\nAmbiente onde está: ${JSON.stringify(b.ambiente || {})}\n` +
    (b.anterior ? `Diagnóstico anterior desta mesma planta (compare e diga no resumo se melhorou, piorou ou ficou igual): ${JSON.stringify(b.anterior).slice(0, 2000)}\n` : "") +
    (comentarioDe(b) ? `Comentário da pessoa que cuida da planta: ${JSON.stringify(comentarioDe(b))}\n` +
      `Use o comentário como informação de quem acompanha a planta (desde quando, rega, adubo, mudanças, o que não aparece na foto) para achar a causa e ajustar as ações. ` +
      `Se ele contradiz o que se vê nas fotos ou os dados medidos, diga isso com clareza em vez de só concordar. ` +
      `Em "respostaComentario", responda direto ao que a pessoa contou ou perguntou, dizendo o que muda no diagnóstico.\n`
      : `A pessoa não deixou comentário: "respostaComentario" fica vazio.\n`) +
    `Diga se o local é adequado para a espécie (luz, vento, sol direto).\n` +
    `Regras de organização e lógica:\n` +
    `- Cada item de "problemas" precisa de um sinal real, visto numa foto (diga qual, pela numeração "Foto N") de um dado medido (distância, luz relativa, horas de sol) ou do relato da pessoa (em "base", escreva "seu relato"). ` +
    `Sem sinal, não é problema: vai para "riscos", com o porquê e como prevenir. Nunca liste como causa algo que não explica um sinal observado.\n` +
    `- Um problema por causa. Junte sinais da mesma causa no mesmo item. Ordene do mais grave para o menos grave.\n` +
    `- Cada problema tem uma ação concreta e específica (quanto, onde, como), ligada à causa, e quando fazer: "hoje" se a planta corre risco, "esta semana" se precisa de ajuste, "acompanhar" se é só observar.\n` +
    `- Não repita o mesmo assunto em problemas, riscos e pontos bons. Conselho genérico de cuidado (regar só com substrato seco etc.) só entra se ligado a um sinal ou risco.\n` +
    `- "pontosBons" lista o que está saudável. "saude" e "urgencia" devem bater com a gravidade dos problemas (sem problemas: saude alta, urgencia nenhuma).\n` +
    `Textos curtos, em português do Brasil, sem travessões.`,
  adubo: () =>
    `Leia o rótulo/embalagem deste fertilizante. Extraia nome, marca, NPK (formato N-P-K), tipo, dose e frequência recomendadas. ` +
    `Se não estiver legível, use "desconhecido". Português do Brasil.`,
  ambiente: (b) =>
    `Estas são fotos de um ambiente (${b.tipo || "cômodo/varanda"}) onde a pessoa cultiva plantas. Junte todas as fotos numa única leitura do espaço. ` +
    `Estime a luminosidade, se é interno, a orientação provável pela luz, largura e profundidade aproximadas em metros, o pé-direito, onde estão as janelas, ` +
    `os melhores pontos para plantas e riscos (ar-condicionado, corrente de ar, sol forte da tarde).\n` +
    `Para o modelo 3D: a "parede do fundo" é a que aparece de frente na primeira foto (visão geral); "esquerda" e "direita" são as laterais vistas dessa foto; ` +
    `"frente" é a parede atrás de quem fotografa. Em janelasModelo liste cada janela ou porta de vidro com largura, altura e altura do peitoril; ` +
    `em objetos liste os móveis grandes (sofá, mesa, bancada, estante) com medidas aproximadas.` +
    (b.anterior ? `\nAnálise anterior deste mesmo ambiente (refine com as fotos novas, sem perder o que já estava certo): ${JSON.stringify(b.anterior)}` : "") +
    (b.rumos ? `\nDireção da câmera medida pela bússola em cada foto (graus a partir do norte verdadeiro): ${JSON.stringify(b.rumos)}` : "") +
    `\nPortuguês do Brasil.`,
};

const ROTULO_FOTO = { inteira: "planta inteira", folhas: "folhas de perto", local: "local e iluminação (panorâmica)", geral: "visão geral", janela: "janela / entrada de luz", parede: "outra parede ou canto", piso: "piso e plantas", outra: "outra" };
const LUZ_FOTO = { dia: "com luz do dia", "crepúsculo": "no crepúsculo (pouca luz natural, provável luz artificial)", noite: "à noite (luz artificial ou flash)" };
const MAX_IMAGENS = { refeicao: 3, estimarCadastro: 3, diagnostico: 12, ambiente: 6, plantaCasa: 1, vistoria: 4 };

async function perguntarClaude(env, tipo, corpo) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const conteudo = [];
  const imagens = Array.isArray(corpo.imagens) && corpo.imagens.length
    ? corpo.imagens.slice(0, MAX_IMAGENS[tipo] || 6)
    : corpo.imagem ? [{ imagem: corpo.imagem }] : [];
  imagens.forEach((f, i) => {
    const { mediaType, base64 } = separarDataUrl(f.imagem);
    // Horário e luz natural da foto (o app calcula pela posição do sol): à noite a foto está com luz artificial
    const quando = f.hora ? `tirada às ${String(f.hora).slice(0, 5)}${f.luzNatural ? `, ${LUZ_FOTO[f.luzNatural] || String(f.luzNatural).slice(0, 20)}` : ""}` : "";
    const rotulo = [f.tipo ? ROTULO_FOTO[f.tipo] || String(f.tipo).slice(0, 40) : "", quando].filter(Boolean).join(" · ");
    if (imagens.length > 1 || quando) conteudo.push({ type: "text", text: `Foto ${i + 1}${rotulo ? ` (${rotulo})` : ""}:` });
    conteudo.push({ type: "image", source: { type: "base64", media_type: mediaType, data: base64 } });
  });
  conteudo.push({ type: "text", text: PROMPTS[tipo](corpo) });

  const resp = await client.messages.create({
    model: MODELO,
    max_tokens: 4000,
    output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMAS[tipo] } },
    messages: [{ role: "user", content: conteudo }],
  });

  if (resp.stop_reason === "refusal") throw new Error("a IA recusou a análise desta imagem");
  if (resp.stop_reason === "max_tokens") throw new Error("resposta da IA cortada (max_tokens)");
  const texto = resp.content.find((b) => b.type === "text")?.text;
  return { ...JSON.parse(texto), _uso: resp.usage, _fotos: imagens.length };
}

// ---------- Chat por planta ----------
// Custo sob controle: só as últimas mensagens vão de novo, só a última mensagem leva as próprias fotos (até 4)
// e a galeria entra com no máximo 3 fotos pequenas (o app já manda reduzidas). Resposta curta.
const CHAT = { mensagens: 16, fotosMensagem: 4, fotosPlanta: 3, texto: 2000, contexto: 6000, maxTokens: 1200 };

function blocoImagem(dataUrl) {
  const { mediaType, base64 } = separarDataUrl(dataUrl);
  return { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } };
}

async function conversarClaude(env, corpo) {
  const hist = (Array.isArray(corpo.mensagens) ? corpo.mensagens : []).slice(-CHAT.mensagens);
  const msgs = [];
  hist.forEach((m, i) => {
    const role = m.papel === "ia" ? "assistant" : "user";
    const fotos = role === "user" && Array.isArray(m.imagens) ? m.imagens : [];
    const content = [];
    if (i === hist.length - 1) fotos.slice(0, CHAT.fotosMensagem).forEach((img) => content.push(blocoImagem(img)));
    else if (fotos.length) content.push({ type: "text", text: `[nesta mensagem a pessoa mandou ${fotos.length} foto(s), já comentadas]` });
    const texto = String(m.texto || "").slice(0, CHAT.texto).trim();
    content.push({ type: "text", text: texto || (role === "user" ? "(foto sem texto: comente o que vê)" : "...") });
    const anterior = msgs[msgs.length - 1];
    if (anterior && anterior.role === role) anterior.content.push(...content);
    else msgs.push({ role, content });
  });
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") throw new Error("mensagem vazia");

  const ref = (Array.isArray(corpo.fotosPlanta) ? corpo.fotosPlanta : []).slice(0, CHAT.fotosPlanta);
  if (ref.length) {
    const blocos = [{ type: "text", text: "Fotos recentes da galeria desta planta (só referência):" }];
    ref.forEach((f) => blocos.push(blocoImagem(f.imagem || f)));
    msgs[0].content.unshift(...blocos);
  }

  const planta = { ...(corpo.planta || {}) };
  if (corpo.resumoConversa) planta.resumoConversaAnterior = String(corpo.resumoConversa).slice(0, 1000);
  const contexto = JSON.stringify(planta).slice(0, CHAT.contexto + 1000);
  const system =
    `Você é agrônomo especialista em plantas de vaso e jardim no Brasil e conversa dentro do app Jardim Digital sobre UMA planta da pessoa. ` +
    `Use o contexto abaixo (espécie, ambiente, vaso, cuidados registrados, diagnósticos anteriores) e as fotos para responder. ` +
    `Responda em português do Brasil, direto e prático, em até 150 palavras salvo se pedirem detalhe. Pode usar listas com "- " e **negrito**, sem títulos. ` +
    `Não use travessões. Se as fotos não bastarem para concluir, diga qual foto tirar (ex.: verso da folha de perto, substrato, raiz). ` +
    `Se a dúvida não for sobre plantas ou jardinagem, traga a conversa de volta para a planta.\n\n` +
    `Você também pode ALTERAR os dados da planta no app, pelo campo "alteracoes", quando a pessoa pedir ou contar um fato sobre ela na ÚLTIMA mensagem ` +
    `(ex.: "a espécie certa é X", "mudei para a varanda", "o vaso é de cerâmica de 25 cm", "reguei ontem", "está a 1 m da janela", "chama ela de Bia"). ` +
    `Nunca altere por iniciativa própria nem por sugestão sua; só o que a pessoa disse. Não repita alterações de mensagens anteriores. Sem pedido, "alteracoes" fica vazio.\n` +
    `Campos e valores: especie = nome científico; apelido = texto; ambiente = id de um item de ambientesDisponiveis (se não existir, não altere e diga que ela precisa cadastrar o ambiente); ` +
    `vasoDiametroCm = número; vasoMaterial = plastico | barro | ceramica | canteiro; vasoDrenagem = sim | nao; ` +
    `fonteLuzTipo = janela | porta | varanda | artificial; fonteLuzDistanciaM = número em metros; fonteLuzLado = N | NE | L | SE | S | SO | O | NO (para onde a janela está voltada); ` +
    `rega, adubo, poda, replantio = registrar o cuidado, com "data" (AAAA-MM-DD, calcule a partir de "hoje" do contexto; nunca no futuro). Nos outros campos, "data" fica vazio. ` +
    `Em "resumo", descreva a alteração em poucas palavras (ex.: "Vaso: cerâmica"). No texto, confirme o que foi alterado; troca de espécie a pessoa ainda confirma no app.\n\n` +
    `Se o contexto trouxer "focoDaConversa", a pessoa abriu o chat a partir desse diagnóstico (e, se houver, desse problema): responda sobre ele, citando o que o diagnóstico viu, e ajude a executar a ação. ` +
    `Se trouxer "resumoConversaAnterior", é o resumo do que já foi conversado antes das mensagens enviadas: continue o mesmo fio, sem recomeçar nem repetir o que já foi dito.\n` +
    `Em "resumoConversa", devolva o resumo atualizado de TODA a conversa até aqui (o anterior mais esta troca), em até 600 caracteres: o que a pessoa contou, o que foi recomendado e o que ficou combinado.\n\n` +
    `Contexto da planta: ${contexto}`;

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const resp = await client.messages.create({
    model: MODELO,
    max_tokens: CHAT.maxTokens,
    output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA_CHAT } },
    system,
    messages: msgs,
  });
  if (resp.stop_reason === "refusal") throw new Error("a IA preferiu não responder a esta mensagem");
  const bruto = resp.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
  let r;
  try { r = JSON.parse(bruto); } catch { r = { texto: bruto, alteracoes: [] }; } // resposta cortada: fica só o texto
  return { texto: String(r.texto || "").trim() || "Não consegui responder agora. Tente de novo.", resumoConversa: String(r.resumoConversa || "").slice(0, 800), alteracoes: Array.isArray(r.alteracoes) ? r.alteracoes.slice(0, 8) : [],
    cortada: resp.stop_reason === "max_tokens", _uso: resp.usage };
}

// Resposta do chat: o texto e as alterações que a pessoa pediu nos dados da planta
const CAMPOS_CHAT = ["especie", "apelido", "ambiente", "vasoDiametroCm", "vasoMaterial", "vasoDrenagem", "fonteLuzTipo", "fonteLuzDistanciaM", "fonteLuzLado", "rega", "adubo", "poda", "replantio"];
const ESQUEMA_CHAT = S({
  texto: { type: "string", description: "a resposta para a pessoa" },
  resumoConversa: { type: "string", description: "resumo atualizado de toda a conversa, até 600 caracteres" },
  alteracoes: { type: "array", items: S({ campo: { type: "string", enum: CAMPOS_CHAT }, valor: str, data: str, resumo: str }) },
});

// Até 5 fotos da mesma planta (planta inteira e folhas de perto) numa só consulta: a Pl@ntNet cruza todas.
// Quando ela fica em dúvida (melhor palpite abaixo de 60% ou nenhum), a IA olha as mesmas fotos com os palpites
// da Pl@ntNet como pista e devolve até 4 candidatos em ordem. Plantas de coleção (filodendros, antúrios) são
// onde a Pl@ntNet mais erra, e o custo da IA só entra nesses casos.
const IDENT = { confiancaOk: 60, fotosIA: 4, candidatos: 5 };

async function consultarPlantNet(env, lista, orgao) {
  const form = new FormData();
  lista.forEach((img, i) => {
    const { mediaType, base64 } = separarDataUrl(img);
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    form.append("images", new Blob([bytes], { type: mediaType }), `planta${i + 1}.jpg`);
    form.append("organs", orgao || "auto");
  });
  const url = `https://my-api.plantnet.org/v2/identify/all?lang=pt&nb-results=${IDENT.candidatos}&api-key=${env.PLANTNET_API_KEY}`;
  const r = await fetch(url, { method: "POST", body: form });
  if (r.status === 404) return { candidatos: [] }; // nenhuma espécie reconhecida
  if (!r.ok) throw new Error(`Pl@ntNet respondeu ${r.status}`);
  const d = await r.json();
  return {
    candidatos: (d.results || []).map((x) => ({
      nomeCientifico: x.species?.scientificNameWithoutAuthor,
      nomesPopulares: x.species?.commonNames || [],
      familia: x.species?.family?.scientificNameWithoutAuthor,
      confianca: Math.round((x.score || 0) * 100),
      fonte: "plantnet",
    })),
    restantesHoje: d.remainingIdentificationRequests,
  };
}

const ESQUEMA_IDENT = S({
  candidatos: { type: "array", items: S({ nomeCientifico: str, nomePopular: str, confianca: num, motivo: str }) },
  observacao: str,
});

async function conferirComIA(env, lista, pnet) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const conteudo = [];
  lista.slice(0, IDENT.fotosIA).forEach((img, i) => {
    conteudo.push({ type: "text", text: `Foto ${i + 1}:` });
    conteudo.push(blocoImagem(img));
  });
  conteudo.push({ type: "text", text:
    `Você é botânico especialista em plantas ornamentais cultivadas no Brasil, inclusive de coleção (Araceae: Philodendron, Anthurium, Monstera, Alocasia; ` +
    `Marantaceae; bromélias; orquídeas; suculentas). Identifique a espécie desta planta pelas fotos (todas da mesma planta).\n` +
    `O Pl@ntNet sugeriu, com estas confianças: ${JSON.stringify(pnet.map((c) => ({ nome: c.nomeCientifico, confianca: c.confianca })))}. ` +
    `Use como pista, mas ele erra com frequência em espécies de coleção e em plantas jovens; olhe formato, textura e nervuras da folha, pecíolo, ` +
    `hábito (trepadeira no tutor, roseta, pendente) e coloração. Liste até 4 candidatos do mais para o menos provável, com confiança honesta de 0 a 100 ` +
    `(as confianças não precisam somar 100; se não der para separar duas espécies parecidas, diga isso em "motivo"). ` +
    `Nome científico aceito hoje (sem autor), nome popular usado no Brasil e um motivo curto. Português do Brasil, sem travessões.` });
  const resp = await client.messages.create({
    model: MODELO, max_tokens: 1500,
    output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA_IDENT } },
    messages: [{ role: "user", content: conteudo }],
  });
  if (resp.stop_reason !== "end_turn") throw new Error("IA sem resposta completa");
  return JSON.parse(resp.content.find((b) => b.type === "text")?.text || "{}");
}

const normNome = (s) => String(s || "").toLowerCase().replace(/[^a-z]+/g, " ").trim().split(" ").slice(0, 2).join(" ");

async function identificarPlantNet(env, corpo) {
  const lista = (Array.isArray(corpo.imagens) && corpo.imagens.length ? corpo.imagens : [corpo.imagem])
    .map((x) => (typeof x === "string" ? x : x?.imagem)).filter(Boolean).slice(0, 5);
  if (!lista.length) throw new Error("envie ao menos uma foto");
  let pnet = { candidatos: [] }, erroPnet = null;
  try { pnet = await consultarPlantNet(env, lista, corpo.orgao); } catch (e) { erroPnet = e; }
  const melhor = pnet.candidatos[0]?.confianca || 0;
  if (melhor >= IDENT.confiancaOk || !env.ANTHROPIC_API_KEY) {
    if (erroPnet) throw erroPnet;
    return pnet;
  }
  let ia;
  try { ia = await conferirComIA(env, lista, pnet.candidatos); }
  catch (e) { if (erroPnet) throw erroPnet; return { ...pnet, avisoIA: String(e.message || e) }; }
  // Junta: ordem da IA (que já viu os palpites da Pl@ntNet), depois o que só a Pl@ntNet sugeriu
  const vistos = new Set(), candidatos = [];
  for (const c of ia.candidatos || []) {
    const k = normNome(c.nomeCientifico);
    if (!k || vistos.has(k)) continue;
    vistos.add(k);
    const p = pnet.candidatos.find((x) => normNome(x.nomeCientifico) === k);
    candidatos.push({
      nomeCientifico: c.nomeCientifico, nomesPopulares: [...new Set([c.nomePopular, ...(p?.nomesPopulares || [])].filter(Boolean))],
      familia: p?.familia, confianca: Math.max(0, Math.min(99, Math.round(c.confianca))), fonte: p ? "ambos" : "ia", motivo: c.motivo,
    });
  }
  for (const p of pnet.candidatos) if (!vistos.has(normNome(p.nomeCientifico))) { vistos.add(normNome(p.nomeCientifico)); candidatos.push(p); }
  return { candidatos: candidatos.slice(0, IDENT.candidatos), revisadoPorIA: true, observacao: ia.observacao, plantnet: pnet.candidatos, restantesHoje: pnet.restantesHoje };
}


// extras: rotas a mais (ex.: conta e dados no Supabase), no formato { "rota": (corpo, request, env) => objeto }
let EXTRAS = {};
export function criarTratador(sdkAnthropic, extras = {}) {
  Anthropic = sdkAnthropic;
  EXTRAS = extras;
  return tratar;
}

async function tratar(request, env) {
  {
    // Na Cloudflare o caminho é /rota; no Supabase é /ia/rota (ou /functions/v1/ia/rota).
    const rota = new URL(request.url).pathname.replace(/^\/+/, "").replace(/^(functions\/v1\/)?ia(\/|$)/, "");
    // Rota de saúde aberta, para conferir no navegador se o servidor está no ar.
    if (request.method === "GET" && rota === "") return json({ ok: true, app: "Jardim Digital", modelo: MODELO });

    const origem = origemPermitida(request, env);
    // Conta única: os servidores do Treino e do Prumo conferem a sessão por aqui. Chamada de servidor não tem
    // "Origin" (navegador sempre manda), e a rota só responde com uma sessão válida, então não gasta cota de IA.
    // O agendamento dos avisos (avisos/enviar) também chama sem "Origin"; a rota exige a chave secreta do projeto.
    const deServidor = (rota === "conta/sessao" || rota === "avisos/enviar") && !request.headers.get("Origin");
    if (!origem && !deServidor) return json({ erro: "origem não permitida" }, 403);
    const cors = cabecalhosCors(origem);
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (request.method !== "POST") return json({ erro: "use POST" }, 405, cors);

    try {
      const corpo = await request.json();
      if (Object.hasOwn(EXTRAS, rota)) return json(await EXTRAS[rota](corpo, request, env), 200, cors);
      if (rota === "identificar") return json(await identificarPlantNet(env, corpo), 200, cors);
      if (rota === "chat") return json(await conversarClaude(env, corpo), 200, cors);
      if (rota in ESQUEMAS) return json(await perguntarClaude(env, rota, corpo), 200, cors);
      return json({ erro: "rota desconhecida" }, 404, cors);
    } catch (e) {
      if (e && e.status) return json({ erro: e.message }, e.status, cors);
      if (e instanceof Anthropic.RateLimitError) return json({ erro: "limite de uso da IA, tente em instantes" }, 429, cors);
      if (e instanceof Anthropic.APIError) return json({ erro: `IA: ${e.message}` }, 502, cors);
      return json({ erro: String(e.message || e) }, 400, cors);
    }
  }
}
