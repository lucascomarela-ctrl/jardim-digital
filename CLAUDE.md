# Jardim Digital — instruções para o Claude

Este repositório é evoluído por conversa: o Lucas pede ajustes no chat e o Claude implementa aqui.

## Como trabalhar neste repo
- Idioma de tudo (UI, comentários, commits, docs): **português do Brasil**.
- O app (`app/`) é **HTML + JS puro, sem build e sem módulos ES** (scripts clássicos que penduram
  funções em `window.JD`). Motivo: precisa abrir direto do disco (`file://`) e não há Node na máquina.
  Não introduzir bundler, framework ou `npm` no front sem combinar antes.
- Bibliotecas externas só via CDN com versão fixa (ex.: Three.js r149 UMD).
- Dados do usuário ficam no IndexedDB (`js/db.js`). Ao mudar o formato, subir `DB_VERSAO` e migrar.
- Chaves de API **nunca** no front. Tudo que precisa de chave passa pelo Worker (`worker/`).
- Toda chamada de IA tem que funcionar em **modo demo** (sem Worker) devolvendo dado plausível,
  para o app nunca quebrar.
- Mobile first: testar a 375 px de largura. Alvos de toque ≥ 44 px. Campos de formulário com letra de 16 px
  (abaixo disso o iPhone dá zoom ao focar); não bloquear o zoom pelo viewport.
- Fotos de planta, diagnóstico e ambiente gravam `fotoGeo`/`geo` (GPS, rumo da câmera no norte verdadeiro). A bússola do iPhone só liga
  com `DeviceOrientationEvent.requestPermission()` dentro de um toque: abrir telas com foto sempre a partir de um clique
  (`previewFoto` liga os sensores de forma síncrona). Detalhes em `docs/ARQUITETURA.md`. Coeficientes WMM2025 valem até 2029.
- Distância até a luz: `planta.fonteLuz = { tipo: janela|porta|varanda|artificial, distanciaM, lado? }` (opcional). `JD.sol.naPlanta` calcula luz relativa, nível e sol direto na planta; `JD.rega` usa esse nível no lugar de `ambiente.luz` quando existe.
- Planta e ambiente têm várias fotos (`fotos[]`, até 12; `foto` é só a capa). Diagnóstico e reanálise mandam até 12 para a IA (as salvas reduzidas para 800 px; na tela de diagnóstico as salvas entram marcadas e as novas são opcionais), ambiente até 6.
  Rega e adubo sem registro ficam pendentes: nunca contar cuidados a partir da data do cadastro.
- Chat com a IA por planta: cada mensagem é um evento `tipo: "chat"` (papel eu/ia, texto, fotos, criadoEm). Filtrar `chat` em listas de histórico. Custo: só a última mensagem leva fotos (até 4, 800 px); limites em `CHAT` no `nucleo.js`. O chat devolve `alteracoes` (campos em `CAMPOS_CHAT`); o app aplica em `aplicarAlteracoesChat`, guarda `antes`/`eventosCriados` na mensagem para o Desfazer e só troca espécie após confirmação. Conversa contínua: o app manda as 16 últimas mensagens e, se houver mais antigas, o último `resumoConversa` devolvido pela IA (fica na mensagem da IA). Aberto a partir do diagnóstico (`modalChat(id, {data, item?})`), a mensagem do usuário grava `origem` e o pedido leva `focoDaConversa`. A lista do chat tem `data-sem-arrasto` para o gesto de fechar não disparar ao rolar.
- Agenda: planta sem registro vai para o cartão "Ponto de partida" do Hoje (eventos com `estimado: true`, por cômodo). Registro de cuidado passa por `registrarLote` (Desfazer devolve eventos, plantas e XP). Ações do diagnóstico com prazo viram tarefas (`tarefasDiagnostico`; feitas em `diagnostico.feitas`, evento `cuidado`). Lista de Plantas: estado em `JD.app.pl` (busca, filtro, agrupar, seleção). Ritmo aprendido: `planta.ajusteRega` (0,5 a 2) multiplica o intervalo; evento `adiada {dias}` empurra a próxima rega.
- Avisos diários (`js/avisos.js`): o motor de rega roda só no app, então o app manda ao servidor a agenda dos próximos 14 dias (`avisos/agenda`, só quando muda) e a inscrição Web Push (`avisos/inscrever`), guardadas em `usuarios/<uid>/avisos.json`. Ligado é por aparelho (`localStorage` `jd-avisos`), não no perfil. O workflow `avisos.yml` chama `avisos/enviar` às 11h UTC com a chave secreta do projeto; as chaves VAPID são geradas uma vez pelo `deploy.yml` e ficam nos secrets da função. iPhone: só com o app na tela de início.
- Espécies: base antiga em `especies.js` (ids mantidos) + catálogo em `catalogo.js` (uma linha por espécie, com outros nomes e sinônimos). Busca em `JD.busca.especies`, nome científico em `JD.busca.porCientifico`. Campo de espécie reutilizável: `campoEspecie`/`ligarEspecie` (cadastro e "Editar dados"); fora do catálogo vira `ficha` da IA. `identificar` devolve candidatos com `fonte` (plantnet, ia, ambos); com dúvida a IA confere as fotos no servidor.
- Fotos em lista ou galeria usam `JD.mini.attrs(src)` (miniatura de 300 px feita no aparelho); foto grande só no `verFoto`. A ficha da planta (`modalPlanta`) não pode esperar rede: o que vem da IA entra depois no lugar.
- A miniatura 3D vem de `JD.plantas3d.modeloDe` (campo opcional `especie.modelo3d`, nome científico ou `forma`); espécie nova na base local precisa de `forma` (e `corFlor` se florir).
- Jardim 3D é a planta da casa (`js/casa.js`): ambiente guarda `casa {x,z}`, `vizinho {id,lado}` e, quando levantado pela vistoria por fotos (`js/vistoria.js`, caminho principal) ou pelo editor opcional (`js/editorCasa.js`), `aberturas[]` (com `levaPara` nas portas) e `vistoria`; o norte medido fica em `perfil.casaNorte`. Peças novas na cena devem passar por `JD.jardim3d.fundir` (uma malha por material) para manter poucas chamadas de desenho no iPhone.
- Dados no servidor: todo registro gravado passa por `JD.db.salvar` (carimba `_t` e sincroniza). Nunca gravar direto no
  IndexedDB fora de `db.js`. Store nova que precise ir para o servidor: incluir em `SINC` (db.js) e em `STORES` (dados.js).
- Logo: fonte em `app/icons/icon.svg` (cantos arredondados) e `icon-maskable.svg`. Ao mudar a arte, gerar de novo os PNGs
  (apple-touch-icon 180 sem transparência, 192, 512, maskable 512, favicon 32) e subir a versão do service worker.
- Ao terminar um ajuste: atualizar a tabela do `README.md` e o `docs/ROADMAP.md`, e anotar no
  `docs/CHANGELOG.md` (data, o que mudou).

## Restrições da máquina do Lucas
- **Nunca PowerShell nem Python.** Usar Git Bash (Perl incluso), o navegador, ou GitHub Actions.
- Para testar o app: `perl tools/servir.pl 8765 app` em segundo plano (ou `preview_start` com o nome `jardim-digital` do `.claude/launch.json`, que fica só na máquina do Lucas e não vai para o repositório) e abrir http://localhost:8765 no navegador do painel. Use `localhost`, não 127.0.0.1 (o proxy da empresa bloqueia). Não deixar dados de teste no IndexedDB.

## IA — regra de custo
- Espécie: Pl@ntNet primeiro (grátis). Claude Haiku 5.5 só para ficha, diagnóstico, adubo e ambiente.
- Reduzir fotos no aparelho para ≤ 1024 px antes de enviar (`JD.ia.reduzirImagem`).
- Guardar a ficha técnica da espécie em cache (IndexedDB) e não pedir de novo.
- Ver `docs/IA-E-CUSTOS.md` antes de trocar de modelo.

## Publicação (desde 02/12/2026)
- Repositório: https://github.com/lucascomarela-ctrl/jardim-digital (público, branch `main`).
- App publicado no GitHub Pages: https://lucascomarela-ctrl.github.io/jardim-digital/
  O workflow `.github/workflows/deploy.yml` publica a pasta `app/` a cada push no `main`.
- O repositório foi publicado pela nuvem a partir de um zip do projeto, sem o histórico git local.
  A pasta local `Documentos\Jardim Digital` deve passar a usar este remoto (`git remote add origin ...`).
- Servidor de IA: lógica única em `supabase/functions/_shared/nucleo.js`. Caminho principal é a Edge Function
  `supabase/functions/ia` (job roda com a variável `PUBLICAR_SUPABASE` = `sim`, secret `SUPABASE_ACCESS_TOKEN` e
  variável `SUPABASE_PROJECT_REF`). O Worker da Cloudflare (`worker/`) é alternativa (`PUBLICAR_WORKER` = `sim`).
  As chaves `ANTHROPIC_API_KEY` e `PLANTNET_API_KEY` são secrets do repositório (o Lucas cadastra; nunca no código).
  Passo a passo em `docs/LIGAR-IA.md`.
- IA real no ar desde 04/12/2026: https://jlsgozzuoakjfiqzatid.supabase.co/functions/v1/ia (padrão do app publicado).
- Login e dados no servidor no ar desde 04/12/2026 (Supabase Auth + Storage pela função `ia`).
- Conta única (05/12/2026): o Supabase Auth deste projeto é a conta dos três apps (Jardim, Treino, Prumo). Google e confirmação por e-mail já estão no código e ligam pelo painel e pela variável `CONFIRMAR_EMAIL`; ver `docs/CONTA-UNICA.md`. A volta do login usa o fim do endereço (`#access_token=...`): não usar `location.hash` para navegação.
- Próximos passos do roadmap: alertas de clima, linha do tempo com mais de 12 fotos, 3D mais real.
