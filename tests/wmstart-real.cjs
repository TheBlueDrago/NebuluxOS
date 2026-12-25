// The checks of wmstart-real.sh. (A test of its own: after six new starts within ten minutes the window manager is only started once a minute.)
(async () => {
  const X = await require("./real-lib.cjs")(900000), { ok, sh, until, key, ev, types, front, wait } = X, part = async (name, f) => { console.log("-- " + name); try { await f(); } catch (e) { ok(false, name + ": " + e.message); } }, how = X.chain;
  const shut = () => ev(() => document.getElementById("start").hidden), tap = async () => { await wait(260); key("Super_L"); const o = await until(async () => !(await shut()), 1500); if (o) { await wait(150); key("Super_L"); if (!(await until(shut, 1500))) await ev(() => NX.closeFlyouts && NX.closeFlyouts()); } return o; };
  await front(); ok((await types()) && (await tap()), "typing and the shortcuts work at first");
  // slow to start: its window is there at once, its shortcuts only 17 seconds later. It was taken for one without shortcuts and started again in
  // the middle of that, which made it slower still (2 of 14 starts on one very slow computer)
  const pid = () => sh("pgrep -f '^/usr/bin/openbox' | tail -1"), slowStart = async (secs) => { await front(); sh("echo " + secs + " > /tmp/ob-slow; pkill -9 -x openbox"); await until(() => pid() && /window id # 0x/.test(sh("xprop -root _NET_SUPPORTING_WM_CHECK")) && /late/.test(sh("pgrep -af openbox")), 15000); sh("rm -f /tmp/ob-slow"); return pid(); };
  await part("it starts slowly", async () => { const id = await slowStart(17); ok(id && !(await tap()), "(it's there, and has no shortcuts yet)", [id, sh("pgrep -af openbox")]); await wait(24000); ok(pid() === id, "a window manager that takes 17 seconds until it's ready is left alone", [id, pid()]); await front(); ok((await types(2500)) && (await tap()), "then typing and the shortcuts work", await how()); });
  // and one that never gets ready makes room for the next: that one waits 15 seconds for it and gives up then, and both were gone in the end
  await part("it never gets ready", async () => { const id = await slowStart(150), t = Date.now(); let s = 0; while (!s && Date.now() - t < 70000) { await wait(2000); if (pid() !== id && (await tap())) s = Math.round((Date.now() - t) / 1000); } ok(s, "another one takes over", s ? s + " seconds" : [id, sh("pgrep -af openbox"), await how()]); console.log("     after " + s + " seconds"); await front(); ok((await types(2500)) && (await tap()), "and typing and the shortcuts work", await how()); });
  X.end();
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
