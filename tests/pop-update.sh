#!/bin/bash
# The same as pop-real.sh, on a USB with 4.8.8 that got this version as an update (its window manager has the old settings)
NX_OLD=862cbbc6e1fe16d9d13e084ea501af14805a9772 NX_CJS=tests/pop-real.cjs exec bash "$(dirname "$0")/windows-real.sh"
