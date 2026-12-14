// Jardim Digital: conta e cópia dos dados no servidor (só no Supabase).
// Login pelo Supabase Auth: e-mail e senha (com confirmação por e-mail, se CONFIRMAR_EMAIL = "sim")
// ou Google (se o provedor estiver ligado no painel do Supabase). É a "conta única" que também vai
// abrir o Treino e o Prumo. Os dados ficam no Storage, num bucket privado,
// um arquivo JSON por tipo de registro e uma imagem por foto (pelo hash, sem repetir):
//   usuarios/<id do usuário>/plantas.json, ambientes.json, eventos.json, adubos.json, kv.json
//   usuarios/<id do usuário>/fotos/<sha256>.jpg
// Rotas (POST, JSON):
//   conta/opcoes    {}                 → { google, confirmarEmail, auth }   (o que a tela de login deve mostrar)
//   conta/criar     { email, senha, voltar } → { sessao } ou { confirmar: true }   (limite de contas: MAX_CONTAS)
//   conta/reenviar  { email, voltar }  → { ok }       (manda de novo o e-mail de confirmação)
//   conta/recuperar { email, voltar }  → { ok }       (manda o e-mail com o link para criar outra senha)
//   conta/verificar { th }             → { sessao }   (confirma o cadastro com o código do link do e-mail)
//   conta/senha-pelo-link { th, senha } → { sessao, aviso? } (grava a senha nova com o código do link "esqueci a senha")
//   conta/nova-senha { senha, atual } + Authorization → { ok }   (grava a senha nova; pede a atual, menos para quem veio do link do e-mail)
//   conta/sessao    {} + Authorization → { uid, email }   (confere a sessão que voltou do Google ou do link do e-mail)
//   conta/entrar    { email, senha }   → { sessao }
//   conta/renovar   { refresh }        → { sessao }
//   dados/sincronizar  { desde, registros: [{ store, id, t, apagado, dado }] } → { agora, registros }
//   fotos/faltando  { hashes }         → { faltando }
//   fotos/enviar    { hash, imagem }   → { ok }
//   fotos/baixar    { hash }           → { imagem }
//   avisos/chave    {}                 → { chave }   (chave pública VAPID para o app se inscrever)
//   avisos/inscrever { inscricao, agenda, fusoMin } · avisos/cancelar { endpoint } · avisos/agenda { agenda, fusoMin } · avisos/testar {}
//   avisos/enviar   { forcar? }        → { relatorio }  (só o agendamento, com a chave secreta do projeto)
// As rotas dados/* e fotos/* exigem "Authorization: Bearer <token da sessão>".

const BUCKET = "jardim-dados";
const STORES = ["plantas", "ambientes", "eventos", "adubos", "kv"];
const MAX_CONTAS = 5; // app pessoal: evita que qualquer um crie conta e encha o Storage
const MAX_FOTO = 3 * 1024 * 1024; // 3 MB por foto (o app manda ≤ 1024 px, ~150 KB)

class ErroHttp extends Error { constructor(status, msg) { super(msg); this.status = status; } }

let criarCliente; // createClient do supabase-js, injetado pelo index.ts

function chaves(env) {
  const json = (s) => { try { return JSON.parse(s || "{}"); } catch { return {}; } };
  return {
    url: env.SUPABASE_URL,
    publica: json(env.SUPABASE_PUBLISHABLE_KEYS).default || env.SUPABASE_ANON_KEY,
    secreta: json(env.SUPABASE_SECRET_KEYS).default || env.SUPABASE_SERVICE_ROLE_KEY,
  };
}
const opcoes = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const publico = (env) => { const k = chaves(env); return criarCliente(k.url, k.publica, opcoes); };
const admin = (env) => { const k = chaves(env); return criarCliente(k.url, k.secreta, opcoes); };

const sessao = (s) => ({ access: s.access_token, refresh: s.refresh_token, expira: s.expires_at, uid: s.user?.id, email: s.user?.email });

function validarCredenciais(c) {
  const email = String(c.email || "").trim().toLowerCase(), senha = String(c.senha || "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ErroHttp(400, "e-mail inválido");
  if (senha.length < 8) throw new ErroHttp(400, "a senha precisa de pelo menos 8 caracteres");
  return { email, senha };
}

// A sessão nasceu de um link mandado por e-mail (recuperação de senha)? O token já foi conferido pelo Auth antes.
function veioDoEmail(token) {
  try {
    const p = JSON.parse(atob(String(token).split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return (p.amr || []).some((m) => ["recovery", "otp", "magiclink", "invite"].includes(String(m?.method || m)));
  } catch { return false; }
}

const confirmaEmail = (env) => String(env.CONFIRMAR_EMAIL || "").trim().toLowerCase() === "sim";

async function entrar(env, email, senha) {
  const { data, error } = await publico(env).auth.signInWithPassword({ email, password: senha });
  if (error) {
    if (/not confirmed/i.test(error.message)) throw new ErroHttp(401, "confirme o e-mail pelo link que enviamos e entre de novo");
    throw new ErroHttp(401, /invalid/i.test(error.message) ? "e-mail ou senha incorretos" : error.message);
  }
  return { sessao: sessao(data.session) };
}

// Limite de contas: valem as MAX_CONTAS mais antigas. Como o Google cria a conta direto no Supabase
// (sem passar por conta/criar), a conferência é feita em toda chamada com login.
let permitidas = new Set(), permitidasEm = 0;
async function contaPermitida(env, uid) {
  if (permitidas.has(uid)) return true;
  if (Date.now() - permitidasEm < 30000) return false; // lista recém-lida: não martelar o Auth
  const { data, error } = await admin(env).auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) throw new Error("Auth: " + error.message);
  const antigas = (data?.users || []).slice().sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).slice(0, MAX_CONTAS);
  permitidas = new Set(antigas.map((u) => u.id)); permitidasEm = Date.now();
  return permitidas.has(uid);
}

async function usuarioDo(request, env) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new ErroHttp(401, "faça login");
  const { data, error } = await admin(env).auth.getUser(token);
  if (error || !data?.user) throw new ErroHttp(401, "sessão expirada, entre de novo");
  if (!(await contaPermitida(env, data.user.id))) throw new ErroHttp(403, "limite de contas deste app atingido");
  return data.user;
}

// Endereço para onde o Google e o link do e-mail devolvem a pessoa: só o próprio app (mesma origem do pedido).
function enderecoDeVolta(request, corpo) {
  const origem = request.headers.get("Origin") || "";
  try { const u = new URL(String(corpo.voltar || "")); if (origem && u.origin === origem) return u.origin + u.pathname; } catch {}
  return undefined;
}

// O que a tela de login deve mostrar: lê as opções públicas do Auth do projeto.
async function opcoesLogin(env) {
  const k = chaves(env);
  let google = false;
  try {
    const r = await fetch(`${k.url}/auth/v1/settings`, { headers: { apikey: k.publica } });
    if (r.ok) google = !!(await r.json())?.external?.google;
  } catch {}
  return { google, confirmarEmail: confirmaEmail(env), auth: `${k.url}/auth/v1` };
}

let bucketOk = false;
async function garantirBucket(sb) {
  if (bucketOk) return;
  const { data } = await sb.storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await sb.storage.createBucket(BUCKET, { public: false });
    if (error && !/exist/i.test(error.message)) throw new Error("Storage: " + error.message);
  }
  bucketOk = true;
}

async function lerJson(sb, caminho) {
  const { data, error } = await sb.storage.from(BUCKET).download(caminho);
  if (error || !data) return {};
  try { return JSON.parse(await data.text()); } catch { return {}; }
}
async function gravarJson(sb, caminho, obj) {
  const corpo = new Blob([JSON.stringify(obj)], { type: "application/json" });
  const { error } = await sb.storage.from(BUCKET).upload(caminho, corpo, { upsert: true, contentType: "application/json" });
  if (error) throw new Error("Storage: " + error.message);
}

const hashOk = (h) => /^[0-9a-f]{64}$/.test(String(h || ""));

async function sincronizar(env, uid, corpo) {
  const sb = admin(env); await garantirBucket(sb);
  const agora = Date.now(), desde = Number(corpo.desde) || 0;
  const recebidos = Array.isArray(corpo.registros) ? corpo.registros : [];
  const aceitos = new Set(), saida = [];
  for (const store of STORES) {
    const caminho = `usuarios/${uid}/${store}.json`;
    const doc = await lerJson(sb, caminho);
    let mudou = false;
    for (const r of recebidos) {
      if (r.store !== store || !r.id) continue;
      const atual = doc[r.id], t = Number(r.t) || 1;
      if (!atual || t > atual.t) {
        doc[r.id] = { t, s: agora, apagado: !!r.apagado, dado: r.apagado ? null : r.dado };
        aceitos.add(store + "/" + r.id); mudou = true;
      }
    }
    if (mudou) await gravarJson(sb, caminho, doc);
    for (const [id, r] of Object.entries(doc))
      if (r.s > desde && !aceitos.has(store + "/" + id)) saida.push({ store, id, t: r.t, apagado: r.apagado, dado: r.dado });
  }
  return { agora, registros: saida, aceitos: aceitos.size };
}

async function fotosFaltando(env, uid, corpo) {
  const sb = admin(env); await garantirBucket(sb);
  const pedidos = (corpo.hashes || []).filter(hashOk).slice(0, 500);
  const existentes = new Set();
  for (let pag = 0; pag < 50; pag++) {
    const { data, error } = await sb.storage.from(BUCKET).list(`usuarios/${uid}/fotos`, { limit: 1000, offset: pag * 1000 });
    if (error || !data?.length) break;
    for (const o of data) existentes.add(o.name.replace(/\.jpg$/, ""));
    if (data.length < 1000) break;
  }
  return { faltando: pedidos.filter((h) => !existentes.has(h)) };
}

async function fotoEnviar(env, uid, corpo) {
  if (!hashOk(corpo.hash)) throw new ErroHttp(400, "hash inválido");
  const m = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(corpo.imagem || "");
  if (!m) throw new ErroHttp(400, "imagem inválida");
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  if (bytes.length > MAX_FOTO) throw new ErroHttp(413, "foto grande demais");
  const sb = admin(env); await garantirBucket(sb);
  const { error } = await sb.storage.from(BUCKET).upload(`usuarios/${uid}/fotos/${corpo.hash}.jpg`, bytes, { upsert: true, contentType: m[1] });
  if (error) throw new Error("Storage: " + error.message);
  return { ok: true };
}

async function fotoBaixar(env, uid, corpo) {
  if (!hashOk(corpo.hash)) throw new ErroHttp(400, "hash inválido");
  const sb = admin(env);
  const { data, error } = await sb.storage.from(BUCKET).download(`usuarios/${uid}/fotos/${corpo.hash}.jpg`);
  if (error || !data) throw new ErroHttp(404, "foto não encontrada");
  const bytes = new Uint8Array(await data.arrayBuffer());
  let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { imagem: `data:${data.type || "image/jpeg"};base64,${btoa(bin)}` };
}


// ---------------- Avisos diários (Web Push) ----------------
// usuarios/<id>/avisos.json = { inscricoes: [PushSubscription], agenda: { "AAAA-MM-DD": { r, a, t, nomes } }, fusoMin, atualizado, ultimoEnvio }
// O app calcula a agenda dos próximos 14 dias (o motor de rega fica só no app) e manda sempre que ela muda.
// Um agendamento do GitHub Actions chama avisos/enviar às 8h com a chave secreta do projeto.
let webpush; // injetado pelo index.ts (npm:web-push)
const MAX_INSCRICOES = 5;

function prepararPush(env) {
  if (!webpush) throw new ErroHttp(501, "envio de avisos indisponível neste servidor");
  if (!env.VAPID_PUBLICA || !env.VAPID_PRIVADA) throw new ErroHttp(503, "chaves dos avisos ainda não cadastradas (publique de novo)");
  webpush.setVapidDetails(env.VAPID_CONTATO || "https://github.com/lucascomarela-ctrl/jardim-digital", env.VAPID_PUBLICA, env.VAPID_PRIVADA);
}

const caminhoAvisos = (uid) => `usuarios/${uid}/avisos.json`;
function limparAgenda(agenda) {
  const out = {};
  for (const [d, v] of Object.entries(agenda || {}).slice(0, 20)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !v) continue;
    out[d] = { r: +v.r || 0, a: +v.a || 0, t: +v.t || 0, nomes: (Array.isArray(v.nomes) ? v.nomes : []).slice(0, 3).map((n) => String(n).slice(0, 40)) };
  }
  return out;
}

async function avisosInscrever(env, uid, corpo) {
  const ins = corpo.inscricao;
  if (!ins || !/^https:\/\//.test(String(ins.endpoint || "")) || !ins.keys?.p256dh || !ins.keys?.auth) throw new ErroHttp(400, "inscrição inválida");
  const sb = admin(env); await garantirBucket(sb);
  const doc = await lerJson(sb, caminhoAvisos(uid));
  const lista = (doc.inscricoes || []).filter((x) => x.endpoint !== ins.endpoint);
  doc.inscricoes = [...lista, { endpoint: ins.endpoint, keys: { p256dh: ins.keys.p256dh, auth: ins.keys.auth } }].slice(-MAX_INSCRICOES);
  if (corpo.agenda) doc.agenda = limparAgenda(corpo.agenda);
  doc.fusoMin = Number.isFinite(+corpo.fusoMin) ? +corpo.fusoMin : -180;
  doc.atualizado = Date.now();
  await gravarJson(sb, caminhoAvisos(uid), doc);
  return { ok: true, aparelhos: doc.inscricoes.length };
}

async function avisosCancelar(env, uid, corpo) {
  const sb = admin(env); await garantirBucket(sb);
  const doc = await lerJson(sb, caminhoAvisos(uid));
  doc.inscricoes = (doc.inscricoes || []).filter((x) => x.endpoint !== corpo.endpoint);
  await gravarJson(sb, caminhoAvisos(uid), doc);
  return { ok: true, aparelhos: doc.inscricoes.length };
}

async function avisosAgenda(env, uid, corpo) {
  const sb = admin(env); await garantirBucket(sb);
  const doc = await lerJson(sb, caminhoAvisos(uid));
  if (!(doc.inscricoes || []).length) return { ok: true, aparelhos: 0 };
  doc.agenda = limparAgenda(corpo.agenda);
  if (Number.isFinite(+corpo.fusoMin)) doc.fusoMin = +corpo.fusoMin;
  doc.atualizado = Date.now();
  await gravarJson(sb, caminhoAvisos(uid), doc);
  return { ok: true, aparelhos: doc.inscricoes.length };
}

// Texto do aviso do dia a partir da agenda. null = nada a fazer (não manda aviso)
function textoDoDia(doc, data) {
  const item = doc.agenda?.[data];
  if (!item) return doc.agenda && Object.keys(doc.agenda).length ? null : { titulo: "🌿 Jardim", corpo: "Abra o app para ver as tarefas de hoje." };
  const partes = [];
  if (item.r) partes.push(`💧 regar ${item.r}${item.nomes?.length ? ` (${item.nomes.join(", ")}${item.r > item.nomes.length ? "…" : ""})` : ""}`);
  if (item.a) partes.push(`🧪 adubar ${item.a}`);
  if (item.t) partes.push(`🩺 ${item.t} do diagnóstico`);
  if (!partes.length) return null;
  return { titulo: "🌿 Jardim: tarefas de hoje", corpo: partes.join(" · ") };
}

async function enviarPara(sb, uid, doc, msg) {
  const vivas = [], resultado = { enviados: 0, falhas: 0 };
  for (const ins of doc.inscricoes || []) {
    try {
      await webpush.sendNotification(ins, JSON.stringify({ ...msg, url: "./" }), { TTL: 12 * 3600, urgency: "normal" });
      vivas.push(ins); resultado.enviados++;
    } catch (e) {
      // 404/410: o aparelho desinscreveu (app apagado ou permissão tirada). Outros erros: mantém e tenta amanhã.
      if (e?.statusCode !== 404 && e?.statusCode !== 410) vivas.push(ins);
      resultado.falhas++; resultado.erro = String(e?.body || e?.message || e).slice(0, 200);
    }
  }
  if (vivas.length !== (doc.inscricoes || []).length) { doc.inscricoes = vivas; await gravarJson(sb, caminhoAvisos(uid), doc); }
  return resultado;
}

async function avisosTestar(env, uid) {
  prepararPush(env);
  const sb = admin(env); await garantirBucket(sb);
  const doc = await lerJson(sb, caminhoAvisos(uid));
  if (!(doc.inscricoes || []).length) throw new ErroHttp(400, "nenhum aparelho com avisos ligados");
  const hoje = new Date(Date.now() + (doc.fusoMin ?? -180) * 60000).toISOString().slice(0, 10);
  const msg = textoDoDia(doc, hoje) || { titulo: "🌿 Jardim", corpo: "Tudo em dia hoje. Os avisos estão funcionando." };
  return await enviarPara(sb, uid, doc, { ...msg, titulo: msg.titulo + " (teste)" });
}

// Só o agendamento chama: precisa da chave secreta do projeto (service_role ou sb_secret).
// Confere primeiro com as chaves do ambiente da função; se não bater (a função pode receber a chave em outro
// formato), pergunta ao Auth do próprio projeto: a lista de usuários só responde a uma chave secreta.
async function chaveDoServidor(request, env) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new ErroHttp(401, "só o agendamento pode enviar avisos");
  const json = (s) => { try { return JSON.parse(s || "{}"); } catch { return {}; } };
  const validas = [env.SUPABASE_SERVICE_ROLE_KEY, ...Object.values(json(env.SUPABASE_SECRET_KEYS))].filter(Boolean);
  if (validas.includes(token)) return;
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?per_page=1`, { headers: { apikey: token, Authorization: `Bearer ${token}` } }).catch(() => null);
  if (!r || !r.ok) throw new ErroHttp(401, "só o agendamento pode enviar avisos");
}

async function avisosEnviar(env, corpo) {
  prepararPush(env);
  const sb = admin(env); await garantirBucket(sb);
  const { data: pastas } = await sb.storage.from(BUCKET).list("usuarios", { limit: 1000 });
  const relatorio = [];
  for (const pasta of pastas || []) {
    const uid = pasta.name, doc = await lerJson(sb, caminhoAvisos(uid));
    if (!(doc.inscricoes || []).length) continue;
    const hoje = new Date(Date.now() + (doc.fusoMin ?? -180) * 60000).toISOString().slice(0, 10);
    if (doc.ultimoEnvio === hoje && !corpo.forcar) { relatorio.push({ uid: uid.slice(0, 8), pulado: "já enviado hoje" }); continue; }
    const msg = textoDoDia(doc, hoje);
    if (!msg) { relatorio.push({ uid: uid.slice(0, 8), pulado: "nada a fazer" }); continue; }
    const r = await enviarPara(sb, uid, doc, msg);
    doc.ultimoEnvio = hoje; await gravarJson(sb, caminhoAvisos(uid), doc);
    relatorio.push({ uid: uid.slice(0, 8), ...r });
  }
  return { ok: true, relatorio };
}

// Devolve o mapa de rotas que o núcleo (nucleo.js) chama: (corpo, request, env) → objeto JSON
export function criarRotasDados(createClient, libPush) {
  criarCliente = createClient;
  webpush = libPush;
  const comUsuario = (fn) => async (corpo, request, env) => fn(env, (await usuarioDo(request, env)).id, corpo);
  return {
    "conta/opcoes": async (_corpo, _req, env) => opcoesLogin(env),
    "conta/criar": async (corpo, request, env) => {
      const { email, senha } = validarCredenciais(corpo);
      const sb = admin(env);
      const { data: lista } = await sb.auth.admin.listUsers({ page: 1, perPage: MAX_CONTAS + 1 });
      if ((lista?.users || []).length >= MAX_CONTAS) throw new ErroHttp(403, "limite de contas deste app atingido");
      if (confirmaEmail(env)) {
        // Com confirmação: o Supabase manda o e-mail e a conta só entra depois do clique no link.
        const { data, error } = await publico(env).auth.signUp({ email, password: senha, options: { emailRedirectTo: enderecoDeVolta(request, corpo) } });
        if (error) throw new ErroHttp(400, /already|exist|registered/i.test(error.message) ? "já existe conta com este e-mail; use Entrar" : error.message);
        return data?.session ? { sessao: sessao(data.session) } : { confirmar: true, email };
      }
      const { error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
      if (error) throw new ErroHttp(400, /already|exist|registered/i.test(error.message) ? "já existe conta com este e-mail; use Entrar" : error.message);
      return entrar(env, email, senha);
    },
    "conta/reenviar": async (corpo, request, env) => {
      const email = String(corpo.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ErroHttp(400, "e-mail inválido");
      const { error } = await publico(env).auth.resend({ type: "signup", email, options: { emailRedirectTo: enderecoDeVolta(request, corpo) } });
      if (error) throw new ErroHttp(/rate|seconds/i.test(error.message) ? 429 : 400, /rate|seconds/i.test(error.message) ? "aguarde um minuto antes de pedir outro e-mail" : error.message);
      return { ok: true };
    },
    "conta/recuperar": async (corpo, request, env) => {
      const email = String(corpo.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ErroHttp(400, "e-mail inválido");
      const { error } = await publico(env).auth.resetPasswordForEmail(email, { redirectTo: enderecoDeVolta(request, corpo) });
      if (error && /rate|seconds/i.test(error.message)) throw new ErroHttp(429, "aguarde um minuto antes de pedir outro e-mail");
      if (error) console.warn("conta/recuperar:", error.message);
      return { ok: true }; // a mesma resposta com ou sem conta, para não revelar quem tem cadastro
    },
    // Links dos e-mails (modelos do Supabase com {{ .TokenHash }}): o link só abre o app; o código é gasto aqui,
    // depois do toque da pessoa. Assim o leitor de links do provedor de e-mail (Outlook, Hotmail) não gasta o link antes.
    "conta/verificar": async (corpo, _req, env) => {
      const { data, error } = await publico(env).auth.verifyOtp({ token_hash: String(corpo.th || ""), type: "email" });
      if (error || !data?.session) throw new ErroHttp(400, "o link do e-mail venceu ou já foi usado; peça outro e-mail");
      return { sessao: sessao(data.session) };
    },
    "conta/senha-pelo-link": async (corpo, _req, env) => {
      const senha = String(corpo.senha || "");
      if (senha.length < 8) throw new ErroHttp(400, "a senha precisa de pelo menos 8 caracteres");
      const { data, error } = await publico(env).auth.verifyOtp({ token_hash: String(corpo.th || ""), type: "recovery" });
      if (error || !data?.session) throw new ErroHttp(400, "o link do e-mail venceu ou já foi usado; peça outro em Esqueci a senha");
      const { error: recusada } = await admin(env).auth.admin.updateUserById(data.session.user.id, { password: senha });
      // O link já foi gasto: a pessoa entra mesmo assim e escolhe outra senha na tela da conta
      if (recusada) return { sessao: sessao(data.session), aviso: /weak|short|least/i.test(recusada.message) ? "escolha uma senha mais forte" : /different|same/i.test(recusada.message) ? "escolha uma senha diferente da anterior" : "o servidor não aceitou essa senha; escolha outra" };
      try { await admin(env).auth.admin.signOut(data.session.access_token, "others"); } catch {}
      return { sessao: sessao(data.session) };
    },
    "conta/nova-senha": async (corpo, request, env) => {
      const u = await usuarioDo(request, env), senha = String(corpo.senha || "");
      const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      if (senha.length < 8) throw new ErroHttp(400, "a senha precisa de pelo menos 8 caracteres");
      // Quem não veio do link do e-mail prova que é o dono com a senha atual (celular destravado não basta).
      if (!veioDoEmail(token)) {
        const atual = String(corpo.atual || "");
        if (!atual) throw new ErroHttp(400, "informe a senha atual");
        const { error: errada } = await publico(env).auth.signInWithPassword({ email: u.email, password: atual });
        if (errada) throw new ErroHttp(400, "senha atual incorreta");
      }
      const { error } = await admin(env).auth.admin.updateUserById(u.id, { password: senha });
      if (error) throw new ErroHttp(400, /weak|short|least/i.test(error.message) ? "escolha uma senha mais forte" : error.message);
      try { await admin(env).auth.admin.signOut(token, "others"); } catch {} // os outros aparelhos entram de novo com a senha nova
      return { ok: true };
    },
    "conta/sessao": async (_corpo, request, env) => { const u = await usuarioDo(request, env); return { uid: u.id, email: u.email }; },
    "conta/entrar": async (corpo, _req, env) => { const { email, senha } = validarCredenciais(corpo); return entrar(env, email, senha); },
    "conta/renovar": async (corpo, _req, env) => {
      const { data, error } = await publico(env).auth.refreshSession({ refresh_token: String(corpo.refresh || "") });
      if (error || !data?.session) throw new ErroHttp(401, "sessão expirada, entre de novo");
      return { sessao: sessao(data.session) };
    },
    "dados/sincronizar": comUsuario(sincronizar),
    "fotos/faltando": comUsuario(fotosFaltando),
    "fotos/enviar": comUsuario(fotoEnviar),
    "fotos/baixar": comUsuario(fotoBaixar),
    "avisos/chave": async (_corpo, _req, env) => ({ chave: env.VAPID_PUBLICA || null }),
    "avisos/inscrever": comUsuario(avisosInscrever),
    "avisos/cancelar": comUsuario(avisosCancelar),
    "avisos/agenda": comUsuario(avisosAgenda),
    "avisos/testar": comUsuario(avisosTestar),
    "avisos/enviar": async (corpo, request, env) => { await chaveDoServidor(request, env); return avisosEnviar(env, corpo || {}); },
  };
}
