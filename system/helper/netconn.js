// Nebulux OS 4.10.1: this connection's settings (Settings > Network & internet): Metered connection, which DNS servers
// look up website names (automatic, a well-known one, a family-safe one, or your own), and how much data each network used.
"use strict";
const fs = require("fs"), path = require("path");
// [id, name, IPv4 servers, IPv6 servers]
const DNS = [
  ["cloudflare", "Cloudflare", ["1.1.1.1", "1.0.0.1"], ["2606:4700:4700::1111", "2606:4700:4700::1001"]],
  ["google", "Google", ["8.8.8.8", "8.8.4.4"], ["2001:4860:4860::8888", "2001:4860:4860::8844"]],
  ["quad9", "Quad9 (blocks harmful sites)", ["9.9.9.9", "149.112.112.112"], ["2620:fe::fe", "2620:fe::9"]],
  ["family", "Family safe (blocks adult and harmful sites)", ["1.1.1.3", "1.0.0.3"], ["2606:4700:4700::1113", "2606:4700:4700::1003"]],
];
const ip4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/, ip6 = /^[0-9a-fA-F:]{2,39}$/;
// nmcli -t output: fields split on ":", with "\\:" for a colon inside a field
const split = (line) => { const out = []; let cur = ""; for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === "\\" && i + 1 < line.length) cur += line[++i]; else if (c === ":") { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; };
module.exports = ({ api, run, FAKE, HOME }) => {
  const fake = { metered: false, dns: [], name: "Home Wi-Fi" };
  // which connection is in use (Wi-Fi first, then a cable)
  async function active() {
    if (FAKE) return { name: fake.name, uuid: "fake-uuid", kind: "wifi", dev: "wlp2s0" };
    const r = await run("nmcli", ["-t", "-f", "NAME,UUID,TYPE,DEVICE", "connection", "show", "--active"], 8000); if (r.lost) throw new Error("The network didn't answer in time. Try again in a moment."); // (that isn't "not connected")
    const L = r.out.split("\n").map(split).filter((x) => x[1] && (x[2] === "802-11-wireless" || x[2] === "802-3-ethernet"));
    const c = L.find((x) => x[2] === "802-11-wireless") || L[0]; if (!c) return null;
    return { name: c[0], uuid: c[1], kind: c[2] === "802-11-wireless" ? "wifi" : "ethernet", dev: c[3] };
  }
  // ---------- data usage: bytes per network per day, counted from the network chip's own counters ----------
  const FILE = path.join(HOME || "/tmp", ".config", "nebulux", "netusage.json");
  let use = {}; if (!FAKE) try { use = JSON.parse(fs.readFileSync(FILE, "utf8")) || {}; } catch (e) { use = {}; }
  let last = null, dirty = false;
  const day = (t) => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  function add(name, n) {
    if (!(n > 0) || !name) return; const k = day(Date.now()); (use[name] = use[name] || {})[k] = (use[name][k] || 0) + n; dirty = true;
  }
  async function tick() {
    try {
      const c = await active(); if (!c || !c.dev) { last = null; return; }
      let rx = 0, tx = 0;
      if (FAKE) { rx = (last && last.dev === c.dev ? last.rx : 0) + 0; tx = last ? last.tx : 0; }
      else { rx = +fs.readFileSync("/sys/class/net/" + c.dev + "/statistics/rx_bytes", "utf8"); tx = +fs.readFileSync("/sys/class/net/" + c.dev + "/statistics/tx_bytes", "utf8"); }
      // (a counter that went down means the chip was reset: count from there)
      if (last && last.dev === c.dev && last.name === c.name && rx >= last.rx && tx >= last.tx) add(c.name, rx - last.rx + tx - last.tx);
      last = { dev: c.dev, name: c.name, rx, tx };
    } catch (e) { /* no counters: nothing to add */ }
  }
  function save() {
    if (!dirty) return; dirty = false;
    const cut = day(Date.now() - 62 * 864e5); for (const n of Object.keys(use)) { for (const k of Object.keys(use[n])) if (k < cut) delete use[n][k]; if (!Object.keys(use[n]).length) delete use[n]; }
    try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + ".tmp", JSON.stringify(use)); fs.renameSync(FILE + ".tmp", FILE); } catch (e) { dirty = true; }
  }
  if (!FAKE) { setTimeout(tick, 5000); setInterval(tick, 60000).unref(); setInterval(save, 5 * 60000).unref(); }
  if (!FAKE) process.on("exit", save);
  const sum = (name, days) => { const o = use[name] || {}, cut = day(Date.now() - (days - 1) * 864e5); return Object.entries(o).filter(([k]) => k >= cut).reduce((s, [, v]) => s + v, 0); };

  api["GET /netconn"] = async () => {
    const c = await active(); if (!c) return { connected: false, presets: DNS.map(([id, name, v4]) => ({ id, name, servers: v4 })) };
    let metered = false, servers = [], auto = true;
    if (FAKE) { metered = fake.metered; servers = fake.dns.slice(); auto = !servers.length; }
    else {
      const r = await run("nmcli", ["-t", "-f", "connection.metered,ipv4.dns,ipv4.ignore-auto-dns", "connection", "show", "uuid", c.uuid], 6000);
      const g = (k) => ((r.out.split("\n").find((l) => l.startsWith(k + ":")) || "").slice(k.length + 1)).trim();
      metered = g("connection.metered") === "yes"; servers = g("ipv4.dns").split(/[,\s]+/).filter(Boolean); auto = g("ipv4.ignore-auto-dns") !== "yes" || !servers.length;
    }
    const preset = auto ? "auto" : (DNS.find((d) => d[2].join(",") === servers.join(",")) || [])[0] || "custom";
    const networks = Object.keys(use).map((n) => ({ name: n, month: sum(n, 30), today: sum(n, 1) })).filter((x) => x.month > 0).sort((a, b) => b.month - a.month).slice(0, 8);
    return { connected: true, name: c.name, kind: c.kind, metered, dns: preset, servers: auto ? [] : servers, presets: DNS.map(([id, name, v4]) => ({ id, name, servers: v4 })), usage: { month: sum(c.name, 30), today: sum(c.name, 1), networks } };
  };
  api["POST /netconn"] = async (b) => {
    const c = await active(); if (!c) throw new Error("This computer isn't connected to a network right now.");
    const args = [];
    if (typeof b.metered === "boolean") { if (FAKE) fake.metered = b.metered; args.push("connection.metered", b.metered ? "yes" : "no"); }
    if (b.dns !== undefined) {
      let v4 = [], v6 = [];
      if (b.dns === "auto") { /* the network's own */ }
      else if (typeof b.dns === "string") { const p = DNS.find((d) => d[0] === b.dns); if (!p) throw new Error("Pick a DNS server."); v4 = p[2]; v6 = p[3]; }
      else if (Array.isArray(b.dns)) {
        const L = b.dns.map((x) => String(x).trim()).filter(Boolean).slice(0, 2);
        if (!L.length) throw new Error("Type a DNS server, like 1.1.1.1.");
        for (const x of L) { if (ip4.test(x)) v4.push(x); else if (ip6.test(x) && x.includes(":")) v6.push(x); else throw new Error(x + " isn't a DNS server address. It looks like 1.1.1.1."); }
      } else throw new Error("Pick a DNS server.");
      if (FAKE) fake.dns = v4.slice();
      const on = v4.length || v6.length;
      args.push("ipv4.dns", v4.join(" "), "ipv4.ignore-auto-dns", v4.length ? "yes" : "no", "ipv6.dns", v6.join(" "), "ipv6.ignore-auto-dns", on && v6.length ? "yes" : "no");
    }
    if (!args.length) return { ok: true };
    if (FAKE) return { ok: true };
    const m = await run("nmcli", ["connection", "modify", "uuid", c.uuid, ...args], 10000);
    if (!m.ok) throw new Error(((m.err || "").trim().split("\n").pop() || "That setting couldn't be changed.").replace(/^Error: /, ""));
    // use it now, without dropping the connection (and if that isn't possible, at the next connect)
    const r = await run("nmcli", ["device", "reapply", c.dev], 15000);
    if (!r.ok && b.dns !== undefined) await run("nmcli", ["connection", "up", "uuid", c.uuid], 30000);
    return { ok: true };
  };
  // for Nebulux Update: hold automatic downloads on a metered connection
  api["GET /netconn/metered"] = async () => {
    if (FAKE) return { metered: fake.metered };
    const c = await active(); if (!c) return { metered: false };
    const r = await run("nmcli", ["-g", "connection.metered", "connection", "show", "uuid", c.uuid], 8000); if (r.lost) throw new Error("The network didn't answer in time.");
    return { metered: (r.out || "").trim() === "yes" };
  };
  // tests: pretend some data went through
  if (FAKE) api["POST /fake/netuse"] = async (b) => { if (b.reset) use = {}; else add(b.name || fake.name, +b.bytes || 0); return { ok: true }; };
};
module.exports.DNS = DNS;
