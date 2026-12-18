// Nebulux OS 4.10.0: Power mode (Settings > System > Power), like Windows: best power efficiency, balanced, best performance.
// It uses power-profiles-daemon, which comes with the 4.10.0 USB. It needs no password for the person at the computer.
function parse(out) { // "* balanced:\n    PlatformDriver: ...\n  power-saver:" -> the modes, and the one with a star
  const modes = [], m = { mode: null };
  for (const l of String(out).split("\n")) { const x = /^(\*?)\s*(power-saver|balanced|performance):\s*$/.exec(l.replace(/\s+$/, "")); if (x) { modes.push(x[2]); if (x[1]) m.mode = x[2]; } }
  const deg = /Degraded:\s*yes(?:\s*\(([^)]*)\))?/i.exec(out);
  return { modes, mode: m.mode, degraded: deg ? deg[1] || "yes" : null };
}
// 4.10.1: the power service is asked directly over the system bus (busctl, part of systemd). powerprofilesctl is a
// Python script that needs a Python library the USB doesn't have, so 4.10.0's boot test found Power mode "missing".
const BUS = [["net.hadess.PowerProfiles", "/net/hadess/PowerProfiles"], ["org.freedesktop.UPower.PowerProfiles", "/org/freedesktop/UPower/PowerProfiles"]];
module.exports = function power({ api, run, FAKE }) {
  const fake = { mode: "balanced", modes: ["power-saver", "balanced", "performance"] };
  const ORDER = ["power-saver", "balanced", "performance"];
  let bus = null, lastErr = "";
  const prop = async (name) => {
    for (const b of bus ? [bus] : BUS) {
      const r = await run("busctl", ["get-property", b[0], b[1], b[0], name], 5000);
      if (r.ok) { bus = b; return r.out.trim(); } lastErr = (r.err || r.out || "").split("\n")[0];
    }
    return null;
  };
  // { modes, mode, degraded }, from the service, or from powerprofilesctl if the bus didn't answer
  async function read() {
    const prof = await prop("Profiles");
    if (prof != null) {
      const modes = [...prof.matchAll(/"Profile"\s+s\s+"([a-z-]+)"/g)].map((m) => m[1]).filter((m) => ORDER.includes(m));
      const act = /"([a-z-]+)"/.exec((await prop("ActiveProfile")) || ""), deg = /"([^"]*)"/.exec((await prop("PerformanceDegraded")) || "");
      return { modes, mode: act ? act[1] : null, degraded: deg && deg[1] ? deg[1] : null };
    }
    const r = await run("powerprofilesctl", ["list"], 5000); if (!r.ok) { lastErr = lastErr || (r.err || "").split("\n")[0]; return null; }
    return parse(r.out);
  }
  async function set(mode) {
    if (bus || (await prop("ActiveProfile")) != null) { const r = await run("busctl", ["set-property", bus[0], bus[1], bus[0], "ActiveProfile", "s", mode], 8000); if (r.ok) return r; lastErr = (r.err || "").split("\n")[0]; }
    return run("powerprofilesctl", ["set", mode], 8000);
  }
  api["GET /power/mode"] = async () => {
    if (FAKE) return { has: true, mode: fake.mode, modes: fake.modes };
    const p = await read(); if (!p) return { has: false };
    p.modes.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    return { has: p.modes.length > 0, mode: p.mode, modes: p.modes, degraded: p.degraded };
  };
  api["POST /power/mode"] = async (b) => {
    const mode = ORDER.includes(b.mode) ? b.mode : null; if (!mode) throw new Error("Pick a power mode.");
    if (FAKE) { if (!fake.modes.includes(mode)) throw new Error("This computer doesn't have that mode."); fake.mode = mode; return { mode }; }
    const r = await set(mode);
    if (!r.ok) throw new Error(/not.*(available|exist)|Invalid/i.test(r.err) ? "This computer doesn't have that mode." : "The power mode couldn't be changed. " + (r.err || "").split("\n")[0]);
    return { mode };
  };
  if (FAKE) api["POST /fake/power"] = async (b) => { if (b.modes) fake.modes = b.modes; if (b.mode) fake.mode = b.mode; return fake; };
  api["POST /power/selftest"] = async () => {
    const p = await read(); if (!p) return "missing " + lastErr.replace(/\s+/g, "-").slice(0, 80);
    if (!p.modes.includes("balanced") || !p.modes.includes("power-saver")) return "odd " + p.modes.join(",");
    const was = p.mode, s = await set("power-saver"); await new Promise((ok) => setTimeout(ok, 500)); const now = ((await read()) || {}).mode;
    if (was) await set(was);
    return s.ok && now === "power-saver" ? "ok" : "set-failed " + now + " " + (s.err || lastErr || "").replace(/\s+/g, "-").slice(0, 80);
  };
};
module.exports.parse = parse;
