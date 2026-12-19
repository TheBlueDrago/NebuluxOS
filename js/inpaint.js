// Nebulux OS: fill a part of a picture in from around it (Paint > Image > Fill the selection from around it).
// Good for taking away a small thing: a speck, a wire, a sign on a wall, a person far off on a beach.
// How: the hole is filled smoothly from the colors around it (on smaller and smaller copies of the picture, then back up),
// and then gets the same grain as its surroundings, so it doesn't look smeared. Only the hole changes.
// NX.inpaint(imageData, mask) - mask: a Uint8Array with 1 where to fill. Changes imageData in place. Returns how many dots it filled.
"use strict";
(function (root) {
  function inpaint(im, mask) {
    const W = im.width, H = im.height, d = im.data;
    // work only in a box around the hole, with room for the colors around it
    let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!n) return 0;
    const pad = Math.max(12, Math.round(Math.max(x1 - x0, y1 - y0) * 0.6));
    const bx = Math.max(0, x0 - pad), by = Math.max(0, y0 - pad), bw = Math.min(W, x1 + pad + 1) - bx, bh = Math.min(H, y1 + pad + 1) - by;
    if (n === W * H) return 0; // nothing around it to fill from
    // level 0: colors and how sure we are of them (1 = a real dot, 0 = to fill)
    const lv = [{ w: bw, h: bh, c: new Float32Array(bw * bh * 3), k: new Float32Array(bw * bh) }];
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const i = y * bw + x, j = ((y + by) * W + x + bx) * 4; const known = mask[(y + by) * W + x + bx] ? 0 : 1; lv[0].k[i] = known; lv[0].c[i * 3] = d[j] * known; lv[0].c[i * 3 + 1] = d[j + 1] * known; lv[0].c[i * 3 + 2] = d[j + 2] * known; }
    // push: smaller and smaller, each dot the sure-weighted mean of four
    while (true) {
      const a = lv[lv.length - 1]; let gap = false; for (let i = 0; i < a.k.length; i++) if (a.k[i] < 1e-3) { gap = true; break; }
      if (!gap || (a.w <= 2 && a.h <= 2)) break;
      const w = Math.max(1, Math.ceil(a.w / 2)), h = Math.max(1, Math.ceil(a.h / 2)), b = { w, h, c: new Float32Array(w * h * 3), k: new Float32Array(w * h) };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, bl = 0, k = 0;
        for (let yy = y * 2; yy < Math.min(a.h, y * 2 + 2); yy++) for (let xx = x * 2; xx < Math.min(a.w, x * 2 + 2); xx++) { const i = yy * a.w + xx; r += a.c[i * 3]; g += a.c[i * 3 + 1]; bl += a.c[i * 3 + 2]; k += a.k[i]; }
        const o = y * w + x; b.k[o] = Math.min(1, k); if (k > 0) { b.c[o * 3] = r / k * b.k[o]; b.c[o * 3 + 1] = g / k * b.k[o]; b.c[o * 3 + 2] = bl / k * b.k[o]; } }
      lv.push(b);
    }
    // pull: back up; where a level isn't sure, it takes the smoother color from the level under it
    for (let l = lv.length - 2; l >= 0; l--) {
      const a = lv[l], b = lv[l + 1];
      for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
        const i = y * a.w + x, k = a.k[i]; if (k >= 1) continue;
        const fx = Math.min(b.w - 1, Math.max(0, (x + 0.5) / 2 - 0.5)), fy = Math.min(b.h - 1, Math.max(0, (y + 0.5) / 2 - 0.5)), X0 = Math.floor(fx), Y0 = Math.floor(fy), X1 = Math.min(b.w - 1, X0 + 1), Y1 = Math.min(b.h - 1, Y0 + 1), tx = fx - X0, ty = fy - Y0;
        let kk = 0; const cc = [0, 0, 0];
        for (const [xx, yy, wt] of [[X0, Y0, (1 - tx) * (1 - ty)], [X1, Y0, tx * (1 - ty)], [X0, Y1, (1 - tx) * ty], [X1, Y1, tx * ty]]) { const j = yy * b.w + xx, bk = b.k[j]; if (bk <= 0) continue; kk += wt * bk; for (let q = 0; q < 3; q++) cc[q] += wt * b.c[j * 3 + q]; }
        if (kk <= 0) continue; for (let q = 0; q < 3; q++) a.c[i * 3 + q] = a.c[i * 3 + q] + (1 - k) * cc[q] / kk; a.k[i] = 1;
      }
    }
    // smooth the filled part a little more (only the hole changes), so no blocks show
    const L = lv[0], C = L.c, hole = []; for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (mask[(y + by) * W + x + bx]) hole.push(y * bw + x);
    for (let it = 0; it < 40; it++) for (const i of hole) { const x = i % bw; let r = 0, g = 0, b = 0, m = 0;
      for (const j of [x > 0 ? i - 1 : -1, x < bw - 1 ? i + 1 : -1, i >= bw ? i - bw : -1, i < bw * (bh - 1) ? i + bw : -1]) if (j >= 0) { r += C[j * 3]; g += C[j * 3 + 1]; b += C[j * 3 + 2]; m++; }
      if (m) { C[i * 3] = r / m; C[i * 3 + 1] = g / m; C[i * 3 + 2] = b / m; } }
    // grain: how much the dots around the hole jump about, given to the filled part too
    let s = 0, sn = 0; const lum = (i) => 0.3 * C[i * 3] + 0.59 * C[i * 3 + 1] + 0.11 * C[i * 3 + 2];
    for (let y = 1; y < bh - 1; y++) for (let x = 1; x < bw - 1; x++) { const i = y * bw + x; if (mask[(y + by) * W + x + bx]) continue; let near = false; for (let dy = -6; dy <= 6 && !near; dy += 3) for (let dx = -6; dx <= 6; dx += 3) { const yy = y + by + dy, xx = x + bx + dx; if (yy >= 0 && yy < H && xx >= 0 && xx < W && mask[yy * W + xx]) { near = true; break; } }
      if (!near) continue; const m4 = (lum(i - 1) + lum(i + 1) + lum(i - bw) + lum(i + bw)) / 4, e = lum(i) - m4; s += e * e; sn++; }
    const grain = sn ? Math.min(40, Math.sqrt(s / sn) * 0.9) : 0;
    let seed = 1234567; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7320508;
    for (const i of hole) { const x = i % bw, y = (i - x) / bw, j = ((y + by) * W + x + bx) * 4, e = grain ? gauss() * grain : 0;
      d[j] = C[i * 3] + e; d[j + 1] = C[i * 3 + 1] + e; d[j + 2] = C[i * 3 + 2] + e; if (d[j + 3] < 255) d[j + 3] = 255; }
    return n;
  }

  const api = { inpaint };
  if (root && root.NX) root.NX.inpaint = inpaint;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : null);
