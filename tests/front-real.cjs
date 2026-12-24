// The checks of front-real.sh.
const { spawn } = require("child_process");
(async () => {
  const X = await require("./real-lib.cjs")(1200000), { ok, sh, until, active, at, ev, S, app, shot, front, frameOf, wait } = X, part = async (name, f) => { console.log("-- " + name); try { await f(); } catch (e) { ok(false, name + ": " + e.message); } };
  const nums = (t) => t.split("\n").filter(Boolean).map((x) => +x || parseInt(x, 16)), web = () => nums(sh("wmctrl -lx | grep NebuluxWeb | cut -d' ' -f1")), later = (ms, cmd) => spawn("bash", ["-c", "sleep " + ms / 1000 + "; " + cmd], { detached: true, stdio: "ignore" }).unref();
  const there = (id) => active() === id && at(300, 330) === frameOf(id), webThere = () => web().some(there), stays = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (!f()) return false; await wait(200); } return true; };
  const clean = async () => { await ev(() => { NX.closeAll(true); if (NX.shell) NX.shell.closeFlyouts(); }); await wait(300); }, desk = async () => { await clean(); await ev(() => NX.api("POST", "/windows/hide-all", {})); await until(() => active() === S, 3000); await wait(900); };
  const rows = async (name, L, f) => { const bad = []; for (const x of L) { const r = await f(x); if (r) { bad.push([x, r]); shot("front-" + name.replace(/\W+/g, "-") + "-" + x); } } ok(!bad.length, name + " (" + L.length + " times)", bad); }, how = () => ({ active: active(), S, app, web: web(), drawn: at(300, 330) });
  const openWeb = () => ev(() => { NX.open("google", { url: "https://nebuluxai.com/" }); }), used = () => sh("xprop -id " + S + " _NET_WM_USER_TIME");
  await part("the browser", async () => { await desk(); await openWeb(); ok(await until(webThere, 25000), "it opens in front", how()); await wait(2500); ok(webThere(), "and stays there", how()); });
  // something else takes the front in that moment (nobody clicked or typed)
  await part("something else takes the front", async () => {
    for (const [from, to] of [["from the desktop", desk], ["over a program", async () => { await clean(); await front(); }]]) await rows("a web address, " + from, [0, 40, 90, 160, 240, 330, 420], async (ms) => { await to(); await openWeb(); if (!(await until(webThere, 6000))) return ["never", how()]; later(ms, "xdotool windowactivate " + S); await wait(ms + 250); if (!(await until(webThere, 3000))) return ["lost", how()]; return (await stays(webThere, 1500)) ? "" : ["again", how()]; });
    await rows("the desktop is drawn over it", [40, 160, 330], async (ms) => { await desk(); await openWeb(); if (!(await until(webThere, 6000))) return ["never", how()]; later(ms, "xdotool windowraise " + S); await wait(ms + 250); return (await until(webThere, 3000)) ? "" : ["lost", how()]; });
    await rows("a window picked with Alt + Tab or Task View", [0, 90, 240, 400], async (ms) => { await desk(); await ev((id) => NX.realFocus(id), app); if (!(await until(() => there(app), 4000))) return ["never", how()]; later(ms, "xdotool windowactivate " + S); await wait(ms + 250); return (await until(() => there(app), 3000)) && (await stays(() => there(app), 1200)) ? "" : ["lost", how()]; });
    await rows("the browser's icon on the taskbar", [40, 240, 400], async (ms) => { await desk(); await ev(() => NX.browserToggle()); if (!(await until(webThere, 4000))) return ["never", how()]; later(ms, "xdotool windowactivate " + S); await wait(ms + 250); return (await until(webThere, 3000)) ? "" : ["lost", how()]; });
  });
  // what you do right after it wins
  await part("what you choose wins", async () => {
    const WHEN = [60, 160, 300, 450, 650], box = (sel) => ev((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
    let noted = 0; const u0 = used(), [tx, ty] = await box("#tb-apps [data-app=settings]"); await desk(); at(tx, ty); sh("xdotool click 1"); await wait(600); ok(used() !== u0 && /= \d+/.test(used()), "the time of a click in Nebulux OS can be read", [u0, used()]);
    await rows("a click on the taskbar", WHEN, async (ms) => { await desk(); const [x, y] = await box("#tb-apps [data-app=settings]"); await openWeb(); if (!(await until(webThere, 6000))) return ["never", how()]; await wait(ms); at(x, y); const b4 = used(); sh("xdotool click 1"); await wait(1900); if (used() === b4) noted++; const w = await ev(() => { const w = NX.wins.get("settings"); return w ? (w.min ? "minimized" : "open") : "none"; }); return active() === S && w === "open" ? "" : [w, how()]; });
    ok(!noted, "a click in Nebulux OS is noted, also when a program was in front until then", noted);
    await rows("another program", WHEN, async (ms) => { await desk(); await openWeb(); if (!(await until(webThere, 6000))) return ["never", how()]; await wait(ms); sh("wmctrl -i -a " + app); await wait(1500); return active() === app ? "" : how(); });
    await rows("putting it away", WHEN, async (ms) => { await desk(); await openWeb(); if (!(await until(webThere, 6000))) return ["never", how()]; await wait(ms); const id = active(); sh("xdotool windowminimize " + id); await wait(1700); return active() === S && /_HIDDEN/.test(sh("xprop -id " + id + " _NET_WM_STATE")) ? "" : how(); });
    await rows("Start", WHEN, async (ms) => { await desk(); await openWeb(); if (!(await until(webThere, 6000))) return ["never", how()]; await wait(ms); X.key("Super_L"); await wait(1500); const o = await ev(() => !document.getElementById("start").hidden); const r = o && active() === S ? "" : [o, how()]; await ev(() => NX.shell.closeFlyouts()); await wait(500); return r; });
    await rows("closing it", [100, 400], async (ms) => { await desk(); await openWeb(); if (!(await until(webThere, 25000))) return ["never", how()]; await wait(ms); for (const id of web()) sh("wmctrl -i -c " + id); await wait(2500); return active() === S && !web().length ? "" : how(); });
  });
  console.log("     asked again:\n" + sh("grep 'it took more than once' \"$OUT/helper.log\" | cut -c12-140 | tail -60"));
  const often = sh("grep -c 'it took more.* asked=[3-9]' \"$OUT/helper.log\"") || "0"; ok(often === "0", "nothing had to be asked for more than twice", often);
  X.end();
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
