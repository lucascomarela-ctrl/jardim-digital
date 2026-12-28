# 🌿 Jardim Digital

App de bolso para cuidar do próprio jardim: a pessoa fotografa as plantas e os ambientes da casa
(cômodos, varanda, quintal) e o app monta **ficha técnica de cada planta**, um **mapa 3D do jardim**,
**calendário de rega e adubação ajustado ao clima local** e um **diagnóstico** de saúde e de local —
tudo gamificado (XP, níveis, sequência de regas, conquistas).

> Repositório pensado para evoluir conversando com o Claude: cada ajuste é pedido no chat do
> projeto e vira commit aqui. Veja [CLAUDE.md](CLAUDE.md).

## O que já existe (v0.1)

| Área | Situação |
|---|---|
| PWA instalável no celular (abre offline) | ✅ (atualiza sozinho; versão em Ajustes; ficha da planta abre na hora, com miniaturas nas listas) |
| Logo e ícones para tela inicial (iPhone, Android) e favicon | ✅ |
| Cadastro de plantas por foto, com ficha técnica | ✅ (IA real via Supabase; modo demo como reserva; botão "Nova" flutuante na lista) |
| Ambientes (cômodos/varanda) com luz, orientação e dimensões | ✅ |
| Mapa 3D do jardim (Three.js) com plantas coloridas pela saúde | ✅ |
| Clima do local (Open-Meteo, sem chave) + localização | ✅ |
| Motor de rega: frequência por espécie × clima × vaso × ambiente | ✅ |
| Agenda do dia (regar / adubar) e registro de cuidados | ✅ |
| Gamificação: XP, níveis, sequência, conquistas | ✅ |
| Diagnóstico de local e de saúde por foto | ✅ via IA (Supabase) |
| Leitura do rótulo do adubo por foto (NPK, dose) | ✅ via IA (Supabase) |
| Localização (GPS) e direção da câmera (bússola) gravadas em cada foto | ✅ |
| Horas de sol direto pela posição solar (hoje, 21/06 e 21/12) | ✅ (sem obstáculos) |
| Várias fotos por planta (inteira, várias folhas de perto, local e luz) e diagnóstico com todas | ✅ |
| Várias fotos por ambiente: IA refina medidas, janelas e móveis do modelo 3D | ✅ |
| Miniatura 3D no formato da espécie (folhas largas, espada, pendente, roseta, palmeira…) | ✅ |
| Rega, adubo e poda ficam pendentes até a pessoa registrar | ✅ |
| Sem zoom do iPhone ao tocar nos campos de texto | ✅ |
| Login (e-mail e senha) e dados salvos no servidor, sincronizados entre aparelhos | ✅ (Supabase Auth + Storage) |
| Esqueci a senha e troca de senha | ✅ (e-mail próprio pelo Resend; o link só gasta o código depois do toque) |
| Supabase não pausa por falta de uso (consulta automática 2x por semana pelo GitHub Actions) | ✅ |
| Cadastro de planta sem rolagem lateral no iPhone e Salvar com aviso de erro e nova tentativa | ✅ |
| Distância da planta até a janela ou fonte de luz: estima a luz e o sol direto que chegam nela e entra na rega, nos alertas e no diagnóstico | ✅ |
| Jardim 3D como planta da casa: cômodos encostados com paredes, portas e janelas, pisos por tipo de cômodo, móveis e sol pela hora | ✅ |
| Miniaturas 3D por espécie (costela-de-adão recortada, espada listrada, jiboia pendente, orquídea com haste…) e vaso pelo material e diâmetro | ✅ |
| Casa montada pelas fotos: uma foto por parede de cada cômodo; a IA mede, acha janelas e portas e liga os cômodos pelas portas; bússola orienta as paredes | ✅ (leitura real depende do deploy da função) |
| Planta da casa precisa: foto da planta baixa lida pela IA, editor 2D (medidas, portas e janelas por parede) e norte pela bússola | ✅ (leitura pela IA depende do deploy da função) |
| Aviso diário às 8h no celular com as regas, os adubos e as tarefas do diagnóstico (no iPhone, com o app na tela de início) | ✅ |
| Reanalisar com IA usando todas as fotos da planta, com histórico dos diagnósticos | ✅ |
| Diagnóstico usa as fotos já enviadas (marcadas na tela, até 12), fotos novas opcionais | ✅ |
| Comentário opcional na tela Examinar: a IA usa o relato no diagnóstico e responde a ele | ✅ |
| Diagnóstico organizado: veredito, problemas ligando sinal, causa e ação com prazo, dados medidos, o que está bem e riscos | ✅ |
| Chat da planta altera os dados pedidos (espécie, ambiente, vaso, luz, cuidados), com Desfazer e confirmação para trocar a espécie | ✅ |
| Cadastro com todas as fotos de uma vez, identificação pela planta e pelas folhas e primeiro diagnóstico ao salvar | ✅ (várias fotos na identificação dependem da publicação da função) |
| Diagnóstico em segundo plano (fila, retomada ao reabrir) e fotos noturnas reconhecidas pelo horário e pelo sol | ✅ |
| Cadastro pré-preenchido (ambiente, luz e vaso) pelas outras plantas e pelas fotos | ✅ |
| Chat com a IA por planta (dúvidas, fotos, contexto da planta, conversa sincronizada) | ✅ (precisa da publicação nova do servidor) |
| Janelas fecham arrastando para baixo (alça no topo, pergunta antes de descartar dados) | ✅ |
| Espécie por busca em catálogo de ~300 plantas (sem acento, tolera erro de digitação) e espécie fora do catálogo com ficha pela IA | ✅ |
| Identificação com candidatos quando há dúvida (Pl@ntNet + IA nas mesmas fotos) | ✅ (depende da publicação da função) |
| Editar dados da planta (espécie, apelido, ambiente, vaso, últimos cuidados) com recálculo e novo diagnóstico | ✅ |
| Apelido acompanha a espécie escolhida (cadastro, Editar e chat), sem trocar apelido próprio | ✅ |
| Ponto de partida da agenda (última rega por cômodo, adubo espalhado em 2 semanas), Hoje agrupado por cômodo e ações do diagnóstico como tarefas | ✅ |
| Plantas com busca, filtros, agrupamento por local, rega e adubo, e seleção para registrar cuidados ou mover várias de uma vez | ✅ |
| Desfazer em todo registro de cuidado | ✅ |
| Rega que aprende o ritmo de cada planta ("Ainda úmida" adia e alonga, regar antes encurta) e datas de cuidado por toque | ✅ |
| Ficha com um botão Examinar (fotos salvas + novas) e Perguntar no topo, cuidados com botão e luz e histórico recolhidos | ✅ |
| Cadastro curto: local e vaso sugeridos recolhidos com resumo de uma linha; Salvar espera a identificação sozinho | ✅ |
| Linha do tempo de fotos com curva de saúde e lembrete de foto nova a cada 30 dias | ✅ |
| Quatro abas (Hoje, Plantas, Casa, Perfil); clima aberto pelo Hoje e leitura do adubo no cartão Adubar | ✅ |
| Foto rápida: reconhece qual planta da casa é, guarda a foto e atualiza o diagnóstico; planta nova abre o cadastro com a foto | ✅ |
| Cabeçalho fixo respeitando a área do relógio do iPhone e telas sem cortes a 320 px | ✅ |
| Conversa com a IA a partir do diagnóstico (geral ou por problema) e chat em tela cheia que continua a conversa anterior com resumo | ✅ |
| Entrar com Google e confirmação por e-mail (conta única com Treino e Prumo) | 🔧 código pronto, falta ligar no painel (`docs/CONTA-UNICA.md`) |
| Reconstrução 3D real a partir de fotos (profundidade) | ⏳ roadmap |

## Como abrir

1. **Só olhar:** abra `app/index.html` no Chrome/Edge (modo demo). Para testar como site: `perl tools/servir.pl 8765 app` no Git Bash e abra http://localhost:8765.
2. **Publicado:** ao subir para o GitHub, o workflow `.github/workflows/deploy.yml` publica o app no
   GitHub Pages e (se houver os segredos) o servidor de IA no Supabase (ou o Worker na Cloudflare).
3. **Ligar a IA:** siga [docs/LIGAR-IA.md](docs/LIGAR-IA.md) e cole a URL do servidor em ⚙️ Ajustes.

## Estrutura

```
app/            PWA (HTML + JS puro, sem build — abre direto no navegador)
  js/db.js          armazenamento local (IndexedDB)
  js/especies.js    base de espécies (necessidades de luz, água, adubo)
  js/clima.js       Open-Meteo + geolocalização
  js/sensores.js    GPS e bússola na hora da foto (e EXIF de fotos da galeria)
  js/magnetico.js   declinação magnética (WMM2025): norte da bússola → norte verdadeiro
  js/sol.js         posição do sol e horas de sol direto por direção
  js/rega.js        motor de rega e adubação
  js/ia.js          chamadas ao Worker (identificar, diagnosticar, ler adubo, analisar ambiente)
  js/sync.js        conta e sincronização com o servidor (fotos enviadas uma vez, pelo hash)
  js/casa.js        planta da casa: encaixe dos cômodos, portas, paredes, janelas e norte
  js/texturas.js    texturas desenhadas no aparelho (pisos, terra, barro, folhas, flores)
  js/moveis.js      móveis montados em peças (sofá, cama, mesa, estante, bancada…)
  js/plantas3d.js   miniaturas por espécie e vasos
  js/jardim3d.js    cena 3D (Three.js): luz, sombras, câmera, gestos e modos
  js/vistoria.js    vistoria por fotos: uma foto por parede, leitura pela IA e casa montada pelas portas
  js/editorCasa.js  editor da planta da casa (vista de cima): foto da planta baixa, aberturas e norte
  js/gamificacao.js XP, níveis, conquistas
  js/app.js         telas e navegação
supabase/       Edge Function "ia" (servidor principal) e o núcleo compartilhado em functions/_shared
worker/         mesmo servidor como Cloudflare Worker (alternativa)
docs/           arquitetura, custos de IA, roadmap
```

## Stack (tudo open source ou com camada gratuita)

- **Front:** HTML/CSS/JS puro + [Three.js](https://threejs.org) (MIT), PWA com service worker.
- **Clima:** [Open-Meteo](https://open-meteo.com) — gratuito, sem chave, inclui evapotranspiração (ET0).
- **Endereço ↔ coordenada:** geocoding do Open-Meteo e [Nominatim/OpenStreetMap](https://nominatim.org).
- **Identificação de espécie:** [Pl@ntNet API](https://my.plantnet.org) — 500 identificações/dia grátis.
- **Ficha técnica, diagnóstico, leitura de adubo e de ambiente:** Claude Haiku 5.5 (visão), ~US$ 0,0003 por foto.
- **Hospedagem:** GitHub Pages (app) + Supabase Edge Functions (plano grátis; Cloudflare Workers como alternativa).
