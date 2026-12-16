// Nebulux OS system helper: fonts (4.9.1).
//   GET  /fonts            the names of every font on this computer, and the ones the person added
//   POST /fonts/look       { path } the name and style inside a font file, and whether it's already installed
//   POST /fonts/add        { paths: [...] } installs font files for this person (~/.local/share/fonts)
//   POST /fonts/remove     { files: [...] } takes away fonts the person added (never the ones that came with the system)
//   /api/files/raw?font=x  the bytes of an added font, so the desktop can draw with it at once
"use strict";
const fs = require("fs"), path = require("path");

// the family, style and full name from a .ttf, .otf or .ttc file (the "name" table)
function readNames(file) {
  const fd = fs.openSync(file, "r");
  try {
    const at = (pos, n) => { const b = Buffer.alloc(n), got = fs.readSync(fd, b, 0, n, pos); if (got < n) throw new Error("short"); return b; };
    let base = 0, sig = at(0, 12); if (sig.toString("latin1", 0, 4) === "ttcf") { base = at(12, 4).readUInt32BE(0); sig = at(base, 12); }
    const tag = sig.toString("latin1", 0, 4); if (!(sig.readUInt32BE(0) === 0x00010000 || tag === "OTTO" || tag === "true")) return null;
    const n = sig.readUInt16BE(4); if (!n || n > 200) return null; const dir = at(base + 12, n * 16); let off = 0, len = 0, glyphs = 0, weight = 0;
    for (let i = 0; i < n; i++) { const t = dir.toString("latin1", i * 16, i * 16 + 4), o = dir.readUInt32BE(i * 16 + 8), l = dir.readUInt32BE(i * 16 + 12); if (t === "name") { off = o; len = l; } if (t === "maxp") glyphs = at(o, 6).readUInt16BE(4); if (t === "OS/2") weight = at(o, 6).readUInt16BE(4); }
    if (!off || !len || len > 4e6) return null; const b = at(off, len), cnt = b.readUInt16BE(2), str = b.readUInt16BE(4), got = {};
    for (let i = 0; i < cnt; i++) {
      const r = 6 + i * 12; if (r + 12 > b.length) break; const pf = b.readUInt16BE(r), lang = b.readUInt16BE(r + 4), id = b.readUInt16BE(r + 6), l = b.readUInt16BE(r + 8), o = str + b.readUInt16BE(r + 10); if (![0, 1, 2, 4, 5, 8, 9, 13, 16, 17].includes(id) || o + l > b.length) continue;
      let s = ""; if (pf === 1) s = b.toString("latin1", o, o + l); else { const u = Buffer.from(b.subarray(o, o + (l & ~1))); u.swap16(); s = u.toString("utf16le"); }
      const good = pf === 3 && lang === 0x409 ? 3 : pf === 3 || pf === 0 ? 2 : 1; if (s.trim() && (!got[id] || got[id].good < good)) got[id] = { s: s.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 400), good };
    }
    const g = (k) => (got[k] ? got[k].s : ""), family = (g(16) || g(1)).slice(0, 100); if (!family) return null;
    return { family, style: (g(17) || g(2) || "Regular").slice(0, 60), full: (g(4) || family).slice(0, 120), by: g(9) || g(8), license: g(13), version: g(5), copyright: g(0), glyphs, weight: weight || 400 };
  } catch (e) { return null; } finally { fs.closeSync(fd); }
}

module.exports = function fonts({ api, run, FAKE, HOME, safe }) {
  const DIR = path.join(HOME, ".local", "share", "fonts"); let cache = null;
  const own = () => { let L = []; try { L = fs.readdirSync(DIR).filter((f) => /\.(ttf|otf|ttc)$/i.test(f)); } catch (e) { return []; } return L.map((f) => { const n = readNames(path.join(DIR, f)); return n && { file: f, name: n.family, style: n.style, weight: n.weight, by: n.by }; }).filter(Boolean); };
  async function all() {
    if (cache) return cache;
    if (FAKE) return (cache = ["DejaVu Sans", "DejaVu Serif", "DejaVu Sans Mono", "Inter", "Liberation Sans", "Liberation Serif", "Liberation Mono", "Noto Sans", "Noto Serif", "Noto Sans Mono", "Noto Color Emoji"]);
    const r = await run("fc-list", [":", "family"], 8000), S = new Set(); for (const l of (r.out || "").split("\n")) { const f = l.split(",")[0].trim(); if (f && !/^\./.test(f)) S.add(f); }
    return (cache = [...S].sort((a, b) => a.localeCompare(b)));
  }
  const fresh = async () => { cache = null; if (!FAKE) await run("fc-cache", ["-f", DIR], 30000); };
  api["GET /fonts"] = async () => { const L = await all(), o = own(); return { fonts: [...new Set([...L, ...o.map((x) => x.name)])].sort((a, b) => a.localeCompare(b)), own: o }; };
  api["POST /fonts/look"] = async (b) => { const p = safe(b.path), n = readNames(p); if (!n) throw new Error("This isn't a font this computer can use."); return { ...n, installed: own().some((x) => x.name === n.family && x.style === n.style) || (!FAKE && (await all()).includes(n.family) && !own().some((x) => x.name === n.family)) }; };
  api["POST /fonts/add"] = async (b) => {
    const P = (Array.isArray(b.paths) ? b.paths : [b.path]).slice(0, 200), done = [], bad = []; fs.mkdirSync(DIR, { recursive: true });
    for (const q of P) { let p; try { p = safe(q); } catch (e) { bad.push(path.basename(String(q))); continue; } const st = fs.statSync(p), n = st.isFile() && st.size < 8e7 ? readNames(p) : null; if (!n) { bad.push(path.basename(p)); continue; }
      const ext = path.extname(p).toLowerCase(), old = own().find((x) => x.name === n.family && x.style === n.style), to = path.join(DIR, old ? old.file : (n.family + " " + n.style).replace(/[^\w .-]/g, "").trim().slice(0, 80) + (/\.(ttf|otf|ttc)/.test(ext) ? ext : ".ttf")); fs.copyFileSync(p, to + ".part"); fs.renameSync(to + ".part", to); done.push({ name: n.family, style: n.style }); }
    if (done.length) await fresh(); if (!done.length) throw new Error(bad.length > 1 ? "Those aren't fonts this computer can use." : "This isn't a font this computer can use."); return { added: done, bad };
  };
  api["POST /fonts/remove"] = async (b) => { let n = 0; for (const f of (Array.isArray(b.files) ? b.files : []).slice(0, 200)) { if (typeof f !== "string" || f !== path.basename(f) || !/\.(ttf|otf|ttc)$/i.test(f)) continue; try { fs.unlinkSync(path.join(DIR, f)); n++; } catch (e) { /* gone already */ } } if (n) await fresh(); return { removed: n }; };
  // an added font's bytes, for @font-face in the desktop
  const file = (res, name) => { const p = path.join(DIR, path.basename(String(name || ""))); let st; try { st = fs.statSync(p); } catch (e) { st = null; } if (!st || !/\.(ttf|otf|ttc)$/i.test(p)) { res.writeHead(404); return res.end(); } res.writeHead(200, { "Content-Type": "font/" + (/otf$/i.test(p) ? "otf" : "ttf"), "Content-Length": st.size, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" }); fs.createReadStream(p).on("error", () => res.destroy()).pipe(res); };
  return { file, readNames };
};
