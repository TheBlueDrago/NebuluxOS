#!/bin/bash
# The display scale on a sharp made-up screen (2560 x 1600), at 100, 150 and 200 percent (5.1): Nebulux OS, the web browser, a real program,
# its title bar and the taskbar room are all the same size next to each other. The checks: scale-real.cjs, and scale-rules.cjs first
set +x; export DISPLAY=:7 OUT="$PWD/out"; node tests/scale-rules.cjs 2>&1 | tee "$OUT/rules.txt"; ! grep -q "^FAIL" "$OUT/rules.txt" || BAD=1
sudo apt-get install -y -qq zenity >/dev/null 2>&1
printf '#!/bin/bash\nexec /usr/bin/google-chrome "$@"\n' | sudo tee /usr/bin/chromium >/dev/null; sudo chmod 755 /usr/bin/chromium; echo '127.0.0.1 nebuluxai.com' | sudo tee -a /etc/hosts >/dev/null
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
  Modeline "2560x1600" 164.25 2560 2688 2952 3344 1600 1603 1609 1638
EndSection
Section "Screen"
  Identifier "S"
  Device "D"
  Monitor "M"
  DefaultDepth 24
  SubSection "Display"
    Depth 24
    Modes "2560x1600"
    Virtual 2560 1600
  EndSubSection
EndSection
X
sudo Xorg :7 -config /tmp/xorg.conf -noreset -ac vt7 >/tmp/xorg.log 2>&1 & sleep 3; tail -3 /tmp/xorg.log; xrandr | head -5
ROOT=. HELPER=system/helper/nebulux-helper.js WM=system/iso/root
if [ -n "$NX_OLD" ]; then # an older USB that got this version as an update (scale-update.sh)
  git fetch -q --depth=1 origin "$NX_OLD"; mkdir -p /tmp/old; git archive "$NX_OLD" system/iso/root/usr/local/bin/nebulux-key system/iso/root/etc/nebulux system/iso/root/usr/share/themes/Nebulux | tar -x -C /tmp/old; WM=/tmp/old/system/iso/root
  V=$(sed -n 's/.*NX.version = "\([0-9.]*\)".*/\1/p' js/whatsnew.js); bash system/iso/make-update.sh "$V" https://example.com/u.tar.gz /tmp/upd >/dev/null; U=/tmp/nebulux-update/$V; mkdir -p $U; tar -xzf /tmp/upd/nebulux-update.tar.gz -C $U; ROOT=$U/www HELPER=$U/helper/nebulux-helper.js; ls $U $U/helper | tr '\n' ' '; echo
fi
sudo cp $WM/usr/local/bin/nebulux-key /usr/local/bin/; sudo chmod 755 /usr/local/bin/nebulux-key; sudo mkdir -p /etc/nebulux /usr/share/themes; sudo cp $WM/etc/nebulux/openbox.xml /etc/nebulux/; sudo cp -r $WM/usr/share/themes/Nebulux /usr/share/themes/
openbox --config-file /etc/nebulux/openbox.xml >/tmp/ob.log 2>&1 & sleep 1
NX_BROWSER_FLAGS="--remote-debugging-port=9444" node $HELPER $ROOT >"$OUT/helper.log" 2>&1 & sleep 2
mkdir -p /tmp/p/Default; echo '{"browser":{"custom_chrome_frame":false}}' > /tmp/p/Default/Preferences
# like nebulux-session: whenever the screen closes it starts again, at the size that was picked
( while true; do V=$(cat ~/.config/nebulux-scale 2>/dev/null); F=""; [ -n "$V" ] && F="--force-device-scale-factor=$V"
  google-chrome --user-data-dir=/tmp/p --class=NebuluxShell --no-first-run --no-default-browser-check --password-store=basic --mute-audio --remote-debugging-port=9333 --kiosk --start-fullscreen --window-position=0,0 --window-size=2560,1600 $F "--app=http://127.0.0.1:7777/?fast" >/tmp/c.log 2>&1; sleep 1; done ) &
for i in $(seq 60); do curl -s http://127.0.0.1:9333/json/version >/dev/null && break; sleep .5; done; sleep 3
(mkdir -p /tmp/nm && cd /tmp/nm && npm i --silent --no-audit --no-fund puppeteer-core@22 >/dev/null 2>&1)
PUPPETEER=/tmp/nm/node_modules/puppeteer-core node tests/scale-real.cjs 2>&1 | tee "$OUT/result.txt"; tail -20 "$OUT/helper.log"; grep -v "^$" /tmp/ob.log | head -5
[ -z "$BAD" ] && ! grep -q "^FAIL" "$OUT/result.txt"
