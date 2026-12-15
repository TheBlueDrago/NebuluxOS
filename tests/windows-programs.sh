#!/bin/bash
# Installs Wine from Flathub like the Store does and opens small made-up Windows programs (64-bit and 32-bit) with it.
# Runs in a throw-away cloud computer (.github/workflows/exe.yml), never on the owner's.
mkdir -p out ~/Downloads; export DISPLAY=:7; Xvfb :7 -screen 0 1280x800x24 >/dev/null 2>&1 & sleep 2; openbox >/dev/null 2>&1 &
flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak remote-ls --user flathub --columns=application,branch,installed-size,download-size | grep -iE "winehq" | grep -v i386
REF="${WINE_REF:-$(flatpak remote-ls --user flathub --app --columns=application,branch | awk '$1=="org.winehq.Wine"{print $2}' | grep '^stable' | sort -V | tail -1)}"; echo "branch $REF"
S=$(date +%s); flatpak install --user -y --noninteractive flathub "org.winehq.Wine//$REF" 2>&1 | tail -15; echo "installed in $(( $(date +%s) - S )) s"; du -sh ~/.local/share/flatpak
flatpak info --user --show-permissions org.winehq.Wine
cat > /tmp/h.c <<'C'
#include <windows.h>
#include <stdio.h>
int WINAPI WinMain(HINSTANCE a, HINSTANCE b, LPSTR c, int d) { FILE *f = fopen("made-by-exe.txt", "w"); if (f) { fprintf(f, "bits=%d args=%s", (int)(8 * sizeof(void *)), c); fclose(f); } MessageBoxA(0, "This is a Windows program.", "Hello Nebulux", 0); return 0; }
C
x86_64-w64-mingw32-gcc -mwindows /tmp/h.c -o "$HOME/Downloads/Hello 64.exe"; i686-w64-mingw32-gcc -mwindows /tmp/h.c -o "$HOME/Downloads/Hello 32.exe"
bad=0
for n in 64 32; do rm -f ~/Downloads/made-by-exe.txt; S=$(date +%s)
  ( cd ~/Downloads && flatpak run --user --filesystem=home --cwd="$HOME/Downloads" org.winehq.Wine "$HOME/Downloads/Hello $n.exe" > "$GITHUB_WORKSPACE/out/wine-$n.log" 2>&1 & )
  for _ in $(seq 1 120); do wmctrl -lx | grep -q "Hello Nebulux" && break; sleep 1; done
  echo "window after $(( $(date +%s) - S )) s:"; wmctrl -lx; scrot -o out/exe-$n.png
  if wmctrl -lx | grep -q "Hello Nebulux"; then echo "ok   a $n-bit Windows program opens"; else echo "FAIL $n-bit"; tail -20 out/wine-$n.log; bad=1; fi
  echo "file: $(cat ~/Downloads/made-by-exe.txt 2>/dev/null)"; xdotool key Return; sleep 3
done
( flatpak run --user org.winehq.Wine notepad >/dev/null 2>&1 & ); sleep 12; wmctrl -lx; scrot -o out/exe-notepad.png
exit $bad
