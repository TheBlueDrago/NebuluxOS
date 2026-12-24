// Nebulux OS: Settings > Accessibility > Text cursor.
// Text cursor indicator: a colored mark above and below the text cursor, so it is easy to find in any text box.
// Text cursor thickness: a wider cursor drawn over the thin one (1 = the normal one).
// Works in text boxes (input, textarea) and in anything you can type into (contenteditable), in every app.
// Prefs: caretInd (on/off), caretColor ("accent" or a color), caretSize (1 to 6).
"use strict";
(function () {
  const NX = window.NX; if (!NX) return;
  let box = null, bar = null, on = false, size = 1, color = "", timer = 0, last = "", who = null;
  const TYPES = /^(text|search|url|tel|email|password|)$/i;
  const prefs = () => { who = NX.me ? NX.me.id : null; const p = NX.me ? NX.prefs() : {}; on = !!p.caretInd; size = Math.max(1, Math.min(6, +p.caretSize || 1)); const c = p.caretColor || "accent"; color = c === "accent" ? "var(--accent)" : c; };
  const want = () => { if ((NX.me ? NX.me.id : null) !== who) prefs(); return NX.me && (on || size > 1); };
  function els() {
    if (box) return; box = document.createElement("div"); box.className = "nx-caretind"; box.setAttribute("aria-hidden", "true"); box.innerHTML = "<i></i><i></i>";
    bar = document.createElement("div"); bar.className = "nx-caretbar"; bar.setAttribute("aria-hidden", "true"); document.body.append(box, bar);
  }
  // where the text cursor is in a text box: a copy of the box, off screen, with the text up to the cursor
  function fieldCaret(el) {
    let at; try { at = el.selectionStart; if (at == null || el.selectionEnd !== at) return null; } catch (e) { return null; }
    const cs = getComputedStyle(el), m = document.createElement("div"), area = el.tagName === "TEXTAREA";
    for (const k of ["boxSizing", "width", "height", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderStyle", "fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "lineHeight", "textTransform", "textIndent", "tabSize", "wordSpacing", "textAlign"]) m.style[k] = cs[k];
    Object.assign(m.style, { position: "fixed", left: "-9999px", top: "0", visibility: "hidden", overflow: "hidden", whiteSpace: area ? "pre-wrap" : "pre", overflowWrap: area ? "break-word" : "normal" });
    if (!area) m.style.height = "auto";
    const v = el.type === "password" ? "\u2022".repeat(el.value.length) : el.value; m.textContent = v.slice(0, at); const s = document.createElement("span"); s.textContent = v.slice(at) || "."; m.appendChild(s); document.body.appendChild(m);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25, r = el.getBoundingClientRect(), x = r.left + s.offsetLeft - el.scrollLeft, y = r.top + s.offsetTop - el.scrollTop + (area ? 0 : (r.height - lh) / 2 - parseFloat(cs.paddingTop) - parseFloat(cs.borderTopWidth));
    m.remove();
    if (!area) { const top = r.top + (r.height - lh) / 2; return { x: Math.min(Math.max(x, r.left + 1), r.right - 2), y: top, h: lh }; }
    if (y < r.top - 2 || y + lh > r.bottom + 2) return null; // scrolled out of view
    return { x, y, h: lh };
  }
  function editCaret() {
    const sel = getSelection(); if (!sel || !sel.rangeCount || !sel.isCollapsed) return null; const rg = sel.getRangeAt(0); let r = rg.getClientRects()[0] || rg.getBoundingClientRect();
    if (!r || (!r.height && !r.width && !r.top)) { const n = rg.startContainer.nodeType === 1 ? rg.startContainer : rg.startContainer.parentElement; if (!n) return null; const b = n.getBoundingClientRect(), cs = getComputedStyle(n); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.25; return { x: b.left + parseFloat(cs.paddingLeft || 0), y: b.top + parseFloat(cs.paddingTop || 0), h: lh }; }
    return { x: r.left, y: r.top, h: r.height || 16 };
  }
  function where() {
    const el = document.activeElement; if (!el || el === document.body || el.classList.contains("win-body")) return null;
    if (el.closest && el.closest("[data-nocaret], .xterm, .tm-screen")) return null;
    const cs = getComputedStyle(el); if (+cs.opacity < 0.2 || cs.visibility === "hidden" || el.offsetWidth < 8 || el.offsetHeight < 8) return null;
    let c = null; if (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && TYPES.test(el.type))) { if (el.readOnly || el.disabled) return null; c = fieldCaret(el); } else if (el.isContentEditable) c = editCaret();
    if (c) c.col = cs.caretColor && cs.caretColor !== "auto" && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.caretColor) ? cs.caretColor : cs.color; return c;
    return null;
  }
  function draw() {
    timer = 0; if (!want()) { if (box) box.hidden = bar.hidden = true; last = ""; return; } els();
    const c = where(); if (!c || !(c.h > 0)) { box.hidden = bar.hidden = true; last = ""; return; }
    const k = [Math.round(c.x), Math.round(c.y), Math.round(c.h), size, on, color].join(); if (k === last && !box.hidden === on) return; last = k;
    const d = Math.max(7, Math.round(c.h * 0.42));
    box.hidden = !on; if (on) { Object.assign(box.style, { left: c.x + "px", top: c.y + "px", height: c.h + "px" }); box.style.setProperty("--ci", color); box.style.setProperty("--cs", d + "px"); }
    bar.hidden = size < 2; if (size > 1) { Object.assign(bar.style, { left: c.x - Math.floor(size / 2) + "px", top: c.y + "px", width: size + "px", height: c.h + "px" }); bar.style.background = c.col || "currentColor"; bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = ""; }
  }
  const soon = () => { if (!timer) timer = requestAnimationFrame(draw); };
  for (const ev of ["selectionchange", "focusin", "focusout", "input", "keyup", "pointerup"]) document.addEventListener(ev, soon, true);
  addEventListener("scroll", soon, true); addEventListener("resize", soon);
  // windows move and grow: keep up while the indicator is showing
  setInterval(() => { if (want() && document.activeElement && document.activeElement !== document.body) soon(); }, 400);
  document.addEventListener("nx:prefs", (e) => { if (!e.detail || /^caret/.test(e.detail)) { prefs(); last = ""; soon(); } });
  prefs(); NX.caretInd = { where, draw, refresh: () => { prefs(); last = ""; draw(); } };
})();
