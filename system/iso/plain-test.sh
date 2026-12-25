#!/bin/bash
# The .iso in a virtual computer that looks like anybody's own one (without the boot test's mark, see BOOTTEST in
# nebulux-helper.js): nothing may be tried out there by itself. A USB stick called FORMATME stays as it is, and no check writes
# its result into the log. It also says how busy the computer is once Nebulux OS is on the screen. Its own clock is 6 hours behind (local
# time, like with Windows), and no time server can be reached: that clock has to stay as it is.
#   bash system/iso/plain-test.sh out/nebulux-os.iso out/screens [seconds] [name]
# NX_OLD=https://…/old.iso measures an older .iso the same way after it (only to compare: nothing about it can fail)
set -uo pipefail
ISO="${1:?the .iso}"; SHOTS="${2:-out/screens}"; N="${3:-90}"; MODE="${4:-plain}"; mkdir -p "$SHOTS"; HERE="$(cd "$(dirname "$0")" && pwd)"
ACCEL="-accel tcg"; [ -w /dev/kvm ] && ACCEL="-accel kvm -cpu host"; L="$SHOTS/$MODE-serial.log"; D="$(mktemp -d)"; FAILS=0
bad() { echo "FAIL ($MODE): $1"; FAILS=$((FAILS + 1)); }
truncate -s 64M "$D/stick.img"; mkfs.vfat -n FORMATME "$D/stick.img" >/dev/null; printf 'keep me\n' > "$D/keep.txt"; mcopy -i "$D/stick.img" "$D/keep.txt" ::keep.txt
BLOCK=(OUTPUT -p udp --dport 123 -j DROP); sudo iptables -I "${BLOCK[@]}"
qemu-system-x86_64 $ACCEL -m 4096 -smp 2 -rtc base="$(date -u -d '-6 hours' +%FT%T)" -qmp unix:"$D/qmp",server,nowait -drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd -cdrom "$ISO" -boot d -vga std -display none \
  -smbios type=1,manufacturer=Acme,product=Desktop,family=Home -device qemu-xhci -device usb-tablet -nic user,model=virtio-net-pci \
  -drive if=none,id=stick,format=raw,file="$D/stick.img" -device usb-storage,drive=stick,removable=on \
  -monitor unix:"$D/mon",server,nowait -serial file:"$L" &
PID=$!; trap 'kill $PID 2>/dev/null' EXIT
cpu() { awk '{print $14 + $15}' "/proc/$PID/stat" 2>/dev/null || echo 0; } # (hundredths of a second, what the virtual computer does counts too)
for _ in $(seq 1 240); do grep -aq "NEBULUX-BOOT page-ready at\|NEBULUX-DIAG ext=" "$L" 2>/dev/null && break; sleep 1; done
if grep -aq "NEBULUX-BOOT page-ready at\|NEBULUX-DIAG ext=" "$L" 2>/dev/null; then echo "ok   ($MODE): Nebulux OS starts on an ordinary computer"; else bad "Nebulux OS didn't start on an ordinary computer"; fi
# signing in starts it all: "Start without setting up", or an account called Ada when that isn't there
key() { local k; for k in "$@"; do echo "sendkey $k" | socat - UNIX-CONNECT:"$D/mon" >/dev/null 2>&1; sleep 0.2; done; }; in_() { grep -aq "NEBULUX-DIAG ext=" "$L"; }
sleep 6; for _ in 1 2 3; do key ret; for _ in 1 2 3 4 5; do in_ && break 2; sleep 1; done; done
in_ || { key shift-a d a ret; sleep 2; key n e b u l a 1 tab n e b u l a 1 ret; for _ in 1 2 3 4 5 6 7 8; do sleep 2; in_ && break; key ret; done; sleep 5; }
if in_; then echo "ok   ($MODE): and someone can sign in"; else bad "nobody could sign in"; fi
A=$(cpu); B=$A; EACH=""; for ((i = 10; i <= N; i += 10)); do sleep 10; C=$(cpu); EACH="$EACH $(( (C - B) / 10 )),$(( (C - B) % 10 ))"; B=$C; done
echo "note ($MODE): processor time in the first $N seconds after signing in: $(( (B - A) / 100 )) s (tenths of a second in every 10 seconds:$(echo "$EACH" | sed 's/,[0-9]*//g'))"
echo "screendump $D/s.ppm" | socat - UNIX-CONNECT:"$D/mon" >/dev/null 2>&1; sleep 1; python3 "$HERE/ppm2png.py" "$D/s.ppm" "$SHOTS/$MODE-1.png" >/dev/null 2>&1
OFF=$(( $(date +%s) - $(python3 "$HERE/rtc.py" "$D/qmp" || echo 0) - 21600 )); if [ "${OFF#-}" -le 4 ]; then echo "ok   ($MODE): the computer's own clock stays as it was"; else bad "the computer's own clock was changed by $((0 - OFF)) seconds (Windows would show that)"; fi
W=$(grep -ac "NEBULUX-HW \|NEBULUX-X \|NEBULUX-DIAG [a-z]*=ok" "$L"); if [ "$W" = 0 ]; then echo "ok   ($MODE): it tries nothing out by itself on an ordinary computer"; else bad "$W checks ran on an ordinary computer ($(grep -a "NEBULUX-HW \|NEBULUX-DIAG [a-z]*=ok" "$L" | head -4 | tr -d '\r' | cut -c1-60 | tr '\n' '|'))"; fi
kill $PID 2>/dev/null; wait $PID 2>/dev/null; trap - EXIT; sudo iptables -D "${BLOCK[@]}"
if [ "$(blkid -o value -s LABEL "$D/stick.img" 2>/dev/null)" = FORMATME ] && [ "$(mtype -i "$D/stick.img" ::keep.txt 2>/dev/null)" = "keep me" ]; then echo "ok   ($MODE): a USB stick called FORMATME stays as it is"; else bad "the USB stick called FORMATME was changed ($(blkid "$D/stick.img" 2>/dev/null | cut -c1-120))"; fi
rm -rf -- "${D:?}"
if [ -n "${NX_OLD:-}" ]; then O="$(mktemp -d)"; curl -sL -o "$O/old.iso" "$NX_OLD" && NX_OLD="" bash "$0" "$O/old.iso" "$SHOTS" "$N" old | sed 's/^FAIL/note/'; rm -rf -- "${O:?}"; fi
exit $((FAILS > 0))
