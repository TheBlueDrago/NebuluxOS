#!/usr/bin/env python3
"""Turns a QEMU screendump (.ppm) into a .png, with no extra libraries.
   ppm2png.py in.ppm out.png      or      ppm2png.py --check in.ppm   (exit 0 when the Nebulux OS screens show:
   lots of the purple night-sky colors, not a black or text screen)"""
import sys, zlib, struct

def read_ppm(path):
    data = open(path, "rb").read()
    parts, i = [], 0
    while len(parts) < 4:
        while data[i:i + 1].isspace(): i += 1
        if data[i:i + 1] == b"#":
            while data[i:i + 1] not in (b"\n", b""): i += 1
            continue
        j = i
        while not data[j:j + 1].isspace(): j += 1
        parts.append(data[i:j]); i = j
    i += 1
    w, h = int(parts[1]), int(parts[2])
    return w, h, data[i:i + w * h * 3]

def write_png(path, w, h, rgb):
    raw = b"".join(b"\x00" + rgb[y * w * 3:(y + 1) * w * 3] for y in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b""))

def looks_like_os(w, h, rgb):
    step, purple, bright, total = 7, 0, 0, 0
    for p in range(0, w * h, step):
        r, g, b = rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]
        total += 1
        if b > 25 and b > g + 8 and r > g: purple += 1
        if b > 70: bright += 1
    # first-time setup is about 0.8 purple and 0.32 bright, the lock screen 0.73 and 0.56; the start-up screen is about 0.03 bright
    return total and purple / total > 0.35 and bright / total > 0.2

def fills_screen(w, h, rgb):
    # the right-most columns show the desktop, not the plain screen color behind it (#0b0620, set by the session)
    bare = 0
    for y in range(0, h, 4):
        for x in range(w - 6, w):
            r, g, b = rgb[(y * w + x) * 3:(y * w + x) * 3 + 3]
            if abs(r - 11) <= 3 and abs(g - 6) <= 3 and abs(b - 32) <= 3: bare += 1
    return bare < 0.3 * (h // 4) * 6

def page_drawn(w, h, rgb):
    # an app's window above the taskbar shows a real page: not one flat color (a blank white or black window),
    # and not the Nebulux OS desktop showing through (the app didn't open)
    step, counts, purple, total = 5, {}, 0, 0
    for y in range(40, h - 60, 3):
        for x in range(0, w, step):
            r, g, b = rgb[(y * w + x) * 3:(y * w + x) * 3 + 3]
            total += 1
            k = (r >> 4, g >> 4, b >> 4); counts[k] = counts.get(k, 0) + 1
            if b > 25 and b > g + 8 and r > g and r < 200: purple += 1
    if not total: return False
    top = max(counts.values())
    return (total - top) / total > 0.008 and len(counts) > 12 and purple / total < 0.35

def app_front(w, h, rgb):
    # a Store app's window is in front: its dark Nebulux title bar runs along the top, and the page under it has detail
    bar, total = 0, 0
    for y in range(4, 28, 3):
        for x in range(60, w - 120, 7):
            r, g, b = rgb[(y * w + x) * 3:(y * w + x) * 3 + 3]
            total += 1
            if abs(r - 36) < 20 and abs(g - 27) < 20 and abs(b - 61) < 24: bar += 1
    counts = {}
    for y in range(60, h - 60, 4):
        for x in range(0, w, 6):
            r, g, b = rgb[(y * w + x) * 3:(y * w + x) * 3 + 3]; k = (r >> 4, g >> 4, b >> 4); counts[k] = counts.get(k, 0) + 1
    return total and bar / total > 0.6 and len(counts) > 12

def browser_front(w, h, rgb):
    # the full web browser is in front: its light tab strip runs across the top, and the page under it isn't one flat color
    light, total = 0, 0
    for y in range(2, 36, 3):
        for x in range(0, w, 6):
            r, g, b = rgb[(y * w + x) * 3:(y * w + x) * 3 + 3]
            total += 1
            if r > 170 and g > 170 and b > 170: light += 1
    counts = {}
    for y in range(100, h - 60, 4):
        for x in range(0, w, 6):
            r, g, b = rgb[(y * w + x) * 3:(y * w + x) * 3 + 3]; k = (r >> 4, g >> 4, b >> 4); counts[k] = counts.get(k, 0) + 1
    return total and light / total > 0.6 and len(counts) > 12

def one_color(w, h, rgb):
    # one plain color nearly everywhere: something empty covers the desktop, or the screen is black
    counts, total = {}, 0
    for y in range(0, h, 5):
        for x in range(0, w, 7):
            k = bytes(rgb[(y * w + x) * 3:(y * w + x) * 3 + 3]); total += 1; counts[k] = counts.get(k, 0) + 1
    return total and max(counts.values()) / total > 0.95

if __name__ == "__main__":
    try:
        if sys.argv[1] == "--plain":
            w, h, rgb = read_ppm(sys.argv[2]); sys.exit(0 if one_color(w, h, rgb) else 1)
        if sys.argv[1] == "--full":
            w, h, rgb = read_ppm(sys.argv[2]); sys.exit(0 if fills_screen(w, h, rgb) else 1)
        if sys.argv[1] == "--app":
            w, h, rgb = read_ppm(sys.argv[2]); sys.exit(0 if app_front(w, h, rgb) else 1)
        if sys.argv[1] == "--browser":
            w, h, rgb = read_ppm(sys.argv[2]); sys.exit(0 if browser_front(w, h, rgb) else 1)
        if sys.argv[1] == "--page":
            w, h, rgb = read_ppm(sys.argv[2]); sys.exit(0 if page_drawn(w, h, rgb) else 1)
        if sys.argv[1] == "--check":
            w, h, rgb = read_ppm(sys.argv[2]); sys.exit(0 if looks_like_os(w, h, rgb) else 1)
        w, h, rgb = read_ppm(sys.argv[1]); write_png(sys.argv[2], w, h, rgb)
    except Exception as e:  # no screen yet
        print("ppm2png:", e); sys.exit(2)
