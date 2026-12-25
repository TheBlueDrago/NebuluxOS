// Nebulux OS system helper: the window manager (title bars, moving windows, and the keyboard shortcuts that work in every program).
//  - An update brings its own setup for it, so a USB made with an older Nebulux OS gets new shortcuts too.
//  - It keeps room free for the taskbar: 48 pixels were set for every screen, so at 150 or 200 percent a maximized app
//    covered part of the taskbar. Nebulux OS says how much its bars take up (4.8.9).
//  - 5.1: its settings change one at a time, and the file is replaced in one go. Before, it could be read while it was
//    being written, and then there were no shortcuts any more.
//  - 5.1: it's looked after. When it stops, hangs, or doesn't have its shortcuts, it's started again within seconds. Before,
//    only a restart of the computer helped. Programs stay open, and the one you're using keeps the keyboard.
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), { spawn } = require("child_process"), wait = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = ({ run, HOME, wins, margins, activeId, shellFocus, titlebar }) => {
  const OWN = path.join(HOME, ".config", "nebulux-openbox.xml"), base = path.resolve(__dirname, ".."), upd = /nebulux-update/.test(base), SYSTEM = (!upd && process.env.NX_WM) || "/etc/nebulux/openbox.xml";
  const src = upd ? path.join(base, "wm", "openbox.xml") : SYSTEM, key = upd ? path.join(base, "wm", "nebulux-key") : "/usr/local/bin/nebulux-key";
  const put = (f, data) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".new", data); fs.renameSync(f + ".new", f); };
  // the settings for this taskbar ("": there are none, so the ones on the USB stay)
  const build = () => {
    if (!fs.existsSync(src) || (upd && !fs.existsSync(key))) return ""; if (upd) fs.chmodSync(key, 0o755);
    const m = margins(), xml = fs.readFileSync(src, "utf8").split("/usr/local/bin/nebulux-key").join(key).replace(/<margins><top>0<\/top><bottom>48<\/bottom>/, "<margins><top>" + m.top + "</top><bottom>" + m.bottom + "</bottom>");
    return /<openbox_config/.test(xml) ? xml : "";
  };
  // the update's title bar look goes in ~/.themes (found before the USB's own copy), and so does a bigger one for a bigger display
  // scale (5.1); answers whether something is new
  const theme = () => {
    const own = path.join(base, "wm", "themes", "Nebulux", "openbox-3"), has = fs.existsSync(path.join(own, "themerc")), from = has ? own : "/usr/share/themes/Nebulux/openbox-3", to = path.join(HOME, ".themes", "Nebulux", "openbox-3"), big = titlebar(); let news = false;
    if (!fs.existsSync(path.join(from, "themerc")) || (!has && !big && !fs.existsSync(to))) return false;
    for (const n of fs.readdirSync(from)) { let a = fs.readFileSync(path.join(from, n)); const t = path.join(to, n), b = big && big[n]; if (b) a = Buffer.from(typeof b === "function" ? b(a.toString()) : b); if (!fs.existsSync(t) || !fs.readFileSync(t).equals(a)) { put(t, a); news = true; } } return news;
  };
  // it takes its shortcuts last of all, also when it reads its settings again: it isn't ready before that
  const ready = async (ms) => { for (const end = mono() + ms; keys && (await wins.metaTaken()) === false && mono() < end; ) { wins.calm(9000); await wait(60); } };
  // starts it (again) with this file, and waits until it's ready. The program you're using keeps the keyboard (what was in use is
  // asked from what was seen last: nobody is in front any more when it stopped. While the screen is locked it's Nebulux OS).
  const start = async (file) => {
    const was = wins.isLocked() ? 0 : wins.last() || (await activeId().catch(() => 0)); wins.calm(9000); let old = null, up = 0; for (let i = 0; i < 3 && old === null; i++) old = await wins.wm();
    // (the new one waits until the one before is gone, 15 seconds at most. On a very slow computer that wasn't enough: the new one gave up, and
    // then the old one went too, so there was none. Now the old one has to go then, and it's started again.)
    for (let n = 0; n < 3 && !up; n++) {
      let out = false; const t0 = mono(); const p = spawn("openbox", ["--replace", "--config-file", file], { detached: true, stdio: "ignore" }), over = () => { out = true; }; p.on("error", over); p.on("exit", over); p.unref();
      for (let end = mono() + 45000, un = 0; !up && !out && mono() < end; ) { wins.calm(9000); await wait(50); const id = await wins.wm(); if (id && id !== old) up = id; else if (id === null && !wins.linked() && ++un > 3) up = -1; }
      if (out && !up) { if (mono() - t0 > 12000) await run("pkill", ["-9", "-x", "openbox"], 3000); await wait(300); }
    }
    if (!up) return; await ready(15000);
    // (a busy computer gets more time for each step; and in the end it's looked whether somebody has the keyboard, see wins.js)
    const more = Math.min(lag, 700) * 8, has = async (ms) => { for (const end = mono() + ms; ; await wait(60)) { if ((await activeId().catch(() => 0)) === was) return true; if (mono() > end) return false; } }; await wait(120);
    for (let i = 0; was && i < 3; i++) { await run("wmctrl", ["-i", "-a", "0x" + (+was).toString(16)], 3000); await wait(120); if (await has(more)) break; }
    if (!was) await shellFocus(); wins.calm(400 + more); setTimeout(() => wins.nobody(), 480 + more).unref();
  };
  const running = async () => ((await run("pgrep", ["-af", "openbox"], 3000)).out || "").includes(OWN);
  // fresh: the settings are written again and it's started again, whatever there is
  const change = async (fresh) => {
    const m = margins(), used = !fresh && (await running()), xml = build(), news = theme(); if (!xml || (!upd && !used && m.top === 0 && m.bottom === 48 && !titlebar())) { if (fresh || news) await start(SYSTEM); return; }
    const same = !fresh && !news && fs.existsSync(OWN) && fs.readFileSync(OWN, "utf8") === xml; if (!same) put(OWN, xml);
    if (!used) await start(OWN); else if (!same) { await run("pkill", ["-USR2", "-x", "openbox"], 3000); told = mono(); await wait(150); await ready(15000); } // (it reads its settings again)
  };
  // one after another
  // (going: while it's being started or changed, nobody looks whether it's all right. It was started again in the middle of its start on one
  // very slow computer, and that made it slower still.)
  let line = Promise.resolve(), going = 0, told = -1e9; const apply = (fresh) => { going++; const r = line.then(() => change(fresh)).catch((e) => { console.error("window manager: " + e.message); /* the setup it has stays */ }).then(() => { going--; }); line = r; return r.then(() => { setTimeout(look, 1200).unref(); }); };

  // Is it there, does it have the Nebulux key, and (every third time) does it still answer? (null: that can't be known here)
  // (lag: how long the display takes for two short questions. On a busy computer everything takes longer, the window manager too: it was
  // taken for one that hangs once, with every question taking a third of a second. So it gets half a minute there.)
  // (two different reasons, one after the other, are only a busy moment: each counts from the start.)
  let bad = 0, why = "", busy = false, keys = true, again = [], turn = 0, hung = false, lag = 0; const good = async () => { hung = false; const t0 = mono(), id = await wins.wm(); lag = Math.max(lag * .7, mono() - t0); if (id === null) return true; if (!id || (keys && (await wins.metaTaken()) === false)) return false; if (bad || ++turn % 3 === 0) hung = (await wins.answers(2500)) === false; return !hung; };
  // one that was only just started gets time to load (a slow USB drive), and so does one that just reads its settings again (told). It takes its
  // shortcuts first and the windows after that: when it has the windows and no shortcuts, it won't get them any more.
  const young = async () => { const L = ((await run("ps", ["-o", "etimes=", "-C", "openbox"], 3000)).out || "").split("\n").map((x) => parseInt(x, 10)).filter((x) => x >= 0); return L.length > 0 && Math.min(...L) < (lag > 60 ? 30 : 20); };
  async function look() {
    if (busy || going) return; busy = true;
    try {
      if (await good()) { bad = 0; return; } { const w = hung ? "hung" : "none"; if (w !== why) bad = 0; why = w; } if (++bad < (hung && lag > 60 ? 10 : 3)) { setTimeout(look, 600).unref(); return; } // (it may just be reading its settings again)
      const there = await wins.wm(); if (there === null || going) return; // (null: no answer now, so the next time)
      const has = there && !hung ? await wins.framed() : null; if (there && !hung ? mono() - told < 15000 || (has !== true && (await young())) : !there && (await young())) return;
      const now = mono(); again = again.filter((t) => now - t < 600000); if (again.length > 5 && now - again[again.length - 1] < 60000) return; // it keeps happening: not all the time
      const stuck = !!there && (hung || has === false); again.push(now); console.error(new Date().toISOString() + " the window manager " + (!there ? "stopped" : hung ? "didn't answer" : stuck ? "never got ready" : "had no shortcuts") + "; starting it again (" + again.length + " in 10 minutes)"); fs.appendFile("/dev/ttyS0", "NEBULUX-WM " + (!there ? "gone" : hung ? "hung" : stuck ? "slow" : "keys") + "\n", () => {}); // (the boot test reads it)
      if (stuck) { await run("pkill", ["-9", "-x", "openbox"], 3000); await wait(200); } // (it wouldn't make room for the next one)
      const r = line.then(() => change(true)).catch(() => {}); line = r; await r; bad = 0; await wait(700);
      if (there && !stuck) { let has = null; for (let i = 0; i < 12 && (has = await wins.metaTaken()) === false; i++) await wait(500); if (has === false && (await wins.wm())) keys = false; } // (nobody has that key here, also when everything is right: only look whether it's there)
    } catch (e) { /* the next time */ } finally { busy = false; }
  }
  setTimeout(() => { look(); setInterval(look, 4000).unref(); }, 12000).unref(); wins.onWm(() => setTimeout(look, 250).unref()); // (the display says at once when it's gone)
  return { apply };
};
