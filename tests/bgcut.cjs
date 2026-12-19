// Paint's Take out the background (js/bgcut.js), in plain Node with made-up pictures. node tests/bgcut.cjs
"use strict";
const { bgCut } = require("../js/bgcut.js");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok   " + m); } else { fail++; console.log("FAIL " + m + (x !== undefined ? " " + JSON.stringify(x) : "")); } };
const t0 = Date.now();
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => { let s = 0; for (let k = 0; k < 6; k++) s += rnd(); return (s - 3) / Math.sqrt(0.5); };

// draw(x, y) -> [r, g, b, a]; inside(x, y) -> true for the thing that should stay; edge = dots near the line are not judged
function pic(W, H, draw) { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = draw(x, y), i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3] == null ? 255 : c[3]; } return { width: W, height: H, data: d }; }
function judge(name, im, inside, edge = 4, want = { keep: 0.98, gone: 0.97 }) {
  const t = Date.now(), m = bgCut(im), ms = Date.now() - t; if (!m) { ok(false, name + ": something is found"); return; }
  const W = im.width, H = im.height; let kin = 0, nin = 0, gout = 0, nout = 0;
  const far = (x, y, v) => { for (let dy = -edge; dy <= edge; dy += edge) for (let dx = -edge; dx <= edge; dx += edge) { const xx = Math.min(W - 1, Math.max(0, x + dx)), yy = Math.min(H - 1, Math.max(0, y + dy)); if (inside(xx, yy) !== v) return false; } return true; };
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const v = inside(x, y); if (!far(x, y, v)) continue; const a = m[y * W + x]; if (v) { nin++; if (a > 200) kin++; } else { nout++; if (a < 50) gout++; } }
  const k = kin / nin, g = gout / nout;
  ok(k >= want.keep, name + ": the thing stays (" + (k * 100).toFixed(1) + "%)"); ok(g >= want.gone, name + ": the background goes (" + (g * 100).toFixed(1) + "%, " + ms + " ms)");
  return m;
}
const circle = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

// 1. a red ball on white
{ const W = 400, H = 300, inn = circle(200, 150, 80); const m = judge("red ball on white", pic(W, H, (x, y) => inn(x, y) ? [220, 40, 40] : [255, 255, 255]), inn);
  let soft = 0; for (let x = 100; x < 300; x++) { const a = m[150 * W + x]; if (a > 10 && a < 245) soft++; } ok(soft >= 2 && soft <= 14, "its edge is soft, not jagged (" + soft + " dots)"); }
// 2. a dark box in front of a sky that fades from blue to white
{ const W = 400, H = 300, inn = (x, y) => x >= 140 && x < 260 && y >= 90 && y < 230; judge("box in front of a fading sky", pic(W, H, (x, y) => inn(x, y) ? [40, 50, 70] : [120 + y * 0.45, 170 + y * 0.28, 245]), inn); }
// 3. an orange blob on a grainy gray wall
{ const W = 400, H = 300, inn = circle(210, 160, 70); judge("orange blob on a grainy wall", pic(W, H, (x, y) => { const n = gauss() * 9; return inn(x, y) ? [235 + n, 140 + n, 30 + n] : [128 + n, 128 + n, 132 + n]; }), inn, 5); }
// 4. a person-like shape standing on the bottom edge
{ const W = 300, H = 400, inn = (x, y) => (x >= 100 && x < 200 && y >= 170) || circle(150, 120, 45)(x, y); judge("a shape that touches the bottom edge", pic(W, H, (x, y) => inn(x, y) ? [60, 90, 160] : [235, 230, 220]), inn); }
// 5. a mug with a soft shadow on the table
{ const W = 400, H = 300, inn = (x, y) => x >= 160 && x < 240 && y >= 100 && y < 210;
  judge("a mug with a soft shadow", pic(W, H, (x, y) => { if (inn(x, y)) return [200, 60, 120]; const s = Math.max(0, 1 - Math.hypot((x - 215) / 70, (y - 215) / 18)); const v = 240 - s * 55; return [v, v, v - 4]; }), inn, 6, { keep: 0.98, gone: 0.95 }); }
// 6. a striped shirt: lots of edges inside the thing, all kept
{ const W = 400, H = 300, inn = (x, y) => x >= 120 && x < 280 && y >= 60 && y < 250; judge("a striped thing", pic(W, H, (x, y) => inn(x, y) ? (Math.floor(y / 8) % 2 ? [250, 250, 250] : [20, 30, 120]) : [200, 225, 200]), inn); }
// 7. a gray thing on a slightly lighter gray (low contrast, but a clear line)
{ const W = 400, H = 300, inn = circle(200, 150, 90); judge("gray on lighter gray", pic(W, H, (x, y) => inn(x, y) ? [150, 150, 150] : [196, 196, 196]), inn); }
// 8. only background: nothing to keep
ok(bgCut(pic(300, 200, (x, y) => [100 + x * 0.3, 120, 140])) === null, "a picture that is all background gives nothing (and Paint says so)");
// 9. a picture that already has see-through parts
{ const W = 300, H = 300, inn = circle(150, 150, 60); judge("already see-through around it", pic(W, H, (x, y) => inn(x, y) ? [30, 160, 90, 255] : [0, 0, 0, 0]), inn); }
// 10. a big photo-sized picture stays quick
{ const W = 3000, H = 2000, inn = circle(1500, 1000, 600), t = Date.now(); const m = bgCut(pic(W, H, (x, y) => inn(x, y) ? [210, 180, 40] : [70 + y * 0.05, 90, 120]));
  const ms = Date.now() - t; ok(m && m.length === W * H, "a 3000 x 2000 picture gives a full-size answer"); ok(ms < 4000, "and is quick (" + ms + " ms)"); ok(m[1000 * W + 1500] > 240 && m[50 * W + 50] < 10, "the middle stays, the corner goes"); }
// 11. two things on one background both stay
{ const W = 500, H = 300, a = circle(140, 150, 70), b = circle(360, 150, 60), inn = (x, y) => a(x, y) || b(x, y); judge("two things", pic(W, H, (x, y) => a(x, y) ? [30, 30, 200] : b(x, y) ? [200, 120, 0] : [245, 245, 240]), inn); }

// 12. a busy picture with no clear background: it says so instead of keeping nearly everything
{ seed = 11; const im = pic(400, 300, (x, y) => { const k = (Math.floor(x / 9) * 7 + Math.floor(y / 11) * 13) % 5; return [[200, 40, 40], [40, 160, 60], [30, 60, 200], [230, 210, 40], [20, 20, 20]][k]; });
  ok(bgCut(im) === null, "a busy picture with no clear background gives nothing (Paint and Photos say why)"); }
console.log(pass + " passed, " + fail + " failed in " + ((Date.now() - t0) / 1000).toFixed(1) + " s"); process.exitCode = fail ? 1 : 0;
