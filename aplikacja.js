// Сайт як застосунок (Ірина, 2026-12-09): service worker, «продовжити, де зупинився», кнопка «Zainstaluj aplikację».
(function () {
  var KLUCZ = "vm-ostatnio", NIE = "vm-instal-nie", DNI14 = 12096e5;
  var app = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  var p = location.pathname;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} }

  if ("serviceWorker" in navigator) addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });

  // Запуск з іконки (/?app=1): відкрити сторінку, де учень зупинився (не старшу за 14 днів)
  if (/[?&]app=1\b/.test(location.search)) {
    try {
      var o = JSON.parse(ls(KLUCZ) || "null");
      if (o && o.u && o.u !== "/" && Date.now() - o.t < DNI14) { location.replace(o.u); return; }
    } catch (e) {}
    history.replaceState(null, "", "/" + location.hash);
  }

  // Запам'ятати поточну сторінку (без особистого токена #k= і без панелі адміністратора)
  function zapisz() {
    if (/^\/(admin|api)(\/|$)/.test(location.pathname)) return;
    var h = /(^#|&)k=/.test(location.hash) ? "" : location.hash;
    var s = location.search.replace(/([?&])app=1(&|$)/, "$1").replace(/[?&]$/, "");
    ls(KLUCZ, JSON.stringify({ u: location.pathname + s + h, t: Date.now() }));
  }
  zapisz();
  addEventListener("hashchange", zapisz);
  addEventListener("pagehide", zapisz);

  // Кнопка встановлення: лише на телефоні/планшеті, не в застосунку, не на уроці (?uczen=), можна закрити на 30 днів
  if (app || !(window.matchMedia && matchMedia("(pointer: coarse)").matches)) return;
  if (/[?&]uczen=/.test(location.search) || /^\/(admin|nauczyciel)(\/|$)/.test(p)) return;
  var nie = +ls(NIE) || 0;
  if (Date.now() - nie < 30 * 864e5) return;
  var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var safari = ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|Instagram|FBAN|FBAV|Telegram/.test(ua);
  var zdarzenie = null;

  function pokaz(ios) {
    if (document.getElementById("vm-instal")) return;
    var st = document.createElement("style");
    st.textContent = "#vm-instal{position:fixed;z-index:9998;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom,0px));display:flex;align-items:center;gap:4px;background:#1f2a55;color:#fff;border-radius:999px;box-shadow:0 8px 28px rgba(20,25,60,.28);font:600 14px/1.2 Inter,system-ui,sans-serif;padding:4px;max-width:calc(100vw - 24px)}"
      + "#vm-instal button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:10px 12px;border-radius:999px;white-space:nowrap}#vm-instal .x{opacity:.7;padding:10px 12px 10px 6px}"
      + "#vm-ios{position:fixed;z-index:9999;inset:auto 12px max(14px,env(safe-area-inset-bottom,0px));background:#fff;color:#1c1712;border-radius:18px;box-shadow:0 12px 40px rgba(20,25,60,.3);padding:18px 18px 14px;font:15px/1.5 Inter,system-ui,sans-serif}"
      + "#vm-ios b{display:block;font-size:16px;margin-bottom:6px}#vm-ios ol{margin:0;padding-left:20px}#vm-ios button{margin-top:10px;float:right;font:600 14px Inter,system-ui,sans-serif;background:#1f2a55;color:#fff;border:0;border-radius:999px;padding:9px 16px}";
    document.head.appendChild(st);
    var d = document.createElement("div");
    d.id = "vm-instal";
    d.innerHTML = '<button class="go" type="button">📲 Zainstaluj aplikację</button><button class="x" type="button" aria-label="Zamknij">✕</button>';
    document.body.appendChild(d);
    d.querySelector(".x").onclick = function () { ls(NIE, String(Date.now())); d.remove(); };
    d.querySelector(".go").onclick = function () {
      if (zdarzenie) { zdarzenie.prompt(); zdarzenie.userChoice.then(function () { d.remove(); }); zdarzenie = null; return; }
      if (ios) {
        var k = document.createElement("div");
        k.id = "vm-ios";
        k.innerHTML = "<b>Dodaj Voloshko Math do ekranu</b><ol><li>Stuknij <b style='display:inline;font-size:inherit'>Udostępnij</b> ⬆︎ na dole Safari.</li><li>Wybierz <b style='display:inline;font-size:inherit'>„Do ekranu początkowego”</b>.</li><li>Stuknij <b style='display:inline;font-size:inherit'>Dodaj</b>.</li></ol><button type='button'>OK</button>";
        document.body.appendChild(k);
        k.querySelector("button").onclick = function () { k.remove(); };
      }
    };
  }
  addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); zdarzenie = e;
    if (document.body) pokaz(false); else addEventListener("DOMContentLoaded", function () { pokaz(false); });
  });
  addEventListener("appinstalled", function () { var d = document.getElementById("vm-instal"); if (d) d.remove(); ls(NIE, String(Date.now() + 3650 * 864e5)); });
  if (safari) addEventListener("DOMContentLoaded", function () { pokaz(true); });
})();
