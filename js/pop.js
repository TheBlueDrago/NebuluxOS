// The small window that shows messages, volume and brightness in front of apps: it draws what js/pops.js sends.
"use strict";
(function () {
  const box = document.getElementById("pop"), ch = new BroadcastChannel("nx-pop"); let id = 0;
  ch.onmessage = (e) => { const d = e.data || {}; if (typeof d.html !== "string") return; const root = document.documentElement, k = d.look || {}; root.dataset.theme = k.theme || "dark"; if (k.ct) root.dataset.ct = k.ct; else delete root.dataset.ct; root.className = k.cls || ""; root.style.cssText = k.css || ""; id = d.id || 0; box.innerHTML = d.html; };
  // a click, and on which button (b). Not from "click": a card that counts down is drawn again every second, and a click on a button
  // that was replaced between pressing and letting go never comes
  let down = null; const which = (e) => { const b = e.target.closest && e.target.closest("button"); return b ? [...box.querySelectorAll("button")].indexOf(b) : -1; };
  document.addEventListener("pointerdown", (e) => { down = e.button === 0 ? which(e) : null; });
  const send = (b) => { if (id) ch.postMessage({ click: id, b }); id = 0; };
  document.addEventListener("pointerup", (e) => { const b = down; down = null; if (b !== null && which(e) === b) send(b); });
  document.addEventListener("click", (e) => { if (!e.detail) send(which(e)); }); // (pressed by a screen reader, without a pointer)
  for (const n of ["contextmenu", "dragstart", "keydown"]) addEventListener(n, (e) => e.preventDefault(), true); // nothing to type here, and no key may close or reload it
  ch.postMessage({ hello: 1 });
})();
