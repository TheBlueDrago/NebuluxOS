// Nebulux OS system helper: a small test mail server (IMAP and SMTP on 127.0.0.1), only for FAKE mode and tests (4.9.7).
// It speaks enough of both to try Mail from end to end: signing in, folders, lists, reading, flags, moving, searching,
// saving to Sent and sending. The mailbox is ada@nebulux.test with the password nebula1.
"use strict";
const net = require("net");
const { tokens, completeAt, mutf7 } = require("./mail.js").parts;
const USER = "ada@nebulux.test", PASS = "nebula1";
const day = 864e5, now = () => Date.now();
const b64 = (s) => Buffer.from(s, "utf8").toString("base64").replace(/.{76}/g, "$&\r\n");
const PNG = "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAKklEQVR4nGNkYPj/n4GBgYGJgUIwasCoAaMGjBowasCoAaMGjBowasCoAQBQvwIfmP7l7gAAAABJRU5ErkJggg==";
function seed() {
  const t = now(), d = (ms) => new Date(t - ms).toUTCString().replace("GMT", "+0000");
  const plain = (from, subj, when, body, extra = "") => `From: ${from}\r\nTo: Ada <${USER}>\r\nSubject: ${subj}\r\nDate: ${d(when)}\r\nMessage-ID: <${Math.random().toString(36).slice(2)}@test>\r\n${extra}MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n${body}\r\n`;
  const L = [], early = t - new Date(t).setHours(0, 0, 0, 0), h2 = Math.min(2 * 3600e3, early * 0.6), m20 = Math.min(20 * 60e3, early * 0.3); // (these two are from today, just after midnight too)
  L.push({ box: "INBOX", flags: [], when: 40 * day, raw: plain("Nebulux News <news@nebulux.test>", "Your space photo of the month", 40 * day, "Here is this month's photo. See you next month!") });
  L.push({ box: "INBOX", flags: ["\\Seen"], when: 9 * day, raw: plain("\"Hopper, Grace\" <grace@nebulux.test>", "Notes from Tuesday", 9 * day, "Hi Ada,\r\n\r\nThe notes from Tuesday are below.\r\n\r\n- Start at 9\r\n- Bring the slides\r\n\r\nGrace") });
  L.push({ box: "INBOX", flags: ["\\Seen", "\\Flagged"], when: 3 * day, raw: `From: Grace Hopper <grace@nebulux.test>\r\nTo: Ada <${USER}>\r\nCc: Alan <alan@nebulux.test>\r\nSubject: The trip plan, with the map\r\nDate: ${d(3 * day)}\r\nMessage-ID: <trip@test>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="MIX"\r\n\r\n--MIX\r\nContent-Type: multipart/alternative; boundary="ALT"\r\n\r\n--ALT\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nThe plan is attached, and the map too.\r\n--ALT\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<p>The <b>plan</b> is attached, and the map too. Caf=C3=A9 at noon.</p>\r\n--ALT--\r\n--MIX\r\nContent-Type: text/plain; name="plan.txt"\r\nContent-Disposition: attachment; filename="plan.txt"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64("Day 1: the museum\nDay 2: the park\n")}\r\n--MIX\r\nContent-Type: image/png; name="map.png"\r\nContent-Disposition: attachment; filename="map.png"\r\nContent-Transfer-Encoding: base64\r\n\r\n${PNG}\r\n--MIX--\r\n` });
  L.push({ box: "INBOX", flags: [], when: 26 * 3600e3, raw: `From: =?UTF-8?B?${Buffer.from("Zoë from Café Luna").toString("base64")}?= <zoe@nebulux.test>\r\nTo: ${USER}\r\nSubject: =?UTF-8?Q?Your_table_is_ready_=E2=80=94_see_you_soon?=\r\nDate: ${d(26 * 3600e3)}\r\nMessage-ID: <luna@test>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/related; boundary="REL"\r\n\r\n--REL\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n<html><body><h2 style="color:#7a3">Café Luna</h2><img src="cid:logo1" alt="logo"><p>Your table for two is ready at 7. <a href="https://www.example.com/menu">See the menu</a></p><img src="https://www.example.com/track.png" width="1" height="1"><script>alert(1)</script></body></html>\r\n--REL\r\nContent-Type: image/png\r\nContent-ID: <logo1>\r\nContent-Transfer-Encoding: base64\r\n\r\n${PNG}\r\n--REL--\r\n` });
  L.push({ box: "INBOX", flags: [], when: h2, raw: plain("Alan <alan@nebulux.test>", "Chess on Saturday?", h2, "Are you free for chess on Saturday? I'll bring the board.") });
  L.push({ box: "INBOX", flags: [], when: m20, raw: plain("Nebulux Store <store@nebulux.test>", "3 apps you might like", m20, "New this week in the Store: a piano, a star map and a recipe book.", "List-Unsubscribe: <https://www.example.com/unsub>\r\n") });
  L.push({ box: "Sent", flags: ["\\Seen"], when: 5 * day, raw: plain(`Ada <${USER}>`, "Re: Notes from Tuesday", 5 * day, "Thanks Grace!").replace(`To: Ada <${USER}>`, "To: Grace Hopper <grace@nebulux.test>") });
  L.push({ box: "Junk", flags: [], when: 1 * day, raw: plain("Prize Desk <win@nebulux.test>", "You won a prize!!!", 1 * day, "Click here to claim.") });
  L.push({ box: "Family", flags: ["\\Seen"], when: 12 * day, raw: plain("Mom <mom@nebulux.test>", "Dinner on Sunday", 12 * day, "Dinner is at 6 on Sunday. Love, Mom") });
  return L;
}
function start() {
  const boxes = { INBOX: [], Sent: [], Drafts: [], Trash: [], Junk: [], Archive: [], Family: [] }, special = { Sent: "\\Sent", Drafts: "\\Drafts", Trash: "\\Trash", Junk: "\\Junk", Archive: "\\Archive" };
  const next = {}; Object.keys(boxes).forEach((k) => (next[k] = 1));
  const add = (box, raw, flags, date) => { if (!boxes[box]) { boxes[box] = []; next[box] = 1; } const m = { uid: next[box]++, raw: Buffer.from(raw, "utf8").toString("latin1"), flags: new Set(flags || []), date: date || now() }; boxes[box].push(m); return m; };
  seed().sort((a, b) => b.when - a.when).forEach((m) => add(m.box, m.raw, m.flags, now() - m.when));
  const sent = [];
  const imap = net.createServer((sock) => {
    sock.setEncoding("latin1"); let buf = "", sel = null, authed = false; const w = (s) => sock.write(s, "latin1");
    w("* OK [CAPABILITY IMAP4rev1 LITERAL+ UIDPLUS MOVE SPECIAL-USE] Nebulux test mail ready\r\n");
    const set = (spec, L, byUid) => { const out = new Set(), max = byUid ? Math.max(0, ...L.map((m) => m.uid)) : L.length; for (const part of spec.split(",")) { const [a, b] = part.split(":"); const lo = a === "*" ? max : +a, hi = b === undefined ? lo : b === "*" ? max : +b; for (let i = Math.min(lo, hi); i <= Math.max(lo, hi); i++) out.add(i); }
      return L.map((m, i) => ({ m, seq: i + 1 })).filter((x) => out.has(byUid ? x.m.uid : x.seq)); };
    const head = (raw) => { const i = raw.indexOf("\r\n\r\n"); return i < 0 ? raw : raw.slice(0, i + 2); }, text = (raw) => { const i = raw.indexOf("\r\n\r\n"); return i < 0 ? "" : raw.slice(i + 4); };
    const lit = (s) => "{" + s.length + "}\r\n" + s;
    const fetch = (x, items, byUid) => { const m = x.m, L = []; const want = items.toUpperCase(); if (byUid || /UID/.test(want)) L.push("UID " + m.uid);
      if (/FLAGS/.test(want)) L.push("FLAGS (" + [...m.flags].join(" ") + ")"); if (/INTERNALDATE/.test(want)) L.push("INTERNALDATE \"" + new Date(m.date).toUTCString() + "\""); if (/RFC822\.SIZE/.test(want)) L.push("RFC822.SIZE " + m.raw.length);
      const hf = /BODY(?:\.PEEK)?\[HEADER\.FIELDS \(([^)]*)\)\]/i.exec(items); if (hf) { const names = hf[1].toLowerCase().split(" "); const h = head(m.raw).replace(/\r\n[ \t]+/g, (s) => s).split(/\r\n(?![ \t])/).filter((l) => names.includes(l.split(":")[0].toLowerCase())).join("\r\n") + "\r\n\r\n"; L.push("BODY[HEADER.FIELDS (" + hf[1] + ")] " + lit(h)); }
      const tx = /BODY(?:\.PEEK)?\[TEXT\](?:<(\d+)\.(\d+)>)?/i.exec(items); if (tx) { const s = text(m.raw).substr(+(tx[1] || 0), tx[2] ? +tx[2] : undefined); L.push("BODY[TEXT]" + (tx[1] ? "<" + tx[1] + ">" : "") + " " + lit(s)); }
      if (/BODY(?:\.PEEK)?\[\]/i.test(items)) { L.push("BODY[] " + lit(m.raw)); if (!/PEEK/i.test(items)) m.flags.add("\\Seen"); }
      return "* " + x.seq + " FETCH (" + L.join(" ") + ")\r\n"; };
    const run = (r) => {
      const t = tokens(r), tag = t[0], cmd = String(t[1] || "").toUpperCase(), ok = (s) => w(tag + " OK " + (s || "done") + "\r\n"), no = (s) => w(tag + " NO " + s + "\r\n"); const arg = (i) => (t[i] && typeof t[i] === "object" && !Array.isArray(t[i]) ? t[i].q : t[i]);
      try {
        if (cmd === "CAPABILITY") { w("* CAPABILITY IMAP4rev1 LITERAL+ UIDPLUS MOVE SPECIAL-USE\r\n"); return ok(); }
        if (cmd === "NOOP") return ok(); if (cmd === "LOGOUT") { w("* BYE\r\n"); ok(); return sock.end(); }
        if (cmd === "LOGIN") { if (arg(2) === USER && arg(3) === PASS) { authed = true; return ok("[CAPABILITY IMAP4rev1 LITERAL+ UIDPLUS MOVE SPECIAL-USE] signed in"); } return no("[AUTHENTICATIONFAILED] Invalid credentials"); }
        if (!authed) return w(tag + " BAD sign in first\r\n");
        if (cmd === "LIST") { Object.keys(boxes).forEach((k) => w("* LIST (\\HasNoChildren" + (special[k] ? " " + special[k] : "") + ") \"/\" \"" + mutf7.enc(k) + "\"\r\n")); return ok(); }
        if (cmd === "SUBSCRIBE") return ok();
        if (cmd === "CREATE") { const n = mutf7.dec(arg(2)); if (boxes[n]) return no("[ALREADYEXISTS] there"); boxes[n] = []; next[n] = 1; return ok(); }
        if (cmd === "STATUS") { const n = mutf7.dec(arg(2)), L = boxes[n]; if (!L) return no("[NONEXISTENT] no such folder"); w("* STATUS \"" + arg(2) + "\" (MESSAGES " + L.length + " UNSEEN " + L.filter((m) => !m.flags.has("\\Seen")).length + " UIDNEXT " + next[n] + ")\r\n"); return ok(); }
        if (cmd === "SELECT" || cmd === "EXAMINE") { const n = mutf7.dec(arg(2)); if (!boxes[n]) return no("[NONEXISTENT] no such folder"); sel = n; w("* " + boxes[n].length + " EXISTS\r\n* 0 RECENT\r\n* OK [UIDVALIDITY 7] ok\r\n* OK [UIDNEXT " + next[n] + "] ok\r\n"); return ok("[READ-WRITE] selected"); }
        if (cmd === "APPEND") { const n = mutf7.dec(arg(2)); if (!boxes[n]) return no("[TRYCREATE] no such folder"); const fl = Array.isArray(t[3]) ? t[3].map(String) : []; const raw = arg(t.length - 1); const m = add(n, "", fl); m.raw = raw; return ok("[APPENDUID 7 " + m.uid + "] saved"); }
        if (!sel) return w(tag + " BAD select a folder first\r\n");
        const L = boxes[sel]; let uid = false, c = cmd, i = 2; if (c === "UID") { uid = true; c = String(t[2]).toUpperCase(); i = 3; }
        if (c === "FETCH") { const items = r.slice(r.indexOf(String(t[i])) + String(t[i]).length).trim(); set(String(t[i]), L, uid).forEach((x) => w(fetch(x, items, uid))); return ok(); }
        if (c === "STORE") { const how = String(t[i + 1]).toUpperCase(), fl = (t[i + 2] || []).map(String); set(String(t[i]), L, uid).forEach((x) => { if (how.startsWith("+")) fl.forEach((f) => x.m.flags.add(f)); else if (how.startsWith("-")) fl.forEach((f) => x.m.flags.delete(f)); else x.m.flags = new Set(fl); if (!/SILENT/.test(how)) w("* " + x.seq + " FETCH (UID " + x.m.uid + " FLAGS (" + [...x.m.flags].join(" ") + "))\r\n"); }); return ok(); }
        if (c === "COPY" || c === "MOVE") { const to = mutf7.dec(arg(i + 1)); if (!boxes[to]) return no("[TRYCREATE] no such folder"); const S = set(String(t[i]), L, uid); S.forEach((x) => add(to, "", [...x.m.flags].filter((f) => f !== "\\Deleted"), x.m.date).raw = x.m.raw);
          if (c === "MOVE") { S.map((x) => x.seq).sort((a, b) => b - a).forEach((q) => { w("* " + q + " EXPUNGE\r\n"); L.splice(q - 1, 1); }); } return ok(); }
        if (c === "EXPUNGE") { const only = uid && t[i] ? new Set(set(String(t[i]), L, true).map((x) => x.m.uid)) : null; for (let k = L.length - 1; k >= 0; k--) if (L[k].flags.has("\\Deleted") && (!only || only.has(L[k].uid))) { w("* " + (k + 1) + " EXPUNGE\r\n"); L.splice(k, 1); } return ok(); }
        if (c === "SEARCH") { const words = t.slice(i).map((x) => (x && typeof x === "object" && !Array.isArray(x) ? x.q : null)).filter(Boolean).map((s) => Buffer.from(s, "latin1").toString("utf8").toLowerCase());
          const hits = L.filter((m) => { const hay = Buffer.from(m.raw, "latin1").toString("utf8").toLowerCase(); return !words.length || words.some((x) => hay.includes(x)); }); w("* SEARCH" + hits.map((m) => " " + (uid ? m.uid : L.indexOf(m) + 1)).join("") + "\r\n"); return ok(); }
        return w(tag + " BAD not here\r\n");
      } catch (e) { w(tag + " BAD " + e.message + "\r\n"); }
    };
    sock.on("data", (d) => { buf += d; for (;;) { const end = completeAt(buf); if (end < 0) return; const r = buf.slice(0, end); buf = buf.slice(end); run(r); } });
    sock.on("error", () => {});
  });
  const smtp = net.createServer((sock) => {
    sock.setEncoding("latin1"); let buf = "", data = null, from = "", to = [], authed = false; const w = (s) => sock.write(s + "\r\n", "latin1");
    w("220 nebulux.test test mail");
    sock.on("data", (d) => { buf += d; let i;
      while (data === null && (i = buf.indexOf("\r\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); const c = l.slice(0, 4).toUpperCase();
        if (c === "EHLO" || c === "HELO") { w("250-nebulux.test\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME"); }
        else if (c === "AUTH") { const p = Buffer.from(l.split(" ")[2] || "", "base64").toString("utf8").split("\0"); if (p[1] === USER && p[2] === PASS) { authed = true; w("235 ok"); } else w("535 5.7.8 Username and Password not accepted"); }
        else if (c === "MAIL") { if (!authed) { w("530 sign in first"); continue; } from = (/<([^>]*)>/.exec(l) || [])[1] || ""; to = []; if (!from) w("501 5.1.7 bad sender address"); else w("250 ok"); }
        else if (c === "RCPT") { const a = (/<([^>]*)>/.exec(l) || [])[1] || ""; if (/@/.test(a)) { to.push(a); w("250 ok"); } else w("553 bad address"); }
        else if (c === "DATA") { if (!to.length) { w("503 no one to send to"); continue; } data = ""; w("354 go on"); }
        else if (c === "QUIT") { w("221 bye"); sock.end(); }
        else if (c === "RSET" || c === "NOOP") w("250 ok"); else w("502 not here"); }
      if (data !== null) { data += buf; buf = ""; const e = data.indexOf("\r\n.\r\n"); if (e >= 0) { const raw = data.slice(0, e + 2).replace(/^\.\./gm, "."); buf = data.slice(e + 5); data = null; sent.push({ from, to, raw }); if (to.includes(USER)) add("INBOX", Buffer.from(raw, "latin1").toString("utf8"), []); w("250 2.0.0 sent"); sock.emit("data", ""); } } });
    sock.on("error", () => {});
  });
  return new Promise((res) => imap.listen(0, "127.0.0.1", () => smtp.listen(0, "127.0.0.1", () => {
    imap.unref(); smtp.unref();
    res({ imap: imap.address().port, smtp: smtp.address().port, sent,
      deliver: (b) => { const subj = String(b.subject || "Hello"), from = String(b.from || "Alan <alan@nebulux.test>"); const m = add("INBOX", `From: ${from}\r\nTo: ${USER}\r\nSubject: ${subj}\r\nDate: ${new Date().toUTCString()}\r\nMessage-ID: <${Math.random().toString(36).slice(2)}@test>\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n${String(b.text || "Hi!")}\r\n`, []); return { ok: true, uid: m.uid }; },
      reset: () => { Object.keys(boxes).forEach((k) => { boxes[k].length = 0; next[k] = 1; }); seed().sort((a, b) => b.when - a.when).forEach((m) => add(m.box, m.raw, m.flags, now() - m.when)); sent.length = 0; } });
  })));
}
module.exports = { start, USER, PASS };
