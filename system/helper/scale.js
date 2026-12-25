// Nebulux OS system helper: the display scale, for everything on the screen (5.1).
//  - Settings > Display > Scale made Nebulux OS, its app windows and the browser bigger. Apps from the Store, Windows programs, title bars
//    and the mouse pointer stayed at 100 percent, tiny on a sharp screen. Now they follow it.
//  - The size that suits a screen comes from its resolution and its size in millimeters. A new USB starts with it, and a USB that's used on
//    several computers remembers the size for each screen. Nothing changes by itself where Nebulux OS was already in use.
"use strict";
const fs = require("fs"), path = require("path"), { execFile, execFileSync } = require("child_process");
const SCALES = ["1", "1.25", "1.5", "1.75", "2"];

// what xrandr says about the screen Nebulux OS is on: the computer's own one, else the main one, else the first
function screenOf(text) {
  const L = []; let s = null;
  for (const l of String(text || "").split("\n")) {
    const m = /^(\S+) connected (primary )?(?:(\d+)x(\d+)\+-?\d+\+-?\d+)?/.exec(l);
    if (m) { const mm = / (\d+)mm x (\d+)mm\s*$/.exec(l) || [0, 0, 0]; s = { name: m[1], own: /^(eDP|LVDS|DSI)/i.test(m[1]), main: !!m[2], w: +m[3] || 0, h: +m[4] || 0, mmW: +mm[1], mmH: +mm[2], best: "" }; if (s.w) L.push(s); continue; }
    if (/^\S/.test(l)) { s = null; continue; }
    const r = /^\s+(\d+x\d+)\S*\s.*\+/.exec(l); if (r && s && !s.best) s.best = r[1];
  }
  const o = L.find((x) => x.own) || L.find((x) => x.main) || L[0] || null; if (o) o.key = [o.own ? "own" : "other", o.best || o.w + "x" + o.h, o.mmW + "x" + o.mmH].join(" "); return o;
}
// the size that suits it
function right(s) {
  if (!s) return "1"; const long = Math.max(s.w, s.h), short = Math.min(s.w, s.h) || 1, mm = Math.max(s.mmW, s.mmH), mmS = Math.min(s.mmW, s.mmH) || 1;
  // some screens don't say how big they are, or only what shape they have (160 x 90)
  const known = mm >= 130 && mm < 3000 && !(mm === 160 && (mmS === 90 || mmS === 100)) && Math.abs(mm / mmS - long / short) < 0.4;
  const dots = known ? long / (mm / 25.4) : 0; // on an inch
  const want = !known ? long / (s.own ? 1536 : 2400) : mm > 950 ? long / 1920 /* a TV: seen from further away */ : dots / (s.own ? 115 : 103);
  const room = Math.min(long / 1280, short / 720) + 0.01; // and there has to be room left for windows
  return SCALES.filter((x) => +x <= room || x === "1").reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
}

// ---------- title bars: thicker, with bigger buttons (drawn for this size, so they stay sharp) ----------
const picture = (name, n, on) => { const w = Math.ceil(n / 8), out = []; for (let y = 0; y < n; y++) for (let b = 0; b < w; b++) { let v = 0; for (let i = 0; i < 8; i++) { const x = b * 8 + i; if (x < n && on(x, y)) v |= 1 << i; } out.push("0x" + v.toString(16).padStart(2, "0")); } return `#define ${name}_width ${n}\n#define ${name}_height ${n}\nstatic unsigned char ${name}_bits[] = {\n  ${out.join(", ")} };\n`; };
function titlebar(S) {
  const n = Math.round(12 * S), l = Math.round(S), t = Math.round(2 * S), d = Math.round((3 * S - 1) / 2 - 0.01), r = (v) => Math.round(v * S), box = (x, y, x0, y0, x1, y1) => x >= x0 && x < x1 && y >= y0 && y < y1 && (x < x0 + l || x >= x1 - l || y < y0 + t || y >= y1 - l);
  return {
    "close.xbm": picture("close", n, (x, y) => Math.abs(x - y) <= d || Math.abs(x + y - (n - 1)) <= d),
    "iconify.xbm": picture("iconify", n, (x, y) => y >= r(9) && y < r(9) + t),
    "max.xbm": picture("max", n, (x, y) => box(x, y, 0, 0, n, n)),
    "max_toggled.xbm": picture("max_toggled", n, (x, y) => box(x, y, 0, r(3), r(9), r(11)) || ((x >= r(9) || y < r(3)) && box(x, y, r(3), 0, n, r(8)))),
    themerc: (text) => text.replace(/^(border\.width|padding\.width|padding\.height): *(\d+)/gm, (a, k, v) => k + ": " + Math.max(1, k === "border.width" ? Math.floor(v * S) : r(+v))),
  };
}

// apps made with GTK 3 only get bigger as a whole at 200 percent, and only when they're told (in between, their text does). Newer ones
// (GTK 4) and the many that are built on a browser engine would count it twice.
const WHOLE = new Set(["org.gimp.GIMP", "org.inkscape.Inkscape", "org.libreoffice.LibreOffice", "net.lutris.Lutris", "org.remmina.Remmina", "org.darktable.Darktable", "com.rustdesk.RustDesk", "com.mojang.Minecraft"]);

module.exports = ({ HOME, FAKE, run }) => {
  const FILE = path.join(HOME, ".config", "nebulux-scale"), EACH = path.join(HOME, ".config", "nebulux-scales.json"), MARK = path.join(require("os").tmpdir(), ".nebulux-scale-picked");
  const text = (f) => { try { return fs.readFileSync(f, "utf8").trim(); } catch (e) { return ""; } }, chosen = () => { const v = text(FILE); return SCALES.includes(v) ? v : ""; }, read = () => chosen() || "1";
  const put = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".new", t); fs.renameSync(f + ".new", f); };
  const each = () => { try { const o = JSON.parse(text(EACH)); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
  const keep = (s, v) => { if (!s) return; const o = each(); if (o[s.key] === v) return; delete o[s.key]; o[s.key] = v; put(EACH, JSON.stringify(Object.fromEntries(Object.entries(o).slice(-40)))); };
  const dpi = () => Math.round(96 * +read());
  // apps and the window manager read this when they start
  const tell = () => new Promise((ok) => { const p = execFile("xrdb", ["-nocpp", "-merge", "-"], { timeout: 5000 }, () => ok()); p.on("error", () => ok()); p.stdin.on("error", () => {}); p.stdin.end("Xft.dpi: " + dpi() + "\n"); });

  // once each time the computer starts, before the screen is drawn: is this a screen it knows?
  function begin(used) {
    if (FAKE) return; try {
      const boot = text("/proc/sys/kernel/random/boot_id"); if (boot && text(MARK) !== boot) { fs.writeFileSync(MARK, boot);
        const s = screenOf(execFileSync("xrandr", ["--current"], { timeout: 3000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })), known = s && each()[s.key], first = !Object.keys(each()).length;
        if (s) { const v = SCALES.includes(known) ? known : first && (used || chosen()) ? read() : right(s); if (v !== read()) put(FILE, v); keep(s, v); } }
    } catch (e) { /* it stays as it is */ } if (read() !== "1") tell();
  }
  const now = async () => { const s = FAKE ? null : screenOf((await run("xrandr", ["--current"], 5000)).out); return { s, right: right(s) }; };
  async function set(v) { v = String(v); if (!SCALES.includes(v)) throw new Error("Pick a size."); put(FILE, v); if (FAKE) return v; keep((await now()).s, v); await tell(); return v; }
  // what an app gets to know when it opens
  const env = (app) => { const S = read(); if (S === "1") return {}; return Object.assign({ QT_AUTO_SCREEN_SCALE_FACTOR: "1", QT_ENABLE_HIGHDPI_SCALING: "1", QT_SCALE_FACTOR_ROUNDING_POLICY: "PassThrough" }, S === "2" && WHOLE.has(app) ? { GDK_SCALE: "2", GDK_DPI_SCALE: "0.5" } : {}, app === "com.valvesoftware.Steam" ? { STEAM_FORCE_DESKTOPUI_SCALING: S } : {}); };
  return { read, set, now, env, dpi, begin, titlebar: () => (read() === "1" ? null : titlebar(+read())) };
};
Object.assign(module.exports, { screenOf, right, titlebar, SCALES });
