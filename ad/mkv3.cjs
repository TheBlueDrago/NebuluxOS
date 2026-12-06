// Makes ad-v3.html (the slower Nebulux OS ad with protection and a chart against other systems) from ad-v.html.
const fs = require("fs"), path = require("path");
let s = fs.readFileSync(path.join(__dirname, "ad-v.html"), "utf8");
let n = 0;
const R = (a, b, all) => { if (!s.includes(a)) throw new Error("not found: " + a.slice(0, 90)); s = all ? s.split(a).join(b) : s.replace(a, b); n++; };

// pictures
R('"web-download", "logo-big", "wall"];', '"web-download", "logo-big", "wall", "vault", "write", "translate"];');
// versions
R('"New: Nebulux OS 3.2.2"', '"New: Nebulux OS 4.8.1"', true);
R('"Nebulux OS 3.2.2  ·  Runs from a USB stick"', '"Nebulux OS 4.8.1  ·  Runs from a USB stick"', true);

// ---- portrait opening: no words flashing by; one line that stays ----
const openStart = s.lastIndexOf("function sOpen(l, d, t) {"), openEnd = s.indexOf("function sDesktop(l, d, t) {", openStart);
s = s.slice(0, openStart) + `function sOpen(l, d, t) {
  bg(t, 1);
  const pa = ease(l / .5); if (pa > 0) { x.save(); x.globalAlpha = pa; x.font = F(700, 28); const s1 = "New: Nebulux OS 4.8.1", w1 = x.measureText(s1).width, w = w1 + 150; rr(W / 2 - w / 2, 470, w, 56, 28); x.fillStyle = "rgba(255,255,255,.07)"; x.fill(); x.strokeStyle = "rgba(255,255,255,.14)"; x.lineWidth = 1.5; x.stroke(); rr(W / 2 + w / 2 - 104, 478, 88, 40, 20); x.fillStyle = "#22c55e"; x.fill(); text("FREE", W / 2 + w / 2 - 60, 499, F(900, 22), "#04210f"); text(s1, W / 2 - w / 2 + 28, 499, F(700, 28), "#e9e4ff", "left"); x.restore(); }
  const m = ease(l / .8), wh = Math.round(150 + 105 * ease((l - .3) / .8));
  text("Meet", W / 2, 650 + (1 - m) * 30, F(900, 150), \`rgb(\${wh},\${wh},\${wh})\`, "center", m);
  text("Nebulux OS.", W / 2, 810 + (1 - m) * 30, F(900, 150), \`rgb(\${wh},\${wh},\${wh})\`, "center", m);
  text("A whole computer", W / 2, 975, F(800, 72), "#c4b5fd", "center", ease((l - .9) / .6));
  const u = ease((l - 1.4) / .6); if (u > 0) { x.save(); x.font = F(900, 100); const s = "on a USB stick.", ww = x.measureText(s).width; const g = x.createLinearGradient(W / 2 - ww / 2, 0, W / 2 + ww / 2, 0); g.addColorStop(0, "#fb7185"); g.addColorStop(.5, "#f0abfc"); g.addColorStop(1, "#a78bfa"); x.globalAlpha = u; x.fillStyle = g; x.textAlign = "center"; x.textBaseline = "middle"; x.shadowColor = "rgba(240,171,252,.45)"; x.shadowBlur = 40; x.fillText(s, W / 2, 1095 + (1 - u) * 40); x.restore(); }
  ["Free. Safe. Fast on the PC you already have."].forEach((s, i) => text(s, W / 2, 1240 + i * 52, F(600, 38), "#b9b0dc", "center", ease((l - 2.2) / .6)));
  const ba = ease((l - 2.8) / .6); pill("Download free  →", W / 2, 1420, 34, "#fff", "#1d1040", ba); pill("Try it in your browser", W / 2, 1545, 34, "rgba(255,255,255,.1)", "#fff", ba, "rgba(255,255,255,.18)");
  if (l > d - .3) { const v = (l - (d - .3)) / .3; x.fillStyle = \`rgba(255,255,255,\${v * v * .95})\`; x.fillRect(0, 0, W, H); }
}
` + s.slice(openEnd);

// ---- the six reasons: one every two beats, not every beat ----
const keysAt = s.lastIndexOf("function sKeys(l, d, t) {");
s = s.slice(0, keysAt) + s.slice(keysAt).replace("const v = (l - .5 - i * BEAT) / .35;", "const v = (l - .6 - i * BEAT * 1.6) / .45;").replace("const glow = Math.exp(-Math.max(0, l - .5 - i * BEAT) * 3);", "const glow = Math.exp(-Math.max(0, l - .6 - i * BEAT * 1.6) * 2);");
R('headline([{ s: "Why people" }, { s: "switch.", g: true }], l - .05, 430, 84);', 'headline([{ s: "Why it\'s a" }, { s: "good OS.", g: true }], l - .05, 430, 84);');

// ---- features: newer ones, and longer on each ----
R(/const HIGHLIGHTS = \[[\s\S]*?\n\];/.exec(s)[0], `const HIGHLIGHTS = [
  ["write", "Built in", "Write, Sheets and Slides", "Reports, budgets and slides for school or work. Save as Word or PDF.", [.19, .21, .73, .75], .46, .45, 1.3],
  ["translate", "New in 4.8.1", "Nebulux Translate", "35 languages. It finds the language by itself and reads it out loud.", [.15, .22, .78, .47], .47, .34, 1.45],
  ["store", "The Nebulux Store", "Your apps, ready to go", "Netflix, Spotify, Discord, Steam and more, each in its own window.", [.165, .145, .79, .665], .48, .42, 1.25],
  ["desks", "Get organized", "Virtual desktops", "One for school, one for games. Drag windows between them.", [.27, .77, .73, .93], .5, .8, 1.5],
];`);
const hlAt = s.lastIndexOf("function sHighlights(l, d, t) {");
s = s.slice(0, hlAt) + s.slice(hlAt).replace("const each = BEAT * 3,", "const each = d / HIGHLIGHTS.length,").replace("const draw = (k, lk, dx, a) => { const [img, kick, title, line, sp, fx, fy, zz] = HIGHLIGHTS[k]; x.save(); x.translate(dx, 0); const z = 1.05 + (zz - 1.05) * inout((lk - .15) / .9);", "const draw = (k, lk, dx, a) => { const [img, kick, title, line, sp, fx, fy, zz] = HIGHLIGHTS[k]; x.save(); x.translate(dx, 0); const z = 1.05 + (zz - 1.05) * inout((lk - .15) / 1.2);").replace("a * ease((lk - .75) / .3), [X, Y, fw, fh]", "a * ease((lk - .9) / .4), [X, Y, fw, fh]").replace("if (i > 0 && li < .38) { const p = inout(li / .38);", "if (i > 0 && li < .5) { const p = inout(li / .5);");

// ---- laptops and updates: slower ----
const lapAt = s.lastIndexOf("function sLaptop(l, d, t) {");
s = s.slice(0, lapAt) + s.slice(lapAt).replace("chip(s, cx, cy, ease((l - .45 - i * BEAT / 2) / .3), 30);", "chip(s, cx, cy, ease((l - .8 - i * BEAT) / .4), 30);");
const upAt = s.lastIndexOf("function sUpdates(l, d, t) {");
s = s.slice(0, upAt) + s.slice(upAt).replace("ease((l - .7 - i * BEAT) / .3), 32,", "ease((l - 1 - i * BEAT * 1.5) / .4), 32,");

// ---- protection: a new scene ----
const PROTECT = `
// Protection: what keeps you safe, every line true of the OS
const SAFE = [
  ["Windows viruses can't run", "It doesn't run .exe programs at all.", '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>', "#22c55e"],
  ["Your passwords, locked", "Nebulux Vault encrypts them with AES-GCM.", '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>', "#38bdf8"],
  ["Sign-in that fights back", "Locks for 30 seconds after 5 wrong tries.", '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', "#a78bfa"],
  ["Secure Boot support", "Built on Debian Linux.", '<path d="M12 3v9"/><path d="M6.3 7.5a8 8 0 1 0 11.4 0"/>', "#fbbf24"],
  ["Your PC's drive stays untouched", "Everything runs from the USB stick.", '<path d="M9 2h6v6H9z"/><path d="M7 8h10v9a5 5 0 0 1-10 0z"/><path d="M12 17v5"/>', "#f472b6"],
];
const SAFE_PATHS = SAFE.map((k) => (k[2].match(/ d="[^"]+"/g) || []).map((p) => new Path2D(p.slice(4, -1))).concat((k[2].match(/<rect[^>]+>/g) || []).map((r) => { const g = (a) => +(r.match(new RegExp(a + '="([^"]+)"')) || [0, 0])[1]; const p = new Path2D(); p.roundRect(g("x"), g("y"), g("width"), g("height"), g("rx")); return p; })).concat((k[2].match(/<circle[^>]+>/g) || []).map((r) => { const g = (a) => +(r.match(new RegExp(a + '="([^"]+)"')) || [0, 0])[1]; const p = new Path2D(); p.arc(g("cx"), g("cy"), g("r"), 0, 7); return p; })));
function sProtect(l, d, t) {
  bg(t, .8);
  kicker("Protection", W / 2, 250, ease(l / .4), "center");
  headline([{ s: "Safe" }, { s: "by design.", g: true }], l - .1, 340, 96);
  // the Vault, a little zoomed in
  const fw = 1000, fh = 560, X = 40, Y = 440, rise = ease((l - .3) / .7);
  x.save(); x.translate(0, (1 - rise) * 60); zoomed(IMG.vault, X, Y, fw, fh, 1.5 + .1 * (l / d), .46, .3, rise); x.restore();
  SAFE.forEach(([title, line, , col], i) => {
    const v = ease((l - 1 - i * BEAT * 1.6) / .4); if (v <= 0) return; const Y2 = 1060 + i * 150;
    x.save(); x.globalAlpha = v; x.translate((1 - v) * 60, 0);
    rr(40, Y2, 1000, 128, 26); x.fillStyle = "rgba(24,18,44,.9)"; x.fill(); x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 2; x.stroke();
    const ig = x.createLinearGradient(64, Y2 + 20, 152, Y2 + 108); ig.addColorStop(0, col); ig.addColorStop(1, "rgba(124,92,255,.9)"); x.fillStyle = ig; rr(64, Y2 + 20, 88, 88, 22); x.fill();
    x.save(); x.translate(72, Y2 + 28); x.scale(3, 3); x.strokeStyle = "#fff"; x.lineWidth = 1.9; x.lineCap = "round"; x.lineJoin = "round"; for (const p of SAFE_PATHS[i]) x.stroke(p); x.restore();
    text(title, 182, Y2 + 48, F(800, 40), "#fff", "left"); text(line, 182, Y2 + 94, F(600, 30), "#c9c0ea", "left");
    x.restore();
  });
}
`;
const compAt = s.lastIndexOf("function sCompare(l, d, t) {");
s = s.slice(0, compAt) + PROTECT + s.slice(compAt);

// ---- the chart: Nebulux OS next to other systems (not Windows 11) ----
const cmpStart = s.lastIndexOf("function sCompare(l, d, t) {"), cmpEnd = s.indexOf("function sWebsite(l, d, t) {", cmpStart);
s = s.slice(0, cmpStart) + `const ROWS3 = [["Price", "Free", "Comes with a Mac", "Comes with a Chromebook"], ["Works on", "PCs from about 2010 on", "Apple computers only", "Chromebooks only"], ["Try it from a USB", "Yes, your drive is untouched", "No", "No"], ["Need a new computer?", "No, use the one you have", "Yes, a Mac", "Yes, a Chromebook"], ["Office apps", "Write, Sheets, Slides", "Pages, Numbers, Keynote", "Docs, Sheets, Slides"]];
function sCompare(l, d, t) {
  bg(t, .8);
  headline([{ s: "Nebulux OS" }], l - .1, 250, 80);
  headline([{ s: "next to other systems.", g: true }], l - .3, 345, 64);
  const X = 24, w = 1032, rowH = 190, Y0 = 470, c0 = X + 22, c1 = X + 250, c2 = X + 535, c3 = X + 790, rows = ROWS3.length;
  const ta = ease((l - .6) / .5); x.save(); x.globalAlpha = ta; rr(X, Y0, w, 110 + rowH * rows, 26); x.fillStyle = "rgba(255,255,255,.05)"; x.fill(); x.strokeStyle = "rgba(255,255,255,.12)"; x.lineWidth = 2; x.stroke();
  x.save(); rr(X, Y0, w, 110 + rowH * rows, 26); x.clip(); const g = x.createLinearGradient(c1 - 16, 0, c2 - 16, 0); g.addColorStop(0, "rgba(124,92,255,.34)"); g.addColorStop(1, "rgba(192,79,240,.2)"); x.fillStyle = g; x.fillRect(c1 - 16, Y0, c2 - c1, 110 + rowH * rows); x.restore(); x.restore();
  text("Nebulux OS", c1, Y0 + 58, F(800, 34), "#fff", "left", ta); text("macOS", c2, Y0 + 58, F(700, 32), "#b9b0dc", "left", ta); text("ChromeOS", c3, Y0 + 58, F(700, 32), "#b9b0dc", "left", ta);
  ROWS3.forEach(([k, a, b, c], i) => {
    const v = ease((l - .9 - i * BEAT * 1.25) / .4), Y = Y0 + 110 + rowH * i + rowH / 2; if (v <= 0) return;
    x.save(); x.globalAlpha = v; x.fillStyle = "rgba(255,255,255,.1)"; x.fillRect(X + 18, Y - rowH / 2, w - 36, 1.5); x.restore();
    wrapText(k, 200, F(600, 28)).forEach((r, j, A) => text(r, c0, Y + (j - (A.length - 1) / 2) * 36, F(600, 28), "#b9b0dc", "left", v));
    x.save(); x.globalAlpha = v; x.strokeStyle = "#3ddc84"; x.lineWidth = 6; x.lineCap = "round"; x.lineJoin = "round"; const cy = Y - (wrapText(a, 220, F(700, 30)).length - 1) * 19; x.beginPath(); x.moveTo(c1, cy); x.lineTo(c1 + 10, cy + 10); x.lineTo(c1 + 28, cy - 10); x.stroke(); x.restore();
    wrapText(a, 220, F(700, 30)).forEach((r, j, A) => text(r, c1 + 42, Y + (j - (A.length - 1) / 2) * 38, F(700, 30), "#fff", "left", v));
    wrapText(b, 225, F(500, 28)).forEach((r, j, A) => text(r, c2, Y + (j - (A.length - 1) / 2) * 36, F(500, 28), "#8a82ad", "left", v));
    wrapText(c, 225, F(500, 28)).forEach((r, j, A) => text(r, c3, Y + (j - (A.length - 1) / 2) * 36, F(500, 28), "#8a82ad", "left", v));
  });
  ["macOS is a trademark of Apple Inc. ChromeOS is a trademark of Google LLC.", "Nebulux OS is made by Nebulux LLC and isn't affiliated with Apple or Google."].forEach((s, i) => text(s, W / 2, 1720 + i * 32, F(500, 22), "#6f6894", "center", ta));
}
` + s.slice(cmpEnd);

// ---- the website: stop on the top, the laptop and What's new (not the old chart), slower ----
const webAt = s.lastIndexOf("function sWebsite(l, d, t) {");
s = s.slice(0, webAt) + s.slice(webAt)
  .replace("const keys = [[.0, .5, 0, 0], [.5, 1.05, 0, S.device], [1.4, 1.95, S.device, S.new], [2.3, 2.85, S.new, S.compare], [3.3, 3.95, S.compare, 0]];", "const keys = [[.0, .6, 0, 0], [.6, 1.3, 0, S.device], [1.9, 2.6, S.device, S.new], [3.1, 3.8, S.new, 0]];")
  .replace("const ca = ease((l - 3.4) / .3); if (ca > 0) { const tx = X + (S.dl[0] - sx) * k, ty = Y + bar + S.dl[1] * k, m = inout((l - 3.4) / .9);", "const ca = ease((l - 3.6) / .3); if (ca > 0) { const tx = X + (S.dl[0] - sx) * k, ty = Y + bar + S.dl[1] * k, m = inout((l - 3.6) / .9);")
  .replace(/const caps = \[[^\n]*\];/, 'const caps = [[0, 1.4, "Free to download.", "From the Nebulux OS website."], [1.3, 2.7, "See it before you try it.", "The whole OS, right on the page."], [2.6, 4.8, "Always getting better.", "Every update, in plain words."]];');

// ---- the timeline: slower, about 76 seconds ----
R("const SCENES = [[sOpen, 10], [sDesktop, 12], [sKeys, 10], [sHighlights, 12], [sLaptop, 8], [sUpdates, 8], [sCompare, 8], [sWebsite, 10], [sFinale, 22]]", "const SCENES = [[sOpen, 10], [sDesktop, 12], [sKeys, 14], [sProtect, 18], [sHighlights, 16], [sLaptop, 10], [sUpdates, 8], [sCompare, 12], [sWebsite, 10], [sFinale, 22]]");
R('const TRANS = [null, "flash", "push", "push", "fade", "push", "fade", "push", null];', 'const TRANS = [null, "flash", "push", "push", "push", "fade", "push", "fade", "push", null];');
R("window.__LEN = 46.6;", "const MA = 16 * BEAT, MB = 48 * BEAT; window.__LEN = 46.6 + (MB - MA);");

// ---- the music: the part from bar 4 to bar 20 plays twice, on the bar lines, so it fits the longer ad ----
R("const n = Math.min(music.length, Math.round(len * 48000)), L = music.getChannelData(0), R = music.numberOfChannels > 1 ? music.getChannelData(1) : L, CH = 1024;",
  "const L0 = music.getChannelData(0), R0 = music.numberOfChannels > 1 ? music.getChannelData(1) : L0, A0 = Math.round(MA * 48000), B0 = Math.round(MB * 48000), EX = B0 - A0, XF = 480;\n  const msrc = (s) => (s < B0 ? s : s < B0 + EX ? A0 + (s - B0) : s - EX);\n  const pick = (C, s) => { const j = msrc(s); let v = C[j] || 0; const dB = s - B0, dE = s - (B0 + EX); if (dB >= 0 && dB < XF) { const k = dB / XF; v = v * k + (C[s] || 0) * (1 - k); } if (dE >= 0 && dE < XF) { const k = dE / XF; v = v * k + (C[A0 + EX + dE] || 0) * (1 - k); } return v; };\n  const n = Math.min(music.length + EX, Math.round(len * 48000)), CH = 1024, L = { length: n }, R = { length: n };");
R("for (let k = 0; k < m; k++) { const s = at + k, fade = Math.min(1, (n - s) / 24000); data[k] = L[s] * fade; data[m + k] = R[s] * fade; }",
  "for (let k = 0; k < m; k++) { const s = at + k, fade = Math.min(1, (n - s) / 24000); data[k] = pick(L0, s) * fade; data[m + k] = pick(R0, s) * fade; }");

s = s.split("zoomed(IMG.whatsnew, X, Y, fw, fh, 1.6, .5, .42, rise)").join("zoomed(IMG.whatsnew, X, Y, fw, fh, 1.2, .5, .45, rise)");
fs.writeFileSync("C:/NebuluxOS/ad/ad-v3.html", s);
console.log("ok, edits:", n, "len", s.length);
