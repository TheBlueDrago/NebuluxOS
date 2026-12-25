// Nebulux OS 4.10.1: more than one keyboard language. Settings > Time & language can add up to four keyboards; the X
// keyboard holds them all, and Alt + Shift (or the keyboard button on the taskbar) goes to the next one in every app.
// A small Python program (plain ctypes, like voice typing) watches which one is in use and changes it when asked.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { spawn } = require("child_process");
const PY = String.raw`
import ctypes, sys, select, json, time
x = ctypes.CDLL("libX11.so.6")
x.XOpenDisplay.restype = ctypes.c_void_p; x.XOpenDisplay.argtypes = [ctypes.c_char_p]
class St(ctypes.Structure):
    _fields_ = [("group", ctypes.c_ubyte), ("locked_group", ctypes.c_ubyte), ("base_group", ctypes.c_ushort), ("latched_group", ctypes.c_short),
                ("mods", ctypes.c_ubyte), ("base_mods", ctypes.c_ubyte), ("latched_mods", ctypes.c_ubyte), ("locked_mods", ctypes.c_ubyte),
                ("compat_state", ctypes.c_ubyte), ("grab_mods", ctypes.c_ubyte), ("compat_grab_mods", ctypes.c_ubyte), ("lookup_mods", ctypes.c_ubyte),
                ("compat_lookup_mods", ctypes.c_ubyte), ("ptr_buttons", ctypes.c_ushort)]
x.XkbGetState.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.POINTER(St)]
x.XkbLockGroup.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_uint]
x.XFlush.argtypes = [ctypes.c_void_p]
d = x.XOpenDisplay(None)
if not d:
    print(json.dumps({"error": "display"}), flush=True); sys.exit(2)
last = -1; s = St()
while True:
    r, _, _ = select.select([sys.stdin], [], [], 0.25)
    if r:
        line = sys.stdin.readline()
        if not line: break
        try:
            g = int(line.strip()); x.XkbLockGroup(d, 0x100, g); x.XFlush(d)
        except Exception:
            pass
    if x.XkbGetState(d, 0x100, ctypes.byref(s)) == 0 and s.group != last:
        last = s.group; print(json.dumps({"group": last}), flush=True)
`;

module.exports = ({ api, run, FAKE, event }) => {
  const ok = (k) => /^[a-z]{2,5}(-intl)?$/.test(k);
  // 5.0.5: what keys do (Settings > Time & language). Only these X keyboard options can be asked for; one for Caps Lock at most.
  const OPTS = ["caps:escape", "ctrl:nocaps", "ctrl:swapcaps", "caps:backspace", "caps:none", "altwin:swap_alt_win", "shift:both_capslock", "compose:ralt", "numpad:mac"], CAPS = OPTS.slice(0, 5);
  const clean = (a) => { if (!Array.isArray(a)) return null; let caps = false; return [...new Set(a.map(String))].filter((o) => OPTS.includes(o)).filter((o) => !CAPS.includes(o) || (!caps && (caps = true))); };
  let opts = [];
  let layouts = ["us"], group = 0, w = null, tries = 0, heard = false, why = "";
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const stopWatch = () => { if (w) { const p = w; w = null; try { p.kill("SIGTERM"); } catch (e) { /* gone */ } } };
  function watch() {
    if (FAKE || w || layouts.length < 2) return;
    const f = path.join(os.tmpdir(), "nebulux-kblang.py"); try { fs.writeFileSync(f, PY); } catch (e) { return; }
    const p = w = spawn("python3", [f], { stdio: ["pipe", "pipe", "pipe"] }); let buf = ""; heard = false;
    p.stderr.on("data", (c) => { why = (why + c).slice(-300); });
    p.stdin.on("error", () => {}); p.on("error", () => { if (w === p) w = null; });
    p.stdout.on("data", (c) => { buf += c; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { const o = JSON.parse(l); if (o.error) why = "no " + o.error; if (typeof o.group === "number") { heard = true; group = o.group; event({ kb: { group, layouts } }); } } catch (e) { /* not a line */ } } });
    p.on("exit", () => { if (w !== p) return; w = null; if (layouts.length > 1 && tries++ < 5) setTimeout(watch, 3000); });
  }
  // 5.0.9: setting a keyboard (setxkbmap) puts the X keyboard's own settings back to how they start, so Mouse keys,
  // Filter keys and the key repeat delay and speed went off each time a keyboard was added. Read them first, put them back after.
  const keepKeys = async () => {
    const q = await run("xkbset", ["q"], 4000), x = await run("xset", ["q"], 4000), s = q.ok ? q.out : "", t = x.ok ? x.out : "";
    const mk = /Mouse-Keys = On/i.test(s), sl = /Slow-Keys = On/i.test(s), bo = /Bounce-Keys = On/i.test(s);
    const num = (re, d) => { const m = re.exec(s); return m && +m[1] > 0 && +m[1] <= 5000 ? m[1] : d; };
    const slD = num(/Slow-Keys Delay = (\d+)/i, "500"), boD = num(/Debounce Delay = (\d+)/i, "500");
    const rep = /auto repeat delay:\s*(\d+)\s+repeat rate:\s*(\d+)/i.exec(t);
    const xkb = async (...a) => { for (let i = 1; i < 4; i++) { const r = await run("xkbset", a, 4000 * i); if (r.ok || !r.lost) return; } }; // (a very busy computer may not get to it in time)
    return async () => {
      if (mk) { await xkb("m"); await xkb("exp", "-m"); await xkb("ma", "60", "16", "40", "30", "0"); }
      if (sl) await xkb("sl", slD);
      if (bo) await xkb("bo", boD);
      if (sl || bo) await xkb("exp", ...(sl ? ["-sl"] : []), ...(bo ? ["-bo"] : []));
      if (rep) await run("xset", ["r", "rate", rep[1], rep[2]], 4000);
    };
  };
  // one keyboard, or several: the first is the main one; Alt + Shift goes round them
  const base = api["POST /keyboard"];
  api["POST /keyboard"] = async (b) => {
    const L = [...new Set((Array.isArray(b.layouts) ? b.layouts : [b.layout]).map(String))].filter(ok).slice(0, 4);
    if (!L.length) throw new Error("Unknown keyboard layout.");
    layouts = L; group = 0; tries = 0; { const o = clean(b.options); if (o) opts = o; }
    if (FAKE) { if (base) await base.call(api, { layout: L[0] }); event({ kb: { group, layouts } }); return { ok: true, layouts }; } // (the pretend computer keeps the main one, as before)
    const lay = L.map((k) => k.split("-")[0]).join(","), vars = L.map((k) => k.split("-")[1] || "").join(",");
    const args = ["-layout", lay, ...(vars.replace(/,/g, "") ? ["-variant", vars] : []), "-option", "", ...(L.length > 1 ? ["-option", "grp:alt_shift_toggle"] : []), ...opts.flatMap((o) => ["-option", o])];
    const back = await keepKeys(), r = await run("setxkbmap", args, 6000); await back(); if (!r.ok) throw new Error("That keyboard layout couldn't be set.");
    stopWatch(); watch(); event({ kb: { group, layouts } });
    return { ok: true, layouts };
  };
  api["POST /keyboard/options"] = async (b) => {
    const o = clean(b.options); if (!o) throw new Error("Pick what the keys should do.");
    opts = o; if (Array.isArray(b.layouts)) { const L = b.layouts.map(String).filter(ok).slice(0, 4); if (L.length) layouts = L; }
    if (FAKE) { event({ kb: { group, layouts, options: opts } }); return { ok: true, options: opts }; }
    const lay = layouts.map((k) => k.split("-")[0]).join(","), vars = layouts.map((k) => k.split("-")[1] || "").join(",");
    const back = await keepKeys(), r = await run("setxkbmap", ["-layout", lay, ...(vars.replace(/,/g, "") ? ["-variant", vars] : []), "-option", "", ...(layouts.length > 1 ? ["-option", "grp:alt_shift_toggle"] : []), ...opts.flatMap((x) => ["-option", x])], 6000); await back();
    if (!r.ok) throw new Error("The keys couldn't be changed.");
    stopWatch(); watch(); return { ok: true, options: opts };
  };
  api["GET /keyboard"] = async () => ({ layouts, group, options: opts, ...(why ? { why: why.trim().split("\n").pop().slice(0, 120) } : {}) });
  api["POST /keyboard/group"] = async (b) => {
    const g = Math.round(+b.group); if (!(g >= 0 && g < layouts.length)) throw new Error("That keyboard isn't added.");
    if (FAKE) { group = g; event({ kb: { group, layouts } }); return { ok: true, group }; }
    if (!w) watch(); if (!w) throw new Error("The keyboard couldn't be changed.");
    // 5.0.0: wait for the watcher to start (it can take a few seconds on a slow computer), then for the change
    for (let i = 0; i < 40 && w && !heard; i++) await sleep(150);
    if (!w || !heard) throw new Error("The keyboard couldn't be changed." + (why ? " (" + why.trim().split("\n").pop().slice(0, 120) + ")" : ""));
    w.stdin.write(g + "\n");
    for (let i = 0; i < 20 && group !== g; i++) await sleep(100);
    return { ok: group === g, group };
  };
  if (FAKE) api["POST /fake/kbgroup"] = async (b) => { group = Math.max(0, Math.min(layouts.length - 1, Math.round(+b.group) || 0)); event({ kb: { group, layouts } }); return { ok: true }; };
};
