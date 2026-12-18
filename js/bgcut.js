// Nebulux OS: take the background out of a picture (Paint > Image > Take out the background), on the computer, no internet.
// How: the colors along the picture's edges are the background. From there it spreads inward, step by step, as long as
// the color changes only a little (so a sky that fades, a shadow or a grainy wall still count as background).
// What it can't reach without crossing a clear edge is the thing in the picture. Its edge is made soft, not jagged.
// NX.bgCut(imageData) -> a Uint8ClampedArray with one see-through value per dot (0 = gone, 255 = kept), or null if
// the whole picture looks like background. It works on any size: big pictures are judged on a smaller copy.
"use strict";
(function (root) {
  const MAXSIDE = 1000, CAP = 120;

  function shrink(d, W, H, k) { // average k x k blocks (alpha counts: see-through dots are background)
    const w = Math.max(1, Math.floor(W / k)), h = Math.max(1, Math.floor(H / k)), o = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y * k; yy < Math.min(H, y * k + k); yy++) for (let xx = x * k; xx < Math.min(W, x * k + k); xx++) { const i = (yy * W + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3]; n++; }
      const j = (y * w + x) * 4; o[j] = r / n; o[j + 1] = g / n; o[j + 2] = b / n; o[j + 3] = a / n;
    }
    return { d: o, w, h };
  }

  // a few colors that make up the edges (k-means); each with how much of the edge it covers
  function edgeColors(d, W, H) {
    const P = [], add = (x, y) => { const i = (y * W + x) * 4; if (d[i + 3] > 127) P.push([d[i], d[i + 1], d[i + 2], y * W + x]); };
    for (let x = 0; x < W; x++) { add(x, 0); add(x, H - 1); } for (let y = 1; y < H - 1; y++) { add(0, y); add(W - 1, y); }
    if (!P.length) return { C: [], P };
    let C = [P[0], P[Math.floor(P.length / 3)], P[Math.floor(P.length * 2 / 3)], P[P.length - 1]].map((p) => p.slice(0, 3));
    const lab = new Int8Array(P.length);
    for (let it = 0; it < 12; it++) {
      const S = C.map(() => [0, 0, 0, 0]);
      for (let i = 0; i < P.length; i++) { let best = 0, bd = 1e9; for (let c = 0; c < C.length; c++) { const e = dist(P[i], C[c]); if (e < bd) { bd = e; best = c; } } lab[i] = best; const s = S[best]; s[0] += P[i][0]; s[1] += P[i][1]; s[2] += P[i][2]; s[3]++; }
      C = C.map((c, k) => S[k][3] ? [S[k][0] / S[k][3], S[k][1] / S[k][3], S[k][2] / S[k][3]] : c);
    }
    const share = C.map(() => 0); for (let i = 0; i < P.length; i++) share[lab[i]]++;
    return { C: C.map((c, k) => ({ c, share: share[k] / P.length })), P, lab };
  }
  function dist(a, b) { const r = a[0] - b[0], g = a[1] - b[1], bb = a[2] - b[2]; return Math.sqrt(0.30 * r * r + 0.59 * g * g + 0.11 * bb * bb) * 1.25; }

  // the mask on a picture of at most MAXSIDE: 0..255
  function mask(d, W, H) {
    const N = W * H, E = edgeColors(d, W, H);
    // how grainy the background is: the typical step between neighbors along the edges
    const steps = []; for (let x = 1; x < W; x++) for (const y of [0, H - 1]) { const i = (y * W + x) * 4, j = i - 4; steps.push(dist([d[i], d[i + 1], d[i + 2]], [d[j], d[j + 1], d[j + 2]])); }
    for (let y = 1; y < H; y++) for (const x of [0, W - 1]) { const i = (y * W + x) * 4, j = i - W * 4; steps.push(dist([d[i], d[i + 1], d[i + 2]], [d[j], d[j + 1], d[j + 2]])); }
    steps.sort((a, b) => a - b); const noise = Math.min(22, steps.length ? steps[Math.floor(steps.length * 0.7)] : 0);
    // where to start: edge dots of the colors that cover a fair part of the edge (a thing that touches the edge is not background)
    const main = E.C.filter((k) => k.share >= 0.12), dist0 = new Float32Array(N).fill(1e9), seeds = [];
    const near = (i) => { const p = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; let m = 1e9; for (const k of main) m = Math.min(m, dist(p, k.c)); return m; };
    for (let i = 0; i < N; i++) if (d[i * 4 + 3] < 128) { dist0[i] = 0; seeds.push(i); } // already see-through
    for (let k = 0; k < E.P.length; k++) { const i = E.P[k][3]; if (dist0[i] && near(i) <= 14 + noise * 1.5) { dist0[i] = 0; seeds.push(i); } }
    if (!seeds.length) return null;
    // spread (Dijkstra with buckets): each step costs how much the color changes beyond the graininess,
    // plus a little for being far from every edge color, so a slow fade can't creep all the way into the thing
    const B = []; for (let k = 0; k <= CAP; k++) B.push([]);
    for (const i of seeds) B[0].push(i);
    const fin = new Uint8Array(N);
    for (let b = 0; b <= CAP; b++) {
      const q = B[b];
      for (let n = 0; n < q.length; n++) {
        const i = q[n]; if (fin[i] || dist0[i] < b) continue; fin[i] = 1;
        const x = i % W, ci = i * 4, pr = d[ci], pg = d[ci + 1], pb = d[ci + 2];
        for (let s = 0; s < 4; s++) {
          let j; if (s === 0) { if (x === 0) continue; j = i - 1; } else if (s === 1) { if (x === W - 1) continue; j = i + 1; } else if (s === 2) { if (i < W) continue; j = i - W; } else { if (i >= N - W) continue; j = i + W; }
          if (fin[j]) continue;
          const cj = j * 4; let c;
          if (d[cj + 3] < 128) c = 0;
          else { const r = d[cj] - pr, g = d[cj + 1] - pg, bb = d[cj + 2] - pb, step = Math.sqrt(0.30 * r * r + 0.59 * g * g + 0.11 * bb * bb) * 1.25; c = Math.max(0, step - noise - 2) * 1.6 + Math.max(0, near(j) - 40 - noise * 2) * 0.05; }
          const nd = b + Math.round(c); if (nd < dist0[j] && nd <= CAP) { dist0[j] = nd; B[nd].push(j); }
        }
      }
      B[b] = null;
    }
    // into a mask with a soft edge: well past the line = kept
    const T = 22 + noise * 0.6, M = new Uint8ClampedArray(N);
    for (let i = 0; i < N; i++) { const v = dist0[i] > CAP ? CAP + 1 : dist0[i]; M[i] = v <= T - 8 ? 0 : v >= T + 8 ? 255 : Math.round((v - (T - 8)) / 16 * 255); }
    // little specks left in the background go; little holes inside the thing are filled
    clean(M, W, H, N);
    // a soft line where the thing meets the background (one dot each way), so it sits well on any new background
    const S = M.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, v = M[i]; if (M[i - 1] === v && M[i + 1] === v && M[i - W] === v && M[i + W] === v) continue;
      let s = 0; for (let dy = -W; dy <= W; dy += W) s += M[i + dy - 1] + M[i + dy] + M[i + dy + 1]; S[i] = s / 9; }
    M.set(S);
    let kept = 0; for (let i = 0; i < N; i++) if (M[i] > 127) kept++;
    if (kept < N * 0.002 || kept > N * 0.94) return null; // nothing found, or no clear background (a busy room behind someone)
    return M;
  }

  function clean(M, W, H, N) {
    const lab = new Int32Array(N).fill(-1), sizes = [], Q = new Int32Array(N);
    for (const want of [1, 0]) { // 1: pieces kept, 0: pieces taken out
      lab.fill(-1); sizes.length = 0; let id = 0;
      for (let s = 0; s < N; s++) {
        if (lab[s] >= 0 || (M[s] > 127 ? 1 : 0) !== want) continue;
        let h = 0, t = 0; Q[t++] = s; lab[s] = id; let n = 0, edge = false;
        while (h < t) { const i = Q[h++]; n++; const x = i % W; if (x === 0 || x === W - 1 || i < W || i >= N - W) edge = true;
          for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i < N - W ? i + W : -1]) if (j >= 0 && lab[j] < 0 && (M[j] > 127 ? 1 : 0) === want) { lab[j] = id; Q[t++] = j; } }
        sizes.push([n, edge]); id++;
      }
      if (want === 1) { let big = 0; for (const [n] of sizes) big = Math.max(big, n); for (let i = 0; i < N; i++) if (lab[i] >= 0 && sizes[lab[i]][0] < Math.max(N * 0.003, big * 0.02)) M[i] = 0; }
      else for (let i = 0; i < N; i++) if (lab[i] >= 0 && !sizes[lab[i]][1] && sizes[lab[i]][0] < N * 0.0015) M[i] = 255;
    }
  }

  function bgCut(im) {
    const W = im.width, H = im.height, d = im.data, k = Math.max(1, Math.ceil(Math.max(W, H) / MAXSIDE));
    const s = k > 1 ? shrink(d, W, H, k) : { d, w: W, h: H }, m = mask(s.d, s.w, s.h);
    if (!m) return null;
    if (k === 1) return m;
    const out = new Uint8ClampedArray(W * H); // back to full size, smoothly
    for (let y = 0; y < H; y++) { const fy = Math.min(s.h - 1, Math.max(0, (y + 0.5) / k - 0.5)), y0 = Math.floor(fy), y1 = Math.min(s.h - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < W; x++) { const fx = Math.min(s.w - 1, Math.max(0, (x + 0.5) / k - 0.5)), x0 = Math.floor(fx), x1 = Math.min(s.w - 1, x0 + 1), tx = fx - x0;
        out[y * W + x] = (m[y0 * s.w + x0] * (1 - tx) + m[y0 * s.w + x1] * tx) * (1 - ty) + (m[y1 * s.w + x0] * (1 - tx) + m[y1 * s.w + x1] * tx) * ty; } }
    return out;
  }

  const api = { bgCut };
  if (root && root.NX) root.NX.bgCut = bgCut;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : null);
