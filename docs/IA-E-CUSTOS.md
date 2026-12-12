# IA e custos — o que usar e quanto custa

Pesquisa feita em 02/12/2026. Preços em dólar, conferir nas páginas oficiais antes de escalar.

## Recomendação

| Tarefa | Ferramenta | Custo |
|---|---|---|
| Qual é a espécie? | **Pl@ntNet API** | Grátis até 500 identificações/dia. Acima disso, plano Pro (~€1.000/ano por 200 mil) |
| Pl@ntNet em dúvida (< 60%) | **Claude Haiku 5.5** com até 4 fotos | Só nesses casos; confere as fotos e devolve até 4 candidatos |
| Ficha técnica, diagnóstico de saúde, local adequado, leitura do rótulo do adubo, análise do ambiente | **Claude Haiku 5.5** (visão) | US$ 0,10 / milhão de tokens de entrada, US$ 0,50 / milhão de saída |
| Clima, previsão, chuva, evapotranspiração | **Open-Meteo** | Grátis, sem chave (uso não comercial; plano pago se virar produto) |
| Localização ↔ cidade | Geolocalização do navegador + geocoding Open-Meteo / Nominatim | Grátis |
| Mapa 3D | Three.js no aparelho | Grátis |
| Hospedagem | GitHub Pages + Cloudflare Workers | Grátis (Workers: 100 mil requisições/dia) |

### Conta de uma foto no Claude Haiku 5.5
- Imagem reduzida para 1024 px ≈ 1.400 tokens; prompt ≈ 600 tokens; resposta JSON ≈ 700 tokens.
- (2.000 × 0,10 + 700 × 0,50) / 1.000.000 ≈ **US$ 0,00055 por análise** — cerca de **R$ 0,003**.
- 1.000 fotos/mês ≈ US$ 0,55. Mesmo com muitos usuários, a IA é o menor custo do app.
- Diagnóstico e ambiente com várias fotos: até 12 (diagnóstico, salvas em 800 px) ou 6 (ambiente) imagens por chamada, cerca de US$ 0,0015 por análise. Continua irrisório.
- Reanálise com todas as fotos: até 12 imagens reduzidas para 800 px (≈ 850 tokens cada), cerca de US$ 0,0015 por reanálise.
- Chat por planta: cada pergunta reenvia só as últimas 16 mensagens em texto, as fotos da mensagem atual (até 4, 800 px) e 3 fotos da galeria em 512 px, com resposta de até 1.200 tokens. Fica entre US$ 0,0005 e US$ 0,002 por pergunta.

## Alternativas avaliadas

| Opção | Prós | Contras |
|---|---|---|
| Kindwise (plant.id + plant.health) | Identificação e doenças muito boas, num só lugar | ~€0,03–0,05 por crédito; diagnóstico de planta doente custa 2 créditos. Só 100 créditos de teste |
| Gemini 2.5 Flash-Lite | Barato (~US$ 0,10 / 0,40), tem camada grátis | Versão 2.5 Flash-Lite com aposentadoria anunciada em out/2026; trocar exigiria outro SDK |
| Gemini 2.5 Flash | Bom em visão | US$ 0,30 / 2,50 — ~5× mais caro na saída que o Haiku 5.5 |
| Modelo local (TensorFlow.js / ONNX no celular) | Custo zero, offline | Só identifica; ficha e diagnóstico ficam fracos. Bom como pré-filtro no futuro |

**Por que Pl@ntNet + Haiku 5.5:** a identificação de espécie é o pedido mais frequente e sai de graça;
o Haiku fica só com o que exige raciocínio sobre a foto, por frações de centavo, e é o mesmo ecossistema
do Claude que já evolui o código.

## Onde ficam as chaves
Passo a passo completo em `LIGAR-IA.md` (Supabase como caminho principal).
No Worker (Cloudflare → Settings → Variables, como *secret*):
- `ANTHROPIC_API_KEY` — console.anthropic.com
- `PLANTNET_API_KEY` — my.plantnet.org (conta gratuita)

## Fontes
- Pl@ntNet: https://my.plantnet.org/pricing · https://my.plantnet.org/terms_of_use
- Kindwise: https://www.kindwise.com/pricing · https://kindwise.com/post/health-assessment-production-release
- Gemini: https://ai.google.dev/gemini-api/docs/pricing · https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/2-5-flash-lite
- Claude: tabela oficial de modelos/preços (platform.claude.com)
- Open-Meteo: https://open-meteo.com
