# Como ligar a IA real

O app funciona em modo demo até existir um Worker publicado na Cloudflare com as chaves.
As chaves ficam só nos *secrets* do GitHub e da Cloudflare, nunca no código.
São 4 secrets e 1 variável. Tudo pode ser feito pelo navegador do celular ou do computador.

## 1. Cloudflare (onde o Worker roda, plano grátis)
1. Crie a conta em https://dash.cloudflare.com/sign-up (se ainda não tiver).
2. No menu, abra **Workers e Pages**. Na primeira vez a Cloudflare pede para escolher um
   subdomínio `workers.dev`: anote, ele faz parte do endereço do Worker.
3. **Account ID:** na página inicial da conta (ou em Workers e Pages), no painel da direita,
   copie o **Account ID**.
4. **API token:** clique no ícone do perfil, **My Profile > API Tokens > Create Token**,
   escolha o modelo **Edit Cloudflare Workers**, avance e clique em **Create Token**.
   Copie o token (ele só aparece uma vez).

## 2. Anthropic (Claude Haiku 5.5: ficha, diagnóstico, adubo e ambiente)
1. Entre em https://platform.claude.com (o antigo console.anthropic.com redireciona para lá) e crie uma chave em **API Keys > Create Key**.
2. Em **Billing**, coloque um crédito pequeno (US$ 5 rende muitas fotos, ver `IA-E-CUSTOS.md`).
3. Recomendado: em **Limits**, defina um limite de gasto mensal.

## 3. Pl@ntNet (identificação da espécie, grátis)
1. Crie a conta em https://my.plantnet.org e abra a área da conta / API.
2. Copie a **API key**.

## 4. Cadastrar no GitHub
No repositório, **Settings > Secrets and variables > Actions**:

Aba **Secrets**, botão **New repository secret**, um para cada:

| Nome | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | token do passo 1.4 |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID do passo 1.3 |
| `ANTHROPIC_API_KEY` | chave do passo 2.1 |
| `PLANTNET_API_KEY` | chave do passo 3.2 |

Aba **Variables**, botão **New repository variable**:

| Nome | Valor |
|---|---|
| `PUBLICAR_WORKER` | `sim` |

Atalho: https://github.com/lucascomarela-ctrl/jardim-digital/settings/secrets/actions

## 5. Publicar e conectar o app
1. Rode o workflow **Publicar** (aba Actions > Publicar > Run workflow) ou faça qualquer push no `main`.
   O job "Worker de IA na Cloudflare" publica o Worker com as chaves.
2. O endereço fica `https://jardim-digital-ia.SEU-SUBDOMINIO.workers.dev`. Abrindo no navegador,
   deve aparecer `{"ok":true,...}`.
3. No app, em **Ajustes (⚙️) > URL do Worker de IA**, cole esse endereço e salve.

## Segurança
- O Worker só aceita chamadas do app publicado (`lucascomarela-ctrl.github.io`) e de `localhost`.
  Para liberar outro endereço, crie no Worker a variável `ORIGENS_PERMITIDAS` (lista separada por vírgula).
- Se uma chave vazar, apague-a no site de origem, gere outra e atualize o secret no GitHub.
