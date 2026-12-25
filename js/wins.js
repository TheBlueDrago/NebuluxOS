// Every window works the same (4.8.9): the windows of real apps (the web browser, Store apps, Windows programs, games) are
// in Alt + Tab, Task View, Show desktop and snapping, next to Nebulux OS's own windows. The system helper (wins.js there)
// does the moving; this part knows which windows there are, and brings Nebulux OS in front when it's needed.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id), stamp = new Map(); let t = 1, left = { id: 0, at: 0 }, busy = false, again = false;
  NX.xwins = []; NX.xfront = 0; NX.paired = false;
  const api = (p, b) => (NX.native ? NX.api("POST", p, b || {}).catch(() => ({})) : Promise.resolve({}));
  const touch = (k) => stamp.set(k, ++t);
  // the real window in front, or the one that was until a moment ago (a click on the taskbar takes the front from it)
  // (coming: the one that was just asked to come in front. The news that it's there takes a moment, and a key pressed meanwhile is about it)
  let coming = { id: 0, at: 0 }; const comes = (id) => { if (id) coming = { id, at: NX.tick() }; };
  const frontNow = () => (NX.tick() - coming.at < 700 && coming.id) || NX.xfront || (NX.tick() - left.at < 700 ? left.id : 0);
  const calling = () => NX.xwins.filter((x) => x.wants).map((x) => x.id).join(); // (programs that want to be looked at)
  NX.realRefresh = async () => {
    if (!NX.native || !NX.me) return; if (busy) { again = true; return; } busy = true;
    try { const r = await NX.api("POST", "/windows/list", { apps: NX.nativeWm ? NX.nativeWm() : {} }); const lit = calling(); NX.xwins = r.windows || []; front(NX.xwins.some((x) => x.id === r.active) ? r.active : 0); if (calling() !== lit && NX.shell) NX.shell.taskbar();
      for (const x of NX.xwins) if (!stamp.has("x:" + x.id)) touch("x:" + x.id); if (NX.xfront) touch("x:" + NX.xfront);
      const s = NX.xwins.some((x) => x.id === NX.xfront && x.app === "google"); if (s !== !!NX.browserShown && NX.browserOK) { NX.browserShown = s; NX.shell && NX.shell.taskbar(); }
    } catch (e) { /* the next change asks again */ } finally { busy = false; if (again) { again = false; NX.realRefresh(); } }
  };
  const front = (id) => { const was = NX.xfront; if (id) coming.id = 0; if (NX.xfront && !id) left = { id: NX.xfront, at: NX.tick() }; NX.xfront = id || 0; if (was !== NX.xfront && NX.me && NX.shell) NX.shell.taskbar(); }; // (the taskbar marks the one in front)
  // pictures of real windows (the last one taken of each), put into el(id) as soon as they're here; icons stay until then
  NX.realShots = async (ids, put) => { ids = [...new Set(ids)].filter(Boolean); if (!NX.native || !ids.length) return; const r = await api("/windows/shots", { ids }), S = r.shots || {}; for (const id of ids) { const s = S[id]; if (!s || !/^data:image\/png;base64,/.test(s.src)) continue; const im = new Image(); im.alt = ""; im.className = "x-shot"; im.draggable = false; im.src = s.src; try { await im.decode(); } catch (e) { continue; } const box = put(id); if (box && box.isConnected) { box.innerHTML = ""; box.classList.add("x-has"); box.appendChild(im); } } };
  // all windows on this desktop, the one used last first
  NX.allWins = (everyDesk) => { // 5.0.6: everyDesk lists the windows on every desktop (Settings > System > Multitasking)
    const own = [...NX.wins.values()].filter((w) => everyDesk || !w.desk || !NX.desks || w.desk === NX.desks.current()).map((w) => ({ key: w.id, w, icon: w.app.icon || w.id, name: w.app.name, title: w.el.querySelector(".wt-name") ? w.el.querySelector(".wt-name").textContent : w.app.name, min: w.min, t: stamp.get("w:" + w.id) || 0, z: +w.el.style.zIndex || 0 }));
    const real = NX.xwins.map((x) => { const a = NX.apps[x.app]; return { key: "x:" + x.id, x: x.id, icon: a ? a.icon || x.app : "window", name: a ? a.name : x.title || "Window", title: x.title || (a && a.name) || "Window", min: !!x.hidden, t: stamp.get("x:" + x.id) || 0, z: 0 }; });
    return [...own, ...real].sort((a, b) => (a.min - b.min) || (b.t - a.t) || (b.z - a.z));
  };
  let held = 0; NX.realWas = () => held || frontNow(); // (held: what was in front when a button on the taskbar was pressed, however long it's down)
  NX.frontKey = () => { if (NX.xfront) return "x:" + NX.xfront; const w = NX.topWin(); return w ? w.id : ""; };
  NX.goWin = (it) => { if (it.x) NX.realFocus(it.x); else NX.focus(it.w.id); };
  NX.realFocus = (id) => { went = NX.tick(); realAt = went + 1; touch("x:" + id); comes(id); return api("/windows/focus", { id }); };
  NX.realSnap = (id, zone) => { went = NX.tick(); return api("/windows/snap", { id, zone }); };
  NX.realClose = (id) => api("/windows/close", { id });

  // Nebulux OS comes in front of the app that was there, and the app comes back when the menu closes without a choice.
  // Apps stay in view behind the menu: the helper gives Nebulux OS's window a hole where they are, and this page tells it
  // where its menus are (4.9)
  let went = 0, realAt = 0, ownAt = 0, open = false, since = 0, was = 0, barNav = false, float = false, told = "", toldAt = 0, tick = 0, hold = 0;
  // Nebulux OS's own windows float over apps too: "stay" lasts until an app is in front again (base: the app that was)
  let stay = false, stayAt = 0, base = 0, desk = false, fromStay = false, sending = 0, fast = false, busyAt = 0;
  const enter = () => { if (!NX.native || !NX.me || NX.paired || open || innerWidth < 600) return false; const a = frontNow(); if (!a) return stay; base = a; stay = true; stayAt = NX.tick(); desk = false; begin(); return true; };
  // (over: a menu or Alt + Tab, in front of windows that sit side by side too; a window of its own goes beside them)
  let upAt = 0; NX.shellUp = (over) => { over = over === true; if (NX.native && NX.me && (frontNow() || NX.paired) && (over || NX.tick() - upAt > 200)) { upAt = NX.tick(); const L = over || enter() ? float && spots() : null; if (L) { told = JSON.stringify(L); toldAt = NX.tick(); } api("/shell/up", L ? { over, rects: L } : { over }); } };
  NX.shellBack = (id) => { comes(id); return api("/shell/down", { to: id || 0 }); };
  if (NX.native) NX.browserHide = NX.nativeHideActive = () => NX.shellUp();
  if (!$("tb-peek")) { const P = document.createElement("div"); P.id = "tb-peek"; P.hidden = true; document.body.appendChild(P); } // (here from the start, so it's watched like the other menus)
  // Everything that opens in front of the windows of Nebulux OS is a direct part of the page, and each of these things is in one
  // of the lists here, so that it's in front of real programs too (tests/panels.cjs looks for any that were forgotten).
  // FLY (always there, hidden until they open) and OVER (made when they open): in front of the program, with the keyboard, and
  // the program gets both back when they close. A click on the program closes them.
  const FLY = ["start", "qs", "cal", "ctx", "widgets", "snapfly", "clip", "taskview", "switcher", "tb-peek"], OVER = ["nx-proj", "nx-run", "nx-snip", "nx-cpick", "nx-qs", "nx-grid", "nx-keys", "nx-sec", "nx-saver", "nx-peek", "nx-about", "nx-mbm", "gbar"];
  // BOX (5.1): questions and cards. They come in front the same way when they're about something you do in Nebulux OS. One that
  // opens by itself never takes the keyboard from a program: it waits behind it. So does one you click away from.
  // (Alarms and routines show a copy in the small window for messages then: NX.popKeep in pops.js.)
  const BOX = "body > .nx-ask, body > .nx-pop, body > #nx-autoplay, body > #nx-alarm, body > .rt-soon, #desktop > .nx-ask", away = new WeakSet(), known = new WeakSet(), holds = new Set();
  // THIN: the whole screen gets darker around a card. Over a program only the card is drawn. SEE: what shows as well while Nebulux
  // OS is in front. ALL: fills the screen, and no program is in view then.
  const THIN = "#nx-proj, #nx-run, #nx-qs, #nx-alarm, #nx-peek, #nx-about, #gbar, .nx-ask, .nx-pop", ALL = "body > .sl-show, #off:not([hidden])";
  const SEE = "#taskbar, #nx-menubar, #ctx .ctx-sub:not([hidden]), #toasts .toast, #osd:not([hidden]), #mfly:not([hidden]), #nx-launch .nl-card, #nx-shot, #nx-leave, #nx-count, #nx-rec, #gb-pinned:not([hidden]), #lc-bar, #va-bar, #va-help, #vt-bar, #tab-ghost, #nx-snapbar.show, body > :is(.nx-hover, .nx-osk, .nx-copycard, .nx-sticky), #nx-copies > .nx-copycard";
  const shown = () => [...FLY.map($).filter((e) => e && !e.hidden), ...OVER.map($).filter(Boolean), ...document.querySelectorAll("body > .nx-sym, " + BOX)].filter((e) => !away.has(e));
  // where the taskbar and the open menus are, in dots of the screen (null: something fills the screen)
  function spots() {
    if (document.fullscreenElement || document.querySelector(ALL)) return null;
    const k = devicePixelRatio || 1, out = [], parts = (e) => (e.matches(THIN) ? [...e.children] : [e]), add = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return true; if (r.width * r.height > innerWidth * innerHeight * 0.9) return false; const x = Math.floor(r.left * k), y = Math.floor(r.top * k); out.push([x, y, Math.ceil(r.right * k) - x, Math.ceil(r.bottom * k) - y, Math.round((parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0) * k)]); return true; };
    for (const e of shown()) for (const c of parts(e)) if (!add(c)) return null;
    for (const e of document.querySelectorAll(SEE)) add(e);
    for (const e of document.querySelectorAll(BOX)) if (away.has(e)) parts(e).forEach(add);
    // where a window you drag would snap to: only its outline, so the program stays in view
    const h = $("snaphint"); if (stay && h && h.classList.contains("show")) { const r = h.getBoundingClientRect(), [x, y, w, t, c, b] = [r.left, r.top, r.width, r.height, 10, 3].map((v) => Math.round(v * k)); out.push([x + c, y, w - 2 * c, b, 0], [x + c, y + t - b, w - 2 * c, b, 0], [x, y + c, b, t - 2 * c, 0], [x + w - b, y + c, b, t - 2 * c, 0]); }
    if (NX.paired || stay) for (const e of document.querySelectorAll("#windows .win:not(.minimized)")) if (!add(e) && stay) return null;
    if (holds.size && !stay) for (const w of NX.wins.values()) if (w.asking && !add(w.el)) return null; // (the window with work that isn't saved, before the computer turns off)
    return out;
  }
  const ownSeen = () => [...document.querySelectorAll("#windows .win:not(.minimized)")].some((e) => e.getBoundingClientRect().width > 2);
  const tell2 = () => { if (!float) return;
    if (stay && !open && NX.tick() - stayAt > 900) { if (NX.xfront || NX.paired) return finish(); if (!desk && NX.tick() - stayAt > 1100 && !ownSeen()) { const x = NX.xwins.some((w) => w.id === base && !w.hidden), b = base; if (!x) return finish(); finish(true); return NX.shellBack(b); } }
    if (NX.tick() - sending < 600) return; const L = NX.me ? spots() : null, s = L ? JSON.stringify(L) : ""; if (s === told && (!s || NX.tick() - toldAt < 1400)) return; told = s; toldAt = sending = NX.tick(); api("/shell/shape", L ? { rects: L } : {}).then(() => { sending = 0; }); };
  const begin = (menu) => { clearTimeout(hold); float = true; if (menu) document.documentElement.classList.add("nx-float"); busyAt = NX.tick(); if (!tick) tick = setInterval(() => { if (stay && !open && NX.tick() - busyAt > 2500 && NX.tick() - toldAt < 1400) return; tell2(); }, 90); };
  // (a window floating over an app that nothing happens to is only told again now and then; any change on the screen wakes it)
  if (NX.native) { const wake = () => { if (float) busyAt = NX.tick(); }, o = new MutationObserver(wake); for (const id of ["windows", "toasts", "taskbar", "osd"]) if ($(id)) o.observe($(id), { attributes: true, childList: true, subtree: id === "toasts" || id === "windows", attributeFilter: ["style", "class", "hidden"] }); addEventListener("pointerdown", wake, true); addEventListener("keydown", wake, true); addEventListener("resize", wake); }
  const finish = (quiet) => { clearTimeout(hold); if (!float) return; float = stay = desk = fromStay = false; clearInterval(tick); tick = 0; document.documentElement.classList.remove("nx-float"); if (told && !quiet) api("/shell/shape", { low: !!NX.xfront }); told = ""; };
  const settle = () => {
    if (open) return; if (!NX.me) return finish(); if (fromStay) { fromStay = false; if (went < since && !NX.xfront) { document.documentElement.classList.remove("nx-float"); return; } }
    // 5.1: when a menu is closed again right after it opened, the news that Nebulux OS came in front isn't here yet, so the app still
    // seems to be there. It was taken for that, and stayed behind the desktop, without the keyboard (the Nebulux key pressed twice quickly).
    const other = NX.xfront && NX.xfront !== was;
    if (!other && !NX.paired && float && innerWidth >= 600 && ownAt >= since && ownAt > realAt) { base = was || base; was = 0; stay = true; desk = false; stayAt = NX.tick(); document.documentElement.classList.remove("nx-float"); return tell2(); } // a window of Nebulux OS's own: over the app
    const back = went < since && !other ? was : 0; was = 0;
    if (back || NX.xfront || NX.paired) { finish(true); NX.shellBack(back); return; } // (the window is whole again once the app is in front)
    if (float && realAt >= since && realAt > ownAt) { clearTimeout(hold); hold = setTimeout(() => finish(), $("nx-launch") && $("nx-launch").children.length ? 12000 : 2500); return; } // an app is on its way: the others stay in view until it's there
    finish();
  };
  // (while one waits behind a program, the taskbar isn't darkened with the rest of the desktop)
  const aside = (e, on) => { if (on) away.add(e); else away.delete(e); e.classList.toggle("nx-away", on); };
  let had = [], clickT = 0; const check = () => {
    for (const b of document.querySelectorAll(BOX)) if (!known.has(b)) { known.add(b); if (NX.xfront && !open) aside(b, true); }
    const L = NX.me ? shown() : [], now = !!NX.me && (barNav || holds.size > 0 || L.length > 0), more = now && open && !!NX.xfront && L.some((e) => !had.includes(e)); if (more && clickT) { clearTimeout(clickT); clickT = 0; if (NX.tick() - since >= 600) for (const e of had) if (e.isConnected && e.matches(BOX)) aside(e, true); } /* (the program was clicked just before this opened: what was open until then waits behind it) */ had = L; // (more: something new, while a program came in front of what was open)
    if (now === open && !more) return; open = now;
    if (open) { since = NX.tick(); const just = since - stayAt < 250; fromStay = stay && !just; was = fromStay ? 0 : stay ? base : frontNow() || (float ? was : 0); if (stay && just) stay = false; if (NX.native && (was || NX.paired || fromStay)) begin(true); NX.shellUp(true); tell2(); }
    else { tell2(); setTimeout(() => { settle(); if (NX.me && NX.shell) NX.shell.taskbar(); }, 140); } // (the taskbar marks what's in front now)
  };
  if (NX.native) { const o = new MutationObserver(check); for (const id of FLY) if ($(id)) o.observe($(id), { attributes: true, attributeFilter: ["hidden"] }); const m = new MutationObserver(check); m.observe(document.body, { childList: true }); m.observe($("desktop"), { childList: true }); }
  // this one comes in front, also when it wasn't (a click on it does the same)
  NX.inFront = (e) => { known.add(e); aside(e, false); check(); };
  if (NX.native) addEventListener("pointerdown", (e) => { const b = e.target.closest && e.target.closest(BOX); if (b && away.has(b)) NX.inFront(b); }, true);
  // Nebulux OS stays in front while it asks something before the computer turns off. stop: what a click on a program does then.
  // Answers what lets go of it.
  NX.frontHold = (stop) => { const h = { stop: stop || (() => {}) }; holds.add(h); check(); return () => { if (holds.delete(h)) check(); }; };
  // a click on an app in view behind a menu closes the menu, and the app has the keyboard
  const clicked = () => { if (!open || !NX.xfront || NX.tick() - since < 600) return; went = NX.tick(); barNav = false; if (NX.shell) NX.shell.closeFlyouts(); const asks = holds.size > 0; for (const h of [...holds]) h.stop();
    for (const e of shown()) { if (e.matches("#nx-alarm, .rt-soon") || (!asks && e.matches(BOX))) aside(e, true); else if (FLY.includes(e.id)) e.hidden = true; else { e.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); if (e.isConnected) e.remove(); } } check(); };
  // the app a menu is open over, and typing something picked there into it
  NX.overApp = () => (open && NX.native ? was : 0); NX.typing = () => { went = realAt = NX.tick(); };
  NX.typeInto = (id, what) => { NX.typing(); return NX.api("POST", "/windows/type", { id, ...what }).catch((e) => { NX.toast(e.message); }); };

  // a click on an empty part of the taskbar (nothing opened, nothing chosen): the app that was in front stays there
  const bar = $("taskbar"); if (NX.native && bar) bar.addEventListener("pointerdown", () => {
    const id = frontNow(), at = NX.tick(); if (!id || !NX.me) return; held = id; if (!open && !stay) { since = at; begin(); tell2(); }
    for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => setTimeout(() => { held = 0; }, 60), { once: true });
    addEventListener("pointerup", () => setTimeout(() => { if (open || !NX.me) return; if (went < at) { finish(true); NX.shellBack(id); } else settle(); }, 220), { once: true });
  }, true);
  // a click on the desktop or on a window beside an app that doesn't fill the screen: the app stays in view
  if (NX.native) addEventListener("pointerdown", (e) => { if (open || stay || NX.paired || !NX.me || !frontNow() || !e.target.closest || e.target.closest("#taskbar") || !e.target.closest("#desktop")) return; if (enter()) { desk = !e.target.closest(".win"); tell2(); } }, true);
  // while one of its windows is moved or resized over an app, its place is told as fast as the screen shows it
  const quick = () => { if (!stay || !document.documentElement.classList.contains("nx-drag")) { fast = false; return; } tell2(); requestAnimationFrame(quick); };
  if (NX.native) addEventListener("pointermove", () => { if (stay && !fast && document.documentElement.classList.contains("nx-drag")) { fast = true; quick(); } }, { passive: true });
  // Nebulux + T and Nebulux + B over an app: the taskbar has the keyboard until you leave it
  const tf = NX.taskbarFocus; if (NX.native && tf) { NX.taskbarFocus = (x) => { if (NX.xfront) { barNav = true; check(); } tf(x); }; document.addEventListener("focusout", (e) => { if (barNav && e.target.closest && e.target.closest("#taskbar")) setTimeout(() => { if (barNav && document.hasFocus() && !(document.activeElement && document.activeElement.closest("#taskbar"))) { barNav = false; check(); } }, 30); }); }
  // the magnifier makes Nebulux OS's own things bigger; in an app, its own zoom does that
  const mg = NX.magnifier; if (NX.native && mg) { const z = mg.zoom; mg.zoom = (d) => { if (!NX.xfront) return z(d); NX.api("POST", "/windows/type", { id: NX.xfront, keys: d > 0 ? "zoom-in" : d < 0 ? "zoom-out" : "zoom-off" }).catch(() => {}); return 1; }; }

  // choosing something while a menu is open means: stay here
  for (const k of ["open", "nativeToggle", "browserToggle", "browserOpen", "webAppOpen", "openNative", "openFile", "runBox"]) { const f = NX[k]; if (typeof f === "function") NX[k] = function (...a) { went = NX.tick(); if (!/^(open|openFile|runBox)$/.test(k)) realAt = went + 1; return f.apply(this, a); }; }
  const focus = NX.focus;
  NX.focus = (id) => { went = ownAt = NX.tick(); desk = false; if (stay && NX.xfront) stayAt = NX.tick(); touch("w:" + id); focus(id); const w = NX.wins.get(id); if (w && NX.paired && NX.native) beside(w); };
  // Nebulux OS's own window and real ones side by side: they all stay, unless this one would be behind them
  // (asked once the window has stopped moving)
  let bt = 0, put = false; const beside = (w, snapped) => { put = put || !!snapped; clearTimeout(bt); bt = setTimeout(() => { const was = put; put = false; if (!NX.me || !NX.wins.has(w.id) || w.min) return; const r = w.el.getBoundingClientRect(), k = devicePixelRatio || 1; api("/windows/beside", { x: r.left * k, y: r.top * k, w: r.width * k, h: r.height * k, snapped: was }); }, 280); };
  document.addEventListener("nx:snapped", (e) => { const w = NX.wins.get(e.detail && e.detail.id); if (w && NX.native && NX.xwins.length) beside(w, true); });

  // Show desktop, Nebulux + M and Nebulux + Shift + M: all windows
  // (5.1: what was put away is noted at once, not when the list of windows comes back: the keys pressed twice quickly hid everything
  // again instead of bringing it back)
  let hid = null, hiding = null; const mark = (on, L) => { for (const x of NX.xwins) if (!L || L.includes(x.id)) x.hidden = on; }, showing = () => NX.xwins.some((x) => !x.hidden), ownUp = () => [...NX.wins.values()].some((w) => !w.min);
  const hideReal = () => { mark(true); return (hiding = api("/windows/hide-all").then((r) => { if (r.ids && r.ids.length) hid = r.ids; })); }, showReal = async () => { await hiding; const L = hid; hid = null; if (L && L.length) { mark(false, L); return api("/windows/show", { ids: L }); } };
  const toggleDesk = NX.showDesktop; NX.showDesktop = () => { went = NX.tick(); if (stay) finish(); if (showing()) { hideReal(); if (ownUp()) toggleDesk(); return; } const own = ownUp(); toggleDesk(); if (!own) showReal(); };
  // Nebulux + Home, or shaking a window by its title bar: every other window goes away (5.1: programs too, and it works in a program),
  // and the same again brings them back
  let alone = null; const solo = async (key) => {
    const rest = NX.allWins().filter((x) => x.key !== key && !x.min), a = alone; alone = null; went = NX.tick();
    if (rest.length) { alone = { own: rest.filter((x) => x.w).map((x) => x.w.id), real: rest.filter((x) => x.x).map((x) => x.x), at: rest.map((x) => [x.w ? "w:" + x.key : x.key, x.t]) }; alone.own.forEach((id) => NX.minimize(id, true)); if (alone.real.length) { mark(true, alone.real); await api("/windows/hide", { ids: alone.real }); } }
    else if (a) { const L = a.real.filter((id) => NX.xwins.some((x) => x.id === id && x.hidden)); if (L.length) { mark(false, L); await api("/windows/show", { ids: L }); } a.own.filter((id) => NX.wins.has(id) && NX.wins.get(id).min).reverse().forEach((id) => NX.open(id)); }
    else return;
    if (key.startsWith("x:")) NX.realFocus(+key.slice(2)); else if (NX.wins.has(key)) NX.focus(key);
    if (a && !rest.length) for (const [k, t] of a.at) if (t) stamp.set(k, t); // (Alt + Tab still has them in the order they were used)
  };
  NX.shakeWin = solo; NX.soloWin = () => { const k = NX.frontKey(); if (k) solo(k); };
  const minAll = NX.minAll, restoreAll = NX.restoreAll;
  if (minAll) NX.minAll = () => { if (stay) finish(); minAll(); if (showing()) hideReal(); }; if (restoreAll) NX.restoreAll = () => { showReal(); restoreAll(); };

  // Locking: the windows of real apps go away too, so nobody can use or read them without signing in
  const L = $("lock"); let locked = false;
  const lockNow = () => { const on = !NX.me; if (on === locked) return; locked = on; if (on) { NX.xwins = []; front(0); NX.paired = false; NX.tucked = api("/windows/lock", { on: true }); } }; // (NX.tucked: the other programs' windows are put away)
  if (NX.native && L) { new MutationObserver(lockNow).observe(L, { attributes: true, attributeFilter: ["hidden", "class"] }); }
  document.addEventListener("nx:signin", (e) => { locked = false; api("/windows/lock", { on: false, back: !!(e.detail && e.detail.back) }).then(() => NX.realRefresh()); setTimeout(margins, 400); setTimeout(tell, 500); });

  // the room maximized apps leave for the taskbar (it's bigger at 150 or 200 percent)
  function margins() {
    // (5.1: from the layout, not from the picture: that grows a little while the desktop comes in after signing in, and moves with the
    // magnifier. The window manager was started again for that, and had to change back a moment later.)
    if (!NX.native || !NX.me) return; const d = $("desktop"), w = $("windows"); if (!d || !w || d.hidden || innerWidth < 600) return; const cs = getComputedStyle(w), k = devicePixelRatio || 1, tb = parseFloat(getComputedStyle(d).getPropertyValue("--tb")) || 48;
    const bottom = Math.max(0, parseFloat(cs.bottom) || 0, d.classList.contains("tb-auto") ? tb : 0) * k, top = Math.max(0, parseFloat(cs.top) || 0) * k; if (!w.offsetHeight) return; api("/windows/margins", { top: Math.round(top), bottom: Math.round(bottom) });
  }
  let mt = 0; const soon = () => { clearTimeout(mt); mt = setTimeout(() => { margins(); tell(); }, 500); };
  addEventListener("resize", soon); document.addEventListener("nx:prefs", soon);

  // what the helper tells
  document.addEventListener("nx:sys", (e) => { const d = e.detail || {};
    if (d.windows) { if (NX.me) { const id = d.active || 0; if (id !== NX.xfront) { front(id); if (id) touch("x:" + id); } NX.realRefresh(); NX.nativeCheck && NX.nativeCheck(); if (id) { if (open) { clearTimeout(clickT); clickT = setTimeout(() => { clickT = 0; clicked(); }, 60); } else if (float && NX.tick() - Math.max(since, stay ? stayAt : 0) > 300) finish(); } } }
    if ("paired" in d) { NX.paired = !!d.paired; if (NX.paired && stay) finish(); }
    if ("hint" in d) { const h = $("snaphint"); if (h) h.className = d.hint && NX.me ? "show " + d.hint : ""; }
    if (d.snapped && NX.me) document.dispatchEvent(new CustomEvent("nx:snapped", { detail: { id: "x:" + NX.xfront, real: NX.xfront, side: d.snapped } }));
  });

  // ---------- the second screen (Extend): its background and taskbar are a page of their own (second.html) ----------
  let ch = null, last = {}, st = 0; NX.second = false;
  function tell() {
    if (!ch || !NX.second) return; const D = $("desktop"), root = document.documentElement, cs = getComputedStyle(D);
    const look = JSON.stringify({ theme: root.dataset.theme, ct: root.dataset.ct, cls: root.className.replace(/\bnx-drag\b/g, ""), css: root.style.cssText, desk: D.className.replace(/\bnx-arrive\b/g, ""), dcss: D.style.cssText, bg: NX.me ? cs.backgroundImage : "none", k: devicePixelRatio || 1 });
    const bar = NX.me ? $("tb-apps").innerHTML : "", time = $("tb-time").textContent, date = $("tb-date").textContent, m = { locked: !NX.me };
    if (look !== last.look) m.look = JSON.parse((last.look = look)); if (bar !== last.bar) m.bar = last.bar = bar; m.time = time; m.date = date; ch.postMessage(m);
  }
  if (NX.native && typeof BroadcastChannel === "function") {
    ch = new BroadcastChannel("nx-second");
    ch.onmessage = (e) => { const d = e.data || {}; if (d.hello) { NX.second = true; last = {}; tell(); } if (d.bye) NX.second = false; if (!NX.me) return;
      if (typeof d.app === "string") { const b = [...document.querySelectorAll("#tb-apps [data-app]")].find((x) => x.dataset.app === d.app); if (b) b.click(); }
      if (d.start) $("tb-start").click(); if (d.clock) $("tb-clock").click(); if (d.desk) NX.showDesktop(); };
    const later = () => { if (NX.second) { clearTimeout(st); st = setTimeout(tell, 80); } };
    new MutationObserver(later).observe($("tb-apps"), { childList: true, subtree: true, attributes: true }); new MutationObserver(later).observe($("tb-time"), { childList: true, characterData: true, subtree: true });
    if (L) new MutationObserver(tell).observe(L, { attributes: true, attributeFilter: ["hidden"] }); new MutationObserver(later).observe($("desktop"), { attributes: true, attributeFilter: ["class", "style"] });
  }
})();
