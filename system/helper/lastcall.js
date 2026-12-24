// Nebulux OS 5.1: the last call before the computer turns off or sleeps. The power button, the lid or another program can do
// that without anybody asking the page first. The computer then waits a moment for us (a "delay" lock, part of systemd): the
// page locks the screen (sleep) or keeps copies of what isn't saved (off), says it's done, and the computer goes on. It never
// waits longer than WAIT, and the lock is only held while somebody listens: when this can't work, everything is as before.
"use strict";
const { spawn } = require("child_process"), fs = require("fs");
const WAIT = 15000;
module.exports = ({ api, pushEvent, FAKE, listening, before }) => {
  let lock = null, mon = null, timer = 0, kind = "", own = 0, tries = 0, t0 = 0, last = null;
  const say = (t) => { if (!FAKE) fs.appendFile("/dev/ttyS0", "NEBULUX-LASTCALL " + t + "\n", () => {}); };
  const hold = () => {
    if (lock) return; if (FAKE) { lock = {}; return; } if (!mon) return;
    const p = lock = spawn("systemd-inhibit", ["--what=shutdown:sleep", "--who=Nebulux OS", "--why=Saving your work", "--mode=delay", "cat"], { stdio: ["pipe", "ignore", "ignore"] }), off = () => { if (lock === p) lock = null; };
    p.on("error", off); p.on("exit", off); p.stdin.on("error", () => {}); setTimeout(() => { if (lock === p) say("ready"); }, 1500);
  };
  const letGo = (why) => {
    clearTimeout(timer); timer = 0; if (t0) { last = { kind, why, ms: Date.now() - t0 }; say(kind + " " + why + " " + last.ms); } t0 = 0;
    const p = lock; lock = null; if (p && p.stdin) try { p.stdin.end(); } catch (e) { /* it's gone already */ }
  };
  const begin = (k) => {
    if (kind) return; kind = k; t0 = Date.now(); before(k);
    if (Date.now() < own || !listening()) return letGo("own"); // Start did it (everything is saved already), or no page is there to answer
    pushEvent({ lastcall: k }); timer = setTimeout(() => letGo("late"), WAIT);
  };
  const back = () => { const was = kind; letGo("back"); kind = ""; own = 0; hold(); if (was) { say("awake"); pushEvent({ lastcall: "back" }); } }; // awake again, or turning off was called off
  const listen = () => {
    if (FAKE) return hold(); let buf = "";
    const p = mon = spawn("gdbus", ["monitor", "--system", "--dest", "org.freedesktop.login1", "--object-path", "/org/freedesktop/login1"], { stdio: ["ignore", "pipe", "ignore"] });
    const end = () => { if (mon !== p) return; mon = null; letGo("deaf"); kind = ""; if (++tries < 20) setTimeout(listen, 5000).unref(); };
    p.on("error", end); p.on("exit", end); p.stdout.setEncoding("utf8");
    p.stdout.on("data", (d) => { if (!kind) hold(); /* (not again while it's turning off) */ buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = /\.PrepareFor(Shutdown|Sleep) \((true|false)/.exec(buf.slice(0, i)); buf = buf.slice(i + 1); if (m) { if (m[2] === "true") begin(m[1] === "Sleep" ? "sleep" : "off"); else back(); } } if (buf.length > 65536) buf = ""; });
  };
  process.on("exit", () => { try { if (mon) mon.kill(); } catch (e) { /* fine */ } });
  // the page is done: what it saved is on the drive first, then the computer goes on
  api["POST /lastcall"] = async () => { if (!t0) return { ok: true }; const k = kind; try { await before(k, true); } catch (e) { /* it goes on anyway */ } if (kind === k) letGo("ok"); return { ok: true }; };
  if (FAKE) { api["POST /fake/lastcall"] = async (b) => { if (b.kind === "back") back(); else begin(b.kind === "sleep" ? "sleep" : "off"); return { ok: true }; }; api["GET /fake/lastcall"] = async () => ({ held: !!lock, kind, last }); }
  listen();
  return { mine: () => { own = Date.now() + 60000; } };
};
