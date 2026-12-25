// Nebulux OS system helper: small pictures of the windows of real apps, for the taskbar, Alt + Tab and Task View (4.9.1).
// A picture is taken over the direct link to the display server when a window is in front with nothing over it: a moment
// after it comes to the front, every 20 seconds while it stays there, and when the desktop asks. So a window that's
// covered or minimized still has its last picture. They stay in memory and are never written to the drive.
"use strict";
const mono = require("./mono.js");
const zlib = require("zlib");
const T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4), e = Buffer.alloc(4), b = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([l, b, e]); };
// RGB rows (w * h * 3) as a PNG file; each row is saved as the difference from the one above it, which packs better
function png(w, h, rgb) {
  const n = w * 3, raw = Buffer.alloc((n + 1) * h); for (let y = 0; y < h; y++) { const o = y * (n + 1); raw[o] = y ? 2 : 0; for (let x = 0; x < n; x++) raw[o + 1 + x] = y ? (rgb[y * n + x] - rgb[(y - 1) * n + x]) & 255 : rgb[x]; }
  const i = Buffer.alloc(13); i.writeUInt32BE(w, 0); i.writeUInt32BE(h, 4); i[8] = 8; i[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", i), chunk("IDAT", zlib.deflateSync(raw, { level: 3 })), chunk("IEND", Buffer.alloc(0))]);
}
// makes a big picture small while it comes in, a few rows at a time (every dot is the average of the dots it stands for)
function shrinker(W, H, maxW, maxH) {
  const k = Math.min(1, maxW / W, maxH / H), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), sum = new Uint32Array(w * h * 3), cnt = new Uint32Array(w * h), col = new Uint32Array(W); for (let x = 0; x < W; x++) col[x] = Math.min(w - 1, Math.floor((x * w) / W));
  return { w, h, rows(y0, n, b) { for (let y = 0; y < n; y++) { const r = Math.min(h - 1, Math.floor(((y0 + y) * h) / H)) * w; let i = y * W * 4; for (let x = 0; x < W; x++, i += 4) { const c = r + col[x], o = c * 3; sum[o] += b[i + 2]; sum[o + 1] += b[i + 1]; sum[o + 2] += b[i]; cnt[c]++; } } },
    end() { const out = Buffer.alloc(w * h * 3); for (let c = 0; c < w * h; c++) { const n = cnt[c] || 1; out[c * 3] = sum[c * 3] / n; out[c * 3 + 1] = sum[c * 3 + 1] / n; out[c * 3 + 2] = sum[c * 3 + 2] / n; } return out; } };
}
// o: link, frameOf(id), active() the window in front, over(frame) the boxes of everything above it, size() the whole screen
module.exports = function shots({ link, over, size }) {
  const have = new Map(); let busy = false, last = 0;
  async function take(id) {
    if (busy || !link || !link.ok()) return false; busy = true;
    try {
      const f = await link.frameOf(id); if (!f) return false; const g = await link.where(f); if (!g || !g.seen) return false; const S = await size();
      const x = Math.max(0, -g.x), y = Math.max(0, -g.y), w = Math.min(g.w, S.w - g.x) - x, h = Math.min(g.h, S.h - g.y) - y; if (w < 40 || h < 30) return false;
      for (const b of await over(f)) if (b.x < g.x + g.w && b.x + b.w > g.x && b.y < g.y + g.h && b.y + b.h > g.y) return false;
      const s = shrinker(w, h, 480, 300), N = 24; for (let q = 0; q < h; q += N) { const n = Math.min(N, h - q), d = await link.image(f, x, y + q, w, n); if (!d) return false; s.rows(q, n, d); if (q % 240 === 216) await new Promise((r) => setImmediate(r)); }
      const rgb = s.end(); let lit = 0; for (let i = 0; i < rgb.length; i += 97) lit |= rgb[i]; if (!lit) return false; // all black: the app hasn't drawn yet
      have.delete(id); have.set(id, { w: s.w, h: s.h, at: Date.now(), png: png(s.w, s.h, rgb) }); while (have.size > 24) have.delete(have.keys().next().value); last = mono(); return true;
    } catch (e) { return false; } finally { busy = false; }
  }
  return { take, age: () => mono() - last, get: (id) => have.get(id), keep: (ids) => { for (const k of have.keys()) if (!ids.has(k)) have.delete(k); }, clear: () => have.clear() };
};
module.exports.png = png; module.exports.shrinker = shrinker;
