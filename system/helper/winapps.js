// Nebulux OS system helper: Windows programs (.exe and .msi files), opened with Wine from Flathub, and updates for the
// real apps from the Store. Wine is free and runs many Windows programs, not all of them. It isn't part of the USB: it
// is set up the first time someone opens a Windows program.
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), os = require("os");
const { spawn } = require("child_process"), { lnkTarget, exeIcon, installedIn } = require("./winfiles.js");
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

function winapps({ api, run, FAKE, HOME, safe, installApp, nativeList, windows, comeFront, jobs, tidy, rootOf, roots, dpi }) {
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
  // what's wrong with a file that only looks like a program (5.1): cut off while downloading, a web page saved as .exe, for another kind of computer
  const wrong = async (p) => {
    const b = Buffer.alloc(4096); let n = 0, size = 0; const f = await fs.promises.open(p, "r"); try { n = (await f.read(b, 0, 4096, 0)).bytesRead; size = (await f.stat()).size; } finally { await f.close(); }
    const name = path.basename(p), no = name + " isn't a Windows program. It may be damaged, or only partly downloaded. Try downloading it again.";
    if (/\.msi$/i.test(p)) return FAKE || n > 8 && b.readUInt32BE(0) === 0xd0cf11e0 ? "" : no;
    const small = () => { // the parts it says it has don't fit in the file: the rest never came
      const at = b.readUInt32LE(60), k = b.readUInt16LE(at + 6), tab = at + 24 + b.readUInt16LE(at + 20); let end = 0; for (let i = 0; i < k && tab + i * 40 + 24 <= n; i++) if (b.readUInt32LE(tab + i * 40 + 16)) end = Math.max(end, b.readUInt32LE(tab + i * 40 + 16) + b.readUInt32LE(tab + i * 40 + 20)); return end > size + 4096; };
    if (/\.exe$/i.test(p)) { if ((n < 64 && !FAKE) || b.toString("latin1", 0, 2) !== "MZ") return no; const at = b.readUInt32LE(60); if (at + 6 > n) return ""; const s = b.toString("latin1", at, at + 2), kind = b.readUInt16LE(at + 4);
      if (s === "NE") return name + " is made for very old versions of Windows (16-bit). It can't be opened."; if (s === "PE" && [0xaa64, 0x1c0, 0x1c4].includes(kind)) return name + " is made for computers with an ARM chip. Look for the version for 64-bit (x64) computers."; if (s === "PE" && at + 24 <= n && small()) return no; }
    return "";
  };
  // ---------- one box for all of them (5.1) ----------
  // All Windows programs share one Wine server. When every program had a box of its own, that server sat in the first one's box, where the
  // process numbers of the others mean something else: "stop program 4" stopped the server itself, and every open Windows program was dead
  // from then on (an installer that no longer reacted to Install, settings that were lost, programs that never showed up in Start). Now
  // there's one box with a small script in it: it waits at a pipe for the number of a note that says what to start, and ends by itself a few
  // seconds after the last Windows program.
  const BOX = path.join(HOME, ".var", "app", WINE, "cache", "nebulux"), ASK = path.join(BOX, "ask"), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const KEEP = [ // (runs in the box, with bash)
    'D=${1:?}; cd "$D" || exit 1; rm -f -- "${D:?}/ask" "${D:?}"/*.log "${D:?}"/*.end; mkfifo ask || exit 1; exec 3<>ask',
    'take() { local n=$1 A; [[ $n =~ ^[0-9]+$ && -f $D/$n.go ]] || return 0; mapfile -d "" -t A < "$D/$n.go"; rm -f -- "${D:?}/${n:?}.go"',
    '  ( cd "${A[0]}" 2>/dev/null || cd; "${A[@]:1}" < /dev/null > /dev/null 2> "$D/$n.log"; echo $? > "$D/$n.end" ) 3>&- & }',
    'busy() { local c x; [ -n "$(jobs -rp)" ] && return 0; for c in /proc/[0-9]*/comm; do x=; { read -r x < "$c"; } 2>/dev/null; [[ $x == wineserver* ]] && return 0; done; return 1; }',
    'more() { local f r=1; for f in "$D"/*.go; do [ -e "$f" ] || continue; f=${f##*/}; take "${f%.go}"; r=0; done; return $r; }',
    'more; while :; do if read -r -t 3 n <&3; then take "$n"; elif ! busy; then more || exit 0; fi; done',
  ].join("\n");
  // the pipe, when a box is waiting at it. Only a pipe: Windows programs can change this folder, and nothing may be written through a link they put there
  const pipe = () => { let fd = -1; try { fd = fs.openSync(ASK, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK | fs.constants.O_NOFOLLOW); if (fs.fstatSync(fd).isFIFO()) return fd; } catch (e) { /* nobody is waiting */ } if (fd >= 0) fs.closeSync(fd); return -1; };
  const waiting = () => { const fd = pipe(); if (fd >= 0) fs.closeSync(fd); return fd >= 0; };
  const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return ""; } };
  // Windows programs see Documents, Downloads, Desktop, Pictures, Music and Videos (Wine's own rule) and the drives that are plugged in, also
  // the ones that come later. The rest of the home folder, where the web browser keeps its things, stays out of their reach.
  const outside = (r) => r && r !== HOME && r !== "/media" && !r.startsWith("/media/");
  let sees = null; // the places outside of /media the open box can see
  async function openBox() {
    const L = roots().filter(outside), LOG = path.join(os.tmpdir(), "nebulux-windows-program.log"), log = fs.openSync(LOG, "w"); let gone = null;
    const p = spawn("flatpak", ["run", "--user", "--filesystem=/media", ...L.map((r) => "--filesystem=" + r.replace(/[\\:]/g, "\\$&")), "--command=bash", WINE, "-c", KEEP, "nebulux-windows-programs", BOX], { detached: true, stdio: ["ignore", "ignore", log], cwd: HOME });
    p.on("error", () => { gone = 127; }); p.on("exit", (c) => { gone = c === null ? 1 : c; }); p.unref(); fs.closeSync(log); sees = L;
    for (const t0 = mono(); gone === null && !waiting() && mono() - t0 < 60000;) await sleep(40);
    if (gone) throw new Error("Windows programs couldn't be started" + ((m) => (m ? ": " + m[1].slice(0, 160) : "."))(/^(?:error|bwrap): (.*)$/m.exec(read(LOG))));
  }
  let nr = 0;
  async function ask(dir, cmd) {
    fs.mkdirSync(BOX, { recursive: true }); const n = Math.round(mono()) + String(nr++ % 1000).padStart(3, "0"), go = path.join(BOX, n + ".go"), taken = async (ms) => { for (const t = mono(); fs.existsSync(go);) { if (mono() - t > ms) return false; await sleep(30); } return true; };
    fs.writeFileSync(go, [dir, ...cmd].join("\0") + "\0", { flag: "wx" });
    try {
      for (const t0 = mono(); mono() - t0 < 90000;) {
        const fd = pipe(); if (fd < 0) await openBox(); // it takes what's waiting for it by itself
        else { try { fs.writeSync(fd, n + "\n"); } catch (e) { /* it was just ending */ } finally { fs.closeSync(fd); } }
        if (await taken(fd < 0 ? 8000 : 1500)) return n;
      }
      throw new Error("Windows programs didn't answer. Try again.");
    } catch (e) { fs.rmSync(go, { force: true }); throw e; }
  }

  // Wine's own drive C: with its settings is made once, completely, before anything opens. Again after an update of Wine, and once on computers
  // where it was cut off half way: there no shortcuts could be made, so programs people installed never showed up in Start.
  const READY = path.join(DATA, "nebulux-ready"); let preparing = null, tried = false;
  const version = () => { try { return path.basename(fs.readlinkSync(path.join(HOME, ".local", "share", "flatpak", "app", WINE, "current", "active"))); } catch (e) { return ""; } };
  const made = () => (FAKE ? fake.prepared !== false : tried || (!!version() && read(READY).trim() === version() && fs.existsSync(path.join(DATA, "wine", "system.reg"))));
  const prepared = () => made() && !preparing;
  const prepare = () => preparing || (preparing = (async () => {
    if (made() || waiting()) return; const v = version(); tried = true; // (once: a set-up that can't finish doesn't keep anyone from trying to open a program)
    const n = await ask(HOME, ["bash", "-c", 'unset DISPLAY WAYLAND_DISPLAY; timeout 900 wine wineboot -u && timeout 300 wineserver -w && [ -s "$WINEPREFIX/system.reg" ] && echo "$1" > "$2"', "bash", v, READY]);
    for (const t0 = mono(); !fs.existsSync(path.join(BOX, n + ".end")) && mono() - t0 < 1260000;) await sleep(150);
  })().catch(() => {}).then(() => { preparing = null; }));

  // Settings > Display > Scale, as Windows programs know it: dots per inch (96 is 100 percent). Wine reads it when it starts as a whole, so it's
  // written in its settings file while nothing of it runs. With a Windows program open, the next ones have the size of that one.
  const REG = path.join(DATA, "wine", "user.reg"), size = async () => {
    let t = ""; try { t = fs.readFileSync(REG, "latin1"); } catch (e) { return; } const L = t.split(/^(?=\[)/m), i = L.findIndex((x) => x.startsWith("[Control Panel\\\\Desktop]")), m = i < 0 ? null : /^"LogPixels"=dword:([0-9a-f]+)/m.exec(L[i]), want = dpi(); if (i < 0 || (m ? parseInt(m[1], 16) : 96) === want) return;
    for (let k = 0; k < 90 && waiting(); k++) { if ((await windows()).some((x) => x.exe && x.title)) return; await sleep(100); } if (waiting()) return; // (it ends a few seconds after the last program)
    const now = fs.readFileSync(REG, "latin1"); if (now !== t) return size(); // it was just written
    const line = '"LogPixels"=dword:' + want.toString(16).padStart(8, "0"); L[i] = m ? L[i].replace(m[0], line) : L[i].replace(/\n*$/, (e) => "\n" + line + (e || "\n")); fs.writeFileSync(REG + ".new", L.join(""), "latin1"); fs.renameSync(REG + ".new", REG);
  };
  let line = Promise.resolve(); const inLine = (f) => { const p = line.then(f); line = p.catch(() => {}); return p; }; // one after the other: two at once would each open a box
  const start = async (args, dir) => {
    const n = await inLine(async () => {
      await prepare(); const root = rootOf(dir);
      if (outside(root) && waiting() && !(sees || []).includes(root)) { // a drive this box can't see
        if ((await windows()).some((x) => x.exe && x.title)) throw new Error("Close your other Windows programs first, then open this one again. They can't see its drive yet.");
        for (let k = 0; k < 100 && waiting(); k++) await sleep(100);
      }
      await size().catch(() => {}); const had = new Set((await windows()).map((x) => x.id)), nr = await ask(dir, ["wine", ...args]);
      // its window comes to the front when it shows up (an installer can take a while the first time)
      comeFront(async () => (await windows()).filter((x) => x.exe && !had.has(x.id) && x.title), { wait: 250, ms: 60000, name: "exe" }).catch(() => {});
      return nr;
    });
    // a program that can't start at all says so right away
    for (let k = 0; k < 15 && !fs.existsSync(path.join(BOX, n + ".end")); k++) await sleep(100);
    if (+read(path.join(BOX, n + ".end")) && /bad exe format|not a valid|c000007b|c000012f|cannot find|not found|failed to (open|load|start)/i.test(read(path.join(BOX, n + ".log")))) throw new Error("That file isn't a Windows program this computer can open.");
  };
  // "C:\\Program Files\\App\\app.exe" as a place in Wine's own C: drive (Windows doesn't mind capital letters, this system does)
  const DRIVE = path.join(DATA, "wine", "drive_c"), icons = new Map();
  const inDrive = (w) => { const m = /^c:\\(.*)$/i.exec(w || ""); if (!m) return ""; let p = DRIVE; for (const part of m[1].split("\\").filter(Boolean)) { if (part === "..") return ""; let q = path.join(p, part); if (!fs.existsSync(q)) { let L = []; try { L = fs.readdirSync(p); } catch (e) { return ""; } const n = L.find((x) => x.toLowerCase() === part.toLowerCase()); if (!n) return ""; q = path.join(p, n); } p = q; } return p; };
  const iconFor = (exe) => { let st; try { st = fs.statSync(exe); } catch (e) { return ""; } const k = exe + ":" + st.mtimeMs; if (!icons.has(k)) { const i = exeIcon(exe); icons.set(k, i ? "data:image/x-icon;base64," + i.toString("base64") : ""); } return icons.get(k); };
  // what installers put in the Windows Start menu
  function shortcuts(out, seen) {
    const places = [path.join(DRIVE, "ProgramData", "Microsoft", "Windows", "Start Menu", "Programs")]; try { for (const u of fs.readdirSync(path.join(DRIVE, "users"))) places.push(path.join(DRIVE, "users", u, "AppData", "Roaming", "Microsoft", "Windows", "Start Menu", "Programs")); } catch (e) { /* no people yet */ }
    const walk = (d, deep) => { let L = []; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } for (const x of L) { const p = path.join(d, x.name); if (x.isDirectory()) { if (deep < 5) walk(p, deep + 1); continue; } if (!/\.lnk$/i.test(x.name)) continue;
      const name = x.name.slice(0, -4), win = lnkTarget(p), exe = inDrive(win); if (!exe || !/\.exe$/i.test(exe) || /uninst|remove |readme|manual|website|documentation/i.test(name + " " + path.basename(exe)) || seen.has(name)) continue; seen.add(name); out.push({ name, file: "lnk:" + path.relative(DRIVE, p), exe: keyOf(path.basename(exe)), icon: iconFor(exe), at: exe }); } };
    for (const d of places) walk(d, 0);
  }
  // ---------- what's installed, and removing it (5.2) ----------
  // Every installer writes down in Wine's settings what it put here. Settings > Apps shows that list, with the version, who made it and the
  // size, and removes a program with its own uninstaller. Wine saves these settings every half minute and after the last program has closed, so
  // a program whose uninstaller is gone counts as removed right away.
  const REGS = ["system.reg", "user.reg"].map((f) => path.join(DATA, "wine", f)); let regs = "", wrote = [];
  const ENV = { programfiles: "C:\\Program Files", "programfiles(x86)": "C:\\Program Files (x86)", programdata: "C:\\ProgramData", systemroot: "C:\\windows", windir: "C:\\windows", systemdrive: "C:" }, full = (s) => s.replace(/%([^%]+)%/g, (m, k) => ENV[k.toLowerCase()] || m);
  const exeOf = (cmd) => { const m = /^\s*"([^"]+)"/.exec(cmd) || /^\s*(.+?\.exe)(?=\s|$)/i.exec(cmd) || /^\s*(\S+)/.exec(cmd); return m ? m[1] : ""; };
  // a program's own folder. Never one that programs share: everything in "Program Files" would be a part of it
  const own = (d) => { const p = d ? path.relative(DRIVE, d).toLowerCase().split(path.sep).filter(Boolean) : []; if (!p.length || p[0] === "windows" || p[0] === "..") return "";
    if (/^program files( \(x86\))?$/.test(p[0])) return p.length > 1 && p[1] !== "common files" ? d : ""; if (p[0] === "programdata") return p.length > 1 && p[1] !== "microsoft" ? d : "";
    if (p[0] === "users") return p[2] === "appdata" && p.length > (p[4] === "programs" ? 5 : 4) ? d : ""; return d; };
  const icoOf = (f) => { if (/\.exe$/i.test(f)) return iconFor(f); try { return /\.ico$/i.test(f) && fs.statSync(f).size < 300000 ? "data:image/x-icon;base64," + fs.readFileSync(f).toString("base64") : ""; } catch (e) { return ""; } };
  function installed() {
    if (FAKE) return fake.installed || [];
    const now = REGS.map((f) => { try { const s = fs.statSync(f); return s.mtimeMs + ":" + s.size; } catch (e) { return ""; } }).join();
    if (now !== regs) { wrote = REGS.flatMap((f, i) => { try { return installedIn(fs.readFileSync(f, "latin1")).map((x) => ({ ...x, key: i + ":" + x.id })); } catch (e) { return []; } }); regs = now; }
    const seen = new Set(), out = [];
    for (const x of wrote) {
      const un = x.msi ? "" : exeOf(full(x.cmd)), file = inDrive(un); if (/^c:\\/i.test(un) && !file) continue; // (it's gone: what's left is only the note about it)
      const k = (x.name + "|" + x.version).toLowerCase(); if (seen.has(k)) continue; seen.add(k); // (some write it down twice, for 32-bit and 64-bit)
      const pic = inDrive(full(x.icon).replace(/"/g, "").replace(/,\s*-?\d+\s*$/, "")), home = own(inDrive(full(x.dir).replace(/"/g, ""))) || own(file && path.dirname(file)) || own(pic && path.dirname(pic));
      out.push({ key: x.key, id: x.id, name: x.name, version: x.version, publisher: x.publisher, size: x.size, icon: pic ? icoOf(pic) : "", home });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 200);
  }
  // which one of them a program in Start belongs to: by its folder, else by the same name (without version numbers), when that's only one
  const plain = (s) => s.toLowerCase().replace(/\([^)]*\)|\b(version|x64|x86|64-bit|32-bit)\b|\bv?\d+(\.\d+)+\b/g, " ").replace(/[^a-z0-9+#]+/g, " ").trim();
  const partOf = (p, L) => { const at = p.at ? p.at.toLowerCase() : "", H = L.filter((x) => x.home && at.startsWith(x.home.toLowerCase() + path.sep)).sort((a, b) => b.home.length - a.home.length); if (H.length) return H[0].key; const N = L.filter((x) => plain(x.name) && plain(x.name) === plain(p.name)); return N.length === 1 ? N[0].key : undefined; };
  // the Windows place in what a menu entry runs: wine "C:\\ProgramData\\...\\Name.lnk" (a .desktop file writes each \ as \\\\, and a space as "\\ ")
  const winIn = (t) => { const ex = (/^Exec=(.*)$/m.exec(t) || [])[1] || "", at = ex.search(/[A-Z]:\\/i); return at < 0 ? "" : ex.slice(at).replace(/\\\\/g, "\\").replace(/\\\\/g, "\\").replace(/\\ /g, " ").trim().replace(/^"|"$/g, ""); };
  // the Windows programs someone installed, like the Windows Start menu
  async function programs() {
    if (FAKE) return fake.programs;
    const out = [], seen = new Set();
    const walk = (d, deep) => { let L = []; try { L = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; } for (const x of L) { const p = path.join(d, x.name); if (x.isDirectory() && deep < 6) walk(p, deep + 1); else if (/\.desktop$/.test(x.name)) one(p); } };
    const icon = (n) => { const base = path.join(DATA, "icons", "hicolor"); for (const s of ["256x256", "128x128", "64x64", "48x48", "32x32"]) { const f = path.join(base, s, "apps", n + ".png"); if (fs.existsSync(f)) { try { if (fs.statSync(f).size < 200000) return "data:image/png;base64," + fs.readFileSync(f).toString("base64"); } catch (e) { /* no picture */ } } } return ""; };
    const one = (p) => { let t = ""; try { t = fs.readFileSync(p, "utf8"); } catch (e) { return; } const g = (k) => ((new RegExp("^" + k + "=(.*)$", "m").exec(t) || [])[1] || "").trim(); const name = g("Name");
      if (!name || /uninstall|readme|help|manual|website|documentation/i.test(name) || seen.has(name)) return; seen.add(name); const lnk = inDrive(winIn(t)); out.push({ name, file: path.relative(MENU, p), icon: icon(g("Icon")), at: /\.lnk$/i.test(lnk) ? inDrive(lnkTarget(lnk)) : lnk }); };
    walk(MENU, 0); shortcuts(out, seen); return out.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60);
  }
  api["GET /wine"] = async () => { const r = await ready(); return { ready: r && !(jobs()[WINE] && jobs()[WINE].state === "installing"), prepared: prepared(), available: FAKE || fs.existsSync("/usr/bin/flatpak"), job: jobs()[WINE] || null, free: r ? null : await freeSpace(), ...(r ? await all() : { programs: [], installed: [] }) }; };
  const all = async () => { const L = installed(); return { programs: (await programs()).map(({ at, ...p }) => ({ ...p, un: p.un || partOf({ ...p, at }, L) })), installed: L.map(({ id, home, ...x }) => x) }; };
  api["POST /wine/uninstall"] = async (b) => {
    const P = installed().find((x) => x.key === b.key); if (!P) throw new Error("That program isn't here any more."); if (!(await ready())) throw new Error("Windows programs aren't set up yet.");
    if (FAKE) { fake.opened.push("uninstall " + P.name); if (!fake.keeps) setTimeout(() => { fake.installed = fake.installed.filter((x) => x.key !== b.key); fake.programs = fake.programs.filter((x) => x.un !== b.key); }, 1500); return { ok: true }; }
    await start(["uninstaller", "--remove", P.id], path.join(HOME, "Documents")); return { ok: true };
  };
  api["POST /wine/setup"] = async () => {
    if (jobs()[WINE] && jobs()[WINE].state === "installing") return jobs()[WINE];
    if (await ready()) { if (prepared()) return { state: "done" }; if (FAKE) setTimeout(() => { fake.prepared = true; }, 2500); else inLine(prepare); return { state: "installing", msg: "Almost done..." }; }
    if (FAKE) { setTimeout(() => { fake.ready = true; }, 900); }
    return installApp(WINE, FAKE ? "" : branch, () => inLine(prepare));
  };
  api["POST /wine/check"] = async (b) => { const p = safe(b.path); return { wrong: okExe(p) ? await wrong(p) : "" }; };
  api["POST /wine/open"] = async (b) => {
    const p = safe(b.path); if (!okExe(p)) throw new Error("That isn't a Windows program."); if (!fs.statSync(p).isFile()) throw new Error("That's a folder.");
    if (!(await ready())) throw new Error("Windows programs aren't set up yet.");
    if (FAKE) { fake.opened.push(path.basename(p)); return { ok: true }; }
    { const w = await wrong(p); if (w) throw new Error(w); }
    await start(/\.lnk$/i.test(p) ? ["start", "/unix", p] : /\.msi$/i.test(p) ? ["msiexec", "/i", "Z:" + p.replace(/\//g, "\\")] : [p], path.dirname(p)); return { ok: true, wm: keyOf(path.basename(p)) };
  };
  api["POST /wine/program"] = async (b) => {
    const P = (await programs()).find((x) => x.file === b.file); if (!P) throw new Error("That program isn't here any more.");
    if (FAKE) { fake.opened.push(P.name); return { ok: true }; }
    if (P.file.startsWith("lnk:")) { await start(["start", "C:\\" + P.file.slice(4).replace(/\//g, "\\")], path.join(HOME, "Documents")); return { ok: true, wm: P.exe }; }
    const win = winIn(fs.readFileSync(path.join(MENU, P.file), "utf8")); if (!win) throw new Error("That program couldn't be opened.");
    await start(["start", win], path.join(HOME, "Documents")); return { ok: true };
  };
  // the settings where Windows programs are removed ("Add or remove programs")
  api["POST /wine/manage"] = async () => { if (!(await ready())) throw new Error("Windows programs aren't set up yet."); if (FAKE) { fake.opened.push("uninstaller"); return { ok: true }; } await start(["uninstaller"], path.join(HOME, "Documents")); return { ok: true }; };
  if (FAKE) api["POST /fake/wine"] = async (b) => { if ("ready" in b) fake.ready = !!b.ready; if ("prepared" in b) fake.prepared = !!b.prepared; if (b.programs) fake.programs = b.programs; if (b.installed) fake.installed = b.installed; if ("keeps" in b) fake.keeps = !!b.keeps; if (b.clear) fake.opened = []; return fake; };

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
      await tidy(); // old shared parts nothing uses any more
      tried = false; if ((await ready()) && !prepared()) await inLine(prepare); // a new Wine brings its own settings up to date before the next program opens
      end({ changed: (r.out.match(/^Updating /gm) || []).length });
    })().catch(() => end({ error: "The apps couldn't be updated." }));
    return updating;
  }
  let lastResult = null;
  api["GET /native/updates"] = async () => ({ updating: !!updating, last: last(), result: lastResult });
  api["POST /native/update"] = async () => { await update(); return { updating: true }; };
  if (!FAKE) setInterval(async () => {
    try { if (updating || Math.abs(Date.now() - last()) < 20 * 3600000) return; const L = await nativeList(); if (!L.length) return; if (Object.values(jobs()).some((j) => j.state === "installing")) return;
      const n = await run("nmcli", ["-t", "-f", "GENERAL.METERED", "device", "show"], 8000); if (n.lost || /:yes/.test(n.out)) return; // not over a phone hotspot or another limited connection
      update(); } catch (e) { /* next time */ }
  }, 15 * 60000).unref();
  if (!FAKE) setTimeout(() => { ready().then((r) => { if (r && !prepared()) return inLine(prepare); }).catch(() => {}); }, 90000).unref(); // from before 5.1, or cut off half way: made ready while nobody waits for it
  return {};
}
module.exports = winapps; module.exports.keyOf = keyOf; module.exports.parseWindow = parseWindow; module.exports.WINE = WINE;
