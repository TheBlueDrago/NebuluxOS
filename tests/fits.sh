#!/bin/bash
# nothing is cut off at the side (tests/fits.cjs), with a picture of every window: on a phone, a tablet and a computer
mkdir -p out; SHOT=out/fit exec bash tests/suites.sh fits,390,844 fits,768,1024 fits
