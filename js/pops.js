// Messages, volume and brightness in front of apps (4.9): while an app covers Nebulux OS, they also show in a small
// window of their own (pop.html), in the same place. The system helper brings it in front and puts it away.
"use strict";
(function () {
  if (!NX.native || typeof BroadcastChannel !== "function") return;
  const ch = new BroadcastChannel("nx-pop"), acts = new Map(), api = (p, b) => NX.api("POST", p, b || {}).catch(() => ({})); let n = 0, on = "", off = 0;
  const hide = () => { clearTimeout(off); if (on) { on = ""; api("/pop", { on: false }); } };
  function show(el, kind, ms, act) {
    if (!NX.me || !NX.xfront || !el) return; const r = el.getBoundingClientRect(), k = devicePixelRatio || 1, root = document.documentElement, id = ++n; acts.clear(); if (act) acts.set(id, act);
    const c = el.cloneNode(true); c.classList.remove("out"); c.hidden = false; ch.postMessage({ html: c.outerHTML, id, look: { theme: root.dataset.theme, cls: root.className, css: root.style.cssText.replace(/--wall:[^;]*;?/, "") } });
    const w = Math.ceil((el.offsetWidth || r.width) * k), h = Math.ceil((el.offsetHeight || r.height) * k), key = kind + w + "x" + h; if (on !== key) { on = key; api("/pop", { on: true, kind, w, h }); } clearTimeout(off); off = setTimeout(hide, ms);
  }
  const toast = NX.toast; NX.toast = (text, act) => { toast(text, act); if (!NX.me || NX.prefs().dnd || !NX.xfront) return; const go = typeof act === "function" ? act : null; show(document.querySelector("#toasts .toast:last-child"), "msg", Math.max(3.2, +NX.prefs().toastSecs || 3.2) * 1000, go); };
  NX.popEl = (el, ms, act) => show(el, "msg", ms, act);
  NX.onOsd = (el) => show(el, "bar", 1400);
  ch.onmessage = (e) => { const d = e.data || {}; if (!d.click) return; hide(); const f = acts.get(d.click); acts.clear(); if (f && NX.me) { try { f(); } catch (x) { /* fine */ } } else if (NX.xfront) NX.realFocus(NX.xfront); };
  document.addEventListener("nx:signin", () => setTimeout(() => { if (NX.me) api("/pop/ready"); }, 500)); // (the window is made once, behind everything)
  const L = document.getElementById("lock"); if (L) new MutationObserver(() => { if (!NX.me) hide(); }).observe(L, { attributes: true, attributeFilter: ["hidden"] });
})();
