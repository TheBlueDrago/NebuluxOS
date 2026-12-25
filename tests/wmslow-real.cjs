// The checks of wmslow-real.sh.
(async () => {
  const X = await require("./real-lib.cjs")(1500000), { ok, sh, until, active, key, ev, app, shot, types, front, wait } = X, part = async (name, f) => { console.log("-- " + name); try { await f(); } catch (e) { ok(false, name + ": " + e.message); } };
  const shut = () => ev(() => document.getElementById("start").hidden), tap = async () => { await wait(260); key("Super_L"); const o = await until(async () => !(await shut()), 1500); if (o) { await wait(150); key("Super_L"); if (!(await until(shut, 1500))) await ev(() => NX.closeFlyouts && NX.closeFlyouts()); } return o; }; // (right after another shortcut the Nebulux key alone does nothing: that's how Nebulux + E doesn't open Start)
  const how = X.chain;
  const framed = () => { const f = X.frameOf(app); return !!f && f !== app; };
  await front(); ok(await types(), "typing goes to the program"); ok(await tap(), "the shortcuts work at first");
  // slower still: some answers come after this program stopped waiting for them. That isn't "there's no window manager": it was started again
  // in 5 of 14 starts on one very busy computer, and once the desktop came in front of the website that had just opened
  const slowly = (stop, secs) => sh("(sudo bash -c 'e=$((SECONDS+" + secs + ")); while [ $SECONDS -lt $e ]; do pkill -STOP -x Xorg; sleep " + stop + "; pkill -CONT -x Xorg; sleep .06; done; pkill -CONT -x Xorg' >/dev/null 2>&1 &)");
  await part("a display that hardly answers", async () => { await front(); const id = sh("pgrep -x openbox | tail -1"); slowly(1.6, 100); await wait(104000); const now = sh("pgrep -x openbox | tail -1"); ok(now === id, "the window manager is left alone there too", [id, now]); await wait(1500); ok(active() === app, "and the program is still in front", [active(), X.S]); await front(); ok((await types(2500)) && (await tap()), "typing and the shortcuts work afterwards", await how()); });
  await part("it stops while the display hardly answers", async () => { const bad = [];
    for (let i = 0; i < 5; i++) { await front(); const id = sh("pgrep -x openbox | tail -1"); slowly([0.5, 0.9, 1.3][i % 3], 36); await wait(2500); sh("pkill -9 -x openbox"); await wait(38000); const now = sh("pgrep -x openbox | tail -1"), a = active(), t = now && now !== id && a === app && (await types(2500)); if (!t) { bad.push({ i, wm: [id, now], active: a, app, desktop: X.S, framed: framed() }); console.log("     " + JSON.stringify(bad[bad.length - 1])); shot("slow-" + i); if (!now) await wait(15000); } }
    ok(!bad.length, "it's there again, and the program you use has the keyboard, 5 times", bad.length + " times not"); await front(); });
  X.end();
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
