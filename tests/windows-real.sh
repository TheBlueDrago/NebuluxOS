#!/bin/bash
# Every window works the same (4.8.9), checked with the real window manager, browser engine and system helper on two
# made-up screens: snapping, side by side, Alt + Tab, locking, the taskbar room and Extend. The checks: windows-real.cjs
set +x; export DISPLAY=:7 OUT="$PWD/out"; google-chrome --version; openbox --version | head -1
cat > /tmp/xorg.conf <<'X'
Section "Device"
  Identifier "D"
  Driver "dummy"
  VideoRam 256000
EndSection
Section "Monitor"
  Identifier "M"
  HorizSync 5.0-1000.0
  VertRefresh 5.0-200.0
  Modeline "1366x768" 85.25 1366 1431 1567 1776 768 771 781 798
  Modeline "1920x1080" 173.00 1920 2048 2248 2576 1080 1083 1088 1120
EndSection
Section "Screen"
  Identifier "S"
  Device "D"
  Monitor "M"
  DefaultDepth 24
  SubSection "Display"
    Depth 24
    Virtual 5000 3000
  EndSubSection
EndSection
X
sudo Xorg :7 -config /tmp/xorg.conf -noreset -ac vt7 >/tmp/xorg.log 2>&1 & sleep 3; tail -5 /tmp/xorg.log; xrandr | head -40
E() { xrandr "$@" 2>&1 | head -3; }
E --newmode 1366x768 85.25 1366 1431 1567 1776 768 771 781 798; E --newmode 1920x1080 173.00 1920 2048 2248 2576 1080 1083 1088 1120
for o in DUMMY0 DUMMY1; do E --addmode $o 1366x768; E --addmode $o 1920x1080; done
xrandr --output DUMMY0 --mode 1366x768 --pos 0x0 --primary --output DUMMY1 --mode 1920x1080 --pos 1366x0; xrandr --listmonitors; xrandr --current | grep -v "^ "
xrandr --output DUMMY1 --off; xrandr --output DUMMY0 --mode 1366x768 --pos 0x0 --primary
sudo cp system/iso/root/usr/local/bin/nebulux-key /usr/local/bin/; sudo chmod 755 /usr/local/bin/nebulux-key; sudo mkdir -p /etc/nebulux /usr/share/themes; sudo cp system/iso/root/etc/nebulux/openbox.xml /etc/nebulux/; sudo cp -r system/iso/root/usr/share/themes/Nebulux /usr/share/themes/
openbox --config-file /etc/nebulux/openbox.xml >/tmp/ob.log 2>&1 & sleep 1
NX_TRACE=1 node system/helper/nebulux-helper.js . >"$OUT/helper.log" 2>&1 & sleep 2
mkdir -p /tmp/p/Default; echo '{"browser":{"custom_chrome_frame":false}}' > /tmp/p/Default/Preferences
google-chrome --user-data-dir=/tmp/p --class=NebuluxShell --no-first-run --no-default-browser-check --password-store=basic --mute-audio --remote-debugging-port=9333 --kiosk --start-fullscreen --window-position=0,0 --window-size=1366,768 "--app=http://127.0.0.1:7777/?fast" >/tmp/c.log 2>&1 &
for i in $(seq 60); do curl -s http://127.0.0.1:9333/json/version >/dev/null && break; sleep .5; done; sleep 3
(mkdir -p /tmp/nm && cd /tmp/nm && npm i --silent --no-audit --no-fund puppeteer-core@22 >/dev/null 2>&1)
PUPPETEER=/tmp/nm/node_modules/puppeteer-core node tests/windows-real.cjs 2>&1 | tee "$OUT/result.txt"; tail -20 "$OUT/helper.log"; grep -v "^$" /tmp/ob.log | head -5
! grep -q "^FAIL" "$OUT/result.txt"
