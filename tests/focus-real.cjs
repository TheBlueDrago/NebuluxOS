// The checks of focus-real.sh: after a window opens and closes, whatever the moment, what you type goes to the desktop again.
require("./jump.cjs");
const puppeteer = require(process.env.PUPPETEER), { execFileSync, spawn } = require("child_process"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
const sh = (c) => { try { return execFileSync("bash", ["-c", c], { timeout: 15000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return (e.stdout || "").trim(); } };
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 5000)) { try { if (await f()) return true; } catch (e) { /* not yet */ } await wait(40); } return false; };
setTimeout(() => { console.log("FAIL it took too long"); process.exit(1); }, 900000).unref();
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null }), p = (await b.pages()).find((x) => /7777/.test(x.url())), ev = (f, ...a) => p.evaluate(f, ...a);
  await until(() => ev(() => !!document.querySelector("#oobe .ob-guestset, #oobe input[name=n]")), 15000); await ev(() => { const g = document.querySelector("#oobe .ob-guestset"); if (g) g.click(); }); await wait(300); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(3000);
  const S = sh("xdotool search --onlyvisible --name 'Nebulux OS' | tail -1"), active = () => +sh("xdotool getactivewindow") || 0; await ev(() => { NX.open("settings"); window.keys = 0; addEventListener("keydown", (e) => { if (e.key === "F24" || e.key === "Shift") window.keys++; }, true); });
  await wait(1500); sh("xdotool mousemove 640 300 click 1"); await wait(500); console.log("     the desktop's window", S, "active", active(), "|", sh("xdotool version"), "| getwindowclassname:", sh("xdotool getwindowclassname " + S + " 2>&1 | head -1"));
  const types = async () => { const n = await ev(() => window.keys); sh("xdotool key Shift_L"); return until(() => ev((n) => window.keys > n, n), 700); }; ok(await types(), "at first, keys reach the desktop");
  const lost = [], slow = [], all = []; let kept = 0; const N = +process.env.ROUNDS || 60;
  for (let i = 0; i < N; i++) {
    const kind = i % 4; // how: like the hardware report (killed when it's seen), closed by the window manager, killed a moment later, or Alt + F4
    await ev((CLIP) => NX.api("POST", "/files/play", { path: CLIP }).catch((e) => String(e)), process.env.HOME + "/Videos/clip.mp4").catch(() => {}); await until(() => /mpv/i.test(sh("wmctrl -lx")), 8000); if (kind === 2) await wait((i * 137) % 900); if (kind === 1) { await wait((i * 97) % 500); sh("wmctrl -lx | grep -i mpv | cut -d' ' -f1 | head -1 | xargs -r wmctrl -i -c"); } if (kind === 3) { await wait(500 + (i * 61) % 400); sh("xdotool key alt+F4"); await wait(150); } else sh("pkill -x mpv"); const t = Date.now();
    if (!(await until(() => !/mpv/i.test(sh("wmctrl -lx")), 5000)) && kind === 3) kept++; const back = await until(types, 5000), ms = Date.now() - t; if (back) all.push(ms); if (back && ms > 1500) slow.push(ms); if (kind === 3) sh("pkill -x mpv");
    if (!back) { const f = sh("xdotool getwindowfocus"); lost.push({ i, kind, active: active(), focus: f, name: sh("xdotool getwindowname " + f), cls: sh("xprop -id " + f + " WM_CLASS _NET_WM_WINDOW_TYPE | tr '\\n' ' '"), root: sh("xprop -root _NET_ACTIVE_WINDOW") }); if (lost.length < 4) console.log("     round " + i + " (" + kind + "): the keyboard is lost " + JSON.stringify(lost[lost.length - 1])); sh("xdotool mousemove 640 300 click 1"); await wait(700); }
  }
  console.log("     " + (N - lost.length) + " of " + N + " times the keyboard was back, after " + (all.sort((a, b) => a - b)[all.length >> 1] || "-") + " ms in the middle, " + (all[all.length - 1] || "-") + " ms at most; slow ones: " + JSON.stringify(slow)); ok(!lost.length, "after a video opens and closes, what you type goes to the desktop again", lost.length + " of " + N);
  ok(!kept, "Alt + F4 closes the video in front", kept + " of " + (N >> 2) + " stayed open"); ok(await ev(() => NX.wins.has("settings") && !document.getElementById("nx-sd")), "and nothing else: Settings is still open behind it");
  // with another program still open, that one gets the keyboard, not the desktop
  spawn("xterm", ["-title", "OTHER", "-e", "sleep", "999"], { detached: true, stdio: "ignore" }).unref(); await until(() => /OTHER/.test(sh("wmctrl -l")), 8000); await wait(1200); const other = parseInt(sh("wmctrl -l | grep OTHER | cut -d' ' -f1"), 16);
  await ev((CLIP) => NX.api("POST", "/files/play", { path: CLIP }).catch(() => 0), process.env.HOME + "/Videos/clip.mp4"); await until(() => /mpv/i.test(sh("wmctrl -lx")), 8000); await wait(1200); sh("pkill -x mpv"); await wait(1500); ok(active() === other, "with another program still open, that one has the keyboard", [active(), other]);
  // and on the lock screen you can type your password
  sh("pkill -x xterm"); await wait(1200); await ev((CLIP) => NX.api("POST", "/files/play", { path: CLIP }).catch(() => 0), process.env.HOME + "/Videos/clip.mp4"); await ev(() => NX.shell.lockKeep()); await wait(2500); sh("pkill -x mpv"); await wait(1200); sh("xdotool key Shift_L"); await wait(400); sh("xdotool type nebula1"); await wait(700); sh("xdotool key Return"); ok(await until(() => ev(() => !!NX.me), 6000), "a video that closes while the screen is locked doesn't take the keyboard away");
  console.log(failed ? "FAIL " + failed + " failed" : "all good"); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
