// Paints wallpapers (5.1). Nebulux Horizon: a planet's edge under a nebula, at sunrise, by day, at dusk and at night
// (dawn, day, dusk, night). Deep space: bloom, drift, flare, rose, orbit. And silk, pearl, polar and daybreak.
// Everything is worked out in linear light from layered noise, then exposed like a photo, so it stays smooth on big screens.
//   node tools/walls.cjs NAME WIDTH OUT.bmp [threads]     then tools/wallsave.cjs makes the .jpg and .webp files
"use strict";
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads"), fs = require("fs");

// ---------- noise ----------
const rand = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const PM = new Uint16Array(8192), G2 = new Float32Array(512), G3 = new Float32Array(768); { const r = rand(20261224), a = Array.from({ length: 4096 }, (_, i) => i); for (let i = 4095; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 8192; i++) PM[i] = a[i & 4095]; for (let i = 0; i < 256; i++) { const t = (i / 256) * Math.PI * 2; G2[i * 2] = Math.cos(t); G2[i * 2 + 1] = Math.sin(t); const z = r() * 2 - 1, u = r() * Math.PI * 2, q = Math.sqrt(1 - z * z); G3[i * 3] = q * Math.cos(u); G3[i * 3 + 1] = q * Math.sin(u); G3[i * 3 + 2] = z; } }
const n2 = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10), xi = X & 4095, yi = Y & 4095, A = PM[xi] , B = PM[(xi + 1) & 4095]; const g = (h, dx, dy) => { h = (h & 255) * 2; return G2[h] * dx + G2[h + 1] * dy; }; const p = g(PM[A + yi], a, b), q = g(PM[B + yi], a - 1, b), r = g(PM[A + yi + 1], a, b - 1), s = g(PM[B + yi + 1], a - 1, b - 1); return (p + u * (q - p) + v * (r + u * (s - r) - (p + u * (q - p)))) * 1.5; };
const n3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10), w = c * c * c * (c * (c * 6 - 15) + 10), xi = X & 4095, yi = Y & 4095, zi = Z & 4095; const g = (i, j, k, dx, dy, dz) => { const h = (PM[(PM[PM[(xi + i) & 4095] + ((yi + j) & 4095)] + ((zi + k) & 4095))] & 255) * 3; return G3[h] * dx + G3[h + 1] * dy + G3[h + 2] * dz; }; const L = (t, m, n) => m + t * (n - m); return L(w, L(v, L(u, g(0, 0, 0, a, b, c), g(1, 0, 0, a - 1, b, c)), L(u, g(0, 1, 0, a, b - 1, c), g(1, 1, 0, a - 1, b - 1, c))), L(v, L(u, g(0, 0, 1, a, b, c - 1), g(1, 0, 1, a - 1, b, c - 1)), L(u, g(0, 1, 1, a, b - 1, c - 1), g(1, 1, 1, a - 1, b - 1, c - 1)))) * 1.5; };
const fbm = (x, y, o, gain = 0.5) => { let s = 0, a = 1, n = 0; for (let i = 0; i < o; i++) { s += a * n2(x, y); n += a; a *= gain; const t = x * 1.62 - y * 1.18 + 11.3; y = x * 1.18 + y * 1.62 + 7.9; x = t; } return s / n; };
const fbm3 = (x, y, z, o, gain = 0.5) => { let s = 0, a = 1, n = 0; for (let i = 0; i < o; i++) { s += a * n3(x, y, z); n += a; a *= gain; const t = x * 1.6 - y * 1.2 + 3.1; y = x * 1.2 + y * 1.6 + 5.7; x = t; z = z * 2 + 1.7; } return s / n; };
const ridge = (x, y, o, gain = 0.55) => { let s = 0, a = 1, n = 0, w = 1; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(n2(x, y)) * 1.5; r = r > 0 ? r * r : 0; s += a * r * w; n += a; w = r > 1 ? 1 : r; a *= gain; const t = x * 1.62 - y * 1.18 + 5.1; y = x * 1.18 + y * 1.62 + 9.4; x = t; } return s / n; };
const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// ---------- the four times ----------
// colors are in linear light: [red, green, blue]
const BASE = { cx: 0.76, top: 0.575, R: 1.86, expo: 1.15 };
const TIMES = {
  night: { ...BASE, sky: [[0.0035, 0.0035, 0.016], [0.014, 0.010, 0.050], [0.010, 0.022, 0.085]], neb: 1.55, stars: 1.15, sun: null, hue: [[0.10, 0.20, 1.0], [0.44, 0.13, 1.0], [1.0, 0.11, 0.62], [1.0, 0.20, 0.66]], wisp: [0.04, 0.62, 0.95], core: [1.0, 0.72, 0.80],
    limb: [[0.08, 0.50, 1.0], [0.34, 0.22, 1.0], [0.78, 0.22, 1.0]], glow: 0.52, line: 1.7, ground: 0.0, aurora: 1, spread: 1.55, shift: 0.40, wisps: 2.1 },
  dawn: { ...BASE, sky: [[0.006, 0.006, 0.030], [0.040, 0.016, 0.085], [0.20, 0.055, 0.12]], neb: 1.0, stars: 0.6, sun: { a: 0.27, up: 0.004, size: 0.022, c: [1.0, 0.66, 0.34], e: 11 }, hue: [[0.16, 0.14, 0.95], [0.50, 0.12, 0.90], [1.0, 0.14, 0.48], [1.0, 0.27, 0.34]], wisp: [0.95, 0.42, 0.60], core: [1.0, 0.70, 0.55],
    limb: [[1.0, 0.40, 0.13], [1.0, 0.18, 0.38], [0.30, 0.20, 1.0]], glow: 1.5, line: 4.0, ground: 0.30 },
  day: { ...BASE, sky: [[0.004, 0.010, 0.048], [0.012, 0.032, 0.150], [0.045, 0.150, 0.52]], neb: 0.60, stars: 0.35, sun: { a: 0.10, up: 0.20, size: 0.019, c: [0.90, 0.96, 1.0], ring: [0.30, 0.58, 1.0], e: 13 }, hue: [[0.06, 0.24, 1.0], [0.24, 0.20, 1.0], [0.62, 0.20, 1.0], [0.85, 0.35, 0.95]], wisp: [0.10, 0.62, 1.0], core: [0.80, 0.85, 1.0],
    limb: [[0.28, 0.74, 1.0], [0.12, 0.42, 1.0], [0.18, 0.26, 1.0]], glow: 1.9, line: 3.6, ground: 1.0 },
  dusk: { ...BASE, sky: [[0.007, 0.004, 0.024], [0.045, 0.012, 0.060], [0.22, 0.040, 0.070]], neb: 1.15, stars: 0.7, sun: { a: -0.30, up: 0.001, size: 0.020, c: [1.0, 0.46, 0.20], e: 9 }, hue: [[0.26, 0.10, 0.88], [0.72, 0.10, 0.72], [1.0, 0.13, 0.36], [1.0, 0.23, 0.17]], wisp: [1.0, 0.36, 0.30], core: [1.0, 0.62, 0.40],
    limb: [[1.0, 0.30, 0.08], [1.0, 0.12, 0.28], [0.46, 0.14, 0.95]], glow: 1.5, line: 3.6, ground: 0.24 },
};

// one band of rows, in linear light
function paint({ time, W, H, y0, y1 }) {
  const T = TIMES[time], out = new Float32Array(W * (y1 - y0) * 3), trans = new Float32Array(W * (y1 - y0)), asp = W / H, cy = T.top + T.R, S = T.sun, oct = H > 1500 ? 9 : H > 800 ? 8 : 7;
  const sa = S ? S.a : 0, sx = S ? T.cx + Math.sin(sa) * (T.R + S.up) : 0, sy = S ? cy - Math.cos(sa) * (T.R + S.up) : 0;
  const ca = Math.cos(0.17), si = Math.sin(0.17), cores = [[0.42, 0.17, 0.15, 1.0], [1.36, 0.30, 0.17, 1.15], [0.93, 0.21, 0.10, 0.5]];
  for (let j = y0; j < y1; j++) for (let i = 0; i < W; i++) {
    const x = ((i + 0.5) / W) * asp, y = (j + 0.5) / H, dx = x - T.cx, dy = y - cy, r = Math.sqrt(dx * dx + dy * dy), alt = r - T.R, ang = Math.atan2(dx, -dy), k = ((j - y0) * W + i) * 3; let R = 0, G = 0, B = 0, tr = 1;
    const near = S ? Math.exp(-Math.abs(ang - sa) / (time === "day" ? 0.75 : 0.30)) : 1, sd = S ? Math.sqrt((x - sx) ** 2 + (y - sy) ** 2) : 9;
    if (alt > -0.004) {
      // the sky: darker at the top, colored near the air
      const h = cl(1 - alt / 0.62), h2 = h * h * h; const warm = S ? 0.30 + 0.70 * Math.exp(-sd * 1.25) : 1; for (let q = 0; q < 3; q++) { const v = T.sky[0][q] + (T.sky[1][q] - T.sky[0][q]) * h + T.sky[2][q] * h2 * warm * 0.55; if (q === 0) R = v; else if (q === 1) G = v; else B = v; }
      // the nebula: a band of gas, bent twice by slower noise, with thin bright threads and dark dust in front
      const bx = (x - 0.89) * ca + (y - 0.235) * si, by = -(x - 0.89) * si + (y - 0.235) * ca, w1 = fbm(x * 1.15 + 3.1, y * 1.15 + 8.2, 4), w2 = fbm(x * 1.15 + 21.7, y * 1.15 + 1.3, 4), qx = x + 0.34 * w1, qy = y + 0.30 * w2, v1 = fbm(qx * 2.7 + 5.2, qy * 2.7 + 31.3, 5), v2 = fbm(qx * 2.7 + 44.1, qy * 2.7 + 12.8, 5), px = qx + 0.15 * v1, py = qy + 0.15 * v2;
      const wide = 0.150 + 0.085 * fbm(bx * 1.3 + 60, 4.2, 3) + 0.03 * v1, e0 = by / wide, env = Math.exp(-e0 * e0) , out2 = Math.exp(-e0 * e0 * 0.22);
      if (out2 > 0.004) {
        const g = fbm(px * 2.1 + 17.3, py * 2.1 + 9.9, oct, 0.54) * 0.5 + 0.5, th = ridge(px * 2.9 + 2.2, py * 2.9 + 51.0, oct - 1), th2 = ridge(px * 5.4 + 80.2, py * 5.4 + 15.0, oct - 2);
        const d = sm(0.26, 0.92, g * 0.78 + th * 0.34) * (0.25 + 0.75 * env) * out2, dust = sm(0.50, 0.92, ridge(qx * 1.55 + 71.0, qy * 1.55 + 33.0, oct - 1) * 0.75 + g * 0.30) * env;
        let lit = 0.16; for (const c of cores) { const a = (x - c[0]) / c[2], b = (y - c[1]) / c[2]; lit += c[3] / (1 + (a * a + b * b) * 1.15); }
        const hu = cl(fbm(x * 1.05 + 90.0, y * 1.3 + 14.0, 3) * (T.spread || 1.2) + (T.shift || 0.40) + 0.32 * (g - 0.5) + 0.12 * lit), z = hu * 3, z0 = Math.min(2, Math.floor(z)), zf = sm(0, 1, z - z0), A = T.hue[z0], Bc = T.hue[z0 + 1];
        const m = (d * 0.55 + d * d * 1.35) * lit * T.neb * 0.62 + out2 * 0.022 * T.neb, thr = th2 * th2 * d * lit * 0.42 * T.neb, wp = th * th * th * env * (1 - d * 0.6) * (0.35 + 0.65 * sm(0.30, 0.75, w2 + 0.5)) * 0.115 * T.neb * (T.wisps || 1), co = d * d * d * Math.max(0, lit - 0.55) * 1.05 * T.neb; tr = Math.exp(-dust * 1.9 * (0.55 + 0.45 * env));
        R = R * (0.4 + 0.6 * tr) + ((A[0] + (Bc[0] - A[0]) * zf) * (m + thr) + T.wisp[0] * wp + T.core[0] * co) * tr; G = G * (0.4 + 0.6 * tr) + ((A[1] + (Bc[1] - A[1]) * zf) * (m + thr) + T.wisp[1] * wp + T.core[1] * co) * tr; B = B * (0.4 + 0.6 * tr) + ((A[2] + (Bc[2] - A[2]) * zf) * (m + thr) + T.wisp[2] * wp + T.core[2] * co) * tr;
      }
      // the sun, with a soft ring of light
      if (S) { const s1 = Math.exp(-((sd / S.size) ** 2)) * S.e, s2 = 0.55 * Math.exp(-sd / 0.055) + 0.20 * Math.exp(-sd / 0.20); const rc = S.ring || S.c; R += S.c[0] * s1 + rc[0] * s2; G += S.c[1] * s1 + rc[1] * s2 * 0.92; B += S.c[2] * s1 + rc[2] * s2 * (S.ring ? 1 : 0.86); }
      // the air above the edge: a bright thin line, then color that thins out with height
      const al = Math.max(0, alt), f0 = S ? near : 0.62 + 0.38 * Math.cos((ang - 0.12) * 2.2), a1 = Math.exp(-al / 0.0042), a2 = Math.exp(-al / 0.021), a3 = Math.exp(-al / 0.085); const mix = S ? cl(1 - near * 1.2) : 0.5 + 0.5 * Math.sin(ang * 3.1 - 0.5), L = T.limb;
      for (let q = 0; q < 3; q++) { const far = L[1][q] + (L[2][q] - L[1][q]) * mix, v = (L[0][q] * (1 - mix * 0.75) + far * mix * 0.75) * a2 * 0.62 * T.glow * f0 + far * a3 * (S ? 0.155 : 0.085) * T.glow * (0.35 + 0.65 * f0) + (0.55 + 0.45 * L[0][q]) * a1 * T.line * 0.42 * f0; if (q === 0) R += v; else if (q === 1) G += v; else B += v; }
      // night: curtains of light low over the edge
      if (T.aurora) { const c1 = fbm(ang * 9 + 0.6 * fbm(ang * 22, 3.3, 3) + 30, 2.2, 4) * 0.5 + 0.5, ray = 0.55 + 0.45 * fbm(ang * 260 + 3, al * 7, 3), hgt = 0.018 + 0.052 * sm(0.42, 0.78, c1), a = sm(0.40, 0.80, c1) * ray * Math.exp(-al / hgt) * (1 - Math.exp(-al / 0.0035)) * 0.62, up = cl(al / 0.055); R += a * (0.05 + 0.55 * up); G += a * (0.85 - 0.62 * up); B += a * (0.55 + 0.35 * up); tr *= 1 - a * 0.4; }
      tr *= S ? 1 - 0.6 * a3 : 1 - 0.35 * a2;
    }
    if (alt <= 0) {
      const e = cl(-alt * H / 1.2); // smooth edge
      const nx = dx / T.R, ny = dy / T.R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), depth = -alt; let r2, g2, b2; const f0 = S ? near : 0.62 + 0.38 * Math.cos((ang - 0.12) * 2.2), L = T.limb;
      // the ground: sea, land and clouds, seen at a slant near the edge
      const cw = fbm3(nx * 5.2 + 3, ny * 5.2 + 8, nz * 5.2, 3), cd = fbm3(nx * 9 + cw * 1.1 + 1, ny * 9 + 2 + cw * 0.8, nz * 9 + 4, H > 1500 ? 8 : 7, 0.56) * 0.5 + 0.5, puffs = time === "day" ? sm(0.56, 0.80, fbm3(nx * 27 + 2 + cw * 2, ny * 27 + 6, nz * 27 + 1, H > 1500 ? 7 : 6, 0.58) * 0.5 + 0.5) * 0.55 * sm(0.36, 0.56, cd) : 0, cloud = Math.max(sm(0.50, 0.78, cd), puffs), land = sm(0.52, 0.60, fbm3(nx * 2.6 + 40, ny * 2.6 + 3, nz * 2.6 + 9, 6) * 0.5 + 0.5);
      const light = S ? T.ground * Math.exp(-depth / (time === "day" ? 0.30 : 0.085)) * (0.25 + 0.75 * near) : 0.0, dark = S ? 0 : 0.012;
      const sea = time === "day" ? [0.006, 0.060, 0.240] : [0.022, 0.024, 0.075], soil = time === "day" ? [0.020, 0.088, 0.200] : [0.050, 0.030, 0.060], cc = S ? (time === "day" ? [0.86, 0.94, 1.0] : [0.40 + 0.60 * near, 0.20 + 0.20 * near, 0.42 - 0.12 * near]) : [0.35, 0.40, 0.9], P = [0, 0, 0];
      for (let q = 0; q < 3; q++) { const base = sea[q] + (soil[q] - sea[q]) * land * 0.8; P[q] = base * light * 1.25 + cloud * cc[q] * light * (time === "day" ? 1.15 : 0.62) * (0.70 + 0.55 * sm(0.62, 0.86, cd)) + cloud * [0.30, 0.34, 1.0][q] * dark * Math.exp(-depth / 0.22) + 0.0016 * [0.5, 0.6, 1.8][q]; }
      // air in front of the ground: thick at the edge
      const b1 = Math.exp(-depth / 0.0030), b22 = Math.exp(-depth / 0.017), b3 = Math.exp(-depth / 0.075), mix = S ? cl(1 - near * 1.2) : 0.5 + 0.5 * Math.sin(ang * 3.1 - 0.5);
      for (let q = 0; q < 3; q++) { const far = L[1][q] + (L[2][q] - L[1][q]) * mix; P[q] += (L[0][q] * (1 - mix * 0.75) + far * mix * 0.75) * b22 * 0.34 * T.glow * f0 + far * b3 * 0.060 * T.glow * (0.30 + 0.70 * f0) + (0.55 + 0.45 * L[0][q]) * b1 * T.line * 0.40 * f0; }
      r2 = P[0]; g2 = P[1]; b2 = P[2]; R = R * (1 - e) + r2 * e; G = G * (1 - e) + g2 * e; B = B * (1 - e) + b2 * e; tr *= 1 - e;
    }
    out[k] = R; out[k + 1] = G; out[k + 2] = B; trans[k / 3] = tr;
  }
  return { out, trans };
}

// ---------- deep space: gas around a bright middle, in each picture's own colors ----------
const DEEP = {
  bloom: { s: 3.7, at: [1.10, 0.47], turn: 1.9, flat: 1.35, neb: 1.95, hue: [[0.05, 0.42, 1.0], [0.40, 0.15, 1.0], [1.0, 0.12, 0.60], [1.0, 0.24, 0.62]], wisp: [0.03, 0.42, 0.72], core: [1.0, 0.72, 0.94], sky: [[0.0016, 0.0014, 0.010], [0.007, 0.004, 0.026]] },
  drift: { s: 18.3, at: [0.66, 0.50], turn: -1.7, flat: 1.5, neb: 1.45, hue: [[0.02, 0.22, 0.75], [0.02, 0.55, 0.85], [0.03, 0.85, 0.50], [0.20, 0.95, 0.55]], wisp: [0.30, 0.45, 1.0], core: [0.72, 1.0, 0.92], sky: [[0.001, 0.006, 0.014], [0.003, 0.022, 0.036]] },
  flare: { s: 42.9, at: [1.16, 0.44], turn: 1.5, flat: 1.25, neb: 1.75, hue: [[0.55, 0.04, 0.12], [1.0, 0.10, 0.05], [1.0, 0.27, 0.04], [1.0, 0.52, 0.12]], wisp: [1.0, 0.20, 0.40], core: [1.0, 0.86, 0.58], sky: [[0.005, 0.0012, 0.005], [0.018, 0.004, 0.008]] },
  rose: { s: 77.1, at: [0.70, 0.45], turn: -1.6, flat: 1.4, neb: 1.60, hue: [[0.52, 0.12, 0.85], [0.92, 0.10, 0.55], [1.0, 0.20, 0.42], [1.0, 0.42, 0.52]], wisp: [0.75, 0.45, 1.0], core: [1.0, 0.82, 0.86], sky: [[0.004, 0.0012, 0.008], [0.015, 0.004, 0.018]] },
};
function deep({ time, W, H, y0, y1 }) {
  const T = DEEP[time], out = new Float32Array(W * (y1 - y0) * 3), trans = new Float32Array(W * (y1 - y0)), asp = W / H, oct = H > 1500 ? 9 : H > 800 ? 8 : 7, o = T.s;
  for (let j = y0; j < y1; j++) for (let i = 0; i < W; i++) {
    const x = ((i + 0.5) / W) * asp, y = (j + 0.5) / H, k = ((j - y0) * W + i) * 3, dx = x - T.at[0], dy = (y - T.at[1]) * T.flat, r0 = Math.sqrt(dx * dx + dy * dy), a = T.turn * Math.exp(-r0 * 1.9) + 0.25, c = Math.cos(a), s = Math.sin(a), X = dx * c - dy * s, Y = dx * s + dy * c;
    const w1 = fbm(X * 1.05 + o, Y * 1.05 + 8.2, 4), w2 = fbm(X * 1.05 + o + 21.7, Y * 1.05 + 1.3, 4), qx = X + 0.44 * w1, qy = Y + 0.40 * w2, v1 = fbm(qx * 2.5 + 5.2, qy * 2.5 + o, 5), v2 = fbm(qx * 2.5 + 44.1, qy * 2.5 + 12.8 + o, 5), px = qx + 0.17 * v1, py = qy + 0.17 * v2;
    const g = fbm(px * 1.9 + 17.3, py * 1.9 + o, oct, 0.54) * 0.5 + 0.5, th = ridge(px * 2.5 + 2.2 + o, py * 2.5 + 51.0, oct - 1), th2 = ridge(px * 5.0 + 80.2, py * 5.0 + 15.0 + o, oct - 2);
    const rr = Math.sqrt(qx * qx + qy * qy), env = 0.20 + 0.80 * Math.exp(-((rr / 0.62) ** 2)), d = sm(0.28, 0.95, g * 0.76 + th * 0.36) * env, dust = sm(0.46, 0.92, ridge(qx * 1.45 + 71.0, qy * 1.45 + 33.0 + o, oct - 1) * 0.74 + g * 0.30) * (0.30 + 0.70 * env), lit = 0.30 + 1.25 / (1 + (r0 / 0.24) ** 2) + 0.35 / (1 + (((x - T.at[0] * 0.35 - 0.1) ** 2 + (y - 0.2) ** 2) / 0.05));
    const hu = cl(0.78 - rr * 0.95 + fbm(x * 1.1 + 90 + o, y * 1.1 + 14, 3) * 0.85 + 0.30 * (g - 0.5)), z = hu * 3, z0 = Math.min(2, Math.floor(z)), zf = sm(0, 1, z - z0), A = T.hue[z0], B = T.hue[z0 + 1], m = ((d * 0.50 + d * d * 1.30) * lit * 0.62 + env * 0.016 + th2 * th2 * d * lit * 0.40) * T.neb, wp = th * th * th * (1 - d * 0.6) * (0.20 + 0.75 * sm(0.30, 0.75, w2 + 0.5)) * 0.16 * (0.35 + 0.65 * env) * T.neb, hot = (0.95 * Math.exp(-((r0 / 0.050) ** 2)) + 0.42 * Math.exp(-r0 / 0.075) + 0.10 * Math.exp(-r0 / 0.30)) * (0.75 + 0.5 * g), co = d * d * d * Math.max(0, lit - 0.6) * 0.95 * T.neb + hot, tr = Math.exp(-dust * 1.9), t2 = 0.45 + 0.55 * tr;
    for (let q = 0; q < 3; q++) out[k + q] = (T.sky[0][q] + (T.sky[1][q] - T.sky[0][q]) * env) * t2 + ((A[q] + (B[q] - A[q]) * zf) * m + T.wisp[q] * wp) * tr + T.core[q] * co * (0.35 + 0.65 * tr); trans[k / 3] = tr * (1 - 0.7 * Math.min(1, hot));
  }
  return { out, trans };
}

// ---------- Deep Orbit: a giant planet with rings ----------
function orbit({ W, H, y0, y1 }) {
  const out = new Float32Array(W * (y1 - y0) * 3), trans = new Float32Array(W * (y1 - y0)), asp = W / H, C = [1.17, 0.545], R = 0.335, tilt = 0.27, rot = -0.30, cr = Math.cos(rot), sr = Math.sin(rot), nrm = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); }, Lt = nrm([-0.78, -0.36, 0.46]), hi = H > 1500 ? 2 : 0;
  // the ring's plane: seen from a little above. Points are (x to the right, y down, z towards us), turned by "rot" on the screen
  const N = [0, -Math.cos(Math.asin(tilt)), tilt], turn = ([x, y, z]) => [x * cr - y * sr, x * sr + y * cr, z], Nr = turn(N), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const band = (q) => { if (q < 1.24 || q > 2.32) return 0; const f = n2(q * 9, 3.3) * 0.5 + n2(q * 31, 7.7) * 0.32 + n2(q * 96, 1.1) * 0.18, gap = 1 - 0.94 * Math.exp(-(((q - 1.945) / 0.026) ** 2)) - 0.55 * Math.exp(-(((q - 2.21) / 0.008) ** 2)); return cl((0.62 + 0.75 * f) * gap * sm(1.24, 1.40, q) * (1 - sm(2.27, 2.32, q)) * (q < 1.52 ? 0.42 + 0.58 * sm(1.40, 1.56, q) : 1)); };
  for (let j = y0; j < y1; j++) for (let i = 0; i < W; i++) {
    const x = ((i + 0.5) / W) * asp, y = (j + 0.5) / H, k = ((j - y0) * W + i) * 3, u = (x - C[0]) / R, v = (y - C[1]) / R, r = Math.sqrt(u * u + v * v), c = [0, 0, 0]; let tr = 1;
    // far behind: thin blue and violet gas
    const w1 = fbm(x * 1.1 + 13.1, y * 1.1 + 88.2, 4), w2 = fbm(x * 1.1 + 51.7, y * 1.1 + 31.3, 4), g = fbm(x * 1.9 + 0.8 * w1 + 7.3, y * 1.9 + 0.8 * w2 + 19.9, 8 + hi / 2, 0.54) * 0.5 + 0.5, th = ridge(x * 2.2 + 0.7 * w1 + 2.2, y * 2.2 + 0.7 * w2 + 11.0, 7), d = sm(0.34, 0.95, g * 0.76 + th * 0.34), mx = sm(-0.4, 0.5, w1 + (x - 0.8) * 0.4), away = 0.35 + 0.65 * Math.exp(-(((x - 0.42) / 0.62) ** 2) - ((y - 0.30) / 0.42) ** 2); for (let q = 0; q < 3; q++) c[q] = [0.0022, 0.0030, 0.0140][q] + ([0.05, 0.20, 1.0][q] * (1 - mx) + [0.46, 0.12, 1.0][q] * mx) * (d * 0.30 + d * d * 0.55) * away + [0.05, 0.55, 1.0][q] * th * th * th * 0.030; tr = Math.exp(-sm(0.55, 0.95, th) * 0.8);
    // the ring where this line of sight meets its plane
    const z = -(Nr[0] * u + Nr[1] * v) / Nr[2], q = Math.sqrt(u * u + v * v + z * z), op = band(q); let ring = null;
    if (op > 0.003) { const P = [u, v, z], b = dot(P, Lt), cc = dot(P, P) - 1, disc = b * b - cc, sh = b < 0 && disc > 0 ? 1 - sm(0, 0.10, disc) : 1, f = 0.55 + 0.45 * n2(q * 14, 9.1), br = (0.10 + 0.90 * sh) * (0.72 + 0.35 * f); ring = [0.62 + 0.18 * f, 0.66 + 0.10 * f, 1.0].map((s, n) => s * br * [0.62, 0.66, 0.86][n]); }
    const over = (o, col) => { for (let n = 0; n < 3; n++) c[n] = c[n] * (1 - o) + col[n] * o; tr *= 1 - o; };
    if (ring && z < 0) over(op * 0.92, ring);
    // the planet, with bands that swirl
    const aa = cl((1 - r) * R * H / 1.3 + 0.5); if (aa > 0) {
      const zz = Math.sqrt(Math.max(0, 1 - r * r)), n = [u, v, zz], lat = -dot(n, Nr), lon = Math.atan2(u * cr + v * sr, zz * 0.98 + v * 0.1), wv = fbm(lon * 2.4 + 5, lat * 7 + 3, 5) * 0.055 + fbm(lon * 7 + 1, lat * 22, 6) * 0.018, L = lat + wv, bnd = n2(L * 6.2 + 4.4, 1.7) * 0.6 + n2(L * 15 + 9.1, 4.2) * 0.32 + n2(L * 41, 8.8) * 0.16, t = cl(0.5 + bnd * 0.75), base = [0.055 + 0.30 * t * t, 0.10 + 0.32 * t * t, 0.46 + 0.50 * t], dl = dot(n, Lt), li = sm(-0.16, 0.95, dl);
      // the ring's shadow on it
      const h = dot(n, Nr), e2 = dot(Lt, Nr), s = -h / e2; let sh = 1; if (s > 0) { const P = [n[0] + Lt[0] * s, n[1] + Lt[1] * s, n[2] + Lt[2] * s]; sh = 1 - 0.78 * band(Math.hypot(...P)); }
      const rim = Math.pow(1 - zz, 3.2), col = base.map((b, m) => b * li * 1.45 * sh + [0.10, 0.42, 1.0][m] * rim * (0.10 + 1.5 * sm(-0.35, 0.7, dl)) + 0.0012 * [0.5, 0.7, 2][m]); for (let m = 0; m < 3; m++) c[m] = c[m] * (1 - aa) + col[m] * aa; tr *= 1 - aa; }
    // its air, just outside the edge on the lit side
    if (r >= 1 && r < 1.4) { const f = Math.exp(-(r - 1) / 0.022) * 0.50 + Math.exp(-(r - 1) / 0.10) * 0.10, s = sm(-0.5, 0.8, (u * Lt[0] + v * Lt[1]) / r); for (let m = 0; m < 3; m++) c[m] += [0.10, 0.40, 1.0][m] * f * s; }
    if (ring && z >= 0) over(op * 0.92, ring);
    out[k] = c[0]; out[k + 1] = c[1]; out[k + 2] = c[2]; trans[k / 3] = tr;
  }
  return { out, trans };
}

// ---------- silk: soft folds of cloth, dark (Silk Waves) and light (Pearl Dawn) ----------
function silk({ time, W, H, y0, y1 }) {
  const lightOne = time === "pearl", out = new Float32Array(W * (y1 - y0) * 3), trans = new Float32Array(W * (y1 - y0)), asp = W / H, an = lightOne ? 0.36 : -0.46, ca = Math.cos(an), sa = Math.sin(an), E = 0.0012, z0 = lightOne ? 31.7 : 0;
  // folds: a wave along the cloth, pulled out of line by slow noise, with sharper creases on one side
  const hgt = (x, y) => { const u = (x - 0.9) * ca - (y - 0.5) * sa, v = (x - 0.9) * sa + (y - 0.5) * ca, a = n2(u * 0.55 + 3.3 + z0, v * 0.7 + 7.1), b = n2(u * 1.0 + 21.4 + z0, v * 1.3 + 2.7), fan = 1 + 0.55 * u, t = v * 3.1 * fan + a * 2.1 + 0.42 * Math.sin(u * 1.9 + b * 2.4), s = Math.sin(t * Math.PI), f = s + 0.24 * Math.sin(2 * t * Math.PI + 0.9), f2 = Math.sin(t * Math.PI * 3 + a * 7 + 1.0); return 0.070 * f + 0.0115 * f2 * (0.55 + 0.45 * s) + 0.010 * n2(u * 1.4 + 9, v * 7.5 + a * 4); };
  const D = [[0.010, 0.008, 0.050], [0.17, 0.05, 0.72], [0.95, 0.10, 0.52], [0.04, 0.46, 1.0]], Lc = [[0.50, 0.44, 1.0], [1.0, 0.50, 0.80], [1.0, 0.68, 0.44], [0.40, 0.72, 1.0]];
  for (let j = y0; j < y1; j++) for (let i = 0; i < W; i++) {
    const x = ((i + 0.5) / W) * asp, y = (j + 0.5) / H, k = ((j - y0) * W + i) * 3, h = hgt(x, y), gx = (hgt(x + E, y) - h) / E, gy = (hgt(x, y + E) - h) / E, l = Math.sqrt(1 + gx * gx + gy * gy), nx = -gx / l, ny = -gy / l, nz = 1 / l;
    const df = cl(nx * -0.46 + ny * -0.66 + nz * 0.60), nh = cl(nx * -0.26 + ny * -0.38 + nz * 0.888), sp = Math.pow(nh, 60), sp2 = Math.pow(nh, 10), edge = Math.pow(1 - nz, 1.5), p = cl(x / asp + 0.20 * (y - 0.5) + 0.9 * h), c = [0, 0, 0], t1 = sm(0.08, 0.60, p), t2 = sm(0.48, 1.0, p), cold = sm(0.44, 0.0, p);
    for (let q = 0; q < 3; q++) { if (lightOne) { const b2 = (Lc[0][q] * (1 - t1) + Lc[1][q] * t1) * (1 - t2) + Lc[2][q] * t2, col = b2 * (1 - cold * 0.75) + Lc[3][q] * cold * 0.75, sh = cl(0.16 + 1.05 * df); c[q] = col * (0.46 + 0.30 * sh) + (0.62 * sh * sh + 0.07) + 0.55 * sp + 0.10 * sp2; } else { const base = D[1][q] * (1 - t2) + D[2][q] * t2, col = base * (1 - cold * 0.85) + D[3][q] * cold * 0.85; c[q] = D[0][q] * 0.35 + col * (0.012 + 0.80 * df * df * df) + (0.62 * col + 0.30) * sp * 0.95 + col * sp2 * 0.22 + col * edge * 0.09; } }
    out[k] = c[0]; out[k + 1] = c[1]; out[k + 2] = c[2]; trans[k / 3] = 0;
  }
  return { out, trans };
}

// ---------- Polar Lights: curtains of light over mountains and a still lake ----------
function polar({ W, H, y0, y1 }) {
  const out = new Float32Array(W * (y1 - y0) * 3), trans = new Float32Array(W * (y1 - y0)), asp = W / H, SH = 0.745, C = [[0.46, 0.12, 1.05, 3.1, 1.0, 0.33], [0.30, 0.10, 0.90, 17.7, 0.80, 0.36], [0.60, 0.065, 1.6, 40.2, 0.62, 0.19]];
  const sky = (x, y) => { const c = [0.0016 + 0.004 * y, 0.0045 + 0.020 * y * y, 0.014 + 0.028 * y]; let hide = 0;
    for (const [b, amp, f, s, pw, ht] of C) { const wob = fbm(x * f + s, 1.7 + s, 3), fold = fbm(x * 3.4 + s + wob * 2, y * 0.7 + s, 4), base = b + amp * 2 * wob + 0.03 * fold, up = base - y; if (up < -0.05) continue; const ray = 0.45 + 0.55 * fbm((x + up * 0.10 * wob) * 26 + s, up * 1.1, 4) + 0.25 * fbm((x + up * 0.10 * wob) * 95 + s, up * 1.6, 3), str = sm(-0.30, 0.55, fbm(x * 1.3 + s + 9, 5.5, 3) + 0.12), low = up < 0 ? Math.exp(-((up / 0.012) ** 2)) : 1, a = pw * str * Math.max(0, ray) * low * Math.exp(-Math.max(0, up) / (ht * (0.55 + 0.75 * Math.max(0, fold + 0.5)))) * 0.80, t = cl(up / (ht * 1.05)); c[0] += a * (0.06 + 0.60 * t * t); c[1] += a * (0.95 * (1 - t) ** 1.2 + 0.10); c[2] += a * (0.36 + 0.55 * t); hide += a; } return [c, Math.max(0, 1 - hide * 1.1)]; };
  // three rows of mountains: far ones pale in the mist, near ones almost black, a little light on the snow
  const M = [[0.700, 0.300, 0.95, 5.1, [0.0040, 0.0165, 0.0225], 1], [0.728, 0.200, 1.35, 23.9, [0.0016, 0.0068, 0.0100], 0.55], [0.752, 0.085, 2.6, 61.3, [0.0004, 0.0016, 0.0025], 0]];
  const tops = M.map(([b, a, f, s], n) => { const L = new Float32Array(W); for (let i = 0; i < W; i++) { const x = ((i + 0.5) / W) * asp; L[i] = b - a * (ridge(x * f + s, s * 1.7, H > 1500 ? 10 : 9, 0.46) - 0.34) - (n === 2 ? 0.014 * Math.max(0, n2(x * 85, 3)) + 0.010 * Math.max(0, n2(x * 190, 9)) : 0); } return L; });
  const scene = (i, x, y) => { let [c, tr] = sky(x, y); M.forEach(([b, a, f, s, col, snow], n) => { const top = tops[n][i], e = cl((y - top) * H / 1.4); if (e <= 0) return; const dp = y - top, w = 0.010 * fbm(x * 18 + s, y * 18, 4), face = ridge((x + w) * 7.5 + dp * 3.2 + s, (y + w) * 4.6 + s, 7, 0.5), sn = snow * sm(0.30, 0.62, face) * sm(0.20, 0.0, dp) * 0.85, fog = sm(0.02, 0.20, dp) * [0.9, 0.6, 0.0][n], v = [0, 1, 2].map((m) => col[m] * (0.75 + 0.5 * face) + sn * [0.0045, 0.0290, 0.0300][m] + fog * [0.0028, 0.0175, 0.0220][m]); c = c.map((q, m) => q * (1 - e) + v[m] * e); tr *= 1 - e; }); return [c, tr]; };
  for (let j = y0; j < y1; j++) for (let i = 0; i < W; i++) { const x = ((i + 0.5) / W) * asp, y = (j + 0.5) / H, k = ((j - y0) * W + i) * 3; let c, tr;
    if (y < SH) [c, tr] = scene(i, x, y); else { const d = y - SH, rp = fbm(x * 5 / (0.25 + d * 3), d * 130 / (0.35 + d * 5), 4), my = SH - d * 1.32 + rp * (0.003 + d * 0.070), ii = cl(Math.round(i + rp * d * 0.10 * W), 0, W - 1), [q] = scene(ii, ((ii + 0.5) / W) * asp, Math.max(0, my)); c = q.map((v, m) => v * (0.66 - d * 0.70) + [0.0008, 0.0030, 0.0050][m] + Math.max(0, rp) * [0.0008, 0.004, 0.005][m]); c[1] += Math.exp(-d / 0.0025) * 0.006; c[2] += Math.exp(-d / 0.0025) * 0.007; tr = 0; }
    out[k] = c[0]; out[k + 1] = c[1]; out[k + 2] = c[2]; trans[k / 3] = tr * (y < SH ? 1 : 0); }
  return { out, trans };
}

// ---------- Daybreak: a sea of clouds in the first light ----------
function daybreak({ W, H, y0, y1 }) {
  const out = new Float32Array(W * (y1 - y0) * 3), trans = new Float32Array(W * (y1 - y0)), asp = W / H, yh = 0.455, sx = 1.28, sy = 0.415, oct = H > 1500 ? 8 : 7, big = H > 1500 ? 90 : 70;
  // the top of the clouds: big heaps with small round ones on them. A line of sight goes forward until it meets it
  const puff = (u, v, o) => { let s = 0, a = 1, n = 0, x = u, y = v; for (let i = 0; i < o; i++) { const q = Math.abs(n2(x, y)) * 1.55; s += a * (1 - q) * (1 - q * 0.35); n += a; a *= 0.50; const t = x * 1.62 - y * 1.18 + 11.3; y = x * 1.18 + y * 1.62 + 7.9; x = t; } return s / n; };
  const top = (u, v, o) => { const w = n2(u * 0.23 + 3, v * 0.23 + 8), a = n2(u * 0.50 + w + 40, v * 0.50 + 7), heap = sm(-0.45, 0.65, a + 0.5 * w); return heap * 0.55 + (0.16 + 0.44 * heap) * (puff(u * 0.62 + w * 0.8, v * 0.62 + 5, o) - 0.45); };
  const CH = 1.55, K = 1.05;
  for (let j = y0; j < y1; j++) for (let i = 0; i < W; i++) { const x = ((i + 0.5) / W) * asp, y = (j + 0.5) / H, k = ((j - y0) * W + i) * 3, sd = Math.hypot((x - sx) * 0.8, y - sy), t = cl(y / yh), c = [0, 0, 0];
    const hiC = [0.10, 0.28, 0.78], mid = [0.38, 0.52, 0.95], low = [1.0, 0.62, 0.56], g1 = sm(0, 0.74, t), g2 = sm(0.48, 1.02, t), glow = [1.0, 0.70, 0.42]; for (let q = 0; q < 3; q++) c[q] = (hiC[q] * (1 - g1) + mid[q] * g1) * (1 - g2 * 0.85) + low[q] * g2 * 0.85 + glow[q] * (0.60 * Math.exp(-sd / 0.09) + 0.40 * Math.exp(-sd / 0.32)) + [1.0, 0.94, 0.80][q] * 5 * Math.exp(-((sd / 0.026) ** 2));
    const hi = sm(0.50, 0.82, fbm(x * 1.2 + y * 0.9 + 0.7 * fbm(x * 1.4, y * 4 + 3, 3), y * 5.2 + 40, oct, 0.55) * 0.5 + 0.5) * (1 - sm(0.66, 0.98, t)) * 0.55; for (let q = 0; q < 3; q++) c[q] = c[q] * (1 - hi) + [1.0, 0.88, 0.92][q] * hi;
    // the ray: from CH up, forward and down
    const dyr = (y - yh) / K, dxr = (x - 0.9) / K; if (dyr > -0.035) { let z = 1.1, hit = 0, pz = z, st = 0.035; for (let n = 0; n < big * 2; n++) { const ya = CH - dyr * z, h = top(dxr * z + 20, z + 5, 4); if (ya < h) { hit = z; break; } if (ya > 1.25 && dyr <= 0) { break; } pz = z; z += Math.max(st * z * 0.55, (ya - 1.2) * 0.5); if (z > 90) break; }
      if (!hit && dyr > 0.002 && z > 90) hit = 90; if (hit) { let a = pz, b = hit; for (let n = 0; n < 7; n++) { const m = (a + b) / 2; if (CH - dyr * m < top(dxr * m + 20, m + 5, 5)) b = m; else a = m; } const Z = b, u = dxr * Z + 20, v = Z + 5, o = Math.max(4, oct - Math.floor(Math.log2(Math.max(1, Z / 4)))), h = top(u, v, o), E = 0.012 + Z * 0.0012, gu = (top(u + E, v, o) - h) / E, gv = (top(u, v + E, o) - h) / E, l = Math.sqrt(1 + gu * gu + gv * gv), Lx = (sx - 0.9) * 0.80, Lz = 0.86, Ly = 0.36, ll = Math.hypot(Lx, Lz, Ly), dl = (-gu * Lx - gv * Lz + Ly) / (l * ll), up = 1 / l, li = sm(-0.30, 0.95, dl), deepn = sm(-0.10, 0.55, h), far = 1 - Math.exp(-Z / 17), near = Math.exp(-(((x - sx) / 0.62) ** 2));
        const shade = [0.27, 0.34, 0.76], lit = [1.0, 0.78 - 0.06 * near, 0.74 - 0.20 * near]; for (let q = 0; q < 3; q++) { let v2 = shade[q] * (0.60 + 0.40 * deepn) * (0.72 + 0.28 * up) * (1 - li * 0.55) + lit[q] * li * (0.55 + 0.45 * deepn) * 0.98; const mist = [0.92, 0.62 + 0.04 * near, 0.68 - 0.12 * near][q] + glow[q] * 0.22 * near; c[q] = v2 * (1 - far * 0.88) + mist * far * 0.88; } } }
    out[k] = c[0] * 1.5; out[k + 1] = c[1] * 1.5; out[k + 2] = c[2] * 1.5; trans[k / 3] = 0; }
  return { out, trans };
}

const PAINT = (t) => (TIMES[t] ? paint : DEEP[t] ? deep : { orbit, silk, pearl: silk, polar, daybreak }[t]), LOOK = (t) => TIMES[t] || { expo: { orbit: 1.35, silk: 1.45, pearl: 1.75, polar: 1.75, daybreak: 1.15 }[t] || 1.2, stars: { orbit: 0.9, polar: 0.45, silk: 0, pearl: 0, daybreak: 0 }[t] ?? 0.95, plain: /pearl|daybreak/.test(t) };

function stars(T, C, tr, W, H) {
  if (!T.stars) return;
  const r = rand(77), u = H / 1080, asp = W / H, add = (x, y, f, c, s) => { const n = Math.ceil(s * 3.2), X = Math.floor(x), Y = Math.floor(y); for (let j = Y - n; j <= Y + n; j++) for (let i = X - n; i <= X + n; i++) { if (i < 0 || j < 0 || i >= W || j >= H) continue; const d = (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2, v = f * Math.exp(-d / (2 * s * s)) * tr[j * W + i], k = (j * W + i) * 3; C[k] += c[0] * v; C[k + 1] += c[1] * v; C[k + 2] += c[2] * v; } };
  const col = () => { const t = r(); return t < 0.30 ? [0.62, 0.76, 1.0] : t < 0.66 ? [0.86, 0.92, 1.0] : t < 0.84 ? [1.0, 0.95, 0.86] : t < 0.95 ? [1.0, 0.80, 0.58] : [1.0, 0.62, 0.50]; }, cool = () => (r() < 0.55 ? [0.66, 0.78, 1.0] : [0.90, 0.94, 1.0]);
  // far stars, thicker along the band, then nearer ones, then a few bright ones with a glow
  for (let i = 0; i < 5200; i++) { const x = r() * asp, y = r() * 0.95, by = -(x - 0.89) * Math.sin(0.17) + (y - 0.235) * Math.cos(0.17), keep = 0.28 + 0.72 * Math.exp(-((by / 0.17) ** 2)); const f = r(), c = col(); if (r() > keep) continue; add(x * H, y * H, (0.05 + 0.22 * f * f * f) * T.stars, c, 0.62 * u); }
  for (let i = 0; i < 620; i++) { const f = Math.pow(r(), 5), c = col(); add(r() * W, r() * 0.95 * H, (0.22 + 1.5 * f) * T.stars, c, (0.66 + 0.30 * f) * u); }
  for (let i = 0; i < 34; i++) { const x = r() * W, y = r() * 0.80 * H, f = 0.4 + 0.6 * r(), c = cool(); add(x, y, 3.2 * f * T.stars, c, 0.95 * u); const hc = [0.62, 0.52, 1.0]; add(x, y, 0.16 * f * T.stars, hc, 4.2 * u); add(x, y, 0.030 * f * T.stars, hc, 11 * u); if (f > 0.86) for (const [ax, ay] of [[1, 0], [0, 1]]) for (let q = -26; q <= 26; q++) { const v = 0.22 * f * T.stars * Math.exp(-Math.abs(q) / 7); add(x + ax * q * u, y + ay * q * u, v, c, 0.55 * u); } }
}

// soft light around bright parts (small copies, blurred, added back)
function bloom(C, W, H, amount) {
  for (const [f, a, s] of [[4, 0.10 * amount, 3], [16, 0.10 * amount, 4]]) { const w = Math.ceil(W / f), h = Math.ceil(H / f), S = new Float32Array(w * h * 3), N = new Float32Array(w * h);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 3, q = ((y / f) | 0) * w + ((x / f) | 0); N[q]++; for (let c = 0; c < 3; c++) S[q * 3 + c] += Math.min(6, Math.max(0, C[k + c] - 0.10)); } for (let q = 0; q < w * h; q++) for (let c = 0; c < 3; c++) S[q * 3 + c] /= N[q];
    const K = []; let t = 0; for (let i = -s * 3; i <= s * 3; i++) { const v = Math.exp((-i * i) / (2 * s * s)); K.push(v); t += v; } const D = new Float32Array(S.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let v = 0; for (let i = 0; i < K.length; i++) v += K[i] * S[(y * w + cl(x + i - s * 3, 0, w - 1)) * 3 + c]; D[(y * w + x) * 3 + c] = v / t; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let v = 0; for (let i = 0; i < K.length; i++) v += K[i] * D[(cl(y + i - s * 3, 0, h - 1) * w + x) * 3 + c]; S[(y * w + x) * 3 + c] = v / t; }
    for (let y = 0; y < H; y++) { const fy = cl(y / f - 0.5, 0, h - 1), Y = Math.min(h - 2, Math.floor(fy)), v = fy - Y; for (let x = 0; x < W; x++) { const fx = cl(x / f - 0.5, 0, w - 1), X = Math.min(w - 2, Math.floor(fx)), z = fx - X, k = (y * W + x) * 3, q = (Y * w + X) * 3; for (let c = 0; c < 3; c++) C[k + c] += a * f ** 0.5 * ((S[q + c] * (1 - z) + S[q + 3 + c] * z) * (1 - v) + (S[q + w * 3 + c] * (1 - z) + S[q + w * 3 + 3 + c] * z) * v); } } }
}

if (!isMainThread) { const r = PAINT(workerData.time)(workerData); parentPort.postMessage(r, [r.out.buffer, r.trans.buffer]); }
else if (require.main === module) (async () => {
  const [time = "night", w = "960", file = "out.bmp", th = "2"] = process.argv.slice(2), W = +w, H = Math.round((W * 9) / 16), n = +th, T = LOOK(time), t0 = Date.now(), C = new Float32Array(W * H * 3), tr = new Float32Array(W * H);
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, no) => { const y0 = Math.round((H * i) / n), y1 = Math.round((H * (i + 1)) / n), k = new Worker(__filename, { workerData: { time, W, H, y0, y1 } }); k.on("message", (r) => { C.set(r.out, y0 * W * 3); tr.set(r.trans, y0 * W); ok(); }); k.on("error", no); })));
  stars(T, C, tr, W, H); bloom(C, W, H, T.sun ? 1.25 : T.plain ? 0.35 : 1);
  // exposed like film: bright parts roll off softly, colors stay
  const row = (W * 3 + 3) & ~3, B = Buffer.alloc(54 + row * H), r = rand(5); B.write("BM"); B.writeUInt32LE(B.length, 2); B.writeUInt32LE(54, 10); B.writeUInt32LE(40, 14); B.writeInt32LE(W, 18); B.writeInt32LE(H, 22); B.writeUInt16LE(1, 26); B.writeUInt16LE(24, 28);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * W + x) * 3, vg = 1 - 0.16 * (((x / W - 0.5) * 2) ** 2 * 0.8 + ((y / H - 0.5) * 2) ** 2 * 0.5) ** 1.4, a = C[k] * T.expo * vg, b = C[k + 1] * T.expo * vg, c = C[k + 2] * T.expo * vg, l = Math.max(a, b, c, 1e-6), m0 = (l * (1 + l / 9)) / (1 + l), m = Math.min(1, 1.16 * Math.pow(m0, 1.10)), q = m / l, o = 54 + (H - 1 - y) * row + x * 3, hot = cl((l - 1.6) / 6), lu = (a * 0.25 + b * 0.55 + c * 0.20) * q, v = [a * q, b * q, c * q].map((z) => Math.max(0, lu + (z - lu) * 1.12)).map((z) => z + (m - z) * hot * 0.75); for (let i = 0; i < 3; i++) { const s = v[i] <= 0.0031308 ? v[i] * 12.92 : 1.055 * Math.pow(v[i], 1 / 2.4) - 0.055; B[o + 2 - i] = cl(Math.floor(s * 255 + 0.5 + (r() - r()) * 0.5), 0, 255); } }
  fs.writeFileSync(file, B); console.log(time, W + "x" + H, ((Date.now() - t0) / 1000).toFixed(1) + " s");
})();
