#!/bin/bash
# After a USB drive is formatted, the system knows the new file system at once, every time (5.1.0). In 3 of 56 starts of the .iso it
# didn't, and the drive was gone from File Explorer. On GitHub's machine only, with a made-up removable drive.
#   the old tool (5.0.7), the old one with what the helper does when the drive doesn't come back, and the new one
mkdir -p out; exec > >(tee out/result.txt) 2>&1; FAILS=0; ok() { echo "ok   $1"; }; bad() { echo "FAIL $1"; FAILS=$((FAILS + 1)); }
sudo apt-get update -qq; sudo apt-get install -y -qq exfatprogs ntfs-3g dosfstools udisks2 >/dev/null 2>&1
sudo modprobe scsi_debug removable=1 dev_size_mb=96 2>/dev/null || { sudo apt-get install -y -qq "linux-modules-extra-$(uname -r)" >/dev/null 2>&1; sudo modprobe scsi_debug removable=1 dev_size_mb=96; }
sudo udevadm settle; D=$(lsblk -dnro PATH,MODEL | grep -i scsi_debug | cut -d' ' -f1 | head -1); lsblk -o PATH,RM,HOTPLUG,TRAN,SIZE,MODEL; [ -b "$D" ] || { bad "a made-up drive"; exit 1; }
git fetch -q --depth=1 origin main; git show FETCH_HEAD:system/iso/root/usr/local/sbin/nebulux-format > /tmp/old-format; cp system/iso/root/usr/local/sbin/nebulux-format /tmp/new-format; chmod +x /tmp/*-format
if grep -B3 '^echo ok' /tmp/old-format | tail -4 | grep -q 'trigger'; then echo "     (main has the new tool already)"; sed -i '/^# 5.1: the system looks/,/^udevadm trigger/{s/^udevadm trigger[^;]*; //}' /tmp/old-format; fi
for i in $(seq $(( $(nproc) + 2 ))); do (while :; do :; done) & echo $! >> /tmp/busy; done # (a busy computer)
knows() { [ "$(lsblk -dnro FSTYPE,LABEL "$D" 2>/dev/null)" = "$1 $2" ]; }
round() { # TOOL TIMES -> how often it's known at once, within 4 seconds, and after the helper's second try
  local at=0 soon=0 again=0 never=0 failed=0 n=0 F L T; for n in $(seq "$2"); do case $((n % 3)) in 0) F=exfat T=exfat;; 1) F=fat32 T=vfat;; 2) F=ntfs T=ntfs;; esac; L="N$n"
    sudo /tmp/$1-format "$D" $F "$L" >/tmp/said 2>&1 || { failed=$((failed + 1)); cat /tmp/said; continue; }
    if knows $T "$L"; then at=$((at + 1)); continue; fi; local ok=0; for k in $(seq 20); do sleep .2; knows $T "$L" && { ok=1; break; }; done; [ $ok = 1 ] && { soon=$((soon + 1)); continue; }
    sudo /tmp/$1-format --label "$D" "$L" >/dev/null 2>&1; sleep .3; if knows $T "$L"; then again=$((again + 1)); else never=$((never + 1)); lsblk -o PATH,FSTYPE,LABEL "$D"; fi; done
  echo "     $1 tool, $2 times: known at once $at, within 4 seconds $soon, only after naming it again $again, never $never, failed $failed"; eval "$1_at=$at $1_soon=$soon $1_again=$again $1_never=$never $1_failed=$failed"; }
round old ${TIMES:-150}; round new ${TIMES:-150}; kill $(cat /tmp/busy) 2>/dev/null
[ "$new_at" = "${TIMES:-150}" ] && ok "the new tool: the drive is known as soon as it's formatted, every time" || bad "the new tool: the drive is known as soon as it's formatted ($new_at of ${TIMES:-150})"
[ "$old_never" = 0 ] && ok "with the old tool, naming it once more brings the drive back" || bad "with the old tool, naming it once more brings the drive back ($old_never never)"
[ $FAILS = 0 ] && echo "all good"; sleep .5; exit $FAILS
