// Nebulux OS system helper: Mail (4.9.7). Reads mail the standard way (IMAP) and sends it the standard way (SMTP), straight
// from the mail service to this computer, with no server of ours in between. Works with Gmail, Yahoo, iCloud, AOL, GMX, Zoho,
// Fastmail and any service that gives an "app password". Account details stay in a file only this person can read.
// No extra software: Node's own tls and net. FAKE mode starts a small test mail server (mail-fake.js), so tests never touch
// a real mailbox.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), tls = require("tls"), crypto = require("crypto");

/* ---------- IMAP words: a response, read the same way the server wrote it ---------- */
// The whole response is kept as a "binary" (latin1) string, so a literal {n} is n letters long.
const completeAt = (s) => { let i = 0; for (;;) { const j = s.indexOf("\r\n", i); if (j < 0) return -1; const m = /\{(\d+)\+?\}$/.exec(s.slice(Math.max(i, j - 24), j)); if (m) { const n = +m[1]; if (j + 2 + n > s.length) return -1; i = j + 2 + n; continue; } return j + 2; } };
function tokens(s) {
  let i = 0; const n = s.length;
  const list = (end) => { const out = []; for (;;) { while (s[i] === " ") i++; if (i >= n) return out; const c = s[i];
    if (c === end) { i++; return out; }
    if (c === "\r" || c === "\n") { i++; continue; }
    if (c === "(") { i++; out.push(list(")")); continue; }
    if (c === "\"") { i++; let v = ""; while (i < n && s[i] !== "\"") { if (s[i] === "\\") i++; v += s[i++]; } i++; out.push({ q: v }); continue; }
    if (c === "{") { const e = s.indexOf("}", i), len = +s.slice(i + 1, e).replace("+", ""); i = e + 3; out.push({ q: s.substr(i, len) }); i += len; continue; }
    let v = ""; while (i < n && s[i] !== " " && s[i] !== ")" && s[i] !== "\r" && s[i] !== "(" ) { if (s[i] === "[") { const e = s.indexOf("]", i); v += s.slice(i, e + 1); i = e + 1; continue; } v += s[i++]; }
    if (s[i] === "(" && /^[A-Z.]*$/i.test(v) && v) { i++; out.push(v); out.push(list(")")); continue; }
    out.push(v === "NIL" ? null : v); } };
  return list(null);
}
const str = (t) => (t == null ? "" : typeof t === "object" && !Array.isArray(t) ? t.q : String(t));
const q = (v) => (/^[\x20-\x7e]*$/.test(v) ? "\"" + String(v).replace(/[\\"]/g, "\\$&") + "\"" : { lit: Buffer.from(String(v), "utf8") });
// folder names use modified UTF-7
const mutf7 = { dec: (s) => s.replace(/&([^-]*)-/g, (_, b) => (b === "" ? "&" : Buffer.from(b.replace(/,/g, "/"), "base64").swap16().toString("utf16le"))),
  enc: (s) => s.replace(/&/g, "&-").replace(/[^\x20-\x7e]+/g, (u) => "&" + Buffer.from(u, "utf16le").swap16().toString("base64").replace(/=+$/, "").replace(/\//g, ",") + "-") };

class Imap {
  constructor(o) { this.o = o; this.n = 0; this.s = ""; this.cur = null; this.queue = Promise.resolve(); this.caps = new Set(); this.box = null; }
  open() {
    return new Promise((res, rej) => {
      const o = this.o, done = (e) => { clearTimeout(t); if (e) { rej(e); try { this.sock.destroy(); } catch (x) { /* gone */ } } else res(this); };
      const t = setTimeout(() => done(new Error("The mail server didn't answer.")), 20000);
      this.sock = o.tls ? tls.connect({ host: o.host, port: o.port, servername: net.isIP(o.host) ? undefined : o.host }) : net.connect({ host: o.host, port: o.port });
      this.sock.setEncoding("latin1");
      this.greet = (line) => { this.greet = null; if (/^\* (OK|PREAUTH)/i.test(line)) done(); else done(new Error("The mail server said no.")); };
      this.sock.on("data", (d) => this.feed(d));
      this.sock.on("error", (e) => { const err = new Error(/ENOTFOUND|EAI_AGAIN/.test(e.code) ? "Can't find that mail server. Is the internet on?" : /CERT|SELF_SIGNED/.test(e.code || e.message) ? "The mail server's security certificate isn't right." : "Can't reach the mail server (" + (e.code || e.message) + ")."); if (this.greet) done(err); this.fail(err); });
      this.sock.on("close", () => { this.closed = true; this.fail(new Error("The mail server hung up.")); });
    });
  }
  fail(e) { const c = this.cur; this.cur = null; if (c) c.rej(e); if (this.waitPlus) { this.waitPlus.rej(e); this.waitPlus = null; } }
  feed(d) {
    this.s += d;
    for (;;) { const end = completeAt(this.s); if (end < 0) return; const r = this.s.slice(0, end); this.s = this.s.slice(end); this.got(r); }
  }
  got(r) {
    if (this.greet) return this.greet(r);
    if (r.startsWith("+")) { if (this.waitPlus) { const w = this.waitPlus; this.waitPlus = null; w.res(); } return; }
    const c = this.cur; if (!c) return;
    if (r.startsWith("* ")) { const t = tokens(r.slice(2)); c.un.push(t); if (/^CAPABILITY$/i.test(t[0])) this.caps = new Set(t.slice(1).map((x) => String(x).toUpperCase())); const m = /\[CAPABILITY ([^\]]+)\]/i.exec(r); if (m) this.caps = new Set(m[1].toUpperCase().split(" ")); return; }
    if (r.startsWith(c.tag + " ")) { this.cur = null; const m = /^\S+ (OK|NO|BAD) ?(.*)\r\n$/is.exec(r) || []; const cm = /\[CAPABILITY ([^\]]+)\]/i.exec(r); if (cm) this.caps = new Set(cm[1].toUpperCase().split(" "));
      if ((m[1] || "").toUpperCase() === "OK") c.res({ un: c.un, text: m[2] || "" }); else { const e = new Error(String(m[2] || "The mail server said no.").replace(/^\[[^\]]*\]\s*/, "")); e.code = (/^\[([A-Z-]+)/.exec(m[2] || "") || [])[1]; c.rej(e); } }
  }
  // parts: strings and {lit: Buffer}; a literal waits for "+" unless the server takes LITERAL+
  cmd(...parts) {
    const run = () => new Promise((res, rej) => {
      if (this.closed) return rej(new Error("The mail server hung up."));
      const tag = "N" + (++this.n); this.cur = { tag, un: [], res, rej }; const plus = this.caps.has("LITERAL+");
      const timer = setTimeout(() => { if (this.cur && this.cur.tag === tag) { this.fail(new Error("The mail server is taking too long.")); try { this.sock.destroy(); } catch (e) { /* gone */ } } }, 90000);
      const c = this.cur, r0 = c.res, j0 = c.rej; c.res = (v) => { clearTimeout(timer); r0(v); }; c.rej = (e) => { clearTimeout(timer); j0(e); };
      (async () => {
        let line = tag + " ";
        for (const p of parts) {
          if (p && p.lit) { this.sock.write(Buffer.from(line + "{" + p.lit.length + (plus ? "+" : "") + "}\r\n", "latin1")); line = "";
            if (!plus) await new Promise((a, b) => { this.waitPlus = { res: a, rej: b }; });
            this.sock.write(p.lit); }
          else line += p;
        }
        this.sock.write(Buffer.from(line + "\r\n", "latin1"));
      })().catch((e) => c.rej(e));
    });
    const p = this.queue.then(run, run); this.queue = p.catch(() => {}); return p;
  }
  async login(user, pass) { if (!this.caps.size) await this.cmd("CAPABILITY"); try { await this.cmd("LOGIN ", q(user), " ", q(pass)); } catch (e) { const er = new Error(e.code === "AUTHENTICATIONFAILED" || /auth|password|credential|login|invalid/i.test(e.message) ? "The email or app password isn't right." : e.message); er.auth = true; throw er; } if (!this.caps.has("MOVE") && !this.caps.has("UIDPLUS")) await this.cmd("CAPABILITY").catch(() => {}); return this; }
  async select(box, write) { const r = await this.cmd(write === false ? "EXAMINE " : "SELECT ", q(mutf7.enc(box))); this.box = box; const info = { exists: 0, uidvalidity: 0 };
    for (const t of r.un) { if (/^EXISTS$/i.test(t[1])) info.exists = +t[0]; if (/^OK$/i.test(t[0]) && /^\[UIDVALIDITY$/i.test(t[1])) info.uidvalidity = +String(t[2]).replace("]", ""); }
    const m = /UIDVALIDITY (\d+)/i.exec(r.un.map((t) => t.map(str).join(" ")).join("\n")); if (m) info.uidvalidity = +m[1]; this.info = info; return info; }
  close() { try { this.sock.write("Z LOGOUT\r\n"); this.sock.end(); } catch (e) { /* gone */ } this.closed = true; }
}
// a FETCH answer as an object: { UID, FLAGS, "BODY[...]": text, ... }
const fetchObj = (t) => { const o = { seq: +t[0] }; const l = t[2] || []; for (let i = 0; i < l.length; i += 2) { let k = String(l[i]).toUpperCase().replace(".PEEK", ""); k = k.replace(/<\d+>$/, ""); o[k] = l[i + 1]; } return o; };

/* ---------- MIME: reading a message ---------- */
const enc8 = (s) => { const b = Buffer.from(s, "latin1"); const u = b.toString("utf8"); return /\ufffd/.test(u) ? s : u; };
const decodeText = (buf, cs) => { cs = String(cs || "utf-8").toLowerCase().replace(/^(us-ascii|ascii|ansi_x3\.4-1968)$/, "utf-8").replace(/^(latin1|iso8859-1)$/, "iso-8859-1").replace(/^ks_c_5601-1987$/, "euc-kr");
  try { return new TextDecoder(cs).decode(buf); } catch (e) { return new TextDecoder("utf-8").decode(buf); } };
const words = (s) => String(s || "").replace(/(=\?[^?]+\?[bq]\?[^?]*\?=)\s+(?==\?)/gi, "$1").replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi, (_, cs, e, t) => {
  const b = /b/i.test(e) ? Buffer.from(t, "base64") : Buffer.from(t.replace(/_/g, " ").replace(/=([0-9a-f]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))), "latin1"); return decodeText(b, cs); });
const headers = (head) => { const h = {}; head.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/).forEach((l) => { const i = l.indexOf(":"); if (i > 0) { const k = l.slice(0, i).trim().toLowerCase(); (h[k] = h[k] || []).push(l.slice(i + 1).trim()); } }); return h; };
const hval = (h, k) => (h[k] ? h[k][0] : "");
const params = (v) => { const p = { _: "" }; const parts = []; let cur = "", inq = false; for (const c of String(v || "")) { if (c === "\"") inq = !inq; if (c === ";" && !inq) { parts.push(cur); cur = ""; } else cur += c; } parts.push(cur);
  p._ = parts.shift().trim().toLowerCase(); const star = {};
  for (const x of parts) { const i = x.indexOf("="); if (i < 0) continue; let k = x.slice(0, i).trim().toLowerCase(), val = x.slice(i + 1).trim(); if (val[0] === "\"") val = val.slice(1, -1).replace(/\\(.)/g, "$1");
    const m = /^([^*]+)\*(\d+)?(\*)?$/.exec(k); if (m) { (star[m[1]] = star[m[1]] || []).push([+(m[2] || 0), val, !!m[3] || (!m[2] && k.endsWith("*"))]); } else p[k] = val; }
  for (const k in star) { const L = star[k].sort((a, b) => a[0] - b[0]); let cs = "utf-8", out = ""; L.forEach(([, v, e], i) => { if (e) { if (i === 0 && /^[^']*'[^']*'/.test(v)) { cs = v.split("'")[0] || "utf-8"; v = v.split("'").slice(2).join("'"); } out += decodeText(Buffer.from(v.replace(/%([0-9a-f]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))), "latin1"), cs); } else out += v; }); p[k] = out; }
  return p; };
const qp = (s) => Buffer.from(s.replace(/=\r?\n/g, "").replace(/=([0-9a-f]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))), "latin1");
const bodyBuf = (raw, cte) => { cte = String(cte || "").toLowerCase(); if (cte === "base64") return Buffer.from(raw.replace(/[^A-Za-z0-9+/=]/g, ""), "base64"); if (cte === "quoted-printable") return qp(raw); return Buffer.from(raw, "latin1"); };
function mimeTree(raw, depth = 0) {
  const sep = /\r?\n\r?\n/.exec(raw), head = sep ? raw.slice(0, sep.index) : raw, body = sep ? raw.slice(sep.index + sep[0].length) : "";
  const h = headers(head), ct = params(hval(h, "content-type") || "text/plain"), cd = params(hval(h, "content-disposition"));
  const node = { h, type: ct._ || "text/plain", ct, cd, parts: [] };
  if (node.type.startsWith("multipart/") && ct.boundary && depth < 12) {
    const b = "--" + ct.boundary, lines = body.split(/\r?\n/); let cur = null;
    for (const l of lines) { if (l.startsWith(b)) { if (cur) node.parts.push(mimeTree(cur.join("\r\n"), depth + 1)); if (l.slice(b.length).startsWith("--")) { cur = null; break; } cur = []; } else if (cur) cur.push(l); }
    if (cur && cur.length) node.parts.push(mimeTree(cur.join("\r\n"), depth + 1));
  } else if (node.type === "message/rfc822" && cd._ !== "attachment" && depth < 6) { node.raw = body; node.inner = mimeTree(body, depth + 1); }
  else node.raw = body;
  return node;
}
const addrList = (v) => { const out = []; let cur = "", inq = false, ang = 0; const s = words(enc8(String(v || "")));
  const push = (x) => { x = x.trim().replace(/^[^:<"]*:\s*/, (m) => (/@/.test(m) ? m : "")).replace(/;$/, "").trim(); if (!x) return; const m = /^(.*?)\s*<([^>]*)>\s*$/.exec(x); if (m) out.push({ name: m[1].replace(/^"|"$/g, "").replace(/\\(.)/g, "$1").trim(), email: m[2].trim() }); else if (/@/.test(x)) out.push({ name: "", email: x.replace(/\s*\(.*\)$/, "").trim() }); };
  for (const c of s) { if (c === "\"") inq = !inq; else if (!inq && c === "<") ang++; else if (!inq && c === ">") ang--; if (c === "," && !inq && ang <= 0) { push(cur); cur = ""; } else cur += c; } push(cur); return out; };
function readMessage(rawStr, opts = {}) {
  const root = mimeTree(rawStr), h = root.h; let html = null, text = null; const files = [], cids = {};
  const walk = (n, path, inAlt) => {
    if (n.inner) { files.push({ part: path, name: (words(n.cd.filename || n.ct.name) || words(hval(n.inner.h, "subject")) || "message") .replace(/[\\/]/g, "_") + ".eml", type: "message/rfc822", size: (n.raw || "").length }); return; }
    if (n.parts.length) { n.parts.forEach((p, i) => walk(p, path ? path + "." + (i + 1) : String(i + 1), n.type === "multipart/alternative")); return; }
    const name = words(enc8(n.cd.filename || n.ct.name || "")).replace(/[\\/]/g, "_"), attach = n.cd._ === "attachment" || (!!name && !/^text\/(plain|html)$/.test(n.type));
    const cid = hval(n.h, "content-id").replace(/^<|>$/g, "");
    if (!attach && n.type === "text/html" && (html === null || inAlt)) { html = decodeText(bodyBuf(n.raw, hval(n.h, "content-transfer-encoding")), n.ct.charset); return; }
    if (!attach && n.type === "text/plain" && text === null) { text = decodeText(bodyBuf(n.raw, hval(n.h, "content-transfer-encoding")), n.ct.charset); if (n.ct.format === "flowed") text = text.replace(/ \r?\n(?!>)/g, " "); return; }
    if (!attach && n.type === "text/plain") { text += "\n\n" + decodeText(bodyBuf(n.raw, hval(n.h, "content-transfer-encoding")), n.ct.charset); return; }
    const size = Math.round(((n.raw || "").length) * (/base64/i.test(hval(n.h, "content-transfer-encoding")) ? 0.74 : 1));
    if (cid && /^image\//.test(n.type)) cids[cid] = { path, type: n.type, size };
    files.push({ part: path || "1", name: name || (n.type === "text/calendar" ? "invite.ics" : (cid ? "picture" : "file") + "." + (n.type.split("/")[1] || "bin").replace(/[^a-z0-9]/gi, "").slice(0, 5)), type: n.type, size, cid: cid || undefined, inline: !!cid && n.cd._ !== "attachment" });
  };
  walk(root, "", false);
  const used = new Set();
  if (html !== null && Object.keys(cids).length) html = html.replace(/cid:([^"'\s)>]+)/gi, (m, id) => { const k = cids[id] ? id : decodeURIComponent(id), c = cids[k]; if (c) used.add(k); if (!c || c.size > 3 * 1048576) return m; const n = partOf(root, c.path); return n ? "data:" + c.type + ";base64," + bodyBuf(n.raw, hval(n.h, "content-transfer-encoding")).toString("base64") : m; });
  return { subject: words(enc8(hval(h, "subject"))), from: addrList(hval(h, "from"))[0] || { name: "", email: "" }, to: addrList((h.to || []).join(", ")), cc: addrList((h.cc || []).join(", ")),
    replyTo: addrList(hval(h, "reply-to"))[0] || null, date: Date.parse(hval(h, "date")) || 0, messageId: hval(h, "message-id"), references: (hval(h, "references") + " " + hval(h, "message-id")).trim(),
    html, text: text === null && html === null ? "" : text, files: files.filter((f) => !(f.inline && used.has(f.cid))), unsubscribe: hval(h, "list-unsubscribe") || undefined };
}
const partOf = (root, p) => { let n = root; if (!p) return n; for (const k of String(p).split(".")) { if (n.inner) n = n.inner; n = n.parts[+k - 1]; if (!n) return null; } return n; };
// a short preview from the start of a message's text
const previewOf = (head, textStart) => {
  try { const h = headers(head), ct = params(hval(h, "content-type") || "text/plain"); let t = "";
    if (ct._.startsWith("multipart/") && ct.boundary) { const segs = textStart.split("--" + ct.boundary); for (const s of segs) { const sep = /\r?\n\r?\n/.exec(s); if (!sep) continue; const hh = headers(s.slice(0, sep.index)), c2 = params(hval(hh, "content-type") || "text/plain");
      if (c2._.startsWith("multipart/") && c2.boundary) { const r = previewOf(s.slice(0, sep.index), s.slice(sep.index + sep[0].length)); if (r) return r; continue; }
      if (/^text\/(plain|html)$/.test(c2._)) { let raw = s.slice(sep.index + sep[0].length); const cte = hval(hh, "content-transfer-encoding"); if (/base64/i.test(cte)) raw = raw.replace(/[^A-Za-z0-9+/]/g, "").slice(0, Math.floor(raw.length / 4) * 4); t = decodeText(bodyBuf(raw, cte), c2.charset); if (c2._ === "text/html") t = strip(t); break; } } }
    else { let raw = textStart; const cte = hval(h, "content-transfer-encoding"); if (/base64/i.test(cte)) { raw = raw.replace(/[^A-Za-z0-9+/]/g, ""); raw = raw.slice(0, Math.floor(raw.length / 4) * 4); } t = decodeText(bodyBuf(raw, cte), ct.charset); if (ct._ === "text/html") t = strip(t); }
    return t.replace(/^>.*$/gm, "").replace(/\s+/g, " ").replace(/\ufffd/g, "").trim().slice(0, 160); } catch (e) { return ""; }
};
const strip = (h) => h.replace(/<(style|script|head|title)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>?/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&zwnj;|&#8203;|&#847;|͏/g, "");

/* ---------- MIME: writing a message ---------- */
// the plain-text copy of what was written, for mail apps that don't show HTML
const toText = (h) => String(h).replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<li[^>]*>/gi, "\n- ").replace(/<\/(p|div|h[1-6]|li|tr|blockquote|ul|ol|table)>/gi, "\n").replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (m, u, x) => (strip(x).trim() === u ? u : x + " (" + u + ")"))
  .replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const ew = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : "=?UTF-8?B?" + Buffer.from(s, "utf8").toString("base64") + "?=");
const addr = (a) => (a.name ? (/^[\w .'-]*$/.test(a.name) && /^[\x20-\x7e]*$/.test(a.name) ? "\"" + a.name.replace(/"/g, "") + "\"" : ew(a.name)) + " <" + a.email + ">" : a.email);
const b64lines = (buf) => buf.toString("base64").replace(/.{76}/g, "$&\r\n");
function buildMessage(m) {
  const id = "<" + crypto.randomBytes(12).toString("hex") + "@" + (m.from.email.split("@")[1] || "nebulux.local") + ">", bnd = () => "nx-" + crypto.randomBytes(10).toString("hex");
  const head = ["From: " + addr(m.from), m.to.length ? "To: " + m.to.map(addr).join(", ") : "To: undisclosed-recipients:;", m.cc.length ? "Cc: " + m.cc.map(addr).join(", ") : "", "Subject: " + ew(m.subject || ""), "Date: " + new Date().toUTCString().replace("GMT", "+0000"), "Message-ID: " + id,
    m.inReplyTo ? "In-Reply-To: " + m.inReplyTo : "", m.references ? "References: " + m.references : "", "MIME-Version: 1.0", "X-Mailer: Nebulux Mail"].filter(Boolean);
  const textPart = "Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" + b64lines(Buffer.from(m.text || "", "utf8"));
  const htmlPart = "Content-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" + b64lines(Buffer.from(m.html || "", "utf8"));
  const ab = bnd(); let body = "Content-Type: multipart/alternative; boundary=\"" + ab + "\"\r\n\r\n--" + ab + "\r\n" + textPart + "\r\n--" + ab + "\r\n" + htmlPart + "\r\n--" + ab + "--\r\n";
  if (m.files && m.files.length) { const mb = bnd(); body = "Content-Type: multipart/mixed; boundary=\"" + mb + "\"\r\n\r\n--" + mb + "\r\n" + body + m.files.map((f) => { const nm = f.name.replace(/["\r\n]/g, ""), plain = /^[\x20-\x7e]*$/.test(nm);
    return "\r\n--" + mb + "\r\nContent-Type: " + (f.type || "application/octet-stream") + "; name=\"" + ew(nm) + "\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; " + (plain ? "filename=\"" + nm + "\"" : "filename*=UTF-8''" + encodeURIComponent(nm)) + "\r\n\r\n" + b64lines(f.data); }).join("") + "\r\n--" + mb + "--\r\n"; }
  return { raw: head.join("\r\n") + "\r\n" + body, id };
}

/* ---------- SMTP: sending ---------- */
function smtpSend(o, from, rcpts, raw) {
  return new Promise((res, rej) => {
    let sock, buf = "", lines = [], wait = null, done = false; const fin = (e) => { if (done) return; done = true; clearTimeout(t); try { sock.end(); } catch (x) { /* gone */ } e ? rej(e) : res({ ok: true }); };
    const t = setTimeout(() => fin(new Error("The mail server is taking too long to send.")), 120000);
    const onData = (d) => { buf += d; let i; while ((i = buf.indexOf("\r\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); lines.push(l); if (/^\d{3} /.test(l) || /^\d{3}$/.test(l)) { const all = lines; lines = []; const w = wait; wait = null; if (w) w(all); } } };
    const reply = () => new Promise((r) => (wait = r));
    const say = async (line, ok, err) => { if (line != null) sock.write(line + "\r\n"); const r = await reply(), code = +r[r.length - 1].slice(0, 3); if (!ok.includes(code)) { const e = new Error(err || "The mail server said no: " + r[r.length - 1].slice(4)); e.code = code; throw e; } return r; };
    const hook = (s) => { s.setEncoding("latin1"); s.on("data", onData); s.on("error", (e) => fin(new Error(/ENOTFOUND|EAI_AGAIN/.test(e.code) ? "Can't find the sending server. Is the internet on?" : "Can't reach the sending server (" + (e.code || e.message) + ")."))); };
    const host = net.isIP(o.host) ? undefined : o.host;
    sock = o.tls === "ssl" ? tls.connect({ host: o.host, port: o.port, servername: host }) : net.connect({ host: o.host, port: o.port }); hook(sock);
    (async () => {
      await say(null, [220]); let ext = await say("EHLO nebulux", [250]);
      if (o.tls === "starttls") { await say("STARTTLS", [220], "The sending server won't use a safe connection."); sock.removeAllListeners("data"); sock = tls.connect({ socket: sock, servername: host }); hook(sock); await new Promise((r, j) => { sock.once("secureConnect", r); sock.once("error", j); }); ext = await say("EHLO nebulux", [250]); }
      const auth = (ext.find((l) => /^250[- ]AUTH/i.test(l)) || "").toUpperCase(), bad = "The email or app password isn't right for sending.";
      if (o.user) { if (/PLAIN/.test(auth) || !/LOGIN/.test(auth)) await say("AUTH PLAIN " + Buffer.from("\0" + o.user + "\0" + o.pass, "utf8").toString("base64"), [235], bad);
        else { await say("AUTH LOGIN", [334], bad); await say(Buffer.from(o.user, "utf8").toString("base64"), [334], bad); await say(Buffer.from(o.pass, "utf8").toString("base64"), [235], bad); } }
      if (o.check) { sock.write("QUIT\r\n"); return fin(); }
      await say("MAIL FROM:<" + from + ">", [250]);
      for (const r of rcpts) await say("RCPT TO:<" + r + ">", [250, 251], "The mail server won't send to " + r + ".");
      await say("DATA", [354]); sock.write(raw.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..") + (raw.endsWith("\r\n") ? "" : "\r\n") + ".\r\n"); await say(null, [250]);
      sock.write("QUIT\r\n"); fin();
    })().catch(fin);
  });
}

/* ---------- services people use ---------- */
const PRESETS = {
  gmail: { name: "Gmail", imap: ["imap.gmail.com", 993, true], smtp: ["smtp.gmail.com", 465, "ssl"], help: "Gmail needs an app password. Turn on 2-Step Verification in your Google Account, then make an app password and type it here.", link: "https://myaccount.google.com/apppasswords", sentSaved: true },
  yahoo: { name: "Yahoo Mail", imap: ["imap.mail.yahoo.com", 993, true], smtp: ["smtp.mail.yahoo.com", 465, "ssl"], help: "Yahoo needs an app password. Make one in Yahoo's Account security page, then type it here.", link: "https://login.yahoo.com/account/security" },
  icloud: { name: "iCloud Mail", imap: ["imap.mail.me.com", 993, true], smtp: ["smtp.mail.me.com", 587, "starttls"], help: "iCloud needs an app-specific password. Make one in your Apple Account's Sign-In and Security, then type it here.", link: "https://account.apple.com/" },
  aol: { name: "AOL Mail", imap: ["imap.aol.com", 993, true], smtp: ["smtp.aol.com", 465, "ssl"], help: "AOL needs an app password. Make one in AOL's Account security page, then type it here.", link: "https://login.aol.com/account/security" },
  gmx: { name: "GMX", imap: ["imap.gmx.com", 993, true], smtp: ["mail.gmx.com", 587, "starttls"], help: "Turn on IMAP in GMX's settings first, then type your password here." },
  zoho: { name: "Zoho Mail", imap: ["imap.zoho.com", 993, true], smtp: ["smtp.zoho.com", 465, "ssl"], help: "Turn on IMAP in Zoho Mail's settings. With two-step sign-in, use an app password." },
  fastmail: { name: "Fastmail", imap: ["imap.fastmail.com", 993, true], smtp: ["smtp.fastmail.com", 465, "ssl"], help: "Fastmail needs an app password. Make one in Settings, Privacy and Security.", link: "https://app.fastmail.com/settings/security/apps" },
  microsoft: { name: "Outlook.com", none: true, help: "Outlook.com, Hotmail and Live addresses only work with Microsoft's own sign-in. Use the Outlook app for them." },
};
const presetOf = (email) => { const d = String(email).split("@")[1] || "", L = d.toLowerCase();
  if (/^(gmail|googlemail)\.com$/.test(L)) return "gmail"; if (/^(yahoo|ymail|rocketmail)\./.test(L)) return "yahoo"; if (/^(icloud|me|mac)\.com$/.test(L)) return "icloud"; if (/^(aol|aim)\.com$/.test(L)) return "aol";
  if (/^gmx\./.test(L)) return "gmx"; if (/^zoho(mail)?\./.test(L)) return "zoho"; if (/^fastmail\./.test(L)) return "fastmail"; if (/^(outlook|hotmail|live|msn)\./.test(L)) return "microsoft"; return null; };

module.exports = function mail({ api, FAKE, HOME, safe, event }) {
  const FILE = path.join(HOME, ".config", "nebulux", "mail.json"), CACHE = path.join(HOME, ".cache", "nebulux", "mail");
  let fake = null; const fakeUp = async () => { if (!FAKE) return null; if (!fake) fake = await require("./mail-fake.js").start(); return fake; };
  const load = () => { try { const j = JSON.parse(fs.readFileSync(FILE, "utf8")); return Array.isArray(j.accounts) ? j : { accounts: [] }; } catch (e) { return { accounts: [] }; } };
  const save = (j) => { fs.mkdirSync(path.dirname(FILE), { recursive: true, mode: 0o700 }); const tmp = FILE + ".new"; fs.writeFileSync(tmp, JSON.stringify(j), { mode: 0o600 }); fs.renameSync(tmp, FILE); };
  const pub = (a) => ({ id: a.id, name: a.name, email: a.email, service: a.service || "", color: a.color, sentSaved: !!a.sentSaved, sig: a.sig || "" });
  const acc = (id) => { const a = load().accounts.find((x) => x.id === id); if (!a) throw new Error("That mail account isn't here any more."); return a; };
  // one connection per account, kept for a few minutes
  const conns = new Map();
  const conn = async (a) => { const c = conns.get(a.id); if (c && !c.im.closed) { clearTimeout(c.t); c.t = setTimeout(() => drop(a.id), 240000); return c.im; }
    const im = new Imap({ host: a.imap[0], port: a.imap[1], tls: a.imap[2] }); await im.open(); await im.login(a.user || a.email, a.pass); conns.set(a.id, { im, t: setTimeout(() => drop(a.id), 240000) }); return im; };
  const drop = (id) => { const c = conns.get(id); if (c) { clearTimeout(c.t); c.im.close(); conns.delete(id); } };
  const withIm = async (id, fn) => { const a = acc(id); try { return await fn(await conn(a), a); } catch (e) { if (e.auth || !/hung up|too long|reach/.test(e.message)) throw e; drop(id); return fn(await conn(a), a); } };

  const SPECIAL = { "\\Sent": "sent", "\\Drafts": "drafts", "\\Trash": "trash", "\\Junk": "junk", "\\Archive": "archive", "\\All": "all", "\\Flagged": "starred", "\\Important": "important" };
  const byName = (n) => (/^inbox$/i.test(n) ? "inbox" : /^(sent|sent items|sent messages|sent mail|gesendet)$/i.test(n) ? "sent" : /^drafts?$/i.test(n) ? "drafts" : /^(trash|deleted items|deleted messages|bin)$/i.test(n) ? "trash" : /^(junk|spam|junk e-?mail|bulk mail)$/i.test(n) ? "junk" : /^archives?$/i.test(n) ? "archive" : "");
  const folders = async (im) => { const r = await im.cmd("LIST \"\" \"*\""); const out = [];
    for (const t of r.un) { if (!/^LIST$/i.test(t[0])) continue; const fl = (t[1] || []).map(String), delim = str(t[2]) || "/", raw = str(t[3]), p = mutf7.dec(raw); if (fl.some((f) => /\\Noselect|\\NonExistent/i.test(f))) continue;
      const leaf = p.split(delim).pop(); let special = ""; for (const f of fl) if (SPECIAL[f]) special = SPECIAL[f]; if (!special) special = p.toUpperCase() === "INBOX" ? "inbox" : byName(leaf);
      out.push({ path: p, name: p.toUpperCase() === "INBOX" ? "Inbox" : leaf, delim, special, depth: p.split(delim).length - 1 - (/^\[Gmail\]/.test(p) ? 1 : 0) }); }
    return out; };
  const folderOf = async (im, special) => { const L = await folders(im); const f = L.find((x) => x.special === special); return f ? f.path : null; };
  const HEAD = "BODY.PEEK[HEADER.FIELDS (FROM TO CC SUBJECT DATE MESSAGE-ID CONTENT-TYPE CONTENT-TRANSFER-ENCODING)]";
  const row = (o) => { const head = str(o["BODY[HEADER.FIELDS (FROM TO CC SUBJECT DATE MESSAGE-ID CONTENT-TYPE CONTENT-TRANSFER-ENCODING)]"]), h = headers(head), fl = (o.FLAGS || []).map(String), ct = params(hval(h, "content-type"));
    return { uid: +o.UID, from: addrList(hval(h, "from"))[0] || { name: "", email: "" }, to: addrList((h.to || []).join(", ")), subject: words(enc8(hval(h, "subject"))), date: Date.parse(hval(h, "date")) || Date.parse(str(o.INTERNALDATE)) || 0,
      seen: fl.includes("\\Seen"), flagged: fl.includes("\\Flagged"), answered: fl.includes("\\Answered"), size: +o["RFC822.SIZE"] || 0, files: ct._ === "multipart/mixed",
      preview: o["BODY[TEXT]"] != null ? previewOf(head, str(o["BODY[TEXT]"])) : "" }; };
  const uidSet = (u) => { const L = (Array.isArray(u) ? u : [u]).map((x) => Math.round(+x)).filter((x) => x > 0); if (!L.length) throw new Error("Pick a message first."); return L.join(","); };

  api["GET /mail/accounts"] = async () => { const j = load(); return { accounts: j.accounts.map(pub), presets: Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, { name: v.name, help: v.help, link: v.link || "", none: !!v.none }])) }; };
  api["POST /mail/guess"] = async (b) => { const email = String(b.email || "").trim(), d = email.split("@")[1] || ""; if (FAKE && /nebulux\.test$/i.test(d)) { const f = await fakeUp(); return { service: "test", name: "Test mail", imap: ["127.0.0.1", f.imap, false], smtp: ["127.0.0.1", f.smtp, "none"], help: "A test mailbox." }; }
    const k = presetOf(email); if (k) { const p = PRESETS[k]; return { service: k, name: p.name, imap: p.imap || null, smtp: p.smtp || null, help: p.help, link: p.link || "", none: !!p.none }; }
    return { service: "", name: d, imap: ["imap." + d, 993, true], smtp: ["smtp." + d, 465, "ssl"], help: "Type the password for this email. If the service uses two-step sign-in, make an app password for it.", other: true }; };
  api["POST /mail/add"] = async (b) => {
    const email = String(b.email || "").trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("That email address doesn't look right.");
    const pass = String(b.pass || ""); if (!pass) throw new Error("Type the app password.");
    const g = await api["POST /mail/guess"]({ email }); if (g.none) throw new Error(g.help);
    const ok = (h) => Array.isArray(h) && typeof h[0] === "string" && /^[a-z0-9.-]+$/i.test(h[0]) && +h[1] > 0 && +h[1] < 65536;
    const imap = ok(b.imap) ? [b.imap[0], +b.imap[1], !!b.imap[2]] : g.imap, smtp = ok(b.smtp) ? [b.smtp[0], +b.smtp[1], ["ssl", "starttls", "none"].includes(b.smtp[2]) ? b.smtp[2] : "ssl"] : g.smtp;
    if (!FAKE && (!imap[2] || smtp[2] === "none")) throw new Error("Mail only uses safe connections. Pick SSL or STARTTLS.");
    const j = load(); if (j.accounts.some((x) => x.email.toLowerCase() === email.toLowerCase())) throw new Error("That account is already here.");
    // try it before keeping it: reading, then sending
    let user = String(b.user || email).trim(); const im = new Imap({ host: imap[0], port: imap[1], tls: imap[2] });
    await im.open(); try { await im.login(user, pass); } catch (e) { if (!e.auth || g.service !== "icloud" || b.user) { im.close(); throw e; } user = email.split("@")[0]; const im2 = new Imap({ host: imap[0], port: imap[1], tls: imap[2] }); await im2.open(); await im2.login(user, pass); im2.close(); } im.close();
    await smtpCheck({ host: smtp[0], port: smtp[1], tls: smtp[2], user, pass });
    const colors = ["#4f7cff", "#9b5cff", "#e0507a", "#22a06b", "#e08a1e", "#1aa3b8"];
    const a = { id: crypto.randomBytes(6).toString("hex"), name: String(b.name || "").trim().slice(0, 80) || email.split("@")[0], email, user, pass, imap, smtp, service: g.service, sentSaved: !!(PRESETS[g.service] || {}).sentSaved, color: colors[j.accounts.length % colors.length], added: Date.now() };
    j.accounts.push(a); save(j); return { account: pub(a) };
  };
  const smtpCheck = (o) => smtpSend(Object.assign({ check: true }, o), "", [], ""); // signs in to the sending server and stops
  api["POST /mail/remove"] = async (b) => { const j = load(); const n = j.accounts.length; j.accounts = j.accounts.filter((x) => x.id !== b.id); if (j.accounts.length === n) throw new Error("That mail account isn't here any more."); drop(b.id); save(j); fs.rmSync(path.join(CACHE, String(b.id).replace(/[^a-f0-9]/g, "")), { recursive: true, force: true }); return { ok: true }; };
  api["POST /mail/edit"] = async (b) => { const j = load(), a = j.accounts.find((x) => x.id === b.id); if (!a) throw new Error("That mail account isn't here any more."); if (typeof b.name === "string") a.name = b.name.trim().slice(0, 80) || a.name; if (typeof b.sig === "string") a.sig = b.sig.slice(0, 4000); if (typeof b.color === "string" && /^#[0-9a-f]{6}$/i.test(b.color)) a.color = b.color;
    if (typeof b.pass === "string" && b.pass) { const im = new Imap({ host: a.imap[0], port: a.imap[1], tls: a.imap[2] }); await im.open(); await im.login(a.user || a.email, b.pass); im.close(); a.pass = b.pass; drop(a.id); } save(j); return { account: pub(a) }; };

  api["POST /mail/folders"] = async (b) => withIm(b.id, async (im) => { const L = await folders(im); const want = L.filter((f) => f.special !== "all" && f.special !== "important" && f.special !== "starred").slice(0, 60);
    for (const f of want) { if (!/inbox|drafts|junk|archive/.test(f.special) && f.depth > 0 && want.length > 25) continue; try { const r = await im.cmd("STATUS ", q(mutf7.enc(f.path)), " (MESSAGES UNSEEN)"); const t = r.un.find((x) => /^STATUS$/i.test(x[0])); if (t) { const l = t[2] || []; for (let i = 0; i < l.length; i += 2) { if (/^UNSEEN$/i.test(l[i])) f.unread = +l[i + 1]; if (/^MESSAGES$/i.test(l[i])) f.total = +l[i + 1]; } } } catch (e) { /* skip that one */ } }
    const order = { inbox: 0, drafts: 2, sent: 3, archive: 4, junk: 5, trash: 6 }; L.sort((x, y) => (order[x.special] ?? 9) - (order[y.special] ?? 9) || x.path.localeCompare(y.path)); return { folders: L }; });
  api["POST /mail/list"] = async (b) => withIm(b.id, async (im) => {
    const box = String(b.folder || "INBOX"), info = await im.select(box), per = Math.min(100, Math.max(10, +b.per || 50)), page = Math.max(0, +b.page || 0);
    const hi = info.exists - page * per, lo = Math.max(1, hi - per + 1); if (hi < 1) return { total: info.exists, messages: [], more: false };
    const r = await im.cmd("FETCH " + lo + ":" + hi + " (UID FLAGS INTERNALDATE RFC822.SIZE " + HEAD + " BODY.PEEK[TEXT]<0.2400>)");
    const L = r.un.filter((t) => /^FETCH$/i.test(t[1])).map(fetchObj).filter((o) => o.UID).map(row).sort((x, y) => y.uid - x.uid);
    return { total: info.exists, messages: L, more: lo > 1, uidvalidity: info.uidvalidity }; });
  api["POST /mail/search"] = async (b) => withIm(b.id, async (im) => {
    const box = String(b.folder || "INBOX"), words_ = String(b.q || "").trim().slice(0, 200); if (!words_) return { messages: [] }; await im.select(box);
    const r = await im.cmd("UID SEARCH CHARSET UTF-8 OR OR SUBJECT ", q(words_), " FROM ", q(words_), " BODY ", q(words_)).catch(() => im.cmd("UID SEARCH OR SUBJECT ", q(words_), " FROM ", q(words_)));
    const uids = r.un.filter((t) => /^SEARCH$/i.test(t[0])).flatMap((t) => t.slice(1).map(Number)).sort((x, y) => y - x).slice(0, 80); if (!uids.length) return { messages: [] };
    const f = await im.cmd("UID FETCH " + uids.join(",") + " (UID FLAGS INTERNALDATE RFC822.SIZE " + HEAD + " BODY.PEEK[TEXT]<0.2400>)");
    return { messages: f.un.filter((t) => /^FETCH$/i.test(t[1])).map(fetchObj).filter((o) => o.UID).map(row).sort((x, y) => y.date - x.date) }; });
  // the whole message, kept for a while on this computer so attachments open without asking the server again
  const rawOf = async (im, a, box, uid) => { const info = await im.select(box), dir = path.join(CACHE, a.id), f = path.join(dir, crypto.createHash("sha1").update(box + "/" + info.uidvalidity + "/" + uid).digest("hex") + ".eml");
    try { return await fs.promises.readFile(f, "latin1"); } catch (e) { /* not kept yet */ }
    const s = await im.cmd("UID FETCH " + (+uid) + " (RFC822.SIZE)"); const so = s.un.filter((t) => /^FETCH$/i.test(t[1])).map(fetchObj)[0]; if (!so) throw new Error("That message isn't there any more."); if (+so["RFC822.SIZE"] > 40 * 1048576) throw new Error("That message is too big to open here.");
    const r = await im.cmd("UID FETCH " + (+uid) + " (BODY.PEEK[])"); const o = r.un.filter((t) => /^FETCH$/i.test(t[1])).map(fetchObj).find((x) => x["BODY[]"] != null); if (!o) throw new Error("That message isn't there any more.");
    const raw = str(o["BODY[]"]); try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); await fs.promises.writeFile(f + ".part", raw, { encoding: "latin1", mode: 0o600 }); fs.renameSync(f + ".part", f); trim(dir); } catch (e) { /* keeping it is only a speed-up */ } return raw; };
  const trim = (dir) => { try { const L = fs.readdirSync(dir).map((n) => ({ n, t: fs.statSync(path.join(dir, n)).mtimeMs })).sort((x, y) => y.t - x.t); L.slice(300).forEach((x) => fs.unlinkSync(path.join(dir, x.n))); } catch (e) { /* fine */ } };
  api["POST /mail/read"] = async (b) => withIm(b.id, async (im, a) => { const box = String(b.folder || "INBOX"), raw = await rawOf(im, a, box, b.uid), m = readMessage(raw);
    if (b.seen !== false) await im.cmd("UID STORE " + (+b.uid) + " +FLAGS.SILENT (\\Seen)").catch(() => {}); return Object.assign(m, { uid: +b.uid }); });
  api["POST /mail/flag"] = async (b) => withIm(b.id, async (im) => { await im.select(String(b.folder || "INBOX")); const fl = { seen: "\\Seen", flagged: "\\Flagged", answered: "\\Answered" }[b.flag]; if (!fl) throw new Error("Bad flag.");
    await im.cmd("UID STORE " + uidSet(b.uids) + (b.on === false ? " -" : " +") + "FLAGS.SILENT (" + fl + ")"); return { ok: true }; });
  const moveIn = async (im, box, set, to) => { await im.select(box); if (im.caps.has("MOVE")) return im.cmd("UID MOVE " + set + " ", q(mutf7.enc(to)));
    await im.cmd("UID COPY " + set + " ", q(mutf7.enc(to))); await im.cmd("UID STORE " + set + " +FLAGS.SILENT (\\Deleted)"); return im.cmd(im.caps.has("UIDPLUS") ? "UID EXPUNGE " + set : "EXPUNGE"); };
  api["POST /mail/move"] = async (b) => withIm(b.id, async (im) => { const box = String(b.folder || "INBOX"); let to = String(b.to || "");
    if (/^(archive|trash|junk|inbox)$/.test(to)) { const p = to === "inbox" ? "INBOX" : await folderOf(im, to); if (!p) { if (to === "archive") { await im.cmd("CREATE ", q("Archive")).catch(() => {}); to = "Archive"; } else throw new Error("This account has no " + to + " folder."); } else to = p; }
    if (!to || to === box) return { ok: true }; await moveIn(im, box, uidSet(b.uids), to); im.box = null; return { ok: true, to }; });
  api["POST /mail/delete"] = async (b) => withIm(b.id, async (im) => { const box = String(b.folder || "INBOX"), set = uidSet(b.uids), trash = await folderOf(im, "trash");
    if (trash && trash !== box && !b.forever) { await moveIn(im, box, set, trash); im.box = null; return { ok: true, to: trash }; }
    await im.select(box); await im.cmd("UID STORE " + set + " +FLAGS.SILENT (\\Deleted)"); await im.cmd(im.caps.has("UIDPLUS") ? "UID EXPUNGE " + set : "EXPUNGE"); im.box = null; return { ok: true, gone: true }; });
  api["POST /mail/folder-new"] = async (b) => withIm(b.id, async (im) => { const n = String(b.name || "").trim().replace(/[\r\n"\\]/g, "").slice(0, 60); if (!n) throw new Error("Give the folder a name."); await im.cmd("CREATE ", q(mutf7.enc(n))); await im.cmd("SUBSCRIBE ", q(mutf7.enc(n))).catch(() => {}); return { ok: true, path: n }; });

  // attachments: saved to Downloads (or opened from a private copy)
  const DL = () => path.join(HOME, "Downloads");
  const freeName = (dir, name) => { name = String(name || "file").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").replace(/^\.+/, "").slice(0, 150) || "file"; const ext = path.extname(name), base = name.slice(0, name.length - ext.length); let p = path.join(dir, name), k = 2; while (fs.existsSync(p)) p = path.join(dir, base + " (" + k++ + ")" + ext); return p; };
  api["POST /mail/save"] = async (b) => withIm(b.id, async (im, a) => { const raw = await rawOf(im, a, String(b.folder || "INBOX"), b.uid), root = mimeTree(raw), m = readMessage(raw);
    const parts = b.part === "all" ? m.files : m.files.filter((f) => f.part === String(b.part)); if (!parts.length) throw new Error("That attachment isn't in the message.");
    const dir = b.to && safe ? safe(b.to) : DL(); fs.mkdirSync(dir, { recursive: true }); const saved = [];
    for (const f of parts) { const n = partOf(root, f.part); if (!n) continue; const data = f.type === "message/rfc822" ? Buffer.from(n.raw || "", "latin1") : bodyBuf(n.raw || "", hval(n.h, "content-transfer-encoding")); const p = freeName(dir, f.name); await fs.promises.writeFile(p, data); saved.push(p); }
    return { paths: saved, path: saved[0] }; });

  // sending
  const mimeOf = (n) => ({ pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", txt: "text/plain", html: "text/html", csv: "text/csv", zip: "application/zip", mp3: "audio/mpeg", mp4: "video/mp4", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ics: "text/calendar" }[path.extname(n).slice(1).toLowerCase()] || "application/octet-stream");
  const cleanAddrs = (L) => (Array.isArray(L) ? L : []).map((x) => (typeof x === "string" ? addrList(x)[0] : x)).filter((x) => x && /^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]+$/.test(x.email)).map((x) => ({ name: String(x.name || "").replace(/[\r\n<>]/g, "").slice(0, 100), email: x.email })).slice(0, 100);
  api["POST /mail/send"] = async (b) => { const a = acc(b.id), to = cleanAddrs(b.to), cc = cleanAddrs(b.cc), bcc = cleanAddrs(b.bcc); if (!to.length && !cc.length && !bcc.length) throw new Error("Add someone to send it to.");
    const files = []; let total = 0; for (const p0 of (b.files || []).slice(0, 30)) { const p = safe ? safe(p0) : p0; const st = fs.statSync(p); if (!st.isFile()) continue; total += st.size; if (total > 24 * 1048576) throw new Error("Attachments can be up to 24 MB in all. Share big files with a link instead."); files.push({ name: path.basename(p), type: mimeOf(p), data: await fs.promises.readFile(p) }); }
    if (b.fwd && b.fwd.uid && Array.isArray(b.fwd.files) && b.fwd.files.length) { const want = new Set(b.fwd.files.map(String)); await withIm(a.id, async (im) => { const raw = await rawOf(im, a, String(b.fwd.folder || "INBOX"), b.fwd.uid), root = mimeTree(raw), m = readMessage(raw);
      for (const fl of m.files) { if (!want.has(fl.name)) continue; const n = partOf(root, fl.part); if (!n) continue; const data = fl.type === "message/rfc822" ? Buffer.from(n.raw || "", "latin1") : bodyBuf(n.raw || "", hval(n.h, "content-transfer-encoding")); total += data.length; if (total > 24 * 1048576) throw new Error("Attachments can be up to 24 MB in all."); files.push({ name: fl.name, type: fl.type, data }); } }); }
    const html = String(b.html || "").slice(0, 2e6), text = String(b.text || toText(html)).slice(0, 1e6);
    const msg = buildMessage({ from: { name: a.name, email: a.email }, to, cc, subject: String(b.subject || "").replace(/[\r\n]+/g, " ").slice(0, 400), html: "<!DOCTYPE html><html><body>" + html + "</body></html>", text, files, inReplyTo: /^<[^<>\s]+>$/.test(b.inReplyTo || "") ? b.inReplyTo : "", references: String(b.references || "").replace(/[\r\n]+/g, " ").slice(0, 2000) });
    await smtpSend({ host: a.smtp[0], port: a.smtp[1], tls: a.smtp[2], user: a.user || a.email, pass: a.pass }, a.email, [...to, ...cc, ...bcc].map((x) => x.email), msg.raw);
    let kept = a.sentSaved; if (!kept) { try { await withIm(a.id, async (im) => { const sent = await folderOf(im, "sent"); if (sent) { await im.cmd("APPEND ", q(mutf7.enc(sent)), " (\\Seen) ", { lit: Buffer.from(msg.raw, "latin1") }); kept = true; } }); } catch (e) { /* sent anyway */ } }
    if (b.replyTo && b.replyTo.uid) { try { await api["POST /mail/flag"]({ id: a.id, folder: b.replyTo.folder, uids: [b.replyTo.uid], flag: "answered", on: true }); } catch (e) { /* fine */ } }
    return { ok: true, kept, messageId: msg.id }; };

  // new mail: a quiet look at each Inbox every few minutes
  const last = new Map(); let busy = false;
  const check = async (loud) => { if (busy) return { accounts: [] }; busy = true; const out = [];
    try { for (const a of load().accounts) { try { const r = await withIm(a.id, async (im) => { const s = await im.cmd("STATUS INBOX (UIDNEXT UNSEEN MESSAGES)"); const t = s.un.find((x) => /^STATUS$/i.test(x[0])); const l = (t && t[2]) || []; const v = {}; for (let i = 0; i < l.length; i += 2) v[String(l[i]).toUpperCase()] = +l[i + 1]; return v; });
      const prev = last.get(a.id); last.set(a.id, r.UIDNEXT); let fresh = [];
      if (prev && r.UIDNEXT > prev) { fresh = await withIm(a.id, async (im) => { await im.select("INBOX"); const f = await im.cmd("UID FETCH " + prev + ":* (UID FLAGS " + HEAD + ")"); im.box = null; return f.un.filter((t) => /^FETCH$/i.test(t[1])).map(fetchObj).filter((o) => +o.UID >= prev).map(row).filter((m) => !m.seen).slice(-5); }); }
      out.push({ id: a.id, unread: r.UNSEEN || 0, fresh: fresh.map((m) => ({ uid: m.uid, from: m.from.name || m.from.email, subject: m.subject })) });
      if (fresh.length && loud !== false) event({ mail: { id: a.id, email: a.email, unread: r.UNSEEN || 0, fresh: out[out.length - 1].fresh } }); } catch (e) { out.push({ id: a.id, error: e.message }); } } }
    finally { busy = false; } return { accounts: out }; };
  api["POST /mail/check"] = async (b) => check(b.quiet ? false : true);
  setInterval(() => { if (load().accounts.length) check().catch(() => {}); }, FAKE ? 60000 : 180000).unref();
  if (FAKE) api["POST /fake/mail"] = async (b) => { const f = await fakeUp(); return f.deliver(b || {}); };
  if (FAKE) api["POST /fake/mail-reset"] = async () => { const f = await fakeUp(); f.reset(); conns.forEach((c, id) => drop(id)); last.clear(); return { ok: true }; };
  return { readMessage, buildMessage, tokens, completeAt, mutf7 };
};
module.exports.parts = { readMessage, buildMessage, tokens, completeAt, mutf7, addrList, words, previewOf, smtpSend, Imap };
