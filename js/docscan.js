// Scanning a page with the camera (5.0.4): finds the page's four corners in a photo, straightens it into a flat
// rectangle, and cleans it up (whiter paper, darker writing). No screen work in here, so it can be checked on its own
// (tests/docscan.cjs). The Camera's Document mode uses it.
"use strict";
(function () {
  // where (u, v) on the flat page lands in the photo: a homography from four points to four points
  function homography(src, dst) {
    const A = [];
    for (let i = 0; i < 4; i++) { const [u, v] = src[i], [x, y] = dst[i]; A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x], [0, 0, 0, u, v, 1, -u * y, -v * y, y]); }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) return null; [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
    }
    const h = A.map((r, i) => r[8] / r[i]);
    return (u, v) => { const z = h[6] * u + h[7] * v + 1; return [(h[0] * u + h[1] * v + h[2]) / z, (h[3] * u + h[4] * v + h[5]) / z]; };
  }

  // the page: the biggest light shape that stands out from what is around it. Corners are given as fractions (0..1)
  // of the picture, top-left, top-right, bottom-right, bottom-left. Returns null when no page stands out.
  function findPage(img) {
    const { width: W0, height: H0, data } = img, k = Math.min(1, 240 / Math.max(W0, H0)), w = Math.max(8, Math.round(W0 * k)), h = Math.max(8, Math.round(H0 * k)), g = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // a small gray copy (each spot is the average of its area)
      const x0 = Math.floor(x / k), x1 = Math.max(x0 + 1, Math.floor((x + 1) / k)), y0 = Math.floor(y / k), y1 = Math.max(y0 + 1, Math.floor((y + 1) / k)); let s = 0, n = 0;
      for (let yy = y0; yy < y1 && yy < H0; yy += 2) for (let xx = x0; xx < x1 && xx < W0; xx += 2) { const i = (yy * W0 + xx) * 4; s += data[i] * .3 + data[i + 1] * .59 + data[i + 2] * .11; n++; }
      g[y * w + x] = n ? s / n : 0;
    }
    // light and dark split where the two groups are most different (Otsu)
    const hist = new Float64Array(256); for (const v of g) hist[Math.min(255, v | 0)]++;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0, sB = 0, best = 0, cut = 128; for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = g.length - wB; if (!wF) break; sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > best) { best = v; cut = t; } }
    // the biggest light patch (4-connected)
    const lab = new Int32Array(w * h).fill(-1); let top = null, topN = 0; const st = [];
    for (let s0 = 0; s0 < g.length; s0++) {
      if (lab[s0] !== -1 || g[s0] <= cut) continue; lab[s0] = s0; st.push(s0); const P = [];
      while (st.length) { const p = st.pop(); P.push(p); const x = p % w, y = (p / w) | 0;
        if (x > 0 && lab[p - 1] === -1 && g[p - 1] > cut) { lab[p - 1] = s0; st.push(p - 1); } if (x < w - 1 && lab[p + 1] === -1 && g[p + 1] > cut) { lab[p + 1] = s0; st.push(p + 1); }
        if (y > 0 && lab[p - w] === -1 && g[p - w] > cut) { lab[p - w] = s0; st.push(p - w); } if (y < h - 1 && lab[p + w] === -1 && g[p + w] > cut) { lab[p + w] = s0; st.push(p + w); } }
      if (P.length > topN) { topN = P.length; top = P; }
    }
    if (!top || topN < w * h * .12 || topN > w * h * .97) return null; // too small to be the page, or the whole picture
    // its corners: the points furthest along each diagonal
    let c = [[0, 0, Infinity], [0, 0, -Infinity], [0, 0, -Infinity], [0, 0, Infinity]];
    for (const p of top) { const x = p % w + .5, y = ((p / w) | 0) + .5, a = x + y, b = x - y;
      if (a < c[0][2]) c[0] = [x, y, a]; if (b > c[1][2]) c[1] = [x, y, b]; if (a > c[2][2]) c[2] = [x, y, a]; if (b < c[3][2]) c[3] = [x, y, b]; }
    // a hair inside the edge, so none of the table shows along the scan's sides
    const cx = (c[0][0] + c[1][0] + c[2][0] + c[3][0]) / 4, cy = (c[0][1] + c[1][1] + c[2][1] + c[3][1]) / 4; c = c.map(([x, y, z]) => [x + (cx - x) * .012, y + (cy - y) * .012, z]);
    const Q = c.map(([x, y]) => [x / w, y / h]), area = Math.abs(Q.reduce((s, p, i) => { const q = Q[(i + 1) % 4]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    if (area < .1) return null;
    // the page's own light against what is around it: if they are close, it is not a page on a table
    let inS = 0, inN = 0, outS = 0, outN = 0; for (let i = 0; i < g.length; i++) { if (lab[i] === top[0]) { inS += g[i]; inN++; } else { outS += g[i]; outN++; } }
    if (outN && inS / inN - outS / outN < 25) return null;
    return Q;
  }

  // the page's real shape (so letters keep theirs): worked out from how the camera sees the four corners, taking the
  // middle of the picture as where the lens points (Zhang and He, whiteboard scanning). When the page is seen nearly
  // straight on that can't be worked out, and the sides' lengths are used.
  function shape(P, W, H) {
    const u0 = W / 2, v0 = H / 2, m = [P[0], P[1], P[3], P[2]].map(([x, y]) => [x, y, 1]); // TL, TR, BL, BR
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const k2 = dot(cross(m[0], m[3]), m[2]) / dot(cross(m[1], m[3]), m[2]), k3 = dot(cross(m[0], m[3]), m[1]) / dot(cross(m[2], m[3]), m[1]);
    const n2 = m[1].map((v, i) => k2 * v - m[0][i]), n3 = m[2].map((v, i) => k3 * v - m[0][i]);
    let f2 = Math.abs(n2[2] * n3[2]) < 1e-9 ? NaN : -((n2[0] * n3[0] - (n2[0] * n3[2] + n2[2] * n3[0]) * u0 + n2[2] * n3[2] * u0 * u0) + (n2[1] * n3[1] - (n2[1] * n3[2] + n2[2] * n3[1]) * v0 + n2[2] * n3[2] * v0 * v0)) / (n2[2] * n3[2]);
    // with two sides seen parallel the lens can't be worked out: a usual camera's (about 70 degrees across) is taken then
    const par = (a, b, c, d) => { const u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]]; return Math.abs(u[0] * v[1] - u[1] * v[0]) / (Math.hypot(...u) * Math.hypot(...v)) < .035; };
    if (par(P[0], P[1], P[3], P[2]) || par(P[0], P[3], P[1], P[2]) || !(f2 > 0) || Math.sqrt(f2) < Math.max(W, H) * .3 || Math.sqrt(f2) > Math.max(W, H) * 6) f2 = Math.pow(Math.max(W, H) * .75, 2);
    const q = (n) => { const a = (n[0] - u0 * n[2]) / Math.sqrt(f2), b = (n[1] - v0 * n[2]) / Math.sqrt(f2); return a * a + b * b + n[2] * n[2]; };
    const r = Math.sqrt(q(n2) / q(n3)); return isFinite(r) && r > .1 && r < 10 ? r : null;
  }
  function pageSize(quad, W, H, most) {
    const P = quad.map(([x, y]) => [x * W, y * H]), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let w = Math.max(d(P[0], P[1]), d(P[3], P[2])), h = Math.max(d(P[0], P[3]), d(P[1], P[2]));
    const r = shape(P, W, H); if (r) { if (w / h > r) h = w / r; else w = h * r; } // keep the bigger side, give the other the real shape
    const s = Math.min(1, (most || 2400) / Math.max(w, h));
    return [Math.max(16, Math.round(w * s)), Math.max(16, Math.round(h * s))];
  }

  // a flat page from the photo: out is { width, height, data } to fill (ImageData), quad as from findPage
  function straighten(img, quad, out) {
    const { width: W, height: H, data: S } = img, { width: w, height: h, data: D } = out;
    const T = homography([[0, 0], [w, 0], [w, h], [0, h]], quad.map(([x, y]) => [x * W, y * H])); if (!T) return false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [sx, sy] = T(x + .5, y + .5), fx = Math.min(W - 1.001, Math.max(0, sx - .5)), fy = Math.min(H - 1.001, Math.max(0, sy - .5)), x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, o = (y * w + x) * 4;
      const i00 = (y0 * W + x0) * 4, i10 = i00 + 4, i01 = i00 + W * 4, i11 = i01 + 4;
      for (let c = 0; c < 3; c++) D[o + c] = (S[i00 + c] * (1 - ax) + S[i10 + c] * ax) * (1 - ay) + (S[i01 + c] * (1 - ax) + S[i11 + c] * ax) * ay;
      D[o + 3] = 255;
    }
    return true;
  }

  // "clean": the paper made white and even (shadows taken out), the ink kept in its colors. "bw": black writing on
  // white. "photo": as it was.
  function clean(out, how) {
    if (how === "photo") return out;
    const { width: w, height: h, data: D } = out, n = w * h, gray = new Float32Array(n);
    for (let i = 0; i < n; i++) gray[i] = D[i * 4] * .3 + D[i * 4 + 1] * .59 + D[i * 4 + 2] * .11;
    // the paper's own light around each spot: the brightest nearby, smoothed (a big window, on a small copy)
    const s = Math.max(1, Math.round(Math.max(w, h) / 64)), bw = Math.ceil(w / s), bh = Math.ceil(h / s), B = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let m = 0; for (let yy = y * s; yy < Math.min(h, y * s + s); yy++) for (let xx = x * s; xx < Math.min(w, x * s + s); xx++) if (gray[yy * w + xx] > m) m = gray[yy * w + xx]; B[y * bw + x] = m; }
    const blur = (A, r) => { const T = new Float32Array(A.length); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let t = 0, c = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < bw) { t += A[y * bw + xx]; c++; } } T[y * bw + x] = t / c; }
      const O = new Float32Array(A.length); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let t = 0, c = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < bh) { t += T[yy * bw + x]; c++; } } O[y * bw + x] = t / c; } return O; };
    // the brightest nearby first spreads over writing (so letters don't count as paper), then is smoothed
    const grow = (A) => { const O = new Float32Array(A.length); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let m = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < bw && yy < bh && A[yy * bw + xx] > m) m = A[yy * bw + xx]; } O[y * bw + x] = m; } return O; };
    const L = blur(grow(B), 2);
    const at = (x, y) => { const fx = Math.min(bw - 1, Math.max(0, x / s - .5)), fy = Math.min(bh - 1, Math.max(0, y / s - .5)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      return (L[y0 * bw + x0] * (1 - ax) + L[y0 * bw + x1] * ax) * (1 - ay) + (L[y1 * bw + x0] * (1 - ax) + L[y1 * bw + x1] * ax) * ay; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, o = i * 4, p = Math.max(24, at(x, y)), k = 255 / p;
      if (how === "bw") { const v = Math.min(1, gray[i] * k / 255), t = v > .82 ? 255 : v < .45 ? 0 : (v - .45) / .37 * 255; D[o] = D[o + 1] = D[o + 2] = t; }
      else for (let c = 0; c < 3; c++) { const v = Math.min(1, D[o + c] * k / 255); D[o + c] = v > .9 ? 255 : Math.pow(v / .9, 1.6) * 255; }
    }
    return out;
  }

  const api = { findPage, pageSize, straighten, clean, homography };
  if (typeof NX !== "undefined") NX.docScan = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
