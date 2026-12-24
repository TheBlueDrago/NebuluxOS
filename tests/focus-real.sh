#!/bin/bash
# The keyboard always has a place to go (5.1.0): a video opens and closes again right away, many times and at every moment,
# with the real player, window manager, browser engine and helper. The checks: focus-real.cjs
sudo apt-get install -y -qq --no-install-recommends mpv ffmpeg >/dev/null 2>&1; mpv --version | head -1
mkdir -p "$HOME/Videos"; ffmpeg -loglevel error -y -f lavfi -i testsrc=duration=30:size=640x480:rate=15 "$HOME/Videos/clip.mp4"; ls -la "$HOME/Videos"
NX_CJS=tests/focus-real.cjs bash tests/windows-real.sh
