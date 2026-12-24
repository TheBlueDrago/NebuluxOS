#!/bin/bash
# After a USB drive is formatted, the system knows the new file system at once, every time (5.1.0). In 3 of 56 starts of the .iso it
# didn't, and the drive was gone from File Explorer: the system looked at it while the formatter was still writing, and never again.
# On GitHub's machine only, with a made-up removable drive without partitions, first as it is, and then with a drive that takes 0.3
# seconds to format and a system that takes 0.6 seconds to look at it, like a real stick in a slow computer (that shows the fault).
#   the old tool (5.0.7), with what the helper does when the drive doesn't come back (it gives it the name once more), and the new one
mkdir -p out; exec > >(tee out/result.txt) 2>&1; FAILS=0; ok() { echo "ok   $1"; }; bad() { echo "FAIL $1"; FAILS=$((FAILS + 1)); }
sudo apt-get update -qq; sudo apt-get install -y -qq exfatprogs ntfs-3g dosfstools udisks2 >/dev/null 2>&1
sudo modprobe scsi_debug removable=1 dev_size_mb=96 2>/dev/null || { sudo apt-get install -y -qq "linux-modules-extra-$(uname -r)" >/dev/null 2>&1; sudo modprobe scsi_debug removable=1 dev_size_mb=96; }
sudo udevadm settle; D=$(lsblk -dnro PATH,MODEL | grep -i scsi_debug | cut -d' ' -f1 | head -1); lsblk -o PATH,RM,HOTPLUG,TRAN,SIZE,MODEL; [ -b "$D" ] || { bad "a made-up drive"; exit 1; }
git fetch -q --depth=1 origin tag v5.0.7; git show v5.0.7:system/iso/root/usr/local/sbin/nebulux-format > /tmp/old-format; cp system/iso/root/usr/local/sbin/nebulux-format /tmp/new-format; chmod +x /tmp/*-format; wc -c /tmp/*-format
knows() { [ "$(lsblk -dnro FSTYPE,LABEL "$D" 2>/dev/null)" = "$1 $2" ]; }
round() { # TOOL TIMES -> how often it's known at once, within 4 seconds, and after the helper's second try; how often NTFS was refused
  local at=0 soon=0 again=0 never=0 failed=0 refused=0 n=0 F L T; for n in $(seq "$2"); do case $((n % 3)) in 0) F=exfat T=exfat;; 1) F=fat32 T=vfat;; 2) F=ntfs T=ntfs;; esac; L="N$n"
    sudo /tmp/$1-format "$D" $F "$L" >/tmp/said 2>&1 || { if [ $F = ntfs ] && grep -q 'entire device' /tmp/said; then refused=$((refused + 1)); else failed=$((failed + 1)); cat /tmp/said; fi; continue; }
    if knows $T "$L"; then at=$((at + 1)); continue; fi; local ok=0; for k in $(seq 20); do sleep .2; knows $T "$L" && { ok=1; break; }; done; [ $ok = 1 ] && { soon=$((soon + 1)); continue; }
    sudo /tmp/$1-format --label "$D" "$L" >/dev/null 2>&1; sleep .3; if knows $T "$L"; then again=$((again + 1)); else never=$((never + 1)); lsblk -o PATH,FSTYPE,LABEL "$D"; fi; done
  echo "     $1 tool, $2 times: known at once $at, within 4 seconds $soon, only after naming it again $again, never $never, NTFS refused $refused, failed $failed"
  A=$at G=$again V=$never B=$failed X=$refused; }
N=${TIMES:-30}; round old $N; [ $B = 0 ] && ok "the old tool formats FAT32 and exFAT" || bad "the old tool formats FAT32 and exFAT"
round new $N; [ $A = $N ] && ok "the new tool: FAT32, exFAT and NTFS, known as soon as it's done, every time" || bad "the new tool: known as soon as it's done ($A of $N)"
echo 'ACTION=="change", SUBSYSTEM=="block", KERNEL=="'$(basename $D)'", PROGRAM="/usr/bin/sleep 0.6"' | sudo tee /run/udev/rules.d/99-nx-slow.rules >/dev/null; sudo udevadm control --reload; echo "     now formatting takes 0.3 seconds, and the system takes 0.6 to look at a drive"
for f in exfat vfat ntfs; do sudo mv /usr/sbin/mkfs.$f /usr/sbin/nx-real.$f; printf '#!/bin/sh\nsleep 0.3\nexec /usr/sbin/nx-real.%s "$@"\n' $f | sudo tee /usr/sbin/mkfs.$f >/dev/null; sudo chmod 755 /usr/sbin/mkfs.$f; done
round old $N; [ $G -gt 0 ] && ok "the fault shows with the old tool ($G times)" || bad "the fault shows with the old tool"; [ $V = 0 ] && ok "naming it once more brings the drive back" || bad "naming it once more brings the drive back ($V never)"
round new $N; [ $A = $N ] && ok "the new tool: known as soon as it's done, every time" || bad "the new tool: known as soon as it's done ($A of $N)"
[ $FAILS = 0 ] && echo "all good"; sleep .5; exit $FAILS
