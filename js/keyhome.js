// Nebulux OS: the window that looks active has the keyboard (5.1), like Windows and macOS. Start, the taskbar, a menu, a
// question, a message you close or moving the window only borrow it: when they're done, the cursor is back where you were,
// so you just go on typing.
"use strict";
(function () {
  const places = new WeakMap(); // a window -> where the keyboard was in it, the latest first: { el, range }
  const words = (e) => e.tagName === "TEXTAREA" || e.isContentEditable; // a text you're writing
  const alive = (e) => e.isConnected && !e.disabled && e.getClientRects().length > 0;
  const winOf = (e) => (e && e.closest ? e.closest("#windows > .win") : null);
  const big = (el, win) => { const a = el.getBoundingClientRect(), b = win.getBoundingClientRect(); return a.width * a.height > 0.2 * b.width * b.height; }; // the document itself, not a small box

  // ----- remember where you are -----
  const put = (el) => { const win = winOf(el); if (!win || el.closest(".titlebar")) return null; const L = places.get(win) || [], i = L.findIndex((p) => p.el === el), p = i < 0 ? { el } : L.splice(i, 1)[0]; L.unshift(p); if (L.length > 4) L.length = 4; places.set(win, L); return p; };
  const range = (p) => { if (!p || !p.el.isContentEditable) return; const s = getSelection(); if (s.rangeCount && p.el.contains(s.anchorNode)) p.range = s.getRangeAt(0).cloneRange(); };
  addEventListener("focusin", (e) => { put(e.target); }, true);
  addEventListener("focusout", (e) => { const win = winOf(e.target), L = win && places.get(win); if (L && L[0] && L[0].el === e.target) range(L[0]); }, true);
  const note = () => { const a = document.activeElement; if (a && a !== document.body) range(put(a)); }; // (a page in a frame, like a game, doesn't tell when it gets the keyboard)
  NX.placeNote = note;

  // ----- and go back there -----
  const back = (win) => {
    const L = places.get(win) || []; let p = L[0]; if (!p) return false; if (!alive(p.el)) p = L.find((x) => words(x.el) && alive(x.el)); if (!p) return false;
    p.el.focus({ preventScroll: true });
    if (p.range && p.range.startContainer.isConnected && p.el.contains(p.range.startContainer)) try { const s = getSelection(); s.removeAllRanges(); s.addRange(p.range); } catch (e) { /* the start of it is fine */ }
    return true;
  };
  const touch = () => matchMedia("(pointer: coarse)").matches; // (there, the cursor in a text would bring up the on-screen keyboard)
  NX.placeBack = (w) => { const a = document.activeElement; if (!(a && w.el.contains(a)) && !touch()) back(w.el); };
  const FLY = ["start", "qs", "cal", "ctx", "widgets", "clip", "taskview", "switcher", "oobe"], OVER = "#lock:not(.out),#nx-proj,#nx-run,#nx-snip,#nx-cpick,#nx-qs,#nx-grid,#nx-keys,#nx-sec,#nx-alarm,#nx-saver,body > .nx-ask,body > .rt-soon,body > [aria-modal=true]";
  const open = () => FLY.some((id) => { const e = document.getElementById(id); return e && !e.hidden; }) || [...document.querySelectorAll(OVER)].some((e) => !e.hidden);
  let ptr = false, was = null, up = false;
  const nowhere = () => { const a = document.activeElement; return !a || a === document.body || a === document.documentElement || !a.isConnected || !a.getClientRects().length || (ptr && !!a.closest("#taskbar, .titlebar, #toasts")); };
  const home = () => { if (!NX.me || touch() || document.documentElement.classList.contains("nx-drag") || open() || !nowhere()) return; const w = NX.topWin && NX.topWin(); if (w && w.el.classList.contains("active")) back(w.el); };
  NX.keyHome = home;

  addEventListener("pointerdown", (e) => { ptr = true; note(); was = { el: e.target, open: open() }; }, true);
  addEventListener("keydown", () => { ptr = false; }, true);
  const after = () => {
    const d = was; was = null; if (!d || !d.el || !d.el.closest) return;
    setTimeout(() => {
      const t = d.el, win = t.isConnected ? winOf(t) : null;
      if (win && !t.closest(".titlebar")) { // an empty part of a window: the text you're writing keeps the keyboard, everything else is the app's own business
        const a = document.activeElement; if (a && a !== document.body) return; const L = (places.get(win) || []).filter((p) => words(p.el)); places.set(win, L); if (!L.length || !alive(L[0].el) || !big(L[0].el, win)) return;
      } else if (t.isConnected && !d.open && t.closest("#desktop") && !t.closest("#taskbar, .titlebar")) return; // the desktop itself, with nothing open: that's where you want to be
      home();
    }, 40);
  };
  addEventListener("pointerup", after, true); addEventListener("pointercancel", after, true);
  // whatever was open over the windows has closed
  const look = () => { const now = open(); if (up && !now) setTimeout(home, 30); up = now; };
  { const o = new MutationObserver(look); for (const id of [...FLY, "lock"]) { const e = document.getElementById(id); if (e) o.observe(e, { attributes: true, attributeFilter: ["hidden", "class"] }); } new MutationObserver(look).observe(document.body, { childList: true }); }
  addEventListener("nx:key", note, true); document.addEventListener("nx:signin", () => { setTimeout(home, 60); setTimeout(home, 450); });

  // a button beside the text you're writing (bold, save, a menu) doesn't take the keyboard out of the text
  addEventListener("mousedown", (e) => {
    const a = document.activeElement; if (e.button !== 0 || !a || !words(a) || !e.target.closest) return; const b = e.target.closest("button,[role=button]"), win = winOf(a);
    if (b && win && win.contains(b) && !a.contains(b) && !b.draggable && !b.closest(".titlebar,.nx-ask,[draggable=true]") && big(a, win)) e.preventDefault();
  });
})();
