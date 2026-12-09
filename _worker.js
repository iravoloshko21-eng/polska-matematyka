// Оплата кабінету вчителя через WayForPay (Ірина, 2026-11-13). Cloudflare Pages бере цей файл як _worker.js:
//   POST /api/kup     — вчитель натиснув «Kup dostęp»: перевіряємо його вхід Firebase і відправляємо на сторінку оплати WayForPay;
//   POST /api/wfp     — WayForPay повідомляє про оплату (serviceUrl): продовжуємо users/{uid}.nauczycielDo на місяць і пишемо platnosci/{id};
//   /api/powrot       — куди WayForPay повертає людину після оплати;
//   усе інше          — звичайні файли сайту.
// Секрети (Cloudflare → Workers & Pages → voloshkomath → Settings → Variables and Secrets, тип Secret):
//   WFP_ACCOUNT  — Merchant login з кабінету WayForPay;  WFP_SECRET — Merchant secret key;
//   FB_SA        — увесь вміст JSON-ключа сервісного акаунта Firebase (Project settings → Service accounts → Generate new private key).
// Необов'язково: WFP_DOMAIN (за замовчуванням voloshkomath.com).
const FB = {"apiKey":"AIzaSyB3805-WbIEjbE6R62Di6irvn9-iUzpdxM","authDomain":"polska-matematyka.firebaseapp.com","projectId":"polska-matematyka","storageBucket":"polska-matematyka.firebasestorage.app","messagingSenderId":"325870615029","appId":"1:325870615029:web:aa5237f6d943b9649a88bc"};           // ті самі публічні налаштування Firebase, що й на сторінках
const OFERTA = {"waluta": "zł", "kod": "PLN", "kontakt": "https://t.me/voloshko_tutor_math", "plany": [
  {"id": "e8", "nazwa": "Egzamin ósmoklasisty", "opis": "Zadania i arkusze E8", "zakres": "e8", "cena": "49", "uczniowie": 10},
  {"id": "mp", "nazwa": "Matura podstawowa", "opis": "Zadania i arkusze maturalne", "zakres": "mp", "cena": "49", "uczniowie": 10},
  {"id": "all", "nazwa": "Pakiet E8 + matura", "opis": "Wszystko w jednym, taniej", "zakres": "all", "cena": "80", "uczniowie": 10, "polecany": true}
]};         // ціна й валюта з _strona/oferta.json
const PROBA = /^VM-(?:([a-z0-9]{1,8})-)?([A-Za-z0-9]{10,40})-\d+$/;   // orderReference = VM-<пакет>-<uid>-<час> (старі: VM-<uid>-<час>)
// Пакети (Ірина, 2026-12-07): E8 49 zł, матура 49 zł, разом 80 zł; у кожному до N учнів. Список — у _strona/oferta.json.
const PLANY = OFERTA.plany || [];
const planPoId = id => PLANY.find(p => p.id === id) || null;

// Заголовки безпеки для всіх відповідей (2026-11-14): HTTPS завжди, сайт не можна вбудувати в чужу сторінку (клікджекінг),
// браузер не вгадує тип файлів, чужим сайтам не передається повна адреса сторінки.
const BEZPIECZNE = {
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "x-frame-options": "SAMEORIGIN",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "content-security-policy": "frame-ancestors 'self'; object-src 'none'; base-uri 'self'"
};
function zabezpiecz(res) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(BEZPIECZNE)) r.headers.set(k, v);
  return r;
}

export default {
  async fetch(request, env) {
    return zabezpiecz(await obsluz(request, env));
  }
};

async function obsluz(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/kup" && request.method === "POST") return await kup(request, env, url);
      if (url.pathname === "/api/wfp" && request.method === "POST") return await wfp(request, env);
      if (url.pathname === "/api/status") return Response.json({ platnosci: !!(env.WFP_ACCOUNT && env.WFP_SECRET && env.FB_SA) }, { headers: { "cache-control": "no-store" } });
      if (url.pathname === "/api/powrot") return Response.redirect(url.origin + "/dla-nauczycieli/?oplata=1", 303);
    } catch (e) {
      console.error(e && e.stack || e);
      return new Response("Błąd serwera płatności. Spróbuj ponownie lub napisz do mnie.", { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    return env.ASSETS.fetch(request);
}

// ---------- 1. Початок оплати ----------
async function kup(request, env, url) {
  if (!env.WFP_ACCOUNT || !env.WFP_SECRET) return tekst("Płatności nie są jeszcze skonfigurowane.", 503);
  const form = await request.formData();
  const idToken = String(form.get("idToken") || "");
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB.apiKey}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idToken })
  });
  const user = r.ok ? (await r.json()).users?.[0] : null;
  if (!user?.localId) return tekst("Zaloguj się na stronie i spróbuj jeszcze raz.", 401);

  const plan = planPoId(String(form.get("plan") || ""));
  if (!plan) return tekst("Wybierz pakiet na stronie i spróbuj jeszcze raz.", 400);
  const cena = cenaStr(plan.cena), waluta = OFERTA.kod || "PLN", teraz = Math.floor(Date.now() / 1000);
  const nazwa = `Gabinet nauczyciela voloshkomath.com: ${plan.nazwa}, do ${plan.uczniowie} uczniów, 1 miesiąc`;
  const p = {
    merchantAccount: env.WFP_ACCOUNT,
    merchantDomainName: env.WFP_DOMAIN || "voloshkomath.com",
    merchantTransactionSecureType: "AUTO",
    orderReference: `VM-${plan.id}-${user.localId}-${Date.now()}`,
    orderDate: String(teraz),
    amount: cena, currency: waluta,
    "productName[]": nazwa, "productCount[]": "1", "productPrice[]": cena,
    clientEmail: user.email || "", language: "PL",
    returnUrl: url.origin + "/api/powrot", serviceUrl: url.origin + "/api/wfp",
    // підписка: WayForPay сам списує ту саму суму щомісяця, поки вчитель не скасує
    regularMode: "monthly", regularAmount: cena, regularOn: "1", regularBehavior: "preset",
    dateNext: dataPL(dodajMiesiac(new Date())), dateEnd: dataPL(new Date(Date.now() + 3 * 365 * 864e5))
  };
  p.merchantSignature = hmacMd5(env.WFP_SECRET, [p.merchantAccount, p.merchantDomainName, p.orderReference, p.orderDate, p.amount, p.currency,
    p["productName[]"], p["productCount[]"], p["productPrice[]"]].join(";"));
  const pola = Object.entries(p).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join("");
  return new Response(`<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Płatność</title><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;color:#1f2a55">
<form method="post" action="https://secure.wayforpay.com/pay" accept-charset="utf-8">${pola}
<p>Przekierowanie do bezpiecznej płatności WayForPay…</p><button type="submit">Przejdź do płatności</button></form>
<script>document.forms[0].submit()</script></body></html>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

// ---------- 2. Повідомлення WayForPay про оплату ----------
async function wfp(request, env) {
  // без секретів не приймаємо нічого: інакше підпис можна було б підробити «порожнім» ключем
  if (!env.WFP_ACCOUNT || !env.WFP_SECRET || !env.FB_SA) return tekst("not configured", 503);
  const raw = await request.text();
  if (raw.length > 20000) return tekst("too large", 413);
  let d;
  try { d = JSON.parse(raw); } catch { try { d = JSON.parse(decodeURIComponent(Object.keys(Object.fromEntries(new URLSearchParams(raw)))[0] || "")); } catch { d = null; } }
  if (!d || !d.orderReference) return tekst("bad request", 400);
  const podpis = hmacMd5(env.WFP_SECRET, [d.merchantAccount, d.orderReference, d.amount, d.currency, d.authCode, d.cardPan, d.transactionStatus, d.reasonCode].map(v => v ?? "").join(";"));
  if (!rowne(podpis, String(d.merchantSignature || "")) || d.merchantAccount !== env.WFP_ACCOUNT) return tekst("bad signature", 403);

  if (d.transactionStatus === "Approved") {
    const token = await googleToken(env);
    const m = String(d.orderReference).match(PROBA) || [];
    let uid = m[2];
    if (!uid && d.email) uid = await uidPoEmailu(token, d.email);   // наступні щомісячні списання можуть мати інший orderReference
    const u = uid ? await fsGet(token, "users/" + uid) : null;
    // пакет: з номера замовлення; для щомісячних списань — той, що вже записаний у профілі; для найстаріших замовлень — за сумою
    const plan = planPoId(m[1]) || planPoId(u?.fields?.plan?.stringValue)
      || [...PLANY].sort((a, b) => Number(b.cena) - Number(a.cena)).find(p => Number(d.amount) + 0.001 >= Number(cenaStr(p.cena)));
    const id = (String(d.orderReference) + "_" + (d.processingDate || d.createdDate || "")).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 200);
    // доступ лише за повну ціну пакета в тій самій валюті (інакше, напр., 49 UAH замість 49 zł теж відкрили б кабінет)
    const okKwota = !!plan && (d.currency || "") === (OFERTA.kod || "PLN") && Number(d.amount) + 0.001 >= Number(cenaStr(plan.cena));
    const wpis = { uid: uid || "", email: d.email || "", kwota: Number(d.amount) || 0, waluta: d.currency || "", zamowienie: String(d.orderReference),
      plan: plan ? plan.id : "", status: !u ? "nie znaleziono konta" : !okKwota ? "za mała kwota" : "ok", data: new Date() };
    const nowy = await fsCreate(token, "platnosci", id, wpis);     // false — це повідомлення вже оброблено (WayForPay повторює)
    if (nowy && u && okKwota) {
      const bylo = u.fields?.nauczycielDo?.timestampValue ? new Date(u.fields.nauczycielDo.timestampValue) : null;
      const od = bylo && bylo > new Date() ? bylo : new Date();
      // zakres — що бачать вчитель і його учні (правила Firestore), limitUczniow — скільки учнів можна додати
      await fsPatch(token, "users/" + uid, { nauczycielDo: dodajMiesiac(od), approved: true, zakres: plan.zakres, plan: plan.id, limitUczniow: Math.round(Number(plan.uczniowie)) || 10 });
    }
  }
  const time = Math.floor(Date.now() / 1000);
  return Response.json({ orderReference: d.orderReference, status: "accept", time, signature: hmacMd5(env.WFP_SECRET, `${d.orderReference};accept;${time}`) });
}

// ---------- допоміжне ----------
function cenaStr(c) { return String(Number(String(c).replace(",", ".")).toFixed(2)).replace(/\.00$/, ""); }
function dodajMiesiac(d) { const n = new Date(d); const dz = n.getUTCDate(); n.setUTCMonth(n.getUTCMonth() + 1); if (n.getUTCDate() < dz) n.setUTCDate(0); return n; }
function dataPL(d) { return [d.getUTCDate(), d.getUTCMonth() + 1].map(x => String(x).padStart(2, "0")).join(".") + "." + d.getUTCFullYear(); }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function rowne(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
function tekst(t, status) { return new Response(t, { status, headers: { "content-type": "text/plain; charset=utf-8" } }); }

// Firestore через REST від імені сервісного акаунта (правила бази його не обмежують)
let tokenCache = null;
async function googleToken(env) {
  if (tokenCache && tokenCache.exp > Date.now() + 60e3) return tokenCache.t;
  const sa = JSON.parse(env.FB_SA), iat = Math.floor(Date.now() / 1000);
  const b64 = o => btoa(typeof o === "string" ? o : String.fromCharCode(...new Uint8Array(o))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const head = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + body));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + head + "." + body + "." + b64(sig) });
  if (!r.ok) throw new Error("google token " + r.status + " " + await r.text());
  const j = await r.json();
  tokenCache = { t: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}
const FS = () => `https://firestore.googleapis.com/v1/projects/${FB.projectId}/databases/(default)/documents`;
function wartosc(v) {
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === "boolean") return { booleanValue: v };
  if (Number.isInteger(v)) return { integerValue: String(v) };
  if (typeof v === "number") return { doubleValue: v };
  return { stringValue: String(v) };
}
const pola = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, wartosc(v)]));
async function fsGet(token, path) {
  const r = await fetch(`${FS()}/${path}`, { headers: { authorization: "Bearer " + token } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("fsGet " + r.status + " " + await r.text());
  return r.json();
}
async function fsCreate(token, kol, id, dane) {
  const r = await fetch(`${FS()}/${kol}?documentId=${encodeURIComponent(id)}`, { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify({ fields: pola(dane) }) });
  if (r.status === 409) return false;
  if (!r.ok) throw new Error("fsCreate " + r.status + " " + await r.text());
  return true;
}
async function fsPatch(token, path, dane) {
  const mask = Object.keys(dane).map(k => "updateMask.fieldPaths=" + k).join("&");
  const r = await fetch(`${FS()}/${path}?${mask}&currentDocument.exists=true`, { method: "PATCH", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify({ fields: pola(dane) }) });
  if (!r.ok) throw new Error("fsPatch " + r.status + " " + await r.text());
}
async function uidPoEmailu(token, email) {
  const q = { structuredQuery: { from: [{ collectionId: "users" }], where: { fieldFilter: { field: { fieldPath: "email" }, op: "EQUAL", value: { stringValue: email } } }, limit: 1 } };
  const r = await fetch(`${FS()}:runQuery`, { method: "POST", headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify(q) });
  if (!r.ok) return null;
  const doc = (await r.json()).find(x => x.document)?.document;
  return doc ? doc.name.split("/").pop() : null;
}

// HMAC-MD5 (WayForPay підписує все саме ним; у WebCrypto MD5 немає)
function md5(bytes) {
  const K = new Uint32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32);
  const len = bytes.length, n = (((len + 8) >> 6) + 1) * 64, m = new Uint8Array(n);
  m.set(bytes); m[len] = 0x80;
  const bits = len * 8; for (let i = 0; i < 8; i++) m[n - 8 + i] = Math.floor(bits / 2 ** (8 * i)) & 255;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const dv = new DataView(m.buffer);
  for (let o = 0; o < n; o += 64) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + dv.getUint32(o + g * 4, true)) >>> 0;
      A = D; D = C; C = B;
      const s = S[(i >> 4) * 4 + (i & 3)];
      B = (B + ((F << s) | (F >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16), ov = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((x, i) => ov.setUint32(i * 4, x, true));
  return out;
}
function hmacMd5(key, msg) {
  const enc = new TextEncoder();
  let k = enc.encode(key); if (k.length > 64) k = md5(k);
  const kp = new Uint8Array(64); kp.set(k);
  const ip = kp.map(b => b ^ 0x36), op = kp.map(b => b ^ 0x5c), mb = enc.encode(msg);
  const inner = new Uint8Array(64 + mb.length); inner.set(ip); inner.set(mb, 64);
  const ih = md5(inner), outer = new Uint8Array(80); outer.set(op); outer.set(ih, 64);
  return [...md5(outer)].map(b => b.toString(16).padStart(2, "0")).join("");
}
