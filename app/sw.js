// Service worker: guarda o app para abrir offline. Mudou arquivos? Suba a VERSAO.
const VERSAO = "jd-v0.1.39";
const ARQUIVOS = [
  "./", "index.html", "css/app.css", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/apple-touch-icon.png",
  "js/util.js", "js/db.js", "js/especies.js", "js/catalogo.js", "js/clima.js", "js/magnetico.js", "js/sol.js", "js/sensores.js", "js/rega.js", "js/ia.js", "js/miniaturas.js", "js/sync.js", "js/avisos.js", "js/gamificacao.js", "js/texturas.js", "js/casa.js", "js/moveis.js", "js/plantas3d.js", "js/jardim3d.js", "js/editorCasa.js", "js/vistoria.js", "js/app.js",
  "https://unpkg.com/three@0.147.0/build/three.min.js",
  "https://unpkg.com/three@0.147.0/examples/js/controls/OrbitControls.js",
];

// Baixa direto do servidor (cache: "reload"), sem aproveitar o cache HTTP do navegador: o GitHub Pages manda
// guardar por 10 min e o service worker novo acabava guardando o CSS e o JS antigos.
self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSAO)
  .then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
// Até a jd-v0.1.26 o app não sabia recarregar sozinho quando chegava versão nova. Vindo de uma delas, este
// service worker recarrega as telas abertas uma única vez; dali em diante o próprio app cuida disso.
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const ks = await caches.keys();
  const antigo = ks.some((k) => /^jd-v0\.1\.(\d+)$/.test(k) && +k.split(".").pop() <= 26);
  await Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)));
  await self.clients.claim();
  if (antigo) for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {});
})()));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Clima e IA sempre da rede
  if (e.request.method !== "GET" || /open-meteo|nominatim|workers\.dev|supabase\.co/.test(url.host)) return;
  // Bibliotecas de CDN (versão fixa): cache primeiro
  if (url.origin !== location.origin) { e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request))); return; }
  // Arquivos do app: rede primeiro (conferindo com o servidor), para cada publicação aparecer na hora.
  // Sem rede ou com rede lenta (3 s), usa a cópia guardada.
  e.respondWith((async () => {
    const cache = await caches.open(VERSAO);
    const daRede = fetch(e.request, { cache: "no-cache" }).then((r) => {
      if (r.ok && r.type === "basic") cache.put(e.request, r.clone());
      return r;
    });
    const guardado = await cache.match(e.request, { ignoreSearch: true });
    if (!guardado) return daRede;
    const espera = new Promise((ok) => setTimeout(() => ok(guardado), 3000));
    return Promise.race([daRede.catch(() => guardado), espera]);
  })());
});

// Avisos diários: o servidor manda { titulo, corpo, url }; tocar no aviso abre (ou traz para frente) o app no Hoje
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corpo: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "🌿 Jardim", {
    body: d.corpo || "Veja as tarefas de hoje.", icon: "icons/icon-192.png", badge: "icons/icon-192.png",
    tag: "jardim-dia", renotify: true, data: { url: d.url || "./" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (janelas.length) return janelas[0].focus();
    return self.clients.openWindow(new URL(e.notification.data?.url || "./", self.registration.scope).href);
  })());
});
