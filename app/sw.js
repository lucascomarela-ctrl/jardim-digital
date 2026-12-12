// Service worker: guarda o app para abrir offline. Mudou arquivos? Suba a VERSAO.
const VERSAO = "jd-v0.1.25";
const ARQUIVOS = [
  "./", "index.html", "css/app.css", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/apple-touch-icon.png",
  "js/util.js", "js/db.js", "js/especies.js", "js/catalogo.js", "js/clima.js", "js/magnetico.js", "js/sol.js", "js/sensores.js", "js/rega.js", "js/ia.js", "js/sync.js", "js/gamificacao.js", "js/texturas.js", "js/casa.js", "js/moveis.js", "js/plantas3d.js", "js/jardim3d.js", "js/editorCasa.js", "js/vistoria.js", "js/app.js",
  "https://unpkg.com/three@0.147.0/build/three.min.js",
  "https://unpkg.com/three@0.147.0/examples/js/controls/OrbitControls.js",
];

self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Clima e IA sempre da rede
  if (e.request.method !== "GET" || /open-meteo|nominatim|workers\.dev|supabase\.co/.test(url.host)) return;
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
