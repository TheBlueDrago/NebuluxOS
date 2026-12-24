#!/bin/bash
# The start-up test (boot-test.sh) up to the web address typed in Start, over and over with a fresh start each time, to find
# what goes wrong only once in a while. Each virtual computer has its own /tmp. The log says what the desktop and its helper did.
#   bash system/iso/start-test.sh out/nebulux-os.iso out/screens [times] [computers]
set -uo pipefail
ISO="$(realpath "${1:?the .iso}")"; mkdir -p "${2:-out/screens}"; SHOTS="$(realpath "${2:-out/screens}")"; N="${3:-7}"; VMS="${4:-2}"; HERE="$(cd "$(dirname "$0")" && pwd)"
one() { local v="$1" i d bad=0; mkdir -p "/tmp/vm$v"; for ((i = 1; i <= N; i++)); do d="$SHOTS/$v-$i"
  sudo unshare -m bash -c "mount --bind /tmp/vm$v /tmp && NX_UNTIL=weburl NX_BOOTS=uefi bash '$HERE/boot-test.sh' '$ISO' '$d'" > "/tmp/vm$v.out" 2>&1; sudo chown -R "$(id -u)" "$d"
  if grep -q '^FAIL' "/tmp/vm$v.out"; then bad=$((bad + 1)); echo "FAIL computer $v, start $i: $(grep '^FAIL' "/tmp/vm$v.out" | cut -c1-200 | tr '\n' '|')"; else echo "ok   computer $v, start $i ($(grep -c '^ok' "/tmp/vm$v.out") checks)"; rm -f "$d"/*.png; fi; cp "/tmp/vm$v.out" "$d/said.txt"; done
  echo "computer $v: $bad of $N failed"; return $((bad > 0)); }
R=0; PIDS=(); for ((v = 1; v <= VMS; v++)); do one "$v" & PIDS+=($!); sleep 9; done; for p in "${PIDS[@]}"; do wait "$p" || R=1; done; exit $R
