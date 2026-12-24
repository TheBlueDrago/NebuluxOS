#!/bin/bash
# A computer that's so busy that the small programs for windows take 5 seconds to answer (5.1.0): everything still works, because the
# helper asks the display itself. The checks are those of windows-real.cjs (or NX_CJS); its own commands are as fast as ever.
mkdir -p /tmp/late; for p in wmctrl xdotool xprop xwininfo; do printf '#!/bin/bash\ncase "$1" in key|type|keydown|keyup|click|mousemove*|getmouselocation) ;; *) echo "%s $*" >>/tmp/late.log; sleep 5;; esac\nexec /usr/bin/%s "$@"\n' $p $p > /tmp/late/$p; chmod 755 /tmp/late/$p; done
NX_HELPER_PATH="/tmp/late:$PATH" bash tests/windows-real.sh; R=$?; echo "     asked the slow programs: $(sort /tmp/late.log 2>/dev/null | uniq -c | sort -rn | head -12 | tr '\n' '|' | tr -s ' ')"; exit $R
