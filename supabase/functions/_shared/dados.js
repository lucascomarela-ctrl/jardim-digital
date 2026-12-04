// Jardim Digital: conta e cópia dos dados no servidor (só no Supabase).
// Login por e-mail e senha (Supabase Auth). Os dados ficam no Storage, num bucket privado,
// um arquivo JSON por tipo de registro e uma imagem por foto (pelo hash, sem repetir):
//   usuarios/<id do usuário>/plantas.json, ambientes.json, eventos.json, adubos.json, kv.json
//   usuarios/<id do usuário>/fotos/<sha256>.jpg
// Rotas (POST, JSON):
//   conta/criar     { email, senha }   → { sessao }   (limite de contas: MAX_CONTAS)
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

async function entrar(env, email, senha) {
  const { data, error } = await publico(env).auth.signInWithPassword({ email, password: senha });
  if (error) throw new ErroHttp(401, /invalid/i.test(error.message) ? "e-mail ou senha incorretos" : error.message);
  return { sessao: sessao(data.session) };
}

async function usuarioDo(request, env) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new ErroHttp(401, "faça login");
  const { data, error } = await admin(env).auth.getUser(token);
  if (error || !data?.user) throw new ErroHttp(401, "sessão expirada, entre de novo");
  return data.user;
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
    "conta/criar": async (corpo, _req, env) => {
      const { email, senha } = validarCredenciais(corpo);
      const sb = admin(env);
      const { data: lista } = await sb.auth.admin.listUsers({ page: 1, perPage: MAX_CONTAS + 1 });
      if ((lista?.users || []).length >= MAX_CONTAS) throw new ErroHttp(403, "limite de contas deste app atingido");
      const { error } = await sb.auth.admin.createUser({ email, password: senha, email_confirm: true });
      if (error) throw new ErroHttp(400, /already|exist|registered/i.test(error.message) ? "já existe conta com este e-mail; use Entrar" : error.message);
      return entrar(env, email, senha);
    },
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
