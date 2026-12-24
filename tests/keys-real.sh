#!/bin/bash
# Every keyboard shortcut works while a real program is in front (5.1.0), with the real window manager, browser engine and
# helper: what it opens shows in front of the program, Esc puts it away, and typing goes to the program again. The checks: keys-real.cjs
NX_CJS=tests/keys-real.cjs bash tests/windows-real.sh
