// The checks of wm-real.sh.
(async () => {
  const X = await require("./real-lib.cjs")(1700000), { ok, sh, until, active, key, ev, app, shot, types, front, wait } = X, N = +process.env.TIMES || 40, bad = [];
  const shut = () => ev(() => document.getElementById("start").hidden), tap = async () => { key("Super_L"); const o = await until(async () => !(await shut()), 1500); if (o) { await wait(150); key("Super_L"); if (!(await until(shut, 1500))) await ev(() => NX.closeFlyouts && NX.closeFlyouts()); } return o; };
  const vol = async () => { const v = await ev(() => +NX.prefs().volume || 0); key(v > 50 ? "XF86AudioLowerVolume" : "XF86AudioRaiseVolume"); return until(async () => (await ev(() => +NX.prefs().volume || 0)) !== v, 1500); };
  const eye = require("../system/helper/xlink.js")({}), how = async () => ({ active: active(), app, S: X.S, held: await eye.held(), ptr: await eye.pointer(), page: await ev(() => ({ front: NX.xfront, start: !document.getElementById("start").hidden, focus: document.hasFocus() })), ob: sh("pgrep -af openbox | cut -c1-110").split("\n"), wm: sh("xprop -root _NET_SUPPORTING_WM_CHECK | tail -1"), byHand: await (async () => { sh("/usr/local/bin/nebulux-key start"); const o = await until(async () => !(await shut()), 1500); if (o) { sh("/usr/local/bin/nebulux-key start"); await until(shut, 1500); } return o; })(), log: sh("tail -4 /tmp/ob-all.log").split("\n") });
  await front(); ok(await types(), "typing goes to the program"); ok((await tap()) && (await vol()), "the shortcuts work at first"); const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const v = (await ev(() => NX.prefs().layout)) === "mac" ? "win" : "mac"; await ev((v) => NX.setPref("layout", v), v); await wait([1200, 300, 2500, 700, 60][i % 5]); if (i % 2) await front();
    const t0q = await types(1500), a = await tap(), t1q = await types(2500), b = await vol(), t = await types(1500); if (a && b && t && t0q && t1q) continue;
    const r = { i, at: Date.now() - t0, layout: v, "typing before": t0q, start: a, "typing after": t1q, volume: b, typing: t, ...(await how()) }; await wait(1500); r.later = [await tap(), await vol()]; await wait(5000); r.muchLater = [await tap(), await vol()]; if (!r.muchLater[0]) { sh("pkill -USR2 -x openbox"); await wait(1500); r.again = [await tap(), await vol()]; } bad.push(r); console.log("     " + JSON.stringify(r)); shot("bad-" + i); if (bad.length > 5) break; await front();
  }
  ok(!bad.length, `after ${N} changes of the taskbar the shortcuts work every time`, bad.length + " times not"); X.end();
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
