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
ROOT=. HELPER=system/helper/nebulux-helper.js WM=system/iso/root
if [ -n "$NX_OLD" ]; then # an older USB that got this version as an update (windows-update.sh)
  git fetch -q --depth=1 origin "$NX_OLD"; WM=/tmp/old; mkdir -p $WM/usr/local/bin $WM/etc/nebulux; git show "$NX_OLD:system/iso/root/usr/local/bin/nebulux-key" > $WM/usr/local/bin/nebulux-key; git show "$NX_OLD:system/iso/root/etc/nebulux/openbox.xml" > $WM/etc/nebulux/openbox.xml; mkdir -p $WM/usr/local/sbin; git show "$NX_OLD:system/iso/root/usr/local/sbin/nebulux-netfix" > $WM/usr/local/sbin/nebulux-netfix
  V=$(sed -n 's/.*NX.version = "\([0-9.]*\)".*/\1/p' js/whatsnew.js); bash system/iso/make-update.sh "$V" https://example.com/u.tar.gz /tmp/upd >/dev/null; U=/tmp/nebulux-update/$V; mkdir -p $U; tar -xzf /tmp/upd/nebulux-update.tar.gz -C $U; ROOT=$U/www HELPER=$U/helper/nebulux-helper.js; ls $U $U/helper | tr '\n' ' '; echo
fi
sudo cp $WM/usr/local/bin/nebulux-key /usr/local/bin/; sudo chmod 755 /usr/local/bin/nebulux-key; sudo cp $WM/usr/local/sbin/nebulux-netfix /usr/local/sbin/; sudo chmod 755 /usr/local/sbin/nebulux-netfix; sudo mkdir -p /etc/nebulux /usr/share/themes; sudo cp $WM/etc/nebulux/openbox.xml /etc/nebulux/; sudo cp -r system/iso/root/usr/share/themes/Nebulux /usr/share/themes/
openbox --config-file /etc/nebulux/openbox.xml >/tmp/ob.log 2>&1 & sleep 1
PATH="${NX_HELPER_PATH:-$PATH}" NX_TRACE=${NX_TRACE:-1} "$(command -v node)" $HELPER $ROOT >"$OUT/helper.log" 2>&1 & sleep 2
mkdir -p /tmp/p/Default; echo '{"browser":{"custom_chrome_frame":false}}' > /tmp/p/Default/Preferences
env $CHROME_ENV google-chrome --user-data-dir=/tmp/p --class=NebuluxShell --no-first-run --no-default-browser-check --password-store=basic --mute-audio --remote-debugging-port=9333 --kiosk --start-fullscreen --window-position=0,0 --window-size=1366,768 "--app=http://127.0.0.1:7777/?fast" >/tmp/c.log 2>&1 &
for i in $(seq 60); do curl -s http://127.0.0.1:9333/json/version >/dev/null && break; sleep .5; done; sleep 3
(mkdir -p /tmp/nm && cd /tmp/nm && npm i --silent --no-audit --no-fund puppeteer-core@22 >/dev/null 2>&1)
PUPPETEER=/tmp/nm/node_modules/puppeteer-core node ${NX_CJS:-tests/windows-real.cjs} 2>&1 | tee "$OUT/result.txt"; tail -20 "$OUT/helper.log"; grep -v "^$" /tmp/ob.log | head -5
! grep -q "^FAIL" "$OUT/result.txt"
