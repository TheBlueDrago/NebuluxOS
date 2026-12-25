// The on-screen keyboard in a window of its own (4.9), for typing into apps: it draws the same keys as the one in Nebulux
// OS's own windows (app-44.js) and says which one was pressed. The system helper types it into the app in front.
"use strict";
(function () {
  const el = document.querySelector(".nx-osk"), ch = new BroadcastChannel("nx-osk"); let shift = false, caps = false, sym = false, rep = 0;
  const ROWS = [["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm,."], ["!@#$%^&*()", "-_=+[]{}\\|", ";:'\",.<>/", "?`~\u00b0\u20ac\u00a3"]], esc = (s) => s.replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const draw = () => {
    const R = ROWS[sym ? 1 : 0], up = (shift || caps) && !sym, row = (s, a, b) => `<div class="ok-row">${a || ""}${[...s].map((c) => `<button data-k="${esc(c)}">${esc(up ? c.toUpperCase() : c)}</button>`).join("")}${b || ""}</div>`;
    el.innerHTML = `<div class="ok-bar"><div class="ok-sug" role="toolbar" aria-label="Text suggestions"></div><span>On-screen keyboard</span><button class="wb" data-k="close" aria-label="Close the keyboard" title="Close">&times;</button></div>` + row(R[0], "", `<button class="ok-w2" data-k="bs" aria-label="Backspace">&larr;</button>`) + row(R[1]) +
      row(R[2], `<button class="ok-w2 ${caps ? "on" : ""}" data-k="caps" aria-label="Caps Lock" aria-pressed="${caps}">Caps</button>`, `<button class="ok-w2" data-k="enter" aria-label="Enter">Enter</button>`) +
      row(R[3], `<button class="ok-w2 ${shift ? "on" : ""}" data-k="shift" aria-label="Shift" aria-pressed="${shift}">Shift</button>`, `<button class="ok-w1" data-k="left" aria-label="Left">&lsaquo;</button><button class="ok-w1" data-k="right" aria-label="Right">&rsaquo;</button>`) +
      `<div class="ok-row"><button class="ok-w2 ${sym ? "on" : ""}" data-k="sym" aria-label="Symbols">${sym ? "abc" : "&amp;123"}</button><button class="ok-space" data-k="space" aria-label="Space">Space</button><button class="ok-w2" data-k="tab" aria-label="Tab">Tab</button><button class="ok-w2" data-k="close" aria-label="Hide the keyboard">Hide</button></div>`;
    strip();
  };
  const press = (k) => {
    if (k === "shift") { shift = !shift; return draw(); } if (k === "caps") { caps = !caps; shift = false; return draw(); } if (k === "sym") { sym = !sym; return draw(); }
    if (k.length > 1) return ch.postMessage({ key: k });
    ch.postMessage({ text: (shift || caps) && !sym ? k.toUpperCase() : k }); if (shift) { shift = false; draw(); }
  };
  const stop = () => { clearTimeout(rep); clearInterval(rep); };
  el.addEventListener("pointerdown", (e) => { e.preventDefault(); const b = e.target.closest("[data-k]"); if (!b) return; const k = b.dataset.k; b.classList.add("down"); setTimeout(() => b.classList.remove("down"), 120); press(k); stop(); if (/^(bs|left|right)$/.test(k)) rep = setTimeout(() => { rep = setInterval(() => press(k), 90); }, 450); });
  for (const n of ["pointerup", "pointercancel", "pointerleave"]) addEventListener(n, stop);
  for (const n of ["contextmenu", "dragstart", "keydown"]) addEventListener(n, (e) => e.preventDefault(), true);
  // 5.0.0: text suggestions for the word being typed (Nebulux OS works them out and types the one you tap)
  let sug = []; const strip = () => { const b = el.querySelector(".ok-sug"); if (!b) return; el.classList.toggle("has-sug", sug.length > 0); b.innerHTML = sug.map((w) => `<button type="button" data-sug="${esc(w)}" aria-label="Type ${esc(w)}">${esc(w)}</button>`).join(""); };
  el.addEventListener("pointerdown", (e) => { const s = e.target.closest("[data-sug]"); if (s) { e.preventDefault(); e.stopImmediatePropagation(); ch.postMessage({ pick: s.dataset.sug }); } }, true);
  ch.onmessage = (e) => { if (e.data && Array.isArray(e.data.sug)) { sug = e.data.sug.slice(0, 3).map(String); strip(); return; } const k = e.data && e.data.look; if (k) { const r = document.documentElement; r.dataset.theme = k.theme || "dark"; if (k.ct) r.dataset.ct = k.ct; else delete r.dataset.ct; r.className = k.cls || ""; r.style.cssText = k.css || ""; shift = caps = sym = false; draw(); } };
  draw(); ch.postMessage({ hello: 1 });
})();
