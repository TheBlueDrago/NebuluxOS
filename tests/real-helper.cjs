// The real system helper's functions, for the checks that run in a throw-away cloud computer (never on the owner's).
const { execFile } = require("child_process"), api = {};
const run = (cmd, args, timeout) => new Promise((ok) => execFile(cmd, args, { timeout: timeout || 15000, maxBuffer: 1 << 24, env: Object.assign({}, process.env, { LC_ALL: "C" }) }, (err, out, er) => ok({ ok: !err, out: String(out || ""), err: String(er || (err && err.message) || "") })));
require("../system/helper/more.js")({ api, run, FAKE: false });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, s) => { const t = Date.now(); while (Date.now() - t < s * 1000) { const v = await f(); if (v) return v; await wait(1000); } return null; };
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "ok   " : "FAIL ") + m); return c; };
module.exports = { api, run, wait, until, ok, bad: () => bad };
