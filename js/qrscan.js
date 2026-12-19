// 5.0.4: reads QR codes from a picture (the Camera's QR code mode, and pictures in Photos). The browser on Linux has no
// built-in barcode reader, so this is a whole reader: it finds the three corner squares, straightens the picture (also
// when it is turned or seen at an angle), reads the format, mends damaged parts with the code's own error correction
// (Reed-Solomon) and turns the bits into text. NX.qrScan(imageData) gives { text, version, corners } or null.
"use strict";
(function (root) {
  // blocks per version (1 to 40) and level (L, M, Q, H): [count, total codewords, data codewords] repeated (from the QR maker in vendor/qrcode.js)
  const BLOCKS = [[[1,26,19],[1,26,16],[1,26,13],[1,26,9]],[[1,44,34],[1,44,28],[1,44,22],[1,44,16]],[[1,70,55],[1,70,44],[2,35,17],[2,35,13]],[[1,100,80],[2,50,32],[2,50,24],[4,25,9]],[[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12]],[[2,86,68],[4,43,27],[4,43,19],[4,43,15]],[[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14]],[[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15]],[[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13]],[[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16]],[[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13]],[[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15]],[[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12]],[[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13]],[[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13]],[[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16]],[[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15]],[[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15]],[[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14]],[[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16]],[[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17]],[[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13]],[[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16]],[[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17]],[[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16]],[[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17]],[[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16]],[[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16]],[[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16]],[[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16]],[[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16]],[[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16]],[[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16]],[[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17]],[[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16]],[[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16]],[[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16]],[[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16]],[[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16]],[[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]]];
  // ---------- the Galois field GF(256) of QR codes (x^8 + x^4 + x^3 + x^2 + 1) ----------
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0), div = (a, b) => (a ? EXP[LOG[a] + 255 - LOG[b]] : 0);
  const evalLow = (p, x) => { let y = 0; for (let i = p.length - 1; i >= 0; i--) y = mul(y, x) ^ p[i]; return y; }; // p[i] is the coefficient of x^i
  // mends up to ec/2 wrong codewords in place; false when there are too many to mend
  function rsMend(cw, ec) {
    const n = cw.length, S = new Array(ec); let bad = false;
    for (let i = 0; i < ec; i++) { let y = 0; const a = EXP[i]; for (let k = 0; k < n; k++) y = mul(y, a) ^ cw[k]; S[i] = y; if (y) bad = true; }
    if (!bad) return true;
    // Berlekamp-Massey: the error locator
    let C = [1], B = [1], L = 0, m = 1, b = 1;
    for (let r = 0; r < ec; r++) {
      let d = S[r]; for (let i = 1; i <= L; i++) d ^= mul(C[i] || 0, S[r - i]);
      if (!d) { m++; continue; }
      const T = C.slice(), f = div(d, b), need = B.length + m; while (C.length < need) C.push(0);
      for (let i = 0; i < B.length; i++) C[i + m] ^= mul(f, B[i]);
      if (2 * L <= r) { L = r + 1 - L; B = T; b = d; m = 1; } else m++;
    }
    while (C.length > 1 && !C[C.length - 1]) C.pop();
    if (L * 2 > ec || C.length - 1 !== L) return false;
    // Chien search and Forney: where the errors are and how big
    const Om = new Array(ec).fill(0); for (let i = 0; i < ec; i++) for (let j = 0; j < C.length && i + j < ec; j++) Om[i + j] ^= mul(S[i], C[j]);
    const dC = []; for (let i = 1; i < C.length; i++) dC[i - 1] = i & 1 ? C[i] : 0;
    let found = 0;
    for (let deg = 0; deg < n; deg++) {
      const Xi = EXP[(255 - (deg % 255)) % 255]; if (evalLow(C, Xi)) continue;
      const den = evalLow(dC, Xi); if (!den) return false;
      cw[n - 1 - deg] ^= mul(EXP[deg % 255], div(evalLow(Om, Xi), den)); found++;
    }
    return found === L;
  }
  // ---------- black and white: each pixel against the brightness around it ----------
  function binarize(img) {
    const w = img.width, h = img.height, d = img.data, lum = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < lum.length; i++, j += 4) lum[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    const W1 = w + 1, I = new Float64Array(W1 * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += lum[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
    const s = Math.max(8, Math.round(Math.min(w, h) / 8)) >> 1, bin = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - s), y1 = Math.min(h, y + s + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - s), x1 = Math.min(w, x + s + 1), area = (x1 - x0) * (y1 - y0);
        const sum = I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0];
        bin[y * w + x] = lum[y * w + x] * area <= sum * 0.88 ? 1 : 0;
      }
    }
    return { w, h, bin };
  }
  // ---------- the three corner squares (finder patterns): runs of dark, light, dark x3, light, dark ----------
  const crossOK = (c) => { const t = c[0] + c[1] + c[2] + c[3] + c[4]; if (t < 7) return false; const m = t / 7, v = m / 1.6;
    return Math.abs(m - c[0]) < v && Math.abs(m - c[1]) < v && Math.abs(3 * m - c[2]) < 3 * v && Math.abs(m - c[3]) < v && Math.abs(m - c[4]) < v; };
  const fromEnd = (c, end) => end - c[4] - c[3] - c[2] / 2;
  function findFinders(B) {
    const { w, h, bin } = B, at = (x, y) => bin[y * w + x], found = [];
    const line = (x0, y0, dx, dy, maxC, total) => { // runs from the middle out along one direction (dx, dy), the middle run counted in both
      const c = [0, 0, 0, 0, 0]; let x = x0, y = y0;
      const inside = () => x >= 0 && y >= 0 && x < w && y < h;
      while (inside() && at(x, y)) { c[2]++; x -= dx; y -= dy; } if (!inside()) return NaN;
      while (inside() && !at(x, y) && c[1] <= maxC) { c[1]++; x -= dx; y -= dy; } if (!inside() || c[1] > maxC) return NaN;
      while (inside() && at(x, y) && c[0] <= maxC) { c[0]++; x -= dx; y -= dy; } if (c[0] > maxC) return NaN;
      x = x0 + dx; y = y0 + dy;
      while (inside() && at(x, y)) { c[2]++; x += dx; y += dy; } if (!inside()) return NaN;
      while (inside() && !at(x, y) && c[3] <= maxC) { c[3]++; x += dx; y += dy; } if (!inside() || c[3] > maxC) return NaN;
      while (inside() && at(x, y) && c[4] <= maxC) { c[4]++; x += dx; y += dy; } if (c[4] > maxC) return NaN;
      const t = c[0] + c[1] + c[2] + c[3] + c[4]; if (5 * Math.abs(t - total) >= 2 * total || !crossOK(c)) return NaN;
      const end = dx ? x : y; return { at: fromEnd(c, end), size: t };
    };
    const center = (c, y, end) => {
      const total = c[0] + c[1] + c[2] + c[3] + c[4], cx = Math.floor(fromEnd(c, end));
      const v = line(cx, y, 0, 1, c[2] * 2, total); if (!v || isNaN(v.at)) return false;
      const hz = line(cx, Math.floor(v.at), 1, 0, c[2] * 2, total); if (!hz || isNaN(hz.at)) return false;
      const ms = (v.size + hz.size) / 14, X = hz.at, Y = v.at;
      for (const f of found) if (Math.abs(f.x - X) <= ms * 1.5 && Math.abs(f.y - Y) <= ms * 1.5 && Math.abs(f.ms - ms) <= Math.max(1, f.ms * .4)) { const n = f.n + 1; f.x = (f.x * f.n + X) / n; f.y = (f.y * f.n + Y) / n; f.ms = (f.ms * f.n + ms) / n; f.n = n; return true; }
      found.push({ x: X, y: Y, ms, n: 1 }); return true;
    };
    for (let y = 0; y < h; y++) {
      const c = [0, 0, 0, 0, 0]; let st = 0;
      for (let x = 0; x < w; x++) {
        if (at(x, y)) { if (st & 1) st++; c[st]++; }
        else if (!(st & 1)) {
          if (st === 4) { if (crossOK(c) && center(c, y, x)) { c.fill(0); st = 0; } else { c[0] = c[2]; c[1] = c[3]; c[2] = c[4]; c[3] = 1; c[4] = 0; st = 3; } }
          else { st++; c[st]++; }
        } else c[st]++;
      }
      if (st === 4 && crossOK(c)) center(c, y, w);
    }
    return found;
  }
  // the best three: about the same size, at the corners of a right angle with two equal sides
  function pickThree(F) {
    const L = F.slice().sort((a, b) => b.n - a.n).slice(0, 10), out = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) for (let k = j + 1; k < L.length; k++) {
      const P = [L[i], L[j], L[k]], ms = P.map((p) => p.ms); if (Math.max(...ms) / Math.min(...ms) > 1.6) continue;
      const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), s = [d(P[0], P[1]), d(P[1], P[2]), d(P[0], P[2])].sort((a, b) => a - b);
      if (s[0] < 8 * Math.min(...ms)) continue;
      const score = Math.abs(s[2] * s[2] - s[0] * s[0] - s[1] * s[1]) / (s[2] * s[2]) + Math.abs(s[1] - s[0]) / s[1] + (Math.max(...ms) - Math.min(...ms)) / Math.max(...ms) + P.reduce((a, p) => a + Math.max(0, 1 - p.n / (2 * p.ms)), 0) / 2; // a real corner square is crossed by about 3 modules of rows
      out.push({ P, score });
    }
    return out.sort((a, b) => a.score - b.score).slice(0, 6).map((x) => x.P);
  }
  // the top-left one is at the right angle; then top-right and bottom-left by which way round they go
  function order(P) {
    const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), [a, b, c] = P, ab = d(a, b), bc = d(b, c), ac = d(a, c);
    let tl, p, q; if (bc >= ab && bc >= ac) { tl = a; p = b; q = c; } else if (ac >= ab && ac >= bc) { tl = b; p = a; q = c; } else { tl = c; p = a; q = b; }
    if ((p.x - tl.x) * (q.y - tl.y) - (p.y - tl.y) * (q.x - tl.x) < 0) [p, q] = [q, p];
    return { tl, tr: p, bl: q };
  }
  // the size of one module, measured from a corner square's middle toward another: 3.5 modules to the end of its dark ring
  function along(B, a, b) {
    const { w, h, bin } = B, L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; let st = 0;
    for (let t = 0; t < L / 2; t += .5) { const x = Math.round(a.x + ux * t), y = Math.round(a.y + uy * t); if (x < 0 || y < 0 || x >= w || y >= h) return NaN; const dk = bin[y * w + x] === 1;
      if ((st === 0 || st === 2) && !dk) { st++; if (st === 3) return t / 3.5; } else if (st === 1 && dk) st++; }
    return NaN;
  }
  const msBetween = (B, a, b) => { const x = along(B, a, b), y = along(B, b, a); return isFinite(x) && isFinite(y) ? (x + y) / 2 : isFinite(x) ? x : isFinite(y) ? y : (a.ms + b.ms) / 2; };
  // ---------- straightening: a homography from 4 points in module space to the picture ----------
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
  // the small square near the bottom-right corner (versions 2 and up): found near where it should be, for codes seen at an angle
  function alignment(B, H, dim, o) {
    const { w, h, bin } = B, c = dim - 6.5, [ex, ey] = H(c, c), [ax, ay] = H(c + 1, c), [bx, by] = H(c, c + 1);
    const ms = Math.max(1, o.tr.ms + o.bl.ms - o.tl.ms), n1 = Math.hypot(ax - ex, ay - ey) || 1, n2 = Math.hypot(bx - ex, by - ey) || 1;
    const ux = [(ax - ex) / n1 * ms, (ay - ey) / n1 * ms], uy = [(bx - ex) / n2 * ms, (by - ey) / n2 * ms], dark = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < w && y < h && bin[y * w + x] === 1; };
    const hits = []; // the best few places that look like it (bigger codes have several small squares; the decoding tells which is right)
    for (const [R, step] of [[Math.ceil(ms * 7), Math.max(1, ms / 3)], [Math.ceil(ms * 20), Math.max(1, ms / 2)]]) { if (hits.length) break; // near first, then further (a code seen at a steep angle)
    for (let dy = -R; dy <= R; dy += step) for (let dx = -R; dx <= R; dx += step) {
      const x0 = ex + dx, y0 = ey + dy; let s = 0;
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const ring = Math.max(Math.abs(i), Math.abs(j)), want = ring !== 1; if (dark(x0 + i * ux[0] + j * uy[0], y0 + i * ux[1] + j * uy[1]) === want) s++; }
      if (s < 22) continue; const near = hits.find((p) => Math.hypot(p[0] - x0, p[1] - y0) < ms * 3); const dist = Math.hypot(dx, dy);
      if (near) { if (s > near[2] || (s === near[2] && dist < near[3])) { near[0] = x0; near[1] = y0; near[2] = s; near[3] = dist; } } else hits.push([x0, y0, s, dist]);
    } }
    return hits.sort((a, b) => b[2] - a[2] || a[3] - b[3]).slice(0, 4).map((p) => [p[0], p[1]]);
  }
  // ---------- format: the error correction level and the mask, kept twice and checked with a BCH code ----------
  const FORMATS = []; for (let d = 0; d < 32; d++) { let r = d << 10; for (let i = 14; i >= 10; i--) if (r & (1 << i)) r ^= 0x537 << (i - 10); FORMATS.push([((d << 10) | r) ^ 0x5412, d]); }
  const bits = (x) => { let n = 0; while (x) { n += x & 1; x >>= 1; } return n; };
  function readFormat(get, dim) {
    let a = 0, b = 0; for (let i = 0; i < 6; i++) a = (a << 1) | get(i, 8); a = (a << 1) | get(7, 8); a = (a << 1) | get(8, 8); a = (a << 1) | get(8, 7); for (let j = 5; j >= 0; j--) a = (a << 1) | get(8, j);
    for (let j = dim - 1; j >= dim - 7; j--) b = (b << 1) | get(8, j); for (let i = dim - 8; i < dim; i++) b = (b << 1) | get(i, 8);
    let best = null, low = 4; for (const [code, d] of FORMATS) for (const x of [a, b]) { const n = bits(code ^ x); if (n < low) { low = n; best = d; } }
    return best === null ? null : { ec: [1, 0, 3, 2][best >> 3], mask: best & 7 }; // table order L, M, Q, H from the level bits 01, 00, 11, 10
  }
  const MASK = [(i, j) => (i + j) % 2 === 0, (i) => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0, (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0, (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0, (i, j) => (((i + j) % 2) + ((i * j) % 3)) % 2 === 0];
  const alignPos = (v) => { if (v === 1) return []; const n = Math.floor(v / 7) + 2, last = 4 * v + 10, step = v === 32 ? 26 : Math.ceil((last - 6) / (n - 1) / 2) * 2, p = [6]; for (let i = n - 1; i >= 1; i--) p.splice(1, 0, last - (n - 1 - i) * step); return p; };
  function functionMask(v, dim) {
    const f = new Uint8Array(dim * dim), set = (l, t, w, h) => { for (let y = t; y < t + h; y++) for (let x = l; x < l + w; x++) f[y * dim + x] = 1; };
    set(0, 0, 9, 9); set(dim - 8, 0, 8, 9); set(0, dim - 8, 9, 8);
    const P = alignPos(v), m = P.length; for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { if ((i === 0 && (j === 0 || j === m - 1)) || (i === m - 1 && j === 0)) continue; set(P[i] - 2, P[j] - 2, 5, 5); }
    set(6, 9, 1, dim - 17); set(9, 6, dim - 17, 1); if (v >= 7) { set(dim - 11, 0, 3, 6); set(0, dim - 11, 6, 3); }
    return f;
  }
  // ---------- the bits as text ----------
  function decodeData(data, v) {
    let pos = 0; const left = () => data.length * 8 - pos, read = (n) => { let r = 0; for (let i = 0; i < n; i++, pos++) r = (r << 1) | ((data[pos >> 3] >> (7 - (pos & 7))) & 1); return r; };
    const size = (a, b, c) => (v <= 9 ? a : v <= 26 ? b : c), AL = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:"; let out = "", bytes = [];
    const flush = () => { if (!bytes.length) return; const u = new Uint8Array(bytes); try { out += new TextDecoder("utf-8", { fatal: true }).decode(u); } catch (e) { out += String.fromCharCode(...u); } bytes = []; };
    while (left() >= 4) {
      const mode = read(4); if (mode === 0) break;
      if (mode === 1) { flush(); let n = read(size(10, 12, 14)); while (n >= 3) { if (left() < 10) return null; out += String(read(10)).padStart(3, "0"); n -= 3; } if (n === 2) out += String(read(7)).padStart(2, "0"); else if (n === 1) out += read(4); }
      else if (mode === 2) { flush(); let n = read(size(9, 11, 13)); while (n >= 2) { if (left() < 11) return null; const x = read(11); out += AL[Math.floor(x / 45)] + AL[x % 45]; n -= 2; } if (n === 1) out += AL[read(6)]; }
      else if (mode === 4) { const n = read(size(8, 16, 16)); if (left() < n * 8) return null; for (let i = 0; i < n; i++) bytes.push(read(8)); }
      else if (mode === 8) { flush(); const n = read(size(8, 10, 12)), sj = []; for (let i = 0; i < n; i++) { const x = read(13), a = Math.floor(x / 0xc0), c = (a << 8 | x % 0xc0) + (a < 0x1f ? 0x8140 : 0xc140); sj.push(c >> 8, c & 255); } try { out += new TextDecoder("shift_jis").decode(new Uint8Array(sj)); } catch (e) { return null; } }
      else if (mode === 7) { const b1 = read(8); if ((b1 & 0xc0) === 0x80) read(8); else if ((b1 & 0xe0) === 0xc0) read(16); }
      else if (mode === 3) read(16);
      else if (mode === 5) { /* FNC1 */ } else if (mode === 9) read(8);
      else return null;
    }
    flush(); return out;
  }
  function readGrid(get, dim) {
    const v = (dim - 17) / 4, fmt = readFormat(get, dim); if (!fmt || v < 1 || v > 40) return null;
    const F = functionMask(v, dim), mk = MASK[fmt.mask], raw = [];
    let up = true, cur = 0, n = 0;
    for (let j = dim - 1; j > 0; j -= 2) { if (j === 6) j--; for (let c = 0; c < dim; c++) { const i = up ? dim - 1 - c : c; for (let k = 0; k < 2; k++) { const x = j - k; if (F[i * dim + x]) continue; cur = (cur << 1) | (get(x, i) ^ (mk(i, x) ? 1 : 0)); if (++n === 8) { raw.push(cur); cur = 0; n = 0; } } } up = !up; }
    const g = BLOCKS[v - 1][fmt.ec], blocks = []; for (let k = 0; k < g.length; k += 3) for (let c = 0; c < g[k]; c++) blocks.push({ total: g[k + 1], data: g[k + 2] });
    const ec = blocks[0].total - blocks[0].data, short = blocks[0].data, total = blocks.reduce((a, b) => a + b.total, 0); if (raw.length < total) return null;
    const cw = blocks.map((b) => new Array(b.total)), longAt = blocks.findIndex((b) => b.total !== blocks[0].total); let o = 0;
    for (let i = 0; i < short; i++) for (let j = 0; j < blocks.length; j++) cw[j][i] = raw[o++];
    if (longAt >= 0) for (let j = longAt; j < blocks.length; j++) cw[j][short] = raw[o++];
    for (let i = short; i < blocks[0].total; i++) for (let j = 0; j < blocks.length; j++) cw[j][longAt >= 0 && j >= longAt ? i + 1 : i] = raw[o++];
    const data = []; for (let j = 0; j < blocks.length; j++) { if (!rsMend(cw[j], ec)) return null; data.push(...cw[j].slice(0, blocks[j].data)); }
    const text = decodeData(data, v); return text === null ? null : { text, version: v };
  }
  function tryDecode(B, o, dim, useAlign) {
    const c = dim - 3.5, S = [[3.5, 3.5], [c, 3.5], [3.5, c]], D = [[o.tl.x, o.tl.y], [o.tr.x, o.tr.y], [o.bl.x, o.bl.y]];
    let H = homography([...S, [c, c]], [...D, [o.tr.x + o.bl.x - o.tl.x, o.tr.y + o.bl.y - o.tl.y]]); if (!H) return null;
    if (useAlign) { for (const ap of alignment(B, H, dim, o)) { const H2 = homography([...S, [dim - 6.5, dim - 6.5]], [...D, ap]), r = H2 && sample(B, H2, dim); if (r) return r; } return null; }
    return sample(B, H, dim);
  }
  function sample(B, H, dim) {
    const { w, h, bin } = B, grid = new Uint8Array(dim * dim);
    for (let y = 0; y < dim; y++) for (let x = 0; x < dim; x++) { const [px, py] = H(x + .5, y + .5), X = Math.round(px), Y = Math.round(py); grid[y * dim + x] = X >= 0 && Y >= 0 && X < w && Y < h ? bin[Y * w + X] : 0; }
    const r = readGrid((x, y) => grid[y * dim + x], dim) || readGrid((x, y) => grid[x * dim + y], dim); // and mirrored
    if (r) r.corners = [H(0, 0), H(dim, 0), H(dim, dim), H(0, dim)];
    return r;
  }
  function scan(img) {
    const B = binarize(img), F = findFinders(B); if (F.length < 3) return null;
    for (const P of pickThree(F)) {
      const o = order(P), d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const est = Math.round((d(o.tl, o.tr) / msBetween(B, o.tl, o.tr) + d(o.tl, o.bl) / msBetween(B, o.tl, o.bl)) / 2) + 7, v0 = Math.max(1, Math.min(40, Math.round((est - 17) / 4)));
      for (const dv of [0, -1, 1, -2, 2]) { const v = v0 + dv; if (v < 1 || v > 40) continue; const dim = 17 + 4 * v;
        for (const al of v >= 2 ? [true, false] : [false]) { const r = tryDecode(B, o, dim, al); if (r) return r; } }
    }
    return null;
  }
  // what a code means: a web address, a Wi-Fi network, a phone number, an email, or plain text
  function meaning(t) {
    const s = String(t || "").trim(), m = /^WIFI:(.*);;?$/is.exec(s);
    if (m) { const f = {}; m[1].replace(/(?:^|;)([STPH]):((?:\\.|[^;])*)/g, (z, k, v) => { f[k] = v.replace(/\\(.)/g, "$1"); return z; }); return { kind: "wifi", ssid: f.S || "", password: f.P || "", security: (f.T || "").toUpperCase(), hidden: /^true$/i.test(f.H || "") }; }
    // 5.0.5: a website's setup for sign-in codes (Authenticator); the key in it is never shown
    { const o = /^otpauth:\/\/totp\/([^?]*)\?/i.exec(s); if (o && /[?&]secret=[A-Z2-7=\s]{16,}/i.test(s)) { let l = ""; try { l = decodeURIComponent(o[1]); } catch (e) { l = o[1]; } const iss = /[?&]issuer=([^&]*)/i.exec(s); let issuer = ""; try { issuer = iss ? decodeURIComponent(iss[1].replace(/\+/g, " ")) : ""; } catch (e) { /* bad */ } const ci = l.indexOf(":"); return { kind: "otp", issuer: (issuer || (ci > 0 ? l.slice(0, ci) : "")).trim(), account: (ci > 0 ? l.slice(ci + 1) : l).trim() }; } }
    if (/^https?:\/\/\S+$/i.test(s)) return { kind: "url", url: s };
    if (/^(www\.)[^\s]+\.[a-z]{2,}\S*$/i.test(s)) return { kind: "url", url: "https://" + s };
    if (/^mailto:/i.test(s)) return { kind: "email", to: s.slice(7).split("?")[0] };
    if (/^tel:/i.test(s)) return { kind: "phone", number: s.slice(4) };
    return { kind: "text", text: s };
  }
  const api = { scan, meaning, _rs: rsMend, _alignPos: alignPos };
  if (root && root.NX) { root.NX.qrScan = scan; root.NX.qrMeaning = meaning; }
  // what a code's text is, for people: a title, what to show (a Wi-Fi password is never shown) and the main button
  function card(text) {
    const m = meaning(text), T = { url: "Website", wifi: "Wi-Fi network", email: "Email address", phone: "Phone number", text: "Text", otp: "Sign-in codes" };
    const what = m.kind === "url" ? m.url : m.kind === "wifi" ? m.ssid + (m.security && m.security !== "NOPASS" ? " (with a password)" : " (open)") : m.kind === "email" ? m.to : m.kind === "phone" ? m.number : m.kind === "otp" ? [m.issuer, m.account].filter(Boolean).join(", ") || "An account" : m.text;
    return { m, title: T[m.kind] || T.text, what };
  }
  // the main button's job; resolves to a short message for a toast
  async function act(m, text, k) {
    const N = typeof NX !== "undefined" ? NX : null; if (!N) return "";
    if (k === "auth") return await N.auth.add(text);
    if (k === "copy" && m.kind === "otp") return "To keep it safe, the setup key isn't copied. Add it to Authenticator instead.";
    if (k === "copy") { const t = m.kind === "wifi" ? m.password || m.ssid : text; navigator.clipboard.writeText(t).catch(() => {}); if (N.clip) N.clip.add(t); return m.kind === "wifi" ? (m.password ? "Copied the Wi-Fi password." : "Copied the network name.") : "Copied."; }
    if (k === "open") { if (N.openWeb) N.openWeb(m.url); else window.open(m.url, "_blank", "noopener"); return ""; }
    if (k === "mail") { N.open("mail", { to: m.to }); return ""; }
    if (k === "join") { await N.api("POST", m.hidden ? "/wifi/hidden" : "/wifi/connect", { ssid: m.ssid, password: m.password }); return "Connected to " + m.ssid + "."; }
    return "";
  }
  const mainKey = (m) => m.kind === "otp" ? (typeof NX !== "undefined" && NX.auth ? ["auth", "Add to Authenticator"] : null) : m.kind === "url" ? ["open", "Open"] : m.kind === "wifi" && typeof NX !== "undefined" && NX.native ? ["join", "Join"] : m.kind === "email" ? ["mail", "Write an email"] : null;
  // a QR code in a saved picture (Photos, Snipping Tool): null when there isn't one that can be read
  async function fromPicture(url, most) {
    try { const bm = await createImageBitmap(await (await fetch(url)).blob()), s = Math.min(1, (most || 1400) / Math.max(bm.width, bm.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bm.width * s)); c.height = Math.max(1, Math.round(bm.height * s));
      const g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height); return scan(g.getImageData(0, 0, c.width, c.height)); } catch (e) { return null; }
  }
  // what the code says, with its main button (Open, Join, Write an email) and Copy
  async function showCard(host, text) {
    const { m, title, what } = card(text), main = mainKey(m);
    const a = await NX.ask(host, { title, text: what.length > 300 ? what.slice(0, 300) + "..." : what, ok: main ? main[1] : "Copy", alt: main ? "Copy" : null, cancel: "Close" });
    if (!a) return; const k = a === "alt" || !main ? "copy" : main[0];
    try { const msg = await act(m, text, k); if (msg) NX.toast(msg); } catch (e) { NX.toast(e.message || "That didn't work."); }
  }
  if (typeof NX !== "undefined") Object.assign(NX, { qrCard: card, qrAct: act, qrMain: mainKey, qrFromPicture: fromPicture, qrShowCard: showCard });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : null);
