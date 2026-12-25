// Nebulux OS 5.1: pick up where you left off. The open windows are remembered while you work: which ones, where they are
// and what they show. After a crash the OS page comes back by itself (system/helper/guard.js) and opens them again. After
// a power cut, or when the battery ran out, a small card asks. Signing out or shutting down closes them for good, as before.
"use strict";
(function () {
  const KEY = "open-now", SHOWS = { files: ["path"], settings: ["page"], pdf: ["path"], photos: ["path"], media: ["path"] };
  let on = false, t = 0, last = "";
  const live = () => !!(NX.native && (!window.NX_NATIVE.fake || /[?&]again/.test(location.search))); // (in a browser tab, closing the tab isn't a crash)
  const here = () => innerWidth + "x" + innerHeight; // (on a screen of another size, or at another scale, they're put where they fit)
  const windows = () => [...NX.wins.values()].filter((w) => !w.el.classList.contains("closing")).sort((a, b) => (+a.el.style.zIndex) - (+b.el.style.zIndex)).slice(-12).map((w) => {
    const id = w.base || w.id, o = Object.assign({}, w.shows ? w.shows() : w.gave), keep = {}; for (const k of SHOWS[id] || []) if (typeof o[k] === "string" && o[k].length < 600) keep[k] = o[k];
    return { id, ...(w.id !== id ? { as: w.id } : {}), x: w.x, y: w.y, w: w.w, h: w.h, max: !!w.max, min: !!w.min, snap: w.snap || "", on: here(), o: keep };
  });
  const save = () => { if (!on || !NX.me || !live()) return; const L = windows(), s = JSON.stringify(L); if (s !== last) { last = s; NX.setData(KEY, L); } }, soon = () => { clearTimeout(t); t = setTimeout(save, 700); };
  setInterval(save, 10000); addEventListener("pointerup", soon, true); addEventListener("keyup", soon, true); // (moved, resized, minimized, another folder or page)
  document.addEventListener("nx:winopen", (e) => { const w = NX.wins.get(e.detail); if (w && NX._opts) w.gave = NX._opts; soon(); });
  const open0 = NX.open; NX.open = (id, o) => { NX._opts = o && typeof o === "object" ? o : null; try { const w = NX.winsOf(id)[0] || NX.wins.get(id); if (w && o) w.gave = Object.assign({}, w.gave, o); return open0(id, o); } finally { NX._opts = null; } };
  const close0 = NX.close; NX.close = (id, f) => { const r = close0(id, f); soon(); return r; };
  // signing out, restarting and shutting down: nothing to pick up
  const all0 = NX.closeAll; NX.closeAll = (...a) => { const me = NX.me; const r = all0(...a); clearTimeout(t); last = ""; if (me && NX.me && live()) NX.setData(KEY, []); return r; };

  // (5.2: a document's window comes back as the same one, "write-2", because its document is kept under that name)
  const bring = (L) => { NX.bringing = true; setTimeout(() => { NX.bringing = false; }, L.length * 180 + 300); L.forEach((x, i) => setTimeout(() => {
    if (!NX.me || !NX.apps[x.id]) return; const docs = NX.apps[x.id].docs, as = x.as || x.id, again = NX.wins.has(x.id) && NX.openNew && x.id !== "settings", w = docs ? NX.wins.get(as) || NX.openNew(x.id, x.o || {}, as) : again ? NX.openNew(x.id, x.o || {}) : NX.open(x.id, x.o || {}); if (!w || !w.el) return;
    if (x.max !== !!w.max) NX.toggleMax(w.id); if (!x.max && innerWidth > 700) { w.x = x.x; w.y = x.y; w.w = x.w; w.h = x.h; w.snap = null; NX.putBack && NX.putBack(w, x.snap, x.on !== here()); }
    if (x.min) NX.minimize(w.id);
  }, i * 180)); };
  const names = (L) => { const N = [...new Set(L.map((x) => NX.apps[x.id].name))]; return N.length > 3 ? N.slice(0, 3).join(", ") + " and " + (N.length - 3) + " more" : N.length > 1 ? N.slice(0, -1).join(", ") + " and " + N[N.length - 1] : N[0]; };
  document.addEventListener("nx:signin", (e) => {
    if (e.detail && e.detail.back) return; const crashed = NX.native ? window.NX_NATIVE.crashed : null; if (NX.native) window.NX_NATIVE.crashed = null; const said = crashed && crashed.why === "stuck" ? "Nebulux OS wasn't answering and started again." : "Nebulux OS had a problem and started again.";
    const L = live() ? (NX.data(KEY, []) || []).filter((x) => x && NX.apps[x.id] && !NX.apps[x.id].url && !NX.apps[x.id].browser) : []; on = true; last = "";
    if (!L.length) { if (crashed) setTimeout(() => NX.me && NX.toast(said), 1500); return; }
    if (crashed) { setTimeout(() => { bring(L); NX.toast(said + " Your windows are back."); }, 900); return; }
    if (NX.prefs().reopenApps) return; // Settings > Apps > Reopen my apps when I sign in does it
    setTimeout(() => { if (NX.me) card(L); }, 1200);
  });
  function card(L) {
    const old = document.getElementById("nx-again"); if (old) old.remove(); const c = document.createElement("div"); c.id = "nx-again"; c.setAttribute("role", "dialog"); c.setAttribute("aria-label", "Pick up where you left off");
    c.innerHTML = `<div class="ag-ic">${[...new Set(L.map((x) => x.id))].slice(0, 5).map((id) => NX.icon(NX.apps[id].icon || id, 30)).join("")}</div><b>Pick up where you left off?</b><p>You had ${NX.esc(names(L))} open.</p><div class="ag-b"><button class="btn primary" data-ag="yes">Open ${L.length === 1 ? "it" : "them"} again</button><button class="btn" data-ag="no">Not now</button></div>`;
    const end = () => { c.classList.add("out"); setTimeout(() => c.remove(), 260); };
    c.onclick = (e) => { const b = e.target.closest("[data-ag]"); if (!b) return; end(); if (b.dataset.ag === "yes") bring(L); }; c.onkeydown = (e) => { if (e.key === "Escape") end(); };
    document.getElementById("desktop").appendChild(c); NX.corner(c); // (messages show above the card)
    setTimeout(() => { if (c.isConnected) end(); }, 60000); // it goes away by itself after a minute
  }
})();
