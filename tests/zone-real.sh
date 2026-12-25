#!/bin/bash
# The time zone and the right time come together, and the computer's own clock is left alone (5.1.0), with the real script, time service, browser
# engine and helper: found from the internet, picked by hand, and with no time server at all. The checks: zone-real.cjs
NX_CJS=tests/zone-real.cjs bash tests/windows-real.sh
