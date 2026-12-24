// Nebulux OS 4.4 apps.
//   Color Picker: pick any color on the screen (Nebulux + Shift + C), see it as HEX, RGB and HSL, copy it, keep the last ones.
"use strict";
(function () {
  const A = NX.apps;
  const hexOk = (h) => /^#[0-9a-f]{6}$/i.test(h);
  const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hslOf = ([r, g, b]) => {
    r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
  };
  const formats = (h) => { const rgb = rgbOf(h), hsl = hslOf(rgb); return [["HEX", h.toUpperCase()], ["RGB", `rgb(${rgb.join(", ")})`], ["HSL", `hsl(${hsl[0]}, ${hsl[1]}%, ${hsl[2]}%)`]]; };
  const copy = (t) => { navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); if (NX.clip) NX.clip.add(t); if (NX.native) NX.api("POST", "/clip", { text: t }).catch(() => {}); NX.toast("Copied " + t + "."); };
  // a name a person would use for the color, from its hue and lightness
  const nameOf = (h) => {
    const [hu, s, l] = hslOf(rgbOf(h));
    if (l < 8) return "Black"; if (l > 94) return "White"; if (s < 10) return l < 35 ? "Dark gray" : l > 70 ? "Light gray" : "Gray";
    const n = hu < 12 ? "Red" : hu < 35 ? "Orange" : hu < 60 ? "Yellow" : hu < 85 ? "Lime" : hu < 160 ? "Green" : hu < 190 ? "Teal" : hu < 210 ? "Cyan" : hu < 250 ? "Blue" : hu < 280 ? "Violet" : hu < 320 ? "Purple" : hu < 345 ? "Pink" : "Red";
    return l < 30 ? "Dark " + n.toLowerCase() : l > 72 ? "Light " + n.toLowerCase() : n;
  };
  NX.colorHistory = () => NX.data("colors", []);
  NX.colorKeep = (h) => { if (!hexOk(h)) return; h = h.toLowerCase(); NX.setData("colors", [h, ...NX.colorHistory().filter((x) => x !== h)].slice(0, 16)); document.dispatchEvent(new CustomEvent("nx:color", { detail: h })); };
  // pick from the screen: the browser's eyedropper (the whole screen on the USB, where Nebulux OS fills it)
  // on the computer itself: a picture of the screen with a magnifier, so it works over every app
  const pickScreen = async () => {
    if (document.getElementById("nx-cpick")) return null; if (NX.shell) NX.shell.closeFlyouts(); let data; try { data = (await NX.api("POST", "/screenshot", { look: true })).data; } catch (e) { NX.toast(e.message); return null; }
    const o = document.createElement("div"); o.id = "nx-cpick"; o.tabIndex = -1; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Pick a color"); o.innerHTML = `<img alt="" draggable="false"><div class="cp-lens"><canvas width="132" height="132"></canvas><b></b></div><p class="cp-tip">Click a color to copy it. The arrow keys move one dot at a time, Esc cancels.</p>`;
    const img = o.querySelector("img"); img.src = data; await img.decode().catch(() => {}); if (!img.naturalWidth) return null; document.body.appendChild(o); o.focus({ preventScroll: true });
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const lens = o.querySelector(".cp-lens"), lc = lens.querySelector("canvas").getContext("2d"); lc.imageSmoothingEnabled = false; let x = Math.round(c.width / 2), y = Math.round(c.height / 2), hex = "#000000";
    const move = () => { x = Math.max(0, Math.min(c.width - 1, x)); y = Math.max(0, Math.min(c.height - 1, y)); const d = g.getImageData(x, y, 1, 1).data; hex = "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join("");
      lc.fillStyle = "#000"; lc.fillRect(0, 0, 132, 132); lc.drawImage(c, x - 5, y - 5, 11, 11, 0, 0, 132, 132); lc.strokeStyle = "#fff"; lc.lineWidth = 2; lc.strokeRect(60, 60, 12, 12); lc.strokeStyle = "#000"; lc.lineWidth = 1; lc.strokeRect(58.5, 58.5, 15, 15); lens.querySelector("b").textContent = hex.toUpperCase();
      const px = x / c.width * innerWidth, py = y / c.height * innerHeight; lens.style.left = (px + 170 > innerWidth ? px - 162 : px + 22) + "px"; lens.style.top = (py + 200 > innerHeight ? py - 188 : py + 22) + "px"; };
    move(); return new Promise((ok) => {
      const end = (v) => { removeEventListener("keydown", key, true); o.remove(); ok(v); }, key = (e) => { const s = e.shiftKey ? 10 : 1, k = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (k) { x += k[0]; y += k[1]; move(); } else if (e.key === "Enter") end(hex); else if (e.key === "Escape") end(null); else return; e.preventDefault(); e.stopPropagation(); };
      addEventListener("keydown", key, true); const at = (e) => { x = Math.floor(e.clientX / innerWidth * c.width); y = Math.floor(e.clientY / innerHeight * c.height); move(); }; o.onpointermove = at; o.onclick = (e) => { at(e); end(hex); }; o.oncontextmenu = (e) => { e.preventDefault(); end(null); };
    });
  };
  NX.colorPick = async () => {
    if (NX.native) { const h = await pickScreen(); if (h) NX.colorKeep(h); return h; }
    if (!window.EyeDropper) { NX.toast("Picking colors from the screen needs the Nebulux OS USB or a newer browser."); return null; }
    try { const r = await new window.EyeDropper().open(); if (r && hexOk(r.sRGBHex)) { NX.colorKeep(r.sRGBHex); return r.sRGBHex; } } catch (e) { /* Esc: nothing picked */ }
    return null;
  };
  A.colorpick = { name: "Color Picker", icon: "colorpick", builtIn: true, category: "Utilities", size: "1 MB", w: 420, h: 560, minW: 320, minH: 420,
    desc: "Pick any color on your screen and copy it as HEX, RGB or HSL.",
    open(body, win) {
      body.classList.add("cpk");
      let cur = NX.colorHistory()[0] || "#7c5cff";
      const draw = () => {
        const H = NX.colorHistory();
        body.innerHTML = `<div class="cpk-top"><div class="cpk-sw" style="--c:${cur}"></div><div class="cpk-name"><b>${NX.esc(nameOf(cur))}</b><small>${cur.toUpperCase()}</small></div></div>
          <button class="btn primary cpk-pick">${NX.icon("colorpick", 16)}Pick a color from the screen</button>
          <label class="cpk-own">Or type one <input type="color" value="${cur}" aria-label="Choose a color"></label>
          <div class="cpk-fmts">${formats(cur).map(([k, v]) => `<div class="cpk-f"><span>${k}</span><code>${NX.esc(v)}</code><button class="btn sm" data-copy="${NX.esc(v)}" aria-label="Copy ${k}">Copy</button></div>`).join("")}</div>
          <h4>Recent colors</h4><div class="cpk-hist">${H.length ? H.map((h) => `<button class="cpk-dot ${h === cur ? "on" : ""}" style="--c:${h}" data-h="${h}" title="${h.toUpperCase()}" aria-label="${NX.esc(nameOf(h))} ${h.toUpperCase()}"></button>`).join("") : `<p class="cpk-none">Colors you pick show up here.</p>`}</div>
          ${H.length ? `<button class="btn sm cpk-clear">Clear recent colors</button>` : ""}<p class="cpk-tip">Nebulux + Shift + C picks a color any time.</p>`;
        body.querySelector(".cpk-pick").onclick = async () => { const h = await NX.colorPick(); if (h) { cur = h.toLowerCase(); draw(); } };
        body.querySelector(".cpk-own input").onchange = (e) => { cur = e.target.value.toLowerCase(); NX.colorKeep(cur); draw(); };
        body.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = () => copy(b.dataset.copy)));
        body.querySelectorAll("[data-h]").forEach((b) => (b.onclick = () => { cur = b.dataset.h; draw(); }));
        const cl = body.querySelector(".cpk-clear"); if (cl) cl.onclick = () => { NX.setData("colors", []); draw(); };
      };
      const onColor = (e) => { cur = e.detail; draw(); };
      document.addEventListener("nx:color", onColor); win.onclose = () => document.removeEventListener("nx:color", onColor);
      win.colors = { show: (h) => { if (hexOk(h)) { cur = h.toLowerCase(); draw(); } } };
      draw();
    } };
  // Nebulux + Shift + C: pick straight away, copy the HEX, and show it in Color Picker
  const quick = async () => { if (!NX.me) return; const h = await NX.colorPick(); if (!h) return; copy(h.toUpperCase()); NX.open("colorpick"); };
  NX.colorQuick = quick;
  addEventListener("keydown", (e) => { if (NX.meta(e) && e.shiftKey && !e.ctrlKey && !e.altKey && (e.key === "C" || e.key === "c")) { e.preventDefault(); quick(); } }, true);
  document.addEventListener("nx:key", (e) => { if (e.detail === "color") quick(); });
})();

// ---------- The on-screen keyboard: type with the mouse or a finger (Settings > Accessibility, Quick Settings, or it
// shows by itself when you tap a text box with your finger) ----------
(function () {
  let target = null, shift = false, caps = false, sym = false, el = null;
  const editable = (t) => t && t.isConnected && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && /^(text|search|email|url|tel|password|number|)$/i.test(t.type || "")) || t.isContentEditable);
  addEventListener("focusin", (e) => { if (editable(e.target) && !e.target.closest(".nx-osk")) target = e.target; }, true);
  const ROWS = [
    ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"],
    ["!@#$%^&*()", "-_=+[]{}\|", ";:'\",.<>/", "?`~°€£"],
  ];
  const type = (ch) => {
    const t = editable(target) ? target : null; if (!t) { NX.toast("Tap a text box first, then type."); return; }
    t.focus();
    if (t.isContentEditable) { document.execCommand("insertText", false, ch); return; }
    if (t.type === "number" || t.selectionStart == null) { t.value += ch; t.dispatchEvent(new Event("input", { bubbles: true })); return; }
    t.setRangeText(ch, t.selectionStart, t.selectionEnd, "end"); t.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const key = (k) => {
    const t = editable(target) ? target : null;
    if (k === "bs") { if (!t) return; t.focus(); if (t.isContentEditable) { document.execCommand("delete"); return; } const a = t.selectionStart, b = t.selectionEnd; if (a == null) { t.value = t.value.slice(0, -1); } else if (a !== b) t.setRangeText("", a, b, "end"); else if (a > 0) t.setRangeText("", a - 1, a, "end"); t.dispatchEvent(new Event("input", { bubbles: true })); return; }
    if (k === "enter") { if (!t) return; if (NX.words) NX.words.learn(curWord()); if (t.tagName === "TEXTAREA" || t.isContentEditable) type(String.fromCharCode(10)); else { t.focus(); ["keydown", "keyup"].forEach((ty) => t.dispatchEvent(new KeyboardEvent(ty, { key: "Enter", code: "Enter", bubbles: true, cancelable: true }))); if (t.form) t.form.requestSubmit ? t.form.requestSubmit() : t.form.submit(); } return; }
    if (k === "left" || k === "right") { if (!t || t.selectionStart == null) return; t.focus(); const p = Math.max(0, Math.min(t.value.length, (k === "left" ? t.selectionStart - 1 : t.selectionEnd + 1))); t.setSelectionRange(p, p); return; }
    if (k === "shift") { shift = !shift; draw(); return; }
    if (k === "caps") { caps = !caps; shift = false; draw(); return; }
    if (k === "sym") { sym = !sym; draw(); return; }
    if (k === "space") { if (NX.words) NX.words.learn(curWord()); type(" "); return; }
    if (k === "close") { NX.osk(false); return; }
    const up = (shift || caps) && !sym; type(up ? k.toUpperCase() : k); if (shift) { shift = false; draw(); }
  };
  // 5.0.0: text suggestions: the word being typed, and up to three words to finish it with a tap
  const curWord = () => {
    const t = editable(target) ? target : null; if (!t || /password/i.test(t.type || "") || t.autocomplete === "off" && t.type === "password") return "";
    if (t.isContentEditable) { const s = getSelection(); if (!s.rangeCount || !s.isCollapsed || !t.contains(s.anchorNode) || s.anchorNode.nodeType !== 3) return ""; return (s.anchorNode.data.slice(0, s.anchorOffset).match(/[A-Za-z']+$/) || [""])[0]; }
    if (t.selectionStart == null || t.selectionStart !== t.selectionEnd) return "";
    return (t.value.slice(0, t.selectionStart).match(/[A-Za-z']+$/) || [""])[0];
  };
  const pick = (w) => {
    const t = editable(target) ? target : null, part = curWord(); if (!t) return; t.focus();
    if (t.isContentEditable) { const s = getSelection(); for (let i = 0; i < part.length; i++) s.modify("extend", "backward", "character"); document.execCommand("insertText", false, w + " "); }
    else { const a = t.selectionStart; t.setRangeText(w + " ", a - part.length, a, "end"); t.dispatchEvent(new Event("input", { bubbles: true })); }
    if (NX.words) NX.words.learn(w); if (shift) { shift = false; draw(); } else sugs();
  };
  let sugRaf = 0;
  const sugs = () => { cancelAnimationFrame(sugRaf); sugRaf = requestAnimationFrame(() => {
    const box = el && el.querySelector(".ok-sug"); if (!box) return; const L = NX.words ? NX.words.suggest(curWord()) : [];
    el.classList.toggle("has-sug", L.length > 0);
    box.innerHTML = L.map((w) => `<button type="button" data-sug="${NX.esc(w)}" aria-label="Type ${NX.esc(w)}">${NX.esc(w)}</button>`).join("");
  }); };
  const onTyping = (e) => { if (el && (e.type === "selectionchange" || e.target === target)) sugs(); };
  const draw = () => {
    if (!el) return; const R = ROWS[sym ? 1 : 0], up = (shift || caps) && !sym;
    const row = (s, extraL, extraR) => `<div class="ok-row">${extraL || ""}${[...s].map((c) => `<button data-k="${NX.esc(c)}">${NX.esc(up ? c.toUpperCase() : c)}</button>`).join("")}${extraR || ""}</div>`;
    el.innerHTML = `<div class="ok-bar"><div class="ok-sug" role="toolbar" aria-label="Text suggestions"></div><span>On-screen keyboard</span><button class="wb" data-k="close" aria-label="Close the keyboard" title="Close">${NX.icon("close", 12)}</button></div>` +
      row(R[0], "", `<button class="ok-w2" data-k="bs" aria-label="Backspace">${NX.icon("back", 16)}</button>`) +
      row(R[1], "") +
      row(R[2], `<button class="ok-w2 ${caps ? "on" : ""}" data-k="caps" aria-label="Caps Lock" aria-pressed="${caps}">Caps</button>`, `<button class="ok-w2" data-k="enter" aria-label="Enter">Enter</button>`) +
      row(R[3], `<button class="ok-w2 ${shift ? "on" : ""}" data-k="shift" aria-label="Shift" aria-pressed="${shift}">Shift</button>`, `<button class="ok-w1" data-k="left" aria-label="Left">&lsaquo;</button><button class="ok-w1" data-k="right" aria-label="Right">&rsaquo;</button>`) +
      `<div class="ok-row"><button class="ok-w2 ${sym ? "on" : ""}" data-k="sym" aria-label="Symbols">${sym ? "abc" : "&amp;123"}</button><button class="ok-space" data-k="space" aria-label="Space">Space</button><button class="ok-w2" data-k="close" aria-label="Hide the keyboard">Hide</button></div>`;
    sugs();
  };
  NX.osk = (on) => {
    if (on === undefined) on = !el;
    if (!on) { if (el) { el.remove(); el = null; document.removeEventListener("input", onTyping, true); document.removeEventListener("selectionchange", onTyping); } return; }
    if (el) return;
    shift = caps = sym = false; // it always opens on the letters
    el = document.createElement("div"); el.className = "nx-osk"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "On-screen keyboard");
    // pressing a key never takes the typing away from the text box
    document.addEventListener("input", onTyping, true); document.addEventListener("selectionchange", onTyping);
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); const sg = e.target.closest("[data-sug]"); if (sg) { pick(sg.dataset.sug); return; } const b = e.target.closest("[data-k]"); if (b) { b.classList.add("down"); setTimeout(() => b.classList.remove("down"), 120); key(b.dataset.k); } });
    draw(); document.body.appendChild(el);
  };
  // Windows' touch keyboard: tapping a text box with a finger brings it up (Settings > Accessibility can turn this off),
  // also during setup and on the sign-in screen
  addEventListener("pointerup", (e) => { if (e.pointerType !== "touch" || !NX.oskTouchOn()) return; const t = e.target.closest && e.target.closest("input, textarea, [contenteditable=true]"); if (t && editable(t)) { target = t; NX.osk(true); } }, true);
  // on by itself only on the USB: phones and tablets in a browser already show their own keyboard
  NX.oskTouchOn = () => { const v = NX.me ? NX.prefs().oskTouch : null; return v == null ? !!NX.native : !!v; };
  document.addEventListener("nx:key", (e) => { if (e.detail === "osk") NX.osk(); });
  addEventListener("keydown", (e) => { if (NX.meta(e) && e.ctrlKey && !e.altKey && (e.key === "o" || e.key === "O")) { e.preventDefault(); NX.osk(); } }, true);
})();

// ---------- Accessibility on the sign-in screen (like Windows): Narrator and the on-screen keyboard before anyone signs in ----------
(function () {
  const corner = document.querySelector("#lock .lk-corner"), power = document.getElementById("lk-power"); if (!corner || !power) return;
  const b = document.createElement("button"); b.id = "lk-access"; b.setAttribute("aria-label", "Accessibility"); b.title = "Accessibility";
  b.innerHTML = NX.icon("access", 20);
  const m = document.createElement("div"); m.id = "lk-amenu"; m.className = "lk-pmenu"; m.hidden = true;
  const draw = () => { const on = !!NX.get("lock-narrator", false); m.innerHTML = `<button data-la="narrator" role="menuitemcheckbox" aria-checked="${on}">Narrator: ${on ? "On" : "Off"}</button><button data-la="osk">On-screen keyboard</button>`; };
  b.onclick = (e) => { e.stopPropagation(); draw(); m.hidden = !m.hidden; const pm = document.getElementById("lk-pmenu"); if (pm) pm.hidden = true; };
  m.addEventListener("click", (e) => {
    e.stopPropagation(); const k = e.target.closest("[data-la]"); if (!k) return; m.hidden = true;
    if (k.dataset.la === "narrator") { const on = !NX.get("lock-narrator", false); NX.set("lock-narrator", on); if (NX.narrator) { NX.narrator.speak(on ? "Narrator is on. Type your password, then press Enter." : "Narrator is off."); } }
    if (k.dataset.la === "osk") { const i = document.querySelector("#lock input"); if (i) i.focus(); NX.osk && NX.osk(true); }
  });
  corner.insertBefore(b, power); corner.appendChild(m);
  document.addEventListener("click", () => { m.hidden = true; });
})();

// ---------- Text replacements (Settings > Bluetooth & devices > Keyboard, like macOS): type a short code like "omw",
// then a space or punctuation, and it becomes the whole phrase ----------
(function () {
  NX.textRepl = () => { const L = NX.data("text-repl", null); return Array.isArray(L) ? L : [["omw", "On my way!"]]; };
  const plain = (t) => t && ((t.tagName === "INPUT" && /^(text|search|email|url|)$/i.test(t.type || "")) || t.tagName === "TEXTAREA") && !t.closest("[data-norepl]");
  document.addEventListener("input", (e) => {
    const t = e.target; if (!NX.me || NX.prefs().textRepl === false || !plain(t) || e.inputType !== "insertText" || !e.data || !/^[\s.,!?;:]$/.test(e.data)) return;
    const end = t.selectionStart; if (end == null || end !== t.selectionEnd) return;
    const before = t.value.slice(0, end - 1), m = /(^|[\s(])([^\s()]{1,24})$/.exec(before); if (!m) return;
    const hit = NX.textRepl().find(([k]) => k === m[2]); if (!hit) return;
    const from = end - 1 - m[2].length; t.setRangeText(hit[1], from, end - 1, "end"); const at = from + hit[1].length + 1; t.setSelectionRange(at, at);
    t.dispatchEvent(new Event("input", { bubbles: true }));
  }, true);
})();

// ---------- 5.0.9: typing helpers (Settings > Bluetooth & devices > Keyboard, all off at first): a capital letter at the
// start of each sentence, a period when you press Space twice quickly, and smart quotes and dashes (" becomes a curly
// quote, -- a long dash). Only where you write: text boxes with more than one line, documents, notes and mail. Never in
// Terminal, Nebulux Code, Sheets or a box that asks not to (autocapitalize="off"). Ctrl + Z takes a change back. ----------
(function () {
  const SKIP = "[data-norepl],[autocapitalize=off],[autocapitalize=none],.win[data-app=terminal],.win[data-app=code],.win[data-app=sheets]";
  const ABBR = /(^|[\s(])(e\.g|i\.e|etc|vs|mr|mrs|ms|dr|st|no|approx|fig|cf)\.\s+$/i; // a sentence hasn't ended after these
  const kindOf = (t) => !t || !t.closest || t.closest(SKIP) ? "" : t.tagName === "TEXTAREA" ? "ta" : t.isContentEditable ? "ce" : "";
  // the text just before the cursor (in a document, from the start of its paragraph), or null when text is selected
  const before = (t, kind) => {
    if (kind === "ta") { const a = t.selectionStart; return a == null || a !== t.selectionEnd ? null : t.value.slice(Math.max(0, a - 40), a); }
    const s = getSelection(); if (!s.rangeCount || !s.isCollapsed || !s.anchorNode) return null;
    let blk = s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode;
    while (blk && blk !== t && blk.parentElement && /^inline/.test(getComputedStyle(blk).display)) blk = blk.parentElement;
    try { const r = document.createRange(); r.setStart(blk || t, 0); r.setEnd(s.anchorNode, s.anchorOffset); return r.toString().slice(-40); } catch (e) { return null; }
  };
  let spaceAt = 0, spaceIn = null;
  NX.typeFix = (ch, b, p, quick) => { // what to type instead, and how many letters before it it replaces
    if (ch === " ") return p.typePeriod && quick && /[A-Za-z0-9\u00C0-\u024F)\u2019\u201D"'] $/.test(b) && !/\s $|[.!?,;:] $/.test(b) ? [". ", 1] : null;
    if (p.typeSmart && (ch === "\"" || ch === "'")) { const open = !b || /[\s(\[{\u2014\u2013\u201C\u2018-]$/.test(b); return [ch === "\"" ? (open ? "\u201C" : "\u201D") : (open ? "\u2018" : "\u2019"), 0]; }
    if (p.typeSmart && ch === "-" && /(^|[^-])-$/.test(b)) return ["\u2014", 1];
    if (p.typeCaps && /^[a-z]$/.test(ch) && /(^|[.!?][)\u2019\u201D"']?\s+|\n\s*)$/.test(b) && !ABBR.test(b)) return [ch.toUpperCase(), 0];
    return null;
  };
  document.addEventListener("beforeinput", (e) => {
    if (e.inputType !== "insertText" || !e.data || e.data.length !== 1 || e.isComposing || !NX.me) return;
    const p = NX.prefs(); if (!p.typeCaps && !p.typePeriod && !p.typeSmart) return;
    const t = e.target, kind = kindOf(t); if (!kind) return;
    const b = before(t, kind); if (b == null) return;
    let quick = false; if (e.data === " ") { const now = Date.now(); quick = spaceIn === t && now - spaceAt < 700; spaceAt = now; spaceIn = t; }
    const fix = NX.typeFix(e.data, b, p, quick); if (!fix) return;
    e.preventDefault(); if (e.data === " ") spaceAt = 0; // (a third space is just a space)
    if (fix[1]) { if (kind === "ta") { const a = t.selectionStart; t.setSelectionRange(a - fix[1], a); } else { const s = getSelection(); for (let i = 0; i < fix[1]; i++) s.modify("extend", "backward", "character"); } }
    document.execCommand("insertText", false, fix[0]);
  }, true);
})();

// ---------- 5.0.9: Click the background to show the desktop (Settings > Personalization > Desktop extras, off at first):
// a click on an empty part of the background moves every window out of the way, and another click brings them back.
// A click that only closes a menu or Start, or a drag, does nothing more. ----------
(function () {
  let down = null;
  const empty = (t) => !!t && (t.id === "desktop" || t.id === "icons" || t.id === "nx-living");
  const busy = () => !!document.querySelector("#desktop > .flyout:not([hidden]), #taskview:not([hidden]), #snapfly:not([hidden]), .ctx:not([hidden]), .nx-ask, #nx-stack");
  addEventListener("pointerdown", (e) => { down = NX.me && e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && empty(e.target) && NX.prefs().clickDesk && !busy() ? { x: e.clientX, y: e.clientY, t: Date.now() } : null; }, true);
  addEventListener("pointerup", (e) => {
    const d = down; down = null; if (!d || !empty(e.target) || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5 || Date.now() - d.t > 600 || !NX.wins.size) return;
    NX.showDesktop();
  }, true);
})();

// ---------- 5.0.9: Announce the time (Settings > Time & language > Date & time, off at first): Nebulux OS says the time
// out loud on the hour, the half hour or the quarter hour, but not while Do not disturb is on ----------
(function () {
  let said = "";
  NX.timeWords = (d) => { const h = d.getHours(), m = d.getMinutes(), mm = String(m).padStart(2, "0");
    return NX.prefs().clock24 ? "It's " + h + ":" + mm : "It's " + (h % 12 || 12) + (m ? ":" + mm : " o'clock"); };
  const say = (text) => { NX.timeSaid = [...(NX.timeSaid || []), text].slice(-5); try { if (window.speechSynthesis && typeof SpeechSynthesisUtterance !== "undefined") speechSynthesis.speak(new SpeechSynthesisUtterance(text)); } catch (e) { /* no voice */ } return text; };
  NX.sayTime = () => say(NX.timeWords(new Date()));
  NX.announceTick = (now) => {
    const p = NX.me ? NX.prefs() : null, every = p ? +p.announceEvery || 0 : 0; if (!every) return null;
    const d = now || new Date(), m = d.getMinutes(), key = d.getHours() + ":" + m; if (m % every || key === said) return null; said = key;
    return p.dnd || (NX.autoQuiet && NX.autoQuiet()) ? null : say(NX.timeWords(d)); // (not during a game, a presentation or full screen either)
  };
  setInterval(() => NX.announceTick(), 15000);
})();

// ---------- Power > Screen and sleep: turn the screen off, or sleep, after a while with nobody using the computer ----------
(function () {
  let last = Date.now(), offAt = 0, slept = false, woke = 0; document.addEventListener("nx:resumed", () => { woke = last = Date.now(); offAt = 0; }); // (awake again: it counts from here)
  ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"].forEach((t) => addEventListener(t, () => { last = Date.now(); slept = false; const o = document.getElementById("nx-screenoff"); if (o) o.remove(); }, { capture: true, passive: true }));
  const playing = () => [...document.querySelectorAll("video,audio")].some((m) => !m.paused && !m.ended);
  // Stay awake (Quick Settings and Settings > Power): the screen stays on and the computer doesn't sleep, for a while or until turned off.
  // pref awakeUntil: 0 = off, -1 = until turned off, else the time it ends.
  NX.awake = {
    until: () => { if (!NX.me) return 0; const u = +NX.prefs().awakeUntil || 0; return u === -1 || u > Date.now() ? u : 0; },
    on: () => !!NX.awake.until(),
    set: (min) => { NX.setPref("awakeUntil", !min ? 0 : min < 0 ? -1 : Date.now() + min * 60000); },
    left: () => { const u = NX.awake.until(); if (u <= 0) return ""; const m = Math.max(1, Math.round((u - Date.now()) / 60000)); return m >= 60 ? Math.floor(m / 60) + " h " + (m % 60 ? (m % 60) + " min " : "") + "left" : m + " min left"; },
  };
  NX.idleTick = async () => {
    // 5.1: with the screen locked or nobody signed in, the screen turns off after a minute (unless you chose Never), and the
    // computer sleeps like you set it; not while an alarm rings
    if (NX.awake.on() || (NX.alarms && NX.alarms.loud.size)) return; const p = NX.me ? NX.prefs() : NX.here(() => NX.prefs()) || NX.prefs(), set = (p.screenOffMin == null ? (NX.native ? 10 : 0) : +p.screenOffMin) * 60000, scr = NX.me ? set : Math.min(set, 60000), slp = (+p.sleepMin || 0) * 60000; if (!scr && !slp) return;
    let idle = Date.now() - last, sound = playing();
    // (on the USB the display's idle time counts every window, the OS screen too)
    if (NX.native) { try { const r = await NX.api("GET", "/idle"); if (r && r.known !== false) idle = r.ms; if (woke) idle = Math.min(idle, Date.now() - woke); sound = sound || !!(r && r.sound); } catch (e) { return; } }
    if (idle < slp) slept = false;
    if (sound) return;
    if (slp && idle >= slp && !slept) { slept = true; if (NX.shell && NX.shell.sleep) NX.shell.sleep(); return; }
    if (scr && idle >= scr && Date.now() - offAt > scr) {
      offAt = Date.now();
      if (NX.native) NX.api("POST", "/screen/off").catch(() => {});
      else if (!document.getElementById("nx-screenoff")) { const o = document.createElement("div"); o.id = "nx-screenoff"; o.setAttribute("aria-hidden", "true"); document.body.appendChild(o); }
    }
  };
  setInterval(() => NX.idleTick(), 30000);
})();

// ---------- Night light on the USB: the whole display gets warmer (every app window too), not only Nebulux OS ----------
(function () {
  let sent = null, ok = true;
  const apply = () => {
    if (!NX.native) return; const p = NX.me ? NX.prefs() : {}, on = !!(NX.me && p.night), soft = !(NX.hw && NX.hw.brightness), bright = NX.me && soft ? Math.max(30, Math.min(100, +p.brightness || 100)) / 100 : 1, want = (on ? "on:" + ((p.nightStr) || 50) : "off") + ":" + bright;
    if (want === sent) return; sent = want;
    NX.api("POST", "/night", { on, strength: p.nightStr || 50, bright }).then(() => { ok = true; document.documentElement.classList.toggle("night-hw", on); document.documentElement.classList.toggle("dim-hw", soft); }).catch(() => { ok = false; document.documentElement.classList.remove("night-hw"); });
  };
  NX.nightApply = apply;
  let soon = 0; document.addEventListener("nx:prefs", (e) => { if (!e.detail || /^night|^brightness/.test(e.detail)) { clearTimeout(soon); soon = setTimeout(apply, 150); } });
  document.addEventListener("nx:signin", apply);
  setInterval(apply, 60000); // after the screen changes (a TV plugged in), or a schedule turned it on
})();

// ---------- Run (Nebulux + R): type an app, a folder, a file or a website, like Windows ----------
(function () {
  const ALIAS = { calc: "calculator", explorer: "files", "file explorer": "files", control: "settings", "control panel": "settings", "ms-settings:": "settings", mspaint: "paint", taskmgr: "taskmgr", "task manager": "taskmgr", snippingtool: "snip", photos: "photos", camera: "camera", store: "store", clock: "clock", notes: "notes", write: "notepad", wordpad: "notepad" };
  const findApp = (v) => {
    const low = v.toLowerCase(), A = NX.apps, ids = Object.keys(A).filter((id) => !A[id].hidden);
    if (ALIAS[low] && A[ALIAS[low]]) return ALIAS[low];
    return ids.find((id) => id === low || (A[id].name || "").toLowerCase() === low) || ids.find((id) => (A[id].name || "").toLowerCase().startsWith(low)) || null;
  };
  const openPath = async (p) => {
    try { await NX.fs.list(p); NX.open("files", { path: p }); return true; } catch (e) { /* not a folder */ }
    const dir = NX.fs.parent(p); if (!dir && dir !== "") return false;
    try { const r = await NX.fs.list(dir || "/"); const f = r.entries.find((x) => x.path === p); if (f) { NX.openFile(f, r.entries); return true; } } catch (e) { /* no such folder */ }
    return false;
  };
  NX.runBox = () => {
    if (!NX.me) return; let o = document.getElementById("nx-run"); if (o) { o.querySelector("input").select(); return; }
    const hist = NX.data("run-hist", []);
    o = document.createElement("div"); o.id = "nx-run";
    o.innerHTML = `<form class="nx-run-card" role="dialog" aria-label="Run"><div class="nx-run-h">${NX.icon("apps", 20)}<b>Run</b></div><p>Type the name of an app, a folder, a file or a website, and Nebulux OS will open it for you.</p><label class="nx-run-in"><span>Open:</span><input list="nx-run-l" autocomplete="off" spellcheck="false" aria-label="Open" value="${NX.esc(hist[0] || "")}"></label><datalist id="nx-run-l">${[...hist, ...Object.keys(NX.apps).filter((id) => !NX.apps[id].hidden).map((id) => NX.apps[id].name).filter((n) => n && !hist.includes(n)).sort()].map((h) => `<option value="${NX.esc(h)}">`).join("")}</datalist><p class="nx-run-msg" role="alert"></p><div class="nx-run-b"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">OK</button></div></form>`;
    document.body.appendChild(o); const i = o.querySelector("input"), msg = o.querySelector(".nx-run-msg"), close = () => o.remove();
    setTimeout(() => { i.focus(); i.select(); }, 20);
    o.querySelector("[data-x]").onclick = close;
    o.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
    o.addEventListener("pointerdown", (e) => { if (e.target === o) close(); });
    o.querySelector("form").onsubmit = async (e) => {
      e.preventDefault(); let v = i.value.trim(); if (!v) return;
      let done = false;
      const app = /[\/\.:]/.test(v) && !ALIAS[v.toLowerCase()] ? null : findApp(v);
      if (app) { NX.open(app); done = true; }
      else if (v === "~" || v.startsWith("~/") || v.startsWith("/") || /^[a-z]:[\/]/i.test(v)) {
        if (v.startsWith("~")) { const home = (await NX.fs.places()).home || "/"; v = v === "~" ? home : home.replace(/[\/]$/, "") + v.slice(1); }
        done = await openPath(v);
      }
      else if (/^https?:\/\//i.test(v) || /^([\w-]+\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(v)) done = NX.searchWeb(v) !== false;
      if (!done) { msg.textContent = "Nebulux OS can't find " + v + ". Make sure you typed the name correctly, then try again."; i.select(); return; }
      NX.setData("run-hist", [i.value.trim(), ...hist.filter((h) => h !== i.value.trim())].slice(0, 10)); close();
    };
  };
})();

// ---------- Project (Nebulux + P): pick how a plugged-in TV or monitor is used, like Windows ----------
(function () {
  const MODES = [["internal", "This screen only", "display"], ["mirror", "Duplicate", "cast"], ["extend", "Extend", "extend"], ["external", "Second screen only", "tv"]];
  NX.project = async () => {
    if (!NX.me) return; let o = document.getElementById("nx-proj"); if (o) { o.remove(); return; }
    o = document.createElement("div"); o.id = "nx-proj";
    o.innerHTML = `<div class="nx-proj-card" role="dialog" aria-label="Project"><b>Project</b><div class="nx-proj-list"><p class="nx-proj-note">Looking for screens...</p></div><button class="nx-proj-set" type="button">Display settings</button></div>`;
    document.body.appendChild(o);
    const close = () => o.remove(), list = o.querySelector(".nx-proj-list");
    o.addEventListener("pointerdown", (e) => { if (e.target === o) close(); });
    o.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } if (e.key === "ArrowDown" || e.key === "ArrowUp") { const L = [...o.querySelectorAll("button:not([disabled])")], i = L.indexOf(document.activeElement); e.preventDefault(); const n = L[(i + (e.key === "ArrowDown" ? 1 : -1) + L.length) % L.length]; if (n) n.focus(); } });
    o.querySelector(".nx-proj-set").onclick = () => { close(); NX.open("settings", { page: "system" }); };
    if (!NX.native) { list.innerHTML = `<p class="nx-proj-note">TVs and monitors work when Nebulux OS runs from the USB.</p>`; o.querySelector(".nx-proj-set").focus(); return; }
    const draw = (d) => {
      if (!document.body.contains(o)) return;
      if (!d.ext) { list.innerHTML = `<p class="nx-proj-note">No TV or monitor is plugged in. Plug one into the HDMI port, then press Detect.</p><button class="nx-proj-m" data-detect type="button">${NX.icon("reload", 20)}<span>Detect</span></button>`;
        list.querySelector("[data-detect]").onclick = () => { list.innerHTML = `<p class="nx-proj-note">Looking for screens...</p>`; NX.api("POST", "/display/get", { probe: true }).then(draw).catch((e) => { list.innerHTML = `<p class="nx-proj-note">${NX.esc(e.message)}</p>`; }); };
        list.querySelector("button").focus(); return; }
      list.innerHTML = MODES.map(([k, l, ic]) => `<button class="nx-proj-m ${d.mode === k ? "on" : ""}" data-m="${k}" type="button" aria-pressed="${d.mode === k}">${NX.icon(ic, 22)}<span>${l}</span></button>`).join("");
      list.querySelectorAll("[data-m]").forEach((b) => (b.onclick = async () => {
        list.querySelectorAll("button").forEach((x) => (x.disabled = true));
        try { const r = await NX.api("POST", "/display/set", { mode: b.dataset.m, side: NX.data("tv-side", "right") }); NX.setData("tv-mode", b.dataset.m); NX.dupNow = !!(r && r.ext) && r.mode === "mirror"; close(); NX.toast(b.dataset.m === "extend" ? "The second screen gives you extra room. Nebulux + Shift + Left or Right moves an app there." : b.dataset.m === "mirror" ? "The TV shows the same picture." : b.dataset.m === "external" ? "Nebulux OS shows on the TV only." : "Nebulux OS shows on this screen only."); return r; }
        catch (e) { NX.toast(e.message); list.querySelectorAll("button").forEach((x) => (x.disabled = false)); }
      }));
      (list.querySelector(".on") || list.querySelector("button")).focus();
    };
    try { draw(await NX.api("POST", "/display/get", { probe: true })); } catch (e) { list.innerHTML = `<p class="nx-proj-note">${NX.esc(e.message)}</p>`; }
  };
})();
