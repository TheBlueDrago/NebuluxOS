#!/bin/bash
# Does the page always load? The same page loads as in the saving test, again and again (5.1.0). The checks: loads.cjs
bash tests/suites.sh loads,120; c=$?; cat out/loads-120.txt; exit $c
