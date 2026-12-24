// The checks of focus-real.sh: after a window opens and closes, whatever the moment, what you type goes to the desktop again.
const puppeteer = require(process.env.PUPPETEER), { execFileSync } = require("child_process"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
const sh = (c) => { try { return execFileSync("bash", ["-c", c], { timeout: 15000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return (e.stdout || "").trim(); } };
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 5000)) { try { if (await f()) return true; } catch (e) { /* not yet */ } await wait(40); } return false; };
setTimeout(() => { console.log("FAIL it took too long"); process.exit(1); }, 900000).unref();
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null }), p = (await b.pages()).find((x) => /7777/.test(x.url())), ev = (f, ...a) => p.evaluate(f, ...a);
  await until(() => ev(() => !!document.querySelector("#oobe .ob-guestset, #oobe input[name=n]")), 15000); await ev(() => { const g = document.querySelector("#oobe .ob-guestset"); if (g) g.click(); }); await wait(300); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(3000);
  const S = sh("xdotool search --onlyvisible --name 'Nebulux OS' | tail -1"), active = () => +sh("xdotool getactivewindow") || 0; await ev(() => { NX.open("settings"); window.keys = 0; addEventListener("keydown", (e) => { if (e.key === "F24" || e.key === "Shift") window.keys++; }, true); });
  await wait(1500); sh("xdotool mousemove 640 300 click 1"); await wait(500); console.log("     the desktop's window", S, "active", active());
  const types = async () => { const n = await ev(() => window.keys); sh("xdotool key Shift_L"); return until(() => ev((n) => window.keys > n, n), 700); }; ok(await types(), "at first, keys reach the desktop");
  const lost = [], slow = []; const N = +process.env.ROUNDS || 60;
  for (let i = 0; i < N; i++) {
    const kind = i % 3; // how: like the hardware report (killed when it's seen), closed by the window manager, or killed a moment later
    await ev((CLIP) => NX.api("POST", "/files/play", { path: CLIP }).catch((e) => String(e)), process.env.HOME + "/Videos/clip.mp4").catch(() => {}); await until(() => /mpv/i.test(sh("wmctrl -lx")), 8000); if (kind === 2) await wait((i * 137) % 900); if (kind === 1) { await wait((i * 97) % 500); sh("wmctrl -lx | grep -i mpv | cut -d' ' -f1 | head -1 | xargs -r wmctrl -i -c"); } sh("pkill -x mpv"); const t = Date.now();
    await until(() => !/mpv/i.test(sh("wmctrl -lx")), 5000); const back = await until(types, 5000), ms = Date.now() - t; if (back && ms > 1500) slow.push(ms);
    if (!back) { const f = sh("xdotool getwindowfocus"); lost.push({ i, kind, active: active(), focus: f, name: sh("xdotool getwindowname " + f), cls: sh("xprop -id " + f + " WM_CLASS _NET_WM_WINDOW_TYPE | tr '\\n' ' '"), root: sh("xprop -root _NET_ACTIVE_WINDOW") }); console.log("     round " + i + " (" + kind + "): the keyboard is lost " + JSON.stringify(lost[lost.length - 1])); sh("xdotool mousemove 640 300 click 1"); await wait(700); }
  }
  console.log("     " + (N - lost.length) + " of " + N + " times the keyboard was back; slow ones: " + JSON.stringify(slow)); ok(!lost.length, "after a video opens and closes, what you type goes to the desktop again", lost.length + " of " + N);
  console.log(failed ? "FAIL " + failed + " failed" : "all good"); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
