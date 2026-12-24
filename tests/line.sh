#!/bin/bash
# The page's own line to the system, and slow things in general. The checks: line.cjs
bash tests/suites.sh line; c=$?; cat out/line-.txt out/line.txt 2>/dev/null; grep -A3 'SLOWFS' out/helper.txt | head -40; exit $c
