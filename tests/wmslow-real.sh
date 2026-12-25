#!/bin/bash
# The window manager on a computer that's so busy that the display hardly answers (5.1.0): one that works is left alone, and when it
# stops, the new one gives the keyboard back to the program you use. The checks: wmslow-real.cjs
# (what it says is kept. /tmp/ob-slow: its settings come that many seconds late, so its window is there long before its shortcuts are, like
# on a very slow computer: it reads them from a pipe that nobody writes to before that)
cat <<'W' | sudo tee /usr/local/bin/openbox >/dev/null
#!/bin/bash
a=("$@"); if [ -s /tmp/ob-slow ] && [ "${a[1]:-}" = --config-file ]; then s=$(cat /tmp/ob-slow); f="${a[2]}"; a[2]="$f.late$$"; case "$f" in /etc/*) a[2]="/tmp/nebulux.xml.late$$";; esac; mkfifo "${a[2]}"; setsid bash -c 'sleep "$1"; exec timeout 60 cat "$2" > "$3"' _ "$s" "$f" "${a[2]}" >/dev/null 2>&1 & fi
exec /usr/bin/openbox --debug --debug-focus "${a[@]}" >>/tmp/ob-all.log 2>&1
W
sudo chmod 755 /usr/local/bin/openbox
NX_TRACE=2 NX_CJS=${NX_CJS:-tests/wmslow-real.cjs} bash tests/windows-real.sh; r=$?
cp /tmp/ob-all.log out/ 2>/dev/null; grep -i 'fail\|error\|invalid\|unable\|parser' /tmp/ob-all.log | sort | uniq -c | sort -rn | head -12; exit $r
