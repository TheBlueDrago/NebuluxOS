// Paint's Fill the selection from around it (js/inpaint.js), in plain Node with made-up pictures. node tests/inpaint.cjs
"use strict";
const { inpaint } = require("../js/inpaint.js");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok   " + m); } else { fail++; console.log("FAIL " + m + (x !== undefined ? " " + JSON.stringify(x) : "")); } };
const t0 = Date.now();
let seed = 5; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7320508;
function pic(W, H, f) { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = f(x, y), i = (y * W + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; } return { width: W, height: H, data: d }; }
function stats(im, sel) { let n = 0, s = [0, 0, 0], s2 = 0; const W = im.width; for (let y = 0; y < im.height; y++) for (let x = 0; x < W; x++) if (sel(x, y)) { const i = (y * W + x) * 4; n++; for (let q = 0; q < 3; q++) s[q] += im.data[i + q]; } const m = s.map((v) => v / n);
  for (let y = 0; y < im.height; y++) for (let x = 0; x < W; x++) if (sel(x, y)) { const i = (y * W + x) * 4; s2 += (im.data[i] - m[0]) ** 2; } return { m, sd: Math.sqrt(s2 / n), n }; }

// 1. a black spot on a sky that fades top to bottom: the spot becomes sky of the right shade
{ const W = 300, H = 200, sky = (x, y) => [90 + y * 0.6, 140 + y * 0.4, 230], spot = (x, y) => (x - 150) ** 2 + (y - 100) ** 2 <= 30 * 30;
  const im = pic(W, H, (x, y) => spot(x, y) ? [10, 10, 10] : sky(x, y)), before = im.data.slice(), M = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) M[y * W + x] = spot(x, y) ? 1 : 0;
  const t = Date.now(), n = inpaint(im, M); ok(n > 2700, "it fills the spot (" + n + " dots, " + (Date.now() - t) + " ms)");
  let worst = 0; for (let y = 72; y <= 128; y++) for (let x = 122; x <= 178; x++) if (spot(x, y)) { const i = (y * W + x) * 4, e = sky(x, y); worst = Math.max(worst, Math.abs(im.data[i] - e[0]), Math.abs(im.data[i + 1] - e[1]), Math.abs(im.data[i + 2] - e[2])); }
  ok(worst <= 14, "the spot becomes sky of the right shade (off by at most " + worst + ")");
  let same = true; for (let i = 0; i < W * H; i++) if (!M[i] && (im.data[i * 4] !== before[i * 4] || im.data[i * 4 + 2] !== before[i * 4 + 2])) { same = false; break; } ok(same, "nothing outside the spot changes"); }
// 2. a sign on a grainy wall: the patch gets the wall's grain, so it doesn't look smeared
{ const W = 320, H = 240, sign = (x, y) => x >= 120 && x < 200 && y >= 90 && y < 150; seed = 9;
  const im = pic(W, H, (x, y) => { const n = gauss() * 10; return sign(x, y) ? [250, 250, 30] : [150 + n, 120 + n, 100 + n]; }), M = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) M[y * W + x] = sign(x, y) ? 1 : 0;
  inpaint(im, M); const a = stats(im, sign), b = stats(im, (x, y) => !sign(x, y) && x > 80 && x < 240 && y > 50 && y < 190);
  ok(Math.abs(a.m[0] - b.m[0]) < 6 && Math.abs(a.m[2] - b.m[2]) < 6, "the patch is the wall's color", [a.m.map(Math.round), b.m.map(Math.round)]);
  ok(a.sd > b.sd * 0.5 && a.sd < b.sd * 1.6, "and has about the same grain (" + a.sd.toFixed(1) + " vs " + b.sd.toFixed(1) + ")"); }
// 3. a thin wire across a picture with two colors: each side keeps its own color
{ const W = 300, H = 200, wire = (x, y) => Math.abs(y - (60 + x * 0.25)) < 2.5, left = (x) => x < 150;
  const im = pic(W, H, (x, y) => wire(x, y) ? [0, 0, 0] : left(x) ? [200, 60, 60] : [60, 60, 200]), M = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) M[y * W + x] = wire(x, y) ? 1 : 0;
  inpaint(im, M); const i1 = (Math.round(60 + 50 * 0.25) * W + 50) * 4, i2 = (Math.round(60 + 250 * 0.25) * W + 250) * 4;
  ok(im.data[i1] > 180 && im.data[i1 + 2] < 80 && im.data[i2 + 2] > 180 && im.data[i2] < 80, "a thin wire goes, each side keeps its color", [Array.from(im.data.slice(i1, i1 + 3)), Array.from(im.data.slice(i2, i2 + 3))]); }
// 4. a big hole in a big picture stays quick
{ const W = 2400, H = 1600, hole = (x, y) => x >= 900 && x < 1500 && y >= 500 && y < 1100; const im = pic(W, H, (x, y) => [x / 10, 100, y / 8]), M = new Uint8Array(W * H); for (let y = 500; y < 1100; y++) for (let x = 900; x < 1500; x++) M[y * W + x] = 1;
  const t = Date.now(); inpaint(im, M); const ms = Date.now() - t; ok(ms < 3000, "a 600 x 600 hole in a 2400 x 1600 picture is quick (" + ms + " ms)");
  const i = (800 * W + 1200) * 4; ok(Math.abs(im.data[i] - 120) < 25 && Math.abs(im.data[i + 2] - 100) < 25, "and its middle blends what's around it", Array.from(im.data.slice(i, i + 3))); }
// 5. edge cases
{ const im = pic(10, 10, () => [1, 2, 3]); ok(inpaint(im, new Uint8Array(100)) === 0, "nothing to fill: nothing changes"); ok(inpaint(im, new Uint8Array(100).fill(1)) === 0, "everything picked: nothing to fill from, nothing changes"); }

console.log(pass + " passed, " + fail + " failed in " + ((Date.now() - t0) / 1000).toFixed(1) + " s"); process.exitCode = fail ? 1 : 0;
