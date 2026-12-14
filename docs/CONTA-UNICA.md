# Conta única (Jardim Digital, Treino e Prumo)

Um login só abre os três apps. Quem guarda as contas é o **Supabase Auth do projeto do Jardim**
(`jlsgozzuoakjfiqzatid`). Os dados de cada app continuam onde estão; cada servidor só confere o login.

| App | Onde ficam os dados | Como confere o login |
|---|---|---|
| Jardim Digital | Supabase Storage (bucket `jardim-dados`) | função `ia`, rotas `conta/*` (este repositório) |
| Treino | Cloudflare D1 | Worker passa a aceitar a sessão do Supabase no lugar do token (etapa 3) |
| Prumo | Supabase Postgres (outro projeto) | função `api` passa a aceitar a sessão, só para a conta do Lucas (etapa 4) |

## O que o código do Jardim já faz (05/12/2026)
- **Entrar com Google:** o botão aparece sozinho na tela de conta quando o provedor Google está ligado no painel
  do Supabase (o app pergunta ao servidor pela rota `conta/opcoes`). Enquanto não estiver ligado, nada muda.
- **Confirmação por e-mail:** com a variável `CONFIRMAR_EMAIL` = `sim` no GitHub, "Criar conta" manda um e-mail
  com link e a conta só entra depois do clique. Sem a variável, segue como era (conta criada já confirmada).
- **Volta para o app:** o Google e o link do e-mail devolvem a pessoa para o endereço do app com a sessão no fim
  do endereço; o app lê, apaga do endereço e confere no servidor (`conta/sessao`).
- **Esqueci a senha (12/12/2026):** `conta/recuperar` manda o e-mail com o link, que volta para o Jardim já
  conectado e abre o campo da senha nova (`conta/nova-senha`). Treino e Prumo usam a mesma rota e mandam a
  pessoa para o Jardim trocar a senha. Precisa do envio de e-mail ligado (item 3 abaixo).
- **Limite de contas:** continuam valendo só as 5 contas mais antigas (`MAX_CONTAS`), inclusive para quem entra
  pelo Google.

## O que falta ligar no painel (precisa do Lucas)
Os nomes dos menus podem mudar um pouco no painel do Supabase.

### 1. Endereços de volta (vale para Google e para o e-mail)
Supabase > Authentication > URL Configuration:
- **Site URL:** `https://lucascomarela-ctrl.github.io/jardim-digital/`
- **Redirect URLs:** incluir `https://lucascomarela-ctrl.github.io/jardim-digital/` (e, quando o domínio existir,
  `https://jardim.comarela.app/`, `https://treino.comarela.app/` e `https://prumo.comarela.app/`).

### 2. Google
1. Google Cloud Console > APIs e serviços > Tela de consentimento OAuth: tipo Externo, nome "Jardim Digital".
2. Credenciais > Criar credenciais > ID do cliente OAuth > Aplicativo da Web.
   Em "URIs de redirecionamento autorizados": `https://jlsgozzuoakjfiqzatid.supabase.co/auth/v1/callback`.
3. Copiar o **Client ID** e o **Client secret** para Supabase > Authentication > Providers > Google e ligar.
4. Abrir o app, Ajustes: o botão "Entrar com Google" já aparece.

### 3. E-mail de confirmação
O e-mail embutido do Supabase só serve para teste (poucos envios por hora e só para endereços da equipe do
projeto). Para valer, precisa de um remetente próprio:
1. Comprar o domínio (`comarela.app`).
2. Criar conta num serviço de envio (sugestão: Resend, plano grátis) e validar o domínio pelos registros DNS.
3. Supabase > Authentication > Emails > SMTP Settings: ligar o SMTP próprio com os dados do serviço e o
   remetente `nao-responda@comarela.app`.
4. Authentication > Providers > Email: deixar "Confirm email" ligado.
5. No GitHub do Jardim, Settings > Secrets and variables > Actions > Variables: criar `CONFIRMAR_EMAIL` = `sim`
   e rodar o workflow "Publicar".

## Cuidados
- No iPhone, o app instalado na tela de início e o Safari não dividem os dados. Se o link do e-mail abrir no
  Safari, a conta fica confirmada do mesmo jeito: basta voltar ao app instalado e tocar em Entrar.
- A entrada com Google no app instalado no iPhone precisa ser testada no aparelho depois de ligar o provedor.
- Uma mesma pessoa com o mesmo e-mail no Google e no e-mail com senha cai na mesma conta (o Supabase junta
  quando o e-mail está confirmado).

## Modelos de e-mail (14/12/2026)

No painel do Supabase (Authentication, Emails), os links dos modelos não usam `{{ .ConfirmationURL }}`: o provedor de e-mail
(Outlook, Hotmail) abre os links para conferir e gastava o código antes da pessoa. O link só abre o app e o código é gasto depois do toque.

- Reset password: `<a href="{{ .SiteURL }}#th={{ .TokenHash }}&tipo=recovery&email={{ .Email }}">Escolher nova senha</a>` (rota `conta/senha-pelo-link`)
- Confirm sign up: `<a href="{{ .SiteURL }}#th={{ .TokenHash }}&tipo=signup&email={{ .Email }}">Confirmar e-mail</a>` (rota `conta/verificar`)

O Site URL do projeto é o endereço do Jardim, então os dois links abrem o Jardim, também para contas criadas no Treino ou no Próspero.
