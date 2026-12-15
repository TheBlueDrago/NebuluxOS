#!/bin/bash
# Types words in the address bar of Debian's Chromium and looks at which search site it goes to. Needs Xvfb, xdotool,
# chromium and node (a Debian container; .github/workflows/search.yml). Nothing here is for the owner's computer.
export DISPLAY=:7; Xvfb :7 -screen 0 1280x800x24 >/dev/null 2>&1 & sleep 2; openbox >/dev/null 2>&1 & sleep 1
cd "$(dirname "$0")/.."; bad=0
# where a search goes: the address the engine asks for, from its network log
try() { local d=$1 want=$2 what=$3
  chromium --no-sandbox --user-data-dir="$d" --no-first-run --no-default-browser-check --disable-gpu --log-net-log="$d.net" about:blank >/dev/null 2>&1 &
  sleep 9; xdotool key ctrl+l; sleep 1; xdotool type --delay 40 "purple bananas"; sleep 1; xdotool key Return; sleep 7; pkill -x chromium; sleep 3
  local got; got=$(grep -oE 'https://[a-z.]*(google|duckduckgo|bing)\.com/[^"]{0,12}[?/&][^"]*purple[^"]*' "$d.net" | sed 's#/[^/]*$##' | sort | uniq -c | sort -rn | head -3)
  echo "$what: ${got:-nothing seen}"
  case "$want" in any) ;; *) if echo "$got" | grep -q "$want" && ! echo "$got" | grep -q duckduckgo; then echo "ok   $what searches with $want"; else echo "FAIL $what"; bad=1; fi ;; esac; }
seed() { node -e 'console.log("seed:", require("./system/helper/search.js").googleSearch(process.argv[1]))' "$1"; }
T=$(mktemp -d)
try "$T/plain" any "as Debian ships it"
seed "$T/plain"; try "$T/plain" google "a profile already in use, after the helper"
try "$T/plain" google "the same profile, opened again"
seed "$T/new"; try "$T/new" google "a brand new profile, after the helper"
mkdir -p /etc/chromium/policies/managed; cp system/iso/root/etc/chromium/policies/managed/nebulux.json /etc/chromium/policies/managed/
try "$T/rule" google "a newly written USB (the system rule)"
exit $bad
