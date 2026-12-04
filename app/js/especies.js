// Base local de espécies comuns em casas e varandas no Brasil.
// rega: intervalo base (dias) em clima ameno · adubo: intervalo (dias) na estação de crescimento
// luz: sombra | meia-sombra | luz indireta | sol pleno
JD.especies = [
  { id: "monstera-deliciosa", nome: "Costela-de-adão", cient: "Monstera deliciosa", emoji: "🌿", luz: "luz indireta", rega: 7, adubo: 30, umidade: "alta", tMin: 15, toxica: true, cor: 0x2f8f4e, forma: "folhas-largas" },
  { id: "zamioculcas-zamiifolia", nome: "Zamioculca", cient: "Zamioculcas zamiifolia", emoji: "🌱", luz: "meia-sombra", rega: 14, adubo: 60, umidade: "baixa", tMin: 12, toxica: true, cor: 0x1f6f3a, forma: "folhas-espada" },
  { id: "sansevieria-trifasciata", nome: "Espada-de-são-jorge", cient: "Dracaena trifasciata", emoji: "🗡️", luz: "meia-sombra", rega: 15, adubo: 60, umidade: "baixa", tMin: 10, toxica: true, cor: 0x4f8f3e, forma: "folhas-espada" },
  { id: "epipremnum-aureum", nome: "Jiboia", cient: "Epipremnum aureum", emoji: "🍃", luz: "luz indireta", rega: 6, adubo: 30, umidade: "média", tMin: 15, toxica: true, cor: 0x5fae4a, forma: "pendente" },
  { id: "spathiphyllum-wallisii", nome: "Lírio-da-paz", cient: "Spathiphyllum wallisii", emoji: "🤍", luz: "meia-sombra", rega: 4, adubo: 30, umidade: "alta", tMin: 16, toxica: true, cor: 0x2e7d4f, forma: "florifera", corFlor: 0xf5f5f0 },
  { id: "chlorophytum-comosum", nome: "Clorofito", cient: "Chlorophytum comosum", emoji: "🌾", luz: "luz indireta", rega: 5, adubo: 30, umidade: "média", tMin: 10, toxica: false, cor: 0x8fcf6a, forma: "capim" },
  { id: "ficus-lyrata", nome: "Figueira-lira", cient: "Ficus lyrata", emoji: "🌳", luz: "luz indireta", rega: 7, adubo: 30, umidade: "média", tMin: 15, toxica: true, cor: 0x2b6e3b, forma: "arvore" },
  { id: "phalaenopsis", nome: "Orquídea-borboleta", cient: "Phalaenopsis sp.", emoji: "🌸", luz: "luz indireta", rega: 7, adubo: 15, umidade: "alta", tMin: 16, toxica: false, cor: 0x3f8f5a, forma: "florifera", corFlor: 0xe58fc4 },
  { id: "aloe-vera", nome: "Babosa", cient: "Aloe vera", emoji: "🌵", luz: "sol pleno", rega: 14, adubo: 90, umidade: "baixa", tMin: 8, toxica: true, cor: 0x7fb07a, forma: "roseta" },
  { id: "suculentas", nome: "Suculenta", cient: "Echeveria sp.", emoji: "🪴", luz: "sol pleno", rega: 10, adubo: 60, umidade: "baixa", tMin: 5, toxica: false, cor: 0x8fbfa0, forma: "roseta" },
  { id: "manjericao", nome: "Manjericão", cient: "Ocimum basilicum", emoji: "🌿", luz: "sol pleno", rega: 2, adubo: 20, umidade: "média", tMin: 12, toxica: false, cor: 0x4caf50, forma: "arbusto" },
  { id: "alecrim", nome: "Alecrim", cient: "Salvia rosmarinus", emoji: "🌲", luz: "sol pleno", rega: 5, adubo: 45, umidade: "baixa", tMin: 5, toxica: false, cor: 0x5f8f6a, forma: "arbusto" },
  { id: "samambaia", nome: "Samambaia", cient: "Nephrolepis exaltata", emoji: "🌿", luz: "meia-sombra", rega: 3, adubo: 30, umidade: "alta", tMin: 13, toxica: false, cor: 0x3c9a4a, forma: "samambaia" },
  { id: "calathea", nome: "Calatéia", cient: "Goeppertia sp.", emoji: "🍃", luz: "meia-sombra", rega: 4, adubo: 30, umidade: "alta", tMin: 16, toxica: false, cor: 0x2f7f5f, forma: "folhas-largas" },
  { id: "rosa", nome: "Roseira", cient: "Rosa sp.", emoji: "🌹", luz: "sol pleno", rega: 3, adubo: 20, umidade: "média", tMin: 5, toxica: false, cor: 0x3f7f3a, forma: "florifera", corFlor: 0xd8344a },
  { id: "buxinho", nome: "Buxinho", cient: "Buxus sempervirens", emoji: "🌳", luz: "sol pleno", rega: 4, adubo: 45, umidade: "média", tMin: 0, toxica: true, cor: 0x2f6f2f, forma: "arbusto" },
];

JD.especiePorId = (id) => JD.especies.find((e) => e.id === id);

// Forma da planta: define a miniatura 3D e o emoji quando não há foto.
// folhas-largas | folhas-espada | pendente | roseta | arbusto | arvore | capim | cacto | florifera | palmeira | samambaia
JD.FORMAS = {
  "folhas-largas": "🌿", "folhas-espada": "🗡️", pendente: "🍃", roseta: "🪴", arbusto: "🌳", arvore: "🌳",
  capim: "🌾", cacto: "🌵", florifera: "🌸", palmeira: "🌴", samambaia: "🌿",
};

// Palpite da forma pelo nome (para fichas antigas, sem o campo "forma")
JD.adivinharForma = (texto) => {
  const t = String(texto || "").toLowerCase();
  const regras = [
    [/cact|mandacaru|opuntia|cereus|cacto/, "cacto"], [/palm|areca|ráfis|rhapis|chamaedorea|dypsis|phoenix/, "palmeira"],
    [/samambaia|nephrolepis|avenca|adiantum|asplenium|fern/, "samambaia"], [/jiboia|epipremnum|philodendron hederaceum|hera|hedera|tradescantia|pendente|peperomia/, "pendente"],
    [/espada|sansevieria|dracaena trifasciata|zamioculca|zamioculcas/, "folhas-espada"], [/echeveria|suculent|aloe|babosa|haworthia|crassula|agave/, "roseta"],
    [/orqu|phalaenopsis|rosa |roseira|lírio|spathiphyllum|antúrio|anthurium|begônia|begonia|violeta|hibisc|bromélia|bromelia|flor/, "florifera"],
    [/clorofito|chlorophytum|capim|grama|liriope|ophiopogon/, "capim"], [/ficus|figueira|árvore|arvore|limoeiro|citrus|oliveira/, "arvore"],
    [/monstera|costela|calathea|goeppertia|maranta|alocasia|colocasia|bananeira|strelitzia|philodendron|caládio|caladium/, "folhas-largas"],
  ];
  for (const [re, f] of regras) if (re.test(t)) return f;
  return "arbusto";
};

const corHex = (s, padrao) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(s || "").trim()); return m ? parseInt(m[1], 16) : padrao; };

// Converte ficha da IA (ou espécie desconhecida) para o formato da base
JD.especieDeFicha = (f) => {
  const forma = JD.FORMAS[f.forma] ? f.forma : JD.adivinharForma(`${f.nomePopular} ${f.nomeCientifico} ${f.familia}`);
  return {
    id: "ia-" + (f.nomeCientifico || "planta").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    nome: f.nomePopular, cient: f.nomeCientifico, emoji: JD.FORMAS[forma], luz: f.luz, forma,
    rega: f.regaIntervaloDias || 7, adubo: f.aduboIntervaloDias || 30, alturaM: f.alturaTipicaVasoM || null,
    umidade: f.umidadeAr, tMin: f.temperaturaMinC, toxica: f.toxicaPets,
    cor: corHex(f.corFolhas, 0x3f9f5a), corFlor: corHex(f.corFlores, null),
  };
};
