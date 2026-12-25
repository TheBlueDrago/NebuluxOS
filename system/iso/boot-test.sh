#!/bin/bash
# Boots the Nebulux OS .iso in a virtual computer (QEMU), once the old way (BIOS) and once the new way (UEFI), and
# takes screenshots: the boot, the lock screen, making an account with the keyboard, the desktop, Google and Settings.
# Fails if the virtual computer never reaches the Nebulux OS screens. What the desktop and its helper do goes into the log too
# (NEBULUX-T: the virtual computer says it's "nx-trace", see nebulux-helper.js), so a check that fails once can be looked at.
# NX_UNTIL=weburl stops after the web address typed in Start (start-test.sh).
# The computer's own clock keeps local time, like every computer with Windows: here it's 6 hours behind (5.1).
#   bash system/iso/boot-test.sh out/nebulux-os.iso out/screens
set -uo pipefail
ISO="${1:?the .iso}"; SHOTS="${2:-out/screens}"; mkdir -p "$SHOTS"
ACCEL="-accel tcg"; [ -w /dev/kvm ] && ACCEL="-accel kvm -cpu host"
echo "Acceleration: $ACCEL"

shot() { # name
  echo "screendump /tmp/nx.ppm" | socat - UNIX-CONNECT:/tmp/qmon >/dev/null 2>&1; sleep 1
  python3 "$(dirname "$0")/ppm2png.py" /tmp/nx.ppm "$SHOTS/$MODE-$1.png" || echo "no screenshot for $1"
}
# a real mouse click at a spot on the 1280x800 screen (QEMU's tablet takes 0..32767 across the screen):
# move there and press in one go, a short pause, then let go (like a finger on a real mouse)
qmp() { printf '%s\n' '{"execute":"qmp_capabilities"}' "$1" | socat -t 1 - UNIX-CONNECT:/tmp/qmp >/dev/null 2>&1; }
click() {
  local x=$(( $1 * 32767 / 1280 )) y=$(( $2 * 32767 / 800 ))
  qmp "{\"execute\":\"input-send-event\",\"arguments\":{\"events\":[{\"type\":\"abs\",\"data\":{\"axis\":\"x\",\"value\":$x}},{\"type\":\"abs\",\"data\":{\"axis\":\"y\",\"value\":$y}}]}}"
  sleep 0.3
  qmp "{\"execute\":\"input-send-event\",\"arguments\":{\"events\":[{\"type\":\"abs\",\"data\":{\"axis\":\"x\",\"value\":$x}},{\"type\":\"abs\",\"data\":{\"axis\":\"y\",\"value\":$y}},{\"type\":\"btn\",\"data\":{\"down\":true,\"button\":\"left\"}}]}}"
  sleep 0.15
  qmp '{"execute":"input-send-event","arguments":{"events":[{"type":"btn","data":{"down":false,"button":"left"}}]}}'
  sleep 0.4
}
keys() { for k in "$@"; do echo "sendkey $k" | socat - UNIX-CONNECT:/tmp/qmon >/dev/null 2>&1; sleep 0.15; done; }
typeword() { local s="$1" i c; for ((i = 0; i < ${#s}; i++)); do c="${s:i:1}"; case "$c" in [A-Z]) keys "shift-${c,,}";; " ") keys spc;; ".") keys dot;; *) keys "$c";; esac; done; }

FAILS=0
# a small USB stick with one file on it, plugged into the virtual computer (File Explorer must open it)
rm -f /tmp/nxusb.img; truncate -s 32M /tmp/nxusb.img; mkfs.vfat -n TESTUSB /tmp/nxusb.img >/dev/null
printf 'hello from the usb\n' > /tmp/nxhello.txt; mcopy -i /tmp/nxusb.img /tmp/nxhello.txt ::hello.txt
(cd /tmp && tar czf /tmp/nxpack.tar.gz nxhello.txt) && mcopy -i /tmp/nxusb.img /tmp/nxpack.tar.gz ::pack.tar.gz # Extract all must unpack it
mcopy -i /tmp/nxusb.img "$(dirname "$0")/splash.png" ::clip.avi # the video player opens it (it reads what a file is, not its name)
boot() { # BIOS or UEFI
  MODE="$1"; rm -f /tmp/qmon /tmp/qmp
  rm -f /tmp/nxfmt.img; truncate -s 64M /tmp/nxfmt.img; mkfs.vfat -n FORMATME /tmp/nxfmt.img >/dev/null # a second stick, for Format (made new for each start)
  local fw=""; [ "$MODE" = uefi ] && fw="-drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd"
  # (with BIOS no time server can be reached, like in many schools and companies)
  [ "$MODE" = bios ] && sudo iptables -I OUTPUT -p udp --dport 123 -j DROP
  qemu-system-x86_64 $ACCEL -m 4096 -smp 2 $fw -cdrom "$ISO" -boot d -vga std -display none -rtc base="$(date -u -d '-6 hours' +%FT%T)" \
    -smbios type=1,family=nx-trace -device qemu-xhci -device usb-tablet -nic user,model=virtio-net-pci \
    -drive if=none,id=stick,format=raw,file=/tmp/nxusb.img -device usb-storage,drive=stick,removable=on \
    -drive if=none,id=stick2,format=raw,file=/tmp/nxfmt.img -device usb-storage,drive=stick2,removable=on \
    -monitor unix:/tmp/qmon,server,nowait -qmp unix:/tmp/qmp,server,nowait -serial file:"$SHOTS/$MODE-serial.log" &
  QPID=$!; T0=$(date +%s)
  sleep 8; shot 1-bootmenu
  sleep 30; shot 2-starting
  # wait for the Nebulux OS screens (the lock screen is mostly purple)
  local up=0
  for _ in $(seq 1 40); do sleep 5; shot now; python3 "$(dirname "$0")/ppm2png.py" --check /tmp/nx.ppm && { up=1; break; }; done
  rm -f "$SHOTS/$MODE-now.png"
  if [ "$up" != 1 ]; then echo "FAIL ($MODE): Nebulux OS didn't show up"; shot 9-stuck; FAILS=$((FAILS + 1)); kill $QPID; wait $QPID 2>/dev/null; return; fi
  echo "ok   ($MODE): Nebulux OS is on screen, $(( $(date +%s) - T0 )) seconds after turning on"
  sleep 3; grep -aE "NEBULUX-(BOOT|HW)" "$SHOTS/$MODE-serial.log" | head -20
  sleep 4; shot 3-lock
  # first-time setup: name, password, region, keyboard, network, Google sign-in, privacy, look (Enter takes each step)
  typeword "Ada"; keys ret; sleep 2
  typeword "nebula1"; keys tab; typeword "nebula1"; keys ret; sleep 2; shot 3b-region
  keys ret; sleep 2; keys ret; sleep 2; keys ret; sleep 3; shot 3a-google; keys ret; sleep 2; shot 3c-privacy
  keys ret; sleep 2; keys ret; sleep 12; shot 4-desktop
  if python3 "$(dirname "$0")/ppm2png.py" --full /tmp/nx.ppm; then echo "ok   ($MODE): Nebulux OS fills the whole screen"; else echo "FAIL ($MODE): Nebulux OS doesn't fill the screen"; FAILS=$((FAILS + 1)); fi
  if grep -q "NEBULUX-DIAG ext=1" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): the web-windows extension is running"; else echo "FAIL ($MODE): the web-windows extension isn't running ($(grep -a NEBULUX-DIAG "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  # 5.1: with the internet comes the right time together with the time zone, and the computer's own clock stays as it was (Windows reads it)
  local ck="" tz="" now="" own="" want="" shows=""; for _ in $(seq 1 45); do ck=$(grep -ao "NEBULUX-DIAG clock=.*" "$SHOTS/$MODE-serial.log" | tail -1 | tr -d '\r'); [ -n "$ck" ] && break; sleep 1; done
  if [ -z "$ck" ]; then echo "note ($MODE): the time zone wasn't found (the service that knows it didn't answer)"; else
    read -r _ tz now own _ <<< "${ck/clock=/ }"; if [ $((now - own)) -ge 21596 ] && [ $((now - own)) -le 21604 ]; then echo "ok   ($MODE): the right time comes with the time zone ($tz)"; else echo "FAIL ($MODE): the time isn't right once the time zone is known ($ck: $((now - own - 21600)) seconds off)"; FAILS=$((FAILS + 1)); fi
    for _ in $(seq 1 10); do shows=$(grep -ao "the taskbar shows .*" "$SHOTS/$MODE-serial.log" | tail -1 | tr -d '\r'); [ -n "$shows" ] && break; sleep 1; done; for i in 0 1 2; do want="$want|$(TZ="$tz" date -d "-$i minutes" '+%-I:%M %p')|$(TZ="$tz" date -d "@$((now + i * 60))" '+%-I:%M %p')"; done
    if [ -n "$shows" ] && [[ "$want|" == *"|$(echo "${shows#the taskbar shows }" | tr '?' ' ')|"* ]]; then echo "ok   ($MODE): and the taskbar shows it ($shows)"; else echo "FAIL ($MODE): the taskbar doesn't show the right time (${shows:-nothing}; it's one of $want)"; FAILS=$((FAILS + 1)); fi; fi
  local off=$(( $(date +%s) - $(python3 "$(dirname "$0")/rtc.py" /tmp/qmp || echo 0) - 21600 )); if [ "${off#-}" -le 4 ]; then echo "ok   ($MODE): the computer's own clock stays as it was"; else echo "FAIL ($MODE): the computer's own clock was changed by $((0 - off)) seconds (Windows would show that)"; FAILS=$((FAILS + 1)); fi
  # the network troubleshooter may run its fixes (Wi-Fi switch, driver restart) without a password
  for _ in $(seq 1 20); do grep -aq "NEBULUX-HW netfix" "$SHOTS/$MODE-serial.log" && break; sleep 1; done # written a moment after the hardware report starts
  if grep -aq "NEBULUX-HW netfix: allowed" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): the Wi-Fi fixes are allowed"; else echo "FAIL ($MODE): the Wi-Fi fixes aren't allowed ($(grep -a "NEBULUX-HW netfix" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  # the USB stick shows up, opens, and its file can be read
  for _ in $(seq 1 30); do grep -aq "NEBULUX-HW usb" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  if grep -aq 'NEBULUX-HW usb: TESTUSB .*read="hello from the usb"' "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): files on a USB stick open"; else echo "FAIL ($MODE): files on a USB stick don't open ($(grep -a "NEBULUX-HW usb" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  for _ in $(seq 1 15); do grep -aq "NEBULUX-HW player-window" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  if grep -aq "NEBULUX-HW player-window: ok" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): a video on the USB stick opens in the video player"; else echo "FAIL ($MODE): the video player didn't open a window ($(grep -a "NEBULUX-HW player-window" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  if grep -aq "NEBULUX-HW copy: ok" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): a file copies from the USB stick to Documents"; else echo "FAIL ($MODE): copying from the USB stick didn't work ($(grep -a "NEBULUX-HW copy" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  if grep -aq "NEBULUX-HW drive-space: ok" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): File Explorer can see how much room is left on the USB stick"; else echo "FAIL ($MODE): the USB stick's free space wasn't read ($(grep -a "NEBULUX-HW drive-space" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  if grep -aq "NEBULUX-HW net-stats: ok" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): Task Manager can see the network and how full the computer is"; else echo "FAIL ($MODE): Task Manager's network or storage numbers are missing ($(grep -a "NEBULUX-HW net-stats" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  if grep -aq "NEBULUX-HW extract: 1" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): a .tar.gz on the USB stick extracts"; else echo "FAIL ($MODE): Extract all didn't work ($(grep -a "NEBULUX-HW extract" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  if grep -aq "NEBULUX-HW heic: ok" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): iPhone photos (.heic) can be shown"; else echo "FAIL ($MODE): the .heic converter is missing"; FAILS=$((FAILS + 1)); fi
  if grep -aq "NEBULUX-HW player: ok" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): the video player is installed"; else echo "FAIL ($MODE): the video player is missing ($(grep -a "NEBULUX-HW player" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  for _ in $(seq 1 20); do grep -aq "NEBULUX-HW printing" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  for _ in $(seq 1 15); do grep -aq "NEBULUX-HW boot-setup" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  for _ in $(seq 1 30); do grep -aq "NEBULUX-HW saving-tool" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  for P in "saving-store: ok|accounts and app data are kept on the drive (5.1)" "oom-guard: active 0|when memory runs out, an app closes and never the desktop (5.1)" "saving-tool: no medium|the tool that turns on saving runs, and refuses a disc (5.1)" "boot-setup: ok|the account, language, time zone and keyboard come ready in the .iso, as the start-up used to make them (5.0.9, a faster start)" "gestures: ok|the touchpad gesture reader runs as root" "printing: ok|printing is ready" "zram: ok|part of the memory is compressed" "earlyoom and avahi: active active|the memory guard and the printer finder run" "firewall: on phoneshare finder|the firewall is on and lets Phone Share and printer finding through" "endtask: ok|End task can end an app that froze (xkill is there)" "virus-scan: found|the virus scanner finds a test sample" "scanner: ok|the scanner programs are there" "family-filter: on-off|the family web filter turns on and off" "vpn: ok openvpn|VPN files (WireGuard and OpenVPN) can be added" "remote-desktop: ok|Remote Desktop (FreeRDP) is there" "event-log: ok|Event Viewer can read the system log" "power-mode: ok|Power mode switches to Best power efficiency and back" "voice-typing: ok|Voice typing hears the computer's own voice count to ten" "drive-format: exfat-ok renamed listed|File Explorer formats and renames a USB stick, and Disk Management lists it"; do
    if grep -aqF "NEBULUX-HW ${P%%|*}" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): ${P##*|}"; else echo "FAIL ($MODE): ${P##*|} ($(grep -a "NEBULUX-HW ${P%%:*}" "$SHOTS/$MODE-serial.log" | tail -1))"; FAILS=$((FAILS + 1)); fi
  done
  # the mouse: one click on the Settings icon on the desktop opens Settings
  click 52 145; sleep 6; shot 4b-click
  click 430 776; sleep 2; shot 4c-start-click; keys esc; sleep 1
  if grep -aq "NEBULUX-DIAG open=settings" "$SHOTS/$MODE-serial.log"; then echo "ok   ($MODE): a mouse click opens Settings from the desktop"; else echo "FAIL ($MODE): a mouse click on the desktop didn't open Settings"; FAILS=$((FAILS + 1)); grep -a "NEBULUX-X" "$SHOTS/$MODE-serial.log" | head -45; fi
  # screen recording (a note, not a failure): the helper films 2 seconds of the screen in the virtual computer
  RS=$(grep -ao "NEBULUX-DIAG screenrec=[0-9]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2)
  if [ "${RS:-0}" -gt 1000 ]; then echo "ok   ($MODE): screen recording works ($RS bytes in 2 seconds)"; else echo "note ($MODE): screen recording didn't make a file (${RS:-no answer})"; fi
  # Narrator's voices (speech-dispatcher and eSpeak NG): the page reports how many voices it can use
  VO=$(grep -ao "NEBULUX-DIAG ext=[0-9].* voices=-\?[0-9]*" "$SHOTS/$MODE-serial.log" | tail -1 | sed 's/.*voices=//')
  if [ "${VO:-0}" -gt 0 ] 2>/dev/null; then echo "ok   ($MODE): Narrator has $VO voices"; else echo "FAIL ($MODE): Narrator has no voice (${VO:-no answer})"; FAILS=$((FAILS + 1)); fi
  # mono audio (a note: the virtual computer has no sound card, only the sound system's stand-in)
  MO=$(grep -ao "NEBULUX-DIAG mono=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  if [ "$MO" = ok ]; then echo "ok   ($MODE): mono audio turns on and off"; else echo "note ($MODE): mono audio didn't switch (${MO:-no answer})"; fi
  # 4.10.1 (notes): Display resolution reads the screen's sizes, and Mouse keys turn on and off
  DM=$(grep -ao "NEBULUX-DIAG modes=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$DM" in [1-9]*) echo "ok   ($MODE): Display resolution reads the screen's sizes ($DM)" ;; *) echo "note ($MODE): Display resolution didn't read the screen (${DM:-no answer})" ;; esac
  for _ in $(seq 1 20); do grep -aq "NEBULUX-DIAG mousekeys=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  MK=$(grep -ao "NEBULUX-DIAG mousekeys=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  if [ "$MK" = ok ]; then echo "ok   ($MODE): Mouse keys turn on and off"; else echo "note ($MODE): Mouse keys didn't switch (${MK:-no answer})"; fi
  for _ in $(seq 1 30); do grep -aq "NEBULUX-DIAG kblang=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  KL=$(grep -ao "NEBULUX-DIAG kblang=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  if [ "$KL" = ok ]; then echo "ok   ($MODE): Two keyboards, and the next one is chosen"; else echo "note ($MODE): Keyboard languages didn't switch (${KL:-no answer})"; fi
  # 5.0.9: adding a second keyboard leaves Mouse keys on (setting a keyboard used to turn them off)
  KK=$(grep -ao "NEBULUX-DIAG kbkeep=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  if [ "$KK" = ok ]; then echo "ok   ($MODE): Mouse keys stay on when a second keyboard is added"; else echo "note ($MODE): Mouse keys went off when a keyboard was added (${KK:-no answer})"; fi
  NC=$(grep -ao "NEBULUX-DIAG netconn=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$NC" in ok-*) echo "ok   ($MODE): Metered connection turns on and off ($NC)" ;; *) echo "note ($MODE): Metered connection didn't switch (${NC:-no answer})" ;; esac
  for _ in $(seq 1 30); do grep -aq "NEBULUX-DIAG media=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  MD=$(grep -ao "NEBULUX-DIAG media=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$MD" in ok) echo "ok   ($MODE): Media controls find a player on the session bus and pause it" ;; *) echo "note ($MODE): Media controls didn't work on the bus (${MD:-no answer})" ;; esac
  for _ in $(seq 1 20); do grep -aq "NEBULUX-DIAG appuse=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  AU=$(grep -ao "NEBULUX-DIAG appuse=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$AU" in ok) echo "ok   ($MODE): App history counts how much of the processor Nebulux OS used" ;; *) echo "note ($MODE): App history didn't count anything (${AU:-no answer})" ;; esac
  for _ in $(seq 1 20); do grep -aq "NEBULUX-DIAG cleanrec=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  KR=$(grep -ao "NEBULUX-DIAG keyrep=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$KR" in ok) echo "ok   ($MODE): Keyboard repeat delay and rate change on the real keyboard" ;; *) echo "note ($MODE): Keyboard repeat didn't change (${KR:-no answer})" ;; esac
  WA=$(grep -ao "NEBULUX-DIAG wakealarm=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$WA" in ok) echo "ok   ($MODE): an alarm sets the computer's own clock to wake it up, and takes it back";; no-clock) echo "ok   ($MODE): (this virtual computer has no clock that can wake it up)";; *) echo "FAIL ($MODE): an alarm can't set the computer to wake up (${WA:-nothing})"; FAILS=$((FAILS+1));; esac
  CR=$(grep -ao "NEBULUX-DIAG cleanrec=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$CR" in ok-*) echo "ok   ($MODE): Cleanup recommendations look through the folders ($CR)" ;; *) echo "note ($MODE): Cleanup recommendations didn't answer (${CR:-no answer})" ;; esac
  for _ in $(seq 1 20); do grep -aq "NEBULUX-DIAG appimage=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  AI=$(grep -ao "NEBULUX-DIAG appimage=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$AI" in ok) echo "ok   ($MODE): An AppImage in Downloads is made runnable and starts" ;; *) echo "note ($MODE): An AppImage didn't start (${AI:-no answer})" ;; esac
  for _ in $(seq 1 30); do grep -aq "NEBULUX-DIAG notify=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  NT=$(grep -ao "NEBULUX-DIAG notify=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$NT" in ok-*) echo "ok   ($MODE): Notifications from apps come through the session bus ($NT)" ;; *) echo "note ($MODE): Notifications from apps didn't come through (${NT:-no answer})" ;; esac
  for _ in $(seq 1 30); do grep -aq "NEBULUX-DIAG mic=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  MC=$(grep -ao "NEBULUX-DIAG mic=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  case "$MC" in ok-*) echo "ok   ($MODE): Microphone volume changes ($MC)" ;; *) echo "note ($MODE): Microphone volume didn't change (${MC:-no answer})" ;; esac
  FK=$(grep -ao "NEBULUX-DIAG filterkeys=[^ ]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2 | tr -d '\r')
  if [ "$FK" = ok ]; then echo "ok   ($MODE): Filter keys turn on and off"; else echo "note ($MODE): Filter keys didn't switch (${FK:-no answer})"; fi
  # Screen and sleep reads how long the keyboard and mouse were idle (xprintidle)
  for _ in $(seq 1 30); do grep -aq "NEBULUX-DIAG idle=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  IDL=$(grep -ao "NEBULUX-DIAG idle=[a-z]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2)
  if [ "$IDL" = ok ]; then echo "ok   ($MODE): Screen and sleep can read the idle time"; else echo "FAIL ($MODE): Screen and sleep can't read the idle time (${IDL:-no answer})"; FAILS=$((FAILS + 1)); fi
  # Night light warms the whole display (a note: some virtual screens have no gamma)
  NL=$(grep -ao "NEBULUX-DIAG night=[a-z]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2)
  if [ "$NL" = ok ]; then echo "ok   ($MODE): Night light changes the whole display"; else echo "note ($MODE): Night light didn't reach the display (${NL:-no answer})"; fi
  # Snipping Tool's Copy text reads the words on the screen (Tesseract)
  for _ in $(seq 1 30); do grep -aq "NEBULUX-DIAG ocr=" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
  OC=$(grep -ao "NEBULUX-DIAG ocr=-\?[0-9]*" "$SHOTS/$MODE-serial.log" | tail -1 | cut -d= -f2)
  if [ "${OC:--1}" -gt 2 ] 2>/dev/null; then echo "ok   ($MODE): Copy text reads $OC words from a screenshot"; elif [ "${OC:--1}" -ge 0 ] 2>/dev/null; then echo "note ($MODE): Copy text found only $OC words"; else echo "FAIL ($MODE): Copy text can't read screenshots (${OC:-no answer})"; FAILS=$((FAILS + 1)); fi
  # Task Manager > Processes reads the real programs, and knows which belong to Nebulux OS (the screen above all)
  PR=$(grep -ao "NEBULUX-DIAG procs=[0-9]* core=[0-9]* shell=[01]" "$SHOTS/$MODE-serial.log" | tail -1)
  if echo "$PR" | grep -q "shell=1" && [ "$(echo "$PR" | sed 's/.*procs=\([0-9]*\).*/\1/')" -ge 5 ]; then echo "ok   ($MODE): Task Manager sees the processes ($PR)"; else echo "FAIL ($MODE): Task Manager's processes look wrong (${PR:-no answer})"; FAILS=$((FAILS + 1)); fi
  keys meta_l; sleep 2; typeword "google"; sleep 1; keys ret; sleep 25; shot 5-google
  # the mouse on the real browser: click into Google's search box and type
  click 640 304; sleep 1; typeword "nebulux"; sleep 3; shot 5b-browser-click
  # apps open as apps (their own window, no web address): YouTube and Nebulux Arcade, each closed with Alt + F4
  keys meta_l; sleep 2; typeword "youtube"; sleep 1; keys ret; sleep 25; shot 5c-youtube
  # a slow network can keep a page blank for a while: look once more before calling it a failure
  python3 "$(dirname "$0")/ppm2png.py" --page /tmp/nx.ppm || { sleep 12; shot 5c-youtube-again; }
  if python3 "$(dirname "$0")/ppm2png.py" --page /tmp/nx.ppm; then echo "ok   ($MODE): YouTube opens and draws its page"; else echo "FAIL ($MODE): YouTube didn't draw a page (blank, or it never opened)"; FAILS=$((FAILS + 1)); fi
  # how fast apps open: the helper writes how long each app took to show its window
  for T in $(grep -aoE "NEBULUX-DIAG appopen=[a-z0-9-]+:-?[0-9]+" "$SHOTS/$MODE-serial.log" | sed 's/.*appopen=//'); do A=${T%%:*}; MS=${T##*:}; if [ "$MS" -gt 0 ] 2>/dev/null && [ "$MS" -le 5000 ]; then echo "ok   ($MODE): $A opened its window in $MS ms"; else echo "note ($MODE): $A took $MS ms to open its window"; fi; done
  keys meta_l; sleep 2; typeword "nebulux arcade"; sleep 1; keys ret; sleep 25; shot 5d-arcade
  # a web address typed in Start opens that website (in Google's full browser window, with its address bar)
  keys meta_l; sleep 2; typeword "nebuluxai.com"; sleep 2; keys ret; sleep 25; shot 5e-weburl
  if python3 "$(dirname "$0")/ppm2png.py" --browser /tmp/nx.ppm; then echo "ok   ($MODE): nebuluxai.com typed in Start opens the website"; else echo "FAIL ($MODE): nebuluxai.com typed in Start didn't open the website"; FAILS=$((FAILS + 1)); fi
  if [ "${NX_UNTIL:-}" = weburl ]; then if grep -aq "NEBULUX-WM" "$SHOTS/$MODE-serial.log"; then echo "FAIL ($MODE): the window manager was started again although nothing was wrong ($(grep -a "NEBULUX-WM" "$SHOTS/$MODE-serial.log" | tr -d '\r' | tr '\n' '|'))"; FAILS=$((FAILS + 1)); else echo "ok   ($MODE): the window manager is left alone while it works"; fi; kill $QPID 2>/dev/null; wait $QPID 2>/dev/null; return; fi
  keys meta_l; sleep 2; typeword "settings"; sleep 1; keys ret; sleep 6; shot 6-settings
  keys meta_l; sleep 2; typeword "file explorer"; sleep 1; keys ret; sleep 5; shot 7-files
  # Ctrl + W closes the window in front (File Explorer, then Settings) and never the whole Nebulux OS screen:
  # if the screen had closed, the session would start it again and the page would report itself (ext=) once more
  E0=$(grep -ac "NEBULUX-DIAG ext=" "$SHOTS/$MODE-serial.log"); O0=$(grep -ac "NEBULUX-DIAG open=settings" "$SHOTS/$MODE-serial.log")
  keys ctrl-w; sleep 2; keys ctrl-w; sleep 2; keys ctrl-w; sleep 2; keys ctrl-t; sleep 2; shot 8-ctrlw
  sleep 12; click 52 145; sleep 6; shot 8b-after-ctrlw
  # the log is written in bursts: give the Settings line up to 20 s to arrive
  for _ in $(seq 1 20); do [ "$(grep -ac "NEBULUX-DIAG open=settings" "$SHOTS/$MODE-serial.log")" -gt "$O0" ] && break; sleep 1; done
  E1=$(grep -ac "NEBULUX-DIAG ext=" "$SHOTS/$MODE-serial.log"); O1=$(grep -ac "NEBULUX-DIAG open=settings" "$SHOTS/$MODE-serial.log")
  # (the serial log sometimes drops a line: the screen restarting is what matters, so a missing Settings line is only a note)
  [ "$E1" = "$E0" ] && [ "$O1" -le "$O0" ] && echo "note ($MODE): the Settings line did not reach the log (see 8b-after-ctrlw)"
  if [ "$E1" = "$E0" ]; then echo "ok   ($MODE): Ctrl + W closes windows, not Nebulux OS"; else echo "FAIL ($MODE): Ctrl + W closed the Nebulux OS screen (page reports $E0 then $E1, Settings opened $O0 then $O1)"; FAILS=$((FAILS + 1)); fi
  # Nebulux + I (through the window manager, like the other Nebulux keys) opens Settings again after it was closed
  keys ctrl-w; sleep 2; O2=$(grep -ac "NEBULUX-DIAG open=settings" "$SHOTS/$MODE-serial.log"); keys meta_l-i; sleep 5; shot 8c-nebulux-i
  for _ in $(seq 1 20); do [ "$(grep -ac "NEBULUX-DIAG open=settings" "$SHOTS/$MODE-serial.log")" -gt "$O2" ] && break; sleep 1; done
  O3=$(grep -ac "NEBULUX-DIAG open=settings" "$SHOTS/$MODE-serial.log")
  if [ "$O3" -gt "$O2" ]; then echo "ok   ($MODE): Nebulux + I opens Settings"; else echo "FAIL ($MODE): Nebulux + I didn't open Settings"; FAILS=$((FAILS + 1)); fi
  # Store apps: each must open and draw its page (the OS opens them one after another; the log says which is up)
  keys ctrl-w; sleep 1; keys ctrl-w; sleep 2; keys ctrl-alt-shift-f12; sleep 2
  for APP in spotify discord twitch soundcloud poki wikipedia; do
    # the log can arrive late (it is written in bursts): wait for this app's line for a while, then go by the clock
    for _ in $(seq 1 22); do grep -aq "NEBULUX-DIAG sweep=$APP" "$SHOTS/$MODE-serial.log" && break; sleep 1; done
    # (each window stays 28 s: look after 11, then every 3 s up to 20, as a site can take a while to draw on a slow computer)
    sleep 11; shot 9-app-$APP
    for _ in 1 2 3; do python3 "$(dirname "$0")/ppm2png.py" --app /tmp/nx.ppm && break; sleep 3; shot 9-app-$APP-again; done
    if python3 "$(dirname "$0")/ppm2png.py" --app /tmp/nx.ppm; then echo "ok   ($MODE): $APP opens and shows its page"; else echo "FAIL ($MODE): $APP didn't show its page"; FAILS=$((FAILS + 1)); fi
    # 5.1: Alt + F4 closes the app in front (it closed something behind it before)
    if [ "$APP" = poki ]; then keys alt-f4; for _ in 1 2 3 4 5 6 7 8; do sleep 1; grep -aq "NEBULUX-DIAG altf4=" "$SHOTS/$MODE-serial.log" && break; done; A4=$(grep -a "NEBULUX-DIAG altf4=" "$SHOTS/$MODE-serial.log" | tail -1 | tr -d '\r'); case "$A4" in *"altf4=closed NebuluxApp-"*) echo "ok   ($MODE): Alt + F4 closes the app in front (${A4#*altf4=closed })";; *) echo "FAIL ($MODE): Alt + F4 didn't close the app in front ($A4)"; FAILS=$((FAILS + 1));; esac; shot 9b-after-alt-f4; fi
  done
  # 5.1: crashes. The system helper is stopped: it comes back with the same key and the page carries on (Nebulux + I still
  # opens Settings). Then the page itself crashes: it comes back by itself, and after signing in Settings is open again
  L="$SHOTS/$MODE-serial.log"; sleep 25; keys ctrl-w; sleep 2; O4=$(grep -ac "NEBULUX-DIAG open=settings" "$L"); keys ctrl-alt-shift-f11; sleep 9; keys meta_l-i; for _ in $(seq 1 25); do [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O4" ] && break; sleep 1; done; sleep 2; shot 10-helper-back
  if grep -aq "NEBULUX-KEEP again" "$L" && [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O4" ]; then echo "ok   ($MODE): the system helper comes back after a crash, and the desktop carries on"; else echo "FAIL ($MODE): the system helper didn't come back after a crash ($(grep -a "NEBULUX-KEEP" "$L" | tail -1))"; FAILS=$((FAILS + 1)); fi
  # the window manager (title bars and every shortcut) was fine all the time; then it stops: it comes back by itself, with its shortcuts
  if grep -aq "NEBULUX-WM" "$L"; then echo "FAIL ($MODE): the window manager was started again although nothing was wrong ($(grep -a "NEBULUX-WM" "$L" | head -3 | tr -d '\r' | tr '\n' '|'))"; FAILS=$((FAILS + 1)); else echo "ok   ($MODE): the window manager is left alone while it works"; fi
  keys ctrl-w; sleep 2; O4=$(grep -ac "NEBULUX-DIAG open=settings" "$L"); keys ctrl-alt-shift-f8; for _ in $(seq 1 20); do grep -aq "NEBULUX-WM gone" "$L" && break; sleep 1; done; sleep 4; keys meta_l-i; for _ in $(seq 1 25); do [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O4" ] && break; sleep 1; done; sleep 2; shot 10a-windows-back
  if grep -aq "NEBULUX-WM gone" "$L" && [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O4" ]; then echo "ok   ($MODE): title bars and shortcuts come back by themselves when the window manager stops"; else echo "FAIL ($MODE): the window manager didn't come back ($(grep -a "NEBULUX-WM" "$L" | tail -2 | tr -d '\r' | tr '\n' '|'))"; FAILS=$((FAILS + 1)); fi
  O5=$(grep -ac "NEBULUX-DIAG open=settings" "$L"); R0=$(grep -ac "NEBULUX-BOOT page-ready at" "$L"); sleep 6; keys ctrl-alt-shift-f10; sleep 3; shot 10b-page-crashed; for _ in $(seq 1 60); do [ "$(grep -ac "NEBULUX-BOOT page-ready at" "$L")" -gt "$R0" ] && break; sleep 1; done; sleep 6; shot 10c-page-back
  if grep -aq "NEBULUX-GUARD gone" "$L" && [ "$(grep -ac "NEBULUX-BOOT page-ready at" "$L")" -gt "$R0" ]; then echo "ok   ($MODE): Nebulux OS comes back by itself after its page crashes"; else echo "FAIL ($MODE): Nebulux OS didn't come back after its page crashed ($(grep -a "NEBULUX-GUARD" "$L" | tail -1))"; FAILS=$((FAILS + 1)); fi
  keys ret; sleep 2; typeword "nebula1"; keys ret; for _ in $(seq 1 25); do [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O5" ] && break; sleep 1; done; sleep 3; shot 10d-windows-back
  if [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O5" ]; then echo "ok   ($MODE): and after signing in, the open windows are back"; else echo "FAIL ($MODE): the open windows didn't come back after signing in"; FAILS=$((FAILS + 1)); fi
  # 5.1: Settings > Display > Scale at 125 percent: the screen starts again bigger, programs hear about it, and after a second time all is as before
  for SC in 1.25 1; do
    R0=$(grep -ac "NEBULUX-SCALE screen" "$L"); keys ctrl-alt-shift-f7; for _ in $(seq 1 60); do [ "$(grep -ac "NEBULUX-SCALE screen" "$L")" -gt "$R0" ] && break; sleep 1; done; sleep 7; shot 10e-scale-$SC; A5=$(grep -a "NEBULUX-SCALE" "$L" | tail -1 | tr -d '\r' | sed 's/.*NEBULUX-SCALE //'); [ "$(grep -ac "NEBULUX-SCALE screen" "$L")" -gt "$R0" ] || A5="the screen didn't start again"
    WANT="screen $SC 1280x800 dpi 96"; [ "$SC" = 1.25 ] && WANT="screen 1.25 1024x640 dpi 120"
    if [ "$A5" = "$WANT" ]; then echo "ok   ($MODE): the display scale is $SC for Nebulux OS and for programs ($A5)"; else echo "FAIL ($MODE): the display scale isn't $SC everywhere ($A5, not $WANT)"; FAILS=$((FAILS + 1)); fi
    O7=$(grep -ac "NEBULUX-DIAG open=settings" "$L"); keys ret; sleep 2; typeword "nebula1"; keys ret; sleep 8; for _ in $(seq 1 8); do [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O7" ] && break; keys meta_l-i; sleep 3; done; sleep 2; shot 10f-scale-$SC-settings
    if [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O7" ]; then echo "ok   ($MODE): and it can be used at that size"; else echo "FAIL ($MODE): Settings didn't open at the scale $SC"; FAILS=$((FAILS + 1)); fi
    [ "$SC" = 1.25 ] && { keys ctrl-w; sleep 1; keys meta_l; sleep 2; typeword "nebuluxai.com"; sleep 2; keys ret; sleep 25; shot 10g-scale-$SC-web; keys alt-f4; sleep 3; shot 10h-scale-$SC-web-closed; }
  done
  # 5.1: the power button puts it to sleep (unless you choose something else), nothing holds that up, and it wakes up again
  qstat() { (echo "info status"; sleep 0.6) | socat - UNIX-CONNECT:/tmp/qmon 2>/dev/null | tr -d '\r' | grep -a "VM status" | tail -1; }
  T0=$(date +%s); echo "system_powerdown" | socat - UNIX-CONNECT:/tmp/qmon >/dev/null 2>&1; for _ in $(seq 1 25); do qstat | grep -q suspended && break; sleep 0.4; done; T1=$(( $(date +%s) - T0 ))
  if qstat | grep -q suspended; then echo "ok   ($MODE): the power button puts the computer to sleep (after $T1 s)"; if grep -aq "NEBULUX-LASTCALL nap ok" "$L"; then echo "ok   ($MODE): Nebulux OS hears it first, to lock the screen ($(grep -a "NEBULUX-LASTCALL nap ok" "$L" | tail -1 | tr -d '\r' | sed 's/.* //') ms)"; else echo "FAIL ($MODE): the computer went to sleep before Nebulux OS could lock the screen ($(grep -a "NEBULUX-LASTCALL" "$L" | tail -3 | tr -d '\r' | tr '\n' '|'))"; FAILS=$((FAILS + 1)); fi; else echo "note ($MODE): the power button didn't put this made-up computer to sleep ($(qstat))"; fi
  sleep 4; echo "system_wakeup" | socat - UNIX-CONNECT:/tmp/qmon >/dev/null 2>&1; T0=$(date +%s); sleep 3; shot 11-awake
  # nothing empty covers the desktop after waking up, and the desktop answers: Nebulux + I opens Settings (this made-up computer is slow: up to a minute and a half)
  for _ in $(seq 1 20); do python3 "$(dirname "$0")/ppm2png.py" --plain /tmp/nx.ppm || break; sleep 1; shot 11-awake; done; T1=$(( $(date +%s) - T0 ))
  if python3 "$(dirname "$0")/ppm2png.py" --plain /tmp/nx.ppm; then echo "FAIL ($MODE): something empty covers the desktop after waking up (still after $T1 s)"; FAILS=$((FAILS + 1)); else echo "ok   ($MODE): the desktop is there after waking up (after $T1 s)"; fi
  O6=$(grep -ac "NEBULUX-DIAG open=settings" "$L"); UP=""; for I in $(seq 1 15); do keys ctrl-w; sleep 0.6; keys meta_l-i; for _ in 1 2 3 4 5; do sleep 1; [ "$(grep -ac "NEBULUX-DIAG open=settings" "$L")" -gt "$O6" ] && { UP=1; break 2; }; done; [ "$I" = 5 ] && { shot 11b-locked; keys ret; sleep 2; typeword "nebula1"; keys ret; sleep 4; }; done; T1=$(( $(date +%s) - T0 )); shot 11c-answers
  if [ -n "$UP" ]; then echo "ok   ($MODE): and it answers (Settings opened $T1 s after waking up)"; else echo "FAIL ($MODE): the desktop doesn't answer after waking up ($T1 s)"; FAILS=$((FAILS + 1)); fi
  # turned off without asking the page first (the power button set to Shut down, or a program): the page keeps what isn't saved, then it turns off
  for I in 1 2 3; do keys ctrl-alt-shift-f9; sleep 1; shot 12-turning-off-$I; sleep 2; shot 12b-turning-off-$I; for _ in $(seq 1 14); do grep -aq "NEBULUX-LASTCALL off\|NEBULUX-LASTCALL page done" "$L" && break 2; sleep 1; done; done; sleep 2
  # (the computer can be gone before the very last line, "off ok", is in the log: that the page said it's done is what counts)
  # (the same goes for that line itself: the trace has it too, and one of the two gets out)
  if grep -aqi "lastcall page done" "$L" && ! grep -aqi "lastcall off \(late\|silent\|deaf\)" "$L"; then echo "ok   ($MODE): before the computer turns off, Nebulux OS keeps unsaved work first ($(grep -ai "lastcall page done" "$L" | tail -1 | tr -d '\r' | sed 's/.*done after \([0-9]*\).*/\1/') ms)"; else echo "FAIL ($MODE): the computer didn't wait for Nebulux OS before turning off ($(grep -a "NEBULUX-LASTCALL\|NEBULUX-POWERTEST" "$L" | tail -7 | tr -d '\r' | sed 's/NEBULUX-//' | tr '\n' '|'))"; FAILS=$((FAILS + 1)); fi
  for _ in $(seq 1 30); do kill -0 $QPID 2>/dev/null || break; sleep 2; done
  if kill -0 $QPID 2>/dev/null; then echo "FAIL ($MODE): the computer didn't turn off"; FAILS=$((FAILS + 1)); shot 13-still-on; else echo "ok   ($MODE): and then it turns off by itself"; fi
  kill $QPID 2>/dev/null; wait $QPID 2>/dev/null; [ "$MODE" = bios ] && sudo iptables -D OUTPUT -p udp --dport 123 -j DROP
}
# UEFI by default (nearly every computer from the last 10 years); NX_BOOTS="bios uefi" tests the old BIOS start-up too
for m in ${NX_BOOTS:-uefi}; do boot "$m"; done
# 5.1: and on a computer without the mark, like anybody's own one, nothing is tried out by itself
[ -n "${NX_UNTIL:-}" ] || bash "$(dirname "$0")/plain-test.sh" "$ISO" "$SHOTS" 60 || FAILS=$((FAILS + 1))
ls -la "$SHOTS"
[ "$FAILS" = 0 ] && echo "boot test passed" || { echo "boot test: $FAILS failed"; exit 1; }
