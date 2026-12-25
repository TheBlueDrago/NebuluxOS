#!/bin/bash
# every text can be read, in the dark and in the light theme, also with a light accent color (tests/contrast.cjs), with pictures
mkdir -p out; SHOT=out/con exec bash tests/suites.sh contrast contrast,1366,768,f5a524
