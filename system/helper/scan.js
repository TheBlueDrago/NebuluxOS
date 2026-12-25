// Scan (4.9.8): scanners and all-in-one printers, through SANE (sane-airscan finds most network and USB ones by itself).
// A scan is saved straight into Pictures/Scans as a .png; the Scan app turns pages into a PDF when you want one.
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), { spawn, execFile } = require("child_process");

module.exports = function scan({ api, FAKE, HOME, event }) {
  const OUT = path.join(HOME, "Pictures", "Scans");
  const has = () => FAKE || fs.existsSync("/usr/bin/scanimage");
  const stamp = () => { const d = new Date(), z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}`; };
  const free = (p) => { if (!fs.existsSync(p)) return p; const e = path.extname(p), b = p.slice(0, -e.length); for (let i = 2; i < 999; i++) if (!fs.existsSync(`${b} (${i})${e}`)) return `${b} (${i})${e}`; return p; };
  let cache = null, job = null;

  // the scanners: "device `airscan:e0:HP OfficeJet 8010' is a eSCL HP OfficeJet 8010 ip=192.168.1.20"
  api["POST /scan/list"] = async (b) => {
    if (!has()) return { available: false, devices: [] };
    if (cache && !b.fresh && mono() - cache.at < 60e3) return { available: true, devices: cache.devices };
    let devices = [];
    if (FAKE) devices = [{ id: "test:0", name: "Nebulux Test Scanner", kind: "flatbed and feeder", feeder: true }];
    else {
      const r = await new Promise((res) => execFile("scanimage", ["-L"], { timeout: 30000 }, (e, out) => res(String(out || ""))));
      for (const l of r.split("\n")) { const m = /^device `([^']+)' is a (.+)$/.exec(l.trim()); if (!m || /^v4l:/.test(m[1])) continue;
        const name = m[2].replace(/\s+ip=\S+$/, "").replace(/^(eSCL|WSD|flatbed scanner|multi-function peripheral)\s+/i, "").trim() || m[1];
        if (!devices.some((d) => d.name === name)) devices.push({ id: m[1], name, kind: /WSD|eSCL/.test(m[2]) ? "network" : "USB", feeder: null }); }
    }
    cache = { at: mono(), devices }; return { available: true, devices };
  };

  // { device, mode: color|gray|bw, dpi: 100..600, source: flatbed|feeder } -> one page (or every page in the feeder)
  api["POST /scan/go"] = async (b) => {
    if (!has()) throw new Error("Scanning comes with the Nebulux OS 4.9.8 USB. Make a new USB from the newest download to get it.");
    if (job && !job.done) throw new Error("A scan is already running.");
    const dev = String(b.device || ""); if (!/^[\w:.@\/%=,+ -]{1,200}$/.test(dev)) throw new Error("Pick a scanner first.");
    const mode = { color: "Color", gray: "Gray", bw: "Lineart" }[b.mode] || "Color", dpi = [75, 100, 150, 200, 300, 400, 600].includes(+b.dpi) ? +b.dpi : 300, feeder = b.source === "feeder";
    fs.mkdirSync(OUT, { recursive: true });
    const id = "s" + Date.now(), base = "Scan " + stamp(), j = job = { id, done: false, error: "", files: [], started: mono() };
    const finish = (err) => { j.done = true; j.error = err || ""; event({ scan: { id, done: true, files: j.files, error: j.error } }); };
    if (FAKE) {
      // a made-up page: a white sheet with a few lines of "writing", the size of a letter page at this dpi (kept small)
      setTimeout(() => { try { const n = feeder ? 2 : 1; for (let k = 1; k <= n; k++) { const f = free(path.join(OUT, base + (n > 1 ? " page " + k : "") + ".png")); fs.writeFileSync(f, fakePage(k)); j.files.push(f); } finish(); } catch (e) { finish(e.message); } }, 700);
      return { id };
    }
    const tmp = path.join(OUT, "." + id); fs.mkdirSync(tmp, { recursive: true });
    const args = ["-d", dev, "--format=png", "--mode", mode, "--resolution", String(dpi)];
    if (feeder) args.push("--source", "ADF", "--batch=" + path.join(tmp, "p%03d.png")); else args.push("-o", path.join(tmp, "p001.png"));
    const p = spawn("scanimage", args, { stdio: ["ignore", "ignore", "pipe"] }); let err = "";
    j.kill = () => { try { p.kill("SIGTERM"); } catch (e) { /* gone */ } };
    p.stderr.on("data", (d) => { err = (err + d).slice(-800); });
    const t = setTimeout(j.kill, 5 * 60e3);
    p.on("error", (e) => { clearTimeout(t); finish(e.message); });
    p.on("exit", (code) => {
      clearTimeout(t); let pages = []; try { pages = fs.readdirSync(tmp).filter((n) => /\.png$/.test(n) && fs.statSync(path.join(tmp, n)).size > 0).sort(); } catch (e) { /* none */ }
      pages.forEach((n, i) => { const f = free(path.join(OUT, base + (pages.length > 1 ? " page " + (i + 1) : "") + ".png")); fs.renameSync(path.join(tmp, n), f); j.files.push(f); });
      fs.rm(tmp, { recursive: true, force: true }, () => {});
      if (pages.length) return finish();
      const e = err.trim().split("\n").pop() || "";
      finish(j.cancelled ? "Stopped." : /Document feeder out of documents|no more documents/i.test(e) ? "There's no paper in the feeder." : /Device busy/i.test(e) ? "The scanner is busy. Wait a moment and try again." : /Invalid argument|not supported/i.test(e) && feeder ? "This scanner has no page feeder. Pick Flatbed." : /open device|Error during device I\/O|not found/i.test(e) ? "The scanner didn't answer. Check that it's on and connected, then try again." : "The scan didn't work" + (e ? ": " + e.slice(0, 160) : "."));
    });
    return { id };
  };
  api["GET /scan/job"] = async () => (job ? { id: job.id, done: job.done, error: job.error, files: job.files, secs: Math.round((mono() - job.started) / 1000) } : { none: true });
  api["POST /scan/stop"] = async () => { if (job && !job.done && job.kill) { job.cancelled = true; job.kill(); } return { ok: true }; };
  if (FAKE) api["POST /fake/scan-reset"] = async () => { job = null; cache = null; return { ok: true }; };

  // in the boot test's virtual computer: the scanner programs answer (there is no scanner in it)
  api["POST /scan/selftest"] = async () => new Promise((res) => execFile("scanimage", ["--version"], { timeout: 15000 }, (e, out) => res(e ? "missing" : /scanimage/.test(String(out)) ? "ok" : "odd")));

  // a tiny made-up scan for the test helper: an uncompressed PNG (no image library needed)
  function fakePage(k) {
    const W = 340, H = 440, raw = Buffer.alloc((W * 3 + 1) * H);
    for (let y = 0; y < H; y++) { const row = y * (W * 3 + 1); raw[row] = 0; for (let x = 0; x < W; x++) { const ink = (y > 40 && y < 52 && x > 30 && x < 250) || (y % 26 > 18 && y > 80 && y < 400 && x > 30 && x < 310 - ((y * 7 + k * 13) % 90)); const v = ink ? 40 : 250; raw.fill(v, row + 1 + x * 3, row + 4 + x * 3); } }
    const zlib = require("zlib"), crc = (b) => { let c, t = crc.t; if (!t) { t = crc.t = []; for (let n = 0; n < 256; n++) { c = n; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
    const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  }
};
