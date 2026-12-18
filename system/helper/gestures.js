// Nebulux OS 4.10.1: touchpad gestures. Three fingers up shows every window, down shows the desktop, left or right goes
// to the app used before; four fingers left or right goes to the next desktop.
// The touchpad's swipes come from libinput (its debug-events tool, run by root through /usr/local/sbin/nebulux-gestures,
// because only root can read the touchpad). Only the swipe lines are used; keys are never read.
"use strict";
const fs = require("fs"), { spawn } = require("child_process");
const SCRIPT = "/usr/local/sbin/nebulux-gestures";

module.exports = ({ api, FAKE, event }) => {
  let proc = null, want = false, state = "off", restarts = 0, sw = null;
  const has = () => FAKE || fs.existsSync(SCRIPT);
  // one swipe: add up how far the fingers moved, and when they lift, the longer way wins
  function line(s) {
    const m = /GESTURE_SWIPE_(BEGIN|UPDATE|END)\s+\+?[\d.]+s\s+(\d+)(.*)$/.exec(s); if (!m) return;
    const [, kind, n, rest] = m, f = +n;
    if (kind === "BEGIN") { sw = { f, x: 0, y: 0 }; return; }
    if (!sw) return;
    if (kind === "UPDATE") { const d = /(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)/.exec(rest); if (d) { sw.x += +d[1]; sw.y += +d[2]; } return; }
    const g = sw; sw = null; if (/cancelled/.test(rest) || g.f < 3) return;
    const ax = Math.abs(g.x), ay = Math.abs(g.y); if (Math.max(ax, ay) < 40) return; // a small move isn't a swipe
    const dir = ax > ay ? (g.x > 0 ? "right" : "left") : (g.y > 0 ? "down" : "up");
    event({ gesture: { fingers: Math.min(g.f, 4), dir } });
  }
  function start() {
    if (FAKE || proc || !has()) return;
    state = "on"; let buf = "";
    proc = spawn("sudo", ["-n", SCRIPT], { stdio: ["ignore", "pipe", "ignore"] });
    proc.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } if (buf.length > 8192) buf = ""; });
    proc.on("exit", (code) => {
      proc = null; if (!want) { state = "off"; return; }
      if (code === 3) { state = "none"; return; } // no touchpad tools
      // started again a few times if it stops (a touchpad plugged in or out), then left off
      if (++restarts > 5) { state = "failed"; return; }
      setTimeout(() => want && start(), 3000);
    });
  }
  const stop = () => { want = false; if (proc) { try { proc.kill("SIGTERM"); } catch (e) { /* gone */ } } state = "off"; };
  api["GET /gestures"] = async () => ({ available: has(), on: want, state });
  api["POST /gestures"] = async (b) => {
    if (!has()) throw new Error("Touchpad gestures come with the Nebulux OS 4.10.1 USB. Write the new Nebulux OS to your USB to get them.");
    if (b.on) { want = true; restarts = 0; start(); } else stop();
    return { available: true, on: want, state };
  };
  // the boot test: the touchpad reader starts as root and lists the computer's input devices
  api["POST /gestures/selftest"] = async () => {
    if (FAKE || !has()) return { result: has() ? "ok" : "missing" };
    return new Promise((done) => {
      const p = spawn("sudo", ["-n", SCRIPT], { stdio: ["ignore", "pipe", "ignore"] }); let out = "", fin = false;
      const end = (r) => { if (fin) return; fin = true; try { p.kill("SIGTERM"); } catch (e) { /* gone */ } done({ result: r }); };
      p.stdout.on("data", (d) => { out += d; if (/DEVICE_ADDED/.test(out)) end("ok"); });
      p.on("exit", (c) => end(c === 3 ? "no libinput" : "stopped " + c));
      setTimeout(() => end("no devices"), 8000);
    });
  };
  // tests: a made-up swipe, as libinput prints it
  if (FAKE) api["POST /fake/gesture"] = async (b) => { for (const s of [].concat(b.lines || [])) line(String(s)); return { ok: true }; };
  return { line };
};
