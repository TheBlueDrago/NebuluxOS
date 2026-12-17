// Looks at drawn pages (.ppm, 72 dots per inch) of signed.pdf from tests/pdf.cjs: is every mark where it was put?
const fs = require("fs"); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? "ok   " : "FAIL ") + m); };
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f), h = /^P6\s+(?:#[^\n]*\s+)?(\d+)\s+(\d+)\s+(\d+)\s/.exec(b.subarray(0, 200).toString("latin1")), w = +h[1], o = h[0].length, at = (x, y) => [...b.subarray(o + (y * w + x) * 3, o + (y * w + x) * 3 + 3)], n = f.split(/[\\/]/).pop();
  const near = (x, y, t) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (t(at(x + dx, y + dy))) return true; return false; };
  ok(w === (/2\.ppm$/.test(f) ? 280 : 400), n + " is " + w + " x " + h[2]); const y = at(20, 92); ok(y[0] > 240 && y[1] > 220 && y[2] < 200, n + ": highlighter " + y); ok(near(10, 125, (c) => c[0] > 180 && c[1] < 110), n + ": red box"); ok(near(120, 111, (c) => c[0] > 180 && c[1] < 130), n + ": red oval"); ok(near(112, 163, (c) => c[1] > 130 && c[0] < 120), n + ": green arrow's head " + at(112, 163)); ok(near(50, 60, (c) => c[2] > 170 && c[0] < 120), n + ": blue pen"); let dark = 0; for (let yy = 20; yy < 36; yy++) for (let x = 20; x < 100; x++) if (at(x, yy)[0] < 110) dark++; ok(dark > 60, n + ": the words, the right way up (" + dark + ")"); const p = at(190, 75), q = at(230, 75); ok(p[0] < 250 && q[0] < 250 && Math.abs(p[0] - 255) > 3, n + ": the picture " + p + " / " + q);
}
process.exit(bad ? 1 : 0);
