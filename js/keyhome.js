// Nebulux OS: the window that looks active has the keyboard (5.1), like Windows and macOS. Start, the taskbar, a menu, a
// question, a message you close or moving the window only borrow it: when they're done, the cursor is back where you were,
// so you just go on typing. When what had the keyboard is gone (a list drawn again, a question answered), the window itself
// has it, so its keys go on working (Ctrl + Z, F2, the arrows).
"use strict";
(function () {
  const places = new WeakMap(); // a window -> where the keyboard was in it, the latest first: { el, range, left }
  const words = (e) => e.tagName === "TEXTAREA" || e.isContentEditable; // a text you're writing
  const alive = (e) => e.isConnected && !e.disabled && e.getClientRects().length > 0;
  const winOf = (e) => (e && e.closest ? e.closest("#windows > .win") : null);
  const whole = (e) => e.classList && e.classList.contains("win-body"); // the window itself, not a place in it
  const none = (a) => !a || a === document.body || a === document.documentElement || !a.isConnected || !a.getClientRects().length;
  const share = (el, win) => { const a = el.getBoundingClientRect(), b = win.getBoundingClientRect(); return (a.width * a.height) / Math.max(1, b.width * b.height); }; // how much of the window it is: the document itself, or a small box

  // ----- remember where you are -----
  let done = null; // Enter or Esc in a small box: it's finished, nobody goes back into it
  const put = (el) => { const win = winOf(el); if (!win || whole(el) || el.closest(".titlebar")) return null; const L = places.get(win) || [], i = L.findIndex((p) => p.el === el), p = i < 0 ? { el } : L.splice(i, 1)[0]; p.left = false; L.unshift(p); if (L.length > 5) L.length = 5; places.set(win, L); return p; };
  const range = (p) => { if (!p || !p.el.isContentEditable) return; const s = getSelection(); if (s.rangeCount && p.el.contains(s.anchorNode)) p.range = s.getRangeAt(0).cloneRange(); };
  addEventListener("focusin", (e) => { put(e.target); }, true);
  addEventListener("focusout", (e) => { const win = winOf(e.target), L = win && places.get(win), p = L && L[0]; if (!p || p.el !== e.target) return; range(p); if (done && done.el === p.el && !e.relatedTarget && Date.now() - done.at < 200) p.left = true; }, true);
  const note = () => { const a = document.activeElement; if (!none(a)) range(put(a)); }; // (a page in a frame, like a game, doesn't tell when it gets the keyboard)
  NX.placeNote = note;

  // ----- and go back there -----
  const touch = () => matchMedia("(pointer: coarse)").matches; // (there, the cursor in a text would bring up the on-screen keyboard)
  const pane = (win, body) => [...body.querySelectorAll('[tabindex="0"]')].find((e) => alive(e) && share(e, win) > 0.2); // the part of an app that takes its keys: the files, the cells, the slide
  const doc = (win, body) => (touch() ? null : [...body.querySelectorAll('[contenteditable="true"], textarea')].find((e) => alive(e) && !e.readOnly && share(e, win) > 0.2)); // a new letter or a note: just start typing
  const intoDoc = (e) => { e.focus({ preventScroll: true }); if (e.dataset.caret === "end" && e.isContentEditable) try { const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (x) { /* the start of it is fine */ } };
  const back = (win) => {
    const L = (places.get(win) || []).filter((p) => !p.left && !(touch() && (words(p.el) || p.el.tagName === "INPUT"))), body = win.querySelector(".win-body");
    let p = L[0] && alive(L[0].el) ? L[0] : L.find((x) => words(x.el) && alive(x.el)); const own = !p && body && pane(win, body); if (own) return own.focus({ preventScroll: true });
    if (!p && body) { const d = doc(win, body); if (d) return intoDoc(d); }
    p = p || L.find((x) => !/^(INPUT|SELECT)$/.test(x.el.tagName) && alive(x.el));
    if (!p) { if (!body) return; const f = body.querySelector("iframe"); if (f && alive(f) && share(f, win) > 0.6) f.focus({ preventScroll: true }); else { body.tabIndex = -1; body.focus({ preventScroll: true }); } return; }
    p.el.focus({ preventScroll: true });
    if (p.range && p.range.startContainer.isConnected && p.el.contains(p.range.startContainer)) try { const s = getSelection(); s.removeAllRanges(); s.addRange(p.range); } catch (e) { /* the start of it is fine */ }
  };
  NX.placeBack = (w) => { const a = document.activeElement; if (none(a) || whole(a) || !w.el.contains(a)) back(w.el); };
  const FLY = ["start", "qs", "cal", "ctx", "widgets", "clip", "taskview", "switcher", "oobe"], OVER = "#lock:not(.out),#nx-proj,#nx-run,#nx-snip,#nx-cpick,#nx-qs,#nx-grid,#nx-keys,#nx-sec,#nx-saver,body > .nx-ask,body > .rt-soon,body > [aria-modal=true]";
  const open = () => FLY.some((id) => { const e = document.getElementById(id); return e && !e.hidden; }) || [...document.querySelectorAll(OVER)].some((e) => !e.hidden);
  let ptr = false, was = null, up = false;
  const nowhere = () => { const a = document.activeElement; return none(a) || whole(a) || (ptr && !!a.closest("#taskbar, .titlebar, #toasts")); };
  const home = () => { if (!NX.me || document.documentElement.classList.contains("nx-drag") || !nowhere() || open()) return; const w = NX.topWin && NX.topWin(); if (w && w.el.classList.contains("active")) back(w.el); };
  NX.keyHome = home;

  // a click on the desktop itself (or one of its icons) goes there: no window has the keyboard, and none looks like it
  const desk = (t) => t.id === "desktop" || !!t.closest("#icons");
  addEventListener("pointerdown", (e) => {
    ptr = true; note(); if (!e.target.closest) return; was = { el: e.target, open: open() };
    if (e.button === 0 && NX.me && !was.open && desk(e.target)) { const w = NX.topWin && NX.topWin(); if (w && w.el.classList.contains("active")) { w.el.classList.remove("active"); if (winOf(document.activeElement)) document.activeElement.blur(); if (NX.shell) NX.shell.taskbar(); } }
  }, true);
  addEventListener("keydown", (e) => { ptr = false; if ((e.key === "Enter" || e.key === "Escape") && e.target.tagName === "INPUT") done = { el: e.target, at: Date.now() }; }, true);
  const after = () => {
    const d = was; was = null; if (!d) return;
    setTimeout(() => {
      const t = d.el, win = t.isConnected ? winOf(t) : null;
      if (win && !t.closest(".titlebar")) { // an empty part of a window: the text you're writing keeps the keyboard, everything else is the app's own business
        const a = document.activeElement; if (!none(a) && !whole(a)) return; const L = (places.get(win) || []).filter((p) => words(p.el)); places.set(win, L); if (L.length && (!alive(L[0].el) || share(L[0].el, win) < 0.2)) return;
      }
      home();
    }, 40);
  };
  addEventListener("pointerup", after, true); addEventListener("pointercancel", after, true);
  // whatever was open over the windows has closed
  const look = () => { const now = open(); if (up && !now) setTimeout(home, 30); up = now; };
  { const o = new MutationObserver(look); for (const id of [...FLY, "lock"]) { const e = document.getElementById(id); if (e) o.observe(e, { attributes: true, attributeFilter: ["hidden", "class"] }); } new MutationObserver(look).observe(document.body, { childList: true }); }
  // an app that just opened draws itself in a moment: when a text to write in comes up, the keyboard goes there
  const settle = (win) => { for (const ms of [60, 250, 700, 1500]) setTimeout(() => { const a = document.activeElement; if (win.isConnected && a && whole(a) && winOf(a) === win) home(); }, ms); };
  // what had the keyboard was taken away by its app
  { const W = document.getElementById("windows"); let t = 0; if (W) new MutationObserver((L) => { for (const m of L) if (m.target === W) for (const n of m.addedNodes) if (n.classList && n.classList.contains("win")) settle(n); if (document.activeElement === document.body && !t) t = setTimeout(() => { t = 0; home(); }, 0); }).observe(W, { childList: true, subtree: true }); }
  addEventListener("nx:key", note, true); document.addEventListener("nx:signin", () => { setTimeout(home, 60); setTimeout(home, 450); });

  // apps where you look something up: just start typing, it goes into their search box (Settings does this itself)
  const FINDS = { store: ".st-search input", weather: ".wa-in input", contacts: ".cts-q input", maps: ".mp-find input", radio: ".rd-find input", recipes: ".rc-find input", podcasts: ".pc-find input", elements: ".ptb-find input", atlas: ".atl-find input", space: ".sp-find input", photos: ".ph-sb input", sysinfo: ".tls-q", eventvwr: ".ev-find input", taskmgr: ".tm-q" };
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || NX.ctrl(e) || e.altKey || NX.nxKey(e) || e.isComposing || e.key.length !== 1 || !/[\p{L}\p{N}]/u.test(e.key) || !NX.me) return;
    const a = document.activeElement, win = winOf(a), k = win && FINDS[NX.baseApp(win.dataset.app)]; if (!k || !win.classList.contains("active") || a.closest("input,select,textarea,[contenteditable=true],iframe,.nx-ask,.nx-fly") || open()) return;
    const s = win.querySelector(k); if (!s || !alive(s) || s.readOnly) return; e.preventDefault(); s.focus(); s.setRangeText(e.key, s.value.length, s.value.length, "end"); s.dispatchEvent(new Event("input", { bubbles: true }));
  });

  // a button beside the text you're writing (bold, save, a menu) doesn't take the keyboard out of the text
  addEventListener("mousedown", (e) => {
    const a = document.activeElement; if (e.button !== 0 || !a || !words(a) || !e.target.closest) return; const b = e.target.closest("button,[role=button]"), win = winOf(a);
    if (b && win && win.contains(b) && !a.contains(b) && !b.draggable && !b.closest(".titlebar,.nx-ask,[draggable=true]") && share(a, win) > 0.2) e.preventDefault();
  });
})();
