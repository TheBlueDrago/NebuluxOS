// The second screen (Extend): shows the background and a taskbar, and passes clicks to the main screen.
"use strict";
(function () {
  const $ = (id) => document.getElementById(id), ch = new BroadcastChannel("nx-second");
  ch.onmessage = (e) => { const d = e.data || {}; if (!("locked" in d)) return; const D = $("desktop"), root = document.documentElement;
    if (d.look) { const k = d.look; root.dataset.theme = k.theme; root.className = k.cls; root.style.cssText = k.css; D.className = k.desk; D.style.cssText = k.dcss; D.hidden = false; if (k.bg && k.bg !== "none") D.style.backgroundImage = k.bg; }
    if (typeof d.bar === "string") $("tb-apps").innerHTML = d.bar; $("tb-time").textContent = d.time || ""; $("tb-date").textContent = d.date || "";
    $("taskbar").hidden = !!d.locked; $("taskbar").style.display = d.locked ? "none" : ""; };
  document.addEventListener("click", (e) => { const a = e.target.closest("[data-app]"); if (a) return ch.postMessage({ app: a.dataset.app }); if (e.target.closest("#tb-start")) ch.postMessage({ start: 1 }); if (e.target.closest("#tb-clock")) ch.postMessage({ clock: 1 }); if (e.target.closest("#tb-showdesk")) ch.postMessage({ desk: 1 }); });
  addEventListener("contextmenu", (e) => e.preventDefault()); addEventListener("dragstart", (e) => e.preventDefault());
  addEventListener("keydown", (e) => e.preventDefault(), true); // this page has nothing to type in, and must not be closed or reloaded by a key
  addEventListener("pagehide", () => ch.postMessage({ bye: 1 }));
  ch.postMessage({ hello: 1 }); setInterval(() => ch.postMessage({ hello: 0 }), 60000);
})();
