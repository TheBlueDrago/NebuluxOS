// Nebulux OS 5.1: does the USB Nebulux OS started from keep changes, and turning that on. The work is done by
// /usr/local/sbin/nebulux-persist (as root; it refuses every drive but the start-up USB). The page: js/saving.js.
"use strict";
const mono = require("./mono.js");
const { spawn } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const TOOL = "/usr/local/sbin/nebulux-persist", MADE = "/run/nebulux-persist.made", FOLDERS = ["Desktop", "Documents", "Downloads", "Pictures", "Music", "Videos"];
module.exports = ({ api, run, FAKE }) => {
  const fake = { state: process.env.NX_FAKE_PERSIST === "0" ? "can" : "on", how: "add", bytes: 27.4e9, why: "", fail: "", fit: true, ms: 250, files: [], apps: 0, again: 0 };
  let job = null, known = null, at = 0;
  const check = async (now) => {
    if (FAKE) return { state: fake.state, how: fake.how, bytes: fake.bytes, why: fake.why };
    if (known && !now && mono() - at < 60000) return known; let r = null;
    if (fs.existsSync(TOOL)) { const x = await run("sudo", ["-n", TOOL, "check"], 40000); try { r = JSON.parse(x.out.trim().split("\n").pop()); } catch (e) { r = null; } }
    else { let on = false; try { on = fs.readdirSync("/run/live/persistence").length > 0; } catch (e) { on = false; } r = on ? { state: "on" } : { state: "no", why: "old" }; }
    known = r && r.state ? r : { state: "no", why: "unknown" }; at = mono(); return known;
  };
  api["GET /saving"] = async () => check();
  api["GET /saving/job"] = async () => job || { step: "", done: true };
  api["POST /saving/make"] = async (b) => {
    if (job && !job.done) throw new Error("Saving is being turned on already."); const c = await check(true); if (c.state !== "can") throw new Error(c.state === "no" ? "Saving can't be turned on for this USB." : "Saving is on already.");
    const mb = b.mb === "all" ? "all" : String(Math.max(1024, Math.min(99999999, Math.floor(+b.mb) || 1024))), j = job = { step: "room", done: false, error: "", copied: false, bytes: 0 };
    const end = (error) => { if (j.done) return; j.error = error; j.done = true; known = null; };
    if (FAKE) { fake.mb = mb; const S = ["prepare", "copy", "finish"]; const next = () => { if (fake.fail && S.length === 2) return end(fake.fail); const s = S.shift(); if (!s) { fake.state = "restart"; j.copied = fake.fit; j.bytes = fake.bytes; return end(""); } j.step = s; setTimeout(next, fake.ms); }; setTimeout(next, fake.ms); return { ok: true }; }
    const p = spawn("sudo", ["-n", TOOL, "make", mb], { stdio: ["ignore", "pipe", "ignore"] }); let buf = "", good = false;
    p.stdout.setEncoding("utf8"); p.stdout.on("data", (d) => { buf += d; const L = buf.split("\n"); buf = L.pop(); for (const l of L) { let o; try { o = JSON.parse(l); } catch (e) { continue; } if (o.error) j.error = String(o.error).slice(0, 400); else if (o.step === "done") { good = true; j.copied = !!o.copied; j.bytes = +o.bytes || 0; } else if (o.step) j.step = String(o.step); } });
    p.on("error", () => end("The tool that turns on saving couldn't start.")); p.on("close", () => end(good ? "" : j.error || "It stopped before it was finished. Restart the computer and try again."));
    return { ok: true };
  };
  // what would be gone if the computer turned off now: your files and the apps you added (since it started)
  api["GET /saving/lose"] = async () => {
    if (FAKE) return { files: fake.files.length, names: fake.files.slice(0, 3), apps: fake.apps };
    const H = os.homedir(), up = "/run/live/overlay/rw" + H, base = fs.existsSync(up) ? up : H, names = []; let files = 0, left = 4000, apps = 0;
    const walk = async (d) => { let L; try { L = await fs.promises.readdir(d, { withFileTypes: true }); } catch (e) { return; } for (const e of L) { if (left-- < 0) return; if (e.name.startsWith(".")) continue; if (e.isDirectory()) await walk(path.join(d, e.name)); else if (e.isFile()) { files++; if (names.length < 3) names.push(e.name); } } };
    for (const f of FOLDERS) await walk(path.join(base, f)); try { apps = fs.readdirSync(path.join(H, ".local", "share", "flatpak", "app")).length; } catch (e) { apps = 0; }
    return { files, names, apps };
  };
  if (FAKE) api["POST /fake/saving"] = async (b) => { if (b.reset) { job = null; Object.assign(fake, { state: "on", how: "add", bytes: 27.4e9, why: "", fail: "", fit: true, ms: 250, files: [], apps: 0, again: 0, mb: "" }); } for (const k of Object.keys(fake)) if (b[k] !== undefined) fake[k] = b[k]; return Object.assign({}, fake); };
  // the computer restarts or turns off: what changed since saving was turned on goes to the USB too
  return { last: async () => { if (FAKE) { if (fake.state === "restart") fake.again++; return; } if (fs.existsSync(MADE)) await run("sudo", ["-n", TOOL, "again"], 280000); } };
};
