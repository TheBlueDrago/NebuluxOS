#!/bin/bash
# The window manager on a computer where it takes very long until it's ready (5.1.0): it's left alone meanwhile, and one that never gets ready
# makes room for the next. The checks: wmstart-real.cjs
NX_CJS=tests/wmstart-real.cjs exec bash tests/wmslow-real.sh
