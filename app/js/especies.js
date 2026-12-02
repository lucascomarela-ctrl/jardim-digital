// Base local de espécies comuns em casas e varandas no Brasil.
// rega: intervalo base (dias) em clima ameno · adubo: intervalo (dias) na estação de crescimento
// luz: sombra | meia-sombra | luz indireta | sol pleno
JD.especies = [
  { id: "monstera-deliciosa", nome: "Costela-de-adão", cient: "Monstera deliciosa", emoji: "🌿", luz: "luz indireta", rega: 7, adubo: 30, umidade: "alta", tMin: 15, toxica: true, cor: 0x2f8f4e },
  { id: "zamioculcas-zamiifolia", nome: "Zamioculca", cient: "Zamioculcas zamiifolia", emoji: "🌱", luz: "meia-sombra", rega: 14, adubo: 60, umidade: "baixa", tMin: 12, toxica: true, cor: 0x1f6f3a },
  { id: "sansevieria-trifasciata", nome: "Espada-de-são-jorge", cient: "Dracaena trifasciata", emoji: "🗡️", luz: "meia-sombra", rega: 15, adubo: 60, umidade: "baixa", tMin: 10, toxica: true, cor: 0x4f8f3e },
  { id: "epipremnum-aureum", nome: "Jiboia", cient: "Epipremnum aureum", emoji: "🍃", luz: "luz indireta", rega: 6, adubo: 30, umidade: "média", tMin: 15, toxica: true, cor: 0x5fae4a },
  { id: "spathiphyllum-wallisii", nome: "Lírio-da-paz", cient: "Spathiphyllum wallisii", emoji: "🤍", luz: "meia-sombra", rega: 4, adubo: 30, umidade: "alta", tMin: 16, toxica: true, cor: 0x2e7d4f },
  { id: "chlorophytum-comosum", nome: "Clorofito", cient: "Chlorophytum comosum", emoji: "🌾", luz: "luz indireta", rega: 5, adubo: 30, umidade: "média", tMin: 10, toxica: false, cor: 0x8fcf6a },
  { id: "ficus-lyrata", nome: "Figueira-lira", cient: "Ficus lyrata", emoji: "🌳", luz: "luz indireta", rega: 7, adubo: 30, umidade: "média", tMin: 15, toxica: true, cor: 0x2b6e3b },
  { id: "phalaenopsis", nome: "Orquídea-borboleta", cient: "Phalaenopsis sp.", emoji: "🌸", luz: "luz indireta", rega: 7, adubo: 15, umidade: "alta", tMin: 16, toxica: false, cor: 0x3f8f5a },
  { id: "aloe-vera", nome: "Babosa", cient: "Aloe vera", emoji: "🌵", luz: "sol pleno", rega: 14, adubo: 90, umidade: "baixa", tMin: 8, toxica: true, cor: 0x7fb07a },
  { id: "suculentas", nome: "Suculenta", cient: "Echeveria sp.", emoji: "🪴", luz: "sol pleno", rega: 10, adubo: 60, umidade: "baixa", tMin: 5, toxica: false, cor: 0x8fbfa0 },
  { id: "manjericao", nome: "Manjericão", cient: "Ocimum basilicum", emoji: "🌿", luz: "sol pleno", rega: 2, adubo: 20, umidade: "média", tMin: 12, toxica: false, cor: 0x4caf50 },
  { id: "alecrim", nome: "Alecrim", cient: "Salvia rosmarinus", emoji: "🌲", luz: "sol pleno", rega: 5, adubo: 45, umidade: "baixa", tMin: 5, toxica: false, cor: 0x5f8f6a },
  { id: "samambaia", nome: "Samambaia", cient: "Nephrolepis exaltata", emoji: "🌿", luz: "meia-sombra", rega: 3, adubo: 30, umidade: "alta", tMin: 13, toxica: false, cor: 0x3c9a4a },
  { id: "calathea", nome: "Calatéia", cient: "Goeppertia sp.", emoji: "🍃", luz: "meia-sombra", rega: 4, adubo: 30, umidade: "alta", tMin: 16, toxica: false, cor: 0x2f7f5f },
  { id: "rosa", nome: "Roseira", cient: "Rosa sp.", emoji: "🌹", luz: "sol pleno", rega: 3, adubo: 20, umidade: "média", tMin: 5, toxica: false, cor: 0x3f7f3a },
  { id: "buxinho", nome: "Buxinho", cient: "Buxus sempervirens", emoji: "🌳", luz: "sol pleno", rega: 4, adubo: 45, umidade: "média", tMin: 0, toxica: true, cor: 0x2f6f2f },
];

JD.especiePorId = (id) => JD.especies.find((e) => e.id === id);

// Converte ficha da IA (ou espécie desconhecida) para o formato da base
JD.especieDeFicha = (f) => ({
  id: "ia-" + (f.nomeCientifico || "planta").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  nome: f.nomePopular, cient: f.nomeCientifico, emoji: "🪴", luz: f.luz,
  rega: f.regaIntervaloDias || 7, adubo: f.aduboIntervaloDias || 30,
  umidade: f.umidadeAr, tMin: f.temperaturaMinC, toxica: f.toxicaPets, cor: 0x3f9f5a,
});
