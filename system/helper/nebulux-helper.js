#!/usr/bin/env node
// Nebulux OS system helper. On the real (USB) Nebulux OS it serves the OS screens to the built-in browser on
// http://127.0.0.1:7777 and lets them control the real computer: Wi-Fi (NetworkManager), Bluetooth (BlueZ), volume,
// brightness, battery, restart / shut down, and (in more.js) files, USB drives, a TV on HDMI, sound output, wireless
// display and screenshots.
//
// Safety:
//  - It listens on 127.0.0.1 only, so other computers can't reach it.
//  - Every /api call needs this boot's random key. The key is only written into the OS page itself, so other websites
//    can't read it, and the Host header must be 127.0.0.1:7777, which stops DNS-rebinding tricks.
//  - Commands are run with argument lists (never through a shell), and every value is checked first.
//
// Usage: node nebulux-helper.js [www folder]   (NX_FAKE=1 gives made-up devices, for tests on any computer)
"use strict";
const mono = require("./mono.js");
// 5.1: files are read and written by helpers inside Node, and there are only four of them: four files that hang on a failing drive
// stopped every other file too, saving included. (This has to come before the first file.)
if (!process.env.UV_THREADPOOL_SIZE) process.env.UV_THREADPOOL_SIZE = "24";
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto"), os = require("os");
const { execFile } = require("child_process");

const PORT = +(process.env.NX_PORT || 7777), HOST = "127.0.0.1";
// (the start-up test's virtual computer asks for it: what the helper does goes into the test's log)
try { if (!process.env.NX_TRACE && fs.readFileSync("/sys/class/dmi/id/product_family", "utf8").trim() === "nx-trace") { process.env.NX_TRACE = "2"; const log = console.log, out = fs.createWriteStream("/dev/ttyS0", { flags: "a" }); out.on("error", () => {}); console.log = (...a) => { log(...a); out.write("NEBULUX-T " + a.join(" ").slice(0, 260) + "\n"); }; } } catch (e) { /* any other computer */ }
const WWW = path.resolve(process.argv[2] || path.join(__dirname, "..", "..")), FAKE = process.env.NX_FAKE === "1";
// The checks further down (POST /diag) try things out for real: they change the keyboard and the sound for a moment, format a USB
// stick called FORMATME, switch the family filter on and off. They're only for the boot test's own virtual computer, which has this
// mark (system/iso/boot-test.sh). Before 5.1 they went by "QEMU", or by a serial port, which nearly every computer has: so they ran
// after every start of every computer.
const BOOTTEST = !FAKE && (() => { try { return fs.readFileSync("/sys/class/dmi/id/product_family", "utf8").trim() === "nx-trace"; } catch (e) { return false; } })();
// (and once each time it starts, not again when the page comes back: whoever types then doesn't get slow keys in between)
const unchecked = () => { const f = path.join(os.tmpdir(), "nebulux-checked"); let id = "1"; try { id = fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8"); } catch (e) { /* any number does */ } try { if (fs.readFileSync(f, "utf8") === id) return false; } catch (e) { /* not yet */ } try { fs.writeFileSync(f, id); } catch (e) { /* then again next time */ } return true; };
// 5.0.9: the port opens first, and most of the helper (more.js and the 30-some parts it brings) loads right after.
// Start-up waits for this port before it starts the browser engine, so the engine starts a few tenths of a second
// sooner. Nothing is answered before everything has loaded: a request that comes in meanwhile waits its turn.
const DBUS0 = process.env.DBUS_SESSION_BUS_ADDRESS || ""; // (the boot report shows it)
let handle = null;
const server = http.createServer((req, res) => handle(req, res)); let line = null; const wires = new Set(), late = new Map(); let noLine = false; // (late, noLine: only the pretend system's tests use them)
server.on("upgrade", (req, sock, first) => { if (!line || noLine) return sock.destroy(); /* (the page tries again a moment later) */ if (FAKE) { wires.add(sock); sock.on("close", () => wires.delete(sock)); } line(req, sock, first); }); // (line.js)
server.on("error", (e) => { console.error("Nebulux helper:", e.message); process.exit(1); });
// 5.1: is this a screen it knows, and how big should everything be? (scale.js; before the port opens, because the session reads it right after)
if (!FAKE) { try { require("./scale.js")({ HOME: os.homedir(), FAKE, run }).begin(fs.existsSync(path.join(os.homedir(), ".config", "nebulux-browser", "Default"))); } catch (e) { console.error("Nebulux helper:", e && e.stack || e); } }
server.listen(PORT, HOST, () => { console.log("Nebulux helper on http://" + HOST + ":" + PORT + " serving " + WWW + (FAKE ? " (made-up devices)" : "")); loadRest(); });
// (5.1: the session gives the key, so the OS page carries on when the helper itself has to start again)
const TOKEN = /^[0-9a-f]{48}$/.test(process.env.NX_TOKEN || "") ? process.env.NX_TOKEN : crypto.randomBytes(24).toString("hex"); delete process.env.NX_TOKEN;
// a second key, in a file only this person can read, for the window manager's shortcut script (nebulux-key)
const LOCALKEY = crypto.randomBytes(24).toString("hex");
if (!FAKE) { try { fs.writeFileSync(path.join(os.homedir(), ".nebulux-key"), LOCALKEY, { mode: 0o600 }); fs.chmodSync(path.join(os.homedir(), ".nebulux-key"), 0o600); } catch (e) { /* no home folder */ } }
const listeners = new Set(); let pageMarked = false; // (listeners: how to tell each page that's there the news)
const pushEvent = (obj) => { const text = JSON.stringify(obj); for (const tell of listeners) { try { tell(text); } catch (e) { listeners.delete(tell); } } };
const TYPES = { ".webp": "image/webp", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".json": "application/json", ".woff2": "font/woff2" };

// ---------- running commands ----------
function run(cmd, args, timeout) {
  if (process.env.NX_TRACE === "2") console.log(Date.now() % 1e6, "run", cmd, (args || []).join(" ").slice(0, 160)); // (only the tests ask for it)
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: timeout || 15000, maxBuffer: 1 << 20, env: Object.assign({}, process.env, { LC_ALL: "C" }) }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: String(stdout || ""), err: String(stderr || (err && err.message) || ""), lost: !!err && (!!err.killed || (typeof err.code === "string" && err.code !== "ENOENT")) }); // (lost: it had no time to answer, or no memory to start, so its answer isn't "no". ENOENT: that program isn't here at all)
    });
  });
}
// nmcli -t splits fields with ":" and escapes ":" inside values as "\:"
const nmSplit = (line) => { const out = []; let cur = ""; for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === "\\" && i + 1 < line.length) { cur += line[++i]; } else if (c === ":") { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; };
const okSSID = (s) => typeof s === "string" && s.length > 0 && s.length <= 32 && !/[\x00-\x1f]/.test(s);
const okPass = (s) => s == null || s === "" || (typeof s === "string" && s.length >= 8 && s.length <= 63 && !/[\x00-\x1f]/.test(s));
const okMAC = (s) => typeof s === "string" && /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/i.test(s);
const pct = (n) => Math.max(0, Math.min(100, Math.round(+n || 0)));
const cleanErr = (s) => String(s || "").replace(/^Error:\s*/i, "").split("\n").filter(Boolean)[0] || "Something went wrong.";

// the Wi-Fi or Bluetooth chip this computer has, by name (lspci and lsusb), or "" when there is none
async function chip(kind) {
  const re = kind === "wifi" ? /(network controller|wireless|wi-?fi|802\.11|wlan)/i : /bluetooth/i;
  const pci = await run("lspci", [], 5000), usb = await run("lsusb", [], 5000);
  const line = [...pci.out.split("\n"), ...usb.out.split("\n")].find((l) => re.test(l) && !(kind === "wifi" && /ethernet/i.test(l)));
  return line ? line.replace(/^[0-9a-f:.]+\s+|^Bus \d+ Device \d+: ID [0-9a-f:]+\s+/i, "").replace(/^[^:]*controller:\s*/i, "").replace(/\s*\(rev [^)]*\)/, "").trim().slice(0, 80) : "";
}

// ---------- made-up devices for tests ----------
const fakeStart = () => ({ wifiOn: true, conn: "Home Wi-Fi", nets: [{ ssid: "Home Wi-Fi", signal: 82, secure: true }, { ssid: "Cafe Guest", signal: 55, secure: false }, { ssid: "Neighbor 5G", signal: 31, secure: true }, { ssid: "School Net", signal: 64, secure: true, enterprise: true }],
  btOn: true, bt: [{ mac: "11:22:33:44:55:66", name: "Nebulux Earbuds", paired: false, connected: false }, { mac: "AA:BB:CC:DD:EE:01", name: "Wireless Mouse", paired: true, connected: true, battery: 64 }], vol: 60, bright: 80, power: null, ac: false });
let fake = fakeStart();

// ---------- the API ----------
// 5.1: what takes a while and stops in the middle when the computer turns off. The page asks for it before turning off (GET /busy).
const doing = new Set(), LONG = { "/files/zip": "Making a zip file", "/files/unzip": "Unpacking a zip file", "/files/compress": "Making a smaller copy", "/drives/format": "Erasing a drive", "/mail/send": "Sending an email", "/scan/go": "Scanning a page" };
const api = {
  async "GET /busy"() { return { list: [...doing, ...(extra && extra.busy ? extra.busy() : [])].map((x) => (x.app ? { app: x.app } : { text: x.text })) }; },
  async "GET /info"() {
    const cpu = (os.cpus()[0] || {}).model || "Unknown";
    return { kernel: FAKE ? "6.1.0-nebulux" : os.release(), arch: os.arch(), cpu: cpu.replace(/\s+/g, " ").trim(), threads: os.cpus().length, memoryGB: Math.round(os.totalmem() / 1073741824 * 10) / 10, host: os.hostname(), uptime: Math.round(os.uptime()) };
  },
  async "GET /wifi"() {
    if (FAKE) return { on: fake.wifiOn, device: true, connected: fake.wifiOn ? fake.conn : null, networks: fake.wifiOn ? fake.nets.map((n) => Object.assign({ active: n.ssid === fake.conn }, n)) : [] };
    const late = () => { throw new Error("Wi-Fi didn't answer in time. Try again in a moment."); }, radio = await run("nmcli", ["-t", "radio", "wifi"]); if (radio.lost) late();
    if (!radio.ok) return { on: false, device: false, connected: null, networks: [], error: "Wi-Fi control isn't available on this computer." };
    const hw = (await run("nmcli", ["-t", "-f", "WIFI-HW", "general"])).out.trim();
    const on = radio.out.trim() === "enabled";
    const dev = await run("nmcli", ["-t", "-f", "TYPE", "device"]); if (dev.lost) late();
    const hasWifi = dev.out.split("\n").some((l) => l.trim() === "wifi");
    if (!hasWifi) {
      const c = await chip("wifi");
      return { on, device: false, connected: null, networks: [], error: c ? "This computer's Wi-Fi chip (" + c + ") has no driver in Nebulux OS yet. A network cable or a USB Wi-Fi adapter works." : "This computer has no Wi-Fi chip that Nebulux OS can see (virtual computers like QEMU have none). A network cable works." };
    }
    if (/disabled|missing/i.test(hw) && !on) return { on, device: true, connected: null, networks: [], error: "Wi-Fi is switched off on the computer itself. Press its Wi-Fi or airplane key (or slide its Wi-Fi switch), then turn Wi-Fi on here. No such key or switch? Use Troubleshoot below and press Try to fix." };
    if (!on) return { on, device: true, connected: null, networks: [] };
    const list = await run("nmcli", ["-t", "-f", "IN-USE,SSID,SIGNAL,SECURITY", "device", "wifi", "list", "--rescan", "auto"], 20000); if (list.lost) late();
    const seen = new Map();
    for (const line of list.out.split("\n")) {
      if (!line.trim()) continue; const [use, ssid, signal, sec] = nmSplit(line);
      if (!ssid) continue; const n = { ssid, signal: +signal || 0, secure: !!(sec && sec !== "--"), enterprise: /802.1X/i.test(sec || ""), active: use === "*" };
      const old = seen.get(ssid); if (!old || n.active || (!old.active && n.signal > old.signal)) seen.set(ssid, n);
    }
    const networks = [...seen.values()].sort((a, b) => (b.active - a.active) || (b.signal - a.signal)).slice(0, 30);
    const act = networks.find((n) => n.active);
    return { on, device: true, connected: act ? act.ssid : null, networks };
  },
  async "POST /wifi/radio"(b) {
    const on = !!b.on; if (FAKE) { fake.wifiOn = on; return { ok: true }; }
    if (on) { const u = await run("rfkill", ["unblock", "wifi"]); if (!u.ok) await run("sudo", ["-n", "/usr/local/sbin/nebulux-netfix", "unblock"]); }
    const r = await run("nmcli", ["radio", "wifi", on ? "on" : "off"]); if (!r.ok) throw new Error(cleanErr(r.err)); return { ok: true };
  },
  async "POST /wifi/connect"(b) {
    if (!okSSID(b.ssid)) throw new Error("That network name doesn't look right.");
    // school and work networks (WPA2/WPA3-Enterprise): a username and a password, the usual PEAP with MSCHAPv2
    if (b.username != null) {
      const user = String(b.username), pw = String(b.password || "");
      if (!user || user.length > 128 || /[\x00-\x1f]/.test(user)) throw new Error("Type your username.");
      if (!pw || pw.length > 128 || /[\x00-\x1f]/.test(pw)) throw new Error("Type your password.");
      if (FAKE) { if (b.ssid === "School Net" && !(user === "student" && pw === "schoolpass")) throw new Error("The username or password is wrong."); fake.conn = b.ssid; return { ok: true }; }
      await run("nmcli", ["connection", "delete", "id", b.ssid], 10000);
      const add = await run("nmcli", ["connection", "add", "type", "wifi", "con-name", b.ssid, "ssid", b.ssid, "wifi-sec.key-mgmt", "wpa-eap", "802-1x.eap", "peap", "802-1x.phase2-auth", "mschapv2", "802-1x.identity", user, "802-1x.password", pw], 20000);
      if (!add.ok) throw new Error(cleanErr(add.err));
      const up = await run("nmcli", ["connection", "up", "id", b.ssid], 60000);
      if (!up.ok) { await run("nmcli", ["connection", "delete", "id", b.ssid], 10000); const e = cleanErr(up.err + " " + up.out); throw new Error(/secrets|auth|password|802-1x/i.test(e) ? "The username or password is wrong." : e); }
      return { ok: true };
    }
    if (!okPass(b.password)) throw new Error("Wi-Fi passwords are 8 to 63 characters.");
    if (FAKE) { if (b.ssid === "Neighbor 5G" && b.password !== "rightpass1") throw new Error("The password is wrong."); fake.conn = b.ssid; return { ok: true }; }
    const args = ["device", "wifi", "connect", b.ssid]; if (b.password) args.push("password", b.password);
    const r = await run("nmcli", args, 45000);
    if (!r.ok) { const e = cleanErr(r.err + " " + r.out); throw new Error(/secrets were required|password/i.test(e) ? "The password is wrong, or the network needs one." : e); }
    return { ok: true };
  },
  // Mobile hotspot: this computer shares its internet over Wi-Fi (NetworkManager's hotspot)
  async "GET /hotspot"() {
    if (FAKE) return { on: !!fake.hotspot, name: fake.hotspot ? fake.hotspot.name : "", clients: fake.hotspot ? 1 : 0 };
    const act = (await run("nmcli", ["-t", "-f", "NAME,TYPE,DEVICE", "connection", "show", "--active"])).out.split("\n").map(nmSplit).find((x) => x[0] === "Hotspot");
    if (!act) return { on: false };
    const ssid = (await run("nmcli", ["-g", "802-11-wireless.ssid", "connection", "show", "Hotspot"])).out.trim();
    return { on: true, name: ssid, device: act[2] };
  },
  async "POST /hotspot"(b) {
    if (!b.on) { if (FAKE) { fake.hotspot = null; return { ok: true }; } await run("nmcli", ["connection", "down", "Hotspot"], 15000); return { ok: true }; }
    if (!okSSID(b.name)) throw new Error("Give the hotspot a name.");
    if (typeof b.password !== "string" || b.password.length < 8 || b.password.length > 63 || /[\x00-\x1f]/.test(b.password)) throw new Error("The hotspot password needs 8 to 63 characters.");
    if (FAKE) { if (!fake.wifiOn) throw new Error("Turn on Wi-Fi first."); fake.hotspot = { name: b.name }; return { ok: true }; }
    const dev = (await run("nmcli", ["-t", "-f", "DEVICE,TYPE", "device"])).out.split("\n").map(nmSplit).find((x) => x[1] === "wifi");
    if (!dev) throw new Error("This computer has no Wi-Fi to share with.");
    // The hotspot is made with settings every phone and Wi-Fi chip agrees on: WPA2 with AES only, no protected
    // management frames, 2.4 GHz channel 6. (NetworkManager's quick hotspot turns on options that Realtek RTW89 chips
    // handle badly, and phones then say the right password is wrong.)
    await run("nmcli", ["connection", "down", "Hotspot"], 10000); await run("nmcli", ["connection", "delete", "id", "Hotspot"], 10000);
    const add = await run("nmcli", ["connection", "add", "type", "wifi", "ifname", dev[0], "con-name", "Hotspot", "autoconnect", "no", "ssid", b.name,
      "802-11-wireless.mode", "ap", "802-11-wireless.band", "bg", "802-11-wireless.channel", "6",
      "ipv4.method", "shared", "ipv6.method", "ignore",
      "wifi-sec.key-mgmt", "wpa-psk", "wifi-sec.proto", "rsn", "wifi-sec.pairwise", "ccmp", "wifi-sec.group", "ccmp", "wifi-sec.pmf", "disable", "wifi-sec.psk", b.password], 20000);
    if (!add.ok) throw new Error(cleanErr(add.err));
    const r = await run("nmcli", ["connection", "up", "id", "Hotspot"], 40000);
    if (!r.ok) { await run("nmcli", ["connection", "delete", "id", "Hotspot"], 10000); throw new Error(/not support|AP mode|failed to|802-11-wireless/i.test(r.err) ? "This computer's Wi-Fi chip can't share a hotspot." : cleanErr(r.err)); }
    return { ok: true };
  },
  // the connected Wi-Fi network's details: signal, band and channel, speed, security, addresses
  async "GET /wifi/details"() {
    if (FAKE) return fake.conn ? { ssid: fake.conn, signal: 82, freq: 5180, band: "5 GHz", channel: 36, rate: "866 Mbit/s", security: "WPA2", ip: "192.168.1.42/24", gateway: "192.168.1.1", dns: ["192.168.1.1"], device: "wlp2s0", mac: "3C:21:9C:00:11:22" } : { ssid: null };
    const dev = (await run("nmcli", ["-t", "-f", "DEVICE,TYPE,STATE", "device"])).out.split("\n").map(nmSplit).find((x) => x[1] === "wifi" && /^connected/.test(x[2] || ""));
    if (!dev) return { ssid: null };
    const show = (await run("nmcli", ["-t", "-f", "GENERAL.CONNECTION,GENERAL.HWADDR,IP4.ADDRESS,IP4.GATEWAY,IP4.DNS", "device", "show", dev[0]])).out;
    const get = (k) => show.split("\n").filter((l) => l.startsWith(k)).map((l) => l.slice(l.indexOf(":") + 1).replace(/\\:/g, ":"));
    const list = (await run("nmcli", ["-t", "-f", "IN-USE,SSID,SIGNAL,FREQ,RATE,SECURITY,CHAN", "device", "wifi", "list", "--rescan", "no"], 8000)).out.split("\n").map(nmSplit).find((x) => x[0] === "*") || [];
    const freq = parseInt(list[3], 10) || 0;
    return { ssid: list[1] || get("GENERAL.CONNECTION")[0] || null, signal: +list[2] || 0, freq, band: freq >= 5925 ? "6 GHz" : freq >= 4900 ? "5 GHz" : freq ? "2.4 GHz" : "", channel: +list[6] || 0, rate: list[4] || "", security: list[5] || "", ip: get("IP4.ADDRESS")[0] || "", gateway: get("IP4.GATEWAY")[0] || "", dns: get("IP4.DNS"), device: dev[0], mac: get("GENERAL.HWADDR")[0] || "" };
  },
  // Wi-Fi networks this computer remembers, forgetting one, and joining a hidden network
  async "GET /wifi/known"() {
    if (FAKE) return { known: (fake.known || ["Home Wi-Fi", "School Wi-Fi"]).slice() };
    const r = await run("nmcli", ["-t", "-f", "NAME,TYPE", "connection", "show"]);
    return { known: r.out.split("\n").map(nmSplit).filter((x) => x[1] === "802-11-wireless" && x[0]).map((x) => x[0]).slice(0, 60) };
  },
  async "POST /wifi/forget"(b) {
    if (!okSSID(b.name)) throw new Error("That network name doesn't look right.");
    if (FAKE) { fake.known = (fake.known || ["Home Wi-Fi", "School Wi-Fi"]).filter((n) => n !== b.name); return { ok: true }; }
    const r = await run("nmcli", ["connection", "delete", "id", b.name], 15000); if (!r.ok) throw new Error(cleanErr(r.err)); return { ok: true };
  },
  // 5.0.2: a saved network's password, to share it (Settings asks for the person's own password first). The QR code
  // needs the network's real name (the saved connection can be named differently), so that comes back too.
  async "POST /wifi/secret"(b) {
    if (!okSSID(b.name)) throw new Error("That network name doesn't look right.");
    if (FAKE) { const k = (fake.known || ["Home Wi-Fi", "School Wi-Fi"]); if (!k.includes(b.name)) throw new Error("That network isn't saved any more.");
      if (b.name === "School Wi-Fi") return { ssid: b.name, enterprise: true }; return { ssid: b.name, password: b.name === "Home Wi-Fi" ? "sunflower;42" : "", open: b.name !== "Home Wi-Fi" }; }
    const r = await run("nmcli", ["-s", "-t", "connection", "show", "id", b.name], 10000);
    if (!r.ok) throw new Error("That network isn't saved any more.");
    const v = {}; for (const line of r.out.split("\n")) { const i = line.indexOf(":"); if (i > 0) v[line.slice(0, i)] = line.slice(i + 1).replace(/\\(.)/g, "$1"); }
    const km = v["802-11-wireless-security.key-mgmt"] || "", ssid = v["802-11-wireless.ssid"] || b.name;
    if (/eap|ieee8021x/.test(km)) return { ssid, enterprise: true };
    if (!km || km === "none" && !v["802-11-wireless-security.wep-key0"]) return { ssid, password: "", open: true };
    const pw = v["802-11-wireless-security.psk"] || v["802-11-wireless-security.wep-key0"] || "";
    if (!pw || pw === "<hidden>") throw new Error("Nebulux OS couldn't read this network's password.");
    return { ssid, password: pw, wep: km === "none" };
  },
  async "POST /wifi/hidden"(b) {
    if (!okSSID(b.ssid)) throw new Error("Type the network's name.");
    if (!okPass(b.password)) throw new Error("Wi-Fi passwords are 8 to 63 characters.");
    if (FAKE) { if (b.ssid !== "Hidden Lab") throw new Error("No network called " + b.ssid + " answered. Check the name (capital letters count)."); fake.conn = b.ssid; return { ok: true }; }
    const args = ["device", "wifi", "connect", b.ssid, "hidden", "yes"]; if (b.password) args.push("password", b.password);
    const r = await run("nmcli", args, 45000);
    if (!r.ok) { const e = cleanErr(r.err + " " + r.out); throw new Error(/no network with ssid|not found/i.test(e) ? "No network called " + b.ssid + " answered. Check the name (capital letters count)." : /secrets were required|password/i.test(e) ? "The password is wrong." : e); }
    return { ok: true };
  },
  async "POST /wifi/disconnect"() {
    if (FAKE) { fake.conn = null; return { ok: true }; }
    const dev = await run("nmcli", ["-t", "-f", "DEVICE,TYPE,STATE", "device"]);
    for (const line of dev.out.split("\n")) { const [d, t, s] = nmSplit(line); if (t === "wifi" && /^connected/.test(s || "")) await run("nmcli", ["device", "disconnect", d]); }
    return { ok: true };
  },
  async "GET /net"() {
    if (FAKE) return { online: true, kind: fake.conn ? "wifi" : "ethernet", name: fake.conn || "Wired" };
    const r = await run("nmcli", ["-t", "-f", "TYPE,STATE,CONNECTION", "device"]); if (r.lost) throw new Error("The network didn't answer in time."); // (that isn't "offline")
    for (const line of r.out.split("\n")) { const [t, s, c] = nmSplit(line); if ((t === "ethernet" || t === "wifi") && s === "connected") return { online: true, kind: t, name: c || (t === "wifi" ? "Wi-Fi" : "Wired") }; }
    return { online: false, kind: null, name: null };
  },
  async "GET /bt"() {
    if (FAKE) return { available: true, on: fake.btOn, devices: fake.btOn ? fake.bt.filter((d) => d.paired) : [] };
    const show = await run("bluetoothctl", ["show"], 6000);
    if (!show.ok || /No default controller/i.test(show.out + show.err)) { const c = await chip("bt"); return { available: false, on: false, devices: [], chip: c, error: c ? "This computer's Bluetooth chip (" + c + ") isn't working in Nebulux OS yet." : "This computer has no Bluetooth chip that Nebulux OS can see (virtual computers like QEMU have none)." }; }
    const on = /Powered:\s*yes/i.test(show.out);
    return { available: true, on, devices: on ? await btList(true) : [] };
  },
  async "POST /bt/power"(b) {
    const on = !!b.on; if (FAKE) { fake.btOn = on; return { ok: true }; }
    if (on) await run("rfkill", ["unblock", "bluetooth"]);
    const r = await run("bluetoothctl", ["power", on ? "on" : "off"], 8000); if (!r.ok || /Failed/i.test(r.out)) throw new Error("Bluetooth couldn't be turned " + (on ? "on." : "off.")); return { ok: true };
  },
  async "POST /bt/scan"() {
    if (FAKE) return { devices: fake.bt };
    await run("rfkill", ["unblock", "bluetooth"]); await run("bluetoothctl", ["pairable", "on"], 5000);
    await run("bluetoothctl", ["--timeout", "10", "scan", "on"], 14000);
    return { devices: await btList(false) };
  },
  async "POST /bt/pair"(b) {
    if (!okMAC(b.mac)) throw new Error("That device address doesn't look right.");
    if (FAKE) { const d = fake.bt.find((x) => x.mac === b.mac); if (!d) throw new Error("That device isn't nearby any more."); d.paired = d.connected = true; return { ok: true }; }
    const p = await run("bluetoothctl", ["--timeout", "25", "pair", b.mac], 30000);
    if (!/Pairing successful|AlreadyExists/i.test(p.out + p.err)) throw new Error("Pairing didn't finish. Put the device in pairing mode and try again.");
    await run("bluetoothctl", ["trust", b.mac], 8000);
    await run("bluetoothctl", ["--timeout", "15", "connect", b.mac], 20000);
    return { ok: true };
  },
  async "POST /bt/remove"(b) {
    if (!okMAC(b.mac)) throw new Error("That device address doesn't look right.");
    if (FAKE) { const d = fake.bt.find((x) => x.mac === b.mac); if (d) d.paired = d.connected = false; return { ok: true }; }
    await run("bluetoothctl", ["remove", b.mac], 8000); return { ok: true };
  },
  async "GET /volume"() {
    if (FAKE) return { volume: fake.vol };
    const p = await run("pactl", ["get-sink-volume", "@DEFAULT_SINK@"], 4000); const pm = /(\d+)%/.exec(p.out); if (p.ok && pm) return { volume: +pm[1] };
    const r = await run("amixer", ["-M", "sget", "Master"]); const m = /\[(\d+)%\]/.exec(r.out); return { volume: m ? +m[1] : null };
  },
  async "POST /volume"(b) {
    const v = pct(b.volume); if (FAKE) { fake.vol = v; return { ok: true }; }
    const p = await run("pactl", ["set-sink-volume", "@DEFAULT_SINK@", v + "%"], 4000);
    if (p.ok) { await run("pactl", ["set-sink-mute", "@DEFAULT_SINK@", v ? "0" : "1"], 4000); return { ok: true }; }
    await run("amixer", ["-q", "-M", "sset", "Master", v + "%", v ? "unmute" : "mute"]); return { ok: true };
  },
  // the microphone: mute or unmute it (the laptop's microphone key). 5.0.0: mic.js replaces this with one that
  // also picks the microphone and its volume (and still takes { mute })
  async "POST /mic"(b) {
    const mute = !!b.mute; if (FAKE) { fake.micMuted = mute; return { ok: true, muted: mute }; }
    const p = await run("pactl", ["set-source-mute", "@DEFAULT_SOURCE@", mute ? "1" : "0"], 4000);
    if (!p.ok) await run("amixer", ["-q", "sset", "Capture", mute ? "nocap" : "cap"], 4000);
    return { ok: true, muted: mute };
  },
  async "GET /brightness"() {
    if (FAKE) return { brightness: fake.bright };
    const r = await run("brightnessctl", ["-m"]); const m = /,(\d+)%,/.exec(r.out); return { brightness: r.ok && m ? +m[1] : null };
  },
  async "POST /brightness"(b) {
    const v = Math.max(5, pct(b.brightness)); if (FAKE) { fake.bright = v; return { ok: true }; }
    await run("brightnessctl", ["-q", "set", v + "%"]); return { ok: true };
  },
  async "POST /power"(b) {
    const kind = b.kind === "restart" ? "reboot" : b.kind === "off" ? "poweroff" : b.kind === "sleep" ? "suspend" : null; if (!kind) throw new Error("Unknown power choice.");
    if (FAKE) { fake.power = kind; if (saving && kind !== "suspend") await saving.last(); return { ok: true }; }
    if (guard) guard.off(kind === "suspend" ? 60000 : 600000);
    if (state) await Promise.race([state.idle(), new Promise((r) => setTimeout(r, 4000))]); // what's being saved is on the drive first
    if (saving && kind !== "suspend") await saving.last(); // (saving was just turned on: what's done since then goes to the USB)
    if (kind !== "suspend") await run("sync", [], 6000);
    if (lastcall && kind !== "suspend") lastcall.mine(); setTimeout(() => run("systemctl", [kind]), 300); return { ok: true };
  },
  // the time zone: read it, set it, or look it up once from this computer's internet address (when asked)
  // (5.1: read where it's kept; the system's own tool remembers the last one for a while)
  async "GET /timezone"() {
    if (FAKE) return { zone: fake.tz || "UTC" };
    return { zone: zoneNow() || (await run("timedatectl", ["show", "-p", "Timezone", "--value"], 4000)).out.trim() || "UTC" };
  },
  async "POST /timezone"(b) {
    let zone = String(b.zone || ""), hit = null; const NO = "The time zone couldn't be looked up. Check the internet connection, or pick it yourself.";
    if (b.detect) {
      if (FAKE) { fake.tzAsked = (fake.tzAsked || 0) + 1; if (fake.tzFail) throw new Error(NO); zone = "America/Chicago"; }
      else {
        // (5.1: the answer says what time it is, too, so the right time and the zone come together. Before, the clock was wrong by hours in between)
        const get = async (u) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 6000); try { const r = await fetch(u, { signal: c.signal }), at = Date.parse(r.headers.get("date") || ""), m = mono(), z = r.ok ? (await r.json()).timezone : ""; return z ? { z: String(z), at: at > 1.7e12 ? at : 0, m } : null; } catch (e) { return null; } finally { clearTimeout(t); } };
        // (worldtimeapi.org, the second one before 5.1, doesn't answer any more)
        // (what they said stays good for half an hour: when it couldn't be set yet, nobody is asked again)
        hit = (zoneHit && mono() - zoneHit.m < 1800000 && zoneHit) || (await get("https://ipapi.co/json/")) || (await get("https://get.geojs.io/v1/ip/geo.json")); zoneHit = hit; zone = hit ? hit.z : "";
        if (!zone) throw new Error(NO);
      }
    }
    if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(zone) || zone.includes("..")) throw new Error("That time zone doesn't look right.");
    if (FAKE) { fake.tz = zone; return { ok: true, zone }; }
    // on a USB from before 5.1 the computer's own clock gets the time from here when the zone changes, and Windows reads that clock too. So the
    // time has to be right first; until it is, the page asks again later.
    const FIX = "/usr/local/sbin/nebulux-netfix", text = (() => { try { return fs.readFileSync(FIX, "utf8"); } catch (e) { return ""; } })(), news = text.includes("timezone ZONE [SECONDS]");
    if (!news && b.detect && zone !== zoneNow()) {
      const right = async () => /yes/.test((await run("timedatectl", ["show", "-p", "NTPSynchronized", "--value"], 4000)).out);
      if (!(await right())) { if (/\btimesync\)/.test(text)) await run("sudo", ["-n", FIX, "timesync"], 10000); let ok = false; for (let i = 0; i < 10 && !ok; i++) { await new Promise((r) => setTimeout(r, 1000)); ok = await right(); } if (!ok) throw new Error("The time zone is set as soon as the clock is right."); }
    }
    const r = await run("sudo", ["-n", FIX, "timezone", zone, ...(news && hit && hit.at ? [String(Math.round((hit.at + mono() - hit.m) / 1000))] : [])], 10000);
    if (!r.ok) throw new Error("The time zone couldn't be changed on this computer.");
    zoneHit = null; tick(); if (BOOTTEST) fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG clock=" + zone.replace(/[^\w/+-]/g, "") + " " + Math.round(Date.now() / 1000) + " " + (() => { try { return fs.readFileSync("/sys/class/rtc/rtc0/since_epoch", "utf8").trim(); } catch (e) { return 0; } })() + " " + new Date().getHours() + "\n", () => {}); // (the boot test compares it with the real time)
    return { ok: true, zone };
  },
  // what the computer's power button does: sleep (the usual), shut down, or nothing
  async "POST /powerkey"(b) {
    const what = { sleep: "suspend", off: "poweroff", nothing: "ignore" }[b.what]; if (!what) throw new Error("Pick Sleep, Shut down or Nothing.");
    if (FAKE) { fake.powerkey = what; return { ok: true }; }
    const r = await run("sudo", ["-n", "/usr/local/sbin/nebulux-netfix", "powerkey", what], 10000); if (!r.ok) throw new Error("That couldn't be changed on this computer."); return { ok: true };
  },
  // 4.10.0: what closing a laptop's lid does (older USBs don't have this in their system part yet)
  async "POST /lid"(b) {
    const what = { sleep: "suspend", off: "poweroff", nothing: "ignore" }[b.what]; if (!what) throw new Error("Pick Sleep, Shut down or Do nothing.");
    if (FAKE) { fake.lid = what; return { ok: true }; }
    const r = await run("sudo", ["-n", "/usr/local/sbin/nebulux-netfix", "lid", what], 10000); if (!r.ok) throw new Error(/usage|suspend, poweroff/.test(r.err || r.out || "") ? "This comes with the Nebulux OS 4.10.0 USB. Make a new USB to change it." : "That couldn't be changed on this computer."); return { ok: true };
  },
  async "GET /battery"() {
    if (FAKE) return { present: true, percent: 76, charging: false, minutes: 205, health: 93, ac: !!fake.ac };
    let list = []; try { list = fs.readdirSync("/sys/class/power_supply"); } catch (e) { return { present: false }; }
    // 5.0.9: is the charger plugged in (Game Mode uses best performance only then)? A wall charger, or a USB-C one
    const sup = (d, f) => { try { return fs.readFileSync("/sys/class/power_supply/" + d + "/" + f, "utf8").trim(); } catch (e) { return ""; } };
    const ac = list.some((d) => /^(Mains|USB)/.test(sup(d, "type")) && sup(d, "scope") !== "Device" && sup(d, "online") === "1");
    for (const d of list) {
      const base = "/sys/class/power_supply/" + d, rd = (f) => { try { return fs.readFileSync(base + "/" + f, "utf8").trim(); } catch (e) { return ""; } };
      if (rd("type") !== "Battery" || rd("scope") === "Device") continue;
      const cap = +rd("capacity"); if (!(cap >= 0)) continue;
      const status = rd("status"), charging = /^(Charging|Full)$/.test(status);
      // time left (or until full): energy and power, or charge and current, whichever the battery reports
      const now = +rd("energy_now") || +rd("charge_now"), full = +rd("energy_full") || +rd("charge_full"), rate = Math.abs(+rd("power_now") || +rd("current_now"));
      let minutes = 0;
      if (rate > 0 && now > 0) minutes = Math.round(((status === "Charging" ? Math.max(0, full - now) : status === "Discharging" ? now : 0) / rate) * 60);
      // how much it still holds next to when it was new
      const design = +rd("energy_full_design") || +rd("charge_full_design");
      return { present: true, ac: ac || charging, percent: Math.min(100, cap), charging, minutes: minutes > 0 && minutes < 48 * 60 ? minutes : 0, health: design > 0 && full > 0 ? Math.min(100, Math.round((full / design) * 100)) : 0 };
    }
    return { present: false };
  },
  async "POST /diag"(b) {
    if (b.trace) { if (process.env.NX_TRACE === "2") console.log(Date.now() % 1e6, "page", String(b.trace).replace(/[^ -~]/g, "?").slice(0, 200)); return { ok: true }; }
    if (b.sweep) { if (!FAKE) fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG sweep=" + String(b.sweep).replace(/[^a-z0-9-]/g, "").slice(0, 20) + "\n", () => {}); return { ok: true }; }
    if (b.stage) { if (!FAKE) fs.appendFile("/dev/ttyS0", "NEBULUX-BOOT " + String(b.stage).replace(/[^a-z-]/g, "").slice(0, 20) + " at " + os.uptime().toFixed(1) + "s\n", () => {}); if (!FAKE && b.size) run("xrdb", ["-query"], 4000).then((r) => fs.appendFile("/dev/ttyS0", "NEBULUX-SCALE screen " + String(b.size).replace(/[^\d.x ]/g, "").slice(0, 24) + " dpi " + ((/^Xft\.dpi:\s*(\d+)/m.exec(r.out) || [])[1] || "96") + "\n", () => {})); return { ok: true }; }
    const line = "NEBULUX-DIAG " + (b.open ? "open=" + String(b.open).replace(/[^a-z0-9-]/gi, "").slice(0, 20) : ["ext=" + (b.ext ? 1 : 0), "screen=" + (+b.w || 0) + "x" + (+b.h || 0), "native=1", "voices=" + (Number.isFinite(+b.voices) ? +b.voices : -1)].join(" ")) + "\n";
    if (!FAKE) fs.appendFile("/dev/ttyS0", line, () => {});
    if (!BOOTTEST || b.open || !unchecked()) return { ok: true };
    // film the screen for 2 seconds to show screen recording works
    if (fs.existsSync("/usr/bin/gst-launch-1.0")) {
      const out = "/tmp/nx-rec-test.webm"; try { fs.rmSync(out, { force: true }); } catch (e) { /* none */ }
      const p = require("child_process").spawn("gst-launch-1.0", ["-e", "ximagesrc", "use-damage=false", "num-buffers=30", "!", "video/x-raw,framerate=15/1", "!", "videoconvert", "!", "vp8enc", "deadline=1", "cpu-used=8", "!", "webmmux", "!", "filesink", "location=" + out], { stdio: "ignore" });
      p.on("error", () => {}); p.on("exit", () => { let n = 0; try { n = fs.statSync(out).size; } catch (e) { /* none */ } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG screenrec=" + n + "\n", () => {}); });
      // and mono audio: on, then off again
      (async () => { let r = "fail"; try { const on = await api["POST /sound/mono"]({ on: true }); const off = await api["POST /sound/mono"]({ on: false }); r = on.on && !off.on ? "ok" : "fail"; } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 40); } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG mono=" + r + "\n", () => {}); })();
      // and Task Manager's Processes: how many programs it sees, and how many of them are Nebulux OS's own
      api["GET /processes"]().then((r) => { const L = r.processes || []; fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG procs=" + (r.total || L.length) + " core=" + L.filter((x) => x.core).length + " shell=" + (r.shell ? 1 : 0) + "\n", () => {}); }).catch(() => fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG procs=0\n", () => {}));
      // and Screen and sleep's idle reading (xprintidle); a computer that's too busy to answer in time is asked again, as the page does it
      (async () => { let r = "none"; for (let k = 0; k < 4 && r !== "ok"; k++) { if (k) await new Promise((ok) => setTimeout(ok, 4000)); try { r = (await api["GET /idle"]()).known ? "ok" : "none"; } catch (e) { r = "late"; } } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG idle=" + r + "\n", () => {}); })();
      // 4.10.1: Display resolution reads the screen's sizes and rates (only read: the boot test's pictures need the screen as it is)
      (async () => { let r = "none"; try { const d = await api["POST /display/modes"]({}), s = (d.screens || [])[0]; if (s) r = s.sizes.length + "," + s.w + "x" + s.h + "@" + s.rate + "," + s.rotate; } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG modes=" + r + "\n", () => {}); })();
      // and Mouse keys, Filter keys, then keyboard languages, one after another (5.0.9: setting a keyboard resets the other two,
      // so at the same time they got in each other's way), and Mouse keys stay on when a second keyboard is added (kbkeep)
      (async () => {
        const note = (k, r) => new Promise((ok) => fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG " + k + "=" + r + "\n", () => ok()));
        { let r = "fail"; try { for (let k = 0; k < 4 && r !== "ok" && api["POST /mousekeys"]; k++) { if (k) await new Promise((ok) => setTimeout(ok, 1500)); await api["POST /mousekeys"]({ on: true }); const a = await api["GET /mousekeys"](); await api["POST /mousekeys"]({ on: false }); const b2 = await api["GET /mousekeys"](); r = a.on && !b2.on ? "ok" : "no-change"; } } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } await note("mousekeys", r); }
        { let r = "fail"; try { if (api["POST /filterkeys"]) { await api["POST /filterkeys"]({ on: true, hold: 500 }); const a = await api["GET /filterkeys"](); await api["POST /filterkeys"]({ on: false }); const b2 = await api["GET /filterkeys"](); r = a.on && !b2.on ? "ok" : "no-change"; } } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } await note("filterkeys", r); }
        { let r = "fail"; try { if (api["POST /mousekeys"] && api["POST /keyboard/group"]) { await api["POST /mousekeys"]({ on: true }); await api["POST /keyboard"]({ layouts: ["us", "de"] }); const a = await api["GET /mousekeys"](); await api["POST /mousekeys"]({ on: false }); r = a.on ? "ok" : "lost"; } } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } await note("kbkeep", r); }
        { let r = "fail"; try { if (api["POST /keyboard/group"]) { const seen = []; const on = (o) => { if (o && o.kb) seen.push(o.kb.group); }; await api["POST /keyboard"]({ layouts: ["us", "de"] }); await new Promise((ok) => setTimeout(ok, 1500)); const g0 = (await api["GET /keyboard"]()).group; const sw = await api["POST /keyboard/group"]({ group: 1 }).catch((e) => ({ err: e.message })); const k1 = await api["GET /keyboard"](), g1 = k1.group; on.why = sw.err || k1.why || ""; await api["POST /keyboard/group"]({ group: 0 }); await new Promise((ok) => setTimeout(ok, 800)); await api["POST /keyboard"]({ layouts: ["us"] }); r = g0 === 0 && g1 === 1 ? "ok" : ("groups-" + g0 + "-" + g1 + (on.why ? "-" + on.why : "")).replace(/\s+/g, "_").slice(0, 150); } } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } await note("kblang", r); }
      })();
      // 4.10.1: This connection: Metered turns on and off on the real connection (DNS is left alone, other checks use the internet)
      setTimeout(async () => { let r = "fail"; try { if (api["GET /netconn"]) { const c0 = await api["GET /netconn"](); if (!c0.connected) r = "no-connection"; else { await api["POST /netconn"]({ metered: true }); const a = await api["GET /netconn"](); await api["POST /netconn"]({ metered: false }); const b2 = await api["GET /netconn"](); r = a.metered && !b2.metered ? "ok-" + c0.kind : "no-change"; } } } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG netconn=" + r + "\n", () => {}); }, 20000);
      setTimeout(async () => { let r = "fail"; try { if (api["GET /mic"]) { const m0 = await api["GET /mic"](); if (!m0.inputs.length) r = "no-microphone"; else { await api["POST /mic"]({ volume: 65 }); const a = await api["GET /mic"](); await api["POST /mic"]({ volume: m0.volume || 100 }); r = a.volume === 65 ? "ok-" + m0.inputs.length : "no-change-" + a.volume; } } } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "_").slice(0, 60); } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG mic=" + r + "\n", () => {}); }, 22000);
      setTimeout(async () => { let r = "none"; try { if (api.notifySelfTest) r = await api.notifySelfTest(); } catch (e) { r = "fail"; } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG notify=" + r + "\n", () => {}); }, 24000);
      setTimeout(async () => { let r = "none"; try { if (api.mediaSelfTest) r = await api.mediaSelfTest(); } catch (e) { r = "fail"; } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG media=" + r + "\n", () => {}); }, 27000);
      setTimeout(async () => { let r = "none"; try { if (api.appuseSelfTest) r = await api.appuseSelfTest(); } catch (e) { r = "fail"; } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG appuse=" + String(r).replace(/\s/g, "_") + "\n", () => {}); }, 31000);
      // an AppImage in Downloads is made runnable and started: a tiny stand-in that waits 6 seconds
      setTimeout(async () => { let r = "fail"; const f = path.join(os.homedir(), "Downloads", "nx-boot-test.AppImage"); try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, "#!/bin/sh\nsleep 6\n"); const o = await api["POST /appimage/open"]({ path: f }); r = o.started ? "ok" : "exited"; } catch (e) { r = "fail:" + String(e.message).replace(/\s/g, "_").slice(0, 60); } setTimeout(() => { try { fs.rmSync(f, { force: true }); } catch (e) { /* gone */ } }, 9000); fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG appimage=" + r + "\n", () => {}); }, 33000);
      // 5.1.0: an alarm sets the computer's own clock to wake it up, and takes it back
      setTimeout(async () => { let r = "fail"; const read = () => { try { return +fs.readFileSync("/sys/class/rtc/rtc0/wakealarm", "utf8").trim() || 0; } catch (e) { return -1; } }; try { const had = read(), a = await api["POST /alarm/next"]({ at: Date.now() + 3600000 }), on = read(); await api["POST /alarm/next"]({ at: 0 }); const off = read(); r = had < 0 ? "no-clock" : a.ok && on > 0 && off === 0 ? "ok" : "got-" + a.ok + "-" + on + "-" + off; } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG wakealarm=" + r + "\n", () => {}); }, 35000);
      // 5.0.3: Keyboard repeat really changes X's repeat (xset q), then goes back; Cleanup recommendations walks the folders
      setTimeout(async () => { let r = "fail"; try { await api["POST /keyrepeat"]({ delay: 3, rate: 10 }); const q = await run("xset", ["q"], 4000), m = /auto repeat delay:\s*(\d+)\s+repeat rate:\s*(\d+)/.exec(q.out || ""); await run("xset", ["r", "rate"], 4000); /* back to the usual */ r = m ? (m[1] === "250" && m[2] === "30" ? "ok" : "got-" + m[1] + "-" + m[2]) : "no-xset"; } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG keyrep=" + r + "\n", () => {}); }, 34000);
      setTimeout(async () => { let r = "fail"; try { const s2 = await api["GET /storage/suggest"](); r = Array.isArray(s2.big) && Array.isArray(s2.old) ? "ok-" + s2.big.length + "-" + s2.old.length + (s2.partial ? "-partial" : "") : "bad"; } catch (e) { r = "fail:" + String(e.message).replace(/\s+/g, "-").slice(0, 60); } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG cleanrec=" + r + "\n", () => {}); }, 36000);
      // and Night light on the whole display (on, then back off)
      (async () => { let r = "fail"; try { const a = await api["POST /night"]({ on: true, strength: 50 }); await api["POST /night"]({ on: false }); r = a.screens > 0 ? "ok" : "noscreen"; } catch (e) { r = "fail"; } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG night=" + r + "\n", () => {}); })();
      // and Copy text: a screenshot of the desktop has words in it (the taskbar, the icons), which Tesseract should read
      setTimeout(async () => { let n = 0; try { for (let k = 0; k < 3 && n < 3; k++) { if (k) await new Promise((ok) => setTimeout(ok, 3000)); /* (other checks may be dimming or changing the screen) */ const s2 = await api["POST /screenshot"](); const t = await api["POST /ocr"]({ path: s2.path }); n = (t.text.match(/[A-Za-z]{3,}/g) || []).length; try { fs.rmSync(s2.path); } catch (e) { /* fine */ } } } catch (e) { n = -1; } fs.appendFile("/dev/ttyS0", "NEBULUX-DIAG ocr=" + n + "\n", () => {}); }, 4000);
    }
    {
      const tree = await run("xwininfo", ["-root", "-children"], 5000), mouse = await run("xdotool", ["getmouselocation", "--shell"], 3000), act = await run("xdotool", ["getactivewindow", "getwindowname"], 3000);
      const lines = tree.out.split("\n").filter((l) => /0x[0-9a-f]+/.test(l)).slice(0, 40).map((l) => "NEBULUX-X " + l.trim()).join("\n");
      fs.appendFile("/dev/ttyS0", lines + "\nNEBULUX-X mouse " + mouse.out.replace(/\n/g, " ") + " active=" + act.out.trim() + "\n", () => {});
      // what Wi-Fi and Bluetooth say on this computer
      try { const w = await api["GET /wifi"](), bt = await api["GET /bt"](); fs.appendFile("/dev/ttyS0", "NEBULUX-HW wifi: " + (w.error || (w.device ? (w.on ? "on, " + w.networks.length + " networks" : "off") : "no device")) + "\nNEBULUX-HW bluetooth: " + (bt.error || (bt.available ? (bt.on ? "on" : "off") : "none")) + "\n", () => {}); } catch (e) { /* skip */ }
      // the network troubleshooter's fixes are allowed (sudo answers with the script's usage, not a password prompt)
      try { const nf = await run("sudo", ["-n", "/usr/local/sbin/nebulux-netfix"], 5000); fs.appendFile("/dev/ttyS0", "NEBULUX-HW netfix: " + (/usage: nebulux-netfix/.test(nf.err + nf.out) ? "allowed" : "NOT allowed: " + (nf.err || nf.out).trim().slice(0, 120)) + "\n", () => {}); } catch (e) { /* skip */ }
      // the system video player (AVI, WMV and other videos the web engine can't play)
      // 4.8.8: printing answers (cups), part of the memory is compressed (zram), and earlyoom watches over it
      try { const P = await api["GET /printers"](), ls = await run("lpstat", ["-r"], 8000), z = fs.readFileSync("/proc/swaps", "utf8"), e = await run("systemctl", ["is-active", "earlyoom", "avahi-daemon"], 5000);
        fs.appendFile("/dev/ttyS0", "NEBULUX-HW printing: " + (P.available && /is running/.test(ls.out) ? "ok, " + P.printers.length + " found" : "no (" + (ls.out + ls.err).trim().slice(0, 120) + ")") + "\nNEBULUX-HW zram: " + (/zram/.test(z) ? "ok" : "no") + "\nNEBULUX-HW earlyoom and avahi: " + e.out.trim().replace(/\s+/g, " ") + "\n", () => {}); } catch (er) { fs.appendFile("/dev/ttyS0", "NEBULUX-HW printing: error " + er.message + "\n", () => {}); }
      // 5.0.9: what Debian's live start-up did at every start is now done while the .iso is built (the account and its
      // groups, the language, the time zone, the keyboard), and the certificate is made just after start-up: all as before
      setTimeout(async () => { const bad = [];
        try {
          const have = new Set(fs.readFileSync("/etc/group", "utf8").split("\n").map((l) => l.split(":")[0])), mine = (await run("id", ["-nG"], 3000)).out.trim().split(/\s+/);
          for (const g of ["audio", "video", "input", "render", "plugdev", "netdev", "bluetooth", "dialout", "scanner", "systemd-journal", "sudo"]) if (have.has(g) && !mine.includes(g)) bad.push("group-" + g);
          if (fs.statSync(os.homedir()).uid !== process.getuid()) bad.push("home-owner");
          if (!fs.existsSync(path.join(os.homedir(), ".xinitrc"))) bad.push("home-skel");
          if (process.env.LANG !== "en_US.UTF-8") bad.push("lang-" + (process.env.LANG || "none"));
          if (!/^en_US\.utf8$/mi.test((await run("locale", ["-a"], 4000)).out)) bad.push("locale-missing");
          if (!/^LANG=en_US\.UTF-8$/m.test((await run("systemctl", ["show-environment"], 4000)).out)) bad.push("services-lang");
          if (!/^XKBLAYOUT="us"/m.test(fs.readFileSync("/etc/default/keyboard", "utf8"))) bad.push("keyboard");
          if (!fs.existsSync("/etc/localtime")) bad.push("timezone");
          const lc = fs.readFileSync("/var/log/live/config.log", "utf8");
          for (const k of ["user-setup", "locales", "tzdata", "keyboard-configuration", "ssl-cert"]) if (new RegExp(" " + k + "\\b").test(lc)) bad.push("ran-" + k);
          if (fs.existsSync("/usr/sbin/make-ssl-cert") && !fs.existsSync("/etc/ssl/certs/ssl-cert-snakeoil.pem")) bad.push("no-certificate");
          // (and the clock sync runs, but no longer before everything else)
          if (fs.existsSync("/lib/systemd/system/systemd-timesyncd.service")) {
            const st = (await run("systemctl", ["is-active", "systemd-timesyncd.service"], 4000)).out.trim(); if (st !== "active") bad.push("timesync-" + (st || "none"));
            if (/\bsysinit\.target\b/.test((await run("systemctl", ["show", "-p", "Before", "--value", "systemd-timesyncd.service"], 4000)).out)) bad.push("timesync-first");
          }
          if (bad.length) bad.push("log=" + lc.replace(/\s+/g, "_").slice(0, 160));
        } catch (e) { bad.push("error-" + String(e.message).replace(/\s+/g, "-").slice(0, 60)); }
        fs.appendFile("/dev/ttyS0", "NEBULUX-HW boot-setup: " + (bad.length ? bad.join(",") : "ok") + "\n", () => {});
      }, 3000);
      // 4.9.8: Nebulux Security: the firewall is on and the virus scanner finds its made-up sample
      if (api["POST /drives/format-selftest"]) setTimeout(() => api["POST /drives/format-selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW drive-format: " + s + "\n", () => {})).catch((e) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW drive-format: error " + e.message + "\n", () => {})), 4000);
      if (api["POST /gestures/selftest"]) api["POST /gestures/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW gestures: " + s.result + "\n", () => {})).catch(() => {});
      if (api["POST /voicetype/selftest"]) api["POST /voicetype/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW voice-typing: " + s.result + "\n", () => {})).catch(() => {});
      if (api["POST /power/selftest"]) api["POST /power/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW power-mode: " + s + "\n", () => {})).catch(() => {});
      if (api["POST /eventlog/selftest"]) api["POST /eventlog/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW event-log: " + s + "\n", () => {})).catch(() => {});
      if (api["POST /rdp/selftest"]) api["POST /rdp/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW remote-desktop: " + s + "\n", () => {})).catch(() => {});
      if (api["POST /vpn/selftest"]) api["POST /vpn/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW vpn: " + s + "\n", () => {})).catch(() => {});
      if (api["POST /family/selftest"]) api["POST /family/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW family-filter: " + s + "\n", () => {})).catch(() => {});
      // 5.1: accounts and app data are kept on the drive, an app closes first when memory runs out, and the tool that turns on saving answers
      setTimeout(async () => { const D = path.join(os.homedir(), ".local", "share", "nebulux-state"); let s = "none", o = "", t = ""; try { const L = fs.readdirSync(D); s = L.includes("base.json") && L.some((f) => /^u-.+\.json$/.test(f) && fs.statSync(path.join(D, f)).size > 40) ? "ok" : "files " + L.join(" ").slice(0, 80); } catch (e) { s = "no " + e.message.slice(0, 80); }
        try { o = (await run("systemctl", ["is-active", "nebulux-oom"], 5000)).out.trim(); const P = (await run("pgrep", ["-f", "type=renderer"], 4000)).out.trim().split("\n").filter(Boolean).map((p) => { try { return +fs.readFileSync("/proc/" + p + "/oom_score_adj", "utf8"); } catch (e) { return NaN; } }).filter((x) => x === x); o += " " + (P.length ? Math.min(...P) : "none"); } catch (e) { o = "no"; }
        try { t = JSON.parse((await run("sudo", ["-n", "/usr/local/sbin/nebulux-persist", "check"], 30000)).out.trim().split("\n").pop()); t = t.state + " " + (t.why || ""); } catch (e) { t = "no answer"; }
        fs.appendFile("/dev/ttyS0", "NEBULUX-HW saving-store: " + s + "\nNEBULUX-HW oom-guard: " + o + "\nNEBULUX-HW saving-tool: " + t + "\n", () => {}); }, 20000);
      api["POST /scan/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW scanner: " + s + "\n", () => {})).catch(() => {});
      api["POST /sec/selftest"]().then((s) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW firewall: " + s.firewall + "\nNEBULUX-HW virus-scan: " + s.scan + "\n", () => {})).catch((e) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW virus-scan: error " + e.message + "\n", () => {}));
      fs.appendFile("/dev/ttyS0", "NEBULUX-HW heic: " + (fs.existsSync("/usr/bin/heif-convert") ? "ok" : "missing") + "\n", () => {});
      run("mpv", ["--version"], 5000).then((r) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW player: " + (r.ok && /mpv/.test(r.out) ? "ok" : "missing") + "\n", () => {})).catch(() => {});
      fs.access("/usr/bin/xkill", fs.constants.X_OK, (er) => fs.appendFile("/dev/ttyS0", "NEBULUX-HW endtask: " + (er ? "missing" : "ok") + "\n", () => {}));
      // a USB stick (the boot test plugs one in): it shows up, opens, and a file on it can be read, the way File Explorer does it
      try { const usbNow = async () => { const L = (await api["GET /drives"]()).drives; return L.find((x) => x.label === "TESTUSB") || L[0]; }; const ds = (await api["GET /drives"]()).drives; let r = "none"; if (ds.length) { const d = ds.find((x) => x.label === "TESTUSB") || ds[0]; const m = await api["POST /drives/mount"]({ dev: d.dev }); const l = await api["POST /files/list"]({ path: m.mount }); const f = l.entries.find((e) => e.name === "hello.txt") || l.entries.find((e) => !e.dir); const t = f ? (await api["POST /files/read"]({ path: f.path })).text.trim() : ""; r = d.label + " files=" + l.entries.length + " read=" + JSON.stringify(t.slice(0, 40)); } fs.appendFile("/dev/ttyS0", "NEBULUX-HW usb: " + r + "\n", () => {}); r = null; { const clip = (await api["POST /files/list"]({ path: (await usbNow()).mount })).entries.find((e) => e.name === "clip.avi"); { let cr = "fail"; try { const mnt = (await usbNow()).mount, hl = (await api["POST /files/list"]({ path: mnt })).entries.find((e) => e.name === "hello.txt"), docs = (await api["GET /files/places"]()).folders.find((x) => x.name === "Documents").path; const c = await api["POST /files/copy"]({ paths: [hl.path], to: docs }); cr = (await api["POST /files/read"]({ path: c.paths[0] })).text.trim() === "hello from the usb" ? "ok" : "wrong"; } catch (er) { cr = "fail " + String(er.message).slice(0, 100); } fs.appendFile("/dev/ttyS0", "NEBULUX-HW copy: " + cr + "\n", () => {}); } { let sp = "none"; try { const d0 = (await usbNow()); sp = d0 && d0.total > 0 && d0.free >= 0 && d0.free <= d0.total ? "ok" : "missing (" + JSON.stringify({ total: d0 && d0.total, free: d0 && d0.free }) + ")"; } catch (er) { sp = "fail " + String(er.message).slice(0, 80); } fs.appendFile("/dev/ttyS0", "NEBULUX-HW drive-space: " + sp + "\n", () => {}); } { let ns = "none"; try { const st = await api["GET /stats"](); ns = st.rx > 0 && st.disk && st.disk.total > 0 && st.disk.free <= st.disk.total ? "ok" : "missing (" + JSON.stringify({ rx: st.rx, disk: st.disk }) + ")"; } catch (er) { ns = "fail " + String(er.message).slice(0, 80); } fs.appendFile("/dev/ttyS0", "NEBULUX-HW net-stats: " + ns + "\n", () => {}); } { const pk = (await api["POST /files/list"]({ path: (await usbNow()).mount })).entries.find((e) => e.name === "pack.tar.gz"); let x = "none"; if (pk) { try { x = String((await api["POST /files/unzip"]({ path: pk.path })).files); } catch (er) { x = "fail " + String(er.message).slice(0, 100); } } fs.appendFile("/dev/ttyS0", "NEBULUX-HW extract: " + x + "\n", () => {}); } if (clip) { await api["POST /files/play"]({ path: clip.path }); let seen = false, wl = { out: "" }; for (let k = 0; k < 40 && !seen; k++) { await new Promise((ok) => setTimeout(ok, 200)); wl = await run("wmctrl", ["-lx"], 4000); seen = /mpv/i.test(wl.out); } const ps = await run("pgrep", ["-a", "mpv"], 3000); fs.appendFile("/dev/ttyS0", "NEBULUX-HW player-window: " + (seen ? "ok" : "none (mpv " + (ps.out.trim() ? "running" : "not running") + ")") + "\n", () => {}); await run("pkill", ["-x", "mpv"], 3000); } } if (r) fs.appendFile("/dev/ttyS0", "NEBULUX-HW usb: " + r + "\n", () => {}); } catch (e) { fs.appendFile("/dev/ttyS0", "NEBULUX-HW usb: FAIL " + String(e.message).slice(0, 140) + "\n", () => {}); }
      // how long start-up took, and its slowest parts (to make it faster)
      const t = await run("systemd-analyze", ["time"], 8000), bl = await run("systemd-analyze", ["blame", "--no-pager"], 8000);
      fs.appendFile("/dev/ttyS0", "NEBULUX-BOOT " + t.out.replace(/\n/g, " ") + "\n" + bl.out.split("\n").slice(0, 15).map((l) => "NEBULUX-BOOT " + l.trim()).join("\n") + "\nNEBULUX-BOOT page-ready-after " + Math.round(os.uptime()) + "s\n", () => {});
      // 5.0.9: what the screen waited for (the chain of start-up steps before it), and how long each part of the live
      // system's own set-up took (each part leaves a marker file when it's done; the gaps between them are its time)
      const cc = await run("systemd-analyze", ["critical-chain", "nebulux-screen.service", "--no-pager"], 8000);
      let lc = "";
      try {
        const dir = "/var/lib/live/config", boot = Date.now() - os.uptime() * 1000;
        lc = fs.readdirSync(dir).map((n) => ({ n, at: fs.statSync(path.join(dir, n)).mtimeMs })).sort((a, b) => a.at - b.at).map((x) => x.n + "@" + ((x.at - boot) / 1000).toFixed(2)).join(" ");
      } catch (e) { lc = "unreadable"; }
      try { lc += "\nNEBULUX-BOOT live-config-parts " + fs.readdirSync("/lib/live/config").join(" "); } catch (e) { /* not a live system */ }
      try { lc += "\nNEBULUX-BOOT live-config-unit " + fs.readFileSync("/lib/systemd/system/live-config.service", "utf8").split("\n").filter((l) => /^(Before|After|Requires|Wants|DefaultDependencies)=/.test(l)).join(" | "); } catch (e) { /* not there */ }
      fs.appendFile("/dev/ttyS0", cc.out.split("\n").filter((l) => l.trim() && !/^The time/.test(l)).slice(0, 16).map((l) => "NEBULUX-BOOT chain " + l.replace(/[└├─│]/g, "").trim()).join("\n") + "\nNEBULUX-BOOT live-config " + lc + "\n", () => {});
      // 5.0.9: where the rest of the time goes. The display server's log and the kernel's messages give each line a time
      // since power-on; a big jump between two lines is time spent on the first one. The browser engine's first lines too.
      const gaps = (txt, re, n) => {
        const pts = []; for (const l of txt.split("\n")) { const m = re.exec(l); if (m) pts.push([+m[1], l.slice(m[0].length).replace(/[^\x20-\x7e]/g, "").trim().slice(0, 90)]); }
        const g = []; for (let i = 1; i < pts.length; i++) g.push([pts[i][0] - pts[i - 1][0], pts[i - 1][0], pts[i - 1][1]]);
        return pts.length ? pts[0][0].toFixed(2) + " to " + pts[pts.length - 1][0].toFixed(2) + "\n" + g.sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => "  " + x[0].toFixed(3) + "s after " + x[1].toFixed(2) + " " + x[2]).join("\n") : "none";
      };
      let xl = ""; for (const f of [path.join(os.homedir(), ".local/share/xorg/Xorg.0.log"), "/var/log/Xorg.0.log"]) { try { xl = fs.readFileSync(f, "utf8"); break; } catch (e) { /* the other place */ } }
      const kj = await run("journalctl", ["-k", "-b", "-o", "short-monotonic", "--no-pager", "-q"], 8000);
      // the browser engine's own messages, each kind once: how many, the first one's clock time, the message
      let bl0 = ""; try { const kinds = new Map(); for (const l of fs.readFileSync(path.join(os.homedir(), ".nebulux-browser.log"), "utf8").split("\n")) { const m = /^\[\d+:\d+:\d+\/(\d{6}\.\d+):[A-Z]+:([^\]]+)\]\s*(.*)$/.exec(l.trim()); if (!m) continue; const k = m[2] + " " + m[3].replace(/[^\x20-\x7e]/g, "").slice(0, 200); const o = kinds.get(k); if (o) o.n++; else kinds.set(k, { n: 1, at: m[1] }); }
        bl0 = [...kinds].slice(0, 12).map(([k, o]) => "  " + o.n + "x from " + o.at + " " + k).join("\n") || "none"; } catch (e) { bl0 = "none"; }
      bl0 += "\n  session-bus " + (DBUS0 ? DBUS0.replace(/[^\x20-\x7e]/g, "").slice(0, 120) : "unset") + " | socket " + (fs.existsSync("/run/user/" + (process.getuid ? process.getuid() : 1000) + "/bus") ? "yes" : "no");
      fs.appendFile("/dev/ttyS0", ("display-server " + gaps(xl, /^\[\s*([\d.]+)\]/, 6) + "\nkernel " + gaps(kj.out || "", /^\[\s*([\d.]+)\]\s+\S+\s+kernel:/, 8) + "\nbrowser-log\n" + bl0).split("\n").map((l) => "NEBULUX-BOOT " + l).join("\n") + "\n", () => {});
    }
    return { ok: true };
  },
  async "POST /mouse"(b) {
    const v = Math.max(0, Math.min(10, Math.round(+b.speed))); if (!(v >= 0)) throw new Error("Pick a speed."); const accel = (v / 5 - 1).toFixed(2);
    const left = !!b.left; // the left-handed mouse: the right button clicks (Settings > Mouse > Primary mouse button)
    if (FAKE) { fake.mouse = v; fake.mouseLeft = left; return { ok: true }; }
    const ids = (await run("xinput", ["list", "--id-only"])).out.split("\n").map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
    for (const id of ids) { await run("xinput", ["set-prop", id, "libinput Accel Speed", accel], 3000); await run("xinput", ["set-prop", id, "libinput Left Handed Enabled", left ? "1" : "0"], 3000); } // devices without them just say no
    return { ok: true };
  },
  // 5.0.2: how long a held key waits before it repeats, and how fast it repeats (Settings > Bluetooth & devices > Keyboard)
  async "POST /keyrepeat"(b) {
    const d = Math.round(+b.delay), r = Math.round(+b.rate); if (!(d >= 0 && d <= 3 && r >= 0 && r <= 10)) throw new Error("Pick a delay and a speed.");
    const ms = 1000 - d * 250, hz = Math.round(2 + r * 2.8);
    if (FAKE) { fake.keyrep = { ms, hz }; return { ok: true, ms, hz }; }
    const x = await run("xset", ["r", "rate", String(ms), String(hz)], 4000); if (!x.ok) throw new Error("The keyboard couldn't be changed."); return { ok: true, ms, hz };
  },
  async "GET /fake/keyrepeat"() { if (!FAKE) throw new Error("Not found"); return fake.keyrep || {}; },
  async "GET /fake/mouse"() { if (!FAKE) throw new Error("Not found"); return { speed: fake.mouse, left: !!fake.mouseLeft }; },
  // the touchpad: tap to click, and which way two-finger scrolling moves the page
  async "POST /touchpad"(b) {
    const tap = b.tap !== false, natural = b.natural !== false;
    if (FAKE) { fake.touchpad = { tap, natural }; return { ok: true }; }
    const ids = (await run("xinput", ["list", "--id-only"])).out.split("\n").map((x) => x.trim()).filter((x) => /^\d+$/.test(x));
    for (const id of ids) { await run("xinput", ["set-prop", id, "libinput Tapping Enabled", tap ? "1" : "0"], 3000); await run("xinput", ["set-prop", id, "libinput Natural Scrolling Enabled", natural ? "1" : "0"], 3000); }
    return { ok: true };
  },
  async "POST /keyboard"(b) {
    const k = String(b.layout || ""); if (!/^[a-z]{2,5}(-intl)?$/.test(k)) throw new Error("Unknown keyboard layout.");
    if (FAKE) { fake.kb = k; return { ok: true }; }
    const [layout, variant] = k.split("-"); const r = await run("setxkbmap", variant ? ["-layout", layout, "-variant", variant] : ["-layout", layout]);
    if (!r.ok) throw new Error("That keyboard layout couldn't be set."); return { ok: true };
  },
  async "POST /fake/key"(b) { if (!FAKE) throw new Error("Not found"); pushEvent({ key: String(b.key || "") }); return { ok: true }; },
  async "GET /fake"() { if (!FAKE) throw new Error("Not found"); return fake; },
  async "POST /fake/ac"(b) { if (!FAKE) throw new Error("Not found"); fake.ac = !!b.on; return { ok: true }; },
  async "POST /fake/reset"() { if (!FAKE) throw new Error("Not found"); fake = fakeStart(); return { ok: true }; },
};
async function btList(pairedOnly) {
  const all = await run("bluetoothctl", ["devices"], 6000), paired = await run("bluetoothctl", ["devices", "Paired"], 6000);
  const parse = (s) => s.split("\n").map((l) => /^Device\s+(\S+)\s+(.*)$/.exec(l.trim())).filter(Boolean).map((m) => ({ mac: m[1], name: m[2].trim() }));
  const pairedSet = new Set(parse(paired.out).map((d) => d.mac));
  const list = (pairedOnly ? parse(paired.out) : parse(all.out)).filter((d) => okMAC(d.mac)).slice(0, 40);
  for (const d of list) { d.paired = pairedSet.has(d.mac); d.connected = false; if (d.paired) { const i = await run("bluetoothctl", ["info", d.mac], 5000); d.connected = /Connected:\s*yes/i.test(i.out); const bp = /Battery Percentage:\s*\S+\s*\((\d+)\)/i.exec(i.out); if (bp) d.battery = Math.min(100, +bp[1]); } }
  // devices with no real name show their address as the name; list named ones first
  return list.sort((a, b) => (b.paired - a.paired) || ((a.name.replace(/-/g, ":") === a.mac) - (b.name.replace(/-/g, ":") === b.mac)));
}

// ---------- files, USB drives, displays and TV, sound output, casting, screenshots ----------
// (loaded as soon as the port is open, see the top. If it can't load, the helper stops, as it always did, so an update
// that can't start is still noticed and Nebulux OS goes back to its built-in copy.)
if (FAKE) api["POST /fake/busy"] = async (b) => { doing.forEach((x) => x.fake && doing.delete(x)); if (b.text) { const x = { text: String(b.text), fake: 1 }; doing.add(x); if (b.ms) setTimeout(() => doing.delete(x), b.ms); } return { ok: true }; };
let extra = null, state = null, guard = null, saving = null, lastcall = null;
function loadRest() {
  try { guard = require("./guard.js")({ api, run, pushEvent, FAKE }); } catch (e) { console.error("Nebulux helper:", e && e.stack || e); }
  try { state = require("./state.js")({ api, FAKE }); } catch (e) { console.error("Nebulux helper: saving to the drive is off:", e && e.stack || e); } // (5.1: accounts, settings and what apps keep; without it the browser's own storage does it, as before)
  try { saving = require("./saving.js")({ api, run, FAKE }); } catch (e) { console.error("Nebulux helper:", e && e.stack || e); } // (5.1: turning on saving on the start-up USB)
  try { lastcall = require("./lastcall.js")({ api, pushEvent, FAKE, woke: () => tick(), listening: () => listeners.size > 0, before: async (done) => { // (5.1: the power button turns it off: what isn't saved is kept first)
    if (!done) { if (guard) guard.off(60000); return; } if (state) await Promise.race([state.idle(), new Promise((r) => setTimeout(r, 4000))]); if (saving) await saving.last(); if (!FAKE) await run("sync", [], 4000); } }); } catch (e) { console.error("Nebulux helper:", e && e.stack || e); }
  try { extra = require("./more.js")({ api, run, FAKE, event: pushEvent, words }); } catch (e) { console.error("Nebulux helper:", e && e.stack || e); process.exit(1); }
}

// ---------- the server ----------
function send(res, code, body, type, extra) { res.writeHead(code, Object.assign({ "Content-Type": type || "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }, extra || {})); res.end(body); }
// the session's watchdog checks this file: the OS page loaded and is talking to the helper
let lastAlive = -1e9; const ALIVE = path.join(os.homedir(), ".nebulux-alive");
const alive = () => { if (FAKE || mono() - lastAlive < 5000) return; lastAlive = mono(); fs.writeFile(ALIVE, String(Date.now()), () => {}); };
// Nebulux OS's own code gets an address with its fingerprint in it, so the browser may keep it (and its compiled copy) for good: the screen is ready sooner. A new version has new fingerprints.
const prints = new Map(), print = (data) => crypto.createHash("sha1").update(data).digest("hex").slice(0, 12);
const printOf = (rel) => { try { const f = path.join(WWW, rel), st = fs.statSync(f), k = st.size + ":" + st.mtimeMs, o = prints.get(rel); if (o && o.k === k) return o.v; const v = print(fs.readFileSync(f)); prints.set(rel, { k, v }); return v; } catch (e) { return ""; } };
const withPrints = (html) => html.replace(/(src|href)="((?:js|css)\/[\w./-]+\.(?:js|css))"/g, (m, a, f) => { const v = printOf(f); return v ? `${a}="${f}?v=${v}"` : m; });
// what a file job that fails is called by Node ("ENOSPC: no space left on device, write"), in plain words (5.1)
const FULL = "There isn't enough space there.", GONE = "The drive couldn't be read or written. It may be damaged, or it isn't plugged in any more.", SHUT = "That file or folder is protected.", USED = "Another program is using that. Close it and try again.";
const SAID = { ENOSPC: FULL, EDQUOT: FULL, EROFS: "That drive can only be read. Nothing can be changed on it.", EACCES: SHUT, EPERM: SHUT, ENOENT: "That file or folder isn't there any more.", EIO: GONE, ENODEV: GONE, ENXIO: GONE, ENOTCONN: GONE, EBUSY: USED, ETXTBSY: USED, EFBIG: "That file is too big for this drive. Many USB drives can't hold files over 4 GB until they're formatted as exFAT.", ENAMETOOLONG: "That name is too long for this drive.", EEXIST: "There's already something with that name.", EMFILE: "Too many files are open. Close a few apps and try again.", ENFILE: "Too many files are open. Close a few apps and try again.", EINVAL: "This drive doesn't allow that name. Leave out : * ? \" < > and |." };
function words(e) { const s = String((e && e.syscall) || ""); return (s && !/^(spawn|kill|connect|getaddrinfo|bind|listen|send|recv)/.test(s) && (e.code !== "EINVAL" || /^(open|mkdir|rename|copyfile)$/.test(s)) && SAID[e.code]) || String((e && e.message) || e); }
// one question of the OS page, however it came in: [code, text]
const SAVES = /^\/files\/(write|new|rename|delete|zip|unzip|compress)$/; // (more.js: on a USB drive that's really on it a moment later)
const most = (p) => (p === "/files/write" ? 6 * 1048576 : p === "/store/save" ? 160 * 1048576 : /^\/files\/(copy|delete|restore|purge|zip|compress)$/.test(p) ? 16 * 1048576 /* (the names of thousands of files) */ : 65536);
async function answer(method, p, raw) {
  const fn = api[method + " " + p]; if (!fn) return [404, '{"error":"Not found"}']; if (late.size && late.has(p)) await new Promise((r) => setTimeout(r, late.get(p))); if (raw.length > most(p)) return [413, '{"error":"That\'s too much at once."}'];
  let body = {}; try { body = raw ? JSON.parse(raw) : {}; } catch (e) { return [400, '{"error":"Bad request"}']; }
  const long = LONG[p], mine = long && { text: long }; if (mine) doing.add(mine); // (5.1: said when the computer is about to turn off)
  try { const first = body && extra && extra.ahead(body); if (first) await first; /* (more.js: a slow drive holds up nothing else) */ const r = await fn(body || {}); if (extra && body && SAVES.test(p)) extra.saved(r && r.path, body.path, ...(Array.isArray(body.paths) ? body.paths : [])); return [200, JSON.stringify(r)]; } catch (e) { return [400, JSON.stringify({ error: words(e) })]; } finally { if (mine) doing.delete(mine); }
}
// a page of Nebulux OS that hears the news from the system is there, or gone
const join = (tell) => { listeners.add(tell); if (guard) guard.join(); if (woke && upFor() - wokeAt < 60000) tell(JSON.stringify(woke)); }, leave = (tell) => { if (listeners.delete(tell) && guard) guard.left(listeners.size); };
line = require("./line.js")({ token: TOKEN, hosts: [HOST + ":" + PORT, "localhost:" + PORT], ask: (method, p, raw) => { alive(); return answer(method, p.split("?")[0], raw); }, join, leave });
handle = (req, res) => {
  if (req.headers.host !== HOST + ":" + PORT && req.headers.host !== "localhost:" + PORT) return send(res, 403, '{"error":"Forbidden"}');
  const url = new URL(req.url, "http://" + HOST + ":" + PORT);
  if (url.pathname === "/health") return send(res, 200, '{"ok":true}');
  // shortcuts from the window manager (nebulux-key), sent on to the OS page
  if (url.pathname === "/local/key" && req.method === "POST") {
    if (req.headers["x-nx-local"] !== LOCALKEY) return send(res, 403, "");
    const k = url.searchParams.get("k") || "";
    if (k === "close") { extra.wins.shortcut(); extra.closeActive().then((done) => { if (!done) pushEvent({ key: "close" }); }).catch(() => pushEvent({ key: "close" })); return send(res, 200, '{"ok":true}'); }
    if (k === "start") { extra.wins.alone().catch(() => true).then((yes) => { if (yes) pushEvent({ key: "start" }); }); return send(res, 200, '{"ok":true}'); }
    if (k === "appsweep" && !BOOTTEST && !FAKE) return send(res, 200, '{"ok":true}'); // (opens six Store apps one after another: for the boot test only)
    if (k === "crash-page" || k === "crash-helper" || k === "crash-wm" || k === "power-test" || k === "scale-test") { // the boot test's virtual computer only: does Nebulux OS come back by itself?
      send(res, 200, '{"ok":true}'); if (!BOOTTEST) return;
      if (k === "scale-test") { api["GET /scale"]().then((r) => api["POST /scale"]({ scale: r.scale === "1" ? "1.25" : "1" })).catch((e) => fs.appendFile("/dev/ttyS0", "NEBULUX-SCALE " + e.message + "\n", () => {})); return; } // Settings > Display > Scale
      if (k === "power-test") run("systemctl", ["poweroff"], 9000).then((r) => fs.appendFile("/dev/ttyS0", "NEBULUX-POWERTEST " + (r.ok ? "ok" : String(r.err || r.out || "no answer").replace(/\s+/g, " ").slice(0, 200)) + "\n", () => {})); /* like the power button when it's set to Shut down: the page isn't asked */ else if (k === "crash-page") run("pkill", ["-9", "-f", "type=renderer"], 4000); else if (k === "crash-wm") run("pkill", ["-9", "-x", "openbox"], 4000); else setTimeout(() => process.kill(process.pid, "SIGKILL"), 200); return;
    }
    if (k === "sec" && guard) guard.sec();
    extra.wins.shortcut();
    if (k === "drag") { extra.wins.drag().catch(() => {}); return send(res, 200, '{"ok":true}'); }
    // the window in front is a real app: it snaps, grows or goes to the other screen here (4.8.9)
    if (/^[a-z0-9-]{2,12}$/.test(k)) extra.wins.key(k).catch(() => false).then((done) => { if (!done) pushEvent({ key: k }); });
    return send(res, 200, '{"ok":true}');
  }
  // how a page from before 5.1 hears the news (it's still there for a moment after an update); a newer one has its line (line.js)
  if (url.pathname === "/api/events" && req.method === "GET") {
    if (url.searchParams.get("k") !== TOKEN) return send(res, 403, "");
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" }); res.write("retry: 600\n: hi\n\n"); // (retry: when the line is cut, the page is back soon)
    const tell = (text) => res.write("data: " + text + "\n\n"), ping = setInterval(() => { try { res.write(": ping\n\n"); } catch (e) { /* closed */ } }, 25000);
    req.on("close", () => { clearInterval(ping); leave(tell); }); join(tell);
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    alive();
    // pictures, music and videos load straight into the page, so for them the key can come in the address
    if (url.pathname === "/api/files/raw" && (req.method === "GET" || req.method === "HEAD")) { if (url.searchParams.get("k") !== TOKEN && req.headers["x-nx"] !== TOKEN) return send(res, 403, ""); if (url.searchParams.has("font")) return extra.fonts.file(res, url.searchParams.get("font")); return extra.rawFile(req, res, url); }
    if (req.headers["x-nx"] !== TOKEN) return send(res, 403, '{"error":"Forbidden"}');
    if (url.pathname === "/api/files/upload" && req.method === "POST") return extra.upload(req, res, url, send);
    const p = url.pathname.slice(4), limit = most(p); if (!api[req.method + " " + p]) return send(res, 404, '{"error":"Not found"}');
    req.setEncoding("utf8"); // (a letter of two or more bytes can be split over two pieces: without this, long texts in other alphabets were saved with broken letters)
    let raw = ""; req.on("data", (c) => { raw += c; if (raw.length > limit) req.destroy(); });
    req.on("end", async () => { const [code, text] = await answer(req.method, p, raw); send(res, code, text); });
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "");
  let rel = decodeURIComponent(url.pathname); if (rel.endsWith("/")) rel += "index.html";
  const file = path.resolve(WWW, "." + rel);
  if (!file.startsWith(WWW + path.sep) || /[\\/]\./.test(path.relative(WWW, file)) || /^(system|tests)[\\/]/.test(path.relative(WWW, file))) return send(res, 404, "Not found", "text/plain");
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, "Not found", "text/plain");
    const ext = path.extname(file).toLowerCase();
    if (rel === "/index.html" && guard) guard.asked();
    if (rel === "/index.html" && !FAKE && !pageMarked) { pageMarked = true; fs.appendFile("/dev/ttyS0", "NEBULUX-BOOT page-requested at " + os.uptime().toFixed(1) + "s\n", () => {}); }
    if (rel === "/index.html") data = Buffer.from(withPrints(String(data)).replace("<head>", () => `<head><script>window.NX_NATIVE=${JSON.stringify({ token: TOKEN, fake: FAKE, store: state ? state.first() : null, crashed: guard ? guard.crashed() : null, trace: process.env.NX_TRACE === "2" }).replace(/</g, "\\u003c")};</script>`));
    const v = url.searchParams.get("v"); if (v && v === printOf(path.relative(WWW, file).split(path.sep).join("/"))) return send(res, 200, data, TYPES[ext] || "application/octet-stream", { "Cache-Control": "max-age=31536000, immutable" });
    const tag = rel === "/index.html" ? "" : '"' + print(data) + '"'; if (tag && req.headers["if-none-match"] === tag) return send(res, 304, "", TYPES[ext], { "Cache-Control": "no-cache", ETag: tag });
    send(res, 200, data, TYPES[ext] || "application/octet-stream", Object.assign({ "Cache-Control": "no-cache" }, tag ? { ETag: tag } : {}));
  });
};
// never go down over one bad request: log it and keep serving (Wi-Fi, files and the rest keep working)
process.on("uncaughtException", (e) => console.error("Nebulux helper kept going after:", e && e.stack || e));
process.on("unhandledRejection", (e) => console.error("Nebulux helper kept going after:", e && e.stack || e));
if (!FAKE) setImmediate(() => { try { withPrints(String(fs.readFileSync(path.join(WWW, "index.html")))); } catch (e) { /* made when the page asks */ } }); // ready (and read from the drive) before the browser starts

// waking up from sleep: the clock jumps ahead while the computer sleeps, so the OS is told and shows the lock screen
// (5.1: counted by how long the computer has been on, sleep included, so the internet setting the clock right isn't taken for it)
const UPTIME = fs.existsSync("/proc/uptime"), upFor = () => { try { return parseFloat(fs.readFileSync("/proc/uptime", "utf8")) * 1000 || Date.now(); } catch (e) { return Date.now(); } };
let lastTick = upFor(), lastGap = lastTick - mono(), lastWall = Date.now() - lastTick;
// 5.1: this program reads the computer's time zone only once, when it starts: screenshots and recordings kept getting the old zone's time in
// their names (often another day), and so did everything else it writes down. Now it notices when the zone changes.
const zoneNow = () => { try { return fs.readlinkSync("/etc/localtime").split("/zoneinfo/")[1] || ""; } catch (e) { return ""; } };
let zoneHit = null, zoneWas = zoneNow(); const newZone = () => { const z = zoneNow(); if (z === zoneWas) return; zoneWas = z; const own = process.env.TZ; process.env.TZ = "UTC"; if (own) process.env.TZ = own; else delete process.env.TZ; };
let woke = null, wokeAt = 0; // (5.1: on a USB made before 5.1 the browser engine cuts the page's line at every sleep, and the news that it slept got lost, so the screen wasn't locked: a line that comes back within a minute hears it too)
// (slept: exactly how long it slept, for the page's own time, see NX.tick in js/store.js; clock: the computer's clock was changed by this much)
function tick() {
  const now = upFor(), gap = now - mono(), slept = UPTIME ? Math.round(gap - lastGap) : 0, wall = Date.now() - now, by = Math.round(wall - lastWall), id = Math.round(now), nap = slept > 250 ? { slept } : {};
  if (slept > 250) zoneHit = null; if (now - lastTick > 30000) { woke = { resumed: Math.round((now - lastTick) / 1000), id, ...nap }; wokeAt = now; pushEvent(woke); } else if (slept > 250) pushEvent({ ...nap, id });
  if (UPTIME && Math.abs(by) > 1500) { lastWall = wall; pushEvent({ clock: by }); } newZone(); lastGap = gap; lastTick = now;
} // (lastcall.js calls it as soon as the computer wakes up)
setInterval(tick, 2000);
if (FAKE) api["POST /fake/resume"] = async (b) => { pushEvent({ resumed: 600, ...(b && b.slept ? { slept: +b.slept, id: Math.round(upFor()) } : {}) }); return { ok: true }; };
if (FAKE) api["POST /fake/clock"] = async (b) => { if (b.by) pushEvent({ clock: Math.round(+b.by) }); if ("tzFail" in b) fake.tzFail = !!b.tzFail; const n = fake.tzAsked || 0; if (b.reset) fake.tzAsked = 0; return { asked: n, zone: fake.tz || "UTC" }; };
if (FAKE) api["POST /fake/slow"] = async (b) => { // for tests: ms: this answer takes long; path + late: that one does; cut: every line breaks; line: false: a helper from before 5.1; echo: the same text comes back
  if (b.ms) await new Promise((r) => setTimeout(r, Math.min(20000, +b.ms))); if (b.path) { if (b.late) late.set(b.path, +b.late); else late.delete(b.path); } if (b.line !== undefined) noLine = b.line === false; if (b.cut) setTimeout(() => { for (const s of wires) s.destroy(); }, 20); return { ok: true, echo: b.echo, lines: wires.size, hear: listeners.size };
};
