// Nebulux OS system helper: the windows of real apps (the web browser, Store apps, Windows programs, games) behave like
// Nebulux OS's own: they're in Alt + Tab and Task View, and they snap to the sides, to corners and to the top, with the
// keyboard or by dragging them to the edge of the screen (4.8.9).
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), { keyOf } = require("./winapps.js");
const ZONES = { left: [0, 0, 0.5, 1], right: [0.5, 0, 0.5, 1], tl: [0, 0, 0.5, 0.5], tr: [0.5, 0, 0.5, 0.5], bl: [0, 0.5, 0.5, 0.5], br: [0.5, 0.5, 0.5, 0.5] };
// what the next press of Nebulux + an arrow key does, from where the window is now
const nextZone = (at, key) => {
  const side = /^(left|tl|bl)$/.test(at) ? "l" : /^(right|tr|br)$/.test(at) ? "r" : "", half = side === "l" ? "left" : "right";
  if (key === "left" || key === "right") return key === at ? "same" : key;
  if (key === "max") return at === "left" || at === "right" ? "t" + side : /^b/.test(at) ? half : at === "max" ? "same" : "max";
  return at === "max" ? "back" : at === "left" || at === "right" ? "b" + side : /^t/.test(at) ? half : at ? "back" : "min";
};
// the part of a screen the pointer means when a window is let go there: a side, a corner or the top
const dropZone = (p, m) => { const L = p.x <= m.x + 3, R = p.x >= m.x + m.w - 4, near = Math.round(m.h * 0.18), T = p.y < m.y + near, B = p.y > m.y + m.h - near;
  if (L || R) return T ? (L ? "tl" : "tr") : B ? (L ? "bl" : "br") : L ? "left" : "right"; return p.y <= m.y + 3 ? "max" : ""; };
// what's left of a part of the screen when the windows there are taken out of it (all as [x, y, w, h])
const without = (full, holes) => { let L = [full]; for (const [x, y, w, h] of holes) { const out = []; for (const [a, b, c, d] of L) { const l = Math.max(a, x), t = Math.max(b, y), r = Math.min(a + c, x + w), m = Math.min(b + d, y + h); if (l >= r || t >= m) { out.push([a, b, c, d]); continue; }
  if (t > b) out.push([a, b, c, t - b]); if (m < b + d) out.push([a, m, c, b + d - m]); if (l > a) out.push([a, t, l - a, m - t]); if (r < a + c) out.push([r, t, a + c - r, m - t]); } L = out; } return L; };
// a box with round corners, as rows
const round = ([x, y, w, h, r]) => { r = Math.min(Math.round(r || 0), 40, Math.floor(w / 2), Math.floor(h / 2)); if (r < 2) return [[x, y, w, h]]; const L = [[x, y + r, w, h - 2 * r]]; for (let i = 0; i < r; i++) { const n = Math.round(r - Math.sqrt(r * r - (r - i - 0.5) * (r - i - 0.5))); L.push([x + n, y + i, w - 2 * n, 1], [x + n, y + h - 1 - i, w - 2 * n, 1]); } return L; };
module.exports = function wins({ api, run, FAKE, event, windows, mineOf, shellIds, secondIds, shellFocus, activeId, loosen, screens }) {
  const hex = (id) => "0x" + (+id).toString(16).padStart(8, "0"), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), SHELL = /nebuluxshell/, okId = (v) => Number.isSafeInteger(+v) && +v > 0 && +v < 4294967296;
  // one thing at a time, in the order it was asked; bringing Nebulux OS in front is skipped when something newer was asked
  let line = Promise.resolve(), turn = 0; const inLine = (f) => { const r = line.then(f); line = r.catch(() => {}); return r; }, next = (f, skip) => { const my = ++turn; return inLine(() => (skip && my !== turn ? null : f())); };
  const T = process.env.NX_TRACE ? (...a) => console.log(Date.now() % 1e6, ...a) : () => {};
  // The Nebulux key alone opens Start, when it's let go (the window manager only says that it went down). With another key
  // it's a shortcut, so Start stays closed.
  let chord = 0, chordAt = 0; const shortcut = () => { chord++; chordAt = mono(); };
  const alone = async () => {
    if (FAKE || !link || !link.ok()) return true; if (mono() - chordAt < 150) return false; const my = chord, from = mono(); let n0 = 0;
    while (mono() - from < 3000) { const [p, n] = await Promise.all([link.pointer(), link.held()]); if (!p) return true; n0 = n0 || n || 1; if (my !== chord || n > n0) return false; /* (some keyboards report a key that's always down) */ if (!p.neb) { await sleep(40); return my === chord; } await sleep(14); }
    return false;
  };
  const curDesk = (o) => +((/_NET_CURRENT_DESKTOP\(CARDINAL\) = (\d+)/.exec(o) || [])[1] || 0);
  const st = new Map(); // window id -> { at: where it's snapped, back: its size before, mon }
  let margins = { top: 0, bottom: 48 }, paired = false, before = 0, stepped = [], fakeW = [], fakeFront = null, fakeLog = [], alt = false;
  const mine = (x) => x.desk >= 0 && x.title !== "Nebulux OS second screen" && !SHELL.test(x.cls + " " + x.rest) && !(x.exe && /^(explorer|winedevice|services|plugplay|svchost|rpcss)\.exe$/.test(x.cls)) && (x.title || x.exe);
  const props = async (id) => { const o = (await run("xprop", ["-id", hex(id), "_NET_WM_STATE", "_NET_FRAME_EXTENTS", "_GTK_FRAME_EXTENTS", "WM_TRANSIENT_FOR"], 3000)).out || "", n = (k) => { const m = new RegExp(k + "\\(CARDINAL\\) = ([\\d, ]+)").exec(o); return m ? m[1].split(",").map(Number) : [0, 0, 0, 0]; };
    return { hidden: /_HIDDEN/.test(o), max: /MAXIMIZED_VERT/.test(o) && /MAXIMIZED_HORZ/.test(o), full: /_FULLSCREEN/.test(o), wants: /DEMANDS_ATTENTION/.test(o), dialog: /TRANSIENT_FOR\(WINDOW\): window id # 0x[1-9a-f]/.test(o), f: n("_NET_FRAME_EXTENTS"), g: n("_GTK_FRAME_EXTENTS") }; };
  // the whole window on the screen, with its title bar and without the shadow some apps draw around themselves
  const box = async (id, p) => { const o = (await run("xwininfo", ["-id", hex(id)], 3000)).out || "", n = (k) => +((new RegExp(k + ":\\s*(-?\\d+)").exec(o) || [])[1] || 0), [L, R, T, B] = p.f, [a, b, c, d] = p.g;
    return { x: n("Absolute upper-left X") - L + a, y: n("Absolute upper-left Y") - T + c, w: n("Width") + L + R - a - b, h: n("Height") + T + B - c - d }; };
  const put = async (id, r, p) => { const [L, R, T, B] = p.f, [a, b, c, d] = p.g; if (p.max) { await run("wmctrl", ["-i", "-r", hex(id), "-b", "remove,maximized_vert,maximized_horz"], 4000); }
    await run("wmctrl", ["-i", "-r", hex(id), "-e", "1," + [r.x - a, r.y - c, Math.max(60, r.w - L - R + a + b), Math.max(40, r.h - T - B + c + d)].map(Math.round).join(",")], 4000); };
  const monOf = (b, all) => all.find((m) => b.x + b.w / 2 >= m.x && b.x + b.w / 2 < m.x + m.w && b.y + 10 >= m.y && b.y + 10 < m.y + m.h) || all[0];
  const rectOf = (z, m) => { const h = m.h - margins.top - margins.bottom, [x, y, w, k] = Array.isArray(z) ? z : ZONES[z], X = Math.round(m.w * x), Y = Math.round(h * y); return { x: m.x + X, y: m.y + margins.top + Y, w: Math.round(m.w * (x + w)) - X, h: Math.round(h * (y + k)) - Y }; };
  // windows side by side stay in front of Nebulux OS's own window beside them: a click there doesn't hide them
  const snappedNow = async () => { const alive = new Set((await windows()).map((x) => parseInt(x.id, 16))); for (const k of st.keys()) if (!alive.has(k)) st.delete(k); return [...st].filter(([, s]) => s.at && s.at !== "max").map(([k]) => k); };
  const pair = async (on) => {
    const L = await snappedNow(); if (on && !L.length) on = false; if (on === paired && !on) return; if (on) await loosen(true);
    T("pair", on, L.join()); for (const id of L) { if (on && (await props(id)).hidden) continue; await run("wmctrl", ["-i", "-r", hex(id), "-b", (on ? "add" : "remove") + ",above"], 3000); }
    paired = on; event({ paired: on }); if (on) { loose = true; return; }
    // (a window that goes back to full screen takes the front, so Nebulux OS waits with that until it's in front itself)
    const act = await front(); if (act) await run("xdotool", ["windowraise", String(act)], 3000); else await tight();
  };
  let loose = false; const tight = async () => { if (loose && !paired) { loose = false; await loosen(false); } };
  async function snap(z, id) {
    const p = await props(id); if (p.full) return; const b = await box(id, p), all = await screens(), s = st.get(id) || { at: p.max ? "max" : "", back: null }; let m = monOf(b, all); if (p.max) s.at = "max"; else if (s.at === "max") s.at = "";
    if (!s.at) s.back = b; // the size it goes back to
    if (z === "same") return;
    if (z === "max") { await run("wmctrl", ["-i", "-r", hex(id), "-b", "add,maximized_vert,maximized_horz"], 4000); await run("wmctrl", ["-i", "-r", hex(id), "-b", "remove,above"], 3000); s.at = "max"; st.set(id, s); return; }
    if (z === "back") { const r = s.back || { x: m.x + Math.round(m.w * 0.15), y: m.y + margins.top + Math.round(m.h * 0.1), w: Math.round(m.w * 0.7), h: Math.round(m.h * 0.7) }; s.at = ""; st.delete(id); await run("wmctrl", ["-i", "-r", hex(id), "-b", "remove,above"], 3000); await put(id, r, p); if (paired && !(await snappedNow()).length) await pair(false); return; }
    s.at = Array.isArray(z) ? "zone" : z; st.set(id, s); await put(id, rectOf(z, m), p); await pair(true); event({ snapped: s.at });
  }
  // to the next screen, at the same place on it
  async function across(id, dir) { const all = (await screens()).sort((a, b) => a.x - b.x); if (all.length < 2) return false; const p = await props(id), b = await box(id, p), m = monOf(b, all), i = all.indexOf(m), n = all[(i + dir + all.length) % all.length], s = st.get(id) || { at: "" }; if (p.full) return true;
    const r = s.at && s.at !== "max" && ZONES[s.at] ? rectOf(s.at, n) : { w: Math.min(b.w, n.w), h: Math.min(b.h, n.h - margins.bottom - margins.top), x: 0, y: 0 }; if (!(s.at && s.at !== "max" && ZONES[s.at])) { r.x = n.x + Math.round(Math.max(0, n.w - r.w) * Math.min(1, Math.max(0, (b.x - m.x) / Math.max(1, m.w - b.w)))); r.y = n.y + margins.top + Math.min(Math.max(0, b.y - m.y - margins.top), Math.max(0, n.h - margins.top - margins.bottom - r.h)); if (p.max) { r.x = n.x + 40; r.y = n.y + 40; r.w = Math.round(n.w * 0.7); r.h = Math.round(n.h * 0.7); } }
    await put(id, r, p); if (p.max) await run("wmctrl", ["-i", "-r", hex(id), "-b", "add,maximized_vert,maximized_horz"], 4000); return true; }
  const front = async () => { const id = await activeId(); if (!id) return 0; const x = (await windows()).find((w) => parseInt(w.id, 16) === id); return x && mine(x) ? id : 0; };
  // Nebulux + arrow keys, when a real app is in front (true: done here, Nebulux OS's own windows aren't asked)
  const key = (k) => (FAKE || /^(snap-(left|right|max|down)|tall|other-(left|right))$/.test(k) ? next(() => key1(k)) : Promise.resolve(false));
  const key1 = async (k) => {
    if (FAKE) { fakeLog.push(k); return false; }
    if (locked || !/^(snap-(left|right|max|down)|tall|other-(left|right))$/.test(k)) return false; const id = await front(); if (!id) return false;
    if (/^other-/.test(k)) return across(id, k === "other-left" ? -1 : 1);
    if (k === "tall") { const p = await props(id), b = await box(id, p), m = monOf(b, await screens()); if (!p.max && !p.full) await put(id, Object.assign(b, { y: m.y + margins.top, h: m.h - margins.top - margins.bottom }), p); return true; }
    const p = await props(id), s = st.get(id), at = p.max ? "max" : s && s.at !== "max" ? s.at : "", z = nextZone(at, k.slice(5));
    if (z === "min") { chose(); await run("xdotool", ["windowminimize", String(id)], 4000); await shellFocus(); return true; }
    if (z === "same" && k !== "snap-max") { const all = (await screens()).sort((a, b) => a.x - b.x), m = monOf(await box(id, p), all), n = all[all.indexOf(m) + (k === "snap-left" ? -1 : 1)]; if (n) { const o = k === "snap-left" ? "right" : "left"; s.at = o; await put(id, rectOf(o, n), p); } return true; }
    await snap(z, id); return true;
  };
  // Dragging a window to a side, a corner or the top. The link to the display says where the pointer is while it lasts.
  let dragging = false, link = null, fakeShots = {};
  const drag = async (id) => {
    if (dragging || locked || !link || !link.ok()) return; dragging = true; T("drag", id); let hint = "", z = "";
    try {
      const all = await screens(), p0 = await props(id), s0 = st.get(id); let moved = false, first = null, pull = null; if (p0.full) return;
      for (let i = 0; i < 2400; i++) {
        const p = await link.pointer(); if (!p) break; first = first || p; if (Math.abs(p.x - first.x) + Math.abs(p.y - first.y) > 12) moved = true;
        // pulled down while it fills the screen: it gets its own size back, under the pointer
        if (p0.max && p.down && !pull && p.y - first.y > 12) { const b = await box(id, p0), o = monOf(b, all), r = (s0 && s0.back) || { w: Math.round(o.w * 0.7), h: Math.round(o.h * 0.7) }; pull = { dx: Math.round(r.w * (first.x - b.x) / Math.max(1, b.w)), dy: Math.max(0, first.y - b.y) }; st.delete(id); await put(id, { x: p.x - pull.dx, y: p.y - pull.dy, w: r.w, h: r.h }, p0); }
        else if (pull && p.down) await run("wmctrl", ["-i", "-r", hex(id), "-e", "1," + [p.x - pull.dx - p0.g[0], p.y - pull.dy - p0.g[2], -1, -1].join(",")], 3000);
        const m = all.find((s) => p.x >= s.x && p.x < s.x + s.w && p.y >= s.y && p.y < s.y + s.h) || all[0]; z = moved ? dropZone(p, m) : ""; if (z !== hint) { hint = z; event({ hint: z }); }
        if (!p.down) { T("let go", z, p.x, p.y); if (z) { await sleep(60); if (s0 && s0.at) s0.at = ""; if (z === "max") await snap("max", id); else { const p1 = await props(id); st.set(id, { at: z, back: s0 && s0.back ? s0.back : await box(id, p1) }); await put(id, rectOf(z, m), p1); await pair(true); event({ snapped: z }); } }
          else if (moved && s0 && s0.at && s0.at !== "max" && s0.back) { st.delete(id); const p1 = await props(id), b = await box(id, p1); await run("wmctrl", ["-i", "-r", hex(id), "-b", "remove,above"], 3000); await put(id, { x: p.x - Math.min(s0.back.w / 2, Math.max(40, p.x - b.x)), y: b.y, w: s0.back.w, h: s0.back.h }, p1); if (paired && !(await snappedNow()).length) await pair(false); }
          break; }
        await sleep(28);
      }
    } finally { dragging = false; if (hint) event({ hint: "" }); }
  };
  // windows that draw their own title bar (the web browser): the window manager doesn't say when they're dragged, the display does
  const sizes = new Map(); const moved = async (id, w, h) => { const was = sizes.get(id); sizes.set(id, w + "x" + h); if (dragging || was !== w + "x" + h) return; const p = await link.pointer(); if (p && p.down) drag(id); };
  let quiet = () => []; // (windows that never keep the keyboard: messages and the on-screen keyboard)
  // 5.1: when the last window of another program closed, nobody had the keyboard: the window manager doesn't give it to the desktop
  // by itself (it skips windows that aren't in the taskbar), so what you typed went nowhere until you clicked. (Its note of the
  // window in front still names the closed one.)
  // (calm: not while the window manager starts again, which gives it back itself: wm.js)
  // (null and lost: no answer in time, on a very busy computer. That isn't "nobody": it put the desktop in front of a website that was
  // just opening. So it's asked again. And a window that's still in view although it isn't in the list isn't closed either: a window
  // manager that just started comes to it in a moment.)
  // The keyboard goes to what's in front already: a program that's in view, or else the desktop. Nothing is put in front of anything.
  const inFront = async () => { const s = !locked && link && link.ok() ? await link.stand(0) : null, L = s ? await windows() : []; if (!s || L.lost) return 0; const desk = (await shellIds(true)).map(Number), skip = quiet();
    for (const id of [...s.order].reverse()) { if (desk.includes(id)) return 0; const w = L.find((x) => parseInt(x.id, 16) === id); if (w && mine(w) && !skip.includes(id) && (await link.state(id)) === 2) return id; } return 0; };
  let lostT = 0, calmTo = 0; const nobody = (n = 0) => { clearTimeout(lostT); lostT = setTimeout(async () => { const wait = () => mono() < calmTo || coming; if (wait()) return; /* (coming: a program gets it in a moment) */ try { const a = await activeId(), L = a === 0 ? [] : await windows(); if (a === null || L.lost) return nobody(n); if (L.some((w) => parseInt(w.id, 16) === a)) return;
    if (a && n < 40 && link && link.ok()) { const s = await link.state(a); if (s || s === false) return nobody(n + 1); }
    const to = await inFront(); if (wait() || (await activeId()) !== a) return; T("nobody", a, "to", to); if (to) await run("wmctrl", ["-i", "-a", hex(to)], 3000); else await shellFocus(async () => (await activeId()) === a); } catch (e) { /* the next change asks again */ } }, n ? 300 : 110); };
  // 5.1: a program that makes itself bigger than the screen once it's open (it likes a size, or was on a bigger screen before) had its close
  // button outside, where nobody can click it. It fills the screen instead. That's only looked at in the first seconds of a new window.
  const met = new Set(), fit = async (id) => { if (locked || dragging || !met.has(id)) return; const f = await link.frameOf(id), g = f && (await link.where(f)), M = g && g.seen && (await link.monitors()); if (!M || !M.length) return;
    const m = M.find((r) => g.x >= r.x - 40 && g.x < r.x + r.w - 40 && g.y >= r.y - 40 && g.y < r.y + r.h) || M.find((r) => r.primary) || M[0]; if (g.w <= m.w + 8 && g.h <= m.h + 8) return; const p = await props(id); if (p.full || p.max || p.hidden || (g.w - p.g[0] - p.g[1] <= m.w + 8 && g.h - p.g[2] - p.g[3] <= m.h + 8)) return;
    T("fit", id, g.w, g.h); await run("wmctrl", ["-i", "-r", hex(id), "-b", "add,maximized_vert,maximized_horz"], 4000); };
  const meet = (all) => { const L = all.filter(mine).map((x) => parseInt(x.id, 16)); for (const id of met) if (!L.includes(id)) met.delete(id); for (const id of L) if (!met.has(id)) { met.add(id); for (const ms of [600, 2000, 5000, 9000]) { const t = setTimeout(() => fit(id).catch(() => {}), ms); if (t.unref) t.unref(); } } };
  let wmGone = () => {}; // (the window manager stopped: wm.js)
  let soon = 0, lastAct = 0; const changed = () => { clearTimeout(soon); soon = setTimeout(async () => {
    try { const all = await windows(), act = await activeId(), ax = all.find((w) => parseInt(w.id, 16) === act); if (act === null || all.lost) return void setTimeout(changed, 400); if (link.monitors) meet(all); if (!ax) nobody(); if (locked) { if (all.some(mine)) await tuck(); return; } if (act && quiet().includes(act)) { const to = coming || (lastAct && lastAct !== act ? lastAct : +(await shellIds(true))[0]); if (to) { T("back", to); await run("xdotool", ["windowactivate", String(to)], 3000); } return; } event({ windows: 1, active: ax && mine(ax) ? act : 0 }); for (const x of all) if (mine(x) && /nebulux(web|app)/.test(x.cls + " " + x.rest)) link.watch(parseInt(x.id, 16));
      if (loose && !paired && act && !(ax && mine(ax)) && (await shellIds(true)).map(Number).includes(act)) await next(tight);
      if (cutOn && lastEx) cut(lastEx); // (a window moved or went away: the holes follow)
      if (!cutOn && ax && mine(ax) && link.canShape()) above().then((a) => { if (!cutOn && a.length) seen = a; });
      if (act) picSoon(); if (act && act !== lastAct) { T("active", act); lastAct = act; const x = all.find((w) => parseInt(w.id, 16) === act); if (x && mine(x)) { before = act; const L = await snappedNow(); if (L.includes(act)) { if (!paired) { await pair(true); for (const id of L) if (id !== act) await run("xdotool", ["windowraise", String(id)], 3000); } } else if (paired && !(await props(act)).dialog) await pair(false); } }
    } catch (e) { /* the next change asks again */ } }, 90); };
  if (!FAKE) link = require("./xlink.js")({ onWindows: changed, onMove: moved, onWm: () => wmGone(), onWants: changed, hide: true });
  // small pictures of real windows, for the taskbar, Alt + Tab and Task View (shots.js)
  const pics = FAKE ? null : require("./shots.js")({ link, size: () => link.screen(), over: async (f) => { const L = (await link.tree()) || [], R = await Promise.all(L.slice(L.indexOf(f) + 1).map((x) => link.where(x))); return R.filter((g) => g && g.seen && g.w > 1 && g.h > 1); } }); let picT = null;
  const picSoon = (ms) => { if (!pics) return; clearTimeout(picT); picT = setTimeout(async () => { if (locked || dragging) return picSoon(4000); let id = 0; try { id = await front(); if (id) { const g = await link.where(await link.frameOf(id)), S = await link.screen(); if (!(g && S && pics.get(id) && g.w >= S.w && g.h >= S.h)) await pics.take(id); } } catch (e) { /* the next time */ } if (id) picSoon(20000); }, ms || 1100); if (picT.unref) picT.unref(); };
  api["POST /windows/shots"] = async (b) => { const L = (Array.isArray(b.ids) ? b.ids : []).filter(okId).map(Number).slice(0, 24), out = {}; if (FAKE) { for (const id of L) if (fakeShots[id]) out[id] = fakeShots[id]; return { shots: out }; }
    const id = await front().catch(() => 0); if (id && L.includes(id)) await pics.take(id); pics.keep(new Set((await windows()).map((x) => parseInt(x.id, 16)))); for (const i of L) { const p = pics.get(i); if (p) out[i] = { src: "data:image/png;base64," + p.png.toString("base64"), w: p.w, h: p.h }; } return { shots: out }; };
  // Menus over apps (4.9): while Start or another menu is open over an app, Nebulux OS's own window has a hole where the
  // apps are, so they stay in view behind the menu. The page says where its menus are, and says so again every second or
  // two; when it stops doing that, the window is whole again.
  let cutOn = false, cutAt = 0, cutGen = 0, asks = 0, cutQ = Promise.resolve(), holes = [], seen = [], own = null, lastEx = null;
  const shellWin = async () => { if (own && (await link.where(own.frame))) return own; own = null; let big = 0; for (const x of await shellIds(true)) { const id = +x, frame = await link.frameOf(id), w = frame && (await link.where(frame)); if (w && w.w * w.h > big) { big = w.w * w.h; own = { id, frame }; } } return own; };
  // the windows in front of Nebulux OS's own one
  // is anything in front of this place on the desktop? (null: that can't be known here; not: a window that doesn't count)
  const covered = async (x, y, w, h, not) => { const s = link && (await shellWin()); if (!s) return null; const no = not ? await link.frameOf(+not) : 0, W = await Promise.all((await above()).filter((f) => f !== no).map((f) => link.where(f))); return W.some((q) => q && q.x < x + w - 2 && q.x + q.w > x + 2 && q.y < y + h - 2 && q.y + q.h > y + 2); };
  const above = async () => { const s = await shellWin(), L = s && (await link.tree()); if (!L) return []; const up = L.slice(L.indexOf(s.frame) + 1), W = await Promise.all(up.map((f) => link.where(f))); return up.filter((f, i) => W[i] && W[i].seen && W[i].w > 40 && W[i].h > 40); };
  const uncut = () => { cutGen++; if (!cutOn) return; cutOn = false; holes = []; if (own) { link.shape(own.id, null); link.shape(own.frame, null); } T("whole"); };
  const cut = async (ex) => {
    if (locked || !link || !link.canShape() || !Array.isArray(ex)) return false; const L = ex.slice(0, 40).filter((r) => Array.isArray(r) && r.length >= 4 && r.every(Number.isFinite)); if (!L.length) return false;
    const my = cutGen, job = cutQ.then(() => (my === cutGen && !locked ? cutNow(L, ex, my) : false)); cutQ = job.catch(() => {}); return job; // (one after another: none is dropped for the next)
  };
  const cutNow = async (L, ex, my) => {
    const s = await shellWin(); if (!s) return false;
    if (!cutOn) { const a = await above(), front = (await activeId()) === s.id; if (my !== cutGen) return false; holes = front ? [...new Set([...seen, ...a])] : a.length ? a : seen; } if (!holes.length) return false;
    const g = await link.where(s.frame), W = (await Promise.all(holes.map((f) => link.where(f)))).filter((w) => w && w.seen); if (!g || my !== cutGen || locked) return false;
    const R = without([0, 0, g.w, g.h], W.map((w) => [w.x - g.x, w.y - g.y, w.w, w.h])).concat(...L.map(round)); link.shape(s.id, R); link.shape(s.frame, R); if (!cutOn) T("cut", W.length, L.length); if (ex !== lastEx) cutAt = mono(); lastEx = ex; cutOn = true; return true;
  };
  // before the window is whole again behind an app: under every app window, so none of them disappears behind it
  const lower = async () => { if (cutOn && own) { link.lower(own.id); await sleep(25); } };
  if (!FAKE) setInterval(() => { if (cutOn && mono() - cutAt > 4500) uncut(); }, 1000).unref();
  api["POST /shell/shape"] = async (b) => { if (FAKE) { fakeLog.push(b.rects ? "cut" : "whole"); return { ok: true }; } if (!b.rects) { if (b.low && cutOn) { const g = asks; await next(lower); if (g !== asks) return { ok: true }; } uncut(); return { ok: true }; } asks++; return { ok: await cut(b.rects) }; };
  // type into an app: something picked from the clipboard history or the symbols, or a shortcut of its own
  const KEYS = { paste: "ctrl+v", "zoom-in": "ctrl+plus", "zoom-out": "ctrl+minus", "zoom-off": "ctrl+0" };
  api["POST /windows/type"] = async (b) => {
    const id = await need(b.id), text = typeof b.text === "string" ? b.text.slice(0, 40) : ""; if (!KEYS[b.keys] && !text) throw new Error("There's nothing to type."); if (FAKE) { fakeLog.push("type " + (b.keys || text)); return { ok: true }; }
    return next(async () => { await down(); await run("wmctrl", ["-i", "-a", hex(id)], 4000); for (let i = 0; i < 20 && (await activeId()) !== id; i++) await sleep(25); uncut(); if (locked || (await activeId()) !== id) return { ok: false }; await sleep(60);
      const x = (await windows()).find((w) => parseInt(w.id, 16) === id), term = x && /xterm|terminal|konsole|kitty|alacritty/.test(x.cls);
      if (term && /^zoom/.test(b.keys)) return { ok: true }; // (a terminal would print the key)
      const r = text ? await run("env", ["LC_ALL=C.UTF-8", "xdotool", "type", "--clearmodifiers", "--delay", "20", "--", text], 8000) : await run("xdotool", ["key", "--clearmodifiers", term && b.keys === "paste" ? "ctrl+shift+v" : KEYS[b.keys]], 5000); return { ok: r.ok }; });
  };
  // every window there is, the one in front first (apps: which windows belong to which app)
  // frames a second of a program, for Game Bar
  api["POST /fps"] = async (b) => (FAKE ? { fps: 60 } : { fps: link ? link.draws(+b.id || 0) : null });
  api["POST /windows/list"] = async (b) => {
    if (FAKE) return { windows: fakeW, active: fakeFront === null ? (fakeW[0] || {}).id || 0 : fakeFront };
    const root = (await run("xprop", ["-root", "_NET_CLIENT_LIST_STACKING", "_NET_CURRENT_DESKTOP"], 3000)).out || "", cur = curDesk(root), all = (await windows()).filter((x) => mine(x) && x.desk === cur), act = await activeId(), order = (root.match(/0x[0-9a-f]+/g) || []).map((x) => parseInt(x, 16)).reverse(), P = await Promise.all(all.map((x) => props(x.id)));
    const app = new Map(); for (const [a, wm] of Object.entries((b && b.apps) || {}).slice(0, 80)) if (typeof wm === "string" && wm.length < 70) for (const x of mineOf(all, wm)) if (!app.has(x.id)) app.set(x.id, a);
    const calls = new Set(all.filter((x, i) => P[i].dialog && P[i].wants).map((x) => x.cls)); // (a question of a program in the back: the program itself lights up)
    const L = all.map((x, i) => ({ id: parseInt(x.id, 16), title: String(x.title || "").slice(0, 160), wants: P[i].wants || calls.has(x.cls), app: /nebuluxweb/.test(x.cls + " " + x.rest) ? "google" : app.get(x.id) || keyOf(x.cls), hidden: P[i].hidden, dialog: P[i].dialog })).filter((x) => !x.dialog); const at = (x) => { const i = order.indexOf(x.id); return (x.hidden ? 1e6 : 0) + (i < 0 ? 1e5 : i); };
    return { windows: L.sort((x, y) => at(x) - at(y)), active: act };
  };
  // is the app in front full screen (a video, a game)? Then notifications wait quietly, like Windows (5.0.1)
  // the window in front when it fills the screen (0: there's none)
  const fullNow = async () => { if (FAKE) return fakeW[0] && fakeW[0].full ? 1 : 0; const id = await front(); if (!id) return 0; const f = link ? await link.fills(id) : null; return (f == null ? /_NET_WM_STATE_FULLSCREEN/.test((await run("xprop", ["-id", hex(id), "_NET_WM_STATE"], 2000)).out || "") : f) ? id : 0; };
  api["GET /windows/fullfront"] = async () => { if (FAKE) return { full: !!(fakeW[0] && fakeW[0].full) }; const id = await front(); if (!id) return { full: false }; return { full: /_NET_WM_STATE_FULLSCREEN/.test((await run("xprop", ["-id", hex(id), "_NET_WM_STATE"], 2000)).out || "") }; };
  const need = async (id) => { if (!okId(id)) throw new Error("That window isn't open."); if (FAKE) return +id; const x = (await windows()).find((w) => parseInt(w.id, 16) === +id); if (!x || !mine(x)) throw new Error("That window isn't open."); return +id; };
  api["POST /windows/focus"] = async (b) => { const id = await need(b.id); if (FAKE) { fakeLog.push("focus " + id); return { ok: true }; } T("focus", id); await comeFront(async () => (await windows()).filter((w) => parseInt(w.id, 16) === id), { ids: [id], name: "window" }); return { ok: true }; };
  api["POST /windows/close"] = async (b) => { const id = await need(b.id); if (FAKE) { fakeW = fakeW.filter((x) => x.id !== id); fakeLog.push("close " + id); return { ok: true }; } await run("wmctrl", ["-i", "-c", hex(id)], 4000); return { ok: true }; };
  api["POST /windows/snap"] = async (b) => { const id = await need(b.id || (FAKE ? 1 : await front())), z = b.zone; if (!(Array.isArray(z) ? z.length === 4 && z.every((n) => typeof n === "number" && n >= 0 && n <= 1) : ZONES[z] || z === "max" || z === "back")) throw new Error("Pick a part of the screen."); if (FAKE) { fakeLog.push("snap " + JSON.stringify(z)); return { ok: true }; } chose(); return next(async () => { await down(); await snap(z, id); await run("wmctrl", ["-i", "-a", hex(id)], 4000); return { ok: true }; }); };
  // 5.1: only these windows (everything but the one in front: Nebulux + Home, or shaking a window)
  api["POST /windows/hide"] = async (b) => { const L = (Array.isArray(b.ids) ? b.ids : []).filter(okId).map(Number).slice(0, 60); if (FAKE) { fakeLog.push("hide " + L.join()); for (const x of fakeW) if (L.includes(x.id)) x.hidden = true; return { ids: L }; } chose(); if (paired) await pair(false); const ids = []; for (const x of (await windows()).filter(mine)) { const id = parseInt(x.id, 16); if (!L.includes(id) || (await props(id)).hidden) continue; ids.push(id); await run("xdotool", ["windowminimize", String(id)], 4000); } return { ids }; };
  api["POST /windows/hide-all"] = async () => { if (FAKE) { fakeLog.push("hide-all"); return { ids: fakeW.filter((x) => !x.hidden).map((x) => x.id) }; } chose(); if (paired) await pair(false); const ids = [], cur = curDesk((await run("xprop", ["-root", "_NET_CURRENT_DESKTOP"], 3000)).out || ""); for (const x of (await windows()).filter((w) => mine(w) && w.desk === cur)) { const id = parseInt(x.id, 16); if ((await props(id)).hidden) continue; ids.push(id); await run("xdotool", ["windowminimize", String(id)], 4000); } if (ids.length) await shellFocus(); return { ids }; };
  api["POST /windows/show"] = async (b) => { const L = (Array.isArray(b.ids) ? b.ids : []).filter(okId).slice(0, 60); if (FAKE) { fakeLog.push("show " + L.join()); return { ok: true }; } chose(); const open = new Set((await windows()).map((x) => parseInt(x.id, 16))); for (const id of L.reverse()) if (open.has(+id)) await run("wmctrl", ["-i", "-a", hex(id)], 4000); return { ok: true }; };
  // 5.1: what you open or pick comes in front, and stays there. It was asked once before, and on a busy computer that wasn't always
  // enough: now and then the desktop was in front of it again, and only its icon on the taskbar told that it's open. So it's looked at
  // for a moment, and asked again. Not once you chose something else (a menu, another window, a click or a key in Nebulux OS), and
  // not when you put it away or closed it.
  // find: its windows (ids: when they're known already). all: bring every one of them. wait: how long it gets to do it by itself (the
  // web browser opens a new tab first). ms: for how long there may be no window yet. first: called when it's in front or asked for,
  // which is also when the answer comes (false: it has no window).
  let wish = 0, coming = 0; const chose = () => { wish++; coming = 0; }, hexes = (s) => ((s || "").match(/0x[0-9a-f]+/g) || []).map((x) => parseInt(x, 16));
  // (without the direct link: the same from two commands, less often, and without the times)
  const stand = async () => { const id = own ? own.id : 0, s = link && link.ok() ? await link.stand(id) : null; if (s) return s;
    const [o, u] = await Promise.all([run("xprop", ["-root", "_NET_ACTIVE_WINDOW", "_NET_CLIENT_LIST_STACKING"], 3000), id ? run("xprop", ["-id", hex(id), "_NET_WM_USER_TIME"], 3000) : {}]), q = o.out || "";
    return { act: hexes((/_NET_ACTIVE_WINDOW.*/.exec(q) || [])[0])[0] || 0, order: hexes((/_STACKING.*/.exec(q) || [])[0]), used: +((/= (\d+)/.exec(u.out || "") || [])[1] || 0), since: 0, slow: true }; };
  const comeFront = (find, o = {}) => new Promise((done) => { (async () => {
    const my = ++wish, t0 = mono(), list = async () => (await find()).map((x) => parseInt(x.id, 16)); coming = 0; await shellWin().catch(() => null);
    let ids = o.ids || (await list()); const from = ids.length ? t0 + (o.wait || 0) : 0; while (!ids.length) { if (mono() - t0 > (o.ms || 20000)) return done(false); await sleep(200); ids = await list(); }
    let told = false, asked = 0, askAt = 0, since = 0, last = null, gone = 0, good = false; const tell = () => { if (told) return; told = true; if (o.first) o.first(); done(true); }, stop = mono() + 12000;
    while (!locked && mono() < stop) {
      const s = await stand(), now = mono(), desk = own ? own.id : 0, at = (id) => s.order.indexOf(id); if (at(s.act) < 0) s.act = 0; // (a window that was closed is still called the one in front for a while)
      const there = ids.includes(s.act), behind = there && desk && at(desk) > at(s.act); // (behind: it has the keyboard, but the desktop is drawn over it)
      if (there && !behind && (asked || !o.all)) { since = since || now; last = s; gone = 0; if (my === wish) coming = s.act; tell(); if (now - since >= 700) { good = true; break; } }
      else {
        since = 0; if (my !== wish && (asked || last)) break; // something else was chosen
        if (last && !behind) { // it was in front already: what happened?
          if (s.used !== last.used && (s.slow || ((s.used - last.since) | 0) > 0)) break; // you clicked or typed in Nebulux OS since
          ids = await list(); if (!ids.length) break; if (ids.includes(s.act)) continue; // closed, or another window of the same program
          if (s.act && s.act !== desk && !quiet().includes(s.act) && (await windows()).some((w) => parseInt(w.id, 16) === s.act && mine(w))) break; // you're in another program
          if ((await props(ids[ids.length - 1])).hidden) break; // you put it away
        }
        gone = gone || now;
        if (now >= from && now - askAt >= 250 && (!last || now - gone >= 40)) {
          if (asked >= 7) break; ids.sort((a, b) => at(a) - at(b)); const top = ids[ids.length - 1], all = !asked && o.all, again = asked++ || last; if (my === wish) coming = top; T("come", o.name || "", top, asked, "was", s.act, behind ? "behind" : "");
          await next(async () => { if (again && my !== wish) return; await down(); for (const id of all ? ids : [top]) await run("wmctrl", ["-i", "-a", hex(id)], 4000); if (behind) await run("xdotool", ["windowraise", String(top)], 3000); }); askAt = mono(); tell();
        }
      }
      await sleep(s.slow ? 220 : 45);
    }
    tell(); if (my === wish) { coming = 0; if (!good) nobody(); }
    if (asked > 1) { const t = (o.name || "program") + " asked=" + asked + " good=" + (good ? 1 : 0); console.error(new Date().toISOString() + " it took more than once to bring this in front: " + t); fs.appendFile("/dev/ttyS0", "NEBULUX-FRONT " + t + "\n", () => {}); } // (the boot test reads it)
  })().catch(() => { done(false); }); });
  // Nebulux OS's own things (Start, Alt + Tab, quick settings, a window of its own) come in front of everything, and go back
  async function up(over) { before = (await front()) || before; if (paired && over) { for (const id of await shellIds(true)) await run("wmctrl", ["-i", "-r", hex(id), "-b", "add,above"], 3000); } await shellFocus(); }
  async function down() { if (paired) for (const id of await shellIds(true)) await run("wmctrl", ["-i", "-r", hex(id), "-b", "remove,above"], 3000); }
  api["POST /shell/up"] = async (b) => { if (FAKE) { fakeLog.push(b && b.rects ? "up cut" : "up"); return { ok: true }; } const over = !!(b && b.over); chose(); T("up", over); if (b && b.rects) { asks++; await cut(b.rects); } await next(() => up(over), true); return { ok: true }; };
  api["POST /shell/down"] = async (b) => { if (FAKE) { fakeLog.push("down"); return { ok: true }; } if (b && b.to) chose(); T("down", b && b.to); const g = asks; return next(async () => { await down(); if (b && okId(b.to) && !locked && (await windows()).some((x) => parseInt(x.id, 16) === +b.to)) { await run("wmctrl", ["-i", "-a", hex(b.to)], 4000); for (let i = 0; i < 16 && cutOn && (await activeId()) !== +b.to; i++) await sleep(20); if (cutOn) { await lower(); await sleep(30); } } if (g === asks) uncut(); return { ok: true }; }); };
  // Locked: every app window goes away until the same person signs in again, and one that opens meanwhile does too
  let locked = false, lockIds = [];
  const tuck = async () => { const L = (await windows()).filter(mine); let n = 0; for (const x of L) { const id = parseInt(x.id, 16); if ((await props(id)).hidden) continue; if (!lockIds.includes(id)) lockIds.push(id); n++; await run("xdotool", ["windowminimize", String(id)], 4000); } if (n) await shellFocus(); };
  api["POST /windows/lock"] = async (b) => {
    if (FAKE) { locked = !!b.on; fakeLog.push(b.on ? "lock" : "unlock" + (b.back ? " back" : "")); return { ok: true }; }
    chose(); if (b.on) { locked = true; uncut(); if (paired) await pair(false); await tuck(); return { ok: true }; }
    locked = false; const ids = lockIds; lockIds = []; if (b.back) { const alive = new Set((await windows()).map((x) => parseInt(x.id, 16))); for (const id of ids) if (alive.has(id)) await run("wmctrl", ["-i", "-a", hex(id)], 4000); } return { ok: true };
  };
  // one of Nebulux OS's own windows is in use: windows beside it stay, windows it would be behind make room
  api["POST /windows/beside"] = async (b) => { if (FAKE) { fakeLog.push("beside"); return { paired: false }; } if (!paired && !b.snapped) return { paired: false }; const r = [b.x, b.y, b.w, b.h].map(Number); if (!r.every(Number.isFinite)) return { paired };
    return next(async () => { let over = false, beside = false; for (const id of await snappedNow()) { const p = await props(id); if (p.hidden) continue; const q = await box(id, p); if (Math.min(q.x + q.w, r[0] + r[2]) - Math.max(q.x, r[0]) > 24 && Math.min(q.y + q.h, r[1] + r[3]) - Math.max(q.y, r[1]) > 24) over = true; else beside = true; }
      T("beside", r.join(), over, beside); if (over && paired) { chose(); await pair(false); await shellFocus(); } else if (!over && beside && !paired) await pair(true); return { paired }; }); };
  // is Alt still held? (Alt + Tab ends when it's let go, and Nebulux OS may not have the keyboard yet)
  api["GET /alt"] = async () => { if (FAKE) return { down: alt }; const p = await link.pointer(); return { down: !!(p && p.alt) }; };
  api["POST /windows/drag"] = async () => ({ ok: true });
  if (FAKE) { api["POST /fake/windows"] = async (b) => { if (b.windows) { fakeW = b.windows; fakeFront = null; } if (b.event && b.event.windows) fakeFront = b.event.active || 0; if (b.shots) fakeShots = b.shots; if ("alt" in b) alt = !!b.alt; if (b.event) event(b.event); const l = fakeLog; if (b.clear) fakeLog = []; return { log: l }; };
    // 5.0.9: a fresh start for each test clears the made-up windows too (a window left from another test was "in front")
    const was = api["POST /fake/reset"]; api["POST /fake/reset"] = async (b) => { const r = was ? await was(b) : { ok: true }; fakeW = []; fakeFront = null; fakeShots = {}; fakeLog = []; alt = false; return r; }; }
  // a phone as the touchpad and keyboard (phone.js): moves, clicks and the wheel go straight to the display server; letters
  // and keys one after another, and what was typed meanwhile goes along in one go
  let phoneLog = []; const queue = []; let sending = false; const xd = (...a) => run("xdotool", a, 4000);
  const send = async () => { if (sending) return; sending = true; try { while (queue.length) { const j = queue.shift(); while (queue.length && queue[0].k === j.k && j.v.length + queue[0].v.length < 1500) j.v = j.v.concat(queue.shift().v); if (j.k === "type") await run("env", ["LC_ALL=C.UTF-8", "xdotool", "type", "--delay", "4", "--", j.v], 30000); else await run("xdotool", ["key", "--delay", "6", ...j.v], 15000); } } finally { sending = false; } };
  const act = { locked: () => locked,
    move: (x, y) => { if (FAKE) return void phoneLog.push(["move", x, y]); if (!link.nudge(x, y)) xd("mousemove_relative", "--", String(x), String(y)); },
    button: (n, on) => { if (FAKE) return void phoneLog.push([on ? "press" : "release", n]); if (!link.button(n, on)) xd(on ? "mousedown" : "mouseup", String(n)); },
    scroll: (x, y) => { if (FAKE) return void phoneLog.push(["scroll", x, y]); for (const [v, less, more] of [[y, 4, 5], [x, 6, 7]]) for (let i = 0; i < Math.abs(v); i++) { const n = v < 0 ? less : more; if (!link.button(n, true)) { xd("click", String(n)); continue; } link.button(n, false); } },
    keys: (L) => { if (FAKE) return void phoneLog.push(["keys", ...L]); queue.push({ k: "keys", v: L }); send(); },
    type: (t) => { if (!t) return; if (FAKE) return void phoneLog.push(["type", t]); queue.push({ k: "type", v: t }); send(); } };
  if (FAKE) api["POST /fake/phone"] = async () => ({ log: phoneLog.splice(0) });
  const quick = FAKE ? async () => null : require("./quick.js")(link);
  return { quick, covered, monitors: async () => (link ? link.monitors() : null), clip: () => (link ? link.clip() : null), act, comeFront, chose, fullNow, frameOf: async (id) => (link ? link.frameOf(+id) : 0), belongs: (id, to) => link && link.belongs(+id, +to || 0), through: (id, on) => link && link.through(+id, on), show: (id) => link && link.show(+id), quiet: (f) => { quiet = f; }, noKeys: (id) => link && link.noKeys(+id), page: (n) => (link ? link.page(n) : null), isPage: (id) => !!link && link.isPage(+id), title: async (id) => (link ? link.title(+id) : null), wm: async () => (link ? link.wm() : null), linked: () => !!link && link.ok(), framed: async () => { if (link && link.ok()) for (const x of await shellIds(true)) { const f = await link.frameOf(+x); if (f) return f !== +x; } return null; }, /* (does the window manager look after Nebulux OS's own window yet?) */ metaTaken: async () => (link ? link.metaTaken() : null), answers: async (ms) => (link ? link.answers(ms) : null), onWm: (f) => { wmGone = f; }, last: () => (locked ? 0 : lastAct), calm: (ms) => { calmTo = mono() + ms; }, bare: (id) => { if (link) link.bare(+id); }, goes: (n, r) => { if (link) link.goes(n, r); }, big: async (id, on) => !!link && link.big(+id, on), gone: async (id) => !!link && link.ok() && (await link.state(+id)) === null, nobody: () => nobody(), isLocked: () => locked, key, shortcut, alone, drag: async () => { const id = await front(); if (id) drag(id); }, setMargins: (m) => { margins = m; }, isPaired: () => paired };
};
Object.assign(module.exports, { nextZone, dropZone, ZONES });
