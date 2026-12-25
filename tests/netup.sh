#!/bin/bash
# The network comes up (or changes) in the very second the desktop loads, and while you use it (5.1.0). The checks: netup.cjs
export NX_NET=1; bash tests/suites.sh netup,40; c=$?; cat out/netup-40.txt; exit $c
