// What came with 5.1.0: sharp backgrounds, readable names on the desktop, things to try in Start, and more. node tests/apps62.cjs [W H] [theme] (port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), OS = "http://127.0.0.1:7777/";
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const w = +process.argv[2] || 1366, h = +process.argv[3] || 768, theme = process.argv[4] || "dark"; let failed = 0;
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
async function part(b, name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return; // ONLY="part name" runs just that part
  console.log("-- " + name); const c = await b.createBrowserContext(), p = await c.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.setViewport({ width: w, height: h }); await p.goto(OS + "?fast", { waitUntil: "load" }); await wait(700);
  const H = await p.evaluate(() => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" })); await p.evaluate((q) => fetch("/api/fake/reset", { method: "POST", headers: q }), H); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(700);
  await p.evaluate((l) => { NX.setPref("theme", l ? "light" : "dark"); document.documentElement.dataset.theme = l ? "light" : "dark"; }, theme === "light");
  try { await fn(p, H); } catch (e) { ok(false, name + " stopped: " + e.message); } ok(!errs.length, name + ": no errors", errs.slice(0, 3)); await c.close();
}

(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 });
  await part(b, "Backgrounds: sharp on big screens, small for previews, names stay readable", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const wall = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--wall"));
    await p.evaluate(() => { NX.closeAll(); NX.setPref("wallpaper", 3); }); await wait(900);
    ok(/wall-3\.jpg/.test(await wall()), "a normal screen gets the normal picture", await wall());
    const n = await p.evaluate(() => NX.wallpapers.filter((x) => !x.dynamic).length);
    const files = await p.evaluate(async (n) => { const out = []; for (let i = 0; i < n; i++) for (const u of [NX.wallpaperURL(i), NX.wallpaperURL(i, 192, 108), NX.wallpaperURL(i, 3840, 2160)]) { const r = await fetch(u), im = new Image(); im.src = u; await im.decode().catch(() => {}); out.push([u.split("/").pop(), r.ok, /^image\/(jpeg|webp)/.test(r.headers.get("content-type") || ""), im.naturalWidth]); } return out; }, n);
    ok(files.every((f) => f[1] && f[2]), "every picture is there, in every size", files.filter((f) => !f[1] || !f[2]));
    ok(files.filter((f) => /-s\.jpg$/.test(f[0])).length === n && files.filter((f) => /-s\.jpg$/.test(f[0])).every((f) => f[3] === 480), "previews use small copies", files.filter((f) => /-s/.test(f[0])).map((f) => f[3]));
    ok(files.filter((f) => /-4k\.webp$/.test(f[0])).length >= 13 && files.filter((f) => /-4k/.test(f[0])).every((f) => f[3] === 3840), "big screens get pictures that are 3840 dots wide", files.filter((f) => /-4k/.test(f[0])).length);
    await p.setViewport({ width: 2560, height: 1440 }); ok(await until(() => /wall-3-4k\.webp/.test(getComputedStyle(document.documentElement).getPropertyValue("--wall")), 5000), "on a 2560 x 1440 screen the sharp one shows", await wall());
    await p.setViewport({ width: w, height: h }); ok(await until(() => /wall-3\.jpg/.test(getComputedStyle(document.documentElement).getPropertyValue("--wall")), 5000), "and back on a smaller screen the normal one", await wall());
    // the names under the icons: dark on a light picture, light on a dark one, and really readable against what's behind them
    const names = () => p.evaluate(() => [document.querySelector("#desktop").dataset.names, getComputedStyle(document.querySelector("#icons .dicon")).color]);
    for (const [i, want] of [[12, "dark"], [5, "dark"], [9, "dark"], [3, "light"], [14, "light"], [0, "light"]]) { await p.evaluate((i) => NX.setPref("wallpaper", i), i); await wait(300); const v = await names(); ok(v[0] === want && /rgb\((\d+)/.exec(v[1])[1] * 1 < 128 === (want === "dark"), "on " + (await p.evaluate((i) => NX.wallpapers[i].name, i)) + " the names are " + want, v); }
    const own = (c) => p.evaluate((c) => { const k = document.createElement("canvas"); k.width = 64; k.height = 36; const x = k.getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 64, 36); NX.setData("wall-custom", k.toDataURL("image/png")); NX.setPref("wallpaper", 3); NX.setPref("wallpaper", "custom"); }, c);
    await own("#f4f1e8"); ok(await until(() => document.querySelector("#desktop").dataset.names === "dark", 5000), "your own light picture gets dark names too", await names());
    await p.evaluate(() => NX.setPref("wallpaper", 17)); await wait(300);
    // the glass color follows the time of day with the changing background
    const aura = await p.evaluate(async () => { const real = NX.wallNow, get = () => getComputedStyle(document.documentElement).getPropertyValue("--aura").trim(), out = []; for (const h of [14, 16]) { NX.wallNow = () => h; NX.auraApply(); out.push(get()); } NX.wallNow = real; NX.auraApply(); return out; });
    ok(aura[0] !== aura[1], "the color of the glass changes with the time of day too", aura);
  });
  await part(b, "Start: things to try while it's empty, and nothing to scroll", async (p) => {
    const open = async () => { await p.evaluate(() => { NX.closeAll(); }); await p.click("#tb-start"); await wait(450); }, tips = () => p.evaluate(() => [...document.querySelectorAll("#start [data-tip]")].map((x) => x.querySelector("b").textContent));
    await open(); let t = await tips();
    ok(t.length >= 4 && t[0] === "Make it yours" && t.includes("Find more apps"), "a new account sees things to try under Recommended", t);
    if (w > 700) ok(await p.evaluate(() => { const s = document.querySelector("#start .sm-body"); return s.scrollHeight <= s.clientHeight; }), "and it all fits without a scroll bar");
    await p.evaluate(() => [...document.querySelectorAll("#start [data-tip]")].find((x) => /Find more apps/.test(x.textContent)).click()); await wait(700);
    ok(await p.evaluate(() => NX.wins.has("store") && document.querySelector("#start").hidden !== false), "clicking one opens that app");
    await open(); t = await tips(); ok(!t.includes("Find more apps") && await p.evaluate(() => [...document.querySelectorAll("#start .sm-rec [data-app]")].some((x) => x.dataset.app === "store")), "and next time the app itself is listed instead of the tip", t);
    await p.evaluate(() => { NX.setPref("startTips", false); }); await p.keyboard.press("Escape"); await open(); ok(!(await tips()).length, "Settings can turn the suggestions off");
    await p.evaluate(() => { NX.setPref("startTips", true); NX.closeAll(); NX.open("settings", { page: "privacy" }); }); await wait(600);
    ok(await p.evaluate(() => /Show suggestions/.test(document.querySelector(".win[data-app=settings]").textContent)), "the switch is in Settings, Privacy");
  });
  await part(b, "A selected text box shows it once", async (p) => {
    const look = (app, sel) => p.evaluate(async (app, sel) => { NX.closeAll(); NX.open(app); await new Promise((r) => setTimeout(r, 900)); const i = document.querySelector(".win[data-app=" + app + "] " + sel); if (!i) return null; i.blur(); await new Promise((r) => setTimeout(r, 250)); const box = i.parentElement, a = getComputedStyle(box).borderColor; i.focus(); await new Promise((r) => setTimeout(r, 300)); return { inner: getComputedStyle(i).outlineStyle, box: getComputedStyle(box).borderColor !== a }; }, app, sel);
    for (const [app, sel] of [["help", ".gh-q"], ["store", ".st-search input"], ["files", ".fx-search input"]]) { const v = await look(app, sel); if (!v) continue; ok(v.inner === "none" && v.box, "the search box in " + app + " lights up as a whole, with no square inside", v); }
  });
  console.log(failed ? failed + " FAILED" : "all passed"); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
