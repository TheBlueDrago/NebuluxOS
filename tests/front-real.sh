#!/bin/bash
# What you open or pick comes in front and stays there (5.1.0), also when something else takes the front in that moment; and
# what you choose right after it wins: a click, another program, putting it away, closing it. The checks: front-real.cjs
printf '#!/bin/bash\nexec /usr/bin/google-chrome "$@"\n' | sudo tee /usr/bin/chromium >/dev/null; sudo chmod 755 /usr/bin/chromium
echo '127.0.0.1 nebuluxai.com' | sudo tee -a /etc/hosts >/dev/null # (nothing here asks the real website)
NX_TRACE=1 NX_CJS=tests/front-real.cjs bash tests/windows-real.sh
