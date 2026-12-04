# Changelog

## 04/12/2026
- IA real ligada: Edge Function `ia` publicada no Supabase (projeto `jlsgozzuoakjfiqzatid`, São Paulo). No app publicado ela já é o servidor padrão; em Ajustes, "demo" força o modo demo.
- Servidor de IA também como Edge Function do Supabase (`supabase/functions/ia`), caminho principal; a lógica ficou num núcleo único usado também pelo Worker da Cloudflare.
- Workflow ganhou o job "Servidor de IA no Supabase" (variável `PUBLICAR_SUPABASE` = `sim`).
- Worker aceita chamadas só do app publicado e de localhost (antes aceitava qualquer site).
- Novo guia `docs/LIGAR-IA.md` com o passo a passo para cadastrar as chaves.
- `.claude/launch.json` saiu do repositório (tinha caminho da máquina local).

## 02/12/2026 — v0.1
- Repositório criado: PWA (Hoje, Plantas, Jardim 3D, Clima, Perfil), Worker de IA, docs de arquitetura e custos.
