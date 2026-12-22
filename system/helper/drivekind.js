// Nebulux OS system helper: which drives count as removable (a USB drive or a memory card). Only those are shown in
// File Explorer and can be opened, renamed, formatted or safely removed; Disk Management shows every other disk as
// "inside the computer" and look-only.
// Safety (5.0.8): a laptop's built-in eMMC storage, where Windows often lives on cheaper laptops, is named like a
// memory card (mmcblk0) and lsblk calls it "hotplug". So an mmcblk drive counts only when the system says it is an
// SD card; if the type is anything else or can't be read, it is treated as the computer's own drive.
"use strict";
const fs = require("fs");

// d: one disk from `lsblk -J` (name, rm, hotplug, tran). sysBlock is only changed by the tests.
function removable(d, sysBlock = "/sys/block") {
  if (!d) return false;
  const mmc = /^(mmcblk\d+)/.exec(d.name || "");
  if (mmc) {
    let type = "";
    try { type = fs.readFileSync(sysBlock + "/" + mmc[1] + "/device/type", "utf8").trim(); } catch (e) { /* unknown: not a card */ }
    if (type !== "SD") return false;
  }
  return d.rm === true || d.rm === "1" || d.hotplug === true || d.hotplug === "1" || d.tran === "usb";
}

module.exports = { removable };
