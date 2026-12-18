// Nebulux OS 4.10.2: the notification server against a stand-in session bus (the real bus is checked by the boot test).
// The stand-in answers the sign-in, Hello and RequestName like dbus-daemon, then sends a Notify the way a web browser does.
"use strict";
const net = require("net"), path = require("path"), { encode, decode } = require(path.join(__dirname, "..", "system", "helper", "notify.js")).wire;
const PIPE = process.platform === "win32" ? "\\\\.\\pipe\\nx-bus-test-" + process.pid : "/tmp/nx-bus-test-" + process.pid;
let bad = 0; const ok = (c, m, x) => { console.log((c ? "ok   " : "FAIL ") + m + (c || x === undefined ? "" : " " + JSON.stringify(x))); if (!c) bad++; };
const got = []; let client = null, buf = Buffer.alloc(0), authed = false, serial = 100;
const srv = net.createServer((s) => {
  client = s;
  s.on("data", (c) => {
    buf = Buffer.concat([buf, c]);
    if (!authed) { const i = buf.indexOf("BEGIN\r\n"); if (buf.includes("AUTH EXTERNAL")) { if (!s.saidOk) { s.saidOk = 1; s.write("OK 1234deadbeef\r\n"); } } if (i < 0) return; buf = buf.subarray(i + 7); authed = true; }
    let d; while ((d = decode(buf))) { buf = buf.subarray(d.used); const m = d.msg; got.push(m);
      if (m.member === "Hello") s.write(encode(2, ++serial, { reply: m.serial, dest: ":1.7", sender: "org.freedesktop.DBus" }, "s", [":1.7"]));
      if (m.member === "RequestName") s.write(encode(2, ++serial, { reply: m.serial, dest: ":1.7", sender: "org.freedesktop.DBus" }, "u", [1])); }
  });
});
srv.listen(PIPE, async () => {
  process.env.DBUS_SESSION_BUS_ADDRESS = "unix:path=" + PIPE;
  const api = {}, events = []; require(path.join(__dirname, "..", "system", "helper", "notify.js"))({ api, FAKE: false, event: (e) => events.push(e) });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(50); } return false; };
  ok(await until(() => got.some((m) => m.member === "RequestName")), "it signs in, says Hello and asks for the notifications name");
  const rn = got.find((m) => m.member === "RequestName"); ok(rn.body[0] === "org.freedesktop.Notifications" && rn.body[1] === 4, "asking politely (it doesn't push out another notification program)", rn.body);
  ok(await until(() => true) && (await api["GET /notify"]()).state === "on", "and is on");
  // a web page's notification, sent the way a browser does
  client.write(encode(1, 5, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "Notify", dest: "org.freedesktop.Notifications", sender: ":1.9" }, "susssasa{sv}i",
    ["Chromium", 0, "", "New email from Sam", "mail.example.com\n\n<b>Lunch</b> &amp; plans", ["default", "Open", "settings", "Settings"], [["urgency", ["y", 1]], ["image-data", ["(iiibiiay)", [1, 1, 4, true, 8, 4, [9, 9, 9, 9]]]]], -1]));
  ok(await until(() => events.length > 0), "the notification reaches the screen");
  const n = (events[0] || {}).notify || {}; ok(n.app === "mail.example.com" && n.web && n.title === "New email from Sam" && n.body === "Lunch & plans" && n.click === true, "as plain text, named by its website, clickable", n);
  ok(n.actions.length === 1 && n.actions[0][1] === "Settings", "with its other button", n.actions);
  ok(await until(() => got.some((m) => m.type === 2 && m.reply === 5)), "the browser gets an answer");
  const rep = got.find((m) => m.type === 2 && m.reply === 5); ok(rep.body[0] === n.id && rep.dest === ":1.9", "with the notification's number, sent back to it", rep.body);
  // clicking it
  const r = await api["POST /notify/act"]({ id: n.id }); ok(r.ok, "clicking it is passed on");
  ok(await until(() => got.some((m) => m.type === 4 && m.member === "ActionInvoked")), "the browser is told it was clicked");
  const ai = got.find((m) => m.member === "ActionInvoked"), nc = got.find((m) => m.member === "NotificationClosed");
  ok(ai.body[0] === n.id && ai.body[1] === "default" && nc && nc.body[0] === n.id && nc.body[1] === 2, "ActionInvoked default, then NotificationClosed (dismissed)", [ai.body, nc && nc.body]);
  // other questions programs ask
  client.write(encode(1, 6, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "GetCapabilities", dest: "org.freedesktop.Notifications", sender: ":1.9" }));
  client.write(encode(1, 7, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "GetServerInformation", dest: "org.freedesktop.Notifications", sender: ":1.9" }));
  client.write(encode(1, 8, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "Nope", dest: "org.freedesktop.Notifications", sender: ":1.9" }));
  ok(await until(() => [6, 7, 8].every((k) => got.some((m) => m.reply === k))), "GetCapabilities, GetServerInformation and an unknown call are answered");
  ok(got.find((m) => m.reply === 6).body[0].includes("actions"), "it can show buttons");
  ok(got.find((m) => m.reply === 7).body[0] === "Nebulux OS", "its name is Nebulux OS");
  ok(got.find((m) => m.reply === 8).type === 3, "an unknown call gets an error, not silence");
  // a notification that closes itself, and one the app takes back
  client.write(encode(1, 9, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "Notify", dest: "org.freedesktop.Notifications", sender: ":1.9" }, "susssasa{sv}i", ["Backup", 0, "", "Done", "", [], [], 300]));
  ok(await until(() => got.some((m) => m.member === "NotificationClosed" && m.body[1] === 1), 3000), "one with a time limit closes itself (expired)");
  client.write(encode(1, 10, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "Notify", dest: "org.freedesktop.Notifications", sender: ":1.9" }, "susssasa{sv}i", ["Backup", 0, "", "Copying", "", [], [], -1]));
  await until(() => got.some((m) => m.reply === 10)); const id2 = got.find((m) => m.reply === 10).body[0];
  client.write(encode(1, 11, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "CloseNotification", dest: "org.freedesktop.Notifications", sender: ":1.9" }, "u", [id2]));
  ok(await until(() => events.some((e) => e.notifyGone === id2)), "an app can take one back, and the screen is told");
  // a message split into tiny pieces still comes through
  const big = encode(1, 12, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "Notify", dest: "org.freedesktop.Notifications", sender: ":1.9" }, "susssasa{sv}i", ["Chat", 0, "", "Hi", "x".repeat(3000), [], [], -1]);
  for (let i = 0; i < big.length; i += 7) { client.write(big.subarray(i, i + 7)); }
  ok(await until(() => got.some((m) => m.reply === 12)), "a long message sent in small pieces still arrives");
  ok(events.filter((e) => e.notify).pop().notify.body.length === 400, "and very long text is cut short");
  console.log(bad ? bad + " FAILED" : "all ok"); client.destroy(); srv.close(); process.exit(bad ? 1 : 0);
});
setTimeout(() => { console.log("FAIL timed out"); process.exit(1); }, 30000);
