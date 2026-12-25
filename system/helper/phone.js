// Nebulux OS system helper: a phone as this computer's touchpad, keyboard and slide clicker (5.1). It's part of Phone Share
// (share.js): the same small web page on the home network, only while the app is open.
//  - The code the phone scans also holds a secret behind the # of the address. A browser never sends that part over the
//    network, so someone listening on the Wi-Fi can't read what is typed: every message is encrypted and signed with it.
//  - A new phone has to be let in on the computer first: both show the same two numbers.
//  - Nothing gets through while the computer is locked.
"use strict";
const mono = require("./mono.js");
const crypto = require("crypto"), pageOf = require("./phonepage.js");
const mac = (k, ...p) => { const h = crypto.createHmac("sha256", k); for (const x of p) h.update(x); return h.digest(); }, n4 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
// one message: its number, the text mixed with a stream only the two ends know, and a signature
const mix = (k, c, t) => { const o = Buffer.alloc(t.length); for (let i = 0; i < t.length; i += 32) { const s = mac(k, n4(c), n4(i / 32)); for (let j = 0; j < 32 && i + j < t.length; j++) o[i + j] = t[i + j] ^ s[j]; } return o; };
const seal = (K, c, text) => { const x = mix(K.e, c, Buffer.from(text, "utf8")); return c.toString(36) + "." + x.toString("base64") + "." + mac(K.m, n4(c), x).subarray(0, 16).toString("base64"); };
const open = (K, line, last) => { const [a, b, d] = String(line).split("."), c = parseInt(a, 36); if (!(c > last) || !d) return null; const x = Buffer.from(b, "base64"), s = mac(K.m, n4(c), x).subarray(0, 16), g = Buffer.from(d, "base64"); if (g.length !== 16 || !crypto.timingSafeEqual(s, g)) return null; return { c, text: mix(K.e, c, x).toString("utf8") }; };
const keys = (secret, nonce, way) => ({ e: mac(secret, way + "e" + nonce), m: mac(secret, way + "m" + nonce) });
// the keys the phone may press (its name there: what the computer calls it)
const KEYS = { enter: "Return", esc: "Escape", tab: "Tab", back: "BackSpace", up: "Up", down: "Down", left: "Left", right: "Right", space: "space", undo: "ctrl+z", copy: "ctrl+c", paste: "ctrl+v", all: "ctrl+a", show: "F5", black: "b", laser: "ctrl+l" };
// and what goes to Nebulux OS itself (the names nebulux-key uses)
const DO = { start: "start", desk: "desk", windows: "tview", play: "media-play", next: "media-next", prev: "media-prev", volup: "vol-up", voldown: "vol-down", mute: "mute" };

module.exports = function phone({ act, event }) {
  let secret = null, on = new Set(), ok = new Set(), ask = null, slide = null;
  const say = (c, o) => { try { const b = Buffer.from(JSON.stringify(o)); c.sock.write(Buffer.concat([b.length < 126 ? Buffer.from([129, b.length]) : Buffer.from([129, 126, b.length >> 8, b.length & 255]), b])); } catch (e) { /* it's gone */ } };
  const quiet = (c, o) => say(c, { t: "x", x: seal(c.out, ++c.sent, JSON.stringify(o)) }), tell = () => event({ phone: 1 }), ends = new WeakSet();
  const end = (c) => { if (ends.has(c)) return; ends.add(c); on.delete(c); for (const b of c.held) act.button(b, false); c.held.clear(); if (ask && ask.c === c) ask = null; try { c.sock.destroy(); } catch (e) { /* closed */ } tell(); };
  const num = (v, m) => Math.max(-m, Math.min(m, Math.round(+v) || 0));
  function letIn(c) { c.ok = true; ok.add(c.id); say(c, { t: "ok" }); if (slide) quiet(c, { slide }); tell(); }
  function got(c, m) {
    if (!c.name) { // the first message says who it is; a phone that was let in before (since the app opened) comes right back
      if (typeof m.id !== "string" || !/^[a-z0-9]{12,40}$/.test(m.id)) return end(c); c.id = m.id; c.name = String(m.name || "").replace(/[^\w .-]/g, "").slice(0, 24) || "phone"; if (ok.has(c.id)) return letIn(c);
      if (ask) { say(ask.c, { t: "no" }); end(ask.c); } ask = { c, name: c.name, code: String(crypto.randomInt(10, 100)) }; say(c, { t: "ask", code: ask.code }); return tell();
    }
    if (!c.ok) return; const now = mono(); if (now - c.at > 1000) { c.at = now; c.n = 0; } if (++c.n > 400) return end(c); // (far more than fingers can do)
    if (act.locked()) { if (now - (c.saidLock || 0) > 2000) { c.saidLock = now; say(c, { t: "locked" }); } return; }
    if (Array.isArray(m.m)) act.move(num(m.m[0], 600), num(m.m[1], 600));
    if (Array.isArray(m.s)) act.scroll(num(m.s[0], 12), num(m.s[1], 12));
    if (Array.isArray(m.b) && [1, 2, 3].includes(m.b[0])) { if (m.b[1]) c.held.add(m.b[0]); else c.held.delete(m.b[0]); act.button(m.b[0], !!m.b[1]); }
    if (m.c && [1, 2, 3].includes(m.c)) { act.button(m.c, true); act.button(m.c, false); }
    if (m.d) act.keys(Array(Math.max(1, Math.min(200, Math.round(+m.d) || 1))).fill("BackSpace")); // (letters the phone took back or corrected)
    if (typeof m.w === "string" && m.w) act.type(m.w.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").slice(0, 2000));
    if (m.k && Object.hasOwn(KEYS, m.k)) act.keys([KEYS[m.k]]);
    if (m.a && Object.hasOwn(DO, m.a)) event({ key: DO[m.a] });
  }
  // the phone's page talks over a web socket (only what's needed of it: short texts, ping, close)
  function upgrade(req, sock) {
    const k = req.headers["sec-websocket-key"], from = String(req.headers.origin || ""); if (!secret || !k || (from && from !== "http://" + req.headers.host) || on.size >= 4) return sock.destroy();
    sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + crypto.createHash("sha1").update(k + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64") + "\r\n\r\n"); sock.setNoDelay(true); sock.setTimeout(0);
    const nonce = crypto.randomBytes(16).toString("hex"), c = { sock, in: keys(secret, nonce, "p"), out: keys(secret, nonce, "c"), last: 0, sent: 0, held: new Set(), at: 0, n: 0, seen: mono() }; on.add(c); say(c, { t: "hi", n: nonce });
    // is it still there? Asked every 8 seconds, and every second while it holds a button down (a drag mustn't go on without it)
    let buf = Buffer.alloc(0), part = [], asked = mono(); const t = setInterval(() => { const now = mono(), drag = c.held.size > 0; if (now - c.seen > (drag ? 5000 : 25000)) return end(c); if (!drag && now - asked < 7500) return; asked = now; try { sock.write(Buffer.from([137, 0])); } catch (e) { end(c); } }, 1200); if (t.unref) t.unref();
    sock.on("error", () => end(c)); sock.on("end", () => end(c)); sock.on("close", () => { clearInterval(t); end(c); });
    sock.on("data", (d) => {
      c.seen = mono(); buf = Buffer.concat([buf, d]); if (buf.length > 3e5) return end(c);
      for (;;) {
        if (buf.length < 2) return; const op = buf[0] & 15; let n = buf[1] & 127, i = 2; if (!(buf[1] & 128) || n === 127) return end(c); if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); i = 4; } if (buf.length < i + 4 + n) return;
        const q = buf.subarray(i, i + 4), p = Buffer.from(buf.subarray(i + 4, i + 4 + n)); for (let j = 0; j < n; j++) p[j] ^= q[j & 3]; const fin = buf[0] & 128; buf = buf.subarray(i + 4 + n);
        if (op === 8) return end(c); if (op === 9) { sock.write(Buffer.concat([Buffer.from([138, n < 126 ? n : 0]), n < 126 ? p : Buffer.alloc(0)])); continue; } if (op > 2) continue;
        part.push(p); if (!fin) continue; const line = Buffer.concat(part).toString("utf8"); part = []; const o = open(c.in, line, c.last); if (!o) { say(c, { t: "bad" }); return end(c); } c.last = o.c; let m = null; try { m = JSON.parse(o.text); } catch (e) { return end(c); } if (m && typeof m === "object") got(c, m); if (ends.has(c)) return;
      }
    });
  }
  return {
    page: pageOf, upgrade,
    start: () => { secret = crypto.randomBytes(16).toString("hex"); ok.clear(); ask = null; slide = null; return secret; }, secret: () => secret,
    stop: () => { secret = null; ok.clear(); ask = null; for (const c of [...on]) { say(c, { t: "bye" }); end(c); } },
    state: () => ({ ask: ask ? { name: ask.name, code: ask.code } : null, pads: [...on].filter((c) => c.ok).map((c) => c.name) }),
    allow: (yes) => { const a = ask; ask = null; if (!a) return; if (yes) letIn(a.c); else { say(a.c, { t: "no" }); end(a.c); } },
    drop: () => { ok.clear(); for (const c of [...on]) if (c.ok) { say(c, { t: "no" }); end(c); } },
    slide: (s) => { slide = s; for (const c of on) if (c.ok) quiet(c, { slide: s }); },
  };
};
module.exports.test = { seal, open, keys };
