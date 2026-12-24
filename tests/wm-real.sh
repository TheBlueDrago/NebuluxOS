#!/bin/bash
# The keyboard shortcuts still work after the look of the taskbar changes (5.1.0): the window manager gets new settings then.
# Changes it again and again and presses shortcuts each time. The checks: wm-real.cjs
printf '#!/bin/bash\nexec /usr/bin/openbox --debug "$@" >>/tmp/ob-all.log 2>&1\n' | sudo tee /usr/local/bin/openbox >/dev/null; sudo chmod 755 /usr/local/bin/openbox # (what it says is kept)
NX_CJS=tests/wm-real.cjs bash tests/windows-real.sh; r=$?
cp /tmp/ob-all.log out/ 2>/dev/null; grep -i 'fail\|error\|grab\|invalid' /tmp/ob-all.log | sort | uniq -c | sort -rn | head -12; exit $r
