# Changelog

## 12/12/2026
- Folhas de perto aceitam várias fotos (até 6 de uma vez) no cadastro, nas fotos da planta e no diagnóstico: cada nova aparece como miniatura com a direção da câmera e um ✕ para remover, e o campo vira "Adicionar outra". Cada foto grava GPS e rumo como antes, entra na galeria da ficha e vai para o servidor. A planta continua guardando as 12 fotos mais recentes. Para a IA (até 5 por diagnóstico) vai primeiro uma foto nova de cada tipo, depois as folhas extras e por fim as salvas. Dados antigos com foto única seguem valendo sem migração.
- Ficha da planta: botão **🔄 Reanalisar com IA**. Roda o diagnóstico de novo com todas as fotos da galeria (as 12 mais recentes, reduzidas para 800 px) e compara com o diagnóstico anterior. O anterior vai para o histórico (`diagnosticos`, até 10), que aparece recolhido no novo cartão "Último diagnóstico" da ficha. Quando há fotos que ainda não passaram pela IA, o botão fica verde e aparece um aviso.
- Ficha da planta: **💬 Conversar com a IA**. Chat por planta: a pessoa manda texto e até 4 fotos por mensagem (câmera ou galeria) e a IA responde sabendo a espécie, o ambiente, o vaso, os cuidados registrados, a ficha, os diagnósticos e vendo 3 fotos recentes da galeria. A conversa fica nos eventos (`tipo: "chat"`), sincroniza com o servidor e some junto se a planta for removida. Opção de guardar as fotos do chat na galeria e de limpar a conversa. Modo demo responde com texto de exemplo.
- Servidor: rota nova `/chat` e `/diagnostico` aceitando até 12 fotos e o campo `anterior`. Só entra no ar quando a publicação da função no Supabase voltar a funcionar; até lá a reanálise usa até 6 fotos e o chat avisa que o servidor ainda não tem a rota.
- Cadastro de planta no iPhone: a tela não rola mais para os lados. Os campos "Última rega" e "Último adubo" (data do iPhone, que tem largura própria) passaram a caber na coluna, a grade de duas colunas usa `minmax(0,1fr)` e o formulário trava a rolagem horizontal. O fim do formulário respeita a barra do iPhone.
- Botão Salvar da nova planta: o Safari do iPhone derruba a conexão do banco local quando o app vai para segundo plano (abrir a câmera basta), e a gravação falhava sem aviso. O `db.js` agora reabre a conexão e tenta de novo; o botão mostra "Salvando…", não grava duas vezes, e se der erro a mensagem aparece no próprio formulário. Data de cuidado no futuro é recusada (o iPhone ignora o limite do campo).

## 10/12/2026
- Supabase não pausa mais por falta de uso (plano grátis pausa após 7 dias): novo workflow `.github/workflows/manter-supabase.yml` roda segunda e quinta (~06h de Brasília) e também à mão. Faz uma consulta leve no banco pela Management API, chama a função `ia` e, se o projeto já estiver pausado, pede a restauração. Reativa o próprio agendamento para o GitHub não desligá-lo após 60 dias sem commits. Usa o secret `SUPABASE_ACCESS_TOKEN` e a variável `SUPABASE_PROJECT_REF` que já existem.

## 05/12/2026
- Conta única (preparação): a tela de conta ganhou "Entrar com Google" (aparece quando o provedor for ligado no Supabase) e a confirmação por e-mail ao criar conta (liga com a variável `CONFIRMAR_EMAIL` = `sim`; mostra o aviso e o botão "Reenviar e-mail"). Servidor: rotas `conta/opcoes`, `conta/reenviar` e `conta/sessao`; o limite de 5 contas vale também para quem entra pelo Google. Sem a configuração no painel, o login segue igual. Guia em `docs/CONTA-UNICA.md`.
- Logo nova do app: broto de duas folhas num vaso de barro, com sol e pixels "digitais", sobre fundo verde escuro. Ícones em PNG para a tela inicial do iPhone (180 px, `apple-touch-icon`), Android (192 e 512 px, mais versão "maskable") e favicon (32 px e SVG). Nome curto na tela inicial: "Jardim".

## 04/12/2026
- Dados salvos no servidor: em ⚙️ Ajustes, "Conta e cópia no servidor" (criar conta ou entrar com e-mail e senha). Plantas, cuidados, ambientes, adubos, fotos e o perfil vão para o Supabase e voltam em qualquer aparelho com a mesma conta. O que já estava no celular é enviado no primeiro login, sem perder nada. Sincroniza sozinho alguns segundos depois de cada mudança, ao abrir o app e a cada 3 minutos; vale a versão mais nova de cada registro. Ícone de nuvem no topo mostra o estado.
- Servidor: rotas `conta/*`, `dados/sincronizar` e `fotos/*` na mesma função `ia` (arquivo `supabase/functions/_shared/dados.js`). Dados num bucket privado do Storage criado sozinho; no máximo 5 contas. Nada novo para configurar no GitHub.
- iPhone não dá mais zoom ao tocar numa caixa de texto: todos os campos (texto, data, número, lista) usam letra de 16 px.
- Cadastro de planta não dá mais rega nem adubo como feitos na data do cadastro: ficam **pendentes** até a pessoa registrar (ou informar a data no cadastro). A ficha mostra também a poda como pendente, e os botões viraram "Reguei, Adubei, Podei, Replantei".
- Várias fotos por planta (planta inteira, folhas de perto, local e luz), com galeria na ficha. O diagnóstico manda até 5 fotos para a IA (as novas e as salvas mais recentes de cada tipo).
- Várias fotos por ambiente (visão geral, janela, outra parede, piso). O botão "Analisar fotos com a IA" junta as fotos novas com a análise anterior e devolve medidas, pé-direito, janelas e móveis, que aparecem no Jardim 3D.
- Miniatura 3D de cada planta no formato da espécie (folhas largas, espada, pendente, roseta, arbusto, árvore, capim, cacto, florífera, palmeira, samambaia), com cor das folhas e das flores. A ficha da IA ganhou os campos `forma`, `corFolhas`, `corFlores` e `alturaTipicaVasoM`; fichas antigas usam um palpite pelo nome.
- Servidor de IA aceita `imagens` (até 6, cada uma com o tipo) em `/diagnostico` e `/ambiente`; `imagem` continua valendo.
- Fotos de planta, diagnóstico e ambiente agora gravam a localização (GPS) e a direção para onde a câmera apontava (bússola, corrigida para o norte verdadeiro pelo modelo WMM2025). No iPhone, o app pede a permissão de movimento no toque; se não conseguir, mostra o botão "Ativar bússola". Foto da galeria usa o GPS e a direção do EXIF, quando existem.
- Ficha da planta e diagnóstico mostram "Luz e direção da foto": horas de sol direto possíveis hoje, em 21/06 e em 21/12, para a frente e o fundo da planta, calculadas pela posição do sol (sem contar prédios e muros). No ambiente, o rumo da câmera preenche "Janela voltada para".
- O diagnóstico por foto envia essas horas de sol para a IA avaliar se o local está bom.
- IA real ligada: Edge Function `ia` publicada no Supabase (projeto `jlsgozzuoakjfiqzatid`, São Paulo). No app publicado ela já é o servidor padrão; em Ajustes, "demo" força o modo demo.
- Servidor de IA também como Edge Function do Supabase (`supabase/functions/ia`), caminho principal; a lógica ficou num núcleo único usado também pelo Worker da Cloudflare.
- Workflow ganhou o job "Servidor de IA no Supabase" (variável `PUBLICAR_SUPABASE` = `sim`).
- Worker aceita chamadas só do app publicado e de localhost (antes aceitava qualquer site).
- Novo guia `docs/LIGAR-IA.md` com o passo a passo para cadastrar as chaves.
- `.claude/launch.json` saiu do repositório (tinha caminho da máquina local).

## 02/12/2026 — v0.1
- Repositório criado: PWA (Hoje, Plantas, Jardim 3D, Clima, Perfil), Worker de IA, docs de arquitetura e custos.
