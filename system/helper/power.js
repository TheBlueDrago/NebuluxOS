// Nebulux OS 4.10.0: Power mode (Settings > System > Power), like Windows: best power efficiency, balanced, best performance.
// It uses power-profiles-daemon, which comes with the 4.10.0 USB. It needs no password for the person at the computer.
function parse(out) { // "* balanced:\n    PlatformDriver: ...\n  power-saver:" -> the modes, and the one with a star
  const modes = [], m = { mode: null };
  for (const l of String(out).split("\n")) { const x = /^(\*?)\s*(power-saver|balanced|performance):\s*$/.exec(l.replace(/\s+$/, "")); if (x) { modes.push(x[2]); if (x[1]) m.mode = x[2]; } }
  const deg = /Degraded:\s*yes(?:\s*\(([^)]*)\))?/i.exec(out);
  return { modes, mode: m.mode, degraded: deg ? deg[1] || "yes" : null };
}
module.exports = function power({ api, run, FAKE }) {
  const fake = { mode: "balanced", modes: ["power-saver", "balanced", "performance"] };
  const ORDER = ["power-saver", "balanced", "performance"];
  api["GET /power/mode"] = async () => {
    if (FAKE) return { has: true, mode: fake.mode, modes: fake.modes };
    const r = await run("powerprofilesctl", ["list"], 5000);
    if (!r.ok) return { has: false };
    const p = parse(r.out); p.modes.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    return { has: p.modes.length > 0, mode: p.mode, modes: p.modes, degraded: p.degraded };
  };
  api["POST /power/mode"] = async (b) => {
    const mode = ORDER.includes(b.mode) ? b.mode : null; if (!mode) throw new Error("Pick a power mode.");
    if (FAKE) { if (!fake.modes.includes(mode)) throw new Error("This computer doesn't have that mode."); fake.mode = mode; return { mode }; }
    const r = await run("powerprofilesctl", ["set", mode], 8000);
    if (!r.ok) throw new Error(/not.*(available|exist)|Invalid/i.test(r.err) ? "This computer doesn't have that mode." : "The power mode couldn't be changed. " + (r.err || "").split("\n")[0]);
    return { mode };
  };
  if (FAKE) api["POST /fake/power"] = async (b) => { if (b.modes) fake.modes = b.modes; if (b.mode) fake.mode = b.mode; return fake; };
  api["POST /power/selftest"] = async () => {
    const r = await run("powerprofilesctl", ["list"], 5000); if (!r.ok) return "missing";
    const p = parse(r.out); if (!p.modes.includes("balanced") || !p.modes.includes("power-saver")) return "odd " + p.modes.join(",");
    const was = p.mode; const s = await run("powerprofilesctl", ["set", "power-saver"], 8000); const now = (await run("powerprofilesctl", ["get"], 5000)).out.trim();
    if (was) await run("powerprofilesctl", ["set", was], 8000);
    return s.ok && now === "power-saver" ? "ok" : "set-failed " + now + " " + (s.err || "").slice(0, 60);
  };
};
module.exports.parse = parse;
