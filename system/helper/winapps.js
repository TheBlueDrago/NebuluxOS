// Nebulux OS system helper: Windows programs (.exe and .msi files), opened with Wine from Flathub, and updates for the
// real apps from the Store. Wine is free and runs many Windows programs, not all of them. It isn't part of the USB: it
// is set up the first time someone opens a Windows program.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { spawn } = require("child_process"), { lnkTarget, exeIcon } = require("./winfiles.js");
const WINE = "org.winehq.Wine";
// the name a window gets on the taskbar when it doesn't belong to an app the OS knows ("setup.exe" -> "xw-setup-exe")
const keyOf = (cls) => "xw-" + String(cls || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);

// wmctrl -lx lines: "0x00a00001  0 hello 64.exe.hello 64.exe  computer Window title". A Windows program's class can have
// spaces in it, so the two equal halves are matched first.
const HOST = require("os").hostname().replace(/[^a-z0-9]/gi, "\\$&");
function parseWindow(l) {
  const w = /^(0x[0-9a-f]+)\s+(-?\d+)\s+(.+\.(?:exe|tmp|com|scr))\.\3\s+(\S+)\s?(.*)$/i.exec(l);
  if (w) return { id: w[1], desk: +w[2], cls: w[3].toLowerCase(), exe: true, title: w[5].trim(), rest: "" };
  // "github desktop.GitHub Desktop  nebulux-os GitHub Desktop": a class can have spaces; the computer's own name ends it
  const h = new RegExp("^(0x[0-9a-f]+)\\s+(-?\\d+)\\s+(\\S.*?)\\s+" + HOST + "(?:\\s(.*))?$", "i").exec(l);
  if (h) return { id: h[1], desk: +h[2], cls: h[3].toLowerCase(), rest: " " + String(h[4] || "").trim().toLowerCase(), title: String(h[4] || "").trim() };
  const m = /^(0x[0-9a-f]+)\s+(-?\d+)\s+(\S+ \([^)]*\)\S*|\S+)(.*)$/i.exec(l); if (!m) return null;
  return { id: m[1], desk: +m[2], cls: m[3].toLowerCase(), rest: (m[4] || "").toLowerCase(), title: String(m[4] || "").trim().replace(/^\S+\s*/, "") };
}

function winapps({ api, run, FAKE, HOME, safe, installApp, nativeList, windows, comeFront, jobs, rootOf }) {
  const DATA = path.join(HOME, ".var", "app", WINE, "data"), MENU = path.join(DATA, "applications", "wine");
  let fake = { ready: false, opened: [], programs: [] }, updating = null, updated = 0;
  const ready = async () => (FAKE ? fake.ready : (await nativeList()).includes(WINE));
  const freeSpace = async () => { if (FAKE) return 19.5e9; try { const s = await fs.promises.statfs(HOME); return s.bavail * s.bsize; } catch (e) { const r = await run("df", ["-B1", "--output=avail", HOME], 8000); return +(r.out.trim().split("\n")[1] || 0); } };
  // the newest stable Wine: Flathub keeps one for each yearly set of shared parts ("stable-26.08")
  async function branch() {
    const r = await run("flatpak", ["remote-ls", "--user", "flathub", "--app", "--columns=application,branch"], 60000);
    const v = r.out.split("\n").map((l) => l.trim().split(/\s+/)).filter((x) => x[0] === WINE && /^stable-[\d.]+$/.test(x[1] || "")).map((x) => x[1]).sort();
    return v[v.length - 1] || "";
  }
  const okExe = (p) => /\.(exe|msi|lnk)$/i.test(p);
  const start = async (args, dir) => {
    // Windows programs see Documents, Downloads, Desktop, Pictures, Music and Videos (Wine's own rule), and the USB drive
    // the program is on. The rest of the home folder, where the web browser keeps its things, stays out of their reach.
    const root = rootOf(dir), extra = root && root !== HOME ? ["--filesystem=" + root] : [];
    const LOG = path.join(os.tmpdir(), "nebulux-windows-program.log"), log = fs.openSync(LOG, "w");
    const p = spawn("flatpak", ["run", "--user", ...extra, "--cwd=" + dir, WINE, ...args], { detached: true, stdio: ["ignore", "ignore", log], cwd: dir }); let gone = null; p.on("error", () => { gone = 127; }); p.on("exit", (c) => { gone = c || 0; }); p.unref(); fs.closeSync(log);
    // its window comes to the front when it shows up (an installer can take a while the first time)
    (async () => { const had = new Set((await windows()).map((x) => x.id)); await comeFront(async () => (await windows()).filter((x) => x.exe && !had.has(x.id) && x.title), { wait: 250, ms: 60000, name: "exe" }); })().catch(() => {});
    // a program that can't start at all says so right away
    for (let k = 0; k < 12 && gone === null; k++) await new Promise((ok) => setTimeout(ok, 100));
    if (gone) { let t = ""; try { t = fs.readFileSync(LOG, "utf8"); } catch (e) { /* nothing written */ } if (/^(error|bwrap):/m.test(t)) throw new Error("That program couldn't be opened: " + (/^(?:error|bwrap): (.*)$/m.exec(t) || [])[1].slice(0, 160)); }
  };
  // "C:\\Program Files\\App\\app.exe" as a place in Wine's own C: drive (Windows doesn't mind capital letters, this system does)
  const DRIVE = path.join(DATA, "wine", "drive_c"), icons = new Map();
  const inDrive = (w) => { const m = /^c:\\(.*)$/i.exec(w || ""); if (!m) return ""; let p = DRIVE; for (const part of m[1].split("\\").filter(Boolean)) { if (part === "..") return ""; let q = path.join(p, part); if (!fs.existsSync(q)) { let L = []; try { L = fs.readdirSync(p); } catch (e) { return ""; } const n = L.find((x) => x.toLowerCase() === part.toLowerCase()); if (!n) return ""; q = path.join(p, n); } p = q; } return p; };
  const iconFor = (exe) => { let st; try { st = fs.statSync(exe); } catch (e) { return ""; } const k = exe + ":" + st.mtimeMs; if (!icons.has(k)) { const i = exeIcon(exe); icons.set(k, i ? "data:image/x-icon;base64," + i.toString("base64") : ""); } return icons.get(k); };
  // what installers put in the Windows Start menu
  function shortcuts(out, seen) {
    const places = [path.join(DRIVE, "ProgramData", "Microsoft", "Windows", "Start Menu", "Programs")]; try { for (const u of fs.readdirSync(path.join(DRIVE, "users"))) places.push(path.join(DRIVE, "users", u, "AppData", "Roaming", "Microsoft", "Windows", "Start Menu", "Programs")); } catch (e) { /* no people yet */ }
    const walk = (d, deep) => { let L = []; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } for (const x of L) { const p = path.join(d, x.name); if (x.isDirectory()) { if (deep < 5) walk(p, deep + 1); continue; } if (!/\.lnk$/i.test(x.name)) continue;
      const name = x.name.slice(0, -4), win = lnkTarget(p), exe = inDrive(win); if (!exe || !/\.exe$/i.test(exe) || /uninst|remove |readme|manual|website|documentation/i.test(name + " " + path.basename(exe)) || seen.has(name)) continue; seen.add(name); out.push({ name, file: "lnk:" + path.relative(DRIVE, p), exe: keyOf(path.basename(exe)), icon: iconFor(exe) }); } };
    for (const d of places) walk(d, 0);
  }
  // the Windows programs someone installed, like the Windows Start menu
  async function programs() {
    if (FAKE) return fake.programs;
    const out = [], seen = new Set();
    const walk = (d, deep) => { let L = []; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } for (const x of L) { const p = path.join(d, x.name); if (x.isDirectory() && deep < 6) walk(p, deep + 1); else if (/\.desktop$/.test(x.name)) one(p); } };
    const icon = (n) => { const base = path.join(DATA, "icons", "hicolor"); for (const s of ["256x256", "128x128", "64x64", "48x48", "32x32"]) { const f = path.join(base, s, "apps", n + ".png"); if (fs.existsSync(f)) { try { if (fs.statSync(f).size < 200000) return "data:image/png;base64," + fs.readFileSync(f).toString("base64"); } catch (e) { /* no picture */ } } } return ""; };
    const one = (p) => { let t = ""; try { t = fs.readFileSync(p, "utf8"); } catch (e) { return; } const g = (k) => ((new RegExp("^" + k + "=(.*)$", "m").exec(t) || [])[1] || "").trim(); const name = g("Name");
      if (!name || /uninstall|readme|help|manual|website|documentation/i.test(name) || seen.has(name)) return; seen.add(name); out.push({ name, file: path.relative(MENU, p), icon: icon(g("Icon")) }); };
    walk(MENU, 0); shortcuts(out, seen); return out.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60);
  }
  api["GET /wine"] = async () => { const r = await ready(); return { ready: r, available: FAKE || fs.existsSync("/usr/bin/flatpak"), job: jobs()[WINE] || null, free: r ? null : await freeSpace(), programs: r ? await programs() : [] }; };
  api["POST /wine/setup"] = async () => {
    if (await ready()) return { state: "done" };
    if (FAKE) { setTimeout(() => { fake.ready = true; }, 900); }
    return installApp(WINE, FAKE ? "" : branch);
  };
  api["POST /wine/open"] = async (b) => {
    const p = safe(b.path); if (!okExe(p)) throw new Error("That isn't a Windows program."); if (!fs.statSync(p).isFile()) throw new Error("That's a folder.");
    if (!(await ready())) throw new Error("Windows programs aren't set up yet.");
    if (FAKE) { fake.opened.push(path.basename(p)); return { ok: true }; }
    await start(/\.lnk$/i.test(p) ? ["start", "/unix", p] : /\.msi$/i.test(p) ? ["msiexec", "/i", "Z:" + p.replace(/\//g, "\\")] : [p], path.dirname(p)); return { ok: true, wm: keyOf(path.basename(p)) };
  };
  api["POST /wine/program"] = async (b) => {
    const P = (await programs()).find((x) => x.file === b.file); if (!P) throw new Error("That program isn't here any more.");
    if (FAKE) { fake.opened.push(P.name); return { ok: true }; }
    if (P.file.startsWith("lnk:")) { await start(["start", "C:\\" + P.file.slice(4).replace(/\//g, "\\")], path.join(HOME, "Documents")); return { ok: true, wm: P.exe }; }
    // what the menu entry runs: wine "C:\\ProgramData\\...\\Name.lnk" (a .desktop file writes each \ as \\\\, and a space as "\\ ")
    const ex = (/^Exec=(.*)$/m.exec(fs.readFileSync(path.join(MENU, P.file), "utf8")) || [])[1] || "", at = ex.search(/[A-Z]:\\/i);
    if (at < 0) throw new Error("That program couldn't be opened."); const win = ex.slice(at).replace(/\\\\/g, "\\").replace(/\\\\/g, "\\").replace(/\\ /g, " ").trim().replace(/^"|"$/g, "");
    await start(["start", win], path.join(HOME, "Documents")); return { ok: true };
  };
  // the settings where Windows programs are removed ("Add or remove programs")
  api["POST /wine/manage"] = async () => { if (!(await ready())) throw new Error("Windows programs aren't set up yet."); if (FAKE) { fake.opened.push("uninstaller"); return { ok: true }; } await start(["uninstaller"], path.join(HOME, "Documents")); return { ok: true }; };
  if (FAKE) api["POST /fake/wine"] = async (b) => { if ("ready" in b) fake.ready = !!b.ready; if (b.programs) fake.programs = b.programs; if (b.clear) fake.opened = []; return fake; };

  // ---------- updates for the real apps ----------
  // Once a day while the computer is on (and from the Store's Library): flatpak brings every app and its shared parts up
  // to date in the background. An app that's open keeps running and is new the next time it opens.
  const STAMP = path.join(HOME, ".config", "nebulux", "apps-updated");
  const last = () => { if (FAKE) return updated; try { return +fs.readFileSync(STAMP, "utf8") || 0; } catch (e) { return 0; } };
  async function update() {
    if (updating) return updating;
    updating = { state: "updating", started: Date.now() };
    const end = (o) => { updated = Date.now(); if (!FAKE && !o.error) { try { fs.mkdirSync(path.dirname(STAMP), { recursive: true }); fs.writeFileSync(STAMP, String(updated)); } catch (e) { /* tries again tomorrow */ } } lastResult = o; updating = null; };
    if (FAKE) { setTimeout(() => end({ changed: 2 }), 1200); return updating; }
    (async () => {
      const r = await run("flatpak", ["update", "--user", "-y", "--noninteractive"], 3600000);
      if (!r.ok) return end({ error: /space|ENOSPC/i.test(r.err) ? "There isn't enough space to update your apps." : "The apps couldn't be updated. Check the internet connection." });
      await run("flatpak", ["uninstall", "--user", "--unused", "-y", "--noninteractive"], 600000); // old shared parts nothing uses any more
      end({ changed: (r.out.match(/^Updating /gm) || []).length });
    })().catch(() => end({ error: "The apps couldn't be updated." }));
    return updating;
  }
  let lastResult = null;
  api["GET /native/updates"] = async () => ({ updating: !!updating, last: last(), result: lastResult });
  api["POST /native/update"] = async () => { await update(); return { updating: true }; };
  if (!FAKE) setInterval(async () => {
    try { if (updating || Date.now() - last() < 20 * 3600000) return; const L = await nativeList(); if (!L.length) return; if (Object.values(jobs()).some((j) => j.state === "installing")) return;
      const n = await run("nmcli", ["-t", "-f", "GENERAL.METERED", "device", "show"], 8000); if (n.lost || /:yes/.test(n.out)) return; // not over a phone hotspot or another limited connection
      update(); } catch (e) { /* next time */ }
  }, 15 * 60000).unref();
  return {};
}
module.exports = winapps; module.exports.keyOf = keyOf; module.exports.parseWindow = parseWindow; module.exports.WINE = WINE;
