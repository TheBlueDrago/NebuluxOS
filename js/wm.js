// Nebulux OS window manager: open, focus, drag (drag to the top edge to maximize, to a side to snap half), resize from
// any edge or corner, minimize, maximize and close. One window per app; opening it again brings it to the front.
"use strict";
window.NX = window.NX || {};
// The cursor goes into a field a moment after a form or a window is drawn. Not when you're already in another field by then: with
// fast hands, or on a slow computer, the rest of a password was typed into the field for the email, in plain sight (5.1).
NX.focusSoon = (get, ms = 30, o = {}) => {
  const was = document.activeElement, field = (e) => !!e && e !== document.body && (e.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName));
  return setTimeout(() => { const a = document.activeElement; if (a !== was && field(a)) return; const e = get(); if (!e || !e.isConnected) return; e.focus(o.still ? { preventScroll: true } : undefined); if (o.select && e.select) e.select(); }, ms);
};
(function () {
  const wins = new Map(); let z = 10, desk = null;
  NX.apps = NX.apps || {};
  NX.wins = wins;
  const area = () => { const r = desk.getBoundingClientRect(); return { w: r.width, h: r.height }; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function place(w) {
    const s = w.el.style;
    if (w.max) { s.left = "0px"; s.top = "0px"; s.width = "100%"; s.height = "100%"; return; }
    s.left = w.x + "px"; s.top = w.y + "px"; s.width = w.w + "px"; s.height = w.h + "px";
  }
  function fit(w) {
    const A = area(); w.w = clamp(w.w, w.minW, A.w); w.h = clamp(w.h, w.minH, A.h);
    w.x = clamp(w.x, -w.w + 120, A.w - 120); w.y = clamp(w.y, 0, A.h - 40);
  }
  // minimize and restore glide into and out of the app's taskbar button
  const toTaskbar = (w) => { const b = document.querySelector(`#tb-apps [data-app="${w.base}"]`), r = w.el.getBoundingClientRect(); if (!b || !r.width) return "translateY(60px) scale(.6)"; const t = b.getBoundingClientRect(); return `translate(${t.left + t.width / 2 - (r.left + r.width / 2)}px, ${t.top + t.height / 2 - (r.top + r.height / 2)}px) scale(.08)`; };
  const animOK = () => typeof Element.prototype.animate === "function" && !(NX.me && NX.prefs().anim === false) && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  // the keyboard follows the window in front, and the cursor is back where you were when you return to it (js/keyhome.js)
  const keepPlace = (but) => { const a = document.activeElement; if (!a || a === document.body || !a.closest) return; const el = a.closest(".win"); if (!el || el === but) return; if (NX.placeNote) NX.placeNote(); a.blur(); };
  const backToPlace = (w) => { if (NX.placeBack) NX.placeBack(w); };
  NX.focus = (id) => {
    const w = wins.get(id); if (!w) return; const was = w.el.classList.contains("active") && !w.min; if (!was) keepPlace(w.el);
    if (w.min) { w.min = false; const tr = toTaskbar(w); w.el.classList.remove("minimized"); if (animOK()) w.el.animate([{ transform: tr, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" }); }
    w.el.style.zIndex = ++z;
    for (const o of wins.values()) o.el.classList.toggle("active", o === w);
    if (!was) backToPlace(w);
    NX.shell && NX.shell.taskbar();
  };
  // many: one of several that go away together (Nebulux + D). Otherwise the window behind it takes over, like Windows
  NX.minimize = (id, many) => { const w = wins.get(id); if (!w) return; const front = !w.min && w.el.classList.contains("active"); if (w.el.contains(document.activeElement)) keepPlace(null); if (!w.min && animOK()) w.el.animate([{ transform: "none", opacity: 1 }, { transform: toTaskbar(w), opacity: 0 }], { duration: 240, easing: "cubic-bezier(.4,0,.8,.4)" }); w.min = true; w.el.classList.add("minimized"); w.el.classList.remove("active"); if (front && !many && !NX.xfront && !(NX.xwins || []).some((x) => !x.hidden)) { const next = NX.topWin(); if (next) return NX.focus(next.id); } NX.shell && NX.shell.taskbar(); };
  NX.toggleMax = (id) => {
    const w = wins.get(id); if (!w) return; w.max = !w.max; w.snap = null; w.el.classList.toggle("maxed", w.max);
    w.el.querySelector(".wb-max").innerHTML = NX.icon(w.max ? "restore" : "max", 16); w.el.querySelector(".wb-max").title = w.max ? "Restore down" : "Maximize";
    place(w); w.onresize && w.onresize();
  };
  NX.close = (id, force) => {
    const w = wins.get(id); if (!w) return;
    // 4.9.1: an app with changes that aren't in their file yet may ask first (Save, Don't save or Cancel)
    if (w.mayClose && !force) { if (w.asking) return; w.asking = true; if (w.min || !w.el.classList.contains("active")) NX.focus(id); Promise.resolve().then(() => w.mayClose()).then((ok) => { w.asking = false; if (ok) NX.close(id, true); }, () => { w.asking = false; NX.close(id, true); }); return; }
    try { w.onclose && w.onclose(); } catch (e) { console.error(e); }
    for (const f of w.offs.splice(0)) f();
    const wasActive = w.el.classList.contains("active");
    w.el.classList.add("closing"); w.el.classList.remove("active"); wins.delete(id);
    // like Windows: the window behind takes over, so the keyboard (Ctrl + W again, typing) goes to it
    if (wasActive) { const next = NX.topWin(); if (next) NX.focus(next.id); }
    setTimeout(() => w.el.remove(), 140); NX.shell && NX.shell.taskbar();
  };
  NX.closeAll = () => { for (const id of [...wins.keys()]) NX.close(id, true); };
  // the window in front (not minimized)
  NX.topWin = () => [...wins.values()].filter((w) => !w.min).sort((a, b) => (+b.el.style.zIndex) - (+a.el.style.zIndex))[0] || null;
  // Nebulux + arrow keys: left or right half, maximize, restore, minimize
  NX.snap = (id, where) => {
    const w = wins.get(id); if (!w) return; const A = area();
    // quarters, like Windows: a window on a half goes to its top or bottom quarter with Up or Down, and back to the half the other way
    const side = w.snap === "left" || w.snap === "q-tl" || w.snap === "q-bl" ? "l" : w.snap === "right" || w.snap === "q-tr" || w.snap === "q-br" ? "r" : null;
    if (side && (where === "max" || where === "down") && !w.max) {
      const fx = side === "l" ? 0 : 0.5;
      if ((where === "max" && /^q-b/.test(w.snap)) || (where === "down" && /^q-t/.test(w.snap))) { NX.snap(id, side === "l" ? "left" : "right"); return; }
      if (w.snap === "left" || w.snap === "right") { NX.snapRect(id, fx, where === "max" ? 0 : 0.5, 0.5, 0.5); w.snap = "q-" + (where === "max" ? "t" : "b") + side; document.dispatchEvent(new CustomEvent("nx:snapped", { detail: { id, side: w.snap } })); return; }
      if (where === "down") { NX.minimize(id); return; } // a bottom quarter, then Down again: minimize
      if (!w.max) NX.toggleMax(id); return; // a top quarter, then Up again: full size
    }
    if (where === "max") { if (!w.max) NX.toggleMax(id); return; }
    if (where === "down") { if (w.max) NX.toggleMax(id); else if (w.snap) { w.snap = null; w.w = w.rw || w.w; w.h = w.rh || w.h; fit(w); place(w); w.onresize && w.onresize(); } else NX.minimize(id); return; }
    if (w.max) { w.max = false; w.el.classList.remove("maxed"); w.el.querySelector(".wb-max").innerHTML = NX.icon("max", 16); }
    if (!w.snap) { w.rw = w.w; w.rh = w.h; }
    w.snap = where; w.x = where === "left" ? 0 : Math.round(A.w / 2); w.y = 0; w.w = Math.round(A.w / 2); w.h = A.h; place(w); w.onresize && w.onresize();
    document.dispatchEvent(new CustomEvent("nx:snapped", { detail: { id, side: where } }));
  };
  // Nebulux + Shift + Up: the window goes from the top to the bottom of the screen, keeping its width (like Windows)
  NX.stretchTall = (id) => { const w = wins.get(id); if (!w || w.max) return; const A = area(); if (!w.snap) { w.rw = w.w; w.rh = w.h; } w.snap = "zone"; w.y = 0; w.h = A.h; place(w); w.onresize && w.onresize(); };
  // snap layouts: a window takes a part of the screen, given as fractions (x, y, width, height)
  NX.snapRect = (id, fx, fy, fw, fh) => {
    const w = wins.get(id); if (!w) return; const A = area();
    if (w.max) { w.max = false; w.el.classList.remove("maxed"); w.el.querySelector(".wb-max").innerHTML = NX.icon("max", 16); }
    if (!w.snap) { w.rw = w.w; w.rh = w.h; }
    w.snap = "zone"; w.x = Math.round(A.w * fx); w.y = Math.round(A.h * fy); w.w = Math.round(A.w * fw); w.h = Math.round(A.h * fh); place(w); NX.focus(id); w.onresize && w.onresize();
  };
  // Snap groups (5.0.3): windows snapped side by side are remembered together. Hovering one of them on the taskbar
  // shows the group, and one click brings all of them back where they were, even after they were minimized.
  // A group ends when one of its windows is closed, moved, maximized or unsnapped.
  let groups = [], groupT = 0;
  const spot = (w) => w.snap + ":" + w.x + "," + w.y + "," + w.w + "," + w.h;
  const noteGroup = () => { clearTimeout(groupT); groupT = setTimeout(() => {
    const L = [...wins.values()].filter((w) => !w.min && w.snap && !w.max && !w.el.classList.contains("offdesk"));
    if (L.length < 2) return; const ids = L.map((w) => w.id); if (new Set(L.map((w) => w.x + "," + w.y)).size < L.length) return; // two in one spot: not a layout
    groups = [{ ids, spots: Object.fromEntries(L.map((w) => [w.id, spot(w)])) }, ...groups.filter((g) => !g.ids.some((i) => ids.includes(i)))].slice(0, 6);
  }, 60); };
  document.addEventListener("nx:snapped", noteGroup);
  const rectWas = NX.snapRect; NX.snapRect = (...a) => { rectWas(...a); noteGroup(); };
  NX.snapGroupOf = (id) => { groups = groups.filter((g) => g.ids.every((i) => { const w = wins.get(i); return w && !w.max && w.snap && spot(w) === g.spots[i]; })); return groups.find((g) => g.ids.includes(id)) || null; };
  NX.restoreGroup = (id) => { const g = NX.snapGroupOf(id); if (!g) return false; [...g.ids.filter((i) => i !== id), id].forEach((i) => NX.focus(i)); return true; };
  // Nebulux + D: everything out of the way, and back again
  let hidden = null;
  NX.showDesktop = () => {
    if (hidden && hidden.length && ![...wins.values()].some((w) => !w.min)) { for (const id of hidden) if (wins.has(id)) NX.focus(id); hidden = null; return; }
    hidden = [...wins.values()].filter((w) => !w.min).sort((a, b) => (+a.el.style.zIndex) - (+b.el.style.zIndex)).map((w) => w.id); for (const id of hidden) NX.minimize(id, true); // (from the back to the front, so they come back the way they were)
  };
  function resize(w, d, e) { // d: the edges that move, like "se"
    const tip = !e.target.closest(".rz") && w.el.contains(e.target) ? "pointerrawupdate" : "pointermove"; // (pressed on the very tip of a corner, the browser only sends these)
    if (w.max) return; e.preventDefault(); e.stopPropagation();
    document.documentElement.classList.add("nx-drag"); const sx = e.clientX, sy = e.clientY, o = { x: w.x, y: w.y, w: w.w, h: w.h }, A2 = area();
    const mv = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (d.includes("e")) w.w = clamp(o.w + dx, w.minW, A2.w - o.x);
      if (d.includes("s")) w.h = clamp(o.h + dy, w.minH, A2.h - o.y);
      if (d.includes("w")) { const nw = clamp(o.w - dx, w.minW, o.x + o.w); w.x = o.x + o.w - nw; w.w = nw; }
      if (d.includes("n")) { const nh = clamp(o.h - dy, w.minH, o.y + o.h); w.y = o.y + o.h - nh; w.h = nh; }
      w.snap = null; place(w); w.onresize && w.onresize();
    };
    const up = () => { document.documentElement.classList.remove("nx-drag"); removeEventListener(tip, mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
    addEventListener(tip, mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }
  // the edges can be grabbed a little outside the window too, and at its round corners, like Windows (inside, a window is
  // all its app's). Only over the bare desktop or a window behind it.
  const EDGE = { n: "ns", s: "ns", e: "ew", w: "ew", ne: "nesw", sw: "nesw", nw: "nwse", se: "nwse" };
  const edgeAt = (e) => {
    const t = e.target; if (!desk || !NX.me || !t || !t.closest || !t.closest("#desktop") || t.closest("#taskbar")) return null; const own = t.closest("#windows > .win"); if (!own && t.closest("#start,#qs,#cal,#ctx,#widgets,#snapfly,#clip,.dw,.nx-ask,button:not(.dicon),input")) return null;
    const M = e.pointerType === "touch" ? 14 : 7, C = 14, r = desk.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (e.pointerType === "touch" && (own || t.closest(".dicon"))) return null;
    for (const w of [...wins.values()].filter((w) => !w.min && !w.el.classList.contains("offdesk")).sort((a, b) => b.el.style.zIndex - a.el.style.zIndex)) {
      const R = w.x + w.w, B = w.y + w.h, cx = Math.min(x - w.x, R - x), cy = Math.min(y - w.y, B - y); if (w.el === own && (w.max || cx > 8 || cy > 8 || Math.hypot(8 - cx, 8 - cy) < 8)) return null; // (but the tip of a round corner looks like it's outside)
      if (w.max || x < w.x - M || x > R + M || y < w.y - M || y > B + M) continue;
      const d = (y < w.y + C ? "n" : y > B - C ? "s" : "") + (x < w.x + C ? "w" : x > R - C ? "e" : ""); if (d) return [w, d];
    }
    return null;
  };
  let hot = null; const cool = () => { if (hot) hot.el.style.cursor = hot.was; hot = null; };
  addEventListener("pointermove", (e) => { if (e.buttons || e.pointerType === "touch") return; const h = edgeAt(e); if (hot && (!h || hot.el !== e.target)) cool(); if (!h) return; if (!hot) hot = { el: e.target, was: e.target.style.cursor }; e.target.style.cursor = EDGE[h[1]] + "-resize"; }, { passive: true, capture: true });
  addEventListener("pointerdown", (e) => { if (e.button !== 0) return; const h = edgeAt(e); if (!h) return; cool(); if (NX.shell) NX.shell.closeFlyouts(); NX.focus(h[0].id); resize(h[0], h[1], e); }, true);
  // 5.1: a still copy of a window, for the small pictures on the taskbar, in Alt + Tab, Task View and Snap Assist. The colors
  // inside its icons (gradients) get names of their own: they were gone when the real window drew its icons again.
  let copies = 0;
  NX.winClone = (el) => {
    const c = el.cloneNode(true), pre = "k" + ++copies + "-", mine = new Set(); for (const a of ["id", "data-app", "role"]) c.removeAttribute(a);
    c.querySelectorAll("[id]").forEach((x) => { if (x.closest("svg") && x.localName !== "svg") { mine.add(x.id); x.id = pre + x.id; } else x.removeAttribute("id"); });
    if (mine.size) c.querySelectorAll("svg *").forEach((x) => { for (const a of [...x.attributes]) { const m = a.value.indexOf("#") < 0 ? null : /^(url\(["']?#|#)([^"')]+)/.exec(a.value); if (m && mine.has(m[2])) x.setAttribute(a.name, a.value.replace("#" + m[2], "#" + pre + m[2])); } });
    return c;
  };
  // 5.1: several windows of one app, for the apps made for it (File Explorer, Notepad, Terminal, Calculator, Photos,
  // PDF): the second window of "files" is "files-2". Its app entry is made when it's needed, and lists of apps never show it.
  NX.baseApp = (id) => (NX.apps[id] && NX.apps[id].base) || id;
  NX.winsOf = (id) => [...wins.values()].filter((w) => w.base === id).sort((a, b) => (+b.el.style.zIndex) - (+a.el.style.zIndex)); // the front one first
  const MULTI = new Set(["files", "notepad", "terminal", "calculator", "photos", "pdf", "write", "sheets", "slides"]); NX.multi = (id) => MULTI.has(NX.baseApp(id));
  let fresh = false;
  NX.openNew = (id, opts, want) => { // (want: exactly that window, "write-2", when it isn't open)
    const base = NX.baseApp(id), app = NX.apps[base], exact = !!want && want.replace(/-\d+$/, "") === base && !wins.has(want); if (!app || !NX.multi(base) || (!exact && !NX.winsOf(base).length)) return NX.open(base, opts);
    let key = exact ? want : base, n = exact ? +((/-(\d+)$/.exec(want) || [0, 1])[1]) : 1; const keeps = () => !!app.docs && (n > 1 ? NX.data(app.docs + "-" + n, null) != null : !NX.docKept(NX.data(app.docs, null))); // (5.2: a document that comes back in that window)
    if (!opts && !exact && app.docs) opts = { fresh: true }; // (New window: something new, with the templates)
    while (!exact && (wins.has(key) || keeps())) key = base + "-" + ++n;
    if (n > 12) { NX.toast("That's as many " + app.name + " windows as fit. Close one first."); return null; }
    if (key !== base && !NX.apps[key]) Object.defineProperty(NX.apps, key, { value: Object.assign(Object.create(app), { base, icon: app.icon || base }), enumerable: false, configurable: true });
    fresh = true; try { return NX.open(key, opts); } finally { fresh = false; }
  };
  NX.open = (id, opts) => {
    if (!fresh && !wins.has(id) && /-\d+$/.test(id) && !Object.keys(NX.apps).includes(id)) id = id.replace(/-\d+$/, ""); // (a second window that isn't open any more)
    const app = NX.apps[id]; if (!app) return null;
    if (app.winprog && NX.openWinprog) { NX.openWinprog(id); NX.shell && NX.shell.recent(id); return null; }
    if (app.transient) { if (app.again) app.again(); else NX.nativeShow && NX.nativeShow(id); return null; } // a window of no known app: bring it forward
    if (NX.isNative && NX.isNative(id)) { NX.openNative(id); NX.shell && NX.shell.recent(id); return null; }
    if (NX.native && !NX.online() && (app.url || app.browser)) { NX.toast("You're not connected to the internet. Pick a Wi-Fi network first."); NX.shell && NX.shell.openWifi && NX.shell.openWifi(); return null; }
    // on the USB, websites from the Store, YouTube and Google open as their own apps (no browser around them)
    // Google opens in the real web browser on the USB (address bar and tabs, one window that Start and the OS's own windows
    // always tuck away)
    if (id === "google" && NX.browserOK && NX.browserOpen) { NX.browserOpen((opts && opts.url) || (opts && opts.q && "https://www.google.com/search?q=" + encodeURIComponent(opts.q)) || app.browser, false); NX.shell && NX.shell.recent(id); return null; }
    if (NX.webAppOK && (app.url || app.browser)) { NX.webAppOpen(id, (opts && opts.url) || (opts && opts.q && "https://www.google.com/search?q=" + encodeURIComponent(opts.q)) || app.url || app.browser, !!(opts && (opts.url || opts.q))); NX.shell && NX.shell.recent(id); return null; }
    if (NX.browserOK && (app.url || app.browser)) { NX.browserOpen((opts && opts.url) || (opts && opts.q && "https://www.google.com/search?q=" + encodeURIComponent(opts.q)) || app.url || app.browser, !!app.webapp && !(opts && (opts.url || opts.q))); NX.shell && NX.shell.recent(id); return null; }
    if (NX.browserHide) NX.browserHide();
    if (app.url && !NX.webFrames) { if (NX.netOK && !NX.netOK()) { NX.toast(app.name + " needs the internet. " + NX.netWhy()); return null; } window.open(app.url, "_blank", "noopener"); NX.shell && NX.shell.recent(id); return null; }
    if (!fresh && opts && !app.base && app.docs && !NX.winsOf(id).length && (opts.file || opts.html || opts.fresh) && !NX.docKept(NX.data(app.docs, null))) NX.open(id); // (5.2: what isn't in a file yet comes back first, and the file opens beside it)
    if (!fresh && opts && !app.base && app.docs && NX.winsOf(id).length) { const d = NX.docWhere(id, opts); if (d === "new") return NX.openNew(id, opts); if (d) { NX.focus(d.w.id); if (!d.have && d.w.onopts) d.w.onopts(opts); return d.w; } } // 5.2: each document in a window of its own
    if (!fresh && !app.base) { const f = NX.winsOf(id)[0]; if (f) id = f.id; } fresh = false; // (with several windows: the one used last)
    if (wins.has(id)) { NX.focus(id); const w = wins.get(id); if (opts && w.onopts) w.onopts(opts); return w; }
    desk = desk || document.getElementById("windows");
    const A = area(), small = A.w < 700;
    const el = document.createElement("div"); el.className = "win opening"; el.dataset.app = id; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", app.name);
    el.innerHTML = `<div class="titlebar"><span class="wt-ico">${NX.icon(app.icon || id, 16)}</span><span class="wt-name">${NX.esc(app.name)}</span><span class="wt-btns"><button class="wb wb-min" title="Minimize" aria-label="Minimize">${NX.icon("min", 16)}</button><button class="wb wb-max" title="Maximize" aria-label="Maximize">${NX.icon("max", 16)}</button><button class="wb wb-close" title="Close" aria-label="Close">${NX.icon("close", 16)}</button></span></div><div class="win-body"></div>` +
      ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((d) => `<div class="rz rz-${d}" data-d="${d}"></div>`).join("");
    desk.appendChild(el);
    const n = wins.size, w = { id, base: app.base || id, el, app, min: false, max: small, minW: Math.min(app.minW || 360, A.w), minH: Math.min(app.minH || 260, A.h),
      w: Math.min(app.w || 900, A.w - 40), h: Math.min(app.h || 600, A.h - 40), x: 0, y: 0 };
    // 5.1: what an app listens to and repeats through these two ends when its window closes, so closed windows leave the memory
    w.offs = []; w.on = (t, ev, f, o) => { t.addEventListener(ev, f, o); w.offs.push(() => t.removeEventListener(ev, f, o)); }; w.every = (ms, f) => { const i = setInterval(f, ms); w.offs.push(() => clearInterval(i)); return i; };
    w.x = Math.round((A.w - w.w) / 2 + (n % 5) * 26 - 52); w.y = Math.round((A.h - w.h) / 2.4 + (n % 5) * 22 - 44);
    // a new window opens fully on screen (on a narrow screen the step down and left used to push it past the left edge)
    w.x = Math.max(0, Math.min(w.x, A.w - w.w)); w.y = Math.max(0, Math.min(w.y, A.h - w.h)); fit(w);
    wins.set(id, w); el.classList.toggle("maxed", w.max); if (w.max) el.querySelector(".wb-max").innerHTML = NX.icon("restore", 16);
    place(w); NX.focus(id);
    setTimeout(() => el.classList.remove("opening"), 16); // a timer, not an animation frame: frames pause in a hidden tab
    // buttons
    el.querySelector(".wb-min").onclick = (e) => { e.stopPropagation(); NX.minimize(id); };
    el.querySelector(".wb-max").onclick = (e) => { e.stopPropagation(); NX.toggleMax(id); };
    el.querySelector(".wb-close").onclick = (e) => { e.stopPropagation(); NX.close(id); };
    el.addEventListener("pointerdown", () => { if (wins.get(id) === w) NX.focus(id); }, true);
    const tb = el.querySelector(".titlebar");
    // 5.1: an app's tabs live in the title bar (File Explorer, Notepad, Terminal), so the app has more room. s is the row of
    // tabs, sel finds one tab, and move(from, to) puts a tab somewhere else in the row after it was dragged there.
    w.tabStrip = (s, sel, move) => {
      el.classList.add("tabbed"); s.classList.add("wt-tabs"); tb.insertBefore(s, tb.querySelector(".wt-name")); w.tabSel = sel;
      const row = s.querySelector(".tx-strip") || s; let lastOn = "";
      const many = () => {
        const t = s.querySelector(sel + ":not(.on)") || s.querySelector(sel), n = t && t.offsetWidth && t.offsetWidth < 92 ? "many" : "few"; if (s.dataset.n !== n) s.dataset.n = n; // narrow tabs only keep the open one's close button
        s.classList.toggle("tiny", n === "many" && t.offsetWidth < 62);
        // more tabs than fit: the row slides (wheel or finger), and the open tab is always in view
        const over = row.scrollWidth > row.clientWidth + 1; if (s.classList.contains("over") !== over) s.classList.toggle("over", over);
        const L = [...s.querySelectorAll(sel)], on = L.findIndex((x) => x.classList.contains("on")), key = on + "/" + L.length; if (key === lastOn) return; lastOn = key;
        if (over && on >= 0) { const r = row.getBoundingClientRect(), q = L[on].getBoundingClientRect(), pad = 44; if (q.left < r.left + 8) row.scrollLeft -= r.left + 8 - q.left; else if (q.right > r.right - pad) row.scrollLeft += q.right - r.right + pad; }
      };
      s.addEventListener("mousedown", (e) => { if (e.button === 1) e.preventDefault(); }); // the middle button closes a tab; without this it would start scrolling a full row
      row.addEventListener("wheel", (e) => { if (e.ctrlKey || !s.classList.contains("over")) return; e.preventDefault(); row.scrollLeft += e.deltaY || e.deltaX; }, { passive: false });
      const mo = new MutationObserver(many), ro = new ResizeObserver(many); mo.observe(s, { childList: true, subtree: true }); ro.observe(tb); w.offs.push(() => { mo.disconnect(); ro.disconnect(); }); setTimeout(many, 0);
      s.addEventListener("pointerdown", (e) => {
        const t = e.target.closest(sel), L = [...s.querySelectorAll(sel)], from = L.indexOf(t); if (from < 0 || e.button !== 0 || L.length < 2) return;
        const sx = e.clientX, Q = L.map((x) => x.getBoundingClientRect()), mid = (r) => r.left + r.width / 2; let to = from, on = false, ghost = null;
        const out = (ev) => { const r = tb.getBoundingClientRect(); return !!w.tabOut && (ev.clientY < r.top - 34 || ev.clientY > r.bottom + 34 || ev.clientX < r.left - 34 || ev.clientX > r.right + 34); }; // (far enough from the title bar: it becomes its own window)
        const mv = (ev) => {
          let dx = ev.clientX - sx; if (!on && Math.abs(dx) < 6 && !out(ev)) return; if (!on) { on = true; t.classList.add("moving"); s.classList.add("sorting"); }
          const o = out(ev); t.classList.toggle("leaving", o); if (o) { to = from; t.style.transform = ""; L.forEach((x) => (x.style.transform = "")); if (!ghost) { ghost = document.createElement("div"); ghost.id = "tab-ghost"; ghost.innerHTML = t.innerHTML; ghost.querySelectorAll("button.fx-tabx,button.np-tx,button.tx-x,[data-tabx]").forEach((x) => x.remove()); document.body.appendChild(ghost); } ghost.style.transform = "translate(" + (ev.clientX - 40) + "px," + (ev.clientY - 16) + "px)"; return; }
          if (ghost) { ghost.remove(); ghost = null; }
          dx = clamp(dx, Q[0].left - Q[from].left, Q[L.length - 1].right - Q[from].right); t.style.transform = "translateX(" + dx + "px)"; to = from; const by = Q[from].width;
          L.forEach((x, i) => { if (x === t) return; const d = i > from && Q[from].right + dx > mid(Q[i]) ? 1 : i < from && Q[from].left + dx < mid(Q[i]) ? -1 : 0; to += d; x.style.transform = d ? "translateX(" + -d * by + "px)" : ""; });
        };
        const up = (ev) => {
          removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); if (!on) return;
          if (ghost) ghost.remove(); const o = ev.type === "pointerup" && out(ev); s.classList.remove("sorting"); t.classList.remove("moving", "leaving"); for (const x of L) x.style.transform = "";
          const no = (c) => { c.stopPropagation(); c.preventDefault(); }; addEventListener("click", no, { capture: true, once: true }); setTimeout(() => removeEventListener("click", no, true), 0); // letting go isn't a click
          if (o) { const n = w.tabOut(from); Promise.resolve(n).then((v) => { if (!v || !v.el || v.max) return; v.x = Math.round(ev.clientX - desk.getBoundingClientRect().left - Math.min(160, v.w / 3)); v.y = Math.round(ev.clientY - desk.getBoundingClientRect().top - 18); fit(v); place(v); }); return; }
          if (to !== from && ev.type === "pointerup" && move) move(from, to);
        };
        addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
      });
    };
    // on a tab (when there are more of them) or a button of the row, a press is for the tabs; with one tab, dragging it moves the window
    const onTabs = (e) => { const s = e.target.closest(".wt-tabs"); if (!s) return false; const t = w.tabSel && e.target.closest(w.tabSel); return t ? s.querySelectorAll(w.tabSel).length > 1 || (e.target.closest("button") && e.target.closest("button") !== t && !e.target.closest("[role=tab]")) : !!e.target.closest("button"); };
    tb.addEventListener("dblclick", (e) => { if (e.target.closest(".wb") || onTabs(e) || (w.tabSel && e.target.closest(w.tabSel))) return; const a = NX.prefs().titleDbl; if (a === "min") NX.minimize(id); else if (a !== "none") NX.toggleMax(id); }); // 5.0.9: Settings > Personalization > Multitasking
    // right-click the title bar: minimize, maximize, keep this window above the others, close
    // (Alt + Space opens it too, at the top left of the window, with Move and Size for the arrow keys)
    w.sysMenu = (x, y) => {
      NX.menu(x, y, [[w.max ? "Restore" : "Maximize", () => NX.toggleMax(id)], ["Minimize", () => NX.minimize(id)],
        ...(w.max ? [] : [["Move", () => NX.kbMove && NX.kbMove(id, "move")], ["Size", () => NX.kbMove && NX.kbMove(id, "size")]]),
        [w.onTop ? "Stop keeping on top" : "Keep on top", () => { w.onTop = !w.onTop; el.classList.toggle("ontop", w.onTop); NX.toast(w.onTop ? app.name + " stays above other windows." : app.name + " is a normal window again."); }],
        // move it to another desktop (or a new one)
        ...(NX.desks ? [["", null], ...NX.desks.list().filter((d) => !d.current).map((d) => ["Move to " + d.name, () => { NX.desks.move(id, d.id); NX.toast(app.name + " moved to " + d.name + "."); }, "display"]), ["Move to a new desktop", () => { const d = NX.desks.add(true); if (d) { NX.desks.move(id, d.id); NX.toast(app.name + " moved to a new desktop."); } }, "plus"], ["", null]] : []),
        ["Close", () => NX.close(id)]]);
    };
    tb.addEventListener("contextmenu", (e) => { if (!NX.menu || e.defaultPrevented) return; /* (a tab showed its own menu) */ e.preventDefault(); e.stopPropagation(); w.sysMenu(e.clientX, e.clientY); });
    // drag
    tb.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest(".wb") || onTabs(e)) return;
      const A2 = area(), sx = e.clientX, sy = e.clientY; let ox = w.x, oy = w.y, moved = false, hint = document.getElementById("snaphint"), zone = null;
      const mv = (ev) => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        if (!moved) { moved = true; el.classList.add("dragging"); document.documentElement.classList.add("nx-drag");
          if (w.max || w.snap) { const fx = (sx - el.getBoundingClientRect().left) / el.getBoundingClientRect().width; w.max = false; w.snap = null; el.classList.remove("maxed"); el.querySelector(".wb-max").innerHTML = NX.icon("max", 16); w.w = w.rw || w.w; w.h = w.rh || w.h; ox = sx - fx * w.w; oy = 0; } }
        w.x = Math.round(ox + dx); w.y = Math.round(clamp(oy + dy, 0, A2.h - 40)); w.x = clamp(w.x, -w.w + 120, A2.w - 120); place(w);
        const r = desk.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
        const edgeL = px < 6, edgeR = px > A2.w - 6, nearT = py < 60, nearB = py > A2.h - 60;
        zone = (edgeL || edgeR) && (nearT || nearB) ? (nearT ? "t" : "b") + (edgeL ? "l" : "r") : py < 6 ? "max" : edgeL ? "left" : edgeR ? "right" : null; // corners snap to a quarter
        if (NX.me && NX.prefs().snapOn === false) zone = null; // 5.0.9: Snap windows off (Settings > Personalization): a window goes where you drop it
        if (hint) { hint.className = zone ? "show " + zone : ""; }
      };
      const up = () => {
        removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
        el.classList.remove("dragging"); document.documentElement.classList.remove("nx-drag"); if (hint) hint.className = "";
        if (moved && zone) {
          w.rw = w.w; w.rh = w.h;
          if (zone === "max") { w.max = false; NX.toggleMax(id); }
          else if (zone.length === 2) NX.snapRect(id, zone[1] === "l" ? 0 : .5, zone[0] === "t" ? 0 : .5, .5, .5);
          else { const A3 = area(); w.snap = zone; w.x = zone === "left" ? 0 : Math.round(A3.w / 2); w.y = 0; w.w = Math.round(A3.w / 2); w.h = A3.h; place(w); w.onresize && w.onresize(); document.dispatchEvent(new CustomEvent("nx:snapped", { detail: { id, side: zone } })); }
        }
      };
      addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    });
    // resize
    el.querySelectorAll(".rz").forEach((h) => h.addEventListener("pointerdown", (e) => resize(w, h.dataset.d, e)));
    try { if (app.open) app.open(el.querySelector(".win-body"), w, opts || {}); else NX.webView(el.querySelector(".win-body"), w, Object.assign({ url: app.url }, opts || {})); } catch (e) { console.error(e); el.querySelector(".win-body").innerHTML = `<div class="app-error">${NX.esc(app.name)} couldn't start: ${NX.esc(e.message)}${id !== "feedback" && NX.apps.feedback ? `<br><button class="btn sm" data-fbk>Tell us about it</button>` : ""}</div>`; const fb = el.querySelector("[data-fbk]"); if (fb) fb.onclick = () => NX.open("feedback", { area: "Apps", title: app.name + " doesn't start", text: app.name + " showed: " + String(e && e.message || e).slice(0, 300) }); }
    NX.shell && NX.shell.recent(w.base); NX.shell && NX.shell.taskbar();
    document.dispatchEvent(new CustomEvent("nx:winopen", { detail: id }));
    return w;
  };
  // the screen isn't the one this window was put on: halves are half of the new one, and on a smaller one (5.1: a lower resolution, a
  // bigger scale) all of a window is on the screen. Before, its right side with the Close button could be outside.
  const refit = (w, all) => { const A = area(); if (!w.max && (w.snap === "left" || w.snap === "right")) { w.x = w.snap === "left" ? 0 : Math.round(A.w / 2); w.w = Math.round(A.w / 2); w.h = A.h; return; } fit(w); if (all) { w.x = clamp(w.x, 0, Math.max(0, A.w - w.w)); w.y = clamp(w.y, 0, Math.max(0, A.h - w.h)); } };
  // a window that comes back after a crash or a power cut goes where it was (js/again.js; other: it was on another screen size)
  NX.putBack = (w, snap, other) => { if (snap) { w.rw = w.w; w.rh = w.h; w.snap = snap; } if (other) refit(w, true); else fit(w); place(w); w.onresize && w.onresize(); };
  // keep windows on screen when the screen changes size
  let size = [innerWidth, innerHeight]; addEventListener("resize", () => { const less = innerWidth < size[0] || innerHeight < size[1]; size = [innerWidth, innerHeight]; if (!desk) return; for (const w of wins.values()) { refit(w, less); place(w); w.onresize && w.onresize(); } });
})();
