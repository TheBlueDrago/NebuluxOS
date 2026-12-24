// The checks of wm-real.sh.
(async () => {
  const X = await require("./real-lib.cjs")(1700000), { ok, sh, until, active, key, ev, app, shot, types, front, wait } = X, N = +process.env.TIMES || 30, part = async (name, f) => { console.log("-- " + name); try { await f(); } catch (e) { ok(false, name + ": " + e.message); } };
  const shut = () => ev(() => document.getElementById("start").hidden), tap = async () => { await wait(260); key("Super_L"); const o = await until(async () => !(await shut()), 1500); if (o) { await wait(150); key("Super_L"); if (!(await until(shut, 1500))) await ev(() => NX.closeFlyouts && NX.closeFlyouts()); } return o; }; // (right after another shortcut the Nebulux key alone does nothing: that's how Nebulux + E doesn't open Start)
  const vol = async () => { const v = await ev(() => +NX.prefs().volume || 0); key(v > 50 ? "XF86AudioLowerVolume" : "XF86AudioRaiseVolume"); return until(async () => (await ev(() => +NX.prefs().volume || 0)) !== v, 1500); };
  const how = X.chain;
  const framed = () => { const f = X.frameOf(app); return !!f && f !== app; }, post = (u, d) => ev((u, d) => NX.api("POST", u, d).catch((e) => ({ error: e.message })), u, d);
  await front(); ok(await types(), "typing goes to the program"); ok((await tap()) && (await vol()), "the shortcuts work at first");
  await part("the look of the taskbar changes", async () => { const bad = [];
    for (let i = 0; i < N; i++) {
      const v = (await ev(() => NX.prefs().layout)) === "mac" ? "win" : "mac"; await ev((v) => NX.setPref("layout", v), v); await wait([1200, 300, 2500, 700, 60][i % 5]); if (i % 2) await front();
      const t0 = await types(1500), a = await tap(), t1 = await types(2500), b = await vol(), t2 = await types(1500); if (a && b && t0 && t1 && t2) continue;
      const r = { i, layout: v, "typing before": t0, start: a, "typing after": t1, volume: b, typing: t2, ...(await how()) }; await wait(1500); r.later = [await tap(), await vol()]; bad.push(r); console.log("     " + JSON.stringify(r)); shot("bad-" + i); if (bad.length > 5) break; await front();
    }
    ok(!bad.length, `after ${N} changes the shortcuts and typing work every time`, bad.length + " times not"); if ((await ev(() => NX.prefs().layout)) === "mac") { await ev(() => NX.setPref("layout", "win")); await wait(1800); } await front(); });
  // the room it keeps free, changed many times in a moment (a screen that's plugged in, sizes, the taskbar)
  await part("its settings change many times at once", async () => { const bad = []; let n = 0;
    for (let i = 0; i < 24 && bad.length < 4; i++) {
      const last = 60 + (i % 7), L = []; for (let k = 0; k < 7; k++) { L.push(post("/windows/margins", { top: k % 2 ? 28 : 0, bottom: k === 6 ? last : 48 + ((i + k) % 3) * 12 })); const w = [0, 8, 20, 45, 90, 140][i % 6]; if (w) await wait(w); } await Promise.all(L); n++; await wait(1600);
      const a = await tap(), area = +(sh("xprop -root _NET_WORKAREA").split("=")[1] || "").split(",")[3], want = X.H - last; if (a && (area === want || area === X.H - 48)) continue; /* (the page says its own room again when something changes) */ const r = { i, start: a, area, want, ...(await how()) }; await wait(9000); r.later = await tap(); r.area2 = +(sh("xprop -root _NET_WORKAREA").split("=")[1] || "").split(",")[3]; bad.push(r); console.log("     " + JSON.stringify(r)); if (!r.later) { sh("pkill -USR2 -x openbox"); await wait(1500); }
    }
    ok(!bad.length, "the shortcuts work and the room is right, " + n + " times", bad.length + " times not"); await post("/windows/margins", { top: 0, bottom: 48 }); await wait(1800); await front(); });
  await part("the window manager stops", async () => {
    const o0 = sh("pgrep -x openbox"); for (const how2 of ["-9", "-9", "-TERM"]) { await front(); const id = sh("pgrep -x openbox | tail -1"); sh("pkill " + how2 + " -x openbox"); const t = Date.now(), back = await until(() => { const p = sh("pgrep -x openbox | tail -1"); return p && p !== id && framed(); }, 20000); console.log("     " + how2 + ": back after " + (Date.now() - t) + " ms"); await wait(900); ok(back, "it's there again, and the program has its title bar", [id, await how()]); if (!back) { sh("(openbox --config-file /etc/nebulux/openbox.xml >/dev/null 2>&1 &)"); await wait(1500); } ok(active() === app && (await types(1500)), "the program still has the keyboard", active()); ok((await tap()) && (await vol()) && (await types(1500)), "and the shortcuts work"); }
    shot("wm-back"); ok(sh("pgrep -x openbox | wc -l") === "1", "there's one of it", [o0, sh("pgrep -af openbox")]); });
  await part("it lost its shortcuts", async () => { await front();
    const cfg = "$HOME/.config/nebulux-openbox.xml"; sh(`echo '<openbox_config xmlns="http://openbox.org/3.4/rc"></openbox_config>' > /tmp/none.xml; (openbox --replace --config-file /tmp/none.xml >/dev/null 2>&1 &)`); await wait(1300); key("Super_L"); await wait(600); ok(await shut(), "(the Nebulux key does nothing now)", cfg); const t = Date.now(), back = await until(async () => tap(), 20000); console.log("     back after " + (Date.now() - t) + " ms"); ok(back, "they're back by themselves", await how()); await wait(900); ok(active() === app && (await types(1500)), "and the program still has the keyboard", active()); });
  X.end();
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
