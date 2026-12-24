#!/bin/bash
# The real .iso in virtual computers, one step of the boot test over and over: over a program, the Nebulux key, words typed in
# Start and Enter (an app of the Store, then a web address), with real key presses. What the desktop and its helper do goes
# into the log (NEBULUX-T), so a step that fails once in a while can be looked at.
#   bash system/iso/start-test.sh out/nebulux-os.iso out/screens [times] [computers]
set -uo pipefail
ISO="${1:?the .iso}"; SHOTS="${2:-out/screens}"; N="${3:-18}"; VMS="${4:-2}"; mkdir -p "$SHOTS"; HERE="$(dirname "$0")"
ACCEL="-accel tcg"; [ -w /dev/kvm ] && ACCEL="-accel kvm -cpu host"
one() { # number of the computer
  local M="$1" Q="/tmp/qmon$1" L="$SHOTS/start$1-serial.log" P="/tmp/nx$1.ppm" bad=0 F i A B K
  rm -f "$Q"; truncate -s 32M "/tmp/nxusb$M.img"; mkfs.vfat -n TESTUSB "/tmp/nxusb$M.img" >/dev/null
  shot() { echo "screendump $P" | socat - "UNIX-CONNECT:$Q" >/dev/null 2>&1; sleep 1; [ -n "${1:-}" ] && python3 "$HERE/ppm2png.py" "$P" "$SHOTS/start$M-$1.png"; return 0; }
  keys() { local k; for k in "$@"; do echo "sendkey $k" | socat - "UNIX-CONNECT:$Q" >/dev/null 2>&1; sleep 0.15; done; }
  word() { local s="$1" i c; for ((i = 0; i < ${#s}; i++)); do c="${s:i:1}"; case "$c" in [A-Z]) keys "shift-${c,,}";; " ") keys spc;; ".") keys dot;; *) keys "$c";; esac; done; }
  lines() { wc -l < "$L"; }
  qemu-system-x86_64 $ACCEL -m 4096 -smp 2 -drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd -cdrom "$ISO" -boot d -vga std -display none \
    -smbios type=1,family=nx-trace -device qemu-xhci -device usb-tablet -nic user,model=virtio-net-pci -drive if=none,id=stick,format=raw,file="/tmp/nxusb$M.img" -device usb-storage,drive=stick,removable=on \
    -monitor "unix:$Q,server,nowait" -serial "file:$L" & local QPID=$!
  sleep 38; for i in $(seq 1 40); do sleep 5; shot; python3 "$HERE/ppm2png.py" --check "$P" && break; done; sleep 7
  word "Ada"; keys ret; sleep 2; word "nebula1"; keys tab; word "nebula1"; keys ret; sleep 2; for i in 1 2 3 4 5 6; do keys ret; sleep 2; done; sleep 60; shot 0-desktop
  keys meta_l; sleep 2; word "google"; sleep 1; keys ret; sleep 25; shot 1-google; keys meta_l; sleep 2; word "youtube"; sleep 1; keys ret; sleep 25; shot 2-youtube
  for ((i = 1; i <= N; i++)); do
    A=$(lines); keys meta_l; sleep 2; word "nebulux arcade"; sleep 1; keys ret; sleep 8; shot; cp "$P" "$P.a"; B=$(lines)
    keys meta_l; sleep 2; word "nebuluxai.com"; sleep 2; keys ret; sleep 12; shot
    if python3 "$HERE/ppm2png.py" --browser "$P"; then echo "ok   computer $M, time $i: the browser is in front"; else
      bad=$((bad + 1)); echo "FAIL computer $M, time $i: the browser isn't in front (log lines $A to $B, then to $(lines))"; python3 "$HERE/ppm2png.py" "$P.a" "$SHOTS/start$M-$i-a.png"; python3 "$HERE/ppm2png.py" "$P" "$SHOTS/start$M-$i-b.png"; fi
    K="$P"; keys meta_l; sleep 2; word "youtube"; sleep 1; keys ret; sleep 7; shot; python3 "$HERE/ppm2png.py" --app "$P" || { echo "note computer $M, time $i: YouTube isn't in front (log line $(lines))"; python3 "$HERE/ppm2png.py" "$P" "$SHOTS/start$M-$i-c.png"; }
  done
  kill $QPID 2>/dev/null; wait $QPID 2>/dev/null; echo "computer $M: $bad of $N failed"; return $((bad > 0))
}
R=0; PIDS=(); for ((v = 1; v <= VMS; v++)); do ( one "$v" ) & PIDS+=($!); done; for p in "${PIDS[@]}"; do wait "$p" || R=1; done; exit $R
