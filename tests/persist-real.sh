#!/bin/bash
# On GitHub's machine only: turning on saving on the start-up USB, for real, on made-up USB drives (disk images) in a
# virtual computer. a = the .iso written as an image, b = written as files (MBR), c = written as files (GPT), d = a USB SSD
# (it says it isn't removable), n = a disk inside the computer (it must be refused).
#   what's checked: it's offered; what was done before comes along (files, removed files, replaced folders), and what's
#   done between turning it on and the restart too; it's all there after a restart, and so is what's added later; the
#   file system and files of the USB are whole; it still starts by itself (BIOS and UEFI).
#   tests/persist-real.sh [the .iso]    without one: the newest released one
set -uo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"; OUT="$HERE/out"; mkdir -p "$OUT" /tmp/p; ISO="${1:+$(realpath "$1")}"; cd /tmp/p; FAILS=0
ok() { echo "ok    $1"; }; bad() { echo "FAIL  $1"; FAILS=$((FAILS + 1)); }; check() { if grep -aqE "$2" "$1"; then ok "$3"; else bad "$3"; fi; }
sudo apt-get install -y -qq qemu-system-x86 qemu-utils ovmf dosfstools mtools xorriso e2fsprogs fdisk cpio socat netpbm >/dev/null 2>&1
sudo chmod 666 /dev/kvm 2>/dev/null; ACCEL="-accel tcg"; [ -w /dev/kvm ] && ACCEL="-accel kvm -cpu host"; echo "$ACCEL"
if [ -n "$ISO" ]; then ln -sf "$ISO" nx.iso; else URL="$(curl -s https://api.github.com/repos/TheBlueDrago/NebuluxOS/releases/latest | grep -o 'https://[^"]*\.iso"' | head -1 | tr -d '"')"; echo "$URL"; curl -sL -o nx.iso "$URL"; fi; ls -lL nx.iso
mkdir -p iso; xorriso -osirrox on -indev "$(realpath nx.iso)" -extract / iso >/dev/null 2>&1; chmod -R u+w iso; cp "$(ls iso/live/vmlinuz* | head -1)" vmlinuz; cp "$(ls iso/live/initrd* | head -1)" initrd; ls -l vmlinuz initrd; SUM=$(sha256sum <iso/live/filesystem.squashfs)
# the start-up system with Nebulux OS's own part in it (a released .iso may not have it yet)
mkdir -p add/lib/live/boot; cp "$HERE/system/iso/root/usr/lib/live/boot/9999-nebulux" add/lib/live/boot/; mkdir -p add2/usr/lib/live/boot; cp add/lib/live/boot/* add2/usr/lib/live/boot/
truncate -s %512 initrd; (cd add2 && find usr/lib/live/boot/9999-nebulux | cpio -o -H newc 2>/dev/null) >>initrd

# ---------- what runs inside ----------
mkdir -p t; cp "$HERE/system/iso/root/usr/local/sbin/nebulux-persist" "$HERE/system/iso/root/etc/systemd/system/nebulux-persist-again.service" add/lib/live/boot/9999-nebulux t/
cat >t/t.sh <<'IN'
exec >/dev/ttyS0 2>&1; P=$(sed -n 's/.*nxphase=\([0-9]\).*/\1/p' /proc/cmdline); N=/usr/local/sbin/nebulux-persist; echo "T-START $P"
cp /mnt/9999-nebulux /lib/live/boot/; cp /mnt/nebulux-persist $N; chmod 755 $N
# the whole desktop is up first, like when a person turns saving on
for i in $(seq 1 100); do pgrep -f type=renderer >/dev/null && break; sleep 1; done; echo "DESKTOP $(pgrep -fc type=renderer) after $(cut -d. -f1 /proc/uptime) s"; sleep 8
case $P in
1) findmnt -n -o SOURCE,FSTYPE,OPTIONS /run/live/medium; ls /run/live /run/live/overlay | tr '\n' ' '; echo; echo "CHECK $($N check)"
   cp /mnt/nebulux-persist-again.service /etc/systemd/system/; systemctl daemon-reload
   su nebulux -c 'echo kept >~/hello.txt; mkdir -p ~/Documents ~/.cache "$HOME/odd  name"; echo doc >~/Documents/a.txt; echo gone >~/Documents/b.txt; echo junk >~/.cache/junk; echo odd >"$HOME/odd  name/$(printf "caf\351 \"x\"").txt"; ln -s hello.txt ~/link'; rm -f /usr/share/doc/nebulux-os/NOTICE; rm -rf /etc/skel; mkdir /etc/skel; echo new >/etc/skel/only-this; mv /etc/apt /etc/apt-moved
   # as if the power went while it was being made: it's offered again, and finishes
   $N make 2048 >/dev/null; D=$(cat /run/nebulux-persist.made); systemctl stop nebulux-persist-again.service; e2label $D nebulux-new; rm /run/nebulux-persist.made; echo "HALF $($N check)"
   T0=$(date +%s); $N make all; echo "TOOK $(( $(date +%s) - T0 )) s"; echo "AFTER $($N check)"; lsblk -o NAME,SIZE,FSTYPE,LABEL,MOUNTPOINT
   su nebulux -c 'echo later >~/later.txt; rm ~/Documents/b.txt; echo changed >~/Documents/a.txt; rm -r ~/link; mkdir ~/link; echo in >~/link/in.txt'; $N again; systemctl is-active nebulux-persist-again.service; su nebulux -c 'echo last >~/last.txt'
   echo "T-END 1"; sync; systemctl --no-block poweroff; exit 0 ;;
2) echo "CHECK $($N check)"; H=/home/nebulux; echo "HELLO $(cat $H/hello.txt) $(stat -c %U $H/hello.txt) LATER $(cat $H/later.txt) LAST $(cat $H/last.txt) DOC $(cat $H/Documents/a.txt) $(ls $H/Documents | wc -l) LINK $(cat $H/link/in.txt) ODD $(cat $H/odd\ \ name/*)"; [ -e /usr/share/doc/nebulux-os/NOTICE ] && echo "REMOVED came-back" || echo "REMOVED stays-removed"; echo "SKEL $(ls -A /etc/skel | tr '\n' ' ')"; echo "MOVED $(ls -d /etc/apt 2>/dev/null) $(ls /etc/apt-moved | head -3 | tr '\n' ' ')"
   [ -e $H/.cache/junk ] && echo "CACHE copied" || echo "CACHE left-out"; su nebulux -c 'echo two >~/two.txt'; id nebulux; df -h / | tail -1; ls /run/live/persistence /run/live/persistence/*; findmnt -n -o SOURCE,FSTYPE /run/live/medium; $N make all ;;
3) echo "TWO $(cat /home/nebulux/two.txt)"; echo "CHECK $($N check)" ;;
9) echo "CHECK $($N check)"; $N make all ;;
esac
sync; echo "T-END $P"; poweroff -f
IN
truncate -s 24M tools.img; mkfs.ext4 -q -F -d t tools.img

# ---------- the made-up USB drives ----------
truncate -s 8G a.img; dd if=nx.iso of=a.img conv=notrunc bs=4M status=none
files() { # IMAGE TABLE: like Rufus's ISO mode, one FAT32 partition over the whole drive
  truncate -s 8G "$1"; if [ "$2" = gpt ]; then echo 'start=2048,type=EBD0A0A2-B9E5-4433-87C0-68B6B72699C7' | sfdisk -q --label gpt "$1"; else echo 'start=2048,type=c,bootable' | sfdisk -q --label dos "$1"; fi
  L=$(sudo losetup -P --show -f "$1"); sudo mkfs.vfat -F 32 -s 32 -n NEBULUX_OS "${L}p1" >/dev/null; mkdir -p m; sudo mount -o uid=$(id -u) "${L}p1" m; cp -rL iso/. m/; sync; sudo umount m; sudo losetup -d "$L"; }
files b.img dos; files c.img gpt; cp --sparse=always b.img d.img; cp --sparse=always a.img n.img; H0=$(head -c 1500000000 n.img | sha256sum)
# started like its own menu starts it
CMD="$(grep -rhoE 'boot=live .*' iso/boot/grub/grub.cfg | head -1 | sed 's/ findiso=[^ ]*//; s/ *$//')"; echo "CMD $CMD"
vm() { # IMAGE PHASE [device]
  local dev="-device qemu-xhci -device usb-storage,drive=u,${3:-removable=on}"; [ "${3:-}" = sata ] && dev="-device ahci,id=ah -device ide-hd,bus=ah.0,drive=u"
  timeout 280 qemu-system-x86_64 $ACCEL -m 3072 -smp 2 -display none -no-reboot -kernel vmlinuz -initrd initrd \
    -append "$CMD console=ttyS0 loglevel=4 systemd.mask=serial-getty@ttyS0.service nxphase=$2 systemd.unit=graphical.target systemd.wants=kernel-command-line.service systemd.run=\"/bin/sh -c 'mount /dev/vda /mnt && bash /mnt/t.sh'\" systemd.run_success_action=none systemd.run_failure_action=none" \
    -drive if=none,id=u,format=raw,file="$1" $dev -drive if=virtio,format=raw,file=tools.img,readonly=on -nic none -serial file:"$1.$2.log" >"$1.$2.qemu" 2>&1; echo "qemu $?" >>"$1.$2.qemu"; }
one() { local K=$1; vm $K.img 1 "${2:-}"; vm $K.img 2 "${2:-}"; vm $K.img 3 "${2:-}"; }
one a & one b & wait; one c & one d removable=off & wait; vm n.img 9 sata
for K in a b c d; do echo "=== $K"; for P in 1 2 3; do grep -v '^qemu 0' $K.img.$P.qemu; tr -d '\r\0' <$K.img.$P.log | sed -n '/T-START/,/T-END/p' | cut -c1-260; grep -aq T-START $K.img.$P.log || { echo "phase $P didn't run:"; tr -d '\r\0' <$K.img.$P.log | tail -12 | cut -c1-200; }; done
  check $K.img.1.log 'DESKTOP [1-9]' "$K: the desktop is on"; check $K.img.2.log 'DESKTOP [1-9]' "$K: and again after the restart"; check $K.img.3.log 'DESKTOP [1-9]' "$K: and after the next one"; check $K.img.1.log 'CHECK .*"state":"can"' "$K: saving can be turned on"; check $K.img.1.log '"step":"done","copied":true' "$K: it was turned on, with what was done before"; check $K.img.1.log 'AFTER .*"state":"restart"' "$K: then it waits for a restart"; check $K.img.1.log 'HALF .*"how":"finish"' "$K: if it stopped halfway, it can be finished"; check $K.img.1.qemu '^qemu 0' "$K: the computer turned off by itself"
  check $K.img.2.log 'CHECK .*"state":"on"' "$K: after a restart the USB saves"; check $K.img.2.log 'HELLO kept nebulux' "$K: the files from before are there"; check $K.img.2.log 'LATER later LAST last DOC changed 1 LINK in ODD odd' "$K: so is everything done until the restart"; check $K.img.2.log 'REMOVED stays-removed' "$K: what was removed stays removed"; check $K.img.2.log 'SKEL only-this .?$' "$K: a folder that was replaced stays replaced"; check $K.img.2.log 'MOVED  [a-z]' "$K: a folder that was renamed stays renamed"; check $K.img.2.log 'CACHE left-out' "$K: caches don't go along"; check $K.img.2.log 'Saving is on already' "$K: it can't be turned on twice"; check $K.img.3.log 'TWO two' "$K: and what's added later is there after another restart"
done
echo "=== n"; tr -d '\r\0' <n.img.9.log | sed -n '/T-START/,/T-END/p'; check n.img.9.log 'CHECK .*"why":"drive"' "a disk inside the computer is refused"; [ "$(head -c 1500000000 n.img | sha256sum)" = "$H0" ] && ok "and nothing on it changed" || bad "the refused drive was changed"
# the drives from outside: tables, file systems, files
for K in a b c d; do L=$(sudo losetup -P --show -f $K.img); sudo udevadm settle; sudo sfdisk -l "$L" 2>&1 | tail -5; [ $K = c ] && { sudo sfdisk -V "$L" 2>&1 | tail -2; }
  PE=""; for x in 2 3; do [ "$(sudo blkid -p -s LABEL -o value "${L}p$x" 2>/dev/null)" = persistence ] && PE="${L}p$x"; done
  if [ -n "$PE" ]; then sudo e2fsck -fy "$PE" >e.txt 2>&1; [ $? -le 1 ] && ok "$K: the saving partition is whole" || { bad "$K: the saving partition has errors"; tail -5 e.txt; }; else bad "$K: there's no saving partition"; fi
  if [ $K != a ]; then if sudo fsck.vfat -n "${L}p1" >f.txt 2>&1; then ok "$K: the FAT32 partition is whole"; else bad "$K: the FAT32 partition has errors"; fi; tail -6 f.txt; sudo mount -o ro "${L}p1" m; [ "$(sudo sha256sum <m/live/filesystem.squashfs)" = "$SUM" ] && ok "$K: and its files are the same" || bad "$K: its files changed"; df -h m | tail -1; sudo umount m; fi; sudo losetup -d "$L"; done
[ "$(head -c "$(stat -Lc %s nx.iso)" a.img | tail -c +513 | sha256sum)" = "$(tail -c +513 nx.iso | sha256sum)" ] && ok "a: the .iso on the USB is the same, only the partition table changed" || echo "note  a: the .iso area differs (the start-up system may have written to it)"
# they still start by themselves, all the way to the Nebulux OS screen
alone() { # NAME IMAGE [firmware]   (runs beside another one, so the result is read afterwards)
  timeout 150 qemu-system-x86_64 $ACCEL -m 3072 -smp 2 -display none ${3:+-drive if=pflash,format=raw,readonly=on,file=$3} -device qemu-xhci -drive if=none,id=u,format=raw,file="$2",snapshot=on -device usb-storage,drive=u,removable=on,bootindex=1 -nic none -monitor unix:/tmp/p/mon-$1,server,nowait -serial file:"alone-$1.log" >/dev/null 2>&1 & local Q=$!
  for _ in $(seq 1 70); do sleep 2; grep -aq 'NEBULUX-BOOT page-re' "alone-$1.log" 2>/dev/null && break; done; sleep 6; echo "screendump /tmp/p/alone-$1.ppm" | socat - UNIX-CONNECT:/tmp/p/mon-$1 >/dev/null 2>&1; sleep 1; pkill -P $Q 2>/dev/null; kill $Q 2>/dev/null; wait $Q 2>/dev/null; }
FW=/usr/share/OVMF/OVMF_CODE_4M.fd; alone a-bios a.img & alone a-uefi a.img $FW & wait; alone b-uefi b.img $FW & alone c-uefi c.img $FW & wait
for K in a-bios a-uefi b-uefi c-uefi; do if grep -aq 'NEBULUX-BOOT page-re' "alone-$K.log"; then ok "$K: it starts by itself ($(grep -a 'NEBULUX-BOOT page-re' "alone-$K.log" | head -1 | tr -d '\r'))"; else bad "$K: it doesn't start by itself any more"; fi; pnmtopng "alone-$K.ppm" >"$OUT/alone-$K.png" 2>/dev/null; done
cp ./*.log ./*.qemu "$OUT/" 2>/dev/null; [ $FAILS = 0 ] && echo "all passed" || { echo "$FAILS FAILED"; exit 1; }
