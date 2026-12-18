// Nebulux OS 4.10.1: touchpad gestures (the swipes come from system/helper/gestures.js)
//   three fingers up      every window (Task View); after showing the desktop, the windows come back
//   three fingers down    the desktop; with Task View open, closes it
//   three fingers left or right   the app used before
//   four fingers left or right    the next or the previous desktop
// Settings > Bluetooth & devices > Touchpad turns them off (pref "gestures").
"use strict";
(function () {
  const NX = window.NX; let deskAt = 0;
  const key = (k) => document.dispatchEvent(new CustomEvent("nx:key", { detail: k }));
  const locked = () => { const L = document.querySelector("#lock"); return !NX.me || (L && !L.hidden); };
  NX.gestureEvent = (g) => {
    if (!g || locked() || NX.prefs().gestures === false) return;
    const tv = document.querySelector("#taskview"), tvOpen = tv && !tv.hidden;
    if (g.dir === "up") { if (deskAt && Date.now() - deskAt < 120000) { deskAt = 0; key("desk"); } else if (!tvOpen) key("tview"); return; }
    if (g.dir === "down") { if (tvOpen) { NX.taskView(); return; } if (!deskAt) { deskAt = Date.now(); key("desk"); } return; }
    deskAt = 0;
    if (g.fingers >= 4) key(g.dir === "left" ? "desk-next" : "desk-prev");
    else key("alttab");
  };
  // the reader runs while gestures are on
  const sync = () => { if (NX.native) NX.api("POST", "/gestures", { on: NX.prefs().gestures !== false }).catch(() => {}); };
  document.addEventListener("nx:signin", sync);
  document.addEventListener("nx:prefs", (e) => { if (e.detail === "gestures") sync(); });
  // any click or key means the windows shown by "three fingers down" stay where they are
  addEventListener("pointerdown", () => { deskAt = 0; }, { capture: true, passive: true });
})();
