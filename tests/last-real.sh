#!/bin/bash
# The computer turns off without asking the page first (5.1.0), with the real helper and browser. The signal of the system and
# its lock are played by two small scripts, as this computer must stay on: last-real.cjs
mkdir -p /tmp/fb; cat > /tmp/fb/gdbus <<'X'
#!/bin/bash
echo "Monitoring signals on object /org/freedesktop/login1 owned by org.freedesktop.login1"
while sleep 0.05; do for v in true false; do if [ -e /tmp/off-$v ]; then rm -f /tmp/off-$v; echo "/org/freedesktop/login1: org.freedesktop.login1.Manager.PrepareForShutdown ($v,)"; fi; done; done
X
cat > /tmp/fb/systemd-inhibit <<'X'
#!/bin/bash
echo held > /tmp/lock; cat >/dev/null; rm -f /tmp/lock
X
chmod 755 /tmp/fb/*; PATH=/tmp/fb:$PATH NX_CJS=tests/last-real.cjs bash tests/windows-real.sh; R=$?; grep -a lastcall out/helper.log; exit $R
