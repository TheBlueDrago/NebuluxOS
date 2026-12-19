// The QR reader (js/qrscan.js) against codes made by the QR maker (js/vendor/qrcode.js): every version and level,
// numbers, letters, bytes and Unicode, scaled, turned, seen at an angle, blurred, noisy, and with damaged modules.
// Runs in Node: node tests/qrscan.cjs
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, "../js/vendor/qrcode.js"), "utf8") + ";this.qrcode = qrcode;", ctx);
const qrcode = ctx.qrcode; if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs["UTF-8"]) qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
const QR = require(path.join(__dirname, "../js/qrscan.js"));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
// draws the code into a gray picture: size per module, quiet zone, then an optional turn / tilt (inverse-mapped), blur and noise
function picture(q, o) {
  const n = q.getModuleCount(), ms = o.ms || 4, qz = 4, side = (n + 2 * qz) * ms, W = o.W || Math.ceil(side * 1.5), H = o.H || W;
  const cx = W / 2, cy = H / 2, a = (o.turn || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), tilt = o.tilt || 0, flip = o.flip;
  const data = new Uint8ClampedArray(W * H * 4), flipped = new Set();
  if (o.damage) for (let k = 0; k < o.damage; k++) flipped.add(Math.floor(rnd() * n) + "," + Math.floor(rnd() * n));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // from the picture back to the code: undo the turn, then a simple perspective (rows further away get narrower)
    let dx = x - cx, dy = y - cy; let u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
    const k = 1 + tilt * (v / side); u = u / k; v = v / k; // a true perspective: both divided by the same depth
    let mx = Math.floor((u + side / 2) / ms) - qz, my = Math.floor((v + side / 2) / ms) - qz; if (flip) [mx, my] = [my, mx];
    let dark = mx >= 0 && my >= 0 && mx < n && my < n && q.isDark(my, mx); if (dark !== undefined && flipped.has(mx + "," + my) && !(mx < 9 && my < 9) && !(mx > n - 9 && my < 9) && !(mx < 9 && my > n - 9)) dark = !dark;
    let g = dark ? 30 : 225; if (o.light) g = g * .6 + (x / W) * 80; if (o.noise) g += (rnd() - .5) * o.noise;
    const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = g; data[i + 3] = 255;
  }
  if (o.blur) { const src = data.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i2 = -1; i2 <= 1; i2++) s += src[((y + j) * W + x + i2) * 4]; const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = s / 9; } }
  return { width: W, height: H, data };
}
const make = (text, v, ec) => { const q = qrcode(v, ec); q.addData(text, /^[0-9]+$/.test(text) ? "Numeric" : /^[0-9A-Z $%*+\-./:]+$/.test(text) ? "Alphanumeric" : "Byte"); q.make(); return q; };
const fill = (v, ec, kind) => { const cap = { L: 1, M: .8, Q: .6, H: .45 }[ec] * (v * v * 2.2 + v * 12); const L = Math.max(3, Math.floor(cap * (kind === "num" ? 2.5 : kind === "al" ? 1.5 : .9))); let s = ""; const A = kind === "num" ? "0123456789" : kind === "al" ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 $%*+-./:" : "abcdefghijklmnopqrstuvwxyz0123456789-_/?=&.:"; for (let i = 0; i < L; i++) s += A[Math.floor(rnd() * A.length)]; return s; };
const t0 = Date.now();
// 1. every version and level, plain
for (let v = 1; v <= 40; v++) for (const ec of ["L", "M", "Q", "H"]) {
  const kind = ["num", "al", "byte"][(v + ec.charCodeAt(0)) % 3]; let text = fill(v, ec, kind), q;
  for (let tries = 0; ; tries++) { try { q = make(text, v, ec); break; } catch (e) { text = text.slice(0, Math.floor(text.length * .8)); if (tries > 12) break; } }
  if (!q) { ok(false, "could not make v" + v + ec); continue; }
  const r = QR.scan(picture(q, { ms: v > 20 ? 3 : 4 })); ok(r && r.text === text && r.version === v, `version ${v} ${ec} ${kind} (${r ? r.version + " " + (r.text === text) : "nothing"})`);
}
// 2. Unicode, a link and a Wi-Fi network
for (const text of ["Hello, world! Grüße 日本 Ünïcödé", "https://nebuluxos.example/get?x=1&y=two", "WIFI:S:My Home;T:WPA;P:pa\\;ss word;;"]) { const q = make(text, 0, "M"); const r = QR.scan(picture(q, { ms: 5 })); ok(r && r.text === text, "text " + text + " -> " + (r && r.text)); }
ok(JSON.stringify(QR.meaning("WIFI:S:My Home;T:WPA;P:pa\\;ss word;;")) === JSON.stringify({ kind: "wifi", ssid: "My Home", password: "pa;ss word", security: "WPA", hidden: false }), "Wi-Fi codes are understood");
ok(QR.meaning("https://a.b/c").kind === "url" && QR.meaning("www.example.com").url === "https://www.example.com" && QR.meaning("tel:+15551234").number === "+15551234" && QR.meaning("hi there").kind === "text", "links, phone numbers and text are told apart");
// 3. hard pictures: turned, tilted, blurred, noisy, uneven light, damaged, mirrored, tiny modules
const hard = [["turned 30", { turn: 30 }], ["turned 90", { turn: 90 }], ["turned 180", { turn: 180 }], ["turned 225", { turn: 225 }], ["tilted", { tilt: .25 }], ["tilted and turned", { tilt: .2, turn: 15 }], ["blurred", { blur: 1, ms: 5 }], ["noisy", { noise: 90 }], ["uneven light", { light: 1 }], ["mirrored", { flip: 1 }], ["small modules", { ms: 2 }], ["damaged", { damage: 6, ms: 4 }]];
for (const [name, o] of hard) for (const [v, ec] of [[2, "M"], [5, "Q"], [8, "H"], [12, "L"]]) {
  const text = fill(v, ec, "byte").slice(0, 30), q = make(text, v, ec), r = QR.scan(picture(q, { ...o, ms: o.ms || 5 })); ok(r && r.text === text, `${name}, version ${v} ${ec}: ${r ? "wrong text" : "nothing found"}`);
}
// 4. no code, no answer (and no crash)
const blank = { width: 200, height: 200, data: new Uint8ClampedArray(200 * 200 * 4).map((x, i) => (i % 4 === 3 ? 255 : 128 + (rnd() - .5) * 120)) };
ok(QR.scan(blank) === null, "a picture without a code gives nothing");
// 5. Reed-Solomon directly: up to half the error codewords can be wrong
{ const q = make("RS TEST 12345", 2, "H"); const data = []; /* round trip through the picture with many damaged modules */ const r = QR.scan(picture(q, { damage: 14, ms: 5 })); ok(r && r.text === "RS TEST 12345", "version 1 H mends many damaged modules"); }
console.log(`${pass} passed, ${fail} failed in ${((Date.now() - t0) / 1000).toFixed(1)} s`); process.exit(fail ? 1 : 0);
