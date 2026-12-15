// Nebulux OS system helper: printers. Printers made since about 2013 (on the Wi-Fi or a USB cable) answer to one shared
// language, so they show up by themselves with no driver: CUPS finds them on the network, and ipp-usb does it for USB.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
module.exports = function printers({ api, run, FAKE, HOME }) {
  let fake = { list: [{ name: "Star_Jet_4100", label: "Star Jet 4100", how: "Wi-Fi or network" }], def: "", jobs: [], on: true };
  const okName = (s) => typeof s === "string" && /^[^\s/#'"\\\x00-\x1f-][^\s/#'"\\\x00-\x1f]{0,126}$/.test(s), okJob = (s) => typeof s === "string" && /^[^\s'"\\]{1,127}-\d{1,9}$/.test(s);
  const there = () => FAKE || fs.existsSync("/usr/bin/lpstat");
  const pretty = (n) => n.replace(/_+/g, " ").trim();
  // "Star_Jet_4100 network none ipp://Star%20Jet%204100._ipp._tcp.local/": the name, and how it's connected
  const parse = (out) => out.split("\n").map((l) => l.trim().split(/\s+/)).filter((x) => okName(x[0])).map((x) => ({ name: x[0], label: pretty(x[0]), how: /usb:|localhost|127\.0\.0\.1|\(USB\)/i.test(x.slice(1).join(" ")) ? "USB cable" : /^(ipps?|dnssd|implicitclass|lpd|socket):/i.test(x[3] || "") || x[1] === "network" ? "Wi-Fi or network" : "" }));
  async function list() {
    if (FAKE) return { printers: fake.on ? fake.list.map((p) => Object.assign({ def: p.name === (fake.def || fake.list[0].name) }, p)) : [], jobs: fake.jobs };
    const e = await run("lpstat", ["-l", "-e"], 12000), P = parse(e.out); let def = "";
    try { def = (/^Default\s+(\S+)/m.exec(fs.readFileSync(path.join(HOME, ".cups", "lpoptions"), "utf8")) || [])[1] || ""; } catch (er) { /* none picked */ }
    if (!def) def = (/:\s*(\S+)\s*$/.exec((await run("lpstat", ["-d"], 5000)).out.trim()) || [])[1] || "";
    if (!P.some((p) => p.name === def)) def = (P[0] || {}).name || "";
    const J = (await run("lpstat", ["-o"], 6000)).out.split("\n").map((l) => /^(\S+-\d+)\s+(\S+)\s+(\d+)\s+(.*)$/.exec(l.trim())).filter(Boolean).map((m) => ({ id: m[1], printer: pretty(m[1].replace(/-\d+$/, "")), size: +m[3], when: m[4] }));
    return { printers: P.map((p) => Object.assign(p, { def: p.name === def })), jobs: J.slice(0, 30) };
  }
  api["GET /printers"] = async () => (there() ? Object.assign({ available: true }, await list()) : { available: false, printers: [], jobs: [] });
  const need = async (n) => { if (!there()) throw new Error("Printing isn't on this copy of Nebulux OS."); if (!okName(n)) throw new Error("That printer name doesn't look right."); };
  api["POST /printers/default"] = async (b) => { await need(b.name); if (FAKE) { fake.def = b.name; return { ok: true }; } const r = await run("lpoptions", ["-d", b.name], 10000); if (!r.ok) throw new Error("That printer couldn't be picked. Is it on?"); return { ok: true }; };
  api["POST /printers/test"] = async (b) => {
    await need(b.name); if (FAKE) { fake.jobs.push({ id: b.name + "-" + (fake.jobs.length + 1), printer: pretty(b.name), size: 1024, when: "now" }); return { ok: true }; }
    const f = path.join(os.tmpdir(), "nebulux-test-page.txt");
    fs.writeFileSync(f, ["", "   Nebulux OS", "", "   Your printer works.", "", "   Printer:  " + pretty(b.name), "   Printed:  " + new Date().toString().slice(0, 21), "", "   " + "-".repeat(60), "   ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789", ""].join("\n"));
    const r = await run("lp", ["-d", b.name, "-t", "Nebulux OS test page", f], 20000); if (!r.ok) throw new Error("The test page couldn't be sent. Is the printer on?"); return { ok: true, job: (/request id is (\S+)/.exec(r.out) || [])[1] || "" };
  };
  api["POST /printers/cancel"] = async (b) => { if (!okJob(b.id)) throw new Error("That print doesn't look right."); if (FAKE) { fake.jobs = fake.jobs.filter((j) => j.id !== b.id); return { ok: true }; } const r = await run("cancel", [b.id], 8000); if (!r.ok) throw new Error("That couldn't be cancelled. It may have printed already."); return { ok: true }; };
  if (FAKE) api["POST /fake/printers"] = async (b) => { if ("on" in b) fake.on = !!b.on; if (b.clear) { fake.jobs = []; fake.def = ""; } return fake; };
};
