# Arquitetura

```
 Celular (PWA)                                   Cloudflare Worker            Serviços
 ┌─────────────────────────────┐   fotos (≤1024px) ┌──────────────────┐
 │ Telas: Hoje · Plantas ·     │ ────────────────▶ │ /identificar     │──▶ Pl@ntNet (espécie)
 │ Jardim 3D · Clima · Perfil  │                   │ /ficha           │──▶ Claude Haiku 5.5
 │                             │ ◀──────────────── │ /diagnostico     │──▶ Claude Haiku 5.5
 │ IndexedDB: plantas,         │     JSON          │ /adubo           │──▶ Claude Haiku 5.5
 │ ambientes, eventos, fotos   │                   │ /ambiente        │──▶ Claude Haiku 5.5
 │                             │                   │ /chat            │──▶ Claude Haiku 5.5
 │                             │                   └──────────────────┘
 │ clima.js ──────────────────────────────────────────────────────────────▶ Open-Meteo (direto)
 └─────────────────────────────┘
```

## Modelo de dados (IndexedDB `jardim-digital`)

| Store | Campos principais |
|---|---|
| `ambientes` | id, nome, tipo (sala, quarto, varanda, quintal…), interno, orientacao (N/S/L/O), luz (sombra/meia/indireta/sol), largura, profundidade, foto, analiseIA, fotos[], fotoGeo, modelo {peDireitoM, janelas[], objetos[]} |
| `plantas` | id, apelido, especieId, nomeCientifico, ambienteId, pos {x,z}, vaso {diametroCm, material, drenagem}, foto, ficha, saude (0–100), criadoEm, fotos[], fotoGeo, diagnostico {saude, resumo, urgencia, evolucao, problemas[] {titulo, gravidade, sinal, base, causa, certeza, acao, quando}, riscos[], pontosBons[], medidas, sinais, causasProvaveis, acoes (derivados de problemas), comentario? (da pessoa, tela Examinar), respostaComentario?, data, fotos, fotosIds}, diagnosticos[] (anteriores, até 10) |
| `eventos` | id, plantaId, tipo (rega, adubo, poda, replantio, foto, diagnostico, mudanca, chat), data, detalhe, geo (fotos e diagnósticos). No `chat`: papel (eu/ia), texto, fotos[], criadoEm (ordem da conversa); alterações feitas: alteracoes[], antes, eventosCriados, desfeito, especiePendente |
| `adubos` | id, nome, npk, tipo (químico/orgânico), dose, foto |
| `perfil` | xp, nivel, sequencia, conquistas, local {lat, lon, cidade}, workerUrl |
| `cacheFichas` | nomeCientifico → ficha da IA (evita pagar duas vezes). Só no aparelho: `JD.app.aquecerFichas` preenche em segundo plano ao abrir o app e a ficha da planta nunca espera por ela (`JD.app.fichaDa`) |
| `kv` `mini:<assinatura>` | miniatura de 300 px de cada foto (`js/miniaturas.js`, `JD.mini.attrs`), só no aparelho, fora da sincronização e do backup |

`fotos[]` (desde 04/12/2026): `{ id, img, tipo, geo, data }`, até 12 por planta ou ambiente. Tipos de planta: inteira, folhas, local; de ambiente: geral, janela, parede, piso. `foto` e `fotoGeo` continuam como capa (`JD.app.atualizarCapa`); dados antigos só com `foto` viram a primeira da lista (`JD.app.fotosDe`).
Cuidados: sem evento de rega ou adubo a planta fica pendente (próxima = hoje); nada é contado a partir de `criadoEm`.

`fotoGeo` / `geo` (opcional, desde 04/12/2026): `{ lat, lon, precisaoM, rumo, rumoMag, declinacao, inclinacao, norteVerdadeiro, fonte: "sensores" | "exif" | "cidade", quando }`.
`rumo` é para onde a câmera traseira apontava, em graus a partir do norte verdadeiro. Não precisou subir `DB_VERSAO`: são campos novos e opcionais.

## Localização, bússola e sol (`js/sensores.js`, `js/magnetico.js`, `js/sol.js`)

- Ao abrir uma tela com foto (planta nova, diagnóstico, ambiente), o app liga o GPS (`watchPosition`) e a bússola, e desliga ao fechar a tela.
- Bússola: Android usa `deviceorientationabsolute` e calcula o rumo da câmera traseira pelos ângulos alpha/beta/gamma (fórmula da especificação W3C). iPhone usa `webkitCompassHeading` e exige `DeviceOrientationEvent.requestPermission()` dentro de um toque; se não der, aparece o botão "Ativar bússola".
- A leitura guardada é a do toque na área da foto (a pessoa aponta para a planta e toca). Foto da galeria (arquivo com mais de 3 min) não usa o sensor de agora: só o GPS e a direção do EXIF, se o arquivo tiver.
- A bússola mede o norte magnético. `JD.magnetico.declinacao()` usa o modelo WMM2025 (válido até 2029) para converter ao norte verdadeiro; em Vila Velha a diferença é de cerca de 24°.
- `JD.sol.exposicao(geo)` calcula, pela posição do sol (fórmulas da NOAA, passo de 5 min), as horas de sol direto hoje, em 21/06 e em 21/12 para dois lados: a frente da planta (lado que aparece na foto, virado para a câmera) e o fundo (para onde a câmera aponta). Para ambientes, conta o sol que entra pela janela. Não considera prédios, muros e beirais.
- No ambiente, o rumo da câmera preenche "Janela voltada para" (vale mais que o palpite da IA). No diagnóstico, as horas de sol vão junto para a IA como `ambiente.solDiretoEstimado`.

## Motor de rega (`js/rega.js`)

Intervalo base da espécie (dias) × fatores:

- **Clima:** ET0 média dos próximos 3 dias (Open-Meteo) vs referência 4 mm/dia → mais calor/vento, intervalo menor.
- **Chuva:** planta em ambiente externo e chuva prevista ≥ 5 mm → adia a rega.
- **Vaso:** barro seca mais rápido (×0,85), vaso pequeno < 15 cm (×0,8), sem drenagem gera alerta.
- **Ambiente:** interno reduz a demanda (×1,2 no intervalo); sol pleno aumenta (×0,85).
- **Estação:** adubação só na primavera/verão para a maioria das espécies (hemisfério pela latitude).

Resultado: próxima data de rega/adubo de cada planta, e a lista "Hoje" com as ações agrupadas.

## Mapa 3D (`js/jardim3d.js`)

- v0.1: cada ambiente é um "piso" com as dimensões informadas (ou estimadas pela IA a partir da foto),
  paredes baixas, uma seta do sol pela orientação. Cada planta é um vaso + copa, cor da copa pela saúde.
  Toque na planta abre a ficha; arrastar no modo edição muda a posição.
- Desde 04/12/2026: a miniatura de cada planta segue `especie.forma` (11 formatos, ver `JD.FORMAS`), com a cor das folhas e das flores e sorteio com semente no id (a mesma planta sai sempre igual). Janelas (painel azul) e móveis (caixas cinza) vêm de `ambiente.modelo`, estimado pela IA com várias fotos; "fundo" é a parede que aparece de frente na foto de visão geral.
- Desde 12/12/2026 a cena virou a planta da casa (`js/casa.js`). Cada ambiente pode ter `casa: {x, z}` (centro fixado ao arrastar no modo Cômodos; ao soltar, todos os cômodos ficam fixos para os outros não pularem) e `vizinho: {id, lado}` (formulário do ambiente). Sem isso, o arranjo automático testa encostar cada cômodo em cada lado dos já colocados e escolhe o mais compacto, com a sala no centro e varanda ou quintal na frente. Portas nascem sozinhas onde dois cômodos dividem 0,7 m ou mais de parede: porta comum entre internos, porta de vidro de correr entre interno e externo, vão aberto entre externos. Paredes têm 12 cm e pé-direito de 2,6 m; a fachada virada para a câmera abaixa sozinha e as divisórias ficam a 1,1 m. O norte da casa sai do cômodo principal: a janela dele fica voltada para a `orientacao` informada; os outros cômodos sem modelo da IA ganham uma janela na fachada mais próxima da orientação deles. O sol vem de `JD.sol.posicao` no local do perfil, na hora do controle deslizante.
- Vistoria (`js/vistoria.js`, caminho principal): fotos de cada parede com o rumo da bússola vão para a rota `vistoria`, que devolve uma leitura por foto (largura da parede, aberturas com `levaPara` = id do cômodo, móveis). O lado de cada foto sai do rumo e do `perfil.casaNorte` (se ainda não houver norte, a 1ª foto com bússola vira a parede de cima); sem bússola vale a ordem (fundo, direita, frente, esquerda). `montarCasa` parte da sala e encosta cada vizinho do lado da porta que leva a ele, alinhando as portas, e grava `ambiente.casa`. `ambiente.vistoria = { data, paredes [{ lado, rumo, larguraM }] }`.
- Levantamento (`js/editorCasa.js`): `ambiente.aberturas = [{ parede: fundo|frente|esquerda|direita, tipo: janela|porta|vidro, posicao 0..1, larguraM, alturaM, peitorilM }]` (fundo = parede de cima no desenho; posição como em `janelasModelo`). Com `aberturas` definido o cômodo não recebe porta automática nem janela padrão (`JD.casa.explicitas`). `perfil.casaNorte` guarda o norte medido (graus do vetor norte a partir da parede de cima, sentido horário) e vence o norte deduzido. A IA lê a planta baixa pela rota `plantaCasa` (coordenadas do canto superior esquerdo, z para baixo).
- Plantas: `js/plantas3d.js` escolhe um modelo por espécie (`modeloDe`: campo opcional `especie.modelo3d`, nome científico ou `forma`). Folhas são cartões curvos com textura desenhada em canvas (`js/texturas.js`), com sombra recortada (`customDepthMaterial`). Vaso por material (plástico, barro, cerâmica, canteiro) e diâmetro do cadastro, com exagero visual de 1,4×. Saúde abaixo de 80 amarela e murcha as folhas.
- Desempenho: cada planta, cada trecho de parede e os móveis de cada cômodo viram uma malha por material (`JD.jardim3d.fundir`), e a cena só redesenha quando a câmera ou algo muda (os anéis de rega pulsam). Um único `WebGLRenderer` é reaproveitado entre as telas.
- Futuro: profundidade por foto (Depth Anything) ou varredura com LiDAR/WebXR para gerar o volume real.

## Gamificação (`js/gamificacao.js`)

XP por cuidado registrado (rega 10, adubo 20, replantio 40, foto de acompanhamento 15, diagnóstico 15),
níveis com nomes de jardinagem (Semente → Broto → Muda → … → Mestre Jardineiro), sequência de dias
cumprindo a agenda, e conquistas.

## Conta e sincronização (`js/sync.js`, `supabase/functions/_shared/dados.js`)

- Login por e-mail e senha no Supabase Auth, sempre pela função `ia` (rotas `conta/criar`, `conta/entrar`, `conta/renovar`).
- Conta única (05/12/2026): Google e confirmação por e-mail pelas rotas `conta/opcoes`, `conta/reenviar` e `conta/sessao`; a volta do Google ou do link chega com a sessão no fim do endereço e o `sync.js` lê em `_lerVolta`. Ver `CONTA-UNICA.md`.
  A conta é criada já confirmada (sem e-mail de confirmação); limite de 5 contas (`MAX_CONTAS`). A sessão fica no kv `conta`
  (fora do backup exportado) e o token é renovado sozinho.
- Servidor guarda tudo no bucket privado `jardim-dados` do Storage (criado na primeira chamada, com a chave secreta que o
  Supabase já injeta na função): `usuarios/<uid>/<store>.json` com `{ id: { t, s, apagado, dado } }` e as fotos em
  `usuarios/<uid>/fotos/<sha256>.jpg`. Nenhuma tabela nem migração SQL.
- Cada `JD.db.salvar` carimba `_t` (hora da mudança) e agenda a sincronização; `JD.db.apagar` deixa uma lápide em
  `sync:apagados`. Na troca (`dados/sincronizar`) vale o `_t` mais novo. Registros antigos sem `_t` contam como 1, então
  perdem para o que já está no servidor. `salvarBruto`/`apagarBruto` aplicam o que veio do servidor sem novo carimbo.
- Fotos: antes de enviar, toda data URL do registro vira `jdimg:<sha256>`; o app pergunta quais faltam (`fotos/faltando`)
  e manda só essas. Ao receber, reaproveita as fotos que já tem no aparelho e baixa as outras (`fotos/baixar`).
- Sincroniza 4 s depois de cada mudança, ao abrir o app, ao voltar para ele e a cada 3 min. Sem servidor (modo demo ou
  localhost sem URL) a sincronização fica desligada.
