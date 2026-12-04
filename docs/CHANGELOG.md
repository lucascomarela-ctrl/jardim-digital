# Changelog

## 04/12/2026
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
