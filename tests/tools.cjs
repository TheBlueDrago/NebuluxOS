// Which outside tools does the system helper start, and with which commands and options? One line each: "tool<TAB>word<TAB>where".
// tools-real.sh asks the real tools of Debian 12 (what the .iso is made of) whether they know every one of them. (Until 5.1,
// Alt + F4 over an app closed the wrong window because Debian's xdotool didn't know the command that was asked.)
const fs = require("fs"), path = require("path"), d = path.join(__dirname, "../system/helper"), out = new Map();
// tools that take a command as their first word: tool -> which of the words can be one
const CMDS = { xdotool: 9, nmcli: 9, bluetoothctl: 1, pactl: 1, udisksctl: 1, timedatectl: 1, flatpak: 1, powerprofilesctl: 1, systemctl: 1, busctl: 1, gdbus: 1, rfkill: 1, xkbset: 0 };
const text = (s, i, names = {}) => { // the array that starts at i: its strings, and where it ends (names: what the file's constants stand for)
  const L = []; let n = 0; for (; i < s.length; i++) { const c = s[i]; if (c === "[" || c === "(" || c === "{") n++; else if (c === "]" || c === ")" || c === "}") { if (!--n) return L; } else if (c === '"' || c === "'" || c === "`") { let j = i + 1, t = ""; while (j < s.length && s[j] !== c) { if (s[j] === "\\") { t += s[j + 1]; j += 2; } else t += s[j++]; } L.push(t); i = j; } else if (c === "/" && s[i + 1] === "*") i = s.indexOf("*/", i) + 1; else if (/[A-Za-z_$.]/.test(c)) { const w = /^[\w$.]+/.exec(s.slice(i, i + 80))[0]; if (names[w]) L.push(names[w]); i += w.length - 1; } } return L; };
for (const f of fs.readdirSync(d).filter((x) => x.endsWith(".js"))) {
  const s = fs.readFileSync(path.join(d, f), "utf8"), names = {}; for (const c of s.matchAll(/\b([A-Z][A-Z_]*) = "(\/[\w./-]+)"/g)) names[c[1]] = c[2];
  const r = /\b(?:run|spawn|execFile|execFileSync|spawnSync)\(\s*(?:"([^"]+)"|[^,"[\]]{1,80}"([a-z][\w-]*)")\s*,\s*\[/g; let m;
  while ((m = r.exec(s))) {
    let tool = m[1] || m[2], L = text(s, r.lastIndex - 1, names); const at = f + ":" + s.slice(0, m.index).split("\n").length;
    for (let k = 0; k < 4 && /^(env|sudo|nice|ionice|timeout|setsid|stdbuf)$/.test(tool); k++) { const i = L.findIndex((x) => /^\/?[a-z][\w./-]*$/.test(x)); for (const o of L.slice(0, i < 0 ? L.length : i)) if (/^-{1,2}[a-zA-Z]/.test(o)) add(tool, o, at); if (i < 0) { L = []; break; } tool = L[i]; L = L.slice(i + 1); }
    add(tool, "", at); let c = 0; for (const o of L) { if (/^-{1,2}[a-zA-Z][\w-]*/.test(o)) add(tool, /^-{1,2}[a-zA-Z][\w-]*/.exec(o)[0], at); else if (c < (CMDS[tool] || 0) && /^[a-z][a-z_-]+$/.test(o)) { add(tool, o, at); c++; } }
  }
}
// two shorter names for xdotool: vaRun([...]) and xd(...)
for (const [f, r] of [["voicetype.js", /\bvaRun\(\s*\[/g], ["wins.js", /\bxd\(\s*"/g]]) { const s = fs.readFileSync(path.join(d, f), "utf8"); let m; while ((m = r.exec(s))) for (const o of text(s, m.index + m[0].search(/[[(]/))) if (/^-{1,2}[a-zA-Z]|^[a-z]+(_[a-z]+)*$/.test(o)) add("xdotool", o, f + ":" + s.slice(0, m.index).split("\n").length); }
function add(t, w, at) { const k = t + "\t" + w; if (!out.has(k)) out.set(k, at); }
const NOT = /^(nmcli\t(peap|wpa-eap)|pgrep\t--user-data-dir|pkill\t-USR2|xdotool\t(double|middle|right|up|paste)|systemctl\t--no-legend)$/; // (a value or something to look for, not an option; --no-legend is the older name, which still works)
for (const [k, at] of [...out].sort()) if (!NOT.test(k)) console.log(k.replace(/\t$/, "\t.") + "\t" + at); // (".": the tool itself)
