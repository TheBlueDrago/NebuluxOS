// Nebulux OS system helper: what this computer is made of, for Device Manager and System Information. Only reading.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const rd = (f) => { try { return fs.readFileSync(f, "utf8").trim(); } catch (e) { return ""; } };
const ls = (d) => { try { return fs.readdirSync(d); } catch (e) { return []; } };
// "Slot:\t00:02.0\nClass:\tVGA compatible controller\n..." (lspci -vmmk), one block for each part
const parsePci = (t) => t.split(/\n\s*\n/).map((b) => Object.fromEntries(b.split("\n").map((l) => /^(\w+):\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]))).filter((x) => x.Class);
const KINDS = [["Display adapters", /vga|3d controller|display/i], ["Network adapters", /network|ethernet|wireless/i], ["Sound", /audio|multimedia|sound/i], ["Storage controllers", /sata|nvme|non-volatile|raid|ide|scsi|storage|sd host/i], ["USB controllers", /usb/i], ["Memory", /memory|ram /i]];
const kindOf = (c) => (KINDS.find((k) => k[1].test(c)) || ["System devices"])[0];
const short = (v) => String(v || "").replace(/\s*\[[^\]]*\]\s*$/, "").replace(/,? (Inc\.?|Corporation|Corp\.?|Co\.?,? ?Ltd\.?|Ltd\.?|Semiconductor)/gi, "").trim();
module.exports = function devices({ api, run, FAKE }) {
  const fake = [["Display adapters", "Nebula Graphics 600", "Star Labs", "i915"], ["Network adapters", "Wi-Fi 6 Adapter", "Star Labs", "rtw89_8852be"], ["Sound", "HD Audio Controller", "Star Labs", "snd_hda_intel"], ["Cameras", "Integrated Camera", "", "uvcvideo"], ["Keyboards", "Laptop keyboard", "", "atkbd"], ["Mice and touchpads", "Touchpad", "", "i2c_hid"], ["Disk drives", "Star SSD 512 GB", "", "nvme"], ["Network adapters", "Mystery Adapter", "", ""]].map(([kind, name, maker, driver]) => ({ kind, name, maker, driver, missing: name === "Mystery Adapter" }));
  api["GET /devices"] = async () => {
    if (FAKE) return { devices: fake, firmware: { maker: "Star Labs", model: "Nebula Book 14", bios: "1.07", date: "03/02/2025", uefi: true, secure: false }, cores: 4, disks: [{ name: "Star SSD", size: 512e9, kind: "Inside the computer" }, { name: "MY USB", size: 30e9, kind: "USB" }] };
    const D = [], add = (kind, name, maker, driver, extra) => { name = String(name || "").replace(/\s+/g, " ").trim(); if (name) D.push(Object.assign({ kind, name: name.slice(0, 120), maker: short(maker).slice(0, 60), driver: driver || "" }, extra)); };
    // parts on the main board. Bridges and the like need no driver; a Wi-Fi or graphics part without one doesn't work
    for (const p of parsePci((await run("lspci", ["-vmmk"], 8000)).out)) { const kind = kindOf(p.Class); add(kind, p.SDevice && p.SDevice.length > 8 && !/^Device /.test(p.SDevice) && kind !== "System devices" && /^Device /.test(p.Device) ? p.SDevice : p.Device, p.Vendor, p.Driver, { cls: p.Class, missing: !p.Driver && !!p.Device && ["Display adapters", "Network adapters", "Sound", "Storage controllers"].includes(kind) }); }
    // USB: what's plugged in, without the hubs
    const U = "/sys/bus/usb/devices"; for (const d of ls(U)) { if (!/^\d+-[\d.]+$/.test(d) || rd(path.join(U, d, "bDeviceClass")) === "09") continue; const drv = ls(path.join(U, d)).filter((x) => x.startsWith(d + ":")).map((x) => { try { return path.basename(fs.readlinkSync(path.join(U, d, x, "driver"))); } catch (e) { return ""; } }).filter(Boolean)[0] || "";
      const kind = { btusb: "Bluetooth", uvcvideo: "Cameras", "usb-storage": "USB drives", uas: "USB drives", usbhid: "", "snd-usb-audio": "Sound" }[drv]; if (kind === "") continue; add(kind || "Other USB devices", rd(path.join(U, d, "product")) || "USB device", rd(path.join(U, d, "manufacturer")), drv); }
    // keyboards, mice, touchpads, touch screens and game controllers
    for (const b of rd("/proc/bus/input/devices").split(/\n\s*\n/)) { const n = (/N: Name="(.*)"/.exec(b) || [])[1] || "", h = (/H: Handlers=(.*)/.exec(b) || [])[1] || ""; if (!n || /power button|sleep button|lid switch|video bus|pc speaker|hda|headphone|hdmi|\bmic\b|consumer control|system control|wmi|virtual|xtest/i.test(n)) continue;
      const kind = /touchpad|trackpad/i.test(n) || /mouse/.test(h) ? "Mice and touchpads" : /\bjs\d/.test(h) ? "Game controllers" : /touch ?screen/i.test(n) ? "Touch screens" : /kbd/.test(h) && /keyboard|kbd/i.test(n) ? "Keyboards" : ""; if (kind && !D.some((x) => x.kind === kind && x.name === n)) add(kind, /^AT Translated Set 2/.test(n) ? "Laptop keyboard" : n, "", ""); }
    for (const b of ls("/sys/class/power_supply")) if (rd(`/sys/class/power_supply/${b}/type`) === "Battery" && rd(`/sys/class/power_supply/${b}/scope`) !== "Device") { const f = +rd(`/sys/class/power_supply/${b}/energy_full`) || +rd(`/sys/class/power_supply/${b}/charge_full`), g = +rd(`/sys/class/power_supply/${b}/energy_full_design`) || +rd(`/sys/class/power_supply/${b}/charge_full_design`); add("Batteries", "Battery" + (f && g ? " (holds " + Math.min(100, Math.round((f / g) * 100)) + "% of what it did when new)" : ""), rd(`/sys/class/power_supply/${b}/manufacturer`), "battery"); }
    let disks = []; try { disks = JSON.parse((await run("lsblk", ["-J", "-b", "-d", "-o", "NAME,MODEL,SIZE,TYPE,TRAN"], 5000)).out).blockdevices.filter((d) => d.type === "disk" && !/^(zram|loop|ram)/.test(d.name) && +d.size).map((d) => ({ name: d.model ? d.model.replace(/_/g, " ").trim() : "Drive", size: +d.size, kind: d.tran === "usb" ? "USB" : "Inside the computer" })); } catch (e) { /* no list */ }
    for (const d of disks) if (d.kind !== "USB") add("Disk drives", d.name, "", "");
    const I = "/sys/class/dmi/id/", no = (s) => (/to be filled|default string|system manufacturer|system product|not specified|^none$/i.test(s) ? "" : s);
    let secure = null; const sb = ls("/sys/firmware/efi/efivars").find((n) => n.startsWith("SecureBoot-")); if (sb) try { const b = fs.readFileSync("/sys/firmware/efi/efivars/" + sb); secure = b[b.length - 1] === 1; } catch (e) { /* can't tell */ }
    const cores = new Set(rd("/proc/cpuinfo").split(/\n\s*\n/).map((b) => (/physical id\s*:\s*(\d+)/.exec(b) || [])[1] + "/" + (/core id\s*:\s*(\d+)/.exec(b) || [])[1]).filter((x) => !/undefined/.test(x))).size;
    return { devices: D, firmware: { maker: no(rd(I + "sys_vendor")), model: no(rd(I + "product_version")) && /lenovo/i.test(rd(I + "sys_vendor")) ? rd(I + "product_version") : no(rd(I + "product_name")), bios: no(rd(I + "bios_version")), date: no(rd(I + "bios_date")), uefi: fs.existsSync("/sys/firmware/efi"), secure }, cores: cores || os.cpus().length, disks };
  };
};
module.exports.parsePci = parsePci;
