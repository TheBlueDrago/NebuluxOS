#!/bin/bash
# Gets a throw-away cloud computer ready (.github/workflows/exe.yml) and runs tests/windows-programs.cjs in it: small
# made-up Windows programs, and two real installers from their own makers. Never on the owner's computer.
mkdir -p out ~/Downloads ~/Documents; export DISPLAY=:7; Xvfb :7 -screen 0 1280x800x24 >/dev/null 2>&1 & sleep 2; openbox >/dev/null 2>&1 &
cat > /tmp/h.c <<'C'
#include <windows.h>
int WINAPI WinMain(HINSTANCE a, HINSTANCE b, LPSTR c, int d) { MessageBoxA(0, "This is a Windows program.", "Hello Nebulux", 0); return 0; }
C
x86_64-w64-mingw32-gcc -mwindows /tmp/h.c -o "$HOME/Downloads/Hello 64.exe"; i686-w64-mingw32-gcc -mwindows /tmp/h.c -o "$HOME/Downloads/Hello 32.exe"
curl -sSL -o ~/Downloads/7z.exe https://www.7-zip.org/a/7z2409-x64.exe; curl -sSL -o ~/Downloads/7z.msi https://www.7-zip.org/a/7z2409-x64.msi
curl -sSL -o ~/Downloads/npp.exe https://github.com/notepad-plus-plus/notepad-plus-plus/releases/download/v8.7.5/npp.8.7.5.Installer.x64.exe
dbus-run-session -- node tests/${1:-windows-programs}.cjs
