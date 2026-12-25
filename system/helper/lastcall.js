// Nebulux OS 5.1: the last call before the computer turns off or goes to sleep. The power button, the lid or another program
// can do that without anybody asking the page first. The computer then waits a moment for us (a "delay" lock, part of systemd)
// and says what's coming (PrepareForShutdown, PrepareForSleep):
//  - Turning off: the page keeps copies of what isn't saved, says it's done, and the computer goes on. It never waits longer
//    than WAIT, and only HEAR when the page doesn't even say that it's there.
//  - Sleep: the page locks the screen first, so your desktop isn't on the screen for a moment when the computer wakes up.
//    It never waits longer than NAP.
// The browser engine of the page must not hear it too: it quits as soon as the computer starts to turn off, and cuts all its
// connections before sleep (seen in the start-up test). nebulux-session keeps it away from the system's message bus, and says
// so with NX_LASTCALL. On a USB made before 5.1 that isn't there: nothing waits, and everything is as before.
"use strict";
const mono = require("./mono.js");
const { spawn } = require("child_process"), fs = require("fs");
const WAIT = 15000, HEAR = 5000, NAP = 3000;
module.exports = ({ api, pushEvent, FAKE, listening, before, woke }) => {
  const CAN = FAKE || process.env.NX_LASTCALL === "1";
  let lock = null, mon = null, timer = 0, ear = 0, going = "", own = 0, tries = 0, t0 = 0, last = null;
  const say = (t) => { if (process.env.NX_TRACE) console.log("lastcall", t); if (!FAKE) fs.appendFile("/dev/ttyS0", "NEBULUX-LASTCALL " + t + "\n", () => {}); };
  const hold = () => {
    if (lock || !CAN) return; if (FAKE) { lock = {}; return; } if (!mon) return;
    const p = lock = spawn("systemd-inhibit", ["--what=shutdown:sleep", "--who=Nebulux OS", "--why=Saving your work and locking the screen", "--mode=delay", "cat"], { stdio: ["pipe", "ignore", "ignore"] }), off = () => { if (lock === p) lock = null; };
    p.on("error", off); p.on("exit", off); p.stdin.on("error", () => {}); setTimeout(() => { if (lock === p) say("ready"); }, 1500);
  };
  const letGo = (why) => {
    clearTimeout(timer); clearTimeout(ear); timer = ear = 0; if (t0) { last = { kind: going, why, ms: Math.round(mono() - t0) }; say(going + " " + why + " " + last.ms); } t0 = 0;
    const p = lock; lock = null; if (p && p.stdin) try { p.stdin.end(); } catch (e) { /* it's gone already */ }
  };
  const begin = (kind) => {
    if (going === kind) return; if (going) letGo("cut"); going = kind; t0 = mono(); const off = kind === "off"; if (off) before();
    if ((off && mono() < own) || !listening()) return letGo("own"); // Start did it (everything is saved already), or no page is there to answer
    pushEvent({ lastcall: kind }); timer = setTimeout(() => letGo("late"), off ? WAIT : NAP); if (off) ear = setTimeout(() => letGo("silent"), HEAR);
  };
  // turning off was called off, or the computer woke up
  const back = (kind) => { if (going && going !== kind) return; const was = going; letGo("back"); going = ""; hold(); if (kind === "nap") return woke(); own = 0; if (was) pushEvent({ lastcall: "back" }); };
  const listen = () => {
    if (FAKE) return hold(); let buf = "";
    const p = mon = spawn("gdbus", ["monitor", "--system", "--dest", "org.freedesktop.login1", "--object-path", "/org/freedesktop/login1"], { stdio: ["ignore", "pipe", "ignore"] });
    const end = () => { if (mon !== p) return; mon = null; letGo("deaf"); going = ""; if (++tries < 20) setTimeout(listen, 5000).unref(); };
    p.on("error", end); p.on("exit", end); p.stdout.setEncoding("utf8");
    p.stdout.on("data", (d) => { if (!going) hold(); /* (not again while it's turning off or asleep) */ buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = /\.PrepareFor(Shutdown|Sleep) \((true|false)/.exec(buf.slice(0, i)); buf = buf.slice(i + 1); if (m) (m[2] === "true" ? begin : back)(m[1] === "Sleep" ? "nap" : "off"); } if (buf.length > 65536) buf = ""; });
  };
  process.on("exit", () => { try { if (mon) mon.kill(); } catch (e) { /* fine */ } });
  // the page is done: what it saved is on the drive first, then the computer goes on
  api["POST /lastcall"] = async (b) => {
    if (!t0) return { ok: true }; const kind = going, at = t0, ms = () => Math.round(mono() - at); clearTimeout(ear); if (b && b.here) { say("heard after " + ms()); return { ok: true }; }
    say((kind === "off" ? "page done" : "page locked") + " after " + ms() + ": " + String((b && b.t) || "").replace(/[^a-z0-9 ,]/g, "").slice(0, 160)); if (kind === "off") { try { await before(true); } catch (e) { /* it goes on anyway */ } }
    if (going === kind && t0 === at) letGo("ok"); return { ok: true };
  };
  if (FAKE) { api["POST /fake/lastcall"] = async (b) => { const k = b.nap ? "nap" : "off"; (b.back ? back : begin)(k); return { ok: true }; }; api["GET /fake/lastcall"] = async () => ({ held: !!lock, going, last }); }
  listen();
  return { mine: () => { own = mono() + 60000; } };
};
