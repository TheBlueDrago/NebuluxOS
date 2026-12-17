// The heart of Terminal (4.9.7): a screen of letters that understands what command-line programs write (colors, moving the
// cursor, full-screen programs like editors and top, wide letters, lines you can scroll back to). No drawing here, so it can
// be tested on its own: node tests/term.cjs. js/app-term.js shows it.
"use strict";
(function (root) {
  // how much room a letter takes: 0 for marks that sit on the letter before, 2 for wide ones (Chinese, Japanese, Korean, picture signs)
  const ZERO = [[0x300, 0x36f], [0x483, 0x489], [0x591, 0x5bd], [0x610, 0x61a], [0x64b, 0x65f], [0x6d6, 0x6dc], [0x900, 0x902], [0x93a, 0x93a], [0x93c, 0x93c], [0x941, 0x948], [0x94d, 0x94d], [0xe31, 0xe31], [0xe34, 0xe3a], [0xe47, 0xe4e], [0x1ab0, 0x1aff], [0x1dc0, 0x1dff], [0x200b, 0x200f], [0x202a, 0x202e], [0x2060, 0x2064], [0x20d0, 0x20f0], [0xfe00, 0xfe0f], [0xfe20, 0xfe2f], [0xfeff, 0xfeff], [0xe0100, 0xe01ef]];
  const WIDE = [[0x1100, 0x115f], [0x231a, 0x231b], [0x2329, 0x232a], [0x23e9, 0x23ec], [0x23f0, 0x23f0], [0x23f3, 0x23f3], [0x25fd, 0x25fe], [0x2614, 0x2615], [0x2648, 0x2653], [0x267f, 0x267f], [0x2693, 0x2693], [0x26a1, 0x26a1], [0x26aa, 0x26ab], [0x26bd, 0x26be], [0x26c4, 0x26c5], [0x26ce, 0x26ce], [0x26d4, 0x26d4], [0x26ea, 0x26ea], [0x26f2, 0x26f3], [0x26f5, 0x26f5], [0x26fa, 0x26fa], [0x26fd, 0x26fd], [0x2705, 0x2705], [0x270a, 0x270b], [0x2728, 0x2728], [0x274c, 0x274c], [0x274e, 0x274e], [0x2753, 0x2755], [0x2757, 0x2757], [0x2795, 0x2797], [0x27b0, 0x27b0], [0x27bf, 0x27bf], [0x2b1b, 0x2b1c], [0x2b50, 0x2b50], [0x2b55, 0x2b55], [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf], [0xa960, 0xa97f], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe10, 0xfe19], [0xfe30, 0xfe6f], [0xff00, 0xff60], [0xffe0, 0xffe6], [0x16fe0, 0x18aff], [0x1b000, 0x1b2ff], [0x1f004, 0x1f004], [0x1f0cf, 0x1f0cf], [0x1f18e, 0x1f18e], [0x1f191, 0x1f19a], [0x1f200, 0x1f320], [0x1f32d, 0x1f335], [0x1f337, 0x1f37c], [0x1f37e, 0x1f393], [0x1f3a0, 0x1f3ca], [0x1f3cf, 0x1f3d3], [0x1f3e0, 0x1f3f0], [0x1f3f4, 0x1f3f4], [0x1f3f8, 0x1f43e], [0x1f440, 0x1f440], [0x1f442, 0x1f4fc], [0x1f4ff, 0x1f53d], [0x1f54b, 0x1f54e], [0x1f550, 0x1f567], [0x1f57a, 0x1f57a], [0x1f595, 0x1f596], [0x1f5a4, 0x1f5a4], [0x1f5fb, 0x1f64f], [0x1f680, 0x1f6c5], [0x1f6cc, 0x1f6cc], [0x1f6d0, 0x1f6d2], [0x1f6d5, 0x1f6d7], [0x1f6dc, 0x1f6df], [0x1f6eb, 0x1f6ec], [0x1f6f4, 0x1f6fc], [0x1f7e0, 0x1f7eb], [0x1f7f0, 0x1f7f0], [0x1f90c, 0x1f93a], [0x1f93c, 0x1f945], [0x1f947, 0x1f9ff], [0x1fa70, 0x1faff], [0x20000, 0x3fffd]];
  const within = (c, T) => { let a = 0, b = T.length - 1; while (a <= b) { const m = (a + b) >> 1; if (c < T[m][0]) b = m - 1; else if (c > T[m][1]) a = m + 1; else return true; } return false; };
  const widthOf = (c) => (c < 0x300 ? 1 : within(c, ZERO) ? 0 : c >= 0x1100 && within(c, WIDE) ? 2 : 1);
  const LINES = { "`": "◆", a: "▒", f: "°", g: "±", j: "┘", k: "┐", l: "┌", m: "└", n: "┼", o: "⎺", p: "⎻", q: "─", r: "⎼", s: "⎽", t: "├", u: "┤", v: "┴", w: "┬", x: "│", y: "≤", z: "≥", "{": "π", "|": "≠", "}": "£", "~": "·" };

  // how letters look, kept once each: [color, background, flags]. Colors: -1 = the usual one, 0 to 255, or 0x1000000 + rgb
  const B = 1, DIM = 2, IT = 4, UL = 8, BLINK = 16, INV = 32, HIDE = 64, CUT = 128;
  const styles = [[-1, -1, 0]], byKey = new Map([["-1,-1,0", 0]]), styleOf = (f, b, g) => { const k = f + "," + b + "," + g; let i = byKey.get(k); if (i === undefined) { i = styles.length; styles.push([f, b, g]); byKey.set(k, i); } return i; };

  class Term {
    constructor(cols, rows, o) { this.cols = cols; this.rows = rows; this.max = (o && o.scrollback) || 5000; this.send = (o && o.send) || (() => {}); this.onTitle = (o && o.onTitle) || (() => {}); this.onBell = (o && o.onBell) || (() => {}); this.old = []; this.gone = 0; this.title = ""; this.reset(); }
    row(st) { const t = new Array(this.cols).fill(" "), s = new Array(this.cols).fill(st || 0); return { t, s, wrap: false, d: true }; }
    reset() {
      this.main = Array.from({ length: this.rows }, () => this.row()); this.alt = null; this.lines = this.main; this.x = 0; this.y = 0; this.late = false; this.fg = -1; this.bg = -1; this.fl = 0; this.st = 0; this.top = 0; this.bot = this.rows - 1; this.saved = null; this.savedMain = null;
      this.m = { wrap: true, origin: false, insert: false, appKeys: false, appPad: false, show: true, paste: false, mouse: 0, sgr: false, focus: false, shape: 0 }; this.g = [false, false]; this.gi = 0; this.tabs = new Set(); for (let i = 8; i < 1000; i += 8) this.tabs.add(i); this.state = 0; this.par = ""; this.str = ""; this.last = " ";
    }
    get erase() { return this.bg === -1 ? 0 : styleOf(-1, this.bg, 0); } // cleared places keep the background color, like everywhere else
    pen() { this.st = styleOf(this.fg, this.bg, this.fl); }
    touch(a, b) { for (let i = a; i <= b; i++) this.lines[i].d = true; }
    // a line leaves the top: on the usual screen it stays for scrolling back
    up(n, top, bot) { for (let k = 0; k < n; k++) { const [r] = this.lines.splice(top, 1); if (top === 0 && this.lines === this.main && !this.noKeep) { this.old.push(r); if (this.old.length > this.max) { this.old.splice(0, this.old.length - this.max); this.gone++; } } this.lines.splice(bot, 0, this.row(this.erase)); } }
    down(n, top, bot) { for (let k = 0; k < n; k++) { this.lines.splice(bot, 1); this.lines.splice(top, 0, this.row(this.erase)); } }
    lf() { this.late = false; if (this.y === this.bot) this.up(1, this.top, this.bot); else if (this.y < this.rows - 1) this.y++; }
    put(ch, c) {
      let w = widthOf(c); if (w === 0) { let x = this.late ? this.x : this.x - 1; const r = this.lines[this.y]; if (x >= 0 && r.t[x] === "" && x > 0) x--; if (x >= 0 && r.t[x].length < 12) { r.t[x] += ch; r.d = true; } return; }
      if (w > this.cols) w = 1; if (this.late && this.m.wrap) { this.lines[this.y].wrap = true; this.x = 0; this.lf(); } this.late = false; if (w === 2 && this.x === this.cols - 1) { if (!this.m.wrap) return; this.lines[this.y].wrap = true; this.x = 0; this.lf(); }
      const r = this.lines[this.y], x = this.x; if (this.m.insert) { for (let k = 0; k < w; k++) { r.t.splice(x, 0, " "); r.s.splice(x, 0, 0); r.t.pop(); r.s.pop(); } } if (r.t[x] === "" && x > 0) r.t[x - 1] = " "; if (x + w < this.cols && r.t[x + w] === "") r.t[x + w] = " ";
      r.t[x] = ch; r.s[x] = this.st; if (w === 2) { r.t[x + 1] = ""; r.s[x + 1] = this.st; } r.d = true; if (x + w >= this.cols) { this.x = this.cols - 1; this.late = true; } else this.x = x + w; this.last = ch;
    }
    // ---------- what programs send ----------
    write(s) {
      for (let i = 0; i < s.length; i++) {
        let c = s.charCodeAt(i), ch = s[i];
        if (this.state === 0) {
          if (c >= 32 && c !== 127) { if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { ch += s[++i]; c = ch.codePointAt(0); } if (c >= 0x80 && c < 0xa0) continue; if (this.g[this.gi] && LINES[ch]) { ch = LINES[ch]; c = ch.charCodeAt(0); } this.put(ch, c); } else this.ctl(c);
        } else if (this.state === 1) { // after Esc
          if (c === 91) { this.state = 2; this.par = ""; } else if (c === 93) { this.state = 3; this.str = ""; } else if (c === 80 || c === 88 || c === 94 || c === 95) { this.state = 4; } else if (c === 40 || c === 41 || c === 42 || c === 43) { this.state = 5; this.which = c - 40; } else if (c === 35) this.state = 6; else if (c === 32 || c === 37) this.state = 7; else if (c < 32) this.ctl(c); else { this.state = 0; this.esc(ch); }
        } else if (this.state === 2) { if (c === 27) this.state = 1; else if (c === 24 || c === 26) this.state = 0; else if (c < 32) this.ctl(c); else if (c >= 64 && c < 127) { this.state = 0; this.csi(ch); } else if (this.par.length < 200) this.par += ch; }
        else if (this.state === 3) { if (c === 7) { this.state = 0; this.osc(); } else if (c === 27) this.state = 8; else if (c === 24) this.state = 0; else if (this.str.length < 4096) this.str += ch; }
        else if (this.state === 8) { this.osc(); if (c === 92) this.state = 0; else { this.state = 1; i--; } }
        else if (this.state === 4) { if (c === 27) this.state = 9; else if (c === 7 || c === 24) this.state = 0; } else if (this.state === 9) this.state = c === 92 ? 0 : 4;
        else if (this.state === 5) { if (this.which < 2) this.g[this.which] = ch === "0"; this.state = 0; }
        else if (this.state === 6) { if (ch === "8") { this.lines.forEach((r) => { r.t.fill("E"); r.s.fill(0); r.d = true; }); this.x = this.y = 0; } this.state = 0; } else this.state = 0;
      }
    }
    ctl(c) { if (c === 27) this.state = 1; else if (c === 10 || c === 11 || c === 12) this.lf(); else if (c === 13) { this.x = 0; this.late = false; } else if (c === 8) { if (this.x > 0) this.x--; this.late = false; } else if (c === 9) { let x = this.x + 1; while (x < this.cols - 1 && !this.tabs.has(x)) x++; this.x = Math.min(x, this.cols - 1); } else if (c === 7) this.onBell(); else if (c === 14) this.gi = 1; else if (c === 15) this.gi = 0; }
    save() { this.saved = { x: this.x, y: this.y, late: this.late, fg: this.fg, bg: this.bg, fl: this.fl, origin: this.m.origin, g: [...this.g], gi: this.gi }; }
    load() { const s = this.saved; if (!s) { this.x = this.y = 0; return; } this.x = Math.min(s.x, this.cols - 1); this.y = Math.min(s.y, this.rows - 1); this.late = s.late; this.fg = s.fg; this.bg = s.bg; this.fl = s.fl; this.m.origin = s.origin; this.g = [...s.g]; this.gi = s.gi; this.pen(); }
    esc(ch) {
      if (ch === "7") this.save(); else if (ch === "8") this.load(); else if (ch === "D") this.lf(); else if (ch === "E") { this.x = 0; this.lf(); } else if (ch === "M") { this.late = false; if (this.y === this.top) this.down(1, this.top, this.bot); else if (this.y > 0) this.y--; }
      else if (ch === "H") this.tabs.add(this.x); else if (ch === "c") { const o = this.old; this.reset(); this.old = o; } else if (ch === "=") this.m.appPad = true; else if (ch === ">") this.m.appPad = false;
    }
    osc() { const m = /^(\d+);([\s\S]*)$/.exec(this.str); if (m && (m[1] === "0" || m[1] === "2")) { this.title = m[2].replace(/[\x00-\x1f\x7f]/g, "").slice(0, 200); this.onTitle(this.title); } else if (m && (m[1] === "10" || m[1] === "11") && m[2] === "?") this.send(`\x1b]${m[1]};rgb:${m[1] === "10" ? "e8e8/e8e8/e8e8" : "1010/1010/1818"}\x1b\\`); }
    clear(r, a, b) { const e = this.erase; if (a > 0 && r.t[a] === "") r.t[a - 1] = " "; if (b + 1 < this.cols && r.t[b + 1] === "") r.t[b + 1] = " "; for (let i = a; i <= b; i++) { r.t[i] = " "; r.s[i] = e; } if (b >= this.cols - 1) r.wrap = false; r.d = true; }
    csi(f) {
      const pre = /^[?>=!]/.test(this.par) ? this.par[0] : "", mid = (/[ $"'*]+$/.exec(this.par) || [""])[0], body = this.par.slice(pre.length, this.par.length - mid.length), P = body.split(";").map((x) => (x === "" ? 0 : parseInt(x, 10) || 0)), n = Math.max(1, P[0] || 1), W = this.cols, H = this.rows, r = this.lines[this.y];
      const go = (y, x) => { const o = this.m.origin; this.y = Math.max(o ? this.top : 0, Math.min(o ? this.bot : H - 1, y + (o ? this.top : 0))); this.x = Math.max(0, Math.min(W - 1, x)); this.late = false; };
      if (mid === " " && f === "q") { this.m.shape = P[0]; return; } if (mid === "!" || (pre === "!" && f === "p")) { this.m.origin = this.m.insert = this.m.appKeys = false; this.m.wrap = this.m.show = true; this.top = 0; this.bot = H - 1; this.fg = this.bg = -1; this.fl = 0; this.pen(); return; } if (mid) return;
      if (pre === "?") { if (f === "h" || f === "l") P.forEach((p) => this.mode(p, f === "h")); else if (f === "J" || f === "K") this.par = body; if (f !== "J" && f !== "K") return; } else if (pre === ">") { if (f === "c") this.send("\x1b[>41;354;0c"); return; } else if (pre) return;
      switch (f) {
        case "A": { const t = this.y >= this.top ? this.top : 0; this.y = Math.max(t, this.y - n); this.late = false; break; } case "B": case "e": { const b = this.y <= this.bot ? this.bot : H - 1; this.y = Math.min(b, this.y + n); this.late = false; break; }
        case "C": case "a": this.x = Math.min(W - 1, this.x + n); this.late = false; break; case "D": this.x = Math.max(0, this.x - n); this.late = false; break; case "E": this.x = 0; this.y = Math.min(this.y <= this.bot ? this.bot : H - 1, this.y + n); this.late = false; break; case "F": this.x = 0; this.y = Math.max(this.y >= this.top ? this.top : 0, this.y - n); this.late = false; break;
        case "G": case "`": this.x = Math.min(W - 1, n - 1); this.late = false; break; case "H": case "f": go((P[0] || 1) - 1, (P[1] || 1) - 1); break; case "d": go(n - 1, this.x); break;
        case "I": for (let i = 0; i < n; i++) this.ctl(9); break; case "Z": for (let i = 0; i < n; i++) { let x = this.x - 1; while (x > 0 && !this.tabs.has(x)) x--; this.x = Math.max(0, x); } break;
        case "J": { const p = P[0]; if (p === 0) { this.clear(r, this.x, W - 1); for (let i = this.y + 1; i < H; i++) this.clear(this.lines[i], 0, W - 1); } else if (p === 1) { for (let i = 0; i < this.y; i++) this.clear(this.lines[i], 0, W - 1); this.clear(r, 0, this.x); } else if (p === 2) { this.lines.forEach((q) => this.clear(q, 0, W - 1)); } else if (p === 3) { this.old = []; } if (p < 2) this.late = false; break; }
        case "K": if (P[0] === 0) this.clear(r, this.x, W - 1); else if (P[0] === 1) this.clear(r, 0, this.x); else if (P[0] === 2) this.clear(r, 0, W - 1); break;
        case "L": if (this.y >= this.top && this.y <= this.bot) { this.down(Math.min(n, this.bot - this.y + 1), this.y, this.bot); this.x = 0; this.late = false; } break; case "M": if (this.y >= this.top && this.y <= this.bot) { this.noKeep = true; this.up(Math.min(n, this.bot - this.y + 1), this.y, this.bot); this.noKeep = false; this.x = 0; this.late = false; } break;
        case "P": { const k = Math.min(n, W - this.x); if (r.t[this.x] === "" && this.x > 0) r.t[this.x - 1] = " "; r.t.splice(this.x, k); r.s.splice(this.x, k); for (let i = 0; i < k; i++) { r.t.push(" "); r.s.push(this.erase); } if (r.t[this.x] === "") r.t[this.x] = " "; r.d = true; this.late = false; break; }
        case "@": { const k = Math.min(n, W - this.x); r.t.splice(this.x, 0, ...new Array(k).fill(" ")); r.s.splice(this.x, 0, ...new Array(k).fill(this.erase)); r.t.length = r.s.length = W; r.d = true; this.late = false; break; } case "X": this.clear(r, this.x, Math.min(W - 1, this.x + n - 1)); break;
        case "S": this.up(Math.min(n, this.bot - this.top + 1), this.top, this.bot); break; case "T": if (P.length < 2) this.down(Math.min(n, this.bot - this.top + 1), this.top, this.bot); break; case "b": for (let i = 0; i < Math.min(n, 5000); i++) this.put(this.last, this.last.codePointAt(0)); break;
        case "c": if (!P[0]) this.send("\x1b[?62;22c"); break; case "n": if (P[0] === 5) this.send("\x1b[0n"); else if (P[0] === 6) this.send(`\x1b[${this.y + 1 - (this.m.origin ? this.top : 0)};${this.x + 1}R`); break;
        case "g": if (P[0] === 0) this.tabs.delete(this.x); else if (P[0] === 3) this.tabs.clear(); break; case "h": case "l": if (P.includes(4)) this.m.insert = f === "h"; break; case "m": this.sgr(body); break;
        case "r": { const a = (P[0] || 1) - 1, b = Math.min(H, P[1] || H) - 1; if (a < b) { this.top = a; this.bot = b; go(0, 0); } break; } case "s": this.save(); break; case "u": this.load(); break; case "t": if (P[0] === 18) this.send(`\x1b[8;${H};${W}t`); break; default:
      }
    }
    mode(p, on) {
      const m = this.m; if (p === 1) m.appKeys = on; else if (p === 6) { m.origin = on; this.x = 0; this.y = on ? this.top : 0; } else if (p === 7) m.wrap = on; else if (p === 25) m.show = on; else if (p === 2004) m.paste = on; else if (p === 1004) m.focus = on; else if (p === 1006) m.sgr = on; else if (p === 9 || p === 1000 || p === 1002 || p === 1003) m.mouse = on ? p : 0;
      else if (p === 1048) { if (on) this.save(); else this.load(); }
      else if (p === 47 || p === 1047 || p === 1049) { // the second screen, for editors and other full-screen programs
        if (on && !this.alt) { if (p === 1049) this.save(); this.savedMain = this.saved; this.saved = null; this.alt = Array.from({ length: this.rows }, () => this.row(this.erase)); this.lines = this.alt; if (p === 1049 && !this.savedMain) this.savedMain = null; this.late = false; }
        else if (!on && this.alt) { this.alt = null; this.lines = this.main; this.touch(0, this.rows - 1); this.saved = this.savedMain; if (p === 1049) this.load(); this.late = false; }
      }
    }
    sgr(body) {
      const L = body === "" ? ["0"] : body.split(";"); for (let i = 0; i < L.length; i++) {
        const sub = L[i].split(":"), p = parseInt(sub[0], 10) || 0; if (p === 0) { this.fg = this.bg = -1; this.fl = 0; } else if (p === 1) this.fl |= B; else if (p === 2) this.fl |= DIM; else if (p === 3) this.fl |= IT; else if (p === 4 || p === 21) { if (sub[1] === "0") this.fl &= ~UL; else this.fl |= UL; } else if (p === 5 || p === 6) this.fl |= BLINK; else if (p === 7) this.fl |= INV; else if (p === 8) this.fl |= HIDE; else if (p === 9) this.fl |= CUT;
        else if (p === 22) this.fl &= ~(B | DIM); else if (p === 23) this.fl &= ~IT; else if (p === 24) this.fl &= ~UL; else if (p === 25) this.fl &= ~BLINK; else if (p === 27) this.fl &= ~INV; else if (p === 28) this.fl &= ~HIDE; else if (p === 29) this.fl &= ~CUT; else if (p >= 30 && p <= 37) this.fg = p - 30; else if (p === 39) this.fg = -1; else if (p >= 40 && p <= 47) this.bg = p - 40; else if (p === 49) this.bg = -1; else if (p >= 90 && p <= 97) this.fg = p - 82; else if (p >= 100 && p <= 107) this.bg = p - 92;
        else if (p === 38 || p === 48 || p === 58) { let c = null; const N = (x) => Math.max(0, Math.min(255, parseInt(x, 10) || 0)); if (sub.length > 1) { if (sub[1] === "5") c = N(sub[2]); else if (sub[1] === "2") { const q = sub.slice(-3); c = 0x1000000 + (N(q[0]) << 16) + (N(q[1]) << 8) + N(q[2]); } } else if (L[i + 1] === "5") { c = N(L[i + 2]); i += 2; } else if (L[i + 1] === "2") { c = 0x1000000 + (N(L[i + 2]) << 16) + (N(L[i + 3]) << 8) + N(L[i + 4]); i += 4; } if (c !== null) { if (p === 38) this.fg = c; else if (p === 48) this.bg = c; } }
      } this.pen();
    }
    // ---------- a new size: long lines are laid out again, and the cursor stays at its letter ----------
    resize(cols, rows) {
      cols = Math.max(2, cols | 0); rows = Math.max(2, rows | 0); if (cols === this.cols && rows === this.rows) return; const was = this.cols; const fit = (r) => { if (r.t.length > cols) { r.t.length = r.s.length = cols; if (r.t[cols - 1] !== "" && r.t[cols - 1].length && widthOf(r.t[cols - 1].codePointAt(0)) === 2) r.t[cols - 1] = " "; } while (r.t.length < cols) { r.t.push(" "); r.s.push(0); } r.d = true; return r; };
      if (this.alt) { this.alt.forEach(fit); while (this.alt.length > rows) this.alt.pop(); } const L = [...this.old, ...this.main], cur = this.alt ? (this.savedMain ? this.savedMain : { x: 0, y: 0 }) : this, cy = this.old.length + Math.min(cur.y, this.main.length - 1); let cx = cur.x, out = L, ny = cy;
      if (cols !== was) {
        out = []; for (let i = 0; i < L.length; i++) {
          let j = i; const t = [], s = []; let mark = -1; for (;;) { const r = L[j]; if (j === cy) mark = t.length + cx; const cont = r.wrap && j + 1 < L.length; for (let k = 0; k < r.t.length; k++) { t.push(r.t[k]); s.push(r.s[k]); } if (cont && r.t[r.t.length - 1] === " " && L[j + 1].t[1] === "") { t.pop(); s.pop(); } if (!cont) break; j++; }
          let n = t.length; while (n > 0 && t[n - 1] === " " && s[n - 1] === 0 && n - 1 > mark - 1) n--; let a = 0; do { let b = Math.min(n, a + cols); if (b < n && t[b] === "") b--; if (b <= a && n > a) b = a + cols; const r = { t: t.slice(a, b), s: s.slice(a, b), wrap: b < n, d: true }; if (mark >= a && (mark < b || b >= n)) { ny = out.length; cx = Math.min(cols - 1, mark - a); } while (r.t.length < cols) { r.t.push(" "); r.s.push(0); } out.push(r); a = b; } while (a < n); i = j;
        }
      }
      const blank = (r) => r.t.every((c, i) => c === " " && r.s[i] === 0); while (out.length > rows && out.length - 1 > ny && blank(out[out.length - 1])) out.pop(); this.cols = cols; let k = Math.max(0, out.length - rows); if (ny < k) k = ny; this.old = out.slice(0, k); const keep = out.slice(k, k + rows); while (keep.length < rows) keep.push(this.row()); this.main = keep; keep.forEach((r) => { r.d = true; });
      if (this.old.length > this.max) this.old.splice(0, this.old.length - this.max); this.rows = rows; if (this.alt) { while (this.alt.length < rows) this.alt.push(this.row()); this.lines = this.alt; if (this.savedMain) { this.savedMain.x = cx; this.savedMain.y = Math.max(0, Math.min(rows - 1, ny - k)); } this.x = Math.min(this.x, cols - 1); this.y = Math.min(this.y, rows - 1); } else { this.lines = this.main; this.x = Math.min(cx, cols - 1); this.y = Math.max(0, Math.min(rows - 1, ny - k)); } this.top = 0; this.bot = rows - 1; this.late = false;
    }
    text(r) { return r.t.join("").replace(/ +$/, ""); } screen() { return this.lines.map((r) => this.text(r)); }
    // everything, with lines that only wrapped put back together
    all() { let s = ""; const L = this.alt ? this.alt : [...this.old, ...this.main]; L.forEach((r) => { s += r.wrap ? r.t.join("") : this.text(r) + "\n"; }); return s.replace(/\n+$/, "\n"); }
  }

  // ---------- keys, as programs expect them ----------
  const keySeq = (e, m) => {
    const k = e.key, mod = 1 + (e.shiftKey ? 1 : 0) + (e.altKey ? 2 : 0) + (e.ctrlKey ? 4 : 0), E = "\x1b", csi = (l) => (mod > 1 ? `${E}[1;${mod}${l}` : m.appKeys ? E + "O" + l : E + "[" + l), til = (n) => (mod > 1 ? `${E}[${n};${mod}~` : `${E}[${n}~`);
    switch (k) {
      case "Enter": return e.altKey ? E + "\r" : "\r"; case "Backspace": return (e.altKey ? E : "") + (e.ctrlKey ? "\x08" : "\x7f"); case "Tab": return e.shiftKey ? E + "[Z" : "\t"; case "Escape": return E; case "ArrowUp": return csi("A"); case "ArrowDown": return csi("B"); case "ArrowRight": return csi("C"); case "ArrowLeft": return csi("D"); case "Home": return csi("H"); case "End": return csi("F");
      case "Insert": return til(2); case "Delete": return til(3); case "PageUp": return til(5); case "PageDown": return til(6); case "F1": case "F2": case "F3": case "F4": { const l = "PQRS"[+k[1] - 1]; return mod > 1 ? `${E}[1;${mod}${l}` : E + "O" + l; } case "F5": return til(15); case "F6": return til(17); case "F7": return til(18); case "F8": return til(19); case "F9": return til(20); case "F10": return til(21); case "F11": return til(23); case "F12": return til(24); default:
    }
    if ([...k].length !== 1) return null; if (e.ctrlKey && !e.altKey) { const u = k.toUpperCase(), c = u.charCodeAt(0); if (c >= 64 && c <= 95) return String.fromCharCode(c - 64); if (k === " " || k === "2") return "\x00"; if (k === "/" || k === "7") return "\x1f"; if (k === "3") return E; if (k === "4") return "\x1c"; if (k === "5") return "\x1d"; if (k === "6") return "\x1e"; if (k === "8") return "\x7f"; return null; }
    if (e.altKey && !e.ctrlKey) return E + k; return null; // plain letters come in as text
  };
  const out = { Term, styles, widthOf, keySeq, F: { B, DIM, IT, UL, BLINK, INV, HIDE, CUT } }; if (typeof module !== "undefined" && module.exports) module.exports = out; else root.NX.term = out;
})(typeof window !== "undefined" ? window : globalThis);
