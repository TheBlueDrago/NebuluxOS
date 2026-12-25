#!/bin/bash
# Formatting and naming a USB drive while File Explorer and the desktop look at it and open it (5.1.0), with the real helper, tool and system,
# and a made-up removable drive. On GitHub's machine only. The checks: drives-real.cjs. OLD=1: with the helper and tool of the commit in NX_OLD
mkdir -p out; exec > >(tee out/result.txt) 2>&1
sudo apt-get update -qq; sudo apt-get install -y -qq exfatprogs ntfs-3g dosfstools udisks2 >/dev/null 2>&1
sudo modprobe scsi_debug removable=1 dev_size_mb=96 2>/dev/null || { sudo apt-get install -y -qq "linux-modules-extra-$(uname -r)" >/dev/null 2>&1; sudo modprobe scsi_debug removable=1 dev_size_mb=96; }
sudo udevadm settle; D=$(lsblk -dnro PATH,MODEL | grep -i scsi_debug | cut -d' ' -f1 | head -1); lsblk -o PATH,RM,HOTPLUG,TRAN,SIZE,MODEL; [ -b "$D" ] || { echo "FAIL a made-up drive"; exit 1; }
sudo install -m 755 system/iso/root/usr/local/sbin/nebulux-format /usr/local/sbin/nebulux-format; sudo mkfs.exfat -L START "$D" >/dev/null; sudo udevadm trigger --action=change "$D"; sudo udevadm settle
sudo env HOME=/root "$(command -v node)" tests/drives-real.cjs "$D"; e=$?; sleep .5; exit $e
