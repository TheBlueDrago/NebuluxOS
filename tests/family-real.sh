#!/bin/bash
# The web filter for the whole computer stays on while a child is signed in (5.1.0). In 5.0.7 and before, the checks meant for the
# boot test ran on every computer that has a serial port (nearly all): a few seconds after signing in they switched the filter on and
# off again, to see that it works, and off it stayed. On GitHub's machine, with the real helper of both versions, asked the way the
# page asks: the filter 0.2 seconds after a child signs in, and what starts the checks after 2.5 seconds.
mkdir -p out; exec > >(tee out/result.txt) 2>&1; FAILS=0; ok() { echo "ok   $1"; }; bad() { echo "FAIL $1"; FAILS=$((FAILS + 1)); }
sudo apt-get install -y -qq network-manager >/dev/null 2>&1; CONF=/etc/NetworkManager/conf.d/90-nebulux-family.conf
sudo install -m 755 system/iso/root/usr/local/sbin/nebulux-family /usr/local/sbin/nebulux-family; ls -la /dev/ttyS0; cat /sys/class/dmi/id/sys_vendor /sys/class/dmi/id/product_family 2>/dev/null
git fetch -q --depth=1 origin tag v5.0.7; git worktree add -q /tmp/old v5.0.7; ln -s "$PWD" /tmp/new
Xvfb :5 -screen 0 1280x800x24 >/dev/null 2>&1 || true & sleep 1; command -v Xvfb >/dev/null || sudo apt-get install -y -qq xvfb >/dev/null 2>&1; pgrep Xvfb >/dev/null || { Xvfb :5 -screen 0 1280x800x24 >/dev/null 2>&1 & sleep 2; }
export DISPLAY=:5; openbox >/dev/null 2>&1 & sleep 1
try() { # old|new -> how long the filter stayed on after a child signed in (seconds, 0 = never on, 60 = the whole minute)
  sudo rm -f "$CONF"; rm -f /tmp/nebulux-checked; (cd "/tmp/$1" && exec node system/helper/nebulux-helper.js . >/tmp/$1.log 2>&1) & local H=$! T="" S=0 gone=60
  for _ in $(seq 60); do T=$(curl -s -m 2 http://127.0.0.1:7777/ | grep -o '"token":"[^"]*"' | head -1 | cut -d'"' -f4); [ -n "$T" ] && break; sleep .5; done; sleep 4
  api() { curl -s -m 60 -X POST -H "x-nx: $T" -H "Content-Type: application/json" -d "$2" "http://127.0.0.1:7777/api$1"; }
  api /family/web '{"on":true,"yt":true,"block":["example.com"]}' | cut -c1-120; echo; S=$(date +%s%N); [ -f "$CONF" ] || { bad "$1: the filter goes on when a child signs in"; gone=0; }
  sleep 2.3; (api /diag '{"ext":true,"w":1280,"h":800,"voices":5}' >/dev/null 2>&1 &)
  while [ $(( ($(date +%s%N) - S) / 1000000000 )) -lt 60 ]; do if [ ! -f "$CONF" ]; then [ $gone = 60 ] && gone=$(( ($(date +%s%N) - S) / 1000000000 )); else [ $gone != 60 ] && [ $gone != 0 ] && echo "     $1: on again after $(( ($(date +%s%N) - S) / 1000000000 )) s" && gone=60; fi; sleep .2; done
  STAYED=$gone; [ -f "$CONF" ] && END=on || END=off; kill $H 2>/dev/null; wait $H 2>/dev/null; echo "     $1: the filter was on for $gone seconds of the first 60, and is $END after a minute"; }
try old; [ "$END" = off ] && ok "5.0.7 shows the fault: the filter goes off by itself $STAYED seconds after a child signs in" || echo "note 5.0.7 doesn't show the fault here"
try new; [ "$END" = on ] && [ "$STAYED" = 60 ] && ok "now it stays on" || bad "now it stays on (off after $STAYED s)"
[ $FAILS = 0 ] && echo "all good"; sleep .5; exit $FAILS
