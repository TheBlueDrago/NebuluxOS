#!/bin/bash
# The window manager (title bars, Alt + Tab, every keyboard shortcut) is always there (5.1.0): after the look of the taskbar
# changes, after its settings change many times at once, when it stops, and when it lost its shortcuts. The checks: wm-real.cjs
printf '#!/bin/bash\nexec /usr/bin/openbox --debug --debug-focus "$@" >>/tmp/ob-all.log 2>&1\n' | sudo tee /usr/local/bin/openbox >/dev/null; sudo chmod 755 /usr/local/bin/openbox # (what it says is kept)
NX_TRACE=2 NX_CJS=tests/wm-real.cjs bash tests/windows-real.sh; r=$?
cp /tmp/ob-all.log out/ 2>/dev/null; grep -i 'fail\|error\|invalid\|unable\|parser' /tmp/ob-all.log | sort | uniq -c | sort -rn | head -12; exit $r
