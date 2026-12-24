#!/bin/bash
# The computer turns off or goes to sleep without asking the page first (5.1.0), with the real helper, browser engine, message
# bus and systemd-inhibit. Only the part of the system that gives the order (logind) is played, by last-real.py, as this
# computer must stay on. The browser engine and the helper get what nebulux-session gives them. The checks: last-real.cjs
sudo apt-get install -y -qq python3-dbus python3-gi >/dev/null 2>&1
cat > /tmp/nxbus.conf <<'X'
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig>
  <listen>unix:path=/tmp/nxbus</listen>
  <auth>EXTERNAL</auth>
  <policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy>
</busconfig>
X
dbus-daemon --config-file=/tmp/nxbus.conf --fork; export DBUS_SYSTEM_BUS_ADDRESS=unix:path=/tmp/nxbus
/usr/bin/python3 tests/last-real.py >/tmp/logind.log 2>&1 & sleep 2; cat /tmp/logind.log
SES=system/iso/root/usr/local/bin/nebulux-session; export CHROME_ENV="$(grep -o 'DBUS_SYSTEM_BUS_ADDRESS=[^ ]*' $SES | tail -1)"; 
if [ -n "$NX_BEFORE" ]; then CHROME_ENV=""; else grep -q '^export NX_LASTCALL=1' $SES && export NX_LASTCALL=1; fi # (NX_BEFORE=1: a USB made before 5.1 that got this as an update, last-update.sh)
 echo "the browser engine gets: $CHROME_ENV, the helper: NX_LASTCALL=$NX_LASTCALL"
NX_CJS=tests/last-real.cjs bash tests/windows-real.sh; R=$?; grep -a lastcall out/helper.log; cat /tmp/logind.log; echo "== the browser engine said"; tail -5 /tmp/c.log | cut -c1-300; exit $R
