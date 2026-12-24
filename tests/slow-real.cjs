// The checks of slow-real.sh.
(async () => {
  const X = await require("./real-lib.cjs")(1500000), { ok, sh, until, active, at, ev, shot, frameOf, wait, S } = X, fs = require("fs"), N = +process.env.TIMES || 30, CPU = process.env.CPU || "50000";
  const id = (name) => parseInt(sh("wmctrl -lx | grep -i -- '" + name + "' | tail -1 | cut -d' ' -f1"), 16) || 0, tap = () => { sh("xdotool keydown Super_L; sleep 0.1; xdotool keyup Super_L"); }, type = (t) => sh("xdotool type --delay 90 '" + t + "'");
  const box = () => ev(() => { const s = document.getElementById("start"), i = s.querySelector("input"); return { open: !s.hidden, text: i ? i.value : null, focus: document.hasFocus(), in: document.activeElement === i, front: NX.xfront, me: !!NX.me }; }), keys = () => fs.readFileSync("/tmp/webkeys", "utf8").split("\n").length;
  const front = (w) => { const a = active(); return !!w && a === w && at(300, 330) === frameOf(w); }, state = async () => ({ active: active(), focus: +sh("xdotool getwindowfocus -f"), shell: S, tube: id("youtube"), web: id("nebuluxweb"), top: at(300, 330), box: await box() });
  sh("pkill xterm"); await ev(() => { NX.closeAll(true); }); await wait(800);
  // (Google and web addresses open in the web browser, not as an app of their own)
  await ev(() => { NX.open("google"); }); ok(await until(() => id("nebuluxweb"), 25000), "Google opens", sh("wmctrl -lx")); await wait(2500); await ev(() => NX.webAppOpen("youtube")); ok(await until(() => id("youtube"), 25000), "a web app opens", sh("wmctrl -lx")); await wait(3000); console.log("     " + sh("wmctrl -lx").replace(/\n/g, " | "));
  sh(`sudo mkdir -p /sys/fs/cgroup/nxslow; echo '${CPU} 100000' | sudo tee /sys/fs/cgroup/nxslow/cpu.max; for x in $(pgrep -f 'Xorg|openbox|nebulux-helper|chrome'); do echo $x | sudo tee /sys/fs/cgroup/nxslow/cgroup.procs; done`); console.log("     slow:", sh("cat /sys/fs/cgroup/nxslow/cpu.max; wc -l < /sys/fs/cgroup/nxslow/cgroup.procs").replace(/\n/g, ", ")); await wait(2000);
  const bad = { typed: [], address: [], store: [] }, slow = [];
  const say = async (what, i, x) => { const r = { i, ...x, ...(await state()) }; bad[what].push(r); console.log("     " + Date.now() % 1e6 + " " + what + ": " + JSON.stringify(r)); shot(what + "-" + i); };
  for (let i = 0; i < N && bad.typed.length + bad.address.length < 8; i++) {
    const tube = id("youtube"); sh("wmctrl -i -a " + tube); await until(() => front(tube), 6000); await wait([400, 1500, 3000, 60, 800][i % 5]); let k = keys(); const t = Date.now();
    tap(); await wait([2000, 2000, 1500, 2000, 2600][i % 5]); type("nebulux arcade"); await until(async () => (await box()).text === "nebulux arcade", 1500); let b = await box(); if (!b.open || b.text !== "nebulux arcade") { await say("typed", i, { step: 1, took: Date.now() - t, "went to the app": keys() - k }); }
    if (b.open) { sh("xdotool key Return"); if (b.text === "nebulux arcade" && !(await until(() => ev(() => NX.wins.has("store")), 8000))) await say("store", i, {}); } await wait(2500);
    k = keys(); tap(); await wait(2000); type("nebuluxai.com"); await until(async () => (await box()).text === "nebuluxai.com", 1500); b = await box(); if (!b.open || b.text !== "nebuluxai.com") await say("typed", i, { step: 2, "went to the app": keys() - k }); else { await wait(1500); const g = id("nebuluxweb"), t1 = Date.now(); sh("xdotool key Return"); const came = await until(() => front(g), 9000); slow.push(Date.now() - t1); let stays = came; for (let j = 0; stays && j < 8; j++) { await wait(250); stays = front(g); } if (!stays) await say("address", i, { came }); }
    await ev(() => { NX.closeAll(true); if (NX.shell) NX.shell.closeFlyouts(); }); await wait(1200);
  }
  console.log("     the browser came in front after " + slow.join(", ") + " ms"); ok(!bad.typed.length, "what you type in Start arrives there, " + N + " times", bad.typed.length + " times not"); ok(!bad.store.length, "and Enter opens the app", bad.store.length); ok(!bad.address.length, "a web address opens the browser in front, " + N + " times", bad.address.length + " times not");
  X.end();
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
