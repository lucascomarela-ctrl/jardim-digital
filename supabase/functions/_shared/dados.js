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
//   conta/nova-senha { senha, atual } + Authorization → { ok }   (grava a senha nova; pede a atual, menos para quem veio do link do e-mail)
//   conta/sessao    {} + Authorization → { uid, email }   (confere a sessão que voltou do Google ou do link do e-mail)
//   conta/entrar    { email, senha }   → { sessao }
//   conta/renovar   { refresh }        → { sessao }
//   dados/sincronizar  { desde, registros: [{ store, id, t, apagado, dado }] } → { agora, registros }
//   fotos/faltando  { hashes }         → { faltando }
//   fotos/enviar    { hash, imagem }   → { ok }
//   fotos/baixar    { hash }           → { imagem }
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

// Devolve o mapa de rotas que o núcleo (nucleo.js) chama: (corpo, request, env) → objeto JSON
export function criarRotasDados(createClient) {
  criarCliente = createClient;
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
  };
}
