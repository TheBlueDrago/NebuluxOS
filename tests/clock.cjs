// The computer's clock is set right by hours while Nebulux OS runs (5.1.0). A USB that starts on a computer with its clock on local time is off
// by the time zone until there's internet, and a time server can move the clock too. Nothing that only waits a while may notice: timers, the
// screen saver, turning the screen off, the wait after wrong passwords, Start and menus. And the time zone is looked for until it's found.
//   node tests/clock.cjs [W H]   (port 9333, muted; the pretend system on 7777)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), OS = "http://127.0.0.1:7777/";
const w = +process.argv[2] || 1366, h = +process.argv[3] || 768, H6 = 6 * 3600000; let failed = 0;
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
async function part(b, name, fn, before) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  console.log("-- " + name); const c = await b.createBrowserContext(), p = await c.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message)); await p.setViewport({ width: w, height: h });
  // the page's clock can be moved (jump), and stays moved when the page loads again
  await p.evaluateOnNewDocument(() => { const R = Date; let off = 0; try { off = +sessionStorage.getItem("clock-off") || 0; } catch (e) { /* none */ } window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } };
    window.jump = (ms) => { off += ms; sessionStorage.setItem("clock-off", off); }; });
  await p.goto(OS + "?fast", { waitUntil: "load" }); await wait(700);
  const X = { p, until: async (f, ms = 6000, arg) => { const t = performance.now(); while (performance.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(60); } return false; },
    post: (u, d) => p.evaluate((u, d) => NX.api("POST", u, d || {}), u, d), asked: () => p.evaluate(() => NX.api("POST", "/fake/clock", {}).then((r) => r.asked)),
    jump: async (ms) => { await p.evaluate((ms) => { window.jump(ms); return NX.api("POST", "/fake/clock", { by: ms }); }, ms); await wait(400); },
    signIn: async () => { await wait(700); await p.evaluate(() => { if (!document.querySelector("#lock input")) document.querySelector("#lock").click(); }); await p.waitForSelector("#lock input", { timeout: 6000 }); await wait(250); await p.type("#lock input", "nebula1"); await p.keyboard.press("Enter"); await X.until(() => !!NX.me && document.querySelector("#lock").hidden, 8000); await wait(500); } };
  await X.post("/fake/reset"); if (before) await before(X); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(500);
  try { await fn(X); } catch (e) { ok(false, name + " stopped: " + e.message); } ok(!errs.length, name + ": no errors", errs.slice(0, 3)); await c.close();
}
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 });
  await part(b, "The time zone is looked for until it's found", async ({ p, until, post, asked, signIn }) => {
    ok(await until(() => NX.api("POST", "/fake/clock", {}).then((r) => r.asked >= 1), 4000), "it's asked for right after signing in", await asked()); const a = await asked();
    ok(await until((a) => NX.api("POST", "/fake/clock", {}).then((r) => r.asked > a), 9000, a), "without internet it's asked again a little later", [a, await asked()]);
    ok(!(await p.evaluate(() => /time zone/i.test(document.querySelector("#toasts").textContent))), "and nobody is bothered with it");
    await post("/fake/clock", { tzFail: false }); const n = await asked(); await p.evaluate(() => dispatchEvent(new Event("online"))); ok(await until(() => NX.api("POST", "/fake/clock", {}).then((r) => r.zone === "America/Chicago"), 2800), "as soon as there's internet it's found", [n, await asked()]);
    const m = await asked(); await wait(7000); ok((await asked()) === m, "then it isn't asked any more", [m, await asked()]);
    // a laptop that slept for hours may be somewhere else
    await p.evaluate(() => document.dispatchEvent(new CustomEvent("nx:resumed", { detail: 7200 }))); await wait(500); if (await p.evaluate(() => !NX.me)) await signIn(); ok(await until((m) => NX.api("POST", "/fake/clock", {}).then((r) => r.asked === m + 1), 7000, m), "after hours of sleep it's looked up once more", [m, await asked()]);
    // by hand: never
    await p.evaluate(() => { NX.setPref("tzAuto", false); }); const k = await asked(); await p.evaluate(() => { document.dispatchEvent(new CustomEvent("nx:resumed", { detail: 7200 })); }); await wait(500); if (await p.evaluate(() => !NX.me)) await signIn(); await wait(5500); ok((await asked()) === k, "with Set time zone automatically off nobody is asked", [k, await asked()]);
  }, async ({ post }) => { await post("/fake/clock", { tzFail: true, reset: true }); });
  for (const by of [-H6, H6]) await part(b, "The clock is set " + (by < 0 ? "back" : "forward") + " by 6 hours", async ({ p, until, post, jump, signIn }) => {
    const left = () => p.evaluate(() => { const t = NX.timers.list().find((x) => x.name === "Tea"); return t ? [t.on, Math.round(NX.timers.left(t) / 100) / 10] : null; }), rings = () => p.evaluate(() => document.querySelectorAll("#nx-alarm .al-card").length);
    await p.evaluate(() => { NX.timers.add("Tea", 300000, true); NX.awake.set(60); NX.setPref("dnd", true); NX.setPref("dndUntil", Date.now() + 3600000); NX.setPref("scrSaver", "clock"); NX.setPref("saverWait", 5); NX.setPref("screenOffMin", 5); }); await post("/fake/idle", { ms: 1000 });
    // (someone is at the computer, and an alarm is set for a time that the clock jumps over)
    await p.evaluate(() => { const d = new Date(Date.now() + 2 * 3600000); NX.alarms.add(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"), [], "In two hours"); });
    await wait(900); const a = await left(), off0 = await p.evaluate(() => NX.api("GET", "/fake/screen-off").then((r) => r.n)); await jump(by); const c = await left(); ok(a[0] && c[0] && Math.abs(a[1] - c[1]) < 3, "a timer of 5 minutes goes on as if nothing happened", [a, c]);
    ok(await p.evaluate(() => Math.abs(NX.prefs().awakeUntil - Date.now() - 3600000) < 4000 && NX.awake.on()), "Stay awake for an hour stays an hour", await p.evaluate(() => (NX.prefs().awakeUntil - Date.now()) / 1000)); ok(await p.evaluate(() => Math.abs(NX.prefs().dndUntil - Date.now() - 3600000) < 4000 && NX.prefs().dnd === true), "Do not disturb for an hour too", await p.evaluate(() => (NX.prefs().dndUntil - Date.now()) / 1000));
    ok(await p.evaluate(() => !NX.tick || Math.abs(NX.tick() - performance.timeOrigin - performance.now()) < 5), "the page's own time didn't move"); await p.evaluate(() => { NX.awake.set(0); });
    // five wrong passwords, and the clock is set in the middle of the 30 seconds
    const wrong = await p.evaluate(async () => { const id = NX.me.id; let m = ""; for (let i = 0; i < 5; i++) await NX.checkPassword(id, "nope").catch((e) => { m = e.message; }); return m; }); ok(/Wait 30 seconds/.test(wrong), "(five wrong passwords)", wrong); await jump(by); ok(await p.evaluate(() => NX.checkPassword(NX.me.id, "nebula1").then(() => true, (e) => e.message)) === true, "nobody waits for 6 hours after wrong passwords", await p.evaluate(() => NX.checkPassword(NX.me.id, "nebula1").then(() => true, (e) => e.message)));
    await jump(-by);
    // the screen saver and the screen
    await wait(6500); ok(await p.evaluate(() => !NX.saver.on), "no screen saver comes while you're there"); await p.evaluate(() => NX.idleTick()); await wait(200); ok((await p.evaluate(() => NX.api("GET", "/fake/screen-off").then((r) => r.n))) === off0 && !(await p.$("#nx-screenoff")), "and the screen stays on"); ok((await rings()) === 0, "an alarm the clock jumped over by hours doesn't ring");
    // Start, a menu, an app and a message, right after another jump
    await jump(by); await p.click("#tb-start"); ok(await until(() => !document.querySelector("#start").hidden, 2000), "Start opens"); await p.keyboard.type("calcul", { delay: 40 }); await wait(500); await p.keyboard.press("Enter"); ok(await until(() => NX.wins.has("calculator") && document.querySelector("#start").hidden, 5000), "what you type there opens");
    await p.evaluate(() => NX.closeAll(true)); await wait(400); if (w > 700) { await p.mouse.click(w - 260, 330, { button: "right" }); ok(await until(() => { const m = document.querySelector("#ctx"); return !!m && !m.hidden && m.getBoundingClientRect().height > 60; }, 2000), "a menu opens"); await p.keyboard.press("Escape"); ok(await until(() => { const m = document.querySelector("#ctx"); return !m || m.hidden || !m.getBoundingClientRect().height; }, 2000), "and closes"); }
    await p.evaluate(() => { NX.setPref("dnd", false); NX.toast("The clock moved."); }); ok(await until(() => /The clock moved/.test(document.querySelector("#toasts").textContent), 1500) && await until(() => !/The clock moved/.test(document.querySelector("#toasts").textContent), 12000), "a message comes and goes");
    const t = await p.evaluate(() => document.querySelector("#tb-time").textContent), now = await p.evaluate(() => NX.fmtTime(new Date(), false)); ok(t === now || Math.abs(parseInt(t.split(":")[1], 10) - parseInt(now.split(":")[1], 10)) <= 1, "the taskbar shows the new time", [t, now]);
    // the page comes back (a restart): the timer still goes on from where it is
    const e = await left(); await p.reload({ waitUntil: "load" }); await signIn(); const f = await left(); ok(f && f[0] && f[1] < e[1] && e[1] - f[1] < 25, "after a restart the timer is still right", [e, f]);
  });
  await part(b, "Small jumps, and sleep", async ({ p, until, post, jump, signIn }) => {
    const set = (min) => p.evaluate((min) => { const d = new Date(Date.now() + min * 60000); NX.alarms.add(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"), [], "Bus"); }, min);
    await set(3); await jump(5 * 60000); ok(await until(() => /Bus/.test((document.querySelector("#nx-alarm") || {}).textContent || ""), 3000), "a clock that was 5 minutes late jumps over an alarm: it rings now"); await p.evaluate(() => { const o = document.querySelector("#nx-alarm [data-al=off]"); if (o) o.click(); }); await wait(300);
    // asleep for 10 minutes: what the page's own time didn't see is added, once
    const T = () => p.evaluate(() => (NX.tick ? Math.round(NX.tick() - performance.timeOrigin - performance.now()) : -1)); ok((await T()) === 0, "(the page's own time)", await T()); await p.evaluate(() => { NX.timers.add("Eggs", 420000, true); NX.timers.add("Bread", 3600000, true); });
    await p.evaluate(() => { window.jump(600000); }); await post("/fake/resume", { slept: 600000 }); await wait(600); ok((await T()) === 600000, "after 10 minutes of sleep the page's own time knows about them", await T());
    ok(await until(() => /Eggs/.test((document.querySelector("#nx-alarm") || {}).textContent || ""), 4000), "a timer of 7 minutes is over"); const L = await p.evaluate(() => NX.here(() => { const t = NX.timers.list().find((x) => x.name === "Bread"); return Math.round(NX.timers.left(t) / 1000); })); const L2 = L === undefined ? await p.evaluate(() => { const t = NX.timers.list().find((x) => x.name === "Bread"); return Math.round(NX.timers.left(t) / 1000); }) : L; ok(L2 > 2960 && L2 < 3001, "one of an hour has 50 minutes left", L2);
  });
  console.log(failed ? failed + " FAILED" : "all passed"); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
