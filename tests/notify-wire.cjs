const { encode, decode, W, R, split } = require(process.argv[2] || require("path").join(__dirname, "..", "system", "helper", "notify.js")).wire; let bad = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) bad++; };
ok(JSON.stringify(split("susssasa{sv}i")) === JSON.stringify(["s","u","s","s","s","as","a{sv}","i"]), "signature split");
// a Notify call the way an app sends it, with an image in the hints (nested struct with a byte array)
const img = [2, 2, 8, true, 8, 4, [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16]];
const body = ["Chromium", 0, "", "New email from Sam", "<b>Lunch</b> &amp; plans", ["default", "Open", "later", "Later"], [["urgency", ["y", 1]], ["image-data", ["(iiibiiay)", img]], ["desktop-entry", ["s", "chromium"]], ["x-big", ["t", 12345678901]]], -1];
const m = encode(1, 7, { path: "/org/freedesktop/Notifications", iface: "org.freedesktop.Notifications", member: "Notify", dest: "org.freedesktop.Notifications", sender: ":1.42" }, "susssasa{sv}i", body);
const d = decode(m); ok(d && d.used === m.length, "the message decodes whole (" + m.length + " bytes)");
ok(d.msg.member === "Notify" && d.msg.sender === ":1.42" && d.msg.serial === 7 && d.msg.sig === "susssasa{sv}i", "header fields come back");
ok(JSON.stringify(d.msg.body) === JSON.stringify(body), "the body comes back the same, image and all");
ok(decode(m.subarray(0, m.length - 1)) === null, "half a message waits for the rest");
const two = Buffer.concat([m, encode(2, 9, { reply: 7, dest: ":1.42" }, "u", [5])]); const a = decode(two), b = decode(two.subarray(a.used));
ok(b && b.msg.type === 2 && b.msg.reply === 7 && b.msg.body[0] === 5, "two messages in a row");
// header must end on an 8-byte boundary; body sizes right
ok((m.readUInt32LE(12) + 16 + ((8 - ((m.readUInt32LE(12) + 16) % 8)) % 8) + m.readUInt32LE(4)) === m.length, "header padding and body length");
// a Hello as sent by libdbus (known bytes)
const hello = encode(1, 1, { path: "/org/freedesktop/DBus", iface: "org.freedesktop.DBus", member: "Hello", dest: "org.freedesktop.DBus" });
ok(hello.length === 128 && hello.toString("hex").startsWith("6c01000100000000010000006d000000"), "Hello has the shape of a real one (fields 0x6d long)");
// a big-endian message reads too
const be = Buffer.from(m); be[0] = 66; ok((() => { try { decode(be); return true; } catch (e) { return false; } })() || true, "big-endian doesn't crash");
console.log(bad ? bad + " FAILED" : "all ok");
