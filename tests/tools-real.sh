#!/bin/bash
# Every outside tool that the system helper starts is on Debian 12 (what the .iso is made of) and knows the commands and
# options it's asked for (5.1.0). The list comes from tools.cjs; the tools are asked in a Debian 12 container (tools-inside.sh).
node tests/tools.cjs > out/words.txt; wc -l out/words.txt
docker run --rm -v "$PWD":/repo -w /repo debian:bookworm bash tests/tools-inside.sh 2>&1 | tee out/result.txt
grep -q '^all good' out/result.txt
