// Nebulux OS system helper: the real command line behind Terminal (4.9.7). Each tab is a real shell in its own screen of letters.
// What it writes goes to the page over the same live line as the shortcuts (as base64, so nothing gets lost), in small
// bundles; when a program writes faster than the page can show, it waits. No extra software: the system's own "script" makes
// the screen, "stty" gives it a new size. The shell runs as the person who is signed in, never as root.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), { spawn } = require("child_process");
const MAX = 12, HOLD = 1048576, num = (v, a, b, d) => { v = Math.round(+v); return v >= a && v <= b ? v : d; };
// names people know from Windows work too; the usual Linux ones stay as they are
const RC = `[ -f /etc/bash.bashrc ] && . /etc/bash.bashrc
[ -f ~/.bashrc ] && . ~/.bashrc
HISTCONTROL=ignoreboth; HISTSIZE=5000; HISTFILESIZE=10000; shopt -s histappend checkwinsize cdspell 2>/dev/null
command -v dircolors >/dev/null && eval "$(dircolors -b)"
alias ls='ls --color=auto' ll='ls -alh --color=auto' grep='grep --color=auto' diff='diff --color=auto' ip='ip -color=auto'
alias cls='clear' md='mkdir -p' tracert='tracepath' tasklist='ps -eo pid,comm,%cpu,%mem --sort=-%cpu'
dir() { ls -lh --group-directories-first --color=auto "$@"; }
copy() { cp -riv -- "$@"; }
move() { mv -iv -- "$@"; }
ren() { mv -iv -- "$@"; }
type() { if [ $# -eq 1 ] && [ -f "$1" ]; then cat -- "$1"; else builtin type "$@"; fi; }
del() { if command -v gio >/dev/null; then gio trash -- "$@" && echo "Moved to the Recycle Bin."; else rm -iv -- "$@"; fi; }
ipconfig() { ip -brief address; }
open() { local x; for x in "\${@:-.}"; do case "$x" in http://*|https://*) ;; *) [ -e "$x" ] || { echo "open: there is no $x here"; return 1; } ; x="$(realpath -- "$x")" ;; esac; xdg-open "$x" >/dev/null 2>&1 & done; }
start() { open "$@"; }
explorer() { open "\${1:-.}"; }
ver() { echo "Nebulux OS \${NX_VERSION}"; uname -sr; }
PS1='\\[\\e]0;\\w\\a\\]\\[\\e[38;5;141m\\]\\u\\[\\e[0m\\] \\[\\e[38;5;117m\\]\\w\\[\\e[0m\\] \\$ '
`;
module.exports = function term({ api, FAKE, event }) {
  const open = new Map(), dir = path.join(os.tmpdir(), "nx-term-" + (process.getuid ? process.getuid() : "x"));
  const get = (b) => { const t = open.get(String(b && b.id)); if (!t) throw new Error("That command line is closed."); return t; };
  const out = (t, buf) => { t.q.push(buf); t.n += buf.length; if (!t.timer) t.timer = setTimeout(() => flush(t), 8); if (t.n + t.sent > HOLD && t.pause) t.pause(true); };
  const flush = (t) => { t.timer = null; if (!t.q.length) return; const b = Buffer.concat(t.q); t.q = []; t.n = 0; t.sent += b.length; for (let i = 0; i < b.length; i += 49152) event({ term: t.id, d: b.subarray(i, i + 49152).toString("base64") }); };
  const done = (t, code) => { if (!open.has(t.id)) return; clearTimeout(t.timer); flush(t); open.delete(t.id); event({ term: t.id, end: code === null ? -1 : code }); if (t.tty) fs.unlink(t.tty, () => {}); };
  const add = (b) => { if (open.size >= MAX) throw new Error("That's a lot of command lines. Close one first."); const t = { id: crypto.randomBytes(6).toString("hex"), q: [], n: 0, sent: 0, cols: num(b.cols, 2, 500, 80), rows: num(b.rows, 2, 300, 24) }; open.set(t.id, t); return t; };

  function real(b) {
    const t = add(b); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const rc = path.join(dir, "rc"); fs.writeFileSync(rc, RC, { mode: 0o600 }); t.tty = path.join(dir, t.id);
    let cwd = os.homedir(); try { if (b.path && fs.statSync(b.path).isDirectory()) cwd = b.path; } catch (e) { /* the folder is gone: home */ }
    const env = { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor", NX_VERSION: String(b.version || "").replace(/[^\d.]/g, "").slice(0, 12), NX_TTY: t.tty, NX_RC: rc }; for (const k of Object.keys(env)) if (/^(NX_FAKE|npm_|NODE_)/.test(k)) delete env[k];
    const p = spawn("script", ["-qfc", `tty > "$NX_TTY"; stty sane erase '^?' cols ${t.cols} rows ${t.rows}; unset NX_TTY; exec bash --rcfile "$NX_RC" -i`, "/dev/null"], { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: true });
    t.pid = p.pid; t.write = (s) => p.stdin.write(s); t.pause = (on) => { if (on) p.stdout.pause(); else p.stdout.resume(); };
    t.size = () => fs.readFile(t.tty, "utf8", (e, name) => { name = String(name || "").trim(); if (!e && /^\/dev\/pts\/\d+$/.test(name)) spawn("stty", ["-F", name, "cols", String(t.cols), "rows", String(t.rows)], { stdio: "ignore" }).on("error", () => {}); });
    t.kill = () => { try { p.stdin.end(); } catch (e) { /* closed */ } for (const [ms, sig] of [[0, "SIGHUP"], [1500, "SIGKILL"]]) setTimeout(() => { try { if (p.exitCode === null && p.signalCode === null) process.kill(-p.pid, sig); } catch (e) { /* gone */ } }, ms).unref(); };
    p.stdout.on("data", (d) => out(t, d)); p.stderr.on("data", (d) => out(t, d)); p.stdin.on("error", () => {}); p.on("error", () => { out(t, Buffer.from("The command line couldn't start on this computer.\r\n")); done(t, 1); }); p.on("close", (code) => done(t, code)); return t;
  }
  // the made-up one for tests and for trying the helper on Windows: it echoes, knows a few words and tells its size
  function fake(b) {
    const t = add(b); let line = "", full = false; const say = (s) => out(t, Buffer.from(s)), ps = () => say("\x1b]0;~\x07\x1b[38;5;141mada\x1b[0m \x1b[38;5;117m~\x1b[0m $ "); t.typed = "";
    const run = (s) => { const c = s.trim(); if (c === "colors") for (let i = 0; i < 16; i++) say(`\x1b[${i < 8 ? 30 + i : 82 + i}mcolor ${i}\x1b[0m\r\n`); else if (c === "size") say(t.cols + " by " + t.rows + "\r\n"); else if (c === "full") { full = true; return say("\x1b[?1049h\x1b[2J\x1b[H\x1b[7m FULL SCREEN \x1b[0m\x1b[3;1Hpress q"); } else if (c === "many") for (let i = 1; i <= 2000; i++) say("line " + i + "\r\n"); else if (c === "exit") { say("exit\r\n"); return setTimeout(() => done(t, 0), 30); } else if (c === "where") say((b.path || "~") + "\r\n"); else if (c === "link") say("see https://nebuluxai.com/help, ok\r\n"); else if (c.startsWith("echo ")) say(c.slice(5) + "\r\n"); else if (c) say(c + ": command not found\r\n"); ps(); };
    t.write = (s) => { t.typed += s; s = s.replace(/\x1b\[20[01]~/g, ""); for (const ch of s) { if (full) { if (ch === "q") { full = false; say("\x1b[?1049l"); ps(); } } else if (ch === "\r") { const l = line; line = ""; say("\r\n"); run(l); } else if (ch === "\x7f") { if (line) { line = line.slice(0, -1); say("\b \b"); } } else if (ch === "\x03") { line = ""; say("^C\r\n"); ps(); } else if (ch >= " ") { line += ch; say(ch); } } };
    t.size = () => {}; t.kill = () => done(t, 0); setTimeout(ps, 20); return t;
  }

  api["POST /term/open"] = async (b) => { if (!FAKE && process.platform !== "linux") throw new Error("The command line works on an installed Nebulux OS."); const t = (FAKE ? fake : real)(b || {}); return { id: t.id }; };
  api["POST /term/type"] = async (b) => { const t = get(b), s = String(b.d || ""); if (s.length > 60000) throw new Error("That's too much text at once."); t.write(s); return { ok: true }; };
  api["POST /term/size"] = async (b) => { const t = get(b); t.cols = num(b.cols, 2, 500, t.cols); t.rows = num(b.rows, 2, 300, t.rows); t.size(); return { ok: true }; };
  api["POST /term/seen"] = async (b) => { const t = get(b); t.sent = Math.max(0, t.sent - num(b.n, 0, 1e9, 0)); if (t.sent + t.n < HOLD / 2 && t.pause) t.pause(false); return { ok: true }; };
  api["POST /term/close"] = async (b) => { const t = open.get(String(b && b.id)); if (t) t.kill(); return { ok: true }; };
  api["GET /term"] = async () => ({ open: [...open.keys()] });
  if (FAKE) api["POST /fake/typed"] = async (b) => ({ typed: get(b).typed, cols: get(b).cols, rows: get(b).rows });
  process.on("exit", () => { for (const t of open.values()) if (t.pid) { try { process.kill(-t.pid, "SIGHUP"); } catch (e) { /* gone */ } } });
  return { closeAll: () => { for (const t of open.values()) t.kill(); } };
};
