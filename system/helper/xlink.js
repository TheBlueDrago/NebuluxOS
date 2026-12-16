// Nebulux OS system helper: a small, direct link to the display server (X11), with no program to start each time.
// It only does three things: say where the pointer is and whether a mouse button or Alt is held, tell when the list of
// windows changes (so the taskbar answers at once), and tell when a window is moved.
"use strict";
const fs = require("fs"), net = require("net"), path = require("path"), os = require("os");
// the display's key, from ~/.Xauthority (big-endian: family, address, display number, name, data)
const cookieOf = (b, num) => { let i = 0, any = null; const take = () => { const n = b.readUInt16BE(i); const v = b.subarray(i + 2, i + 2 + n); i += 2 + n; return v; };
  try { while (i < b.length) { i += 2; take(); const d = take().toString(), name = take().toString(), data = take(); if (name === "MIT-MAGIC-COOKIE-1") { if (d === num) return data; any = any || data; } } } catch (e) { /* cut short */ } return any; };
module.exports = function xlink({ onWindows, onMove }) {
  const num = (/:(\d+)/.exec(process.env.DISPLAY || "") || [])[1]; let sock = null, root = 0, buf = Buffer.alloc(0), ready = false, waiting = [], tries = 0;
  const watched = new Map(), frames = new Map(), pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
  const fail = () => { ready = false; for (const w of waiting.splice(0)) w(null); watched.clear(); frames.clear(); if (sock) { sock.destroy(); sock = null; } if (tries++ < 20) setTimeout(open, 5000).unref(); };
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
      const v = buf.readUInt16LE(24), formats = buf[29]; root = buf.readUInt32LE(40 + v + ((4 - (v % 4)) % 4) + formats * 8); buf = buf.subarray(n); ready = true; tries = 0; want(root, 0x400000);
    }
    while (buf.length >= 32) {
      const k = buf[0] & 127, n = k === 1 ? 32 + buf.readUInt32LE(4) * 4 : 32; if (buf.length < n) return; const m = buf.subarray(0, n); buf = buf.subarray(n);
      if (k === 1) { const w = waiting.shift(); if (w) w(m); }
      else if (k === 0) { if (m[10] === 15) { const w = waiting.shift(); if (w) w(null); } } // (a window that's already gone)
      else if (k === 28 && m.readUInt32LE(4) === root) onWindows && onWindows();
      else if (k === 22) { const id = frames.get(m.readUInt32LE(8)); if (id && onMove) onMove(id, m.readUInt16LE(20), m.readUInt16LE(22)); }
      else if (k === 17) { const f = m.readUInt32LE(8), id = frames.get(f); frames.delete(f); if (id && watched.get(id) === f) watched.delete(id); } // the window is gone
    }
  }
  const ask = (r, f) => new Promise((ok) => { if (!ready) return ok(null); const t = setTimeout(() => ok(null), 800); waiting.push((m) => { clearTimeout(t); ok(m && f(m)); }); sock.write(r); });
  open();
  return { ok: () => ready,
    // where the pointer is, the left button, Alt and the Nebulux key (null when the link isn't there)
    pointer: () => { const r = Buffer.alloc(8); r[0] = 38; r.writeUInt16LE(2, 2); r.writeUInt32LE(root, 4); return ask(r, (m) => { const k = m.readUInt16LE(24); return { x: m.readInt16LE(16), y: m.readInt16LE(18), down: !!(k & 0x100), alt: !!(k & 8), neb: !!(k & 0x40) }; }); },
    // how many keys are held down right now
    held: () => { const r = Buffer.alloc(4); r[0] = 44; r.writeUInt16LE(1, 2); return ask(r, (m) => { let n = 0; for (let i = 8; i < 40; i++) for (let b = m[i]; b; b &= b - 1) n++; return n; }); },
    // tell when this window is moved: the window manager moves the frame it put around it, so that's the one to look at
    watch: async (id) => { if (!ready || watched.has(id)) return; watched.set(id, 0); let f = id; for (let i = 0; i < 5; i++) { const r = Buffer.alloc(8); r[0] = 15; r.writeUInt16LE(2, 2); r.writeUInt32LE(f, 4); const up = await ask(r, (m) => m.readUInt32LE(12)); if (!up || !ready) { watched.delete(id); return; } if (up === root) break; f = up; } watched.set(id, f); frames.set(f, id); want(f, 0x20000); } };
};
module.exports.cookieOf = cookieOf;
