// Service worker сайту як застосунку (Ірина, 2026-12-09).
// Обережно: лише GET з нашого домену; /api/ (WayForPay), /admin/ і все чуже (Firebase, Google) — повз SW.
// Сторінки, JS, CSS, JSON — спершу мережа (завжди свіже), кеш лише коли немає інтернету.
// Картинки й іконки — з кешу, оновлюються у фоні. PDF не кешуємо (великі).
const WERSJA = "vm-1";
const STRONY = WERSJA + "-strony", PLIKI = WERSJA + "-pliki";
const OFFLINE = `<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Brak internetu · Voloshko Math</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fbfaf7;color:#1c1712;font:16px/1.5 Inter,system-ui,sans-serif;text-align:center;padding:24px}
b{display:block;font-size:22px;margin:14px 0 6px}button{margin-top:18px;font:600 15px Inter,system-ui,sans-serif;background:#1f2a55;color:#fff;border:0;border-radius:999px;padding:12px 22px}</style>
<div><img src="/icon-192.png" width="72" height="72" alt=""><b>Brak internetu</b>Ta strona nie jest jeszcze zapisana na telefonie.<br>Sprawdź połączenie i spróbuj ponownie.<br><button onclick="location.reload()">Spróbuj ponownie</button></div></html>`;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(PLIKI).then(c => c.addAll(["/icon-192.png", "/favicon-32.png"])).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => !n.startsWith(WERSJA + "-")).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});

async function przytnij(nazwa, max) {
  const c = await caches.open(nazwa), k = await c.keys();
  for (let i = 0; i < k.length - max; i++) await c.delete(k[i]);
}
async function siecNajpierw(req, nazwa, strona) {
  try {
    const r = await fetch(req);
    if (r.ok && r.type === "basic") { const kopia = r.clone(); caches.open(nazwa).then(c => c.put(req, kopia)).then(() => przytnij(nazwa, 80)); }
    return r;
  } catch (err) {
    const z = await caches.match(req, { ignoreSearch: strona });
    if (z) return z;
    if (strona) return new Response(OFFLINE, { headers: { "content-type": "text/html; charset=utf-8" } });
    throw err;
  }
}
async function kesNajpierw(req) {
  const c = await caches.open(PLIKI), z = await c.match(req);
  const swieze = fetch(req).then(r => { if (r.ok && r.type === "basic") c.put(req, r.clone()).then(() => przytnij(PLIKI, 200)); return r; });
  if (z) { swieze.catch(() => {}); return z; }
  return swieze;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;                       // Firebase, Google Fonts, inne — bez zmian
  if (/^\/(api|admin)(\/|$)/.test(u.pathname)) return;            // płatności i panel — zawsze prosto do serwera
  if (/\.pdf$/i.test(u.pathname) || req.headers.has("range")) return;
  if (req.mode === "navigate") return e.respondWith(siecNajpierw(req, STRONY, true));
  if (/\.(png|jpe?g|svg|webp|gif|ico|woff2?)$/i.test(u.pathname)) return e.respondWith(kesNajpierw(req));
  if (/\.(js|css|json|webmanifest)$/i.test(u.pathname)) return e.respondWith(siecNajpierw(req, PLIKI, false));
});
