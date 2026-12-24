// 5.1: the OS page comes back after a crash, and your windows with it; after a power cut a card asks. node tests/again.cjs [W H] (port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), OS = "http://127.0.0.1:" + (process.env.NX_PORT || 7777) + "/"; let failed = 0;
const W = +process.argv[2] || 1366, H = +process.argv[3] || 768, phone = W < 700;
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x).slice(0, 500)); } else console.log("ok  ", m); };
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 }), errs = [], c = await b.createBrowserContext(); let p = null;
  const newPage = async () => { p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message)); p.on("error", () => {}); await p.setViewport({ width: W, height: H }); }; await newPage();
  // the page really crashes (the browser engine's own "Aw, Snap!"), and the next one is a new one, like the session's
  const crash = async () => { const s = await p.createCDPSession(); s.send("Page.crash").catch(() => {}); await wait(300); }, fresh = async () => { p.close().catch(() => {}); await newPage(); };
  const load = async () => { await p.goto(OS + "?fast&again", { waitUntil: "load" }); await wait(900); };
  await load(); const tok = await p.evaluate(() => window.NX_NATIVE.token);
  const fake = (body) => fetch(OS + "api/fake/guard", { method: "POST", headers: { "x-nx": tok, "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
  // a crashed page can take a few seconds to be gone on a slow computer (the browser engine writes down what happened first)
  const again = async (n) => { let r = await fake({}); const t = Date.now(); while (r.kills < n && Date.now() - t < 9000) { await wait(200); r = await fake({}); } return r; };
  const signIn = async () => { await p.evaluate(() => document.querySelector("#lock").click()); await wait(300); await p.type("#lock input[type=password]", "nebula1"); await p.keyboard.press("Enter"); await p.waitForFunction(() => NX.me && !document.querySelector("#desktop").hidden, { timeout: 8000 }); };
  const wins = () => p.evaluate(() => [...NX.wins.values()].map((w) => ({ id: w.id, x: w.x, y: w.y, w: w.w, h: w.h, max: w.max, min: w.min })));
  const toasts = () => p.evaluate(() => [...document.querySelectorAll("#toasts > *")].map((x) => x.textContent).join(" | ")), card = () => p.evaluate(() => { const e = document.querySelector("#nx-again"); return e && !e.classList.contains("out") ? e.textContent : ""; });
  await p.evaluate((t) => fetch("/api/fake/reset", { method: "POST", headers: { "x-nx": t, "Content-Type": "application/json" } }), tok); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(1800); ok(!(await card()), "a new account isn't asked about windows");
  await p.evaluate(async () => { NX.open("calculator"); const d = await NX.folder("Documents"); NX.open("files", { path: d }); NX.open("settings", { page: "system" }); }); await wait(700);
  if (!phone) await p.evaluate(() => { const w = NX.wins.get("calculator"); w.x = 40; w.y = 60; NX.putBack(w, ""); NX.snap("files", "right"); NX.minimize("settings"); }); await p.mouse.move(5, 5); await p.mouse.down(); await p.mouse.up(); await wait(3400); const before = await wins();
  // a reload is not a crash
  await fake({ on: true, ms: 1500, reset: true }); await p.reload({ waitUntil: "load" }); await wait(3500); let s = await fake({}); ok(s.kills === 0 && !s.gone, "a page that loads again isn't taken for a crash", s);
  // the screen started again by itself (another scale, an update): the browser engine is newer than the crash
  await fake({ age: 100 }); await crash(); await wait(3200); s = await fake({}); ok(s.kills === 0 && s.gone, "a browser engine that is just starting is left alone", s); await fake({ age: 1e6, reset: true }); await fresh(); await load();
  // the page is gone, and the browser engine is still there: "Aw, Snap!"
  await crash(); s = await again(1); ok(s.kills === 1, "the page crashed: it's started again", s); await fresh(); await load(); await signIn(); await wait(2200);
  const after = await wins(); ok(after.length === 3 && ["calculator", "files", "settings"].every((id) => after.some((x) => x.id === id)), "the windows are open again", after); ok(/started again. Your windows are back/.test(await toasts()), "and a message says what happened", await toasts()); ok(!(await card()), "without asking");
  if (!phone) ok(before.every((x) => { const y = after.find((z) => z.id === x.id) || {}; return y.x === x.x && y.y === x.y && y.w === x.w && y.h === x.h && y.max === x.max && y.min === x.min; }), "where they were: moved, on half of the screen, and minimized", { before, after });
  ok(await p.evaluate(() => /Documents/.test((document.querySelector(".win[data-app=files] .fx-addr, .win[data-app=files] .fx-path, .win[data-app=files]") || {}).textContent || "")) && await p.evaluate(() => /System/.test((document.querySelector(".win[data-app=settings] .s-nav.on, .win[data-app=settings] h1") || {}).textContent || "")), "showing what they showed: the Documents folder and the System page");
  // it's not running at all (the session starts it): nothing to stop
  await fake({ age: -1 }); await crash(); await wait(3200); s = await fake({}); ok(s.kills === 1, "a browser engine that isn't running isn't stopped", s); await fake({ age: 1e6, reset: true }); await fresh(); await load(); await signIn(); await wait(2200);
  // the computer is so busy that nobody answers whether it's running: that isn't "no", so it's asked again
  await fake({ age: null }); await crash(); await wait(3200); s = await fake({}); ok(s.kills === 0 && s.gone, "without an answer in time it isn't given up", s); await fake({ age: 1e6 }); s = await again(1); ok(s.kills === 1, "and with the next answer it's started again", s); await fake({ age: 1e6, reset: true }); await fresh(); await load(); await signIn(); await wait(2200);
  // the page is stuck: Ctrl + Alt + Del starts it again, and only then
  await fake({ sec: true }); await wait(2600); s = await fake({}); ok(s.kills === 0, "Ctrl + Alt + Del on a page that works only opens its screen", s); await p.keyboard.press("Escape"); await wait(300);
  await p.evaluate(() => { setTimeout(() => { const t = Date.now(); while (Date.now() - t < 6000) { /* stuck */ } }, 50); }); await wait(300); await fake({ sec: true }); await wait(2600); s = await fake({}); ok(s.kills === 1, "Ctrl + Alt + Del on a page that is stuck starts it again", s); await wait(3800);
  await fresh(); await load(); await signIn(); await wait(2100); ok(/wasn't answering and started again/.test(await toasts()), "and says so", await toasts()); await fake({ on: false, reset: true }); await p.evaluate(() => { NX.open("calculator"); NX.open("notepad"); NX.open("clock"); }); await wait(3600);
  // a power cut: a card asks
  await load(); ok(await p.evaluate(() => !window.NX_NATIVE.crashed), "nothing says it crashed now"); await signIn(); await wait(2000); const t = await card(); ok(/Pick up where you left off\?/.test(t) && /You had .*Calculator.* open/.test(t) && !(await wins()).length, "after a power cut, a card asks about the windows", t);
  const box = await p.evaluate(() => { const r = document.querySelector("#nx-again").getBoundingClientRect(); return { l: r.left, r: innerWidth - r.right, b: innerHeight - r.bottom, over: document.querySelector("#nx-again").scrollWidth > r.width + 1 }; }); ok(box.l >= 0 && box.r >= 0 && box.b >= 40 && !box.over, "the card fits the screen", box); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await p.click('#nx-again [data-ag="yes"]'); await wait(1500); ok((await wins()).length === 3 && !(await card()), "and opens them again", await wins());
  await load(); await signIn(); await wait(2000); await p.click('#nx-again [data-ag="no"]'); await wait(900); ok(!(await wins()).length && !(await card()), "Not now leaves them closed"); await p.evaluate(() => NX.open("calculator")); await wait(1200);
  // signing out closes everything for good
  await p.evaluate(() => NX.shell.signOut()); await wait(700); await signIn(); await wait(2000); ok(!(await card()) && !(await wins()).length, "after signing out there's nothing to ask"); await p.evaluate(() => NX.open("calculator")); await wait(1200);
  await p.evaluate(() => { NX.close("calculator"); }); await wait(1200); await load(); await signIn(); await wait(2000); ok(!(await card()), "or when everything was closed");
  // the setting "Reopen my apps when I sign in" does it by itself, without the card
  await p.evaluate(() => { NX.setPref("reopenApps", true); NX.open("calculator"); }); await wait(1500); await load(); await signIn(); await wait(2600); ok(!(await card()) && (await wins()).some((x) => x.id === "calculator"), "with Reopen my apps on, they open without asking", await wins());
  await fake({ on: false, ms: 10000, reset: true }); ok(!errs.length, "no errors on the page", errs.slice(0, 3)); await c.close(); b.disconnect(); console.log(failed ? failed + " FAILED" : "all passed"); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log("FAIL stopped:", e.stack.split("\n").slice(0, 4).join("\n")); process.exit(1); });
