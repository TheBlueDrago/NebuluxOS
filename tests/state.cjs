// The safe place for accounts, settings and what apps keep (system/helper/state.js, 5.1), without a browser:
// saving, long values, cut-off and damaged files, the copies of earlier days, a full drive, removed accounts. node tests/state.cjs
const fs = require("fs"), os = require("os"), path = require("path"), DIR = path.join(os.tmpdir(), "nx-state-test-" + process.pid); let failed = 0;
process.env.NX_STATE_DIR = DIR; process.env.NX_FAKE_STORE = "1";
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
const start = () => { const api = {}; const s = require("../system/helper/state.js")({ api, FAKE: true }); const c = (p, b) => api["POST " + p](b || {}); return { s, c, save: (q, l) => c("/store/save", { q, c: l }), user: (u) => c("/store/user", { u }), long: (u, k) => c("/store/long", { u, k }).then((r) => r.text) }; };
const F = (n) => path.join(DIR, n), cut = (n) => { const b = fs.readFileSync(F(n)); fs.writeFileSync(F(n), b.slice(0, b.length >> 1)); }, bigs = () => fs.readdirSync(F("big"));
const day = (id) => id.slice(0, 8), ymd = (ago) => { const t = new Date(Date.now() - ago * 864e5), z = (n) => String(n).padStart(2, "0"); return `${t.getFullYear()}${z(t.getMonth() + 1)}${z(t.getDate())}`; };
(async () => {
  fs.rmSync(DIR, { recursive: true, force: true });
  let S = start(); ok(JSON.stringify(S.s.first()) === '{"q":0,"base":{},"note":""}', "an empty start: nothing kept yet");
  await S.save(3, [["", "users", '[{"id":"ada"}]'], ["ada", "prefs", '{"theme":"dark"}'], ["ada", "d:notes", '["one"]']]);
  ok(fs.existsSync(F("base.json")) && fs.existsSync(F("u-ada.json")), "the computer's own things and each account's things are separate files");
  if (process.platform !== "win32") ok((fs.statSync(F("u-ada.json")).mode & 0o77) === 0, "only this person can read them");
  S = start(); let u = await S.user("ada"); ok(S.s.first().base.users === '[{"id":"ada"}]' && u.keys["d:notes"] === '["one"]' && u.q === 3, "after a restart everything is there", u);
  // long values
  const doc = JSON.stringify({ html: "ä".repeat(3e6) }); await S.save(4, [["ada", "d:write-doc", doc]]); u = await S.user("ada");
  ok(u.keys["d:write-doc"].n === doc.length && bigs().length === 1 && fs.statSync(F("u-ada.json")).size < 5000, "a long value gets a file of its own", u.keys["d:write-doc"]);
  S = start(); ok((await S.long("ada", "d:write-doc")) === doc, "and comes back letter for letter, 3 million letters long");
  await S.save(5, [["ada", "d:write-doc", doc + " "]]); await S.save(6, [["ada", "d:write-doc", '"short"']]); await S.save(7, [["ada", "d:notes", '["two"]']]); await S.save(8, [["ada", "d:notes", '["three"]']]);
  ok(bigs().length === 0 && (await S.user("ada")).keys["d:write-doc"] === '"short"', "old long files are cleared away", bigs());
  fs.writeFileSync(F("big/ada-0123456789-5-abcdef.json"), "left over"); await S.save(8, [["ada", "d:keepme", doc]]); ok((await S.c("/fake/store", { tidy: true })).cleared === 1 && bigs().length === 1 && (await S.long("ada", "d:keepme")) === doc, "a long file nothing points to is cleared away, the ones in use stay");
  await S.save(8, [["ada", "d:keepme", null]]); await S.save(8, [["ada", "d:notes", '["two"]']]); await S.save(8, [["ada", "d:notes", '["three"]']]);
  // cut off by a power cut, or damaged
  cut("u-ada.json"); S = start(); u = await S.user("ada"); ok(u.keys["d:notes"] === '["two"]' && u.note === "old", "a file that was cut short: the one before it is used", u);
  await S.save(9, [["ada", "d:notes", '["four"]']]); S = start(); u = await S.user("ada"); ok(u.keys["d:notes"] === '["four"]' && u.note === "", "and saving goes on from there", u);
  { const b = fs.readFileSync(F("u-ada.json")); b[b.length - 9] ^= 1; fs.writeFileSync(F("u-ada.json"), b); } S = start(); ok((await S.user("ada")).note === "old", "one wrong bit is noticed too");
  fs.unlinkSync(F("u-ada.json")); S = start(); ok((await S.user("ada")).keys["d:notes"] === '["two"]', "the power went between the two steps of saving: the file from before is used");
  fs.writeFileSync(F("u-ada.json.tmp"), "half"); S = start(); await S.save(10, [["ada", "d:notes", '["five"]']]); ok(!fs.existsSync(F("u-ada.json.tmp")) && (await S.user("ada")).keys["d:notes"] === '["five"]', "a half-written new file does no harm");
  // the copies of earlier days
  let L = (await S.c("/store/copies", { u: "ada" })).copies; ok(L.length <= 1, "one copy a day", L);
  fs.rmSync(F("copies"), { recursive: true, force: true }); S = start(); await S.save(11, [["ada", "d:notes", '["six"]'], ["ada", "d:write-doc", doc]]); await S.save(12, [["ada", "d:notes", '["seven"]']]);
  L = (await S.c("/store/copies", { u: "ada" })).copies; ok(L.length === 1 && /-day$/.test(L[0].id) && day(L[0].id) === ymd(0), "the first change of a day makes a copy of how things were before it", L);
  let c = await S.c("/store/copy", { u: "ada", id: L[0].id }); ok(c.keys["d:notes"] === '["five"]' && c.keys["d:write-doc"] === '"short"', "the copy has what was there before", c.keys);
  const src = F("copies/" + L[0].id); for (let i = 1; i <= 60; i++) fs.cpSync(src, F(`copies/${ymd(i)}-0801-day`), { recursive: true });
  const now = (await S.c("/store/keep", { u: "ada" })).id; L = (await S.c("/store/copies", { u: "ada" })).copies.map((x) => x.id); const days = L.filter((x) => x.endsWith("-day"));
  ok(/-now$/.test(now) && L.includes(now) && days.length >= 10 && days.length <= 11 && days.slice(0, 7).every((id, i) => day(id) === ymd(i)), "7 days are kept, then one a week for a month", days);
  c = await S.c("/store/copy", { u: "ada", id: now }); ok(c.keys["d:notes"] === '["seven"]' && c.keys["d:write-doc"] === doc, "a copy made now has everything, the long values too");
  for (const id of ["../../x", "20261224-0800-day/..", "", null]) ok(await S.c("/store/copy", { u: "ada", id }).then(() => false, () => true), "a copy can't be asked for by a path: " + id);
  ok(await S.c("/store/user", { u: "../base" }).then(() => false, () => true) && await S.save(99, [["../x", "a", "1"]]).then(() => false, () => true), "and neither can an account");
  // both files damaged: the last copy
  cut("u-ada.json"); cut("u-ada.json.old"); S = start(); u = await S.user("ada"); ok(/^copy:/.test(u.note) && u.keys["d:notes"] === '["seven"]', "both files damaged: the newest copy is used", u.note);
  await S.save(20, [["ada", "d:x", "1"]]); S = start(); ok((await S.user("ada")).note === "" && (await S.user("ada")).keys["d:notes"] === '["seven"]', "and it's whole again after the next save");
  // the drive is full
  await S.c("/fake/store", { fail: "ENOSPC" }); let e = await S.save(21, [["ada", "d:notes", '["eight"]']]).then(() => "", (x) => x.message); ok(e === "full", "a full drive is said so", e);
  await S.c("/fake/store", { fail: "EROFS" }); e = await S.save(22, [["ada", "d:notes", '["eight"]']]).then(() => "", (x) => x.message); ok(e === "readonly", "and a drive that can't be written to", e);
  await S.c("/fake/store", { fail: "" }); await S.save(23, [["ada", "d:notes", '["eight"]']]); S = start(); ok((await S.user("ada")).keys["d:notes"] === '["eight"]', "once there's room again, saving works");
  // many saves at once keep their order
  await Promise.all(Array.from({ length: 40 }, (_, i) => S.save(30 + i, [["ada", "d:n", String(i)], ["", "k" + (i % 5), String(i)]]))); S = start(); ok((await S.user("ada")).keys["d:n"] === "39" && S.s.first().base.k4 === "39", "forty saves at once end with the last one");
  // a removed account
  await S.save(80, [["bob", "d:notes", '["b"]'], ["bob", "d:long", doc]]); await S.c("/store/keep", { u: "bob" }); await S.save(81, [["bob", "prefs", null], ["bob", "*", null]]);
  const all = []; (function walk(d) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p); else all.push(path.relative(DIR, p)); } })(DIR);
  ok(!all.some((f) => /bob/.test(f)) && all.some((f) => /ada/.test(f)), "removing an account removes its files, its long values and its copies; others stay", all.filter((f) => /bob/.test(f)));
  S = start(); ok(!Object.keys((await S.user("bob")).keys).length && (await S.user("ada")).keys["d:notes"] === '["eight"]', "and nothing of it comes back");
  fs.rmSync(DIR, { recursive: true, force: true }); console.log(failed ? failed + " FAILED" : "all passed"); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log("FAIL stopped:", e.stack); fs.rmSync(DIR, { recursive: true, force: true }); process.exit(1); });
