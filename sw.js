// Service worker: l'app funziona senza rete. Guscio in cache con versione; mappe in una cache a parte.
const VERSION = "v1";
const SHELL = `shell-${VERSION}`, TILES = "tiles", MAPMETA = "map-meta";
const FILES = ["./", "index.html", "manifest.webmanifest", "css/app.css",
  "js/app.js", "js/ctx.js", "js/util.js", "js/store.js", "js/map.js", "js/sheet.js", "js/place.js", "js/views.js", "js/edit.js", "js/money.js", "js/io.js",
  "fonts/Unbounded.woff2", "fonts/InstrumentSans.woff2", "fonts/IBMPlexMono.woff2",
  "vendor/maplibre-gl.js", "vendor/maplibre-gl.css", "vendor/exceljs.min.js",
  "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("shell-") && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// I tasselli di OpenFreeMap cambiano cartella a ogni aggiornamento settimanale: in cache li salvo senza la versione,
// così quelli scaricati per l'offline restano validi.
const tileKey = (url) => url.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, "/planet/_/$1");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // Guscio dell'app: prima la cache, poi la rete (e un'eventuale nuova versione arriva col prossimo service worker).
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).catch(() => req.mode === "navigate" ? caches.match("index.html") : Response.error())));
    return;
  }
  if (url.hostname === "tiles.openfreemap.org") {
    if (/\.(pbf|png|jpg|webp)$/.test(url.pathname) || url.pathname.includes("/fonts/") || url.pathname.includes("/sprites/")) {
      const key = tileKey(req.url);
      e.respondWith(caches.open(TILES).then(async (c) => {
        const hit = await c.match(key);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(key, res.clone());
        return res;
      }));
    } else {
      // Stili e descrizione dei tasselli: rete se c'è, altrimenti l'ultima copia.
      e.respondWith(caches.open(MAPMETA).then(async (c) => {
        try { const res = await fetch(req); if (res.ok) c.put(req.url, res.clone()); return res; }
        catch { const hit = await c.match(req.url); if (hit) return hit; throw new Error("offline"); }
      }));
    }
  }
});
