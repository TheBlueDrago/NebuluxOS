// node tests/collage.cjs: where each picture goes in a collage (js/collage.js)
"use strict";
const { layout, cover, SIZES } = require("../js/collage.js");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL " + m, x !== undefined ? JSON.stringify(x) : ""); } };
for (const [shape, [W, H]] of Object.entries(SIZES)) for (const mode of ["grid", "big", "row", "col"]) for (let n = 2; n <= 9; n++) for (const gap of [0, 16]) {
  const R = layout(n, W, H, mode, gap), tag = shape + " " + mode + " " + n + " gap " + gap;
  ok(R.length === n, tag + ": one box for each picture", R.length);
  ok(R.every((r) => r.x >= gap - 1 && r.y >= gap - 1 && r.x + r.w <= W - gap + 1 && r.y + r.h <= H - gap + 1 && r.w > 20 && r.h > 20), tag + ": every box is inside, away from the edge", R);
  let over = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = R[i], b = R[j], ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (ix > 1 && iy > 1) over++; }
  ok(over === 0, tag + ": no two boxes cover each other");
  const area = R.reduce((s, r) => s + r.w * r.h, 0), inner = (W - 2 * gap) * (H - 2 * gap);
  ok(area / inner > (gap ? 0.9 : 0.995), tag + ": the boxes fill the collage, with no empty places", (area / inner).toFixed(3));
}
ok(layout(1, 1000, 1000, "grid", 10).length === 1 && layout(1, 1000, 1000, "grid", 10)[0].w === 980, "one picture fills it");
ok(layout(20, 1000, 1000, "grid", 0).length === 9, "at most nine");
{ const R = layout(5, 2400, 1350, "big", 0); ok(R[0].w > R[1].w * 1.9 && R[0].h === 1350, "One big on a wide shape: the first takes two thirds, on the left", R); }
{ const R = layout(4, 1350, 2400, "big", 0); ok(R[0].h > R[1].h * 1.9 && R[0].w === 1350, "One big on a tall shape: the first is on top", R); }
{ const R = layout(5, 2048, 2048, "grid", 0); const rows = [...new Set(R.map((r) => r.y))]; ok(rows.length === 2, "five in a grid make two rows", R); }
{ const c = cover(4000, 3000, 500, 500); ok(Math.abs(c.sw - 3000) < 1 && Math.abs(c.sh - 3000) < 1 && Math.abs(c.sx - 500) < 1 && c.sy === 0, "a wide picture in a square box: the middle is used", c); }
{ const c = cover(3000, 4000, 500, 500); ok(c.sw === 3000 && Math.abs(c.sh - 3000) < 1 && Math.abs(c.sy - 400) < 1, "a tall picture in a square box: a bit above the middle (where faces are)", c); }
{ const c = cover(100, 100, 300, 150); ok(c.sx >= 0 && c.sy >= 0 && c.sx + c.sw <= 100.01 && c.sy + c.sh <= 100.01 && Math.abs(c.sw / c.sh - 2) < 0.01, "a small picture is made bigger and keeps its shape", c); }
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
