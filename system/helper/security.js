// Nebulux Security (4.9.8): the firewall (ufw), virus scans (ClamAV), quarantine and the protection history.
// Root jobs go through /usr/local/sbin/nebulux-secure (sudo allows only that script). Scans run as you, on your own
// folders and USB drives only. Kept in ~/.config/nebulux/security.json: { history, quarantine, allowed, lastScan }.
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, execFile } = require("child_process");

module.exports = function security({ api, FAKE, HOME, ROOTS, safe, event }) {
  const CONF = path.join(HOME, ".config", "nebulux", "security.json"), Q = path.join(HOME, ".local", "share", "nebulux", "quarantine");
  const SECURE = "/usr/local/sbin/nebulux-secure", DB = "/var/lib/clamav", TEST = "NEBULUX-TEST-VIRUS-" + "SAMPLE";
  const run = (cmd, args, ms) => new Promise((res) => execFile(cmd, args, { timeout: ms || 15000, maxBuffer: 4 << 20 }, (e, out, err) => res({ ok: !e, code: e ? (typeof e.code === "number" ? e.code : -1) : 0, out: String(out || ""), err: String(err || "") })));
  const sudo = (args, ms) => run("sudo", ["-n", SECURE, ...args], ms);
  let S = null;
  const load = () => { if (S) return S; try { S = JSON.parse(fs.readFileSync(CONF, "utf8")); } catch (e) { S = {}; } S.history = S.history || []; S.quarantine = S.quarantine || []; S.allowed = S.allowed || []; return S; };
  const save = () => { try { fs.mkdirSync(path.dirname(CONF), { recursive: true }); fs.writeFileSync(CONF, JSON.stringify(S)); } catch (e) { /* read-only */ } };
  const note = (kind, text, level, extra) => { load(); S.history.unshift(Object.assign({ id: Math.random().toString(36).slice(2, 10), at: Date.now(), kind, text, level: level || "ok" }, extra || {})); S.history = S.history.slice(0, 150); save(); };

  // ---- the firewall ----
  const fake = { fw: true, phoneshare: true, finder: true };
  const firewall = async () => {
    if (FAKE) return { available: true, on: fake.fw, phoneshare: fake.phoneshare, finder: fake.finder };
    if (!fs.existsSync(SECURE) || !fs.existsSync("/usr/sbin/ufw")) return { available: false, reason: "The firewall comes with the Nebulux OS 4.9.8 USB. Make a new USB from the newest download to get it." };
    const r = await sudo(["status"], 10000), o = r.out + r.err;
    if (!r.ok && !/Status:/.test(o)) return { available: false, reason: "The firewall didn't answer." };
    return { available: true, on: /Status:\s*active/.test(o), phoneshare: /8420\/tcp\s+ALLOW/.test(o), finder: /5353\/udp\s+ALLOW/.test(o) };
  };
  api["POST /sec/firewall"] = async (b) => {
    const on = !!b.on;
    if (FAKE) fake.fw = on; else { const r = await sudo(["firewall", on ? "on" : "off"], 20000); if (!r.ok) throw new Error("The firewall couldn't be turned " + (on ? "on" : "off") + ": " + (r.err || r.out).trim().split("\n").pop()); }
    note("firewall", on ? "The firewall was turned on." : "The firewall was turned off.", on ? "ok" : "warn"); return firewall();
  };
  api["POST /sec/allow"] = async (b) => {
    const k = b.what === "finder" ? "finder" : b.what === "phoneshare" ? "phoneshare" : ""; if (!k) throw new Error("That isn't something the firewall can let through.");
    if (FAKE) fake[k] = !!b.on; else { const r = await sudo(["allow", k, b.on ? "on" : "off"], 15000); if (!r.ok) throw new Error((r.err || r.out).trim().split("\n").pop() || "That didn't work."); }
    note("firewall", (k === "finder" ? "Printer and device finding" : "Phone Share") + (b.on ? " can get through the firewall." : " is blocked by the firewall."), "info"); return firewall();
  };

  // ---- the virus scanner ----
  const defsInfo = () => {
    if (FAKE) return { installed: true, at: load().fakeDefs || 0 };
    const installed = fs.existsSync("/usr/bin/clamscan"); let at = 0;
    try { for (const f of fs.readdirSync(DB)) if (/\.(cvd|cld)$/.test(f)) at = Math.max(at, fs.statSync(path.join(DB, f)).mtimeMs); } catch (e) { /* none */ }
    return { installed, at };
  };
  const freeMB = () => { try { return Math.round(+/MemAvailable:\s+(\d+)/.exec(fs.readFileSync("/proc/meminfo", "utf8"))[1] / 1024); } catch (e) { return 99999; } };
  let job = null;
  api["POST /sec/defs"] = async () => {
    if (!FAKE && (!fs.existsSync(SECURE) || !defsInfo().installed)) throw new Error("The virus scanner comes with the Nebulux OS 4.9.8 USB. Make a new USB from the newest download to get it.");
    if (job && !job.done) throw new Error("Wait for the " + (job.kind === "defs" ? "update" : "scan") + " to finish.");
    job = { id: "j" + Date.now(), kind: "defs", done: false, error: "", files: 0, total: 0, found: [] };
    const j = job;
    (async () => {
      if (FAKE) { await new Promise((r) => setTimeout(r, 900)); load().fakeDefs = Date.now(); save(); }
      else { const r = await sudo(["defs"], 905000); const o = (r.out + r.err).trim();
        if (!r.ok && !/up[- ]to[- ]date|updated/i.test(o)) j.error = /can't connect|Can't download|resolve|connect/i.test(o) ? "Nebulux Security couldn't reach the virus definitions. Check the internet and try again." : "The update didn't work: " + o.split("\n").pop().slice(0, 160); }
      j.done = true; if (!j.error) note("defs", "Virus definitions are up to date.", "ok"); else note("defs", j.error, "warn");
      event({ sec: { kind: "defs", done: true, error: j.error } });
    })();
    return { id: j.id };
  };
  const skipDir = (p) => p === Q || p.startsWith(Q + path.sep) || /\/\.(cache|npm|local\/share\/Trash)$/.test(p) || p === path.dirname(CONF);
  // every file under the folders, without holding up the helper (big USB drives have many)
  const walk = async (dirs, max) => { const out = []; let n = 0; const go = async (p) => { if (out.length >= max) return; let st; try { st = await fs.promises.lstat(p); } catch (e) { return; }
    if (st.isSymbolicLink()) return; if (st.isDirectory()) { if (skipDir(p)) return; let L = []; try { L = await fs.promises.readdir(p); } catch (e) { return; } for (const x of L) await go(path.join(p, x)); } else if (st.isFile()) out.push(p); if (++n % 2000 === 0) await new Promise((r) => setImmediate(r)); };
    for (const d of dirs) await go(d); return out; };
  const targets = (b) => {
    if (b.kind === "full") return ROOTS();
    if (b.kind === "custom") { const L = (b.paths || []).slice(0, 50).map((p) => safe(p)); if (!L.length) throw new Error("Pick a file or folder to scan."); return L; }
    // quick: where new programs and downloads land, and what starts by itself
    return [path.join(HOME, "Downloads"), path.join(HOME, "Desktop"), path.join(HOME, ".config", "autostart"), path.join(HOME, ".wine", "drive_c", "users"), path.join(HOME, ".local", "share", "applications")].filter((p) => fs.existsSync(p));
  };
  api["POST /sec/scan"] = async (b) => {
    if (job && !job.done) throw new Error("Wait for the " + (job.kind === "defs" ? "update" : "scan") + " to finish.");
    const d = defsInfo(); if (!d.installed) throw new Error("The virus scanner comes with the Nebulux OS 4.9.8 USB. Make a new USB from the newest download to get it.");
    if (!d.at) throw new Error("Get the virus definitions first, so the scanner knows what to look for.");
    if (!FAKE && freeMB() < 1100) throw new Error("Scanning needs about 1.1 GB of free memory, and " + freeMB() + " MB is free. Close a few apps and try again.");
    const kind = ["quick", "full", "custom"].includes(b.kind) ? b.kind : "quick", dirs = targets(Object.assign({}, b, { kind }));
    job = { id: "j" + Date.now(), kind, done: false, files: 0, total: 0, found: [], cur: "", t0: mono() }; const files = await walk(dirs, 400000), allowed = new Set(load().allowed.map((a) => a.path + "\n" + a.threat));
    job = { id: "j" + Date.now(), kind, done: false, error: "", files: 0, total: files.length, found: [], cur: "", t0: mono(), stopped: false };
    const j = job, found = (p, threat) => { if (allowed.has(p + "\n" + threat)) return; let size = 0; try { size = fs.statSync(p).size; } catch (e) { /* gone */ } j.found.push({ path: p, name: path.basename(p), threat, size }); };
    const finish = () => {
      j.done = true; j.secs = Math.round((mono() - j.t0) / 1000); const what = kind === "quick" ? "Quick scan" : kind === "full" ? "Full scan" : "Scan";
      if (j.stopped) note("scan", what + " stopped after " + j.files + (j.files === 1 ? " file." : " files."), "info");
      else if (j.error) note("scan", what + " didn't finish: " + j.error, "warn");
      else { load().lastScan = { at: Date.now(), kind, files: j.files, threats: j.found.length }; save();
        note("scan", what + ": " + j.files + (j.files === 1 ? " file, " : " files, ") + (j.found.length ? j.found.length + (j.found.length === 1 ? " threat found." : " threats found.") : "no threats found."), j.found.length ? "bad" : "ok", { threats: j.found.map((f) => ({ path: f.path, threat: f.threat })) }); }
      event({ sec: { kind: "scan", done: true, files: j.files, threats: j.found.length, error: j.error, stopped: j.stopped } });
    };
    if (FAKE) {
      (async () => { for (const p of files) { if (j.stopped) break; j.cur = p; j.files++;
        try { const fd = fs.openSync(p, "r"), buf = Buffer.alloc(1 << 20), n = fs.readSync(fd, buf, 0, buf.length, 0); fs.closeSync(fd); if (buf.subarray(0, n).includes(TEST)) found(p, "Nebulux.Test.Sample"); } catch (e) { /* unreadable */ }
        if (j.files % 40 === 0) await new Promise((r) => setTimeout(r, 15)); }
        finish(); })();
      return { id: j.id, total: j.total };
    }
    if (!files.length) { finish(); return { id: j.id, total: 0 }; }
    const list = path.join(os.tmpdir(), "nx-scan-" + process.pid + ".txt"); fs.writeFileSync(list, files.join("\n"));
    const p = spawn("nice", ["-n", "10", "clamscan", "--stdout", "--no-summary", "--max-filesize=200M", "--max-scansize=400M", "--file-list=" + list], { stdio: ["ignore", "pipe", "pipe"] });
    j.kill = () => { try { p.kill("SIGTERM"); } catch (e) { /* gone */ } };
    let rest = "", err = "";
    p.stdout.on("data", (dd) => { rest += dd; const L = rest.split("\n"); rest = L.pop(); for (const l of L) { const m = /^(.*): (.+) FOUND$/.exec(l); if (m) found(m[1], m[2]); if (/: (OK|Empty file|.+ FOUND|.*ERROR)$/.test(l)) { j.files++; j.cur = l.replace(/: [^:]*$/, ""); } } });
    p.stderr.on("data", (dd) => { err = (err + dd).slice(-1000); });
    p.on("exit", (code) => { fs.rm(list, () => {}); if (!j.stopped && code === 2 && !j.files) j.error = /No supported database/i.test(err) ? "The virus definitions are missing. Get them, then scan again." : (err.trim().split("\n").pop() || "The scanner stopped.").slice(0, 200); finish(); });
    p.on("error", (e) => { j.error = e.message; finish(); });
    return { id: j.id, total: j.total };
  };
  api["GET /sec/job"] = async () => (job ? { id: job.id, kind: job.kind, done: job.done, error: job.error, files: job.files, total: job.total, cur: job.cur ? path.basename(job.cur) : "", found: job.found, stopped: !!job.stopped, secs: job.secs || Math.round((mono() - (job.t0 || mono())) / 1000) } : { none: true });
  api["POST /sec/stop"] = async () => { if (job && !job.done) { job.stopped = true; if (job.kill) job.kill(); } return { ok: true }; };

  // ---- what to do with a threat ----
  const moveOne = async (a, z) => { try { await fs.promises.rename(a, z); } catch (e) { if (e.code !== "EXDEV") throw e; await fs.promises.copyFile(a, z); await fs.promises.rm(a, { force: true }); } }; // (to or from a USB drive it's a copy; taking a file out of quarantine to one failed before 5.1)
  api["POST /sec/act"] = async (b) => {
    const what = b.do, p = safe(b.path), threat = String(b.threat || "").slice(0, 120); load();
    if (what === "quarantine") {
      fs.mkdirSync(Q, { recursive: true, mode: 0o700 }); const id = Math.random().toString(36).slice(2, 12), to = path.join(Q, id); await moveOne(p, to);
      try { fs.chmodSync(to, 0o200); } catch (e) { /* fine */ }
      S.quarantine.unshift({ id, name: path.basename(p), from: p, threat, at: Date.now(), size: fs.statSync(to).size }); note("threat", threat + " was put in quarantine: " + path.basename(p), "ok", { path: p });
    } else if (what === "delete") { await fs.promises.rm(p, { force: true }); note("threat", threat + " was deleted: " + path.basename(p), "ok", { path: p }); }
    else if (what === "allow") { S.allowed.unshift({ path: p, threat, at: Date.now() }); S.allowed = S.allowed.slice(0, 200); note("threat", threat + " was allowed: " + path.basename(p), "warn", { path: p }); }
    else throw new Error("Pick quarantine, delete or allow.");
    if (job && job.found) job.found = job.found.filter((f) => f.path !== p);
    save(); return { ok: true };
  };
  api["POST /sec/quarantine"] = async (b) => {
    load(); const i = S.quarantine.findIndex((x) => x.id === b.id); if (i < 0) throw new Error("That file isn't in quarantine any more."); const x = S.quarantine[i], f = path.join(Q, x.id);
    if (b.do === "restore") { let to = x.from; safe(path.dirname(to)); if (fs.existsSync(to)) { const e = path.extname(to); to = to.slice(0, to.length - e.length) + " (restored)" + e; }
      fs.chmodSync(f, 0o600); await moveOne(f, to); S.allowed.unshift({ path: to, threat: x.threat, at: Date.now() }); note("threat", x.name + " was taken out of quarantine and allowed.", "warn", { path: to }); }
    else if (b.do === "delete") { fs.rmSync(f, { force: true }); note("threat", x.name + " was deleted from quarantine.", "ok"); }
    else throw new Error("Pick restore or delete.");
    S.quarantine.splice(i, 1); save(); return { ok: true };
  };
  api["POST /sec/unallow"] = async (b) => { load(); S.allowed = S.allowed.filter((a) => !(a.path === b.path && a.threat === b.threat)); save(); return { ok: true }; };
  if (FAKE) api["POST /fake/sec-reset"] = async () => { if (job && job.kill) job.kill(); job = null; S = null; Object.assign(fake, { fw: true, phoneshare: true, finder: true }); fs.rmSync(CONF, { force: true }); fs.rmSync(Q, { recursive: true, force: true }); return { ok: true }; };
  api["POST /sec/clear"] = async () => { load(); S.history = []; save(); return { ok: true }; };

  // ---- this computer ----
  const device = () => {
    if (FAKE) return { uefi: true, secureBoot: false, tpm: true, tpmVersion: "2.0" };
    const uefi = fs.existsSync("/sys/firmware/efi"); let secureBoot = null;
    try { const f = fs.readdirSync("/sys/firmware/efi/efivars").find((n) => n.startsWith("SecureBoot-")); if (f) { const b = fs.readFileSync("/sys/firmware/efi/efivars/" + f); secureBoot = b[b.length - 1] === 1; } } catch (e) { /* not readable */ }
    const tpm = fs.existsSync("/sys/class/tpm/tpm0"); let tpmVersion = "";
    try { tpmVersion = fs.readFileSync("/sys/class/tpm/tpm0/tpm_version_major", "utf8").trim() === "2" ? "2.0" : "1.2"; } catch (e) { tpmVersion = tpm ? "" : ""; }
    return { uefi, secureBoot, tpm, tpmVersion };
  };
  api["GET /sec/status"] = async () => { load(); return { firewall: await firewall(), av: defsInfo(), lastScan: S.lastScan || null, device: device(), quarantine: S.quarantine, allowed: S.allowed, history: S.history.slice(0, 100), busy: job && !job.done ? { kind: job.kind } : null, freeMB: FAKE ? 4000 : freeMB() }; };

  // in the boot test's virtual computer: the firewall answers and the scanner finds a made-up sample (its own one-line
  // definition, so nothing has to be downloaded and no real virus is ever written)
  api["POST /sec/selftest"] = async () => {
    if (FAKE) return { ok: true };
    const fw = await firewall(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "nx-sec-")), f = path.join(dir, "sample.txt"), db = path.join(dir, "test.hdb");
    fs.writeFileSync(f, TEST + "\n"); let scan = "no clamscan";
    const sig = await run("sigtool", ["--md5", f], 10000);
    if (sig.ok) { fs.writeFileSync(db, sig.out.trim().replace(/:[^:]*$/, ":Nebulux.Test.Sample") + "\n"); const r = await run("clamscan", ["--stdout", "--no-summary", "-d", db, f], 60000); scan = /Nebulux\.Test\.Sample(\.UNOFFICIAL)? FOUND/.test(r.out) ? "found" : "missed (" + (r.out + r.err).trim().slice(0, 120) + ")"; }
    fs.rmSync(dir, { recursive: true, force: true });
    return { firewall: fw.available ? (fw.on ? "on" : "off") + (fw.phoneshare ? " phoneshare" : "") + (fw.finder ? " finder" : "") : "unavailable: " + fw.reason, scan };
  };
};
