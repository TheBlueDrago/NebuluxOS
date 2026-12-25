// Nebulux OS helper (5.0.2): App history and Battery usage. Once a minute it adds up how much processor time each app
// used (the computer's own count for every program, in /proc), by the hour, for the last 7 days, and remembers which of
// that was on battery. Task Manager's App history and Settings > Power's Battery usage by app show it.
// Everything stays on this computer, in ~/.local/share/nebulux/appuse.json.
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), os = require("os"), path = require("path");

module.exports = ({ api, FAKE, proc = "/proc", power = "/sys/class/power_supply", file, manual }) => {
  const FILE = file || path.join(os.homedir(), ".local/share/nebulux/appuse.json"), HOUR = 3600000, KEEP = 7 * 24, HZ = 100;
  let hours = [];
  try { const j = JSON.parse(fs.readFileSync(FILE, "utf8")); if (Array.isArray(j.hours)) hours = j.hours.filter((x) => x && x.h && x.a); } catch (e) { /* first time */ }
  let seen = null, dirty = false, savedAt = mono(), at = 0;
  const me = typeof process.getuid === "function" ? process.getuid() : -1;

  // which app a program belongs to: Nebulux OS itself, a web app in its own window, the Google browser, or a Linux app by its name
  const own = (cmd) => /--class=NebuluxShell|nebulux-helper|nebulux-shell/.test(cmd) ? "shell" : /(?:nebulux-apps)\/([a-z0-9][a-z0-9_-]*)/i.test(cmd) ? "w:" + /(?:nebulux-apps)\/([a-z0-9][a-z0-9_-]*)/i.exec(cmd)[1].toLowerCase() : /--class=NebuluxWeb|\/nebulux-web\b/.test(cmd) ? "google" : "";
  const BROWSERISH = /^(chromium|chromium-browse|chrome|chrome_crashpad|nacl_helper|bwrap|zypak-helper|zypak-sandbox)$/;
  const onBattery = () => { try { for (const d of fs.readdirSync(power)) { const b = power + "/" + d; let t = ""; try { t = fs.readFileSync(b + "/type", "utf8").trim(); } catch (e) { continue; } if (t === "Battery" && /Discharging/i.test(fs.readFileSync(b + "/status", "utf8"))) return true; } } catch (e) { /* no batteries */ } return false; };

  function sample() {
    if (FAKE) return;
    const P = new Map();
    let ids = []; try { ids = fs.readdirSync(proc).filter((x) => /^\d+$/.test(x)); } catch (e) { return; }
    for (const id of ids) {
      try {
        if (me >= 0 && fs.statSync(proc + "/" + id).uid !== me) continue;
        const s = fs.readFileSync(proc + "/" + id + "/stat", "latin1"), a = s.indexOf("("), b = s.lastIndexOf(")"), f = s.slice(b + 2).split(" ");
        let cmd = ""; try { cmd = fs.readFileSync(proc + "/" + id + "/cmdline", "latin1").split("\0").join(" ").slice(0, 600); } catch (e) { /* gone */ }
        P.set(+id, { comm: s.slice(a + 1, b), ppid: +f[1], t: +f[11] + +f[12], start: +f[19], cmd });
      } catch (e) { /* ended while looking */ }
    }
    // a browser's helper programs (pages, graphics) count for the window they belong to
    const memo = new Map(), app = (pid, depth) => {
      if (memo.has(pid)) return memo.get(pid); const p = P.get(pid); if (!p) return "";
      let k = own(p.cmd); if (!k && BROWSERISH.test(p.comm) && depth < 12) k = app(p.ppid, depth + 1);
      memo.set(pid, k); return k;
    }, keyOf = (pid) => app(pid, 0) || "p:" + P.get(pid).comm;
    if (seen) {
      const add = {}; let sum = 0;
      for (const [pid, p] of P) {
        const was = seen.get(pid), d = was && was.start === p.start ? p.t - was.t : p.t; if (!(d > 0)) continue;
        const k = keyOf(pid); add[k] = (add[k] || 0) + d / HZ; sum += d;
      }
      if (sum) {
        const h = Math.floor(Date.now() / HOUR) * HOUR, bat = onBattery(); let H = hours[hours.length - 1];
        if (!H || H.h !== h) { H = { h, a: {}, b: {} }; hours.push(H); hours = hours.slice(-KEEP); }
        for (const [k, v] of Object.entries(add)) { H.a[k] = Math.round(((H.a[k] || 0) + v) * 100) / 100; if (bat) H.b[k] = Math.round(((H.b[k] || 0) + v) * 100) / 100; }
        if (bat) H.bm = (H.bm || 0) + 1; dirty = true;
      }
    }
    seen = new Map([...P].map(([pid, p]) => [pid, { t: p.t, start: p.start }])); at = Date.now();
    if (dirty && mono() - savedAt > 15 * 60000) save();
  }
  function save() { dirty = false; savedAt = mono(); try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + ".tmp", JSON.stringify({ hours })); fs.renameSync(FILE + ".tmp", FILE); } catch (e) { /* the disk is full or read-only: keep it in memory */ } }
  api.appuseSample = sample; // (for the tests; not reachable from outside: it has no METHOD /path name)
  if (!FAKE && !manual) { setTimeout(sample, 5000); setInterval(sample, 60000).unref(); }
  if (!FAKE) process.on("exit", () => { if (dirty) save(); });

  // the screen asks for every hour of the last 7 days and adds up what it shows (24 hours or 7 days, on battery or all)
  api["GET /appuse"] = async () => ({ hours: FAKE ? fakeHours() : hours, now: Date.now(), at });
  api["POST /appuse/clear"] = async () => { hours = []; seen = null; if (!FAKE) save(); else fakeSet = []; return { ok: true }; };

  // the boot test: two looks two seconds apart find Nebulux OS itself using the processor
  api.appuseSelfTest = async () => { if (FAKE) return "fake"; sample(); await new Promise((ok) => setTimeout(ok, 2500)); sample(); const H = hours[hours.length - 1]; return H && H.a.shell > 0 ? "ok" : "none:" + Object.keys((H && H.a) || {}).slice(0, 4).join(","); };

  // FAKE: a made-up week so the screens can be tried on a computer that isn't running Nebulux OS
  let fakeSet = null;
  const fakeHours = () => {
    if (fakeSet) return fakeSet; const now = Math.floor(Date.now() / HOUR) * HOUR, L = [];
    for (let i = 7 * 24 - 1; i >= 0; i--) {
      const h = now - i * HOUR, hr = new Date(h).getHours(), day = hr >= 8 && hr < 23; if (!day) continue; const bat = i < 30 && hr % 3 !== 0, s = 1 + (i % 5) / 4;
      const a = { shell: 260 * s, "w:youtube": i < 48 ? 420 * s : 0, google: 180 * s, "p:vlc": i % 4 === 0 ? 300 : 0, "w:spotify": 90 * s, "p:steam": i > 100 ? 140 : 0, "p:mysteryapp": 12 };
      for (const k in a) if (!a[k]) delete a[k]; L.push({ h, a, b: bat ? { ...a } : {}, bm: bat ? 60 : 0 });
    }
    return (fakeSet = L);
  };
  if (FAKE) api["POST /fake/appuse"] = async (b) => { fakeSet = b.reset ? null : Array.isArray(b.hours) ? b.hours : fakeSet; return { ok: true }; };
};
