// Catálogo amplo de plantas comuns no Brasil (interior, varanda, jardim, horta e coleção).
// Soma-se à base de JD.especies (que mantém os ids antigos) e alimenta a busca do campo Espécie.
// Uma linha por espécie, campos separados por "|":
//   nome | outros nomes (vírgula) | nome científico (sinônimos depois de "/") | forma | luz | rega | adubo | umidade | tMin | tóxica | cor da flor
// luz: s = sombra, m = meia-sombra, i = luz indireta, p = sol pleno · umidade: b, m, a · tóxica (pets): 1 ou 0
// rega e adubo em dias (clima ameno, estação de crescimento). Fora do catálogo, a IA monta a ficha.
(() => {
  const L = `
Pacová|filodendro pacová|Philodendron martianum/Philodendron cannifolium|folhas-largas|i|7|30|m|12|1|
Filodendro spiritus-sancti|filodendro espírito santo, spiritus sancti|Philodendron spiritus-sancti|folhas-largas|i|6|30|a|15|1|
Guaimbê|filodendro-imbê, selloum, costela-de-adão-falsa|Thaumatophyllum bipinnatifidum/Philodendron bipinnatifidum/Philodendron selloum|folhas-largas|m|6|30|m|8|1|
Xanadu|filodendro xanadu|Thaumatophyllum xanadu/Philodendron xanadu|folhas-largas|m|6|30|m|10|1|
Filodendro-brasil|filodendro cordatum, filodendro-coração, brasil|Philodendron hederaceum/Philodendron scandens/Philodendron cordatum|pendente|i|6|30|m|13|1|
Filodendro micans|micans, filodendro veludo|Philodendron hederaceum var. hederaceum/Philodendron micans|pendente|i|6|30|a|15|1|
Filodendro Pink Princess|pink princess, imperial red, imperial green, filodendro-rosa|Philodendron erubescens|folhas-largas|i|7|30|a|15|1|
Filodendro Birkin|birkin, white wave|Philodendron 'Birkin'|folhas-largas|i|7|30|a|15|1|
Filodendro Burle Marx|burle marx|Philodendron burle-marxii|folhas-largas|i|6|30|a|15|1|
Filodendro gloriosum|gloriosum|Philodendron gloriosum|folhas-largas|i|7|30|a|16|1|
Filodendro melanochrysum|melanochrysum, filodendro preto e dourado|Philodendron melanochrysum|folhas-largas|i|6|30|a|16|1|
Filodendro verrucosum|verrucosum|Philodendron verrucosum|folhas-largas|i|5|30|a|16|1|
Filodendro squamiferum|squamiferum, filodendro peludo|Philodendron squamiferum|folhas-largas|i|6|30|a|16|1|
Filodendro pedatum|pedatum, florida ghost, oak leaf|Philodendron pedatum|folhas-largas|i|6|30|a|15|1|
Filodendro billietiae|billietiae|Philodendron billietiae|folhas-largas|i|6|30|a|16|1|
Filodendro mamei|mamei|Philodendron mamei|folhas-largas|i|6|30|a|16|1|
Filodendro plowmanii|plowmanii|Philodendron plowmanii|folhas-largas|i|6|30|a|16|1|
Filodendro atabapoense|atabapoense|Philodendron atabapoense|folhas-largas|i|6|30|a|16|1|
Filodendro joepii|joepii|Philodendron joepii|folhas-largas|i|6|30|a|16|1|
Filodendro patriciae|patriciae|Philodendron patriciae|folhas-largas|i|6|30|a|17|1|
Filodendro rugosum|rugosum, filodendro couro-de-porco|Philodendron rugosum|folhas-largas|i|6|30|a|16|1|
Filodendro tortum|tortum, filodendro aranha|Philodendron tortum|folhas-largas|i|7|30|a|15|1|
Filodendro warszewiczii|warszewiczii|Philodendron warszewiczii|folhas-largas|i|7|30|m|13|1|
Filodendro camposportoanum|camposportoanum|Philodendron camposportoanum|pendente|i|6|30|a|16|1|
Filodendro Paraíso Verde|paraíso verde, paraiso verde|Philodendron 'Paraiso Verde'|folhas-largas|i|6|30|a|16|1|
Filodendro gigas|gigas|Philodendron gigas|folhas-largas|i|6|30|a|17|1|
Filodendro sodiroi|sodiroi, filodendro prateado|Philodendron sodiroi|folhas-largas|i|6|30|a|16|1|
Filodendro elegans|elegans|Philodendron elegans|folhas-largas|i|6|30|a|15|1|
Filodendro Congo|congo, rojo congo|Philodendron 'Rojo Congo'|folhas-largas|i|7|30|m|13|1|
Filodendro-ondulado|filodendro undulatum|Thaumatophyllum undulatum/Philodendron undulatum|folhas-largas|m|7|30|m|10|1|
Costela-de-adão Thai Constellation|thai constellation, monstera variegata|Monstera deliciosa 'Thai Constellation'|folhas-largas|i|7|30|a|15|1|
Monstera adansonii|janela-de-adão, monstera furada, costela-de-adão-mini|Monstera adansonii|pendente|i|6|30|a|15|1|
Monstera obliqua|obliqua|Monstera obliqua|pendente|i|5|30|a|17|1|
Monstera standleyana|standleyana|Monstera standleyana|pendente|i|6|30|a|15|1|
Minimonstera|rhaphidophora, mini monstera|Rhaphidophora tetrasperma|pendente|i|6|30|a|15|1|
Jiboia-prata|scindapsus, jiboia-cetim|Scindapsus pictus|pendente|i|7|30|m|15|1|
Antúrio|antúrio vermelho|Anthurium andraeanum|florifera|i|5|30|a|15|1|dc1f2e
Antúrio clarinervium|clarinervium|Anthurium clarinervium|folhas-largas|i|6|30|a|16|1|
Antúrio crystallinum|crystallinum, antúrio cristal|Anthurium crystallinum|folhas-largas|i|6|30|a|16|1|
Antúrio warocqueanum|warocqueanum, rainha antúrio|Anthurium warocqueanum|folhas-largas|i|5|30|a|17|1|
Antúrio veitchii|veitchii, rei antúrio|Anthurium veitchii|folhas-largas|i|5|30|a|17|1|
Antúrio-ninho|antúrio hookeri, antúrio-de-ninho|Anthurium hookeri|folhas-largas|i|6|30|a|15|1|
Alocásia Polly|alocasia amazonica, polly|Alocasia × amazonica/Alocasia amazonica|folhas-largas|i|5|20|a|17|1|
Alocásia zebrina|zebrina|Alocasia zebrina|folhas-largas|i|5|20|a|17|1|
Orelha-de-elefante|alocasia macrorrhizos, taioba-gigante|Alocasia macrorrhizos|folhas-largas|m|4|20|a|13|1|
Alocásia Dragon Scale|dragon scale, alocasia baginda|Alocasia baginda|folhas-largas|i|6|30|a|17|1|
Alocásia Black Velvet|black velvet, alocasia reginula|Alocasia reginula|folhas-largas|i|6|30|a|17|1|
Alocásia Frydek|frydek, green velvet|Alocasia micholitziana|folhas-largas|i|5|30|a|17|1|
Inhame-roxo|colocasia, taioba, inhame|Colocasia esculenta|folhas-largas|m|3|20|a|12|1|
Taioba|taioba verdadeira|Xanthosoma sagittifolium|folhas-largas|m|4|30|a|12|1|
Caládio|tinhorão, caladium|Caladium bicolor/Caladium × hortulanum|folhas-largas|m|4|20|a|16|1|
Café-de-salão|aglaonema, aglaonema verde|Aglaonema commutatum|folhas-largas|m|7|30|m|15|1|
Aglaonema vermelho|aglaonema red, aglaonema rosa|Aglaonema 'Red'|folhas-largas|i|7|30|m|16|1|
Comigo-ninguém-pode|dieffenbachia|Dieffenbachia seguine/Dieffenbachia picta/Dieffenbachia amoena|folhas-largas|m|7|30|m|13|1|
Singônio|syngonium, planta-seta|Syngonium podophyllum|pendente|i|6|30|m|13|1|
Lírio-da-paz grande|espatifilo sensation|Spathiphyllum 'Sensation'|florifera|m|5|30|a|15|1|f5f5f0
Copo-de-leite|zantedeschia|Zantedeschia aethiopica|florifera|m|3|20|a|5|1|f8f8f2
Calatéia peacock|calathea makoyana, pena-de-pavão|Goeppertia makoyana/Calathea makoyana|folhas-largas|m|4|30|a|16|0|
Calatéia orbifolia|orbifolia|Goeppertia orbifolia/Calathea orbifolia|folhas-largas|m|4|30|a|17|0|
Calatéia-cascavel|calathea lancifolia, calathea insignis|Goeppertia insignis/Calathea lancifolia|folhas-largas|m|4|30|a|16|0|
Calatéia zebrina|zebrina, calathea zebra|Goeppertia zebrina/Calathea zebrina|folhas-largas|m|4|30|a|16|0|
Calatéia-açafrão|calathea crocata, eternal flame|Goeppertia crocata/Calathea crocata|florifera|m|4|30|a|17|0|f39a1e
Calatéia roseopicta|roseopicta, medalhão|Goeppertia roseopicta/Calathea roseopicta|folhas-largas|m|4|30|a|17|0|
Calatéia rufibarba|rufibarba, calathea veludo|Goeppertia rufibarba/Calathea rufibarba|folhas-largas|m|4|30|a|16|0|
Maranta|maranta-pena, planta-oração, maranta leuconeura|Maranta leuconeura|folhas-largas|m|4|30|a|15|0|
Maranta-tricolor|ctenanthe, maranta-cinza|Ctenanthe oppenheimiana|folhas-largas|m|4|30|a|14|0|
Estromanthe|stromanthe triostar, maranta-triostar|Stromanthe sanguinea/Stromanthe thalia|folhas-largas|m|4|30|a|15|0|
Seringueira|ficus elastica, falsa-seringueira|Ficus elastica|arvore|i|8|30|m|12|1|
Ficus-benjamina|benjamim, figueira-benjamim|Ficus benjamina|arvore|i|5|30|m|12|1|
Ficus-microcarpa|ficus ginseng, laurel-da-índia|Ficus microcarpa|arvore|p|5|30|m|8|1|
Unha-de-gato|ficus pumila, falsa-hera|Ficus pumila|pendente|m|4|30|m|5|1|
Ficus Audrey|figueira-de-bengala, ficus benghalensis|Ficus benghalensis|arvore|i|7|30|m|12|1|
Ficus-lira-bambino|ficus bambino|Ficus lyrata 'Bambino'|arvore|i|7|30|m|15|1|
Pau-d'água|dracena, dracena-massangeana|Dracaena fragrans|palmeira|i|10|45|m|12|1|
Dracena-de-madagascar|dracena-tricolor, dracena marginata|Dracaena marginata/Dracaena reflexa var. angustifolia|palmeira|i|10|45|m|12|1|
Pleomele|dracena reflexa, canção-da-índia|Dracaena reflexa|arbusto|i|8|45|m|12|1|
Bambu-da-sorte|dracena sanderiana|Dracaena sanderiana/Dracaena braunii|capim|m|7|60|m|15|1|
Dracena compacta|dracena janet craig, dracena-verde|Dracaena fragrans 'Compacta'|arbusto|m|10|45|m|12|1|
Espada-de-são-jorge cilíndrica|lança-de-são-jorge, sansevieria cylindrica|Dracaena angolensis/Sansevieria cylindrica|folhas-espada|m|20|60|b|10|1|
Espada-de-santa-bárbara|sansevieria amarela, laurentii|Dracaena trifasciata 'Laurentii'|folhas-espada|m|15|60|b|10|1|
Sansevieria baixinha|sansevieria hahnii, ninho-de-pássaro|Dracaena trifasciata 'Hahnii'|roseta|m|15|60|b|10|1|
Dracena-vermelha|cordyline, coqueiro-de-vênus|Cordyline fruticosa/Cordyline terminalis|palmeira|i|5|30|m|10|1|
Iuca|yucca, iuca-elefante|Yucca gigantea/Yucca elephantipes|palmeira|p|12|60|b|5|1|
Pata-de-elefante|nolina, beaucarnea|Beaucarnea recurvata|palmeira|p|15|60|b|5|0|
Cheflera|schefflera, chapéu-de-sol, cheflera-pequena|Schefflera arboricola/Heptapleurum arboricola|arvore|i|7|30|m|10|1|
Árvore-da-felicidade|polyscias, árvore-da-felicidade-macho|Polyscias guilfoylei/Polyscias fruticosa|arbusto|i|6|30|m|13|1|
Munguba|pachira, árvore-do-dinheiro, castanheira-do-maranhão|Pachira aquatica/Pachira glabra|arvore|i|8|30|m|12|0|
Pilea|planta-chinesa-do-dinheiro, panqueca|Pilea peperomioides|folhas-largas|i|7|30|m|10|0|
Peperômia|peperomia obtusifolia, peperômia-verde|Peperomia obtusifolia|folhas-largas|i|8|30|m|12|0|
Peperômia-melancia|peperomia argyreia|Peperomia argyreia|folhas-largas|i|8|30|m|13|0|
Peperômia-filodendro|peperomia caperata, peperômia-rugosa|Peperomia caperata|folhas-largas|i|8|30|m|13|0|
Colar-de-tartaruga|peperomia prostrata|Peperomia prostrata|pendente|i|7|30|a|15|0|
Peperômia-pendente|peperomia serpens, peperomia scandens|Peperomia serpens/Peperomia scandens|pendente|i|7|30|m|12|0|
Flor-de-cera|hoya, hoya carnosa|Hoya carnosa|pendente|i|10|30|m|10|0|f2d7e0
Hoya-coração|hoya kerrii, hoya-de-coração|Hoya kerrii|pendente|i|12|30|m|12|0|
Corrente-de-corações|ceropegia, colar-de-corações|Ceropegia woodii|pendente|i|12|30|b|10|0|
Colar-de-pérolas|senecio rowleyanus, rosário|Curio rowleyanus/Senecio rowleyanus|pendente|i|12|30|b|8|1|
Colar-de-bananas|senecio radicans|Curio radicans/Senecio radicans|pendente|i|12|30|b|8|1|
Lambari|tradescantia zebrina, trapoeraba-roxa|Tradescantia zebrina|pendente|i|5|30|m|8|1|
Coração-roxo|tradescantia pallida, trapoeraba-roxa|Tradescantia pallida|pendente|p|6|30|m|5|1|e48ac7
Abacaxi-roxo|moisés-no-berço, tradescantia spathacea|Tradescantia spathacea/Rhoeo spathacea|roseta|p|6|30|m|8|1|
Trapoeraba|tradescantia fluminensis, tradescantia variegata|Tradescantia fluminensis|pendente|m|4|30|m|5|1|
Dinheiro-em-penca|callisia repens, tostão|Callisia repens|pendente|i|5|30|m|8|0|
Fitônia|planta-mosaico, fitonia|Fittonia albivenis/Fittonia verschaffeltii|folhas-largas|m|3|30|a|15|0|
Confete|hipoestes, planta-bolinha|Hypoestes phyllostachya|arbusto|i|4|30|m|12|0|
Begônia-asa-de-anjo|begônia maculata, begônia-bolinha|Begonia maculata|florifera|i|5|30|a|13|1|f5f2ee
Begônia-rex|begônia folhagem|Begonia rex-cultorum/Begonia rex|folhas-largas|m|5|30|a|13|1|
Begônia-cerosa|begônia-de-jardim|Begonia semperflorens-cultorum/Begonia cucullata|florifera|m|4|20|m|8|1|e04a6a
Violeta-africana|violeta|Saintpaulia ionantha/Streptocarpus ionanthus|florifera|i|5|15|m|13|0|8f5bc9
Calanchoê|flor-da-fortuna, kalanchoe|Kalanchoe blossfeldiana|florifera|p|10|30|b|7|1|e8434d
Mãe-de-milhares|aranto, kalanchoe daigremontiana|Kalanchoe daigremontiana|roseta|p|12|60|b|7|1|
Orelha-de-gato|kalanchoe tomentosa, planta-panda|Kalanchoe tomentosa|roseta|p|12|60|b|7|1|
Jade|planta-jade, árvore-da-amizade, crassula|Crassula ovata|roseta|p|14|60|b|5|1|
Haworthia|haworthia zebra, planta-zebra|Haworthiopsis attenuata/Haworthia fasciata|roseta|i|14|60|b|5|0|
Língua-de-boi|gasteria|Gasteria carinata/Gasteria sp.|roseta|i|14|60|b|5|0|
Rabo-de-burro|dedo-de-moça, sedum morganianum|Sedum morganianum|pendente|p|14|60|b|5|0|
Bálsamo|sedum, dedinho-de-moça|Sedum spurium/Sedum sp.|roseta|p|10|60|b|0|0|
Planta-fantasma|graptopetalum, flor-de-pedra|Graptopetalum paraguayense|roseta|p|12|60|b|0|0|
Echeveria|rosa-de-pedra, suculenta-rosa|Echeveria elegans|roseta|p|10|60|b|3|0|
Portulacária|árvore-da-abundância, jade-anão|Portulacaria afra|roseta|p|14|60|b|5|0|
Coroa-de-cristo|euphorbia milii, coroa-de-espinhos|Euphorbia milii|cacto|p|10|45|b|8|1|e3243b
Avelós|pau-pelado, dedo-do-diabo, euphorbia tirucalli|Euphorbia tirucalli|cacto|p|14|60|b|5|1|
Bico-de-papagaio|poinsétia, flor-de-natal|Euphorbia pulcherrima|florifera|p|5|30|m|10|1|d61c2b
Cacto-candelabro|euphorbia ingens, euphorbia trigona|Euphorbia trigona/Euphorbia ingens|cacto|p|15|60|b|8|1|
Rosa-do-deserto|adenium|Adenium obesum|florifera|p|10|30|b|10|1|e64b8a
Palma|palma-forrageira, opuntia, orelha-de-coelho|Opuntia ficus-indica/Opuntia microdasys|cacto|p|15|60|b|0|0|
Mandacaru|cereus, mandacaru|Cereus jamacaru|cacto|p|20|60|b|5|0|
Cacto-de-bola|mamilária, mammillaria|Mammillaria elongata/Mammillaria sp.|cacto|p|15|60|b|3|0|
Cacto-bola-dourado|cadeira-de-sogra, echinocactus|Kroenleinia grusonii/Echinocactus grusonii|cacto|p|20|60|b|3|0|
Flor-de-maio|cacto-de-natal, schlumbergera|Schlumbergera truncata|pendente|i|6|30|m|10|0|e8457a
Dama-da-noite|epiphyllum, rainha-da-noite|Epiphyllum oxypetalum|pendente|i|7|30|m|10|0|f6f2e6
Ripsális|cacto-macarrão, rhipsalis|Rhipsalis baccifera/Rhipsalis sp.|pendente|i|7|30|m|8|0|
Pitaia|pitaya, fruta-do-dragão|Selenicereus undatus/Hylocereus undatus|cacto|p|7|30|m|8|0|f6f2e6
Agave-dragão|agave attenuata, agave-mole|Agave attenuata|roseta|p|15|60|b|3|1|
Pita|agave americana, piteira|Agave americana|roseta|p|20|90|b|0|1|
Areca-bambu|areca, palmeira-areca|Dypsis lutescens|palmeira|i|5|30|a|12|0|
Palmeira-ráfis|ráfis, rhapis|Rhapis excelsa|palmeira|m|6|30|m|5|0|
Palmeira-chamaedorea|camedórea, palmeira-de-salão, chamaedorea elegans|Chamaedorea elegans|palmeira|m|6|30|m|10|0|
Palmeira-bambu|chamaedorea seifrizii, camedórea-bambu|Chamaedorea seifrizii|palmeira|m|5|30|m|10|0|
Fênix|tamareira-anã, phoenix roebelenii|Phoenix roebelenii|palmeira|p|5|30|m|5|0|
Palmeira-leque|livistona, palmeira-leque-da-china|Livistona chinensis|palmeira|p|6|45|m|5|0|
Palmeira-rabo-de-peixe|caryota|Caryota mitis|palmeira|i|5|30|a|10|1|
Cica|sagu-de-jardim, cycas|Cycas revoluta|palmeira|p|10|60|b|0|1|
Zâmia|zamia, palmeira-de-papelão|Zamia furfuracea|palmeira|p|12|60|b|5|1|
Palmeira-imperial|roystonea|Roystonea oleracea|palmeira|p|5|60|m|5|0|
Jerivá|coquinho, syagrus|Syagrus romanzoffiana|palmeira|p|7|60|m|0|0|
Juçara|palmito-juçara, euterpe edulis|Euterpe edulis|palmeira|m|4|45|a|5|0|
Açaizeiro|açaí|Euterpe oleracea|palmeira|p|3|45|a|12|0|
Coqueiro|coco|Cocos nucifera|palmeira|p|5|60|m|12|0|
Palmeira-garrafa|hyophorbe|Hyophorbe lagenicaulis|palmeira|p|7|60|m|10|0|
Árvore-do-viajante|ravenala|Ravenala madagascariensis|palmeira|p|5|45|m|10|0|
Ave-do-paraíso|estrelítzia, strelitzia|Strelitzia reginae|florifera|p|6|30|m|5|0|f28a1e
Estrelítzia-gigante|ave-do-paraíso-branca, strelitzia nicolai|Strelitzia nicolai|folhas-largas|p|6|30|m|5|0|
Helicônia|bananeira-de-jardim, heliconia rostrata|Heliconia rostrata|florifera|p|4|30|a|10|0|d8262e
Helicônia-papagaio|heliconia psittacorum|Heliconia psittacorum|florifera|p|4|30|a|10|0|f07a1a
Alpínia|gengibre-vermelho, alpinia|Alpinia purpurata|florifera|m|4|30|a|10|0|d42a3c
Costus|cana-do-brejo, cana-de-macaco|Costus spiralis/Costus sp.|florifera|m|4|30|a|10|0|e2463b
Bananeira|banana|Musa × paradisiaca/Musa acuminata|folhas-largas|p|4|30|a|10|0|
Bananeira-ornamental|bananeira-vermelha, musa ornata|Musa ornata/Musa coccinea|folhas-largas|p|4|30|a|10|0|
Avenca|cabelo-de-vênus, adiantum|Adiantum raddianum/Adiantum capillus-veneris|samambaia|m|3|30|a|12|0|
Asplênio|ninho-de-passarinho, asplenium|Asplenium nidus|samambaia|m|5|30|a|13|0|
Chifre-de-veado|platicério|Platycerium bifurcatum|samambaia|i|7|30|a|8|0|
Renda-portuguesa|davallia|Davallia fejeensis/Davallia canariensis|samambaia|m|4|30|a|10|0|
Samambaia-azul|phlebodium, polipódio-azul|Phlebodium aureum|samambaia|m|5|30|a|8|0|
Samambaia-preta|rumohra, samambaia-couro|Rumohra adiantiformis|samambaia|m|5|30|m|5|0|
Samambaia-crespa|nephrolepis cordifolia, samambaia-paulista|Nephrolepis cordifolia|samambaia|m|4|30|m|5|0|
Pteris|samambaia-pteris, pteris variegada|Pteris cretica/Pteris ensiformis|samambaia|m|4|30|a|10|0|
Samambaiaçu|xaxim, samambaia-gigante|Dicksonia sellowiana|samambaia|s|4|60|a|0|0|
Aspargo-plumoso|melindre, aspargo-samambaia|Asparagus setaceus/Asparagus plumosus|samambaia|m|5|30|m|5|1|
Aspargo-pendente|aspargo-alfinete, aspargo-rabo-de-gato|Asparagus densiflorus|pendente|m|5|30|m|5|1|
Aspidistra|planta-de-ferro, aspidistra|Aspidistra elatior|folhas-espada|s|10|60|m|3|0|
Neoregélia|bromélia neoregelia|Neoregelia carolinae/Neoregelia sp.|roseta|i|7|30|a|10|0|d1355a
Guzmânia|bromélia guzmania|Guzmania lingulata|florifera|i|7|30|a|12|0|e43a32
Vríesia|bromélia vriesea, espada-de-fogo|Vriesea splendens/Vriesea sp.|florifera|i|7|30|a|12|0|e5462f
Bromélia-prata|aechmea, bromélia-vaso|Aechmea fasciata|florifera|i|7|30|a|10|0|ef7fb0
Bromélia-imperial|alcantarea|Alcantarea imperialis|roseta|p|7|30|m|5|0|
Cravo-do-mato|tillandsia, planta-aérea|Tillandsia stricta/Tillandsia sp.|roseta|i|4|30|a|8|0|c55bb5
Barba-de-velho|tillandsia usneoides, barba-de-pau|Tillandsia usneoides|pendente|i|3|60|a|5|0|
Bromélia-estrela|criptanto, cryptanthus|Cryptanthus bivittatus/Cryptanthus sp.|roseta|i|6|30|a|13|0|
Abacaxi|ananás, abacaxi-ornamental|Ananas comosus|roseta|p|7|30|m|10|0|
Catleia|orquídea cattleya, catléia|Cattleya sp.|florifera|i|5|15|a|12|0|c66ad8
Orquídea-rainha-do-brasil|laelia purpurata, cattleya purpurata|Cattleya purpurata/Laelia purpurata|florifera|i|5|15|a|10|0|e4b3e8
Denfale|dendrobium, olho-de-boneca, dendrobium nobile|Dendrobium nobile/Dendrobium sp.|florifera|i|5|15|m|8|0|e78ad2
Chuva-de-ouro|oncidium, orquídea-dourada|Oncidium sp./Oncidium flexuosum|florifera|i|5|15|m|10|0|f3c623
Vanda|orquídea vanda|Vanda sp.|florifera|i|2|10|a|15|0|7e57c9
Cymbidium|orquídea cymbidium|Cymbidium sp.|florifera|p|5|15|m|5|0|e6c4a0
Epidendro|orquídea-de-chão, epidendrum|Epidendrum sp./Epidendrum radicans|florifera|p|5|15|m|5|0|ef6b22
Miltônia|orquídea-amor-perfeito|Miltonia sp./Miltoniopsis sp.|florifera|i|4|15|a|12|0|cf4c87
Sapatinho|paphiopedilum, orquídea-sapatinho|Paphiopedilum sp.|florifera|m|5|15|a|13|0|7a5a3a
Hibisco|mimo-de-vênus, graxa-de-estudante|Hibiscus rosa-sinensis|florifera|p|3|20|m|5|0|e02f3f
Primavera|buganvília, três-marias, bougainvillea|Bougainvillea spectabilis/Bougainvillea glabra|florifera|p|7|30|b|3|0|d6338c
Ixora|ixora, flor-de-coral|Ixora coccinea/Ixora chinensis|florifera|p|4|30|m|10|0|e8432c
Alamanda|dedal-de-dama, alamanda-amarela|Allamanda cathartica|florifera|p|4|30|m|10|1|f5cf1f
Tumbérgia-azul|tumbérgia, azulzinha|Thunbergia grandiflora|florifera|p|4|30|m|8|0|8a8fe0
Sapatinho-de-judia|tumbérgia-vermelha, thunbergia mysorensis|Thunbergia mysorensis|florifera|p|4|30|m|10|0|c9561f
Jasmim-dos-poetas|jasmim, jasmim-branco|Jasminum polyanthum/Jasminum officinale|florifera|p|4|30|m|3|0|fbf8f2
Jasmim-estrela|falso-jasmim, trachelospermum|Trachelospermum jasminoides|florifera|p|5|30|m|0|0|fbf8f2
Gardênia|jasmim-do-cabo|Gardenia jasminoides|florifera|m|4|30|a|5|1|fbf8ee
Murta|murta-de-cheiro, falsa-murta|Murraya paniculata|arbusto|p|4|30|m|3|0|fbf8f0
Lantana|cambará, camará|Lantana camara|florifera|p|5|30|b|3|1|f4a128
Pingo-de-ouro|duranta|Duranta erecta 'Gold'/Duranta repens|arbusto|p|4|30|m|3|1|
Pentas|estrela-do-egito|Pentas lanceolata|florifera|p|4|20|m|8|0|e2558c
Beijo-pintado|maria-sem-vergonha, impatiens|Impatiens walleriana|florifera|m|3|20|a|10|1|f0538a
Vinca|boa-noite, maria-sem-vergonha-de-jardim|Catharanthus roseus|florifera|p|5|30|m|8|1|e85aa0
Petúnia|petunia|Petunia × atkinsiana/Petunia hybrida|florifera|p|3|15|m|5|0|a450c8
Cravo-de-defunto|tagetes, cravo-amarelo|Tagetes erecta/Tagetes patula|florifera|p|4|30|m|5|1|f39b14
Zínia|zinnia, capitão|Zinnia elegans|florifera|p|4|30|m|8|0|e8433b
Girassol|girassol|Helianthus annuus|florifera|p|3|20|m|5|0|f6c20c
Crisântemo|margarida-de-vaso|Chrysanthemum × morifolium|florifera|p|4|20|m|3|1|f2d23a
Gérbera|margarida-africana|Gerbera jamesonii|florifera|p|4|20|m|5|0|ee5a2a
Gerânio|pelargônio, malva-de-cheiro|Pelargonium × hortorum|florifera|p|5|20|b|3|1|e43a4c
Cravina|cravo, dianthus|Dianthus chinensis/Dianthus caryophyllus|florifera|p|4|20|m|0|1|e2558c
Lavanda|alfazema|Lavandula angustifolia/Lavandula dentata|arbusto|p|6|45|b|0|1|9a7bd1
Sálvia-vermelha|salvia splendens, alegria-dos-jardins|Salvia splendens|florifera|p|3|20|m|8|0|d72a2a
Agapanto|lírio-africano|Agapanthus africanus/Agapanthus praecox|florifera|p|5|30|m|0|1|7b95e0
Lírio-de-um-dia|hemerocale, hemerocallis|Hemerocallis fulva/Hemerocallis sp.|florifera|p|4|30|m|0|1|f08a1e
Amarílis|açucena, hippeastrum|Hippeastrum hybridum/Hippeastrum sp.|florifera|p|6|30|m|8|1|d8283a
Moreia|dietes, íris-da-praia|Dietes bicolor/Dietes iridioides|capim|p|5|45|m|0|0|f5f0c0
Clívia|clivia|Clivia miniata|florifera|m|6|30|m|5|1|f07a20
Azaleia|azálea|Rhododendron simsii/Rhododendron indicum|florifera|m|3|30|a|0|1|e45a9a
Camélia|camelia|Camellia japonica|florifera|m|4|30|a|0|0|d8284a
Hortênsia|hydrangea|Hydrangea macrophylla|florifera|m|2|20|a|0|1|7d9fe6
Bela-emília|plumbago, jasmim-azul|Plumbago auriculata|florifera|p|5|30|m|3|0|a8c4ef
Quaresmeira|tibouchina|Pleroma granulosum/Tibouchina granulosa|arvore|p|5|45|m|3|0|
Manacá-da-serra|manacá|Pleroma mutabile/Tibouchina mutabilis|arvore|p|5|45|m|3|0|
Espirradeira|oleandro, nerium|Nerium oleander|florifera|p|6|30|b|0|1|e86b9a
Ipê-amarelo|ipê|Handroanthus chrysotrichus/Handroanthus albus|arvore|p|7|60|m|0|0|
Ipê-roxo|ipê-rosa|Handroanthus impetiginosus|arvore|p|7|60|m|0|0|
Jasmim-manga|plumeria, flor-de-noiva|Plumeria rubra|arvore|p|8|45|b|8|1|
Resedá|extremosa, lagerstroemia|Lagerstroemia indica|arvore|p|6|45|m|0|0|
Pau-brasil|pau-brasil|Paubrasilia echinata/Caesalpinia echinata|arvore|p|7|60|m|5|0|
Onze-horas|portulaca|Portulaca grandiflora|florifera|p|5|30|b|5|0|f05a8a
Dipladênia|mandevila, mandevilla|Mandevilla sanderi/Mandevilla × amabilis|florifera|p|4|20|m|8|1|e83a6a
Lágrima-de-cristo|clerodendro|Clerodendrum thomsoniae|florifera|i|4|30|m|10|0|d8283a
Cipó-de-são-joão|flor-de-são-joão|Pyrostegia venusta|florifera|p|6|45|m|0|0|f37a1a
Cróton|croton|Codiaeum variegatum|arbusto|p|4|30|m|12|1|
Coleus|cóleus, tapete-de-rainha|Coleus scutellarioides/Plectranthus scutellarioides/Solenostemon scutellarioides|arbusto|i|3|20|m|10|0|
Planta-batom|aeschynanthus|Aeschynanthus radicans|pendente|i|5|30|a|15|0|d8283a
Peixinho|nematanthus, planta-peixinho|Nematanthus wettsteinii/Nematanthus sp.|pendente|i|5|30|m|10|0|f07a20
Columeia|columnea, peixinho-dourado|Columnea gloriosa/Columnea sp.|pendente|i|5|30|a|15|0|e8432c
Grama-preta|ophiopogon|Ophiopogon japonicus|capim|m|5|60|m|0|0|
Liríope|barba-de-serpente, liriope|Liriope muscari|capim|m|5|60|m|0|0|9a7bd1
Grama-esmeralda|zoysia|Zoysia japonica|capim|p|3|60|m|0|0|
Grama-batatais|paspalum|Paspalum notatum|capim|p|4|60|m|0|0|
Grama-são-carlos|axonopus|Axonopus compressus|capim|m|3|60|m|0|0|
Grama-santo-agostinho|stenotaphrum|Stenotaphrum secundatum|capim|m|3|60|m|0|0|
Capim-do-texas|pennisetum, capim-chorão|Cenchrus setaceus/Pennisetum setaceum|capim|p|5|60|b|0|0|
Amendoim-forrageiro|grama-amendoim|Arachis repens/Arachis pintoi|capim|p|4|60|m|5|0|f5cf1f
Papiro|papiro-egípcio|Cyperus papyrus|capim|p|2|30|a|8|0|
Sombrinha-chinesa|cyperus, guarda-chuva|Cyperus alternifolius/Cyperus involucratus|capim|m|2|30|a|8|0|
Mini-papiro|papiro-anão|Cyperus haspan|capim|p|2|30|a|8|0|
Hortelã|menta, hortelã-pimenta|Mentha spicata/Mentha × piperita|arbusto|m|2|20|m|5|1|
Salsinha|salsa|Petroselinum crispum|arbusto|p|2|20|m|3|1|
Cebolinha|cebolinha-verde|Allium fistulosum/Allium schoenoprasum|capim|p|2|20|m|3|1|
Coentro|coriandro|Coriandrum sativum|arbusto|p|2|20|m|5|0|
Orégano|orégano|Origanum vulgare|arbusto|p|5|30|b|0|1|
Tomilho|timo|Thymus vulgaris|arbusto|p|5|45|b|0|0|
Sálvia|sálvia-comum|Salvia officinalis|arbusto|p|5|45|b|0|0|
Capim-limão|capim-santo, capim-cidreira, cidreira|Cymbopogon citratus|capim|p|4|30|m|5|1|
Melissa|erva-cidreira|Melissa officinalis|arbusto|m|3|30|m|0|1|
Erva-cidreira-de-arbusto|lípia, falsa-melissa|Lippia alba|arbusto|p|4|30|m|5|0|
Boldo|boldo-brasileiro, falso-boldo|Plectranthus barbatus/Coleus barbatus|arbusto|p|4|30|m|5|0|
Boldo-miúdo|boldo-gambá|Plectranthus ornatus/Coleus comosus|arbusto|p|4|30|m|5|0|
Manjericão-roxo|alfavaca|Ocimum basilicum 'Purpurascens'|arbusto|p|2|20|m|12|0|
Pimenteira|pimenta, pimenta-dedo-de-moça, pimenta-malagueta|Capsicum annuum/Capsicum frutescens/Capsicum baccatum|arbusto|p|2|20|m|10|1|
Tomate-cereja|tomateiro|Solanum lycopersicum|arbusto|p|2|15|m|10|1|
Alface|alface|Lactuca sativa|roseta|m|1|15|m|5|0|
Morango|morangueiro|Fragaria × ananassa|roseta|p|2|15|m|0|0|
Gengibre|gengibre|Zingiber officinale|folhas-espada|m|4|30|a|12|0|
Açafrão-da-terra|cúrcuma|Curcuma longa|folhas-largas|m|4|30|a|12|0|
Ora-pro-nóbis|carne-de-pobre|Pereskia aculeata|arbusto|p|6|30|m|5|0|
Limoeiro|limão-taiti, limão-siciliano|Citrus limon/Citrus × latifolia/Citrus latifolia|arvore|p|3|30|m|3|1|
Laranjeira|laranja|Citrus sinensis|arvore|p|3|30|m|3|1|
Kinkan|laranjinha-japonesa|Citrus japonica/Fortunella margarita|arvore|p|3|30|m|0|1|
Pitangueira|pitanga|Eugenia uniflora|arvore|p|4|45|m|0|0|
Jabuticabeira|jabuticaba|Plinia cauliflora/Myrciaria cauliflora|arvore|p|3|45|a|3|0|
Goiabeira|goiaba|Psidium guajava|arvore|p|4|45|m|3|0|
Aceroleira|acerola|Malpighia emarginata|arvore|p|3|30|m|5|0|
Romãzeira|romã|Punica granatum|arvore|p|5|45|b|0|0|
Amoreira|amora|Morus nigra|arvore|p|4|45|m|0|0|
Mamoeiro|mamão|Carica papaya|arvore|p|3|30|m|10|0|
Mangueira|manga|Mangifera indica|arvore|p|5|60|m|5|0|
Oliveira|azeitona|Olea europaea|arvore|p|7|60|b|0|0|
Abacateiro|abacate|Persea americana|arvore|p|5|60|m|3|0|
Cafeeiro|café|Coffea arabica|arbusto|m|4|30|m|8|0|f8f6ef
Bonsai de ficus|bonsai, ficus retusa|Ficus retusa|arvore|i|3|30|m|10|1|
`;
  // Nomes a mais das espécies da base antiga (ids mantidos), para a busca achar
  const BASE = { "monstera-deliciosa": [["monstera", "costela de adão"], []], "zamioculcas-zamiifolia": [["zz", "planta zz"], []],
    "sansevieria-trifasciata": [["sansevieria", "língua-de-sogra"], ["Sansevieria trifasciata"]], "epipremnum-aureum": [["pothos", "jiboia-neon", "jiboia-limão"], ["Scindapsus aureus"]],
    "spathiphyllum-wallisii": [["espatifilo", "bandeira-branca"], []], "chlorophytum-comosum": [["gravatinha", "planta-aranha"], []],
    "ficus-lyrata": [["ficus lira"], []], "phalaenopsis": [["orquídea", "falenópsis"], []], "aloe-vera": [["aloe"], ["Aloe barbadensis"]],
    "suculentas": [["suculentas", "echeveria"], []], "manjericao": [["alfavaca", "basílico"], []], "alecrim": [[], ["Rosmarinus officinalis"]],
    "samambaia": [["samambaia-de-boston", "nephrolepis"], ["Nephrolepis exaltata 'Bostoniensis'"]], "calathea": [["calathea", "maranta"], ["Calathea sp."]],
    "rosa": [["rosa", "rosa-de-jardim", "mini-rosa"], []], "buxinho": [["buxus", "buxo"], []] };
  for (const e of JD.especies) if (BASE[e.id]) { e.apelidos = BASE[e.id][0]; e.sinonimos = BASE[e.id][1]; }
  const LUZ = { s: "sombra", m: "meia-sombra", i: "luz indireta", p: "sol pleno" };
  const UMID = { b: "baixa", m: "média", a: "alta" };
  const COR = { "folhas-largas": 0x2f7f4a, "folhas-espada": 0x3f7f3e, pendente: 0x4f9f4a, roseta: 0x7fae8a, arbusto: 0x3f8f45, arvore: 0x2f6f3a,
    capim: 0x6faf4a, cacto: 0x5f9a5a, florifera: 0x3f8f50, palmeira: 0x3f8f45, samambaia: 0x3c9a4a };
  const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const ja = new Set(JD.especies.map((e) => e.cient.toLowerCase()));
  for (const linha of L.split("\n")) {
    const c = linha.split("|");
    if (c.length < 11) continue;
    const [nome, outros, cients, forma, luz, rega, adubo, umid, tMin, tox, flor] = c.map((x) => x.trim());
    const [cient, ...sinonimos] = cients.split("/").map((x) => x.trim());
    if (ja.has(cient.toLowerCase())) continue;
    ja.add(cient.toLowerCase());
    const e = { id: "c-" + slug(cient), nome, cient, sinonimos, apelidos: outros ? outros.split(",").map((x) => x.trim()) : [],
      emoji: JD.FORMAS[forma] || "🌿", luz: LUZ[luz], rega: +rega, adubo: +adubo, umidade: UMID[umid], tMin: +tMin, toxica: tox === "1",
      cor: COR[forma] || 0x3f9f5a, forma };
    if (flor) e.corFlor = parseInt(flor, 16);
    JD.especies.push(e);
  }
})();

// ---------- Busca tolerante a acento e erro de digitação ----------
// "Philodendrum spirictu santis" acha o Philodendron spiritus-sancti; "costela adao" acha a costela-de-adão.
JD.busca = {
  // tira acento, caixa e pontuação; aproxima a grafia (ph = f, y = i, ct = t, letras dobradas)
  norm(s) {
    return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/ph/g, "f").replace(/th/g, "t").replace(/y/g, "i").replace(/w/g, "v").replace(/k/g, "c").replace(/ct/g, "t")
      .replace(/([a-z])\1+/g, "$1").replace(/[^a-z0-9]+/g, " ").trim();
  },
  palavras(s) { return this.norm(s).split(" ").filter(Boolean); },
  dist(a, b) { // Levenshtein com teto (para cedo quando já passou do limite)
    if (Math.abs(a.length - b.length) > 2) return 9;
    let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let menor = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(ant[j] + 1, cur[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < menor) menor = cur[j];
      }
      if (menor > 2) return 9;
      ant = cur;
    }
    return ant[b.length];
  },
  // pontos de um termo contra uma palavra: 4 igual, 3 começo, 2 contém, 1 parecido (erro de digitação)
  pontos(t, w) {
    if (w === t) return 4;
    if (w.startsWith(t)) return 3;
    if (t.length >= 3 && w.includes(t)) return 2;
    const tol = t.length >= 6 ? 2 : t.length >= 4 ? 1 : 0;
    if (!tol) return 0;
    const d = Math.min(this.dist(t, w), w.length > t.length ? this.dist(t, w.slice(0, t.length)) : 9);
    return d <= tol ? 1 : 0;
  },
  indice(e) {
    if (!e._busca) {
      const nomes = [e.nome, ...(e.apelidos || [])].join(" "), cients = [e.cient, ...(e.sinonimos || [])].join(" ");
      e._busca = { palavras: [...new Set(this.palavras(nomes + " " + cients))], inteiro: [this.norm(e.nome), this.norm(e.cient), ...(e.apelidos || []).map((x) => this.norm(x)), ...(e.sinonimos || []).map((x) => this.norm(x))] };
    }
    return e._busca;
  },
  // Devolve as espécies mais parecidas com o texto, melhores primeiro
  especies(texto, limite = 40) {
    const q = this.norm(texto);
    if (!q) return [];
    const termos = q.split(" ").filter((t, i, a) => t.length > 2 || a.length === 1);
    if (!termos.length) return [];
    const res = [];
    for (const e of JD.especies) {
      const ix = this.indice(e);
      let soma = 0, ok = true;
      for (const t of termos) {
        let m = 0;
        for (const w of ix.palavras) { const p = this.pontos(t, w); if (p > m) m = p; if (m === 4) break; }
        if (!m) { ok = false; break; }
        soma += m;
      }
      if (!ok) continue;
      if (ix.inteiro.some((s) => s === q)) soma += 10; else if (ix.inteiro.some((s) => s.startsWith(q))) soma += 5;
      res.push([soma, e]);
    }
    return res.sort((a, b) => b[0] - a[0] || a[1].nome.localeCompare(b[1].nome, "pt")).slice(0, limite).map((x) => x[1]);
  },
  // Espécie do catálogo pelo nome científico (aceita sinônimo e pequenas diferenças de grafia)
  porCientifico(nome) {
    const q = this.norm(nome);
    if (!q) return null;
    const ex = JD.especies.find((e) => this.indice(e).inteiro.includes(q) && (this.norm(e.cient) === q || (e.sinonimos || []).some((s) => this.norm(s) === q)));
    if (ex) return ex;
    const [g, s] = q.split(" ");
    if (!s || /^sp$/.test(s)) return null;
    return JD.especies.find((e) => [e.cient, ...(e.sinonimos || [])].some((c) => { const [g2, s2] = this.norm(c).split(" "); return g2 === g && s2 && this.dist(s, s2) <= 1; })) || null;
  },
};
