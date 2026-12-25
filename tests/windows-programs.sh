#!/bin/bash
# Gets a throw-away cloud computer ready (.github/workflows/exe.yml) and runs tests/windows-programs.cjs in it: small
# made-up Windows programs, and two real installers from their own makers. Never on the owner's computer.
mkdir -p out ~/Downloads ~/Documents; export DISPLAY=:7; Xvfb :7 -screen 0 1280x800x24 >/dev/null 2>&1 & sleep 2; openbox >/dev/null 2>&1 &
cat > /tmp/h.c <<'C'
#include <windows.h>
int WINAPI WinMain(HINSTANCE a, HINSTANCE b, LPSTR c, int d) { MessageBoxA(0, "This is a Windows program.", "Hello Nebulux", 0); return 0; }
C
x86_64-w64-mingw32-gcc -mwindows /tmp/h.c -o "$HOME/Downloads/Hello 64.exe"; i686-w64-mingw32-gcc -mwindows /tmp/h.c -o "$HOME/Downloads/Hello 32.exe"
# reads next.txt next to itself, shows it as its title, and writes wrote.txt there
cat > /tmp/r.c <<'C'
#include <windows.h>
#include <string.h>
int WINAPI WinMain(HINSTANCE a, HINSTANCE b, LPSTR c, int d) { char p[600], q[640], t[90] = "Read: "; DWORD n = 0; GetModuleFileNameA(0, p, 500); *strrchr(p, '\\') = 0;
  wsprintfA(q, "%s\\next.txt", p); HANDLE f = CreateFileA(q, GENERIC_READ, 1, 0, OPEN_EXISTING, 0, 0); if (f == INVALID_HANDLE_VALUE) wsprintfA(t + 6, "nothing (%d)", (int)GetLastError()); else { ReadFile(f, t + 6, 40, &n, 0); t[6 + n] = 0; CloseHandle(f); }
  wsprintfA(q, "%s\\wrote.txt", p); f = CreateFileA(q, GENERIC_WRITE, 0, 0, CREATE_ALWAYS, 0, 0); if (f != INVALID_HANDLE_VALUE) { WriteFile(f, "hello", 5, &n, 0); CloseHandle(f); }
  MessageBoxA(0, "This is a Windows program.", t, 0); return 0; }
C
x86_64-w64-mingw32-gcc -mwindows /tmp/r.c -o "$HOME/Downloads/Read next.exe"; echo "this is only a text" > "$HOME/Downloads/Broken.exe"
curl -sSL -o ~/Downloads/7z.exe https://www.7-zip.org/a/7z2409-x64.exe; curl -sSL -o ~/Downloads/7z.msi https://www.7-zip.org/a/7z2409-x64.msi
curl -sSL -o ~/Downloads/npp.exe https://github.com/notepad-plus-plus/notepad-plus-plus/releases/download/v8.7.5/npp.8.7.5.Installer.x64.exe
dbus-run-session -- node tests/${1:-windows-programs}.cjs
