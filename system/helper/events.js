// Event Viewer (4.10.0): what the computer wrote down about itself, from the system journal (the OS user is in the
// systemd-journal group, so no root is needed). Logs: System (everything), Apps (programs run by the signed-in user),
// Security (sign-ins, sudo and other permission changes), and Hardware (the kernel: drivers, USB, Wi-Fi chips).
"use strict";
const { execFile } = require("child_process"), fs = require("fs"), path = require("path"), os = require("os");
const LEVEL = (p) => (p <= 2 ? "critical" : p === 3 ? "error" : p === 4 ? "warning" : p === 7 ? "verbose" : "info");
const PRIO = { critical: "0..2", error: "0..3", warning: "0..4", info: "0..6", all: "0..7" };
const text = (m) => (Array.isArray(m) ? Buffer.from(m).toString("utf8") : m == null ? "" : String(m)).replace(/\u001b\[[0-9;]*[A-Za-z]/g, "").slice(0, 4000);
function parse(out) {
  const L = [];
  for (const line of out.split("\n")) {
    if (!line.trim()) continue; let j; try { j = JSON.parse(line); } catch (e) { continue; }
    const p = +j.PRIORITY; L.push({ id: j.__CURSOR || String(L.length), at: Math.round(+j.__REALTIME_TIMESTAMP / 1000), level: LEVEL(isNaN(p) ? 6 : p), source: text(j.SYSLOG_IDENTIFIER || j._COMM || (j._TRANSPORT === "kernel" ? "kernel" : "system")), msg: text(j.MESSAGE), unit: text(j._SYSTEMD_UNIT || j._SYSTEMD_USER_UNIT || ""), pid: j._PID ? +j._PID : null, exe: text(j._EXE || ""), boot: j._BOOT_ID || "" });
  }
  return L.reverse(); // newest first
}
// made-up events for tests and for the OS running on Windows
function fakeLog(log, boot) {
  const now = Date.now() - (boot ? 86400000 : 0), m = (min) => now - min * 60000;
  const all = {
    system: [[2, "error", "NetworkManager", "device (wlan0): Activation: failed for connection 'School Net'", "NetworkManager.service"], [4, "warning", "bluetoothd", "Failed to set mode: Blocked through rfkill (0x12)", "bluetooth.service"], [7, "info", "systemd", "Started Nebulux OS helper.", "init.scope"], [9, "info", "cupsd", "Printer added: Office_Printer", "cups.service"], [15, "warning", "pulseaudio", "Disabling timer-based scheduling because running inside a VM.", ""], [22, "info", "systemd", "Reached target Graphical Interface.", "init.scope"], [23, "critical", "kernel", "thermal thermal_zone0: critical temperature reached (98 C), shutting down", ""], [30, "info", "NetworkManager", "device (wlan0): state change: activated", "NetworkManager.service"], [31, "info", "systemd-logind", "New session 2 of user nebulux.", "systemd-logind.service"], [33, "error", "systemd", "Failed to start Printer service for Office_Printer.", "init.scope"]],
    apps: [[1, "error", "chromium", "Failed to load extension from: /usr/share/nebulux/ext. Manifest file is missing or unreadable", ""], [5, "warning", "wine", "fixme:ntdll:NtQuerySystemInformation info_class SYSTEM_PERFORMANCE_INFORMATION", ""], [8, "info", "nebulux-helper", "Nebulux helper on http://127.0.0.1:7777", "nebulux-helper.service"], [12, "info", "steam", "Steam client started", ""], [20, "error", "vlc", "main decoder error: could not identify codec", ""]],
    security: [[3, "info", "sudo", "nebulux : TTY=unknown ; PWD=/home/nebulux ; USER=root ; COMMAND=/usr/local/sbin/nebulux-family on", ""], [11, "warning", "polkitd", "Operator of unix-session:2 FAILED to authenticate to gain authorization for action org.freedesktop.login1.reboot", "polkit.service"], [31, "info", "systemd-logind", "New session 2 of user nebulux.", "systemd-logind.service"]],
    hardware: [[0.5, "info", "kernel", "usb 2-1: new high-speed USB device number 4 using xhci_hcd", ""], [0.6, "info", "kernel", "usb-storage 2-1:1.0: USB Mass Storage device detected", ""], [14, "warning", "kernel", "iwlwifi 0000:00:14.3: firmware: failed to load iwl-debug-yoyo.bin (-2)", ""], [23, "critical", "kernel", "thermal thermal_zone0: critical temperature reached (98 C), shutting down", ""], [40, "error", "kernel", "ACPI BIOS Error (bug): Could not resolve symbol [\\_SB.PC00.XHCI.RHUB.HS01._UPC]", ""]],
  }[log] || [];
  return all.map(([min, level, source, msg, unit], i) => ({ id: log + i + (boot ? "b" : ""), at: m(min), level, source, msg, unit, pid: 1000 + i * 37, exe: "", boot: boot ? "fake-earlier" : "fake-now" }));
}
module.exports = function events({ api, FAKE, HOME }) {
  const run = (args, ms = 12000) => new Promise((ok) => execFile("journalctl", args, { maxBuffer: 32 * 1024 * 1024, timeout: ms }, (e, out) => ok(e && !out ? null : String(out || ""))));
  const pick = (log) => log === "apps" ? ["_UID=" + process.getuid()] : log === "security" ? ["SYSLOG_FACILITY=4", "SYSLOG_FACILITY=10", "+", "_COMM=sudo", "+", "_COMM=polkitd", "+", "_COMM=su", "+", "_COMM=login"] : log === "hardware" ? ["-k"] : [];
  // the start-ups the journal knows about (this one is 0, the one before -1, ...)
  api["GET /eventlog/boots"] = async () => {
    if (FAKE) return { boots: [{ n: 0, first: Date.now() - 3600000, last: Date.now() }, { n: -1, first: Date.now() - 90000000, last: Date.now() - 86400000 }] };
    const out = await run(["--list-boots", "--no-pager"], 8000); if (!out) return { boots: [{ n: 0, first: null, last: null }] };
    const boots = out.split("\n").map((l) => /^\s*(-?\d+)\s+\S+\s+\w+\s+(\S+ \S+)\s+\S+\s+(?:\w+\s+)?(\S+ \S+)/.exec(l)).filter(Boolean).map((m) => ({ n: +m[1], first: Date.parse(m[2].replace(" ", "T")) || null, last: Date.parse(m[3].replace(" ", "T")) || null }));
    return { boots: boots.reverse().slice(0, 10) };
  };
  api["POST /eventlog"] = async (q) => {
    q = q || {}; const log = ["system", "apps", "security", "hardware"].includes(q.log) ? q.log : "system", level = PRIO[q.level] ? q.level : "all", boot = Math.max(-9, Math.min(0, parseInt(q.boot, 10) || 0));
    const words = String(q.q || "").trim().toLowerCase().slice(0, 100), max = Math.max(50, Math.min(2000, parseInt(q.max, 10) || 600));
    let L;
    if (FAKE) L = fakeLog(log, boot).sort((a, b) => b.at - a.at);
    else { const out = await run(["-b", String(boot), "-o", "json", "--no-pager", "-n", String(max), "-p", PRIO[level], ...pick(log)]); if (out == null) throw new Error("The event log couldn't be read."); L = parse(out); }
    if (FAKE && level !== "all") { const keep = { critical: ["critical"], error: ["critical", "error"], warning: ["critical", "error", "warning"], info: ["critical", "error", "warning", "info"] }[level]; L = L.filter((e) => keep.includes(e.level)); }
    if (words) L = L.filter((e) => (e.msg + " " + e.source + " " + e.unit).toLowerCase().includes(words));
    const count = (lv) => L.filter((e) => e.level === lv).length;
    return { log, boot, events: L, counts: { critical: count("critical"), error: count("error"), warning: count("warning"), info: count("info") + count("verbose") } };
  };
  // Save as text: into Documents, for sending to someone who helps
  api["POST /eventlog/save"] = async (b) => {
    const r = await api["POST /eventlog"](Object.assign({ max: 2000 }, b || {}));
    const pad = (n) => String(n).padStart(2, "0"), d = new Date(), name = `Events ${r.log} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.txt`;
    const dir = path.join(HOME, "Documents"); fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, name);
    const lines = r.events.map((e) => `${new Date(e.at).toISOString().replace("T", " ").slice(0, 19)}  ${e.level.toUpperCase().padEnd(8)}  ${e.source}${e.unit ? " (" + e.unit + ")" : ""}: ${e.msg}`);
    fs.writeFileSync(file, `Nebulux OS event log: ${r.log}${r.boot ? " (start-up " + r.boot + ")" : ""}, saved ${d.toString()}\n${os.hostname()}\n\n` + lines.join("\n") + "\n");
    return { path: file, name, count: r.events.length };
  };
  api["POST /eventlog/selftest"] = async () => { if (FAKE) return "ok"; const out = await run(["-b", "0", "-o", "json", "--no-pager", "-n", "5"], 8000); return out && parse(out).length ? "ok" : "unreadable"; };
};
module.exports.parse = parse;
