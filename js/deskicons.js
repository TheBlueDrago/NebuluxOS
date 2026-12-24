// Nebulux OS: the icons on the desktop, the way you know them from Windows (5.1). Drag them where you want them and they
// stay there; drop files on a folder, an app or the Recycle Bin, or take them into a window; Ctrl + click and Shift + click
// pick several; the arrows and typing a name walk through them, Enter opens, Delete removes. On a touch screen: hold, then
// drag. Right-click > View has "Auto arrange icons" and "Double click to open", and Sort by sorts the files too.
"use strict";
// Every place that takes something you drop says so while the pointer moves over it (dragover). When the pointer comes onto another
// part of it, from an icon's picture to its name for example, the browser engine asks with another event first (dragenter). Nothing
// answered that one, so letting go in that same moment did nothing: the file just stayed where it was. Now the same place answers.
document.addEventListener("dragenter", (e) => {
  if (!e.target || !e.target.dispatchEvent) return;
  if (!e.target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, composed: true, dataTransfer: e.dataTransfer, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, buttons: e.buttons, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey }))) e.preventDefault();
}, true);
(function () {
  const FT = "text/nx-files", IT = "text/nx-icons", AT = "text/nx-app", D = document.getElementById("desktop"), B = document.getElementById("icons"); if (!D || !B) return;
  const all = () => [...B.querySelectorAll(".dicon")], picked = () => all().filter((x) => x.classList.contains("sel"));
  // what an icon is called in the saved places: an app, a file in the Desktop folder, a stack or the Recycle Bin
  const key = (b) => (b.classList.contains("dbin") ? "bin" : b.dataset.app ? "a:" + b.dataset.app : b.dataset.path ? "f:" + NX.fs.base(b.dataset.path) : "s:" + b.title);
  const name = (b) => (b.title || b.textContent).trim();
  const phone = () => innerWidth < 700;

  // ---------- where they are ----------
  const grid = () => { const s = getComputedStyle(B), w = parseFloat(s.gridAutoColumns) || 88, h = parseFloat(s.gridTemplateRows) || 92, g = parseFloat(s.columnGap) || 4, r = B.getBoundingClientRect(), pl = parseFloat(s.paddingLeft) || 0, pt = parseFloat(s.paddingTop) || 0; return { x: r.left + pl, y: r.top + pt, w: w + g, h: h + g, iw: w, ih: h, rows: Math.max(1, +B.dataset.rows || 6), cols: Math.max(1, Math.floor((innerWidth - pl + g) / (w + g))) }; };
  const cell = (b) => [(+b.style.gridColumn || 1) - 1, (+b.style.gridRow || 1) - 1];
  const put = (b, c, r) => { b.style.gridColumn = c + 1; b.style.gridRow = r + 1; };
  // every icon goes to its saved place; the ones without one take the first free places from the top left
  NX.deskPlace = () => {
    if (!NX.me) return; const p = NX.prefs(), pos = (!p.deskAuto && p.deskPos) || {}, g = grid(), L = all(), used = new Set(), at = (c, r) => c * 1000 + r, here = new Set(L.map(key)), rest = [];
    for (const b of L) { const q = pos[key(b)]; if (Array.isArray(q) && q[0] < g.cols && q[1] < g.rows && !used.has(at(q[0], q[1]))) { used.add(at(q[0], q[1])); put(b, q[0], q[1]); } else rest.push(b); }
    // (the files come a moment after the apps: their places are kept free until then)
    if (!B.dataset.files) for (const k in pos) if (!here.has(k) && k.startsWith("f:")) used.add(at(pos[k][0], pos[k][1]));
    let c = 0, r = 0; const next = () => { if (++r >= g.rows) { r = 0; c++; } }; for (const b of rest) { while (used.has(at(c, r))) next(); used.add(at(c, r)); put(b, c, r); }
  };
  const save = (pos) => { const now = new Set(all().map(key)), gone = Object.keys(pos).filter((k) => !now.has(k)); for (const k of gone.slice(0, Math.max(0, gone.length - 60))) delete pos[k]; NX.setPref("deskPos", pos); }; // (a file that comes back, like with Ctrl + Z, comes back to its place)
  const frozen = () => { const pos = { ...(NX.prefs().deskPos || {}) }; for (const b of all()) pos[key(b)] = cell(b); return pos; };
  // the free place nearest to a point on the screen (x, y: the top left corner of an icon)
  const near = (x, y, taken, g) => { const c0 = (x - g.x) / g.w, r0 = (y - g.y) / g.h; let best = null, bd = Infinity; for (let c = 0; c < g.cols; c++) for (let r = 0; r < g.rows; r++) { if (taken.has(c * 1000 + r)) continue; const d = (c - c0) ** 2 + (r - r0) ** 2; if (d < bd) { bd = d; best = [c, r]; } } return best; };
  // move these icons by dx, dy on the screen (names: they aren't drawn yet, they go to the point itself)
  const move = (keys, dx, dy) => {
    const g = grid(), pos = frozen(), set = new Set(keys), taken = new Set(); for (const b of all()) if (!set.has(key(b))) { const [c, r] = cell(b); taken.add(c * 1000 + r); }
    for (const b of all().filter((x) => set.has(key(x)))) { const [c, r] = cell(b), q = near(g.x + c * g.w + dx, g.y + r * g.h + dy, taken, g); if (!q) continue; taken.add(q[0] * 1000 + q[1]); pos[key(b)] = q; }
    save(pos); NX.deskPlace();
  };
  NX.deskPut = (names, x, y) => { if (NX.prefs().deskAuto || phone()) return; const g = grid(), pos = frozen(), taken = new Set(all().map((b) => { const [c, r] = cell(b); return c * 1000 + r; })); names.forEach((n) => { const q = near(x - g.iw / 2, y - g.ih / 2, taken, g); if (!q) return; taken.add(q[0] * 1000 + q[1]); pos["f:" + n] = q; }); save(pos); };

  // something new made or pasted from the desktop's menu goes where you right-clicked
  NX.deskHere = (paths) => { const a = NX.deskAt; NX.deskAt = null; if (a && Date.now() - a.at < 180000 && document.elementFromPoint(a.x, a.y)) NX.deskPut(paths.map((p) => NX.fs.base(p)), a.x, a.y); };

  // ---------- drawn again: what was picked stays picked, and a renamed file keeps its place ----------
  let kept = null;
  NX.deskKeep = () => { const a = document.activeElement, f = a && a.closest && a.closest("#icons .dicon"), s = picked().map(key); if (s.length || f || !kept || Date.now() - kept.at > 1500) kept = { at: Date.now(), sel: new Set(s), foc: f ? key(f) : null, files: new Set(all().filter((b) => b.dataset.path).map(key)) }; };
  NX.deskBack = (files) => {
    if (files && kept) { const now = all().filter((b) => b.dataset.path).map(key), gone = [...kept.files].filter((k) => !now.includes(k)), came = now.filter((k) => !kept.files.has(k)), pos = NX.prefs().deskPos;
      if (gone.length === 1 && came.length === 1) { if (pos && pos[gone[0]] && !pos[came[0]]) { const p = { ...pos, [came[0]]: pos[gone[0]] }; delete p[gone[0]]; save(p); } if (kept.sel.delete(gone[0])) kept.sel.add(came[0]); if (kept.foc === gone[0]) kept.foc = came[0]; }
      kept.files = new Set(now); }
    NX.deskPlace(); if (!kept || Date.now() - kept.at > 1500) return;
    for (const b of all()) { const k = key(b); if (kept.sel.has(k)) b.classList.add("sel"); if (kept.foc === k && document.activeElement === document.body) b.focus({ preventScroll: true }); }
    if (files) kept = null;
  };

  // ---------- picking ----------
  let last = null; const pick = (L, add) => { kept = null; all().forEach((x) => { if (L.includes(x)) x.classList.add("sel"); else if (!add) x.classList.remove("sel"); }); };
  const order = () => all().sort((a, b) => { const p = cell(a), q = cell(b); return p[0] - q[0] || p[1] - q[1]; });
  const range = (a, b) => { const L = order(), i = L.indexOf(a), j = L.indexOf(b); return L.slice(Math.min(i, j), Math.max(i, j) + 1); };
  B.addEventListener("click", (e) => {
    const b = e.target.closest(".dicon"); if (!b) return; if (lifted) { e.stopPropagation(); e.preventDefault(); return; }
    const from = all().find((x) => key(x) === last);
    if (e.ctrlKey || e.metaKey) { e.stopPropagation(); kept = null; b.classList.toggle("sel"); last = key(b); b.focus({ preventScroll: true }); }
    else if (e.shiftKey && from) { e.stopPropagation(); pick(range(from, b)); b.focus({ preventScroll: true }); }
    else { last = key(b); if (NX.prefs().deskDbl && e.detail === 1 && e.pointerType !== "touch") { e.stopPropagation(); pick([b]); b.focus({ preventScroll: true }); } } // "Double click to open": the first click only picks it
  }, true);
  B.addEventListener("contextmenu", (e) => { const b = e.target.closest(".dicon"); if (b && !b.classList.contains("sel")) { pick([b]); last = key(b); } }, true);

  // ---------- the keyboard: the desktop has it when no window does ----------
  const OPEN = "#start,#qs,#cal,#ctx,#widgets,#clip,#taskview,#switcher,#lock:not(.out),#oobe,#nx-run,#nx-qs,#nx-grid,#nx-snip,#nx-keys,.nx-ask,.nx-sym,[aria-modal=true]";
  const mine = () => { const a = document.activeElement, on = a && a.closest && a.closest("#icons .dicon"); if (on) return on; return (!a || a === document.body) && !document.querySelector("#windows > .win.active") && ![...document.querySelectorAll(OPEN)].some((x) => !x.hidden && x.getClientRects().length); };
  let typed = "", typedAt = 0;
  const openAll = (L) => L.slice(0, 12).forEach((b) => (b.dataset.app ? NX.open(b.dataset.app) : b.onclick({ stopPropagation() {} })));
  const offDesk = (ids) => { const was = NX.prefs().desktop; NX.setPref("desktop", was.filter((x) => !ids.includes(x))); NX.shell.icons(); NX.toast((ids.length === 1 ? NX.apps[ids[0]].name + " is" : ids.length + " apps are") + " off the desktop. Click here to put " + (ids.length === 1 ? "it" : "them") + " back.", () => { NX.setPref("desktop", was); NX.shell.icons(); }); };
  addEventListener("keydown", (e) => {
    if (!NX.me || e.defaultPrevented || e.altKey || NX.meta(e)) return; const on = mine(); if (!on) return;
    const k = e.key, L = order().filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden"); if (!L.length) return;
    const cur = on.classList ? on : L.find((b) => key(b) === last && b.classList.contains("sel")) || picked()[0] || null;
    const go = (b, add) => { e.preventDefault(); e.stopPropagation(); if (add && cur) { const a = L.find((x) => key(x) === last) || cur; pick(range(a, b)); } else { pick([b]); last = key(b); } b.focus({ preventScroll: true }); };
    if (/^Arrow/.test(k) && !e.ctrlKey) {
      if (!cur) return go(k === "ArrowUp" || k === "ArrowLeft" ? L[L.length - 1] : L[0]); const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k], a = cell(cur); let best = null, bd = Infinity;
      for (const b of L) { if (b === cur) continue; const c = cell(b), dx = c[0] - a[0], dy = c[1] - a[1], along = dx * d[0] + dy * d[1], across = Math.abs(dx * d[1] + dy * d[0]); if (along <= 0) continue; const s = along + across * 3; if (s < bd) { bd = s; best = b; } }
      return go(best || cur, e.shiftKey);
    }
    if (k === "Home" || k === "End") return go(k === "Home" ? L[0] : L[L.length - 1], e.shiftKey);
    if (k.length === 1 && k.trim() && !e.ctrlKey) { const now = Date.now(); typed = now - typedAt < 700 ? typed + k.toLowerCase() : k.toLowerCase(); typedAt = now; const same = /^(.)\1*$/.test(typed), i = cur ? L.indexOf(cur) : -1, M = [...L.slice(i + 1), ...L.slice(0, i + 1)]; const b = (typed.length > 1 && L.find((x) => name(x).toLowerCase().startsWith(typed))) || (same && M.find((x) => name(x).toLowerCase().startsWith(typed[0]))); if (b) go(b); return; } // the same letter again goes to the next one with it
    const P = picked();
    if (k === "Enter" && P.length && (P.length > 1 || !on.classList)) { e.preventDefault(); e.stopPropagation(); openAll(P); }
    else if (k === " " && e.ctrlKey && cur) { e.preventDefault(); cur.classList.toggle("sel"); }
    else if (k === "Delete" && !e.ctrlKey && P.some((b) => b.dataset.app)) offDesk(P.map((b) => b.dataset.app).filter(Boolean)); // (files: win11.js)
  }, true);

  // ---------- dragging ----------
  let drag = null, lifted = false, mark = null, spot = null;
  const isFolder = (b) => !!b.dataset.dir;
  const outside = (el) => !el || !el.closest || !el.isConnected || !!el.closest(".win,#taskbar,.flyout,#ctx,#taskview,#snapfly,#nx-dwidgets .dw"); // a window, the taskbar or a menu: not the desktop
  const fileOf = (p) => ({ path: p, name: NX.fs.base(p), kind: NX.fs.kindOf ? NX.fs.kindOf(p) : undefined, dir: false });
  const opener = (b, files) => { if (!b.dataset.app || files.length !== 1 || !NX.openWith) return null; const n = NX.apps[b.dataset.app].name; return (NX.openWith(fileOf(files[0]), []) || []).find((x) => x[0] === n || x[2] === b.dataset.app || (n.length > 4 && x[0].startsWith(n))) || null; };
  // what's under the pointer that can take it: a folder, the Recycle Bin, or an app that opens the file
  const takes = (el, files) => { const b = el && el.closest && el.closest("#icons .dicon"); if (!b || (drag && drag.keys.includes(key(b)))) return null; if (b.classList.contains("dbin")) return drag || files.length ? b : null; if (!files.length) return null; if (isFolder(b)) return files.includes(b.dataset.path) ? null : b; return opener(b, files) ? b : null; };
  const show = (b, x, y) => {
    if (mark !== b) { if (mark) mark.classList.remove("di-drop"); mark = b; if (b) b.classList.add("di-drop"); }
    if (b || !drag || NX.prefs().deskAuto) { if (spot) spot.hidden = true; return; } // where it will land
    const g = grid(), taken = new Set(all().filter((q) => !drag.keys.includes(key(q))).map((q) => { const [c, r] = cell(q); return c * 1000 + r; })), q = near(drag.ox + x - drag.x, drag.oy + y - drag.y, taken, g); if (!q) return;
    if (!spot) { spot = document.createElement("div"); spot.id = "di-spot"; } if (!spot.isConnected) D.insertBefore(spot, B); spot.hidden = false; spot.style.cssText = `left:${g.x + q[0] * g.w - D.getBoundingClientRect().left}px;top:${g.y + q[1] * g.h - D.getBoundingClientRect().top}px;width:${g.iw}px;height:${g.ih}px`;
  };
  const clear = () => { if (mark) mark.classList.remove("di-drop"); mark = null; if (spot) spot.remove(); };
  const lift = (b, x, y) => { if (!b.classList.contains("sel")) pick([b]); last = key(b); const P = picked(), r = b.getBoundingClientRect(); drag = { keys: P.map(key), files: P.map((q) => q.dataset.path).filter(Boolean), apps: P.map((q) => q.dataset.app).filter(Boolean), x, y, ox: r.left, oy: r.top, n: P.length, el: b }; NX.dragFiles = drag.files; NX.dragApps = drag.apps; return drag; };
  // the picture under the pointer when several go along: the one you hold, and how many there are
  const stackPic = (b, n) => { const g = document.createElement("div"); g.className = "di-ghost"; const c = b.cloneNode(true); c.classList.remove("sel"); c.style.gridArea = ""; g.appendChild(c); if (n > 1) g.insertAdjacentHTML("beforeend", `<i>${n}</i>`); g.style.width = b.offsetWidth + "px"; if (B.dataset.size !== "medium") g.dataset.size = B.dataset.size; return g; };

  async function drop(x, y, el, files, o) { // o: ctrl, shift
    const own = drag, b = takes(el, files), desk = await NX.folder("Desktop"), what = files.length === 1 ? NX.fs.base(files[0]) : files.length + " items"; clear(); drag = null; NX.dragFiles = NX.dragApps = null;
    try {
      if (b && b.classList.contains("dbin")) {
        if (own && own.apps.length) offDesk(own.apps);
        if (files.length) { const before = NX.fxTrashIds ? await NX.fxTrashIds() : null; await NX.fs.remove(files); if (before) await NX.fxNoteDelete(before); NX.toast(what + (files.length === 1 ? " is" : " are") + " in the Recycle Bin. Press Ctrl + Z to undo."); NX.filesChanged(); }
        return;
      }
      if (b && b.dataset.app) { const w = opener(b, files); if (w) w[1](); return; }
      let drv = []; try { drv = await NX.fs.drives(); } catch (e) { /* none */ }
      const usb = (p) => { const d = drv.find((q) => q.mount && (p === q.mount || p.startsWith(q.mount + NX.fs.sep))); return d ? d.mount : ""; };
      const send = async (L, to) => { const mv = o.shift ? true : o.ctrl ? false : usb(L[0]) === usb(to), r = await NX.fs.copy(L, to, mv); if (mv) NX.fxUndo = { moves: r.paths.map((p2, i) => [p2, NX.fs.parent((r.from || L)[i])]) }; NX.toast((mv ? "Moved " : "Copied ") + (L.length === 1 ? NX.fs.base(L[0]) : L.length + " items") + " to " + (to === desk ? "the desktop" : NX.fs.base(to)) + (mv ? ". Press Ctrl + Z to undo." : ".")); return r; };
      if (b) { await send(files.filter((p) => p !== b.dataset.path), b.dataset.path); NX.filesChanged(); return; }
      if (own) {
        if (o.ctrl && own.files.length) { const r = await NX.fs.copy(own.files, desk, false); NX.deskPut(r.paths.map((p) => NX.fs.base(p)), x, y); NX.filesChanged(); return; } // Ctrl: a copy, where you let go
        if (NX.prefs().deskAuto) { NX.toast("Icons are arranged automatically. Click here to turn that off and put them where you like.", () => { NX.setPref("deskAuto", false); move(own.keys, x - own.x, y - own.y); }); return; }
        move(own.keys, x - own.x, y - own.y); return;
      }
      files = files.filter((p) => NX.fs.parent(p) !== desk && p !== desk); if (!files.length) return;
      const r = await send(files, desk); NX.deskPut(r.paths.map((p) => NX.fs.base(p)), x, y); NX.filesChanged();
    } catch (e) { NX.toast(e.message); }
  }

  B.addEventListener("dragstart", (e) => {
    const b = e.target.closest && e.target.closest(".dicon"); if (!b || phone()) { e.preventDefault(); return; }
    const d = lift(b, e.clientX, e.clientY); e.dataTransfer.effectAllowed = "copyMove"; e.dataTransfer.setData(IT, "1");
    if (d.files.length) { e.dataTransfer.setData(FT, JSON.stringify(d.files)); e.dataTransfer.setData("text/plain", d.files.join("\n")); }
    if (d.n > 1) { const g = stackPic(b, d.n); g.style.left = "-999px"; document.body.appendChild(g); e.dataTransfer.setDragImage(g, e.clientX - d.ox, e.clientY - d.oy); setTimeout(() => g.remove(), 0); }
    setTimeout(() => B.classList.add("di-on"), 0);
  });
  const over = () => { B.classList.remove("di-on"); clear(); drag = null; NX.dragFiles = NX.dragApps = null; }; B.addEventListener("dragend", over);
  const wants = (e) => { const T = e.dataTransfer ? [...e.dataTransfer.types] : []; return NX.me && NX.fs && NX.fs.copy && (T.includes(FT) || T.includes(IT) || T.includes(AT)); };
  D.addEventListener("dragover", (e) => {
    if (!wants(e) || outside(e.target)) { clear(); return; }
    e.preventDefault(); const files = NX.dragFiles || [], b = takes(e.target, files); e.dataTransfer.dropEffect = e.ctrlKey && !(b && b.classList.contains("dbin")) ? "copy" : "move"; show(b, e.clientX, e.clientY);
  });
  D.addEventListener("dragleave", (e) => { if (!e.relatedTarget || !D.contains(e.relatedTarget)) clear(); });
  D.addEventListener("drop", (e) => {
    if (!wants(e) || outside(e.target)) return; e.preventDefault(); B.classList.remove("di-on"); const app = e.dataTransfer.getData(AT); if (app) return fromStart(app, e.clientX, e.clientY); let files = []; try { files = JSON.parse(e.dataTransfer.getData(FT) || "[]"); } catch (er) { /* none */ }
    drop(e.clientX, e.clientY, e.target, files, { ctrl: e.ctrlKey, shift: e.shiftKey });
  });

  // an app from Start: onto the desktop, or onto the taskbar to pin it (an icon from the desktop, too)
  const S = document.getElementById("start"), TB = document.getElementById("taskbar"), TA = document.getElementById("tb-apps");
  if (S) { S.addEventListener("dragstart", (e) => { const b = e.target.closest && e.target.closest("[data-app]"); if (!b || !NX.apps[b.dataset.app]) return; e.dataTransfer.setData(AT, b.dataset.app); e.dataTransfer.effectAllowed = "copyMove"; NX.dragApps = [b.dataset.app]; }); S.addEventListener("dragend", over); }
  function fromStart(id, x, y) {
    clear(); if (NX.shell) NX.shell.closeFlyouts(); if (!NX.apps[id]) return; const g = grid(), P = NX.prefs(), k = "a:" + id;
    if (!P.deskAuto && !phone()) { const pos = frozen(), taken = new Set(all().filter((b) => key(b) !== k).map((b) => { const [c, r] = cell(b); return c * 1000 + r; })), q = near(x - g.iw / 2, y - g.ih / 2, taken, g); if (q) { pos[k] = q; NX.setPref("deskPos", pos); } }
    if (!P.desktop.includes(id)) NX.setPref("desktop", [...P.desktop, id]); NX.shell.icons();
  }
  if (TB && TA) {
    let bar = null, hold = 0, holdOn = null; const none = () => { clearTimeout(hold); holdOn = null; if (bar) bar.remove(); bar = null; TA.querySelectorAll(".di-drop").forEach((x) => x.classList.remove("di-drop")); };
    const btns = () => [...TA.querySelectorAll(".tb-app")], place = (x) => btns().findIndex((b) => { const r = b.getBoundingClientRect(); return x < r.left + r.width / 2; });
    TB.addEventListener("dragover", (e) => {
      if (!wants(e)) return; clear(); const apps = (NX.dragApps || []).filter((id) => !NX.prefs().pinned.includes(id)), files = NX.dragFiles || [], b = e.target.closest(".tb-app");
      if (files.length) { // over an app's button: its window comes to the front after a moment, or the file opens with it
        if (b !== holdOn) { none(); holdOn = b; if (b && NX.wins.has(b.dataset.app)) hold = setTimeout(() => { if (holdOn === b) NX.open(b.dataset.app); }, 600); }
        if (b && opener(b, files)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; b.classList.add("di-drop"); } return;
      }
      if (!apps.length) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; const i = place(e.clientX), L = btns(); if (!bar) { bar = document.createElement("i"); bar.className = "di-bar"; } if (i < 0) { if (TA.lastElementChild !== bar) TA.appendChild(bar); } else if (L[i].previousElementSibling !== bar) TA.insertBefore(bar, L[i]);
    });
    TB.addEventListener("dragleave", (e) => { if (!e.relatedTarget || !TB.contains(e.relatedTarget)) none(); }); document.addEventListener("dragend", none);
    TB.addEventListener("drop", (e) => {
      if (!wants(e)) return; const b = e.target.closest(".tb-app"), files = NX.dragFiles || [], ow = files.length && b && opener(b, files), i = place(e.clientX), L = btns(), before = i < 0 ? null : L[i].dataset.app; none(); e.preventDefault(); if (ow) { ow[1](); return; } if (files.length) return;
      const P = NX.prefs(), apps = (NX.dragApps || []).filter((id) => !P.pinned.includes(id)); if (!apps.length) return; const at = P.pinned.indexOf(before), pins = [...P.pinned]; pins.splice(at < 0 ? pins.length : at, 0, ...apps); NX.setPref("pinned", pins); if (NX.shell) NX.shell.closeFlyouts(); NX.toast((apps.length === 1 ? NX.apps[apps[0]].name + " is" : apps.length + " apps are") + " on the taskbar.");
    });
  }

  // a finger: hold an icon for a moment, then drag it
  let t = null;
  B.addEventListener("pointerdown", (e) => {
    lifted = false; if (e.pointerType !== "touch" || !e.isPrimary) return; const b = e.target.closest(".dicon"); if (!b) return;
    t = { b, id: e.pointerId, x: e.clientX, y: e.clientY, ready: false, g: null }; t.t = setTimeout(() => { if (t) { t.ready = true; b.classList.add("di-lift"); } }, 420);
  });
  const endTouch = (e, ok) => { if (!t || e.pointerId !== t.id) return; clearTimeout(t.t); t.b.classList.remove("di-lift"); const g = t.g; t = null; if (!g) return; g.remove(); B.classList.remove("di-on"); const el = document.elementFromPoint(e.clientX, e.clientY); if (ok && !outside(el)) drop(e.clientX, e.clientY, el, drag.files, {}); else over(); setTimeout(() => (lifted = false), 60); };
  addEventListener("pointermove", (e) => {
    if (!t || e.pointerId !== t.id) return; const far = Math.hypot(e.clientX - t.x, e.clientY - t.y);
    if (!t.ready) { if (far > 10) { clearTimeout(t.t); t = null; } return; } if (!t.g && far < 10) return;
    if (!t.g) { const m = document.getElementById("ctx"); if (m) m.hidden = true; lifted = true; lift(t.b, t.x, t.y); t.g = stackPic(t.b, drag.n); document.body.appendChild(t.g); B.classList.add("di-on"); try { B.setPointerCapture(t.id); } catch (er) { /* fine without */ } }
    t.g.style.left = drag.ox + e.clientX - t.x + "px"; t.g.style.top = drag.oy + e.clientY - t.y + "px"; const el = document.elementFromPoint(e.clientX, e.clientY); if (outside(el)) clear(); else show(takes(el, drag.files), e.clientX, e.clientY);
  }, true);
  addEventListener("pointerup", (e) => endTouch(e, true), true); addEventListener("pointercancel", (e) => endTouch(e, false), true);

  // ---------- the desktop's menu: View and Sort by ----------
  NX.deskView = () => [["Auto arrange icons", () => { NX.setPref("deskAuto", !NX.prefs().deskAuto); NX.deskPlace(); }, NX.prefs().deskAuto ? "check" : "blank"], ["Double click to open", () => NX.setPref("deskDbl", !NX.prefs().deskDbl), NX.prefs().deskDbl ? "check" : "blank"]];
  const TYPE = (f) => (f.dir ? "" : (/\.[^.]+$/.exec(f.name) || [" "])[0].toLowerCase()), byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  NX.deskSorted = (L) => { const k = NX.prefs().deskSort; if (!k) return L; const f = { name: byName, type: (a, b) => TYPE(a).localeCompare(TYPE(b)) || byName(a, b), date: (a, b) => (+b.mtime || 0) - (+a.mtime || 0) || byName(a, b), size: (a, b) => (b.size || 0) - (a.size || 0) || byName(a, b) }[k]; return f ? [...L].sort((a, b) => (!!b.dir - !!a.dir) || f(a, b)) : L; };
  NX.deskSort = () => [["name", "Name"], ["date", "Date changed"], ["type", "Type"], ["size", "Size"]].map(([k, l]) => [l, () => { const P = NX.prefs(), n = (x) => (NX.apps[x] ? NX.apps[x].name : x); if (k === "name") NX.setPref("desktop", [...P.desktop].sort((x, y) => n(x).localeCompare(n(y)))); NX.setPref("deskSort", k); NX.setPref("deskPos", null); NX.shell.icons(); }, k === "name" ? "listv" : "blank"]);
})();
