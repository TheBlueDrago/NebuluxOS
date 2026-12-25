// Nebulux OS 5.1: looks after the OS page itself.
//  - When the page crashes (out of memory, say), the browser engine shows its own "Aw, Snap!" page, and before 5.1 only
//    holding the power button helped. The page keeps a line open to the helper (/api/events). When that line is gone, and
//    the browser engine that had it is still there and doesn't ask for the page again, it's started again. Everything was
//    saved, so you sign in and carry on.
//  - When the page is stuck, Ctrl + Alt + Del helps: the page answers that it heard the keys; without an answer within
//    8 seconds it's started again too.
//  - When it keeps happening with the graphics chip on, the next start uses safe graphics.
// (Which program closes when memory runs out is set by usr/local/sbin/nebulux-oom: an app, never the desktop.)
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), os = require("os");

module.exports = ({ api, run, pushEvent, FAKE }) => {
  const FILE = path.join(FAKE ? os.tmpdir() : os.homedir(), ".nebulux-again"), GPU = path.join(os.homedir(), ".config", "nebulux-gpu"), T = { dead: 10000, stuck: 8000 };
  let on = !FAKE, goneAt = 0, askedAt = 0, offUntil = 0, again = [], crash = null, busy = false, hereAt = 0; // (the pretend system only watches when a test asks: its pages come and go)
  let fakeAge = 1e6, fakeKills = 0;
  try { const c = JSON.parse(fs.readFileSync(FILE, "utf8")); const ago = c ? Date.now() - c.at : -1; if (ago >= 0 && ago < 180000) { crash = { ...c, m: mono() - ago }; again = (Array.isArray(c.ages) ? c.ages : []).map((a) => mono() - ago - a); } fs.unlinkSync(FILE); } catch (e) { /* it never happened */ }
  // how long the browser engine of the OS page has been running, in milliseconds; -1 when it isn't, and null when there was no answer
  // in time (that's no "it isn't": when memory is full everything is slow, and that's just when this is needed)
  async function age() {
    if (FAKE) return fakeAge; const r = await run("pgrep", ["-o", "-f", "class=NebuluxShell"], 8000), p = r.out.trim(); if (r.lost) return null; if (!p) return -1;
    const q = await run("ps", ["-o", "etimes=", "-p", p], 8000), s = parseInt(q.out, 10); return q.lost ? null : s >= 0 ? s * 1000 : -1;
  }
  async function restart(why) {
    const now = mono(); again = again.filter((t) => now - t < 600000); if (again.length >= 3 && now - again[again.length - 1] < 6 * T.dead) return false; // it keeps happening: not all the time
    again.push(now); crash = { at: Date.now(), why, m: now, ages: again.map((t) => now - t) }; goneAt = askedAt = now; console.error(new Date().toISOString() + " the OS page " + (why === "stuck" ? "was stuck" : "stopped") + "; starting it again (" + again.length + " in 10 minutes)");
    try { fs.writeFileSync(FILE, JSON.stringify(crash)); } catch (e) { /* only for the message */ }
    if (FAKE) { fakeKills++; return true; } fs.appendFile("/dev/ttyS0", "NEBULUX-GUARD " + why + "\n", () => {}); // (the boot test reads it)
    if (again.length > 1) try { if (fs.readFileSync(GPU, "utf8").trim() === "on") fs.writeFileSync(GPU, "failed"); } catch (e) { /* safe graphics already */ }
    for (let i = 0; i < 3 && (await run("pkill", ["-f", "class=NebuluxShell"], 10000)).lost; i++); return true; // the session starts it again
  }
  // the line closed a while ago; a page that was asked for again since (a reload) gets time to load
  const dead = (now) => !!goneAt && now >= offUntil && (askedAt >= goneAt ? now - askedAt > 4.5 * T.dead : now - goneAt > T.dead);
  async function look() {
    if (!on || busy || !dead(mono())) return; busy = true;
    try {
      const a = await age(); if (a === null) return; /* the next look asks again */ if (a < 0 || a < mono() - goneAt + 1500) { if (a < 0) goneAt = 0; return; } // not running, or started since then: the session looks after that
      if (dead(mono())) await restart("gone");
    } finally { busy = false; }
  }
  setInterval(look, FAKE ? 300 : 2000).unref();

  // Ctrl + Alt + Del: does the page still answer?
  let stuckT = 0; const sec = () => { if (!on) return; clearTimeout(stuckT); const t0 = mono(); stuckT = setTimeout(() => { if (hereAt < t0 && !goneAt && mono() >= offUntil) restart("stuck").catch(() => {}); }, T.stuck); };
  api["POST /here"] = async () => { hereAt = mono(); return { ok: true }; };

  if (FAKE) api["POST /fake/guard"] = async (b) => { if (b.on != null) on = !!b.on; if (b.ms) { T.dead = +b.ms; T.stuck = Math.min(8000, +b.ms); } if (b.age !== undefined) fakeAge = b.age === null ? null : +b.age; /* (null: no answer in time) */ if (b.sec) { pushEvent({ key: "sec" }); sec(); } if (b.reset) { again = []; crash = null; fakeKills = 0; goneAt = askedAt = offUntil = 0; } return { kills: fakeKills, gone: !!goneAt, again: again.length }; };
  return {
    join() { goneAt = 0; }, left(n) { if (!n) goneAt = mono(); }, asked() { askedAt = mono(); }, sec,
    off(ms) { offUntil = mono() + ms; }, // the computer is turning off or going to sleep
    crashed: () => (on && crash && mono() - crash.m < 180000 ? { at: crash.at, why: crash.why } : null),
  };
};
