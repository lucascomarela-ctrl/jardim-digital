# Como ligar a IA real

O app funciona em modo demo até existir um servidor de IA publicado com as chaves.
As chaves ficam só nos *secrets* do GitHub, nunca no código. O caminho principal é o **Supabase**
(a mesma conta vai servir para o login no futuro). A Cloudflare continua como alternativa no fim.

## 1. Supabase (onde o servidor de IA roda, plano grátis)
1. Entre em https://supabase.com/dashboard (pode usar "Continue with GitHub").
2. **New project**: nome `jardim-digital`, região **South America (São Paulo)**, gere uma senha
   do banco e guarde (não vamos usar agora).
3. **Project ref:** é o código no endereço do projeto (`supabase.com/dashboard/project/XXXXXXXX`).
   Ele não é segredo.
4. **Access token:** ícone do perfil > **Account preferences > Access Tokens > Generate new token**.
   Copie (ele só aparece uma vez).

> Atenção: no plano grátis o projeto é pausado após 7 dias sem uso. Basta abrir o painel e
> clicar em *Restore* para voltar.

## 2. Anthropic (Claude Haiku 5.5: ficha, diagnóstico, adubo e ambiente)
1. Entre em https://platform.claude.com e crie uma chave em **API Keys > Create Key**.
2. Em **Billing**, coloque um crédito pequeno (US$ 5 rende muitas fotos, ver `IA-E-CUSTOS.md`).
3. Recomendado: em **Limits**, defina um limite de gasto mensal.

## 3. Pl@ntNet (identificação da espécie, grátis)
1. Crie a conta em https://my.plantnet.org e abra a área da conta / API.
2. Copie a **API key**.

## 4. Cadastrar no GitHub
Em https://github.com/lucascomarela-ctrl/jardim-digital/settings/secrets/actions

Aba **Secrets**, botão **New repository secret**:

| Nome | Valor |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | token do passo 1.4 |
| `ANTHROPIC_API_KEY` | chave do passo 2.1 |
| `PLANTNET_API_KEY` | chave do passo 3.2 |

Aba **Variables**, botão **New repository variable**:

| Nome | Valor |
|---|---|
| `SUPABASE_PROJECT_REF` | código do passo 1.3 |
| `PUBLICAR_SUPABASE` | `sim` |

## 5. Publicar e conectar o app
1. Aba **Actions > Publicar > Run workflow** (ou qualquer push no `main`). O job
   "Servidor de IA no Supabase" grava as chaves no projeto e publica a função `ia`.
2. O endereço fica `https://SEU-PROJECT-REF.supabase.co/functions/v1/ia`. Abrindo no navegador,
   deve aparecer `{"ok":true,...}`.
3. No app publicado esse endereço já é o padrão (`JD.ia.URL_PADRAO` em `app/js/ia.js`). Se trocar de projeto, atualize ali
   ou cole o novo em **Ajustes (⚙️) > URL do servidor de IA**. Escrever `demo` nesse campo força o modo demo.

## Segurança
- O servidor só aceita chamadas do app publicado (`lucascomarela-ctrl.github.io`) e de `localhost`.
  Para liberar outro endereço, crie o secret `ORIGENS_PERMITIDAS` na função (lista separada por vírgula).
- Se uma chave vazar, apague-a no site de origem, gere outra, atualize o secret no GitHub e rode o workflow.

## Alternativa: Cloudflare Workers
O mesmo código roda na Cloudflare (`worker/`), grátis até 100 mil chamadas por dia e sem pausa.
Secrets `CLOUDFLARE_API_TOKEN` (modelo "Edit Cloudflare Workers"), `CLOUDFLARE_ACCOUNT_ID`,
`ANTHROPIC_API_KEY`, `PLANTNET_API_KEY` e variável `PUBLICAR_WORKER` = `sim`.
Endereço: `https://jardim-digital-ia.SEU-SUBDOMINIO.workers.dev`.

## Evitar a pausa do Supabase (plano grátis)
O plano grátis pausa o projeto depois de 7 dias sem atividade. O workflow `.github/workflows/manter-supabase.yml`
("Manter Supabase acordado") roda toda segunda e quinta, faz uma consulta leve no banco e chama a função `ia`.
Se o projeto já estiver pausado, ele pede a restauração sozinho. Não precisa de nada novo: usa o mesmo secret
`SUPABASE_ACCESS_TOKEN` e a variável `SUPABASE_PROJECT_REF` da publicação. Para rodar na hora:
GitHub > Actions > "Manter Supabase acordado" > Run workflow. Se o token for trocado ou expirar, o job falha e o
GitHub manda e-mail avisando.
