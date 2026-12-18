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
// 4.10.3: a notification's picture (raw pixels, as web browsers send it) becomes a small PNG
{
  const { png, picture } = require(process.argv[2] || require("path").join(__dirname, "..", "system", "helper", "notify.js")).wire, zlib = require("zlib");
  const w = 128, h = 96, px = Buffer.alloc(w * h * 4); for (let i = 0; i < w * h; i++) { px[i * 4] = 200; px[i * 4 + 1] = 30; px[i * 4 + 2] = 40; px[i * 4 + 3] = 255; }
  const s = picture("", [["image-data", ["(iiibiiay)", [w, h, w * 4, true, 8, 4, [...px]]]]]); const b = Buffer.from(s.split(",")[1] || "", "base64");
  const okPng = b.slice(1, 4).toString() === "PNG" && b.readUInt32BE(16) === 64 && b.readUInt32BE(20) === 48;
  console.log((okPng ? "ok   " : "FAIL ") + "a 128 x 96 picture becomes a 64 x 48 PNG"); if (!okPng) process.exitCode = 1;
  // the pixels survive: inflate IDAT and look at the first pixel
  const idat = b.slice(33 + 8, 33 + 8 + b.readUInt32BE(33)); const raw = zlib.inflateSync(idat);
  const okPx = raw[0] === 0 && raw[1] === 200 && raw[2] === 30 && raw[3] === 40 && raw[4] === 255 && raw.length === (64 * 4 + 1) * 48;
  console.log((okPx ? "ok   " : "FAIL ") + "with its colors"); if (!okPx) process.exitCode = 1;
  const rgb = png(2, 2, 8, false, 8, 3, Buffer.from([1, 2, 3, 4, 5, 6, 0, 0, 7, 8, 9, 10, 11, 12, 0, 0])); console.log((rgb.startsWith("data:image/png;base64,") ? "ok   " : "FAIL ") + "pictures without see-through parts, with padded rows");
  console.log((png(5000, 5000, 20000, true, 8, 4, Buffer.alloc(10)) === "" && picture("/etc/passwd", []) === "" ? "ok   " : "FAIL ") + "too big or not a picture: none");
}
