#!/bin/bash
# the computer's clock is set right by hours while Nebulux OS runs, and the time zone is looked for until it's found (tests/clock.cjs)
exec bash tests/suites.sh clock clock,390,844
