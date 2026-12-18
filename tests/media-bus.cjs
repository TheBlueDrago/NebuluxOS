// Nebulux OS 5.0.1: media controls against a stand-in session bus (the real bus is checked by the boot test).
// The stand-in answers like dbus-daemon and plays a web browser that is playing a video.
"use strict";
const net = require("net"), path = require("path"), { encode, decode } = require(path.join(__dirname, "..", "system", "helper", "notify.js")).wire;
const PIPE = process.platform === "win32" ? "\\\\.\\pipe\\nx-media-test-" + process.pid : "/tmp/nx-media-test-" + process.pid;
const NAME = "org.mpris.MediaPlayer2.chromium.instance5", UNIQ = ":1.50";
let bad = 0; const ok = (c, m, x) => { console.log((c ? "ok   " : "FAIL ") + m + (c || x === undefined ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
const got = []; let client = null, buf = Buffer.alloc(0), authed = false, serial = 100, title = "Lofi beats", playing = "Playing";
const meta = () => [["xesam:title", ["s", title]], ["xesam:artist", ["as", ["Night Radio", "Guest"]]], ["xesam:album", ["s", "Live"]], ["mpris:artUrl", ["s", "https://img.example.com/a.jpg"]], ["mpris:length", ["x", 180000000]]];
const answer = (m, sig, vals) => client.write(encode(2, ++serial, { reply: m.serial, dest: ":1.7", sender: m.dest === "org.freedesktop.DBus" ? "org.freedesktop.DBus" : UNIQ }, sig, vals));
const srv = net.createServer((s) => {
  client = s;
  s.on("data", (c) => {
    buf = Buffer.concat([buf, c]);
    if (!authed) { if (buf.includes("AUTH EXTERNAL") && !s.saidOk) { s.saidOk = 1; s.write("OK 1234deadbeef\r\n"); } const i = buf.indexOf("BEGIN\r\n"); if (i < 0) return; buf = buf.subarray(i + 7); authed = true; }
    let d; while ((d = decode(buf))) { buf = buf.subarray(d.used); const m = d.msg; got.push(m);
      if (m.member === "Hello") answer(m, "s", [":1.7"]);
      else if (m.member === "AddMatch") answer(m);
      else if (m.member === "ListNames") answer(m, "as", [["org.freedesktop.DBus", ":1.7", NAME, "org.freedesktop.Notifications"]]);
      else if (m.member === "GetNameOwner") answer(m, "s", [UNIQ]);
      else if (m.member === "GetConnectionUnixProcessID") client.write(encode(3, ++serial, { reply: m.serial, dest: ":1.7", error: "org.freedesktop.DBus.Error.Failed" }, "s", ["no"]));
      else if (m.member === "GetAll" && m.dest === NAME) answer(m, "a{sv}", [[["PlaybackStatus", ["s", playing]], ["Metadata", ["a{sv}", meta()]], ["CanGoNext", ["b", true]], ["CanGoPrevious", ["b", true]], ["Volume", ["d", 1]]]]);
      else if (m.member === "Get" && m.dest === NAME) answer(m, "v", [["s", "Chromium"]]);
      else if (m.dest === NAME && /^(PlayPause|Next|Previous|Play|Pause)$/.test(m.member)) answer(m);
    }
  });
});
const sig = (member, path, iface, s, vals, sender) => client.write(encode(4, ++serial, { path, iface, member, sender: sender || UNIQ }, s, vals));
srv.listen(PIPE, async () => {
  process.env.DBUS_SESSION_BUS_ADDRESS = "unix:path=" + PIPE;
  const api = {}, events = []; require(path.join(__dirname, "..", "system", "helper", "media.js"))({ api, FAKE: false, event: (e) => events.push(e) });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(50); } return false; };
  const last = () => (events.filter((e) => e.media).pop() || {}).media || [];
  ok(await until(() => got.filter((m) => m.member === "AddMatch").length === 2), "it listens for players starting, stopping and changing");
  ok(/arg0namespace='org.mpris.MediaPlayer2'/.test(got.filter((m) => m.member === "AddMatch")[1].body[0]), "only media players' names");
  ok(await until(() => last().length === 1), "it finds the browser that is playing");
  const p = last()[0] || {};
  ok(p.id === NAME && p.name === "Chromium" && p.title === "Lofi beats" && p.artist === "Night Radio, Guest" && p.album === "Live" && p.status === "Playing", "with its title, artists and that it's playing", p);
  ok(p.art === "https://img.example.com/a.jpg" && p.canNext && p.canPrev, "and its picture and buttons", p);
  // Play/Pause from Quick Settings or the media key
  await api["POST /media"]({ id: NAME, act: "toggle" });
  ok(await until(() => got.some((m) => m.member === "PlayPause" && m.dest === NAME && m.path === "/org/mpris/MediaPlayer2" && m.iface === "org.mpris.MediaPlayer2.Player")), "Play/Pause goes to the player");
  await api["POST /media"]({ id: NAME, act: "next" }); await api["POST /media"]({ id: NAME, act: "prev" });
  ok(await until(() => got.some((m) => m.member === "Next") && got.some((m) => m.member === "Previous")), "and Next and Previous");
  let err = ""; try { await api["POST /media"]({ id: NAME, act: "rm -rf" }); } catch (e) { err = e.message; } ok(/Pick/.test(err), "anything else is refused");
  err = ""; try { await api["POST /media"]({ id: "org.example.Other", act: "toggle" }); } catch (e) { err = e.message; } ok(/isn't open/.test(err), "and so is a player that isn't there");
  // the player says it paused and moved on to the next song
  playing = "Paused"; sig("PropertiesChanged", "/org/mpris/MediaPlayer2", "org.freedesktop.DBus.Properties", "sa{sv}as", ["org.mpris.MediaPlayer2.Player", [["PlaybackStatus", ["s", "Paused"]]], []]);
  ok(await until(() => (last()[0] || {}).status === "Paused"), "it sees the pause right away");
  title = "Rainy evening"; sig("PropertiesChanged", "/org/mpris/MediaPlayer2", "org.freedesktop.DBus.Properties", "sa{sv}as", ["org.mpris.MediaPlayer2.Player", [["Metadata", ["a{sv}", meta()]]], []]);
  ok(await until(() => (last()[0] || {}).title === "Rainy evening"), "and the next song's title");
  // a change from some other program on the bus is not mixed in
  sig("PropertiesChanged", "/org/mpris/MediaPlayer2", "org.freedesktop.DBus.Properties", "sa{sv}as", ["org.mpris.MediaPlayer2.Player", [["PlaybackStatus", ["s", "Playing"]]], []], ":1.99");
  await wait(400); ok((last()[0] || {}).status === "Paused", "changes from other programs are not mixed in");
  // the window closes
  sig("NameOwnerChanged", "/org/freedesktop/DBus", "org.freedesktop.DBus", "sss", [NAME, UNIQ, ""], "org.freedesktop.DBus");
  ok(await until(() => last().length === 0), "when the window closes, its controls go away");
  ok((await api["GET /media"]()).players.length === 0, "(and the list is empty)");
  // a new one starts
  sig("NameOwnerChanged", "/org/freedesktop/DBus", "org.freedesktop.DBus", "sss", ["org.mpris.MediaPlayer2.vlc", "", ":1.60"], "org.freedesktop.DBus");
  ok(await until(() => got.some((m) => m.member === "GetAll" && m.dest === "org.mpris.MediaPlayer2.vlc")), "a player that starts later is asked what it plays");
  console.log(bad ? bad + " FAILED" : "all ok"); client.destroy(); srv.close(); process.exit(bad ? 1 : 0);
});
setTimeout(() => { console.log("FAIL timed out"); process.exit(1); }, 40000);
