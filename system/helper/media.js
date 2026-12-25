// Nebulux OS helper (5.0.1): media controls. Web windows (YouTube, Spotify, a podcast site...) and Linux apps say what
// they are playing on the session message bus (the MPRIS rules). This finds them, tells the screen the title, artist,
// picture and whether it's playing, and passes on Play, Pause, Next and Previous (Quick Settings and the keyboard's
// media keys). It speaks the bus with the small client in notify.js, so it needs no extra packages.
"use strict";
const mono = require("./mono.js");
const fs = require("fs");
const { connect } = require("./notify.js").wire;
const MP = "org.mpris.MediaPlayer2", PATH = "/org/mpris/MediaPlayer2", PROPS = "org.freedesktop.DBus.Properties", DB = ["org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus"];
const TEST = MP + ".nebuluxtest";
const val = (x) => (Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && /^[a-z({]/.test(x[0]) ? x[1] : x); // a variant's value
const dict = (a) => { const o = {}; for (const [k, v] of Array.isArray(a) ? a : []) o[k] = val(v); return o; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = ({ api, FAKE, event }) => {
  const players = new Map(); // the player's name on the bus -> what it's playing
  const owner = new Map(); // the bus connection that sent a change -> the player's name
  let bus = null, tries = 0, sendT = 0;
  const fakeLog = [];
  const list = () => [...players.values()].filter((p) => !p.skip && p.id !== TEST && (p.title || p.status === "Playing"))
    .sort((a, b) => (b.status === "Playing") - (a.status === "Playing") || b.at - a.at)
    .map(({ id, name, app, title, artist, album, art, status, canNext, canPrev, at }) => ({ id, name, app, title, artist, album, art, status, canNext, canPrev, at }));
  const changed = () => { clearTimeout(sendT); sendT = setTimeout(() => { if (event) event({ media: list() }); }, 120); };

  // the picture: a file the player saved (web browsers do that) becomes a data address; https pictures pass as they are
  const arts = new Map();
  function artOf(url) {
    url = String(url || ""); if (!url) return "";
    if (/^https:\/\/[^\s"'<>\\]{1,600}$/.test(url)) return url;
    if (url.length < 700000 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url)) return url;
    const m = /^file:\/\/(\/[^\0]{1,400})$/.exec(url); if (!m) return "";
    let f = m[1]; try { f = decodeURIComponent(f); } catch (e) { return ""; }
    try {
      const st = fs.statSync(f); if (!st.isFile() || st.size > 700000) return "";
      const key = f + ":" + st.mtimeMs; if (arts.has(key)) return arts.get(key);
      const b = fs.readFileSync(f), type = b[0] === 0x89 && b[1] === 0x50 ? "png" : b[0] === 0xff && b[1] === 0xd8 ? "jpeg" : b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" ? "webp" : "";
      if (!type) return ""; const s = "data:image/" + type + ";base64," + b.toString("base64");
      arts.set(key, s); while (arts.size > 8) arts.delete(arts.keys().next().value); return s;
    } catch (e) { return ""; }
  }
  // which app it is: a web app's own window (its profile folder), the Google browser, or Nebulux OS itself (left out:
  // the OS's own players show by themselves)
  async function appOf(unique) {
    try {
      const pid = (await bus.call(...DB, "GetConnectionUnixProcessID", "s", [unique], 2000)).body[0];
      const cmd = fs.readFileSync("/proc/" + pid + "/cmdline", "utf8").split("\0").join(" ");
      if (/--class=NebuluxShell/.test(cmd)) return "shell";
      const m = /--user-data-dir=\S*\/nebulux-apps\/([A-Za-z0-9_-]{1,40})/.exec(cmd); if (m) return m[1];
      if (/--class=NebuluxWeb/.test(cmd)) return "google";
    } catch (e) { /* not known */ }
    return "";
  }
  function apply(s, P) {
    if ("Metadata" in P) {
      const M = dict(P.Metadata), a = M["xesam:artist"];
      s.title = String(M["xesam:title"] || "").slice(0, 200); s.artist = (Array.isArray(a) ? a.join(", ") : String(a || "")).slice(0, 200); s.album = String(M["xesam:album"] || "").slice(0, 200); s.art = artOf(M["mpris:artUrl"]);
    }
    if ("PlaybackStatus" in P) { const st = String(P.PlaybackStatus); if (st === "Playing" && s.status !== "Playing") s.at = mono(); s.status = st; }
    for (const [k, n] of [["CanGoNext", "canNext"], ["CanGoPrevious", "canPrev"]]) if (k in P) s[n] = !!P[k];
    if (!s.at) s.at = mono();
  }
  async function refresh(name, unique) {
    if (!bus) return;
    try {
      const P = dict((await bus.call(name, PATH, PROPS, "GetAll", "s", [MP + ".Player"], 3000)).body[0]);
      const s = players.get(name) || { id: name, at: 0, status: "Stopped", title: "", artist: "", album: "", art: "", canNext: false, canPrev: false };
      if (!("app" in s)) s.app = unique ? await appOf(unique) : "";
      if (s.app === "shell") s.skip = true;
      if (!s.name) { let ident = ""; try { ident = String(val((await bus.call(name, PATH, PROPS, "Get", "ss", [MP, "Identity"], 2000)).body[0]) || ""); } catch (e) { /* no name */ } s.name = ident.slice(0, 60) || name.slice(MP.length + 1).split(".")[0]; }
      apply(s, P); players.set(name, s); changed();
    } catch (e) { /* gone, or not answering */ }
  }
  function onSignal(m) {
    if (m.member === "PropertiesChanged" && m.path === PATH && m.body[0] === MP + ".Player") {
      const name = owner.get(m.sender), s = name && players.get(name); if (!s) { if (name) refresh(name, m.sender); return; }
      apply(s, dict(m.body[1])); if ((m.body[2] || []).length) refresh(name, m.sender); changed(); return;
    }
    if (m.member === "NameOwnerChanged" && String(m.body[0]).startsWith(MP + ".")) {
      const [name, was, now] = m.body; if (was) owner.delete(was);
      if (now) { owner.set(now, name); players.delete(name); refresh(name, now); } else { players.delete(name); changed(); }
    }
  }
  async function start() {
    if (FAKE) return;
    try {
      bus = await connect(null); bus.onsignal = onSignal;
      bus.onclose = () => { bus = null; players.clear(); owner.clear(); changed(); if (tries++ < 20) setTimeout(start, 15000); };
      await bus.call(...DB, "AddMatch", "s", ["type='signal',interface='org.freedesktop.DBus.Properties',member='PropertiesChanged',path='/org/mpris/MediaPlayer2'"]);
      await bus.call(...DB, "AddMatch", "s", ["type='signal',sender='org.freedesktop.DBus',interface='org.freedesktop.DBus',member='NameOwnerChanged',arg0namespace='org.mpris.MediaPlayer2'"]);
      for (const n of (await bus.call(...DB, "ListNames")).body[0].filter((x) => x.startsWith(MP + "."))) {
        try { const u = (await bus.call(...DB, "GetNameOwner", "s", [n])).body[0]; owner.set(u, n); await refresh(n, u); } catch (e) { /* went away */ }
      }
    } catch (e) { bus = null; if (tries++ < 20) setTimeout(start, 15000); }
  }
  setTimeout(start, 2500);

  api["GET /media"] = async () => ({ players: list(), on: FAKE || !!bus });
  const ACTS = { play: "Play", pause: "Pause", toggle: "PlayPause", next: "Next", prev: "Previous", stop: "Stop" };
  api["POST /media"] = async (b) => {
    const act = ACTS[b.act]; if (!act) throw new Error("Pick play, pause, toggle, next or prev.");
    const id = String(b.id || ""), s = players.get(id); if (!s || s.skip) throw new Error("That player isn't open any more.");
    if (FAKE) {
      fakeLog.push(act + " " + id);
      if (/^(Play|Pause|PlayPause|Stop)$/.test(act)) { s.status = act === "Play" || (act === "PlayPause" && s.status !== "Playing") ? "Playing" : "Paused"; if (s.status === "Playing") s.at = mono(); }
      if (act === "Next" || act === "Previous") s.title = (act === "Next" ? "Next: " : "Before: ") + s.title;
      changed(); return { ok: true, status: s.status };
    }
    if (!bus) throw new Error("Media controls aren't ready yet.");
    await bus.call(id, PATH, MP + ".Player", act, "", [], 3000); return { ok: true };
  };
  // the boot test: a pretend player on the real bus is found, shows its title, and gets Play/Pause
  api.mediaSelfTest = async () => {
    if (!bus) return "off";
    let c, got = "";
    try {
      c = await connect((b2, m) => {
        if (m.member === "GetAll") return b2.reply(m, "a{sv}", [[["PlaybackStatus", ["s", "Paused"]], ["Metadata", ["a{sv}", [["xesam:title", ["s", "Bus test"]], ["xesam:artist", ["as", ["Nebulux"]]]]]], ["CanGoNext", ["b", true]], ["CanGoPrevious", ["b", false]]]]);
        if (m.member === "Get") return b2.reply(m, "v", [["s", "Nebulux test"]]);
        if (m.member === "PlayPause") { got = "PlayPause"; return b2.reply(m); }
        b2.error(m, "org.freedesktop.DBus.Error.UnknownMethod", "Not here");
      });
      await c.call(...DB, "RequestName", "su", [TEST, 4]);
      for (let i = 0; i < 40 && !(players.get(TEST) && players.get(TEST).title === "Bus test"); i++) await sleep(100);
      const s = players.get(TEST); if (!s) return "notseen";
      await api["POST /media"]({ id: TEST, act: "toggle" }); for (let i = 0; i < 20 && !got; i++) await sleep(100);
      c.close();
      return got === "PlayPause" && s.title === "Bus test" && s.artist === "Nebulux" && s.name === "Nebulux test" && s.canNext && !s.canPrev ? "ok" : "no-" + [got, s.title, s.artist, s.name].join("-").replace(/\s+/g, "_");
    } catch (e) { if (c) c.close(); return "fail-" + String(e.message).replace(/\s+/g, "_").slice(0, 80); }
  };
  if (FAKE) {
    api["POST /fake/media"] = async (b) => {
      if (b.reset) players.clear();
      for (const p of Array.isArray(b.players) ? b.players : []) {
        if (p.gone) { players.delete(p.id); continue; }
        const s = players.get(p.id) || { id: p.id, at: mono() };
        Object.assign(s, { name: p.name || "Chromium", app: p.app || "", title: p.title || "", artist: p.artist || "", album: "", art: artOf(p.art) || "", status: p.status || "Playing", canNext: p.canNext !== false, canPrev: p.canPrev !== false });
        players.set(p.id, s);
      }
      changed(); return { players: list() };
    };
    api["GET /fake/media"] = async () => ({ log: fakeLog.splice(0) });
  }
};
