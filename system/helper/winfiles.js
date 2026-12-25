// Nebulux OS system helper: reading two kinds of Windows files. A shortcut (.lnk): which program it opens. A program
// (.exe): its own icon, as an .ico picture the screen can show. And what installers write down in Wine's settings, so that a program can be
// removed again. Only reading, and every length is checked.
"use strict";
const fs = require("fs");
// a shortcut's program ("C:\\Program Files\\App\\app.exe"), or ""
function lnkTarget(file) {
  let b; try { if (fs.statSync(file).size > 1e6) return ""; b = fs.readFileSync(file); } catch (e) { return ""; }
  if (b.length < 78 || b.readUInt32LE(0) !== 0x4c) return "";
  const flags = b.readUInt32LE(20); let at = 76; if (flags & 1) at += 2 + b.readUInt16LE(at);
  if (!(flags & 2) || at + 28 > b.length) return "";
  const head = b.readUInt32LE(at + 4), wide = head >= 0x24 && at + 32 <= b.length ? b.readUInt32LE(at + 28) : 0, off = b.readUInt32LE(at + 16);
  if (wide) { let e = at + wide, s = ""; while (e + 1 < b.length) { const c = b.readUInt16LE(e); if (!c) break; s += String.fromCharCode(c); e += 2; } if (s) return s; }
  if (!off || at + off >= b.length) return ""; const s = at + off, e = b.indexOf(0, s); return b.toString("latin1", s, e < 0 ? b.length : e);
}
// the first icon in a program, whole, as .ico bytes (only the sizes worth showing: the biggest up to 256, at most 300 KB)
function exeIcon(file) {
  let fd; try { fd = fs.openSync(file, "r"); } catch (e) { return null; }
  try {
    const size = fs.fstatSync(fd).size, read = (pos, n) => { if (pos < 0 || n < 0 || n > 4e6 || pos + n > size) throw new Error("short"); const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, pos); return b; };
    const pe = read(0, 64).readUInt32LE(60), h = read(pe, 24); if (h.toString("latin1", 0, 4) !== "PE\0\0") return null;
    const nsec = h.readUInt16LE(6), optn = h.readUInt16LE(20), opt = read(pe + 24, optn), dirs = opt.readUInt16LE(0) === 0x20b ? 112 : 96, rva = opt.readUInt32LE(dirs + 16); if (!rva || nsec > 96) return null;
    const S = read(pe + 24 + optn, nsec * 40), secs = []; for (let i = 0; i < nsec; i++) secs.push({ va: S.readUInt32LE(i * 40 + 12), vs: Math.max(S.readUInt32LE(i * 40 + 8), S.readUInt32LE(i * 40 + 16)), raw: S.readUInt32LE(i * 40 + 20) });
    const off = (v) => { const s = secs.find((x) => v >= x.va && v < x.va + x.vs); if (!s) throw new Error("where"); return v - s.va + s.raw; }, base = off(rva);
    const dir = (o) => { const d = read(base + o, 16), n = d.readUInt16LE(12) + d.readUInt16LE(14); if (n > 4096) throw new Error("many"); const e = read(base + o + 16, n * 8), L = []; for (let i = 0; i < n; i++) L.push({ id: e.readUInt32LE(i * 8), to: e.readUInt32LE(i * 8 + 4) }); return L; };
    const leaf = (e) => { for (let k = 0; k < 4 && (e.to & 0x80000000); k++) e = dir(e.to & 0x7fffffff)[0]; const d = read(base + e.to, 16); return read(off(d.readUInt32LE(0)), d.readUInt32LE(4)); };
    const top = dir(0), groups = top.find((e) => e.id === 14), icons = top.find((e) => e.id === 3); if (!groups || !icons) return null;
    const g = leaf(dir(groups.to & 0x7fffffff)[0]), n = g.readUInt16LE(4), all = new Map(dir(icons.to & 0x7fffffff).map((e) => [e.id, e])), E = [];
    for (let i = 0; i < n && i < 64; i++) { const o = 6 + i * 14; E.push({ w: g[o] || 256, bits: g.readUInt16LE(o + 6), head: g.subarray(o, o + 12), id: g.readUInt16LE(o + 12) }); }
    E.sort((a, b) => b.bits - a.bits || b.w - a.w); // the best colors first, then the biggest
    for (const e of E) { const d = all.get(e.id) && leaf(all.get(e.id)); if (!d || d.length > 300000) continue; const out = Buffer.alloc(22); out.writeUInt16LE(1, 2); out.writeUInt16LE(1, 4); e.head.copy(out, 6); out.writeUInt32LE(d.length, 14); out.writeUInt32LE(22, 18); return Buffer.concat([out, d]); }
    return null;
  } catch (e) { return null; } finally { try { fs.closeSync(fd); } catch (e) { /* closed */ } }
}
// the programs in one of Wine's settings files (system.reg, user.reg: texts), the way "Add or remove programs" of Windows shows them: parts of
// other programs and of the system itself are left out
const unReg = (s) => s.replace(/\\(x[0-9a-f]{1,4}|[0-7]{1,3}|[^])/gi, (m, c) => (/^x./i.test(c) ? String.fromCharCode(parseInt(c.slice(1), 16)) : /^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ({ a: "\x07", b: "\b", e: "\x1b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" })[c] || c));
function installedIn(text) {
  const out = [], re = /^\[Software\\\\(?:Wow6432Node\\\\)?Microsoft\\\\Windows\\\\CurrentVersion\\\\Uninstall\\\\((?:[^\]\\\n]|\\.)+)\][^\n]*\n((?:[^[\n][^\n]*\n|\n)*)/gim;
  for (const m of text.matchAll(re)) {
    const id = unReg(m[1]), V = {}; if (id.includes("\\")) continue;
    for (const v of m[2].matchAll(/^"((?:[^"\\]|\\.)*)"=(?:str\(\w+\):)?(?:"((?:[^"\\]|\\.)*)"|dword:([0-9a-f]{1,8}))/gim)) V[unReg(v[1]).toLowerCase()] = v[3] ? parseInt(v[3], 16) : unReg(v[2]);
    const s = (k) => String(V[k] == null ? "" : V[k]).replace(/\0/g, "").trim(), msi = V.windowsinstaller === 1;
    if (!s("displayname") || V.systemcomponent === 1 || s("parentkeyname") || (!s("uninstallstring") && !msi) || /^wine (mono|gecko)/i.test(s("displayname"))) continue;
    out.push({ id, name: s("displayname"), version: s("displayversion"), publisher: s("publisher"), cmd: s("uninstallstring"), msi, icon: s("displayicon"), dir: s("installlocation"), size: (V.estimatedsize > 0 ? V.estimatedsize : 0) * 1024 });
  }
  return out;
}
module.exports = { lnkTarget, exeIcon, installedIn };
