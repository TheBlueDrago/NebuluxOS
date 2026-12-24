#!/bin/bash
# Looking at the windows and changing them over the direct link to the display (5.1.0, system/helper/quick.js): the same answers and the
# same effects as the four small programs that did it before, and the helper doesn't start those any more. The checks: quick-real.cjs
sudo apt-get install -y -qq zenity x11-apps xclip >/dev/null 2>&1; NX_TRACE=2 NX_CJS=tests/quick-real.cjs bash tests/windows-real.sh
