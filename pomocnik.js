// Pomocnik «Delta» (Ірина, 2026-12-10): герой-трикутник підказує після помилки, радіє серіям, вітає в «Mój dzień».
// Режими (localStorage «vm-pomocnik»): pelny | dyskretny | wylaczony. Типово: /matura/ — dyskretny, інше — pelny.
// Сторінки завдань повідомляють про відповідь подією «vm-zadanie» { good } (див. zrobione()).
(function () {
  var KLUCZ = "vm-pomocnik", IMG = "/pomocnik/delta-";
  var p = location.pathname;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} }
  function tryb() { var t = ls(KLUCZ); return t === "pelny" || t === "dyskretny" || t === "wylaczony" ? t : (/^\/matura(\/|$)/.test(p) ? "dyskretny" : "pelny"); }
  var malo = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var css = document.createElement("style");
  css.textContent =
    ".vm-pom{position:fixed;z-index:9997;right:max(12px,env(safe-area-inset-right,0px));bottom:max(12px,env(safe-area-inset-bottom,0px));display:flex;flex-direction:row-reverse;align-items:flex-end;gap:8px;max-width:min(420px,calc(100vw - 24px));font:500 15px/1.45 Manrope,Inter,system-ui,sans-serif;color:#161a2b;pointer-events:none}" +
    ".vm-pom>*{pointer-events:auto}.vm-pom img{width:120px;height:120px;flex:none;margin:0 -14px -14px 0}" +
    ".vm-pom .dym{background:#fff;border:1px solid #e6e2da;border-radius:14px 14px 4px 14px;box-shadow:0 14px 30px -14px rgba(20,25,50,.35);padding:12px 36px 12px 14px;position:relative;margin-bottom:46px}" +
    ".vm-pom .dym b{color:#1f2a55}.vm-pom.joy .dym{background:#1f2a55;color:#fff;border-color:#1f2a55}.vm-pom.joy .dym b{color:#f2c94c}" +
    ".vm-pom .x{position:absolute;top:4px;right:4px;width:32px;height:32px;border:0;background:none;font-size:20px;line-height:1;color:inherit;opacity:.6;cursor:pointer;border-radius:8px}" +
    ".vm-pom .x:focus-visible,.vm-pom-hello button:focus-visible,.vm-pom-hello select:focus-visible{outline:3px solid #f2c94c;outline-offset:2px}" +
    ".vm-pom.d img{width:48px;height:48px;margin:0 -6px -6px 0}.vm-pom.d .dym{margin-bottom:0;border-radius:12px;font-size:14px}" +
    ".vm-pom.wej{animation:vmPom .35s ease-out}@keyframes vmPom{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}" +
    "@media (max-width:1099px){.vm-pom{bottom:calc(86px + env(safe-area-inset-bottom,0px))}}" +
    "@media (max-width:600px){.vm-pom img{width:84px;height:84px;margin:0 -10px -10px 0}.vm-pom .dym{margin-bottom:30px}.vm-pom.d img{width:40px;height:40px}.vm-pom.d .dym{margin-bottom:0}}" +
    ".vm-pom-hello{display:flex;align-items:center;gap:14px;background:#fbf3d9;border-radius:14px;padding:12px 16px;margin:0 0 16px;font:500 16px/1.45 Manrope,Inter,system-ui,sans-serif;color:#161a2b}" +
    ".vm-pom-hello img{width:84px;height:84px;flex:none}.vm-pom-hello.d img{width:40px;height:40px}.vm-pom-hello.off{background:none;padding:0;font-size:14px;color:#5c6173}" +
    ".vm-pom-hello .tekst{flex:1;min-width:0}.vm-pom-hello b{color:#1f2a55}.vm-pom-hello a{font-weight:700}" +
    ".vm-pom-hello label{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:#5c6173;margin-top:6px}" +
    ".vm-pom-hello select{font:inherit;font-size:14px;min-height:36px;border:1px solid #d6d1c6;border-radius:8px;padding:4px 8px;background:#fff;color:#1f2a55}";
  document.head.appendChild(css);

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function los(a) { return a[Math.floor(Math.random() * a.length)]; }

  // ---- дымок у кутку (сторінки завдань) ----
  var el = null, zeg = null;
  function schowaj() { clearTimeout(zeg); if (el) { el.remove(); el = null; } }
  function pokaz(nastroj, html, ms) {
    var t = tryb(); if (t === "wylaczony") return;
    if (t === "dyskretny" && nastroj === "joy") nastroj = "hello";
    schowaj();
    el = document.createElement("div");
    el.className = "vm-pom" + (t === "dyskretny" ? " d" : "") + (nastroj === "joy" && t === "pelny" ? " joy" : "") + (malo || t === "dyskretny" ? "" : " wej");
    el.setAttribute("role", "status");
    el.innerHTML = '<img src="' + IMG + nastroj + '.svg" alt="" aria-hidden="true"><div class="dym">' + html +
      '<button type="button" class="x" aria-label="Zamknij">×</button></div>';
    el.querySelector(".x").onclick = schowaj;
    document.body.appendChild(el);
    zeg = setTimeout(schowaj, ms || 7000);
  }

  var PODP = [
    "<b>Nie szkodzi!</b> Porównaj swój wynik z poprawnym i znajdź krok, w którym się rozjechało.",
    "<b>Prawie!</b> Zapisz, co jest dane, a co trzeba obliczyć. Reszta wyjdzie.",
    "<b>Spokojnie.</b> Sprawdź jednostki i to, o co dokładnie pyta zadanie.",
    "<b>Błąd to informacja.</b> To zadanie trafi do powtórki. Wróć do niego jutro.",
    "<b>Zrób szkic</b> albo tabelkę. Często od razu widać, co dalej."
  ];
  var seria = 0, zle = 0, ostatnia = -1;
  addEventListener("vm-zadanie", function (e) {
    var good = !!(e.detail && e.detail.good);
    if (good) {
      seria++; zle = 0;
      if (seria === 3) pokaz("joy", "<b>Trzy dobre z rzędu!</b> Tak trzymaj.", 4000);
      else if (seria >= 5 && seria % 5 === 0) pokaz("joy", "<b>" + seria + " dobrych odpowiedzi z rzędu!</b> " + (seria >= 10 ? "Jesteś w świetnej formie." : "Świetna seria."), 4500);
      else schowaj();
    } else {
      seria = 0; zle++;
      if (zle >= 2) { pokaz("hint", "<b>Dwa trudne z rzędu?</b> Zajrzyj do „Powtórz wiadomości” na górze tematu i wróć do zadań.", 9000); return; }
      var i; do { i = Math.floor(Math.random() * PODP.length); } while (i === ostatnia && PODP.length > 1);
      ostatnia = i; pokaz("hint", PODP[i], 8000);
    }
  });

  // ---- вітання над «Mój dzień» у кабінеті учня ----
  if (!/^\/konto(\/|$)/.test(p)) return;
  function powitanie() {
    var dz = document.querySelector(".dzien"); if (!dz || dz.previousElementSibling && dz.previousElementSibling.classList.contains("vm-pom-hello")) return;
    var t = tryb(), box = document.createElement("div");
    var h2 = dz.querySelector(".dalej h2"), a = dz.querySelector(".dalej a");
    var sel = '<label>Pomocnik: <select aria-label="Pomocnik Delta">' +
      [["pelny", "pełny"], ["dyskretny", "dyskretny"], ["wylaczony", "wyłączony"]].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === t ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></label>";
    if (t === "wylaczony") { box.className = "vm-pom-hello off"; box.innerHTML = '<div class="tekst">' + sel + "</div>"; }
    else {
      var godz = new Date().getHours(), cz = godz < 5 || godz >= 18 ? "Dobry wieczór!" : "Cześć!";
      var co = h2 && a ? "Dziś: <b>" + esc(h2.textContent) + '</b>. <a href="' + esc(a.getAttribute("href")) + '">' + esc(a.textContent) + "</a>" : "Wybierz temat i zrób kilka zadań. Krok po kroku.";
      box.className = "vm-pom-hello" + (t === "dyskretny" ? " d" : "");
      box.innerHTML = '<img src="' + IMG + 'hello.svg" alt="Delta, pomocnik" width="84" height="84"><div class="tekst"><b>' + cz + "</b> " + co + "<br>" + sel + "</div>";
    }
    box.querySelector("select").onchange = function () { ls(KLUCZ, this.value); box.remove(); powitanie(); };
    dz.parentNode.insertBefore(box, dz);
  }
  new MutationObserver(powitanie).observe(document.documentElement, { childList: true, subtree: true });
  powitanie();
})();
