// Reading and writing PDF files (4.9.6), for the PDF Viewer's Edit and Pages: takes pages from one or more files, in any
// order and turned any way, puts writing, drawing and pictures on them, and makes one new PDF. Everything that was in the
// pages stays as it was. No screen work in here, so it can be checked on its own (tests/pdf.cjs).
"use strict";
(function () {
  const NX = globalThis.NX = globalThis.NX || {};
  class Name { constructor(n) { this.n = n; } }
  class Ref { constructor(n, g) { this.n = n; this.g = g; } }
  class Raw { constructor(b) { this.b = b; } } // a string, kept exactly as it is in the file
  class Stream { constructor(d, b) { this.d = d; this.b = b; } }
  const enc = new TextEncoder(), latin = (b) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; }, bytes = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
  const WS = new Uint8Array(256), DL = new Uint8Array(256); for (const c of [0, 9, 10, 12, 13, 32]) WS[c] = 1; for (const c of "()<>[]{}/%") DL[c.charCodeAt(0)] = 1;

  // ---------- small streams: packed and unpacked by the browser itself ----------
  async function through(b, T) { const out = [], r = new Blob([b]).stream().pipeThrough(T).getReader(); try { for (;;) { const { done, value } = await r.read(); if (done) break; out.push(value); } } catch (e) { if (!out.length) throw e; /* something extra after the end: what came before it is good */ } return join(out); }
  const join = (L) => { const n = L.reduce((a, x) => a + x.length, 0), o = new Uint8Array(n); let p = 0; for (const x of L) { o.set(x, p); p += x.length; } return o; };
  const inflate = async (b) => { try { return await through(b, new DecompressionStream("deflate")); } catch (e) { return through(b.subarray(2), new DecompressionStream("deflate-raw")); } }, deflate = (b) => through(b, new CompressionStream("deflate"));

  // ---------- reading: numbers, names, strings, lists, dictionaries ----------
  class Lexer {
    constructor(b, p) { this.b = b; this.p = p || 0; }
    ws() { const b = this.b; for (;;) { while (this.p < b.length && WS[b[this.p]]) this.p++; if (b[this.p] === 37) { while (this.p < b.length && b[this.p] !== 10 && b[this.p] !== 13) this.p++; } else return; } }
    word() { const b = this.b, s = this.p; while (this.p < b.length && !WS[b[this.p]] && !DL[b[this.p]]) this.p++; return latin(b.subarray(s, this.p)); }
    is(w) { this.ws(); for (let i = 0; i < w.length; i++) if (this.b[this.p + i] !== w.charCodeAt(i)) return false; const c = this.b[this.p + w.length]; if (c !== undefined && !WS[c] && !DL[c]) return false; this.p += w.length; return true; }
    value(depth) {
      depth = depth || 0; if (depth > 200) throw new Error("too deep"); this.ws(); const b = this.b, c = b[this.p]; if (c === undefined) throw new Error("end");
      if (c === 47) { this.p++; return new Name(this.word()); }
      if (c === 40) { const s = this.p; let n = 0; for (; this.p < b.length; this.p++) { const x = b[this.p]; if (x === 92) this.p++; else if (x === 40) n++; else if (x === 41 && --n === 0) { this.p++; break; } } return new Raw(b.slice(s, this.p)); }
      if (c === 60 && b[this.p + 1] !== 60) { const s = this.p; while (this.p < b.length && b[this.p] !== 62) this.p++; this.p++; return new Raw(b.slice(s, this.p)); }
      if (c === 91) { this.p++; const a = []; for (;;) { this.ws(); if (b[this.p] === 93) { this.p++; return a; } if (this.p >= b.length) throw new Error("end"); a.push(this.value(depth + 1)); } }
      if (c === 60) { this.p += 2; const d = new Map(); for (;;) { this.ws(); if (b[this.p] === 62) { this.p += 2; return d; } if (this.p >= b.length) throw new Error("end"); const k = this.value(depth + 1); if (!(k instanceof Name)) throw new Error("dictionary"); this.ws(); if (b[this.p] === 62) { d.set(k.n, null); continue; } d.set(k.n, this.value(depth + 1)); } }
      if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) {
        const w = this.word(), v = parseFloat(w.replace(/^([+-])[+-]+/, "$1")) || 0; if (!/^\d+$/.test(w)) return v;
        const at = this.p; this.ws(); const s = this.p; let d = b[this.p]; if (d >= 48 && d <= 57) { const g = this.word(); if (/^\d{1,5}$/.test(g)) { this.ws(); d = b[this.p + 1]; if (b[this.p] === 82 && (d === undefined || WS[d] || DL[d])) { this.p++; return new Ref(v, +g); } } } this.p = at; void s; return v;
      }
      const w = this.word(); if (w === "true") return true; if (w === "false") return false; if (w === "null") return null; if (!w) { this.p++; throw new Error("sign"); } throw new Error("word " + w.slice(0, 20));
    }
  }
  const find = (b, w, from) => { const a = bytes(w), n = b.length - a.length; outer: for (let i = from; i <= n; i++) { if (b[i] !== a[0]) continue; for (let j = 1; j < a.length; j++) if (b[i + j] !== a[j]) continue outer; return i; } return -1; };
  const findBack = (b, w, from) => { const a = bytes(w); outer: for (let i = Math.min(from, b.length - a.length); i >= 0; i--) { if (b[i] !== a[0]) continue; for (let j = 1; j < a.length; j++) if (b[i + j] !== a[j]) continue outer; return i; } return -1; };

  class Doc {
    constructor(b) { this.b = b; this.x = new Map(); this.have = new Map(); this.packs = new Map(); this.trailer = new Map(); this.pages = []; }
    async start() {
      const b = this.b; if (findBack(b.subarray(0, 1100), "%PDF-", 1100) < 0) throw new Error("This isn't a PDF file.");
      try { const s = findBack(b, "startxref", b.length); if (s < 0) throw new Error("no list"); const L = new Lexer(b, s + 9); await this.table(L.value(), new Set()); if (!(this.trailer.get("Root") instanceof Ref)) throw new Error("no root"); await this.readPages(); if (!this.pages.length) throw new Error("no pages"); }
      catch (e) { if (e.locked) throw e; await this.rebuild(); await this.readPages(); }
      if (!this.pages.length) throw new Error("This PDF has no pages that can be read."); return this;
    }
    locked() { if (this.trailer.get("Encrypt")) { const e = new Error("This PDF is protected, so it can be read but not changed."); e.locked = true; throw e; } }
    async table(at, seen) {
      if (typeof at !== "number" || seen.has(at) || at < 0 || at >= this.b.length) { if (seen.size) return; throw new Error("list"); } seen.add(at); const L = new Lexer(this.b, at); let t;
      if (L.is("xref")) {
        for (;;) { L.ws(); if (L.is("trailer")) break; const s = L.value(), n = L.value(); if (typeof s !== "number" || typeof n !== "number") throw new Error("list"); for (let i = 0; i < n; i++) { const o = (L.ws(), +L.word()), g = (L.ws(), +L.word()), k = (L.ws(), L.word()); if (k === "n" && !this.x.has(s + i)) this.x.set(s + i, [1, o, g]); else if (k === "f" && !this.x.has(s + i)) this.x.set(s + i, [0]); else if (k !== "n" && k !== "f") throw new Error("list"); } }
        t = L.value(); if (!(t instanceof Map)) throw new Error("list"); if (typeof t.get("XRefStm") === "number") await this.table(t.get("XRefStm"), seen);
      } else {
        const o = await this.objectAt(at, null), s = o.v; if (!(s instanceof Stream)) throw new Error("list"); t = s.d; const W = t.get("W"), b = await this.data(s), ix = t.get("Index") || [0, t.get("Size")]; let p = 0; const num = (n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p++]; return v; };
        for (let i = 0; i < ix.length; i += 2) for (let j = 0; j < ix[i + 1] && p < b.length; j++) { const k = W[0] ? num(W[0]) : 1, a = num(W[1]), c = num(W[2]); if (!this.x.has(ix[i] + j)) this.x.set(ix[i] + j, [k, a, c]); }
      }
      for (const [k, v] of t) if (!this.trailer.has(k)) this.trailer.set(k, v); this.locked(); if (typeof t.get("Prev") === "number") await this.table(t.get("Prev"), seen);
    }
    async rebuild() { // the list of what's where is broken: look through the whole file
      const b = this.b; this.x = new Map(); this.have = new Map(); this.packs = new Map(); this.trailer = new Map(); this.pages = []; const packs = [];
      for (let i = find(b, "obj", 0); i >= 0; i = find(b, "obj", i + 3)) { if (b[i - 1] === 100) continue; /* endobj */ let p = i - 1; while (p > 0 && WS[b[p]]) p--; let e = p; while (p >= 0 && b[p] >= 48 && b[p] <= 57) p--; const g = latin(b.subarray(p + 1, e + 1)); while (p > 0 && WS[b[p]]) p--; e = p; while (p >= 0 && b[p] >= 48 && b[p] <= 57) p--; const n = latin(b.subarray(p + 1, e + 1)); if (n && g) { this.x.set(+n, [1, p + 1, +g]); packs.push(+n); } }
      for (let i = find(b, "trailer", 0); i >= 0; i = find(b, "trailer", i + 7)) { try { const t = new Lexer(b, i + 7).value(); if (t instanceof Map) for (const [k, v] of t) this.trailer.set(k, v); } catch (e) { /* not that one */ } }
      for (const n of packs) { let v = null; try { v = await this.get(new Ref(n, 0)); } catch (e) { continue; } const ty = v instanceof Stream && v.d.get("Type"), ty2 = v instanceof Map && v.get("Type"); if (ty && ty.n === "XRef") for (const [k, w] of v.d) if (!this.trailer.has(k)) this.trailer.set(k, w); if (ty && ty.n === "ObjStm") { try { const c = await this.pack(n); c.L.forEach(([m], i) => { if (!this.x.has(m)) this.x.set(m, [2, n, i]); }); } catch (e) { /* skip */ } } if (ty2 && ty2.n === "Catalog" && !(this.trailer.get("Root") instanceof Ref)) this.trailer.set("Root", new Ref(n, 0)); } this.locked();
      if (!(this.trailer.get("Root") instanceof Ref)) for (const n of this.x.keys()) { const v = await this.get(new Ref(n, 0)).catch(() => null); if (v instanceof Map && v.get("Type") && v.get("Type").n === "Catalog") this.trailer.set("Root", new Ref(n, 0)); }
    }
    async objectAt(at, want) {
      const L = new Lexer(this.b, at), n = L.value(), g = L.value(); if (typeof n !== "number" || typeof g !== "number" || !L.is("obj") || (want != null && n !== want)) throw new Error("object"); const v = L.value(); if (!(v instanceof Map)) return { n, g, v };
      L.ws(); const b = this.b; if (latin(b.subarray(L.p, L.p + 6)) !== "stream") return { n, g, v }; let p = L.p + 6; if (b[p] === 13) p++; if (b[p] === 10) p++; let len = v.get("Length"); if (len instanceof Ref) len = await this.get(len).catch(() => null);
      const ends = (q) => { while (q < b.length && WS[b[q]]) q++; return latin(b.subarray(q, q + 9)) === "endstream"; }; if (typeof len !== "number" || len < 0 || !ends(p + len)) { let e = find(b, "endstream", p); if (e < 0) e = b.length; if (b[e - 1] === 10) e--; if (b[e - 1] === 13) e--; len = Math.max(0, e - p); } return { n, g, v: new Stream(v, b.subarray(p, p + len)) };
    }
    async data(s) { // what a stream says once unpacked (only what lists and packs of objects need)
      let b = s.b, F = await this.get(s.d.get("Filter")), P = await this.get(s.d.get("DecodeParms")); F = F == null ? [] : Array.isArray(F) ? F : [F]; P = Array.isArray(P) ? P : [P];
      for (let i = 0; i < F.length; i++) { const f = (await this.get(F[i])).n, q = await this.get(P[i]); if (f !== "FlateDecode" && f !== "Fl") throw new Error("packed as " + f); b = await inflate(b); const pr = q instanceof Map ? q.get("Predictor") || 1 : 1; if (pr >= 10) { const col = q.get("Columns") || 1, bpp = Math.max(1, ((q.get("Colors") || 1) * (q.get("BitsPerComponent") || 8)) >> 3), row = Math.ceil(col * (q.get("Colors") || 1) * (q.get("BitsPerComponent") || 8) / 8), n = Math.floor(b.length / (row + 1)), o = new Uint8Array(n * row); for (let y = 0; y < n; y++) { const t = b[y * (row + 1)], A = y * (row + 1) + 1, O = y * row; for (let x = 0; x < row; x++) { const l = x >= bpp ? o[O + x - bpp] : 0, u = y ? o[O - row + x] : 0, c = y && x >= bpp ? o[O - row + x - bpp] : 0; let v = b[A + x]; if (t === 1) v += l; else if (t === 2) v += u; else if (t === 3) v += (l + u) >> 1; else if (t === 4) { const p = l + u - c, a = Math.abs(p - l), d = Math.abs(p - u), e = Math.abs(p - c); v += a <= d && a <= e ? l : d <= e ? u : c; } o[O + x] = v; } } b = o; } }
      return b;
    }
    async pack(n) { if (this.packs.has(n)) return this.packs.get(n); const s = (await this.objectAt(this.x.get(n)[1], n)).v, b = await this.data(s), N = await this.get(s.d.get("N")), first = await this.get(s.d.get("First")), L = new Lexer(b), o = { b, first, L: [] }; for (let i = 0; i < N; i++) o.L.push([L.value(), L.value()]); this.packs.set(n, o); return o; }
    async get(r) {
      let hops = 0; while (r instanceof Ref) { if (++hops > 30) return null; if (this.have.has(r.n)) { r = this.have.get(r.n); continue; } const e = this.x.get(r.n); let v = null; if (e && e[0] === 1) v = (await this.objectAt(e[1], r.n)).v; else if (e && e[0] === 2) { const k = await this.pack(e[1]); let w = k.L[e[2]]; if (!w || w[0] !== r.n) w = k.L.find((z) => z[0] === r.n); if (w) v = new Lexer(k.b, k.first + w[1]).value(); } this.have.set(r.n, v === undefined ? null : v); r = v; } return r === undefined ? null : r;
    }
    async readPages() {
      this.pages = []; this.tree = new Set(); const root = await this.get(this.trailer.get("Root")); if (!(root instanceof Map)) throw new Error("root"); this.root = root; const seen = new Set();
      const walk = async (r, inh, depth) => {
        if (r instanceof Ref) { if (seen.has(r.n)) return; seen.add(r.n); } const d = await this.get(r); if (!(d instanceof Map) || depth > 60 || this.pages.length > 9999) return; const now = { ...inh }; for (const k of ["Resources", "MediaBox", "CropBox", "Rotate"]) if (d.has(k) && d.get(k) != null) now[k] = d.get(k);
        const kids = await this.get(d.get("Kids")); if (Array.isArray(kids)) { if (r instanceof Ref) this.tree.add(r.n); for (const k of kids) await walk(k, now, depth + 1); return; }
        const box = async (v) => { const a = await this.get(v); if (!Array.isArray(a) || a.length < 4) return null; const n = []; for (const x of a) n.push(+(await this.get(x)) || 0); const q = [Math.min(n[0], n[2]), Math.min(n[1], n[3]), Math.max(n[0], n[2]), Math.max(n[1], n[3])]; return q[2] - q[0] > 1 && q[3] - q[1] > 1 ? q : null; };
        const m = (await box(now.MediaBox)) || [0, 0, 612, 792]; let c = (await box(now.CropBox)) || m; c = [Math.max(c[0], m[0]), Math.max(c[1], m[1]), Math.min(c[2], m[2]), Math.min(c[3], m[3])]; if (c[2] - c[0] < 1 || c[3] - c[1] < 1) c = m; const rot = (((+(await this.get(now.Rotate)) || 0) % 360) + 360) % 360;
        const turned = rot % 180 === 90, w = c[2] - c[0], h = c[3] - c[1]; this.pages.push({ d, ref: r instanceof Ref ? r.n : 0, inh: now, box: c, rot, w: turned ? h : w, h: turned ? w : h });
      };
      await walk(root.get("Pages"), {}, 0);
    }
  }

  // ---------- writing ----------
  const num = (v) => { const s = (Math.round(v * 1000) / 1000).toString(); return /e/.test(s) ? "0" : s; };
  const exact = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(12).replace(/0+$/, "").replace(/\.$/, "")); // numbers that were in the file keep every digit
  const rgb = (c) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c || "#000000") || [0, "0", "0", "0"]; return [1, 2, 3].map((i) => num(parseInt(m[i], 16) / 255)).join(" "); };
  const W1252 = { 0x20ac: 128, 0x201a: 130, 0x192: 131, 0x201e: 132, 0x2026: 133, 0x2020: 134, 0x2021: 135, 0x2c6: 136, 0x2030: 137, 0x160: 138, 0x2039: 139, 0x152: 140, 0x17d: 142, 0x2018: 145, 0x2019: 146, 0x201c: 147, 0x201d: 148, 0x2022: 149, 0x2013: 150, 0x2014: 151, 0x2dc: 152, 0x2122: 153, 0x161: 154, 0x203a: 155, 0x153: 156, 0x17e: 158, 0x178: 159 };
  const code = (c) => (c >= 32 && c < 127) || (c >= 160 && c < 256) ? c : W1252[c] || 0;
  const plain = (t) => [...String(t)].every((ch) => ch === "\n" || code(ch.codePointAt(0)));
  const lit = (t) => "(" + [...t].map((ch) => { const c = code(ch.codePointAt(0)) || 63; return c === 40 || c === 41 || c === 92 ? "\\" + String.fromCharCode(c) : c > 126 ? "\\" + c.toString(8).padStart(3, "0") : String.fromCharCode(c); }).join("") + ")";
  const FONTS = { clean: "Helvetica", cleanb: "Helvetica-Bold", book: "Times-Roman", bookb: "Times-Bold", type: "Courier", typeb: "Courier-Bold" };
  const turn = (r, b) => (r === 90 ? [0, 1, -1, 0, b[2], b[1]] : r === 180 ? [-1, 0, 0, -1, b[2], b[3]] : r === 270 ? [0, -1, 1, 0, b[0], b[3]] : [1, 0, 0, 1, b[0], b[1]]);

  // list: [{ doc, i, turn: 0|90|180|270, marks: [...] } or { w, h, marks } for an empty page]; marks use points from the top left of the page as it is seen
  async function build(list, o) {
    o = o || {}; const out = [null], parts = [], docs = [...new Set(list.map((p) => p.doc).filter(Boolean))], st = new Map(), todo = []; const add = (v) => { out.push(v); return new Ref(out.length - 1, 0); };
    const pagesRef = add(null), spots = list.map(() => add(null)); for (const d of docs) st.set(d, { m: new Map(), pages: new Map() }); list.forEach((p, k) => { if (p.doc) { const n = p.doc.pages[p.i].ref, s = st.get(p.doc); if (n && !s.pages.has(n)) s.pages.set(n, spots[k]); } }); const isPage = new Map(docs.map((d) => [d, new Set(d.pages.map((p) => p.ref).filter(Boolean))]));
    const copy = (d, v) => {
      if (v instanceof Ref) { const s = st.get(d); if (s.pages.has(v.n)) return s.pages.get(v.n); if (isPage.get(d).has(v.n)) return null; if (d.tree.has(v.n)) return pagesRef; if (!s.m.has(v.n)) { const r = add(null); s.m.set(v.n, r); todo.push([d, v, r]); } return s.m.get(v.n); }
      if (Array.isArray(v)) return v.map((x) => copy(d, x)); if (v instanceof Map) { const m = new Map(); for (const [k, x] of v) m.set(k, copy(d, x)); return m; } if (v instanceof Stream) { const m = copy(d, v.d); m.delete("Length"); return new Stream(m, v.b); } return v;
    };
    const flush = async () => { while (todo.length) { const [d, v, r] = todo.pop(); let x = null; try { x = await d.get(v); } catch (e) { /* broken there: empty here */ } out[r.n] = copy(d, x); } };
    const pics = new Map(); const picture = async (g) => { if (pics.has(g)) return pics.get(g); const d = new Map([["Type", new Name("XObject")], ["Subtype", new Name("Image")], ["Width", g.w], ["Height", g.h], ["BitsPerComponent", 8]]); let r;
      if (g.jpeg) { d.set("ColorSpace", new Name("DeviceRGB")); d.set("Filter", new Name("DCTDecode")); r = add(new Stream(d, g.jpeg)); } else { const n = g.w * g.h, c = new Uint8Array(n * 3), a = new Uint8Array(n); let see = false; for (let i = 0; i < n; i++) { c[i * 3] = g.rgba[i * 4]; c[i * 3 + 1] = g.rgba[i * 4 + 1]; c[i * 3 + 2] = g.rgba[i * 4 + 2]; a[i] = g.rgba[i * 4 + 3]; if (a[i] < 255) see = true; } d.set("ColorSpace", new Name("DeviceRGB")); d.set("Filter", new Name("FlateDecode")); if (see) d.set("SMask", add(new Stream(new Map([["Type", new Name("XObject")], ["Subtype", new Name("Image")], ["Width", g.w], ["Height", g.h], ["BitsPerComponent", 8], ["ColorSpace", new Name("DeviceGray")], ["Filter", new Name("FlateDecode")]]), await deflate(a)))); r = add(new Stream(d, await deflate(c))); } pics.set(g, r); return r; };
    const draw = async (marks, H) => { // the marks, as page drawing
      const X = new Map(), G = new Map(), F = new Map(), S = []; const alpha = (a, mul) => { const k = "G" + Math.round(a * 100) + (mul ? "m" : ""); if (!G.has(k)) G.set(k, new Map([["ca", a], ["CA", a], ["BM", new Name(mul ? "Multiply" : "Normal")]])); return "/" + k + " gs"; };
      for (const m of marks) { S.push("q");
        if (m.k === "text") { const f = FONTS[(m.font || "clean") + (m.bold ? "b" : "")] || "Helvetica"; if (!F.has(f)) F.set(f, new Map([["Type", new Name("Font")], ["Subtype", new Name("Type1")], ["BaseFont", new Name(f)], ["Encoding", new Name("WinAnsiEncoding")]])); const ls = String(m.t).split("\n"), lh = m.size * 1.25; S.push(`BT /${f} ${num(m.size)} Tf ${rgb(m.color)} rg ${num(lh)} TL 1 0 0 1 ${num(m.x)} ${num(H - m.y - m.size * 0.95)} Tm`); ls.forEach((l, i) => S.push((i ? "T* " : "") + lit(l) + " Tj")); S.push("ET"); }
        else if (m.k === "ink" || m.k === "mark") { const P = m.pts; if (m.k === "mark") S.push(alpha(m.a || 0.4, true)); S.push(`${rgb(m.color)} RG ${num(m.w)} w 1 J 1 j`); if (P.length < 2) P.push([P[0][0] + 0.1, P[0][1]]); const y = (v) => num(H - v); let s = `${num(P[0][0])} ${y(P[0][1])} m`; if (P.length === 2 || m.straight) for (const p of P.slice(1)) s += ` ${num(p[0])} ${y(p[1])} l`; else { let a = P[0]; for (let i = 1; i < P.length - 1; i++) { const q = P[i], e = i === P.length - 2 ? P[i + 1] : [(q[0] + P[i + 1][0]) / 2, (q[1] + P[i + 1][1]) / 2]; s += ` ${num(a[0] + (q[0] - a[0]) * 2 / 3)} ${y(a[1] + (q[1] - a[1]) * 2 / 3)} ${num(e[0] + (q[0] - e[0]) * 2 / 3)} ${y(e[1] + (q[1] - e[1]) * 2 / 3)} ${num(e[0])} ${y(e[1])} c`; a = e; } } S.push(s + " S"); }
        else if (m.k === "hl" || m.k === "cover") { if (m.k === "hl") S.push(alpha(m.a || 0.4, true)); S.push(`${rgb(m.color || (m.k === "cover" ? "#ffffff" : "#ffe14d"))} rg ${num(m.x)} ${num(H - m.y - m.h)} ${num(m.w)} ${num(m.h)} re f`); }
        else if (m.k === "box") S.push(`${rgb(m.color)} RG ${num(m.lw || 2)} w 1 j ${num(m.x)} ${num(H - m.y - m.h)} ${num(m.w)} ${num(m.h)} re S`);
        else if (m.k === "oval") { const a = m.w / 2, b = m.h / 2, cx = m.x + a, cy = H - m.y - b, k = 0.5523; S.push(`${rgb(m.color)} RG ${num(m.lw || 2)} w ${num(cx + a)} ${num(cy)} m ${num(cx + a)} ${num(cy + b * k)} ${num(cx + a * k)} ${num(cy + b)} ${num(cx)} ${num(cy + b)} c ${num(cx - a * k)} ${num(cy + b)} ${num(cx - a)} ${num(cy + b * k)} ${num(cx - a)} ${num(cy)} c ${num(cx - a)} ${num(cy - b * k)} ${num(cx - a * k)} ${num(cy - b)} ${num(cx)} ${num(cy - b)} c ${num(cx + a * k)} ${num(cy - b)} ${num(cx + a)} ${num(cy - b * k)} ${num(cx + a)} ${num(cy)} c s`); }
        else if (m.k === "line" || m.k === "arrow") { const x1 = m.x1, y1 = H - m.y1, x2 = m.x2, y2 = H - m.y2, w = m.lw || 2, an = Math.atan2(y2 - y1, x2 - x1), z = 6 + w * 2.6; let ex = x2, ey = y2; if (m.k === "arrow") { ex -= Math.cos(an) * z * 0.7; ey -= Math.sin(an) * z * 0.7; } S.push(`${rgb(m.color)} RG ${rgb(m.color)} rg ${num(w)} w 1 J ${num(x1)} ${num(y1)} m ${num(ex)} ${num(ey)} l S`); if (m.k === "arrow") S.push(`${num(x2)} ${num(y2)} m ${num(x2 - Math.cos(an - 0.45) * z)} ${num(y2 - Math.sin(an - 0.45) * z)} l ${num(x2 - Math.cos(an + 0.45) * z)} ${num(y2 - Math.sin(an + 0.45) * z)} l h f`); }
        else if (m.k === "img") { const r = await picture(m.img), k = "P" + r.n; X.set(k, r); S.push(`${num(m.w)} 0 0 ${num(m.h)} ${num(m.x)} ${num(H - m.y - m.h)} cm /${k} Do`); }
        S.push("Q"); }
      const R = new Map(); if (X.size) R.set("XObject", X); if (G.size) R.set("ExtGState", G); if (F.size) R.set("Font", F); return { body: bytes(S.join("\n") + "\n"), R };
    };
    for (let k = 0; k < list.length; k++) {
      const it = list[k], marks = it.marks || []; let d, cont = [], box, rot = 0;
      if (it.doc) { const pg = it.doc.pages[it.i]; d = new Map(); for (const [n, v] of Object.entries(pg.inh)) d.set(n, copy(it.doc, v)); for (const [n, v] of pg.d) if (!["Parent", "Contents", "B", "Thumb", ...Object.keys(pg.inh)].includes(n)) d.set(n, copy(it.doc, v)); d.set("Type", new Name("Page")); rot = (pg.rot + (it.turn || 0)) % 360; d.set("Rotate", rot); box = pg.box; if (!d.has("MediaBox")) d.set("MediaBox", box); const c0 = pg.d.get("Contents"), c1 = await it.doc.get(c0); if (Array.isArray(c1)) cont = copy(it.doc, c1).filter(Boolean); else if (c1) { const c = copy(it.doc, c0); cont = [c]; } if (!d.has("Resources")) d.set("Resources", new Map()); }
      else { d = new Map([["Type", new Name("Page")], ["MediaBox", [0, 0, it.w, it.h]], ["Resources", new Map()]]); box = [0, 0, it.w, it.h]; rot = it.turn || 0; if (rot) d.set("Rotate", rot); }
      d.set("Parent", pagesRef);
      if (marks.length) {
        const side = rot % 180 === 90, w = side ? box[3] - box[1] : box[2] - box[0], h = side ? box[2] - box[0] : box[3] - box[1], g = await draw(marks, h), form = add(new Stream(new Map([["Type", new Name("XObject")], ["Subtype", new Name("Form")], ["FormType", 1], ["BBox", [0, 0, w, h]], ["Matrix", turn(rot, box)], ["Resources", g.R], ["Group", new Map([["S", new Name("Transparency")]])], ["Filter", new Name("FlateDecode")]]), await deflate(g.body)));
        let R0 = it.doc ? await it.doc.get(it.doc.pages[it.i].inh.Resources) : null; const R = new Map(); if (R0 instanceof Map) for (const [n, v] of R0) R.set(n, copy(it.doc, v)); let X0 = R0 instanceof Map ? await it.doc.get(R0.get("XObject")) : null; const X = new Map(); if (X0 instanceof Map) for (const [n, v] of X0) X.set(n, copy(it.doc, v)); let nm = "NxMarks"; while (X.has(nm)) nm += "x"; X.set(nm, form); R.set("XObject", X); d.set("Resources", R);
        cont = [...(cont.length ? [add(new Stream(new Map(), bytes("q\n"))), ...cont, add(new Stream(new Map(), bytes("\nQ\n/" + nm + " Do\n")))] : [add(new Stream(new Map(), bytes("/" + nm + " Do\n")))])];
      }
      if (cont.length) d.set("Contents", cont.length === 1 ? cont[0] : cont); out[spots[k].n] = d;
    }
    const cat = new Map([["Type", new Name("Catalog")]]); if (docs[0]) for (const [n, v] of docs[0].root) if (!["Type", "Pages", ...(docs.length > 1 ? ["StructTreeRoot", "PageLabels"] : [])].includes(n)) cat.set(n, copy(docs[0], v)); cat.set("Pages", pagesRef);
    // forms: boxes to fill in stay boxes to fill in, also from the files that were added
    const fields = []; let form0 = null; for (const d of docs) { const f = await d.get(d.root.get("AcroForm")); if (!(f instanceof Map)) continue; const L = await d.get(f.get("Fields")); if (!form0) { form0 = new Map(); for (const [n, v] of f) if (n !== "Fields" && n !== "XFA") form0.set(n, copy(d, v)); } if (Array.isArray(L)) fields.push(...copy(d, L).filter(Boolean)); } if (form0) { form0.set("Fields", fields); cat.set("AcroForm", add(form0)); }
    const rootRef = add(cat); let info = docs[0] && docs[0].trailer.get("Info"); info = info ? copy(docs[0], info) : add(new Map([["Producer", new Raw(bytes("(Nebulux OS)"))]]));
    await flush(); out[pagesRef.n] = new Map([["Type", new Name("Pages")], ["Count", list.length], ["Kids", spots]]);
    // the file itself
    let at = 0; const push = (b) => { parts.push(b); at += b.length; }, text = []; const say = (v) => { if (v == null) text.push("null"); else if (v === true || v === false) text.push(String(v)); else if (typeof v === "number") text.push(exact(v)); else if (v instanceof Name) text.push("/" + v.n); else if (v instanceof Ref) text.push(v.n + " 0 R"); else if (v instanceof Raw) text.push(latin(v.b)); else if (Array.isArray(v)) { text.push("["); v.forEach((x, i) => { if (i) text.push(" "); say(x); }); text.push("]"); } else if (v instanceof Map) { text.push("<<"); for (const [k, x] of v) { text.push("/" + k + " "); say(x); text.push("\n"); } text.push(">>"); } }; const end = () => { const b = bytes(text.join("")); text.length = 0; return b; };
    push(bytes("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")); const offs = []; for (let n = 1; n < out.length; n++) { offs[n] = at; const v = out[n]; text.push(n + " 0 obj\n"); if (v instanceof Stream) { const d = new Map(v.d); d.set("Length", v.b.length); say(d); text.push("\nstream\n"); push(end()); push(v.b); push(bytes("\nendstream\nendobj\n")); } else { say(v); text.push("\nendobj\n"); push(end()); } }
    const x = at, id = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (c) => c.toString(16).padStart(2, "0")).join(""); text.push("xref\n0 " + out.length + "\n0000000000 65535 f \n"); for (let n = 1; n < out.length; n++) text.push(String(offs[n]).padStart(10, "0") + " 00000 n \n"); text.push("trailer\n"); say(new Map([["Size", out.length], ["Root", rootRef], ["Info", info], ["ID", [new Raw(bytes("<" + id + ">")), new Raw(bytes("<" + id + ">"))]]])); text.push("\nstartxref\n" + x + "\n%%EOF\n"); push(end());
    return o.parts ? parts : join(parts);
  }

  NX.pdfKit = { open: (b) => new Doc(b instanceof Uint8Array ? b : new Uint8Array(b)).start(), build, plain, sizes: { letter: [612, 792], a4: [595.28, 841.89] }, _: { Lexer, Ref, Name, Stream, Raw } }; void enc;
})();
