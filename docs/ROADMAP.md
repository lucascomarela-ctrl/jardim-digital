# Roadmap

## v0.1 — base (02/12/2026) ✅
- PWA, IndexedDB, plantas, ambientes, mapa 3D, clima, motor de rega, agenda, gamificação, Worker de IA.

## v0.2 — IA de verdade no dia a dia
- [x] Servidor de IA publicado no Supabase com as chaves (Pl@ntNet + Anthropic), 04/12/2026.
- [x] Keep-alive do Supabase: workflow `manter-supabase.yml` consulta o banco 2x por semana e restaura o projeto se estiver pausado (10/12/2026).
- [x] Correção do cadastro de planta no iPhone: sem rolagem lateral e Salvar resistente à queda do banco local (12/12/2026).
- [x] Várias fotos de folhas de perto (até 6 por vez) no cadastro, nas fotos da planta e no diagnóstico (12/12/2026).
- [x] Distância da planta até a janela, porta, varanda ou lâmpada: luz relativa, nível estimado e horas de sol direto que alcançam a planta; usada na rega, nos alertas, na ficha e no diagnóstico (12/12/2026).
- [x] Reanalisar com IA usando todas as fotos da planta (até 12), com histórico dos diagnósticos anteriores (12/12/2026).
- [x] Diagnóstico com as fotos já enviadas, escolhidas na tela, mais as novas opcionais (até 12) (12/12/2026).
- [x] Diagnóstico organizado por problema (sinal, causa, ação, prazo), com o que está bem e riscos separados (12/12/2026).
- [x] Chat que edita os dados da planta pelo pedido, com Desfazer (12/12/2026).
- [x] Botão "Nova" flutuante na aba Plantas, visível em qualquer ponto da lista (12/12/2026).
- [x] App se atualiza sozinho a cada publicação; versão visível em Ajustes (12/12/2026).
- [x] Ações do diagnóstico viram tarefas no Hoje, com Feito e Desfazer (12/12/2026). Falta ajustar a rega pelo diagnóstico.
- [x] Ponto de partida da agenda por cômodo, Hoje agrupado por cômodo e Desfazer em todo registro (12/12/2026).
- [x] Plantas com busca, filtros, agrupamento por local, rega e adubo e ações em lote (12/12/2026).
- [x] "Ainda úmida" que adia e aprende o intervalo de cada planta, e datas de cuidado por toque (12/12/2026).
- [x] Ficha com Examinar e Perguntar no topo, cuidados com botão e detalhes recolhidos (12/12/2026).
- [x] Cadastro curto: local e vaso recolhidos com resumo, Salvar espera a identificação (12/12/2026).
- [x] Quatro abas (Hoje, Plantas, Casa, Perfil), clima pelo Hoje e leitura do adubo no cartão Adubar (12/12/2026).
- [x] Foto rápida no Hoje: reconhece qual planta é, guarda a foto e atualiza o diagnóstico (12/12/2026).
- [x] Aviso diário às 8h com as tarefas do dia (Web Push pela função `ia`, agendado pelo GitHub Actions) (12/12/2026). Fecha as melhorias da análise de usabilidade.
- [x] Chat com a IA por planta: dúvidas com fotos, contexto da planta e conversa sincronizada (12/12/2026).
- [x] Cadastro com todas as fotos de uma vez, identificação com até 5 fotos, primeiro diagnóstico ao salvar e campos com "carregando" (12/12/2026).
- [x] Diagnóstico em segundo plano com fila e retomada; horário e luz natural de cada foto para a IA (12/12/2026).
- [x] Cadastro pré-preenchido pelas outras plantas e pelas fotos (vaso, luz, distância, cômodo) (12/12/2026).
- [x] Catálogo de ~300 espécies com busca tolerante, identificação com candidatos (Pl@ntNet + IA quando há dúvida) e edição dos dados da planta (12/12/2026).
- [x] Apelido acompanha a espécie escolhida no cadastro, no Editar e no chat (12/12/2026).
- [x] Conversar com a IA a partir do diagnóstico e chat redesenhado, sempre continuando a conversa anterior (12/12/2026).
- [x] Ficha da planta abre na hora (ficha técnica carrega depois e é buscada em segundo plano) e miniaturas nas listas e galerias (12/12/2026).
- [x] Linha do tempo de fotos por planta, com curva de saúde e lembrete de foto nova a cada 30 dias (12/12/2026). Falta guardar mais de 12 fotos e a IA comparar antes e depois.
- [x] Comentário da pessoa na tela Examinar, usado pela IA no diagnóstico e respondido nele (28/12/2026).
- [ ] Alertas de clima: onda de calor, geada, chuva forte → ações extras.

## v0.3 — jardim 3D mais real
- [ ] Estimar dimensões e posição de janelas a partir de 2–3 fotos do ambiente.
- [ ] Profundidade por foto (Depth Anything V2) para gerar relevo do ambiente.
- [x] GPS e direção da câmera em cada foto, com horas de sol direto pela posição solar (04/12/2026).
- [x] Várias fotos do ambiente: a IA junta tudo e estima medidas, janelas e móveis, desenhados no 3D (04/12/2026).
- [x] Miniatura 3D de cada planta no formato da espécie (04/12/2026).
- [x] Jardim 3D como planta da casa: cômodos encostados, paredes, portas, janelas, pisos por tipo, móveis em peças, sombras e sol pela hora (12/12/2026).
- [x] Miniaturas por espécie com folhas desenhadas (costela-de-adão, espada, jiboia, orquídea…) e vaso pelo material e diâmetro (12/12/2026).
- [x] Levantamento preciso: planta baixa por foto (IA), editor 2D com portas e janelas por parede e norte pela bússola (12/12/2026).
- [x] Casa montada pelas fotos de cada parede (IA + bússola + portas ligando os cômodos), 12/12/2026.
- [ ] Cruzar o sol da cena com cada planta (horas de sol no ponto exato, sombra das paredes).
- [ ] Simulação de sol ao longo do dia (posição solar pela latitude) para sugerir o melhor lugar. (base pronta em `js/sol.js`; falta cruzar com a posição da planta no 3D). A distância até a janela já calcula o sol que alcança a planta (12/12/2026); falta tirar essa distância da posição no 3D.

- [x] Janelas fecham arrastando para baixo, com alça e aviso de dados não salvos (12/12/2026).

## v0.4 — conta e compartilhamento
- [x] Login (Supabase Auth, e-mail e senha) e dados salvos no servidor, sincronizados entre aparelhos (04/12/2026).
- [x] Esqueci a senha e troca de senha pela conta (12/12/2026).
- [x] Links dos e-mails gastos só depois do toque e envio próprio de e-mail ligado (14/12/2026).
- [ ] Conta única com Treino e Prumo: entrar com Google e confirmação por e-mail. Código pronto (05/12/2026); falta ligar no painel do Supabase e o domínio para o e-mail (`docs/CONTA-UNICA.md`).
- [ ] Jardim compartilhado com a família (quem regou hoje).

## Identidade
- [x] Logo e ícones do app (05/12/2026). Fonte em `app/icons/icon.svg`; PNGs gerados a partir dela.

## Ideias
- Identificação offline por modelo leve no aparelho (pré-filtro antes do Pl@ntNet).
- Lista de compras de insumos (adubo, substrato) a partir da agenda.
- Diário do jardim exportável em PDF.
