// Nebulux OS helper (5.0.0): notifications from websites and Linux apps. Web apps like Gmail or WhatsApp, and other
// programs, send their notifications to whoever owns "org.freedesktop.Notifications" on the session message bus
// (D-Bus). Nebulux OS owns it, so they show as Nebulux OS messages (and in the notification center), and clicking one
// takes you to it. This speaks the D-Bus wire protocol itself, so it needs no extra packages (older USBs get it too).
"use strict";
const net = require("net"), fs = require("fs"), os = require("os");

// ---------- D-Bus values: writing and reading (little-endian writing; both byte orders read) ----------
const ALIGN = { y: 1, b: 4, n: 2, q: 2, i: 4, u: 4, x: 8, t: 8, d: 8, s: 4, o: 4, g: 1, v: 1, a: 4, "(": 8, "{": 8, h: 4 };
function typeEnd(sig, i) { // where the one complete type starting at sig[i] ends
  const c = sig[i];
  if (c === "a") return typeEnd(sig, i + 1);
  if (c === "(" || c === "{") { const close = c === "(" ? ")" : "}"; let k = i + 1; while (sig[k] !== close) { if (k >= sig.length) throw new Error("bad signature"); k = typeEnd(sig, k); } return k + 1; }
  if (!(c in ALIGN)) throw new Error("bad signature " + sig);
  return i + 1;
}
const split = (sig) => { const out = []; for (let i = 0; i < sig.length;) { const e = typeEnd(sig, i); out.push(sig.slice(i, e)); i = e; } return out; };

class W {
  constructor() { this.buf = Buffer.alloc(256); this.n = 0; }
  room(k) { if (this.n + k > this.buf.length) { const b = Buffer.alloc(Math.max(this.buf.length * 2, this.n + k)); this.buf.copy(b, 0, 0, this.n); this.buf = b; } }
  pad(a) { while (this.n % a) { this.room(1); this.buf[this.n++] = 0; } }
  u8(v) { this.room(1); this.buf[this.n++] = v & 255; }
  u32(v) { this.pad(4); this.room(4); this.buf.writeUInt32LE(v >>> 0, this.n); this.n += 4; }
  str(s) { const b = Buffer.from(String(s), "utf8"); this.u32(b.length); this.room(b.length + 1); b.copy(this.buf, this.n); this.n += b.length; this.buf[this.n++] = 0; }
  sig(s) { const b = Buffer.from(s, "ascii"); this.u8(b.length); this.room(b.length + 1); b.copy(this.buf, this.n); this.n += b.length; this.buf[this.n++] = 0; }
  put(t, v) {
    switch (t[0]) {
      case "y": return this.u8(v);
      case "b": return this.u32(v ? 1 : 0);
      case "n": case "q": this.pad(2); this.room(2); this.buf.writeUInt16LE(v & 65535, this.n); this.n += 2; return;
      case "i": this.pad(4); this.room(4); this.buf.writeInt32LE(v | 0, this.n); this.n += 4; return;
      case "u": case "h": return this.u32(v);
      case "x": case "t": this.pad(8); this.room(8); this.buf.writeBigUInt64LE(BigInt.asUintN(64, BigInt(v)), this.n); this.n += 8; return;
      case "d": this.pad(8); this.room(8); this.buf.writeDoubleLE(+v, this.n); this.n += 8; return;
      case "s": case "o": return this.str(v);
      case "g": return this.sig(v);
      case "v": this.sig(v[0]); return this.put(v[0], v[1]);
      case "a": { this.pad(4); const at = this.n; this.u32(0); const el = t.slice(1); this.pad(ALIGN[el[0]]); const start = this.n; for (const x of v) this.put(el, x); this.buf.writeUInt32LE(this.n - start, at); return; }
      case "(": { this.pad(8); const parts = split(t.slice(1, -1)); parts.forEach((p, k) => this.put(p, v[k])); return; }
      case "{": { this.pad(8); const parts = split(t.slice(1, -1)); this.put(parts[0], v[0]); this.put(parts[1], v[1]); return; }
    }
    throw new Error("can't write " + t);
  }
  out() { return this.buf.subarray(0, this.n); }
}
class R {
  constructor(buf, le, base) { this.b = buf; this.le = le; this.n = 0; this.base = base || 0; } // base: where alignment counts from
  pad(a) { while ((this.base + this.n) % a) this.n++; }
  u8() { return this.b[this.n++]; }
  u32() { this.pad(4); const v = this.le ? this.b.readUInt32LE(this.n) : this.b.readUInt32BE(this.n); this.n += 4; return v; }
  get(t) {
    switch (t[0]) {
      case "y": return this.u8();
      case "b": return this.u32() !== 0;
      case "n": { this.pad(2); const v = this.le ? this.b.readInt16LE(this.n) : this.b.readInt16BE(this.n); this.n += 2; return v; }
      case "q": { this.pad(2); const v = this.le ? this.b.readUInt16LE(this.n) : this.b.readUInt16BE(this.n); this.n += 2; return v; }
      case "i": { this.pad(4); const v = this.le ? this.b.readInt32LE(this.n) : this.b.readInt32BE(this.n); this.n += 4; return v; }
      case "u": case "h": return this.u32();
      case "x": case "t": { this.pad(8); const v = this.le ? this.b.readBigUInt64LE(this.n) : this.b.readBigUInt64BE(this.n); this.n += 8; return Number(v); }
      case "d": { this.pad(8); const v = this.le ? this.b.readDoubleLE(this.n) : this.b.readDoubleBE(this.n); this.n += 8; return v; }
      case "s": case "o": { const len = this.u32(); const s = this.b.toString("utf8", this.n, this.n + len); this.n += len + 1; return s; }
      case "g": { const len = this.u8(); const s = this.b.toString("ascii", this.n, this.n + len); this.n += len + 1; return s; }
      case "v": { const s = this.get("g"); return [s, this.get(s)]; }
      case "a": { const len = this.u32(), el = t.slice(1); this.pad(ALIGN[el[0]]); const end = this.n + len, out = []; if (end > this.b.length) throw new Error("short array"); while (this.n < end) out.push(this.get(el)); return out; }
      case "(": { this.pad(8); return split(t.slice(1, -1)).map((p) => this.get(p)); }
      case "{": { this.pad(8); const parts = split(t.slice(1, -1)); return [this.get(parts[0]), this.get(parts[1])]; }
    }
    throw new Error("can't read " + t);
  }
}

// ---------- messages ----------
const F = { path: [1, "o"], iface: [2, "s"], member: [3, "s"], error: [4, "s"], reply: [5, "u"], dest: [6, "s"], sender: [7, "s"], sig: [8, "g"] };
function encode(type, serial, fields, sig, vals, flags) {
  const body = new W(); if (sig) split(sig).forEach((t, k) => body.put(t, vals[k]));
  const all = Object.assign({}, fields); if (sig) all.sig = sig;
  const h = new W(); h.u8(108); h.u8(type); h.u8(flags || 0); h.u8(1); h.u32(body.n); h.u32(serial);
  h.put("a(yv)", Object.keys(all).filter((k) => all[k] != null).map((k) => [F[k][0], [F[k][1], all[k]]])); h.pad(8);
  return Buffer.concat([h.out(), body.out()]);
}
// one whole message from the front of buf, or null when more is needed: { msg, used }
function decode(buf) {
  if (buf.length < 16) return null; const le = buf[0] === 108; if (!le && buf[0] !== 66) throw new Error("bad byte order");
  const r32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o)), bodyLen = r32(4), fLen = r32(12);
  const hEnd = 16 + fLen, start = hEnd + ((8 - (hEnd % 8)) % 8), total = start + bodyLen; if (buf.length < total) return null;
  const hr = new R(buf, le); hr.n = 12; const fields = {}; for (const [code, [, val]] of hr.get("a(yv)")) { const k = Object.keys(F).find((x) => F[x][0] === code); if (k) fields[k] = val; }
  const m = { type: buf[1], flags: buf[2], serial: r32(8), ...fields, body: [] };
  if (fields.sig) { const br = new R(buf.subarray(start, total), le); m.body = split(fields.sig).map((t) => br.get(t)); }
  return { msg: m, used: total };
}

// ---------- a connection to the session bus ----------
function busPath() {
  const a = process.env.DBUS_SESSION_BUS_ADDRESS || "";
  for (const part of a.split(";")) { const m = /^unix:(.*)$/.exec(part); if (!m) continue; const kv = Object.fromEntries(m[1].split(",").map((x) => x.split("=")).map(([k, v]) => [k, decodeURIComponent(v || "")])); if (kv.path) return kv.path; if (kv.abstract) return "\0" + kv.abstract; }
  const uid = typeof process.getuid === "function" ? process.getuid() : 1000, cands = [process.env.XDG_RUNTIME_DIR && process.env.XDG_RUNTIME_DIR + "/bus", "/run/user/" + uid + "/bus"].filter(Boolean);
  return cands.find((p) => { try { return fs.statSync(p).isSocket(); } catch (e) { return false; } }) || null;
}
function connect(onCall) {
  return new Promise((resolve, reject) => {
    const p = busPath(); if (!p) return reject(new Error("no session bus"));
    const s = net.createConnection(p); let stage = "auth", buf = Buffer.alloc(0), serial = 0; const waits = new Map();
    const fail = (e) => { reject(e); for (const w of waits.values()) w.no(e); waits.clear(); };
    const bus = {
      sock: s, name: "",
      call(dest, path, iface, member, sig, vals, ms) { const n = ++serial; s.write(encode(1, n, { path, iface, member, dest }, sig, vals)); return new Promise((ok, no) => { const t = setTimeout(() => { waits.delete(n); no(new Error("no answer to " + member)); }, ms || 5000); waits.set(n, { ok: (m) => { clearTimeout(t); ok(m); }, no: (e) => { clearTimeout(t); no(e); } }); }); },
      reply(m, sig, vals) { if (m.flags & 1) return; s.write(encode(2, ++serial, { reply: m.serial, dest: m.sender }, sig, vals)); },
      error(m, name, text) { if (m.flags & 1) return; s.write(encode(3, ++serial, { reply: m.serial, dest: m.sender, error: name }, "s", [text])); },
      signal(path, iface, member, sig, vals) { s.write(encode(4, ++serial, { path, iface, member }, sig, vals)); },
      close() { try { s.destroy(); } catch (e) { /* gone */ } },
    };
    s.on("error", fail); s.on("close", () => { fail(new Error("bus closed")); if (bus.onclose) bus.onclose(); });
    s.on("connect", () => { const uid = String(typeof process.getuid === "function" ? process.getuid() : 0); s.write(Buffer.concat([Buffer.from([0]), Buffer.from("AUTH EXTERNAL " + Buffer.from(uid).toString("hex") + "\r\n")])); });
    s.on("data", async (c) => {
      buf = Buffer.concat([buf, c]);
      if (stage === "auth") { const i = buf.indexOf("\r\n"); if (i < 0) return; const line = buf.toString("ascii", 0, i); buf = buf.subarray(i + 2); if (!/^OK /.test(line)) { s.destroy(); return fail(new Error("bus said: " + line)); } s.write("BEGIN\r\n"); stage = "on";
        try { const h = await bus.call("org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "Hello"); bus.name = h.body[0]; resolve(bus); } catch (e) { fail(e); } }
      let d; while (stage === "on" && (d = (() => { try { return decode(buf); } catch (e) { s.destroy(); return null; } })())) {
        buf = buf.subarray(d.used); const m = d.msg;
        if ((m.type === 2 || m.type === 3) && waits.has(m.reply)) { const w = waits.get(m.reply); waits.delete(m.reply); if (m.type === 3) w.no(new Error(m.error + ": " + (m.body[0] || ""))); else w.ok(m); }
        else if (m.type === 4 && bus.onsignal) { try { bus.onsignal(m); } catch (e) { /* one bad signal changes nothing */ } }
        else if (m.type === 1 && onCall) { try { onCall(bus, m); } catch (e) { bus.error(m, "org.freedesktop.DBus.Error.Failed", String(e.message)); } }
      }
    });
  });
}

// ---------- the notification server ----------
const IFACE = "org.freedesktop.Notifications", PATH = "/org/freedesktop/Notifications";
const plain = (s) => String(s || "").replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
// the picture a notification brings (a website's icon or a person's photo), as a small PNG the screen can show:
// raw pixels in the image-data hint (what web browsers send), or a PNG file named by image-path or app_icon
const CRC = (() => { const T = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c; } return (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }; })();
function png(w, h, stride, alpha, bits, ch, data) {
  if (!(w > 0 && h > 0 && w <= 1024 && h <= 1024 && bits === 8 && (ch === 3 || ch === 4) && stride >= w * ch && data.length >= stride * (h - 1) + w * ch)) return "";
  const step = Math.max(1, Math.ceil(Math.max(w, h) / 64)), W2 = Math.max(1, Math.floor(w / step)), H2 = Math.max(1, Math.floor(h / step)); // at most 64 pixels across
  const raw = Buffer.alloc((W2 * 4 + 1) * H2); let o = 0;
  for (let y = 0; y < H2; y++) { raw[o++] = 0; for (let x = 0; x < W2; x++) { const i = y * step * stride + x * step * ch; raw[o++] = data[i]; raw[o++] = data[i + 1]; raw[o++] = data[i + 2]; raw[o++] = ch === 4 && alpha ? data[i + 3] : 255; } }
  const chunk = (type, body) => { const len = Buffer.alloc(4); len.writeUInt32BE(body.length); const tb = Buffer.concat([Buffer.from(type, "ascii"), body]), crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(tb)); return Buffer.concat([len, tb, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W2, 0); ihdr.writeUInt32BE(H2, 4); ihdr[8] = 8; ihdr[9] = 6;
  return "data:image/png;base64," + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", require("zlib").deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]).toString("base64");
}
function picture(icon, hints) {
  try {
    const H = new Map((hints || []).map(([k, v]) => [k, v && v[1]]));
    const raw = H.get("image-data") || H.get("image_data") || H.get("icon_data");
    if (Array.isArray(raw) && raw.length === 7) { const [w, h, stride, alpha, bits, ch, data] = raw; const s = png(w, h, stride, alpha, bits, ch, Buffer.from(data)); if (s) return s; }
    for (const p of [H.get("image-path"), H.get("image_path"), icon]) {
      const file = String(p || "").replace(/^file:\/\//, ""); if (!/^\/[^\0]+\.png$/i.test(file)) continue;
      const st = fs.statSync(file); if (st.isFile() && st.size < 150000) return "data:image/png;base64," + fs.readFileSync(file).toString("base64");
    }
  } catch (e) { /* no picture, then */ }
  return "";
}
const appName = (a) => { a = String(a || "").trim(); if (/^(chromium|chromium-browser|google-chrome|chrome)$/i.test(a)) return "Website"; return a.slice(0, 40) || "An app"; };

module.exports = ({ api, FAKE, event, VERSION }) => {
  let bus = null, owner = false, next = 0, tries = 0, state = "starting", testSeen = null;
  const shown = new Map(); // id -> { app, title }
  const fakeSignals = [];
  const sig = (member, s, vals) => { if (FAKE) { fakeSignals.push(member + " " + vals.join(" ")); return; } if (bus && owner) bus.signal(PATH, IFACE, member, s, vals); };
  // a notification came in: show it (Do not disturb keeps it in the notification center, the screen decides that)
  function notify(app, replaces, icon, summary, body, actions, hints, timeout) {
    const id = replaces > 0 ? replaces : ++next;
    if (app === "nebulux-selftest") { testSeen = summary; return id; }
    const acts = []; for (let k = 0; k + 1 < actions.length; k += 2) acts.push([String(actions[k]), String(actions[k + 1])]);
    // a web browser puts the website first in the text (mail.example.com, a blank line, then the message): show it by name
    let site = ""; const sm = /^\s*((?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?\s*\n/i.exec(String(body || "")); if (appName(app) === "Website" && sm) { site = sm[1].toLowerCase().replace(/^www\./, ""); body = String(body).slice(sm[0].length); }
    const n = { id, app: site || appName(app), web: appName(app) === "Website", title: plain(summary).slice(0, 200), body: plain(body).slice(0, 400), actions: acts.filter(([k]) => k !== "default").slice(0, 3), pic: picture(icon, hints), click: acts.some(([k]) => k === "default") };
    shown.set(id, n); if (shown.size > 60) shown.delete(shown.keys().next().value);
    if (event) event({ notify: n });
    if (timeout > 0) setTimeout(() => { if (shown.delete(id)) sig("NotificationClosed", "uu", [id, 1]); }, Math.min(timeout, 600000));
    return id;
  }
  function onCall(b, m) {
    const call = (m.iface || "") + "." + m.member;
    if (m.path === PATH && call === IFACE + ".GetCapabilities") return b.reply(m, "as", [["body", "actions", "persistence"]]);
    if (m.path === PATH && call === IFACE + ".GetServerInformation") return b.reply(m, "ssss", ["Nebulux OS", "Nebulux", VERSION || "4", "1.2"]);
    if (m.path === PATH && call === IFACE + ".Notify") { const [app, rep, icon, sum, body, acts, hints, to] = m.body; return b.reply(m, "u", [notify(app, rep, icon, sum, body, acts || [], hints || [], to)]); }
    if (m.path === PATH && call === IFACE + ".CloseNotification") { const id = m.body[0]; b.reply(m); if (shown.delete(id)) { if (event) event({ notifyGone: id }); sig("NotificationClosed", "uu", [id, 3]); } return; }
    if (call === "org.freedesktop.DBus.Peer.Ping") return b.reply(m);
    if (call === "org.freedesktop.DBus.Introspectable.Introspect") return b.reply(m, "s", [`<node><interface name="${IFACE}"><method name="GetCapabilities"><arg type="as" direction="out"/></method><method name="Notify"><arg type="s"/><arg type="u"/><arg type="s"/><arg type="s"/><arg type="s"/><arg type="as"/><arg type="a{sv}"/><arg type="i"/><arg type="u" direction="out"/></method><method name="CloseNotification"><arg type="u"/></method><method name="GetServerInformation"><arg type="s" direction="out"/><arg type="s" direction="out"/><arg type="s" direction="out"/><arg type="s" direction="out"/></method><signal name="NotificationClosed"><arg type="u"/><arg type="u"/></signal><signal name="ActionInvoked"><arg type="u"/><arg type="s"/></signal></interface></node>`]);
    b.error(m, "org.freedesktop.DBus.Error.UnknownMethod", "Nebulux OS doesn't know " + call);
  }
  async function start() {
    if (FAKE) { state = "fake"; return; }
    try {
      bus = await connect(onCall);
      // the web windows started from here find the same bus (they look for this when they send a notification)
      { const p = busPath(); if (!process.env.DBUS_SESSION_BUS_ADDRESS && p && p[0] !== "\0") process.env.DBUS_SESSION_BUS_ADDRESS = "unix:path=" + p; }
      bus.onclose = () => { owner = false; bus = null; state = "closed"; if (tries++ < 20) setTimeout(start, 15000); };
      const r = await bus.call("org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "RequestName", "su", [IFACE, 4]);
      owner = r.body[0] === 1 || r.body[0] === 4; state = owner ? "on" : "taken"; // 3: another program shows notifications; leave it be
      if (!owner) bus.close();
    } catch (e) { state = "off: " + e.message; bus = null; if (tries++ < 20) setTimeout(start, 15000); }
  }
  setTimeout(start, 1500);

  api["GET /notify"] = async () => ({ state, shown: shown.size });
  // you clicked one (or one of its buttons): the app that sent it is told, and opens what it was about
  api["POST /notify/act"] = async (b) => { const id = +b.id, a = String(b.action || "default"); if (!shown.has(id)) return { ok: false }; sig("ActionInvoked", "us", [id, a]); shown.delete(id); sig("NotificationClosed", "uu", [id, 2]); return { ok: true }; };
  api["POST /notify/close"] = async (b) => { const id = +b.id; if (!shown.delete(id)) return { ok: false }; sig("NotificationClosed", "uu", [id, 2]); return { ok: true }; };
  // checks on the real computer (the boot test): a second connection sends a notification through the bus to this one
  api.notifySelfTest = async () => {
    if (state !== "on") return "state-" + state.replace(/\s+/g, "_").slice(0, 60);
    let c; try { c = await connect(null); testSeen = null; const r = await c.call(IFACE, PATH, IFACE, "Notify", "susssasa{sv}i", ["nebulux-selftest", 0, "", "Bus works", "", [], [["urgency", ["y", 1]]], 1000]); const caps = await c.call(IFACE, PATH, IFACE, "GetCapabilities"); c.close(); return testSeen === "Bus works" && r.body[0] > 0 && caps.body[0].includes("actions") ? "ok-" + r.body[0] : "no-" + testSeen; }
    catch (e) { if (c) c.close(); return "fail-" + String(e.message).replace(/\s+/g, "_").slice(0, 80); }
  };
  if (FAKE) {
    api["POST /fake/notify"] = async (b) => ({ id: notify(b.app || "chromium", 0, "", b.title || "", b.body || "", b.actions || ["default", "Open"], Array.isArray(b.image) ? [["image-data", ["(iiibiiay)", b.image]]] : [], b.timeout == null ? -1 : b.timeout) });
    api["GET /fake/notify"] = async () => { const l = fakeSignals.splice(0); return { signals: l }; };
  }
  // (exported for the tests of the wire format)
  return { encode, decode, W, R };
};
module.exports.wire = { encode, decode, W, R, split, png, picture, connect, busPath };
