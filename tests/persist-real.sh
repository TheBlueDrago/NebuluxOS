#!/bin/bash
# On GitHub's machine only: turning on saving on the start-up USB, for real, on made-up USB drives (disk images) in a
# virtual computer. Three kinds: a = the .iso written as an image, b = written as files (MBR), c = written as files (GPT).
#   what's checked: it's offered; what was done before comes along (files, removed files, replaced folders); it's there
#   after a restart, and so is what's added later; the file system and files of the USB are whole; it still starts by
#   itself (BIOS and UEFI); a drive that isn't a removable USB is refused, untouched.
set -uo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$HERE/out"; mkdir -p "$OUT" /tmp/p; cd /tmp/p; FAILS=0
ok() { echo "ok    $1"; }; bad() { echo "FAIL  $1"; FAILS=$((FAILS + 1)); }; check() { if grep -aqE "$2" "$1"; then ok "$3"; else bad "$3"; fi; }
sudo apt-get install -y -qq qemu-system-x86 qemu-utils ovmf dosfstools mtools xorriso e2fsprogs fdisk >/dev/null 2>&1
sudo chmod 666 /dev/kvm 2>/dev/null; ACCEL="-accel tcg"; [ -w /dev/kvm ] && ACCEL="-accel kvm -cpu host"; echo "$ACCEL"
URL="$(curl -s https://api.github.com/repos/TheBlueDrago/NebuluxOS/releases/latest | grep -o 'https://[^"]*\.iso"' | head -1 | tr -d '"')"; echo "$URL"; curl -sL -o nx.iso "$URL"; ls -l nx.iso
mkdir -p iso; xorriso -osirrox on -indev nx.iso -extract / iso >/dev/null 2>&1; chmod -R u+w iso; cp iso/live/vmlinuz* vmlinuz; cp iso/live/initrd* initrd; ls -l vmlinuz initrd; SUM=$(sha256sum <iso/live/filesystem.squashfs)

# ---------- what runs inside ----------
mkdir -p t; cp "$HERE/system/iso/root/usr/local/sbin/nebulux-persist" t/
cat >t/t.sh <<'IN'
exec >/dev/ttyS0 2>&1; P=$(sed -n 's/.*nxphase=\([0-9]\).*/\1/p' /proc/cmdline); N=/mnt/nebulux-persist; echo "T-START $P"
case $P in
1) findmnt -n -o SOURCE,FSTYPE,OPTIONS /run/live/medium; ls /run/live /run/live/overlay | tr '\n' ' '; echo; echo "CHECK $(node $N check)"
   su nebulux -c 'echo kept >~/hello.txt; mkdir -p ~/Documents ~/.cache; echo doc >~/Documents/a.txt; echo junk >~/.cache/junk'; rm -f /usr/share/doc/nebulux-os/NOTICE; rm -rf /etc/skel; mkdir /etc/skel; echo new >/etc/skel/only-this
   setfattr -n user.nx -v yes /home/nebulux/hello.txt 2>/dev/null; T0=$(date +%s); node $N make all; echo "TOOK $(( $(date +%s) - T0 )) s"; echo "AFTER $(node $N check)"; lsblk -o NAME,SIZE,FSTYPE,LABEL,MOUNTPOINT ;;
2) echo "CHECK $(node $N check)"; echo "HELLO $(cat /home/nebulux/hello.txt) $(stat -c %U /home/nebulux/hello.txt) DOC $(cat /home/nebulux/Documents/a.txt)"; [ -e /usr/share/doc/nebulux-os/NOTICE ] && echo "REMOVED came-back" || echo "REMOVED stays-removed"; echo "SKEL $(ls -A /etc/skel | tr '\n' ' ')"
   [ -e /home/nebulux/.cache/junk ] && echo "CACHE copied" || echo "CACHE left-out"; su nebulux -c 'echo two >~/two.txt'; id nebulux; df -h / | tail -1; ls /run/live/persistence /run/live/persistence/*; findmnt -n -o SOURCE,FSTYPE /run/live/medium ;;
3) echo "TWO $(cat /home/nebulux/two.txt)"; echo "CHECK $(node $N check)" ;;
9) echo "CHECK $(node $N check)"; node $N make all ;;
esac
sync; echo "T-END $P"; poweroff -f
IN
truncate -s 24M tools.img; mkfs.ext4 -q -F -d t tools.img

# ---------- the made-up USB drives ----------
truncate -s 8G a.img; dd if=nx.iso of=a.img conv=notrunc bs=4M status=none
files() { # IMAGE TABLE: like Rufus's ISO mode, one FAT32 partition over the whole drive
  truncate -s 8G "$1"; if [ "$2" = gpt ]; then echo 'start=2048,type=EBD0A0A2-B9E5-4433-87C0-68B6B72699C7' | sfdisk -q --label gpt "$1"; else echo 'start=2048,type=c,bootable' | sfdisk -q --label dos "$1"; fi
  L=$(sudo losetup -P --show -f "$1"); sudo mkfs.vfat -F 32 -s 32 -n NEBULUX_OS "${L}p1" >/dev/null; mkdir -p m; sudo mount -o uid=$(id -u) "${L}p1" m; cp -rL iso/. m/; sync; sudo umount m; sudo losetup -d "$L"; }
files b.img dos; files c.img gpt
vm() { # IMAGE PHASE [removable=on]
  timeout 260 qemu-system-x86_64 $ACCEL -m 3072 -smp 2 -display none -no-reboot -kernel vmlinuz -initrd initrd \
    -append "boot=live components username=nebulux persistence persistence-media=removable-usb console=ttyS0 loglevel=3 systemd.show_status=false systemd.mask=nebulux-screen.service nxphase=$2 systemd.run=\"/bin/sh -c 'mount /dev/vda /mnt && bash /mnt/t.sh'\" systemd.run_success_action=none systemd.run_failure_action=none" \
    -device qemu-xhci -drive if=none,id=u,format=raw,file="$1" -device usb-storage,drive=u,${3:-removable=on} -drive if=virtio,format=raw,file=tools.img,readonly=on -nic none -serial file:"$1.$2.log" >/dev/null 2>&1; }
one() { K=$1; vm $K.img 1; vm $K.img 2; vm $K.img 3; }
# a drive that says it isn't removable: refused, and not one byte changes
cp --sparse=always a.img n.img; H0=$(head -c 1500000000 n.img | sha256sum)
one a & one b & one c & wait; vm n.img 9 removable=off
for K in a b c; do echo "=== $K"; for P in 1 2 3; do tr -d '\r' <$K.img.$P.log | sed -n '/T-START/,/T-END/p' | cut -c1-240; done
  check $K.img.1.log 'CHECK .*"state":"can"' "$K: saving can be turned on"; check $K.img.1.log '"step":"done","copied":true' "$K: it was turned on, with what was done before"; check $K.img.1.log 'AFTER .*"state":"restart"' "$K: then it waits for a restart"
  check $K.img.2.log 'CHECK .*"state":"on"' "$K: after a restart the USB saves"; check $K.img.2.log 'HELLO kept nebulux DOC doc' "$K: the files from before are there"; check $K.img.2.log 'REMOVED stays-removed' "$K: what was removed stays removed"; check $K.img.2.log 'SKEL only-this $' "$K: a folder that was replaced stays replaced"; check $K.img.2.log 'CACHE left-out' "$K: caches don't go along"; check $K.img.3.log 'TWO two' "$K: and what's added later is there after another restart"
done
check n.img.9.log 'CHECK .*"why":"drive"' "a drive that isn't a removable USB is refused"; [ "$(head -c 1500000000 n.img | sha256sum)" = "$H0" ] && ok "and nothing on it changed" || bad "the refused drive was changed"
# the drives from outside: tables, file systems, files
for K in a b c; do L=$(sudo losetup -P --show -f $K.img); sudo sfdisk -l "$L" 2>&1 | tail -5; [ $K = c ] && { sudo sfdisk -V "$L" 2>&1 | tail -2; }
  PE=$(lsblk -lno NAME,LABEL "$L" | awk '$2=="persistence"{print $1}'); if sudo e2fsck -fn "/dev/$PE" >e.txt 2>&1 || [ $? -le 1 ]; then ok "$K: the saving partition is whole"; else bad "$K: the saving partition has errors"; tail -5 e.txt; fi
  if [ $K != a ]; then if sudo fsck.vfat -n "${L}p1" >f.txt 2>&1; then ok "$K: the FAT32 partition is whole"; else bad "$K: the FAT32 partition has errors"; fi; cat f.txt | tail -6; sudo mount -o ro "${L}p1" m; [ "$(sudo sha256sum <m/live/filesystem.squashfs)" = "$SUM" ] && ok "$K: and its files are the same" || bad "$K: its files changed"; df -h m | tail -1; sudo umount m; fi; sudo losetup -d "$L"; done
[ "$(head -c "$(stat -c %s nx.iso)" a.img | tail -c +513 | sha256sum)" = "$(tail -c +513 nx.iso | sha256sum)" ] && ok "a: the .iso on the USB is the same, only the partition table changed" || echo "note  a: the .iso area differs (the start-up system may have written to it)"
# they still start by themselves, all the way to the Nebulux OS screen
alone() { # NAME IMAGE [firmware]
  timeout 150 qemu-system-x86_64 $ACCEL -m 3072 -smp 2 -display none ${3:+-drive if=pflash,format=raw,readonly=on,file=$3} -device qemu-xhci -drive if=none,id=u,format=raw,file="$2",snapshot=on -device usb-storage,drive=u,removable=on,bootindex=1 -nic none -serial file:"alone-$1.log" >/dev/null 2>&1 & local Q=$!
  for _ in $(seq 1 70); do sleep 2; grep -aq 'NEBULUX-BOOT page-re' "alone-$1.log" 2>/dev/null && break; done; if grep -aq 'NEBULUX-BOOT page-re' "alone-$1.log"; then ok "$1: it starts by itself ($(grep -a 'NEBULUX-BOOT page-re' "alone-$1.log" | head -1 | tr -d '\r'))"; else bad "$1: it doesn't start by itself any more"; fi; pkill -P $Q 2>/dev/null; kill $Q 2>/dev/null; wait $Q 2>/dev/null; }
FW=/usr/share/OVMF/OVMF_CODE_4M.fd; alone a-bios a.img; alone a-uefi a.img $FW; alone b-uefi b.img $FW; alone c-uefi c.img $FW
cp ./*.log "$OUT/" 2>/dev/null; [ $FAILS = 0 ] && echo "all passed" || { echo "$FAILS FAILED"; exit 1; }
