// VPN (4.10.0): the VPN files VPN services give out, WireGuard (.conf) and OpenVPN (.ovpn), added to NetworkManager,
// then turned on and off from Settings. NetworkManager keeps them, and the keys in them, readable only by the system.
// OpenVPN needs the network-manager-openvpn package (on the 4.10.0 USB); WireGuard is built into NetworkManager.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), { execFile } = require("child_process");

const nm = (args, timeout) => new Promise((res) => execFile("nmcli", args, { timeout: timeout || 20000, env: Object.assign({}, process.env, { LC_ALL: "C" }) }, (e, out, err) => res({ ok: !e, out: String(out || ""), err: String(err || (e && e.message) || "") })));
// nmcli -t: fields split by ":", a ":" inside a value is "\:"
const split = (l) => { const o = []; let c = ""; for (let i = 0; i < l.length; i++) { if (l[i] === "\\" && i + 1 < l.length) c += l[++i]; else if (l[i] === ":") { o.push(c); c = ""; } else c += l[i]; } o.push(c); return o; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const okName = (s) => typeof s === "string" && s.trim().length > 0 && s.length <= 40 && !/[\x00-\x1f]/.test(s);
const friendly = (s) => {
  s = String(s || "").replace(/^Error:\s*/i, "").split("\n").filter(Boolean)[0] || "";
  if (/plugin.*openvpn|openvpn.*plugin|unknown vpn|VPN plugin/i.test(s)) return "OpenVPN comes with the Nebulux OS 4.10.0 USB. Make a new USB from the newest download, or use a WireGuard file.";
  if (/secrets were required|no secrets|password/i.test(s)) return "The VPN asked for a user name and password. Remove it and add it again with them.";
  if (/timeout|timed out/i.test(s)) return "The VPN server didn't answer. Check that you're online, or try again later.";
  if (/not authorized|permission/i.test(s)) return "Nebulux OS wasn't allowed to change the network settings.";
  if (/invalid|failed to (read|parse|import)|unknown setting|missing/i.test(s)) return "That doesn't look like a WireGuard or OpenVPN file.";
  return s || "That didn't work.";
};
// what kind of file it is, from what is inside it
const kindOf = (text) => (/^\s*\[Interface\]/mi.test(text) && /^\s*PrivateKey\s*=/mi.test(text) && /^\s*\[Peer\]/mi.test(text) ? "wireguard" : /^\s*(client|remote\s+\S+)/mi.test(text) && /^\s*(remote|<connection>)/mi.test(text) ? "openvpn" : "");

module.exports = function vpn({ api, FAKE }) {
  const hasOpenvpn = () => FAKE || ["/usr/lib/NetworkManager/VPN/nm-openvpn-service.name", "/etc/NetworkManager/VPN/nm-openvpn-service.name"].some((f) => fs.existsSync(f));
  let fake = [];

  api["GET /vpn"] = async () => {
    if (FAKE) return { openvpn: true, list: fake.map((v) => ({ id: v.id, name: v.name, kind: v.kind, on: v.on })) };
    const r = await nm(["-t", "-f", "NAME,UUID,TYPE,ACTIVE", "connection", "show"], 10000);
    if (!r.ok) throw new Error(friendly(r.err));
    const list = r.out.split("\n").filter(Boolean).map(split).filter((f) => f[2] === "wireguard" || f[2] === "vpn").map((f) => ({ id: f[1], name: f[0], kind: f[2] === "wireguard" ? "WireGuard" : "OpenVPN", on: f[3] === "yes" }));
    return { openvpn: hasOpenvpn(), list };
  };

  // { name, text, user, password } -> the new VPN (not turned on)
  api["POST /vpn/add"] = async (b) => {
    const text = String(b.text || ""), name = String(b.name || "").trim();
    if (!text || text.length > 65536) throw new Error("That file is empty or too big for a VPN file.");
    if (!okName(name)) throw new Error("Give the VPN a name (up to 40 letters).");
    const kind = kindOf(text); if (!kind) throw new Error("That doesn't look like a WireGuard or OpenVPN file.");
    const user = String(b.user || ""), pw = String(b.password || "");
    if (user && (user.length > 120 || /[,\x00-\x1f]/.test(user))) throw new Error("That user name can't be used.");
    if (pw.length > 200 || /[\x00-\x1f]/.test(pw)) throw new Error("That password can't be used.");
    if (FAKE) { if (fake.some((v) => v.name === name)) throw new Error("There's already a VPN called " + name + ".");
      const v = { id: crypto.randomUUID(), name, kind: kind === "wireguard" ? "WireGuard" : "OpenVPN", on: false, user }; fake.push(v); return { id: v.id, kind: v.kind }; }
    if (kind === "openvpn" && !hasOpenvpn()) throw new Error(friendly("plugin openvpn"));
    // WireGuard uses the file's name as the network card's name: short, plain letters
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nxvpn-")), file = path.join(dir, (kind === "wireguard" ? "nxwg" : "nxvpn") + crypto.randomBytes(3).toString("hex") + (kind === "wireguard" ? ".conf" : ".ovpn"));
    try {
      fs.writeFileSync(file, text, { mode: 0o600 });
      const r = await nm(["connection", "import", "type", kind, "file", file], 30000);
      const id = (/\(([0-9a-f-]{36})\)/i.exec(r.out) || [])[1]; if (!r.ok || !id) throw new Error(friendly(r.err || r.out));
      const mod = ["connection", "modify", "uuid", id, "connection.id", name, "connection.autoconnect", "no"];
      if (kind === "openvpn" && user) mod.push("+vpn.data", "username=" + user, "+vpn.data", "password-flags=0", "vpn.secrets", "password=" + pw);
      const m = await nm(mod); if (!m.ok) { await nm(["connection", "delete", "uuid", id]); throw new Error(friendly(m.err)); }
      // 4.10.1: NetworkManager turns an imported VPN on at once (4.10.0's boot test found it on). It is added off, and only
      // Settings or Quick Settings turn it on; watched for 3 seconds, because it may still be starting.
      for (let i = 0; i < 6; i++) { const s = await nm(["-t", "-f", "GENERAL.STATE", "connection", "show", "uuid", id], 5000); if (/activat/i.test(s.out)) await nm(["connection", "down", "uuid", id], 15000); else if (i >= 2) break; await new Promise((ok) => setTimeout(ok, 500)); }
      return { id, kind: kind === "wireguard" ? "WireGuard" : "OpenVPN" };
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };

  // { id, on }
  api["POST /vpn/turn"] = async (b) => {
    if (!UUID.test(String(b.id || ""))) throw new Error("That VPN is gone.");
    if (FAKE) { const v = fake.find((x) => x.id === b.id); if (!v) throw new Error("That VPN is gone."); await new Promise((r) => setTimeout(r, 400)); if (b.on) fake.forEach((x) => (x.on = false)); v.on = !!b.on; return { on: v.on }; }
    if (b.on) { // one VPN at a time
      const all = await api["GET /vpn"](); for (const v of all.list) if (v.on && v.id !== b.id) await nm(["connection", "down", "uuid", v.id]);
    }
    const r = await nm(["connection", b.on ? "up" : "down", "uuid", b.id], 60000);
    if (!r.ok) throw new Error(friendly(r.err)); return { on: !!b.on };
  };

  api["POST /vpn/remove"] = async (b) => {
    if (!UUID.test(String(b.id || ""))) throw new Error("That VPN is gone.");
    if (FAKE) { fake = fake.filter((v) => v.id !== b.id); return { ok: true }; }
    const r = await nm(["connection", "delete", "uuid", b.id]); if (!r.ok) throw new Error(friendly(r.err)); return { ok: true };
  };
  if (FAKE) api["POST /fake/vpn-reset"] = async () => { fake = []; return { ok: true }; };

  // the boot test's virtual computer: a WireGuard file (to a test address that goes nowhere) is added, found and removed
  api["POST /vpn/selftest"] = async () => {
    const key = () => crypto.randomBytes(32).toString("base64");
    const text = `[Interface]\nPrivateKey = ${key()}\nAddress = 10.123.0.2/32\n\n[Peer]\nPublicKey = ${key()}\nAllowedIPs = 10.123.0.0/24\nEndpoint = 192.0.2.1:51820\n`;
    try { const a = await api["POST /vpn/add"]({ name: "Nebulux test VPN", text }); const l = await api["GET /vpn"](); const found = l.list.some((v) => v.id === a.id && v.kind === "WireGuard" && !v.on);
      await api["POST /vpn/remove"]({ id: a.id }); const gone = !(await api["GET /vpn"]()).list.some((v) => v.id === a.id);
      return found && gone ? "ok" + (hasOpenvpn() ? " openvpn" : "") : "odd"; }
    catch (e) { return "error " + String(e.message).slice(0, 60); }
  };
};
module.exports.kindOf = kindOf;
