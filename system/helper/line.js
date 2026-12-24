// Nebulux OS system helper: the OS page's own line (5.1). News from the system comes in over it (shortcuts, messages, "the
// computer is about to turn off"), and what the page asks goes out over it. Before, every question was a connection of its
// own, and a browser only opens six of those to one address: when six waited for something slow (a USB drive that's failing,
// a busy display), everything after them waited too, saving and locking the screen included. Here every question has a number,
// and a slow answer holds up nothing else. Pictures, music and files that are copied in still have connections of their own.
//   from the page: "number method path text"    to the page: "number code text", or "e text" (news)
"use strict";
const crypto = require("crypto"), MOST = 64 * 1048576;
// a browser mixes what it sends with four bytes (that's one of the rules for web sockets)
const plain = (p, key) => { const o = Buffer.allocUnsafeSlow(p.length), n = p.length >> 2, w = new Uint32Array(o.buffer, 0, n), k = key.readUInt32LE(0); p.copy(o); for (let i = 0; i < n; i++) w[i] ^= k; for (let i = n * 4; i < p.length; i++) o[i] ^= key[i & 3]; return o; };
const head = (op, n) => { if (n < 126) return Buffer.from([128 | op, n]); if (n < 65536) return Buffer.from([128 | op, 126, n >> 8, n & 255]); const h = Buffer.alloc(10); h[0] = 128 | op; h[1] = 127; h.writeUIntBE(n, 4, 6); return h; };

// token: the key of this start; hosts: this computer's own addresses; ask: answers one question, [code, text]; join, leave: a page is there, or gone
module.exports = ({ token, hosts, ask, join, leave }) => (req, sock, first) => {
  const host = String(req.headers.host || ""), key = req.headers["sec-websocket-key"]; let url = null; try { url = new URL(req.url, "http://nebulux"); } catch (e) { return sock.destroy(); }
  if (url.pathname !== "/api/line" || url.searchParams.get("k") !== token || !key || !hosts.includes(host) || req.headers.origin !== "http://" + host) return sock.destroy(); // (only the OS page has the key, and no other page may use it)
  let open = true, L = [], have = 0, need = 2, parts = [], size = 0;
  const send = (op, text) => { if (!open) return; const b = Buffer.from(text); sock.cork(); sock.write(head(op, b.length)); sock.write(b); sock.uncork(); }, news = (text) => send(1, "e " + text);
  const end = () => { if (!open) return; open = false; L = parts = []; leave(news); sock.destroy(); };
  sock.on("error", end); sock.on("end", end); sock.on("close", end);
  sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64") + "\r\n\r\n"); sock.setNoDelay(true); sock.setTimeout(0);
  const question = async (t) => {
    const a = t.indexOf(" "), b = t.indexOf(" ", a + 1), c = t.indexOf(" ", b + 1), [code, text] = await ask(t.slice(a + 1, b), c < 0 ? t.slice(b + 1) : t.slice(b + 1, c), c < 0 ? "" : t.slice(c + 1)); send(1, t.slice(0, a) + " " + code + " " + (text || ""));
  };
  sock.on("data", (d) => {
    L.push(d); have += d.length; if (have < need) return; let b = L.length > 1 ? Buffer.concat(L, have) : d; // (a long text comes in many pieces: they're put together once)
    for (;;) {
      if (b.length < 2) { need = 2; break; } const op = b[0] & 15, last = b[0] & 128; let n = b[1] & 127, i = 2; if (!(b[1] & 128)) return end();
      if (n === 126) { if (b.length < 4) { need = 4; break; } n = b.readUInt16BE(2); i = 4; } else if (n === 127) { if (b.length < 10) { need = 10; break; } n = b.readUInt32BE(2) * 4294967296 + b.readUInt32BE(6); i = 10; }
      if (size + n > MOST) return end(); if (b.length < i + 4 + n) { need = i + 4 + n; break; }
      const p = plain(b.subarray(i + 4, i + 4 + n), b.subarray(i, i + 4)); b = b.subarray(i + 4 + n);
      if (op === 8) return end(); if (op === 9) { send(10, p); continue; } if (op > 2) continue;
      parts.push(p); size += n; if (!last) continue; const text = Buffer.concat(parts, size).toString("utf8"); parts = []; size = 0; question(text);
    }
    L = b.length ? [b] : []; have = b.length;
  });
  join(news); if (first && first.length) sock.unshift(first);
};
