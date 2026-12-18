// The page scanner (js/docscan.js) on made-up photos: a page on a table, at an angle, in uneven light.
// node tests/docscan.cjs (no browser needed)
const D = require("../js/docscan.js");
let failed = 0, passed = 0;
const ok = (c, m, x) => { if (c) passed++; else { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } };
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// a photo W x H: a table, the page with lines of writing at quad (pixels), light falling off to one side
function photo(W, H, quad, o = {}) {
  const d = new Uint8ClampedArray(W * H * 4), T = D.homography(quad, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [u, v] = T(x + .5, y + .5), light = 1 - (o.shade || 0) * (x / W), i = (y * W + x) * 4; let r, g, b;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) { // paper, and writing: lines between 15% and 85% of the width
      const row = (v - .1) * 20, ink = v > .1 && v < .9 && row - Math.floor(row) < .3 && u > .12 && u < .88 && Math.sin(u * 90 + Math.floor(row)) > -.3;
      [r, g, b] = ink ? (o.blue ? [30, 50, 160] : [35, 35, 40]) : [235, 232, 225];
    } else [r, g, b] = o.table || [92, 70, 52];
    const n = (rnd() - .5) * 16; d[i] = r * light + n; d[i + 1] = g * light + n; d[i + 2] = b * light + n; d[i + 3] = 255;
  }
  return { width: W, height: H, data: d };
}
const near = (Q, quad, W, H, tol) => Q && Q.every(([x, y], k) => Math.hypot(x * W - quad[k][0], y * H - quad[k][1]) < tol);
const cases = [
  ["straight on", 640, 480, [[160, 60], [480, 60], [480, 430], [160, 430]]],
  ["turned a little", 640, 480, [[190, 50], [470, 90], [430, 440], [140, 400]]],
  ["seen at an angle", 640, 480, [[220, 80], [420, 80], [520, 440], [120, 440]]],
  ["in a shadow", 640, 480, [[150, 70], [490, 60], [500, 420], [140, 430]], { shade: .45 }],
  ["on a light gray desk", 800, 600, [[200, 100], [600, 120], [580, 560], [180, 540]], { table: [150, 150, 155] }],
  ["big in the picture", 640, 480, [[40, 20], [600, 30], [610, 460], [30, 450]]],
];
for (const [name, W, H, quad, o] of cases) {
  const img = photo(W, H, quad, o), Q = D.findPage(img);
  ok(near(Q, quad, W, H, Math.max(W, H) * .035), "finds the page: " + name, Q && Q.map(([x, y]) => [Math.round(x * W), Math.round(y * H)]));
}
// nothing to find: an even table, and a picture that is all paper
{ const W = 320, H = 240, d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < d.length; i += 4) { const n = rnd() * 20; d[i] = 90 + n; d[i + 1] = 70 + n; d[i + 2] = 50 + n; d[i + 3] = 255; }
  ok(D.findPage({ width: W, height: H, data: d }) === null, "an empty table has no page"); }
{ const img = photo(320, 240, [[-10, -10], [330, -10], [330, 250], [-10, 250]]), Q = D.findPage(img); ok(Q === null || Q.every(([x, y]) => (x < .04 || x > .96) && (y < .04 || y > .96)), "a picture that is all paper: the whole picture", Q); }
// a sheet of A4 (210 x 297) leaning back, as a camera with its lens in the middle of the picture sees it
const camera = (W, H, f, tilt, turn, dist) => [[-105, -148.5], [105, -148.5], [105, 148.5], [-105, 148.5]].map(([X, Y]) => {
  const c = Math.cos(turn), s = Math.sin(turn), x1 = X * c - Y * s, y1 = X * s + Y * c, y2 = y1 * Math.cos(tilt), z2 = dist + y1 * Math.sin(tilt); return [W / 2 + f * x1 / z2, H / 2 + f * y2 / z2]; });
for (const [tilt, turn] of [[0, 0], [.5, 0], [.7, .2], [.35, -.3]]) {
  const W = 1280, H = 960, quad = camera(W, H, 1000, tilt, turn, 520), [w, h] = D.pageSize(quad.map(([x, y]) => [x / W, y / H]), W, H, 3000);
  ok(Math.abs(w / h - 210 / 297) < .05, "an A4 page leaning back " + Math.round(tilt * 57) + " degrees, turned " + Math.round(turn * 57) + ", comes out A4 shaped", (w / h).toFixed(3));
}

// straightening: a page seen at an angle comes out as a rectangle with even lines of writing
{ const W = 640, H = 480, quad = [[220, 80], [420, 80], [520, 440], [120, 440]], img = photo(W, H, quad), Q = quad.map(([x, y]) => [x / W, y / H]);
  const [w, h] = D.pageSize(Q, W, H, 1200); ok(w > 150 && h > 150, "the flat page has a size", [w, h]);
  const out = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; ok(D.straighten(img, Q, out), "straightens");
  const at = (x, y) => out.data[(Math.round(y * (h - 1)) * w + Math.round(x * (w - 1))) * 4];
  ok(at(.04, .5) > 180 && at(.96, .5) > 180 && at(.5, .03) > 180 && at(.5, .97) > 180, "its edges are paper, not table", [at(.04, .5), at(.96, .5), at(.5, .03), at(.5, .97)]);
  // a line of writing is straight across: the dark rows are the same on the left and the right
  const darkRows = (u) => { const L = []; for (let y = 0; y < h; y++) if (out.data[(y * w + Math.round(u * w)) * 4] < 120) L.push(y); return L; };
  const a = darkRows(.3), b = darkRows(.7), firstA = a[0], firstB = b[0];
  ok(a.length > 5 && b.length > 5 && Math.abs(firstA - firstB) <= Math.max(3, h * .012), "lines of writing come out level", [firstA, firstB]);
  // cleaning: paper white, writing dark, even in a shadow
  const img2 = photo(W, H, quad, { shade: .5 }), out2 = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; D.straighten(img2, Q, out2);
  const before = [out2.data[(Math.round(h * .05) * w + Math.round(w * .06)) * 4], out2.data[(Math.round(h * .05) * w + Math.round(w * .94)) * 4]];
  D.clean(out2, "clean");
  const P = (x, y) => out2.data[(Math.round(y * (h - 1)) * w + Math.round(x * (w - 1))) * 4];
  ok(Math.abs(before[0] - before[1]) > 25, "(the shadow is there before cleaning)", before);
  ok(P(.06, .05) > 245 && P(.94, .05) > 245, "cleaning makes the paper white on both sides, shadow or not", [P(.06, .05), P(.94, .05)]);
  let ink = 0, inkDark = 0; for (let y = 0; y < h; y++) for (let x = Math.round(w * .2); x < w * .8; x++) { const o = (y * w + x) * 4; if (out2.data[o] < 200) { ink++; if (out2.data[o] < 90) inkDark++; } }
  ok(ink > 100 && inkDark / ink > .5, "and the writing stays dark", [ink, inkDark]);
  const out3 = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; D.straighten(photo(W, H, quad, { blue: 1 }), Q, out3); D.clean(out3, "clean");
  let blue = 0; for (let i = 0; i < out3.data.length; i += 4) if (out3.data[i + 2] > out3.data[i] + 60) blue++; ok(blue > 100, "Clean keeps blue ink blue", blue);
  D.clean(out3, "bw"); let mid = 0; for (let i = 0; i < out3.data.length; i += 4) if (out3.data[i] > 60 && out3.data[i] < 200) mid++; ok(mid / (w * h) < .05, "Black and white is mostly pure black and white", mid / (w * h));
}
console.log(failed ? `${passed} passed, ${failed} failed` : `all ${passed} passed`); process.exit(failed ? 1 : 0);
