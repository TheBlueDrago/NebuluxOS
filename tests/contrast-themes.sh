#!/bin/bash
# every text can be read in the four contrast themes (tests/contrast.cjs), with pictures
mkdir -p out; SHOT=out/con exec bash tests/suites.sh contrast,1366,768,night contrast,1366,768,aquatic contrast,1366,768,desert contrast,1366,768,dusk
