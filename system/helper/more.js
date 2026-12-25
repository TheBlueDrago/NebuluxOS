// Nebulux OS system helper, part 2:
//   files (Documents, Downloads, Pictures, Music, Videos, Desktop, the Recycle Bin and plugged-in USB drives),
//   displays (a TV or monitor on HDMI: duplicate, second screen only, this screen only), sound output (speakers or
//   the TV), wireless casting to a Miracast TV, and screenshots.
// The computer's own drives are never shown or mounted: only removable drives, and never the Nebulux OS USB itself.
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), os = require("os");
const { spawn } = require("child_process");
const drivekind = require("./drivekind.js");

module.exports = function more({ api, run: start, FAKE, event, words }) {
  // 5.1: what four small programs did with the windows goes over the direct link to the display (quick.js), without starting them
  let quick = null; const run = async (cmd, args, ms) => (quick && (cmd === "wmctrl" || cmd === "xdotool" || cmd === "xprop" || cmd === "xwininfo") && (await quick(cmd, args, ms))) || start(cmd, args, ms);
  // ---------- where files may live ----------
  const HOME = FAKE ? path.join(os.tmpdir(), "nx-fake-home") : os.homedir();
  const scale = require("./scale.js")({ HOME, FAKE, run }); // (5.1: how big everything on the screen is)
  const MEDIA = FAKE ? path.join(os.tmpdir(), "nx-fake-media") : path.join("/media", os.userInfo().username);
  const TRASH = path.join(HOME, ".local", "share", "Trash"), TFILES = path.join(TRASH, "files"), TINFO = path.join(TRASH, "info");
  const FOLDERS = ["Desktop", "Documents", "Downloads", "Pictures", "Music", "Videos"];
  for (const d of [...FOLDERS.map((f) => path.join(HOME, f)), path.join(HOME, "Pictures", "Screenshots"), TFILES, TINFO]) { try { fs.mkdirSync(d, { recursive: true }); } catch (e) { /* read-only */ } }
  if (FAKE) seedFake();

  let seen = null; // (while a long list of names is looked at in one go, each folder is only looked up once)
  const real = (p) => { if (seen && seen.has(p)) return seen.get(p); let r = null; try { r = fs.realpathSync(p); } catch (e) { /* it isn't there */ } if (seen) seen.set(p, r); return r; };
  const atOnce = (job) => { if (seen) return job(); seen = new Map(); try { return job(); } finally { seen = null; } };
  // 5.1: a USB drive that's slow or failing must not hold up the taskbar, the sound and saving. So every place a job is about is looked
  // up here first, without blocking. After that it's in the computer's memory, and the job itself can ask again in no time.
  // Jobs about the same place start in the order they came in (a text that's saved twice must end as the second one), and while one
  // still waits for a drive, the next one about that place doesn't ask the drive as well.
  const MANY = 20000, fsp = fs.promises, peek = (p) => fsp.realpath(p).then((r) => fsp.stat(r)).catch(() => null), turn = new Map();
  const ahead = (b) => {
    const P = (x) => typeof x === "string" && x.length < 4097 && path.isAbsolute(x) && !x.includes("\0"), many = [b.paths, b.files].filter(Array.isArray).flatMap((L) => L.slice(0, MANY)).filter(P), one = [b.path, b.dir, b.to].filter(P); if (!one.length && !many.length) return null;
    const L = new Set([...one, ...many]), n = typeof b.name === "string" && b.name && !/[\\/\0]/.test(b.name) ? b.name : ""; if (P(b.path)) { L.add(path.dirname(b.path)); if (n) L.add(path.join(path.dirname(b.path), n)); } if (P(b.dir) && n) L.add(path.join(b.dir, n)); if (P(b.to)) for (const x of many) L.add(path.join(b.to, path.basename(x)));
    const mine = [...one, ...many], before = [...new Set(mine.map((x) => turn.get(x)).filter(Boolean))], look = async () => { const A = [...L]; for (let i = 0; i < A.length; i += 64) await Promise.all(A.slice(i, i + 64).map(peek)); }, ready = before.length ? Promise.all(before).then(look) : look();
    for (const x of mine) turn.set(x, ready); ready.then(() => { for (const x of mine) if (turn.get(x) === ready) turn.delete(x); }); return ready;
  };
  // 4.8.3: a USB drive is trusted wherever it is mounted (a drive the system had already opened, or the folder a stick made
  // with Ventoy is opened at, used to say "Nebulux OS only opens your own folders and USB drives")
  const driveRoots = new Set();
  const ROOTS = () => [real(HOME), real(MEDIA), ...driveRoots].filter(Boolean);
  const inside = (p, r) => p === r || p.startsWith(r + path.sep);
  // a path the OS may touch: inside the home folder or a USB drive, not hidden, after following links
  // 5.0.5: hidden items (names with a dot) can be opened, renamed and deleted, like Windows does once Hidden items is on,
  // except the ones that hold keys and Nebulux OS's own settings, web sign-ins, the Recycle Bin and app installs
  const SHUT1 = new Set([".ssh", ".gnupg", ".pki", ".nebulux-key", ".nebulux-alive", ".Xauthority", ".var", ".wine", ".themes", ".cups"]);
  const shutAway = (segs) => { if (!segs.some((s) => s.startsWith("."))) return false; if (SHUT1.has(segs[0]) || segs.some((s) => /^nebulux/i.test(s) || /^\.Trash(-\d+)?$/.test(s))) return true;
    const j = segs.join("/"); return j === ".local/share/Trash" || j.startsWith(".local/share/Trash/") || j.startsWith(".local/share/flatpak") || j.startsWith(".local/share/keyrings"); };
  const here = (p) => { try { fs.lstatSync(p); return true; } catch (e) { return false; } };
  // (new: it may not be there yet. self: a link is the link itself, not what it leads to)
  function safe(p, opts) {
    opts = opts || {};
    if (typeof p !== "string" || !p || p.length > 4096 || /\0/.test(p)) throw new Error("That place doesn't look right.");
    const abs = path.resolve(p);
    const r = opts.new || opts.self ? (() => { const d = real(path.dirname(abs)); return d && path.join(d, path.basename(abs)); })() : real(abs);
    if (!r || (opts.self && !here(r))) throw new Error("That file or folder isn't there any more.");
    const root = ROOTS().find((x) => inside(r, x));
    if (!root) throw new Error("Nebulux OS only opens your own folders and USB drives.");
    if (shutAway(path.relative(root, r).split(path.sep).filter(Boolean))) throw new Error("That's a hidden system folder.");
    if (opts.notRoot && isTop(r) && !(opts.notRoot === "copy" && isMain(r))) throw new Error("That folder can't be changed.");
    return r;
  }
  // the home folder, the drives folder, each drive's top folder and the main folders can't be renamed, moved or deleted
  // (they can be copied, 5.1)
  const isMain = (r) => path.dirname(r) === real(HOME) && FOLDERS.includes(path.basename(r));
  const isTop = (r) => ROOTS().includes(r) || driveRoots.has(r) || path.dirname(r) === real(MEDIA) || isMain(r);
  const okName = (n) => typeof n === "string" && n.trim() === n && n.length > 0 && n.length <= 200 && !/[\\/\0\x00-\x1f]/.test(n) && n !== "." && n !== ".." && !n.startsWith(".");
  const nameErr = "Names can't be empty, start with a dot, or have / or \\ in them.";
  // 5.1: a name that was given to a job counts as taken until the job is done, so two at once never get the same one. (Moving a file
  // onto another one replaces it: two files with the same name, deleted at the same moment from two folders, became one in the Recycle Bin.)
  const given = new Set(), low = (p) => p.toLowerCase(), there = (p) => given.has(low(p)) || here(p);
  function unique(dir, name) {
    if (!there(path.join(dir, name))) return path.join(dir, name);
    const ext = path.extname(name), base = ext && ext !== name ? name.slice(0, -ext.length) : name;
    for (let i = 2; i < 1000; i++) { const t = path.join(dir, `${base} (${i})${ext}`); if (!there(t)) return t; }
    throw new Error("Too many files with that name.");
  }
  const hold = async (p, job) => { given.add(low(p)); try { return await job(p); } finally { given.delete(low(p)); } };
  const withName = async (dir, name, job) => { await peek(path.join(dir, name)); return hold(unique(dir, name), job); }; // (looked up without blocking first)
  // something new is made there: when that fails half way (the drive is full, or was pulled out), the half isn't left behind
  const make = (dir, name, job) => withName(dir, name, async (p) => { try { return await job(p); } catch (e) { if (e.code !== "EEXIST") await fsp.rm(p, { recursive: true, force: true }).catch(() => {}); throw e; } });
  const onUsb = (p) => inside(p, real(MEDIA) || "\0") || [...driveRoots].some((d) => inside(p, d));
  // A text that's saved again is written next to the old one, and takes its place when all of it is there. When the drive is full or
  // the power goes at that moment, the old one is still whole. (Before 5.1 it was written over the old one: on a full drive both were
  // gone.) Two saves of the same file wait for each other.
  const writing = new Map();
  const put = (p, data) => { const mine = (writing.get(p) || Promise.resolve()).then(() => putNow(p, data)), quiet = mine.catch(() => {}); writing.set(p, quiet); quiet.then(() => { if (writing.get(p) === quiet) writing.delete(p); }); return mine; };
  async function putNow(p, data) {
    const st = await fsp.lstat(p).catch(() => null), straight = () => fsp.writeFile(p, data); if (!st) return straight().catch(async (e) => { if (e.code === "ENOSPC" || e.code === "EIO") await fsp.rm(p, { force: true }).catch(() => {}); throw e; });
    if (!st.isFile() || st.nlink > 1 || (process.getuid && st.uid !== process.getuid())) return straight(); // (a link, or somebody else's: it stays the same file)
    const t = half(path.dirname(p), path.basename(p)); let h; try { h = await fsp.open(t, "w"); } catch (e) { if (/ENOSPC|EDQUOT|EIO|EROFS/.test(e.code)) throw e; return straight(); } // (nothing new can be made in that folder)
    try { try { await h.writeFile(data); await h.chmod(st.mode & 0o777).catch(() => {}); if (onUsb(p)) await h.sync(); /* (people pull those out) */ } finally { await h.close(); } } catch (e) { await fsp.rm(t, { force: true }).catch(() => {}); throw e; }
    try { await fsp.rename(t, p); } catch (e) { await fsp.rm(t, { force: true }).catch(() => {}); return straight(); }
  }
  const KINDS = { image: /\.(png|jpe?g|gif|webp|bmp|svg|avif|ico|heic|heif)$/i, video: /\.(mp4|webm|mkv|mov|m4v|ogv)$/i, audio: /\.(mp3|wav|ogg|oga|m4a|flac|aac|opus|weba)$/i, text: /\.(txt|md|csv|json|log|ini|cfg|conf|xml|html?|css|js|py|sh|yml|yaml|srt|vtt)$/i, pdf: /\.pdf$/i };
  const kindOf = (n, dir) => dir ? "folder" : Object.keys(KINDS).find((k) => KINDS[k].test(n)) || "file";
  const MIME = { svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp", avif: "image/avif", ico: "image/x-icon", mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mkv: "video/x-matroska", mov: "video/quicktime", ogv: "video/ogg", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", m4a: "audio/mp4", flac: "audio/flac", aac: "audio/aac", opus: "audio/ogg", weba: "audio/webm", pdf: "application/pdf" };
  const entry = (dir, name) => { const p = path.join(dir, name); let st; try { st = fs.statSync(p); } catch (e) { return null; } const isDir = st.isDirectory(); return { name, path: p, dir: isDir, size: isDir ? null : st.size, mtime: st.mtimeMs, kind: kindOf(name, isDir) }; };

  api["GET /files/places"] = async () => ({ home: real(HOME), folders: FOLDERS.map((f) => ({ name: f, path: path.join(real(HOME), f) })), sep: path.sep });
  api["POST /files/list"] = async (b) => {
    const dir = safe(b.path); const st = fs.statSync(dir); if (!st.isDirectory()) throw new Error("That's a file, not a folder.");
    // 4.8.4: read without blocking, many at a time (a big folder on a slow USB stick used to hold up everything else)
    // 5.0.5: File Explorer's Show > Hidden items lists the names that start with a dot too (marked hidden)
    const rel0 = path.relative(ROOTS().find((x) => inside(dir, x)) || dir, dir).split(path.sep).filter(Boolean);
    // (5.1: when there are more than 5,000, it's the first ones by name, folders first, and it says how many there are. Before, the rest was left out without a word)
    const found = (await fs.promises.readdir(dir, { withFileTypes: true })).filter((x) => !x.name.startsWith(".") || (b.hidden && !shutAway([...rel0, x.name]))), more = Math.max(0, found.length - 5000), got = [];
    if (more) { const C = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" }), D = (x) => (x.isDirectory() ? 1 : 0); found.sort((x, z) => D(z) - D(x) || C.compare(x.name, z.name)); } const names = found.slice(0, 5000).map((x) => x.name);
    for (let i = 0; i < names.length; i += 64) got.push(...await Promise.all(names.slice(i, i + 64).map(async (n) => { const p = path.join(dir, n); let s2; try { s2 = await fs.promises.stat(p); } catch (e) { return null; } const isDir = s2.isDirectory(); return Object.assign({ name: n, path: p, dir: isDir, size: isDir ? null : s2.size, mtime: s2.mtimeMs, kind: kindOf(n, isDir) }, n.startsWith(".") ? { hidden: true } : {}); })));
    const entries = got.filter(Boolean).sort((a, b2) => (b2.dir - a.dir) || a.name.localeCompare(b2.name, undefined, { numeric: true, sensitivity: "base" }));
    const root = ROOTS().find((x) => inside(dir, x));
    const parent = dir === root || path.dirname(dir) === real(MEDIA) ? null : path.dirname(dir); // a drive's top folder has nothing above it
    return { path: dir, name: path.basename(dir), parent, entries, ...(more ? { more } : {}) };
  };
  // 5.0.2: how much a folder holds (Properties): everything inside, links not followed, hidden files counted like
  // Windows does. It stops after 300,000 items or 20 seconds and says it's partial, so a whole drive can't hang it.
  api["POST /files/size"] = async (b) => {
    const top = safe(b.path); if (!fs.statSync(top).isDirectory()) throw new Error("That's a file, not a folder.");
    let bytes = 0, files = 0, folders = 0, seen = 0, partial = false; const until = mono() + 20000, todo = [top];
    while (todo.length) {
      if (seen > 300000 || mono() > until) { partial = true; break; }
      const d = todo.pop(); let names; try { names = await fs.promises.readdir(d, { withFileTypes: true }); } catch (e) { continue; }
      for (let i = 0; i < names.length; i += 64) await Promise.all(names.slice(i, i + 64).map(async (n) => { seen++; const p = path.join(d, n.name);
        if (n.isDirectory()) { folders++; todo.push(p); return; } if (!n.isFile()) return;
        try { const s = await fs.promises.lstat(p); bytes += s.size; files++; } catch (e) { /* gone */ } }));
    }
    return { bytes, files, folders, partial };
  };
  // 4.8.3: a video or song the web engine can't play opens in the system video player (mpv), which plays nearly every kind
  const mpvOK = () => FAKE || (fs.existsSync("/usr/bin/mpv") && !!process.env.DISPLAY);
  let fakePlayed = null;
  api["GET /files/player"] = async () => ({ ok: mpvOK(), last: FAKE ? fakePlayed : undefined });
  api["POST /files/play"] = async (b) => {
    const p = safe(b.path); if (fs.statSync(p).isDirectory()) throw new Error("That's a folder.");
    if (!mpvOK()) throw new Error("The system video player isn't on this copy of Nebulux OS.");
    if (FAKE) { fakePlayed = p; return { ok: true }; }
    const before = new Set((await windows()).map((w) => w.id));
    const pl = spawn("mpv", ["--hwdec=auto-safe", "--force-window=immediate", "--keep-open=no", "--image-display-duration=inf", "--osc=yes", "--autofit-larger=90%x90%", "--title=" + path.basename(p) + " - Video player", "--", p], { detached: true, stdio: "ignore" });
    pl.on("error", () => {}); pl.unref();
    // bring the player's window to the front once it shows (like the web app windows)
    wins.comeFront(async () => (await windows()).filter((x) => !before.has(x.id) && /mpv/.test(x.cls)), { wait: 150, name: "video", first: () => appShownGen++ });
    return { ok: true };
  };
  // 5.0.6: text files saved by other computers open right: UTF-8 (with or without the mark at the start), UTF-16 (both byte
  // orders, even without the mark) and ANSI (the older Windows letters). "enc" says which, so Notepad can save it back the same way.
  const W1252 = new TextDecoder("windows-1252"), ANSI_BACK = new Map(); for (let i = 0x80; i < 0x100; i++) ANSI_BACK.set(W1252.decode(Buffer.from([i])), i);
  const decodeText = (buf) => {
    if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return { text: buf.toString("utf8"), enc: "utf8bom" };
    if (buf[0] === 0xff && buf[1] === 0xfe) return { text: buf.toString("utf16le", 2), enc: "utf16le" };
    if (buf[0] === 0xfe && buf[1] === 0xff) { const b2 = Buffer.from(buf.subarray(2, 2 + ((buf.length - 2) & ~1))); return { text: b2.swap16().toString("utf16le"), enc: "utf16be" }; }
    if (buf.length >= 4 && !(buf.length & 1)) { const n = Math.min(buf.length, 4096) >> 1; let odd = 0, even = 0; for (let i = 0; i < n; i++) { if (!buf[2 * i + 1]) odd++; if (!buf[2 * i]) even++; }
      if (odd > n * 0.4 && even < n * 0.05) return { text: buf.toString("utf16le"), enc: "utf16le" }; if (even > n * 0.4 && odd < n * 0.05) return { text: Buffer.from(buf).swap16().toString("utf16le"), enc: "utf16be" }; }
    try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(buf), enc: "utf8" }; } catch (e) { return { text: W1252.decode(buf), enc: "ansi" }; }
  };
  const encodeText = (text, enc) => {
    if (enc === "utf16le") return { buf: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text.replace(/^\ufeff/, ""), "utf16le")]), lost: 0 };
    if (enc === "utf16be") return { buf: Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(text.replace(/^\ufeff/, ""), "utf16le").swap16()]), lost: 0 };
    if (enc === "ansi") { let lost = 0; const out = []; for (const ch of text.replace(/^\ufeff/, "")) { const c = ch.codePointAt(0); if (c < 0x80) out.push(c); else if (ANSI_BACK.has(ch)) out.push(ANSI_BACK.get(ch)); else { out.push(63); lost++; } } return { buf: Buffer.from(out), lost }; }
    return { buf: Buffer.from(text, "utf8"), lost: 0 };
  };
  api["POST /files/read"] = async (b) => {
    const p = safe(b.path); const st = fs.statSync(p); if (st.isDirectory()) throw new Error("That's a folder.");
    if (st.size > 5 * 1048576) throw new Error("That file is too big to open as text (over 5 MB).");
    const d = decodeText(await fs.promises.readFile(p)); return { path: p, name: path.basename(p), text: d.text, enc: d.enc };
  };
  api["POST /files/write"] = async (b) => {
    if (typeof b.text !== "string" || b.text.length > 5 * 1048576) throw new Error("That's too much text to save.");
    const p = safe(b.path, { new: true }); if (!okName(path.basename(p))) throw new Error(nameErr);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) throw new Error("There's a folder with that name.");
    const e = encodeText(b.text, b.enc); await put(p, e.buf); return { path: p, lost: e.lost };
  };
  api["POST /files/new"] = async (b) => {
    const dir = safe(b.dir); if (!okName(b.name)) throw new Error(nameErr);
    return withName(dir, b.name, async (p) => { if (b.folder) await fsp.mkdir(p); else await fsp.writeFile(p, "", { flag: "wx" }); return { path: p, name: path.basename(p) }; });
  };
  api["POST /files/rename"] = async (b) => {
    // 5.0.5: a hidden item (shown with Hidden items) can keep or get a name that starts with a dot
    const p = safe(b.path, { notRoot: true, self: true }); if (!okName(b.name) && !(/^\.[^.]/.test(b.name || "") && okName(b.name.slice(1)))) throw new Error(nameErr);
    const t = path.join(path.dirname(p), b.name); if (t === p) return { path: p };
    // (only big and small letters change: that's the same file on a USB drive, but "Notes.txt" and "notes.txt" can both be in your folders, and one replaced the other)
    const same = () => { if (low(t) !== low(p)) return false; try { const x = fs.lstatSync(p, { bigint: true }), y = fs.lstatSync(t, { bigint: true }); return x.ino === y.ino && x.dev === y.dev; } catch (e) { return false; } };
    if (there(t) && !same()) throw new Error("There's already something called " + b.name + " here."); return hold(t, async () => { await fsp.rename(p, t); return { path: t }; });
  };
  // (5.1: a link that's deleted, moved or renamed is only the link. Before, what it leads to was deleted, and the link stayed)
  // (before 5.1 everything over 500 was refused, with "Pick some files first.")
  const list = (ps, copy) => { if (!Array.isArray(ps) || !ps.length) throw new Error("Pick some files first."); if (ps.length > MANY) throw new Error("That's more than 20,000 things at once. Pick fewer, or take the folder they're in."); return atOnce(() => ps.map((p) => safe(p, { notRoot: copy ? "copy" : true, self: true }))); };
  const outer = (L) => { const S = new Set(L); return L.filter((p) => { for (let c = p, d = path.dirname(c); d !== c; c = d, d = path.dirname(c)) if (S.has(d)) return false; return true; }); }; // (a folder, and something in it that was picked too: it goes along with the folder)
  api["POST /files/delete"] = async (b) => {
    const ps = outer(list(b.paths)); let n = 0, gone = 0;
    // USB drives have no Recycle Bin, like Windows. So nothing on one is deleted before someone said that's all right (5.1; before, files that were
    // dragged onto the Recycle Bin, or deleted in a list of search results, were gone for good, and the message said they were in it)
    if (!b.permanent && !b.usbToo) { const L = atOnce(() => ps.filter(onUsb)); if (L.length) return { deleted: 0, ask: L.length }; }
    for (const p of ps) {
      if (b.permanent || onUsb(p)) { await fs.promises.rm(p, { recursive: true, force: true }); n++; gone++; continue; } // (4.8.4: without freezing the helper)
      await withName(TFILES, path.basename(p), async (to) => {
        const info = path.join(TINFO, path.basename(to) + ".trashinfo"); await fsp.writeFile(info, `[Trash Info]\nPath=${encodeURI(p)}\nDeletionDate=${new Date().toISOString().slice(0, 19)}\n`);
        try { await moveAsync(p, to); } catch (e) { if (!(await sees(to))) await fsp.rm(info, { force: true }).catch(() => {}); throw e; }
      }); n++;
    }
    return { deleted: n, gone };
  };
  const wasAt = (info) => { const p = (/^Path=(.*)$/m.exec(info) || [])[1] || ""; try { return decodeURI(p); } catch (e) { return p; } }; // (another program may write its names differently: one of those doesn't stop the list)
  api["GET /files/trash"] = async () => {
    const out = [], ids = await fsp.readdir(TFILES);
    for (let i = 0; i < ids.length; i += 64) for (const x of await Promise.all(ids.slice(i, i + 64).map(async (id) => {
      const [info, st] = await Promise.all([fsp.readFile(path.join(TINFO, id + ".trashinfo"), "utf8").catch(() => ""), fsp.stat(path.join(TFILES, id)).catch(() => sees(path.join(TFILES, id)))]); if (!st) return null;
      const from = wasAt(info), when = (/^DeletionDate=(.*)$/m.exec(info) || [])[1] || "", dir = st.isDirectory(); return { name: path.basename(from) || id, path: null, dir, size: dir ? null : st.size, mtime: st.mtimeMs, kind: kindOf(id, dir), id, from, deleted: when };
    }))) if (x) out.push(x);
    return { entries: out.sort((a, b) => String(b.deleted).localeCompare(String(a.deleted))) };
  };
  const tid = (id) => { if (typeof id !== "string" || !id || id.includes("/") || id.includes("\\") || id === "." || id === "..") throw new Error("That item isn't in the Recycle Bin."); /* (5.1: a hidden file, one with a dot in front, can be put back too) */ const p = path.join(TFILES, id); if (!here(p)) throw new Error("That item isn't in the Recycle Bin."); return p; };
  api["POST /files/restore"] = async (b) => {
    let n = 0;
    for (const id of b.ids || []) {
      const p = tid(id), from = wasAt(await fsp.readFile(path.join(TINFO, id + ".trashinfo"), "utf8").catch(() => "")); let dir; if (from) await peek(path.dirname(from));
      try { dir = safe(path.dirname(from)); } catch (e) { dir = path.join(real(HOME), "Documents"); }
      await withName(dir, path.basename(from) || id, (to) => moveAsync(p, to)); await fsp.rm(path.join(TINFO, id + ".trashinfo"), { force: true }).catch(() => {}); n++;
    }
    return { restored: n };
  };
  api["POST /files/purge"] = async (b) => { for (const id of b.ids || []) { await fsp.rm(tid(id), { recursive: true, force: true }); await fsp.rm(path.join(TINFO, id + ".trashinfo"), { force: true }); } return { ok: true }; };
  api["POST /files/empty-trash"] = async () => { for (const d of [TFILES, TINFO]) for (const n of await fs.promises.readdir(d)) await fs.promises.rm(path.join(d, n), { recursive: true, force: true }); return { ok: true }; };
  // 4.8.4: copying runs without blocking the helper (a big movie from a USB stick used to freeze Wi-Fi, sound and every
  // folder until it finished), and counts its bytes so File Explorer can show how far along it is. 5.1: several can run at the same time
  const copyJobs = new Map(); let copyN = 0; // id -> job
  const copying = async (m) => { if (!m || !copyJobs.size) return false; const d = await fsp.realpath(m).catch(() => m); return [...copyJobs.values()].some((j) => j.at.some((p) => inside(p, d))); }; // is something being copied from or to that drive?
  async function sizeOf(p, job) { const st = await fsp.lstat(p).catch(() => null); if (!st || st.isSymbolicLink()) return 0; if (!st.isDirectory()) { if (st.size > job.big && !(job.bad && job.fat && st.size > FAT4)) job.big = st.size; return st.size; } let n = 0; for (const x of await fsp.readdir(p).catch(() => [])) n += await sizeOf(path.join(p, x), job); return n; }
  // What kind of drive is it? FAT, exFAT and NTFS drives have no : * ? " < > | \ in a name, no name that ends with a dot, and "Photo.jpg" and
  // "photo.jpg" are the same name there. And they know no rights, just like a disc: every file on one looks like a program, or can't be changed.
  const STRICT = new Set([0x4d44, 0x2011bab0, 0x7366746e, 0x5346544e, 0x65735546]), RIGHTS = new Set([0xef53, 0x9123683e, 0x58465342, 0xf2f52010, 0x794c7630, 0x01021994]);
  const driveOf = async (dir) => { try { const s = await fsp.statfs(dir); return { free: s.bavail * s.bsize, fat: s.type === 0x4d44, strict: STRICT.has(s.type), rights: RIGHTS.has(s.type) }; } catch (e) { return { free: Infinity, fat: false, strict: false, rights: true }; } };
  const plain = (n) => { const c = n.replace(/[:*?"<>|\\\x00-\x1f]/g, "-").replace(/[. ]+$/, "") || "_"; return /^(aux|con|nul|prn|com[1-9]|lpt[1-9])(\.|$)/i.test(c) ? "_" + c : c; };
  // the name for a copy when the drive doesn't take the one it has (5.1; before, one name like that stopped the whole folder)
  const otherName = (dest, e) => { const dir = path.dirname(dest), n = path.basename(dest), c = e.code === "EINVAL" ? plain(n) : n; if (e.code !== "EEXIST" && (e.code !== "EINVAL" || c === n)) throw e; return unique(dir, c); };
  const sees = (p) => fsp.lstat(p).catch(() => null), gone = (p) => fsp.rm(p, { recursive: true, force: true }).catch(() => {}), STOP = "Copying was stopped.";
  const FAT4 = 0xffffffff, from = async (f) => { try { return await f(); } catch (e) { e.src = true; throw e; } }; // (src: the old place can't be read, so it's not about the drive it goes to)
  // Makes a copy and says where it is (null: there was nothing to copy). When it fails half way, nothing of it is left there.
  // job.trail: a list of what was copied, for a move. job.bad: a list for what can't be read; everything else is copied all the same (a backup)
  async function copyTree(src, dest, job, top) {
    const st = await from(() => fsp.lstat(src)), did = (o) => { if (job.trail) job.trail.push({ p: src, size: st.size, at: st.mtimeMs, ...o }); }; if (job.cancel) throw new Error(STOP);
    if (st.isSymbolicLink()) {
      try { await fsp.symlink(await fsp.readlink(src), dest); did({ link: true }); return dest; } catch (e) { if (!/^(EPERM|ENOTSUP|EOPNOTSUPP|EINVAL|ENOSYS|EACCES)$/.test(e.code)) throw e; }
      // a drive without links gets what it leads to: a file, or, when you moved the link itself, the whole folder
      let to = null; try { to = safe(src); } catch (e) { /* it leads nowhere, or to something that isn't yours */ } const s = to && (await sees(to)); did({ link: true }); if (!s || !(s.isFile() || (top && s.isDirectory()))) return null;
      const t = job.trail; job.trail = null; try { return await copyTree(to, dest, job, top); } finally { job.trail = t; } // (what it leads to stays where it is)
    }
    const made = async (f) => { try { return await f(); } catch (e) { if (top && e.code === "EEXIST") throw e; dest = otherName(dest, e); return f(); } };
    if (st.isDirectory()) {
      await made(() => fsp.mkdir(dest)); try { for (const x of await from(() => fsp.readdir(src))) try { await copyTree(path.join(src, x), path.join(dest, job.strict ? plain(x) : x), job); } catch (e) { if (!job.bad || !e.src) throw e; if (e.code !== "ENOENT") job.bad.push(x); } } catch (e) { await gone(dest); throw e; } did({ dir: true }); return dest;
    }
    if (!st.isFile()) { did({ link: true }); return null; } // (what a program left there to talk to itself: not a file)
    if (job.bad && job.fat && st.size > FAT4) throw Object.assign(new Error("That file is too big for this drive."), { src: true });
    const r = await from(() => fsp.open(src, "r")); let w = null;
    try {
      w = await made(() => fsp.open(dest, "wx", job.bare ? 0o666 : st.mode & 0o777)); const buf = Buffer.allocUnsafe(Math.min(1 << 20, Math.max(4096, st.size + 1))); let since = 0;
      for (;;) { if (job.cancel) throw new Error(STOP); const n = (await from(() => r.read(buf, 0, buf.length, null))).bytesRead; if (!n) break; for (let o = 0; o < n;) o += (await w.write(buf, o, n - o)).bytesWritten; job.done += n; since += n; if (job.usb && since >= 1 << 25) { since = 0; await w.datasync(); } /* (so the card says what's really on the drive) */ }
      await w.utimes(st.atime, st.mtime).catch(() => {}); /* FAT drives round the time */ await w.close(); w = null;
    } catch (e) { if (w) { await w.close().catch(() => {}); await gone(dest); } throw e; } finally { await r.close().catch(() => {}); }
    did(); job.files = (job.files || 0) + 1; return dest;
  }
  // everything that was written is really on the drive (people pull USB drives out as soon as the card is gone)
  const settle = async (dir) => { if (process.platform === "win32") return; const r = await run("sync", ["-f", dir], 1800000); if (!r.ok) throw new Error("Not everything got onto the drive. It may be damaged, or it was pulled out."); };
  // The end of a move to another drive, when all of the copy is there: the old ones go. Only what was copied, and only when it's still the same:
  // a download that was still running in that folder, or a letter somebody went on writing, stays where it is.
  async function clear(trail) {
    let left = null, kept = false, dir = "", usb = false; const L = trail.splice(0);
    const one = async (x) => {
      if (left && left.code === "EROFS") return; if (path.dirname(x.p) !== dir) { dir = path.dirname(x.p); usb = onUsb(dir); } const slack = usb ? 2100 : 0 /* (FAT drives round the time) */, st = await sees(x.p); if (!st) return;
      if (x.dir ? !st.isDirectory() : x.link ? st.isDirectory() || st.isFile() : !st.isFile() || st.size !== x.size || Math.abs(st.mtimeMs - x.at) > slack) { kept = true; return; }
      try { await (x.dir ? fsp.rmdir(x.p) : fsp.unlink(x.p)); } catch (e) { if (e.code === "ENOTEMPTY" || e.code === "EEXIST") kept = true; else if (e.code !== "ENOENT") left = left || e; }
    };
    for (let i = 0; i < L.length;) { if (L[i].dir) { await one(L[i++]); continue; } const part = []; while (i < L.length && !L[i].dir && part.length < 32) part.push(L[i++]); await Promise.all(part.map(one)); }
    if (left) throw new Error("Everything was copied, but the old one is still there. " + words(left));
    if (kept) throw new Error("Everything was copied. But something in the old place was changed or added meanwhile, so that's still there.");
  }
  // to another drive it's a copy, and the old one only goes when all of the copy is there
  async function moveAsync(src, dest) { try { await fsp.rename(src, dest); return; } catch (e) { if (e.code !== "EXDEV") throw e; } const trail = []; await copyTree(src, dest, { done: 0, trail }, true); await settle(path.dirname(dest)); await clear(trail); }
  const told = (j) => ({ id: j.id, name: j.name, done: j.done, total: j.total, move: j.move, end: j.end });
  api["GET /files/progress"] = async () => { const all = [...copyJobs.values()].map(told); return { busy: !!all.length, ...all[0], all }; };
  api["POST /files/copy-stop"] = async (b) => { for (const j of copyJobs.values()) if (!b.id || j.id === b.id) j.cancel = true; return { ok: true }; };
  const much = (n) => (n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : n < 1073741824 ? (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB" : (n / 1073741824).toFixed(1) + " GB");
  // the start of the name of a half file (at most 120 bytes: a name of 80 Japanese letters is as long as a name can be already)
  const half = (dir, n, x) => path.join(dir, "." + Buffer.from(n).subarray(0, 120).toString().replace(/\ufffd+$/, "") + (x ? "." + x : "") + ".nxpart");
  api["POST /files/copy"] = async (b) => {
    const ps = b.move ? outer(list(b.paths)) : list(b.paths, true), to = safe(b.to), real1 = b.move ? null : new Map(atOnce(() => ps.map((p) => [p, fs.lstatSync(p).isSymbolicLink() ? safe(p) : p]))), src = (p) => (real1 ? real1.get(p) : p); if (!fs.statSync(to).isDirectory()) throw new Error("Paste into a folder."); // (a copy of a link is a copy of what it leads to, with the name of the link)
    if (copyJobs.size >= 4) throw new Error("Four copies are running already. Wait until one of them is done.");
    for (const p of ps) if (inside(to, src(p))) throw new Error("A folder can't go inside itself.");
    const id = typeof b.id === "string" && /^[\w-]{1,40}$/.test(b.id) && !copyJobs.has(b.id) ? b.id : "copy" + (++copyN), clash = b.clash === "replace" || b.clash === "skip" ? b.clash : "both";
    const job = { id, name: path.basename(ps[0] || ""), done: 0, total: 0, need: 0, move: !!b.move, cancel: false, usb: onUsb(to), big: 0, end: false, at: [to, ...ps], dev: 0, trail: null, strict: false, bare: false, fat: false, files: 0, bad: b.goOn && !b.move ? [] : null }; copyJobs.set(id, job);
    const out = [], from = [], over = [], later = [], mine = new Set(), key = (p) => (job.strict ? low(p) : p); let wrote = false, ended = false;
    // one item, to a place where nothing is yet (near: only a move, so on the same drive it's another name and nothing is copied)
    const go = async (src, dest, o, top) => {
      if (job.cancel) throw new Error(STOP); if (o.near) { try { await fsp.rename(src, dest); mine.add(key(dest)); return dest; } catch (e) { if (e.code === "EINVAL" && plain(path.basename(dest)) !== path.basename(dest)) return go(src, otherName(dest, e), o, top); if (e.code !== "EXDEV") throw e; o.far = true; } }
      wrote = true; const r = (await copyTree(src, dest, job, top)) || dest; mine.add(key(r)); return r;
    };
    // Replace was picked, and there's something with this name (5.1; before, the old one was deleted first, with everything in it).
    // A file: the new one is there completely before the old one goes, so a full drive, a drive that's pulled out, or Stop never takes both.
    // A folder: the two are merged, and what's only in the old one stays. A file and a folder with the same name: both stay. And when two of the
    // ones you copy have the same name (from two folders, or only different in big letters), one never replaces the other.
    async function merge(src, dest, o) {
      const [a, d] = await Promise.all([fsp.lstat(src), sees(dest)]), dir = path.dirname(dest), n = path.basename(dest); if (!d) return go(src, dest, o);
      if (a.isDirectory() !== d.isDirectory() || mine.has(key(dest))) return withName(dir, n, (x) => go(src, x, o, true));
      if (a.isDirectory()) { for (const x of await fsp.readdir(src)) await merge(path.join(src, x), path.join(dest, job.strict ? plain(x) : x), o); if (b.move && !o.far) await fsp.rmdir(src).catch(() => {}); else if (b.move) job.trail.push({ p: src, dir: true }); return dest; }
      if (job.cancel) throw new Error(STOP); if (o.near) { try { await fsp.rename(src, dest); mine.add(key(dest)); return dest; /* (in one step: there's always one of the two) */ } catch (e) { if (e.code !== "EXDEV") throw e; o.far = true; } }
      wrote = true; const { free } = await driveOf(dir); if (free < a.size && free + d.size >= a.size) { await fsp.rm(dest, { force: true }); const r = (await copyTree(src, dest, job)) || dest; mine.add(key(r)); return r; } // (there's only room for one of the two)
      const h = await copyTree(src, half(dir, n, Date.now().toString(36) + (++upN)), job, true); if (h) { try { await fsp.rename(h, dest); } catch (e) { await gone(h); throw e; } mine.add(key(dest)); } return dest;
    }
    // a move to another drive: the old ones go when everything is there. When one can't be deleted, the copy stays: some of the old one may be gone
    // already (before 5.1 the copy was deleted then)
    const finish = async () => { if (ended) return; ended = job.end = true; if (wrote && (job.usb || later.length)) await settle(to); await clear(later); };
    try {
      const devOf = async (d) => (await fsp.stat(d)).dev; job.dev = await devOf(to); const D = await driveOf(to), sizes = []; job.strict = D.strict; job.fat = D.fat; const nameThere = (p) => path.join(to, D.strict ? plain(path.basename(p)) : path.basename(p));
      const taken = clash !== "both" && (await Promise.all(ps.map((p) => sees(nameThere(p))))).some(Boolean);
      // (which drive something is on, the folder it's in says: with saving on the USB, or without it, files and folders have different numbers)
      for (const p of ps) { const n = await sizeOf(src(p), job).catch(() => 0), far = !!b.move && (await devOf(path.dirname(p))) !== job.dev; sizes.push([n, far]); job.total += n; if (!b.move || far) job.need += n; }
      // (what can't work is said before it starts, not after twenty minutes)
      if (job.need) { let free = D.free; for (const j of copyJobs.values()) if (j !== job && j.dev === job.dev) free -= Math.max(0, j.need - j.done); if (D.fat && job.big > FAT4) throw new Error(words({ code: "EFBIG", syscall: "write" })); if (!taken && job.need > free) throw new Error(words({ code: "ENOSPC", syscall: "write" }) + " This needs " + much(job.need) + ", and there's room for " + much(Math.max(0, free)) + "."); }
      let upTo = 0;
      for (const p of ps) {
        const n = path.basename(p), same = nameThere(p), here = path.dirname(p) === to, [size, far] = sizes.shift(); job.name = n; upTo += size; if (here && b.move) { out.push(p); from.push(p); over.push(false); continue; }
        const found = !here && clash !== "both" ? await sees(same) : null, had = found && !mine.has(key(same)) ? found : null, o = { near: !!b.move && !far, far }; if (had && clash === "skip") continue;
        if (had && inside(src(p), same)) throw new Error("A folder can't be replaced by something inside it.");
        if (job.cancel) throw new Error(STOP); job.trail = b.move ? [] : null; job.bare = !(await driveOf(path.dirname(src(p)))).rights;
        let now; try { now = had ? await hold(same, () => merge(src(p), same, o)) : await withName(to, path.basename(same), (x) => go(src(p), x, o, true)); } catch (e) { if (!job.bad || !e.src) throw e; job.bad.push(n); continue; } if (o.far) for (const x of job.trail) later.push(x); out.push(now); from.push(p); over.push(!!had && had.isDirectory() && now === same); job.done = Math.max(job.done, upTo);
      }
      await finish(); return { paths: out, from, over, ...(job.bad ? { files: job.files, bytes: job.done, bad: job.bad.length, names: job.bad.slice(0, 5) } : {}) };
    } catch (e) { await finish().catch(() => {}); throw e; /* (the ones before it are done) */ } finally { copyJobs.delete(id); }
  };
  // File Explorer: Compress to ZIP file, and Extract all
  const zipLib = () => { try { return require("./zip.js"); } catch (e) { throw new Error("ZIP files need the newest Nebulux OS update."); } };
  api["POST /files/zip"] = async (b) => {
    const ps = list(b.paths).map((p) => safe(p)), Z = zipLib(), entries = []; let total = 0;
    const add = async (p, rel) => { // 4.8.4: reads without blocking the helper
      const st = await fsp.lstat(p); if (st.isSymbolicLink()) return;
      if (st.isDirectory()) { entries.push({ name: rel + "/", dir: true, mtime: st.mtimeMs }); for (const n of await fsp.readdir(p)) await add(path.join(p, n), rel + "/" + n); return; }
      if (!st.isFile()) return; total += st.size; if (total > 500 * 1048576) throw new Error("That's too much to put in one ZIP file (over 500 MB).");
      entries.push({ name: rel, data: await fsp.readFile(p), mtime: st.mtimeMs });
    };
    for (const p of ps) await add(p, path.basename(p));
    const first = path.basename(ps[0]), stem = ps.length === 1 && fs.statSync(ps[0]).isFile() ? first.replace(/\.[^.]+$/, "") || first : first;
    return make(path.dirname(ps[0]), stem + ".zip", async (dest) => { await fsp.writeFile(dest, Z.makeZip(entries), { flag: "wx" }); return { path: dest, name: path.basename(dest) }; });
  };
  // 5.0.6: Compress to 7z file or TAR file (like Windows 11), made by bsdtar, which the USB already has for Extract all.
  // (The test helper on Windows uses Windows' own tar, which is the same program.)
  const TARTOOL = () => (FAKE && process.platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "bsdtar");
  api["POST /files/compress"] = async (b) => {
    const kind = b.kind === "7z" ? "7z" : b.kind === "tar" ? "tar" : ""; if (!kind) throw new Error("Pick ZIP, 7z or TAR.");
    const ps = list(b.paths).map((p) => safe(p)), dir = path.dirname(ps[0]); if (ps.some((p) => path.dirname(p) !== dir)) throw new Error("Pick things that are in the same folder.");
    if (process.platform !== "win32" && !fs.existsSync("/usr/bin/bsdtar")) throw new Error("This copy of Nebulux OS can't make that kind of file.");
    let total = 0; for (const p of ps) { const st = fs.lstatSync(p); if (st.isFile()) total += st.size; } if (total > 4 * 1073741824) throw new Error("That's too much to put in one file (over 4 GB).");
    const first = path.basename(ps[0]), stem = ps.length === 1 && fs.statSync(ps[0]).isFile() ? first.replace(/\.[^.]+$/, "") || first : first;
    return make(dir, stem + (kind === "7z" ? ".7z" : ".tar.gz"), async (dest) => {
    const r = await run(TARTOOL(), ["-a", "-c", "-f", dest, "-C", dir, ...ps.map((p) => "./" + path.basename(p))], 1800000);
    if (!r.ok || !(await peek(dest))) throw new Error("The " + (kind === "7z" ? "7z" : "TAR") + " file couldn't be made.");
    return { path: dest, name: path.basename(dest) }; });
  };
  // 4.8.3: RAR, 7-Zip and TAR files are extracted by bsdtar, which never writes outside the new folder
  const ARCH = /\.(rar|7z|tar|tgz|tbz2?|txz|tar\.(gz|bz2|xz|zst)|cab|iso)$/i;
  api["POST /files/unzip"] = async (b) => {
    if (ARCH.test(String(b.path || "")) && !/\.zip$/i.test(String(b.path || ""))) {
      const p = safe(b.path); if (FAKE && process.platform !== "win32" && !fs.existsSync("/usr/bin/bsdtar")) throw new Error("Extracting this kind of file works on the real Nebulux OS.");
      if (!FAKE && !fs.existsSync("/usr/bin/bsdtar")) throw new Error("This copy of Nebulux OS can't extract that kind of file.");
      return make(path.dirname(p), path.basename(p).replace(ARCH, "") || "Extracted", async (dest) => { await fsp.mkdir(dest);
      const r = await run(TARTOOL(), ["-x", "-f", p, "-C", dest, ...(FAKE ? [] : ["--no-same-owner", "--no-same-permissions"])], 600000);
      let n = 0; const walk = async (d) => { for (const x of await fsp.readdir(d, { withFileTypes: true })) { if (x.isSymbolicLink()) { await fsp.rm(path.join(d, x.name), { force: true }); continue; } if (x.isDirectory()) await walk(path.join(d, x.name)); else n++; } }; await walk(dest);
      if (!r.ok && !n) { throw new Error(/passphrase|password|encrypt/i.test(r.err) ? "That file has a password. Nebulux OS can't open those yet." : "That file couldn't be extracted. It may be damaged."); }
      return { path: dest, name: path.basename(dest), files: n }; });
    }
    const p = safe(b.path), Z = zipLib(); if (fs.statSync(p).size > 500 * 1048576) throw new Error("That ZIP file is too big to extract here.");
    const items = Z.readZip(await fsp.readFile(p), 2048 * 1048576);
    return make(path.dirname(p), path.basename(p).replace(/\.zip$/i, "") || "Extracted", async (dest) => { await fsp.mkdir(dest);
    for (const it of items) {
      const to = path.join(dest, ...it.name.split("/")); if (!inside(to, dest)) continue;
      if (it.dir) { await fsp.mkdir(to, { recursive: true }); continue; }
      await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.writeFile(to, it.data);
    }
    return { path: dest, name: path.basename(dest), files: items.filter((x) => !x.dir).length }; });
  };
  // words inside text files in your folders (Quick Search): small text files only, hidden folders skipped, at most 10 hits
  let textAsk = 0;
  api["POST /files/search-text"] = async (b) => {
    const q = String((b && b.q) || "").toLowerCase().slice(0, 100), me = ++textAsk; if (q.length < 3) return { hits: [] }; // (5.1: without blocking, and it stops when the next search comes)
    const hits = [], root = real(HOME); let seen = 0;
    const look = async (n, p) => { let t; try { if ((await fsp.stat(p)).size > 1e6) return; t = await fsp.readFile(p, "utf8"); } catch (e) { return; } const i = t.toLowerCase().indexOf(q); if (i >= 0 && hits.length < 10) hits.push({ name: n, path: p, snippet: t.slice(Math.max(0, i - 30), i + q.length + 40).replace(/\s+/g, " ").trim() }); };
    const walk = async (dir, depth) => {
      if (hits.length >= 10 || seen > 3000 || depth > 6 || me !== textAsk) return; let list, now = []; try { list = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
      const flush = async () => { const L = now; now = []; await Promise.all(L); };
      for (const d of list) {
        if (hits.length >= 10 || seen > 3000 || me !== textAsk) break; if (d.name.startsWith(".")) continue; const p = path.join(dir, d.name);
        if (d.isDirectory()) { await flush(); await walk(p, depth + 1); continue; } if (!d.isFile()) continue;
        // 5.0.6: Word, Excel, PowerPoint and OpenDocument files are searched too (their words, not their markup); PDFs after
        if (DOCS.test(d.name)) { if (docs.length < 200) docs.push(p); continue; } if (/\.pdf$/i.test(d.name)) { if (pdfs.length < 40) pdfs.push(p); continue; }
        if (!KINDS.text.test(d.name)) continue; seen++; now.push(look(d.name, p)); if (now.length >= 8) await flush();
      }
      await flush();
    };
    const docs = [], pdfs = [], t0 = mono(), hit = (p, t) => { const i = t.toLowerCase().indexOf(q); if (i >= 0) hits.push({ name: path.basename(p), path: p, snippet: t.slice(Math.max(0, i - 30), i + q.length + 40).replace(/\s+/g, " ").trim() }); };
    await walk(root, 0);
    for (const p of docs) { if (hits.length >= 10 || mono() - t0 > 4000 || me !== textAsk) break; try { if ((await fsp.stat(p)).size > 8e6) continue; hit(p, docText(await fsp.readFile(p))); } catch (e) { /* not a document after all */ } }
    if (!FAKE && fs.existsSync("/usr/bin/pdftotext")) for (const p of pdfs) { if (hits.length >= 10 || mono() - t0 > 6000 || me !== textAsk) break; try { if ((await fsp.stat(p)).size > 30e6) continue; const r = await run("pdftotext", ["-l", "30", "-q", p, "-"], 5000); if (r.ok) hit(p, r.out); } catch (e) { /* skip it */ } }
    return { hits };
  };
  // the words in a .docx, .xlsx, .pptx, .odt, .ods or .odp file: its text parts, with the markup taken out
  const DOCS = /\.(docx|xlsx|pptx|odt|ods|odp)$/i;
  const docText = (buf) => { const Z = zipLib(), out = []; for (const it of Z.readZip(buf, 40 * 1048576, true)) { if (it.dir || !/^(word\/document|word\/(header|footer)\d*|xl\/sharedStrings|ppt\/slides\/slide\d+|content)\.xml$/.test(it.name)) continue;
    out.push(it.data.toString("utf8").replace(/<\/(w:p|a:p|text:p|text:h|si)>/g, "\n").replace(/<(w:tab|text:tab)\/>/g, " ").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")); } return out.join("\n"); };
  // 4.8.4: File Explorer's search also looks in the folders inside this one, like Windows (names only, without blocking)
  api["POST /files/find"] = async (b) => {
    const q = String((b && b.q) || "").toLowerCase().slice(0, 100), root = safe(b.dir); if (q.length < 2) return { entries: [] };
    const out = []; let seen = 0;
    const walk = async (dir, depth) => {
      if (out.length >= 200 || seen > 20000 || depth > 8) return; let list; try { list = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
      for (const d of list) {
        if (out.length >= 200 || seen > 20000) return; seen++; if (d.name.startsWith(".")) continue;
        if (depth > 0 && d.name.toLowerCase().includes(q)) { await peek(path.join(dir, d.name)); const e = entry(dir, d.name); if (e) out.push(e); } // (null: gone again)
        if (d.isDirectory() && !d.isSymbolicLink()) await walk(path.join(dir, d.name), depth + 1);
      }
    };
    await walk(root, 0); return { entries: out, more: out.length >= 200 };
  };
  api["POST /files/info"] = async (b) => { const p = safe(b.path); const e = entry(path.dirname(p), path.basename(p)); if (!e) throw new Error("That file or folder isn't there any more."); return Object.assign(e, { free: await fsp.statfs(p).then(spaceOf, () => null) }); };
  const spaceOf = (s) => ({ free: s.bavail * s.bsize, total: s.blocks * s.bsize, used: (s.blocks - s.bfree) * s.bsize }); // (a big USB drive can need a second or two to count its free space the first time)
  function diskFree(p) { try { return spaceOf(fs.statfsSync(p)); } catch (e) { return null; } }

  // ---------- raw files (pictures, music and videos play straight from here) ----------
  // Served with a sandbox policy, and web pages are shown as plain text, so a file can never run as part of the OS.
  // 4.8.3: iPhone photos (.heic) are turned into JPEG pictures the first time they're shown, and the copy is kept for next time
  const HEIC_DIR = path.join(os.tmpdir(), "nx-heic"), heicBusy = new Map();
  function heicJpeg(p, st) {
    const out = path.join(HEIC_DIR, require("crypto").createHash("sha1").update(p + ":" + st.size + ":" + st.mtimeMs).digest("hex") + ".jpg");
    if (fs.existsSync(out)) return Promise.resolve(out);
    if (!heicBusy.has(out)) heicBusy.set(out, (async () => { fs.mkdirSync(HEIC_DIR, { recursive: true }); const tmp = out + ".part.jpg"; const r = await run("heif-convert", ["-q", "88", p, tmp], 60000); if (!r.ok || !fs.existsSync(tmp)) throw new Error("no"); fs.renameSync(tmp, out); return out; })().finally(() => heicBusy.delete(out)));
    return heicBusy.get(out);
  }
  // 4.9.6: one page of a PDF as a picture, for writing on it and putting pages in order (poppler draws it; at most two at a time, newest first)
  const PDF_DIR = path.join(os.tmpdir(), "nx-pdf"), pdfWait = []; let pdfNow = 0;
  async function pdfPage(p, st, n, r) {
    const key = require("crypto").createHash("sha1").update([p, st.size, st.mtimeMs, n, r].join(":")).digest("hex"), out = path.join(PDF_DIR, key + ".jpg"); if (fs.existsSync(out)) return out;
    while (pdfNow >= 2) await new Promise((ok) => pdfWait.push(ok)); pdfNow++;
    try {
      if (fs.existsSync(out)) return out; fs.mkdirSync(PDF_DIR, { recursive: true }); const tmp = path.join(PDF_DIR, key + "-" + Math.random().toString(36).slice(2, 8));
      const x = await run("pdftoppm", ["-cropbox", "-jpeg", "-jpegopt", "quality=88", "-r", String(r), "-f", String(n), "-l", String(n), "-singlefile", p, tmp], 40000); if (!x.ok || !fs.existsSync(tmp + ".jpg")) { fs.rm(tmp + ".jpg", () => {}); throw new Error("no"); } fs.renameSync(tmp + ".jpg", out);
      // the pictures live in memory on the USB, so only the newest 60 MB stay
      const L = fs.readdirSync(PDF_DIR).map((f) => { try { const s = fs.statSync(path.join(PDF_DIR, f)); return [f, s.size, s.mtimeMs]; } catch (e) { return [f, 0, 0]; } }).sort((a, b) => b[2] - a[2]); let sum = 0; for (const [f, z] of L) { sum += z; if (sum > 60 * 1048576 && path.join(PDF_DIR, f) !== out) fs.rm(path.join(PDF_DIR, f), () => {}); } return out;
    } finally { pdfNow--; const next = pdfWait.pop(); if (next) next(); }
  }
  function pdfPicture(req, res, url, p, st) {
    const q = (k, d) => parseInt(url.searchParams.get(k), 10) || d, n = Math.max(1, Math.min(99999, q("page", 1))), w = Math.max(1, Math.min(20000, q("w", 612))), h = Math.max(1, Math.min(20000, q("h", 792))), r = Math.max(8, Math.min(300, q("r", 100), Math.floor(3600 * 72 / Math.max(w, h)))), H = { "Cache-Control": "private, max-age=900", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'" };
    if (FAKE) { const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#fff"/><text x="${w * 0.1}" y="${h * 0.1}" font-family="sans-serif" font-size="${w * 0.04}" font-weight="700" fill="#222">Page ${n}</text>${Array.from({ length: 14 }, (_, i) => `<rect x="${w * 0.1}" y="${h * (0.15 + i * 0.05)}" width="${w * (i % 4 === 3 ? 0.5 : 0.8)}" height="${h * 0.012}" fill="#c9ccd3"/>`).join("")}</svg>`; res.writeHead(200, Object.assign(H, { "Content-Type": "image/svg+xml" })); return res.end(req.method === "HEAD" ? "" : s); }
    return pdfPage(p, st, n, r).then((jp) => { const z = fs.statSync(jp).size; res.writeHead(200, Object.assign(H, { "Content-Type": "image/jpeg", "Content-Length": z })); if (req.method === "HEAD") return res.end(); fs.createReadStream(jp).on("error", () => res.destroy()).pipe(res); }).catch(() => { if (!res.headersSent) res.writeHead(415); res.end(); });
  }
  const rawFile = (req, res, url) => Promise.resolve(ahead({ path: url.searchParams.get("path") })).then(() => { if (!res.destroyed) rawNow(req, res, url); }).catch(() => { if (!res.headersSent) res.writeHead(500); res.end(); });
  function rawNow(req, res, url) {
    let p; try { p = safe(url.searchParams.get("path") || ""); } catch (e) { res.writeHead(404); return res.end(); }
    let st; try { st = fs.statSync(p); } catch (e) { res.writeHead(404); return res.end(); }
    if (st.isDirectory()) { res.writeHead(404); return res.end(); }
    if (/\.(heic|heif)$/i.test(p) && !url.searchParams.has("orig")) {
      if (FAKE || !fs.existsSync("/usr/bin/heif-convert")) { res.writeHead(415); return res.end(); }
      return heicJpeg(p, st).then((jp) => { const s2 = fs.statSync(jp); res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": s2.size, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'" }); if (req.method === "HEAD") return res.end(); fs.createReadStream(jp).on("error", () => res.destroy()).pipe(res); }, () => { res.writeHead(415); res.end(); });
    }
    if (/\.pdf$/i.test(p) && url.searchParams.has("page")) return pdfPicture(req, res, url, p, st);
    const ext = path.extname(p).slice(1).toLowerCase(), type = MIME[ext] || (KINDS.text.test(p) ? "text/plain; charset=utf-8" : "application/octet-stream");
    const h = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'", "Content-Disposition": url.searchParams.get("dl") ? `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(p))}` : "inline" };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (m) {
      let a = m[1] ? +m[1] : st.size - +m[2], z = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1; if (!m[1]) z = st.size - 1;
      if (a < 0 || a >= st.size || z < a) { res.writeHead(416, { "Content-Range": "bytes */" + st.size }); return res.end(); }
      res.writeHead(206, Object.assign(h, { "Content-Range": `bytes ${a}-${z}/${st.size}`, "Content-Length": z - a + 1 }));
      return fs.createReadStream(p, { start: a, end: z }).on("error", () => res.destroy()).pipe(res);
    }
    res.writeHead(200, Object.assign(h, { "Content-Length": st.size })); if (req.method === "HEAD") return res.end();
    fs.createReadStream(p).on("error", () => res.destroy()).pipe(res);
  }
  // saving a picture (Paint, screenshots) or any file the OS makes: POST /api/files/upload?dir=..&name=.. with the bytes
  const upload = (req, res, url, send) => Promise.resolve(ahead({ dir: url.searchParams.get("dir"), name: url.searchParams.get("name") })).then(() => { if (!req.destroyed) uploadNow(req, res, url, send); }).catch((e) => { if (!res.headersSent) send(res, 500, JSON.stringify({ error: words(e) })); });
  let upN = 0;
  function uploadNow(req, res, url, send) {
    let dir, name = url.searchParams.get("name") || "";
    try { dir = safe(url.searchParams.get("dir") || ""); if (!okName(name)) throw new Error(nameErr); } catch (e) { return send(res, 400, JSON.stringify({ error: e.message })); }
    const dest = url.searchParams.get("replace") === "1" ? path.join(dir, name) : unique(dir, name);
    try { if (fs.statSync(dest).isDirectory()) return send(res, 400, '{"error":"There is a folder with that name."}'); } catch (e) { /* new */ }
    const tmp = half(dir, name, ++upN), w = fs.createWriteStream(tmp); let size = 0, over = false; given.add(low(dest)); // (each one has its own half, and its name is taken until it's there)
    const end = (code, what) => { if (over) return; over = true; given.delete(low(dest)); if (code !== 200) { req.unpipe(w); w.destroy(); const rm = () => fs.rm(tmp, { force: true }, () => {}); if (w.closed) rm(); else w.once("close", rm); } if (!res.headersSent && !res.destroyed) send(res, code, JSON.stringify(what)); };
    req.on("data", (c) => { size += c.length; if (size > 500 * 1048576 && !over) { end(413, { error: "That file is too big (over 500 MB)." }); req.destroy(); } }); req.on("close", () => { if (!req.complete) end(400, { error: "The file didn't arrive." }); });
    w.on("finish", () => { if (!over) fsp.rename(tmp, dest).then(() => { saved(dest); end(200, { path: dest, name: path.basename(dest) }); }, (e) => end(400, { error: words(e) })); }); w.on("error", (e) => end(400, { error: words(e) }));
    req.pipe(w);
  }

  // 5.1: what's saved, renamed or deleted on a USB drive is really on it a moment later, because people just pull those out. (On an exFAT
  // or NTFS drive it was only in the computer's memory for up to half a minute.) And before a drive is ejected, all of that is done.
  const soon = new Map(), saved = (...L) => {
    for (const p of L) {
      if (typeof p !== "string" || !onUsb(p) || driveRoots.has(p)) continue; const d = path.dirname(p), s = soon.get(d) || { timer: 0, last: Promise.resolve() }; soon.set(d, s); clearTimeout(s.timer);
      s.timer = setTimeout(() => { s.timer = 0; const mine = (s.last = s.last.then(() => settle(d)).catch(() => {})); mine.then(() => { if (!s.timer && s.last === mine) soon.delete(d); }); }, 150);
    }
  };
  const calm = async (m) => { const d = await fsp.realpath(m).catch(() => m); for (const [k, s] of [...soon]) if (inside(k, d)) { clearTimeout(s.timer); s.timer = 0; await s.last; soon.delete(k); } await settle(d).catch(() => {}); };

  // ---------- USB drives ----------
  // (5.1: on a very busy computer no answer in time isn't "there's no drive": every drive seemed unplugged and plugged in again. And
  // the USB that Nebulux OS started from stays the same, so that's looked up once: without it, it looked like one of your drives)
  const LATE = "The drives didn't answer in time. Try again in a moment."; let liveWas = null;
  const livePart = async () => { if (liveWas !== null) return liveWas; const r = await run("findmnt", ["-n", "-o", "SOURCE", "/run/live/medium"], 8000); if (r.lost) throw new Error(LATE); return (liveWas = r.out.trim()); };
  let fakeDrive = { dev: "/dev/sdb1", label: "MY USB", size: 16e9, fs: "vfat", mounted: path.join(MEDIA, "MY USB"), plugged: true };
  async function drives() {
    if (FAKE) return fakeDrive.plugged ? [{ dev: fakeDrive.dev, label: fakeDrive.label, size: fakeDrive.size, fs: fakeDrive.fs, mount: fakeDrive.mounted, total: fakeDrive.mounted ? 15.9e9 : 0, free: fakeDrive.mounted ? 11.4e9 : 0 }] : [];
    const r = await run("lsblk", ["-J", "-b", "-o", "NAME,PATH,PKNAME,RM,HOTPLUG,TRAN,TYPE,LABEL,SIZE,MOUNTPOINT,FSTYPE"], 10000); if (r.lost) throw new Error(LATE);
    let j; try { j = JSON.parse(r.out); } catch (e) { return []; }
    const bootPart = await livePart();
    const out = [], flat = [];
    (function walk(list, parent) { for (const d of list || []) { flat.push(Object.assign({ parentDisk: parent }, d)); walk(d.children, parent || d); } })(j.blockdevices, null);
    const bootDisk = (flat.find((d) => d.path === bootPart) || {}).parentDisk;
    for (const d of flat) {
      const disk = d.parentDisk || d;
      // the stick Nebulux OS started from: its own partition and tiny system ones stay hidden, but a partition with your files
      // on it (a stick made with Ventoy, or one with an extra partition) shows up like any USB drive (4.8.3)
      if (bootDisk && disk.path === bootDisk.path && (d.path === bootPart || d.type === "disk" || /^(VTOYEFI|NEBULUX|ESP|EFI|persistence)$/i.test(d.label || "") || d.fstype === "iso9660" || (+d.size || 0) < 64e6)) continue;
      if (d.path === bootPart) continue;
      const removable = drivekind.removable(disk); // a USB drive or an SD card, never a laptop's built-in eMMC (5.0.8)
      if (!removable || !d.fstype || !/^(vfat|exfat|ntfs|ntfs3|ext[234]|btrfs|iso9660|udf|hfsplus|f2fs)$/.test(d.fstype)) continue;
      if (d.type !== "part" && !(d.type === "disk" && !(d.children || []).length)) continue;
      const o = { dev: d.path, label: d.label || "USB drive", size: +d.size || 0, fs: d.fstype, mount: d.mountpoint || null }; out.push(o);
      // 4.8.5: how much room is left on it (File Explorer's Home shows a bar)
      if (o.mount && fs.promises.statfs) try { const st = await fs.promises.statfs(o.mount); o.total = st.blocks * st.bsize; o.free = st.bavail * st.bsize; } catch (er) { /* not mounted any more */ }
      if (d.mountpoint && d.mountpoint !== "/" && !/^\/(boot|usr|etc|var|proc|sys|dev|run\/live\/(medium|persistence|rootfs|overlay))(\/|$)/.test(d.mountpoint)) { const rm = real(d.mountpoint); if (rm) driveRoots.add(rm); }
    }
    return out;
  }
  // 5.1: one thing at a time with each drive. While one was being named, the desktop saw it without a folder and opened it at that very moment,
  // so it couldn't be named (1 of 14 starts of the .iso). And while it's formatted it has no file system for a moment: it's still plugged in,
  // and doesn't count as a new drive afterwards.
  const turns = new Map(), held = new Map();
  const alone = (dev, f) => { const p = (turns.get(dev) || Promise.resolve()).then(f), end = p.catch(() => {}).then(() => { if (turns.get(dev) === end) turns.delete(dev); }); turns.set(dev, end); return p; };
  const work = (dev, f) => alone(dev, async () => { const d = await findDrive(dev); held.set(dev, d); try { return await f(d); } finally { held.delete(dev); } });
  const plugged = async () => { const L = await drives(); for (const [dev, d] of held) if (!L.some((x) => x.dev === dev)) L.push({ dev, label: d.label, size: d.size, fs: d.fs, mount: null }); return L; };
  api["GET /drives"] = async () => ({ drives: await plugged() });
  if (!FAKE) setTimeout(() => drives().catch(() => {}), 3000);
  const findDrive = async (dev) => { const d = (await drives()).find((x) => x.dev === dev); if (!d) throw new Error("That drive isn't plugged in any more."); return d; };
  api["POST /drives/mount"] = (b) => alone(String(b.dev), () => openDrive(String(b.dev)));
  const openDrive = async (dev) => {
    const d = await findDrive(dev); if (d.mount) return { mount: d.mount };
    if (FAKE) { fakeDrive.mounted = path.join(MEDIA, "MY USB"); return { mount: fakeDrive.mounted }; }
    const r = await run("udisksctl", ["mount", "-b", d.dev, "--no-user-interaction"], 20000);
    const m = / at (.+?)\.?\s*$/m.exec(r.out); if (!r.ok || !m) throw new Error("The drive couldn't be opened. " + (r.err.split("\n")[0] || ""));
    { const rm = real(m[1]); if (rm) driveRoots.add(rm); }
    return { mount: m[1] };
  };
  api["POST /drives/eject"] = (b) => work(String(b.dev), async (d) => {
    if (await copying(d.mount)) throw new Error("Wait for the copy to finish before you eject the drive."); // 4.8.4: ejecting mid-copy left broken files
    if (FAKE) { fakeDrive.plugged = false; return { ok: true }; }
    if (d.mount) { await calm(d.mount); const u = await run("udisksctl", ["unmount", "-b", d.dev, "--no-user-interaction"], 20000); if (!u.ok) throw new Error(u.lost ? "The drive is still busy. Wait a moment, and try again." : "A file on the drive is still open. Close it and try again."); }
    const pk = await run("lsblk", ["-n", "-o", "PKNAME", d.dev], 4000); const disk = pk.out.trim() ? "/dev/" + pk.out.trim().split("\n")[0] : d.dev;
    await run("udisksctl", ["power-off", "-b", disk, "--no-user-interaction"], 15000);
    return { ok: true };
  });

  // 4.10.0: Format a USB drive or memory card (File Explorer > Format). The root script checks again that it is a
  // removable drive, not the one Nebulux OS started from and not one the system is using.
  api["POST /drives/format"] = async (b) => {
    const fsys = ["fat32", "exfat", "ntfs"].includes(b.fs) ? b.fs : null; if (!fsys) throw new Error("Pick FAT32, exFAT or NTFS.");
    const name = String(b.name || "").replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, " ").trim().slice(0, fsys === "fat32" ? 11 : fsys === "exfat" ? 11 : 32) || "USB Drive";
    return work(String(b.dev), async (d) => {
    if (await copying(d.mount)) throw new Error("Wait for the copy to finish before you format a drive.");
    if (FAKE) {
      if (fakeDrive.mounted) for (const f of fs.readdirSync(fakeDrive.mounted)) fs.rmSync(path.join(fakeDrive.mounted, f), { recursive: true, force: true });
      const dir = path.join(MEDIA, name); if (fakeDrive.mounted && fakeDrive.mounted !== dir) { try { fs.renameSync(fakeDrive.mounted, dir); } catch (e) { fs.mkdirSync(dir, { recursive: true }); } }
      Object.assign(fakeDrive, { label: fsys === "fat32" ? name.toUpperCase() : name, fs: fsys === "fat32" ? "vfat" : fsys, mounted: dir }); driveRoots.add(dir);
      return { ok: true, label: fakeDrive.label, mount: dir };
    }
    if (d.mount) { await calm(d.mount); await run("udisksctl", ["unmount", "-b", d.dev, "--no-user-interaction"], 20000); }
    const r = await run("sudo", ["-n", "/usr/local/sbin/nebulux-format", d.dev, fsys, name], 15 * 60000);
    if (!r.ok && fsys === "ntfs" && /entire device/.test(r.err || "")) throw new Error("NTFS doesn't work on this drive with the Nebulux OS on your USB. Pick exFAT, or write the newest Nebulux OS to your USB."); // (fixed in the 5.1.0 tool)
    if (!r.ok) throw new Error((r.err || "").trim().split("\n").pop() || "The drive couldn't be formatted.");
    // the system looks at the stick again after formatting, so opening it can fail for a few seconds: try again for a while
    // (5.1: it may have looked while the drive was still being formatted, and then it never looks again. The tool on a USB made with an
    // older Nebulux OS doesn't tell it to, but giving the drive the same name once more does)
    let mount = null; for (let k = 0; k < 10 && !mount; k++) { if (k) await new Promise((ok) => setTimeout(ok, 800)); if (k === 2 || k === 6) await run("sudo", ["-n", "/usr/local/sbin/nebulux-format", "--label", d.dev, name], 60000); try { mount = (await openDrive(d.dev)).mount; } catch (e) { /* not ready yet */ } }
    const now = (await drives().catch(() => [])).find((x) => x.dev === d.dev) || {}; // (it's formatted, also when nobody answers now)
    return { ok: true, label: now.label || name, mount };
    });
  };
  // the boot test plugs in a second stick named FORMATME: format it as exFAT, then check the new name and that it opens
  api["POST /drives/format-selftest"] = async () => {
    const d = (await drives()).find((x) => x.label === "FORMATME"); if (!d) return "no test stick";
    const r = await api["POST /drives/format"]({ dev: d.dev, fs: "exfat", name: "Nebulux USB" });
    // right after formatting, the system looks at the stick again: give it up to 15 seconds to show up with its new name
    let now = {}; for (let k = 0; k < 30; k++) { now = (await drives().catch(() => [])).find((x) => x.dev === d.dev) || {}; if (now.fs === "exfat" && now.label === "Nebulux USB") break; await new Promise((ok) => setTimeout(ok, 500)); }
    if (!(r.ok && now.fs === "exfat" && now.label === "Nebulux USB" && r.mount)) return "wrong: " + JSON.stringify(now) + " format said " + JSON.stringify(r);
    const n = await api["POST /drives/rename"]({ dev: d.dev, name: "Renamed 2" }); let after = {}; for (let k = 0; k < 30; k++) { after = (await drives().catch(() => [])).find((x) => x.dev === d.dev) || {}; if (after.label === "Renamed 2") break; await new Promise((ok) => setTimeout(ok, 500)); }
    const disk = ((await api["GET /disks"]()).disks || []).find((k) => k.parts.some((p) => p.dev === d.dev));
    return after.label === "Renamed 2" && n.mount ? "exfat-ok renamed" + (disk && disk.kind === "usb" ? " listed" : " not-listed") : "rename-wrong: " + JSON.stringify(after);
  };

  // 4.10.0: Rename a USB drive (File Explorer and Disk Management). Nothing on it is erased.
  api["POST /drives/rename"] = (b) => work(String(b.dev), async (d) => {
    const max = d.fs === "vfat" ? 11 : d.fs === "exfat" ? 11 : /^ext/.test(d.fs) ? 16 : 32;
    const name = String(b.name || "").replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, " ").trim().slice(0, max); if (!name) throw new Error("Type a name, with letters and numbers.");
    if (await copying(d.mount)) throw new Error("Wait for the copy to finish before you rename a drive.");
    if (FAKE) {
      const label = d.fs === "vfat" ? name.toUpperCase() : name, dir = path.join(MEDIA, label);
      if (fakeDrive.mounted && fakeDrive.mounted !== dir) { fs.renameSync(fakeDrive.mounted, dir); fakeDrive.mounted = dir; driveRoots.add(dir); }
      fakeDrive.label = label; return { ok: true, label, mount: fakeDrive.mounted };
    }
    const was = d.mount; if (was) await calm(was); if (was) await run("udisksctl", ["unmount", "-b", d.dev, "--no-user-interaction"], 20000);
    const r = await run("sudo", ["-n", "/usr/local/sbin/nebulux-format", "--label", d.dev, name], 60000);
    if (!r.ok) { if (was) await openDrive(d.dev).catch(() => {}); throw new Error((r.err || "").trim().split("\n").pop() || "The drive couldn't be renamed."); }
    let mount = null; if (was) for (let k = 0; k < 10 && !mount; k++) { if (k) await new Promise((ok) => setTimeout(ok, 800)); try { mount = (await openDrive(d.dev)).mount; } catch (e) { /* not ready yet */ } }
    const now = (await drives().catch(() => [])).find((x) => x.dev === d.dev) || {};
    return { ok: true, label: now.label || name, mount };
  });

  // 4.10.0: Disk Management. Every disk and its parts; only USB drives can be changed (the computer's own disk is look-only).
  const fakeDisks = () => [
    { dev: "/dev/nvme0n1", model: "NVMe SSD 512GB", size: 512e9, kind: "internal", parts: [
      { dev: "/dev/nvme0n1p1", size: 260e6, fs: "vfat", label: "SYSTEM", type: "EFI System" },
      { dev: "/dev/nvme0n1p2", size: 16e6, fs: "", label: "", type: "Microsoft reserved" },
      { dev: "/dev/nvme0n1p3", size: 509.6e9, fs: "ntfs", label: "Windows", type: "Microsoft basic data", used: 212e9 },
      { dev: "/dev/nvme0n1p4", size: 1.1e9, fs: "ntfs", label: "WinRE", type: "Windows recovery environment" }] },
    { dev: "/dev/sda", model: "SanDisk Ultra", size: 32e9, kind: "startup", parts: [
      { dev: "/dev/sda1", size: 2.9e9, fs: "iso9660", label: "NEBULUX", type: "" },
      { dev: "/dev/sda2", size: 4e6, fs: "vfat", label: "", type: "EFI System" }] },
    ...(fakeDrive.plugged ? [{ dev: "/dev/sdb", model: "USB Flash Drive", size: fakeDrive.size, kind: "usb", parts: [{ dev: fakeDrive.dev, size: fakeDrive.size, fs: fakeDrive.fs, label: fakeDrive.label, type: "", mount: fakeDrive.mounted, used: fakeDrive.mounted ? 4.5e9 : null }] }] : []),
  ];
  api["GET /disks"] = async () => {
    if (FAKE) return { disks: fakeDisks() };
    const r = await run("lsblk", ["-J", "-b", "-o", "NAME,PATH,TYPE,SIZE,FSTYPE,LABEL,MOUNTPOINT,RM,HOTPLUG,TRAN,MODEL,PARTTYPENAME,FSUSED,PKNAME"], 12000); if (r.lost) throw new Error(LATE);
    let j; try { j = JSON.parse(r.out); } catch (e) { return { disks: [] }; }
    const live = await livePart();
    const usb = new Set((await plugged()).map((x) => x.dev));
    const disks = [];
    for (const d of j.blockdevices || []) {
      if (d.type !== "disk" || /^(loop|zram|sr|ram)/.test(d.name) || !(+d.size > 0)) continue;
      const parts = (d.children || []).filter((c) => c.type === "part" || c.type === "crypt" || c.type === "lvm");
      const isLive = live && (d.path === live || parts.some((c) => c.path === live));
      const removable = drivekind.removable(d);
      const P = (parts.length ? parts : [Object.assign({}, d, { whole: true })]).map((c) => ({ dev: c.path, size: +c.size || 0, fs: c.fstype || "", label: c.label || "", type: c.parttypename || "", mount: c.mountpoint || null, used: c.fsused != null ? +c.fsused : null, usb: usb.has(c.path) }));
      disks.push({ dev: d.path, model: (d.model || "").trim(), size: +d.size, kind: isLive ? "startup" : removable ? "usb" : "internal", parts: P });
    }
    return { disks };
  };

  // ---------- does this USB keep changes (a persistent partition made by Rufus)? ----------
  api["GET /system"] = async () => {
    if (FAKE) return { persistent: process.env.NX_FAKE_PERSIST !== "0" };
    let persistent = false;
    try { persistent = fs.readdirSync("/run/live/persistence").length > 0; } catch (e) { persistent = false; }
    if (!persistent) { const m = await run("findmnt", ["-n", "-o", "TARGET", "-t", "ext4,ext3,ext2,btrfs"], 8000); if (m.lost) throw new Error("The computer didn't answer in time."); persistent = /\/run\/live\/persistence/.test(m.out); }
    return { persistent };
  };

  // ---------- what changed: screens plugged in or out, drives plugged in or out ----------
  // 4.8.5: files that finish downloading in the web browser. The browser writes "name.crdownload" (or ".part") while
  // it downloads and renames it when it's done, so a new file in Downloads right after one of those is a download
  // with that same name (a file you copy or save there yourself isn't announced).
  const DLDIR = path.join(HOME, "Downloads"), PARTIAL = /\.(crdownload|part|download)$/i;
  let dlSeen = null, dlNew = [], dlSeq = 0; const dlPending = new Map(); const dlMark = (n) => { if (PARTIAL.test(n)) dlPending.set(n.replace(PARTIAL, ""), mono()); };
  const dlScan = () => {
    let names; try { names = fs.readdirSync(DLDIR); } catch (e) { return; }
    if (!dlWatch) try { dlWatch = fs.watch(DLDIR, (ev, n) => { if (n) dlMark(String(n)); }); dlWatch.on("error", () => { dlWatch = null; }); } catch (e) { /* look again next time */ }
    names.forEach(dlMark);
    const done = names.filter((n) => !PARTIAL.test(n) && !n.startsWith("."));
    if (!dlSeen) { dlSeen = new Set(done); return; }
    for (const n of done) if (!dlSeen.has(n)) {
      dlSeen.add(n);
      const at = dlPending.get(n); if (!at || mono() - at > 6 * 3600000) continue; dlPending.delete(n);
      try { const st = fs.statSync(path.join(DLDIR, n)); if (st.isFile()) dlNew.push({ seq: ++dlSeq, name: n, path: path.join(DLDIR, n), size: st.size }); } catch (e) { /* gone again */ }
    }
    const now = new Set(done); for (const n of [...dlSeen]) if (!now.has(n)) dlSeen.delete(n);
    dlNew = dlNew.slice(-10);
  };
  let dlWatch = null; dlScan();
  if (FAKE) api["POST /fake/download"] = async (b) => { const n = String((b && b.name) || "file.pdf").replace(/[\\/]/g, ""); fs.mkdirSync(DLDIR, { recursive: true }); fs.writeFileSync(path.join(DLDIR, n + ".crdownload"), "x"); dlScan(); fs.renameSync(path.join(DLDIR, n + ".crdownload"), path.join(DLDIR, n)); fs.writeFileSync(path.join(DLDIR, n), String((b && b.text) || "downloaded")); dlScan(); return { ok: true }; };
  api["GET /changes"] = async () => {
    dlScan();
    if (FAKE) return { sig: (fakeDisp.tv ? "tv" : "") + (fakeDrive.plugged ? "usb" : "") + "|dl" + dlSeq, downloads: dlNew };
    let sig = "";
    try { for (const d of fs.readdirSync("/sys/class/drm")) { if (!/-/.test(d)) continue; try { sig += d + "=" + fs.readFileSync("/sys/class/drm/" + d + "/status", "utf8").trim() + ";"; } catch (e) { /* no status */ } } } catch (e) { /* no screens info */ }
    try { sig += fs.readFileSync("/proc/partitions", "utf8").replace(/\s+/g, " "); } catch (e) { /* not Linux */ }
    try { sig += "|" + fs.readFileSync("/proc/self/mounts", "utf8").split("\n").filter((l) => l.includes("/media/")).length; } catch (e) { /* not Linux */ }
    return { sig: sig + "|dl" + dlSeq, downloads: dlNew };
  };

  // ---------- displays: a TV or monitor on HDMI ----------
  let fakeDisp = { tv: false, mode: "internal" };
  // Night light on the whole display (every window, not only Nebulux OS): warmer colors through each screen's gamma
  let fakeNight = null, fakeBright = 1;
  api["POST /night"] = async (b) => {
    const on = !!b.on, s = Math.max(0, Math.min(100, +b.strength || 50)) / 100, gamma = on ? "1:" + (1 - 0.22 * s).toFixed(3) + ":" + (1 - 0.55 * s).toFixed(3) : "1:1:1";
    // (and the brightness on screens with no backlight to dim, like a desktop monitor: 30 to 100 percent)
    const bright = b.bright == null ? 1 : Math.max(0.3, Math.min(1, +b.bright || 1));
    if (FAKE) { fakeNight = gamma; fakeBright = bright; return { ok: true, gamma, bright }; }
    const r = await run("xrandr", ["--current"], 6000), outs = parseXrandr(r.out || "").outs.filter((o) => o.connected && o.active);
    for (const o of outs) await run("xrandr", ["--output", o.name, "--gamma", gamma, "--brightness", bright.toFixed(2)], 5000);
    return { ok: true, gamma, bright, screens: outs.length };
  };
  api["GET /fake/night"] = async () => { if (!FAKE) throw new Error("Not found"); return { gamma: fakeNight, bright: fakeBright }; };
  function parseXrandr(s) {
    const outs = []; let cur = null; const screen = /current (\d+) x (\d+)/.exec(s);
    for (const line of s.split("\n")) {
      let m = /^(\S+) (connected|disconnected)( primary)?( (\d+)x(\d+)\+(\d+)\+(\d+))?/.exec(line);
      if (m) { cur = { name: m[1], connected: m[2] === "connected", primary: !!m[3], active: !!m[4], w: +m[5] || 0, h: +m[6] || 0, x: +m[7] || 0, y: +m[8] || 0, modes: [] }; outs.push(cur); continue; }
      m = /^\s+(\d+)x(\d+)i?\s+(.*)$/.exec(line);
      if (m && cur) cur.modes.push({ w: +m[1], h: +m[2], current: m[3].includes("*"), preferred: m[3].includes("+") });
    }
    return { outs, screen: screen ? { w: +screen[1], h: +screen[2] } : null };
  }
  const isBuiltIn = (n) => /^(eDP|LVDS|DSI|eDP-?\d)/i.test(n);
  async function displays(probe) {
    if (FAKE) {
      const o = [{ name: "eDP-1", label: "Built-in screen", builtIn: true, active: fakeDisp.mode !== "external", w: 1920, h: 1080 }];
      if (fakeDisp.tv) o.push({ name: "HDMI-1", label: "TV or monitor (HDMI-1)", builtIn: false, active: fakeDisp.mode !== "internal", w: 3840, h: 2160 });
      return { outputs: o, mode: fakeDisp.tv ? fakeDisp.mode : "single", side: fakeDisp.mode === "extend" ? fakeDisp.side : undefined, inner: "eDP-1", ext: fakeDisp.tv ? "HDMI-1" : undefined };
    }
    const ask = () => run("xrandr", probe ? ["--query"] : ["--current"], 8000); let r = await ask(); if (r.lost) r = await ask(); if (r.lost) throw new Error("The screens didn't answer in time. Try again in a moment."); // (that isn't "the TV was unplugged")
    if (!r.ok) return { outputs: [], mode: "single", error: "Display control isn't available." };
    const { outs } = parseXrandr(r.out); const con = outs.filter((o) => o.connected);
    const inner = con.find((o) => isBuiltIn(o.name)) || con.find((o) => o.primary) || con[0], ext = con.find((o) => o !== inner);
    const label = (o) => o === inner ? (isBuiltIn(o.name) ? "Built-in screen" : "Main screen (" + o.name + ")") : "TV or monitor (" + o.name + ")";
    let mode = "single";
    if (inner && ext) mode = !ext.active ? "internal" : !inner.active ? "external" : (ext.x === inner.x && ext.y === inner.y ? "mirror" : "extend");
    const side = mode === "extend" ? (ext.x < inner.x ? "left" : "right") : undefined;
    return { side, outputs: con.map((o) => ({ name: o.name, label: label(o), builtIn: o === inner, active: o.active, w: o.w, h: o.h, best: (o.modes.find((m) => m.preferred) || o.modes[0] || {}) })), mode, inner: inner && inner.name, ext: ext && ext.name };
  }
  // 4.8.9: Extend. This computer's screen stays the main one, and the second screen is extra room beside it: a window of
  // its own (second.html: the background and a taskbar) lies at the bottom of it, and app windows can be moved there.
  const idsOf = (o) => (o.out || "").split("\n").map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
  // (xdotool gives up with an error when any window goes away while it's looking: then it looks again)
  const xfind = async (...a) => { for (let i = 0; ; i++) { const r = await run("xdotool", ["search", ...a], 5000); if (i > 3 || !/BadWindow|X Error/i.test(r.err || "")) return idsOf(r); } };
  // One of these windows: the direct link to the display knows it (5.1). While programs open and close all the time xdotool can fail five
  // times in a row, and then a second window for messages was made. (It has its title once its page is there.)
  const pageFind = (name, title) => async () => { const id = wins.page(name), t = id ? await wins.title(id) : null; return t === null ? xfind("--name", "^" + title + "$") : t === title ? [String(id)] : []; };
  const secondIds = pageFind("second", "Nebulux OS second screen"), popIds = pageFind("pop", "Nebulux OS messages"), oskIds = pageFind("osk", "Nebulux OS keyboard");
  const pageIds = () => xfind("--name", "^Nebulux OS (second screen|messages|keyboard)$");
  const shellIds = async (vis) => { const all = await xfind(...(vis ? ["--onlyvisible"] : []), "--class", "NebuluxShell"), two = all.length > 1 ? await pageIds() : []; return all.filter((x) => !two.includes(x) && !wins.isPage(x)); }; // (a page that's still loading has no title yet)
  // (5.1: the display says it itself, xlink.js; xrandr only when it can't)
  const live = async () => { const M = await wins.monitors(); return M && M.length ? M : parseXrandr((await run("xrandr", ["--current"], 6000)).out || "").outs.filter((o) => o.connected && o.active); };
  const geo = async () => { const on = await live(), main = on.find((o) => o.primary) || on[0]; return { main, ext: on.find((o) => o !== main && main && (o.x !== main.x || o.y !== main.y)) }; };
  const place = async (id, o, full) => {
    // While both screens are used, the window manager must not count these two as full screen (it would put them in front
    // of the apps whenever the other screen is in use): so without that mark, and one pixel taller than the screen.
    await run("wmctrl", ["-i", "-r", "0x" + (+id).toString(16), "-b", (full ? "add" : "remove") + ",fullscreen"], 4000);
    await run("wmctrl", ["-i", "-r", "0x" + (+id).toString(16), "-e", "1," + [o.x, o.y, o.w, o.h + (full ? 0 : 1)].join(",")], 4000);
  };
  const screens = async () => (await live()).filter((o, i, L) => L.findIndex((x) => x.x === o.x && x.y === o.y) === i);
  // the same while app windows sit side by side (wins.js)
  const loosen = async (on) => { const { main, ext } = await geo(); if (!main || (!on && ext)) return; let L = await shellIds(true); if (!L.length) L = await shellIds(); for (const id of L) await place(id, main, !on); };
  async function fitBrowser() {
    const { main, ext } = await geo(); if (!main) return;
    for (const id of await shellIds()) await place(id, main, !ext);
    if (ext) await second(ext); else for (const id of await secondIds()) await run("wmctrl", ["-i", "-c", "0x" + (+id).toString(16)], 4000);
  }
  // another window of the same browser that shows Nebulux OS, so it costs little memory
  async function openPage(file, find) {
      const name = file.slice(0, -5);
      let ids = []; const line = (await run("pgrep", ["-af", "class=NebuluxShell"], 4000)).out.split("\n").find((l) => !/--type=/.test(l)) || "", dir = (/--user-data-dir=(\S+)/.exec(line) || [])[1], bin = (/^\d+ (\S+)/.exec(line) || [])[1];
      if (!dir || !bin) return ids;
      const p = spawn(/^\//.test(bin) && fs.existsSync(bin) ? bin : "chromium", ["--user-data-dir=" + dir, "--class=NebuluxShell", "--app=http://127.0.0.1:" + (+process.env.NX_PORT || 7777) + "/" + file], { detached: true, stdio: "ignore" }); p.on("error", () => {}); p.unref();
      // (nobody waits for the message window, and a window that's there but still loading comes too: a busy computer gets more time)
      for (let k = 0; k < (name === "pop" || wins.page(name) ? 90 : 25) && !ids.length; k++) { await new Promise((ok) => setTimeout(ok, 200)); if (wins.page(name) !== 0) ids = await find(); }
      await new Promise((ok) => setTimeout(ok, 300)); return ids;
  }
  async function second(o) {
    let ids = await secondIds(); if (!ids.length) { wins.goes("second", [o.x, o.y, o.w, o.h + 1]); ids = await openPage("second.html", secondIds); }
    for (const id of ids) { await place(id, o, false); await run("wmctrl", ["-i", "-r", "0x" + (+id).toString(16), "-b", "add,below"], 4000); }
    const s = (await shellIds(true))[0]; if (s) await run("xdotool", ["windowfocus", s], 4000);
  }
  // Messages, volume and brightness in front of an app: a small window that waits behind everything (pops.js, pop.html)
  let popId = "", oskId = "", popLog = [], popMaking = null; const hx = (id) => "0x" + (+id).toString(16);
  const quietly = async (name, find, make) => {
    let was = await activeId(), ids = await find(), busy = !ids.length; const own = async () => (await xfind("--class", "NebuluxShell")).map(Number), old = await own();
    // a new window of the browser takes the keyboard, so it's handed straight back (it has no title yet at that moment)
    const guard = (async () => { while (busy) { const a = wins.page(name) === 0 ? 0 : await activeId(); if (a && a !== was) { if (!old.includes(a) && (await own()).includes(a)) { if (was) await run("xdotool", ["windowactivate", String(was)], 3000); } else was = a; } await new Promise((ok) => setTimeout(ok, 25)); } })();
    try { await make(ids); for (const id of [popId, oskId]) if (id && was && was !== +id && (await activeId()) === +id) await run("xdotool", ["windowactivate", String(was)], 3000); await new Promise((ok) => setTimeout(ok, busy ? 700 : 0)); } finally { busy = false; await guard; }
  };
  // these two never take the keyboard: not by themselves, and not by a click
  const never = async (id) => { wins.noKeys(id); await run("xprop", ["-id", hx(id), "-remove", "WM_PROTOCOLS"], 3000); };
  // to its own size and place (the direct link to the display did that already; this is for computers where it isn't there)
  const small = async (id, first, at) => { const r = await smaller(id, first, at); wins.bare(id); return r; }; // (from now on it's drawn)
  const smaller = async (id, first, at) => { for (let i = 0; i < 8; i++) { await run("wmctrl", ["-i", "-r", hx(id), "-b", "remove,fullscreen"], 3000); if (first) await first(); const { main } = await geo(); if (main) await run("wmctrl", ["-i", "-r", hx(id), "-e", "1," + at(main).join(",")], 3000); for (let j = 0; main && j < 8; j++) { if (!(await wins.big(id, main))) return true; await new Promise((ok) => setTimeout(ok, 40)); } if (!main) await new Promise((ok) => setTimeout(ok, 300)); } return false; };
  const popMake = () => quietly("pop", popIds, popSet);
  const popAt = (m) => [m.x + m.w - 400, m.y + m.h - 200, 340, 60];
  const popSet = async (ids) => { if (!ids.length) { const { main } = await geo(); if (main) wins.goes("pop", popAt(main)); ids = await openPage("pop.html", popIds); } popId = ids[0] || ""; if (!popId) return; await never(popId); if (!(await small(popId, () => run("wmctrl", ["-i", "-r", hx(popId), "-b", "add,below"], 3000), popAt))) popId = ""; };
  // 5.1: over a program that fills the screen (a game, a video) nothing else is drawn, not even a window that's always in front. So
  // while they show, these windows belong to that program, and the window manager keeps them right above it.
  const popOf = {}, overFull = async (id) => { const f = await wins.fullNow().catch(() => 0); if (f === (popOf[id] || 0)) return f; popOf[id] = f; wins.belongs(id, f); return f; };
  const letGo = (id) => { if (popOf[id]) { popOf[id] = 0; wins.belongs(id, 0); wins.show(id); } }; let popThru = false, popPut = "";
  // the card pinned from the Game Bar never catches a click: it goes to the game
  const thru = async (on) => { if (popThru === on) return; popThru = on; const f = await wins.frameOf(popId); wins.through(popId, on); if (f && f !== +popId) wins.through(f, on); };
  api["POST /pop/ready"] = async () => { if (FAKE) { popLog.push("ready"); return { ok: true }; } popMaking = popMaking || popMake().finally(() => (popMaking = null)); await popMaking; return { ok: !!popId }; };
  api["POST /pop"] = async (b) => {
    if (FAKE) { popLog.push(b.on ? b.kind : "off"); return { ok: true }; } if (b.on && popId && (await wins.gone(popId))) popId = ""; if (!popId) { if (b.on) api["POST /pop/ready"]().catch(() => {}); /* (it came too late, or the helper started again: ready for the next message) */ return { ok: false }; }
    const away = async () => { popPut = ""; letGo(popId); await run("wmctrl", ["-i", "-r", hx(popId), "-b", "remove,above"], 3000); await run("wmctrl", ["-i", "-r", hx(popId), "-b", "add,below"], 3000); return { ok: true }; };
    if (!b.on) return away();
    const { main } = await geo(), k = Math.min(4, Math.max(1, +b.k || 1)), w = Math.max(120, Math.min(900 * k, Math.round(+b.w) || 340)), h = Math.max(36, Math.min(400 * k, Math.round(+b.h) || 60)); if (!main) return { ok: false }; // (k: the display scale)
    // where nothing is in front of it, it's there to see already: a second one would cover something else
    if (Array.isArray(b.at) && b.at.every(Number.isFinite) && (await wins.covered(main.x + b.at[0], main.y + b.at[1], w, h, popId).catch(() => null)) === false) { await away(); return { ok: true, seen: true }; }
    const pin = b.kind === "pin", full = await overFull(popId), at = [b.kind === "bar" ? main.x + Math.round((main.w - w) / 2) : main.x + main.w - w - Math.round((pin ? 12 : 14) * k), pin ? main.y + (full ? 10 : margins.top + Math.round(44 * k)) : main.y + main.h - margins.bottom - h - Math.round((b.kind === "bar" ? 18 : 14) * k), w, h].join(",");
    if (pin && popPut === at + full) return { ok: true }; popPut = pin ? at + full : ""; await thru(pin); // (it's there already)
    const r = await run("wmctrl", ["-i", "-r", hx(popId), "-e", "1," + at], 3000); if (!r.ok) { popId = ""; return { ok: false }; }
    await run("wmctrl", ["-i", "-r", hx(popId), "-b", "remove,below"], 3000); await run("wmctrl", ["-i", "-r", hx(popId), "-b", "add,above"], 3000); return { ok: true };
  };
  // the on-screen keyboard over apps: a window that never takes the keyboard itself, so what it types goes to the app
  let oskSeq = Promise.resolve(), oskNow = null; const OKEYS = { bs: "BackSpace", enter: "Return", left: "Left", right: "Right", space: "space", tab: "Tab" };
  const oskShow = async (b) => {
    const at = (m) => { const w = Math.max(300, Math.min(m.w, Math.round(+b.w) || 860)), h = Math.max(180, Math.min(Math.round(m.h * 0.6), Math.round(+b.h) || 300)); return [m.x + Math.round((m.w - w) / 2), m.y + m.h - margins.bottom - h - 10, w, h]; };
    await quietly("osk", oskIds, async (ids) => { if (!ids.length) { const { main } = await geo(); if (main) wins.goes("osk", at(main)); ids = await openPage("osk.html", oskIds); } oskId = ids[0] || ""; if (!oskId) return; await never(oskId); if (!(await small(oskId, null, at))) oskId = ""; });
    if (!oskId) throw new Error("The keyboard couldn't open."); await overFull(oskId); await run("wmctrl", ["-i", "-r", hx(oskId), "-b", "remove,below"], 3000); await run("wmctrl", ["-i", "-r", hx(oskId), "-b", "add,above"], 3000);
  };
  api["POST /osk"] = async (b) => {
    if (FAKE) { popLog.push(b.on ? "osk" : "osk off"); return { ok: true }; }
    if (b.on) { oskNow = oskNow || oskShow(b).finally(() => (oskNow = null)); await oskNow; return { ok: true }; }
    if (oskNow) await oskNow.catch(() => {}); if (!oskId) return { ok: true }; letGo(oskId); await run("wmctrl", ["-i", "-r", hx(oskId), "-b", "remove,above"], 3000); await run("wmctrl", ["-i", "-r", hx(oskId), "-b", "add,below"], 3000); return { ok: true }; // (it waits behind everything, for next time)
  };
  api["POST /osk/key"] = async (b) => {
    const text = typeof b.text === "string" ? (b.word && /^[A-Za-z']{1,30} ?$/.test(b.text) ? b.text : [...b.text].slice(0, 2).join("")) : "", k = OKEYS[b.key]; if (!text && !k) throw new Error("That key isn't there."); if (FAKE) { popLog.push("osk " + (k || text)); return { ok: true }; } if (wins.isLocked()) return { ok: false };
    const r = oskSeq.then(() => (text ? run("env", ["LC_ALL=C.UTF-8", "xdotool", "type", "--delay", "8", "--", text], 4000) : run("xdotool", ["key", k], 4000))); oskSeq = r.catch(() => {}); return { ok: (await r).ok };
  };
  if (FAKE) api["POST /fake/pop"] = async () => { const l = popLog; popLog = []; return { log: l }; };
  // when the second screen goes away, the windows that were on it come back to this one
  async function gather() {
    const { main } = await geo(); if (!main) return; const keep = [...(await shellIds()), ...(await pageIds())].map(Number);
    for (const l of (await run("wmctrl", ["-lG"], 4000)).out.split("\n")) { const m = /^(0x[0-9a-f]+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(\d+)\s+(\d+)/.exec(l); if (!m || +m[2] < 0 || keep.includes(parseInt(m[1], 16))) continue;
      const cx = +m[3] + m[5] / 2, cy = +m[4] + 10; if (cx >= main.x && cx < main.x + main.w && cy >= main.y && cy < main.y + main.h) continue;
      await run("xdotool", ["windowmove", String(parseInt(m[1], 16)), String(main.x + 60), String(main.y + 60)], 4000); }
  }
  api["POST /display/get"] = async (b) => displays(!!b.probe);
  api["POST /display/set"] = async (b) => {
    const mode = b.mode; if (!["mirror", "extend", "internal", "external"].includes(mode)) throw new Error("Pick how to use the screens."); const left = b.side === "left";
    if (FAKE) { if (!fakeDisp.tv) { if (mode === "internal") return displays(); throw new Error("No TV or monitor is plugged in. Plug it into the HDMI port and press Detect."); } fakeDisp.mode = mode; fakeDisp.side = left ? "left" : "right"; return displays(); }
    const d = await displays(true);
    if (!d.ext && mode === "internal" && d.inner) { const a = ["--output", d.inner, "--auto", "--pos", "0x0", "--primary"]; if (!(await run("xrandr", [...a, "--scale", "1x1"], 15000)).ok) await run("xrandr", a, 15000); await fitBrowser(); await gather(); return displays(); } // the TV was unplugged
    if (!d.inner || !d.ext) throw new Error("No TV or monitor is plugged in. Plug it into the HDMI port and press Detect.");
    const I = d.outputs.find((o) => o.name === d.inner), bw = I.best.w || I.w || 1920, bh = I.best.h || I.h || 1080;
    let args;
    if (mode === "mirror") args = ["--output", d.inner, "--auto", "--pos", "0x0", "--primary", "--output", d.ext, "--auto", "--same-as", d.inner, "--scale-from", bw + "x" + bh];
    if (mode === "internal") args = ["--output", d.inner, "--auto", "--scale", "1x1", "--pos", "0x0", "--primary", "--output", d.ext, "--off"];
    if (mode === "external") args = ["--output", d.ext, "--auto", "--scale", "1x1", "--pos", "0x0", "--primary", "--output", d.inner, "--off"];
    const X = d.outputs.find((o) => o.name === d.ext), xw = X.best.w || 1920;
    // (each screen's own size is named: "auto" picks another one when a screen doesn't say which it likes best)
    if (mode === "extend") args = ["--output", d.inner, "--mode", bw + "x" + bh, "--scale", "1x1", "--pos", (left ? xw : 0) + "x0", "--primary", "--output", d.ext, "--mode", xw + "x" + (X.best.h || 1080), "--scale", "1x1", "--pos", (left ? 0 : bw) + "x0"];
    // (some graphics drivers can't scale a picture and refuse even "no scaling", so the second try leaves that out)
    const set = async (a) => { const q = await run("xrandr", a, 15000); return q.ok || !a.includes("1x1") ? q : run("xrandr", a.filter((x, i) => !(x === "--scale" && a[i + 1] === "1x1") && !(x === "1x1" && a[i - 1] === "--scale")), 15000); };
    let r = await set(args);
    if (!r.ok && mode === "extend") r = await run("xrandr", ["--output", d.inner, "--auto", "--primary", "--output", d.ext, "--auto", left ? "--left-of" : "--right-of", d.inner], 15000);
    if (!r.ok) throw new Error("The screens couldn't be changed. " + (r.err.split("\n")[0] || ""));
    await new Promise((ok) => setTimeout(ok, 700)); await fitBrowser(); if (mode !== "extend") await gather();
    return displays().catch(() => ({ outputs: d.outputs, mode, side: left ? "left" : "right", inner: d.inner, ext: d.ext })); // (the screens are changed already)
  };
  // ---------- 4.10.1: resolution, refresh rate and orientation for each screen (Settings > System > Display) ----------
  // Each mode line of xrandr is "  1920x1080     60.01*+  59.97    48.00", so the rates of each size are read too. What was
  // picked is kept in ~/.config/nebulux-display.json and put back when Nebulux OS starts.
  const DISPF = path.join(HOME, ".config", "nebulux-display.json");
  const ROT = ["normal", "left", "right", "inverted"];
  const fakeModes = {
    "eDP-1": { cur: "1920x1080@60", rot: "normal", list: [["1920x1080", [60, 48], true], ["1680x1050", [60]], ["1600x900", [60]], ["1366x768", [60]], ["1280x720", [60]], ["1024x768", [60]]] },
    "HDMI-1": { cur: "3840x2160@60", rot: "normal", list: [["3840x2160", [60, 30], true], ["2560x1440", [60]], ["1920x1080", [120, 60, 50]], ["1280x720", [60]]] },
  };
  // (tests) "start over" puts the made-up screens back as they came, so a test run that stopped partway can't spoil the next one
  if (FAKE) { const first = JSON.stringify(fakeModes), was = api["POST /fake/reset"]; api["POST /fake/reset"] = async (b) => { const r = was ? await was(b) : { ok: true }; Object.assign(fakeModes, JSON.parse(first)); try { fs.rmSync(DISPF, { force: true }); } catch (e) { /* not there */ } return r; }; }
  function modesOf(out) {
    const L = []; let cur = null, rot = "normal";
    const head = new RegExp("^" + out.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " connected(?: primary)?(?: \\d+x\\d+\\+\\d+\\+\\d+)? ?(left|right|inverted|normal)? ?\\(");
    return async () => {
      const r = await run("xrandr", ["--query"], 8000); let on = false;
      for (const line of (r.out || "").split("\n")) {
        if (/^\S/.test(line)) { on = line.startsWith(out + " "); if (on) { const m = head.exec(line); if (m && m[1]) rot = m[1]; } continue; }
        if (!on) continue; const m = /^\s+(\d+x\d+)i?\s+(.*)$/.exec(line); if (!m) continue;
        const rates = []; let pref = false; for (const x of m[2].matchAll(/(\d+\.\d+)(\*?)(\+?)/g)) { rates.push(+x[1]); if (x[2]) cur = m[1] + "@" + x[1]; if (x[3]) pref = true; }
        const have = L.find((y) => y[0] === m[1]); if (have) { for (const q of rates) if (!have[1].includes(q)) have[1].push(q); have[2] = have[2] || pref; } else L.push([m[1], rates, pref]);
      }
      return { cur, rot, list: L };
    };
  }
  const shape = (name, m) => {
    const [cw, ch] = (m.cur || "0x0@0").split("@")[0].split("x").map(Number), rate = +(m.cur || "@0").split("@")[1];
    return { name, w: cw, h: ch, rate, rotate: m.rot, sizes: m.list.map(([s, rates, pref]) => { const [w, h] = s.split("x").map(Number); return { w, h, rates: [...rates].sort((a, b) => b - a), recommended: !!pref }; }).sort((a, b) => b.w * b.h - a.w * a.h) };
  };
  const readDisp = () => { try { return JSON.parse(fs.readFileSync(DISPF, "utf8")); } catch (e) { return {}; } };
  api["POST /display/modes"] = async (b) => {
    const d = await displays(), outs = d.outputs.filter((o) => o.active);
    const L = []; for (const o of outs) L.push({ ...shape(o.name, FAKE ? fakeModes[o.name] : await modesOf(o.name)()), label: o.label });
    return { screens: L };
  };
  async function applyMode(name, w, h, rate, rotate) {
    if (FAKE) { const m = fakeModes[name]; if (!m) throw new Error("That screen isn't there."); m.cur = w + "x" + h + "@" + rate; m.rot = rotate; return; }
    const a = ["--output", name, "--mode", w + "x" + h, "--rotate", rotate]; if (rate) a.push("--rate", String(rate));
    let r = await run("xrandr", a, 15000); if (!r.ok && rate) r = await run("xrandr", a.slice(0, -2), 15000);
    if (!r.ok) throw new Error("The screen couldn't be changed. " + ((r.err || "").split("\n")[0] || ""));
    // two screens side by side stay side by side at the new size
    const d = await displays(); if (d.mode === "extend" && d.inner && d.ext) await run("xrandr", ["--output", d.ext, d.side === "left" ? "--left-of" : "--right-of", d.inner], 10000);
    await new Promise((ok) => setTimeout(ok, 600)); await fitBrowser(); await gather();
  }
  api["POST /display/mode"] = async (b) => {
    const name = String(b.name || ""), w = Math.round(+b.w), h = Math.round(+b.h), rate = +b.rate || 0, rotate = ROT.includes(b.rotate) ? b.rotate : "normal";
    if (!/^[\w.-]{1,32}$/.test(name) || !(w >= 320 && w <= 16384 && h >= 200 && h <= 16384)) throw new Error("Pick a size.");
    const now = (await api["POST /display/modes"]({})).screens.find((s) => s.name === name); if (!now) throw new Error("That screen isn't there.");
    if (!now.sizes.some((s) => s.w === w && s.h === h)) throw new Error("This screen can't show that size.");
    await applyMode(name, w, h, rate, rotate);
    if (!b.trial) { const all = readDisp(); all[name] = { w, h, rate, rotate }; fs.mkdirSync(path.dirname(DISPF), { recursive: true }); fs.writeFileSync(DISPF, JSON.stringify(all)); }
    return { ok: true, before: { w: now.w, h: now.h, rate: now.rate, rotate: now.rotate } };
  };
  // keeping a tried size writes it down; "Revert" puts the old one back (both from the "Keep these display settings?" box)
  api["POST /display/keep"] = async (b) => { const name = String(b.name || ""), all = readDisp(); const s = (await api["POST /display/modes"]({})).screens.find((x) => x.name === name); if (!s) return { ok: false }; all[name] = { w: s.w, h: s.h, rate: s.rate, rotate: s.rotate }; fs.mkdirSync(path.dirname(DISPF), { recursive: true }); fs.writeFileSync(DISPF, JSON.stringify(all)); return { ok: true }; };
  // at start-up: the sizes picked before come back (only for screens that are plugged in and can show them)
  // (5.1: when the display didn't answer in time on a slow computer, the size you picked was forgotten until the next start. Now it's asked again)
  const sizesBack = async (k) => { try { const all = readDisp(), have = (await api["POST /display/modes"]({})).screens; if (!have.length || have.some((s) => !s.sizes.length)) throw new Error("no answer"); for (const s of have) { const p = all[s.name]; if (p && (p.w !== s.w || p.h !== s.h || p.rotate !== s.rotate || (p.rate && Math.abs(p.rate - s.rate) > .05)) && s.sizes.some((z) => z.w === p.w && z.h === p.h)) await applyMode(s.name, p.w, p.h, p.rate, p.rotate); } } catch (e) { if (k < 3) setTimeout(() => sizesBack(k + 1), 4000); /* (then the screen stays as it starts) */ } };
  if (!FAKE) setTimeout(() => sizesBack(0), 4000);
  api["POST /fake/tv"] = async (b) => { if (!FAKE) throw new Error("Not found"); fakeDisp.tv = !!b.on; if (!b.on) fakeDisp.mode = "internal"; return { ok: true }; };

  // ---------- sound output: the speakers, headphones or the TV ----------
  let fakeAudio = "speakers";
  async function audio() {
    if (FAKE) return { outputs: [{ id: "sink:speakers", label: "Speakers", active: fakeAudio === "speakers" }].concat(fakeDisp.tv ? [{ id: "sink:hdmi", label: "TV (HDMI)", active: fakeAudio === "hdmi" }] : []) };
    const sinks = await run("pactl", ["list", "sinks"], 6000), def = (await run("pactl", ["get-default-sink"], 4000)).out.trim(), cards = await run("pactl", ["list", "cards"], 6000);
    if (sinks.lost || cards.lost) throw new Error("The sound didn't answer in time. Try again in a moment."); if (!sinks.ok) return { outputs: [] };
    const outs = [];
    for (const blk of sinks.out.split(/\n(?=Sink #)/)) { const n = /\n\s*Name: (.+)/.exec(blk), d = /\n\s*Description: (.+)/.exec(blk); if (n) outs.push({ id: "sink:" + n[1].trim(), label: (d ? d[1] : n[1]).trim().replace(/^Built-in Audio /, ""), active: n[1].trim() === def }); }
    // HDMI sound that needs the card switched to it (common on laptops)
    for (const blk of cards.out.split(/\n(?=Card #)/)) {
      const name = (/\n\s*Name: (.+)/.exec(blk) || [])[1], act = ((/\n\s*Active Profile: (.+)/.exec(blk) || [])[1] || "").trim(); if (!name) continue;
      const prof = /\n\s+(output:hdmi[^:\s]*)(?:\+input:[^:\s]*)?: ([^\n(]+)\(.*available: (yes|unknown)\)/g; let m;
      while ((m = prof.exec(blk))) { if (m[1] === act || outs.some((o) => /hdmi/i.test(o.id))) continue; outs.push({ id: "profile:" + name.trim() + "|" + m[1], label: m[2].trim().replace(/Digital Stereo \(HDMI\)( Output)?/, "TV or monitor (HDMI)"), active: false }); break; }
    }
    return { outputs: outs.slice(0, 12) };
  }
  api["GET /audio"] = async () => audio();
  api["POST /audio"] = async (b) => {
    const id = String(b.id || "");
    if (FAKE) { fakeAudio = /hdmi/.test(id) ? "hdmi" : "speakers"; return audio(); }
    if (!(await audio()).outputs.some((o) => o.id === id)) throw new Error("That sound output isn't there any more.");
    if (id.startsWith("profile:")) {
      const [card, prof] = id.slice(8).split("|"); const r = await run("pactl", ["set-card-profile", card, prof], 6000); if (!r.ok) throw new Error("The sound couldn't switch to the TV.");
      await new Promise((ok) => setTimeout(ok, 600)); const now = (await audio()).outputs.find((o) => /hdmi/i.test(o.id) && o.id.startsWith("sink:")); if (now) await run("pactl", ["set-default-sink", now.id.slice(5)], 4000);
    } else await run("pactl", ["set-default-sink", id.slice(5)], 4000);
    return audio();
  };
  // Power > Screen and sleep: how long nobody has touched the keyboard or mouse (over every window), and whether
  // anything is playing sound (a video counts as being used); turning the screen off
  let fakeIdle = 0;
  api["GET /idle"] = async () => {
    if (FAKE) return { ms: fakeIdle, sound: false };
    const r = await run("xprintidle", [], 3000), ms = r.ok ? +r.out.trim() || 0 : 0;
    const s = await run("pactl", ["list", "sink-inputs"], 4000), sound = /Corked: no/.test(s.out || "");
    if (r.lost || s.lost) throw new Error("The computer didn't answer in time."); // (5.1: it never sleeps on a guess: you may be working in an app, or listening to music)
    return { ms, sound, known: r.ok };
  };
  api["POST /fake/idle"] = async (b) => { if (!FAKE) throw new Error("Not found"); fakeIdle = +b.ms || 0; return { ok: true }; };
  let fakeScreenOff = 0;
  api["POST /screen/off"] = async () => { if (FAKE) { fakeScreenOff++; return { ok: true, n: fakeScreenOff }; } await run("xset", ["dpms", "force", "off"], 4000); return { ok: true }; };
  api["POST /screen/on"] = async () => { if (FAKE) { fakeScreenOn++; return { ok: true }; } await run("xset", ["dpms", "force", "on"], 4000); return { ok: true }; }; // (something rings)
  let fakeScreenOn = 0, wakeAt = 0; api["GET /fake/screen-on"] = async () => { if (!FAKE) throw new Error("Not found"); return { n: fakeScreenOn, wakeAt }; };
  // 5.1: the computer wakes up from sleep for the next alarm or timer: its own clock (RTC) is set to a little before it
  api["POST /alarm/next"] = async (b) => {
    const at = Math.floor(+b.at / 1000) || 0, now = Math.floor(Date.now() / 1000), t = at && at - now < 8 * 86400 ? Math.max(now + 5, at - 25) : 0; if (at < 0 || !Number.isFinite(at)) throw new Error("That isn't a time."); if (at && at <= now) return { ok: true, at: 0 };
    if (FAKE) { wakeAt = t; return { ok: true, at: t }; }
    const r = await run("sudo", ["-n", "/usr/local/sbin/nebulux-netfix", "wakeat", String(t)], 8000); return { ok: r.ok, at: r.ok ? t : 0 };
  };
  api["GET /fake/screen-off"] = async () => { if (!FAKE) throw new Error("Not found"); return { n: fakeScreenOff }; };
  // the volume mixer (Settings > System > Sound): each app playing sound, with its own volume
  let fakeMix = [{ id: 7, name: "YouTube", vol: 80, muted: false }, { id: 9, name: "Media Player", vol: 55, muted: false }];
  api["GET /audio/apps"] = async () => {
    if (FAKE) return { apps: fakeMix };
    const r = await run("pactl", ["list", "sink-inputs"], 6000); if (!r.ok) return { apps: [] };
    const apps = [];
    for (const blk of r.out.split(/\n(?=Sink Input #)/)) {
      const id = (/^Sink Input #(\d+)/m.exec(blk) || [])[1]; if (!id) continue;
      const name = ((/application\.name = "([^"]*)"/.exec(blk) || [])[1] || (/media\.name = "([^"]*)"/.exec(blk) || [])[1] || "An app").replace(/^Chromium$/i, "Web app");
      const vol = +((/Volume:[^\n]*?(\d+)%/.exec(blk) || [])[1] || 100), muted = /Mute: yes/.test(blk);
      apps.push({ id: +id, name: name.slice(0, 40), vol: Math.min(150, vol), muted });
    }
    return { apps: apps.slice(0, 12) };
  };
  api["POST /audio/app-volume"] = async (b) => {
    const id = +b.id, vol = Math.max(0, Math.min(100, Math.round(+b.vol))); if (!Number.isInteger(id) || id < 0 || !Number.isFinite(vol)) throw new Error("That app isn't playing sound any more.");
    if (FAKE) { const a = fakeMix.find((x) => x.id === id); if (!a) throw new Error("That app isn't playing sound any more."); a.vol = vol; if (b.muted != null) a.muted = !!b.muted; return { ok: true }; }
    const r = await run("pactl", ["set-sink-input-volume", String(id), vol + "%"], 4000); if (!r.ok) throw new Error("That app isn't playing sound any more.");
    if (b.muted != null) await run("pactl", ["set-sink-input-mute", String(id), b.muted ? "1" : "0"], 4000);
    return { ok: true };
  };
  // mono audio (Settings > Accessibility): a sound output that mixes left and right into both ears, made the default
  let fakeMono = false;
  const monoMod = async () => { const r = await run("pactl", ["list", "short", "modules"], 4000); if (r.lost) throw new Error("The sound didn't answer in time. Try again in a moment."); const line = (r.out || "").split("\n").find((l) => /module-remap-sink/.test(l) && /sink_name=nx_mono/.test(l)); return line ? line.trim().split(/\s+/)[0] : null; };
  const moveAll = async (sink) => { const r = await run("pactl", ["list", "short", "sink-inputs"], 4000); for (const l of (r.out || "").split("\n")) { const id = l.trim().split(/\s+/)[0]; if (/^\d+$/.test(id)) await run("pactl", ["move-sink-input", id, sink], 3000); } };
  api["GET /sound/mono"] = async () => (FAKE ? { on: fakeMono } : { on: !!(await monoMod()) });
  api["POST /sound/mono"] = async (b) => {
    if (FAKE) { fakeMono = !!b.on; return { on: fakeMono }; }
    const id = await monoMod();
    if (!b.on) {
      if (!id) return { on: false };
      const master = ((/master=(\S+)/.exec((await run("pactl", ["list", "short", "modules"], 4000)).out || "") || [])[1]) || "";
      await run("pactl", ["unload-module", id], 4000); if (master) { await run("pactl", ["set-default-sink", master], 4000); await moveAll(master); }
      return { on: false };
    }
    if (id) return { on: true };
    const master = (await run("pactl", ["get-default-sink"], 4000)).out.trim(); if (!master || master === "nx_mono") throw new Error("There's no sound output to make mono.");
    const r = await run("pactl", ["load-module", "module-remap-sink", "sink_name=nx_mono", "master=" + master, "channels=2", "channel_map=mono,mono", "sink_properties=device.description=Mono"], 8000);
    if (!r.ok) throw new Error("Mono audio couldn't start on this computer.");
    await run("pactl", ["set-default-sink", "nx_mono"], 4000); await moveAll("nx_mono");
    return { on: true };
  };

  // ---------- wireless display (Miracast) ----------
  let cast = null, fakeCast = false; const CAST = "/usr/bin/gnome-network-displays";
  const castWin = () => xfind("--name", "Network Displays|gnome-network-displays");
  api["GET /cast"] = async () => FAKE ? { available: true, running: fakeCast } : { available: fs.existsSync(CAST), running: !!(cast && cast.exitCode == null) };
  api["POST /cast/start"] = async () => {
    if (FAKE) { fakeCast = true; return { running: true }; }
    if (!fs.existsSync(CAST)) throw new Error("Wireless display isn't installed.");
    if (!(cast && cast.exitCode == null)) { cast = spawn(CAST, [], { detached: true, stdio: "ignore", env: Object.assign({}, process.env, { GDK_BACKEND: "x11" }) }); cast.unref(); }
    for (let i = 0; i < 20; i++) { await new Promise((ok) => setTimeout(ok, 300)); const w = await castWin(); if (w.length) { const sc = parseXrandr((await run("xrandr", ["--current"])).out).screen || { w: 1280 }; for (const id of w) { await run("xdotool", ["windowmove", id, String(Math.max(0, sc.w - 520)), "60"]); await run("xdotool", ["windowraise", id]); } break; } }
    return { running: true };
  };
  api["POST /cast/show"] = async () => { if (!FAKE) for (const id of await castWin()) { const sc = parseXrandr((await run("xrandr", ["--current"])).out).screen || { w: 1280 }; await run("xdotool", ["windowmove", id, String(Math.max(0, sc.w - 520)), "60"]); await run("xdotool", ["windowraise", id]); } return { ok: true }; };
  api["POST /cast/hide"] = async () => { if (!FAKE) for (const id of await castWin()) await run("xdotool", ["windowmove", id, "-4000", "-4000"]); return { ok: true }; };
  api["POST /cast/stop"] = async () => { if (FAKE) { fakeCast = false; return { running: false }; } try { if (cast) process.kill(-cast.pid); } catch (e) { /* gone */ } await run("pkill", ["-f", "gnome-network-displays"]); cast = null; return { running: false }; };

  // ---------- Task Manager: how busy the processor is, and memory ----------
  let lastCpu = null;
  // Task Manager > Processes: the busiest programs, and End task for your own (never Nebulux OS's own parts)
  const PNAMES = { chromium: "Web engine", "chromium-browse": "Web engine", node: "Nebulux OS system helper", Xorg: "Display server", openbox: "Window manager", pipewire: "Sound", "pipewire-pulse": "Sound", wireplumber: "Sound devices", NetworkManager: "Network", "speech-dispatch": "Narrator voices", bash: "Command shell", systemd: "System", dbus: "System messages", "dbus-daemon": "System messages", flatpak: "App manager", "gst-launch-1.0": "Screen recorder" };
  // the screen itself, the helper, the display, sound, and every browser helper process (one of them could be the screen's)
  // (Chromium rewrites its processes' command lines, so every Chromium process counts as the screen's unless it is
  // clearly a web app window, which belongs to you)
  const coreProc = (cmd, comm) => (/^chrom/i.test(comm || "") && !/nebulux-web|NebuluxWeb|nebulux-chrome/.test(cmd)) || /class=NebuluxShell|--type=|crashpad|nebulux-helper\.js|\bXorg\b|\bopenbox\b|nebulux-session|\bpipewire\b|wireplumber|speech-dispatcher/.test(cmd);
  const cpuSeen = { at: 0, ticks: new Map(), pct: new Map() };
  // how much each of your programs reads and writes a second (the system only shows it for your own ones)
  let ioSeen = new Map();
  const ioOf = (pid, mine, gap) => { if (!mine) return 0; let t = 0; try { const s = fs.readFileSync("/proc/" + pid + "/io", "latin1"); t = +(/^read_bytes: (\d+)/m.exec(s) || [0, 0])[1] + +(/^write_bytes: (\d+)/m.exec(s) || [0, 0])[1]; } catch (e) { return 0; } const was = ioSeen.get(pid); if (was && gap <= 0.4) return was.rate; const rate = was && gap < 30 ? Math.max(0, Math.round((t - was.t) / gap)) : 0; ioSeen.set(pid, { t, rate }); if (ioSeen.size > 3000) ioSeen = new Map(); return rate; };
  const procList = async () => {
    if (FAKE) return [{ pid: 101, name: "Web engine", cmd: "chromium --class=NebuluxShell", cpu: 7.5, mem: 380e6, io: 52000, mine: true, core: true }, { pid: 202, name: "VLC", cmd: "vlc", cpu: 3.1, mem: 120e6, io: 840000, mine: true, core: false }, { pid: 204, name: "dconf-service", cmd: "/usr/libexec/dconf-service", cpu: 0, mem: 6e6, io: 0, mine: true, core: false }, { pid: 303, name: "System", cmd: "systemd", cpu: 0.1, mem: 12e6, mine: false, core: true }, ...Array.from({ length: 70 }, (x, i) => ({ pid: 1000 + i, name: "kworker/" + i, cmd: "[kworker/" + i + "]", cpu: 0, mem: 20e6 + i * 1e5, mine: false, core: false }))];
    const me = os.userInfo().username, r = await run("ps", ["-ww", "-eo", "pid=,user=,pcpu=,rss=,ni=,comm=,args=", "--sort=-pcpu"], 6000);
    // how busy each one is right now: the processor time it used since the last look (ps only knows the average of its whole life)
    const now = mono(), cores = os.cpus().length || 1, gap = (now - cpuSeen.at) / 1000, ticks = new Map(), L = (r.out || "").split("\n").map((l) => /^\s*(\d+)\s+(\S+)\s+([\d.]+)\s+(\d+)\s+(-?\d+|-)\s+(\S+)\s*(.*)$/.exec(l)).map((m) => m && [m[0], m[1], m[2], m[3], m[4], m[6], m[7], m[5]]).filter(Boolean), pct = new Map();
    for (const m of L) { let t = null; try { const s = fs.readFileSync("/proc/" + m[1] + "/stat", "latin1"), f = s.slice(s.lastIndexOf(")") + 2).split(" "); t = +f[11] + +f[12]; } catch (e) { /* gone already */ } if (t == null) continue; ticks.set(m[1], t); const was = cpuSeen.ticks.get(m[1]); pct.set(m[1], was != null && gap > 0.4 && gap < 30 && t >= was ? Math.min(100, (t - was) / gap / cores) : cpuSeen.pct.has(m[1]) && gap <= 0.4 ? cpuSeen.pct.get(m[1]) : +m[3] / cores); }
    if (gap > 0.4) { cpuSeen.at = now; cpuSeen.ticks = ticks; cpuSeen.pct = pct; }
    return L.map((m) => ({ pid: +m[1], name: PNAMES[m[5]] || m[5], cmd: m[6].slice(0, 160), cpu: Math.round((pct.has(m[1]) ? pct.get(m[1]) : +m[3] / cores) * 10) / 10, mem: +m[4] * 1024, io: ioOf(m[1], m[2] === me, gap), mine: m[2] === me, comm: m[5], core: coreProc(m[6], m[5]) || +m[1] === process.pid, eff: +m[7] >= 10 }));
  };
  // up to 400 for Task Manager (it shows the top 60 and searches them all); every one is checked when something is ended
  api["GET /processes"] = async () => { const all = await procList(); if (FAKE) all.forEach((x) => (x.eff = fakeEff.has(x.pid))); return { processes: all.sort((a, b) => b.cpu - a.cpu || b.mem - a.mem).slice(0, 400), total: all.length, shell: all.some((x) => x.core && /^chrom/i.test(x.comm || "")) || FAKE }; };
  // 5.0.6: Efficiency mode (Task Manager): a program of yours gives way to everything else, for the processor and the disk
  const fakeEff = new Set();
  api["POST /processes/efficiency"] = async (b) => {
    const pid = +b.pid, on = !!b.on, p = (await procList()).find((x) => x.pid === pid);
    if (!p) throw new Error("That program isn't running any more.");
    if (!p.mine) throw new Error("That program belongs to the system, so it can't be changed.");
    if (p.core) throw new Error("That's part of Nebulux OS, so it keeps its speed.");
    if (FAKE) { if (on) fakeEff.add(pid); else fakeEff.delete(pid); return { ok: true, on }; }
    if (on) { const r = await run("renice", ["-n", "10", "-p", String(pid)], 4000); if (!r.ok) throw new Error("Efficiency mode couldn't be turned on for that program."); await run("ionice", ["-c", "3", "-p", String(pid)], 4000); return { ok: true, on: true }; }
    // (going back needs more rights than your own programs have on some computers: then it stays until the program starts again)
    const r = await run("renice", ["-n", "0", "-p", String(pid)], 4000); await run("ionice", ["-c", "2", "-n", "4", "-p", String(pid)], 4000);
    if (!r.ok) throw new Error("Efficiency mode stays on for that program until you close it and open it again.");
    return { ok: true, on: false };
  };
  api["POST /processes/end"] = async (b) => {
    const pid = +b.pid, p = (await procList()).find((x) => x.pid === pid);
    if (!p) throw new Error("That program isn't running any more.");
    if (!p.mine) throw new Error("That program belongs to the system, so it keeps running.");
    // (and the full command line straight from the system, in case the list was cut short)
    let full = ""; if (!FAKE) { try { full = fs.readFileSync("/proc/" + pid + "/cmdline", "utf8").split("\0").join(" "); } catch (e) { /* gone */ } }
    if (p.core || coreProc(full, p.comm)) throw new Error("That's part of Nebulux OS, so it keeps running.");
    if (!FAKE) { try { process.kill(pid, "SIGTERM"); } catch (e) { throw new Error("That program couldn't be ended."); }
      // a program that's stuck doesn't listen: after 3 seconds it's stopped for real (if it is still the same one)
      const id = () => { try { const s = fs.readFileSync("/proc/" + pid + "/stat", "latin1"); return s.slice(s.lastIndexOf(")") + 2).split(" ")[19]; } catch (e) { return ""; } }, born = id(); setTimeout(() => { if (born && id() === born) try { process.kill(pid, "SIGKILL"); } catch (e) { /* gone by itself */ } }, 3000); }
    return { ok: true };
  };
  api["GET /stats"] = async () => {
    const now = os.cpus().map((c) => c.times), sum = (t) => t.user + t.nice + t.sys + t.irq + t.idle;
    let cpu = null;
    if (lastCpu && lastCpu.length === now.length) { let busy = 0, all = 0; now.forEach((t, i) => { const d = sum(t) - sum(lastCpu[i]); all += d; busy += d - (t.idle - lastCpu[i].idle); }); cpu = all > 0 ? Math.round((busy / all) * 100) : 0; }
    lastCpu = now;
    let avail = os.freemem(); try { const mi = fs.readFileSync("/proc/meminfo", "utf8"); const m2 = /MemAvailable:\s+(\d+) kB/.exec(mi); if (m2) avail = +m2[1] * 1024; } catch (e) { /* not Linux */ }
    // 4.8.5: network bytes so far (every card but the loopback), and how full the USB is (looked at every 15 s)
    let rx = 0, tx = 0;
    if (FAKE) { fakeNet += 40000 + Math.round(Math.random() * 90000); rx = fakeNet; tx = Math.round(fakeNet / 6); }
    else try { for (const l of fs.readFileSync("/proc/net/dev", "utf8").split("\n").slice(2)) { const m = /^\s*([^:]+):\s*(\d+)(?:\s+\d+){7}\s+(\d+)/.exec(l); if (m && m[1].trim() !== "lo") { rx += +m[2]; tx += +m[3]; } } } catch (e) { /* not Linux */ }
    if (mono() - diskAt > 15000) { diskAt = mono(); if (FAKE) disk = { total: 28.6e9, free: fakeFull ? 0.6e9 : 19.5e9 }; else disk = diskFree(HOME) || disk; }
    return { cpu, cores: now.length, model: ((os.cpus()[0] || {}).model || "").replace(/\s+/g, " ").trim(), memTotal: os.totalmem(), memUsed: os.totalmem() - avail, uptime: Math.round(os.uptime()), rx, tx, disk };
  };
  let fakeNet = 0, diskAt = 0, disk = null;
  let fakeFull = false; if (FAKE) api["POST /fake/full"] = async (b) => { fakeFull = !!(b && b.on); diskAt = 0; return { full: fakeFull }; };

  // ---------- the real web browser (Google, YouTube, websites) ----------
  // A full browser window with tabs, above Nebulux OS and just above its taskbar (the window manager keeps that strip
  // free). It has its own profile, so signing in to Google there stays signed in.
  let web = null; const WEBDIR = path.join(HOME, ".config", "nebulux-web");
  const browserOK = () => !FAKE && fs.existsSync("/usr/bin/chromium") && !!process.env.DISPLAY && fs.existsSync("/usr/bin/openbox");
  const webWins = () => xfind("--class", "NebuluxWeb"), webRows = async () => (await windows()).filter((x) => /nebuluxweb/.test(x.cls + " " + x.rest)); // (rows: only its real windows)
  // the made-up browser for tests (NX_FAKE): on when a test asks, with a window title the test can change
  let fakeWeb = { on: false, running: false, title: "" };
  if (FAKE) api["POST /fake/browser"] = async (b) => { b = b || {}; if ("on" in b) fakeWeb.on = !!b.on; if ("running" in b) fakeWeb.running = !!b.running; if ("title" in b) fakeWeb.title = String(b.title); return fakeWeb; };
  api["GET /browser"] = async () => FAKE ? { available: fakeWeb.on, running: fakeWeb.running } : ({ available: browserOK(), running: !!(web && web.exitCode == null) });
  // setup's Google sign-in: is the browser still open, and what do its windows say (Gmail opens once you're signed in)
  api["GET /browser/signin"] = async () => {
    if (FAKE) return { running: fakeWeb.running, titles: fakeWeb.running ? [fakeWeb.title] : [] };
    const running = !!(web && web.exitCode == null); if (!running) return { running, titles: [] };
    const ids = await xfind("--onlyvisible", "--class", "NebuluxWeb");
    const titles = []; for (const id of ids.slice(0, 8)) { const t = (await run("xdotool", ["getwindowname", id], 3000)).out.trim(); if (t) titles.push(t.slice(0, 200)); }
    return { running: running && ids.length > 0, titles };
  };
  api["POST /browser/close"] = async () => {
    if (FAKE) { fakeWeb.running = false; return { ok: true }; }
    for (const id of await webWins()) await run("wmctrl", ["-i", "-c", "0x" + (+id).toString(16)], 3000);
    await shellFocus(); return { ok: true };
  };

  // ---------- apps from the Store that are websites (Netflix, Poki, YouTube, Google...) open as their own apps ----------
  // Each one is its own window (no tabs, no address bar) with the Nebulux title bar, its own place on the taskbar
  // (window class NebuluxApp-<id>), and its own sign-in. Graphics are on (games need WebGL), with a software fallback.
  // Netflix and the other streaming apps need protected video (Widevine): they run on the Google Chrome engine from
  // Flathub when it's there (the OS installs it once), still as their own app window.
  const APPDIR = path.join(HOME, ".config", "nebulux-apps"), CHROMEDIR = path.join(HOME, ".var", "app", "com.google.Chrome", "nebulux-apps");
  const okId = (s) => typeof s === "string" && /^[a-z0-9-]{1,30}$/.test(s);
  const hasChrome = async () => FAKE ? !!fakeNative.has("com.google.Chrome") : (await nativeList()).includes("com.google.Chrome");
  let fakeWebOn = false;
  api["GET /webapp"] = async () => ({ available: FAKE ? fakeWebOn : browserOK(), drm: await hasChrome() });
  if (FAKE) api["POST /fake/webapps-on"] = async (b) => { fakeWebOn = !!(b && b.on); return { ok: true }; };
  // After the computer is switched off without shutting down, the web engine's "this profile is in use" lock stays on the
  // USB. Process numbers start over after a restart, so the engine can think another copy still has the profile and
  // refuse to open (the app never loads). When no engine is using that profile, the old lock is cleared first.
  const clearStaleLock = async (dir) => {
    try {
      const has = (n) => { try { fs.lstatSync(path.join(dir, n)); return true; } catch (e) { return false; } }; // the lock is a link to nothing, so lstat
      if (!has("SingletonLock") && !has("SingletonSocket")) return;
      const ps = await run("pgrep", ["-f", "--", "--user-data-dir=" + dir], 3000);
      if (ps.lost || ps.out.trim()) return; // really open (or that isn't known): leave it, two engines with one profile would spoil it
      for (const n of ["SingletonLock", "SingletonSocket", "SingletonCookie"]) { try { fs.unlinkSync(path.join(dir, n)); } catch (e) { /* not there */ } }
    } catch (e) { /* the engine copes on its own */ }
  };
  // Google as the search engine (search.js), written only while no engine has the profile open
  const useGoogle = async (dir) => { try { const ps = await run("pgrep", ["-f", "--", "--user-data-dir=" + dir], 3000); if (!ps.lost && !ps.out.trim()) require("./search.js").googleSearch(dir); } catch (e) { /* the window opens either way */ } };
  // counts app windows brought forward: a close that finishes after another app has opened must not cover that app
  let appShownGen = 0;
  // graphics chip for apps (see /webapp/open): known-good drivers only; GPU_BAD remembers a chip that didn't work
  const GPU_BAD = path.join(HOME, ".config", "nebulux", "app-gpu-off");
  const appGpuBlocked = () => fs.existsSync(GPU_BAD) || fs.existsSync("/etc/nebulux/no-gpu");
  const appGpuAuto = () => { try { return fs.readdirSync("/sys/class/drm").filter((d) => /^card\d+$/.test(d)).some((d) => { try { return /^(i915|xe|amdgpu|radeon)$/.test(path.basename(fs.readlinkSync("/sys/class/drm/" + d + "/device/driver"))); } catch (e) { return false; } }); } catch (e) { return false; } };
  // 4.10.0: the graphics chip for Nebulux OS itself (Settings > System > Display). Off at first, because some chips
  // showed a white screen with it. Turning it on is a try: the screen starts again and asks "Keep it?". With no yes
  // within a minute (say the screen stayed white), the session goes back to safe graphics by itself.
  const SHELLGPU = path.join(HOME, ".config", "nebulux-gpu");
  const shellGpu = () => { try { const v = fs.readFileSync(SHELLGPU, "utf8").trim(); return ["on", "trial", "trying", "failed", "off"].includes(v) ? v : "off"; } catch (e) { return "off"; } };
  const setShellGpu = (v) => { fs.mkdirSync(path.dirname(SHELLGPU), { recursive: true }); fs.writeFileSync(SHELLGPU, v); };
  // an older USB that updated itself has the old start-up script, which never tries the chip: the setting stays hidden there
  const shellGpuWorks = () => { try { return fs.readFileSync("/usr/local/bin/nebulux-session", "utf8").includes(".config/nebulux-gpu"); } catch (e) { return false; } };
  api["GET /shellgpu"] = async () => ({ state: shellGpu(), chip: FAKE ? true : appGpuAuto(), forced: !FAKE && fs.existsSync("/etc/nebulux/use-gpu"), works: FAKE || shellGpuWorks() });
  api["POST /shellgpu"] = async (b) => {
    const was = shellGpu(), on = !!b.on;
    if (on && was === "on") return { state: "on", restart: false };
    if (!on && (was === "off" || was === "failed")) { setShellGpu("off"); return { state: "off", restart: false }; }
    setShellGpu(on ? "trial" : "off");
    if (!FAKE) setTimeout(() => run("pkill", ["-f", "class=NebuluxShell"]), 900); // the session starts the screen again
    return { state: on ? "trial" : "off", restart: !FAKE };
  };
  // the "Keep it?" answer: yes keeps it; no (or Go back) starts the screen again with safe graphics
  api["POST /shellgpu/keep"] = async (b) => {
    if (shellGpu() !== "trying") return { state: shellGpu() };
    if (b.keep) { setShellGpu("on"); return { state: "on" }; }
    setShellGpu("off"); if (!FAKE) setTimeout(() => run("pkill", ["-f", "class=NebuluxShell"]), 500);
    return { state: "off", restart: !FAKE };
  };
  // the note after an automatic go-back has been seen
  api["POST /shellgpu/seen"] = async () => { if (shellGpu() === "failed") setShellGpu("off"); return { state: shellGpu() }; };
  if (FAKE) api["POST /fake/shellgpu"] = async (b) => { setShellGpu(b.state); return { state: shellGpu() }; };

  api["GET /webapp/gpu"] = async () => ({ chip: FAKE ? true : appGpuAuto(), on: FAKE ? !fs.existsSync(GPU_BAD) : appGpuAuto() && !appGpuBlocked() });
  api["POST /webapp/gpu"] = async (b) => { if (b.on) { try { fs.unlinkSync(GPU_BAD); } catch (e) {} } else { fs.mkdirSync(path.dirname(GPU_BAD), { recursive: true }); fs.writeFileSync(GPU_BAD, "turned off in Settings\n"); } return { on: !!b.on }; };
  api["POST /webapp/open"] = async (b) => {
    const t0 = mono();
    const url = String(b.url || ""); if (!okId(b.id) || !/^https:\/\/[^\s]{1,2000}$/i.test(url)) throw new Error("That app doesn't look right.");
    const cls = "NebuluxApp-" + b.id, wm = cls.toLowerCase();
    if (FAKE) { fakeRunning.add(wm); fakeWebApps.push({ id: b.id, url, drm: !!b.drm, bar: !!b.bar }); return { ok: true, engine: b.drm && await hasChrome() ? "chrome" : "chromium" }; }
    if (!browserOK()) throw new Error("Apps from the web can't open here.");
    const mine = mineOf(await windows(), wm);
    if (mine.length && !b.url2) { await wins.comeFront(async () => mineOf(await windows(), wm), { all: true, name: b.id, first: () => appShownGen++ }); return { ok: true, shown: true }; }
    // Graphics like the rest of Nebulux OS: the graphics chip only when /etc/nebulux/use-gpu says so (on some chips it hangs
    // on a blank page for minutes). Otherwise games still get WebGL, drawn by the processor (SwiftShader), so they don't say
    // the browser is unsupported. The cache lives in memory, not on the USB stick, so apps start and load fast.
    // 4.8.3: drawing apps with the processor is what made YouTube and Minecraft Classic lag. Apps now use the graphics chip
    // when the computer has an Intel or AMD chip with its proper driver (the chips that hung were others), unless it was
    // turned off in Settings or an app didn't show up with it before (then it opens again without it, and stays that way).
    const gpuOn = /--ignore-gpu-blocklist/.test(process.env.NX_BROWSER_FLAGS || "") || (appGpuAuto() && !appGpuBlocked());
    const softGfx = ["--disable-gpu-compositing", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-rasterization"];
    const hardGfx = ["--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--enable-zero-copy", "--enable-features=VaapiVideoDecoder,VaapiVideoDecodeLinuxGL", "--enable-unsafe-swiftshader"];
    const gfx = gpuOn ? hardGfx : softGfx;
    // the cache lives in /tmp (the small runtime folder filled up with a few apps open, and then the next app's profile
    // couldn't open), and each app keeps at most 80 MB
    const cache = path.join(os.tmpdir(), "nebulux-app-cache", b.id);
    const sc = readScale(), common = ["--class=" + cls, "--no-first-run", "--no-default-browser-check", "--disable-session-crashed-bubble", "--start-maximized", "--disk-cache-dir=" + cache, "--disk-cache-size=83886080", "--disable-features=Translate,MediaRouter,OptimizationHints", "--disable-sync", "--disable-default-apps", "--no-pings", "--disable-background-networking", ...gfx, ...(sc !== "1" ? ["--force-device-scale-factor=" + sc] : []), b.bar ? url : "--app=" + url]; // bar: a full browser window with an address bar and tabs (Google)
    const drm = !!b.drm && await hasChrome();
    let p;
    await clearStaleLock(path.join(drm ? CHROMEDIR : APPDIR, b.id));
    if (b.bar) await useGoogle(path.join(APPDIR, b.id)); // only Google's window has an address bar to search from
    if (drm) { fs.mkdirSync(CHROMEDIR, { recursive: true }); p = spawn("flatpak", ["run", "com.google.Chrome", "--user-data-dir=" + path.join(CHROMEDIR, b.id), ...common], { detached: true, stdio: "ignore" }); }
    else {
      // the app-window add-on keeps the app's own links inside its window (no browser windows with an address bar)
      const appExt = path.resolve(__dirname, "..", "app-ext"), fam = api.familyExt ? api.familyExt() : null, exts = [...(!b.bar && fs.existsSync(path.join(appExt, "manifest.json")) ? [appExt] : []), ...(fam ? [fam] : [])], ext = exts.length ? ["--load-extension=" + exts.join(",")] : [];
      fs.mkdirSync(APPDIR, { recursive: true }); p = spawn("chromium", ["--user-data-dir=" + path.join(APPDIR, b.id), "--password-store=basic", "--disable-component-update", ...ext, ...common], { detached: true, stdio: "ignore" });
    }
    p.on("error", () => {}); p.unref();
    // how long the app took to show its window (written to the test computer's log, so the boot test can time it)
    // wait for the NEW window (an app that was already open gets another window for a link): returning on the old one let
    // the new window turn up seconds later and take the keyboard from whatever came next
    const before = new Set(mine.map((x) => x.id));
    // Google (a full browser window) opens a link as a new tab in the window it already has: just bring that window forward
    if (b.bar && before.size) { await wins.comeFront(async () => mineOf(await windows(), wm), { wait: 500, ms: 900, name: b.id, first: () => appShownGen++ }); fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG appopen=" + b.id + ":" + Math.round(mono() - t0) + "\n", () => {}); return { ok: true, engine: "chromium", shown: true }; }
    let shown = 0; await wins.comeFront(async () => mineOf(await windows(), wm).filter((x) => !before.has(x.id)), { wait: 200, ms: 15000, name: b.id, first: () => { shown = Math.round(mono() - t0); appShownGen++; } });
    fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG appopen=" + b.id + ":" + (shown || -1) + "\n", () => {});
    if (!shown && gpuOn && !drm && !b.retried && !/--ignore-gpu-blocklist/.test(process.env.NX_BROWSER_FLAGS || "")) {
      try { p.kill("SIGKILL"); } catch (e) {} try { fs.mkdirSync(path.dirname(GPU_BAD), { recursive: true }); fs.writeFileSync(GPU_BAD, "an app did not show with the graphics chip on " + new Date().toISOString() + "\n"); } catch (e) {}
      return api["POST /webapp/open"](Object.assign({}, b, { retried: true }));
    }
    return { ok: true, engine: drm ? "chrome" : "chromium", gpu: gpuOn };
  };
  api["POST /browser/open"] = async (b) => {
    const url = String(b.url || ""); if (!/^https?:\/\/[^\s]{1,2000}$/i.test(url)) throw new Error("That web address doesn't look right.");
    if (FAKE && fakeWeb.on) { fakeWeb.running = true; fakeWeb.title = /accounts\.google/.test(url) ? "Sign in - Google Accounts" : "Google"; return { ok: true }; }
    if (!browserOK()) throw new Error("The web browser isn't available here.");
    const flags = (process.env.NX_BROWSER_FLAGS || "").split(" ").filter(Boolean);
    const sc = readScale(); if (sc !== "1") flags.push("--force-device-scale-factor=" + sc); // the same display scale as Nebulux OS
    await clearStaleLock(WEBDIR); await useGoogle(WEBDIR);
    const p = spawn("chromium", ["--user-data-dir=" + WEBDIR, "--class=NebuluxWeb", "--no-first-run", "--no-default-browser-check", "--disable-session-crashed-bubble", "--password-store=basic", ...flags, ...(api.familyExt && api.familyExt() ? ["--load-extension=" + api.familyExt()] : []), b.app ? "--app=" + url : url], { detached: true, stdio: "ignore" });
    p.on("error", () => {}); p.unref(); if (!(web && web.exitCode == null)) { web = p; p.on("exit", () => { if (web === p) web = null; }); }
    // (a slow USB drive takes longer than the page waits for: it comes in front when it's there)
    await Promise.race([wins.comeFront(webRows, { wait: 300, name: "browser", first: () => appShownGen++ }), new Promise((ok) => setTimeout(ok, 4500))]); return { ok: true };
  };
  // the keyboard goes back to Nebulux OS when the browser steps aside (otherwise typing in Start went nowhere)
  // (only the visible window: Chromium also makes hidden windows with the same name, and focusing one of those last
  // left the keyboard nowhere)
  const shellFocus = async (still) => {
    let s2 = await shellIds(true); if (!s2.length) s2 = await shellIds(false); if (still && !(await still())) return; // (something came in front while this was looked up)
    // raised as well as focused, so an app window can never stay drawn over Start or the OS's own windows
    for (const id of s2) { await run("xdotool", ["windowactivate", "--sync", id], 4000); await run("xdotool", ["windowraise", id], 3000); await run("xdotool", ["windowfocus", id], 3000); }
  };
  api["POST /browser/show"] = async () => { const w = await webRows(); if (w.length) await wins.comeFront(webRows, { all: true, ms: 900, name: "browser", first: () => appShownGen++ }); return { shown: w.length }; };
  api["POST /browser/hide"] = async () => { if (!(web && web.exitCode == null)) return { hidden: 0 }; wins.chose(); const w = await webWins(); for (const id of w) await run("xdotool", ["windowminimize", id], 4000); await shellFocus(); return { hidden: w.length }; };
  api["POST /browser/toggle"] = async (b) => {
    const w = await webWins(); if (!w.length) return { running: false };
    const act = (await run("xdotool", ["getactivewindow"], 3000)).out.trim(), was = b && b.was ? String(b.was) : ""; // was: in front until the click on the taskbar
    if (w.includes(act) || w.includes(was)) { wins.chose(); for (const id of w) await run("xdotool", ["windowminimize", id], 4000); await shellFocus(); return { running: true, shown: false }; }
    await wins.comeFront(webRows, { all: true, ms: 900, name: "browser", first: () => appShownGen++ }); return { running: true, shown: true };
  };

  // ---------- real apps (from Flathub, the Linux app store) ----------
  // Installed for this person (flatpak --user), started with flatpak run, and found on screen by their window class.
  const okApp = (s) => typeof s === "string" && /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+){2,}$/.test(s) && s.length < 120;
  const okWm = (s) => typeof s === "string" && /^[A-Za-z0-9._-]([A-Za-z0-9 ._-]{0,58}[A-Za-z0-9._-])?$/.test(s);
  const FLATHUB = "https://dl.flathub.org/repo/flathub.flatpakrepo";
  let jobs = {}, fakeNative = new Set(), fakeRunning = new Set(), fakeWebApps = [];
  if (FAKE) api["GET /fake/webapps"] = async () => ({ opened: fakeWebApps });
  // (5.1: from the folder where Flatpak keeps them, without starting flatpak: that's slow while the USB is busy, and without an answer in
  // time it looked as if you had uninstalled every app)
  const nativeList = async () => { if (FAKE) return [...fakeNative]; const D = path.join(HOME, ".local", "share", "flatpak", "app"); let L; try { L = fs.readdirSync(D); } catch (e) { return []; } return L.filter((a) => okApp(a) && fs.existsSync(path.join(D, a, "current", "active"))).sort(); };
  api["GET /native"] = async () => ({ available: FAKE || fs.existsSync("/usr/bin/flatpak"), installed: await nativeList(), jobs });
  // branch: asks which one to take, for apps that Flathub has in more than one (Wine)
  const installApp = async (app, branch, after) => { const b = { app };
    if (jobs[b.app] && jobs[b.app].state === "installing") return jobs[b.app];
    jobs[b.app] = { state: "installing", started: Date.now(), msg: "Getting ready..." };
    if (FAKE) { setTimeout(() => { fakeNative.add(b.app); jobs[b.app] = { state: "done" }; }, 1500); return jobs[b.app]; }
    if (!fs.existsSync("/usr/bin/flatpak")) { jobs[b.app] = { state: "failed", msg: "App installs aren't available on this copy of Nebulux OS." }; return jobs[b.app]; }
    (async () => {
      if (cleaning) await cleaning; const add = await run("flatpak", ["remote-add", "--user", "--if-not-exists", "flathub", FLATHUB], 60000);
      if (!add.ok) { jobs[b.app] = { state: "failed", msg: "Flathub couldn't be reached. Check the internet connection." }; return; }
      jobs[b.app].msg = "Downloading. The first app also downloads shared parts, so it can take a few minutes.";
      const br = branch ? await branch() : ""; if (branch && !br) { jobs[b.app] = { state: "failed", msg: "Flathub couldn't be reached. Check the internet connection." }; return; }
      const p = spawn("flatpak", ["install", "--user", "-y", "--noninteractive", "flathub", b.app + (br ? "//" + br : "")], { stdio: ["ignore", "pipe", "pipe"] });
      let tail = "";
      const take = (d) => { tail = (tail + d).slice(-2000); const m = /(\d{1,3})%/.exec(String(d)); if (m && jobs[b.app]) jobs[b.app].pct = Math.min(100, +m[1]); };
      p.stdout.on("data", take); p.stderr.on("data", take);
      p.on("error", () => { jobs[b.app] = { state: "failed", msg: "The installer couldn't start." }; });
      p.on("close", async (code) => { if (code === 0 && after) { jobs[b.app].msg = "Almost done..."; delete jobs[b.app].pct; await after(); } jobs[b.app] = code === 0 ? { state: "done" } : { state: "failed", msg: /space|ENOSPC/i.test(tail) ? "There isn't enough space. On a USB that doesn't save changes, apps live in the computer's memory." : "The app couldn't be installed: " + (tail.trim().split("\n").pop() || "unknown error").slice(0, 160) }; });
    })();
    return jobs[b.app];
  };
  api["POST /native/install"] = async (b) => { if (!okApp(b.app)) throw new Error("That app name doesn't look right."); return b.app === "org.winehq.Wine" ? api["POST /wine/setup"]() : installApp(b.app); };
  // Shared parts that no app needs any more go too, in the background. Not while an app is being installed, and an app that comes next waits:
  // it could be about to use one of them.
  let cleaning = null; const tidy = () => { if (cleaning) return cleaning; if (Object.values(jobs).some((j) => j.state === "installing")) return Promise.resolve(); return (cleaning = run("flatpak", ["uninstall", "--user", "--unused", "-y", "--noninteractive"], 900000).catch(() => {}).then(() => { cleaning = null; })); };
  // (5.2: it says when an app couldn't be removed. Until then the answer was always "done", and the app only lost its icon)
  let fakeStuck = ""; if (FAKE) api["POST /fake/stuck"] = async (b) => { fakeStuck = b.app || ""; return { ok: true }; };
  api["POST /native/uninstall"] = async (b) => {
    if (!okApp(b.app)) throw new Error("That app name doesn't look right.");
    if (FAKE) { if (fakeStuck === b.app) throw new Error("The drive is full."); fakeNative.delete(b.app); fakeRunning.delete(b.app); return { ok: true }; }
    const r = await run("flatpak", ["uninstall", "--user", "-y", "--noninteractive", b.app], 600000);
    if ((await nativeList()).includes(b.app)) throw new Error(r.lost ? "That's taking too long. Try again in a while." : (String(r.err || r.out).trim().split("\n").pop() || "Try again in a moment.").slice(0, 160));
    tidy(); return { ok: true };
  };
  // the windows on screen with their class (one quick wmctrl call); a window id like 0x03a00004
  // a full browser window with its own profile can name itself with a space ("chromium (/home/.../google).NebuluxApp-google"),
  // so the class is read past the brackets, and the rest of the line is kept for a second look
  const { keyOf, parseWindow } = require("./winapps.js");
  // (no answer in time isn't "there are none": then it's the list from before, marked as lost)
  let lastWindows = []; const windows = async () => { if (FAKE) return []; const r = await run("wmctrl", ["-lx"], 4000); return r.lost ? Object.assign(lastWindows.slice(), { lost: true }) : (lastWindows = r.out.split("\n").map(parseWindow).filter(Boolean)); };
  // a class with dots in it ("org.remmina.Remmina.org.remmina.Remmina") is matched whole as well as by its parts
  const mineOf = (all, wm) => { const w = String(wm || "").toLowerCase(); if (!w) return []; if (w.startsWith("xw-")) return all.filter((x) => keyOf(x.cls) === w);
    if (w === "sober_services") return all.filter((x) => /(^|\.)sober(_services)?(\.|$)/.test(x.cls)); // Sober's own window, and the game it opens
    if (w === "google-chrome") { const first = all.filter((x) => x.cls === "n/a" && /google chrome/i.test(x.title)); if (first.length) return first.concat(all.filter((x) => /(^|\.)google-chrome(\.|$)/.test(x.cls))); } // its welcome questions have no name of their own
    const near = new RegExp("(^|[.\\s)])" + w.replace(/[^a-z0-9]/g, "\\$&") + "(\\s|$)");
    return all.filter((x) => x.cls.split(".").includes(w) || (w.includes(".") && (x.cls === w || x.cls.startsWith(w + ".") || x.cls.endsWith("." + w))) || (/^nebuluxapp-/.test(w) && near.test(x.cls + " " + x.rest))); };
  // windows that belong to no app the OS knows (a Windows program, a game Steam started, the video player): they get a
  // place on the taskbar too, so they can always be found again. The OS's own screen, its web windows and bars are left out.
  const othersOf = (all, apps) => { const known = new Set(), out = new Map(); for (const wm of Object.values(apps)) if (okWm(wm) && !String(wm).startsWith("xw-")) for (const x of mineOf(all, wm)) known.add(x.id);
    for (const x of all) { if (x.desk < 0 || known.has(x.id) || /nebulux(app|shell|web)/.test(x.cls + " " + x.rest) || (x.exe && /^(explorer|winedevice|services|plugplay|svchost|rpcss)\.exe$/.test(x.cls))) continue; if (!x.title && !x.exe) continue;
      const k = keyOf(x.cls), o = out.get(k) || { key: k, name: "", exe: !!x.exe, cls: x.cls, ids: [] }; o.ids.push(x.id); o.name = x.title || x.cls; out.set(k, o); }
    return [...out.values()].slice(0, 20); };
  const activeId = async () => { const r = await run("xdotool", ["getactivewindow"], 3000); return r.lost ? null : +r.out.trim() || 0; }; // (null: no answer in time)
  // the class of the window in front, straight from the window (a second way to know which app it is). Debian's xdotool has no
  // command for this: until 5.1 the answer was always empty, so Alt + F4 over an app closed something else.
  const clsOf = async (id) => { if (!id) return ""; const m = /WM_CLASS[^=]*=(.*)/.exec((await run("xprop", ["-id", String(id), "WM_CLASS"], 3000)).out || ""), L = m ? [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]) : []; return L[1] || L[0] || ""; };
  const activeCls = async (act) => (await clsOf(act)).toLowerCase();
  api["POST /native/open"] = async (b) => {
    if (!okApp(b.app) || (b.wm && !okWm(b.wm))) throw new Error("That app name doesn't look right.");
    if (FAKE) { fakeRunning.add(b.wm || b.app); return { ok: true }; } // the made-up computer keeps window classes, like the real one
    const w = mineOf(await windows(), b.wm);
    if (w.length) { await wins.comeFront(async () => mineOf(await windows(), b.wm), { all: true, name: b.app, first: () => appShownGen++ }); return { ok: true, shown: true }; }
    const p = spawn("flatpak", ["run", ...Object.entries(scale.env(b.app)).map(([k, v]) => "--env=" + k + "=" + v), b.app], { detached: true, stdio: "ignore" }); p.on("error", () => {}); p.unref();
    return { ok: true, started: true };
  };
  // 5.0.2: an AppImage (a whole Linux app in one file) opens like a program: it's made runnable and started. Without
  // FUSE on the computer it unpacks itself each time (APPIMAGE_EXTRACT_AND_RUN), so it still works, a little slower.
  let fakeAppImages = [];
  api["POST /appimage/open"] = async (b) => {
    const p = safe(b.path); if (!/\.appimage$/i.test(p)) throw new Error("That isn't an AppImage."); if (!fs.statSync(p).isFile()) throw new Error("That's a folder.");
    if (FAKE) { fakeAppImages.push(path.basename(p)); return { ok: true, started: true }; }
    try { fs.chmodSync(p, fs.statSync(p).mode | 0o755); } catch (e) { /* a USB drive that can't mark files as programs: tried below */ }
    const fuse = ["/usr/lib/x86_64-linux-gnu/libfuse.so.2", "/lib/x86_64-linux-gnu/libfuse.so.2", "/usr/lib/libfuse.so.2"].some((f) => fs.existsSync(f));
    const env = Object.assign({}, process.env, scale.env("")); if (!fuse) env.APPIMAGE_EXTRACT_AND_RUN = "1";
    // its messages go to a file, not a pipe: an app that keeps writing after Nebulux OS stops listening must not be cut off
    const log = path.join(os.tmpdir(), "nx-appimage-" + process.pid + "-" + Date.now() + ".log"); let fd;
    try { fd = fs.openSync(log, "w"); } catch (e) { fd = "ignore"; }
    return await new Promise((ok, no) => {
      let done = false, c; try { c = spawn(p, [], { cwd: path.dirname(p), detached: true, stdio: ["ignore", "ignore", fd], env }); } finally { if (typeof fd === "number") fs.closeSync(fd); }
      const tail = () => { let s = ""; try { const b2 = fs.readFileSync(log); s = b2.slice(-3000).toString(); } catch (e) { /* none */ } fs.rm(log, { force: true }, () => {}); return s; };
      const fin = (f) => { if (done) return; done = true; f(); };
      c.on("error", (e) => fin(() => { tail(); no(new Error(e.code === "EACCES" ? "It can't be opened from this drive. Copy it to Downloads first, then open it there." : "It couldn't start.")); }));
      c.on("exit", (code, sig) => fin(() => { const err = tail(); if (!code && !sig) return ok({ ok: true }); const lib = /error while loading shared libraries: ([^:\s]+)/.exec(err);
        no(new Error(lib ? "It needs " + lib[1] + ", which Nebulux OS doesn't have. Look for it in the Nebulux Store instead." : "It closed right away, so it may not work on Nebulux OS. Look for it in the Nebulux Store instead.")); }));
      // still running after a few seconds: it started
      setTimeout(() => fin(() => { c.unref(); fs.rm(log, { force: true }, () => {}); ok({ ok: true, started: true }); }), 4000);
    });
  };
  if (FAKE) api["GET /fake/appimages"] = async () => { const l = fakeAppImages; fakeAppImages = []; return { opened: l }; };
  const links = require("./links.js")({ api, run, FAKE, HOME, safe, openWeb: (url) => api["POST /browser/open"]({ url }), front: () => shellFocus() });
  require("./devices.js")({ api, run, FAKE });
  require("./term.js")({ api, FAKE, event: event || (() => {}) });
  require("./mail.js")({ api, FAKE, HOME, safe, event: event || (() => {}) });
  require("./security.js")({ api, FAKE, HOME, ROOTS, safe, event: event || (() => {}) });
  require("./scan.js")({ api, FAKE, HOME, event: event || (() => {}) });
  require("./family.js")({ api, FAKE });
  require("./vpn.js")({ api, FAKE });
  require("./events.js")({ api, FAKE, HOME });
  require("./power.js")({ api, run, FAKE });
  require("./voicetype.js")({ api, run, FAKE, event: event || (() => {}) });
  require("./gestures.js")({ api, FAKE, event: event || (() => {}) });
  require("./mousekeys.js")({ api, run, FAKE });
  require("./netconn.js")({ api, run, FAKE, HOME });
  require("./mic.js")({ api, run, FAKE });
  require("./timesync.js")({ api, run, FAKE });
  require("./notify.js")({ api, FAKE, event: event || (() => {}) });
  require("./media.js")({ api, FAKE, event: event || (() => {}) });
  require("./appuse.js")({ api, FAKE });
  require("./kblang.js")({ api, run, FAKE, event: event || (() => {}) });
  require("./rdp.js")({ api, FAKE, HOME, event: event || (() => {}) });
  require("./tasks.js")({ api, run, FAKE });
  require("./printers.js")({ api, run, FAKE, HOME });
  const wins = require("./wins.js")({ api, run, FAKE, event: event || (() => {}), windows, mineOf, shellIds, secondIds, shellFocus: (still) => shellFocus(still), activeId, loosen, screens });
  quick = wins.quick; wins.quiet(() => [+popId, +oskId, wins.page("pop"), wins.page("osk")]);
  require("./winapps.js")({ api, run, FAKE, HOME, safe, installApp, nativeList, windows, comeFront: (...a) => wins.comeFront(...a), jobs: () => jobs, tidy: () => tidy(), rootOf: (p) => ROOTS().find((r) => inside(p, r)) || null, roots: ROOTS, dpi: scale.dpi });
  // which real apps have windows open (for the taskbar), and showing or hiding them from the taskbar
  api["POST /native/running"] = async (b) => {
    if (FAKE) return { running: Object.entries(b.apps || {}).filter(([, wm]) => fakeRunning.has(wm)).map(([app]) => app), active: [], others: fakeOthers, open: links.take() };
    const all = await windows(), act = await activeId(), running = [], active = [];
    for (const [app, wm] of Object.entries(b.apps || {}).slice(0, 60)) { if (!okWm(wm)) continue; const mine = mineOf(all, wm); if (mine.length) { running.push(app); if (mine.some((x) => parseInt(x.id, 16) === act)) active.push(app); } }
    if (!active.length && act) { const c = await activeCls(act); for (const [app, wm] of Object.entries(b.apps || {}).slice(0, 60)) if (okWm(wm) && c && c === String(wm).toLowerCase()) { active.push(app); if (!running.includes(app)) running.push(app); } }
    const others = othersOf(all, b.apps || {}).map((o) => ({ key: o.key, name: o.name.slice(0, 80), exe: o.exe, cls: o.cls, active: o.ids.some((id) => parseInt(id, 16) === act) }));
    return { running, active, others, open: links.take() };
  };
  let fakeOthers = []; if (FAKE) api["POST /fake/others"] = async (b) => { fakeOthers = b.others || []; return { ok: true }; };
  api["POST /native/toggle"] = async (b) => {
    if (FAKE) return { ok: true };
    if (!okWm(b.wm)) throw new Error("That app name doesn't look right.");
    const w = mineOf(await windows(), b.wm); if (!w.length) return { running: false };
    const act = await activeId();
    if (w.some((x) => parseInt(x.id, 16) === act || (b.was && parseInt(x.id, 16) === +b.was))) { wins.chose(); for (const x of w) await run("xdotool", ["windowminimize", String(parseInt(x.id, 16))], 4000); await shellFocus(); return { running: true, shown: false }; }
    await wins.comeFront(async () => mineOf(await windows(), b.wm), { all: true, ms: 900, name: b.wm, first: () => appShownGen++ }); return { running: true, shown: true };
  };
  // closing a real app or web app from the taskbar: its windows are asked to close (wmctrl -c), like pressing its X
  api["POST /native/close"] = async (b) => {
    if (!okWm(b.wm)) throw new Error("That app name doesn't look right.");
    if (FAKE) { fakeRunning.delete(b.wm); fakeOthers = fakeOthers.filter((o) => o.key !== b.wm); return { ok: true }; }
    const gen = appShownGen; for (const x of mineOf(await windows(), b.wm)) await run("wmctrl", ["-i", "-c", x.id], 4000);
    // another app opened while this one was closing: leave that app in front (raising the OS screen hid it)
    if (gen === appShownGen) await shellFocus(); return { ok: true };
  };
  // End task (5.0.1): an app that froze doesn't answer Close, so its windows are cut off from the screen (xkill), which
  // ends the program that owns them, like Windows' End task. Only that app's own windows are touched.
  let fakeEnded = [];
  api["POST /native/end"] = async (b) => {
    if (!okWm(b.wm)) throw new Error("That app name doesn't look right.");
    if (FAKE) { fakeEnded.push(b.wm); fakeRunning.delete(b.wm); fakeOthers = fakeOthers.filter((o) => o.key !== b.wm); return { ok: true, ended: 1 }; }
    const wins = mineOf(await windows(), b.wm); if (!wins.length) throw new Error("That app isn't open any more.");
    let n = 0; for (const x of wins) { const r = await run("xkill", ["-id", x.id], 4000); if (r.ok) n++; }
    if (!n) throw new Error("That app couldn't be ended.");
    const gen = appShownGen; await new Promise((ok) => setTimeout(ok, 300)); if (gen === appShownGen) await shellFocus();
    return { ok: true, ended: n };
  };
  if (FAKE) api["GET /fake/ended"] = async () => { const l = fakeEnded; fakeEnded = []; return { ended: l }; };
  api["POST /webapp/reload"] = async (b) => {
    if (!okWm(b.wm) || !/^nebuluxapp-/.test(String(b.wm))) throw new Error("That app name doesn't look right.");
    if (FAKE) { fakeReloads.push(b.wm); return { ok: true }; }
    const w = mineOf(await windows(), b.wm); if (!w.length) return { ok: false };
    const id = String(parseInt(w[w.length - 1].id, 16));
    await run("xdotool", ["windowactivate", "--sync", id], 4000); await run("xdotool", ["key", "--window", id, "--clearmodifiers", "F5"], 3000);
    return { ok: true };
  };
  const fakeReloads = []; api["GET /webapp/reloads"] = async () => ({ reloads: FAKE ? fakeReloads : [] });
  api["POST /native/hide"] = async (b) => {
    if (FAKE) return { ok: true };
    wins.chose(); const all = await windows(), act = await activeId();
    // the app in front steps aside: every one of its windows (a full browser window can have more than one)
    let hid = 0; for (const wm of Object.values(b.apps || {}).slice(0, 60)) { if (!okWm(wm)) continue; const mine = mineOf(all, wm); if (b.all || mine.some((x) => parseInt(x.id, 16) === act)) for (const x of mine) { await run("xdotool", ["windowminimize", String(parseInt(x.id, 16))], 4000); hid++; } }
    // nothing matched, but the window in front is one of the OS's app windows: tuck that one away
    if (!hid && act) { const c = await activeCls(act); if (/^nebuluxapp-/.test(c)) { /* any Nebulux app window (web apps and Google) in front, with its other windows */ await run("xdotool", ["windowminimize", String(act)], 4000); for (const x of mineOf(all, c)) if (parseInt(x.id, 16) !== act) await run("xdotool", ["windowminimize", String(parseInt(x.id, 16))], 4000); hid++; } }
    if (hid) await shellFocus(); // the keyboard comes back to Nebulux OS (typing in Start went to the app before)
    return { ok: true };
  };

  // ---------- the clipboard (for clipboard history): text copied in any app on the screen ----------
  let fakeClip = "", clipWas = null;
  api["GET /clip"] = async () => {
    if (FAKE) return { text: fakeClip };
    // (5.1: the display says when something new is on it, so it isn't read again and again. Twice a minute it is, to be sure)
    const n = wins.clip(); if (n !== null && clipWas && clipWas.n === n && mono() - clipWas.at < 30000) return { text: clipWas.text };
    const r = await run("xclip", ["-o", "-selection", "clipboard", "-t", "UTF8_STRING"], 2500);
    // (a copied picture is handed out as if it were text too: that's not something for the history)
    const text = r.ok && !r.out.includes("\u0000") && !/^.{0,2}(PNG\r?\n|JFIF)/.test(r.out) ? r.out.slice(0, 20000) : ""; clipWas = r.lost ? null : { n, at: mono(), text }; return { text };
  };
  // a picture on the clipboard (a screenshot, like Windows), so Ctrl + V pastes it in any app
  let fakeClipImg = "";
  api["POST /clip/image"] = async (b) => {
    const p = safe(b.path); if (!/\.png$/i.test(p)) throw new Error("Only PNG pictures go on the clipboard.");
    if (FAKE) { fakeClipImg = p; return { ok: true }; }
    spawn("xclip", ["-selection", "clipboard", "-t", "image/png", "-i", p], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
    return { ok: true };
  };
  api["GET /fake/clip-image"] = async () => { if (!FAKE) throw new Error("Not found"); return { path: fakeClipImg }; };
  api["POST /clip"] = async (b) => {
    const text = String((b && b.text) || "").slice(0, 20000);
    if (FAKE) { fakeClip = text; return { ok: true }; }
    await new Promise((done) => {
      const p = spawn("xclip", ["-i", "-selection", "clipboard"], { stdio: ["pipe", "ignore", "ignore"] });
      p.on("error", () => done()); p.stdin.on("error", () => {}); p.stdin.end(text);
      setTimeout(done, 400); // xclip keeps running to hold the text; don't wait for it
    });
    return { ok: true };
  };
  if (FAKE) api["POST /fake/clip"] = async (b) => { fakeClip = String((b && b.text) || ""); return { ok: true }; };

  // ---------- virtual desktops: the window manager follows Nebulux OS (real apps stay on their desktop) ----------
  let fakeDesks = { count: 1, cur: 0 };
  api["POST /desks"] = async (b) => {
    const count = Math.max(1, Math.min(8, Math.round(+(b && b.count) || 1))), cur = Math.max(0, Math.min(count - 1, Math.round(+(b && b.cur) || 0)));
    if (FAKE) { fakeDesks = { count, cur }; return { ok: true }; }
    await run("wmctrl", ["-n", String(count)], 3000);
    await run("wmctrl", ["-s", String(cur)], 3000);
    return { ok: true };
  };
  if (FAKE) api["GET /fake/desks"] = async () => fakeDesks;

  // ---------- storage: how full the USB is, and what uses it ----------
  api["GET /storage"] = async () => {
    if (FAKE) return { persistent: true, total: 28.6e9, used: 9.1e9, free: 19.5e9, folders: [["Documents", 2.4e8], ["Downloads", 1.9e9], ["Pictures", 4.1e8], ["Music", 0], ["Videos", 1.2e9], ["Desktop", 2e6]], apps: 3.3e9, trash: 5.2e7, cache: fakeCache };
    const persist = fs.existsSync("/run/live/persistence") && fs.readdirSync("/run/live/persistence").length > 0;
    // where your changes are kept: the USB's persistent space, or memory when it doesn't save changes
    const df = diskFree(HOME) || { total: 0, used: 0, free: 0 }, slow = [];
    // (5.1: a big folder on a slow USB takes a while to count the first time. It gets longer, and what couldn't be counted is named: it
    // looked empty before)
    const du = async (name, ...ps) => { if (!ps.length) return 0; const r = await run("du", ["-scb", "--", ...ps], 30000); if (r.lost) { slow.push(name); return 0; } return +((r.out.trim().split("\n").pop() || "").split(/\s/)[0]) || 0; };
    const folders = []; for (const f of FOLDERS) folders.push([f, await du(f, path.join(HOME, f))]);
    const cache = await du("Temporary files", ...(await cacheDirs())), apps = await du("Apps from the Nebulux Store", path.join(HOME, ".local", "share", "flatpak")), trash = await du("Recycle Bin", TRASH);
    return { persistent: persist, total: df.total, used: df.used, free: df.free, folders, apps, trash, cache, slow };
  };
  // 5.0.2, like Windows' Cleanup recommendations: the biggest files in your folders, and downloads nobody has changed
  // for 30 days. Hidden (dot) folders are left out; it stops after 100,000 items or 12 seconds and says so.
  // 5.0.4: duplicate files. Files the same size are compared by their first 64 KB, then all of them, so only real copies show.
  // The same file under two names (a hard link) isn't a copy. It stops hashing after 10 seconds or 4 GB.
  const hashOf = (p, max) => new Promise((ok) => { const h = require("crypto").createHash("sha1"), s = fs.createReadStream(p, max ? { start: 0, end: max - 1 } : {}); s.on("data", (b) => h.update(b)); s.on("end", () => ok(h.digest("hex"))); s.on("error", () => ok(null)); });
  async function dupGroups(bySize) {
    const t0 = mono(), out = []; let bytes = 0, partial = false;
    const sizes = [...bySize.keys()].filter((k) => bySize.get(k).length > 1).sort((a, b) => b - a);
    for (const size of sizes) {
      if (mono() - t0 > 10000 || bytes > 4e9) { partial = true; break; }
      const seenIno = new Set(), L = bySize.get(size).filter((e) => !seenIno.has(e.ino) && seenIno.add(e.ino)); if (L.length < 2) continue;
      const head = new Map(); for (const e of L) { const h = await hashOf(e.path, 65536); bytes += Math.min(size, 65536); if (!h) continue; (head.get(h) || head.set(h, []).get(h)).push(e); }
      for (const g of head.values()) {
        if (g.length < 2) continue; let groups = new Map([["", g]]);
        if (size > 65536) { groups = new Map(); for (const e of g) { const h = await hashOf(e.path); bytes += size; if (!h) continue; (groups.get(h) || groups.set(h, []).get(h)).push(e); } }
        for (const c of groups.values()) if (c.length > 1) out.push({ size, files: c.sort((a, b) => b.mtime - a.mtime).map(({ ino, ...f }) => f) });
      }
    }
    out.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1));
    return { groups: out.slice(0, 15), more: Math.max(0, out.length - 15), partial };
  }
  api["GET /storage/suggest"] = async () => {
    const BIG = FAKE ? 1e6 : 5e7, OLD = Date.now() - 30 * 864e5, big = [], old = [], t0 = mono(), bySize = new Map(), DUPMIN = FAKE ? 1 : 65536; let seen = 0, partial = false;
    for (const top of FOLDERS) {
      const stack = [path.join(HOME, top)];
      while (stack.length) {
        if (seen > 100000 || mono() - t0 > 12000) { partial = true; break; }
        const dir = stack.pop(); let ents; try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (e) { continue; }
        for (const d of ents) {
          seen++; if (d.name.startsWith(".")) continue; const p = path.join(dir, d.name);
          if (d.isDirectory()) { stack.push(p); continue; } if (!d.isFile()) continue;
          let s; try { s = await fs.promises.stat(p); } catch (e) { continue; }
          const it = { path: p, name: d.name, folder: path.relative(HOME, dir) || top, size: s.size, mtime: s.mtimeMs };
          if (s.size >= DUPMIN) { const k = s.size, L = bySize.get(k); const e = { ...it, ino: s.dev + ":" + s.ino }; if (L) L.push(e); else bySize.set(k, [e]); }
          if (s.size >= BIG) big.push(it); else if (top === "Downloads" && s.mtimeMs < OLD && !PARTIAL.test(d.name)) old.push(it);
        }
      }
    }
    big.sort((a, b) => b.size - a.size); old.sort((a, b) => b.size - a.size);
    return { big: big.slice(0, 20), old: old.slice(0, 30), bigOver: BIG, partial, dups: await dupGroups(bySize) };
  };
  // Clean up: the caches websites and apps keep (they fill up the USB over time and come back by themselves), and app
  // parts no app uses any more. Your files, sign-ins and settings stay. Apps that are open keep their cache.
  let fakeCache = 3.2e8;
  const cacheDirs = async () => {
    const out = [path.join(HOME, ".cache")], open = FAKE ? [] : (await windows()).map((w) => w.cls.toLowerCase());
    const prof = (dir) => ["Cache", "Code Cache", "GPUCache", path.join("Service Worker", "CacheStorage")].map((s) => path.join(dir, "Default", s));
    out.push(...prof(WEBDIR));
    for (const base of [APPDIR, CHROMEDIR]) { let ids = []; try { ids = fs.readdirSync(base); } catch (e) { /* none yet */ } for (const id of ids) if (!open.some((c) => c.includes("nebuluxapp-" + id.toLowerCase()))) out.push(...prof(path.join(base, id))); }
    return out.filter((d) => { try { return fs.statSync(d).isDirectory(); } catch (e) { return false; } });
  };
  api["POST /storage/clean"] = async () => {
    if (FAKE) { const freed = fakeCache; fakeCache = 0; return { ok: true, freed }; }
    const dfFree = () => (diskFree(HOME) || { free: 0 }).free, before = dfFree();
    for (const d of await cacheDirs()) await fsp.rm(d, { recursive: true, force: true }).catch(() => {}); // (in use: skip it. 5.1: without blocking, a cache has thousands of files)
    await run("flatpak", ["uninstall", "--user", "--unused", "-y", "--noninteractive"], 120000);
    return { ok: true, freed: Math.max(0, dfFree() - before) };
  };

  // ---------- display scale: how big everything is (100% to 200%); the screen starts again to change it ----------
  // (scale.js; "right" is the size that suits this screen)
  let fakeRight = "1"; function readScale() { return scale.read(); }
  api["GET /scale"] = async () => ({ scale: readScale(), right: FAKE ? fakeRight : (await scale.now()).right });
  api["POST /scale"] = async (b) => {
    const v = await scale.set(b.scale); if (FAKE) return { ok: true, scale: v, restart: false };
    await applyWm(true); setTimeout(() => run("pkill", ["-f", "class=NebuluxShell"]), 400); // title bars first; then the session starts the screen again, at the new size
    return { ok: true, scale: v, restart: true };
  };
  if (FAKE) api["POST /fake/scale"] = async (b) => { fakeRight = String(b.right); return { ok: true }; };

  // ---------- the network troubleshooter ----------
  // Checks, in order: is there a Wi-Fi chip, does it have a driver, did its firmware load, is it switched off, does
  // NetworkManager see it, is it connected, does the internet answer. Each check says what's wrong in plain words.
  // The report (everything it read) can be saved to Documents, to send to someone who can help.
  let lastNet = null;
  async function netRaw() {
    const t = (c, a, ms) => run(c, a, ms || 8000).then((r) => (r.out + (r.ok ? "" : r.err)).trim());
    const raw = {
      kernel: os.release(),
      pci: await t("lspci", ["-nnk"]),
      usb: await t("lsusb", []),
      rfkill: await t("rfkill", ["list"]),
      general: await t("nmcli", ["-t", "-f", "STATE,CONNECTIVITY,WIFI-HW,WIFI,NETWORKING", "general"]),
      devices: await t("nmcli", ["-t", "-f", "DEVICE,TYPE,STATE,CONNECTION", "device"]),
      kernelLog: (await t("journalctl", ["-k", "-b", "--no-pager", "-o", "cat", "-n", "3000"], 10000)).split("\n").filter((l) => /firmware|rtw8|rtw89|iwlwifi|mt79|mt76|ath1[01]k|brcm|wlan|wlp|80211|bluetooth|btusb|btrtl/i.test(l)).slice(-60).join("\n"),
    };
    raw.modules = await t("sh", ["-c", "lsmod | grep -Ei 'rtw|iwl|mt7|ath|brcm|wl|cfg80211|bt' | head -40"]);
    return raw;
  }
  async function online() {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 7000);
    try { const r = await fetch("https://www.google.com/generate_204", { signal: ctl.signal }); return r.status === 204 || r.ok; } catch (e) { return false; } finally { clearTimeout(tm); }
  }
  function netChecks(raw, isOnline) {
    const out = [], add = (id, ok, title, detail) => out.push({ id, ok, title, detail });
    // the Wi-Fi chip, from lspci -nnk: its block shows "Kernel driver in use" when a driver took it
    const blocks = raw.pci.split(/\n(?=\S)/), wb = blocks.find((b) => /network controller|wireless|802\.11|wi-?fi/i.test(b.split("\n")[0]) && !/ethernet/i.test(b.split("\n")[0]));
    const usbWifi = raw.usb.split("\n").find((l) => /wireless|802\.11|wlan|wi-?fi/i.test(l));
    const chipName = wb ? wb.split("\n")[0].replace(/^[0-9a-f:.]+\s+/i, "").replace(/^[^:]*:\s*/, "").replace(/\s*\(rev [^)]*\)/, "").trim() : usbWifi ? usbWifi.replace(/^Bus \d+ Device \d+: ID [0-9a-f:]+\s+/i, "") : "";
    const tidy = (n) => n.replace(/\s*\[[0-9a-f]{4}:[0-9a-f]{4}\]/gi, "").replace(/\s*(Semiconductor|Technology)?\s*(Co\.,?\s*Ltd\.?|Corporation|Corp\.|Inc\.)/gi, "").replace(/\s+/g, " ").trim();
    const driver = wb ? ((wb.match(/Kernel driver in use:\s*(\S+)/) || [])[1] || "") : "";
    const devs = raw.devices.split("\n").map((l) => nm(l)).filter((d) => d[0]);
    const wifiDev = devs.find((d) => d[1] === "wifi"), eth = devs.find((d) => d[1] === "ethernet" && /^connected/.test(d[2] || ""));
    add("chip", !!chipName, chipName ? "Wi-Fi chip: " + tidy(chipName) : "No Wi-Fi chip found", chipName ? "" : "Nebulux OS can't see a Wi-Fi chip. Virtual computers (like QEMU) have none; on a real computer, a USB Wi-Fi adapter or a network cable works.");
    if (chipName && wb) add("driver", !!driver, driver ? "Driver: " + driver + " (Linux " + raw.kernel + ")" : "No driver for this chip", driver ? "" : "Linux " + raw.kernel + " has no driver for this chip. A newer Nebulux OS may add one; meanwhile a network cable or a USB Wi-Fi adapter works.");
    const fwFail = raw.kernelLog.split("\n").filter((l) => /firmware.*(fail|error|not found|missing)|failed to (load|request) firmware|direct firmware load .* failed/i.test(l));
    if (driver) add("firmware", !fwFail.length, fwFail.length ? "The chip's firmware didn't load" : "Firmware loaded", fwFail.length ? fwFail[0].slice(0, 200) : "");
    const hard = /Hard blocked:\s*yes/i.test(raw.rfkill.split(/\n(?=\d+:)/).filter((b) => /wireless lan|wlan/i.test(b)).join("\n"));
    const soft = /Soft blocked:\s*yes/i.test(raw.rfkill.split(/\n(?=\d+:)/).filter((b) => /wireless lan|wlan/i.test(b)).join("\n"));
    if (chipName) add("switch", !hard && !soft, hard ? "Wi-Fi is switched off on the computer" : soft ? "Wi-Fi is turned off" : "Wi-Fi is switched on", hard ? "Press the computer's Wi-Fi or airplane key (often F7 or Fn plus a key with an antenna), or slide its Wi-Fi switch." : soft ? "Press Try to fix, or turn Wi-Fi on in quick settings." : "");
    if (chipName) add("device", !!wifiDev, wifiDev ? "Wi-Fi is ready (" + wifiDev[0] + ")" : "Wi-Fi isn't ready", wifiDev ? "" : "The chip is there but no Wi-Fi device came up.");
    if (wifiDev) add("connected", /^connected/.test(wifiDev[2] || "") || !!eth, /^connected/.test(wifiDev[2] || "") ? "Connected to " + (wifiDev[3] || "Wi-Fi") : eth ? "Using a network cable" : "Not connected to a network", /^connected/.test(wifiDev[2] || "") || eth ? "" : "Open the Wi-Fi list and pick your network.");
    add("internet", isOnline, isOnline ? "The internet answers" : "The internet doesn't answer", isOnline ? "" : "Connected but no internet: the network may need a sign-in page, or the router may be offline.");
    const bad = out.find((c) => !c.ok);
    return { checks: out, ok: !bad, summary: bad ? bad.title : "Everything works", chip: tidy(chipName), driver };
  }
  const nm = (l) => { const o = []; let c = ""; for (let i = 0; i < l.length; i++) { if (l[i] === "\\" && i + 1 < l.length) c += l[++i]; else if (l[i] === ":") { o.push(c); c = ""; } else c += l[i]; } o.push(c); return o; };
  // Try to fix: everything that has helped on real laptops, from the gentlest step up. The fixes that need the
  // system's permission go through /usr/local/sbin/nebulux-netfix, which the person at the computer may run without a
  // password (and nothing else as root).
  const fix = (args, ms) => run("sudo", ["-n", "/usr/local/sbin/nebulux-netfix", ...args], ms || 20000);
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  // The Lenovo IdeaPad switch that says "off" while the Wi-Fi chip itself isn't blocked: that's the known bug (these
  // laptops have no Wi-Fi switch), so it's fixed by itself at start-up, and by Try to fix.
  async function ideapadFix() {
    const rk = (await run("rfkill", ["list"], 5000)).out.split(/\n(?=\d+:)/);
    const idea = rk.some((x) => /ideapad/i.test(x) && /wireless lan|wlan/i.test(x) && /Hard blocked:\s*yes/i.test(x));
    const phy = rk.some((x) => /^\d+:\s*phy\d/i.test(x) && /Hard blocked:\s*yes/i.test(x));
    if (!idea || phy) return false;
    await fix(["ideapad"]);
    await run("rfkill", ["unblock", "wifi"]); await run("nmcli", ["radio", "wifi", "on"]);
    return true;
  }
  if (!FAKE) setTimeout(() => ideapadFix().catch(() => {}), 4000);
  async function netFix() {
    const done = [];
    await run("rfkill", ["unblock", "all"]); await fix(["unblock"]); done.push("unblocked");
    // Some Lenovo IdeaPads have no Wi-Fi switch, but Lenovo's laptop driver says it's off, which blocks Wi-Fi for good.
    // When a "Wireless LAN" switch from that driver is still hard-blocked, the driver is removed (and kept off).
    if (await ideapadFix()) done.push("ideapad");
    await run("nmcli", ["networking", "on"]); await run("nmcli", ["radio", "wifi", "on"]);
    await pause(2500);
    // the chip has a driver but no Wi-Fi came up, or it's stuck: start the driver again
    const dev = (await run("nmcli", ["-t", "-f", "TYPE,STATE", "device"], 5000)).out;
    const pci = (await run("lspci", ["-nnk"], 5000)).out.split(/\n(?=\S)/).find((x) => /network controller|wireless|802\.11/i.test(x.split("\n")[0]) && !/ethernet/i.test(x.split("\n")[0]));
    const drv = pci ? ((pci.match(/Kernel driver in use:\s*([\w-]+)/) || pci.match(/Kernel modules:\s*([\w-]+)/) || [])[1] || "") : "";
    if (drv && !/^wifi:connected/m.test(dev)) {
      await fix(["reload", drv], 30000); done.push("driver " + drv);
      await pause(3500);
    }
    if (!/^wifi:connected/m.test((await run("nmcli", ["-t", "-f", "TYPE,STATE", "device"], 5000)).out)) {
      await fix(["restart-nm"], 30000); done.push("networkmanager"); await pause(4000);
      await run("nmcli", ["radio", "wifi", "on"]);
    }
    return done;
  }
  api["POST /net/diagnose"] = async (b) => {
    if (FAKE) {
      const raw = { kernel: "6.12.9+bpo-amd64", pci: "02:00.0 Network controller [0280]: Realtek Semiconductor Co., Ltd. RTL8852BE PCIe 802.11ax Wireless Network Controller [10ec:b852]\n\tKernel driver in use: rtw89_8852be\n\tKernel modules: rtw89_8852be", usb: "", rfkill: "0: phy0: Wireless LAN\n\tSoft blocked: no\n\tHard blocked: no", general: "connected:full:enabled:enabled:enabled", devices: "wlp2s0:wifi:connected:Home Wi-Fi", kernelLog: "rtw89_8852be 0000:02:00.0: loaded firmware rtw89/rtw8852b_fw-1.bin", modules: "rtw89_8852be" };
      if (b && b.fix) { /* nothing to fix in the made-up computer */ }
      lastNet = { raw, at: new Date().toISOString() }; return Object.assign(netChecks(raw, true), { fixed: !!(b && b.fix) });
    }
    if (b && b.fix) await netFix();
    const raw = await netRaw(), isOnline = await online();
    lastNet = { raw, at: new Date().toISOString() };
    return Object.assign(netChecks(raw, isOnline), { fixed: !!(b && b.fix) });
  };
  api["POST /net/report"] = async () => {
    if (!lastNet) throw new Error("Run the troubleshooter first.");
    const r = lastNet.raw, file = path.join(HOME, "Documents", "Nebulux network report " + lastNet.at.slice(0, 19).replace(/[T:]/g, "-") + ".txt");
    const text = ["Nebulux OS network report", "Made " + lastNet.at, "Linux " + r.kernel, "",
      "== Chips (lspci -nnk) ==", r.pci, "", "== USB (lsusb) ==", r.usb, "", "== Switches (rfkill) ==", r.rfkill, "", "== NetworkManager ==", r.general, r.devices, "",
      "== Drivers loaded ==", r.modules, "", "== Kernel messages about Wi-Fi and Bluetooth ==", r.kernelLog, ""].join("\n");
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text);
    return { ok: true, path: "/Documents/" + path.basename(file) };
  };

  // ---------- updates: Nebulux OS updates itself ----------
  // An update is a small bundle of the Nebulux OS part of the system (its screens, apps, helper and browser add-on).
  // It's downloaded over https, checked against its sha256 fingerprint from the update feed, unpacked next to the
  // running copy, and switched to; the session starts on it, and goes back to the built-in copy if it doesn't start.
  const UPD = path.join(HOME, ".local", "share", "nebulux-update");
  const readTxt = (p) => { try { return fs.readFileSync(p, "utf8").trim(); } catch (e) { return ""; } };
  const curVersion = () => readTxt(path.join(UPD, "current", "VERSION")) || readTxt("/opt/nebulux/VERSION") || "0";
  const feedURL = () => readTxt("/opt/nebulux/update-url");
  const ver = (v) => String(v || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const newer = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  // a USB written with isoFrom or newer already has everything, so only older ones are told to write it again
  const needsUsb = (f, usb) => (/^\d+(\.\d+)+$/.test(f.isoFrom || "") && usb ? newer(f.isoFrom, usb) : !!f.needsIso);
  let fakeUpd = { current: "3.1", latest: "3.2", installed: false }, updJob = null;
  async function readFeed() {
    const url = feedURL(); if (!/^https:\/\/\S+$/.test(url)) return null;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try { const r = await fetch(url, { signal: ctl.signal, redirect: "follow" }); if (r.status === 404) return { error: "No update has been published for this computer yet." }; if (!r.ok) return { error: "The update service answered " + r.status + "." }; const j = await r.json(); return j && typeof j.version === "string" ? j : { error: "The update service sent something unexpected." }; }
    catch (e) { return { error: "The update service couldn't be reached." }; } finally { clearTimeout(t); }
  }
  api["GET /update"] = async () => {
    if (FAKE) return { configured: true, current: fakeUpd.current, latest: fakeUpd.latest, available: newer(fakeUpd.latest, fakeUpd.current), notes: ["A made-up update for tests"], job: updJob };
    const current = curVersion(), f = await readFeed();
    if (!f) return { configured: false, current };
    if (f.error) return { configured: true, current, error: f.error, job: updJob };
    return { configured: true, current, latest: f.version, available: newer(f.version, current), notes: Array.isArray(f.notes) ? f.notes.slice(0, 30).map(String) : [], size: +f.size || 0, needsIso: needsUsb(f, readTxt("/opt/nebulux/VERSION")), job: updJob };
  };
  if (FAKE) api["POST /fake/update-reset"] = async () => { fakeCache = 3.2e8; fakeUpd = { current: "3.1", latest: "3.2" }; fakeBack = { list: ["3.0"], from: null }; updJob = null; jobs = {}; fakeNative.clear(); fakeRunning.clear(); fakeWebApps = []; return { ok: true }; };
  api["POST /update/install"] = async () => {
    if (updJob && updJob.state === "installing") return updJob;
    updJob = { state: "installing", msg: "Downloading the update..." };
    if (FAKE) { setTimeout(() => { fakeBack.list.push(fakeUpd.current); fakeBack.from = null; fakeUpd.current = fakeUpd.latest; updJob = { state: "done" }; }, 1200); return updJob; }
    (async () => {
      try {
        const f = await readFeed(); if (!f || f.error) throw new Error((f && f.error) || "Updates aren't set up on this copy of Nebulux OS.");
        if (!newer(f.version, curVersion())) { updJob = { state: "done", msg: "Nebulux OS is up to date." }; return; }
        if (!/^https:\/\/\S+$/.test(f.bundle || "") || !/^[0-9a-f]{64}$/i.test(f.sha256 || "")) throw new Error("The update's details are incomplete.");
        const r = await fetch(f.bundle, { redirect: "follow" }); if (!r.ok) throw new Error("The update couldn't be downloaded (" + r.status + ").");
        const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > 200 * 1048576) throw new Error("The update is too big.");
        if (require("crypto").createHash("sha256").update(buf).digest("hex") !== f.sha256.toLowerCase()) throw new Error("The update didn't match its fingerprint, so it wasn't installed.");
        updJob.msg = "Installing...";
        const dir = path.join(UPD, "v" + String(f.version).replace(/[^0-9.]/g, "")), tmp = dir + ".part", file = path.join(UPD, "bundle.tar.gz");
        await fsp.mkdir(UPD, { recursive: true }); await fsp.rm(tmp, { recursive: true, force: true }); await fsp.mkdir(tmp, { recursive: true }); await fsp.writeFile(file, buf); // (5.1: without blocking)
        const x = await run("tar", ["-xzf", file, "-C", tmp, "--no-same-owner"], 60000); await fsp.rm(file, { force: true });
        if (!x.ok) throw new Error("The update couldn't be unpacked.");
        if (readTxt(path.join(tmp, "VERSION")) !== String(f.version) || !fs.existsSync(path.join(tmp, "www", "index.html")) || !fs.existsSync(path.join(tmp, "helper", "nebulux-helper.js"))) throw new Error("The update is incomplete, so it wasn't installed.");
        await fsp.rm(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
        const link = path.join(UPD, "current"), tl = link + ".new"; let prev = null; try { prev = fs.realpathSync(link); } catch (e) { /* first update */ }
        fs.rmSync(tl, { force: true }); fs.symlinkSync(dir, tl); fs.renameSync(tl, link);
        fs.rmSync(path.join(UPD, "went-back"), { force: true }); try { await prune(dir, prev); } catch (e) { /* old copies stay */ }
        updJob = { state: "done", version: f.version, restart: true };
        // start again on the new version: the session restarts the helper and the screen
        setTimeout(() => { run("pkill", ["-f", "class=NebuluxShell"]); setTimeout(() => process.exit(0), 600); }, 1500);
      } catch (e) { updJob = { state: "failed", msg: e.message }; }
    })();
    return updJob;
  };

  // ---------- 4.10.1: go back to the version before an update ----------
  // Every update is unpacked into its own folder (v4.10.0, v4.10.1, ...) and "current" points at one of them, so going
  // back is pointing "current" at the one before, or removing it to start from the copy that came on the USB.
  // Only the running version and the one before it are kept, so old copies don't fill the USB.
  const okCopy = (d) => fs.existsSync(path.join(d, "www", "index.html")) && fs.existsSync(path.join(d, "helper", "nebulux-helper.js")) && fs.existsSync(path.join(d, "ext"));
  function copies() {
    let L = []; try { L = fs.readdirSync(UPD).filter((n) => /^v\d+(\.\d+)+$/.test(n)); } catch (e) { /* no updates yet */ }
    return L.map((n) => ({ version: readTxt(path.join(UPD, n, "VERSION")) || n.slice(1), dir: path.join(UPD, n) })).filter((c) => okCopy(c.dir) && !fs.existsSync(path.join(UPD, "failed-" + c.version)));
  }
  let fakeBack = { list: ["3.1"], from: null };
  api["GET /update/back"] = async () => {
    if (FAKE) { const cur = fakeUpd.current, list = fakeBack.list.filter((v) => newer(cur, v)); return { current: cur, can: list.length > 0, to: list.sort((a, b) => (newer(a, b) ? -1 : 1))[0] || null, from: fakeBack.from }; }
    const cur = curVersion(), builtIn = readTxt("/opt/nebulux/VERSION");
    const L = copies().map((c) => c.version).concat(builtIn ? [builtIn] : []).filter((v) => newer(cur, v)).sort((a, b) => (newer(a, b) ? -1 : 1));
    return { current: cur, can: L.length > 0, to: L[0] || null, from: readTxt(path.join(UPD, "went-back")) || null };
  };
  api["POST /update/back"] = async () => {
    const b = await api["GET /update/back"](); if (!b.can) throw new Error("There's no earlier version on this computer to go back to.");
    if (FAKE) { fakeBack.from = fakeUpd.current; fakeBack.list = fakeBack.list.filter((v) => v !== b.to); fakeUpd.current = b.to; return { ok: true, version: b.to, restart: true }; }
    const link = path.join(UPD, "current"), c = copies().find((x) => x.version === b.to);
    if (c) { const tl = link + ".new"; fs.rmSync(tl, { force: true }); fs.symlinkSync(c.dir, tl); fs.renameSync(tl, link); }
    else fs.rmSync(link, { force: true }); // the copy that came on the USB
    fs.writeFileSync(path.join(UPD, "went-back"), b.current);
    setTimeout(() => { run("pkill", ["-f", "class=NebuluxShell"]); setTimeout(() => process.exit(0), 600); }, 1500);
    return { ok: true, version: b.to, restart: true };
  };
  // after an update: keep the new version and the one before it, and remove older copies
  async function prune(keepDir, prevDir) {
    let L = []; try { L = fs.readdirSync(UPD).filter((n) => /^v\d+(\.\d+)+(\.part)?$/.test(n)); } catch (e) { return; }
    for (const n of L) { const d = path.join(UPD, n); if (d !== keepDir && d !== prevDir) await fsp.rm(d, { recursive: true, force: true }); }
  }

  // ---------- screenshots ----------
  // a made-up screenshot for tests: a purple picture of the given size
  function fakePng(w, h) {
    const zlib = require("zlib"), crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return (~c) >>> 0; };
    const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = 124; row[2 + x * 3] = 92; row[3 + x * 3] = 255; }
    const raw = Buffer.concat(Array.from({ length: h }, () => row));
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  }
  // Snipping Tool > Copy text: read the words in a picture, offline (Tesseract)
  api["POST /ocr"] = async (b) => {
    const p = safe(b.path); if (!/\.(png|jpe?g|bmp|webp)$/i.test(p)) throw new Error("Text can only be read from a picture.");
    if (FAKE) return { text: "Hello from the screenshot" };
    if (!fs.existsSync("/usr/bin/tesseract")) throw new Error("Reading text from pictures comes with the newest Nebulux OS USB.");
    const r = await run("tesseract", [p, "stdout", "-l", "eng", "--psm", "3"], 60000);
    if (!r.ok) throw new Error("The text couldn't be read from this picture.");
    return { text: r.out.replace(/\f/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 20000) };
  };
  api["POST /screenshot"] = async (b) => {
    // (main: only the main screen, when there are two; look: just to look at, nothing is saved)
    let part = []; if (!FAKE && b && (b.main || b.look)) { const { main } = await geo(), o = (await run("xwininfo", ["-root"], 3000)).out || "", n = (k) => +((new RegExp(k + ": (\\d+)").exec(o) || [])[1] || 0); if (main && (n("Width") > main.w || n("Height") > main.h)) part = ["-a", [main.x, main.y, main.w, main.h].join(",")]; }
    if (b && b.look) { if (FAKE) return { data: "data:image/png;base64," + Buffer.from(fakePng(320, 200)).toString("base64") }; const t = path.join(os.tmpdir(), "nx-look-" + process.pid + ".png"); const r = await run("scrot", ["--overwrite", ...part, t], 10000); if (!r.ok) throw new Error("The screen couldn't be read."); const data = fs.readFileSync(t).toString("base64"); fs.rmSync(t, { force: true }); return { data: "data:image/png;base64," + data }; }
    const d = new Date(), pad = (n) => String(n).padStart(2, "0");
    const name = `Screenshot ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
    const p = unique(path.join(real(HOME), "Pictures", "Screenshots"), name);
    if (FAKE) fs.writeFileSync(p, fakePng(320, 200));
    else { const r = await run("scrot", ["--overwrite", ...part, p], 10000); if (!r.ok) throw new Error("The screenshot couldn't be taken."); }
    return { path: p, name: path.basename(p) };
  };

  // ---------- screen recording (Snipping Tool > Record): GStreamer films the screen into Videos as a .webm ----------
  let rec = null, fakeRec = null;
  const recName = () => { const d = new Date(), pad = (n) => String(n).padStart(2, "0"); return `Screen recording ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.webm`; };
  const gstOK = () => FAKE || (fs.existsSync("/usr/bin/gst-launch-1.0") && !!process.env.DISPLAY);
  api["GET /screenrec"] = async () => ({ available: gstOK(), recording: FAKE ? !!fakeRec : !!(rec && rec.p.exitCode == null), since: FAKE ? fakeRec && fakeRec.at : rec && rec.at, ms: Math.round(FAKE ? fakeRec && mono() - fakeRec.m : rec && mono() - rec.m) || 0, fps: FAKE ? fakeRec && fakeRec.fps : rec && rec.fps });
  api["POST /screenrec/start"] = async (b) => {
    const fps = +(b && b.fps) === 30 ? 30 : 15; // 5.0.9: Settings > Gaming picks 15 or 30 frames a second
    if (!gstOK()) throw new Error("Screen recording needs the newest Nebulux OS USB.");
    const out = unique(path.join(real(HOME), "Videos"), recName());
    if (FAKE) { fakeRec = { out, at: Date.now(), m: mono(), fps }; return { ok: true }; }
    if (rec && rec.p.exitCode == null) return { ok: true };
    const p = spawn("gst-launch-1.0", ["-e", "ximagesrc", "use-damage=false", "!", "video/x-raw,framerate=" + fps + "/1", "!", "videoconvert", "!", "vp8enc", "deadline=1", "cpu-used=8", "threads=" + (fps === 30 ? 4 : 2), "!", "webmmux", "!", "filesink", "location=" + out], { stdio: "ignore" });
    p.on("error", () => {}); rec = { p, out, at: Date.now(), m: mono(), fps };
    return { ok: true };
  };
  api["POST /screenrec/stop"] = async () => {
    if (FAKE) { if (!fakeRec) throw new Error("Nothing is being recorded."); const o = fakeRec.out; fs.writeFileSync(o, Buffer.from("1a45dfa3", "hex")); fakeRec = null; return { path: o, name: path.basename(o) }; }
    if (!rec) throw new Error("Nothing is being recorded."); const { p, out } = rec; rec = null;
    if (p.exitCode == null) { p.kill("SIGINT"); await new Promise((ok) => { const t = setTimeout(() => { try { p.kill("SIGKILL"); } catch (e) { /* gone */ } ok(); }, 8000); p.on("exit", () => { clearTimeout(t); ok(); }); }); }
    if (!fs.existsSync(out)) throw new Error("The recording couldn't be saved.");
    return { path: out, name: path.basename(out) };
  };

  function seedFake() {
    const w = (p, s) => { const f = path.join(HOME, p); if (!fs.existsSync(f)) fs.writeFileSync(f, s); };
    w("Documents/Welcome.txt", "Welcome to Nebulux OS.\n");
    w("Pictures/Dot.png", Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    fs.mkdirSync(path.join(MEDIA, "MY USB"), { recursive: true }); const u = path.join(MEDIA, "MY USB", "From my USB.txt"); if (!fs.existsSync(u)) fs.writeFileSync(u, "This file is on the USB drive.\n");
  }
  // tests: plug the made-up USB drive back in (not opened yet)
  if (FAKE) api["POST /fake/plug"] = async () => { fakeDrive.plugged = true; fakeDrive.mounted = null; return { ok: true }; };
  api["POST /fake/reset-files"] = async () => {
    if (!FAKE) throw new Error("Not found");
    for (const d of [HOME, MEDIA]) fs.rmSync(d, { recursive: true, force: true });
    for (const d of [...FOLDERS.map((f) => path.join(HOME, f)), path.join(HOME, "Pictures", "Screenshots"), TFILES, TINFO]) fs.mkdirSync(d, { recursive: true });
    fakeDrive = { dev: "/dev/sdb1", label: "MY USB", size: 16e9, fs: "vfat", mounted: path.join(MEDIA, "MY USB"), plugged: true }; fakeDisp = { tv: false, mode: "internal" }; fakeAudio = "speakers"; fakeCast = false;
    seedFake(); return { ok: true };
  };

  // Alt + F4: close the window in front, unless that is Nebulux OS itself (then the OS closes its own top window)
  const closeActive = async () => { if (FAKE) return false; const id = await activeId(); if (!id) return false; const cls = await clsOf(id); if (!cls || /NebuluxShell/i.test(cls)) return false; await run("wmctrl", ["-i", "-c", "0x" + id.toString(16).padStart(8, "0")], 4000);
    setTimeout(async () => { try { const open = (await windows()).some((w) => parseInt(w.id, 16) === id); fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG altf4=" + (open ? "asked " : "closed ") + cls + "\n", () => {}); } catch (e) { /* only for the start-up log */ } }, 2000).unref(); return true; };
  // how much room the window manager keeps free for the taskbar (wm.js looks after the window manager)
  const MARGF = path.join(HOME, ".config", "nebulux-margins.json"), okPx = (v) => Number.isInteger(v) && v >= 0 && v <= 400; let margins = { top: 0, bottom: 48 };
  try { const m = JSON.parse(fs.readFileSync(MARGF, "utf8")); if (okPx(m.top) && okPx(m.bottom)) margins = { top: m.top, bottom: m.bottom }; } catch (e) { /* the usual taskbar */ } wins.setMargins(margins);
  api["POST /windows/margins"] = async (b) => { const m = { top: Math.round(+b.top), bottom: Math.round(+b.bottom) }; if (!okPx(m.top) || !okPx(m.bottom)) throw new Error("That size doesn't look right."); if (m.top === margins.top && m.bottom === margins.bottom) return { ok: true, margins }; margins = m; wins.setMargins(m); if (!FAKE) { fs.mkdirSync(path.dirname(MARGF), { recursive: true }); fs.writeFileSync(MARGF, JSON.stringify(m)); await applyWm(); } return { ok: true, changed: true, margins }; };
  const wm = FAKE ? null : require("./wm.js")({ run, HOME, wins, margins: () => margins, activeId, shellFocus: () => shellFocus(), titlebar: scale.titlebar }), applyWm = (fresh) => wm && wm.apply(fresh); if (!FAKE) setTimeout(() => applyWm(), 4000);
  const fonts = require("./fonts.js")({ api, run, FAKE, HOME, safe }); require("./share.js")({ api, FAKE, HOME, safe, act: wins.act, event: event || (() => {}) });
  return { busy: () => [...[...copyJobs.values()].map((j) => ({ text: (j.move ? "Moving " : "Copying ") + (j.name || "files") })), ...Object.entries(jobs).filter(([, j]) => j.state === "installing").map(([app]) => ({ app }))], wins, fonts, rawFile, upload, ahead, saved, closeActive, shellFocus: () => (FAKE ? Promise.resolve() : shellFocus()), MEDIA_ROOT: () => real(MEDIA) };
};
