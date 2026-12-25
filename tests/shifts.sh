#!/bin/bash
# nothing jumps while an app opens (tests/shifts.cjs), also when the system helper takes a while to answer, as on a real computer
exec bash tests/suites.sh shifts,1366,768,90 shifts,390,844,90 shifts,820,1180,90 shifts,1366,768,350
