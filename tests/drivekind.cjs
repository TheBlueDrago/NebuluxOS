// Safety test (5.0.8): only USB drives and real SD cards count as removable. A laptop's built-in eMMC storage is named
// like a memory card (mmcblk0) and lsblk calls it "hotplug", so it must never be listed as a USB drive, or be
// renamed or formatted, by the helper or by the root format script.
//   node tests/drivekind.cjs
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { spawnSync } = require("child_process");
const ROOT = path.join(__dirname, "..");
const { removable } = require(path.join(ROOT, "system/helper/drivekind.js"));

let fails = 0;
const ok = (cond, what) => { console.log((cond ? "ok   " : "FAIL ") + what); if (!cond) fails++; };

// a pretend /sys/block: mmcblk0 is eMMC (type MMC), mmcblk1 is an SD card, mmcblk2 has no type
const sys = fs.mkdtempSync(path.join(os.tmpdir(), "nx-sysblock-"));
const typeOf = (name, type) => { fs.mkdirSync(path.join(sys, name, "device"), { recursive: true }); if (type) fs.writeFileSync(path.join(sys, name, "device", "type"), type + "\n"); };
typeOf("mmcblk0", "MMC"); typeOf("mmcblk1", "SD"); typeOf("mmcblk2", "");
const S = sys.split(path.sep).join("/");

// 1. the helper's check (lsblk -J gives booleans on Debian 12, "0"/"1" on older versions)
ok(!removable({ name: "mmcblk0", rm: false, hotplug: true, tran: null }, S), "built-in eMMC that lsblk calls hotplug is not removable");
ok(!removable({ name: "mmcblk0", rm: "0", hotplug: "1" }, S), "built-in eMMC (old lsblk, strings) is not removable");
ok(!removable({ name: "mmcblk0boot0", hotplug: true }, S), "the eMMC's boot area is not removable");
ok(removable({ name: "mmcblk1", rm: false, hotplug: true }, S), "an SD card in the laptop's card slot is removable");
ok(!removable({ name: "mmcblk2", hotplug: true }, S), "an mmc drive whose type can't be read is not removable");
ok(!removable({ name: "mmcblk7", hotplug: true }, S), "an mmc drive missing from /sys is not removable");
ok(removable({ name: "sdb", rm: true, hotplug: true, tran: "usb" }, S), "a USB stick is removable");
ok(removable({ name: "sdc", rm: false, hotplug: false, tran: "usb" }, S), "a USB hard drive is removable");
ok(!removable({ name: "sda", rm: false, hotplug: false, tran: "sata" }, S), "an internal SATA drive is not removable");
ok(!removable({ name: "nvme0n1", rm: false, hotplug: false, tran: "nvme" }, S), "an internal NVMe drive is not removable");
ok(!removable(null, S), "no drive is not removable");

// 2. the helper uses the check everywhere it decides what is a USB drive
const more = fs.readFileSync(path.join(ROOT, "system/helper/more.js"), "utf8");
ok((more.match(/drivekind\.removable\(/g) || []).length === 2, "File Explorer's drive list and Disk Management both use the check");
const raw = fs.readdirSync(path.join(ROOT, "system/helper")).filter((f) => f.endsWith(".js") && f !== "drivekind.js")
  .filter((f) => /\.hotplug\s*===/.test(fs.readFileSync(path.join(ROOT, "system/helper", f), "utf8")));
ok(raw.length === 0, "no other helper file decides removable from lsblk's hotplug on its own" + (raw.length ? ": " + raw.join(", ") : ""));
ok(/findDrive = async \(dev\) => \{ const d = \(await drives\(\)\)\.find/.test(more), "mount, rename, format and safely remove only accept drives from that list");

// 3. the root format script refuses eMMC before it changes anything
const scriptFile = path.join(ROOT, "system/iso/root/usr/local/sbin/nebulux-format");
const script = fs.readFileSync(scriptFile, "utf8").split(/\r?\n/);
const at = (re) => script.findIndex((l) => re.test(l));
const guard = at(/^case "\$B" in mmcblk\*\)/);
ok(guard > 0, "the format script has the eMMC guard");
for (const [what, re] of [["renaming", /^if \[ "\$MODE" = label \]/], ["unmounting", /^letgo \|\|/], ["erasing", /wipefs/], ["formatting", /mkfs\./]]) {
  const i = at(re); ok(i > guard, "the guard comes before " + what + " (line " + (guard + 1) + " < " + (i + 1) + ")");
}
const sh = spawnSync("sh", ["-c", "exit 0"]);
if (sh.error) console.log("skip the shell part: no sh here");
else {
  const line = script[guard].split("/sys/block/").join(S + "/");
  const runGuard = (B) => spawnSync("sh", ["-c", 'no() { echo "$2" >&2; exit "$1"; }\nB="' + B + '"\n' + line + "\necho passed"], { encoding: "utf8" });
  const e = runGuard("mmcblk0"); ok(e.status === 3 && /Only USB drives and memory cards/.test(e.stderr), "the script refuses built-in eMMC (exit " + e.status + ")");
  const c = runGuard("mmcblk1"); ok(c.status === 0 && /passed/.test(c.stdout), "the script lets an SD card through");
  const u = runGuard("mmcblk2"); ok(u.status === 3, "the script refuses an mmc drive whose type can't be read");
  const s = runGuard("sdb"); ok(s.status === 0 && /passed/.test(s.stdout), "the guard leaves USB drives to the other checks");
}

fs.rmSync(sys, { recursive: true, force: true });
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
