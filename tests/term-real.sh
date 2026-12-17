#!/bin/bash
# The real command line behind Terminal, tried on a real Linux computer (GitHub Actions). In the system's own Debian, as a normal person.
set -e; cd "$(dirname "$0")/.."; node tests/term.cjs | tail -1; node tests/term-real.cjs
