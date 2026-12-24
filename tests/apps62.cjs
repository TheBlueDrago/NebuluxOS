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

// after a reload: the lock screen, then the password
const signIn = async (p) => { await wait(700); await p.evaluate(() => { if (!document.querySelector("#lock input")) document.querySelector("#lock").click(); }); await p.waitForSelector("#lock input", { timeout: 6000 }); await wait(250); await p.type("#lock input", "nebula1"); await p.keyboard.press("Enter"); for (let i = 0; i < 60 && !(await p.evaluate(() => !!NX.me && document.querySelector("#lock").className !== "signin").catch(() => false)); i++) await wait(100); await wait(500); };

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
  await part(b, "Tabs in the title bar: File Explorer, Notepad and Terminal", async (p, H) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const phone = w < 700, box = (s) => p.evaluate((s) => { const e = [...document.querySelectorAll(s)].filter((x) => !x.closest(".closing")).pop(); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, s), W = (id) => p.evaluate((id) => { const x = NX.wins.get(id); return x && { x: x.x, y: x.y, max: x.max, snap: x.snap }; }, id);
    const drag = async (x1, y1, x2, y2) => { await p.mouse.move(x1, y1); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(x1 + ((x2 - x1) * i) / 8, y1 + ((y2 - y1) * i) / 8); await wait(12); } await p.mouse.up(); await wait(250); };
    for (const [app, tab, plus] of [["files", ".fx-tab", ".fx-tabadd"], ["notepad", ".np-tab", ".np-tadd"], ["terminal", ".tx-tab", "[data-a=new]"]]) {
      await p.evaluate((a) => { NX.closeAll(); NX.setData("np-tabs", null); NX.open(a); }, app); if (!(await until(([a, t]) => !!document.querySelector(`.win[data-app=${a}]:not(.closing) .titlebar ${t}`), 8000, [app, tab]))) { ok(false, app + ": its tabs are in the title bar"); continue; }
      const A = `.win[data-app=${app}]:not(.closing) `; ok(true, app + ": its tabs are in the title bar");
      await wait(500); const one = await box(A + tab), before = await W(app);
      if (!phone) { await drag(one.x + 40, one.y + 14, one.x + 140, one.y + 74); const after = await W(app); ok(Math.abs(after.x - before.x - 100) < 4 && Math.abs(after.y - before.y - 60) < 4, app + ": with one tab, dragging it moves the window", [before, after]); }
      await p.click(A + ".titlebar " + plus); await wait(500); await p.click(A + ".titlebar " + plus); await wait(600);
      ok(await p.evaluate((s) => document.querySelectorAll(s).length, A + tab) === 3, app + ": the plus adds tabs");
      const fits = await p.evaluate((A) => { const b = document.querySelector(A + ".titlebar").getBoundingClientRect(), t = document.querySelector(A + ".wt-tabs").getBoundingClientRect(), n = document.querySelector(A + ".wt-name").getBoundingClientRect(), c = document.querySelector(A + ".wt-btns").getBoundingClientRect(); return t.right <= n.left + 1 && n.width >= 10 && c.right <= b.right + 1; }, A); ok(fits, app + ": tabs, a place to grab and the window buttons all fit");
    }
    // moving a tab to another place in the row
    await p.evaluate(() => { NX.closeAll(); NX.open("files"); }); await wait(900); const F = ".win[data-app=files]:not(.closing) ";
    const names = () => p.evaluate((F) => [...document.querySelectorAll(F + ".fx-tab")].map((x) => x.textContent.trim() + (x.classList.contains("on") ? "*" : "")), F), go = (n) => p.evaluate((F, n) => [...document.querySelectorAll(F + ".fx-place")].find((x) => x.textContent.trim() === n).click(), F, n);
    await go("Documents"); await wait(500); await p.click(F + ".fx-tabadd"); await wait(400); await go("Music"); await wait(500); await p.click(F + ".fx-tabadd"); await wait(400); await go("Pictures"); await wait(600);
    ok(JSON.stringify(await names()) === '["Documents","Music","Pictures*"]', "three folders in three tabs", await names());
    const t0 = await box(F + '.fx-tab[data-tab="0"]'), t2 = await box(F + '.fx-tab[data-tab="2"]'), w0 = await W("files"); await drag(t0.x + 20, t0.y + 14, t2.x + t2.w - 6, t2.y + 16); await wait(400);
    ok(JSON.stringify(await names()) === '["Music","Pictures","Documents*"]', "dragging the first tab to the end puts it there and opens it", await names()); const w1 = await W("files"); ok(w1.x === w0.x && w1.y === w0.y, "and the window stays where it is");
    ok(await until((F) => /Documents/.test(document.querySelector(F + ".wt-name").textContent), 3000, F), "the window shows that folder");
    await p.click(F + '.fx-tab[data-tab="0"]'); await wait(500); ok(JSON.stringify(await names()) === '["Music*","Pictures","Documents"]', "a click still just opens a tab", await names());
    const m = await box(F + '.fx-tab[data-tab="1"]'); await p.mouse.click(m.x + 20, m.y + 14, { button: "middle" }); await wait(400); ok(JSON.stringify(await names()) === '["Music*","Documents"]', "the middle button closes a tab", await names());
    if (!phone) {
      const n = await box(F + ".wt-name"); await p.mouse.click(n.x + n.w / 2, n.y + n.h / 2, { clickCount: 2 }); await wait(400); ok((await W("files")).max, "a double click beside the tabs makes the window fill the screen"); await p.evaluate(() => NX.toggleMax("files")); await wait(300);
      const t = await box(F + '.fx-tab[data-tab="1"]'); await p.mouse.click(t.x + 20, t.y + 14, { clickCount: 2 }); await wait(400); ok(!(await W("files")).max, "a double click on a tab doesn't");
    }
    // a file dropped on a tab goes into the folder that tab shows
    const TD = "tab drop " + Date.now() + ".txt"; await p.evaluate((n) => { window.TD = n; }, TD); const made = await p.evaluate(async () => { const d = (await NX.fs.places()).folders.find((e) => e.name === "Music"); await NX.fs.create(d.path, TD, false); return d.path; }).catch((e) => String(e));
    await p.evaluate((F) => { document.querySelector(F + '.fx-tab[data-tab="0"]').click(); NX.wins.get("files").refresh(); }, F); await wait(700);
    const has = await p.evaluate((F) => [...document.querySelectorAll(F + ".fx-item")].map((x) => x.title), F);
    if (has.includes(TD)) {
      await p.evaluate((F) => { const it = [...document.querySelectorAll(F + ".fx-item")].find((x) => x.title === TD), to = document.querySelector(F + '.fx-tab[data-tab="1"]'), dt = new DataTransfer(), f = (el, t) => { const r = el.getBoundingClientRect(); el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + 9, clientY: r.y + 9 })); }; f(it, "dragstart"); f(to, "dragover"); f(to, "drop"); f(it, "dragend"); }, F); await wait(900);
      ok(await p.evaluate((F) => ![...document.querySelectorAll(F + ".fx-item")].some((x) => x.title === TD), F), "a file dropped on a tab leaves this folder"); await p.evaluate((F) => document.querySelector(F + '.fx-tab[data-tab="1"]').click(), F); await wait(800);
      ok(await p.evaluate((F) => [...document.querySelectorAll(F + ".fx-item")].some((x) => x.title === TD), F), "and is in the folder of that tab");
    } else ok(false, "a file to drop on a tab", [made, has]);
    // many tabs: narrow, and only the open one has a close button
    for (let i = 0; i < 9; i++) { await p.evaluate((F) => document.querySelector(F + ".fx-tabadd").click(), F); await wait(120); } await wait(500);
    const many = await p.evaluate((F) => { const T = [...document.querySelectorAll(F + ".fx-tab")], c = document.querySelector(F + ".wt-btns").getBoundingClientRect(); return { n: T.length, w: Math.round(T[0].offsetWidth), close: T.filter((x) => x.querySelector(".fx-tabx").offsetWidth).length, in: T[T.length - 1].getBoundingClientRect().right < c.left }; }, F); ok(many.n >= 11 && many.in && (many.w >= 92 || many.close === 1), "eleven tabs still fit in the title bar", many);
    await p.evaluate(() => NX.closeAll());
  });
  await part(b, "Shutting down: what isn't saved asks first, and what's running can finish", async (p, H) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const strip = () => p.evaluate(() => { const s = document.querySelector("#nx-leave"); return s ? s.querySelector("span").textContent : ""; }), ask = (s) => p.evaluate((s) => { const a = [...document.querySelectorAll(s + " .nx-ask-card, " + s + ">.nx-ask-card")].pop(); return a ? a.querySelector("b").textContent : ""; }, s);
    const press = (s, t) => p.evaluate((s, t) => { const b = [...document.querySelectorAll(s + " button")].filter((x) => x.offsetWidth && x.textContent.trim() === t).pop(); if (b) b.click(); return !!b; }, s, t), PIC = path.join(os.tmpdir(), "nx-fake-home", "Pictures");
    const draw = async () => { await p.evaluate(() => NX.open("paint")); await until(() => !!document.querySelector(".win[data-app=paint] canvas"), 6000); await wait(500); await p.evaluate(() => { const w = NX.wins.get("paint"), c = w.el.querySelector(".pt-work") || w.el.querySelector("canvas").parentElement, r = c.getBoundingClientRect(), f = (t, x, y, el) => (el || document.elementFromPoint(x, y)).dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, isPrimary: true })); const x = r.x + r.width / 2, y = r.y + r.height / 2, el = document.elementFromPoint(x, y); f("pointerdown", x, y, el); for (let i = 0; i < 12; i++) f("pointermove", x + i * 4, y + i * 2, el); f("pointerup", x + 44, y + 22, el); }); return until(() => { const w = NX.wins.get("paint"); return !!(w && w.unsaved && w.unsaved()); }, 3000); };
    const pics = () => (fs.existsSync(PIC) ? fs.readdirSync(PIC) : []), power = () => p.evaluate(() => fetch("/api/fake/power-last", { headers: { "x-nx": window.NX_NATIVE.token } }).then((r) => r.json()).then((r) => r.power).catch(() => null));
    for (const f of pics()) if (/not saved yet|leave test/.test(f)) fs.unlinkSync(PIC + "/" + f);
    ok(await draw(), "a line in Paint counts as work that isn't saved"); await p.evaluate(() => { NX.open("calculator"); });
    await p.evaluate(() => { NX.shell.power("off"); }); ok(await until(() => !!document.querySelector(".win[data-app=paint] .nx-ask"), 4000), "shutting down asks about it first"); ok(/Paint first\. Then the computer shuts down/.test(await strip()), "a strip at the top says why", await strip());
    ok(await p.evaluate(() => NX.wins.get("paint").el.classList.contains("active") && document.querySelector("#off").hidden && !!NX.me), "Paint comes to the front and the computer stays on");
    await p.click("#nx-leave .btn"); await wait(300); ok(await p.evaluate(() => !document.querySelector("#nx-leave") && !document.querySelector(".win[data-app=paint] .nx-ask") && NX.wins.has("paint") && NX.wins.has("calculator") && document.querySelector("#off").hidden), "Cancel: nothing closes and the computer stays on");
    await p.evaluate(() => { NX.shell.signOut(); }); await until(() => !!document.querySelector(".win[data-app=paint] .nx-ask"), 4000); ok(/signed out/.test(await strip()), "signing out asks too"); await press(".win[data-app=paint] .nx-ask", "Cancel"); await wait(300); ok(await p.evaluate(() => !!NX.me && !document.querySelector("#nx-leave")), "and Cancel in the question stops it");
    // the restart goes on after Save
    await p.evaluate(() => { NX.shell.power("restart"); }); await until(() => !!document.querySelector(".win[data-app=paint] .nx-ask"), 4000); await press(".win[data-app=paint] .nx-ask", "Save"); await until(() => !!document.querySelector(".win[data-app=paint] .nx-ask input"), 3000);
    await p.evaluate(() => { const i = document.querySelector(".win[data-app=paint] .nx-ask input"); i.value = "leave test.png"; i.form.requestSubmit(); }); ok(await until(() => !document.querySelector("#off").hidden, 6000), "after Save the computer restarts by itself"); ok(pics().includes("leave test.png"), "and the picture is in Pictures", pics());
    await wait(1500); await p.reload(); await signIn(p); await p.evaluate(() => fetch("/api/fake/busy", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token }, body: "{}" }));
    // something still running
    const busy = (o) => p.evaluate((o) => fetch("/api/fake/busy", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token }, body: JSON.stringify(o) }).then((r) => r.ok), o); await busy({ text: "Copying holiday.mp4" });
    await p.evaluate(() => { NX.shell.power("off"); }); await until(() => !!document.querySelector("body>.nx-ask"), 4000); ok((await ask("body>.nx-ask")) === "Copying holiday.mp4 isn't done yet", "a copy that's still running is named", await ask("body>.nx-ask"));
    await press("body>.nx-ask", "Shut down when it's done"); ok(await until(() => /holiday\.mp4\. The computer shuts down when it's done/.test((document.querySelector("#nx-leave") || {}).textContent || ""), 3000), "it can finish first", await strip()); await wait(900); ok(await p.evaluate(() => document.querySelector("#off").hidden), "the computer stays on while it runs");
    await busy({}); ok(await until(() => !document.querySelector("#off").hidden, 5000), "and turns off when it's done"); await wait(1200); await p.reload(); await signIn(p);
    await busy({ text: "Copying holiday.mp4" }); await p.evaluate(() => { NX.shell.signOut(); }); ok(await until(() => !document.querySelector("#lock").hidden, 4000), "signing out doesn't wait for a copy (it goes on)"); await busy({}); await p.reload(); await signIn(p);
    // typed a moment ago, then locked at once: it's kept
    await p.evaluate(() => { NX.setData("np-tabs", null); NX.open("notepad"); }); await wait(700); await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = "typed just before locking"; t.dispatchEvent(new Event("input", { bubbles: true })); NX.shell.lockKeep(); }); ok(await p.evaluate(() => { const u = NX.users()[0], L = JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => NX.dataOf(u.id, n === 1 ? "notepad" : "notepad-" + n, ""))); return L.includes("typed just before locking") || Object.keys(localStorage).some((k) => (localStorage[k] || "").includes("typed just before locking")); }) || (await p.evaluate(() => { const w = NX.wins.get("notepad"); return !!w && /Saved/.test(w.el.querySelector(".np-saved").textContent); })), "words typed right before locking are kept");
    await p.reload(); await signIn(p);
    // turned off from the lock screen: nobody can answer, so a copy is kept and said at the next sign-in
    ok(await draw(), "another line in Paint"); await p.evaluate(() => { NX.shell.lockKeep(); }); await wait(400); await p.evaluate(() => { NX.shell.power("off"); }); ok(await until(() => !document.querySelector("#off").hidden, 9000), "it turns off from the lock screen"); ok(pics().some((f) => /not saved yet/.test(f)), "and a copy of the picture is kept", pics());
    await wait(1300); await p.reload(); await signIn(p); ok(await until(() => /wasn't saved before the computer turned off, so a copy was kept/.test(document.querySelector("#toasts").textContent), 7000), "the next sign-in says where it is");
    for (const f of pics()) if (/not saved yet|leave test/.test(f)) fs.unlinkSync(PIC + "/" + f);
  });
  await part(b, "Nebulux Code: long files come back whole", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; }, A = ".win[data-app=code]:not(.closing) ";
    const dir = await p.evaluate(() => NX.folder("Documents")), big = path.join(dir, "long test.js"), small = path.join(dir, "short test.js"), L = "// a line of code that goes on for a while\n".repeat(12000); fs.writeFileSync(big, L); fs.writeFileSync(small, "let a = 1;\n");
    await p.evaluate((f) => { NX.closeAll(); NX.setData("code-tabs", null); NX.open("code", { file: f }); }, big); const len = () => p.evaluate((A) => document.querySelector(A + ".cd-ta").value.length, A);
    ok(await until(([A, n]) => document.querySelector(A + ".cd-ta").value.length === n, 8000, [A, L.length]), "a file of " + L.length + " letters opens", await len()); await p.evaluate(() => NX.close("code")); await wait(400);
    await p.evaluate(() => NX.open("code")); ok(await until(([A, n]) => document.querySelector(A + ".cd-ta").value.length === n, 8000, [A, L.length]), "and is whole again after closing and opening the app", await len());
    await p.evaluate(() => { const c = NX.wins.get("code").code; c.ta.setSelectionRange(0, 0); c.type("// changed\n"); }); await p.evaluate(() => NX.close("code")); await wait(500); await p.evaluate(() => NX.open("code"));
    ok(await until(([A, n]) => document.querySelector(A + ".cd-ta").value.length === n, 8000, [A, L.length + 11]), "changes that weren't saved come back too", await len()); ok(fs.readFileSync(big, "utf8") === L, "and the file itself wasn't touched");
    await p.click(A + "[data-a=save]"); ok(await until((A) => /Saved/.test(document.querySelector("#toasts").textContent) && !document.querySelector(A + ".cd-tab.on .cd-dot"), 5000, A), "Save works"); ok(fs.readFileSync(big, "utf8").startsWith("// changed\n// a line") && fs.statSync(big).size > L.length, "and the whole text is in the file");
    // a file another app changed while Code was closed
    await p.evaluate((f) => NX.open("code", { file: f }), small); await until((A) => document.querySelector(A + ".cd-ta").value === "let a = 1;\n", 5000, A); await p.evaluate(() => NX.close("code")); await wait(400); fs.writeFileSync(small, "let a = 2;\n"); await p.evaluate(() => NX.open("code"));
    ok(await until((A) => document.querySelector(A + ".cd-ta").value === "let a = 2;\n", 5000, A), "a file that was changed elsewhere shows how it is now");
    // closing a tab with changes
    await p.evaluate(() => NX.wins.get("code").code.type("let b = 3;\n")); const n0 = await p.evaluate((A) => document.querySelectorAll(A + ".cd-tab").length, A); await p.evaluate((A) => document.querySelector(A + ".cd-tab.on .cd-x").click(), A); await wait(300);
    ok(await p.evaluate((A) => /Save changes to short test\.js/.test((document.querySelector(A + ".nx-ask") || {}).textContent || ""), A), "closing a tab with changes asks to save them"); await p.evaluate((A) => document.querySelector(A + ".nx-ask [type=submit]").click(), A); await wait(700);
    ok(/let b = 3/.test(fs.readFileSync(small, "utf8")) && (await p.evaluate((A) => document.querySelectorAll(A + ".cd-tab").length, A)) === n0 - 1, "Save puts them in the file and closes the tab", fs.readFileSync(small, "utf8"));
    await p.evaluate(() => { NX.closeAll(); NX.setData("code-tabs", null); }); fs.unlinkSync(big); fs.unlinkSync(small);
  });
  console.log(failed ? failed + " FAILED" : "all passed"); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
