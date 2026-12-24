// Nebulux OS 5.1: the safe place for accounts, settings and everything the apps keep (notes, contacts, the calendar,
// documents being written). Before this it all lived in the browser engine's own storage, which holds about 5 MB and
// then quietly stops saving, and which can lose the last minute when the power is cut.
//   base.json          what belongs to the computer: the accounts, the lock screen, updates
//   u-<account>.json   one file for each account: its settings and what its apps keep
//   big/               long values (a document with pictures), each in a file of its own
//   copies/            how things were at the start of each day (7 days, then one a week for a month), so they can come back
// Every file is written next to the old one, forced onto the drive, and only then put in its place; the one before it
// stays as .old. A file that's cut short or damaged is noticed (its fingerprint doesn't match) and the last good one is used.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), zlib = require("zlib"), { promisify } = require("util");
const fsp = fs.promises, gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);

module.exports = ({ api, FAKE }) => {
  const DIR = process.env.NX_STATE_DIR || (FAKE ? path.join(os.tmpdir(), "nebulux-fake-state-" + (process.env.NX_PORT || 7777)) : path.join(os.homedir(), ".local", "share", "nebulux-state"));
  const LONG = 48 * 1024, KEEP_DAYS = 7, KEEP_WEEKS = 4;
  let on = !FAKE || process.env.NX_FAKE_STORE === "1", failNext = ""; // (the pretend system keeps nothing unless a test asks)
  const sha = (t) => crypto.createHash("sha1").update(t).digest("hex");
  const okU = (u) => u === "" || (typeof u === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(u)), okK = (k) => typeof k === "string" && k.length > 0 && k.length <= 200;
  const fileOf = (u) => path.join(DIR, u ? "u-" + u + ".json" : "base.json"), bigOf = (f) => path.join(DIR, "big", f), COPIES = path.join(DIR, "copies");
  const docs = new Map(); // account ("" is the computer) → { q, keys: { name: [q, text] or [q, null, file, length] }, note }
  const isEmpty = (d) => !Object.keys(d.keys).length;

  // ---------- reading ----------
  const open1 = (f) => { const b = fs.readFileSync(f, "utf8"), i = b.indexOf("\n"), h = JSON.parse(b.slice(0, i)), t = b.slice(i + 1); if (h.v !== 1 || h.sum !== sha(t)) throw new Error("damaged"); return t; };
  const copyIds = () => { try { return fs.readdirSync(COPIES).filter((n) => /^\d{8}-\d{4}-(day|now)$/.test(n)).sort().reverse(); } catch (e) { return []; } };
  const copyFile = (id, u) => path.join(COPIES, id, (u || "base") + ".gz");
  const readCopy = (id, u) => { const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(copyFile(id, u))).toString("utf8")); if (!j || j.v !== 1 || !j.keys) throw new Error("damaged"); return j; };
  function load(u) {
    if (docs.has(u)) return docs.get(u);
    let d = null, bad = 0;
    for (const [f, note] of [[fileOf(u), ""], [fileOf(u) + ".old", "old"]]) {
      try { d = JSON.parse(open1(f)); if (!d || !d.keys) throw new Error("damaged"); d.note = note && bad ? note : ""; d.bad = bad > 0; break; } catch (e) { d = null; if (e.code !== "ENOENT") bad++; }
    }
    // both are damaged: how things were at the start of the last day that has a copy
    if (!d && bad) for (const id of copyIds()) { try { const c = readCopy(id, u); d = { q: c.q || 0, keys: {} }; for (const [k, t] of Object.entries(c.keys)) d.keys[k] = [d.q, t]; d.note = "copy:" + id; d.bad = true; break; } catch (e) { /* the one before it */ } }
    if (!d) d = { q: 0, keys: {}, note: bad ? "lost" : "", bad: bad > 0 };
    if (d.note) console.error("Nebulux helper: " + path.basename(fileOf(u)) + " was damaged; using " + d.note);
    docs.set(u, d); return d;
  }
  const longText = (u, k) => { const v = load(u).keys[k]; if (!v) return null; if (v[1] != null) return v[1]; try { return open1(bigOf(v[2])); } catch (e) { return null; } };

  // ---------- writing ----------
  async function put(f, text, old) {
    if (failNext) { const e = new Error(failNext); e.code = failNext; throw e; }
    const h = await fsp.open(f + ".tmp", "w", 0o600);
    try { await h.writeFile(JSON.stringify({ v: 1, sum: sha(text) }) + "\n" + text, "utf8"); await h.sync(); } finally { await h.close(); }
    if (old) await fsp.rename(f, f + ".old").catch(() => {});
    await fsp.rename(f + ".tmp", f);
  }
  const syncDir = async (d) => { try { const h = await fsp.open(d, "r"); try { await h.sync(); } finally { await h.close(); } } catch (e) { /* not on this kind of drive */ } };
  const ready = async () => { await fsp.mkdir(path.join(DIR, "big"), { recursive: true, mode: 0o700 }); await fsp.mkdir(COPIES, { recursive: true, mode: 0o700 }); };
  const two = (n) => String(n).padStart(2, "0"), stamp = (t = new Date()) => `${t.getFullYear()}${two(t.getMonth() + 1)}${two(t.getDate())}-${two(t.getHours())}${two(t.getMinutes())}`;

  // a copy of how things are now, with long values inside it
  async function makeCopy(u, kind) {
    const d = load(u); if (isEmpty(d)) return null;
    const keys = {}; let left = 96 * 1048576;
    for (const k of Object.keys(d.keys).sort((a, b) => (d.keys[a][3] || 0) - (d.keys[b][3] || 0))) { const t = longText(u, k); if (t == null || (left -= t.length) < 0) continue; keys[k] = t; }
    const id = stamp() + "-" + kind, z = await gzip(Buffer.from(JSON.stringify({ v: 1, at: Date.now(), q: d.q, keys })));
    await fsp.mkdir(path.join(COPIES, id), { recursive: true, mode: 0o700 }); const f = copyFile(id, u);
    const h = await fsp.open(f + ".tmp", "w", 0o600); try { await h.writeFile(z); await h.sync(); } finally { await h.close(); }
    await fsp.rename(f + ".tmp", f); return id;
  }
  // 7 days, then the newest of each week for a month; and the last 3 made before going back
  async function tidyCopies() {
    const L = copyIds(), days = L.filter((x) => x.endsWith("-day")), nows = L.filter((x) => x.endsWith("-now")), keep = new Set([...days.slice(0, KEEP_DAYS), ...nows.slice(0, 3)]), weeks = new Set();
    for (const id of days.slice(KEEP_DAYS)) { const t = new Date(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8)), w = Math.floor(t / 6048e5); if (Date.now() - t > 45 * 864e5 || weeks.size >= KEEP_WEEKS && !weeks.has(w)) continue; if (!weeks.has(w)) { weeks.add(w); keep.add(id); } }
    for (const id of L) if (!keep.has(id)) await fsp.rm(path.join(COPIES, id), { recursive: true, force: true }).catch(() => {});
  }
  const copied = new Map(); // account → the day its copy was made
  async function dayCopy(u) {
    const today = stamp().slice(0, 8); if (copied.get(u) === today) return; copied.set(u, today);
    if (copyIds().some((id) => id.startsWith(today) && id.endsWith("-day") && fs.existsSync(copyFile(id, u)))) return;
    try { if (await makeCopy(u, "day")) await tidyCopies(); } catch (e) { copied.delete(u); console.error("Nebulux helper: the day's copy:", e.message); }
  }

  let chain = Promise.resolve(), dropped = [], savedAt = 0;
  const save = (q, list) => { const p = chain.catch(() => {}).then(() => save1(q, list)); chain = p; return p; };
  async function save1(q, list) {
    await ready(); const seen = new Set(), gone = [];
    for (const [u, k, text] of list) {
      if (!okU(u) || !okK(k) || (text !== null && typeof text !== "string")) throw new Error("That can't be saved.");
      if (k === "*" && text === null) { await forget(u); seen.delete(u); continue; } // the account was removed: all of it goes, its copies too
      const d = load(u); if (!seen.has(u)) { await dayCopy(u); seen.add(u); }
      const was = d.keys[k];
      if (text === null) delete d.keys[k];
      else if (text.length > LONG) { const f = `${u || "base"}-${sha(k).slice(0, 10)}-${q}-${sha(text).slice(0, 6)}.json`; if (!was || was[2] !== f) await put(bigOf(f), text); d.keys[k] = [q, null, f, text.length]; }
      else d.keys[k] = [q, text];
      if (was && was[2] && !(d.keys[k] && d.keys[k][2] === was[2])) gone.push(was[2]);
      d.q = Math.max(d.q, q);
    }
    for (const u of seen) { const d = load(u); await put(fileOf(u), JSON.stringify({ q: d.q, keys: d.keys }), !d.bad); d.bad = false; d.note = ""; } // (a damaged file never takes the place of the good one before it)
    await syncDir(DIR); savedAt = Date.now();
    // long values that nothing points to any more go one save later, so the file from before still works
    for (const f of dropped) await fsp.unlink(bigOf(f)).catch(() => {}); dropped = gone;
    return { ok: true, q };
  }
  async function forget(u) {
    if (!u) return; docs.delete(u); copied.delete(u);
    for (const f of [fileOf(u), fileOf(u) + ".old", fileOf(u) + ".tmp"]) await fsp.unlink(f).catch(() => {});
    for (const f of await fsp.readdir(path.join(DIR, "big")).catch(() => [])) if (f.startsWith(u + "-")) await fsp.unlink(bigOf(f)).catch(() => {});
    for (const id of copyIds()) await fsp.unlink(copyFile(id, u)).catch(() => {});
  }

  // long values that no file points to (the power went in the middle of a save) are cleared away once each start, unless a
  // file can't be read: then nothing is touched
  async function tidyLong() {
    const used = new Set(); let names; try { names = await fsp.readdir(path.join(DIR, "big")); } catch (e) { return 0; }
    for (const f of fs.readdirSync(DIR)) if (/^(base|u-[\w-]+)\.json(\.old)?$/.test(f)) { let d; try { d = JSON.parse(open1(path.join(DIR, f))); } catch (e) { return 0; } for (const v of Object.values(d.keys || {})) if (v[2]) used.add(v[2]); }
    for (const d of docs.values()) for (const v of Object.values(d.keys)) if (v[2]) used.add(v[2]); let n = 0;
    for (const f of names) if (!used.has(f) && !dropped.includes(f)) { await fsp.unlink(bigOf(f)).catch(() => {}); n++; } return n;
  }
  if (!FAKE) setTimeout(() => { chain = chain.catch(() => {}).then(tidyLong).catch(() => {}); }, 120000).unref();

  // ---------- what the OS page asks ----------
  const view = (d) => { const o = {}; for (const [k, v] of Object.entries(d.keys)) o[k] = v[1] != null ? v[1] : { n: v[3] }; return o; };
  api["POST /store/user"] = async (b) => { if (!okU(b.u) || !b.u) throw new Error("Which account?"); const d = load(b.u); return { q: d.q, keys: view(d), note: d.note || "" }; };
  api["POST /store/long"] = async (b) => { if (!okU(b.u) || !okK(b.k)) throw new Error("Which one?"); return { text: longText(b.u, b.k) }; };
  api["POST /store/save"] = async (b) => {
    if (!on) throw new Error("Nothing is kept here."); if (!Array.isArray(b.c) || b.c.length > 5000) throw new Error("That can't be saved.");
    try { return await save(+b.q || 0, b.c); } catch (e) {
      if (/ENOSPC|EDQUOT/.test(e.code || "")) throw new Error("full"); if (/EROFS|EACCES|EPERM|EIO/.test(e.code || "")) throw new Error("readonly"); throw e; }
  };
  api["POST /store/copies"] = async (b) => { if (!okU(b.u)) throw new Error("Which account?");
    return { copies: copyIds().map((id) => { try { return { id, size: fs.statSync(copyFile(id, b.u)).size }; } catch (e) { return null; } }).filter(Boolean), saved: savedAt }; };
  api["POST /store/copy"] = async (b) => { if (!okU(b.u) || !/^\d{8}-\d{4}-(day|now)$/.test(b.id || "")) throw new Error("Which copy?");
    let j; try { j = JSON.parse((await gunzip(await fsp.readFile(copyFile(b.id, b.u)))).toString("utf8")); } catch (e) { throw new Error("That copy can't be read."); } return { at: j.at, keys: j.keys }; };
  api["POST /store/keep"] = async (b) => { if (!okU(b.u)) throw new Error("Which account?"); await ready(); await chain.catch(() => {}); const id = await makeCopy(b.u, "now"); await tidyCopies(); return { id }; };
  if (FAKE) api["POST /fake/store"] = async (b) => { // tests: turn it on or off, empty it, make the next saves fail
    if (b.on != null) on = !!b.on; if (b.fail != null) failNext = String(b.fail || "");
    if (b.wipe) { await chain.catch(() => {}); docs.clear(); copied.clear(); dropped = []; await fsp.rm(DIR, { recursive: true, force: true }); } if (b.reload) { await chain.catch(() => {}); docs.clear(); copied.clear(); }
    if (b.tidy) return { cleared: await tidyLong() }; return { dir: DIR, on };
  };
  // what the first page needs right away, put into the page itself: the accounts and the computer's own settings
  const first = () => { if (!on) return null; const d = load(""); return { q: d.q, base: view(d), note: d.note || "" }; };
  if (on) try { load(""); } catch (e) { /* read again when the page asks */ }
  return { first, idle: () => chain.catch(() => {}), get on() { return on; } };
};
