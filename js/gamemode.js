// 5.0.9: Game Mode (Settings > Gaming). While a game is the window in front, the computer runs at its best
// performance and updates wait until you're done. Best performance only while it's plugged in (or it has no battery),
// so a laptop's battery isn't drained, and never while Battery saver is on. When the game isn't in front any more
// (another app, the lock screen, signing out), the power mode goes back to what it was before.
(() => {
  let active = false, plug = null, busy = false, again = false;
  const plugged = () => { const b = NX.battery; return !b || !b.present || !!b.ac || !!b.charging; };
  const saver = () => document.documentElement.classList.contains("saver");
  const wanted = () => !!NX.me && NX.prefs().gameMode !== false && !!NX.gameFront && NX.gameFront();
  // best performance, remembering the mode from before (once per game, and only if this computer has that mode)
  const boost = async () => {
    if (!NX.native || NX.get("gm-prev", null)) return;
    const s = await NX.api("GET", "/power/mode"); if (!s || !s.has || !(s.modes || []).includes("performance") || s.mode === "performance") return;
    NX.set("gm-prev", s.mode); await NX.api("POST", "/power/mode", { mode: "performance" });
    const box = document.querySelector("#s-pmode-box"); if (box && NX.powerFill) NX.powerFill(box);
  };
  // back to the mode from before. If someone picked another mode during the game, theirs stays.
  const back = async () => {
    const prev = NX.get("gm-prev", null); if (!prev) return; NX.set("gm-prev", null);
    if (!NX.native) return;
    const s = await NX.api("GET", "/power/mode");
    if (s && s.has && s.mode === "performance") await NX.api("POST", "/power/mode", { mode: prev });
    else if (NX.data("power-before-saver", null) === "performance") NX.setData("power-before-saver", prev); // Battery saver came on during the game: afterwards it goes back to the mode from before the game
    const box = document.querySelector("#s-pmode-box"); if (box && NX.powerFill) NX.powerFill(box);
  };
  const tick = async () => {
    if (busy) { again = true; return; }
    busy = true;
    try {
      const want = wanted(), p = plugged() && !saver();
      if (want !== active) {
        active = want; plug = p; document.documentElement.classList.toggle("gamemode", want);
        document.dispatchEvent(new CustomEvent("nx:gamemode", { detail: want }));
        if (want) { if (p) await boost(); } else await back();
      } else if (active && p !== plug) { plug = p; if (p) await boost(); else await back(); } // plugged in or out during the game
      else if (!active && NX.me && NX.get("gm-prev", null)) await back(); // the computer went off in the middle of a game: the mode from before comes back
    } catch (e) { /* an older USB has no power modes: updates still wait */ }
    finally { busy = false; if (again) { again = false; tick(); } }
  };
  NX.gameMode = { active: () => active, plugged, tick };
  setInterval(tick, 2000);
  document.addEventListener("nx:prefs", () => tick());
  document.addEventListener("nx:signin", () => tick());
})();
