// Nebulux OS system helper: links, files and folders that real apps open. A sign-in page from Spotify or GitHub Desktop,
// a web link in Discord, "Show in folder" in a browser: each app asks the system to open it, and without an answer nothing
// happens. Nebulux OS answers: a small script writes the address into a folder only this person can use, and the helper
// opens it in Google, or in Nebulux OS's own app for that file. Links made for an app (spotify:, discord:) go to that app.
"use strict";
const fs = require("fs"), path = require("path"), { fileURLToPath } = require("url");
const MIME = ["inode/directory", "text/plain", "text/markdown", "text/csv", "application/pdf", "application/json", "application/zip", "application/x-7z-compressed", "application/vnd.rar", "application/x-tar", "application/gzip", "application/x-ms-dos-executable", "application/x-msdownload", "application/x-msi",
  "image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp", "image/svg+xml", "image/heic", "video/mp4", "video/webm", "video/x-matroska", "video/quicktime", "video/x-msvideo", "audio/mpeg", "audio/ogg", "audio/flac", "audio/x-wav", "audio/mp4",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint"];
const WEB = ["x-scheme-handler/http", "x-scheme-handler/https", "text/html", "application/xhtml+xml"];
// what a script may hand over: a web address, or a file or folder on this computer
function parse(line) {
  const s = String(line || "").trim(); if (!s || s.length > 4000 || /[\x00-\x1f]/.test(s)) return null;
  if (/^https?:\/\/[^\s]+$/i.test(s)) return { url: s };
  if (/^file:\/\//i.test(s)) { try { return { file: fileURLToPath(s) }; } catch (e) { return null; } }
  return path.isAbsolute(s) ? { file: s } : null;
}
function links({ api, run, FAKE, HOME, safe, openWeb, front }) {
  const BOX = path.join(process.env.XDG_RUNTIME_DIR || path.join(HOME, ".cache"), "nebulux-open"), files = [];
  const put = (f, text, mode) => { let old = null; try { old = fs.readFileSync(f, "utf8"); } catch (e) { /* new */ } if (old === text) return; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text, { mode: mode || 0o644 }); if (mode) fs.chmodSync(f, mode); };
  async function handle(line) {
    const w = parse(line); if (!w) return;
    if (w.url) return void await openWeb(w.url);
    try { const p = safe(w.file), st = fs.statSync(p); files.push({ path: p, name: path.basename(p), dir: st.isDirectory() }); if (files.length > 5) files.shift(); await front(); } catch (e) { /* not a place Nebulux OS shows */ }
  }
  async function empty() { // oldest first; a name starting with a dot is still being written
    let L = []; try { L = fs.readdirSync(BOX).filter((n) => !n.startsWith(".")).sort(); } catch (e) { return; }
    for (const n of L) { const f = path.join(BOX, n); let t = ""; try { t = fs.readFileSync(f, "utf8"); } catch (e) { continue; } try { fs.unlinkSync(f); } catch (e) { continue; } for (const l of t.split("\n").slice(0, 10)) await handle(l).catch(() => {}); }
  }
  // where Downloads, Documents, Pictures and the rest are: real apps read this list, and without it they can't see or save
  // in any of those folders (a Windows program in Downloads didn't open at all)
  function folders() {
    const f = path.join(HOME, ".config", "user-dirs.dirs"); let t = ""; try { t = fs.readFileSync(f, "utf8"); } catch (e) { /* first time */ }
    const W = { DESKTOP: "Desktop", DOWNLOAD: "Downloads", DOCUMENTS: "Documents", MUSIC: "Music", PICTURES: "Pictures", VIDEOS: "Videos" };
    for (const d of Object.values(W)) try { fs.mkdirSync(path.join(HOME, d), { recursive: true }); } catch (e) { /* there */ }
    const add = Object.entries(W).filter(([k]) => !new RegExp("^XDG_" + k + "_DIR=", "m").test(t)).map(([k, d]) => `XDG_${k}_DIR="$HOME/${d}"`); if (add.length) put(f, (t ? t.replace(/\n*$/, "\n") : "") + add.join("\n") + "\n");
  }
  async function setup() {
    folders();
    fs.mkdirSync(BOX, { recursive: true, mode: 0o700 }); for (const n of fs.readdirSync(BOX)) try { fs.unlinkSync(path.join(BOX, n)); } catch (e) { /* gone */ }
    const sh = path.join(HOME, ".local", "share", "nebulux-open");
    put(sh, `#!/bin/sh\n# Written by Nebulux OS: hands a link, file or folder to Nebulux OS to open.\nB="${BOX}"; mkdir -p "$B"; N="$(date +%s%N)-$$"\nfor A in "$@"; do printf '%s\\n' "$A"; done > "$B/.$N" && mv "$B/.$N" "$B/$N"\n`, 0o755);
    const APPS = path.join(HOME, ".local", "share", "applications");
    put(path.join(APPS, "nebulux-open.desktop"), `[Desktop Entry]\nType=Application\nName=Nebulux OS\nExec=${sh} %U\nNoDisplay=true\nTerminal=false\nMimeType=${WEB.concat(MIME).join(";")};\n`);
    // Nebulux OS opens these unless something else was picked before; everything else in the list stays as it is
    const conf = path.join(HOME, ".config", "mimeapps.list"); let t = ""; try { t = fs.readFileSync(conf, "utf8"); } catch (e) { /* first time */ }
    const L = t.split("\n"); let at = L.findIndex((x) => x.trim() === "[Default Applications]"); if (at < 0) { if (L.length === 1 && !L[0]) L.pop(); L.push("[Default Applications]"); at = L.length - 1; }
    let end = L.findIndex((x, i) => i > at && /^\s*\[/.test(x)); if (end < 0) end = L.length; const have = new Set(L.slice(at + 1, end).map((x) => x.split("=")[0].trim()));
    const add = WEB.concat(MIME).filter((m) => !have.has(m)).map((m) => m + "=nebulux-open.desktop"); if (add.length) { L.splice(at + 1, 0, ...add); put(conf, L.join("\n").replace(/\n*$/, "\n")); }
    // real apps' own links (spotify:, discord:) are found next to the apps, and the system's dialogs know which screen to use
    const X = path.join(HOME, ".local", "share", "flatpak", "exports", "share"), D = (process.env.XDG_DATA_DIRS || "/usr/local/share:/usr/share").split(":"); if (!D.includes(X)) process.env.XDG_DATA_DIRS = [X].concat(D).join(":");
    const names = ["DISPLAY", "XAUTHORITY", "XDG_DATA_DIRS", "XDG_CURRENT_DESKTOP"].filter((n) => process.env[n]); await run("dbus-update-activation-environment", ["--systemd", ...names], 8000);
    await run("update-desktop-database", ["-q", APPS], 8000);
    let t0 = 0; const soon = () => { clearTimeout(t0); t0 = setTimeout(empty, 40); }; try { fs.watch(BOX, soon).unref(); } catch (e) { /* the timer does it */ } setInterval(empty, 4000).unref();
  }
  if (!FAKE && process.platform === "linux") setup().catch(() => {}); else if (FAKE) api["POST /fake/open"] = async (b) => { await handle(b.what); return { ok: true }; };
  return { take: () => files.splice(0), box: BOX };
}
module.exports = links; module.exports.parse = parse;
