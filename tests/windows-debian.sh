#!/bin/bash
# The same check on Debian 12, with the packages that are on the USB (Flatpak 1.16, bubblewrap 0.12, Node 18), in a container of the cloud
sudo sysctl -q -w kernel.apparmor_restrict_unprivileged_userns=0; mkdir -p out
docker run --rm --privileged -v "$PWD":/repo -w /repo debian:bookworm bash -c '
  mount --make-rshared /; export DEBIAN_FRONTEND=noninteractive; apt-get update -qq
  apt-get install -y -qq flatpak xvfb xdotool wmctrl openbox scrot x11-utils dbus-x11 xdg-desktop-portal xdg-desktop-portal-gtk desktop-file-utils gcc-mingw-w64-x86-64 gcc-mingw-w64-i686 nodejs curl ca-certificates sudo dosfstools procps libarchive-tools >/dev/null 2>&1
  useradd -m -u 1000 -s /bin/bash nebulux; echo "nebulux ALL=(ALL) NOPASSWD:ALL" > /etc/sudoers.d/nebulux; mkdir -p /run/user/1000; chown nebulux /run/user/1000; chmod 700 /run/user/1000; chown -R nebulux /repo; mkdir -p /tmp/.X11-unix; chmod 1777 /tmp/.X11-unix
  mkdir -p /run/dbus; dbus-daemon --system --fork
  flatpak --version; bwrap --version; node --version; su nebulux -c "cd /repo; export HOME=/home/nebulux USER=nebulux XDG_RUNTIME_DIR=/run/user/1000; bash tests/windows-programs.sh '"${1:-windows-programs}"'"'
c=$?; sudo chown -R "$(id -u)" out; exit $c
