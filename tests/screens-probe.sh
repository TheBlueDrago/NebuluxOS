#!/bin/bash
# What do the window manager and the browser engine do when Nebulux OS isn't marked full screen? (two dummy screens)
set -x; export DISPLAY=:7 OUT="$PWD/out"; google-chrome --version; openbox --version | head -1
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
openbox --config-file "$PWD"/system/iso/root/etc/nebulux/openbox.xml & sleep 1
mkdir -p /tmp/www /tmp/p/Default; echo '<title>Nebulux OS</title><body style="margin:0;background:#204;color:#fff;font:20px sans-serif"><div style="position:fixed;bottom:0;left:0;right:0;height:48px;background:#636">bar <span id=s></span></div><script>setInterval(()=>s.textContent=innerWidth+"x"+innerHeight+" fs="+matchMedia("(display-mode:fullscreen)").matches+" focus="+document.hasFocus()+" at "+screenX+","+screenY+" dpr"+devicePixelRatio,200)</script>' > /tmp/www/index.html; echo '<title>Nebulux OS second screen</title><body style="margin:0;background:#042"><h1 style="color:#fff">second</h1>' >/tmp/www/second.html
(cd /tmp/www && python3 -m http.server 7777 >/dev/null 2>&1) & sleep 1
echo '{"browser":{"custom_chrome_frame":false}}' > /tmp/p/Default/Preferences
C="google-chrome --user-data-dir=/tmp/p --class=NebuluxShell --no-first-run --no-default-browser-check --password-store=basic"
$C --kiosk --start-fullscreen --window-position=0,0 --window-size=1366,768 --app=http://127.0.0.1:7777/ >/tmp/c.log 2>&1 & for i in $(seq 40); do xdotool search --onlyvisible --class NebuluxShell >/dev/null 2>&1 && break; sleep .5; done; sleep 3
S=$(xdotool search --onlyvisible --class NebuluxShell | tail -1); info() { echo "--- $1"; xprop -id $S _NET_WM_STATE WM_CLASS WM_NAME _MOTIF_WM_HINTS _NET_FRAME_EXTENTS; xwininfo -id $S | grep -E "Absolute|Width|Height"; scrot -o "$OUT/$1.png"; }
info 1-kiosk
wmctrl -i -r $(printf 0x%x $S) -b remove,fullscreen; sleep 1; info 2-nofull
xdotool windowmove $S 0 0; xdotool windowsize $S 1366 769; sleep 1; info 3-sized
xterm -title one -geometry 60x20+300+200 -e sleep 999 & sleep 1; xdotool mousemove 1000 300 click 1; sleep 1; info 4-click-shell
$C --app=http://127.0.0.1:7777/second.html & sleep 4; xdotool search --name "^Nebulux OS second screen$" | while read i; do xprop -id $i WM_CLASS _NET_WM_STATE WM_NAME; xwininfo -id $i | grep -E "Absolute|Width|Height"; wmctrl -i -r $(printf 0x%x $i) -b remove,fullscreen; xdotool windowmove $i 1366 0; xdotool windowsize $i 1920 1081; wmctrl -i -r $(printf 0x%x $i) -b add,below; sleep 1; xwininfo -id $i | grep -E "Absolute|Width|Height"; xprop -id $i _NET_WM_STATE; done; info 5-second
xterm -title two -geometry 60x20+1800+300 -e sleep 999 & sleep 1; T=$(xdotool search --name '^two$' | tail -1); wmctrl -i -r $(printf 0x%x $T) -b add,maximized_vert,maximized_horz; sleep 1; xwininfo -id $T | grep -E "Absolute|Width|Height"; info 6-max-second; xprop -root _NET_WORKAREA
xdotool mousemove 1000 300 click 1; sleep 1; info 7-click-main; xdotool windowraise $S; sleep .5; info 8-raise; xdotool windowlower $S; sleep .5; info 9-lower
wmctrl -i -r $(printf 0x%x $S) -b add,fullscreen; sleep 1; info 10-full-again
xinput list; xinput query-state "Virtual core pointer" | head -20; xinput query-state "Virtual core keyboard" | head -5; xdotool keydown alt; xinput query-state "Virtual core keyboard" | grep down; xdotool keyup alt; xdotool mousedown 1; xinput query-state "Virtual core pointer" | grep button.1.; xdotool mouseup 1
time (for i in 1 2 3 4 5; do xinput query-state "Virtual core pointer" >/dev/null; done)
xterm -title three -geometry 60x20+300+200 -e sleep 999 & sleep 1; H=$(xdotool search --name '^three$' | tail -1); (timeout 6 xev -id $H -event structure > "$OUT/xev.txt" &) ; sleep .5; xdotool mousemove 400 195 mousedown 1 mousemove 450 230 mousemove 500 260 mouseup 1; sleep 1; grep -c ConfigureNotify "$OUT/xev.txt"
G=$(xdotool search --class NebuluxWeb | tail -1); true
