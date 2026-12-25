// The checks of wants-real.sh.
(async () => {
  const X = await require("./real-lib.cjs")(900000), { ok, sh, until, active, ev, app, front, types, shot, wait } = X;
  const lit = () => ev(() => [...document.querySelectorAll("#tb-apps .tb-app.wants")].map((b) => b.dataset.app).join()), all = () => ev(() => [...document.querySelectorAll("#tb-apps .tb-app")].map((b) => b.dataset.app + ":" + b.className).join(" | ")), state = (id) => sh("xprop -id " + id + " _NET_WM_STATE");
  await ev(() => { NX.xwatch = true; NX.nativeCheck(); }); // (programs that Nebulux OS doesn't know have a button on the taskbar too, once one was opened)
  await front(); ok((await types()) && (await lit()) === "", "nothing on the taskbar is lit", await lit());
  // rings: a program with a bell. n: its name, and what kind of program it says it is
  const rings = (n, kind) => X.program("xterm", ["-title", n, ...(kind ? ["-class", kind] : []), "-geometry", "60x10+300+250", "-xrm", "*bellIsUrgent: true", "-e", "bash", "-c", "while :; do if [ -f /tmp/ring-" + n + " ]; then rm -f /tmp/ring-" + n + "; printf '\\a'; fi; sleep .2; done"], " " + n + "$"), button = (id) => ev((id) => document.querySelector('#tb-apps .tb-app[data-app="' + id + '"]').click(), id);
  for (const [n, kind, what] of [["BACK", "", "a second window of the same program"], ["OTHER", "Backer", "another program"]]) {
    const w = await rings(n, kind); ok(!!w, "(" + what + ")"); await wait(1500); await front(); ok(await until(() => active() === app, 3000), "(it's behind the first one)", active()); await wait(700); ok((await lit()) === "", "nothing is lit yet", [await lit(), state(w)]);
    const t = Date.now(); sh("touch /tmp/ring-" + n); ok(await until(async () => (await lit()) !== "", 4000), "it rings its bell: its button on the taskbar lights up", [await all(), state(w)]); console.log("     after " + (Date.now() - t) + " ms: " + (await lit())); await wait(500); shot("wants-" + n); ok(active() === app && (await types(1500)), "what you type still goes to the program in front", active());
    ok(await until(async () => !!(await lit()), 1000) && (await ev(() => NX.realRefresh().then(() => 1))) && !!(await lit()), "looking again doesn't put it out"); await button(await lit()); ok(await until(() => active() === w, 4000), "a click on it brings that window in front", [active(), w]); ok(await until(async () => (await lit()) === "", 3000), "and it isn't lit any more", [await lit(), state(w)]);
  }
  // the first program, which is in the back now
  sh("wmctrl -i -r " + app + " -b add,demands_attention"); ok(await until(async () => (await lit()) !== "", 4000), "the first program can light up too", [await all(), state(app)]); await front(); ok(await until(async () => (await lit()) === "", 3000), "until it's in front", await lit());
  // one that's put away
  const w = sh("wmctrl -l | grep ' OTHER$' | cut -d' ' -f1"); sh("xdotool windowminimize " + parseInt(w, 16)); await wait(600); sh("touch /tmp/ring-OTHER"); ok(await until(async () => (await lit()) !== "", 4000), "a program that was put away lights up", [await all(), state(w)]); await button(await lit()); ok(await until(() => active() === parseInt(w, 16), 4000), "and a click brings it back", [active(), parseInt(w, 16)]); ok(await until(async () => (await lit()) === "", 3000), "not lit any more"); X.end();
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
