// The apps in the Nebulux Store. Each one runs in its own window and keeps its data with your account.
"use strict";
(function () {
  const A = NX.apps;

  // Markdown to safe HTML (Notepad Preview, File Explorer preview): everything is escaped first, links are https only
  NX.mdHTML = (src) => {
    const inline = (t) => NX.esc(t).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>").replace(/~~([^~]+)~~/g, "<s>$1</s>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, a, u) => `<a href="${u}" data-mdlink="${u}">${a}</a>`);
    const out = []; let list = null, code = null;
    const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const line of String(src).split(String.fromCharCode(10))) {
      if (/^```/.test(line)) { if (code !== null) { out.push(`<pre>${NX.esc(code)}</pre>`); code = null; } else { close(); code = ""; } continue; }
      if (code !== null) { code += (code ? String.fromCharCode(10) : "") + line; continue; }
      let m;
      if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) { close(); const n = m[1].length; out.push(`<h${n}>${inline(m[2])}</h${n}>`); }
      else if ((m = /^\s*[-*+]\s+\[( |x)\]\s+(.*)$/i.exec(line))) { if (list !== "ul") { close(); out.push("<ul class=\"np-task\">"); list = "ul"; } out.push(`<li><i class="np-box ${m[1].trim() ? "on" : ""}"></i>${inline(m[2])}</li>`); }
      else if ((m = /^\s*[-*+]\s+(.*)$/.exec(line))) { if (list !== "ul") { close(); out.push("<ul>"); list = "ul"; } out.push(`<li>${inline(m[1])}</li>`); }
      else if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) { if (list !== "ol") { close(); out.push("<ol>"); list = "ol"; } out.push(`<li>${inline(m[1])}</li>`); }
      else if ((m = /^>\s?(.*)$/.exec(line))) { close(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); }
      else if (/^\s*(---|\*\*\*)\s*$/.test(line)) { close(); out.push("<hr>"); }
      else if (!line.trim()) { close(); }
      else { close(); out.push(`<p>${inline(line)}</p>`); }
    }
    if (code !== null) out.push(`<pre>${NX.esc(code)}</pre>`); close(); return out.join("");
  };

  // ---------- Calculator: a real calculator (no eval), with keyboard keys ----------
  // works out a sum like 2^10 or sin(30) + log(100) (a small parser, no eval); used by Calculator and Quick Search
  NX.calcEval = (src, degrees, vars) => {
    const s = String(src).replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "pi"); let i = 0;
    const fail = () => { throw new Error("That doesn't look right."); };
    const toRad = (x) => (degrees ? x * Math.PI / 180 : x), fromRad = (x) => (degrees ? x * 180 / Math.PI : x);
    const FN = { sin: (x) => Math.sin(toRad(x)), cos: (x) => Math.cos(toRad(x)), tan: (x) => Math.tan(toRad(x)), asin: (x) => fromRad(Math.asin(x)), acos: (x) => fromRad(Math.acos(x)), atan: (x) => fromRad(Math.atan(x)), log: Math.log10, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs };
    const fact = (n) => { if (n < 0 || n !== Math.floor(n) || n > 170) fail(); let r = 1; for (let k = 2; k <= n; k++) r *= k; return r; };
    const peek = () => s[i];
    const num = () => { const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i)); if (!m) fail(); i += m[0].length; return parseFloat(m[0]); };
    const atom = () => {
      if (peek() === "(") { i++; const v = expr(); if (peek() !== ")") fail(); i++; return v; }
      if (peek() === "-") { i++; return -power(); } if (peek() === "+") { i++; return power(); }
      const w = /^[a-z]+/i.exec(s.slice(i));
      if (w) { const name = w[0].toLowerCase(); i += w[0].length; if (name === "pi") return Math.PI; if (name === "e") return Math.E; if (vars && name in vars) return vars[name]; const f = FN[name]; if (!f || peek() !== "(") fail(); i++; const v = expr(); if (peek() !== ")") fail(); i++; return f(v); }
      return num();
    };
    const post = () => { let v = atom(); while (peek() === "!" || peek() === "%") { v = peek() === "!" ? fact(v) : v / 100; i++; } return v; };
    const power = () => { const b = post(); if (peek() === "^") { i++; return Math.pow(b, power()); } return b; };
    const term = () => { let v = power(); for (;;) { const c = peek(); if (c === "*") { i++; v *= power(); } else if (c === "/") { i++; const d = power(); v = d === 0 ? Infinity : v / d; } else if (c === "(" || (c && /[a-z\d.]/i.test(c) && /[\d)!%a-z.]/i.test(s[i - 1] || ""))) { v *= power(); } else return v; } };
    const expr = () => { let v = term(); for (;;) { if (peek() === "+") { i++; v += term(); } else if (peek() === "-") { i++; v -= term(); } else return v; } };
    if (!s) return 0; const v = expr(); if (i < s.length) fail(); return v;
  };
  // ---------- Clock's timers (4.4): several at once, each with a name and any length; they keep going with Clock closed ----------
  NX.timers = (function () {
    // (at: when it was started, in the time that never jumps: NX.tick. That one begins anew with every page, so a timer from an earlier one,
    // before a restart say, is taken over by the computer's clock. by: how far the two are apart.)
    const LIFE = Math.round(performance.timeOrigin), apart = () => Math.round(Date.now() - NX.tick()), going = () => ({ on: true, at: NX.tick(), life: LIFE, by: apart() });
    const L = () => { const T = NX.data("timers", null) || [{ id: "t1", name: "Timer", len: 300000, rest: 300000, on: false, at: 0 }], old = T.filter((t) => t.on && t.life !== LIFE);
      if (old.length) { for (const t of old) Object.assign(t, going(), { at: NX.tick() - (Date.now() - (t.at + (t.by || 0))) }); NX.setData("timers", T); } return T; };
    document.addEventListener("nx:clock", (e) => NX.here(() => { const T = L(); if (T.some((t) => t.on)) { for (const t of T) if (t.on) t.by = (t.by || 0) + (+e.detail || 0); NX.setData("timers", T); } }));
    const save = (T) => { NX.setData("timers", T); document.dispatchEvent(new CustomEvent("nx:timers")); };
    const left = (t) => Math.max(0, t.on ? t.rest - (NX.tick() - t.at) : t.rest);
    const edit = (id, fn) => { const T = L(); const t = T.find((x) => x.id === id); if (t) { fn(t, T); save(T); } };
    const api = {
      list: L, get: (id) => L().find((x) => x.id === id), left,
      add: (name, ms, start) => { const T = L(); if (T.length >= 12) { NX.toast("That's a lot of timers. Delete one first."); return; } T.push({ id: NX.uid(), name: String(name).slice(0, 30), len: ms, rest: ms, on: false, at: 0, ...(start ? going() : {}) }); save(T); },
      toggle: (id) => edit(id, (t) => { if (t.on) { t.rest = left(t); t.on = false; } else { if (t.rest <= 0) t.rest = t.len; Object.assign(t, going()); } }),
      reset: (id) => edit(id, (t) => { t.on = false; t.rest = t.len; }),
      more: (id, ms) => edit(id, (t) => { t.rest += ms; }),
      remove: (id) => { save(L().filter((x) => x.id !== id)); },
    };
    setInterval(() => NX.here(() => { const T = L(), up = []; for (const t of T) if (t.on && left(t) <= 0) { t.on = false; t.rest = t.len; up.push(t); } if (!up.length) return; save(T); for (const t of up) NX.alarms.ring({ kind: "Timer", name: t.name + ": time's up", tab: "tm" }); }), 1000); // (also while the screen is locked)
    return api;
  })();
  A.calculator = { name: "Calculator", icon: "calculator", builtIn: true, category: "Utilities", size: "1 MB", w: 450, h: 660, minW: 300, minH: 470, desc: "Add, subtract, multiply and divide, with percent, square root and your keyboard.",
    open(body, win) {
      body.classList.add("calc");
      const K = [["%", "pct"], ["CE", "ce"], ["C", "c"], ["⌫", "bs"], ["1/x", "inv"], ["x²", "sq"], ["√x", "sqrt"], ["÷", "/"], ["7"], ["8"], ["9"], ["×", "*"], ["4"], ["5"], ["6"], ["−", "-"], ["1"], ["2"], ["3"], ["+", "+"], ["±", "neg"], ["0"], [".", "."], ["=", "="]];
      body.innerHTML = `<div class="seg c-mode"><button data-m="std" class="on">Standard</button><button data-m="sci">Scientific</button><button data-m="conv">Converter</button><button data-m="date">Dates</button><button data-m="prog">Programmer</button><button data-m="graph">Graph</button></div><div class="c-conv" hidden></div><div class="c-prog" hidden></div><div class="c-graph" hidden></div><div class="c-date" hidden></div><div class="c-sci" hidden></div><div class="c-disp"><button class="c-hbtn" aria-label="History" title="History">${NX.icon("time", 16)}</button><small class="c-expr"></small><b class="c-val">0</b></div><div class="c-hist" hidden></div><div class="c-mem" role="group" aria-label="Memory">${[["mc", "MC", "Clear memory"], ["mr", "MR", "Recall memory"], ["m+", "M+", "Add to memory"], ["m-", "M-", "Take away from memory"], ["ms", "MS", "Store in memory"]].map(([k, t, l]) => `<button class="c-mk" data-k="${k}" aria-label="${l}" title="${l}">${t}</button>`).join("")}<span class="c-memv"></span></div><div class="c-keys">${K.map(([l, k]) => `<button class="c-k ${/^[0-9.]$/.test(k || l) ? "num" : ""} ${(k || l) === "=" ? "eq" : ""}" data-k="${k || l}">${l}</button>`).join("")}</div>`;
      let cur = "0", prev = null, op = null, fresh = true, expr = "", mem = NX.data("calc-mem", null);
      const memDraw = () => { NX.setData("calc-mem", mem); const v = body.querySelector(".c-memv"); if (v) v.textContent = mem == null ? "" : "M = " + fmt(mem); body.querySelectorAll("[data-k=mc],[data-k=mr]").forEach((b) => (b.disabled = mem == null)); };
      const val = body.querySelector(".c-val"), ex = body.querySelector(".c-expr");
      const fmt = (n) => { if (!isFinite(n)) return "Can't divide by zero"; const s = Math.abs(n) >= 1e15 || (Math.abs(n) < 1e-9 && n !== 0) ? n.toExponential(8) : String(+n.toPrecision(15)); return s; };
      const calc = (a, b, o) => o === "+" ? a + b : o === "-" ? a - b : o === "*" ? a * b : o === "/" ? (b === 0 ? Infinity : a / b) : b;
      const show = () => { val.textContent = cur; val.style.fontSize = cur.length > 14 ? "24px" : cur.length > 10 ? "32px" : ""; ex.textContent = expr; };
      const press = (k) => {
        if (cur === "Can't divide by zero" && k !== "c" && k !== "ce") { cur = "0"; prev = null; op = null; expr = ""; }
        if (/^[0-9]$/.test(k)) { cur = fresh || cur === "0" ? k : (cur.length < 16 ? cur + k : cur); fresh = false; }
        else if (k === ".") { if (fresh) { cur = "0."; fresh = false; } else if (!cur.includes(".")) cur += "."; }
        else if (["+", "-", "*", "/"].includes(k)) { const n = parseFloat(cur); if (op && !fresh) { prev = calc(prev, n, op); cur = fmt(prev); } else if (prev == null || !op) prev = n; op = k; fresh = true; expr = fmt(prev) + " " + { "+": "+", "-": "−", "*": "×", "/": "÷" }[k]; }
        else if (k === "=") { if (op) { const n = parseFloat(cur), r = calc(prev, n, op); expr = fmt(prev) + " " + { "+": "+", "-": "−", "*": "×", "/": "÷" }[op] + " " + fmt(n) + " ="; cur = fmt(r); prev = null; op = null; fresh = true; if (isFinite(r)) NX.setData("calc-history", [{ e: expr, r: cur }, ...NX.data("calc-history", [])].slice(0, 40)); document.dispatchEvent(new CustomEvent("nx:calc")); } }
        else if (k === "c") { cur = "0"; prev = null; op = null; fresh = true; expr = ""; }
        else if (k === "ce") { cur = "0"; fresh = true; }
        else if (k === "bs") { if (!fresh) { cur = cur.length > 1 ? cur.slice(0, -1) : "0"; if (cur === "-") cur = "0"; } }
        else if (k === "neg") { if (cur !== "0") cur = cur.startsWith("-") ? cur.slice(1) : "-" + cur; }
        else if (k === "pct") { const n = parseFloat(cur); cur = fmt(prev != null && op ? (prev * n) / 100 : n / 100); fresh = true; }
        else if (k === "sq") { const n = parseFloat(cur); cur = fmt(n * n); fresh = true; }
        else if (k === "sqrt") { const n = parseFloat(cur); cur = n < 0 ? "Invalid input" : fmt(Math.sqrt(n)); fresh = true; if (n < 0) setTimeout(() => { cur = "0"; show(); }, 1200); }
        else if (k === "inv") { const n = parseFloat(cur); cur = n === 0 ? "Can't divide by zero" : fmt(1 / n); fresh = true; }
        // memory, like Windows Calculator: MS stores, MR recalls, M+ and M- add and take away, MC clears
        else if (/^m[scr+-]$/.test(k)) { const n = parseFloat(cur) || 0; if (k === "ms") mem = n; if (k === "m+") mem = (mem || 0) + n; if (k === "m-") mem = (mem || 0) - n; if (k === "mc") mem = null; if (k === "mr" && mem != null) { cur = fmt(mem); fresh = true; } if (k !== "mr") fresh = true; memDraw(); }
        show();
      };
      body.querySelector(".c-keys").onclick = (e) => { const b = e.target.closest("button"); if (b) press(b.dataset.k); };
      body.querySelector(".c-mem").onclick = (e) => { const b = e.target.closest("button"); if (b) press(b.dataset.k); }; setTimeout(memDraw, 0);
      // History: the last 40 answers; click one to use it again
      const hist = body.querySelector(".c-hist");
      const histDraw = () => { const H = NX.data("calc-history", []);
        hist.innerHTML = (H.length ? H.map((h, i) => `<button class="c-hi" data-h="${i}"><small>${NX.esc(h.e)}</small><b>${NX.esc(h.r)}</b></button>`).join("") + `<button class="btn sm c-hclear">Clear history</button>` : `<p class="c-hnone">There's no history yet.</p>`);
        hist.querySelectorAll("[data-h]").forEach((b) => (b.onclick = () => { const h = NX.data("calc-history", [])[+b.dataset.h], si = body.querySelector(".c-sci:not([hidden]) .sc-in"); if (h && si) { si.value += h.r; si.dispatchEvent(new Event("input")); si.focus(); } else if (h) { cur = h.r; fresh = true; expr = h.e; show(); } hist.hidden = true; }));
        const cl = hist.querySelector(".c-hclear"); if (cl) cl.onclick = () => { NX.setData("calc-history", []); histDraw(); }; };
      // a wide window keeps the history in view, at the side
      const wideLook = () => { const was = body.classList.contains("c-wide"), now = body.clientWidth >= 620; if (was !== now) { body.classList.toggle("c-wide", now); if (now) histDraw(); hist.hidden = true; } };
      new ResizeObserver(wideLook).observe(body); const onCalc = () => { if (body.isConnected && body.classList.contains("c-wide")) histDraw(); }; document.addEventListener("nx:calc", onCalc);
      body.querySelector(".c-hbtn").onclick = () => { hist.hidden = !hist.hidden; if (!hist.hidden) histDraw(); };
      const key = (e) => {
        if (!win.el.classList.contains("active") || NX.nxKey(e) || /input|textarea/i.test((document.activeElement || {}).tagName)) return;
        if ((NX.ctrl(e)) && /^c$/i.test(e.key)) { e.preventDefault(); navigator.clipboard && navigator.clipboard.writeText(cur).catch(() => {}); if (NX.clip) NX.clip.add(cur); NX.toast("Copied " + cur + "."); return; }
        // Ctrl + V: a number you copied goes in (commas and spaces are ignored), like Windows' Calculator
        if ((NX.ctrl(e)) && /^v$/i.test(e.key)) {
          e.preventDefault();
          const use = (t) => { const v = String(t || "").trim().replace(/[,\s]/g, ""); if (!/^-?(\d+\.?\d*|\.\d+)$/.test(v)) { NX.toast("Copy a number first, then paste it here."); return; } press("c"); for (const ch of v.replace(/^-/, "")) press(ch); if (v.startsWith("-")) press("neg"); };
          const last = () => { const L = NX.clip && NX.clip.list ? NX.clip.list() : []; return L.length ? L[0].t : ""; };
          if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then((t) => use(t || last())).catch(() => use(last())); else use(last());
          return;
        }
        const m = { Enter: "=", "=": "=", Backspace: "bs", Escape: "c", Delete: "ce", "%": "pct" }[e.key] || (/^[0-9.+\-*/]$/.test(e.key) ? e.key : null);
        if (m) { e.preventDefault(); press(m); }
      };
      addEventListener("keydown", key); win.onclose = () => { removeEventListener("keydown", key); document.removeEventListener("nx:calc", onCalc); };
      // the unit converter: length, weight, temperature, volume, speed and time
      const U = {
        Length: { Millimeters: .001, Centimeters: .01, Meters: 1, Kilometers: 1000, Inches: .0254, Feet: .3048, Yards: .9144, Miles: 1609.344 },
        Weight: { Grams: .001, Kilograms: 1, Ounces: .028349523125, Pounds: .45359237, Stones: 6.35029318, "Metric tons": 1000 },
        Temperature: { Celsius: 0, Fahrenheit: 0, Kelvin: 0 },
        Volume: { Milliliters: .001, Liters: 1, Teaspoons: .00492892159375, Tablespoons: .01478676478125, "Fluid ounces": .0295735295625, Cups: .2365882365, Pints: .473176473, Quarts: .946352946, Gallons: 3.785411784, "Cubic meters": 1000, "Cubic feet": 28.316846592 },
        Speed: { "Meters per second": 1, "Kilometers per hour": 1 / 3.6, "Miles per hour": .44704, Knots: .514444 },
        Time: { Milliseconds: .001, Seconds: 1, Minutes: 60, Hours: 3600, Days: 86400, Weeks: 604800, "Years (365 days)": 31536000 },
        Area: { "Square centimeters": 1e-4, "Square meters": 1, "Square kilometers": 1e6, Hectares: 1e4, "Square inches": 6.4516e-4, "Square feet": .09290304, "Square yards": .83612736, Acres: 4046.8564224, "Square miles": 2589988.110336 },
        Data: { Bits: .125, Bytes: 1, Kilobytes: 1e3, Megabytes: 1e6, Gigabytes: 1e9, Terabytes: 1e12, "Kibibytes (1,024)": 1024, "Mebibytes (1,024)": 1048576, "Gibibytes (1,024)": 1073741824 },
        Energy: { Joules: 1, Kilojoules: 1000, Calories: 4.184, "Food calories": 4184, "Watt-hours": 3600, "Kilowatt-hours": 3.6e6 },
        Power: { Watts: 1, Kilowatts: 1000, Horsepower: 745.6998715822702 },
        Pressure: { Pascals: 1, Kilopascals: 1000, Bars: 1e5, "Pounds per square inch": 6894.757293168, Atmospheres: 101325, "Inches of mercury": 3386.389 },
        Angle: { Degrees: Math.PI / 180, Radians: 1, "Full turns": Math.PI * 2 },
        Currency: {},
      };
      // 5.0.6: Currency, with each workday's rates from the European Central Bank (through Frankfurter: free, no account). The last
      // rates are kept on this computer, so it still works without internet, and it says how old they are.
      const fxFill = () => { const R = NX.get("fx-rates", null); U.Currency = {}; if (!R || !R.rates) return null; const N = R.names || {}; [["EUR", 1], ...Object.entries(R.rates)].forEach(([c, r]) => { if (r > 0) U.Currency[(N[c] || c) + " (" + c + ")"] = 1 / r; }); return R; };
      let fxBusy = null;
      const fxGet = (force) => { const R = NX.get("fx-rates", null); if (!force && R && R.rates && NX.fresh(R.at, 6 * 3600000)) return Promise.resolve(R); if (NX.netOK && !NX.netOK()) return Promise.resolve(R); if (fxBusy) return fxBusy;
        fxBusy = (async () => { try { const base = "https://api.frankfurter.dev/v1/", [l, n] = await Promise.all([fetch(base + "latest").then((r) => r.json()), fetch(base + "currencies").then((r) => r.json()).catch(() => (R && R.names) || {})]);
          if (!l || !l.rates || !Object.keys(l.rates).length) throw new Error("no rates"); const v = { at: Date.now(), date: l.date, rates: l.rates, names: n || {} }; NX.set("fx-rates", v); return v; } catch (e) { return R; } finally { fxBusy = null; } })(); return fxBusy; };
      NX.calcFx = { fill: fxFill, get: fxGet };
      fxFill();
      const toC = { Celsius: (v) => v, Fahrenheit: (v) => (v - 32) * 5 / 9, Kelvin: (v) => v - 273.15 }, fromC = { Celsius: (v) => v, Fahrenheit: (v) => v * 9 / 5 + 32, Kelvin: (v) => v + 273.15 };
      const PAIR = { Area: ["Square meters", "Square feet"], Data: ["Gigabytes", "Megabytes"], Energy: ["Food calories", "Kilojoules"], Power: ["Kilowatts", "Horsepower"], Pressure: ["Pounds per square inch", "Bars"], Angle: ["Degrees", "Radians"], Volume: ["Cups", "Milliliters"], Speed: ["Miles per hour", "Kilometers per hour"], Time: ["Hours", "Minutes"] };
      const conv = body.querySelector(".c-conv"); let cat = NX.data("calc-cat", "Length"); if (!U[cat]) cat = "Length";
      const opts = (sel) => Object.keys(U[cat]).map((u) => `<option ${u === sel ? "selected" : ""}>${u}</option>`).join("");
      const convDraw = () => {
        if (cat === "Currency" && !Object.keys(fxFill() ? U.Currency : {}).length) { conv.innerHTML = `<select class="cv-cat" aria-label="What to convert">${Object.keys(U).map((c) => `<option ${c === cat ? "selected" : ""}>${c}</option>`).join("")}</select><p class="cv-note cv-wait">${NX.netOK && !NX.netOK() ? "Connect to the internet to get today's money rates." : "Getting today's money rates..."}</p>`;
          conv.querySelector(".cv-cat").onchange = (e) => { cat = e.target.value; NX.setData("calc-cat", cat); convDraw(); }; fxGet(true).then((R) => { if (cat !== "Currency" || !body.isConnected) return; if (R && R.rates) convDraw(); else if (!(NX.netOK && !NX.netOK())) conv.querySelector(".cv-wait").textContent = "The money rates didn't come. Check the internet and try again."; }); return; }
        if (cat === "Currency") fxGet().then((R) => { if (R && conv.dataset.fx && R.date !== conv.dataset.fx && cat === "Currency" && !conv.contains(document.activeElement)) convDraw(); });
        const us = Object.keys(U[cat]), byCode = (c) => us.find((u) => u.endsWith("(" + c + ")")), pr = cat === "Currency" ? [byCode("USD") || us[0], byCode("EUR") || us[1]] : PAIR[cat], a = pr ? pr[0] : us[cat === "Temperature" ? 0 : cat === "Length" ? 2 : cat === "Weight" ? 1 : 0], b = pr ? pr[1] : us[cat === "Temperature" ? 1 : cat === "Length" ? 5 : cat === "Weight" ? 3 : us.length - 1];
        conv.innerHTML = `<select class="cv-cat" aria-label="What to convert">${Object.keys(U).map((c) => `<option ${c === cat ? "selected" : ""}>${c}</option>`).join("")}</select>
          <label class="cv-box"><input class="cv-a" type="number" inputmode="decimal" value="1" aria-label="Amount"><select class="cv-ua" aria-label="From">${opts(a)}</select></label>
          <button class="cv-swap" type="button" aria-label="Swap" title="Swap"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4"/></svg></button>
          <label class="cv-box out"><output class="cv-b"></output><select class="cv-ub" aria-label="To">${opts(b)}</select></label><p class="cv-note"></p>${cat === "Currency" ? ((R) => `<p class="cv-src">Rates from ${NX.esc(new Date(R.date + "T12:00").toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }))}, from the European Central Bank. They change each workday.</p>`)(NX.get("fx-rates", {})) : ""}<div class="cv-all" aria-label="In every unit"></div>`;
        if (cat === "Currency") conv.dataset.fx = (NX.get("fx-rates", {}) || {}).date || ""; else delete conv.dataset.fx;
        const q = (s) => conv.querySelector(s), go = () => {
          const v = parseFloat(q(".cv-a").value), ua = q(".cv-ua").value, ub = q(".cv-ub").value;
          if (!isFinite(v)) { q(".cv-b").textContent = ""; q(".cv-note").textContent = ""; q(".cv-all").innerHTML = ""; return; }
          const to = (u) => { const r = cat === "Temperature" ? fromC[u](toC[ua](v)) : (v * U[cat][ua]) / U[cat][u]; if (cat === "Currency") return Math.abs(r) >= 1 || r === 0 ? r.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(+r.toPrecision(3)); return Math.abs(r) >= 1e12 || (Math.abs(r) < 1e-6 && r !== 0) ? r.toExponential(6) : String(+r.toPrecision(10)); }, s = to(ub);
          q(".cv-all").innerHTML = Object.keys(U[cat]).filter((u) => u !== ua && u !== ub).map((u) => `<button type="button" data-u="${NX.esc(u)}"><b>${to(u)}</b><small>${NX.esc(u)}</small></button>`).join("");
          q(".cv-b").textContent = s; q(".cv-note").textContent = cat === "Currency" ? v + " " + ua.replace(/ \(.*/, "") + " = " + s + " " + ub.replace(/ \(.*/, "") : v + " " + ua.toLowerCase() + " = " + s + " " + ub.toLowerCase();
        };
        q(".cv-cat").onchange = (e) => { cat = e.target.value; NX.setData("calc-cat", cat); convDraw(); };
        q(".cv-all").onclick = (e) => { const b = e.target.closest("[data-u]"); if (b) { q(".cv-ub").value = b.dataset.u; go(); } };
        q(".cv-a").oninput = go; q(".cv-ua").onchange = go; q(".cv-ub").onchange = go;
        q(".cv-swap").onclick = () => { const x = q(".cv-ua").value; q(".cv-ua").value = q(".cv-ub").value; q(".cv-ub").value = x; go(); };
        go();
      };
      // Scientific: type or tap a whole expression, like 2^10 or sin(30) + log(100); worked out by a small parser (no eval)
      const sci = body.querySelector(".c-sci"); let deg = true;
      const SK = [["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["(", "("], [")", ")"], ["log", "log("], ["ln", "ln("], ["√", "sqrt("], ["x^y", "^"], ["x!", "!"], ["π", "π"], ["7"], ["8"], ["9"], ["÷", "÷"], ["e", "e"], ["4"], ["5"], ["6"], ["×", "×"], ["Deg", "DEG"], ["1"], ["2"], ["3"], ["−", "−"], ["C", "C"], ["⌫", "BS"], ["0"], ["."], ["+"], ["=", "="]];
      const sciDraw = () => {
        sci.innerHTML = `<div class="sc-disp"><input class="sc-in" aria-label="Expression" spellcheck="false" autocomplete="off"><b class="sc-out">0</b></div><div class="sc-keys">${SK.map(([l, k]) => `<button class="c-k ${/^[0-9.]$/.test(k || l) ? "num" : ""} ${(k || l) === "=" ? "eq" : ""}" data-sk="${NX.esc(k || l)}">${l}</button>`).join("")}</div>`;
        const inp = sci.querySelector(".sc-in"), out = sci.querySelector(".sc-out");
        const live = () => { try { const v = NX.calcEval(inp.value, deg); out.textContent = inp.value ? fmt(v) : "0"; out.classList.remove("bad"); } catch (e) { out.classList.add("bad"); } };
        const done = () => { try { const v = NX.calcEval(inp.value, deg), r = fmt(v); if (inp.value && isFinite(v)) { NX.setData("calc-history", [{ e: inp.value + " =", r }, ...NX.data("calc-history", [])].slice(0, 40)); document.dispatchEvent(new CustomEvent("nx:calc")); } inp.value = isFinite(v) ? r : ""; out.textContent = r; } catch (e) { out.textContent = e.message; out.classList.add("bad"); } };
        sci.querySelector(".sc-keys").onclick = (e) => { const b = e.target.closest("[data-sk]"); if (!b) return; const k = b.dataset.sk;
          if (k === "=") done(); else if (k === "C") { inp.value = ""; live(); } else if (k === "BS") { inp.value = inp.value.slice(0, -1); live(); } else if (k === "DEG") { deg = !deg; b.textContent = deg ? "Deg" : "Rad"; live(); } else { inp.value += k; live(); } inp.focus(); };
        inp.oninput = live; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); done(); } };
        live();
      };
      // Dates: the days between two dates, or a date plus or minus some days (like Windows Calculator)
      const dateEl = body.querySelector(".c-date"), iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      const dateDraw = () => {
        const t = iso(new Date());
        dateEl.innerHTML = `<div class="cd-sec"><b>Days between two dates</b><label>From <input type="date" class="cd-a" value="${t}"></label><label>To <input type="date" class="cd-b" value="${t}"></label><p class="cd-out cd-diff"></p></div>
          <div class="cd-sec"><b>Add or take away days</b><label>From <input type="date" class="cd-c" value="${t}"></label><div class="cd-row"><select class="s-sel cd-op"><option value="1">Add</option><option value="-1">Take away</option></select><input type="number" class="cd-n" min="0" max="100000" value="30" aria-label="Days"><span>days</span></div><p class="cd-out cd-sum"></p></div>`;
        const $d = (q) => dateEl.querySelector(q);
        const run = () => {
          const a = new Date($d(".cd-a").value + "T12:00"), b = new Date($d(".cd-b").value + "T12:00");
          if (!isNaN(a) && !isNaN(b)) { const days = Math.round(Math.abs(b - a) / 86400000), w = Math.floor(days / 7), rest = days % 7;
            $d(".cd-diff").innerHTML = days ? `<strong>${days.toLocaleString()} day${days === 1 ? "" : "s"}</strong><small>${w ? w + " week" + (w === 1 ? "" : "s") + (rest ? ", " + rest + " day" + (rest === 1 ? "" : "s") : "") : ""}</small>` : "<strong>Same day</strong>"; }
          const c = new Date($d(".cd-c").value + "T12:00"), n = Math.max(0, Math.min(100000, +$d(".cd-n").value || 0)) * +$d(".cd-op").value;
          if (!isNaN(c)) { c.setDate(c.getDate() + n); $d(".cd-sum").innerHTML = `<strong>${c.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</strong>`; }
        };
        dateEl.querySelectorAll("input,select").forEach((x) => (x.oninput = x.onchange = run)); run();
      };
      // Programmer: one number in hexadecimal, decimal, octal and binary; type in any of them (whole numbers up to 64 bits)
      const prog = body.querySelector(".c-prog"), BASES = [["HEX", 16, /^[0-9a-f]*$/i], ["DEC", 10, /^[0-9]*$/], ["OCT", 8, /^[0-7]*$/], ["BIN", 2, /^[01]*$/]], MAX = (1n << 64n) - 1n;
      let pv = 0n;
      const parseBig = (s, base) => { let v = 0n; for (const ch of s.toLowerCase()) v = v * BigInt(base) + BigInt(parseInt(ch, base)); return v; };
      const progDraw = () => {
        prog.innerHTML = BASES.map(([n, base]) => `<label class="pg-row"><b>${n}</b><input class="pg-in" data-base="${base}" spellcheck="false" autocomplete="off" aria-label="${n}"></label>`).join("") + `<p class="pg-bits"></p><div class="pg-keys">${[["shl", "Shift left"], ["shr", "Shift right"], ["not", "Flip bits"], ["clr", "Clear"]].map(([k, t]) => `<button class="btn sm" data-pk="${k}">${t}</button>`).join("")}</div>`;
        const fill = (skip) => { prog.querySelectorAll(".pg-in").forEach((i) => { if (i !== skip) { const s = pv.toString(+i.dataset.base); i.value = +i.dataset.base === 16 ? s.toUpperCase() : s; } i.classList.remove("bad"); }); const bits = pv.toString(2).length; prog.querySelector(".pg-bits").textContent = pv ? bits + (bits === 1 ? " bit" : " bits") + ", " + pv.toString(2).split("").filter((x) => x === "1").length + " set to 1" : "Type a number in any row."; };
        prog.querySelectorAll(".pg-in").forEach((i) => (i.oninput = () => { const base = +i.dataset.base, s = i.value.trim().replace(/[\s_]/g, ""), re = BASES.find((x) => x[1] === base)[2]; if (!re.test(s)) { i.classList.add("bad"); return; } const v = s ? parseBig(s, base) : 0n; if (v > MAX) { i.classList.add("bad"); return; } pv = v; fill(i); }));
        prog.querySelector(".pg-keys").onclick = (e) => { const b = e.target.closest("[data-pk]"); if (!b) return; const k = b.dataset.pk; pv = k === "shl" ? (pv << 1n) & MAX : k === "shr" ? pv >> 1n : k === "not" ? ~pv & MAX : 0n; fill(null); };
        fill(null);
      };
      // Graph (4.4, like Windows Calculator): up to three functions of x, with a grid, axes, zoom and dragging
      const graph = body.querySelector(".c-graph"), GC = ["#7c5cff", "#22d3ee", "#f472b6"];
      let gv = { cx: 0, cy: 0, sc: 30 }, gDrag = null;
      const gFns = () => { const L = NX.data("calc-graph", null); return Array.isArray(L) ? L : ["sin(x)", "x^2/4", ""]; };
      const gEval = (src) => { const t = String(src || "").replace(/^\s*y\s*=\s*/i, "").replace(/(\d)\s*(x|\()/gi, "$1*$2").replace(/\)\s*(x|\d|\()/gi, ")*$1"); if (!t.trim()) return null; try { NX.calcEval(t, false, { x: 1 }); } catch (e) { return false; } return (x) => { try { return NX.calcEval(t, false, { x }); } catch (e) { return NaN; } }; };
      const gPlot = () => {
        const cv = graph.querySelector("canvas"); if (!cv) return; const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(10, r.width * dpr); cv.height = Math.max(10, r.height * dpr);
        const g = cv.getContext("2d"), W = cv.width, H = cv.height, sc = gv.sc * dpr, X = (x) => W / 2 + (x - gv.cx) * sc, Y = (y) => H / 2 - (y - gv.cy) * sc, cs = getComputedStyle(body);
        g.clearRect(0, 0, W, H); const step = [1, 2, 5, 10, 20, 50, 100].find((s2) => s2 * sc >= 40 * dpr) || 100;
        g.lineWidth = 1; g.strokeStyle = "rgba(128,128,160,.18)"; g.fillStyle = cs.getPropertyValue("--sub") || "#aaa"; g.font = 11 * dpr + "px sans-serif";
        const x0 = gv.cx - W / 2 / sc, x1 = gv.cx + W / 2 / sc, y0 = gv.cy - H / 2 / sc, y1 = gv.cy + H / 2 / sc;
        for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), H); g.stroke(); if (x) g.fillText(String(+x.toFixed(6)), X(x) + 3, Math.min(H - 4, Math.max(12 * dpr, Y(0) + 13 * dpr))); }
        for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) { g.beginPath(); g.moveTo(0, Y(y)); g.lineTo(W, Y(y)); g.stroke(); if (y) g.fillText(String(+y.toFixed(6)), Math.min(W - 30 * dpr, Math.max(3, X(0) + 4)), Y(y) - 3); }
        g.strokeStyle = "rgba(160,160,200,.7)"; g.lineWidth = 1.5 * dpr; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.moveTo(X(0), 0); g.lineTo(X(0), H); g.stroke();
        gFns().forEach((src, k) => { const f = gEval(src); if (!f) return; g.strokeStyle = GC[k]; g.lineWidth = 2.4 * dpr; g.beginPath(); let pen = false, py = 0;
          for (let px = 0; px <= W; px += 1.5) { const y = f(gv.cx + (px - W / 2) / sc), sy = Y(y); if (!isFinite(y) || Math.abs(sy - py) > H * 2) { pen = false; py = sy; continue; } if (pen) g.lineTo(px, sy); else g.moveTo(px, sy); pen = true; py = sy; } g.stroke(); });
      };
      const graphDraw = () => {
        const F = gFns(); graph.innerHTML = `<div class="gr-fns">${[0, 1, 2].map((k) => `<label class="gr-fn" style="--c:${GC[k]}"><i></i><span>y =</span><input data-gf="${k}" value="${NX.esc(F[k] || "")}" placeholder="${k ? "Add a function" : "sin(x)"}" spellcheck="false" autocomplete="off" aria-label="Function ${k + 1}"></label>`).join("")}</div><div class="gr-plot"><canvas aria-label="The graph"></canvas><div class="gr-zoom"><button class="btn sm" data-gz="in" aria-label="Zoom in">+</button><button class="btn sm" data-gz="out" aria-label="Zoom out">-</button><button class="btn sm" data-gz="home">Center</button></div></div>`;
        graph.querySelectorAll("[data-gf]").forEach((inp) => (inp.oninput = () => { const L = gFns().slice(); L[+inp.dataset.gf] = inp.value.slice(0, 80); NX.setData("calc-graph", L); inp.classList.toggle("bad", gEval(inp.value) === false); gPlot(); }));
        graph.querySelectorAll("[data-gz]").forEach((b) => (b.onclick = () => { const z = b.dataset.gz; if (z === "home") gv = { cx: 0, cy: 0, sc: 30 }; else gv.sc = Math.max(2, Math.min(400, gv.sc * (z === "in" ? 1.5 : 1 / 1.5))); gPlot(); }));
        const cv = graph.querySelector("canvas");
        cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); gDrag = { x: e.clientX, y: e.clientY, cx: gv.cx, cy: gv.cy }; };
        cv.onpointermove = (e) => { if (!gDrag) return; gv.cx = gDrag.cx - (e.clientX - gDrag.x) / gv.sc; gv.cy = gDrag.cy + (e.clientY - gDrag.y) / gv.sc; gPlot(); };
        cv.onpointerup = cv.onpointercancel = () => { gDrag = null; };
        cv.onwheel = (e) => { if (e.ctrlKey) return; e.preventDefault(); gv.sc = Math.max(2, Math.min(400, gv.sc * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); gPlot(); };
        requestAnimationFrame(gPlot);
      };
      win.graph = { draw: () => gPlot(), view: () => gv, eval: gEval };
      { const ro = window.ResizeObserver ? new ResizeObserver(() => { if (!graph.hidden) gPlot(); }) : null; if (ro) ro.observe(graph); }
      body.querySelector(".c-mode").onclick = (e) => { const b = e.target.closest("[data-m]"); if (!b) return; const m = b.dataset.m; body.dataset.mode = m; const c = m === "conv", sc = m === "sci", dt = m === "date", pg = m === "prog", gr = m === "graph";
        body.querySelectorAll(".c-mode button").forEach((x) => x.classList.toggle("on", x === b)); conv.hidden = !c; sci.hidden = !sc; dateEl.hidden = !dt; prog.hidden = !pg; graph.hidden = !gr; body.querySelector(".c-disp").hidden = c || sc || dt || pg || gr; body.querySelector(".c-keys").hidden = c || sc || dt || pg || gr; body.querySelector(".c-mem").hidden = c || sc || dt || pg || gr; hist.hidden = true;
        if (gr && !graph.innerHTML) graphDraw(); if (gr) requestAnimationFrame(gPlot);
        if (pg && !prog.innerHTML) progDraw(); if (pg) prog.querySelector(".pg-in[data-base='10']").focus();
        if (dt && !dateEl.innerHTML) dateDraw();
        if (c && !conv.innerHTML) convDraw(); if (sc && !sci.innerHTML) sciDraw(); if (sc) sci.querySelector(".sc-in").focus(); };
    } };

  // ---------- Clock: time, stopwatch and timer ----------
  // Focus sessions: Do not disturb for a set time, and a heads-up when it's done (keeps going with Clock closed)
  const FS = { end: 0, len: 0, prevDnd: false, t: 0, who: null };
  const dndOf = (id, on) => { if (NX.me && NX.me.id === id) return NX.setPref("dnd", on); const k = "prefs:" + id, p = NX.get(k, {}); p.dnd = on; NX.set(k, p); }; // (for whose session it is, also while the screen is locked)
  NX.focusSession = {
    on: () => FS.end > NX.tick(),
    left: () => Math.max(0, FS.end - NX.tick()),
    len: () => FS.len,
    today: () => { const d = new Date().toDateString(); return NX.data("focus-log", []).filter((x) => new Date(x.at).toDateString() === d).length; },
    start(min) {
      if (!NX.me) return NX.here(() => NX.focusSession.start(min)); FS.who = NX.me.id; FS.len = min * 60000; FS.end = NX.tick() + FS.len; FS.prevDnd = !!NX.prefs().dnd; NX.setPref("dnd", true);
      clearInterval(FS.t); FS.t = setInterval(() => { if (FS.end && NX.tick() >= FS.end) NX.focusSession.finish(true); }, 1000);
      NX.toast("Focus session started: " + min + " minutes. Do not disturb is on.");
    },
    finish(done) {
      clearInterval(FS.t); const was = FS.end; FS.end = 0; if (!was) return;
      if (FS.who && NX.users().some((u) => u.id === FS.who)) { dndOf(FS.who, FS.prevDnd); if (done) NX.keepFor(FS.who, "focus-log", [...NX.dataOf(FS.who, "focus-log", []).slice(-199), { at: Date.now(), min: Math.round(FS.len / 60000) }]); } FS.who = null;
      NX.toast(done ? "Focus session done. Nice work. Take a short break." : "Focus session stopped."); if (done && NX.beep) NX.beep();
      document.dispatchEvent(new CustomEvent("nx:focus", { detail: !!done }));
    },
  };
  document.addEventListener("nx:signin", (e) => { if (FS.end && !(e.detail && e.detail.back)) NX.focusSession.finish(false); }); // (unlocking goes on with it)
  // Alarms: a time, the days it rings (none = once), and a name; checked every 15 seconds, also with Clock closed
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  NX.alarms = {
    // something rings: a card with its name and the time, Snooze (5 minutes) and Dismiss. An alarm or a timer beeps every
    // 2 seconds for up to a minute; a reminder or an event (soft) sounds once. The card stays until you answer it, so you see
    // it when you come back. It also rings while the screen is locked, turned off or showing the screen saver.
    // a: { name, kind: "Alarm", "Timer", "Reminder" or "Event", sub: instead of the time, soft, quiet, tab: of Clock, open: what a click on it does }
    ring(a, d) {
      const lock = document.getElementById("lock"), shut = !!lock && !lock.hidden && lock.className !== "out", kind = a.kind || "Alarm", hush = shut && NX.prefs().lockNext === false, app = { Reminder: "reminders", Event: "calendar" }[kind] || "clock"; // (events and reminders are kept off the lock screen: only what kind it is)
      let box = document.getElementById("nx-alarm"); if (!box) { box = document.createElement("div"); box.id = "nx-alarm"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Alarms and reminders"); document.body.appendChild(box); }
      const card = document.createElement("div"); card.className = "al-card" + (a.soft || a.quiet ? " soft" : ""); card.setAttribute("role", "alertdialog"); card.setAttribute("aria-label", hush ? kind : a.name || "Alarm");
      card.innerHTML = `<div class="al-ring">${NX.icon(app, 44)}</div><div class="al-txt"><b>${NX.esc(hush ? kind : a.name || "Alarm")}</b><span>${NX.esc((!hush && a.sub) || NX.fmtTime(d || new Date()))}</span></div><div class="al-btns"><button class="btn" data-al="snooze">Snooze 5 min</button><button class="btn primary" data-al="off">Dismiss</button></div>`;
      box.appendChild(card); if (NX.inFront && !NX.xfront) NX.inFront(box); const pop = () => { if (NX.popKeep) NX.popKeep(box); }; pop();
      let n = 0, t = 0; const beep = () => NX.here(() => { if (NX.alarmTone) NX.alarmTone(); else if (NX.beep) NX.beep(); }), hushed = () => { clearInterval(t); t = 0; card.classList.add("soft"); NX.alarms.loud.delete(card); };
      const stop = () => { hushed(); card.remove(); if (!box.children.length) box.remove(); pop(); };
      if (!a.quiet) beep(); if (!a.soft && !a.quiet) { NX.alarms.loud.add(card); t = setInterval(() => { if (!card.isConnected || ++n >= 30) { hushed(); if (card.isConnected && NX.xfront) { stop(); NX.toast(kind + ": " + (a.name || "Alarm") + ", " + NX.fmtTime(d || new Date())); } } else beep(); }, 2000); } // (over an app it moves to the notification center after the minute)
      card.onclick = (e) => { const b = e.target.closest("[data-al]"); if (!b) { if (e.target.closest(".al-txt, .al-ring") && NX.me) { stop(); if (a.open) a.open(); else NX.open(app, app === "clock" ? { tab: a.tab || "al" } : undefined); } return; } stop();
        if (b.dataset.al === "snooze") NX.here(() => { const s = new Date(Date.now() + 5 * 60000), hm = String(s.getHours()).padStart(2, "0") + ":" + String(s.getMinutes()).padStart(2, "0");
          const L = NX.alarms.list(); L.push({ id: NX.uid(), time: hm, days: [], name: (a.name || "Alarm").replace(/ \(snoozed\)$/, "") + " (snoozed)", on: true, last: "", snooze: true, kind, soft: !!a.soft }); NX.alarms.save(L.sort((x, y) => x.time.localeCompare(y.time))); NX.toast("Snoozed until " + NX.fmtTime(s) + "."); }); };
      // it doesn't take the keyboard away from what you're writing (or from your password): then a click, or Nebulux + Shift + V
      const at = document.activeElement, busy = at && (at.isContentEditable || /^(INPUT|TEXTAREA|SELECT|IFRAME)$/.test(at.tagName)); if (!busy && !NX.xfront) card.querySelector("[data-al=off]").focus({ preventScroll: true });
      if (NX.narrator && NX.narrator.on && NX.narrator.on()) NX.narrator.speak(kind + ". " + (hush ? "" : a.name || ""), false);
      setTimeout(() => { if (NX.saver && NX.saver.on) NX.saver.stop(); const off = document.getElementById("nx-screenoff"); if (off) off.remove(); if (NX.native) NX.api("POST", "/screen/on").catch(() => {}); }, 0); // the screen comes on
    },
    loud: new Set(), // the cards that make a sound now (the computer doesn't go to sleep then)
    focus: () => { const L = document.querySelectorAll("#nx-alarm [data-al=off]"), b = L[L.length - 1]; if (b) { if (NX.inFront) NX.inFront(document.getElementById("nx-alarm")); b.focus(); } return !!b; },
    list: () => NX.data("alarms", []),
    save: (L) => { NX.setData("alarms", L); document.dispatchEvent(new CustomEvent("nx:alarms")); },
    add(time, days, name) { const L = NX.alarms.list(); if (L.length >= 20) throw new Error("You can have up to 20 alarms."); L.push({ id: NX.uid(), time, days: days || [], name: String(name || "").slice(0, 40), on: true, last: "" }); NX.alarms.save(L.sort((a, b) => a.time.localeCompare(b.time))); },
    check(now) { return NX.here(() => NX.alarms.look(now)); },
    look(now) {
      const d = now || new Date(), hm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"), stamp = d.toDateString() + " " + hm;
      let L = NX.alarms.list(); const up = [];
      for (const a of L) {
        if (!a.on || a.time !== hm || a.last === stamp || (a.days.length && !a.days.includes(d.getDay()))) continue;
        a.last = stamp; if (!a.days.length) a.on = false; up.push(a);
      }
      if (!up.length) return; NX.alarms.save(L.filter((a) => !(a.snooze && up.includes(a)))); // (a snoozed one was only for once)
      for (const a of up) { NX.alarms.ring(a, d); document.dispatchEvent(new CustomEvent("nx:alarm", { detail: a.id })); }
    },
    // the computer was asleep from one time to another: an alarm of the last 10 minutes rings now, an older one says that it was missed
    missed(from, to) {
      return NX.here(() => {
        const L = NX.alarms.list(), up = [];
        for (const a of L) for (let i = 0; a.on && i < 3; i++) {
          const x = new Date(to), D = new Date(x.getFullYear(), x.getMonth(), x.getDate() - i, +a.time.slice(0, 2), +a.time.slice(3)); if (D <= from || +D + 60000 > to || (a.days.length && !a.days.includes(D.getDay()))) continue;
          const stamp = D.toDateString() + " " + a.time; if (a.last === stamp) break; a.last = stamp; if (!a.days.length) a.on = false; up.push([a, D]); break;
        }
        if (!up.length) return 0; NX.alarms.save(L.filter((a) => !(a.snooze && up.some((u) => u[0] === a))));
        for (const [a, D] of up) { const late = to - D > 600000; NX.alarms.ring({ ...a, name: (late ? "Missed: " : "") + (a.name || "Alarm"), quiet: late, sub: late ? NX.fmtTime(D) + ", while the computer was asleep" : "" }, D); }
        return up.length;
      });
    },
    // when the next one rings (0: none), so the computer can wake up from sleep for it
    next(now) {
      return NX.here(() => { const n = now || new Date(); let best = 0;
        for (const a of NX.alarms.list()) if (a.on) for (let i = 0; i < 8; i++) { const D = new Date(n.getFullYear(), n.getMonth(), n.getDate() + i, +a.time.slice(0, 2), +a.time.slice(3)); if (D <= n || (a.days.length && !a.days.includes(D.getDay()))) continue; if (!best || D < best) best = +D; break; }
        for (const t of NX.timers.list()) if (t.on) { const D = +n + NX.timers.left(t); if (D > +n && (!best || D < best)) best = D; }
        return best; }) || 0;
    },
    days: DAYS,
  };
  setInterval(() => NX.alarms.check(), 15000);
  document.addEventListener("nx:resumed", (e) => setTimeout(() => NX.alarms.missed(Date.now() - (+e.detail || 0) * 1000, Date.now()), 600)); // (after the lock screen came up)
  // the computer's own clock is told when to wake it up (Settings > System > Power turns it off)
  { let told = -1; const tell = () => { if (!NX.native) return; const at = NX.here(() => (NX.prefs().wakeAlarm === false ? 0 : NX.alarms.next())) || 0; if (at === told) return; told = at; NX.api("POST", "/alarm/next", { at }).catch(() => {}); };
    NX.alarms.tellWake = tell; for (const k of ["nx:alarms", "nx:timers", "nx:signin", "nx:signout", "nx:resumed"]) document.addEventListener(k, () => setTimeout(tell, 200)); document.addEventListener("nx:clock", (e) => { told = -1; tell(); const by = +e.detail || 0; if (by > 0 && by <= 600000) setTimeout(() => NX.alarms.missed(Date.now() - by, Date.now()), 600); }); /* (the clock was a few minutes late and jumped over an alarm: it rings now) */ document.addEventListener("nx:prefs", (e) => { if (e.detail === "wakeAlarm") tell(); }); setInterval(tell, 60000); }

  // ---------- Comet Snake: an original arcade game ----------
  A.snake = { name: "Comet Snake", icon: "snake", category: "Games", size: "1 MB", w: 560, h: 620, minW: 360, minH: 420, desc: "Steer a comet through space, collect stardust to grow, and don't hit your own tail. Arrow keys or WASD, or swipe.",
    open(body, win) {
      body.classList.add("snk");
      body.innerHTML = `<div class="snk-top"><span>Score <b class="snk-s">0</b></span><span>Best <b class="snk-b">${NX.data("snake-best", 0)}</b></span></div><div class="snk-wrap"><canvas></canvas><div class="snk-msg"><b>Comet Snake</b><span>Arrow keys or WASD to steer. Swipe on a touch screen.</span><button class="btn primary">Play</button></div></div>`;
      const cv = body.querySelector("canvas"), g = cv.getContext("2d"), msg = body.querySelector(".snk-msg"), N = 20;
      let sn, dir, nd, food, score, run = false, loop = 0, cell = 20;
      const size = () => { const r = body.querySelector(".snk-wrap").getBoundingClientRect(); const s = Math.max(200, Math.floor(Math.min(r.width, r.height) - 16)); cell = Math.floor(s / N); cv.width = cv.height = cell * N; draw(); };
      const place = () => { do { food = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)]; } while (sn.some((p) => p[0] === food[0] && p[1] === food[1])); };
      const reset = () => { sn = [[10, 10], [9, 10], [8, 10]]; dir = nd = [1, 0]; score = 0; body.querySelector(".snk-s").textContent = 0; place(); };
      const draw = () => {
        if (!sn) return; g.fillStyle = "#0b0620"; g.fillRect(0, 0, cv.width, cv.height);
        for (let i = 0; i < 40; i++) { g.fillStyle = "rgba(255,255,255," + (((i * 37) % 10) / 20 + 0.1) + ")"; g.fillRect(((i * 97) % N) * cell + cell / 2, ((i * 53) % N) * cell + cell / 3, 1.5, 1.5); }
        g.fillStyle = "#fde68a"; g.beginPath(); g.arc(food[0] * cell + cell / 2, food[1] * cell + cell / 2, cell * 0.32, 0, 7); g.fill();
        sn.forEach((p, i) => { const t = i / sn.length; g.fillStyle = `hsl(${190 + t * 110},90%,${65 - t * 20}%)`; const pad = i ? cell * 0.14 : cell * 0.06; g.beginPath(); g.roundRect ? g.roundRect(p[0] * cell + pad, p[1] * cell + pad, cell - pad * 2, cell - pad * 2, cell * 0.3) : g.rect(p[0] * cell + pad, p[1] * cell + pad, cell - pad * 2, cell - pad * 2); g.fill(); });
      };
      const step = () => {
        dir = nd; const h = [sn[0][0] + dir[0], sn[0][1] + dir[1]];
        if (h[0] < 0 || h[1] < 0 || h[0] >= N || h[1] >= N || sn.some((p) => p[0] === h[0] && p[1] === h[1])) { end(); return; }
        sn.unshift(h); if (h[0] === food[0] && h[1] === food[1]) { score++; body.querySelector(".snk-s").textContent = score; place(); } else sn.pop(); draw();
      };
      const end = () => { run = false; clearInterval(loop); const best = Math.max(score, NX.data("snake-best", 0)); NX.setData("snake-best", best); body.querySelector(".snk-b").textContent = best; msg.querySelector("b").textContent = "Game over · " + score; msg.querySelector("button").textContent = "Play again"; msg.hidden = false; };
      const start = () => { reset(); msg.hidden = true; run = true; clearInterval(loop); loop = setInterval(step, 115); draw(); };
      msg.querySelector("button").onclick = start;
      const turn = (x, y) => { if (!run) return; if (x === -dir[0] && y === -dir[1]) return; nd = [x, y]; };
      const key = (e) => { if (!win.el.classList.contains("active") || NX.nxKey(e)) return; const m = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] }[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (m && run) { e.preventDefault(); turn(m[0], m[1]); } };
      let ts = null; cv.addEventListener("touchstart", (e) => { ts = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
      cv.addEventListener("touchend", (e) => { if (!ts) return; const dx = e.changedTouches[0].clientX - ts[0], dy = e.changedTouches[0].clientY - ts[1]; if (Math.abs(dx) + Math.abs(dy) > 24) Math.abs(dx) > Math.abs(dy) ? turn(Math.sign(dx), 0) : turn(0, Math.sign(dy)); ts = null; }, { passive: true });
      addEventListener("keydown", key); win.onclose = () => { clearInterval(loop); removeEventListener("keydown", key); };
      win.onresize = () => setTimeout(size, 0); reset(); size(); setTimeout(size, 30);
    } };

  // ---------- web apps (a new tab in a browser; their own window on the real OS) ----------
  A.youtube = { name: "YouTube", icon: "youtube", builtIn: true, url: "https://www.youtube.com/", desc: "Watch videos on YouTube." };
  A.nebuluxai = { name: "Nebulux AI", icon: "ai", category: "Web", size: "Online app", url: "https://nebuluxai.com", desc: "Chat with AI, make games and websites on nebuluxai.com." };
  A.arcade = { name: "Nebulux Arcade", icon: "arcade", category: "Web", size: "Online app", url: "https://nebuluxai.com/arcade", desc: "Play Nebula Royale, Nebula Brawl and dozens of free games." };
})();
