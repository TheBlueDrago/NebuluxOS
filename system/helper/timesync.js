// Nebulux OS helper: the clock. Is it set from a time server, which one, and Sync now (Settings > Time & language).
// Reading needs no rights; Sync now restarts the time service through nebulux-netfix, which has "timesync" from the
// 4.10.2 USB on (an update doesn't change that script, so older USBs say so).
"use strict";
const fs = require("fs");
module.exports = ({ api, run, FAKE }) => {
  const fake = { synced: true, server: "time.nebulux.test", last: 0 };
  let last = 0; // when Sync now last worked (this session)
  const canSync = () => FAKE || (() => { try { return /\btimesync\)/.test(fs.readFileSync("/usr/local/sbin/nebulux-netfix", "utf8")); } catch (e) { return false; } })();
  async function state() {
    if (FAKE) return { synced: fake.synced, server: fake.server, last: fake.last || null, canSync: true };
    const s = (await run("timedatectl", ["show", "-p", "NTPSynchronized", "-p", "NTP", "--value"], 4000)).out.trim().split(/\s+/);
    const srv = (await run("timedatectl", ["show-timesync", "-p", "ServerName", "--value"], 4000)).out.trim();
    return { synced: s[0] === "yes", auto: s[1] !== "no", server: srv || null, last: last || null, canSync: canSync() };
  }
  api["GET /timesync"] = state;
  api["POST /timesync"] = async () => {
    if (FAKE) { if (fake.fail) throw new Error("The time server didn't answer. Check the internet connection."); fake.synced = true; fake.last = Date.now(); return state(); }
    if (!canSync()) throw new Error("Sync now comes with the Nebulux OS 4.10.2 USB. The clock still sets itself from the internet when you connect.");
    const r = await run("sudo", ["-n", "/usr/local/sbin/nebulux-netfix", "timesync"], 10000); if (!r.ok) throw new Error("The time service couldn't be started.");
    for (let k = 0; k < 20; k++) { await new Promise((ok) => setTimeout(ok, 500)); const s = (await run("timedatectl", ["show-timesync", "-p", "NTPMessage", "--value"], 4000)).out; if (/ReceiveTimestamp=\S/.test(s) || /Stratum=[1-9]/.test(s)) { last = Date.now(); return state(); } }
    throw new Error("The time server didn't answer. Check the internet connection, then try again.");
  };
  if (FAKE) api["POST /fake/timesync"] = async (b) => { Object.assign(fake, b.reset ? { synced: true, server: "time.nebulux.test", last: 0, fail: false } : {}); if ("fail" in b) fake.fail = !!b.fail; if ("synced" in b) fake.synced = !!b.synced; return state(); };
};
