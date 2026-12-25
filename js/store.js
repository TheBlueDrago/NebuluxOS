// Nebulux OS: storage and accounts. Everything is kept on the computer's drive (and in this browser's own storage), with a
// copy in memory, so the OS still works for the visit if the browser blocks storage. Passwords are never stored: only a
// salted PBKDF2 hash.
"use strict";
// Test browsers (headless, or driven by a test tool) never speak, so Narrator and Read aloud stay silent while tests run.
if (typeof navigator !== "undefined" && (navigator.webdriver || /Headless/.test(navigator.userAgent)) && window.speechSynthesis) try { const q = () => {}; window.speechSynthesis.speak = q; if (window.SpeechSynthesis) SpeechSynthesis.prototype.speak = q; } catch (e) { /* read-only */ }
window.NX = window.NX || {};
// 5.1: a time that never jumps, for everything that asks "how long ago?". The computer's clock is set right when the internet comes (by hours,
// when Windows keeps it), and what measured with it was over at once then, or stopped working for as long: no menu came in front of a program
// any more. Time asleep counts too (tickOn: native.js). And fresh: is a stored answer still new, also one from when the clock was wrong?
{ let slept = 0; NX.tick = () => performance.timeOrigin + performance.now() + slept; NX.tickOn = (ms) => { slept += ms; }; NX.fresh = (at, ms) => Math.abs(Date.now() - at) < ms; }
// 4.8.3: one shared sound system for the chime, beeps and key sounds. Starting it takes a moment, so it is started
// while the computer is idle (on the sign-in screen) instead of freezing the desktop when the first sound plays.
NX.audio = () => { if (!NX._ac) { try { NX._ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (NX._ac.state === "suspended") NX._ac.resume().catch(() => {}); return NX._ac; };
setTimeout(() => (window.requestIdleCallback || ((f) => setTimeout(f, 50)))(() => { if (!NX._ac) try { NX._ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }, { timeout: 4000 }), 2500);
(function () {
  const PRE = "nxos:";
  // ---------- where things are saved (5.1) ----------
  // Every value is kept as text in memory and saved from there. On the real Nebulux OS it goes to files on the drive
  // (system/helper/state.js): no size limit, safe when the power is cut, and with a copy of every day. The browser
  // engine's own storage keeps a second copy, which is also what Nebulux OS in a normal browser tab uses. That storage
  // holds about 5 MB. Before 5.1, going over that made every later change silently disappear.
  const W = window.NX_NATIVE && window.NX_NATIVE.store && window.NX_NATIVE.store.base ? window.NX_NATIVE : null, ROOM = 4.5e6;
  const T = new Map(), U = new Map(); // T: the text of each value. U: each account's app data (id → name → text)
  const L1 = { get(k) { try { return localStorage.getItem(PRE + k); } catch (e) { return null; } }, del(k) { try { localStorage.removeItem(PRE + k); } catch (e) { /* blocked */ } },
    set(k, v) { try { localStorage.setItem(PRE + k, v); return true; } catch (e) { return false; } } };
  const print = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return s.length + "." + (h >>> 0).toString(36); };
  // The two copies carry a number that goes up with every change, so the newer one is known. A value in the browser's
  // copy with another fingerprint than the one noted here was written by an older Nebulux OS (after going back to it).
  const M = (() => { if (W) try { const m = JSON.parse(L1.get("~st") || "null"); if (m && m.h && m.out) return m; } catch (e) { /* new */ } return { h: {}, out: {} }; })();
  let ver = Object.values(M.h).reduce((a, x) => Math.max(a, +x[1] || 0), W ? +W.store.q || 0 : 0); const V = {};
  const HEAD = () => ({ "x-nx": W.token, "Content-Type": "application/json" });
  const ask = (path, body) => { const x = new XMLHttpRequest(); x.open("POST", "/api" + path, false); for (const [k, v] of Object.entries(HEAD())) x.setRequestHeader(k, v); x.send(JSON.stringify(body)); if (x.status !== 200) throw new Error("The helper didn't answer."); return JSON.parse(x.responseText); };
  const long = (u, k) => { try { return ask("/store/long", { u, k }).text; } catch (e) { return null; } };
  // one value, from the drive or the browser's copy, whichever is newer: [the text, whether the drive still needs it]
  const pick = (k, disk, dq) => { const s = L1.get(k), r = M.h[k]; if (s == null) return [disk, false]; const same = !!r && r[0] === print(s); return !same && (disk != null || !r) || (same && r[1] > dq) || (!same && disk == null) ? [s, disk !== s] : [disk, false]; };

  // -- saving to the drive: everything that changed, a moment later, all together --
  const dk = new Map(); let dkT = null, dkBusy = null, dkNow = null, dkFails = 0, savedAt = 0; const SLOW = /^(batt-log|family-used|d:(screen-time|app-use|mp-pos|pod-pos|backup-last))$/;
  const away = new Set(); // accounts whose files couldn't be read this time: nothing is written over them
  const toDisk = (u, k) => { if (!W || away.has(u)) return; dk.set(u + "\n" + k, [u, k]); const t = textOf(u, k), n = typeof t === "string" ? t.length : 0, wait = SLOW.test(k) ? 30000 : k === "d:open-now" ? 2500 : n > 2e6 ? 8000 : n > 25e4 ? 3000 : 350;
    if (dkT && dkT.at <= NX.tick() + wait) return; if (dkT) clearTimeout(dkT.t); dkT = { at: NX.tick() + wait, t: setTimeout(sendDisk, wait) }; };
  const textOf = (u, k) => { if (k === "*") return null; if (!u) return T.has(k) ? T.get(k) : null; if (!k.startsWith("d:")) { const v = T.get(k + ":" + u); return v == null ? null : v; } const m = U.get(u), v = m && m.get(k.slice(2)); return v === undefined ? null : v; };
  const pack = (list) => JSON.stringify({ q: ver, c: list.map(([u, k]) => [u, k, textOf(u, k)]).filter((x) => x[2] === null || typeof x[2] === "string") }); // (a long value nobody has read yet hasn't changed)
  async function sendDisk() {
    if (dkT) clearTimeout(dkT.t); dkT = null; if (dkBusy) { await dkBusy.catch(() => {}); return dk.size ? sendDisk() : undefined; } if (!dk.size) return;
    const list = dkNow = [...dk.values()]; dk.clear();
    const send = NX.tellHelper || ((m, p, body) => fetch("/api" + p, { method: m, headers: HEAD(), body, cache: "no-store" }).then(async (r) => [r.status, await r.text()])); // (over the page's own line, so a drive that hangs doesn't hold it up: native.js)
    dkBusy = send("POST", "/store/save", pack(list)).then(([code, text]) => { if (code === 200) return; let j = null; try { j = JSON.parse(text); } catch (e) { /* no words */ } throw new Error((j && j.error) || "The drive didn't answer."); });
    try { await dkBusy; savedAt = Date.now(); if (dkFails) { const n = dkFails; dkFails = 0; document.dispatchEvent(new CustomEvent("nx:saved", { detail: { tries: n } })); } }
    catch (e) { for (const x of list) if (!dk.has(x[0] + "\n" + x[1])) dk.set(x[0] + "\n" + x[1], x); dkFails++; document.dispatchEvent(new CustomEvent("nx:nosave", { detail: { why: e.message, tries: dkFails } })); }
    finally { dkBusy = dkNow = null; }
    if (dk.size && !dkT) { const wait = dkFails ? Math.min(60000, 1500 * 2 ** Math.min(dkFails, 6)) : 350; dkT = { at: NX.tick() + wait, t: setTimeout(sendDisk, wait) }; }
  }

  // -- the browser's copy --
  const noteAll = () => L1.set("~st", JSON.stringify(M));
  const note = (k, s) => { if (!W) return; if (s == null) delete M.h[k]; else M.h[k] = [print(s), V[k] || ver]; noteAll(); };
  const full = (names) => { if (!W) document.dispatchEvent(new CustomEvent("nx:nosave", { detail: { why: "browser", names, tries: 1 } })); };
  const local = (k) => { const s = T.get(k); if (s == null) L1.del(k); else if ((W && s.length > 1.5e6) || !L1.set(k, s)) { if (W) { L1.del(k); note(k, null); } return full([k]); } note(k, s); }; // (too long for the browser's copy: the drive has it)
  const blobs = new Set(); let blT = 0;
  function saveBlob(id) {
    const m = U.get(id), k = "data:" + id; if (!m) return; const out = new Set([...m].filter((x) => typeof x[1] !== "string").map((x) => x[0]));
    if (!m.size) { L1.del(k); note(k, null); return; }
    const put = () => { const s = "{" + [...m].filter((x) => !out.has(x[0])).map(([n, t]) => JSON.stringify(n) + ":" + t).join(",") + "}"; if (s.length > ROOM || !L1.set(k, s)) return false; if (W) M.out[id] = [...out]; note(k, s); return true; };
    if (put()) return; const left = []; // the longest values are left out until the rest fits
    for (const [n] of [...m].filter((x) => typeof x[1] === "string").sort((a, b) => b[1].length - a[1].length)) { out.add(n); left.push(n); if (put()) break; }
    full(left);
  }
  const saveBlobs = () => { clearTimeout(blT); blT = 0; if (!W && L1.get("users") == null && T.get("users") != null) blobs.clear(); /* someone emptied the browser's storage: nothing is written back */ for (const id of blobs) saveBlob(id); blobs.clear(); };
  const blobSoon = (id) => { blobs.add(id); if (!blT) blT = setTimeout(saveBlobs, W ? 10000 : 150); };
  // everything that's still waiting, now (before the computer turns off, restarts, sleeps or updates)
  NX.saveNow = async (ms = 5000) => { saveBlobs(); const end = NX.tick() + ms; while (W && (dk.size || dkBusy) && NX.tick() < end) { await Promise.race([sendDisk(), new Promise((r) => setTimeout(r, Math.max(1, end - NX.tick())))]); if (dk.size && dkFails) await new Promise((r) => setTimeout(r, 300)); } return !dk.size && !dkBusy; };
  addEventListener("pagehide", () => { saveBlobs(); if (W && (dk.size || dkNow)) try { const body = pack([...(dkNow || []), ...dk.values()]); // (what's on its way right now too: the page's own line closes with the page)
    if (body.length < 6e4) fetch("/api/store/save", { method: "POST", headers: HEAD(), body, keepalive: true }); } catch (e) { /* the browser's copy has it */ } });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { saveBlobs(); if (dk.size) sendDisk(); } });
  NX.saveInfo = () => ({ drive: !!W, at: savedAt, waiting: dk.size, failing: dkFails, damaged: W ? W.store.note || "" : "" });

  // -- one account's things, read when they're first needed --
  const PER = /^(data|prefs|rpoints):(.+)$/, ahead = new Map();
  function person(id) {
    if (U.has(id)) return U.get(id);
    const m = new Map(); U.set(id, m); let d = null;
    if (W) { d = ahead.get(id) || null; ahead.delete(id); for (let i = 0; i < 3 && !d; i++) try { d = ask("/store/user", { u: id }); } catch (e) { d = null; } if (!d) { away.add(id); ver += 1e6; } }
    const keys = d ? d.keys : {}, dq = d ? +d.q || 0 : 0; if (dq > ver) ver = dq; if (d && d.note) W.store.note = d.note;
    const s = L1.get("data:" + id), r = M.h["data:" + id], had = Object.keys(keys).some((k) => k.startsWith("d:"));
    const mine = s != null && (!d || !r && !had || !!r && r[0] !== print(s) || !r || r[1] > dq); // the browser's copy is the newer one, or the only one
    if (mine) { let o = {}; try { o = JSON.parse(s) || {}; } catch (e) { /* damaged */ } for (const [n, v] of Object.entries(o)) { const t = JSON.stringify(v); if (t !== undefined) m.set(n, t); } }
    for (const [k, t] of Object.entries(keys)) { if (!k.startsWith("d:")) continue; const n = k.slice(2); if (!mine || (!m.has(n) && (M.out[id] || []).includes(n))) m.set(n, t); }
    if (!W) return m;
    if (mine && d) { V["data:" + id] = ++ver; for (const [n, t] of m) if (keys["d:" + n] !== t) toDisk(id, "d:" + n); for (const k of Object.keys(keys)) if (k.startsWith("d:") && !m.has(k.slice(2))) toDisk(id, k); note("data:" + id, s); }
    if (!mine && m.size && (!r || r[1] < dq)) { V["data:" + id] = ver; blobSoon(id); } // (the browser's copy is missing or behind: it's written again, for going back to an older version)
    for (const p of ["prefs", "rpoints"]) { const k = p + ":" + id, on = keys[p] == null ? null : typeof keys[p] === "object" ? long(id, p) : keys[p], [t, up] = pick(k, on, dq); T.set(k, t); if (up) { V[k] = ++ver; toDisk(id, p); note(k, t); } else if (t != null && L1.get(k) !== t) { V[k] = dq; local(k); } }
    return m;
  }
  // fetched on the sign-in screen, while someone types their password
  NX.readAhead = (id) => { if (!W || !id || U.has(id) || ahead.has(id)) return; fetch("/api/store/user", { method: "POST", headers: HEAD(), body: JSON.stringify({ u: id }), cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.keys && !U.has(id)) ahead.set(id, j); }).catch(() => {}); };
  const look = (k) => {
    if (T.has(k)) return T.get(k); if (!W) { const v = L1.get(k); T.set(k, v); return v; }
    const x = PER.exec(k); if (x) { person(x[2]); return T.has(k) ? T.get(k) : null; }
    const b = W.store.base[k], [v, up] = pick(k, b === undefined ? null : b && typeof b === "object" ? long("", k) : b, +W.store.q || 0);
    T.set(k, v); if (up) { V[k] = ++ver; toDisk("", k); note(k, v); } return v;
  };
  const changed = (k) => { V[k] = ++ver; const x = PER.exec(k); if (x) toDisk(x[2], x[1]); else toDisk("", k); local(k); };
  // the first start with this version (or after an older one was used): what only the browser's storage has goes to the drive too
  if (W) try { const L = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PRE)) L.push(k.slice(PRE.length)); } for (const k of L) { if (k === "~st" || PER.test(k)) continue; const r = M.h[k]; if (W.store.base[k] === undefined || !r || r[0] !== print(L1.get(k) || "")) look(k); } } catch (e) { console.error(e); }

  // the browser's copy has everything it can hold: the computer's own values a moment after the start, and every account
  // before going back to an older version (which only reads that copy)
  const mirror = (everyone) => { if (!W) return; for (const k of Object.keys(W.store.base)) { const v = W.store.base[k]; if (v && typeof v === "object" && !everyone && L1.get(k) != null) continue; const t = look(k); if (t != null && L1.get(k) !== t) { V[k] = V[k] || +W.store.q || 0; local(k); } }
    if (everyone) for (const u of NX.users()) { person(u.id); blobs.add(u.id); } };
  NX.mirrorAll = () => { try { mirror(true); saveBlobs(); } catch (e) { console.error(e); } };
  if (W) setTimeout(() => { try { mirror(false); } catch (e) { console.error(e); } }, 6000);

  const part = (id, n) => { const m = person(id); let t = m.get(n); if (t !== undefined && typeof t !== "string") { t = long(id, "d:" + n); if (t == null) return undefined; m.set(n, t); } return t; };
  // one thing of another account (Family reads how long a child used the computer)
  NX.dataOf = (id, n, d) => { const t = part(id, n); if (t === undefined) return d; try { return JSON.parse(t); } catch (e) { return d; } };
  const setPart = (id, n, v) => { const m = person(id), t = JSON.stringify(v), k = "data:" + id; if (t === undefined ? !m.has(n) : m.get(n) === t) return; if (t === undefined) m.delete(n); else m.set(n, t); V[k] = ++ver; toDisk(id, "d:" + n); blobSoon(id); };
  NX.get = (k, d) => {
    if (k.startsWith("data:")) { const id = k.slice(5), m = person(id); if (!m.size) return d; const o = {}; for (const n of [...m.keys()]) { const v = NX.dataOf(id, n); if (v !== undefined) o[n] = v; } return o; }
    const v = look(k); if (v != null) try { return JSON.parse(v); } catch (e) { /* bad */ } return d;
  };
  NX.set = (k, v) => {
    if (k.startsWith("data:")) { const id = k.slice(5); for (const n of [...person(id).keys()]) if (!v || !(n in v)) setPart(id, n, undefined); for (const [n, x] of Object.entries(v || {})) setPart(id, n, x); return; }
    const s = JSON.stringify(v); if (s === undefined) return NX.del(k); if (look(k) === s) return; T.set(k, s); changed(k);
  };
  NX.del = (k) => { if (k.startsWith("data:")) return NX.set(k, null); if (look(k) == null) { L1.del(k); return; } T.set(k, null); changed(k); };
  // an account was removed: its files on the drive go, and so do its copies of earlier days
  const forget = (id) => { NX.del("prefs:" + id); NX.del("data:" + id); NX.del("rpoints:" + id); clearTimeout(blT); saveBlobs(); U.delete(id); for (const k of ["prefs:", "rpoints:"]) T.delete(k + id); delete M.out[id]; if (!W) return; for (const [key, x] of [...dk]) if (x[0] === id) dk.delete(key); dk.set(id + "\n*", [id, "*"]); sendDisk(); };
  NX.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  NX.uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  // ---- hashing: WebCrypto PBKDF2, or a small SHA-256 fallback where WebCrypto is missing ----
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  function sha256Fallback(str) {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const bytes = new TextEncoder().encode(str), l = bytes.length, n = (((l + 9) >> 6) + 1) << 4, w = new Uint32Array(n);
    for (let i = 0; i < l; i++) w[i >> 2] |= bytes[i] << (24 - (i % 4) * 8);
    w[l >> 2] |= 0x80 << (24 - (l % 4) * 8); w[n - 1] = l * 8;
    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const r = (x, c) => (x >>> c) | (x << (32 - c)), W = new Uint32Array(64);
    for (let i = 0; i < n; i += 16) {
      for (let t = 0; t < 64; t++) W[t] = t < 16 ? w[i + t] : (r(W[t-2],17) ^ r(W[t-2],19) ^ (W[t-2] >>> 10)) + W[t-7] + (r(W[t-15],7) ^ r(W[t-15],18) ^ (W[t-15] >>> 3)) + W[t-16];
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const t1 = (h + (r(e,6) ^ r(e,11) ^ r(e,25)) + ((e & f) ^ (~e & g)) + K[t] + W[t]) >>> 0, t2 = ((r(a,2) ^ r(a,13) ^ r(a,22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H = H.map((v, k) => (v + [a, b, c, d, e, f, g, h][k]) >>> 0);
    }
    return H.map((v) => v.toString(16).padStart(8, "0")).join("");
  }
  NX.hash = async (pw, salt) => {
    try {
      if (window.crypto && crypto.subtle) {
        const te = new TextEncoder(), k = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
        return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: te.encode("nxos:" + salt), iterations: 120000, hash: "SHA-256" }, k, 256));
      }
    } catch (e) { /* fall back */ }
    let h = salt + ":" + pw; for (let i = 0; i < 2000; i++) h = sha256Fallback(h + salt); return "f:" + h;
  };
  const rand = (n) => { const b = new Uint8Array(n); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => (b[i] = Math.random() * 256)); return hex(b); };

  // ---- accounts ----
  NX.users = () => NX.get("users", []);
  const saveUsers = (L) => NX.set("users", L);
  NX.nameProblem = (n) => {
    n = String(n || "").trim();
    if (n.length < 2) return "Use at least 2 characters for your name.";
    if (n.length > 24) return "Use 24 characters or fewer.";
    if (!/^[\p{L}\p{N} ._'-]+$/u.test(n)) return "Use letters, numbers, spaces and . _ ' - only.";
    return "";
  };
  NX.addUser = async (name, pw, opts) => {
    opts = opts || {}; name = String(name || "").trim(); const bad = NX.nameProblem(name); if (bad) throw new Error(bad);
    if (!opts.guest && String(pw || "").length < 4) throw new Error("Use at least 4 characters for your password.");
    const L = NX.users(); if (L.some((u) => u.name.toLowerCase() === name.toLowerCase())) throw new Error("There's already an account with that name.");
    if (L.length >= 8) throw new Error("This device already has 8 accounts.");
    const salt = rand(16), u = { id: NX.uid(), name, guest: !!opts.guest, salt, hash: await NX.hash(opts.guest ? rand(16) : pw, salt), color: ["#7c5cff", "#ff4fa3", "#22c3ee", "#f5a524", "#34d399"][L.length % 5], at: Date.now(), fails: 0, lock: 0 };
    L.push(u); saveUsers(L); return u;
  };
  // a person's picture (or their initial on their color), for sign-in, Start and Settings
  NX.avatar = (u, cls, tag) => { tag = tag || "span"; const pic = u && u.pic && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u.pic) ? u.pic : "";
    return pic ? `<${tag} class="${cls}" style="background:${u.color}"><img class="av-pic" src="${pic}" alt=""></${tag}>` : `<${tag} class="${cls}" style="background:${u ? u.color : "#7c5cff"}">${NX.esc(u && u.name ? u.name[0].toUpperCase() : "?")}</${tag}>`; };
  NX.setUserPic = (id, pic) => { const L = NX.users(), u = L.find((x) => x.id === id); if (!u) return; if (pic) u.pic = pic; else delete u.pic; saveUsers(L); if (NX.me && NX.me.id === id) NX.me = u; };
  // (never longer than the 30 seconds, also when the clock was set back meanwhile)
  const shutFor = (u) => { const ms = (u.lock || 0) - Date.now(); return ms > 0 && ms <= 30000 ? ms : 0; };
  NX.checkPassword = async (id, pw) => {
    const L = NX.users(), u = L.find((x) => x.id === id); if (!u) throw new Error("That account is gone.");
    if (u.guest) return u; // the guest account has no password
    if (shutFor(u)) throw new Error("Too many wrong tries. Wait " + Math.ceil(shutFor(u) / 1000) + " seconds and try again.");
    const ok = (await NX.hash(pw, u.salt)) === u.hash;
    u.fails = ok ? 0 : (u.fails || 0) + 1; if (u.fails >= 5) { u.fails = 0; u.lock = Date.now() + 30000; }
    saveUsers(L); if (!ok) throw new Error(shutFor(u) ? "Too many wrong tries. Wait 30 seconds and try again." : "The password is incorrect. Try again.");
    return u;
  };
  // a PIN (4.4, like Windows Hello): a quicker way to sign in on this PC; the password still works
  NX.hasPin = (id) => { const u = NX.users().find((x) => x.id === id); return !!(u && u.pinHash); };
  NX.setPin = async (id, pw, pin) => {
    await NX.checkPassword(id, pw);
    pin = String(pin || ""); if (!/^[0-9]{4,12}$/.test(pin)) throw new Error("A PIN is 4 to 12 numbers.");
    const L = NX.users(), u = L.find((x) => x.id === id); u.pinSalt = rand(16); u.pinHash = await NX.hash("pin:" + pin, u.pinSalt); saveUsers(L);
  };
  NX.removePin = async (id, pw) => { await NX.checkPassword(id, pw); const L = NX.users(), u = L.find((x) => x.id === id); delete u.pinSalt; delete u.pinHash; saveUsers(L); };
  NX.checkPin = async (id, pin) => {
    const L = NX.users(), u = L.find((x) => x.id === id); if (!u || !u.pinHash) throw new Error("There's no PIN for this account.");
    if (shutFor(u)) throw new Error("Too many wrong tries. Wait " + Math.ceil(shutFor(u) / 1000) + " seconds and try again.");
    const ok = (await NX.hash("pin:" + String(pin || ""), u.pinSalt)) === u.pinHash;
    u.fails = ok ? 0 : (u.fails || 0) + 1; if (u.fails >= 5) { u.fails = 0; u.lock = Date.now() + 30000; }
    saveUsers(L); if (!ok) throw new Error(shutFor(u) ? "Too many wrong tries. Wait 30 seconds and try again." : "That PIN is incorrect. Try again.");
    return u;
  };
  NX.changePassword = async (id, oldPw, newPw) => {
    await NX.checkPassword(id, oldPw);
    if (String(newPw || "").length < 4) throw new Error("Use at least 4 characters for your new password.");
    const L = NX.users(), u = L.find((x) => x.id === id); u.salt = rand(16); u.hash = await NX.hash(newPw, u.salt); saveUsers(L);
  };
  NX.renameUser = (id, name) => {
    name = String(name || "").trim(); const bad = NX.nameProblem(name); if (bad) throw new Error(bad);
    const L = NX.users(); if (L.some((u) => u.id !== id && u.name.toLowerCase() === name.toLowerCase())) throw new Error("There's already an account with that name.");
    const u = L.find((x) => x.id === id); u.name = name; saveUsers(L);
  };
  // the first day of the week in every calendar (Settings > Time & language)
  NX.weekStart = () => (NX.me && NX.prefs().weekMon ? 1 : 0);
  NX.weekDays = (L) => L.slice(NX.weekStart()).concat(L.slice(0, NX.weekStart()));
  NX.removeUser = (id) => { saveUsers(NX.users().filter((u) => u.id !== id)); forget(id); };

  // ---- per-user preferences and app data ----
  const DEF = { theme: "dark", accent: "#7c5cff", wallpaper: 17, align: "center", clock24: false, brightness: 100, volume: 60, night: false,
    installed: [], pinned: ["files", "settings", "google", "youtube", "store"], desktop: ["files", "settings", "google", "youtube", "store"], recent: [], wifi: true, bt: true, airplane: false, mouse: 5, saver: false, saverAuto: true };
  // (asked for hundreds of times a minute: the text is only read again when it changed. Lists are handed out as copies.)
  let pText = null, pHave = {}, pFlat = [], pDeep = []; const DEEP = Object.keys(DEF).filter((k) => DEF[k] && typeof DEF[k] === "object");
  NX.prefs = () => {
    const t = NX.me ? look("prefs:" + NX.me.id) : null;
    if (t !== pText) { pText = t; try { pHave = (t && JSON.parse(t)) || {}; } catch (e) { pHave = {}; } pFlat = []; pDeep = []; for (const k of new Set([...DEEP, ...Object.keys(pHave)])) { const v = k in pHave ? pHave[k] : DEF[k]; if (v && typeof v === "object") (Array.isArray(v) && v.every((x) => !x || typeof x !== "object") ? pFlat : pDeep).push(k); } }
    const p = Object.assign({}, DEF, pHave); for (const k of pFlat) p[k] = p[k].slice(); for (const k of pDeep) p[k] = JSON.parse(JSON.stringify(p[k])); return p;
  };
  NX.setPref = (k, v) => { if (!NX.me) return; const p = NX.get("prefs:" + NX.me.id, {}); p[k] = v; NX.set("prefs:" + NX.me.id, p); document.dispatchEvent(new CustomEvent("nx:prefs", { detail: k })); };
  // Settings > System > Recovery: every setting goes back to how it came; apps, pins, the desktop and sign-ins stay
  NX.resetPrefs = () => { if (!NX.me) return; NX.makeRestorePoint("Before Reset settings"); const old = NX.get("prefs:" + NX.me.id, {}), keep = {};
    ["installed", "pinned", "desktop", "recent", "googleSignedIn", "startOrder", "startup", "stacks", "startFolders", "deskWidgets"].forEach((k) => { if (k in old) keep[k] = old[k]; });
    NX.set("prefs:" + NX.me.id, keep); Object.keys(old).filter((k) => !(k in keep)).forEach((k) => document.dispatchEvent(new CustomEvent("nx:prefs", { detail: k }))); };
  // Restore points: copies of this account's settings (Settings > System > Recovery). One is made by itself before
  // Reset settings, before an update installs, before going back to another one, and once a day at sign-in when
  // something changed; up to 8 are kept, newest first. Going back puts every setting back; files are never touched.
  const rpKey = () => "rpoints:" + NX.me.id;
  NX.restorePoints = () => (NX.me ? NX.get(rpKey(), []) : []);
  NX.makeRestorePoint = (why) => { if (!NX.me) return null; const p = NX.get("prefs:" + NX.me.id, {}), L = NX.restorePoints(), s = JSON.stringify(p);
    if (s.length > 2e5) return null; // (settings are small; never let copies fill the storage)
    if (L[0] && JSON.stringify(L[0].prefs) === s) return L[0]; // nothing changed since the last one
    const rp = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), why: String(why || "Made by you").slice(0, 80), prefs: JSON.parse(s) };
    NX.set(rpKey(), [rp, ...L].slice(0, 8)); return rp; };
  NX.dropRestorePoint = (id) => { if (NX.me) NX.set(rpKey(), NX.restorePoints().filter((x) => x.id !== id)); };
  NX.goToRestorePoint = (id) => { if (!NX.me) return false; const rp = NX.restorePoints().find((x) => x.id === id); if (!rp) return false;
    NX.makeRestorePoint("Before going back to " + new Date(rp.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }));
    const old = NX.get("prefs:" + NX.me.id, {}), now = JSON.parse(JSON.stringify(rp.prefs));
    now.googleSignedIn = old.googleSignedIn; if (now.googleSignedIn === undefined) now.googleSignedIn = false; // sign-ins stay as they are now
    NX.set("prefs:" + NX.me.id, now);
    new Set([...Object.keys(old), ...Object.keys(now)]).forEach((k) => { if (JSON.stringify(old[k]) !== JSON.stringify(now[k])) document.dispatchEvent(new CustomEvent("nx:prefs", { detail: k })); });
    return true; };
  document.addEventListener("nx:signin", () => { const L = NX.restorePoints(); if (!L[0] || !NX.fresh(L[0].at, 20 * 3600e3)) NX.makeRestorePoint("Made by itself"); });
  NX.data = (k, d) => (NX.me ? NX.dataOf(NX.me.id, k, d) : d);
  NX.setData = (k, v) => { if (NX.me) setPart(NX.me.id, k, v); };
  // 5.1: a locked computer still belongs to the one who locked it: their alarms, timers and reminders go on. fn runs as them
  // (true: the screen is locked); with nobody here it doesn't run
  // Ctrl + a letter in an app. The Nebulux key (Meta) isn't Ctrl: its shortcuts belong to the desktop (only on a Mac, in the browser, Command is)
  const MAC = /mac|iphone|ipad/i.test(navigator.platform || ""); NX.ctrl = (e) => !!e.ctrlKey || (!!e.metaKey && MAC && !NX.native); NX.meta = (e) => !(window.NX_NATIVE && !window.NX_NATIVE.fake) && !!(e.metaKey || (e.getModifierState && e.getModifierState("OS"))); NX.nxKey = (e) => NX.meta(e) && !(MAC && !NX.native); // (also together with Ctrl; on a Mac that key is Ctrl; never on the USB: there the window manager takes those keys before the page sees them, and the web engine can wrongly think the key is still held, which would make every key in an app dead)
  NX.here = (fn) => { if (NX.me) return fn(false); const id = NX.shell && NX.shell.heldBy ? NX.shell.heldBy() : null, u = id ? NX.users().find((x) => x.id === id) : null; if (!u) return undefined; NX.me = u; try { return fn(true); } finally { NX.me = null; } };
  NX.keepFor = (id, k, v) => setPart(id, k, v); // (for an account that isn't signed in right now)
  NX.me = null;
})();
