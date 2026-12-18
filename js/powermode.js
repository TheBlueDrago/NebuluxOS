// Nebulux OS 4.10.0: Power mode in Settings > System > Power, the way Windows has it, and Battery saver switches
// the computer to Best power efficiency while it is on (and back afterwards).
(function () {
  const NX = window.NX;
  const NAMES = { "power-saver": ["Best power efficiency", "Saves battery. The computer runs a little slower and cooler."], balanced: ["Balanced", "Fast when you need it, quiet when you don't."], performance: ["Best performance", "As fast as it goes. Uses more battery and the fan may get louder."] };
  const ORDER = ["power-saver", "balanced", "performance"];
  NX.powerModeName = (m) => (NAMES[m] || [m])[0];
  // the Settings row: three buttons, the modes this computer can't do are greyed out
  NX.powerFill = async (box) => {
    if (!box) return;
    let s; try { s = await NX.api("GET", "/power/mode"); } catch (e) { s = { has: false }; }
    if (!box.isConnected) return;
    if (!s.has) { box.innerHTML = `<small class="s-note">Power modes come with the Nebulux OS 4.10.0 USB.</small>`; return; }
    const draw = () => {
      box.innerHTML = `<div class="seg s-pmode" role="radiogroup" aria-label="Power mode">${ORDER.map((m) => { const can = s.modes.includes(m); return `<button type="button" role="radio" aria-checked="${s.mode === m}" data-pm="${m}" class="${s.mode === m ? "on" : ""}" ${can ? "" : "disabled"} title="${NX.esc(can ? NAMES[m][1] : "This computer doesn't have this mode")}">${NAMES[m][0]}</button>`; }).join("")}</div>
        <small class="s-pmnote">${NX.esc(s.degraded ? "Best performance is turned down for now (" + (s.degraded === "lap-detected" ? "the computer is on your lap" : s.degraded === "high-operating-temperature" ? "the computer is hot" : s.degraded) + ")." : (NAMES[s.mode] || ["", ""])[1])}${NX.saverOn && NX.saverOn() ? " Battery saver is on, so it uses Best power efficiency." : ""}</small>`;
      box.querySelectorAll("[data-pm]").forEach((b) => (b.onclick = async () => {
        if (b.disabled || s.mode === b.dataset.pm) return;
        try { const r = await NX.api("POST", "/power/mode", { mode: b.dataset.pm }); s.mode = r.mode; NX.setData("power-mode", r.mode); draw(); NX.toast("Power mode: " + NAMES[r.mode][0] + "."); } catch (e) { NX.toast(e.message || String(e)); }
      }));
    };
    draw();
  };
  // Battery saver on -> Best power efficiency; off -> back to what it was
  let was = null;
  const saver = async () => {
    if (!NX.native || !NX.me) return;
    const on = document.documentElement.classList.contains("saver"); if (on === was) return; const first = was === null; was = on;
    if (first && !on) return;
    try {
      if (on) { const s = await NX.api("GET", "/power/mode"); if (!s.has || s.mode === "power-saver") return; NX.setData("power-before-saver", s.mode); await NX.api("POST", "/power/mode", { mode: "power-saver" }); }
      else { const b = NX.data("power-before-saver", null); if (!b) return; NX.setData("power-before-saver", null); const s = await NX.api("GET", "/power/mode"); if (s.has && s.mode === "power-saver") await NX.api("POST", "/power/mode", { mode: b }); }
    } catch (e) { /* older USB: no power modes */ }
    const box = document.querySelector("#s-pmode-box"); if (box) NX.powerFill(box);
  };
  new MutationObserver(saver).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("nx:signin", () => { was = null; setTimeout(saver, 500); });
})();
