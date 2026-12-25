// Remote Desktop (4.10.0): use a Windows PC (or a Linux one with xrdp) from this computer, through FreeRDP.
// The other computer's screen opens in its own window (or full screen); the clipboard, sound and the Downloads folder
// can be shared. Passwords are never saved here: they go straight to FreeRDP.
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), { spawn, execFile } = require("child_process");

const HOST = /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,62})(?:\.[A-Za-z0-9-]{1,63})*|\[[0-9a-fA-F:]+\])(?::(\d{1,5}))?$/;
const okText = (s, n) => typeof s === "string" && s.length <= n && !/[\x00-\x1f]/.test(s);
// FreeRDP's ways of saying why it stopped (its exit codes), in plain words
const WHY = {
  131: "Couldn't connect to that computer. Check its name, and that Remote Desktop is turned on there.", 141: "Couldn't connect to that computer. Check its name, and that Remote Desktop is turned on there.", 147: "Couldn't connect to that computer. Check its name, and that Remote Desktop is turned on there.",
  132: "The user name or password is wrong.", 134: "The user name or password is wrong.", 154: "The user name or password is wrong.",
  135: "That account is locked on the other computer.", 151: "That account is turned off on the other computer.",
  148: "The password has run out on the other computer. Change it there first.", 149: "The other computer wants a new password. Change it there first.", 152: "The password has run out on the other computer. Change it there first.",
  139: "Couldn't find a computer with that name.", 140: "Couldn't find a computer with that name.",
  143: "The other computer's security check didn't work.", 133: "The other computer's security check didn't work.",
  7: "The other computer said no to this connection.", 9: "This account isn't allowed to use Remote Desktop on the other computer.", 144: "This account isn't allowed to use Remote Desktop on the other computer.",
  128: "Remote Desktop couldn't start.",
};

module.exports = function rdp({ api, FAKE, HOME, event }) {
  const BIN = ["/usr/bin/xfreerdp", "/usr/bin/xfreerdp3"].find((b) => fs.existsSync(b));
  const has = () => FAKE || !!BIN;
  let fakeLast = null;
  const sessions = new Map(); // host -> process

  api["GET /rdp"] = async () => ({ available: has(), open: [...sessions.keys()], last: FAKE ? fakeLast : undefined });

  // { host, user, password, domain, full, sound, clip, share }
  api["POST /rdp/connect"] = async (b) => {
    const host = String(b.host || "").trim();
    const hm = HOST.exec(host); if (!hm || (hm[1] && (+hm[1] < 1 || +hm[1] > 65535))) throw new Error("Type the other computer's name or address, like OFFICE-PC or 192.168.1.20.");
    if (!okText(String(b.user || ""), 120) || !String(b.user || "").trim()) throw new Error("Type the user name for the other computer.");
    if (!okText(String(b.password || ""), 256)) throw new Error("That password can't be used.");
    if (!okText(String(b.domain || ""), 120)) throw new Error("That domain can't be used.");
    if (!has()) throw new Error("Remote Desktop comes with the Nebulux OS 4.10.0 USB. Make a new USB from the newest download to get it.");
    if (sessions.has(host)) throw new Error("You're already connected to " + host + ".");
    let user = String(b.user).trim(), domain = String(b.domain || "").trim();
    { const m = /^([^\\]+)\\(.+)$/.exec(user); if (m && !domain) { domain = m[1]; user = m[2]; } } // OFFICE\ada
    const args = ["/v:" + host, "/u:" + user, "/p:" + String(b.password || ""), "/cert-tofu", "+auto-reconnect", "/wm-class:NebuluxRemote", "/t:" + host + " - Remote Desktop", "/network:auto", "+fonts", "/gfx"];
    if (domain) args.push("/d:" + domain);
    args.push(b.full ? "/f" : "/dynamic-resolution", ...(b.full ? [] : ["/size:80%"]));
    if (b.clip !== false) args.push("+clipboard");
    if (b.sound !== false) args.push("/sound:sys:pulse", "/microphone:sys:pulse");
    if (b.share) { const dl = path.join(HOME, "Downloads"); if (fs.existsSync(dl)) args.push("/drive:Nebulux-Downloads," + dl); }
    if (FAKE) { fakeLast = { host, user, domain, full: !!b.full, clip: b.clip !== false, sound: b.sound !== false, share: !!b.share, args: args.filter((a) => !a.startsWith("/p:")) };
      if (/^wrong/.test(String(b.password))) setTimeout(() => event({ rdp: { host, error: WHY[132] } }), 300);
      else if (/^nobody/.test(host)) setTimeout(() => event({ rdp: { host, error: WHY[139] } }), 300);
      else { sessions.set(host, null); setTimeout(() => event({ rdp: { host, on: true } }), 300); }
      return { ok: true }; }
    const p = spawn(BIN, args, { detached: true, stdio: ["ignore", "ignore", "pipe"] }); let err = "", t0 = mono();
    sessions.set(host, p); p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
    p.on("error", () => {});
    p.on("exit", (code) => { sessions.delete(host); const quick = mono() - t0 < 60000;
      const why = WHY[code] || (quick && code && !/^0$/.test(String(code)) ? (/certificate/i.test(err) ? WHY[143] : "Remote Desktop stopped (" + code + ").") : "");
      event({ rdp: { host, done: true, error: code === 0 || code === 1 || code === 2 || code === 11 || code === 12 ? "" : why } }); });
    p.unref(); setTimeout(() => { if (sessions.get(host) === p) event({ rdp: { host, on: true } }); }, 4000);
    return { ok: true };
  };
  api["POST /rdp/close"] = async (b) => { const host = String(b.host || ""); const p = sessions.get(host); if (FAKE) { sessions.delete(host); event({ rdp: { host, done: true, error: "" } }); return { ok: true }; } if (p) try { p.kill("SIGTERM"); } catch (e) { /* gone */ } return { ok: true }; };
  if (FAKE) api["POST /fake/rdp-reset"] = async () => { sessions.clear(); fakeLast = null; return { ok: true }; };
  // the boot test's virtual computer: FreeRDP is there and starts
  api["POST /rdp/selftest"] = async () => { if (!BIN) return "missing"; return new Promise((res) => execFile(BIN, ["/version"], { timeout: 10000 }, (e, out) => res(/FreeRDP|version/i.test(String(out || "")) ? "ok" : "odd"))); };
};
