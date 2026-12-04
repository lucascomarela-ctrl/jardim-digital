# Roadmap

## v0.1 — base (02/12/2026) ✅
- PWA, IndexedDB, plantas, ambientes, mapa 3D, clima, motor de rega, agenda, gamificação, Worker de IA.

## v0.2 — IA de verdade no dia a dia
- [ ] Publicar o servidor de IA no Supabase e cadastrar as chaves (Pl@ntNet + Anthropic). Código pronto, falta cadastrar.
- [ ] Linha do tempo de fotos por planta (comparar antes × depois, a IA aponta evolução).
- [ ] Notificações push no dia da rega (Web Push via Worker + Cron Trigger).
- [ ] Alertas de clima: onda de calor, geada, chuva forte → ações extras.

## v0.3 — jardim 3D mais real
- [ ] Estimar dimensões e posição de janelas a partir de 2–3 fotos do ambiente.
- [ ] Profundidade por foto (Depth Anything V2) para gerar relevo do ambiente.
- [ ] Simulação de sol ao longo do dia (posição solar pela latitude) para sugerir o melhor lugar.

## v0.4 — conta e compartilhamento
- [ ] Login (Supabase ou Cloudflare D1) e sincronização entre aparelhos.
- [ ] Jardim compartilhado com a família (quem regou hoje).

## Ideias
- Identificação offline por modelo leve no aparelho (pré-filtro antes do Pl@ntNet).
- Lista de compras de insumos (adubo, substrato) a partir da agenda.
- Diário do jardim exportável em PDF.
