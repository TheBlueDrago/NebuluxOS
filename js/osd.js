// The laptop's own keys: volume up and down, mute, and brightness up and down (the window manager catches them on
// the real computer), with a small indicator above the taskbar. Nebulux + 1 to 9 opens the apps on the taskbar.
"use strict";
(function () {
  let osdT = 0, unmuteTo = 0, micMuted = false;
  // a message instead of a bar (the microphone key)
  function osdText(icon, text) {
    let el = document.getElementById("osd"); if (!el) { el = document.createElement("div"); el.id = "osd"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.innerHTML = `${NX.icon(icon, 20)}<b class="osd-t">${NX.esc(text)}</b>`; el.hidden = false; if (NX.onOsd) NX.onOsd(el); el.classList.remove("out"); clearTimeout(osdT); osdT = setTimeout(() => { el.classList.add("out"); setTimeout(() => (el.hidden = true), 250); }, 1400);
  }
  function osd(kind, value) {
    let el = document.getElementById("osd");
    if (!el) { el = document.createElement("div"); el.id = "osd"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    const icon = kind === "bright" ? "sun" : value === 0 ? "mute" : "volume";
    el.innerHTML = `${NX.icon(icon, 20)}<span class="osd-bar"><i style="width:${Math.max(0, Math.min(100, value))}%"></i></span><b>${Math.round(value)}</b>`;
    el.hidden = false; el.classList.remove("out"); if (NX.onOsd) NX.onOsd(el); clearTimeout(osdT); osdT = setTimeout(() => { el.classList.add("out"); setTimeout(() => (el.hidden = true), 250); }, 1400);
  }
  function key(k) {
    if (!NX.me) return; const p = NX.prefs();
    if (k === "vol-up" || k === "vol-down") { const v = Math.max(0, Math.min(100, (p.volume || 0) + (k === "vol-up" ? 5 : -5))); NX.setPref("volume", v); osd("vol", v); }
    if (k === "mute") { if (p.volume > 0) { unmuteTo = p.volume; NX.setPref("volume", 0); osd("vol", 0); } else { const v = unmuteTo || 50; NX.setPref("volume", v); osd("vol", v); } }
    if (k === "bright-up" || k === "bright-down") { const v = Math.max(30, Math.min(100, (p.brightness || 100) + (k === "bright-up" ? 10 : -10))); NX.setPref("brightness", v); osd("bright", v); }
    if (k === "mic-mute") { micMuted = !micMuted; if (NX.native) NX.api("POST", "/mic", { mute: micMuted }).catch(() => {}); osdText(micMuted ? "mic-off" : "mic", micMuted ? "Microphone off" : "Microphone on"); }
    const m = /^app-([1-9])$/.exec(k); if (m) { const b = document.querySelectorAll("#tb-apps .tb-app")[+m[1] - 1]; if (b) b.click(); }
  }
  document.addEventListener("nx:key", (e) => key(e.detail || ""));
  // in a browser tab: Nebulux + 1 to 9
  addEventListener("keydown", (e) => { if (NX.me && NX.meta(e) && !e.ctrlKey && !e.altKey && /^[1-9]$/.test(e.key)) { e.preventDefault(); key("app-" + e.key); } });
  // the mouse wheel over the speaker on the taskbar turns the volume up and down (5.1)
  { const q = document.getElementById("tb-qs"); let acc = 0; if (q) q.addEventListener("wheel", (e) => { if (!NX.me || e.ctrlKey || !e.deltaY) return; e.preventDefault(); if (acc * e.deltaY < 0) acc = 0; acc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; const n = Math.trunc(acc / 50); if (!n) return; acc -= n * 50; const v = Math.max(0, Math.min(100, (NX.prefs().volume || 0) - n * 2)); NX.setPref("volume", v); osd("vol", v); }, { passive: false }); }
  // 5.1: cards in the corner (a drive was plugged in, a screenshot, "pick up where you left off") stand on top of each other, and messages show above them
  const cards = []; let cardT = 0;
  const lay = () => { for (let i = cards.length; i--; ) if (!cards[i].isConnected || cards[i].classList.contains("out")) cards.splice(i, 1); let y = 0; for (const c of cards) { c.style.marginBottom = y ? y + "px" : ""; y += c.offsetHeight + 10; } const R = document.documentElement.style; if (y) R.setProperty("--ag", y + "px"); else { R.removeProperty("--ag"); clearInterval(cardT); cardT = 0; } };
  NX.corner = (c) => { cards.push(c); lay(); if (!cardT) cardT = setInterval(lay, 250); };
  NX.osd = osd; NX.osdText = osdText; NX.hwKey = key; NX.micMuted = () => micMuted;
})();
