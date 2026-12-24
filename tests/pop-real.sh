#!/bin/bash
# The small windows of Nebulux OS itself (messages, the keyboard, the second screen) never cover the screen while they open
# (5.1.0), with the real display server, window manager and helper: pop-real.cjs
NX_CJS=tests/pop-real.cjs bash tests/windows-real.sh
