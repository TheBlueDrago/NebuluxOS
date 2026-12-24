// Nebulux OS 4.10.1: Live captions. Nebulux + Ctrl + L (or Quick Settings, or Settings > Accessibility) shows what is
// said in anything the computer plays (videos, calls, podcasts) as text, made on this computer with no internet.
// The captions sit at the top or bottom of the screen, or float; over an app they show in the small window in front.
"use strict";
(function () {
  const NX = window.NX; if (!NX) return;
  let box = null, on = false, lines = [], part = "", tr = new Map(), trWarned = false;
  // 5.0.8: captions can be shown in another language. Each finished line is translated when the computer is online.
  const LANGS = [["es", "Spanish"], ["fr", "French"], ["de", "German"], ["pt", "Portuguese"], ["it", "Italian"], ["nl", "Dutch"], ["hi", "Hindi"], ["zh-CN", "Chinese"], ["ja", "Japanese"], ["ko", "Korean"], ["ar", "Arabic"], ["ru", "Russian"], ["tr", "Turkish"], ["vi", "Vietnamese"]];
  const tlang = () => { const c = NX.prefs().captionsTo || ""; return LANGS.some((l) => l[0] === c) ? c : ""; }, tname = () => (LANGS.find((l) => l[0] === tlang()) || [, ""])[1];
  const trLine = (l) => { const to = tlang(); if (!to || tr.has(to + "|" + l)) return;
    if (tr.size > 200) for (const k of [...tr.keys()]) if (!lines.some((x) => k.endsWith("|" + x))) tr.delete(k); // only the lines still on screen are kept
    if (!NX.translate || (NX.netOK && !NX.netOK())) { if (!trWarned) { trWarned = true; NX.toast("Live captions can't be translated without the internet, so they show in English for now."); } return; }
    tr.set(to + "|" + l, null); NX.translate(l, "en", to).then((t) => { tr.set(to + "|" + l, t || l); text(); }).catch(() => { tr.delete(to + "|" + l); if (!trWarned) { trWarned = true; NX.toast("Live captions can't be translated right now, so they show in English."); } }); };
  const shown = (l) => { const to = tlang(), t = to && tr.get(to + "|" + l); return t || l; };
  const pos = () => NX.data("captions-pos", "top"), clean = () => NX.prefs().captionsClean !== false;
  const ic = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const CC = '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M10.500 10.200a2.200 2.200 0 1 0 0 3.600M16.500 10.200a2.200 2.200 0 1 0 0 3.600"/>';
  const GEAR = '<circle cx="12" cy="12" r="3"/><path d="M19.400 15a1.700 1.700 0 0 0 .3 1.800l.1.1a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.800-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.800.3l-.1.1a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.800 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.800l-.1-.1a2 2 0 1 1 2.800-2.800l.1.1a1.700 1.700 0 0 0 1.800.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.800-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.1a1.700 1.700 0 0 0-.3 1.800V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/>';
  function text() {
    if (!box) return; const t = box.querySelector(".lc-text");
    if (!on) { t.innerHTML = `<span class="lc-wait">${box.dataset.err ? NX.esc(box.dataset.err) : "Starting Live captions..."}</span>`; return; }
    const all = [...lines.map(shown), part].filter(Boolean), to = box.querySelector(".lc-to"); if (to) to.textContent = tname() ? "In " + tname() : "";
    t.innerHTML = all.length ? all.slice(-3).map((l, i, a) => `<span class="${i === a.length - 1 && part ? "lc-now" : ""}">${NX.esc(l)}</span>`).join(" ") : `<span class="lc-wait">Ready to caption. Play something with talking in it.</span>`;
    t.scrollTop = t.scrollHeight;
    if (NX.xfront && NX.popBar) NX.popBar(box, 8000, () => {});
  }
  function draw() {
    if (!box) {
      box = document.createElement("div"); box.id = "lc-bar"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "Live captions"); box.setAttribute("aria-live", "off");
      box.innerHTML = `<div class="lc-head"><span class="lc-cc">${ic(CC)}</span><b>Live captions</b><small class="lc-to"></small><span class="lc-sp"></span><button type="button" class="lc-btn" data-lc="set" aria-label="Live captions settings">${ic(GEAR)}</button><button type="button" class="lc-btn" data-lc="x" aria-label="Close Live captions">${NX.icon ? NX.icon("close", 14) : "x"}</button></div><div class="lc-text"></div>`;
      box.addEventListener("mousedown", (e) => { if (!e.target.closest("button")) e.preventDefault(); });
      box.querySelector("[data-lc=x]").onclick = () => close();
      box.querySelector("[data-lc=set]").onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, [
        ["At the top of the screen", () => { NX.setData("captions-pos", "top"); place(); }, pos() === "top" ? "check" : "blank"],
        ["At the bottom of the screen", () => { NX.setData("captions-pos", "bottom"); place(); }, pos() === "bottom" ? "check" : "blank"],
        ["", null],
        ["Hide swear words", () => { NX.setPref("captionsClean", !clean()); restart(); }, clean() ? "check" : "blank"],
        ["Translate into", [["Off (English)", () => { NX.setPref("captionsTo", ""); text(); }, tlang() ? "blank" : "check"], ["", null], ...LANGS.map(([c, n]) => [n, () => { NX.setPref("captionsTo", c); trWarned = false; lines.forEach(trLine); text(); }, tlang() === c ? "check" : "blank"])], "globe"],
        ["Clear the captions", () => { lines = []; part = ""; tr.clear(); text(); }, "blank"]]); };
      document.body.appendChild(box); place(); requestAnimationFrame(() => box && box.classList.add("in"));
    }
    text();
  }
  function place() { if (box) box.dataset.pos = pos(); }
  async function begin() {
    lines = []; part = ""; on = false; if (box) delete box.dataset.err; draw();
    try { await NX.api("POST", "/captions/start", { clean: clean() }); } catch (e) { if (box) { box.dataset.err = e.message; text(); } }
  }
  async function restart() { await NX.api("POST", "/captions/stop").catch(() => {}); on = false; if (box) begin(); }
  function close() { NX.api("POST", "/captions/stop").catch(() => {}); on = false; if (box) { box.remove(); box = null; } NX.setData("captions-on", false); document.dispatchEvent(new CustomEvent("nx:captions", { detail: false })); }
  function open() { if (box) return; NX.setData("captions-on", true); begin(); document.dispatchEvent(new CustomEvent("nx:captions", { detail: true })); }
  const toggle = () => (box ? close() : open());
  NX.capEvent = (d) => {
    if (!box) return;
    if (d.error) { on = false; box.dataset.err = d.error; text(); return; }
    if (d.on === true) { on = true; text(); return; }
    if (d.on === false) { on = false; if (!box.dataset.err) box.dataset.err = "Live captions stopped. Close and open them to start again."; text(); return; }
    if (d.partial != null) { part = d.partial; text(); return; }
    if (d.text != null) { if (d.text) { const l = /[.?!]$/.test(d.text) ? d.text : d.text + "."; lines.push(l); trLine(l); } lines = lines.slice(-20); part = ""; text(); }
  };
  NX.liveCaptions = { open, close, toggle, restart, isOn: () => !!box };
  addEventListener("keydown", (e) => { if (NX.meta(e) && e.ctrlKey && !e.altKey && !e.shiftKey && /^l$/i.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); if (NX.metaUsed) NX.metaUsed(); toggle(); } }, true);
  document.addEventListener("nx:key", (e) => { if (e.detail === "captions") toggle(); });
  // they come back after signing in if they were on
  document.addEventListener("nx:signin", () => { if (NX.data("captions-on", false) && !box) setTimeout(open, 1200); });
  const L = document.getElementById("lock"); if (L) new MutationObserver(() => { if (!NX.me && box) { NX.api("POST", "/captions/stop").catch(() => {}); on = false; box.remove(); box = null; } }).observe(L, { attributes: true, attributeFilter: ["hidden"] });
})();
