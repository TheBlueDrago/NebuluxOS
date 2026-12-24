#!/bin/bash
# Runs inside the Debian 12 container (tools-real.sh): installs the .iso's own packages and asks each tool what it knows.
export DEBIAN_FRONTEND=noninteractive MANWIDTH=400 MANPAGER=cat PAGER=cat LC_ALL=C.UTF-8 HOME=/tmp
rm -f /etc/dpkg/dpkg.cfg.d/docker # (the container leaves the manuals out: they are needed here)
sed -i 's/^Components: main$/Components: main contrib non-free non-free-firmware/' /etc/apt/sources.list.d/*.sources 2>/dev/null
apt-get update -qq
P=$(sed 's/#.*//' system/iso/packages.list | tr -s ' \n' '\n\n' | grep -v -E '^(firmware-|live-|user-setup$|plymouth|.*-microcode$|chromium|xserver-|fonts-noto|intel-media|i965|mesa-va|console-setup|keyboard-configuration|zram|earlyoom|gnome-network|speech-disp)' | sort -u)
OK=""; for p in $P; do apt-cache show "$p" >/dev/null 2>&1 && OK="$OK $p" || echo "note no package $p"; done
apt-get install -y -qq --no-install-recommends man-db binutils x11-xkb-utils $OK >/tmp/apt.log 2>&1 || tail -5 /tmp/apt.log
mkdir -p /run/dbus && dbus-daemon --system --fork 2>/dev/null # (without it bluetoothctl can't even show its help)
bad=0 n=0 BROKEN='ModuleNotFoundError|error while loading shared libraries|bad interpreter'; mkdir -p /tmp/k
know() { # everything the tool says about itself: its help and its manual (with the pages of its commands, like flatpak-install)
  local t="$1" b="${1##*/}" f="/tmp/k/${1##*/}"; [ -f "$f" ] && return
  { for a in --help -h help --help-all; do timeout 5 "$t" $a </dev/null; done; man "$b"; for p in $(ls /usr/share/man/man1/$b-*.1.gz 2>/dev/null | grep -E '/(flatpak|systemd)-'); do man "$(basename "$p" .1.gz)"; done; [ "$b" = gdbus ] && gdbus help monitor; [ "$b" = bluetoothctl ] && strings "$(command -v bluetoothctl)" | sed 's/info$/ info/'; } >"$f" 2>&1
}
has() { grep -qE -- "(^|[^A-Za-z0-9-])(\[?-\]?)?$(printf '%s' "$2" | sed 's/[][\.*^$+?(){}|]/\\&/g')([^A-Za-z0-9_-]|$)" "/tmp/k/$1"; }
while IFS=$'\t' read -r tool word at; do
  case "$tool" in /usr/local/*|chromium|make|again|check|python3) continue;; esac # (Nebulux OS's own scripts, and the browser: it skips what it doesn't know)
  case "$tool $word" in "powerprofilesctl "*) continue;; "flatpak --user-data-dir") continue;; esac # (only asked when busctl doesn't answer; and an option of the app that flatpak starts)
  [ "$tool" = xkbset ] && word="${word#-}" # (its help says [-]{mousekeys|m})
  n=$((n + 1)); if ! command -v "$tool" >/dev/null; then [ "$word" = . ] && { echo "FAIL $tool isn't on Debian 12 with these packages ($at)"; bad=$((bad + 1)); }; continue; fi
  know "$tool"; if [ "$word" = . ]; then grep -qE "$BROKEN" "/tmp/k/${tool##*/}" && { echo "FAIL $tool doesn't start ($at): $(grep -m1 -E "$BROKEN" "/tmp/k/${tool##*/}")"; bad=$((bad + 1)); }; continue; fi; has "$tool" "$word" && continue
  if [[ "$word" =~ ^-[A-Za-z0-9]{2,}$ ]]; then miss=""; for ((i = 1; i < ${#word}; i++)); do c="${word:i:1}"; [[ "$c" =~ [0-9] ]] || has "$tool" "-$c" || miss="$miss -$c"; done; [ -z "$miss" ] && continue; fi # several letters in one word: -lx
  echo "FAIL $tool doesn't know $word ($at)"; bad=$((bad + 1)); [ "$tool" = "$last" ] || head -c 700 "/tmp/k/${tool##*/}" | head -8 | sed 's/^/       | /'; last=$tool
done < out/words.txt
echo "$n checked"; [ "$bad" = 0 ] && echo "all good" || echo "FAIL $bad failed"
