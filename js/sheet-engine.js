// Nebulux Sheets, the part that counts (4.9.1): cell names, formulas (about 150 functions), dates, number formats and
// moving formulas when rows and columns move. No screen work in here, so it can be checked on its own (tests/sheets.cjs).
"use strict";
(function () {
  const NX = globalThis.NX = globalThis.NX || {};
  const COLS = 702, ROWS = 20000;
  const colName = (c) => (c >= 26 ? String.fromCharCode(64 + Math.floor(c / 26)) : "") + String.fromCharCode(65 + (c % 26));
  const colIndex = (s) => { s = s.toUpperCase(); return s.length === 1 ? s.charCodeAt(0) - 65 : s.length === 2 ? (s.charCodeAt(0) - 64) * 26 + s.charCodeAt(1) - 65 : 99999; };
  const name = (c, r) => colName(c) + (r + 1);
  const REF = /^\$?([A-Za-z]{1,2})\$?(\d{1,5})$/;
  const parseRef = (s) => { const m = REF.exec(String(s)); if (!m) return null; const c = colIndex(m[1]), r = +m[2] - 1; return c < COLS && r >= 0 && r < ROWS ? [c, r] : null; };
  class SErr extends Error { constructor(c) { super(c); this.code = c; } }
  const fail = (c) => { throw new SErr(c); }, isErr = (v) => !!v && typeof v === "object" && !!v.err, isArr = (v) => !!v && typeof v === "object" && !!v.arr;

  // ---------- dates: days since December 30, 1899, the way every spreadsheet counts them ----------
  const DAY = 864e5, serial = (y, m, d) => Date.UTC(y, m - 1, d) / DAY + 25569, dateOf = (n) => new Date(Math.round((n - 25569) * DAY));
  const MON = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"], WD = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const monthOf = (s) => { s = s.toLowerCase(); return s.length < 3 ? -1 : MON.findIndex((m) => m.startsWith(s)); };
  let dayF = null; const dayFirst = () => { if (dayF == null) { dayF = false; try { const p = new Intl.DateTimeFormat().formatToParts(new Date(2020, 10, 25)).filter((x) => x.type !== "literal"); dayF = p[0].type === "day"; } catch (e) { /* month first */ } } return dayF; }; // asked only when a sheet needs it: it is slow the first time
  const DATE = () => (dayFirst() ? "dd/mm/yyyy" : "m/d/yyyy"), okDate = (y, m, d) => { if (y < 100) y += y < 50 ? 2000 : 1900; if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate() || y < 1900 || y > 9999) return null; return serial(y, m, d); };
  function readDate(s) {
    let m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) { const v = okDate(+m[1], +m[2], +m[3]); return v == null ? null : [v, s.includes("-") ? "yyyy-mm-dd" : DATE()]; }
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/.exec(s))) { const v = dayFirst() ? okDate(+m[3], +m[2], +m[1]) : okDate(+m[3], +m[1], +m[2]); return v == null ? null : [v, DATE()]; }
    if ((m = /^([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/.exec(s))) { const k = monthOf(m[1]), v = k < 0 ? null : okDate(+m[3], k + 1, +m[2]); return v == null ? null : [v, "mmm d, yyyy"]; }
    if ((m = /^(\d{1,2})[- ]([A-Za-z]{3,9})\.?[- ,]+(\d{4}|\d{2})$/.exec(s))) { const k = monthOf(m[2]), v = k < 0 ? null : okDate(+m[3], k + 1, +m[1]); return v == null ? null : [v, "d mmm yyyy"]; }
    return null;
  }
  const readTime = (s) => { const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m?)?$/i.exec(s); if (!m) return null; let h = +m[1]; if (+m[2] > 59 || +(m[3] || 0) > 59) return null; const ap = (m[4] || "").toLowerCase()[0]; if (ap) { if (h < 1 || h > 12) return null; h = (h % 12) + (ap === "p" ? 12 : 0); } return [(h * 3600 + +m[2] * 60 + +(m[3] || 0)) / 86400, (h > 23 ? "[h]:mm" : "h:mm") + (m[3] ? ":ss" : "") + (ap ? " AM/PM" : "")]; };

  // ---------- what was typed: a number, money, a percent, a date, a time, yes/no or words ----------
  const seenIn = new Map();
  function read(raw) {
    raw = String(raw); let x = seenIn.get(raw); if (x) return x; x = read0(raw); if (seenIn.size > 60000) seenIn.clear(); seenIn.set(raw, x); return x;
  }
  function read0(raw) {
    if (raw[0] === "'") return { v: raw.slice(1) };
    const s = raw.trim(); if (!s) return { v: raw };
    if (/^true$/i.test(s)) return { v: true }; if (/^false$/i.test(s)) return { v: false };
    const m = /^(\()?([-+])?\s?([$€£¥₹])?\s?([-+])?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(e[-+]?\d+)?\s?(%|[€£¥₹])?(\))?$/i.exec(s);
    if (m && !!m[1] === !!m[8] && !(m[2] && m[4])) {
      let v = parseFloat(m[5].replace(/,/g, "") + (m[6] || "")); if (m[2] === "-" || m[4] === "-" || m[1]) v = -v; const dec = /\.\d/.test(m[5]), cur = m[3] || (m[7] !== "%" && m[7]);
      if (m[7] === "%") return { v: v / 100, nf: dec ? "0.00%" : "0%" };
      if (cur) return { v, nf: m[3] ? (cur === "$" ? "$" : '"' + cur + '"') + "#,##0" + (dec ? ".00" : "") : "#,##0" + (dec ? ".00" : "") + '"' + cur + '"' };
      if (m[6]) return { v, nf: "0.00E+00" }; return m[5].includes(",") ? { v, nf: "#,##0" + (dec ? ".00" : "") } : { v };
    }
    if (/^#(N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!)$/i.test(s)) return { v: { err: s.toUpperCase() } };
    if (/\d/.test(s) && s.length < 40) {
      const d = readDate(s); if (d) return { v: d[0], nf: d[1] }; const t = readTime(s); if (t) return { v: t[0], nf: t[1] };
      const k = /^(.*\d)[ T]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]m?)?)$/i.exec(s); if (k) { const d2 = readDate(k[1].replace(/,$/, "")), t2 = readTime(k[2]); if (d2 && t2 && t2[0] < 1) return { v: d2[0] + t2[0], nf: d2[1] + " " + t2[1] }; }
    }
    return { v: raw };
  }

  // ---------- showing numbers: the same format codes every spreadsheet uses (#,##0.00  0%  m/d/yyyy  h:mm AM/PM) ----------
  const ALIAS = { money: "$#,##0.00", num: "#,##0.00" };
  const general = (v) => { if (!isFinite(v)) return "#NUM!"; const a = Math.abs(v); if (a !== 0 && (a >= 1e15 || a < 1e-9)) return v.toExponential(5).replace(/\.?0+e/, "e").replace(/e([-+])(\d)$/, "e$10$2").replace("e", "E"); return String(+v.toPrecision(12)); };
  const codes = new Map();
  function sections(code) {
    let L = codes.get(code); if (L) return L; L = [[]]; let i = 0;
    const add = (t) => L[L.length - 1].push(t);
    while (i < code.length) {
      const ch = code[i];
      if (ch === '"') { const j = code.indexOf('"', i + 1), e = j < 0 ? code.length : j; add({ k: "lit", v: code.slice(i + 1, e) }); i = e + 1; }
      else if (ch === "\\") { add({ k: "lit", v: code[i + 1] || "" }); i += 2; }
      else if (ch === "_") { add({ k: "lit", v: " " }); i += 2; }
      else if (ch === "*") { add({ k: "lit", v: "\u0001" }); i += 2; } // what comes before it goes to the left edge of the cell
      else if (ch === "[") { const j = code.indexOf("]", i), b = code.slice(i + 1, j < 0 ? code.length : j); i = j < 0 ? code.length : j + 1; if (/^[hms]+$/i.test(b)) add({ k: "el", v: b.toLowerCase() }); else if (b[0] === "$") add({ k: "lit", v: b.slice(1).split("-")[0] }); else if (/^(<=|>=|<>|<|>|=)-?[\d.]+$/.test(b)) { const q = /^([<>=]+)(.+)$/.exec(b); add({ k: "if", o: q[1], v: +q[2] }); } else if (/^(red|blue|green|yellow|white|black|cyan|magenta)$/i.test(b)) add({ k: "col", v: b.toLowerCase() }); }
      else if (ch === ";") { L.push([]); i++; }
      else if (/^general/i.test(code.slice(i))) { add({ k: "gen" }); i += 7; }
      else if (/^(am\/pm|a\/p)/i.test(code.slice(i))) { const n = /^am/i.test(code.slice(i)) ? 5 : 3; add({ k: "ap", v: n }); i += n; }
      else if (/^E[-+]0+/i.test(code.slice(i))) { const m = /^E([-+])(0+)/i.exec(code.slice(i)); add({ k: "exp", v: m[2].length, plus: m[1] === "+" }); i += m[0].length; }
      else if (/[ymdhs]/i.test(ch)) { let j = i; while (j < code.length && code[j].toLowerCase() === ch.toLowerCase()) j++; add({ k: "dt", v: ch.toLowerCase(), n: j - i }); i = j; }
      else if ("0#?".includes(ch)) { add({ k: "d", v: ch }); i++; }
      else if (ch === ".") { add({ k: "dot" }); i++; } else if (ch === ",") { add({ k: "com" }); i++; } else if (ch === "%") { add({ k: "pct" }); i++; }
      else if (ch === "/" ) { add({ k: "sl" }); i++; } else if (ch === "@") { add({ k: "txt" }); i++; } else { add({ k: "lit", v: ch }); i++; }
    }
    if (codes.size > 500) codes.clear(); codes.set(code, L); return L;
  }
  const isDateCode = (code) => { const c = ALIAS[code] || code; return !!c && c !== "pct" && sections(c)[0].some((t) => t.k === "dt" || t.k === "el"); };
  const pad = (n, k) => String(n).padStart(k, "0");
  function dateText(v, T) {
    // rounded to the second first, so 2:59:59.9999 shows as 3:00
    const fr = T.some((t, i) => t.k === "dot" && T[i + 1] && T[i + 1].k === "d"), x = fr ? v : Math.round(v * 86400) / 86400, d = dateOf(x), ap = T.some((t) => t.k === "ap"), sec = Math.round(x * 86400); let out = "", lastH = false;
    T.forEach((t, i) => {
      if (t.k === "lit") out += t.v; else if (t.k === "sl") out += "/"; else if (t.k === "com") out += ","; else if (t.k === "ap") { const p = d.getUTCHours() > 11; out += t.v === 5 ? (p ? "PM" : "AM") : p ? "P" : "A"; }
      else if (t.k === "dot") out += "."; else if (t.k === "d" && t.v === "0") out += Math.floor((Math.abs(v * 86400) % 1) * 10); else if (t.k === "pct") out += "%";
      else if (t.k === "el") { out += t.v[0] === "h" ? pad(Math.floor(sec / 3600), t.v.length) : t.v[0] === "m" ? pad(Math.floor(sec / 60), t.v.length) : pad(sec, t.v.length); if (t.v[0] === "h") lastH = true; }
      else if (t.k === "dt") {
        if (t.v === "y") out += t.n > 2 ? d.getUTCFullYear() : pad(d.getUTCFullYear() % 100, 2);
        else if (t.v === "d") out += t.n === 1 ? d.getUTCDate() : t.n === 2 ? pad(d.getUTCDate(), 2) : t.n === 3 ? WD[d.getUTCDay()].slice(0, 3) : WD[d.getUTCDay()];
        else if (t.v === "h") { const h = ap ? d.getUTCHours() % 12 || 12 : d.getUTCHours(); out += t.n > 1 ? pad(h, 2) : h; lastH = true; return; }
        else if (t.v === "s") out += t.n > 1 ? pad(d.getUTCSeconds(), 2) : d.getUTCSeconds();
        else { let nx = null; for (let j = i + 1; j < T.length && !nx; j++) if (T[j].k === "dt") nx = T[j].v; if (lastH || nx === "s") out += t.n > 1 ? pad(d.getUTCMinutes(), 2) : d.getUTCMinutes(); else { const M = MON[d.getUTCMonth()], N = M[0].toUpperCase() + M.slice(1); out += t.n === 1 ? d.getUTCMonth() + 1 : t.n === 2 ? pad(d.getUTCMonth() + 1, 2) : t.n === 3 ? N.slice(0, 3) : t.n === 5 ? N[0] : N; } }
        lastH = false;
      }
    });
    return out;
  }
  function numText(v, T) {
    let neg = v < 0, a = Math.abs(v), pct = 0, dot = -1, scale = 0, seenDigit = false; const ds = [];
    T.forEach((t, i) => { if (t.k === "pct") pct++; if (t.k === "dot" && dot < 0) dot = i; if (t.k === "d") { ds.push(i); seenDigit = true; } });
    if (!seenDigit) return T.map((t) => (t.k === "lit" ? t.v : t.k === "pct" ? "%" : t.k === "gen" ? general(a) : t.k === "sl" ? "/" : t.k === "com" ? "," : t.k === "dot" ? "." : "")).join("");
    a *= Math.pow(100, pct); const lastD = ds[ds.length - 1], intD = ds.filter((i) => dot < 0 || i < dot), decD = ds.filter((i) => dot >= 0 && i > dot), ex = T.find((t) => t.k === "exp");
    const lastInt = intD.length ? intD[intD.length - 1] : -1, th = T.some((t, i) => t.k === "com" && intD.length && i > intD[0] && i < lastInt); T.forEach((t, i) => { if (t.k === "com" && i > lastD) scale++; }); a /= Math.pow(1000, scale);
    const sl = T.findIndex((t) => t.k === "sl"); if (sl > 0 && dot < 0) { // a fraction, like 1 1/2
      const dn = ds.filter((i) => i > sl).length, max = Math.pow(10, dn || 1) - 1, whole = ds.filter((i) => i < sl).some((i, k, A) => k && A[k] - A[k - 1] > 1), w = whole ? Math.floor(a + 1e-9) : 0; let bn = 0, bd = 1, be = 9; for (let d = 1; d <= max; d++) { const n = Math.round((a - w) * d), e = Math.abs(a - w - n / d); if (e < be - 1e-12) { be = e; bn = n; bd = d; } } if (bn === bd) return String(w + 1); return (whole && (w || !bn) ? w + (bn ? " " : "") : "") + (bn || !whole ? bn + "/" + bd : ""); }
    let e10 = 0; if (ex) { e10 = a ? Math.floor(Math.log10(a)) : 0; a = a / Math.pow(10, e10); if (+a.toFixed(decD.length) >= 10) { a /= 10; e10++; } }
    // half goes up, also for 1.005 and friends
    let [ip, fp] = (a < 1e15 ? (Math.round(+(a + "e" + Math.min(20, decD.length))) / Math.pow(10, Math.min(20, decD.length)) || 0) : a).toFixed(Math.min(20, decD.length)).split("."); if (/NaN|Inf/.test(ip)) [ip, fp] = a.toFixed(Math.min(20, decD.length)).split("."); fp = fp || "";
    for (let k = decD.length - 1; k >= 0 && fp[k] === "0" && T[decD[k]].v !== "0"; k--) fp = fp.slice(0, k);
    const min = intD.filter((i) => T[i].v === "0").length; if (ip === "0" && !min) ip = ""; ip = ip.padStart(min, "0"); const slot = new Map(); let rest = ip;
    for (let k = intD.length - 1; k > 0; k--) { slot.set(intD[k], rest.slice(-1) || (T[intD[k]].v === "?" ? " " : "")); rest = rest.slice(0, -1); } if (intD.length) slot.set(intD[0], rest);
    if (th) { const s = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ","); intD.forEach((i, k) => slot.set(i, k ? "" : s)); }
    let out = "", f = 0; T.forEach((t, i) => { out += t.k === "lit" ? t.v : t.k === "pct" ? "%" : t.k === "d" ? (dot >= 0 && i > dot ? fp[f++] || "" : slot.get(i)) : t.k === "dot" ? (i === dot && (fp || decD.some((j) => T[j].v === "0") || !decD.length) ? "." : "") : t.k === "exp" ? "E" + (e10 < 0 ? "-" : t.plus ? "+" : "") + pad(Math.abs(e10), t.v) : t.k === "gen" ? general(a) : t.k === "com" && i < lastD && !th ? "" : ""; });
    return neg && !/[1-9]/.test(out) && !ex ? out : out;
  }
  // a value as text; color: what the format itself asks for (like red for less than zero)
  const FITS = { "<": (a, b) => a < b, ">": (a, b) => a > b, "=": (a, b) => a === b, "<=": (a, b) => a <= b, ">=": (a, b) => a >= b, "<>": (a, b) => a !== b };
  function show(v, nf) { const o = show0(v, nf), i = o.t.indexOf("\u0001"); if (i >= 0) { o.fill = [o.t.slice(0, i), o.t.slice(i + 1).replace(/\u0001/g, "")]; o.t = (o.fill[0] + o.fill[1]).trim(); } return o; }
  function show0(v, nf) {
    if (v == null) return { t: "" }; if (isErr(v)) return { t: v.err }; if (isArr(v)) return show(v.v[0], nf); if (typeof v === "boolean") return { t: v ? "TRUE" : "FALSE" };
    const code = ALIAS[nf] || nf;
    if (typeof v === "string") { if (!code || code === "pct") return { t: v }; const S = sections(code), T = S[3] || (S[0].some((t) => t.k === "txt") ? S[0] : null); return { t: T ? T.map((t) => (t.k === "txt" ? v : t.k === "lit" ? t.v : "")).join("") : v }; }
    if (!isFinite(v)) return { t: "#NUM!" }; if (!code || /^general$/i.test(code) || code === "@") return { t: general(v) }; if (code === "pct") return { t: +(v * 100).toFixed(2) + "%" };
    const S = sections(code); let T = S[0], minus = v < 0; if (S.some((q) => q.some((t) => t.k === "if"))) { T = S.find((q) => { const c = q.find((t) => t.k === "if"); return !c || FITS[c.o](v, c.v); }) || S[S.length - 1]; minus = v < 0; } else if (v < 0 && S[1] && S[1].length) { T = S[1]; minus = false; } else if (v === 0 && S[2]) { T = S[2]; minus = false; } else if (v < 0 && S.length > 1 && !S[1].length) return { t: "" };
    if (T.some((t) => t.k === "dt" || t.k === "el")) return v < 0 ? { t: "####" } : { t: dateText(v, T) };
    const out = numText(v, T), col = (T.find((t) => t.k === "col") || {}).v; return { t: (minus && /[1-9]/.test(out) ? "-" : "") + out, color: col };
  }
  const decimals = (nf, d) => { // one decimal place more or fewer
    const c = !nf ? "0" : nf === "pct" ? "0%" : ALIAS[nf] || nf; if (isDateCode(c)) return nf; return c.split(";").map((s) => { const m = /\.(0+)/.exec(s); if (m) { const n = Math.max(0, m[1].length + d); return s.replace(/\.0+/, n ? "." + "0".repeat(n) : ""); } return d > 0 ? s.replace(/([0#])(?!.*[0#])/, "$1.0") : s; }).join(";"); };

  // ---------- reading a formula ----------
  const FUNC = /^(_xlfn\.|_xlws\.)*([A-Za-z][A-Za-z0-9_.]*)(?=\s*\()/, SHEET = /^(?:'((?:[^']|'')+)'|([A-Za-z0-9_.À-￿]+))!/, CELL = /^(\$?)([A-Za-z]{1,2})(\$?)(\d{1,5})(?![A-Za-z0-9_(.])/, WCOL = /^(\$?)([A-Za-z]{1,2}):(\$?)([A-Za-z]{1,2})(?![A-Za-z0-9_(])/, WROW = /^(\$?)(\d{1,5}):(\$?)(\d{1,5})(?![A-Za-z0-9_.(])/;
  function tokens(s) {
    const T = []; let i = 0; const one = (re) => re.exec(s.slice(i, i + 300)), inR = (c, r) => c < COLS && r >= 0 && r < ROWS;
    while (i < s.length) {
      const ch = s[i]; let m; if (/\s/.test(ch)) { i++; continue; } const at = i;
      if (ch === '"') { let j = i + 1, v = ""; for (;;) { if (j >= s.length) fail("#ERROR!"); if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue; } break; } v += s[j++]; } T.push({ t: "str", v, at, end: j + 1 }); i = j + 1; continue; }
      if (ch === "#" && (m = one(/^#(N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!)/i))) { i += m[0].length; T.push({ t: "err", v: m[0].toUpperCase(), at, end: i }); continue; }
      let sh = null, shText = ""; if ((m = one(SHEET))) { const n = i + m[0].length; if (/^(\$?[A-Za-z]{1,2}\$?\d|\$?[A-Za-z]{1,2}:|\$?\d+:|#REF)/.test(s.slice(n, n + 12))) { sh = m[1] ? m[1].replace(/''/g, "'") : m[2]; shText = m[0]; i = n; } }
      if (sh && s.startsWith("#REF!", i)) { i += 5; T.push({ t: "err", v: "#REF!", at, end: i }); continue; }
      if ((m = one(FUNC)) && !sh) { T.push({ t: "fn", v: m[2].toUpperCase(), at, end: i + m[0].length }); i += m[0].length; continue; }
      if ((m = one(WCOL)) && !one(CELL)) { i += m[0].length; const a = colIndex(m[2]), b = colIndex(m[4]); T.push({ t: "rng", sh, shText, whole: "c", a: { c: a, r: 0, ac: !!m[1], ar: true }, b: { c: b, r: ROWS - 1, ac: !!m[3], ar: true }, at, end: i, bad: a >= COLS || b >= COLS }); continue; }
      if ((m = one(WROW))) { i += m[0].length; T.push({ t: "rng", sh, shText, whole: "r", a: { c: 0, r: +m[2] - 1, ac: true, ar: !!m[1] }, b: { c: COLS - 1, r: +m[4] - 1, ac: true, ar: !!m[3] }, at, end: i, bad: !inR(0, +m[2] - 1) || !inR(0, +m[4] - 1) }); continue; }
      if ((m = one(CELL))) {
        const a = { c: colIndex(m[2]), r: +m[4] - 1, ac: !!m[1], ar: !!m[3] }; i += m[0].length; let k; if (s[i] === ":" && (k = CELL.exec(s.slice(i + 1, i + 20)))) { i += 1 + k[0].length; const b = { c: colIndex(k[2]), r: +k[4] - 1, ac: !!k[1], ar: !!k[3] }; T.push({ t: "rng", sh, shText, a, b, at, end: i, bad: !inR(a.c, a.r) || !inR(b.c, b.r) }); } else T.push({ t: "ref", sh, shText, a, at, end: i, bad: !inR(a.c, a.r) }); continue; }
      if ((m = one(/^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/))) { i += m[0].length; T.push({ t: "num", v: parseFloat(m[0]), at, end: i }); continue; }
      if ((m = one(/^[A-Za-z_À-￿][A-Za-z0-9_.À-￿]*/))) { i += m[0].length; const u = m[0].toUpperCase(); T.push(u === "TRUE" || u === "FALSE" ? { t: "bool", v: u === "TRUE", at, end: i } : { t: "name", v: m[0], at, end: i }); continue; }
      if ((m = one(/^(<=|>=|<>|[-+*/^&(),;=<>%{}:])/))) { i += m[0].length; T.push({ t: "op", v: m[0], at, end: i }); continue; }
      fail("#ERROR!");
    }
    return T;
  }
  const trees = new Map();
  function parse(src) { let x = trees.get(src); if (x) return x; try { x = parse0(src); } catch (e) { x = { t: "err", v: e.code || "#ERROR!" }; } if (trees.size > 40000) trees.clear(); trees.set(src, x); return x; }
  function parse0(src) {
    const T = tokens(src); let p = 0; const is = (v) => T[p] && T[p].t === "op" && T[p].v === v, eat = (v) => (is(v) ? (p++, true) : false), need = (v) => { if (!eat(v)) fail("#ERROR!"); }, opIn = (L) => T[p] && T[p].t === "op" && L.includes(T[p].v);
    const bin = (next, L) => () => { let a = next(); while (opIn(L)) { const o = T[p++].v; a = { t: "op", o, a, b: next() }; } return a; };
    const post = () => { let a = atom(); while (eat("%")) a = { t: "pct", a }; return a; }, un = () => (eat("-") ? { t: "neg", a: un() } : eat("+") ? un() : post());
    const pow = bin(un, ["^"]), mul = bin(pow, ["*", "/"]), add = bin(mul, ["+", "-"]), cat = bin(add, ["&"]), cmp = bin(cat, ["=", "<", ">", "<=", ">=", "<>"]);
    function atom() {
      const t = T[p++]; if (!t) fail("#ERROR!");
      if (t.t === "num" || t.t === "str" || t.t === "bool") return { t: "v", v: t.v }; if (t.t === "err") return { t: "err", v: t.v };
      if (t.t === "ref") return t.bad ? { t: "err", v: "#REF!" } : { t: "ref", sh: t.sh, c: t.a.c, r: t.a.r };
      if (t.t === "rng") return t.bad ? { t: "err", v: "#REF!" } : { t: "rng", sh: t.sh, whole: t.whole, c0: Math.min(t.a.c, t.b.c), r0: Math.min(t.a.r, t.b.r), c1: Math.max(t.a.c, t.b.c), r1: Math.max(t.a.r, t.b.r) };
      if (t.t === "name") return { t: "name", v: t.v };
      if (t.t === "fn") { need("("); const a = []; if (!eat(")")) { do { a.push(opIn([",", ";", ")"]) ? { t: "miss" } : cmp()); } while (eat(",") || eat(";")); need(")"); } return { t: "call", f: t.v, a }; }
      if (t.v === "(") { const x = cmp(); need(")"); return x; }
      if (t.v === "{") { const rows = [[]]; for (;;) { const neg = eat("-"), x = T[p++]; if (!x || !("v" in x) || x.t === "op") fail("#ERROR!"); rows[rows.length - 1].push(x.t === "err" ? { err: x.v } : neg ? -x.v : x.v); if (eat(",")) continue; if (eat(";")) { rows.push([]); continue; } need("}"); break; } return { t: "arr", w: rows[0].length, h: rows.length, v: rows.flat() }; }
      fail("#ERROR!");
    }
    if (!T.length) fail("#ERROR!"); const x = cmp(); if (p < T.length) fail("#ERROR!"); return x;
  }

  // ---------- moving a formula's cell names ----------
  // fn(c, r, sheet) gives the new place, or null when that cell is gone; ranges that lose an end shrink (edge: which side is asked)
  const refText = (a) => (a.ac ? "$" : "") + colName(a.c) + (a.ar ? "$" : "") + (a.r + 1);
  function mapRefs(src, one, range) {
    let T; try { T = tokens(src); } catch (e) { return src; } let out = "", i = 0;
    for (const t of T) { if (t.t !== "ref" && t.t !== "rng") continue; let x = t.t === "ref" ? one(t.a, t) : range(t.a, t.b, t); out += src.slice(i, t.at) + (x == null ? "#REF!" : t.shText + x); i = t.end; }
    return out + src.slice(i);
  }
  // copied to another place: names without $ move along
  const moved = (src, dc, dr) => { const mv = (a) => { const x = { c: a.ac ? a.c : a.c + dc, r: a.ar ? a.r : a.r + dr, ac: a.ac, ar: a.ar }; return x.c < 0 || x.r < 0 || x.c >= COLS || x.r >= ROWS ? null : x; };
    return mapRefs(src, (a) => { const x = mv(a); return x && refText(x); }, (a, b, t) => { const x = mv(t.whole === "c" ? { ...a, ar: true } : t.whole === "r" ? { ...a, ac: true } : a), y = mv(t.whole === "c" ? { ...b, ar: true } : t.whole === "r" ? { ...b, ac: true } : b); return x && y && rngText(x, y, t.whole); }); };
  const rngText = (x, y, w) => w === "c" ? (x.ac ? "$" : "") + colName(x.c) + ":" + (y.ac ? "$" : "") + colName(y.c) : w === "r" ? (x.ar ? "$" : "") + (x.r + 1) + ":" + (y.ar ? "$" : "") + (y.r + 1) : refText(x) + ":" + refText(y);
  // rows or columns put in (n above 0) or taken out (n below 0) at a place; names on this sheet follow
  function shifted(src, axis, at, n, mine) {
    const ax = axis === "r" ? "r" : "c", max = axis === "r" ? ROWS : COLS, mv = (v, lowEnd) => { if (n > 0) return v >= at ? Math.min(max - 1, v + n) : v; const end = at - n; if (v >= end) return v + n; if (v < at) return v; return lowEnd ? at : at - 1; };
    return mapRefs(src, (a, t) => { if (!mine(t.sh)) return refText(a); if (n < 0 && a[ax] >= at && a[ax] < at - n) return null; return refText({ ...a, [ax]: mv(a[ax], true) }); },
      (a, b, t) => { if (!mine(t.sh) || (t.whole && t.whole !== axis)) return rngText(a, b, t.whole); const lo = a[ax] <= b[ax] ? a : b, hi = lo === a ? b : a, x = { ...lo, [ax]: mv(lo[ax], true) }, y = { ...hi, [ax]: mv(hi[ax], false) }; return y[ax] < x[ax] ? null : rngText(x, y, t.whole); });
  }
  const renamed = (src, from, to) => { const q = /^[A-Za-z_][A-Za-z0-9_.]*$/.test(to) && !parseRef(to) ? to : "'" + to.replace(/'/g, "''") + "'"; return mapRefs(src, (a, t) => { if (t.sh && t.sh.toLowerCase() === from.toLowerCase()) t.shText = q + "!"; return refText(a); }, (a, b, t) => { if (t.sh && t.sh.toLowerCase() === from.toLowerCase()) t.shText = q + "!"; return rngText(a, b, t.whole); }); };

  // ---------- working it out ----------
  const BUSY = { busy: 1 };
  const reset = (B) => { for (const S of B.sheets) { S._v = null; S._u = null; S._f = null; } };
  const vals = (S) => S._v || (S._v = new Map());
  const used = (S) => { if (S._u) return S._u; let c1 = -1, r1 = -1; const F = []; for (const k in S.cells) { const p = parseRef(k), v = S.cells[k]; if (!p || v == null || v === "") continue; if (p[0] > c1) c1 = p[0]; if (p[1] > r1) r1 = p[1]; if (String(v)[0] === "=") F.push([p[0], p[1], k]); } S._f = F; return (S._u = [c1, r1]); };
  const sheetAt = (B, si, sh) => { if (sh == null) return si; const i = B.sheets.findIndex((x) => x.name.toLowerCase() === sh.toLowerCase()); if (i < 0) fail("#REF!"); return i; };
  function value(B, si, c, r) {
    const S = B.sheets[si], k = name(c, r), raw = S.cells[k]; if (raw == null || raw === "") return null;
    if (typeof raw !== "string" || raw[0] !== "=" || raw.length < 2) return read(raw).v; const V = vals(S); if (V.has(k)) { const v = V.get(k); return v === BUSY ? { err: "#LOOP!" } : v; }
    const st = [[si, c, r, k]];
    while (st.length) {
      const [s, cc, rr, kk] = st[st.length - 1], SS = B.sheets[s], VV = vals(SS), was = VV.get(kk); if (was !== undefined && was !== BUSY) { st.pop(); continue; }
      const tree = parse(SS.cells[kk].slice(1));
      if (was === undefined) { VV.set(kk, BUSY); let more = false, loop = false; needs(B, s, tree, (s2, c2, r2, k2) => { const x = vals(B.sheets[s2]).get(k2); if (x === BUSY) loop = true; else if (x === undefined) { st.push([s2, c2, r2, k2]); more = true; } }); if (loop) { VV.set(kk, { err: "#LOOP!" }); while (st[st.length - 1][3] !== kk || st[st.length - 1][0] !== s) st.pop(); st.pop(); continue; } if (more) continue; }
      let v; const X = { B, si: s, c: cc, r: rr }; try { v = ev(tree, X); if (isArr(v)) v = v.v.length ? v.v[0] : null; if (v === undefined) v = null; if (v == null) v = 0; if (typeof v === "number" && !isFinite(v)) v = { err: "#NUM!" }; } catch (e) { v = { err: e.code || (e instanceof RangeError ? "#NUM!" : "#ERROR!") }; }
      // a function this app doesn't know: the answer that came with the file is better than none
      if (isErr(v) && v.err === "#NAME?" && SS.was && SS.was[kk] !== undefined) v = SS.was[kk];
      VV.set(kk, v); st.pop();
    }
    return V.get(k);
  }
  // the formulas this one needs first
  function needs(B, si, n, f) {
    if (!n) return; if (n.t === "ref") { const i = B.sheets.findIndex((x) => n.sh != null && x.name.toLowerCase() === n.sh.toLowerCase()), s = n.sh == null ? si : i; if (s < 0) return; const k = name(n.c, n.r), raw = B.sheets[s].cells[k]; if (typeof raw === "string" && raw[0] === "=" && raw.length > 1) f(s, n.c, n.r, k); return; }
    if (n.t === "rng") { const s = n.sh == null ? si : B.sheets.findIndex((x) => x.name.toLowerCase() === n.sh.toLowerCase()); if (s < 0) return; const S = B.sheets[s]; used(S); for (const [c, r, k] of S._f) if (c >= n.c0 && c <= n.c1 && r >= n.r0 && r <= n.r1 && S.cells[k].length > 1) f(s, c, r, k); return; }
    if (n.a) { if (Array.isArray(n.a)) { if (n.f === "ROW" || n.f === "COLUMN" || n.f === "ROWS" || n.f === "COLUMNS") return; n.a.forEach((x) => needs(B, si, x, f)); } else needs(B, si, n.a, f); } if (n.b) needs(B, si, n.b, f);
  }
  function rangeOf(n, X) {
    const s = sheetAt(X.B, X.si, n.sh), S = X.B.sheets[s], U = used(S), c1 = Math.min(n.c1, Math.max(n.c0, n.whole ? U[0] : n.c1)), r1 = Math.min(n.r1, Math.max(n.r0, U[1])), v = [];
    for (let r = n.r0; r <= r1; r++) for (let c = n.c0; c <= c1; c++) v.push(value(X.B, s, c, r));
    return { arr: 1, w: c1 - n.c0 + 1, h: r1 - n.r0 + 1, v, at: { s, c: n.c0, r: n.r0, w: n.c1 - n.c0 + 1, h: n.r1 - n.r0 + 1 } };
  }
  const one = (v, X) => { if (isArr(v)) { if (X && v.at && v.w === 1 && X.r >= v.at.r && X.r < v.at.r + v.h) v = v.v[X.r - v.at.r]; else if (X && v.at && v.h === 1 && X.c >= v.at.c && X.c < v.at.c + v.w) v = v.v[X.c - v.at.c]; else v = v.v[0]; } if (isErr(v)) fail(v.err); return v; };
  const toNum = (x) => { if (isArr(x)) x = x.v[0]; if (typeof x === "number") return x; if (x == null) return 0; if (isErr(x)) fail(x.err); if (typeof x === "boolean") return x ? 1 : 0; const v = read(x).v; if (typeof v !== "number") fail("#VALUE!"); return v; };
  const toStr = (x) => { if (isArr(x)) x = x.v[0]; if (x == null) return ""; if (isErr(x)) fail(x.err); return typeof x === "number" ? general(x) : typeof x === "boolean" ? (x ? "TRUE" : "FALSE") : x; };
  const toBool = (x) => { if (isArr(x)) x = x.v[0]; if (x == null) return false; if (isErr(x)) fail(x.err); if (typeof x === "boolean") return x; if (typeof x === "number") return x !== 0; if (/^true$/i.test(x)) return true; if (/^false$/i.test(x)) return false; fail("#VALUE!"); };
  const rank = (x) => (typeof x === "number" ? 0 : typeof x === "string" ? 1 : 2);
  const order = (a, b) => { if (a == null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0; if (b == null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0; if (rank(a) !== rank(b)) return rank(a) - rank(b); if (typeof a === "string") { const x = a.toLowerCase(), y = b.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; } return a < b ? -1 : a > b ? 1 : 0; };
  const OPS = { "+": (a, b) => toNum(a) + toNum(b), "-": (a, b) => toNum(a) - toNum(b), "*": (a, b) => toNum(a) * toNum(b), "/": (a, b) => { const d = toNum(b), n = toNum(a); if (!d) fail("#DIV/0!"); return n / d; }, "^": (a, b) => { const v = Math.pow(toNum(a), toNum(b)); if (isNaN(v)) fail("#NUM!"); return v; }, "&": (a, b) => toStr(a) + toStr(b), "=": (a, b) => order(a, b) === 0, "<>": (a, b) => order(a, b) !== 0, "<": (a, b) => order(a, b) < 0, ">": (a, b) => order(a, b) > 0, "<=": (a, b) => order(a, b) <= 0, ">=": (a, b) => order(a, b) >= 0 };
  const each = (v, f) => (isArr(v) ? { arr: 1, w: v.w, h: v.h, v: v.v.map((x) => { try { if (isErr(x)) return x; return f(x); } catch (e) { return { err: e.code || "#VALUE!" }; } }) } : f(one(v)));
  function both(f, a, b) {
    if (!isArr(a) && !isArr(b)) return f(one(a), one(b)); const w = Math.max(a && a.arr ? a.w : 1, b && b.arr ? b.w : 1), h = Math.max(a && a.arr ? a.h : 1, b && b.arr ? b.h : 1), v = [];
    const at = (x, c, r) => (isArr(x) ? (x.w === 1 && x.h === 1 ? x.v[0] : (x.w === 1 || c < x.w) && (x.h === 1 || r < x.h) ? x.v[(x.h === 1 ? 0 : r) * x.w + (x.w === 1 ? 0 : c)] : { err: "#N/A" }) : x);
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const x = at(a, c, r), y = at(b, c, r); try { if (isErr(x)) v.push(x); else if (isErr(y)) v.push(y); else v.push(f(x, y)); } catch (e) { v.push({ err: e.code || "#VALUE!" }); } } return { arr: 1, w, h, v };
  }
  function ev(n, X) {
    switch (n.t) {
      case "v": return n.v; case "miss": return undefined; case "err": return fail(n.v); case "arr": return { arr: 1, w: n.w, h: n.h, v: n.v };
      case "ref": { const v = value(X.B, sheetAt(X.B, X.si, n.sh), n.c, n.r); if (isErr(v)) fail(v.err); return v; }
      case "rng": return rangeOf(n, X);
      case "name": { const q = X.B.names && X.B.names[n.v.toLowerCase()]; if (q) return ev(parse(q), X); return fail("#NAME?"); }
      case "neg": return each(ev(n.a, X), (x) => -toNum(x)); case "pct": return each(ev(n.a, X), (x) => toNum(x) / 100);
      case "op": { let a = ev(n.a, X), b = ev(n.b, X); if (!X.arr) { if (isArr(a) && a.at && a.v.length > 1 && !isArr(b) && inter(a, X)) a = one(a, X); if (isArr(b) && b.at && b.v.length > 1 && !isArr(a) && inter(b, X)) b = one(b, X); } return both(OPS[n.o], a, b); }
      case "call": { const L = LAZY[n.f]; if (L) return L(n.a, X); const F = FN[n.f]; if (!F) fail("#NAME?"); const A = n.a.map((x) => ev(x, ARRAYS.has(n.f) ? { ...X, arr: 1 } : X)); return F(A, X); }
    }
    return fail("#ERROR!");
  }
  // one column of cells next to this one: the cell on the same row is meant
  const inter = (a, X) => (a.w === 1 && X.r >= a.at.r && X.r < a.at.r + a.h && X.c !== a.at.c) || (a.h === 1 && X.c >= a.at.c && X.c < a.at.c + a.w && X.r !== a.at.r);

  // ---------- the functions ----------
  const ARRAYS = new Set(["SUMPRODUCT", "SUM", "MAX", "MIN", "AVERAGE", "COUNT", "INDEX", "MATCH", "LARGE", "SMALL", "MEDIAN", "TEXTJOIN", "XLOOKUP"]);
  const nums = (A) => { const out = []; for (const x of A) { if (x === undefined) continue; if (isArr(x)) { for (const v of x.v) { if (typeof v === "number") out.push(v); else if (isErr(v)) fail(v.err); } } else out.push(toNum(x)); } return out; };
  const flat = (A) => A.flatMap((x) => (isArr(x) ? x.v : [x])), num = (x, d) => (x === undefined ? d : toNum(x)), int = (x, d) => Math.trunc(num(x, d)), list = (x) => (isArr(x) ? x.v : [x]);
  const round = (x, n) => { const k = Math.pow(10, n), y = Math.abs(x) * k, z = Math.round(+(y.toPrecision(15))); return (Math.sign(x) * z) / k; };
  const sum = (L) => L.reduce((a, b) => a + b, 0), avg = (L) => (L.length ? sum(L) / L.length : fail("#DIV/0!")), dev = (L) => { const m = avg(L); return sum(L.map((x) => (x - m) * (x - m))); };
  const sorted = (A) => nums(A).sort((a, b) => a - b), gcd = (a, b) => (b ? gcd(b, a % b) : a), fact = (n) => { let v = 1; for (let i = 2; i <= n; i++) v *= i; return v; };
  const pctl = (L, p) => { if (!L.length || p < 0 || p > 1) fail("#NUM!"); const i = (L.length - 1) * p, lo = Math.floor(i); return L[lo] + (L[Math.min(L.length - 1, lo + 1)] - L[lo]) * (i - lo); };
  // what SUMIF and friends look for: 5, "apples", ">=10", "<>done", "a*"
  function crit(c) {
    if (isArr(c)) c = c.v[0]; if (c == null) return (x) => x == null || x === "" || x === 0; if (typeof c !== "string") return (x) => x === c || (typeof c === "number" && typeof x === "string" && read(x).v === c);
    const m = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(c), op = m[1] || "=", raw = m[2], v = raw === "" ? null : read(raw).v;
    if (op === "=" || op === "<>") { let hit; if (raw === "") hit = (x) => x == null || x === ""; else if (typeof v === "string") { const re = /[*?]/.test(raw) ? new RegExp("^" + raw.replace(/~([*?~])|([.+^${}()|[\]\\])|(\*)|(\?)/g, (q, t, sp, st) => (t ? "\\" + t : sp ? "\\" + sp : st ? "[\\s\\S]*" : "[\\s\\S]")) + "$", "i") : null, low = raw.toLowerCase(); hit = (x) => typeof x === "string" && (re ? re.test(x) : x.toLowerCase() === low); } else hit = (x) => x === v || (typeof x === "string" && x !== "" && read(x).v === v); return op === "=" ? hit : (x) => !hit(x); }
    return (x) => { if (x == null || isErr(x) || rank(x) !== rank(v)) return false; const d = order(x, v); return op === "<" ? d < 0 : op === ">" ? d > 0 : op === "<=" ? d <= 0 : d >= 0; };
  }
  const many = (A, from) => { const T = []; for (let i = from; i + 1 < A.length; i += 2) T.push([list(A[i]), crit(A[i + 1])]); if (!T.length) fail("#VALUE!"); const n = T[0][0].length, out = []; for (let k = 0; k < n; k++) if (T.every(([L, f]) => f(L[k] === undefined ? null : L[k]))) out.push(k); return out; };
  const pick = (x, K) => { const L = list(x); return K.map((k) => L[k]).filter((v) => typeof v === "number"); };
  const cellAt = (x, c, r) => { const v = isArr(x) ? (c < x.w && r < x.h ? x.v[r * x.w + c] : x.at && c < x.at.w && r < x.at.h ? null : fail("#REF!")) : c || r ? fail("#REF!") : x; if (isErr(v)) fail(v.err); return v; };
  // looking up: 0 exact (with * and ?), 1 the biggest that isn't more, -1 the smallest that isn't less
  function find(key, L, how, back) {
    if (isArr(key)) key = key.v[0]; if (isErr(key)) fail(key.err); const wild = typeof key === "string" && /[*?]/.test(key), f = wild ? crit(key) : (x) => x != null && rank(x) === rank(key == null ? 0 : key) && order(x, key) === 0; let best = -1;
    if (!how || how === 2 || how === -9) { if (back) { for (let i = L.length - 1; i >= 0; i--) if (f(L[i])) return i; } else for (let i = 0; i < L.length; i++) if (f(L[i])) return i; return -1; }
    for (let i = 0; i < L.length; i++) { const x = L[i]; if (x == null || isErr(x) || rank(x) !== rank(key == null ? 0 : key)) continue; const d = order(x, key); if (d === 0 && how < 0) return i; if (how > 0 ? d <= 0 && (best < 0 || order(x, L[best]) >= 0) : d >= 0 && (best < 0 || order(x, L[best]) < 0)) best = i; } return best;
  }
  const ymd = (n) => { if (n < 0) fail("#NUM!"); const d = dateOf(Math.floor(n)); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; }, now = () => { const d = new Date(); return serial(d.getFullYear(), d.getMonth() + 1, d.getDate()) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400; };
  const dnum = (x) => Math.floor(toNum(x)), addMonths = (n, k, end) => { const [y, m, d] = ymd(n), t = new Date(Date.UTC(y, m - 1 + k + (end ? 1 : 0), end ? 0 : 1)), last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return serial(t.getUTCFullYear(), t.getUTCMonth() + 1, end ? t.getUTCDate() : Math.min(d, last)); }, wday = (n) => (Math.floor(n) + 6) % 7;
  const secs = (x) => { const s = Math.round((((toNum(x) % 1) + 1) % 1) * 86400) % 86400; return s; };
  const pmt = (r, n, pv, fv, t) => { if (!r) return -(pv + fv) / n; const q = Math.pow(1 + r, n); return (-r * (pv * q + fv)) / ((1 + r * t) * (q - 1)); };
  const solve = (f, g) => { let x = g; for (let i = 0; i < 100; i++) { const y = f(x), d = (f(x + 1e-6) - y) / 1e-6; if (!d) break; const nx = x - y / d; if (!isFinite(nx)) break; if (Math.abs(nx - x) < 1e-10) return nx; x = nx <= -1 ? (x - 1) / 2 : nx; } return Math.abs(f(x)) < 1e-6 ? x : fail("#NUM!"); };
  const FN = {
    SUM: (A) => +sum(nums(A)).toPrecision(15), AVERAGE: (A) => avg(nums(A)), MIN: (A) => { const n = nums(A); return n.length ? n.reduce((a, b) => (a < b ? a : b)) : 0; }, MAX: (A) => { const n = nums(A); return n.length ? n.reduce((a, b) => (a > b ? a : b)) : 0; },
    COUNT: (A) => flat(A).filter((x) => typeof x === "number").length, COUNTA: (A) => flat(A).filter((x) => x != null && x !== "").length, COUNTBLANK: (A) => { const x = A[0], n = list(x).filter((v) => v == null || v === "").length; return n + (x && x.at ? x.at.w * x.at.h - x.w * x.h : 0); }, PRODUCT: (A) => nums(A).reduce((a, b) => a * b, 1), SUMSQ: (A) => sum(nums(A).map((x) => x * x)),
    ROUND: (A) => round(toNum(A[0]), int(A[1], 0)), ROUNDUP: (A) => { const x = toNum(A[0]), k = Math.pow(10, int(A[1], 0)); return (Math.sign(x) * Math.ceil(+(Math.abs(x) * k).toPrecision(14))) / k; }, ROUNDDOWN: (A) => { const x = toNum(A[0]), k = Math.pow(10, int(A[1], 0)); return (Math.sign(x) * Math.floor(+(Math.abs(x) * k).toPrecision(14))) / k; }, TRUNC: (A) => FN.ROUNDDOWN(A), INT: (A) => Math.floor(toNum(A[0])),
    MROUND: (A) => { const m = toNum(A[1]); return m ? round(Math.round(toNum(A[0]) / m) * m, 10) : 0; }, CEILING: (A) => { const m = num(A[1], 1); return m ? round(Math.ceil(+(toNum(A[0]) / m).toPrecision(14)) * m, 10) : 0; }, FLOOR: (A) => { const m = num(A[1], 1); return m ? round(Math.floor(+(toNum(A[0]) / m).toPrecision(14)) * m, 10) : fail("#DIV/0!"); },
    EVEN: (A) => { const x = toNum(A[0]); return Math.sign(x) * Math.ceil(Math.abs(x) / 2) * 2; }, ODD: (A) => { const x = toNum(A[0]), a = Math.ceil(Math.abs(x)); return (x < 0 ? -1 : 1) * (a % 2 ? a : a + 1); }, ABS: (A) => each(A[0], (x) => Math.abs(toNum(x))), SIGN: (A) => Math.sign(toNum(A[0])),
    SQRT: (A) => { const x = toNum(A[0]); return x < 0 ? fail("#NUM!") : Math.sqrt(x); }, POWER: (A) => OPS["^"](A[0], A[1]), EXP: (A) => Math.exp(toNum(A[0])), LN: (A) => { const x = toNum(A[0]); return x > 0 ? Math.log(x) : fail("#NUM!"); }, LOG10: (A) => { const x = toNum(A[0]); return x > 0 ? Math.log10(x) : fail("#NUM!"); }, LOG: (A) => { const x = toNum(A[0]), b = num(A[1], 10); return x > 0 && b > 0 ? (b === 10 ? Math.log10(x) : Math.log(x) / Math.log(b)) : fail("#NUM!"); },
    MOD: (A) => { const b = toNum(A[1]), a = toNum(A[0]); if (!b) fail("#DIV/0!"); return +(a - b * Math.floor(a / b)).toPrecision(14); }, QUOTIENT: (A) => { const b = toNum(A[1]); return b ? Math.trunc(toNum(A[0]) / b) : fail("#DIV/0!"); }, GCD: (A) => nums(A).map((x) => Math.trunc(Math.abs(x))).reduce(gcd, 0), LCM: (A) => nums(A).map((x) => Math.trunc(Math.abs(x))).reduce((a, b) => (a && b ? (a * b) / gcd(a, b) : 0)),
    FACT: (A) => { const n = int(A[0]); return n < 0 ? fail("#NUM!") : fact(n); }, COMBIN: (A) => { const n = int(A[0]), k = int(A[1]); if (k < 0 || k > n) fail("#NUM!"); let v = 1; for (let i = 1; i <= k; i++) v = (v * (n - k + i)) / i; return Math.round(v); }, PERMUT: (A) => { const n = int(A[0]), k = int(A[1]); if (k < 0 || k > n) fail("#NUM!"); let v = 1; for (let i = 0; i < k; i++) v *= n - i; return v; },
    PI: () => Math.PI, SIN: (A) => Math.sin(toNum(A[0])), COS: (A) => Math.cos(toNum(A[0])), TAN: (A) => Math.tan(toNum(A[0])), ASIN: (A) => Math.asin(toNum(A[0])), ACOS: (A) => Math.acos(toNum(A[0])), ATAN: (A) => Math.atan(toNum(A[0])), ATAN2: (A) => Math.atan2(toNum(A[1]), toNum(A[0])), SINH: (A) => Math.sinh(toNum(A[0])), COSH: (A) => Math.cosh(toNum(A[0])), TANH: (A) => Math.tanh(toNum(A[0])), DEGREES: (A) => (toNum(A[0]) * 180) / Math.PI, RADIANS: (A) => (toNum(A[0]) * Math.PI) / 180,
    RAND: () => Math.random(), RANDBETWEEN: (A) => { const a = Math.ceil(toNum(A[0])), b = Math.floor(toNum(A[1])); return a > b ? fail("#NUM!") : a + Math.floor(Math.random() * (b - a + 1)); },
    SUMPRODUCT: (A) => { const n = list(A[0]).length; let t = 0; for (const x of A) if (list(x).length !== n) fail("#VALUE!"); for (let i = 0; i < n; i++) { let p = 1; for (const x of A) { const v = list(x)[i]; if (isErr(v)) fail(v.err); p *= typeof v === "number" ? v : typeof v === "boolean" && A.length === 1 ? +v : 0; } t += p; } return +t.toPrecision(15); },
    AND: (A) => flat(A).filter((x) => x != null && (typeof x !== "string" || /^(true|false)$/i.test(x))).every(toBool), OR: (A) => flat(A).filter((x) => x != null && (typeof x !== "string" || /^(true|false)$/i.test(x))).some(toBool), XOR: (A) => flat(A).filter((x) => x != null && typeof x !== "string").filter(toBool).length % 2 === 1, NOT: (A) => !toBool(A[0]), TRUE: () => true, FALSE: () => false, NA: () => fail("#N/A"),
    ISNUMBER: (A) => each(A[0], (x) => typeof x === "number"), ISTEXT: (A) => each(A[0], (x) => typeof x === "string"), ISNONTEXT: (A) => each(A[0], (x) => typeof x !== "string"), ISLOGICAL: (A) => each(A[0], (x) => typeof x === "boolean"), ISEVEN: (A) => Math.trunc(toNum(A[0])) % 2 === 0, ISODD: (A) => Math.abs(Math.trunc(toNum(A[0])) % 2) === 1, N: (A) => { const v = one(A[0]); return typeof v === "number" ? v : v === true ? 1 : 0; }, T: (A) => { const v = one(A[0]); return typeof v === "string" ? v : ""; }, TYPE: (A) => { const v = isArr(A[0]) ? null : A[0]; return isArr(A[0]) ? 64 : typeof v === "string" ? 2 : typeof v === "boolean" ? 4 : 1; },
    CONCAT: (A) => flat(A).map(toStr).join(""), CONCATENATE: (A) => A.map(toStr).join(""), TEXTJOIN: (A) => { const skip = toBool(A[1]); return flat(A.slice(2)).map(toStr).filter((x) => !skip || x !== "").join(toStr(A[0])); }, LEN: (A) => toStr(A[0]).length, UPPER: (A) => toStr(A[0]).toUpperCase(), LOWER: (A) => toStr(A[0]).toLowerCase(), PROPER: (A) => toStr(A[0]).toLowerCase().replace(/(^|[^\p{L}'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
    LEFT: (A) => toStr(A[0]).slice(0, Math.max(0, int(A[1], 1))), RIGHT: (A) => { const n = int(A[1], 1), s = toStr(A[0]); return n > 0 ? s.slice(-n) : ""; }, MID: (A) => { const s = int(A[1]); if (s < 1) fail("#VALUE!"); return toStr(A[0]).substr(s - 1, Math.max(0, int(A[2], 1e6))); }, TRIM: (A) => toStr(A[0]).replace(/ +/g, " ").replace(/^ | $/g, ""), CLEAN: (A) => toStr(A[0]).replace(/[\x00-\x1f]/g, ""),
    SUBSTITUTE: (A) => { const s = toStr(A[0]), o = toStr(A[1]), n = toStr(A[2]); if (!o) return s; if (A[3] === undefined) return s.split(o).join(n); let k = int(A[3]), i = -1; while (k-- > 0) { i = s.indexOf(o, i + 1); if (i < 0) return s; } return s.slice(0, i) + n + s.slice(i + o.length); }, REPLACE: (A) => { const s = toStr(A[0]), at = int(A[1]) - 1; return s.slice(0, at) + toStr(A[3]) + s.slice(at + int(A[2])); },
    FIND: (A) => { const i = toStr(A[1]).indexOf(toStr(A[0]), int(A[2], 1) - 1); return i < 0 ? fail("#VALUE!") : i + 1; }, SEARCH: (A) => { const q = toStr(A[0]).replace(/~([*?~])|([.+^${}()|[\]\\])|(\*)|(\?)/g, (m, t, sp, st) => (t ? "\\" + t : sp ? "\\" + sp : st ? "[\\s\\S]*?" : "[\\s\\S]")), from = int(A[2], 1) - 1, m = new RegExp(q, "i").exec(toStr(A[1]).slice(from)); return m ? m.index + from + 1 : fail("#VALUE!"); },
    REPT: (A) => { const n = int(A[1]); if (n < 0 || n * toStr(A[0]).length > 32767) fail("#VALUE!"); return toStr(A[0]).repeat(n); }, EXACT: (A) => toStr(A[0]) === toStr(A[1]), CHAR: (A) => String.fromCodePoint(int(A[0])), CODE: (A) => { const s = toStr(A[0]); return s ? s.codePointAt(0) : fail("#VALUE!"); }, UNICHAR: (A) => FN.CHAR(A), UNICODE: (A) => FN.CODE(A), VALUE: (A) => toNum(A[0]), NUMBERVALUE: (A) => toNum(A[0]), TEXT: (A) => { const v = one(A[0]); return show(typeof v === "string" && typeof read(v).v === "number" ? read(v).v : v == null ? 0 : v, toStr(A[1])).t; }, FIXED: (A) => show(toNum(A[0]), (A[2] !== undefined && toBool(A[2]) ? "0" : "#,##0") + (int(A[1], 2) > 0 ? "." + "0".repeat(int(A[1], 2)) : "")).t, DOLLAR: (A) => show(toNum(A[0]), "$#,##0" + (int(A[1], 2) > 0 ? "." + "0".repeat(int(A[1], 2)) : "")).t, HYPERLINK: (A) => (A[1] === undefined ? toStr(A[0]) : one(A[1])),
    SUMIF: (A) => { const f = crit(A[1]), L = list(A[0]), K = []; L.forEach((x, i) => { if (f(x)) K.push(i); }); return +sum(A[2] === undefined ? pick(A[0], K) : pick(wide(A[2], A[0]), K)).toPrecision(15); }, COUNTIF: (A) => { const f = crit(A[1]); let n = list(A[0]).filter(f).length; if (A[0] && A[0].at && f(null)) n += A[0].at.w * A[0].at.h - A[0].w * A[0].h; return n; }, AVERAGEIF: (A) => { const f = crit(A[1]), K = []; list(A[0]).forEach((x, i) => { if (f(x)) K.push(i); }); return avg(pick(A[2] === undefined ? A[0] : wide(A[2], A[0]), K)); },
    SUMIFS: (A) => +sum(pick(A[0], many(A, 1))).toPrecision(15), COUNTIFS: (A) => many(A, 0).length, AVERAGEIFS: (A) => avg(pick(A[0], many(A, 1))), MAXIFS: (A) => Math.max(0, ...pick(A[0], many(A, 1))), MINIFS: (A) => { const L = pick(A[0], many(A, 1)); return L.length ? Math.min(...L) : 0; },
    VLOOKUP: (A) => { const T = A[1], k = int(A[2]); if (!isArr(T)) fail("#N/A"); if (k < 1) fail("#VALUE!"); if (k > T.w) fail("#REF!"); const L = []; for (let r = 0; r < T.h; r++) L.push(T.v[r * T.w]); const i = find(A[0], L, A[3] === undefined || toBool(A[3]) ? 1 : 0); return i < 0 ? fail("#N/A") : cellAt(T, k - 1, i); },
    HLOOKUP: (A) => { const T = A[1], k = int(A[2]); if (!isArr(T)) fail("#N/A"); if (k < 1) fail("#VALUE!"); if (k > T.h) fail("#REF!"); const i = find(A[0], T.v.slice(0, T.w), A[3] === undefined || toBool(A[3]) ? 1 : 0); return i < 0 ? fail("#N/A") : cellAt(T, i, k - 1); },
    XLOOKUP: (A) => { const how = int(A[4], 0), i = find(A[0], list(A[1]), how === 2 ? 2 : how ? -how : 0, int(A[5], 1) < 0); if (i < 0) return A[3] === undefined ? fail("#N/A") : one(A[3]); const R = A[2]; return isArr(A[1]) && A[1].h === 1 && A[1].w > 1 ? cellAt(R, i, 0) : cellAt(R, 0, i); }, LOOKUP: (A) => { const i = find(A[0], list(A[1]), 1); return i < 0 ? fail("#N/A") : one(list(A[2] === undefined ? A[1] : A[2])[i]); },
    MATCH: (A) => { const how = int(A[2], 1), i = find(A[0], list(A[1]), how); return i < 0 ? fail("#N/A") : i + 1; }, XMATCH: (A) => { const how = int(A[2], 0), i = find(A[0], list(A[1]), how === 2 ? 2 : how ? -how : 0); return i < 0 ? fail("#N/A") : i + 1; },
    INDEX: (A) => { const T = A[0]; if (!isArr(T)) return T; let r = int(A[1], 0), c = int(A[2], 0); if (A[2] === undefined && T.h === 1 && T.w > 1) { c = r; r = 1; } if (!r && !c) return T; if (!r || (!c && T.w > 1)) { const v = []; if (!r) { for (let i = 0; i < T.h; i++) v.push(cellAt(T, c - 1, i)); return { arr: 1, w: 1, h: T.h, v }; } for (let i = 0; i < T.w; i++) v.push(cellAt(T, i, r - 1)); return { arr: 1, w: T.w, h: 1, v }; } return cellAt(T, (c || 1) - 1, r - 1); },
    TRANSPOSE: (A) => { const T = A[0]; if (!isArr(T)) return T; const v = []; for (let c = 0; c < T.w; c++) for (let r = 0; r < T.h; r++) v.push(T.v[r * T.w + c]); return { arr: 1, w: T.h, h: T.w, v }; }, UNIQUE: (A) => { const s = [], seen = new Set(); list(A[0]).forEach((x) => { const k = typeof x + ":" + (typeof x === "string" ? x.toLowerCase() : x); if (x != null && !seen.has(k)) { seen.add(k); s.push(x); } }); return { arr: 1, w: 1, h: s.length, v: s }; },
    MEDIAN: (A) => { const L = sorted(A); return L.length ? pctl(L, 0.5) : fail("#NUM!"); }, MODE: (A) => { const M = new Map(); let b = null, n = 1; for (const x of nums(A)) { const k = (M.get(x) || 0) + 1; M.set(x, k); if (k > n) { n = k; b = x; } } return b == null ? fail("#N/A") : b; }, STDEV: (A) => { const L = nums(A); return L.length < 2 ? fail("#DIV/0!") : Math.sqrt(dev(L) / (L.length - 1)); }, STDEVP: (A) => { const L = nums(A); return Math.sqrt(dev(L) / L.length); }, VAR: (A) => { const L = nums(A); return L.length < 2 ? fail("#DIV/0!") : dev(L) / (L.length - 1); }, VARP: (A) => { const L = nums(A); return dev(L) / L.length; },
    LARGE: (A) => { const L = sorted([A[0]]), k = int(A[1]); return k < 1 || k > L.length ? fail("#NUM!") : L[L.length - k]; }, SMALL: (A) => { const L = sorted([A[0]]), k = int(A[1]); return k < 1 || k > L.length ? fail("#NUM!") : L[k - 1]; }, RANK: (A) => { const x = toNum(A[0]), L = nums([A[1]]), up = num(A[2], 0) !== 0; return L.includes(x) ? L.filter((y) => (up ? y < x : y > x)).length + 1 : fail("#N/A"); }, PERCENTILE: (A) => pctl(sorted([A[0]]), toNum(A[1])), QUARTILE: (A) => pctl(sorted([A[0]]), int(A[1]) / 4),
    CORREL: (A) => { const [a, b] = pairs(A), ma = avg(a), mb = avg(b), d = Math.sqrt(dev(a) * dev(b)); return d ? sum(a.map((x, i) => (x - ma) * (b[i] - mb))) / d : fail("#DIV/0!"); }, SLOPE: (A) => { const [y, x] = pairs(A), mx = avg(x), my = avg(y), d = dev(x); return d ? sum(x.map((v, i) => (v - mx) * (y[i] - my))) / d : fail("#DIV/0!"); }, INTERCEPT: (A) => { const [y, x] = pairs(A); return avg(y) - FN.SLOPE(A) * avg(x); }, FORECAST: (A) => FN.INTERCEPT([A[1], A[2]]) + FN.SLOPE([A[1], A[2]]) * toNum(A[0]), GEOMEAN: (A) => { const L = nums(A); return L.some((x) => x <= 0) ? fail("#NUM!") : Math.exp(avg(L.map(Math.log))); }, SUBTOTAL: (A) => { const f = ["AVERAGE", "COUNT", "COUNTA", "MAX", "MIN", "PRODUCT", "STDEV", "STDEVP", "SUM", "VAR", "VARP"][(int(A[0]) % 100) - 1]; return f ? FN[f](A.slice(1)) : fail("#VALUE!"); },
    TODAY: () => Math.floor(now()), NOW: () => now(), DATE: (A) => { let y = int(A[0]); if (y < 1900) y += 1900; const d = Date.UTC(y, int(A[1]) - 1, int(A[2])) / DAY + 25569; return d < 0 || isNaN(d) ? fail("#NUM!") : d; }, TIME: (A) => (((int(A[0]) * 3600 + int(A[1]) * 60 + int(A[2])) / 86400) % 1), YEAR: (A) => ymd(toNum(A[0]))[0], MONTH: (A) => ymd(toNum(A[0]))[1], DAY: (A) => ymd(toNum(A[0]))[2], HOUR: (A) => Math.floor(secs(A[0]) / 3600), MINUTE: (A) => Math.floor(secs(A[0]) / 60) % 60, SECOND: (A) => secs(A[0]) % 60,
    WEEKDAY: (A) => { const w = wday(toNum(A[0])), t = int(A[1], 1); return t === 2 ? ((w + 6) % 7) + 1 : t === 3 ? (w + 6) % 7 : w + 1; }, WEEKNUM: (A) => { const n = dnum(A[0]), j = serial(ymd(n)[0], 1, 1), m = int(A[1], 1) === 2 ? 1 : 0; return Math.floor((n - j + ((wday(j) - m + 7) % 7)) / 7) + 1; }, ISOWEEKNUM: (A) => { const n = dnum(A[0]), th = n - ((wday(n) + 6) % 7) + 3, j = serial(ymd(th)[0], 1, 1); return Math.floor((th - j) / 7) + 1; }, EDATE: (A) => addMonths(dnum(A[0]), int(A[1])), EOMONTH: (A) => addMonths(dnum(A[0]), int(A[1]), true), DAYS: (A) => dnum(A[0]) - dnum(A[1]), DATEVALUE: (A) => Math.floor(toNum(A[0])), TIMEVALUE: (A) => toNum(A[0]) % 1,
    DATEDIF: (A) => { const a = dnum(A[0]), b = dnum(A[1]), u = toStr(A[2]).toUpperCase(); if (b < a) fail("#NUM!"); const [y, m, d] = ymd(a), [Y, M, D] = ymd(b), mo = (Y - y) * 12 + M - m - (D < d ? 1 : 0); return u === "D" ? b - a : u === "M" ? mo : u === "Y" ? Math.floor(mo / 12) : u === "YM" ? mo % 12 : u === "MD" ? b - addMonths(a, mo) : u === "YD" ? b - addMonths(a, Math.floor(mo / 12) * 12) : fail("#NUM!"); },
    NETWORKDAYS: (A) => { let a = dnum(A[0]), b = dnum(A[1]), n = 0; const H = new Set(A[2] === undefined ? [] : nums([A[2]]).map(Math.floor)), s = a > b ? -1 : 1; if (s < 0) [a, b] = [b, a]; if (b - a > 200000) fail("#NUM!"); for (let d = a; d <= b; d++) if (wday(d) % 6 && !H.has(d)) n++; return n * s; }, WORKDAY: (A) => { let d = dnum(A[0]), n = int(A[1]); const H = new Set(A[2] === undefined ? [] : nums([A[2]]).map(Math.floor)), s = n < 0 ? -1 : 1; if (Math.abs(n) > 100000) fail("#NUM!"); while (n) { d += s; if (wday(d) % 6 && !H.has(d)) n -= s; } return d; }, YEARFRAC: (A) => Math.abs(dnum(A[1]) - dnum(A[0])) / 365.25,
    PMT: (A) => pmt(toNum(A[0]), toNum(A[1]), toNum(A[2]), num(A[3], 0), num(A[4], 0)), FV: (A) => { const r = toNum(A[0]), n = toNum(A[1]), p = toNum(A[2]), pv = num(A[3], 0), t = num(A[4], 0); if (!r) return -(pv + p * n); const q = Math.pow(1 + r, n); return -(pv * q + (p * (1 + r * t) * (q - 1)) / r); }, PV: (A) => { const r = toNum(A[0]), n = toNum(A[1]), p = toNum(A[2]), fv = num(A[3], 0), t = num(A[4], 0); if (!r) return -(fv + p * n); const q = Math.pow(1 + r, n); return -(fv + (p * (1 + r * t) * (q - 1)) / r) / q; }, NPER: (A) => { const r = toNum(A[0]), p = toNum(A[1]), pv = toNum(A[2]), fv = num(A[3], 0), t = num(A[4], 0); if (!r) return -(pv + fv) / p; const z = (p * (1 + r * t)) / r; return Math.log((z - fv) / (z + pv)) / Math.log(1 + r); },
    RATE: (A) => { const n = toNum(A[0]), p = toNum(A[1]), pv = toNum(A[2]), fv = num(A[3], 0), t = num(A[4], 0); return solve((r) => (Math.abs(r) < 1e-9 ? pv + p * n + fv : pv * Math.pow(1 + r, n) + (p * (1 + r * t) * (Math.pow(1 + r, n) - 1)) / r + fv), num(A[5], 0.05)); }, NPV: (A) => { const r = toNum(A[0]); return sum(nums(A.slice(1)).map((x, i) => x / Math.pow(1 + r, i + 1))); }, IRR: (A) => { const L = nums([A[0]]); if (!L.some((x) => x > 0) || !L.some((x) => x < 0)) fail("#NUM!"); return solve((r) => sum(L.map((x, i) => x / Math.pow(1 + r, i))), num(A[1], 0.1)); }, SLN: (A) => (toNum(A[0]) - toNum(A[1])) / toNum(A[2]), IPMT: (A) => { const r = toNum(A[0]), k = toNum(A[1]), n = toNum(A[2]), pv = toNum(A[3]), fv = num(A[4], 0), p = pmt(r, n, pv, fv, 0); return FN.FV([r, k - 1, p, pv]) * r; }, PPMT: (A) => pmt(toNum(A[0]), toNum(A[2]), toNum(A[3]), num(A[4], 0), 0) - FN.IPMT(A),
    BIN2DEC: (A) => { const s = toStr(A[0]); return /^[01]{1,10}$/.test(s) ? parseInt(s, 2) : fail("#NUM!"); }, DEC2BIN: (A) => int(A[0]).toString(2).padStart(int(A[1], 0), "0"), HEX2DEC: (A) => { const s = toStr(A[0]); return /^[0-9a-f]{1,10}$/i.test(s) ? parseInt(s, 16) : fail("#NUM!"); }, DEC2HEX: (A) => int(A[0]).toString(16).toUpperCase().padStart(int(A[1], 0), "0"), ROMAN: (A) => { let n = int(A[0]), s = ""; if (n < 0 || n > 3999) fail("#VALUE!"); [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]].forEach(([v, t]) => { while (n >= v) { s += t; n -= v; } }); return s; },
  };
  // the sum range of SUMIF takes the size of the tested range
  const wide = (S, T) => S;
  const pairs = (A) => { const a = list(A[0]), b = list(A[1]), x = [], y = []; if (a.length !== b.length) fail("#N/A"); a.forEach((v, i) => { if (typeof v === "number" && typeof b[i] === "number") { x.push(v); y.push(b[i]); } }); return [x, y]; };
  Object.assign(FN, { "STDEV.S": FN.STDEV, "STDEV.P": FN.STDEVP, "VAR.S": FN.VAR, "VAR.P": FN.VARP, "MODE.SNGL": FN.MODE, "RANK.EQ": FN.RANK, "PERCENTILE.INC": FN.PERCENTILE, "QUARTILE.INC": FN.QUARTILE, "CEILING.MATH": FN.CEILING, "FLOOR.MATH": FN.FLOOR, "FORECAST.LINEAR": FN.FORECAST, AVERAGEA: FN.AVERAGE });
  const attempt = (n, X) => { try { const v = ev(n, X); if (isArr(v) && v.v.length === 1 && isErr(v.v[0])) return v.v[0]; return v; } catch (e) { return { err: e.code || "#ERROR!" }; } }, miss = (n) => !n || n.t === "miss";
  const LAZY = {
    IF: (a, X) => { const t = ev(a[0], X); if (isArr(t) && X.arr) { const y = miss(a[1]) ? 0 : ev(a[1], X), z = a.length > 2 ? (miss(a[2]) ? 0 : ev(a[2], X)) : false, at = (q, i) => (isArr(q) ? q.v[i] : q); return { arr: 1, w: t.w, h: t.h, v: t.v.map((b, i) => (toBool(b) ? at(y, i) : at(z, i))) }; } return toBool(one(t, X)) ? (miss(a[1]) ? 0 : ev(a[1], X)) : a.length > 2 ? (miss(a[2]) ? 0 : ev(a[2], X)) : false; },
    IFS: (a, X) => { for (let i = 0; i + 1 < a.length; i += 2) if (toBool(one(ev(a[i], X), X))) return ev(a[i + 1], X); return fail("#N/A"); }, SWITCH: (a, X) => { const v = one(ev(a[0], X), X); let i = 1; for (; i + 1 < a.length; i += 2) if (order(v, one(ev(a[i], X), X)) === 0) return ev(a[i + 1], X); return i < a.length ? ev(a[i], X) : fail("#N/A"); }, CHOOSE: (a, X) => { const k = int(ev(a[0], X)); return k >= 1 && k < a.length ? ev(a[k], X) : fail("#VALUE!"); },
    IFERROR: (a, X) => { const v = attempt(a[0], X); return isErr(v) ? (miss(a[1]) ? 0 : ev(a[1], X)) : v; }, IFNA: (a, X) => { const v = attempt(a[0], X); return isErr(v) ? (v.err === "#N/A" ? ev(a[1], X) : fail(v.err)) : v; }, ISERROR: (a, X) => isErr(attempt(a[0], X)), ISERR: (a, X) => { const v = attempt(a[0], X); return isErr(v) && v.err !== "#N/A"; }, ISNA: (a, X) => { const v = attempt(a[0], X); return isErr(v) && v.err === "#N/A"; }, ISBLANK: (a, X) => { const v = attempt(a[0], X); return isArr(v) ? v.v[0] == null : v == null; }, ISFORMULA: (a, X) => { const n = a[0]; if (n.t !== "ref") return false; const raw = X.B.sheets[sheetAt(X.B, X.si, n.sh)].cells[name(n.c, n.r)]; return typeof raw === "string" && raw[0] === "="; },
    ROW: (a, X) => (miss(a[0]) ? X.r + 1 : a[0].t === "ref" ? a[0].r + 1 : a[0].t === "rng" ? a[0].r0 + 1 : fail("#VALUE!")), COLUMN: (a, X) => (miss(a[0]) ? X.c + 1 : a[0].t === "ref" ? a[0].c + 1 : a[0].t === "rng" ? a[0].c0 + 1 : fail("#VALUE!")), ROWS: (a, X) => { const n = a[0]; if (n.t === "rng") return n.r1 - n.r0 + 1; const v = ev(n, X); return isArr(v) ? v.h : 1; }, COLUMNS: (a, X) => { const n = a[0]; if (n.t === "rng") return n.c1 - n.c0 + 1; const v = ev(n, X); return isArr(v) ? v.w : 1; },
    INDIRECT: (a, X) => { const n = parse(toStr(ev(a[0], X))); return n.t === "ref" || n.t === "rng" ? ev(n, X) : fail("#REF!"); }, ADDRESS: (a, X) => { const r = int(ev(a[0], X)), c = int(ev(a[1], X)), k = a[2] ? int(ev(a[2], X)) : 1; return (k === 1 || k === 3 ? "$" : "") + colName(c - 1) + (k === 1 || k === 2 ? "$" : "") + r; }, OFFSET: (a, X) => { const n = a[0]; if (n.t !== "ref" && n.t !== "rng") fail("#VALUE!"); const c0 = n.t === "ref" ? n.c : n.c0, r0 = n.t === "ref" ? n.r : n.r0, dr = int(ev(a[1], X)), dc = int(ev(a[2], X)), h = miss(a[3]) ? (n.t === "ref" ? 1 : n.r1 - n.r0 + 1) : int(ev(a[3], X)), w = miss(a[4]) ? (n.t === "ref" ? 1 : n.c1 - n.c0 + 1) : int(ev(a[4], X)), c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || w < 1 || h < 1 || c + w > COLS || r + h > ROWS) fail("#REF!"); return w === 1 && h === 1 ? ev({ t: "ref", sh: n.sh, c, r }, X) : rangeOf({ sh: n.sh, c0: c, r0: r, c1: c + w - 1, r1: r + h - 1 }, X); },
  };
  // a date function on its own shows as a date, also without a chosen format
  const DATEFN = { TODAY: 1, DATE: 1, EDATE: 1, EOMONTH: 1, WORKDAY: 1, DATEVALUE: 1, NOW: 2, TIME: 3, TIMEVALUE: 3 }, MONEYFN = { PMT: 1, FV: 1, PV: 1, IPMT: 1, PPMT: 1, NPV: 1, SLN: 1 };
  function natural(B, si, raw, deep) {
    if (typeof raw !== "string") return undefined; if (raw[0] !== "=") return read(raw).nf; if (deep > 6) return undefined;
    const go = (n) => { if (!n) return undefined; if (n.t === "call") { if (DATEFN[n.f]) return DATEFN[n.f] === 2 ? DATE() + " h:mm" : DATEFN[n.f] === 3 ? "h:mm AM/PM" : DATE(); if (MONEYFN[n.f]) return "$#,##0.00"; if (/^(SUM|AVERAGE|MIN|MAX|MEDIAN|ROUND|ABS|IFERROR|SUMIFS?|LARGE|SMALL)$/.test(n.f)) return go(n.a[0]); if (n.f === "IF") return go(n.a[1]); if (/LOOKUP$/.test(n.f) || n.f === "INDEX") return undefined; return undefined; }
      if (n.t === "ref" || n.t === "rng") { let s = si; if (n.sh != null) { s = B.sheets.findIndex((x) => x.name.toLowerCase() === n.sh.toLowerCase()); if (s < 0) return undefined; } const c = n.t === "ref" ? n.c : n.c0, r = n.t === "ref" ? n.r : n.r0, k = name(c, r), S = B.sheets[s], f = S.fmt && S.fmt[k]; return (f && f.nf) || natural(B, s, S.cells[k], (deep || 0) + 1); }
      if (n.t === "op" && (n.o === "+" || n.o === "-")) { const a = go(n.a), b = go(n.b); if (a && isDateCode(a)) return b && isDateCode(b) && n.o === "-" ? undefined : a; return a || b; } if (n.t === "op" && n.o === "*") { const a = go(n.a), b = go(n.b); return a && !isDateCode(a) && !/%/.test(a) ? a : b && !isDateCode(b) && !/%/.test(b) ? b : undefined; } if (n.t === "op" && n.o === "/") { const a = go(n.a), b = go(n.b); return a && !b && !isDateCode(a) ? a : undefined; } if (n.t === "neg") return go(n.a); return undefined; };
    return go(parse(raw.slice(1)));
  }
  const FNAMES = [...new Set([...Object.keys(FN), ...Object.keys(LAZY)])].sort();
  NX.sheet = { COLS, ROWS, colName, colIndex, name, parseRef, serial, dateOf, read, show, general, sections, isDateCode, decimals, tokens, parse, moved, shifted, renamed, reset, value, used, natural, isErr, FNAMES, DATE, order, crit };
  if (typeof module !== "undefined") module.exports = NX.sheet;
})();
