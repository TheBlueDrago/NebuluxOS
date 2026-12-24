#!/bin/bash
# A web address typed in Start opens in the web browser, and the browser comes in front (5.1.0): from the desktop, over a
# program, with a window of Nebulux OS open, when the browser was minimized, and on a slow computer. The checks: web-real.cjs
printf '#!/bin/bash\nexec /usr/bin/google-chrome "$@"\n' | sudo tee /usr/bin/chromium >/dev/null; sudo chmod 755 /usr/bin/chromium
echo '127.0.0.1 nebuluxai.com' | sudo tee -a /etc/hosts >/dev/null # (nothing here asks the real website)
NX_CJS=tests/web-real.cjs bash tests/windows-real.sh
