// Nebulux OS 5.1: the last call before the computer turns off. The power button, the lid (when they're set to Shut down) or
// another program can turn it off without anybody asking the page first. The computer then waits a moment for us (a "delay"
// lock, part of systemd): the page keeps copies of what isn't saved, says it's done, and the computer goes on. It never waits
// longer than WAIT (and only HEAR when the page doesn't even say that it's there), and the lock is only held while somebody
// listens: when this can't work, everything is as before.
// Sleep isn't part of it: as soon as the computer goes to sleep the web engine cuts its connections, so the page can't be
// told any more and the computer would only wait for nothing (seen in the start-up test). It locks when it wakes up.
"use strict";
const { spawn } = require("child_process"), fs = require("fs");
const WAIT = 15000, HEAR = 5000;
module.exports = ({ api, pushEvent, FAKE, listening, before }) => {
  let lock = null, mon = null, timer = 0, ear = 0, going = false, own = 0, tries = 0, t0 = 0, last = null;
  const say = (t) => { if (process.env.NX_TRACE) console.log("lastcall", t); if (!FAKE) fs.appendFile("/dev/ttyS0", "NEBULUX-LASTCALL " + t + "\n", () => {}); };
  const hold = () => {
    if (lock) return; if (FAKE) { lock = {}; return; } if (!mon) return;
    const p = lock = spawn("systemd-inhibit", ["--what=shutdown", "--who=Nebulux OS", "--why=Saving your work", "--mode=delay", "cat"], { stdio: ["pipe", "ignore", "ignore"] }), off = () => { if (lock === p) lock = null; };
    p.on("error", off); p.on("exit", off); p.stdin.on("error", () => {}); setTimeout(() => { if (lock === p) say("ready"); }, 1500);
  };
  const letGo = (why) => {
    clearTimeout(timer); clearTimeout(ear); timer = ear = 0; if (t0) { last = { why, ms: Date.now() - t0 }; say("off " + why + " " + last.ms); } t0 = 0;
    const p = lock; lock = null; if (p && p.stdin) try { p.stdin.end(); } catch (e) { /* it's gone already */ }
  };
  const begin = () => {
    if (going) return; going = true; t0 = Date.now(); before();
    if (Date.now() < own || !listening()) return letGo("own"); // Start did it (everything is saved already), or no page is there to answer
    pushEvent({ lastcall: "off" }); timer = setTimeout(() => letGo("late"), WAIT); ear = setTimeout(() => letGo("silent"), HEAR);
  };
  const back = () => { const was = going; letGo("back"); going = false; own = 0; hold(); if (was) pushEvent({ lastcall: "back" }); }; // turning off was called off
  const listen = () => {
    if (FAKE) return hold(); let buf = "";
    const p = mon = spawn("gdbus", ["monitor", "--system", "--dest", "org.freedesktop.login1", "--object-path", "/org/freedesktop/login1"], { stdio: ["ignore", "pipe", "ignore"] });
    const end = () => { if (mon !== p) return; mon = null; letGo("deaf"); going = false; if (++tries < 20) setTimeout(listen, 5000).unref(); };
    p.on("error", end); p.on("exit", end); p.stdout.setEncoding("utf8");
    p.stdout.on("data", (d) => { if (!going) hold(); /* (not again while it's turning off) */ buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = /\.PrepareForShutdown \((true|false)/.exec(buf.slice(0, i)); buf = buf.slice(i + 1); if (m) { if (m[1] === "true") begin(); else back(); } } if (buf.length > 65536) buf = ""; });
  };
  process.on("exit", () => { try { if (mon) mon.kill(); } catch (e) { /* fine */ } });
  // the page is done: what it saved is on the drive first, then the computer goes on
  api["POST /lastcall"] = async (b) => {
    if (!t0) return { ok: true }; clearTimeout(ear); const ms = () => Date.now() - t0; if (b && b.here) { say("heard after " + ms()); return { ok: true }; }
    say("page done after " + ms() + ": " + String((b && b.t) || "").replace(/[^a-z0-9 ,]/g, "").slice(0, 160)); try { await before(true); } catch (e) { /* it goes on anyway */ } if (going) letGo("ok"); return { ok: true };
  };
  if (FAKE) { api["POST /fake/lastcall"] = async (b) => { if (b.back) back(); else begin(); return { ok: true }; }; api["GET /fake/lastcall"] = async () => ({ held: !!lock, going, last }); }
  listen();
  return { mine: () => { own = Date.now() + 60000; } };
};
