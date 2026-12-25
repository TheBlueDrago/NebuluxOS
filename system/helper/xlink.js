// Nebulux OS system helper: a small, direct link to the display server (X11), with no program to start each time.
// It only does a few things: say where the pointer is and whether a mouse button or Alt is held, tell when the list of
// windows changes (so the taskbar answers at once), tell when a window is moved, say where windows are, and give
// Nebulux OS's own window a shape (so apps stay in view behind Start and the other menus).
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), net = require("net"), path = require("path"), os = require("os");
// the display's key, from ~/.Xauthority (big-endian: family, address, display number, name, data)
const cookieOf = (b, num) => { let i = 0, any = null; const take = () => { const n = b.readUInt16BE(i); const v = b.subarray(i + 2, i + 2 + n); i += 2 + n; return v; };
  try { while (i < b.length) { i += 2; take(); const d = take().toString(), name = take().toString(), data = take(); if (name === "MIT-MAGIC-COOKIE-1") { if (d === num) return data; any = any || data; } } } catch (e) { /* cut short */ } return any; };
module.exports = function xlink({ onWindows, onMove, onWm, onWants, hide, atoms }) {
  const num = (/:(\d+)/.exec(process.env.DISPLAY || "") || [])[1]; let sock = null, root = 0, mask = 0, shapeOp = 0, shapeEv = 0, testOp = 0, buf = Buffer.alloc(0), ready = false, waiting = [], tries = 0;
  const watched = new Map(), frames = new Map(), pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
  // 5.1: how often a window's picture changes (frames a second in Game Bar): the display server says so once, and again after it's
  // told that this was noticed. What's in the picture is never read.
  let dmgOp = 0, dmgEv = 0, base = 0, dmgN = 0, drawn = null;
  const dmg = (minor, id, a, b) => { if (!ready || !dmgOp) return; const r = Buffer.alloc(minor === 2 ? 8 : 16); r[0] = dmgOp; r[1] = minor; r.writeUInt16LE(r.length / 4, 2); r.writeUInt32LE(id, 4); if (minor !== 2) { r.writeUInt32LE(a || 0, 8); r.writeUInt32LE(b || 0, 12); } sock.write(r); };
  const drawnEnd = () => { if (!drawn) return; clearTimeout(drawn.off); dmg(2, drawn.id); drawn = null; };
  const fail = () => { ready = false; drawn = null; wmWin = shellOf = asker = 0; dmgOp = dmgEv = shapeEv = clipEv = rrOp = rrOK = 0; for (const w of waiting.splice(0)) w(null); watched.clear(); frames.clear(); fresh.clear(); pages.clear(); for (const t of bare.values()) clearTimeout(t); bare.clear(); if (sock) { sock.destroy(); sock = null; } if (tries++ < 20) setTimeout(open, 5000).unref(); };
  // events this link wants: 0x400000 (the window list lives in the root window's properties), 0x20000 (a window moved)
  const want = (win, mask) => { const r = Buffer.alloc(16); r[0] = 2; r.writeUInt16LE(4, 2); r.writeUInt32LE(win, 4); r.writeUInt32LE(0x800, 8); r.writeUInt32LE(mask, 12); sock.write(r); };
  function open() {
    if (num == null || process.platform === "win32") return; let a = null; try { a = cookieOf(fs.readFileSync(process.env.XAUTHORITY || path.join(os.homedir(), ".Xauthority")), num); } catch (e) { /* none is needed */ }
    buf = Buffer.alloc(0); const name = a ? Buffer.from("MIT-MAGIC-COOKIE-1") : Buffer.alloc(0), h = Buffer.alloc(12); h[0] = 0x6c; h.writeUInt16LE(11, 2); h.writeUInt16LE(name.length, 6); h.writeUInt16LE(a ? a.length : 0, 8);
    const s = (sock = net.connect("/tmp/.X11-unix/X" + num)); s.on("error", () => { if (s === sock) fail(); }); s.on("close", () => { if (s === sock) fail(); }); s.on("connect", () => s.write(Buffer.concat([h, pad(name), pad(a || Buffer.alloc(0))]))); s.on("data", (d) => { buf = Buffer.concat([buf, d]); read(); });
  }
  function read() {
    if (!ready) {
      if (buf.length < 8) return; const n = 8 + buf.readUInt16LE(6) * 4; if (buf.length < n) return; if (buf[0] !== 1) return fail();
      const v = buf.readUInt16LE(24), formats = buf[29]; base = buf.readUInt32LE(12); mask = buf.readUInt32LE(16); keyMin = buf[34]; keyMax = buf[35]; metaKey = 0; root = buf.readUInt32LE(40 + v + ((4 - (v % 4)) % 4) + formats * 8); buf = buf.subarray(n); ready = true; tries = 0; want(root, hide ? 0x480000 : 0x400000);
      { const n = Buffer.from("SHAPE"), r = Buffer.alloc(8); r[0] = 98; r.writeUInt16LE(4, 2); r.writeUInt16LE(5, 4); ask(Buffer.concat([r, pad(n)]), (m) => { shapeOp = m[8] ? m[9] : 0; shapeEv = m[8] ? m[10] : 0; }); const n2 = Buffer.from("XTEST"), r2 = Buffer.from(r); ask(Buffer.concat([r2, pad(n2)]), (m) => { testOp = m[8] ? m[9] : 0; }); if (hide) { const n3 = Buffer.from("DAMAGE"), r3 = Buffer.from(r); r3.writeUInt16LE(6, 4); ask(Buffer.concat([r3, pad(n3)]), (m) => (m[8] ? [m[9], m[10]] : null)).then((d) => { if (!d || !ready) return; const q = Buffer.alloc(12); q[0] = d[0]; q.writeUInt16LE(3, 2); q.writeUInt32LE(1, 4); q.writeUInt32LE(1, 8); ask(q, () => true).then((y) => { if (y) [dmgOp, dmgEv] = d; }); }); } if (hide || atoms) for (const a of ATOMS) { const n = Buffer.from(a), r = Buffer.alloc(8); r[0] = 16; r.writeUInt16LE(2 + Math.ceil(n.length / 4), 2); r.writeUInt16LE(n.length, 4); ask(Buffer.concat([r, pad(n)]), (m) => { A[a] = m.readUInt32LE(8); if (a === "WM_PROTOCOLS") { if (hide) known(); clipWatch(); rrWatch(); } }); } }
    }
    while (buf.length >= 32) {
      const k = buf[0] & 127, n = k === 1 ? 32 + buf.readUInt32LE(4) * 4 : 32; if (buf.length < n) return; const m = buf.subarray(0, n); buf = buf.subarray(n);
      if (k === 1) { const w = waiting.shift(); if (w) w(m); }
      else if (k === 0 && m[10] === 33) denied = true; // (somebody has that key already)
      else if (k === 34) metaKey = 0; // the keyboard has another layout now
      else if (k === 0) { if ([3, 14, 15, 20, 40, 73, 98].includes(m[10]) || (rrOp && m[10] === rrOp)) { const w = waiting.shift(); if (w) w(null); } } // (a window that's already gone)
      else if (shapeEv && k === shapeEv) { const w = m.readUInt32LE(4); if (!m[1] && (!m[20] || m.readUInt16LE(12)) && bare.has(w)) set.shape(w, []); } // (the browser wants all of it drawn: not yet)
      else if (clipEv && k === clipEv) clipN++; // something new is on the clipboard
      else if (dmgEv && k === dmgEv) { const d = drawn; if (d && m.readUInt32LE(8) === d.id) { d.n++; setTimeout(() => { if (drawn === d) dmg(3, d.id); }, 1); } } // (everything drawn within a moment is one picture)
      else if (k === 28 && m.readUInt32LE(4) === root) { if (m.readUInt32LE(8) === A._NET_ACTIVE_WINDOW) actAt = m.readUInt32LE(12); if (onWindows) onWindows(); }
      else if (k === 28) { const w = m.readUInt32LE(4), p = m.readUInt32LE(8); if (p === 67 && fresh.has(w)) look(w); else if (onWants && p === A._NET_WM_STATE && !pages.has(w)) asks(w); }
      else if (k === 16) { const w = m.readUInt32LE(8); if (m.readUInt32LE(4) === root && !m[22]) { if (shellOf && owner(w) === shellOf && m.readUInt16LE(16) > 9) nothing(w, 1500); fresh.add(w); want(w, 0x400000); look(w); } } // a new window (menus and tips are left alone)
      else if (k === 21) { const w = m.readUInt32LE(8); if (m.readUInt32LE(4) === w && m.readUInt32LE(12) !== root) tame(w); } // the window manager has it now
      else if (k === 22) { const id = m.readUInt32LE(4) === root ? 0 : frames.get(m.readUInt32LE(8)); if (id && onMove) onMove(id, m.readUInt16LE(20), m.readUInt16LE(22)); }
      else if (k === 17) { const f = m.readUInt32LE(8), id = frames.get(f); if (f === wmWin) { wmWin = 0; if (onWm) onWm(); } frames.delete(f); fresh.delete(f); pages.delete(f); if (bare.has(f)) { clearTimeout(bare.get(f)); bare.delete(f); } if (id && watched.get(id) === f) watched.delete(id); } // the window is gone
    }
  }
  // 5.1: the small windows of Nebulux OS itself (messages, the keyboard) are made by the browser as big as the screen and in front
  // of everything, and could only be made small afterwards. In the start-up test the computer went to sleep at that moment, and
  // the empty message window covered the screen when it woke up. So as soon as one exists it becomes a kind of window that can't
  // fill the screen and never gets the keyboard, and it goes behind everything, to its place (second: only that last part).
  const fresh = new Set(), pages = new Map(), spot = {}, A = {}; // new windows that didn't say yet what they are; id -> pop, osk or second; where each goes
  const ATOMS = ["_NET_WM_STATE", "_NET_WM_STATE_FULLSCREEN", "_NET_WM_STATE_BELOW", "_NET_WM_WINDOW_TYPE", "_NET_WM_WINDOW_TYPE_UTILITY", "_NET_MOVERESIZE_WINDOW", "_NET_CLIENT_LIST", "_NET_SUPPORTING_WM_CHECK", "_NET_REQUEST_FRAME_EXTENTS", "_NET_FRAME_EXTENTS", "_NET_ACTIVE_WINDOW", "_NET_CLIENT_LIST_STACKING", "_NET_WM_USER_TIME", ...require("./quick.js").NAMES, "WM_PROTOCOLS"];
  const prop = (id, p, type, L) => { const r = Buffer.alloc(24 + L.length * 4); r[0] = 18; r.writeUInt16LE(6 + L.length, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(p, 8); r.writeUInt32LE(type, 12); r[16] = 32; r.writeUInt32LE(L.length, 20); L.forEach((v, i) => r.writeUInt32LE(v, 24 + i * 4)); sock.write(r); };
  const tell = (id, type, L) => { const r = Buffer.alloc(44); r[0] = 25; r.writeUInt16LE(11, 2); r.writeUInt32LE(root, 4); r.writeUInt32LE(0x180000, 8); r[12] = 33; r[13] = 32; r.writeUInt32LE(id, 16); r.writeUInt32LE(type, 20); L.forEach((v, i) => r.writeInt32LE(v, 24 + i * 4)); sock.write(r); };
  const tame = (id) => { const n = pages.get(id); if (!n || !ready || !A.WM_PROTOCOLS) return;
    if (n !== "second") { prop(id, A._NET_WM_WINDOW_TYPE, 4, [A._NET_WM_WINDOW_TYPE_UTILITY]); set.noKeys(id); const r = Buffer.alloc(12); r[0] = 19; r.writeUInt16LE(3, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(A.WM_PROTOCOLS, 8); sock.write(r); }
    tell(id, A._NET_WM_STATE, [0, A._NET_WM_STATE_FULLSCREEN, 0, 1]); tell(id, A._NET_WM_STATE, [1, A._NET_WM_STATE_BELOW, 0, 1]); if (spot[n]) tell(id, A._NET_MOVERESIZE_WINDOW, [0xf01, ...spot[n]]); };
  const text = (id, p) => { const r = Buffer.alloc(24); r[0] = 20; r.writeUInt16LE(6, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(p, 8); r.writeUInt32LE(64, 20); return ask(r, (m) => m.subarray(32, 32 + m.readUInt32LE(16)).toString("utf8")); }, which = (t) => (/NebuluxShell/.test(t || "") && /(pop|osk|second)\.html/.exec(t) || [])[1];
  // Until it's small and in its place nothing of it is drawn, however long the window manager and the browser take for that (bare takes that
  // off again: when it's ready, and in any case after a while).
  // The browser also asks for all of it to be drawn, so the display says when that happens (hears). And a window says whose it is before it
  // says what it is: its number starts with the number of the program. So nothing of a new one of the desktop's browser is drawn until that's known.
  const bare = new Map(), hears = (id, on) => { const r = Buffer.alloc(12); r[0] = shapeOp; r[1] = 6; r.writeUInt16LE(3, 2); r.writeUInt32LE(id, 4); r[8] = on ? 1 : 0; sock.write(r); }, show = (id) => { const t = bare.get(id); if (!t) return; clearTimeout(t); bare.delete(id); if (ready && shapeOp) hears(id, false); set.shape(id, null); };
  let shellOf = 0; const owner = (id) => (id & ~mask) >>> 0, nothing = (id, ms) => { if (!ready || !shapeOp) return; if (bare.has(id)) clearTimeout(bare.get(id)); else hears(id, true); set.shape(id, []); const t = setTimeout(() => show(id), ms); if (t.unref) t.unref(); bare.set(id, t); };
  let actAt = 0; const list = (p) => { const r = Buffer.alloc(24); r[0] = 20; r.writeUInt16LE(6, 2); r.writeUInt32LE(root, 4); r.writeUInt32LE(p, 8); r.writeUInt32LE(1024, 20); return ask(r, (m) => { const n = m.readUInt32LE(16), l = []; for (let i = 0; i < n && 36 + i * 4 <= m.length; i++) l.push(m.readUInt32LE(32 + i * 4)); return l; }); };
  const known = async () => { const L = await list(A._NET_CLIENT_LIST);
    for (const id of L || []) { const t = await text(id, 67), n = pages.has(id) || frames.has(id) ? "" : which(t); if (/NebuluxShell/.test(t || "")) shellOf = owner(id); if (n && ready && !pages.has(id)) { pages.set(id, n); want(id, 0x20000); if (n !== "second") set.shape(id, null); } else if (onWants && ready && !n && !pages.has(id) && !frames.has(id)) { want(id, 0x400000); asks(id); } } };
  // 5.1.1: does a program want to be looked at (a message came, something is done, or it opened behind the one in use)? The window manager notes
  // that on the program's window, and takes it off when it's opened.
  const calls = new Set(), asks = async (id) => { if (!A._NET_WM_STATE_DEMANDS_ATTENTION) return; const p = await get(id, A._NET_WM_STATE, 32); if (p === false) return; const on = !!(p && p.n && p.n.includes(A._NET_WM_STATE_DEMANDS_ATTENTION)); if (on === calls.has(id)) return; if (on) calls.add(id); else calls.delete(id); onWants(); };
  const look = async (id) => { const t = await text(id, 67); if (!t || !fresh.delete(id)) return;
    const p = which(t); if (/NebuluxShell/.test(t)) shellOf = owner(id); if (!p) { show(id); if (!frames.has(id)) want(id, onWants ? 0x400000 : 0); if (onWants) asks(id); return; }
    pages.set(id, p); want(id, 0x20000); if (p === "second") show(id); else nothing(id, 25000); tame(id); const f = await frameOf(id); if (f && f !== id) tame(id); else if (f && A._NET_WM_STATE_BELOW) prop(id, A._NET_WM_STATE, 4, [A._NET_WM_STATE_BELOW]); }; // (again when the window manager was quicker)
  // (late: what it is when no answer came in time. When this program itself had to wait for the processor, the answer may be there
  // already and only has to be read: that comes first)
  const ask = (r, f, late = null, ms = 800) => new Promise((ok) => { if (!ready) return ok(late); const t = setTimeout(() => setImmediate(() => ok(late)), ms); waiting.push((m) => { clearTimeout(t); ok(m && f(m)); }); sock.write(r); });
  // 5.1: the window manager says who it is on a window of its own; when it's gone, that's gone too. And only one program can have
  // a shortcut: when this one gets the Nebulux key, the window manager doesn't have its shortcuts. (It's given back right away.)
  const first = (id, p, late, ms) => { const r = Buffer.alloc(24); r[0] = 20; r.writeUInt16LE(6, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(p, 8); r.writeUInt32LE(1, 20); return ask(r, (m) => (m.readUInt32LE(16) ? m.readUInt32LE(32) : 0), late, ms); }, ping = (ms) => { const r = Buffer.alloc(4); r[0] = 43; r.writeUInt16LE(1, 2); return ask(r, () => true, null, ms); };
  let keyMin = 8, keyMax = 255, metaKey = 0, denied = false, wmWin = 0, asker = 0; const META = 0xffeb;
  const keyOf = (sym) => { const n = keyMax - keyMin + 1, r = Buffer.alloc(8); r[0] = 101; r.writeUInt16LE(2, 2); r[4] = keyMin; r[5] = n; return ask(r, (m) => { const per = m[1]; for (let c = 0; c < per; c++) for (let i = 0; i < n; i++) { const o = 32 + (i * per + c) * 4; if (o + 4 <= m.length && m.readUInt32LE(o) === sym) return keyMin + i; } return 0; }); };
  const req = (op, win) => { const r = Buffer.alloc(8); r[0] = op; r.writeUInt16LE(2, 2); r.writeUInt32LE(win, 4); return r; };
  const frameOf = async (id) => { let f = id; for (let i = 0; i < 5; i++) { const up = await ask(req(15, f), (m) => m.readUInt32LE(12)); if (!up) return 0; if (up === root) return f; f = up; } return 0; };
  // for quick.js: a property's numbers or bytes (null: there's none, or the window is gone; false: no answer in time), and what can be
  // done with a window
  const get = (id, p, longs) => { const r = Buffer.alloc(24); r[0] = 20; r.writeUInt16LE(6, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(p, 8); r.writeUInt32LE(longs, 20);
    return ask(r, (m) => { const n = m.readUInt32LE(16), t = m.readUInt32LE(8), b = Buffer.from(m.subarray(32, 32 + n * (m[1] / 8))); if (!n) return null; if (m[1] !== 32) return { t, b }; const L = []; for (let i = 0; i < n; i++) L.push(b.readUInt32LE(i * 4)); return { t, n: L }; }, false, SLOW); };
  const SLOW = 2500, conf = (id, mask, L) => { const r = Buffer.alloc(12 + L.length * 4); r[0] = 12; r.writeUInt16LE(3 + L.length, 2); r.writeUInt32LE(id, 4); r.writeUInt16LE(mask, 8); L.forEach((v, i) => r.writeInt32LE(v, 12 + i * 4)); sock.write(r); };
  const raw = { A, root: () => root, get, tell, kids: (id) => ask(req(15, id), (m) => { const n = m.readUInt16LE(16), L = []; for (let i = 0; i < n; i++) L.push(m.readUInt32LE(32 + i * 4)); return L; }, false, SLOW),
    seen: (id) => ask(req(3, id), (m) => (m[26] === 2 ? 1 : 0), false, SLOW), size: (id) => ask(req(14, id), (m) => [m.readUInt16LE(16), m.readUInt16LE(18), m.readUInt16LE(20)], false, SLOW),
    at: (id) => { const r = Buffer.alloc(16); r[0] = 40; r.writeUInt16LE(4, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(root, 8); return ask(r, (m) => [m.readInt16LE(12), m.readInt16LE(14)], false, SLOW); },
    raise: (id) => conf(id, 64, [0]), move: (id, x, y) => conf(id, 3, [x, y]), map: (id) => sock.write(req(8, id)), focus: (id) => { const r = Buffer.alloc(12); r[0] = 42; r[1] = 2; r.writeUInt16LE(3, 2); r.writeUInt32LE(id, 4); sock.write(r); }, drop: (id, p) => { const r = Buffer.alloc(12); r[0] = 19; r.writeUInt16LE(3, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(p, 8); sock.write(r); } };
  // the display says when something new is on the clipboard, so it isn't read every two seconds (clipN: how often that was)
  const extra = (name) => { const n = pad(Buffer.from(name)), h = Buffer.alloc(8); h[0] = 98; h.writeUInt16LE(2 + n.length / 4, 2); h.writeUInt16LE(name.length, 4); return ask(Buffer.concat([h, n]), (m) => (m[8] ? [m[9], m[10]] : null)); };
  let clipEv = 0, clipN = 0; const clipWatch = async () => { const e = await extra("XFIXES"); if (!e || !ready || !A.CLIPBOARD) return;
    const q = Buffer.alloc(12); q[0] = e[0]; q.writeUInt16LE(3, 2); q.writeUInt32LE(5, 4); if (!(await ask(q, () => true)) || !ready) return; const s = Buffer.alloc(16); s[0] = e[0]; s[1] = 2; s.writeUInt16LE(4, 2); s.writeUInt32LE(root, 4); s.writeUInt32LE(A.CLIPBOARD, 8); s.writeUInt32LE(7, 12); sock.write(s); clipN++; clipEv = e[1]; };
  // which part of the whole picture each screen shows: what "xrandr --current" says, without starting it
  let rrOp = 0, rrOK = 0; const rrWatch = async () => { const e = await extra("RANDR"); if (!e || !ready) return; rrOp = e[0]; const q = Buffer.alloc(12); q[0] = rrOp; q.writeUInt16LE(3, 2); q.writeUInt32LE(1, 4); q.writeUInt32LE(5, 8); const v = await ask(q, (m) => m.readUInt32LE(8) * 100 + m.readUInt32LE(12)); rrOK = ready && v >= 105 ? 1 : 0; };
  const monitors = async () => { if (!ready || !rrOK) return null; const r = Buffer.alloc(12); r[0] = rrOp; r[1] = 42; r.writeUInt16LE(3, 2); r.writeUInt32LE(root, 4); r[8] = 1;
    return ask(r, (m) => { const L = []; let i = 32; for (let k = m.readUInt32LE(12); k > 0; k--) { L.push({ x: m.readInt16LE(i + 8), y: m.readInt16LE(i + 10), w: m.readUInt16LE(i + 12), h: m.readUInt16LE(i + 14), primary: !!m[i + 4] }); i += 24 + m.readUInt16LE(i + 6) * 4; } return L; }, null, SLOW); };
  open();
  const where = async (f) => { const [a, g] = await Promise.all([ask(req(3, f), (m) => m[26] === 2 && m.readUInt16LE(12) === 1), ask(req(14, f), (m) => { const b = m.readUInt16LE(20); return { x: m.readInt16LE(12), y: m.readInt16LE(14), w: m.readUInt16LE(16) + 2 * b, h: m.readUInt16LE(18) + 2 * b }; })]); return g && a !== null ? Object.assign(g, { seen: a }) : null; };
  const set = { ok: () => ready,
    // the window manager's own window (0: there's none, null: this can't be known here, or there was no answer in time: on a very busy
    // computer that was taken for "there's none", and one that worked was started again); does it have the Nebulux key?
    wm: async () => { const a = A._NET_SUPPORTING_WM_CHECK; if (!ready || !a) return null; const w = await first(root, a, false, SLOW); if (w === false) return null;
      if (w) { const c = await first(w, a, false, SLOW); if (c === false) return null; if (c === w) { if (w !== wmWin && ready) { wmWin = w; want(w, 0x20000); } return w; } } return (await ping(SLOW)) ? 0 : null; },
    // is this window in view? (2: yes, 1: what it's in isn't, 0: it's put away, null: it's gone, false: no answer in time)
    state: async (id) => (ready ? ask(req(3, id), (m) => m[26], false, SLOW) : false),
    metaTaken: async () => { if (!ready) return null; const k = metaKey || (metaKey = (await keyOf(META)) || 0); if (!k || !ready) return null; denied = false; const g = Buffer.alloc(16), u = Buffer.alloc(12); g[0] = 33; g.writeUInt16LE(4, 2); g.writeUInt32LE(root, 4); g[10] = k; g[11] = 1; g[12] = 1; u[0] = 34; u[1] = k; u.writeUInt16LE(3, 2); u.writeUInt32LE(root, 4); sock.write(Buffer.concat([g, u])); return (await ping()) ? denied : null; },
    // does it still do anything? Asked how big a title bar is, it writes that on the window that asks (a window of this link that
    // nobody sees). One that hangs doesn't: no shortcut works then, and no window comes in front. (null: this can't be known here)
    answers: async (ms) => { const q = A._NET_REQUEST_FRAME_EXTENTS, p = A._NET_FRAME_EXTENTS; if (!ready || !q || !p) return null;
      if (!asker) { asker = base + 8192; const c = Buffer.alloc(36); c[0] = 1; c.writeUInt16LE(9, 2); c.writeUInt32LE(asker, 4); c.writeUInt32LE(root, 8); c.writeInt16LE(-20, 12); c.writeInt16LE(-20, 14); c.writeUInt16LE(1, 16); c.writeUInt16LE(1, 18); c.writeUInt16LE(2, 22); c.writeUInt32LE(0x200, 28); c.writeUInt32LE(1, 32); sock.write(c); }
      const w = asker, d = Buffer.alloc(12), g = Buffer.alloc(24); d[0] = 19; d.writeUInt16LE(3, 2); d.writeUInt32LE(w, 4); d.writeUInt32LE(p, 8); sock.write(d); tell(w, q, [0, 0, 0, 0, 0]); g[0] = 20; g.writeUInt16LE(6, 2); g.writeUInt32LE(w, 4); g.writeUInt32LE(p, 8); g.writeUInt32LE(4, 20);
      for (const end = mono() + ms; ; ) { await new Promise((ok) => setTimeout(ok, 60)); const late = mono() > end, n = await ask(g, (m) => m.readUInt32LE(16)); if (n) return true; if (!ready || n === null) return null; if (late) return false; } },
    // who has the keyboard and since when, the windows from the back to the front, and when you last clicked or typed in this one
    // (both times are the display's own, so they can be compared; null: this can't be known here)
    stand: async (id) => { if (!ready || !A._NET_WM_USER_TIME) return null; const [act, order, used] = await Promise.all([first(root, A._NET_ACTIVE_WINDOW), list(A._NET_CLIENT_LIST_STACKING), id ? first(id, A._NET_WM_USER_TIME) : 0]); return act === null || !order ? null : { act, order, used: used || 0, since: actAt }; },
    canShape: () => ready && !!shapeOp, frameOf, where, screen: () => where(root), monitors, atom: (n) => A[n] || 0, raw: () => (ready && A.WM_PROTOCOLS ? raw : null), clip: () => (ready && clipEv ? clipN : null),
    // one of those windows, as soon as it exists (0: not there yet; null: this can't be known here); where the next one goes
    page: (name) => { if (!hide || !ready || !A.WM_PROTOCOLS) return null; for (const [id, n] of pages) if (n === name) return id; return 0; }, isPage: (id) => pages.has(id), title: (id) => text(id, 39), bare: (id) => show(id), goes: (name, r) => { spot[name] = r.map(Math.round); },
    // still as big as the screen it's on
    big: async (id, on) => { const f = ready && (await frameOf(id)), w = f && (await where(f)); return !!w && w.w >= on.w * 0.9 && w.h >= on.h * 0.9; },
    // what a window shows in this box, 4 bytes a dot (blue, green, red, nothing); null when it can't be read
    image: (f, x, y, w, h) => { const r = Buffer.alloc(20); r[0] = 73; r[1] = 2; r.writeUInt16LE(5, 2); r.writeUInt32LE(f, 4); r.writeInt16LE(x, 8); r.writeInt16LE(y, 10); r.writeUInt16LE(w, 12); r.writeUInt16LE(h, 14); r.writeUInt32LE(0xffffffff, 16); return ask(r, (m) => ((m[1] === 24 || m[1] === 32) && m.length >= 32 + w * h * 4 ? Buffer.from(m.subarray(32, 32 + w * h * 4)) : null)); },
    // the windows right under the screen itself, the one at the back first
    tree: () => ask(req(15, root), (m) => { const n = m.readUInt16LE(16), L = []; for (let i = 0; i < n; i++) L.push(m.readUInt32LE(32 + i * 4)); return L; }),
    // where one of those is, and whether it can be seen (null: it's gone)
    // this window never gets the keyboard, also not by a click
    noKeys: (id) => { if (!ready) return; const r = Buffer.alloc(60); r[0] = 18; r.writeUInt16LE(15, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(35, 8); r.writeUInt32LE(35, 12); r[16] = 32; r.writeUInt32LE(9, 20); r.writeUInt32LE(1, 24); sock.write(r); },
    // right above this window, also when it fills the screen (nothing else is drawn over a game or a video then): it says it belongs to
    // it. 0: it doesn't any more
    belongs: (id, to) => { if (!ready) return; if (to) return prop(id, 68, 33, [to]); const r = Buffer.alloc(12); r[0] = 19; r.writeUInt16LE(3, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(68, 8); sock.write(r); },
    // clicks go through this window to what's behind it, or not any more
    through: (id, on) => { if (!ready || !shapeOp) return; const r = Buffer.alloc(on ? 16 : 20); r[0] = shapeOp; r[1] = on ? 1 : 2; r.writeUInt16LE(r.length / 4, 2); r[5] = 2; r.writeUInt32LE(id, 8); sock.write(r); },
    // does it fill the screen? (null: this can't be known here)
    fills: (id) => { if (!ready || !A._NET_WM_STATE_FULLSCREEN) return null; const r = Buffer.alloc(24); r[0] = 20; r.writeUInt16LE(6, 2); r.writeUInt32LE(id, 4); r.writeUInt32LE(A._NET_WM_STATE, 8); r.writeUInt32LE(4, 12); r.writeUInt32LE(32, 20); return ask(r, (m) => { const n = m.readUInt32LE(16); for (let i = 0; i < n && 36 + i * 4 <= m.length; i++) if (m.readUInt32LE(32 + i * 4) === A._NET_WM_STATE_FULLSCREEN) return true; return false; }); },
    // new pictures a second in this window, since it was asked for the last time (null: not known yet, or it can't be known here)
    draws: (id) => { if (!ready || !dmgOp || !id) { drawnEnd(); return null; } const now = performance.now(); if (!drawn || drawn.win !== id) { drawnEnd(); drawn = { win: id, id: base + 1 + (dmgN = (dmgN + 1) % 4096), n: 0, from: now, last: null }; dmg(1, drawn.id, id, 3); }
      const d = drawn; clearTimeout(d.off); d.off = setTimeout(() => { if (drawn === d) drawnEnd(); }, 5000); if (d.off.unref) d.off.unref(); if (now - d.from >= 500) { d.last = Math.round((d.n * 1000) / (now - d.from)); d.n = 0; d.from = now; } return d.last; },
    // it's drawn again after it was put away together with the window it belonged to
    show: (id) => { if (ready) sock.write(req(8, id)); },
    // under every other window of its layer (the window manager does it; Debian's xdotool has no command for this)
    lower: (id) => { if (!ready) return; const r = Buffer.alloc(16); r[0] = 12; r.writeUInt16LE(4, 2); r.writeUInt32LE(id, 4); r.writeUInt16LE(64, 8); r.writeUInt32LE(1, 12); sock.write(r); },
    // only these parts of the window are drawn and can be clicked (null: all of it again)
    shape: (id, rects) => { if (!ready || !shapeOp) return false; let r; if (!rects) { r = Buffer.alloc(20); r[1] = 2; r.writeUInt32LE(id, 8); } else { r = Buffer.alloc(16 + rects.length * 8); r[1] = 1; r.writeUInt32LE(id, 8); rects.forEach((q, i) => { const o = 16 + i * 8, c = (v) => Math.max(-32000, Math.min(32000, Math.round(v))); r.writeInt16LE(c(q[0]), o); r.writeInt16LE(c(q[1]), o + 2); r.writeUInt16LE(Math.max(0, c(q[2])), o + 4); r.writeUInt16LE(Math.max(0, c(q[3])), o + 6); }); } r[0] = shapeOp; r.writeUInt16LE(r.length / 4, 2); sock.write(r); return true; },
    // where the pointer is, the left button, Alt and the Nebulux key (null when the link isn't there)
    pointer: () => { const r = Buffer.alloc(8); r[0] = 38; r.writeUInt16LE(2, 2); r.writeUInt32LE(root, 4); return ask(r, (m) => { const k = m.readUInt16LE(24); return { x: m.readInt16LE(16), y: m.readInt16LE(18), down: !!(k & 0x100), alt: !!(k & 8), neb: !!(k & 0x40) }; }); },
    // the pointer moves this far, or one of its buttons goes down or up (4 to 7: the wheel); false when that isn't there
    nudge: (x, y) => { if (!ready || !testOp) return false; const r = Buffer.alloc(36); r[0] = testOp; r[1] = 2; r.writeUInt16LE(9, 2); r[4] = 6; r[5] = 1; r.writeInt16LE(x, 24); r.writeInt16LE(y, 26); sock.write(r); return true; },
    button: (n, down) => { if (!ready || !testOp) return false; const r = Buffer.alloc(36); r[0] = testOp; r[1] = 2; r.writeUInt16LE(9, 2); r[4] = down ? 4 : 5; r[5] = n; sock.write(r); return true; },
    // how many keys are held down right now
    held: () => { const r = Buffer.alloc(4); r[0] = 44; r.writeUInt16LE(1, 2); return ask(r, (m) => { let n = 0; for (let i = 8; i < 40; i++) for (let b = m[i]; b; b &= b - 1) n++; return n; }); },
    // tell when this window is moved: the window manager moves the frame it put around it, so that's the one to look at
    watch: async (id) => { if (!ready || watched.has(id)) return; watched.set(id, 0); let f = id; for (let i = 0; i < 5; i++) { const r = Buffer.alloc(8); r[0] = 15; r.writeUInt16LE(2, 2); r.writeUInt32LE(f, 4); const up = await ask(r, (m) => m.readUInt32LE(12)); if (!up || !ready) { watched.delete(id); return; } if (up === root) break; f = up; } watched.set(id, f); frames.set(f, id); want(f, 0x20000); } };
  return set;
};
module.exports.cookieOf = cookieOf;
