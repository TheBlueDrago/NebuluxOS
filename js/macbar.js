// Nebulux OS 4.5: the Mac layout (Settings > Personalization > Layout). A menu bar across the top: the Nebulux menu,
// the app you're using and its menus, then Wi-Fi, sound, battery, Quick Search and the clock. The taskbar becomes a
// centered floating dock whose icons grow under the pointer. The Windows layout stays the default.
"use strict";
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const on = () => !!(NX.me && NX.prefs().layout === "mac");
  NX.macOn = on;
  let bar = null;
  // the app in front, or the desktop ("Nebulux")
  const front = () => { const w = NX.topWin && NX.topWin(); return w && w.el.classList.contains("active") ? w : null; };
  const appName = () => { const w = front(); return w ? (w.app && w.app.name) || w.id : "Desktop"; };
  // each menu: [label, action] or ["", null] for a line
  const menus = () => {
    const w = front();
    const sendKey = (key, o) => { const t = (w && w.el.querySelector(".content")) || document.body; t.dispatchEvent(new KeyboardEvent("keydown", Object.assign({ key, bubbles: true, cancelable: true, ctrlKey: true }, o || {}))); };
    return [
      ["nebulux", [["About This PC", () => NX.aboutPC ? NX.aboutPC() : NX.open("settings", { page: "about" })], ["Settings", () => NX.open("settings")], ["Nebulux Store", () => NX.open("store")], ["", null],
        ["Force Quit...", () => NX.open("taskmgr")], ["", null], ["Sleep", () => NX.shell.sleep && NX.shell.sleep()], ["Restart...", () => NX.shell.power && NX.shell.power("restart")], ["Shut Down...", () => NX.shell.power && NX.shell.power("off")], ["", null],
        ["Lock Screen", () => NX.shell.lockKeep && NX.shell.lockKeep()], ["Log Out " + ((NX.me && NX.me.name) || "") + "...", () => NX.shell.signOut && NX.shell.signOut()]]],
      ["app", [["About " + appName(), () => NX.open("settings", { page: "apps" })], ["", null], ["Hide " + appName(), () => w && NX.minimize(w.id)], ["Hide Others", () => { for (const o of NX.wins.values()) if (!w || o !== w) NX.minimize(o.id, true); }], ["", null], ["Quit " + appName(), () => w && NX.close(w.id)]]],
      ["File", [["New Window", () => NX.openNew(w ? w.base : "files")], ["New Tab", () => sendKey("t")], ["Open File Explorer", () => NX.open("files")], ["", null], ["Save", () => w && w.save && w.save()], ["Print...", () => w && w.print && w.print()], ["", null], ["Close", () => w && NX.close(w.id)]]],
      ["Edit", [["Undo", () => document.execCommand("undo")], ["Redo", () => document.execCommand("redo")], ["", null], ["Cut", () => document.execCommand("cut")], ["Copy", () => document.execCommand("copy")], ["Paste", () => NX.clip && NX.clip.toggle && NX.clip.toggle()], ["Select All", () => document.execCommand("selectAll")], ["", null], ["Emoji and Symbols", () => document.dispatchEvent(new CustomEvent("nx:key", { detail: "symbols" }))]]],
      ["View", [["Zoom In", () => w && NX.winZoom && NX.winZoom(w, 1)], ["Zoom Out", () => w && NX.winZoom && NX.winZoom(w, -1)], ["Actual Size", () => w && NX.winZoom && NX.winZoom(w, 0)], ["", null], ["Enter Full Screen", () => w && NX.toggleMax(w.id)]]],
      ["Window", [["Minimize", () => w && NX.minimize(w.id)], ["Zoom", () => w && NX.toggleMax(w.id)], ["Tile Left", () => w && NX.snap(w.id, "left")], ["Tile Right", () => w && NX.snap(w.id, "right")], ["", null], ["Show All Windows", () => NX.taskView && NX.taskView()], ["Show Desktop", () => NX.showDesktop && NX.showDesktop()], ["", null],
        ...[...NX.wins.values()].map((o) => [(o === w ? "* " : "") + ((o.app && o.app.name) || o.id), () => NX.focus(o.id)])]],
      ["Help", [["Keyboard Shortcuts", () => NX.shortcuts && NX.shortcuts()], ["Get Help", () => NX.open("help")], ["Send Feedback", () => NX.open("feedback")], ["Get Started", () => NX.open("tips")], ["What's New", () => NX.open("settings", { page: "about" })]]],
    ];
  };
  let openM = null;
  const closeMenu = () => { const m = $("#nx-mbm"); if (m) m.remove(); openM = null; if (bar) bar.querySelectorAll(".mb-m").forEach((b) => b.classList.remove("on")); };
  const showMenu = (btn, key) => {
    closeMenu(); const L = (menus().find((m) => m[0] === key) || [])[1]; if (!L) return; openM = key; btn.classList.add("on");
    const m = document.createElement("div"); m.id = "nx-mbm"; m.setAttribute("role", "menu");
    const KEYS = {"Settings":"Nebulux+I","Force Quit...":"Ctrl+Shift+Esc","Lock Screen":"Nebulux+L","Quit ":"Ctrl+Q","Hide ":"Ctrl+M","New Tab":"Ctrl+T","Save":"Ctrl+S","Print...":"Ctrl+P","Close":"Ctrl+W","Undo":"Ctrl+Z","Redo":"Ctrl+Y","Cut":"Ctrl+X","Copy":"Ctrl+C","Paste":"Nebulux+V","Select All":"Ctrl+A","Emoji and Symbols":"Nebulux+.","Zoom In":"Ctrl++","Zoom Out":"Ctrl+-","Actual Size":"Ctrl+0","Minimize":"Ctrl+M","Tile Left":"Nebulux+Left","Tile Right":"Nebulux+Right","Show All Windows":"Nebulux+Tab","Show Desktop":"Nebulux+D","Keyboard Shortcuts":"Ctrl+/"}, keyOf = (t) => KEYS[t] || (t.startsWith("Quit ") ? KEYS["Quit "] : t.startsWith("Hide ") && t !== "Hide Others" ? KEYS["Hide "] : "");
    m.innerHTML = L.map(([t, fn], i) => (fn ? `<button role="menuitem" data-i="${i}"><span>${NX.esc(t)}</span>${keyOf(t) ? `<kbd>${NX.esc(keyOf(t))}</kbd>` : ""}</button>` : `<i></i>`)).join("");
    const r = btn.getBoundingClientRect(); m.style.left = Math.max(4, Math.min(r.left, innerWidth - 260)) + "px"; document.body.appendChild(m);
    m.onclick = (e) => { const b = e.target.closest("[data-i]"); if (!b) return; closeMenu(); L[+b.dataset.i][1](); };
    const first = m.querySelector("button"); if (first) first.focus({ preventScroll: true });
  };
  const clock = () => { const d = new Date(); return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + "  " + NX.fmtTime(d); };
  function draw() {
    if (!bar) return;
    bar.innerHTML = `<button class="mb-m mb-logo" data-m="nebulux" aria-label="Nebulux menu"><img src="img/nebulux-64.png" alt="" width="16" height="16"></button><button class="mb-m mb-app" data-m="app">${NX.esc(appName())}</button>${["File", "Edit", "View", "Window", "Help"].map((k) => `<button class="mb-m" data-m="${k}">${k}</button>`).join("")}<span class="mb-sp"></span><button class="mb-i" data-a="qs" aria-label="Quick Settings">${NX.icon("wifi", 15)}${NX.icon("volume", 15)}</button><button class="mb-i" data-a="search" aria-label="Search">${NX.icon("search", 15)}</button><button class="mb-i mb-clock" data-a="clock">${NX.esc(clock())}</button>`;
  }
  function apply() {
    const d = document.getElementById("desktop"); if (!d) return; const m = on();
    d.classList.toggle("macl", m); document.documentElement.classList.toggle("macl", m);
    if (m && !bar) {
      bar = document.createElement("nav"); bar.id = "nx-menubar"; bar.setAttribute("aria-label", "Menu bar"); d.appendChild(bar);
      bar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-m]"); if (b) { e.stopPropagation(); if (openM === b.dataset.m) closeMenu(); else showMenu(b, b.dataset.m); return; }
        const a = e.target.closest("[data-a]"); if (!a) return; e.stopPropagation(); closeMenu();
        if (a.dataset.a === "qs") $("#tb-qs").click(); if (a.dataset.a === "clock") $("#tb-clock").click(); if (a.dataset.a === "search") (NX.quickSearch ? NX.quickSearch() : NX.shell.toggleStart(true));
      });
      // like the Mac: with a menu open, moving across the bar opens the next one
      bar.addEventListener("pointerover", (e) => { const b = e.target.closest("[data-m]"); if (b && openM && openM !== b.dataset.m) showMenu(b, b.dataset.m); });
    }
    if (!m && bar) { bar.remove(); bar = null; closeMenu(); }
    draw();
  }
  addEventListener("pointerdown", (e) => { if (openM && !e.target.closest("#nx-mbm, #nx-menubar")) closeMenu(); }, true);
  addEventListener("keydown", (e) => {
    const m = $("#nx-mbm"); if (!m) return;
    if (e.key === "Escape") { e.preventDefault(); closeMenu(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const L = [...m.querySelectorAll("button")], i = L.indexOf(document.activeElement); L[(i + (e.key === "ArrowDown" ? 1 : -1) + L.length) % L.length].focus(); }
  }, true);
  NX.macApply = apply;
  document.addEventListener("nx:prefs", (e) => { if (!e.detail || e.detail === "layout") apply(); });
  document.addEventListener("nx:signin", apply);
  // the app name and menus follow the window you're using
  document.addEventListener("nx:winopen", () => setTimeout(draw, 50));
  addEventListener("pointerup", () => setTimeout(() => { if (!openM) draw(); }, 60), true);
  setInterval(() => { if (bar && !openM) { const c = bar.querySelector(".mb-clock"); if (c) c.textContent = clock(); const a = bar.querySelector(".mb-app"); if (a && a.textContent !== appName()) draw(); } }, 1000);
  setTimeout(apply, 0);
})();

// ---------- the Mac layout's dock: the first icon opens every app (like Launchpad), and an app's icon bounces as it opens ----------
(function () {
  addEventListener("click", (e) => {
    if (!NX.macOn || !NX.macOn() || !e.target.closest("#tb-start")) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (NX.appGrid) NX.appGrid();
  }, true);
  document.addEventListener("nx:winopen", (e) => {
    if (!NX.macOn || !NX.macOn() || document.documentElement.classList.contains("noanim")) return;
    setTimeout(() => { const b = document.querySelector(`#tb-apps [data-app="${CSS.escape(String(e.detail))}"]`); if (!b || !b.animate) return;
      b.animate([{ transform: "translateY(0)" }, { transform: "translateY(-18px)", offset: 0.25 }, { transform: "translateY(0)", offset: 0.5 }, { transform: "translateY(-9px)", offset: 0.72 }, { transform: "translateY(0)" }], { duration: 760, easing: "ease-out" }); }, 30);
  });
})();

// ---------- the Mac layout's app keys: Ctrl + Q quits the app in front, Ctrl + M minimizes it ----------
addEventListener("keydown", (e) => {
  if (!NX.macOn || !NX.macOn() || !e.ctrlKey || e.shiftKey || e.altKey || NX.meta(e) || e.repeat) return;
  const k = (e.key || "").toLowerCase(); if (k !== "q" && k !== "m") return;
  const w = NX.topWin && NX.topWin(); if (!w || !w.el.classList.contains("active")) return;
  e.preventDefault(); e.stopPropagation(); if (k === "q") NX.close(w.id); else NX.minimize(w.id);
}, true);

// ---------- 4.6: more of the Mac ----------
(function () {
  const $ = (s) => document.querySelector(s);
  // About This PC (the Nebulux menu): a small card like "About This Mac", with the real details on the USB
  NX.aboutPC = async () => {
    let o = $("#nx-about"); if (o) { o.remove(); return; }
    o = document.createElement("div"); o.id = "nx-about"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "About This PC");
    const row = (k, v) => `<div><span>${k}</span><b>${NX.esc(String(v))}</b></div>`;
    const fill = (i) => `<div class="ab-card"><div class="ab-dots"><i></i><i></i><i></i></div><img src="img/nebulux-64.png" alt="" width="96" height="96"><h2>Nebulux OS</h2><small>Version ${NX.esc(NX.version)}</small><div class="ab-rows">${row("Name", NX.pcName ? NX.pcName() : "Nebulux PC")}${i ? row("Processor", i.cpu) + row("Memory", i.memoryGB + " GB") : row("Processor threads", navigator.hardwareConcurrency || "Unknown")}${row("Screen", screen.width + " x " + screen.height)}${row("Runs from", NX.native ? "The Nebulux OS USB" : "This browser tab")}</div><button class="btn" data-more>More Info...</button><p class="ab-c">© Nebulux LLC</p></div>`;
    o.innerHTML = fill(null); document.body.appendChild(o);
    const wire = () => { o.querySelector(".ab-dots i").onclick = () => o.remove(); o.querySelector("[data-more]").onclick = () => { o.remove(); NX.open("settings", { page: "about" }); }; };
    wire(); o.addEventListener("pointerdown", (e) => { if (e.target === o) o.remove(); }); o.addEventListener("keydown", (e) => { if (e.key === "Escape") o.remove(); }); o.tabIndex = -1; o.focus();
    if (NX.native) { try { const i = await NX.api("GET", "/info"); if (document.body.contains(o)) { o.innerHTML = fill(i); wire(); } } catch (e) { /* the basic details stay */ } }
  };
  // Mac keys: Ctrl + Space is Spotlight (Quick Search), Ctrl + Up is Mission Control (Task View)
  addEventListener("keydown", (e) => {
    if (!NX.macOn || !NX.macOn() || !e.ctrlKey || NX.meta(e) || e.altKey || e.shiftKey || e.repeat) return;
    if (e.code === "Space") { e.preventDefault(); e.stopPropagation(); if (NX.quickSearch) NX.quickSearch(); }
    else if (e.key === "ArrowUp" && !/input|textarea/i.test((e.target && e.target.tagName) || "")) { e.preventDefault(); e.stopPropagation(); if (NX.taskView) NX.taskView(); }
  }, true);
})();

// ---------- the Mac layout's dock ends with the Recycle Bin, after a thin line, like the Mac's Trash ----------
(function () {
  const put = () => {
    const c = document.querySelector("#taskbar .tb-center"); if (!c) return;
    let b = document.getElementById("tb-macbin");
    if (!NX.macOn || !NX.macOn()) { if (b) b.remove(); const l = document.getElementById("tb-macsep"); if (l) l.remove(); return; }
    if (!b) { const sep = document.createElement("i"); sep.id = "tb-macsep"; b = document.createElement("button"); b.id = "tb-macbin"; b.className = "tb-btn"; b.setAttribute("aria-label", "Recycle Bin"); b.title = "Recycle Bin";
      b.onclick = (e) => { e.stopPropagation(); NX.open("files", { path: "::trash" }); }; c.appendChild(sep); c.appendChild(b); }
    const ic = NX.binFull ? "binfull" : "binempty"; if (b.dataset.ic !== ic) { b.dataset.ic = ic; b.innerHTML = NX.icon(ic, 26); }
  };
  NX.macBin = put;
  document.addEventListener("nx:prefs", (e) => { if (!e.detail || e.detail === "layout") setTimeout(put, 0); });
  document.addEventListener("nx:signin", () => setTimeout(put, 0));
  setInterval(put, 2000); setTimeout(put, 0);
})();
