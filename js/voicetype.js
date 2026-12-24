// Nebulux OS 4.10.0: Voice typing. Nebulux + H (or the microphone on the on-screen keyboard bar) listens, and what you
// say is typed where the text cursor is: in Nebulux OS's own apps, web apps and Windows programs. It all stays on this
// computer. Say "period", "comma", "question mark" or "new line" for those.
"use strict";
(function () {
  const NX = window.NX; if (!NX) return;
  let bar = null, target = null, outside = false, on = false, typed = "", hideT = 0;
  const MIC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/></svg>';
  const editable = (el) => !!el && ((el.tagName === "TEXTAREA" && !el.readOnly && !el.disabled) || (el.tagName === "INPUT" && /^(text|search|email|url|tel|)$/i.test(el.type || "") && !el.readOnly && !el.disabled) || el.isContentEditable);
  const deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  function draw(state, words) {
    if (!bar) {
      bar = document.createElement("div"); bar.id = "vt-bar"; bar.setAttribute("role", "status"); bar.setAttribute("aria-live", "polite");
      bar.innerHTML = `<button type="button" class="vt-mic" aria-label="Voice typing: start or stop listening">${MIC}</button><span class="vt-txt"></span><button type="button" class="vt-x" aria-label="Close voice typing">${NX.icon ? NX.icon("close", 14) : "x"}</button>`;
      bar.addEventListener("mousedown", (e) => e.preventDefault()); // the text cursor stays where it was
      bar.querySelector(".vt-mic").onclick = () => (on ? stop() : listen());
      bar.querySelector(".vt-x").onclick = () => close();
      document.body.appendChild(bar); requestAnimationFrame(() => bar && bar.classList.add("in"));
    }
    clearTimeout(hideT); bar.dataset.state = state;
    bar.querySelector(".vt-txt").textContent = words != null ? words : state === "on" ? "Listening..." : state === "wait" ? "Starting..." : state === "pick" ? "Click where you want to type, then press Nebulux + H" : "Voice typing is off. Click the microphone to listen";
    if (outside && NX.popEl) NX.popEl(bar, 15000, () => close());
  }
  function close() { if (on) NX.api("POST", "/voicetype/stop").catch(() => {}); on = false; clearTimeout(hideT); if (bar) { bar.remove(); bar = null; } target = null; }
  async function listen() {
    draw("wait");
    try { await NX.api("POST", "/voicetype/start", { clean: NX.prefs().captionsClean !== false }); on = true; } catch (e) { draw("off", e.message); return; }
  }
  function stop() { NX.api("POST", "/voicetype/stop").catch(() => {}); on = false; draw("off"); }
  function start() {
    outside = !!NX.xfront; target = null; typed = "";
    if (!outside) { const a = deepActive(); if (editable(a)) target = a; }
    if (!outside && !target) { draw("pick"); hideT = setTimeout(close, 6000); return; }
    listen();
  }
  const toggle = () => (bar ? close() : start());
  // puts the words where the cursor is, with a space before them when they follow other words
  function put(text) {
    if (!text) return;
    if (outside) { const t = (typed && !/[\s\n]$/.test(typed) && !/^[.,?!\n]/.test(text) ? " " : "") + text; typed += t; NX.api("POST", "/voicetype/type", { text: t }).catch(() => {}); return; }
    const el = target; if (!el || !document.contains(el)) return; if (document.activeElement !== el) el.focus();
    let before = "";
    if (el.isContentEditable) { const s = getSelection(); if (s.rangeCount) { const r = s.getRangeAt(0).cloneRange(); r.collapse(true); r.setStart(el, 0); before = r.toString(); } }
    else before = el.value.slice(0, el.selectionStart || 0);
    if (!before.trim() || /[.?!]\s*$/.test(before)) text = text.charAt(0).toUpperCase() + text.slice(1);
    const t = (before && !/\s$/.test(before) && !/^[.,?!\n]/.test(text) ? " " : "") + text;
    if (el.isContentEditable) document.execCommand("insertText", false, t);
    else { const a = el.selectionStart, b = el.selectionEnd; el.setRangeText(t, a, b, "end"); el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: t })); }
  }
  NX.vtEvent = (d) => {
    if (!bar) return;
    if (d.error) { on = false; draw("off", d.error); return; }
    if (d.on === true) { on = true; draw("on"); return; }
    if (d.on === false) { if (on) { on = false; draw("off"); hideT = setTimeout(() => { if (bar && !on) close(); }, 4000); } return; }
    if (d.partial != null) { draw("on", d.partial || "Listening..."); return; }
    if (d.text != null) { put(d.text); draw("on", "Listening..."); }
  };
  NX.voiceType = { start, close, toggle, isOn: () => on, isOpen: () => !!bar };
  addEventListener("keydown", (e) => { if (NX.meta(e) && !e.ctrlKey && !e.altKey && !e.shiftKey && /^h$/i.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); if (NX.metaUsed) NX.metaUsed(); toggle(); } else if (bar && e.key === "Escape" && !e.defaultPrevented && document.activeElement === target) { close(); } }, true);
  document.addEventListener("nx:key", (e) => { if (e.detail === "voice") toggle(); });
  const L = document.getElementById("lock"); if (L) new MutationObserver(() => { if (!NX.me) close(); }).observe(L, { attributes: true, attributeFilter: ["hidden"] });
})();
