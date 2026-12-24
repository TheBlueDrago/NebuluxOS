// Terminal, made new in 4.9.6: a real command line in tabs. Any command-line program runs in it, in full color, full-screen ones
// too. js/term-core.js understands what programs write, system/helper/term.js runs the shell, this file draws and listens.
// "Easy commands" (the Terminal from before, in js/app-46.js) is still here as its own kind of tab, and is what the browser version uses.
// What's kept: "tx-set" { scheme, size, cursor, blink, bell }
"use strict";
(function () {
  const T = NX.term, F = T.F, easy = NX.apps.terminal.open, FONT = '"Cascadia Mono","DejaVu Sans Mono",Consolas,"Noto Sans Mono","Liberation Mono",monospace';
  // name, background, letters, cursor, then the 16 colors
  const SCHEMES = {
    nebulux: ["Nebulux", "#12101f", "#e7e4f5", "#a78bfa", "#2b2740 #f87171 #4ade80 #facc15 #60a5fa #c084fc #22d3ee #d6d3e8 #6b6689 #fca5a5 #86efac #fde047 #93c5fd #d8b4fe #67e8f9 #ffffff"],
    black: ["Black", "#0c0c0c", "#d4d4d4", "#ffffff", "#1f1f1f #e5484d #30a46c #e2b714 #3e7bfa #b452c8 #29a3b5 #cfcfcf #777777 #ff7b80 #5bd69a #ffe066 #7fb0ff #de8cf0 #6fdcea #ffffff"],
    paper: ["Paper", "#fbfaff", "#26233a", "#7c3aed", "#26233a #c62828 #2e7d32 #9a6700 #1d4ed8 #8e24aa #00728a #6b6880 #57536e #d93636 #388e3c #8a5a00 #2563eb #9c27b0 #00838f #16141f"],
    night: ["Night sea", "#0b1a26", "#cfe3ee", "#ffb454", "#12303f #ff6b6b #7bd88f #ffd166 #5cb3ff #d19aff #4dd7d1 #d8e6ee #54788c #ff9a9a #a8ebb5 #ffe19a #94ceff #e4c3ff #8cebe6 #ffffff"],
    green: ["Old green", "#06120a", "#5dfc8d", "#b6ffcb", "#0d2415 #9dfc5d #3ddc6f #c6fc5d #2fbf8f #7dfcb0 #5dfcd0 #a6ffc2 #2f7a49 #c3ff96 #7dffa3 #e2ff96 #66e6bb #a8ffcb #96ffe3 #e6ffee"],
  };
  const set = () => ({ scheme: "nebulux", size: 14, cursor: "bar", blink: true, bell: true, ...(NX.data("tx-set", null) || {}) });
  const CUBE = [0, 95, 135, 175, 215, 255], hex = (n) => "#" + n.toString(16).padStart(6, "0");
  const pal = (s) => { const L = s[4].split(" "); for (let i = 16; i < 232; i++) { const k = i - 16; L.push(hex((CUBE[(k / 36) | 0] << 16) + (CUBE[((k / 6) | 0) % 6] << 8) + CUBE[k % 6])); } for (let i = 0; i < 24; i++) { const v = 8 + i * 10; L.push(hex((v << 16) + (v << 8) + v)); } return L; };
  const b64 = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  const copyText = (t) => { navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); if (NX.clip && NX.clip.add) NX.clip.add(t); };
  const pasteText = async () => { try { return await navigator.clipboard.readText(); } catch (e) { const L = NX.clip && NX.clip.list ? NX.clip.list() : []; return (L[0] && L[0].t) || ""; } };
  const quote = (p) => (/^[\w@%+=:,./-]+$/.test(p) ? p : "'" + p.replace(/'/g, "'\\''") + "'");
  const URLS = /https?:\/\/[^\s<>"'`─-▟]+/g;
  const live = new Map(); let asked = false; NX.termEvent = (d) => { const v = live.get(d.term); if (v) v.got(d); else if (d.d) (early.get(d.term) || early.set(d.term, []).get(d.term)).push(d); }; const early = new Map(); // words can come in before the tab knows its name

  // ---------- one command line ----------
  function makeView(host, o) {
    host.innerHTML = `<div class="tx-sc"><div class="tx-sp"></div><canvas class="tx-cv"></canvas></div><div class="tx-cur" hidden></div><textarea class="tx-in" spellcheck="false" autocomplete="off" autocapitalize="off" autocorrect="off" aria-label="Command line"></textarea><div class="tx-say" aria-live="off"></div><div class="tx-end" hidden></div>`;
    const $ = (s) => host.querySelector(s), sc = $(".tx-sc"), sp = $(".tx-sp"), cv = $(".tx-cv"), cx = cv.getContext("2d", { alpha: false }), cur = $(".tx-cur"), inp = $(".tx-in"), endB = $(".tx-end"), dec = new TextDecoder("utf-8");
    let S = set(), C = pal(SCHEMES[S.scheme] || SCHEMES.nebulux), id = null, cw = 8, ch = 18, base = 13, dpr = 1, raf = 0, dead = false, ended = false, stick = true, sel = null, marks = [], markAt = -1, hover = null, seen = 0, typed = [], busy = false, sizeT = 0, setting = false, sayT = 0;
    const t = new T.Term(80, 24, { scrollback: 10000, send: (s) => type(s), onTitle: (s) => o.title && o.title(s), onBell: () => { if (S.bell) { host.classList.remove("tx-bell"); void host.offsetWidth; host.classList.add("tx-bell"); } } });
    const abs = () => t.gone + (t.alt ? 0 : t.old.length), lineAt = (i) => { if (t.alt) return t.lines[i - t.gone]; i -= t.gone; return i < t.old.length ? t.old[i] : t.lines[i - t.old.length]; }, total = () => (t.alt ? 0 : t.old.length) + t.rows;

    // ---------- to and from the shell ----------
    function type(s) { if (!s || ended) return; for (let i = 0; i < s.length; i += 20000) typed.push(s.slice(i, i + 20000)); pump(); }
    async function pump() { if (busy || !id) return; busy = true; while (typed.length && !dead) { let s = typed.shift(); while (typed.length && s.length + typed[0].length < 20000) s += typed.shift(); try { await NX.api("POST", "/term/type", { id, d: s }); } catch (e) { typed = []; break; } } busy = false; }
    function got(d) {
      if (d.d) { const a = b64(d.d); const g0 = t.gone, top = sc.scrollTop; t.write(dec.decode(a, { stream: true })); if (!stick && t.gone > g0) sc.scrollTop = Math.max(0, top - (t.gone - g0) * ch); if (marks.length) marks = []; seen += a.length; if (seen > 65536) { NX.api("POST", "/term/seen", { id, n: seen }).catch(() => {}); seen = 0; } draw(); clearTimeout(sayT); sayT = setTimeout(say, 600); }
      if (d.end !== undefined) { ended = true; live.delete(id); if (o.end) o.end(d.end); draw(); }
    }
    // for screen readers: the line the cursor is on, and the ones before it
    const say = () => { if (dead) return; $(".tx-say").textContent = t.screen().slice(Math.max(0, t.y - 4), t.y + 1).join("\n"); };
    async function start() {
      ended = false; endB.hidden = true; fit(); if (!asked) { asked = true; try { for (const x of (await NX.api("GET", "/term")).open) if (!live.has(x)) NX.api("POST", "/term/close", { id: x }).catch(() => {}); } catch (e) { /* older helper */ } }
      try { const r = await NX.api("POST", "/term/open", { cols: t.cols, rows: t.rows, path: o.path || "", version: NX.version || "" }); id = r.id; if (dead) { NX.api("POST", "/term/close", { id }).catch(() => {}); return; } live.set(id, me); if (early.has(id)) { early.get(id).forEach(got); early.delete(id); } early.clear(); sendSize(); pump(); } catch (e) { ended = true; t.write(e.message + "\r\n"); draw(); if (o.end) o.end(-2); }
    }
    let told = ""; const sendSize = () => { const k = t.cols + "x" + t.rows; if (!id || ended || told === k) return; told = k; NX.api("POST", "/term/size", { id, cols: t.cols, rows: t.rows }).catch(() => {}); };

    // ---------- drawing ----------
    function measure() { dpr = window.devicePixelRatio || 1; cx.font = S.size + "px " + FONT; const m = cx.measureText("MMMMMMMMMMMMMMMMMMMM").width / 20, g = cx.measureText("Mg|"); cw = Math.max(1, Math.round(m * dpr) / dpr); me.space = cw - m; const up = g.fontBoundingBoxAscent || S.size * 0.9, dn = g.fontBoundingBoxDescent || S.size * 0.25; ch = Math.round((up + dn) * 1.06 * dpr) / dpr; base = Math.round((up + (ch - up - dn) / 2) * dpr) / dpr; }
    function fit() {
      const w = sc.clientWidth - 14, h = sc.clientHeight - 8; if (w < 20 || h < 20) return; measure(); const cols = Math.max(2, Math.floor(w / cw)), rows = Math.max(2, Math.floor(h / ch));
      if (cols !== t.cols || rows !== t.rows) { t.resize(cols, rows); sel = null; marks = []; clearTimeout(sizeT); sizeT = setTimeout(sendSize, 60); } const W = sc.clientWidth, H = sc.clientHeight; cv.style.width = W + "px"; cv.style.height = H + "px"; const a = Math.round(W * dpr), b = Math.round(H * dpr); if (cv.width !== a || cv.height !== b) { cv.width = a; cv.height = b; } paint();
    }
    const draw = () => { if (!raf && !dead) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
    const col = (c, d) => (c === -1 ? d : c >= 0x1000000 ? hex(c - 0x1000000) : C[c] || d);
    // lines, corners and blocks are drawn here, so boxes and bars have no gaps. Bits: left, right, up, down
    const BOX = { "─": 3, "━": 3, "│": 12, "┃": 12, "┌": 10, "┏": 10, "┐": 9, "┓": 9, "└": 6, "┗": 6, "┘": 5, "┛": 5, "├": 14, "┣": 14, "┤": 13, "┫": 13, "┬": 11, "┳": 11, "┴": 7, "┻": 7, "┼": 15, "╋": 15, "╭": 10, "╮": 9, "╰": 6, "╯": 5, "╴": 1, "╵": 4, "╶": 2, "╷": 8 }, HEAVY = /[━┃┏┓┗┛┣┫┳┻╋]/;
    function box(g, x, y) {
      const c = g.charCodeAt(0), b = BOX[g]; if (b) { const w = (HEAVY.test(g) ? 2 : 1) * Math.max(1, Math.round(S.size / 14)), mx = Math.round((x + cw / 2 - w / 2) * dpr) / dpr, my = Math.round((y + ch / 2 - w / 2) * dpr) / dpr; if (b & 1) cx.fillRect(x, my, mx - x + w, w); if (b & 2) cx.fillRect(mx, my, x + cw - mx, w); if (b & 4) cx.fillRect(mx, y, w, my - y + w); if (b & 8) cx.fillRect(mx, my, w, y + ch - my); return true; }
      if (c >= 0x2580 && c <= 0x2590) { if (c === 0x2580) cx.fillRect(x, y, cw, ch / 2); else if (c <= 0x2588) { const k = ((c - 0x2580) / 8) * ch; cx.fillRect(x, y + ch - k, cw, k); } else if (c < 0x2590) cx.fillRect(x, y, (cw * (0x2590 - c)) / 8, ch); else cx.fillRect(x + cw / 2, y, cw / 2, ch); return true; }
      if (c >= 0x2591 && c <= 0x2593) { const a = cx.globalAlpha; cx.globalAlpha = a * (c - 0x2590) * 0.25; cx.fillRect(x, y, cw, ch); cx.globalAlpha = a; return true; }
      if (c >= 0x2596 && c <= 0x259f) { const q = [4, 8, 1, 13, 9, 7, 11, 2, 6, 14][c - 0x2596]; if (q & 1) cx.fillRect(x, y, cw / 2, ch / 2); if (q & 2) cx.fillRect(x + cw / 2, y, cw / 2, ch / 2); if (q & 4) cx.fillRect(x, y + ch / 2, cw / 2, ch / 2); if (q & 8) cx.fillRect(x + cw / 2, y + ch / 2, cw / 2, ch / 2); return true; } return false;
    }
    const X0 = 8, Y0 = 4;
    function paint() {
      if (dead || !cv.width) return; const K = SCHEMES[S.scheme] || SCHEMES.nebulux, bg = K[1], fg = K[2], n = total(), H = sc.clientHeight, old = n - t.rows; sp.style.height = old * ch + H + "px"; const max = old * ch; if (stick && Math.abs(sc.scrollTop - max) > 0.5) { setting = true; sc.scrollTop = max; } const off = Math.min(sc.scrollTop, max), first = Math.floor(off / ch), shift = first * ch - off;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.globalAlpha = 1; cx.fillStyle = bg; cx.fillRect(0, 0, cv.width, cv.height); cx.textBaseline = "alphabetic"; if ("letterSpacing" in cx) cx.letterSpacing = me.space.toFixed(3) + "px"; const s = sel && order(sel); let last = "";
      for (let i = 0; i <= t.rows + 1; i++) {
        const li = first + i; if (li >= n) break; const r = lineAt(t.gone + li), y = Math.round((Y0 + i * ch + shift) * dpr) / dpr; if (!r || y > H) break; let a = 0; const R = Math.min(r.t.length, t.cols);
        while (a < R) { // letters that look the same are drawn together
          const si = r.s[a]; let b = a + 1; while (b < R && r.s[b] === si) b++; const st = T.styles[si], g = st[2]; let f = st[0], k = st[1]; if (g & F.B && f >= 0 && f < 8) f += 8; let fc = col(f, fg), bc = col(k, null); if (g & F.INV) { const z = fc; fc = bc || bg; bc = z; } const x = X0 + a * cw; if (bc) { cx.fillStyle = bc; cx.fillRect(x, y, (b - a) * cw + 0.2, ch); }
          if (!(g & F.HIDE)) { const fo = (g & F.IT ? "italic " : "") + (g & F.B ? "bold " : "") + S.size + "px " + FONT; if (fo !== last) { cx.font = fo; last = fo; } cx.fillStyle = fc; cx.globalAlpha = g & F.DIM ? 0.6 : 1; let p = a; const flush = (e) => { if (e > p) { const w = r.t.slice(p, e).join(""); if (w.trim()) cx.fillText(w, X0 + p * cw, y + base); } };
            for (let q = a; q < b; q++) { const c = r.t[q]; if (c.length === 1 && c < "\x7f") continue; flush(q); if (c !== "" && !box(c, X0 + q * cw, y)) cx.fillText(c, X0 + q * cw, y + base); p = q + 1; } flush(b);
            if (g & F.UL) cx.fillRect(x, y + base + 2, (b - a) * cw, 1); if (g & F.CUT) cx.fillRect(x, y + Math.round(ch * 0.52), (b - a) * cw, 1); cx.globalAlpha = 1; } a = b;
        }
        const ab = t.gone + li; for (const m of marks) if (m[0] === ab) { cx.globalAlpha = marks[markAt] === m ? 0.65 : 0.32; cx.fillStyle = "#f59e0b"; cx.fillRect(X0 + m[1] * cw, y, (m[2] - m[1]) * cw, ch); cx.globalAlpha = 1; }
        if (s && ab >= s[0] && ab <= s[2]) { const p = ab === s[0] ? s[1] : 0, q = ab === s[2] ? s[3] : t.cols; if (q > p) { cx.globalAlpha = 0.38; cx.fillStyle = K[3]; cx.fillRect(X0 + p * cw, y, (q - p) * cw, ch); cx.globalAlpha = 1; } } if (hover && hover[0] === ab) { cx.fillStyle = K[3]; cx.fillRect(X0 + hover[1] * cw, y + base + 2, (hover[2] - hover[1]) * cw, 1); }
      }
      const at = (old + t.y) * ch - off, show = t.m.show && !ended && at > -ch && at < H; cur.hidden = !show; if (show) { const r = t.lines[t.y], g = r.t[t.x] || " ", wide = r.t[t.x + 1] === "" && g !== " ", shape = t.m.shape ? (t.m.shape <= 2 ? "block" : t.m.shape <= 4 ? "line" : "bar") : S.cursor; cur.className = "tx-cur " + shape + (S.blink ? " bl" : ""); cur.style.cssText = `left:${X0 + t.x * cw}px;top:${Y0 + at}px;width:${cw * (wide ? 2 : 1)}px;height:${ch}px;--c:${K[3]};--k:${bg};font:${S.size}px/${ch}px ${FONT}`; cur.textContent = shape === "block" && document.activeElement === inp ? g : ""; inp.style.left = X0 + t.x * cw + "px"; inp.style.top = Math.max(0, Math.min(H - ch, Y0 + at)) + "px"; inp.style.height = ch + "px"; }
    }

    // ---------- picking text with the mouse ----------
    const order = (q) => (q[0] < q[2] || (q[0] === q[2] && q[1] <= q[3]) ? q : [q[2], q[3], q[0], q[1]]);
    const cell = (e, half) => { const r = sc.getBoundingClientRect(), y = e.clientY - r.top - Y0 + Math.min(sc.scrollTop, (total() - t.rows) * ch), x = (e.clientX - r.left - X0) / cw; return [t.gone + Math.max(0, Math.min(total() - 1, Math.floor(y / ch))), Math.max(0, Math.min(t.cols, half ? Math.round(x) : Math.floor(x)))]; };
    const selText = () => { if (!sel) return ""; const s = order(sel); let out = ""; for (let i = s[0]; i <= s[2]; i++) { const r = lineAt(i); if (!r) continue; const w = r.t.slice(i === s[0] ? s[1] : 0, i === s[2] ? s[3] : undefined).join(""); out += i < s[2] ? (r.wrap ? w : w.replace(/ +$/, "") + "\n") : w.replace(/ +$/, ""); } return out; };
    const word = (y, x) => { const r = lineAt(y); if (!r) return null; const ok = (c) => c === "" || /[^\s"'`()[\]{}<>|,;]/.test(c); if (!ok(r.t[x] || " ")) return [y, x, y, x + 1]; let a = x, b = x; while (a > 0 && ok(r.t[a - 1])) a--; while (b < t.cols && ok(r.t[b] || " ")) b++; return [y, a, y, b]; };
    const linkAt = (y, x) => { const r = lineAt(y); if (!r) return null; let s = "", map = []; r.t.forEach((c, i) => { for (let k = 0; k < c.length; k++) map.push(i); s += c; }); for (const m of s.matchAll(URLS)) { const u = m[0].replace(/[.,;:!?)\]}]+$/, ""), a = map[m.index], b = map[m.index + u.length - 1] + 1; if (x >= a && x < b) return [y, a, b, u]; } return null; };
    const openLink = (u) => NX.open("google", { url: u });
    // programs that use the mouse (file managers, monitors) hear about it; with Shift held the mouse picks text instead
    const tell = (e, b, up) => { const [y, x] = cell(e), row = y - abs() + 1, cc = Math.min(t.cols, x + 1); if (row < 1 || row > t.rows) return; b += (e.altKey ? 8 : 0) + (e.ctrlKey ? 16 : 0); if (t.m.sgr) type(`\x1b[<${b};${cc};${row}${up ? "m" : "M"}`); else if (cc < 223 && row < 223) type("\x1b[M" + String.fromCharCode(32 + (up ? 3 : b), 32 + cc, 32 + row)); };
    let held = null, auto = 0, clicks = 0, lastAt = 0, lastXY = [0, 0];
    sc.addEventListener("pointerdown", (e) => {
      if (e.target === sc && e.offsetX > sc.clientWidth) return; // the scroll bar
      if (e.button !== 2) { e.preventDefault(); inp.focus({ preventScroll: true }); } if (e.pointerType === "touch") return; const [y, x] = cell(e); if (e.ctrlKey && e.button === 0) { const l = linkAt(y, x); if (l) return openLink(l[3]); } if (t.m.mouse && !e.shiftKey && !ended) { if (e.button === 2) e.preventDefault(); tell(e, e.button); held = { mouse: e.button }; sc.setPointerCapture(e.pointerId); return; }
      if (e.button === 1) { e.preventDefault(); if (sel) copyText(selText()); return paste(); } if (e.button !== 0) return; const c = cell(e, true), now = performance.now(); clicks = now - lastAt < 450 && Math.abs(e.clientX - lastXY[0]) < 5 && Math.abs(e.clientY - lastXY[1]) < 5 ? clicks + 1 : 1; lastAt = now; lastXY = [e.clientX, e.clientY]; if (e.shiftKey && sel) { sel = [sel[0], sel[1], c[0], c[1]]; held = { from: [sel[0], sel[1]] }; } else if (clicks >= 3) { let a = y, b = y; while (lineAt(a - 1) && lineAt(a - 1).wrap) a--; while (lineAt(b) && lineAt(b).wrap) b++; sel = [a, 0, b, t.cols]; held = null; } else if (clicks === 2) { sel = word(y, x); held = null; } else { sel = null; held = { from: c }; } try { sc.setPointerCapture(e.pointerId); } catch (x2) { /* gone */ } draw();
    });
    sc.addEventListener("pointermove", (e) => {
      if (held && held.from) { const c = cell(e, true), r = sc.getBoundingClientRect(); sel = c[0] === held.from[0] && c[1] === held.from[1] ? null : [held.from[0], held.from[1], c[0], c[1]]; clearInterval(auto); const d = e.clientY < r.top ? -1 : e.clientY > r.bottom ? 1 : 0; if (d) auto = setInterval(() => { sc.scrollTop += d * ch * 2; const q = cell(e, true); if (held && held.from) sel = [held.from[0], held.from[1], q[0], q[1]]; draw(); }, 40); return draw(); }
      if (held && held.mouse !== undefined) { if (t.m.mouse >= 1002) tell(e, held.mouse + 32); return; } if (t.m.mouse === 1003 && !e.shiftKey) return tell(e, 35); const [y, x] = cell(e), l = linkAt(y, x); if (JSON.stringify(l) !== JSON.stringify(hover)) { hover = l; sc.title = l ? "Hold Ctrl and click to open" : ""; draw(); } sc.style.cursor = l && e.ctrlKey ? "pointer" : "";
    });
    const letGo = (e) => { clearInterval(auto); if (held && held.mouse !== undefined && t.m.mouse !== 9) tell(e, held.mouse, true); held = null; }; sc.addEventListener("pointerup", letGo); sc.addEventListener("pointercancel", () => { clearInterval(auto); held = null; });
    sc.addEventListener("wheel", (e) => { if (e.ctrlKey) { e.preventDefault(); o.zoom && o.zoom(e.deltaY < 0 ? 1 : -1); return; } if (t.m.mouse && !e.shiftKey && !ended) { e.preventDefault(); tell(e, e.deltaY < 0 ? 64 : 65); } else if (t.alt) { e.preventDefault(); const k = e.deltaY < 0 ? "A" : "B"; type((t.m.appKeys ? "\x1bO" + k : "\x1b[" + k).repeat(3)); } }, { passive: false });
    sc.addEventListener("scroll", () => { const max = (total() - t.rows) * ch; if (setting) setting = false; else stick = sc.scrollTop >= max - 2; draw(); });
    sc.addEventListener("click", () => { if (!NX.phone || document.activeElement !== inp) inp.focus({ preventScroll: true }); });
    sc.addEventListener("contextmenu", (e) => {
      e.preventDefault(); e.stopPropagation(); if (t.m.mouse && !e.shiftKey && !ended) return; const [y, x] = cell(e), l = linkAt(y, x), M = []; if (l) M.push(["Open " + (l[3].length > 34 ? l[3].slice(0, 32) + "..." : l[3]), () => openLink(l[3]), "google"], ["Copy the address", () => copyText(l[3]), "copy"], ["", null]);
      if (sel) M.push(["Copy", () => copy(), "copy"]); M.push(["Paste", () => paste(), "paste"], ["Pick everything", () => all()], ["", null], ["Find", () => o.find && o.find(), "search"], ["Clear what's above", () => { t.old = []; sel = null; stick = true; draw(); }]); if (sel) M.push(["Search Google for it", () => NX.open("google", { q: selText().slice(0, 200) }), "search"]); if (o.menu) M.push(["", null], ...o.menu()); NX.menu(e.clientX, e.clientY, M);
    });
    // a file dropped here types its full name
    host.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("text/nx-files")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } }); host.addEventListener("drop", (e) => { const d = e.dataTransfer.getData("text/nx-files"); if (!d) return; e.preventDefault(); e.stopPropagation(); try { put(JSON.parse(d).map(quote).join(" ") + " "); } catch (x) { /* something else */ } inp.focus(); });

    // ---------- typing ----------
    const copy = () => { const s = selText(); if (s) { copyText(s); sel = null; draw(); } return !!s; }, all = () => { const n = total(); sel = [t.gone, 0, t.gone + n - 1, t.cols]; draw(); };
    const put = (s) => { s = s.replace(/\r\n?|\n/g, "\r").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, ""); stick = true; type(t.m.paste ? "\x1b[200~" + s + "\x1b[201~" : s); };
    async function paste() { const s = await pasteText(); inp.focus(); if (!s) return; const L = s.replace(/\s+$/, "").split("\n").length; if (L > 1 && !t.m.paste && !(await NX.ask(host.closest(".win-body") || host, { title: "Paste " + L + " lines?", text: "Each line starts to run as soon as it's pasted. Only paste commands you understand.", ok: "Paste" }))) { inp.focus({ preventScroll: true }); return; } inp.focus({ preventScroll: true }); put(L > 1 ? s : s.replace(/[\r\n]+$/, "")); }
    inp.addEventListener("keydown", (e) => {
      if (e.isComposing || e.keyCode === 229 || NX.meta(e)) return; const k = e.key, c = e.ctrlKey && !e.altKey, stop = () => { e.preventDefault(); e.stopPropagation(); }; if ((e.altKey && (k === "F4" || k === "Tab")) || k === "F11" || k === "PrintScreen") return; if (o.key && o.key(e)) return stop();
      if (ended) { if (k === "Enter") { stop(); o.again && o.again(); } return; } if (c && /^c$/i.test(k) && (e.shiftKey || sel)) { stop(); copy(); return; } if (c && /^v$/i.test(k)) { stop(); paste(); return; } if (c && k === "Insert") { stop(); copy(); return; } if (e.shiftKey && k === "Insert") { stop(); paste(); return; }
      if (e.shiftKey && !t.alt && /^(PageUp|PageDown|Home|End)$/.test(k) && !c) { stop(); const H = (t.rows - 1) * ch; sc.scrollTop = k === "PageUp" ? sc.scrollTop - H : k === "PageDown" ? sc.scrollTop + H : k === "Home" ? 0 : 1e9; return; } const s = T.keySeq(e, t.m); if (s === null) { if (sel && k.length === 1) { sel = null; draw(); } return; } stop(); stick = true; if (sel) sel = null; type(s); draw();
    });
    const took = () => { const v = inp.value; inp.value = ""; if (v) { stick = true; sel = null; type(v.replace(/\n/g, "\r")); draw(); } }; inp.addEventListener("input", (e) => { if (!e.isComposing) took(); }); inp.addEventListener("compositionend", took); inp.addEventListener("paste", (e) => { e.preventDefault(); const s = e.clipboardData.getData("text/plain"); if (s) put(s); });
    inp.addEventListener("focus", () => { host.classList.add("on"); if (t.m.focus) type("\x1b[I"); draw(); }); inp.addEventListener("blur", () => { host.classList.remove("on"); if (t.m.focus && !ended) type("\x1b[O"); draw(); });

    // ---------- finding words ----------
    function find(q) { marks = []; markAt = -1; if (q) { const w = q.toLowerCase(), n = total(); for (let i = 0; i < n && marks.length < 5000; i++) { const r = lineAt(t.gone + i), s = r.t.map((c) => c || "​").map((c) => c[0]).join("").toLowerCase(); let p = -1; while ((p = s.indexOf(w, p + 1)) >= 0) marks.push([t.gone + i, p, p + w.length]); } markAt = marks.length - 1; jump(); } draw(); return [markAt + 1, marks.length]; }
    function step(d) { if (!marks.length) return [0, 0]; markAt = (markAt + d + marks.length) % marks.length; jump(); return [markAt + 1, marks.length]; }
    const jump = () => { const m = marks[markAt]; if (!m) return; const y = (m[0] - t.gone) * ch; if (y < sc.scrollTop + ch || y > sc.scrollTop + sc.clientHeight - 2 * ch) { stick = false; sc.scrollTop = Math.max(0, y - sc.clientHeight / 2); } draw(); };

    const ro = new ResizeObserver(() => { if (!dead && host.offsetParent) fit(); }); ro.observe(sc);
    const me = { space: 0, t, got, start, fit, draw, type, put, find, step, focus: () => inp.focus({ preventScroll: true }), selText, all, copy, paste, id: () => id, ended: () => ended, sel: (v) => (v === undefined ? sel : ((sel = v), draw())), cellSize: () => [cw, ch, X0, Y0], text: () => t.all(), scroll: () => [sc.scrollTop, stick], linkAt, colorAt: (x, y) => [...cx.getImageData(Math.round(x * dpr), Math.round(y * dpr), 1, 1).data],
      restyle() { S = set(); const K = SCHEMES[S.scheme] || SCHEMES.nebulux; C = pal(K); host.style.setProperty("--txb", K[1]); host.style.setProperty("--txf", K[2]); fit(); }, over(h) { endB.innerHTML = h; endB.hidden = !h; }, close() { dead = true; ro.disconnect(); cancelAnimationFrame(raf); clearInterval(auto); if (id) { live.delete(id); if (!ended) NX.api("POST", "/term/close", { id }).catch(() => {}); } } }; me.restyle(); return me;
  }

  // ---------- the window: tabs, settings, finding ----------
  Object.assign(NX.apps.terminal, { w: 900, h: 560, minW: 340, minH: 240, desc: "A real command line, in tabs and in color. Run any command-line program, or use easy commands to look after your files by typing.",
    open(body, win, opts) {
      opts = opts || {}; if (!NX.native) return easy(body, win, opts); const I = (n, s) => NX.icon(n, s || 16), esc = NX.esc;
      body.classList.add("tx"); body.innerHTML = `<div class="tx-tabs"><div class="tx-strip" role="tablist" aria-label="Command lines"></div><button class="wv-b" data-a="new" title="New tab (Ctrl+Shift+T)" aria-label="New tab">${I("plus")}</button><button class="wv-b" data-a="more" title="More" aria-label="More" aria-haspopup="menu">${I("chevron", 12)}</button></div><form class="tx-find" hidden><input placeholder="Find" aria-label="Find" spellcheck="false" autocomplete="off"><span aria-live="polite"></span><button type="button" class="wv-b" data-f="-1" title="The one above" aria-label="The one above">${I("chevron", 12)}</button><button type="button" class="wv-b" data-f="1" title="The one below" aria-label="The one below">${I("chevron", 12)}</button><button type="button" class="wv-b" data-f="x" title="Close" aria-label="Close">${I("close", 14)}</button></form><div class="tx-panes"></div>`;
      const $ = (s) => body.querySelector(s), strip = $(".tx-strip"), panes = $(".tx-panes"), ff = $(".tx-find"), fi = ff.querySelector("input"), fm = ff.querySelector("span"); let tabs = [], now = null, n = 0; const rowT = $(".tx-tabs"), more = $("[data-a=more]"), plus = $("[data-a=new]"); win.tabStrip(rowT, ".tx-tab", (a, b) => { const [x] = tabs.splice(a, 1); tabs.splice(b, 0, x); go(x); });
      const look = () => { const K = SCHEMES[set().scheme] || SCHEMES.nebulux; body.style.setProperty("--txb", K[1]); body.style.setProperty("--txf", K[2]); body.style.setProperty("--txc", K[3]); rowT.style.setProperty("--txb", K[1]); rowT.style.setProperty("--txf", K[2]); tabs.forEach((x) => x.v && x.v.restyle()); }, save = (o) => { NX.setData("tx-set", { ...set(), ...o }); look(); };
      const name = (x) => x.title || (x.easy ? "Easy commands" : "Command line"), zoom = (d) => save({ size: d ? Math.max(8, Math.min(40, set().size + d)) : 14 });
      function bar() { strip.innerHTML = tabs.map((x) => `<div class="tx-tab${x === now ? " on" : ""}" role="tab" tabindex="0" aria-selected="${x === now}" data-n="${x.n}" title="${esc(name(x))}">${NX.icon("terminal", 16)}<span>${esc(name(x))}</span><button data-x="${x.n}" aria-label="Close ${esc(name(x))}" title="Close">${I("close", 11)}</button></div>`).join(""); { const w = body.closest(".win"), q = w && w.querySelector(".wt-name"); if (q) q.textContent = now ? name(now) + " - Terminal" : "Terminal"; } const on = strip.querySelector(".on"); if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" }); }
      function go(x) { now = x; tabs.forEach((y) => (y.host.hidden = y !== x)); bar(); if (x.v) { x.v.fit(); x.v.focus(); } else { const q = x.host.querySelector(".trm-in"); if (q) q.focus(); } api(); if (!ff.hidden) look2(); }
      function add(o) {
        o = o || {}; const x = { n: ++n, easy: !!o.easy, title: "", path: o.path || "" }; x.host = document.createElement("div"); x.host.className = "tx-pane"; panes.appendChild(x.host); tabs.push(x);
        if (o.easy) { x.w = {}; easy(x.host, x.w, { path: o.path, exit: () => shut(x) }); go(x); return x; }
        x.v = makeView(x.host, { path: o.path, zoom, find: () => openFind(), title: (s) => { x.title = s.replace(/^\S+@\S+: ?/, "") || ""; bar(); }, again: () => { x.v.over(""); x.v.t.reset(); x.v.start(); }, key: (e) => keys(e), menu: () => [["New tab", () => add(), "plus"], ["Colors and text size", () => looks()]],
          end: (code) => { if (code === 0) return shut(x); x.v.over(code === -2 ? "This command line couldn't start. Press Enter to try again." : "This command line has ended. Press Enter to start a new one."); } }); go(x); x.v.start(); return x;
      }
      function shut(x) { const i = tabs.indexOf(x); if (i < 0) return; if (x.v) x.v.close(); x.host.remove(); tabs.splice(i, 1); if (!tabs.length) return NX.close("terminal"); if (now === x) go(tabs[Math.min(i, tabs.length - 1)]); else bar(); }
      function keys(e) {
        const c = e.ctrlKey && !e.altKey, k = e.key; if (c && k === "Tab") { const i = tabs.indexOf(now); go(tabs[(i + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length]); return true; } if (c && e.shiftKey && /^t$/i.test(k)) { add(); return true; } if (c && e.shiftKey && /^w$/i.test(k)) { shut(now); return true; } if (c && e.shiftKey && /^f$/i.test(k)) { openFind(); return true; } if (c && e.shiftKey && /^a$/i.test(k) && now.v) { now.v.all(); return true; } if (c && (k === "=" || k === "+")) { zoom(1); return true; } if (c && k === "-") { zoom(-1); return true; } if (c && k === "0") { zoom(0); return true; } if (c && k === ",") { looks(); return true; } return false;
      }
      body.addEventListener("keydown", (e) => { if (!e.target.classList.contains("tx-in") && keys(e)) { e.preventDefault(); e.stopPropagation(); } });
      // ---------- find ----------
      const count = (r) => (fm.textContent = fi.value ? (r[1] ? r[0] + " of " + r[1] : "Not found") : ""), look2 = () => { if (now && now.v) count(now.v.find(fi.value)); }, openFind = () => { if (!now.v) return; ff.hidden = false; const s = now.v.selText(); if (s && !s.includes("\n")) fi.value = s; fi.focus(); fi.select(); look2(); }, shutFind = () => { ff.hidden = true; if (now && now.v) { now.v.find(""); now.v.focus(); } };
      fi.addEventListener("input", look2); ff.addEventListener("submit", (e) => { e.preventDefault(); if (now.v) count(now.v.step(-1)); }); fi.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shutFind(); } else if (e.key === "Enter" && e.shiftKey) { e.preventDefault(); count(now.v.step(1)); } }); ff.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { if (b.dataset.f === "x") shutFind(); else if (now.v) count(now.v.step(+b.dataset.f)); }));
      // ---------- tabs and the menu ----------
      strip.addEventListener("click", (e) => { const b = e.target.closest("[data-x]"), tb = e.target.closest(".tx-tab"); if (b) return shut(tabs.find((x) => x.n === +b.dataset.x)); if (tb) go(tabs.find((x) => x.n === +tb.dataset.n)); }); strip.addEventListener("auxclick", (e) => { const tb = e.target.closest(".tx-tab"); if (tb && e.button === 1) { e.preventDefault(); shut(tabs.find((x) => x.n === +tb.dataset.n)); } }); strip.addEventListener("keydown", (e) => { const tb = e.target.closest(".tx-tab"); if (tb && e.target === tb && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); go(tabs.find((x) => x.n === +tb.dataset.n)); } });
      plus.onclick = () => add(); more.onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, [["Command line", () => add(), "terminal"], ["Easy commands", () => add({ easy: true }), "terminal"], ["", null], ["Find", () => openFind(), "search"], ["Colors and text size", () => looks(), "settings"], ["Keys you can use", () => help()]]); };
      const fly = (h, f) => { const p = NX.flyout(body, more, h, "tx-fly"); if (p && f) f(p); return p; };
      function looks() {
        const S = set(); fly(`<h4>Colors</h4><div class="tx-schemes">${Object.entries(SCHEMES).map(([k, K]) => `<button data-s="${k}" aria-pressed="${k === S.scheme}" style="background:${K[1]};color:${K[2]}"><b>${K[0]}</b><i>${K[4].split(" ").slice(1, 7).map((c) => `<u style="background:${c}"></u>`).join("")}</i></button>`).join("")}</div><h4>Text size</h4><div class="tx-size"><button class="wv-b" data-z="-1" aria-label="Smaller"><b>&minus;</b></button><span>${S.size}</span><button class="wv-b" data-z="1" aria-label="Bigger">${I("plus")}</button></div><h4>Cursor</h4><div class="tx-seg">${[["bar", "Bar"], ["block", "Block"], ["line", "Underline"]].map(([k, v]) => `<button data-c="${k}" aria-pressed="${k === S.cursor}">${v}</button>`).join("")}</div><label class="tx-ck"><input type="checkbox" data-k="blink"${S.blink ? " checked" : ""}> Blinking cursor</label><label class="tx-ck"><input type="checkbox" data-k="bell"${S.bell ? " checked" : ""}> Flash when a program rings the bell</label>`, (p) => {
          const press = (sel, k) => p.querySelectorAll(sel).forEach((b) => b.setAttribute("aria-pressed", Object.values(b.dataset)[0] === k)); p.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { save({ scheme: b.dataset.s }); press("[data-s]", b.dataset.s); })); p.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { save({ cursor: b.dataset.c }); press("[data-c]", b.dataset.c); })); p.querySelectorAll("[data-z]").forEach((b) => (b.onclick = () => { zoom(+b.dataset.z); p.querySelector(".tx-size span").textContent = set().size; })); p.querySelectorAll("[data-k]").forEach((b) => (b.onchange = () => save({ [b.dataset.k]: b.checked })));
        });
      }
      const help = () => fly(`<h4>Keys you can use</h4><dl class="tx-keys">${[["Ctrl + C", "stop what's running, or copy when text is picked"], ["Ctrl + V", "paste"], ["Ctrl + Shift + T", "new tab"], ["Ctrl + Shift + W", "close the tab"], ["Ctrl + Tab", "next tab"], ["Ctrl + Shift + F", "find"], ["Ctrl + plus, minus, 0", "text size"], ["Shift + Page Up", "look back"], ["Tab", "finish a name"], ["Up", "the command before"]].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl><p>Commands from Windows like dir, cls, copy, ren, del and ipconfig work here too.</p>`);
      const api = () => { win.term = now && now.easy ? now.w.term : { run: async (s) => now.v.type(s + "\r"), cwd: () => now.path, text: () => now.v.text() }; }; win.tx = { add, go, shut, tabs: () => tabs, now: () => now, set, save, find: openFind, looks, help };
      win.onclose = () => { tabs.forEach((x) => x.v && x.v.close()); tabs = []; }; win.onopts = (o) => { if (o && (o.path || o.easy)) add(o); }; look(); add(opts);
    },
  });
})();
