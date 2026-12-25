// Nebulux OS system helper: the numbers behind Task Manager's Performance page (every processor thread, its speed and
// heat, memory, each drive, each network card, the graphics chip) and the list of services. Only reading.
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), os = require("os");
const rd = (f) => { try { return fs.readFileSync(f, "utf8").trim(); } catch (e) { return ""; } };
const ls = (d) => { try { return fs.readdirSync(d); } catch (e) { return []; } };
const num = (s) => { const n = parseFloat(s); return isFinite(n) ? n : null; };
// "MemTotal:  7900000 kB" lines into bytes
const parseMem = (t) => Object.fromEntries((t || "").split("\n").map((l) => /^(\w[\w()]*):\s+(\d+)(?: kB)?/.exec(l)).filter(Boolean).map((m) => [m[1], +m[2] * 1024]));
// whole drives only (not their partitions): bytes read and written so far, and how long the drive was busy
const parseDisks = (t) => (t || "").split("\n").map((l) => l.trim().split(/\s+/)).filter((f) => f.length > 12 && /^(sd[a-z]+|nvme\d+n\d+|mmcblk\d+|vd[a-z]+|hd[a-z]+)$/.test(f[2])).map((f) => ({ id: f[2], read: +f[5] * 512, write: +f[9] * 512, busy: +f[12] }));
const parseNet = (t) => (t || "").split("\n").slice(2).map((l) => /^\s*([^:]+):\s*(\d+)(?:\s+\d+){7}\s+(\d+)/.exec(l)).filter(Boolean).map((m) => ({ id: m[1].trim(), rx: +m[2], tx: +m[3] })).filter((n) => !/^(lo|docker|veth|br-|virbr|tun|tap|ifb|dummy)/.test(n.id));
// "bluetooth.service loaded active running Bluetooth service"
const parseServices = (t) => (t || "").split("\n").map((l) => /^\W*(\S+)\.service\s+(\S+)\s+(\S+)\s+(\S+)\s+(.*)$/.exec(l)).filter((m) => m && m[2] === "loaded").map((m) => ({ id: m[1].replace(/\\x2d/g, "-"), state: m[4], on: m[3] === "active", bad: m[3] === "failed", about: m[5].trim().slice(0, 140) }));
module.exports = function tasks({ api, run, FAKE }) {
  const N = "/sys/class/net", P = "/sys/class/hwmon", D = "/sys/class/drm";
  let names = null, namesAt = 0, hot = null, last = null;
  // drive names and kinds don't change every second, so they're looked up once a minute
  async function driveNames() { if (names && mono() - namesAt < 60000) return names; namesAt = mono(); names = {}; try { for (const d of JSON.parse((await run("lsblk", ["-J", "-b", "-d", "-o", "NAME,MODEL,SIZE,TRAN,ROTA"], 5000)).out).blockdevices) names[d.name] = { name: (d.model || "Drive").replace(/_/g, " ").trim(), size: +d.size || 0, kind: d.tran === "usb" ? "USB" : /^nvme/.test(d.name) || d.rota === false || d.rota === "0" ? "SSD" : "HDD" }; } catch (e) { /* no names */ } return names; }
  // where the processor's heat is read (found once)
  function heatFile() { if (hot !== null) return hot; hot = ""; for (const want of [/^(coretemp|k10temp|zenpower|cpu_thermal)$/, /^(acpitz|thinkpad|dell_smm|asus)/]) { for (const h of ls(P)) if (want.test(rd(path.join(P, h, "name"))) && rd(path.join(P, h, "temp1_input"))) { hot = path.join(P, h, "temp1_input"); return hot; } } for (const z of ls("/sys/class/thermal")) if (/x86_pkg|cpu|acpitz/i.test(rd("/sys/class/thermal/" + z + "/type"))) { hot = "/sys/class/thermal/" + z + "/temp"; break; } return hot; }
  // the graphics chip: how busy (AMD says so itself), or how fast it runs (Intel)
  function gpu() { for (const c of ls(D)) { if (!/^card\d+$/.test(c)) continue; const d = path.join(D, c), busy = num(rd(path.join(d, "device/gpu_busy_percent"))), act = num(rd(path.join(d, "gt_act_freq_mhz"))) ?? num(rd(path.join(d, "gt/gt0/rps_act_freq_mhz"))), max = num(rd(path.join(d, "gt_max_freq_mhz"))) ?? num(rd(path.join(d, "gt/gt0/rps_max_freq_mhz"))), used = num(rd(path.join(d, "device/mem_info_vram_used"))), total = num(rd(path.join(d, "device/mem_info_vram_total"))); if (busy != null || act != null) return { busy, mhz: act, maxMhz: max, used, total }; } return null; }
  const speed = () => { const L = ls("/sys/devices/system/cpu").filter((c) => /^cpu\d+$/.test(c)).map((c) => num(rd(`/sys/devices/system/cpu/${c}/cpufreq/scaling_cur_freq`))).filter((x) => x); if (L.length) return Math.max(...L) / 1e6; const m = [...rd("/proc/cpuinfo").matchAll(/cpu MHz\s*:\s*([\d.]+)/g)].map((x) => +x[1]); return m.length ? Math.max(...m) / 1000 : null; };
  let f = 0; const fr = [0, 0, 0, 0];
  api["GET /perf"] = async () => {
    const now = os.cpus().map((c) => c.times), sum = (t) => t.user + t.nice + t.sys + t.irq + t.idle;
    const threads = now.map((t, i) => { if (!last || !last[i]) return null; const d = sum(t) - sum(last[i]); return d > 0 ? Math.round((1 - (t.idle - last[i].idle) / d) * 100) : 0; }); last = now;
    const model = ((os.cpus()[0] || {}).model || "").replace(/\s+/g, " ").trim(), base = { at: mono(), threads, model, uptime: Math.round(os.uptime()) };
    if (FAKE) { f++; const w = (a, b, k) => Math.round(a + b * Math.sin(f / k)); fr[0] += 3e6 + 2e6 * Math.sin(f / 3); fr[1] += 1e6; fr[2] += 90000 * (1 + Math.sin(f / 4)); fr[3] += 9000;
      return { ...base, threads: [w(30, 20, 3), w(22, 15, 4), w(40, 25, 5), w(12, 8, 2)], model: "Nebula 4400 Processor", cores: 4, ghz: 2.4 + 0.6 * Math.sin(f / 3), maxGhz: 4.2, temp: w(52, 6, 5), tasks: 173, run: 912, mem: { total: 8.2e9, used: 3.6e9 + 2e8 * Math.sin(f / 6), cached: 2.1e9, free: 2.5e9, swapTotal: 4.1e9, swapUsed: 3e8 }, disks: [{ id: "nvme0n1", name: "Star SSD", size: 512e9, kind: "SSD", read: fr[0], write: fr[1], busy: f * 120 }, { id: "sda", name: "MY USB", size: 30e9, kind: "USB", read: 5e6, write: 1e6, busy: 900 }], nets: [{ id: "wlan0", wifi: true, up: true, mbps: 866, rx: fr[2], tx: fr[3] }], gpu: { name: "Nebula Graphics 600", busy: w(18, 12, 3), mhz: 900, maxMhz: 1500, used: 4e8, total: 2e9 } }; }
    const m = parseMem(rd("/proc/meminfo")), dn = await driveNames(), load = /(\d+)\/(\d+)/.exec(rd("/proc/loadavg")) || [], nm = new Set(rd("/proc/cpuinfo").split(/\n\s*\n/).map((b) => (/physical id\s*:\s*(\d+)/.exec(b) || [])[1] + "/" + (/core id\s*:\s*(\d+)/.exec(b) || [])[1]).filter((x) => !/undefined/.test(x))).size, t = heatFile(), tv = t ? num(rd(t)) : null, mx = num(rd("/sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq"));
    const avail = m.MemAvailable || m.MemFree || 0, nets = parseNet(rd("/proc/net/dev")).map((n) => ({ ...n, wifi: fs.existsSync(path.join(N, n.id, "wireless")), up: rd(path.join(N, n.id, "operstate")) === "up", mbps: Math.max(0, num(rd(path.join(N, n.id, "speed"))) || 0) }));
    return { ...base, cores: nm || threads.length, ghz: speed(), maxGhz: mx ? mx / 1e6 : null, temp: tv && tv > 1000 && tv < 130000 ? Math.round(tv / 1000) : null, tasks: ls("/proc").filter((x) => /^\d+$/.test(x)).length, run: +load[2] || 0, mem: { total: m.MemTotal || os.totalmem(), used: (m.MemTotal || 0) - avail, cached: (m.Cached || 0) + (m.Buffers || 0) + (m.SReclaimable || 0), free: m.MemFree || 0, swapTotal: m.SwapTotal || 0, swapUsed: (m.SwapTotal || 0) - (m.SwapFree || 0) }, disks: parseDisks(rd("/proc/diskstats")).filter((d) => !dn[d.id] || dn[d.id].size).map((d) => ({ ...d, name: "Drive", size: 0, kind: "", ...(dn[d.id] || {}) })), nets, gpu: gpu() };
  };
  api["GET /services"] = async () => {
    if (FAKE) return { services: [{ id: "bluetooth", state: "running", on: true, bad: false, about: "Bluetooth service" }, { id: "cups", state: "running", on: true, bad: false, about: "CUPS Scheduler" }, { id: "NetworkManager", state: "running", on: true, bad: false, about: "Network Manager" }, { id: "fstrim", state: "dead", on: false, bad: false, about: "Discard unused blocks" }, { id: "oddone", state: "failed", on: false, bad: true, about: "A part that didn't start" }] };
    const r = await run("systemctl", ["list-units", "--type=service", "--all", "--no-legend", "--plain", "--no-pager"], 8000); return { services: parseServices(r.out) };
  };
};
Object.assign(module.exports, { parseMem, parseDisks, parseNet, parseServices });
