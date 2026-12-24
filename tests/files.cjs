// Nebulux OS 1.2 apps in a browser tab: File Explorer (folders, new folder and text file, rename, copy and paste,
// the Recycle Bin), Notepad opening and saving real files, Paint saving to Pictures, Photos, Media Player, Snipping
// Tool, and the Windows key opening Start when it's let go.
// node tests/files.cjs [W H]   (needs Edge or Chrome with --remote-debugging-port=9333)
const puppeteer = require(process.env.PUPPETEER || "C:/nebulux-orbit/node_modules/puppeteer-core"), path = require("path"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const W = +process.argv[2] || 1366, H = +process.argv[3] || 768, URL = "file:///" + path.resolve(__dirname, "../index.html").replace(/\\/g, "/") + "?fast";
let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 }); const errs = [];
  const c = await b.createBrowserContext(), p = await c.newPage();
  p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text()); });
  await p.setViewport({ width: W, height: H });
  await p.goto(URL, { waitUntil: "load" }); await wait(500);
  const shot = (n) => p.screenshot({ path: path.join(__dirname, "shots", "files-" + n + "-" + W + ".png") });
  const txt = (s) => p.evaluate((s) => (document.querySelector(s) || document.body).innerText, s || "body");
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 6000)) { if (await fn()) return true; await wait(150); } return false; };
  const names = () => p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-item .fx-n")].map((x) => x.textContent));
  const item = (n) => p.evaluate((n) => { const it = [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((x) => x.querySelector(".fx-n").textContent === n); if (!it) return null; const r = it.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, n);
  const pick = async (n) => { const at = await item(n); await p.mouse.click(at.x, at.y); await wait(120); };
  const dbl = async (n) => { const at = await item(n); await p.mouse.click(at.x, at.y, { clickCount: 2 }); await wait(400); };
  const tool = async (t) => { await p.click(`.win[data-app=files] [data-t=${t}]`); await wait(250); };
  // 4.8.6: New, Sort and View are buttons with a menu, like Windows 11
  const fxPick = async (t, item) => { await tool(t); await p.evaluate((item) => [...document.querySelectorAll("#ctx button")].find((b) => b.textContent.trim() === item).click(), item); await wait(250); };
  const answer = async (v) => { if (v != null) { await p.evaluate(() => { document.querySelector(".nx-ask input").value = ""; }); await p.type(".nx-ask input", v); } await p.click(".nx-ask [type=submit]"); await wait(400); };

  // sign up
  await require("./setup.cjs")(p, "Ada", "nebula1");
  ok(await p.evaluate(() => !!document.querySelector("#tb-apps [data-app=files]") && !!document.querySelector("#icons [data-app=files]")), "File Explorer is on the taskbar and the desktop");

  // a real mouse click on a desktop icon opens the app (the windows layer used to swallow these clicks)
  { const r = await p.evaluate(() => { const e = document.querySelector("#icons [data-app=settings]").getBoundingClientRect(); return { x: e.x + e.width / 2, y: e.y + e.height / 2 }; });
    await p.mouse.click(r.x, r.y); await wait(600);
    ok(await p.evaluate(() => !!NX.wins.get("settings")), "a mouse click on a desktop icon opens the app");
    await p.evaluate(() => NX.close("settings")); await wait(250); }

  // the Windows key opens Start when it's let go
  await p.keyboard.down("Meta"); await wait(50); await p.keyboard.up("Meta"); await wait(300);
  ok(await p.evaluate(() => !document.querySelector("#start").hidden), "the Windows key opens Start");
  await p.keyboard.press("Escape"); await wait(200);

  // File Explorer
  await p.click("#tb-apps [data-app=files]"); await wait(600);
  ok(JSON.stringify(await names()) === JSON.stringify(["Desktop", "Documents", "Downloads", "Pictures", "Music", "Videos"]), "File Explorer opens Home with your folders (" + (await names()) + ")");
  await dbl("Documents");
  ok((await names()).includes("Welcome.txt"), "Documents has a welcome file");
  await fxPick("new", "Folder"); await answer("Trips");
  ok((await names()).includes("Trips"), "New folder makes a folder");
  await fxPick("new", "Text document"); await answer("Shopping list.txt");
  ok((await names()).includes("Shopping list.txt"), "New text file makes a text file");
  await pick("Shopping list.txt"); await tool("rename"); await answer("Groceries.txt");
  ok((await names()).includes("Groceries.txt") && !(await names()).includes("Shopping list.txt"), "Rename renames it");
  await dbl("Groceries.txt");
  ok(await until(() => p.evaluate(() => !!document.querySelector(".win[data-app=notepad]") && document.querySelector(".win[data-app=notepad] .wt-name").textContent === "Groceries.txt")), "a text file opens in Notepad");
  await p.type(".win[data-app=notepad] textarea", "milk, eggs"); await wait(900);
  ok(await p.evaluate(async () => (await NX.fs.read("/Documents/Groceries.txt")) === "milk, eggs"), "Notepad saves the file as you type");
  await p.evaluate(() => NX.close("notepad")); await wait(300);
  await p.evaluate(() => NX.focus("files"));
  await pick("Groceries.txt"); await tool("copy"); await dbl("Trips"); await tool("paste");
  ok(JSON.stringify(await names()) === '["Groceries.txt"]', "Copy and Paste copies into a folder");
  await p.click(".win[data-app=files] [data-n=back]"); await wait(400);
  await pick("Groceries.txt"); await tool("delete");
  ok(!(await names()).includes("Groceries.txt"), "Delete removes it from the folder");
  await p.click(".win[data-app=files] [data-go='::trash']"); await wait(400);
  ok((await names()).includes("Groceries.txt"), "and it's in the Recycle Bin");
  await shot("trash");
  await pick("Groceries.txt"); await tool("restore");
  ok(!(await names()).includes("Groceries.txt"), "Restore takes it out of the Recycle Bin");
  ok(await p.evaluate(async () => (await NX.fs.read("/Documents/Groceries.txt")) === "milk, eggs"), "and puts it back where it was");
  await p.click(".win[data-app=files] [data-n=back]"); await wait(400);
  ok((await names()).includes("Groceries.txt"), "the folder shows it again");
  await pick("Trips"); await tool("delete"); await p.click(".win[data-app=files] [data-go='::trash']"); await wait(300); await tool("empty"); await answer();
  ok((await names()).length === 0, "Empty Recycle Bin empties it");
  await p.click(".win[data-app=files] [data-go='/Documents']"); await wait(400);
  await p.click(".win[data-app=files] .fx-search input"); await p.keyboard.type("groc"); await wait(200);
  ok(JSON.stringify(await names()) === '["Groceries.txt"]', "Search finds files in the folder");
  await p.keyboard.down("Control"); await p.click(".win[data-app=files] .fx-item"); await p.keyboard.press("a"); await p.keyboard.up("Control"); await wait(150);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=files] .fx-status").textContent.includes("1 selected")), "Ctrl + A while searching selects only what the search shows (not hidden files)");
  await p.evaluate(async () => { await NX.fs.write("/Documents/Gone.txt", "bye"); document.querySelector(".win[data-app=files] [data-n=reload]").click(); await new Promise((r) => setTimeout(r, 400)); const i = document.querySelector(".win[data-app=files] .fx-search input"); i.value = "gone"; i.dispatchEvent(new Event("input")); }); await wait(300);
  await p.click(".win[data-app=files] .fx-item"); await p.keyboard.down("Shift"); await p.keyboard.press("Delete"); await p.keyboard.up("Shift"); await wait(200);
  ok(await p.evaluate(() => /Recycle Bin/.test((document.querySelector(".nx-ask p") || {}).textContent || "")), "Shift + Delete asks before deleting for good");
  await p.evaluate(() => document.querySelector(".nx-ask [type=submit]").click()); await wait(400);
  ok(await p.evaluate(async () => !(await NX.fs.list("/Documents")).entries.some((e) => e.name === "Gone.txt") && !(await NX.fs.trash()).entries.some((e) => e.name === "Gone.txt")), "and the file is gone without going to the Recycle Bin");
  await p.evaluate(() => { const i = document.querySelector(".win[data-app=files] .fx-search input"); i.value = "groc"; i.dispatchEvent(new Event("input")); }); await wait(200);
  await fxPick("view", "Details"); ok(await p.evaluate(() => document.querySelector(".win[data-app=files] .fx-list").classList.contains("list")), "Details view lists files with dates and sizes");
  await shot("explorer");

  // Notepad: Save to Documents
  await p.evaluate(() => NX.open("notepad")); await wait(400);
  ok(await p.evaluate(() => [...document.querySelectorAll(".win[data-app=notepad] .np-tn")].some((b) => /Groceries\.txt/.test(b.textContent))), "Notepad comes back with its tabs, like Groceries.txt");
  await p.click(".win[data-app=notepad] [data-a=new]"); await wait(400);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=notepad] .np-tab").length >= 2 && /Untitled/.test(document.querySelector(".win[data-app=notepad] .np-tab.on").textContent)), "New tab opens a new note next to it");
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = ""; t.dispatchEvent(new Event("input")); }); await p.type(".win[data-app=notepad] textarea", "Party plans\nCake"); await wait(600);
  await p.click(".win[data-app=notepad] [data-a=save]"); await wait(400);
  ok(await p.evaluate(() => (document.querySelector(".win[data-app=notepad] .nx-ask input") || {}).value === "Party plans.txt"), "Save asks for a name, starting with the first line"); await p.keyboard.press("Enter"); await wait(600);
  ok(await p.evaluate(async () => (await NX.fs.read("/Documents/Party plans.txt")) === "Party plans\nCake"), "Notepad's Save to Documents makes a text file named from the first line");
  await p.evaluate(() => NX.close("notepad")); await wait(300);

  // Paint saves into Pictures, and Photos shows it
  await p.evaluate(() => NX.open("paint")); await wait(900);
  const cv = await p.evaluate(() => { const r = document.querySelector(".win[data-app=paint] canvas").getBoundingClientRect(); return { x: r.x + 60, y: r.y + 60 }; });
  await p.mouse.move(cv.x, cv.y); await p.mouse.down(); await p.mouse.move(cv.x + 120, cv.y + 40, { steps: 6 }); await p.mouse.up();
  const hit = await p.evaluate(() => { const r = document.querySelector(".win[data-app=paint] [data-t=save]").getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return (e && (e.dataset.t || e.tagName + "#" + e.id + "." + e.className)) + " at " + Math.round(r.x) + "," + Math.round(r.y); });
  for (let k = 0; k < 3; k++) { await p.click(".win[data-app=paint] [data-t=save]"); await wait(400); await p.evaluate(() => { const f = document.querySelector(".win[data-app=paint] .nx-ask-card"); if (f) f.requestSubmit(); }); await wait(900); if (await p.evaluate(async () => (await NX.fs.list("/Pictures")).entries.some((e) => /^Painting/.test(e.name)))) break; }
  if (!/^save/.test(hit)) console.log("  save button covered by:", hit);
  ok(await p.evaluate(async () => (await NX.fs.list("/Pictures")).entries.some((e) => /^Painting/.test(e.name))), "Paint saves the picture in Pictures");
  if (!(await p.evaluate(async () => (await NX.fs.list("/Pictures")).entries.some((e) => e.name === "Painting.png")))) console.log("  toasts:", await p.evaluate(() => NX.notes.slice(0, 3).map((n) => n.text).join(" | ")), "| pictures:", await p.evaluate(async () => (await NX.fs.list("/Pictures")).entries.map((e) => e.name).join(",")));
  await p.evaluate(() => NX.close("paint")); await wait(300);
  await p.evaluate(() => NX.open("photos")); await wait(700);
  ok(await until(() => p.evaluate(() => { const i = document.querySelector(".win[data-app=photos] .ph-tile img"); return !!i && i.naturalWidth > 0; })), "Photos shows your pictures");
  await p.click(".win[data-app=photos] .ph-tile"); await wait(500);
  ok(await until(() => p.evaluate(() => { const i = document.querySelector(".win[data-app=photos] .ph-view > img"); return !!i && i.naturalWidth > 0; })), "and opens one big");
  await shot("photos");
  await p.evaluate(() => NX.close("photos")); await wait(300);

  // Media Player and Snipping Tool open
  await p.evaluate(() => NX.open("media")); await wait(500);
  await wait(400); ok(/No music yet/.test(await txt(".win[data-app=media]")), "Media Player opens on its library and says where music goes");
  await p.evaluate(() => NX.close("media")); await wait(200);
  await p.evaluate(() => NX.open("snip")); await wait(400);
  ok(/Nebulux \+ Shift \+ S/.test(await txt(".win[data-app=snip]")), "Snipping Tool opens");
  await p.evaluate(() => NX.close("snip")); await wait(200);

  // ---------- 1.3: transparency, window keys, Alt + Tab, Lock, notifications, Task Manager ----------
  ok(await p.evaluate(() => document.documentElement.classList.contains("nofx") === !!NX.softGPU), "Transparency effects start off only when the computer draws without a graphics chip");
  await p.evaluate(() => NX.setPref("transparency", true)); await wait(200);
  ok(await p.evaluate(() => !document.documentElement.classList.contains("nofx")), "Transparency effects can be turned on");
  await p.evaluate(() => NX.open("settings", { page: "personal" })); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=transparency]").click()); await wait(200);
  ok(await p.evaluate(() => document.documentElement.classList.contains("nofx") && getComputedStyle(document.querySelector("#taskbar")).backdropFilter === "none"), "turning them off makes the taskbar and windows solid");
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=transparency]").click()); await wait(200);
  await p.evaluate(() => NX.open("notepad")); await wait(300);
  const winKey = async (k) => { await p.keyboard.down("Meta"); await p.keyboard.press(k); await p.keyboard.up("Meta"); await wait(250); };
  await winKey("ArrowLeft");
  await p.waitForFunction(() => { const r = document.querySelector(".win[data-app=notepad]").getBoundingClientRect(); return r.x <= 1 && Math.abs(r.width - innerWidth / 2) < 3; }, { timeout: 1500 }).catch(() => {}); // the snap animates (0.26 s)
  ok(await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad]").getBoundingClientRect(); return r.x <= 1 && Math.abs(r.width - innerWidth / 2) < 3; }), "Windows + Left snaps the window to the left half");
  ok(await p.evaluate(() => document.querySelector("#start").hidden), "and doesn't open Start");
  await winKey("ArrowUp");
  ok(await p.evaluate(() => NX.wins.get("notepad").snap === "q-tl"), "Windows + Up on a left half makes it the top-left quarter, like Windows 11");
  await winKey("ArrowUp");
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad]").classList.contains("maxed")), "and Up again maximizes it");
  await winKey("KeyD");
  ok(await p.evaluate(() => [...NX.wins.values()].every((w) => w.min)), "Windows + D shows the desktop");
  await winKey("KeyD");
  ok(await p.evaluate(() => NX.wins.get("notepad") && !NX.wins.get("notepad").min), "and pressing it again brings the windows back");
  await p.keyboard.down("Alt"); await p.keyboard.press("Tab"); await wait(150);
  ok(await p.evaluate(() => !document.querySelector("#switcher").hidden && document.querySelectorAll("#switcher .sw-item").length === NX.wins.size), "Alt + Tab shows your open windows");
  const target = await p.evaluate(() => document.querySelector("#switcher .sw-item.on .sw-name span").textContent);
  await p.keyboard.up("Alt"); await wait(250);
  ok(await p.evaluate((t) => document.querySelector("#switcher").hidden && t.endsWith(NX.topWin().app.name), target), "letting go of Alt switches to it (" + target + ")");
  NX_toasts: {
    await p.evaluate(() => NX.toast("A test notification"));
    await p.click("#tb-clock"); await wait(300);
    ok(/A test notification/.test(await txt("#cal")), "the notification center keeps your notifications");
    await p.click("#cal .nc-clear"); await wait(200);
    ok(/No new notifications/.test(await txt("#cal")), "Clear all clears them");
    await p.keyboard.press("Escape"); await wait(150);
    await p.click("#tb-qs"); await wait(250); await p.click("#qs [data-k=dnd]"); await wait(200); await p.keyboard.press("Escape");
    const before = await p.evaluate(() => document.querySelectorAll("#toasts .toast").length);
    await p.evaluate(() => NX.toast("Quiet please")); await wait(150);
    ok(await p.evaluate((b) => document.querySelectorAll("#toasts .toast").length === b && NX.notes[0].text === "Quiet please", before), "Do not disturb keeps notifications quiet, but saved");
    await p.evaluate(() => NX.setPref("dnd", false));
  }
  await p.keyboard.down("Control"); await p.keyboard.down("Shift"); await p.keyboard.press("Escape"); await p.keyboard.up("Shift"); await p.keyboard.up("Control"); await wait(500);
  ok(await p.evaluate(() => !!NX.wins.get("taskmgr")), "Ctrl + Shift + Esc opens Task Manager");
  ok(await p.evaluate(() => [...document.querySelectorAll(".win[data-app=taskmgr] .tm-row b")].some((b) => b.textContent === "Notepad")), "it lists the open apps");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=taskmgr] .tm-row")].find((r) => /Notepad/.test(r.innerText)).click()); await p.click(".win[data-app=taskmgr] [data-a=end]"); await wait(300);
  ok(await p.evaluate(() => !NX.wins.get("notepad")), "End task closes an app");
  await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] [data-tab=perf]").click()); await wait(1300);
  ok(/Memory/.test(await txt(".win[data-app=taskmgr]")) && await p.evaluate(() => !!document.querySelector(".win[data-app=taskmgr] .tm-graph")), "Performance shows the graphs");
  await shot("taskmgr");
  // Lock keeps your apps open
  await winKey("KeyL"); await wait(400);
  ok(await p.evaluate(() => !document.querySelector("#lock").hidden && !!NX.wins.get("taskmgr")), "Windows + L locks, and your apps stay open behind the lock screen");
  await p.mouse.click(W / 2, H / 2); await wait(400); await p.type("#lk-panel input[name=p]", "nebula1"); await p.keyboard.press("Enter"); await wait(1200);
  ok(await p.evaluate(() => !document.querySelector("#desktop").hidden && !!NX.wins.get("taskmgr")), "unlocking brings you back to them");
  await p.evaluate(() => NX.close("taskmgr")); await wait(200);
  await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "apps" }); }); await wait(600);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-tmstart]").click()); await wait(500);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=taskmgr] [data-tab=startup].on") && !!document.querySelector(".win[data-app=taskmgr] [data-su]")), "Settings > Apps > Startup apps links to Task Manager's Startup tab");
  await p.evaluate(() => NX.open("taskmgr", { tab: "perf" })); await wait(300);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=taskmgr] [data-tab=perf].on")), "and Task Manager can be opened at any tab");
  await p.evaluate(() => NX.closeAll());
  await p.evaluate(() => { NX.closeAll(); NX.open("taskmgr"); }); await wait(400);
  await p.focus(".win[data-app=taskmgr] [data-tab=procs]"); await p.keyboard.press("ArrowRight"); await wait(150);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=taskmgr] [data-tab=perf].on") && document.activeElement.dataset.tab === "perf"), "Task Manager: the Right arrow goes to the next tab");
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("ArrowLeft"); await wait(150);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=taskmgr] [data-tab=services].on")), "and Left goes back, around to the last tab");
  await p.evaluate(() => NX.closeAll());
  // 4.8.5: clicking an app in Task Manager brings its window to the front
  await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); NX.open("taskmgr"); NX.minimize("notepad"); }); await wait(500);
  await p.evaluate(() => document.querySelector('.win[data-app=taskmgr] [data-k="w:notepad"]').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))); await wait(400);
  ok(await p.evaluate(() => { const w = NX.wins.get("notepad"); return !w.min && w.el.classList.contains("active"); }), "Task Manager: a double-click on an app switches to it, even when it's minimized");
  await p.evaluate(() => NX.closeAll());
  await p.evaluate(() => { NX.closeAll(); NX.setPref("startup", []); NX.open("taskmgr", { tab: "startup" }); }); await wait(400);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] .tm-cnt").textContent === "None are on"), "Task Manager Startup says how many apps are on (none)");
  await p.evaluate(() => document.querySelector('.win[data-app=taskmgr] [data-su="files"]').click()); await wait(150);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] .tm-cnt").textContent === "1 app is on"), "and counts one when it's switched on");
  await p.evaluate(() => { document.querySelector('.win[data-app=taskmgr] [data-su="files"]').click(); NX.closeAll(); });

  // ---------- 1.4: Windows 11 touches ----------
  ok(await p.evaluate(() => !!document.querySelector("#tb-start img.tb-neb") && /nebulux-64\.png/.test(document.querySelector("#tb-start img").src)), "the Start button is the Nebulux nebula");
  const narrow = W < 560;
  ok(await p.evaluate((narrow) => narrow ? !!document.querySelector("#tb-search") : (innerWidth <= 860 || /Search/.test(document.querySelector("#tb-search").innerText)) && !!document.querySelector("#tb-search").offsetWidth && !!document.querySelector("#tb-tview").offsetWidth && !!document.querySelector("#tb-widgets").offsetWidth, narrow), narrow ? "the taskbar has Search (Task View and Widgets are on the keyboard on a phone)" : "the taskbar has a Search box, Task View and Widgets");
  await p.click("#tb-start"); await wait(300); await p.click("#start [data-allapps]"); await wait(250);
  ok(await p.evaluate(() => /All apps/.test(document.querySelector("#start").innerText) && document.querySelectorAll("#start .sm-letter").length >= 5), "Start has All apps, A to Z");
  await p.click("#start [data-back]"); await wait(200);
  ok(await p.evaluate(() => /Groceries\.txt/.test(document.querySelector("#start .sm-rec").innerText)), "Recommended shows files you opened recently");
  await p.keyboard.press("Escape"); await wait(200);
  await p.evaluate(() => { NX.open("notepad"); NX.open("calculator"); }); await wait(400);
  if (narrow) { await winKey("Tab"); await wait(200); } else { await p.click("#tb-tview"); await wait(300); }
  ok(await p.evaluate(() => !document.querySelector("#taskview").hidden && document.querySelectorAll("#taskview .tv-card").length === NX.wins.size), "Task View shows every open window");
  await shot("taskview");
  await p.evaluate(() => [...document.querySelectorAll("#taskview .tv-card")].find((c) => /Notepad|Party plans/.test(c.innerText)).click()); await wait(250);
  ok(await p.evaluate(() => document.querySelector("#taskview").hidden && NX.topWin().id === "notepad"), "clicking a window in Task View switches to it");
  const mx = await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad] .wb-max").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (!narrow) { await p.mouse.move(mx.x, mx.y); await wait(900);
  ok(await p.evaluate(() => !document.querySelector("#snapfly").hidden && document.querySelectorAll("#snapfly .sf-lay").length === (innerWidth >= 1200 ? 6 : 4)), "hovering over maximize shows snap layouts");
  await shot("snaplayouts");
  await p.evaluate(() => document.querySelectorAll("#snapfly .sf-lay")[3].querySelectorAll(".sf-zone")[3].click()); await wait(250);
  ok(await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad]").getBoundingClientRect(), A = document.querySelector("#windows").getBoundingClientRect(); return Math.abs(r.x - A.width / 2) < 3 && Math.abs(r.width - A.width / 2) < 3 && Math.abs(r.height - A.height / 2) < 3; }), "picking a zone snaps the window there (bottom-right quarter)"); }
  await p.evaluate(() => { NX.close("notepad"); NX.close("calculator"); }); await wait(300);
  if (narrow) { await winKey("KeyW"); await wait(400); } else { await p.click("#tb-widgets"); await wait(400); }
  ok(await p.evaluate(() => !document.querySelector("#widgets").hidden && /Weather/i.test(document.querySelector("#widgets").innerText) && /Recent files/i.test(document.querySelector("#widgets").innerText)), "Widgets opens with the weather and recent files");
  await p.keyboard.press("Escape"); await wait(200);
  await p.evaluate(async () => { await NX.fs.create(await NX.folder("Desktop"), "On my desktop.txt", false); NX.filesChanged(); }); await wait(500);
  ok(await p.evaluate(() => [...document.querySelectorAll("#icons .dicon.dfile")].some((d) => /On my desktop\.txt/.test(d.innerText))), "files in the Desktop folder show on the desktop");
  await shot("desktop-files");

  // ---------- 3.0: Settings like Windows 11, and web apps in the Store ----------
  await p.evaluate(() => NX.close("settings")); await wait(300);
  await p.evaluate(() => NX.open("settings")); await wait(400);
  ok(await p.evaluate(() => /Home/.test(document.querySelector(".win[data-app=settings] .s-main h1").textContent) && document.querySelectorAll(".win[data-app=settings] .s-hcard").length === 4), "Settings opens on Home, with your account, the PC, Wi-Fi and Bluetooth");
  await shot("settings-home");
  ok(await p.evaluate(() => ["Home", "System", "Bluetooth & devices", "Network & internet", "Personalization", "Apps", "Accounts", "Time & language", "Gaming", "Accessibility", "Privacy & security", "Nebulux Update"].every((n) => [...document.querySelectorAll(".win[data-app=settings] .s-nav span")].some((x) => x.textContent === n))), "the pages are the Windows 11 ones (with Nebulux Update)");
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-p=system]").click()); await wait(250);
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=settings] .s-link")].find((b) => /About/.test(b.textContent)).click()); await wait(250);
  ok(await p.evaluate(() => /System.*About/.test(document.querySelector(".win[data-app=settings] .s-main h1").textContent) && /Device specifications/.test(document.querySelector(".win[data-app=settings]").innerText)), "About is inside System, with the path in the title");
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-p=access]").click()); await wait(250);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=anim]").click()); await wait(150);
  ok(await p.evaluate(() => document.documentElement.classList.contains("noanim")), "Accessibility can turn animations off");
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=anim]").click()); await wait(150);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-p=privacy]").click()); await wait(250);
  await p.evaluate(() => document.querySelector("#s-clearrecent").click()); await wait(250);
  ok(await p.evaluate(() => NX.data("recent-files", []).length === 0), "Privacy & security clears recently opened files");
  await p.evaluate(() => NX.close("settings")); await wait(250);
  await p.evaluate(() => NX.open("store")); await wait(500);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=store] .st-row").length >= 8 && /Watch/.test(document.querySelector(".win[data-app=store]").innerText)), "the Store's Home has rows of apps (Watch, Listen, Chat and share...)");
  ok(await p.evaluate(() => ["netflix", "spotify", "whatsapp", "word", "excel", "discord", "xboxcloud", "chatgpt"].every((id) => NX.apps[id] && NX.apps[id].webapp)), "it has the big apps: Netflix, Spotify, WhatsApp, Word, Excel, Discord, Xbox Cloud Gaming, ChatGPT");
  await shot("store-home");
  await p.evaluate(() => document.querySelector('.win[data-app=store] .st-card[data-app=netflix]').click()); await wait(300);
  await p.evaluate(() => document.querySelector('.win[data-app=store] [data-get=netflix]').click());
  ok(await until(() => p.evaluate(() => NX.prefs().installed.includes("netflix")), 6000), "Get installs Netflix");
  ok(await p.evaluate(() => !!document.querySelector("#icons [data-app=netflix]")), "and it shows on the desktop");
  ok(await p.evaluate(() => { NX.close("store"); return true; })); await wait(300); await p.evaluate(() => NX.open("store")); await wait(500);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=store] .st-rowwrap .st-arrow.r").length >= 5), "every row of apps has arrow buttons");
  ok(await p.evaluate(() => ["steam", "minecraft", "vlc", "libreoffice", "gimp"].every((id) => NX.apps[id] && NX.apps[id].native)), "the Store has real apps too: Steam, Minecraft, VLC, LibreOffice, GIMP");
  await p.evaluate(() => NX.close("store")); await wait(200);

  // Start search: a details panel with Pin to taskbar (like Windows 11)
  await p.click("#tb-start"); await wait(300); await p.type("#start .sm-search input", "photos"); await wait(400);
  ok(await p.evaluate(() => /Pin to taskbar|Unpin from taskbar/.test((document.querySelector("#start .sm-detail") || {}).innerText || "")), "searching shows the app's details, with Pin to taskbar");
  const pinnedBefore = await p.evaluate(() => NX.prefs().pinned.includes("photos"));
  await p.evaluate(() => document.querySelector("#start .sm-detail [data-da=pin]").click()); await wait(300);
  ok(await p.evaluate((b) => NX.prefs().pinned.includes("photos") !== b && !!document.querySelector("#tb-apps [data-app=photos]") !== b, pinnedBefore), "Pin to taskbar in the search details puts it on the taskbar");
  await p.keyboard.press("Escape"); await wait(200);

  // Start search finds settings and files too
  await p.click("#tb-start"); await wait(300); await p.type("#start .sm-search input", "wallpaper"); await wait(500);
  ok(await p.evaluate(() => [...document.querySelectorAll("#start [data-spage]")].some((b) => b.dataset.spage === "personal")), "Start search finds settings (wallpaper: Personalization)");
  await p.evaluate(() => { const i = document.querySelector("#start .sm-search input"); i.value = ""; i.dispatchEvent(new Event("input")); }); await p.type("#start .sm-search input", "party"); await wait(800);
  ok(await p.evaluate(() => [...document.querySelectorAll("#start [data-sfile]")].some((b) => /Party plans.txt/.test(b.textContent))), "and files (party: Party plans.txt)");
  await p.keyboard.press("Escape"); await wait(200);

  // the battery: the bar goes down with the charge and changes color; Battery saver turns it yellow
  const setBatt = (percent, charging) => p.evaluate((percent, charging) => { NX.battery = { present: true, percent, charging }; document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "battery" })); }, percent, charging);
  const bstate = () => p.evaluate(() => { const s = document.querySelector("#tb-tray .nx-batt"); return s ? { cls: s.getAttribute("class"), w: +s.querySelector(".nx-bfill").getAttribute("width"), t: document.querySelector("#tb-tray .tb-batt").title } : null; });
  await p.evaluate(() => { NX.setPref("saver", false); NX.setPref("saverAuto", true); });
  await setBatt(90, false); const b90 = await bstate();
  await setBatt(40, false); const b40 = await bstate();
  ok(b90 && b40 && b40.w < b90.w && /b-ok/.test(b40.cls) && /Battery 40%/.test(b40.t), "the battery bar goes down with the charge");
  await setBatt(40, true); ok(/b-charging/.test((await bstate()).cls), "it turns green while charging");
  await setBatt(9, false); ok(/b-critical/.test((await bstate()).cls) === false && /b-saver/.test((await bstate()).cls), "at 20% or less Battery saver turns on by itself, and the bar turns yellow");
  ok(await p.evaluate(() => document.documentElement.classList.contains("saver") && document.documentElement.classList.contains("noanim")), "Battery saver turns off effects and animations");
  await p.evaluate(() => NX.setPref("saver", false)); await wait(100);
  ok(/b-critical/.test((await bstate()).cls) && await p.evaluate(() => NX.prefs().saverAuto === false), "turning it off by hand keeps it off, and the bar is red at 10% or less");
  await setBatt(18, false); ok(/b-low/.test((await bstate()).cls), "orange at 20% or less");
  await setBatt(60, false); await p.click("#tb-tray"); await wait(300);
  ok(await p.evaluate(() => !!document.querySelector("#qs [data-k=saver]") && !document.querySelector("#qs [data-k=saver]").classList.contains("on")), "quick settings has Battery saver");
  await p.evaluate(() => document.querySelector("#qs [data-k=saver]").click()); await wait(200);
  ok(/b-saver/.test((await bstate()).cls) && await p.evaluate(() => document.querySelector("#qs [data-k=saver]").classList.contains("on")), "turning it on turns the battery bar yellow");
  await p.keyboard.press("Escape"); await wait(200);
  await p.evaluate(() => NX.open("settings", { page: "system" })); await wait(400);
  ok(/Power & battery/.test(await txt(".win[data-app=settings]")) && /Battery saver is on/.test(await txt(".win[data-app=settings]")), "Settings > System shows the battery and Battery saver");
  await p.evaluate(() => { NX.close("settings"); NX.setPref("saver", false); NX.setPref("saverAuto", true); }); await setBatt(100, false); await wait(300);

  // 3.2: clipboard history (Nebulux + V)
  await p.evaluate(() => { NX.setData("clip-history", []); NX.open("notepad"); }); await wait(500);
  const npSel = ".win[data-app=notepad] textarea";
  await p.evaluate((s) => { const ta = document.querySelector(s); ta.value = ""; ta.focus(); }, npSel);
  await p.type(npSel, "hello nebula");
  await p.evaluate((s) => { const ta = document.querySelector(s); ta.focus(); ta.select(); document.dispatchEvent(new ClipboardEvent("copy", { bubbles: true })); }, npSel); await wait(200);
  await p.evaluate((s) => { const ta = document.querySelector(s); ta.value = "second copy"; ta.select(); document.dispatchEvent(new ClipboardEvent("copy", { bubbles: true })); }, npSel); await wait(200);
  ok(await p.evaluate(() => NX.clip.list().map((x) => x.t).join("|") === "second copy|hello nebula"), "copied text goes into clipboard history, newest first");
  await p.evaluate((s) => { const ta = document.querySelector(s); ta.value = ""; ta.focus(); }, npSel);
  await p.keyboard.down("Meta"); await p.keyboard.press("v"); await p.keyboard.up("Meta"); await wait(300);
  ok(await p.evaluate(() => !document.querySelector("#clip").hidden && document.querySelectorAll("#clip .cl-item").length === 2), "Nebulux + V opens clipboard history");
  await p.evaluate(() => document.querySelector("#clip [data-pin=\"1\"]").click()); await wait(150);
  ok(await p.evaluate(() => NX.clip.list()[0].pin && NX.clip.list()[0].t === "hello nebula"), "pinning moves an item to the top and keeps it");
  await p.evaluate(() => document.querySelector("#clip .cl-item[data-i=\"0\"]").click()); await wait(300);
  ok(await p.evaluate((s) => document.querySelector(s).value === "hello nebula" && document.querySelector("#clip").hidden, npSel), "clicking an item pastes it where you were typing");
  await p.keyboard.down("Meta"); await p.keyboard.press("v"); await p.keyboard.up("Meta"); await wait(300);
  await p.evaluate(() => document.querySelector("#clip .cl-clear").click()); await wait(150);
  ok(await p.evaluate(() => NX.clip.list().length === 1 && NX.clip.list()[0].pin), "Clear all keeps pinned items");
  await p.keyboard.press("Escape"); await wait(150);
  await p.evaluate(() => NX.setPref("cliphist", false));
  await p.evaluate((s) => { const ta = document.querySelector(s); ta.value = "secret"; ta.focus(); ta.select(); document.dispatchEvent(new ClipboardEvent("copy", { bubbles: true })); }, npSel); await wait(200);
  ok(await p.evaluate(() => !NX.clip.list().some((x) => x.t === "secret")), "with clipboard history off, nothing is kept");
  await p.evaluate(() => { NX.setPref("cliphist", true); NX.close("notepad"); }); await wait(300);

  // 3.2: Sticky Notes
  await p.evaluate(() => { NX.setData("sticky-notes", []); NX.open("notes"); }); await wait(500);
  ok(await p.evaluate(() => /No notes yet/.test(document.querySelector(".win[data-app=notes]").innerText)), "Sticky Notes opens empty");
  await p.click(".win[data-app=notes] [data-a=new]"); await wait(200);
  await p.keyboard.type("Buy milk");
  await p.click(".win[data-app=notes] [data-a=new]"); await wait(200);
  await p.keyboard.type("Call Sam");
  await wait(500);
  ok(await p.evaluate(() => NX.data("sticky-notes", []).map((n) => n.t).join("|") === "Call Sam|Buy milk"), "new notes save as you type, newest first");
  await p.evaluate(() => { document.querySelector(".win[data-app=notes] .stn-note:last-child .stn-more").click(); document.querySelector(".win[data-app=notes] .sn-more [data-c=sky]").click(); }); await wait(400);
  ok(await p.evaluate(() => NX.data("sticky-notes", []).find((n) => n.t === "Buy milk").c === "sky" && !!document.querySelector(".win[data-app=notes] .stn-note.c-sky")), "a note changes color");
  await p.type(".win[data-app=notes] .stn-q", "milk"); await wait(200);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=notes] .stn-note").length === 1), "search finds notes");
  await p.evaluate(() => { const q = document.querySelector(".win[data-app=notes] .stn-q"); q.value = ""; q.dispatchEvent(new Event("input")); });
  await p.evaluate(() => document.querySelector(".win[data-app=notes] .stn-note .stn-del").click()); await wait(400);
  ok(await p.evaluate(() => NX.data("sticky-notes", []).length === 1 && !document.querySelector(".win[data-app=notes] .stn-undo").hidden), "deleting a note offers Undo");
  await p.click(".win[data-app=notes] [data-a=undo]"); await wait(400);
  ok(await p.evaluate(() => NX.data("sticky-notes", []).length === 2), "Undo brings it back");
  await p.evaluate(() => NX.close("notes")); await wait(300);

  // 3.2: night light on a schedule
  ok(await p.evaluate(() => { const H = NX.shell.nightHours, at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; }; return H("21:00", "07:00", at(23, 0)) && H("21:00", "07:00", at(6, 59)) && !H("21:00", "07:00", at(7, 0)) && !H("21:00", "07:00", at(12, 0)) && H("13:00", "14:00", at(13, 30)); }), "night light hours work, also past midnight");
  await p.evaluate(() => { const d = new Date(), f = (n) => String(n).padStart(2, "0"), a = new Date(d - 3600000), b = new Date(+d + 3600000); NX.setPref("night", false); NX.setPref("nightFrom", f(a.getHours()) + ":" + f(a.getMinutes())); NX.setPref("nightTo", f(b.getHours()) + ":" + f(b.getMinutes())); NX.setPref("nightSched", true); }); await wait(300);
  ok(await p.evaluate(() => NX.prefs().night === true && document.querySelector("#night").classList.contains("on")), "inside the scheduled hours, night light turns on by itself");
  await p.evaluate(() => NX.open("settings", { page: "system" })); await wait(400);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=settings] [data-time]").length === 2), "Settings shows the night light hours");
  await p.evaluate(() => { NX.close("settings"); NX.setPref("nightSched", false); NX.setPref("night", false); }); await wait(300);

  // 3.2: virtual desktops
  const vis = (id) => p.evaluate((id) => { const w = document.querySelector(".win[data-app=" + id + "]"); return !!w && getComputedStyle(w).display !== "none"; }, id);
  const onBar = (id) => p.evaluate((id) => !!document.querySelector("#tb-apps [data-app=" + id + "].run, #tb-apps [data-app=" + id + "].on, #tb-apps [data-app=" + id + "][data-run]") || [...document.querySelectorAll("#tb-apps [data-app=" + id + "]")].some((b) => /run|open|active/.test(b.className)), id);
  await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(400);
  await p.keyboard.down("Control"); await p.keyboard.down("Meta"); await p.keyboard.press("d"); await p.keyboard.up("Meta"); await p.keyboard.up("Control"); await wait(400);
  ok(await p.evaluate(() => NX.desks.list().length === 2 && NX.desks.list()[1].current), "Ctrl + Nebulux + D adds a desktop and goes to it");
  ok(!(await vis("notepad")), "the new desktop starts empty: Notepad stays on Desktop 1");
  await p.evaluate(() => NX.open("calculator")); await wait(400);
  await p.keyboard.down("Control"); await p.keyboard.down("Meta"); await p.keyboard.press("ArrowLeft"); await p.keyboard.up("Meta"); await p.keyboard.up("Control"); await wait(400);
  ok(await vis("notepad") && !(await vis("calculator")) && await p.evaluate(() => NX.desks.list()[0].current), "Ctrl + Nebulux + Left goes back: Notepad shows, Calculator stays on Desktop 2");
  ok(await p.evaluate(() => ![...document.querySelectorAll("#tb-apps [data-app=calculator]")].length), "the taskbar shows only this desktop's windows");
  await p.evaluate(() => NX.focus("calculator")); await wait(400);
  ok(await vis("calculator") && await p.evaluate(() => NX.desks.list()[1].current), "bringing up a window on another desktop goes there");
  await p.evaluate(() => NX.taskView()); await wait(400);
  ok(await p.evaluate(() => document.querySelectorAll("#taskview .tv-dk").length === 2 && !!document.querySelector("#taskview .tv-dkadd")), "Task View shows the desktops and New desktop");
  await p.evaluate(() => document.querySelector("#taskview .tv-dk:first-child").click()); await wait(400);
  ok(await p.evaluate(() => NX.desks.list()[0].current && !document.querySelector("#taskview").hidden), "clicking a desktop in Task View switches to it");
  await p.evaluate(() => { document.querySelector("#taskview").hidden = true; NX.desks.move("calculator", NX.desks.list()[0].id); }); await wait(300);
  ok(await vis("calculator") && await vis("notepad"), "a window can move to another desktop");
  await p.evaluate(() => { NX.desks.rename(NX.desks.list()[1].id, "School"); NX.desks.go(NX.desks.list()[1].id); }); await wait(300);
  ok(await p.evaluate(() => NX.desks.list()[1].name === "School" && /School/.test(document.querySelector("#deskflash").textContent)), "desktops can be renamed, and switching shows its name");
  await p.keyboard.down("Control"); await p.keyboard.down("Meta"); await p.keyboard.press("F4"); await p.keyboard.up("Meta"); await p.keyboard.up("Control"); await wait(400);
  ok(await p.evaluate(() => NX.desks.list().length === 1) && await vis("notepad") && await vis("calculator"), "Ctrl + Nebulux + F4 closes a desktop; its windows move over");
  await p.evaluate(() => NX.closeAll()); await wait(300);

  // 3.2: Widgets show Sticky Notes and the battery
  await p.evaluate(() => { NX.setData("sticky-notes", [{ id: "w1", t: "Widget note", c: "mint", at: Date.now() }]); NX.battery = { present: true, percent: 64, charging: false }; NX.widgets(); }); await wait(700);
  ok(await p.evaluate(() => /Widget note/.test(document.querySelector("#widgets").innerText) && /64%/.test(document.querySelector("#widgets .wg-batt").innerText)), "Widgets show your Sticky Notes and the battery");
  await p.evaluate(() => document.querySelector("#widgets [data-note=w1]").click()); await wait(500);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=notes]") && document.querySelector("#widgets").hidden), "a note in Widgets opens Sticky Notes");
  await p.evaluate(() => { NX.close("notes"); NX.battery = { present: true, percent: 100, charging: false }; }); await wait(300);

  // 3.2: the lock screen shows the network and the battery
  await p.evaluate(() => { NX.battery = { present: true, percent: 47, charging: false }; NX.shell.lockKeep(); }); await wait(1300);
  ok(await p.evaluate(() => /47%/.test(document.querySelector("#lk-status").textContent) && !!document.querySelector("#lk-status .nx-batt")), "the lock screen shows the network and the battery");
  await p.mouse.click(W / 2, H / 2); await wait(400); await p.type("#lk-panel input[name=p]", "nebula1"); await p.keyboard.press("Enter"); await wait(1300);
  await p.evaluate(() => { NX.battery = { present: true, percent: 100, charging: false }; });

  // 3.2: File Explorer tabs
  await p.evaluate(() => { NX.closeAll(); NX.open("files", { place: "Documents" }); }); await wait(700);
  const tabsOf = () => p.evaluate(() => NX.wins.get("files").tabs.list());
  ok((await tabsOf()).length === 1 && (await tabsOf())[0].name === "Documents", "File Explorer starts with one tab");
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.down("Control"); await p.keyboard.press("t"); await p.keyboard.up("Control"); await wait(600);
  ok((await tabsOf()).length === 2 && (await tabsOf())[1].on && (await tabsOf())[1].name === "Home", "Ctrl + T opens a new tab at Home");
  await p.evaluate(() => document.querySelector(".win[data-app=files] .fx-tab[data-tab=\"0\"]").click()); await wait(600);
  ok((await tabsOf())[0].on && /Party plans/.test(await txt(".win[data-app=files] .fx-list")), "clicking a tab goes back to its folder");
  await p.evaluate(() => NX.wins.get("files").tabs.add()); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=files] .fx-tabx[data-tabx=\"2\"]").click()); await wait(500);
  ok((await tabsOf()).length === 2, "a tab closes with its x");
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.down("Control"); await p.keyboard.press("w"); await p.keyboard.up("Control"); await wait(500);
  ok((await tabsOf()).length === 1 && await p.evaluate(() => !!NX.wins.get("files")), "Ctrl + W closes the tab you're on");
  await p.evaluate(() => NX.close("files")); await wait(300);

  // 3.2: Get Started
  await p.evaluate(() => NX.open("tips")); await wait(500);
  ok(await p.evaluate(() => /Welcome to Nebulux OS/.test(document.querySelector(".win[data-app=tips]").innerText)), "Get Started opens with a welcome");
  await p.evaluate(() => document.querySelector(".win[data-app=tips] .gs-hero [data-p=basics]").click()); await wait(200);
  await p.evaluate(() => document.querySelector(".win[data-app=tips] .gs-foot [data-p=keys]").click()); await wait(200);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=tips] .gs-keys kbd").length > 20 && /Clipboard history/.test(document.querySelector(".win[data-app=tips]").innerText)), "it lists the shortcuts");
  await p.evaluate(() => document.querySelector(".win[data-app=tips] .gs-nav [data-p=more]").click()); await wait(200);
  await p.evaluate(() => document.querySelector(".win[data-app=tips] [data-go=personal]").click()); await wait(500);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=settings]") && /Personalization|Background/.test(document.querySelector(".win[data-app=settings]").innerText)), "its buttons open the right place");
  await p.evaluate(() => { NX.close("settings"); NX.close("tips"); }); await wait(300);

  // 3.2: Focus sessions in Clock
  await p.evaluate(() => { NX.setPref("dnd", false); NX.open("clock"); }); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=clock] [data-v=fo]").click()); await wait(200);
  await p.evaluate(() => document.querySelector(".win[data-app=clock] [data-a=fo25]").click()); await wait(300);
  ok(await p.evaluate(() => NX.focusSession.on() && NX.prefs().dnd === true && !!document.querySelector(".win[data-app=clock] .clk-ring")), "a focus session starts and turns on Do not disturb");
  await p.evaluate(() => NX.close("clock")); await wait(300);
  ok(await p.evaluate(() => NX.focusSession.on()), "it keeps going with Clock closed");
  await p.evaluate(() => NX.focusSession.finish(true)); await wait(200);
  ok(await p.evaluate(() => !NX.focusSession.on() && NX.prefs().dnd === false && NX.focusSession.today() === 1), "when it's done, Do not disturb goes back and the session counts");
  await p.evaluate(() => { NX.open("clock"); }); await wait(300); await p.evaluate(() => document.querySelector(".win[data-app=clock] [data-v=fo]").click()); await wait(200);
  ok(await p.evaluate(() => /1 session today/.test(document.querySelector(".win[data-app=clock]").innerText)), "Clock shows today's focus sessions");
  await p.evaluate(() => NX.close("clock")); await wait(300);

  // 3.2: color filters, Show desktop, Settings search
  await p.evaluate(() => NX.open("settings", { page: "access" })); await wait(400);
  await p.evaluate(() => { const c = document.querySelector(".win[data-app=settings] [data-cfsel]"); c.value = "gray"; c.dispatchEvent(new Event("change")); }); await wait(200);
  ok(await p.evaluate(() => document.documentElement.classList.contains("cf-gray") && getComputedStyle(document.body).filter.includes("grayscale")), "Color filters turn the screen grayscale");
  await p.evaluate(() => { const c = document.querySelector(".win[data-app=settings] [data-cfsel]"); c.value = "deutan"; c.dispatchEvent(new Event("change")); }); await wait(200);
  ok(await p.evaluate(() => document.documentElement.classList.contains("cf-deutan") && !document.documentElement.classList.contains("cf-gray") && getComputedStyle(document.body).filter.includes("nx-cf-deutan") && !!document.querySelector("#nx-cf-deutan feColorMatrix")), "the red-green color filter shifts the screen's colors");
  await p.evaluate(() => { const c = document.querySelector(".win[data-app=settings] [data-cfsel]"); c.value = "none"; c.dispatchEvent(new Event("change")); }); await wait(200);
  ok(await p.evaluate(() => !document.documentElement.classList.contains("cf-gray") && !document.documentElement.classList.contains("cf-deutan")), "and back");
  // Find my pointer: press and let go of Ctrl
  await p.evaluate(() => NX.setPref("findPointer", true)); await p.mouse.move(200, 300);
  await p.keyboard.down("Control"); await p.keyboard.up("Control"); await wait(100);
  ok(await p.evaluate(() => { const r = document.querySelector(".nx-findptr"); return !!r && r.style.left === "200px" && r.style.top === "300px"; }), "Find my pointer shows rings at the pointer when Ctrl is pressed alone");
  await wait(1200); await p.keyboard.down("Control"); await p.keyboard.press("c"); await p.keyboard.up("Control"); await wait(100);
  ok(await p.evaluate(() => !document.querySelector(".nx-findptr")), "but not for Ctrl + C");
  await p.evaluate(() => NX.setPref("findPointer", false));
  await p.click("#tb-showdesk"); await wait(300);
  ok(await p.evaluate(() => NX.wins.get("settings").min), "the corner of the taskbar shows the desktop");
  await p.click("#tb-showdesk"); await wait(300);
  ok(await p.evaluate(() => !NX.wins.get("settings").min), "and a second click brings the windows back");
  await p.evaluate(() => NX.close("settings")); await wait(300);
  await p.click("#tb-start"); await wait(300); await p.type("#start .sm-search input", "clipboard"); await wait(400);
  ok(await p.evaluate(() => [...document.querySelectorAll("#start [data-spage]")].some((b) => b.dataset.spage === "system")), "Start search finds new settings (clipboard: System)");
  await p.keyboard.press("Escape"); await wait(200);

  // 3.2: Photos slideshow
  await p.evaluate(() => NX.open("photos")); await wait(800);
  await p.evaluate(() => document.querySelector(".win[data-app=photos] [data-p=slide]").click()); await wait(800);
  ok(await p.evaluate(() => NX.wins.get("photos").slideshow.on() && document.querySelector(".win[data-app=photos] .ph").classList.contains("ph-show")), "Photos slideshow starts");
  await p.keyboard.press("Escape"); await wait(300);
  ok(await p.evaluate(() => !NX.wins.get("photos").slideshow.on() && !document.querySelector(".win[data-app=photos] .ph").classList.contains("ph-show")), "Esc stops the slideshow");
  await p.evaluate(() => NX.close("photos")); await wait(300);

  // 3.2: Calculator history
  await p.evaluate(() => { NX.setData("calc-history", []); NX.open("calculator"); }); await wait(400);
  await p.evaluate(() => { const k = (x) => document.querySelector(".win[data-app=calculator] [data-k=\"" + x + "\"]").click(); ["1", "2", "+", "3", "0", "="].forEach(k); ["c", "7", "*", "6", "="].forEach(k); }); await wait(200);
  await p.evaluate(() => document.querySelector(".win[data-app=calculator] .c-hbtn").click()); await wait(200);
  ok(await p.evaluate(() => { const H = [...document.querySelectorAll(".win[data-app=calculator] .c-hi b")].map((b) => b.textContent); return H.join(",") === "42,42"; }), "Calculator keeps a history of answers");
  await p.evaluate(() => document.querySelector(".win[data-app=calculator] .c-hi[data-h=\"1\"]").click()); await wait(200);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=calculator] .c-val").textContent === "42" && document.querySelector(".win[data-app=calculator] .c-expr").textContent.includes("12 + 30")), "clicking an answer in History uses it again");
  await p.evaluate(() => NX.close("calculator")); await wait(300);

  // 3.2: your own picture as the background
  await p.evaluate(async () => { const c = document.createElement("canvas"); c.width = 2400; c.height = 1600; const g = c.getContext("2d"); g.fillStyle = "#1e90ff"; g.fillRect(0, 0, 2400, 1600); const b = await new Promise((r) => c.toBlob(r, "image/png")); await NX.setWallpaperFile(new File([b], "sky.png", { type: "image/png" })); }); await wait(400);
  ok(await p.evaluate(() => NX.prefs().wallpaper === "custom" && getComputedStyle(document.documentElement).getPropertyValue("--wall").includes("data:image/jpeg")), "Browse photos makes your own picture the background (resized)");
  await p.evaluate(() => NX.open("settings", { page: "personal" })); await wait(400);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=settings] [data-wallc].on") && !!document.querySelector(".win[data-app=settings] #s-wallfile")), "Personalization shows your picture and Browse photos");
  await p.evaluate(() => { document.querySelector(".win[data-app=settings] [data-wall=\"0\"]").click(); }); await wait(300);
  ok(await p.evaluate(() => NX.prefs().wallpaper === 0), "and a built-in background can be picked again");
  // 4.8.5: right-click a picture in File Explorer > Set as desktop background
  await p.evaluate(() => { NX.closeAll(); NX.open("files", { path: "/Pictures" }); }); await until(async () => (await names()).includes("Painting.png"));
  { const at = await item("Painting.png"); await p.mouse.click(at.x, at.y, { button: "right" }); await wait(250); }
  ok(await p.evaluate(() => [...document.querySelectorAll("#ctx button")].some((b) => /Set as desktop background/.test(b.textContent))), "File Explorer: right-clicking a picture offers Set as desktop background");
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Set as desktop background/.test(b.textContent)).click());
  ok(await until(() => p.evaluate(() => NX.prefs().wallpaper === "custom")), "and it makes that picture the background");
  await p.evaluate(() => { NX.setPref("wallpaper", 0); NX.closeAll(); }); await wait(200);
  // 4.8.5: Downloads shows the newest first (its own order; other folders keep theirs)
  await p.evaluate(async () => { await NX.fs.write("/Downloads/aaa-older.txt", "1"); await new Promise((r) => setTimeout(r, 1100)); await NX.fs.write("/Downloads/zzz-newer.txt", "2"); NX.setData("fx-sort-dl", null); NX.open("files", { path: "/Downloads" }); });
  ok(await until(async () => { const n = await names(); return n.indexOf("zzz-newer.txt") > -1 && n.indexOf("zzz-newer.txt") < n.indexOf("aaa-older.txt"); }), "File Explorer: Downloads shows the newest download first");
  await p.evaluate(async () => { NX.closeAll(); await NX.fs.remove(["/Downloads/aaa-older.txt", "/Downloads/zzz-newer.txt"]).catch(() => {}); }); await wait(200);
  await p.evaluate(() => NX.close("settings")); await wait(300);

  // 3.2: battery time left
  ok(await p.evaluate(() => { NX.battery = { present: true, percent: 55, charging: false, minutes: 200 }; const a = NX.battLeft(); NX.battery = { present: true, percent: 40, charging: true, minutes: 65 }; const b = NX.battLeft(); NX.battery = { present: true, percent: 100, charging: false }; return a === "About 3 h 20 min left" && b === "1 h 5 min until full" && NX.battLeft() === ""; }), "the battery says how much time is left, or until full");

  // 3.2: Alarms in Clock
  await p.evaluate(() => { NX.setData("alarms", []); NX.open("clock"); }); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=clock] [data-v=al]").click()); await wait(200);
  await p.evaluate(() => { const f = document.querySelector(".win[data-app=clock] .al-new"); f.t.value = "06:30"; f.n.value = "School"; f.querySelectorAll(".al-days input")[1].checked = true; f.querySelectorAll(".al-days input")[3].checked = true; f.querySelector("[type=submit]").click(); }); await wait(300);
  ok(await p.evaluate(() => { const L = NX.alarms.list(); return L.length === 1 && L[0].time === "06:30" && L[0].days.join() === "1,3" && /Mon, Wed/.test(document.querySelector(".win[data-app=clock] .al-list").innerText); }), "Alarms: an alarm is added with its days");
  await p.evaluate(() => NX.close("clock")); await wait(300);
  ok(await p.evaluate(() => { let rang = 0; const h = () => rang++; document.addEventListener("nx:alarm", h); const mon = new Date(); mon.setDate(mon.getDate() + ((1 - mon.getDay() + 7) % 7)); mon.setHours(6, 30, 0, 0); NX.alarms.check(mon); NX.alarms.check(mon); const tue = new Date(+mon + 864e5); NX.alarms.check(tue); document.removeEventListener("nx:alarm", h); return rang === 1; }), "it rings once at its time, only on its days, also with Clock closed");
  ok(await p.evaluate(() => { NX.alarms.add("08:00", [], "Once"); const d = new Date(); d.setHours(8, 0, 0, 0); NX.alarms.check(d); const a = NX.alarms.list().find((x) => x.name === "Once"); NX.setData("alarms", []); return a && a.on === false; }), "a one-time alarm turns itself off after ringing");
  // 3.7: a ringing alarm has Snooze and Dismiss
  ok(await p.evaluate(() => document.querySelectorAll("#nx-alarm .al-card").length >= 2), "a ringing alarm shows a card");
  await p.evaluate(() => document.querySelector("#nx-alarm .al-card [data-al=snooze]").click());
  ok(await p.evaluate(() => { const s = NX.alarms.list().find((x) => x.snooze); return !!s && /\(snoozed\)$/.test(s.name) && s.on; }), "Snooze sets it again for 5 minutes from now");
  await p.evaluate(() => document.querySelectorAll("#nx-alarm [data-al=off]").forEach((b) => b.click()));
  ok(await p.evaluate(() => !document.querySelector("#nx-alarm")), "and Dismiss stops it");
  await p.evaluate(() => NX.setData("alarms", []));

  // 3.2: an account picture
  await p.evaluate(async () => { const c = document.createElement("canvas"); c.width = 640; c.height = 480; const g = c.getContext("2d"); g.fillStyle = "#f59e0b"; g.fillRect(0, 0, 640, 480); const b = await new Promise((r) => c.toBlob(r, "image/png")); await NX.setPicFile(new File([b], "me.png", { type: "image/png" })); }); await wait(300);
  ok(await p.evaluate(() => (NX.users().find((u) => u.id === NX.me.id).pic || "").startsWith("data:image/jpeg")), "an account picture is saved, cropped to a square");
  await p.click("#tb-start"); await wait(300);
  ok(await p.evaluate(() => !!document.querySelector("#start .sm-me .av-pic")), "Start shows your picture");
  await p.keyboard.press("Escape"); await wait(200);
  await p.evaluate(() => NX.open("settings", { page: "accounts" })); await wait(400);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=settings] .s-acct .av-pic") && !!document.querySelector(".win[data-app=settings] #s-picrm")), "Accounts shows it, with Change and Remove");
  await p.evaluate(() => document.querySelector(".win[data-app=settings] #s-picrm").click()); await wait(300);
  ok(await p.evaluate(() => !NX.users().find((u) => u.id === NX.me.id).pic && !document.querySelector(".win[data-app=settings] .s-acct .av-pic")), "Remove goes back to your initial");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  // 3.2: taskbar previews
  await p.evaluate(() => { NX.closeAll(); NX.open("calculator"); }); await wait(500);
  await p.hover("#tb-apps [data-app=calculator]"); await wait(900);
  ok(await p.evaluate(() => { const P = document.querySelector("#tb-peek"); return !!P && !P.hidden && /Calculator/.test(P.textContent) && !!P.querySelector(".pk-shot .win"); }), "hovering an open app on the taskbar shows a preview of its window");
  await p.click("#tb-peek .pk-x"); await wait(400);
  ok(await p.evaluate(() => !NX.wins.get("calculator") && document.querySelector("#tb-peek").hidden), "the preview's x closes the app");
  await p.mouse.move(W / 2, H / 3); await wait(200);

  // 3.2: calendar events
  await p.evaluate(() => NX.setData("events", [])); await p.click("#tb-clock"); await wait(300);
  await p.evaluate(() => { const f = document.querySelector("#cal .cal-add"); f.t.value = "15:30"; f.n.value = "Soccer practice"; f.querySelector("[type=submit]").click(); }); await wait(300);
  ok(await p.evaluate(() => { const L = NX.data("events", []); return L.length === 1 && L[0].time === "15:30" && /Soccer practice/.test(document.querySelector("#cal .cal-ev").innerText) && !!document.querySelector("#cal .cal-g button.today.has"); }), "an event is added to today in the calendar, and the day gets a dot");
  await p.evaluate(() => { const b = [...document.querySelectorAll("#cal [data-day]")].find((x) => !x.classList.contains("today")); b.click(); }); await wait(200);
  ok(await p.evaluate(() => /No events/.test(document.querySelector("#cal .cal-ev").innerText)), "another day shows its own events");
  await p.keyboard.press("Escape"); await wait(200);
  ok(await p.evaluate(() => { const e = NX.data("events", [])[0]; const d = new Date(e.date + "T15:30"); NX.eventsTick(d); NX.eventsTick(d); const C = [...document.querySelectorAll("#nx-alarm .al-card")].filter((c) => /Soccer practice/.test(c.textContent) && /Now/.test(c.textContent)); C.forEach((c) => c.querySelector("[data-al=off]").click()); return NX.data("events", [])[0].told === "1" && C.length === 1; }), "you get a reminder when it starts, once");
  await p.evaluate(() => NX.setData("events", []));

  // 3.2: the laptop's volume and brightness keys, and Nebulux + 1 to 9
  await p.evaluate(() => { NX.setPref("volume", 60); NX.setPref("brightness", 80); });
  await p.evaluate(() => { NX.hwKey("vol-up"); NX.hwKey("vol-up"); });
  ok(await p.evaluate(() => NX.prefs().volume === 70 && !document.querySelector("#osd").hidden && document.querySelector("#osd b").textContent === "70"), "the volume keys turn it up, with an indicator");
  await p.evaluate(() => NX.hwKey("mute")); const muted = await p.evaluate(() => NX.prefs().volume); await p.evaluate(() => NX.hwKey("mute"));
  ok(muted === 0 && await p.evaluate(() => NX.prefs().volume === 70), "mute, and back to where it was");
  await p.evaluate(() => { NX.hwKey("bright-down"); NX.hwKey("bright-down"); NX.hwKey("bright-down"); NX.hwKey("bright-down"); NX.hwKey("bright-down"); NX.hwKey("bright-down"); });
  ok(await p.evaluate(() => NX.prefs().brightness === 30), "the brightness keys stop at a screen you can still see");
  await p.evaluate(() => { NX.setPref("volume", 60); NX.setPref("brightness", 100); NX.closeAll(); }); await wait(300);
  await p.keyboard.down("Meta"); await p.keyboard.press("2"); await p.keyboard.up("Meta"); await wait(500);
  ok(await p.evaluate(() => { const b = document.querySelectorAll("#tb-apps .tb-app")[1]; return !!b && !!NX.wins.get(b.dataset.app) || NX.browserRunning || !!document.querySelector(".win"); }), "Nebulux + 2 opens the second app on the taskbar");
  await p.evaluate(() => NX.closeAll()); await wait(300);

  // 3.2: Startup apps
  await p.evaluate(() => NX.open("settings", { page: "apps" })); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-su=notes]").click()); await wait(200);
  ok(await p.evaluate(() => (NX.prefs().startup || []).includes("notes")), "Settings > Apps > Startup apps saves the choice");
  await p.evaluate(() => NX.closeAll()); await wait(300);
  await p.evaluate(() => NX.shell.signOut()); await wait(700);
  await p.mouse.click(W / 2, H / 2); await wait(400); await p.type("#lk-panel input[name=p]", "nebula1"); await p.keyboard.press("Enter");
  ok(await (async () => { for (let i = 0; i < 30; i++) { if (await p.evaluate(() => !!NX.wins.get("notes"))) return true; await wait(200); } return false; })(), "the startup app opens by itself after signing in");
  await p.evaluate(() => { NX.setPref("startup", []); NX.closeAll(); }); await wait(300);

  // 3.2: Quick access in File Explorer
  await p.evaluate(() => { NX.setData("fx-pins", []); NX.closeAll(); NX.open("files"); }); await wait(700);
  await p.evaluate(() => { const w = NX.wins.get("files"); const d = [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((x) => /Documents/.test(x.textContent)); w.fxPin({ path: d.dataset.k, name: "Documents" }, true); }); await wait(400);
  ok(await p.evaluate(() => /Quick access/.test(document.querySelector(".win[data-app=files] .fx-side").textContent) && NX.data("fx-pins", []).length === 1), "a folder pins to Quick access in the sidebar");
  await p.evaluate(() => { const w = NX.wins.get("files"); w.fxPin(NX.data("fx-pins", [])[0], false); }); await wait(300);
  ok(await p.evaluate(() => !/Quick access/.test(document.querySelector(".win[data-app=files] .fx-side").textContent)), "and unpins");
  await p.evaluate(() => NX.close("files")); await wait(300);

  // 3.2: Notepad Find and Replace
  await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(500);
  await p.evaluate(() => { const n = NX.wins.get("notepad").np; n.ta.value = "red apple, Red car, blue sky"; n.ta.dispatchEvent(new Event("input")); n.ta.setSelectionRange(0, 0); n.ta.focus(); });
  await p.keyboard.down("Control"); await p.keyboard.press("f"); await p.keyboard.up("Control"); await wait(200);
  await p.keyboard.type("red"); await p.keyboard.press("Enter"); await wait(100); await p.keyboard.press("Enter"); await wait(100);
  ok(await p.evaluate(() => { const ta = NX.wins.get("notepad").np.ta; return ta.value.slice(ta.selectionStart, ta.selectionEnd) === "Red" && ta.selectionStart === 11; }), "Ctrl + F finds words in Notepad, the next one each time");
  ok(await p.evaluate(() => / of [0-9]+$/.test(document.querySelector(".win[data-app=notepad] .np-fmsg").textContent)), "and Find says which match it is, like 2 of 3");
  ok(await p.evaluate(() => { const W = NX.wins.get("notepad"), ta = W.np.ta, fb = W.el.querySelector(".np-find"); const old = ta.value; ta.value = "red Red RED"; ta.setSelectionRange(0, 0); fb.f.value = "Red"; fb.querySelector("[data-f=case]").click(); fb.querySelector("[data-f=next]").click(); const at = ta.selectionStart, msg = W.el.querySelector(".np-fmsg").textContent; fb.querySelector("[data-f=case]").click(); ta.value = old; return at === 4 && msg === "1 of 1"; }), "Match case finds only Red, not red or RED");
  ok(await p.evaluate(() => { const W = NX.wins.get("notepad"), ta = W.np.ta, fb = W.el.querySelector(".np-find"); const old = ta.value; ta.value = "a1 a2 a3"; ta.setSelectionRange(6, 8); fb.f.value = "a"; ta.dispatchEvent(new KeyboardEvent("keydown", { key: "F3", shiftKey: true, bubbles: true })); const one = ta.selectionStart; fb.f.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true })); const two = ta.selectionStart; ta.value = old; return one === 3 && two === 0; }), "Shift + F3 and Shift + Enter find the match before");
  await p.evaluate(() => { const w = NX.wins.get("notepad"); w.np.findOpen(true); const f = document.querySelector(".win[data-app=notepad] .np-find"); f.f.value = "red"; f.r.value = "green"; w.np.replaceAll(); }); await wait(200);
  ok(await p.evaluate(() => NX.wins.get("notepad").np.ta.value === "green apple, green car, blue sky" && /Replaced 2/.test(document.querySelector(".win[data-app=notepad] .np-fmsg").textContent)), "Replace all replaces every one");
  await p.evaluate(() => { const n = NX.wins.get("notepad").np; n.ta.value = ""; n.ta.dispatchEvent(new Event("input")); NX.close("notepad"); }); await wait(500);

  // Sleep, then wake with a key
  await p.click("#tb-start"); await wait(300); await p.click("#start .sm-pwb"); await wait(150); await p.click("#start [data-pw=sleep]"); await wait(700);
  ok(await p.evaluate(() => !document.querySelector("#off").hidden && document.querySelector("#off").classList.contains("sleeping")), "Sleep turns the screen dark");
  await p.keyboard.press("Space"); await wait(400);
  ok(await p.evaluate(() => document.querySelector("#off").hidden && !document.querySelector("#lock").hidden), "a key wakes it to the lock screen");

  // adding a second account goes through setup too, and Cancel goes back to sign-in
  await p.evaluate(() => NX.shell.signOut()); await wait(600);
  await p.evaluate(() => document.querySelector("#lock [data-a=add]").click()); await wait(400);
  ok(await p.evaluate(() => !document.querySelector("#oobe").hidden && /Add an account/.test(document.querySelector("#oobe h1").textContent)), "Add account opens setup for the new account");
  await p.click("#oobe .ob-cancel"); await wait(300);
  ok(await p.evaluate(() => document.querySelector("#oobe").hidden && !document.querySelector("#lock").hidden), "Cancel goes back to the sign-in screen");

  // everything is still there after signing out and back in
  await p.evaluate(() => NX.shell.signOut()); await wait(600);
  await p.mouse.click(W / 2, H / 2); await wait(400); await p.type("#lk-panel input[name=p]", "nebula1"); await p.keyboard.press("Enter"); await wait(1300);
  ok(await p.evaluate(async () => ((await NX.fs.list("/Documents")).entries.map((e) => e.name).filter((n) => n !== "Backups").join(",") === "Groceries.txt,Party plans.txt,Welcome.txt")), "your files are still there after signing in again (with the daily Backups folder)");
  // Compress to ZIP file, then Extract all
  ok(await p.evaluate(async () => { const D = "/Documents", f = await NX.fs.create(D, "Zipme", true); await NX.fs.write(f.path + "/a.txt", "zip me up ".repeat(50)); const sub = await NX.fs.create(f.path, "Inner", true); await NX.fs.write(sub.path + "/b.txt", "inner words"); const z = await NX.fs.zip([f.path]); if (!/Zipme.zip$/.test(z.path)) return "name " + z.path; await NX.fs.remove([f.path], true); const u = await NX.fs.unzip(z.path); const a = await NX.fs.read(u.path + "/a.txt"), b = await NX.fs.read(u.path + "/Inner/b.txt").catch(() => null); await NX.fs.remove([u.path, z.path], true); return u.files === 2 && a === "zip me up ".repeat(50) && b === "inner words" ? true : JSON.stringify([u, a.length, b]); }).then((r) => r === true || (console.log(r), false)), "Compress to ZIP file and Extract all bring the files back");
  // Notepad: Go to line (Ctrl + G)
  ok(await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); NX.closeAll(); NX.open("notepad"); await w(500); const ta = document.querySelector(".win[data-app=notepad] textarea"); ta.value = "one" + String.fromCharCode(10) + "two" + String.fromCharCode(10) + "three"; ta.dispatchEvent(new Event("input")); ta.focus(); ta.dispatchEvent(new KeyboardEvent("keydown", { key: "g", ctrlKey: true, bubbles: true })); await w(200); const f = document.querySelector(".win[data-app=notepad] .nx-ask-card"); if (!f) return "no ask"; f.querySelector("input").value = "3"; f.requestSubmit(); await w(200); const ok1 = ta.selectionStart === 8 && /Ln 3, Col 1/.test(document.querySelector(".win[data-app=notepad] .np-pos").textContent); ta.value = ""; ta.dispatchEvent(new Event("input")); await w(500); NX.closeAll(); return ok1 || "at " + ta.selectionStart; }).then((r) => r === true || (console.log(r), false)), "Notepad's Ctrl + G goes to a line");
  // keyboard shortcuts (js/keys.js)
  await p.evaluate(() => { NX.closeAll(); NX.setData("np-tabs", null); NX.setData("np-tab", 0); NX.setData("np-text", ""); NX.open("notepad"); }); await wait(600);
  await p.focus(".win[data-app=notepad] textarea"); await p.keyboard.type("first note");
  await p.keyboard.down("Control"); await p.keyboard.press("t"); await p.keyboard.up("Control"); await wait(300);
  await p.keyboard.type("second note"); await wait(500);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=notepad] .np-tab").length === 2), "Ctrl + T opens a new Notepad tab");
  await p.keyboard.down("Control"); await p.keyboard.press("w"); await p.keyboard.up("Control"); await wait(400);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=notepad] .np-tab").length === 1 && document.querySelector(".win[data-app=notepad] textarea").value === "first note"), "Ctrl + W closes the tab");
  await p.keyboard.down("Control"); await p.keyboard.down("Shift"); await p.keyboard.press("T"); await p.keyboard.up("Shift"); await p.keyboard.up("Control"); await wait(400);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=notepad] .np-tab").length === 2 && document.querySelector(".win[data-app=notepad] textarea").value === "second note"), "Ctrl + Shift + T brings the closed note back");
  await p.keyboard.down("Control"); await p.keyboard.press("Tab"); await p.keyboard.up("Control"); await wait(300);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").value === "first note"), "Ctrl + Tab goes to the next tab");
  await p.evaluate(() => NX.open("clock")); await wait(400);
  await p.keyboard.down("Control"); await p.keyboard.press("Equal"); await p.keyboard.up("Control"); await wait(200);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector(".win[data-app=clock]")).getPropertyValue("--winzoom").trim() === "1.1" && Math.abs(+getComputedStyle(document.querySelector(".win[data-app=clock] .win-body")).zoom - 1.1) < 0.01), "Ctrl + Plus zooms the window");
  await p.keyboard.down("Control"); await p.keyboard.press("Digit0"); await p.keyboard.up("Control"); await wait(200);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector(".win[data-app=clock]")).getPropertyValue("--winzoom").trim() === "1"), "Ctrl + 0 zooms back");
  await p.keyboard.type("zzz"); ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").value === "first note"), "typing doesn't go into a window behind the one in front");
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.setSelectionRange(5, 5); NX.focus("notepad"); }); await wait(100); await p.keyboard.type("!"); ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").value === "first! note"), "back in the window, the cursor is where it was"); await p.keyboard.press("Backspace");
  await p.evaluate(() => NX.close("clock")); await wait(300);
  await p.evaluate(async () => { for (let k = 0; k < 3; k++) { await NX.topWin().tabs.close(); } }); await wait(300);
  await p.keyboard.down("Control"); await p.keyboard.press("w"); await p.keyboard.up("Control"); await wait(400);
  ok(await p.evaluate(() => !document.querySelector(".win[data-app=notepad]") || document.querySelector(".win[data-app=notepad]").classList.contains("closing")), "Ctrl + W with one tab closes the window");
  await p.evaluate(() => { NX.open("calculator"); NX.open("clock"); }); await wait(500);
  await p.keyboard.down("Control"); await p.keyboard.press("w"); await p.keyboard.up("Control"); await wait(300);
  ok(await p.evaluate(() => !NX.wins.has("clock") && NX.wins.get("calculator").el.classList.contains("active")), "after Ctrl + W the window behind takes over");
  await p.keyboard.down("Control"); await p.keyboard.press("w"); await p.keyboard.up("Control"); await wait(300);
  ok(await p.evaluate(() => !NX.wins.has("calculator")), "so Ctrl + W again closes that one too");
  await p.keyboard.down("Control"); await p.keyboard.press("Slash"); await p.keyboard.up("Control"); await wait(300);
  ok(await p.evaluate(() => !!document.querySelector("#nx-keys") && /Keyboard shortcuts/.test(document.querySelector("#nx-keys").textContent)), "Ctrl + / lists the keyboard shortcuts");
  await p.keyboard.press("Escape"); await wait(200);
  ok(await p.evaluate(() => !document.querySelector("#nx-keys")), "and Esc closes the list");
  ok(await p.evaluate(() => { NX.setPref("flashAlerts", true); NX.alarmTone(); const on = !!document.querySelector(".nx-flash"); NX.setPref("flashAlerts", false); return on; }), "Flash the screen for alerts flashes when an alarm sounds");
  await p.evaluate(() => NX.closeAll());
  // Nebulux + W is Widgets, never Ctrl + W; Nebulux + T goes to the taskbar and the arrows move along it
  await p.evaluate(() => { NX.closeAll(); NX.open("calculator"); }); await wait(400);
  await p.keyboard.down("Meta"); await p.keyboard.press("w"); await p.keyboard.up("Meta"); await wait(300);
  ok(await p.evaluate(() => NX.wins.has("calculator")), "Nebulux + W doesn't close the window");
  await p.evaluate(() => { NX.shell.closeFlyouts && NX.shell.closeFlyouts(); }); await wait(200);
  await p.keyboard.down("Meta"); await p.keyboard.press("t"); await p.keyboard.up("Meta"); await wait(200);
  ok(await p.evaluate(() => !!document.activeElement.closest("#tb-apps")), "Nebulux + T goes to the apps on the taskbar");
  const first = await p.evaluate(() => document.activeElement.dataset.app); await p.keyboard.press("ArrowRight"); await wait(100);
  ok(await p.evaluate((f) => document.activeElement.closest("#taskbar") && document.activeElement.dataset.app !== f, first), "and Right moves to the next one");
  await p.keyboard.down("Meta"); await p.keyboard.press("b"); await p.keyboard.up("Meta"); await wait(200);
  ok(await p.evaluate(() => document.activeElement.id === "tb-qs"), "Nebulux + B goes to the icons on the right");
  await p.keyboard.press("Escape"); await p.evaluate(() => NX.closeAll());
  // Notepad's Preview formats Markdown (and keeps it safe)
  ok(await p.evaluate(async () => { NX.closeAll(); NX.setData("np-tabs", null); NX.setData("np-text", ""); NX.open("notepad"); await new Promise((r) => setTimeout(r, 500)); const t = document.querySelector(".win[data-app=notepad] textarea"), NL = String.fromCharCode(10);
    t.value = ["# Shopping", "- **milk**", "- [x] eggs", "<img src=x onerror=alert(1)>", "[site](https://example.com)"].join(NL); t.dispatchEvent(new Event("input"));
    document.querySelector(".win[data-app=notepad] [data-a=md]").click(); const m = document.querySelector(".win[data-app=notepad] .np-md");
    const ok = !m.hidden && t.hidden && m.querySelector("h1").textContent === "Shopping" && m.querySelector("li b").textContent === "milk" && !!m.querySelector(".np-box.on") && !m.querySelector("img") && m.querySelector("a").getAttribute("href") === "https://example.com";
    document.querySelector(".win[data-app=notepad] [data-a=md]").click(); const back = !t.hidden; t.value = ""; t.dispatchEvent(new Event("input")); await new Promise((r) => setTimeout(r, 500)); NX.closeAll(); return ok && back; }), "Notepad's Preview shows Markdown formatted, with no unsafe HTML");
  // File Explorer's preview pane shows a .md file formatted
  ok(await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), NL = String.fromCharCode(10); NX.closeAll(); await NX.fs.write("/Documents/Read me.md", ["# Hello", "Some **bold** words"].join(NL)); NX.setData("fx-pv", true); NX.open("files", { place: "Documents" }); await w(700);
    const it = [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((x) => /Read me.md/.test(x.textContent)); it.click(); await w(600);
    const pv = document.querySelector(".win[data-app=files] .pv-md"), ok = !!pv && pv.querySelector("h1").textContent === "Hello" && pv.querySelector("b").textContent === "bold";
    NX.setData("fx-pv", false); await NX.fs.remove(["/Documents/Read me.md"], true); NX.closeAll(); return ok; }), "File Explorer's preview pane shows a Markdown file formatted");
  // Photos: File information shows a picture's details
  ok(await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); NX.closeAll(); const cv = document.createElement("canvas"); cv.width = 320; cv.height = 200; cv.getContext("2d").fillRect(0, 0, 320, 200); const r = await NX.fs.upload("/Pictures", "Info test.png", await new Promise((ok) => cv.toBlob(ok, "image/png")));
    const e = (await NX.fs.list("/Pictures")).entries.find((x) => x.name === "Info test.png"); NX.setData("ph-info", false); NX.open("photos", { path: r.path, list: [e] }); await w(800);
    document.querySelector(".win[data-app=photos] [data-p=info]").click(); await w(200); const t = (document.querySelector(".win[data-app=photos] .ph-info") || {}).textContent || "";
    NX.setData("ph-info", false); NX.closeAll(); await NX.fs.remove([r.path], true); return /320 x 200 pixels/.test(t) && /Size/.test(t) && /Info test.png/.test(t); }), "Photos' File information shows the size and dimensions");
  // Notepad's Read aloud reads the selected words
  ok(await p.evaluate(async () => { NX.closeAll(); NX.setData("np-tabs", null); NX.setData("np-text", ""); NX.open("notepad"); await new Promise((r) => setTimeout(r, 500)); const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = "Hello world, from Notepad"; t.dispatchEvent(new Event("input")); t.setSelectionRange(0, 11); document.querySelector(".win[data-app=notepad] [data-a=speak]").click(); const said = NX.narrator.read; window.speechSynthesis && speechSynthesis.cancel(); t.value = ""; t.dispatchEvent(new Event("input")); await new Promise((r) => setTimeout(r, 500)); NX.closeAll(); return said === "Hello world"; }), "Notepad's Read aloud reads the selected words");
  // Symbols (Nebulux + .): click one and it's typed where you were typing
  await p.evaluate(() => { NX.closeAll(); NX.setData("np-tabs", null); NX.setData("np-text", ""); NX.open("notepad"); }); await wait(500);
  await p.focus(".win[data-app=notepad] textarea"); await p.keyboard.type("20");
  await p.keyboard.down("Meta"); await p.keyboard.press("Period"); await p.keyboard.up("Meta"); await wait(200);
  ok(await p.evaluate(() => !!document.querySelector(".nx-sym [data-c]")), "Nebulux + . opens Symbols");
  await p.click('.nx-sym [data-c="°"]'); await p.keyboard.type("C"); await wait(200);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").value === "20°C"), "clicking a symbol types it where you were typing");
  ok(await p.evaluate(() => NX.data("sym-recent", [])[0] === "°"), "and it's kept under Recent");
  await p.keyboard.press("Escape"); await p.evaluate(() => { const d = document.querySelector(".nx-sym"); if (d) d.remove(); document.querySelector(".win[data-app=notepad] textarea").value = ""; document.querySelector(".win[data-app=notepad] textarea").dispatchEvent(new Event("input")); }); await wait(500); await p.evaluate(() => NX.closeAll());
  // Sticky Keys: Shift five times offers them; then Ctrl, then W closes the window; Shift, then a, types A
  await p.evaluate(() => { NX.closeAll(); NX.setPref("stickyKeys", false); }); await wait(200);
  for (let k = 0; k < 5; k++) { await p.keyboard.press("Shift"); await wait(60); }
  await wait(300);
  ok(await p.evaluate(() => /Sticky Keys/.test((document.querySelector(".nx-ask-card") || {}).textContent || "")), "pressing Shift five times offers Sticky Keys");
  await p.evaluate(() => document.querySelector(".nx-ask-card").requestSubmit()); await wait(200);
  ok(await p.evaluate(() => NX.prefs().stickyKeys === true), "and they turn on");
  await p.evaluate(() => { NX.setData("np-tabs", null); NX.setData("np-text", ""); NX.open("notepad"); }); await wait(500);
  await p.focus(".win[data-app=notepad] textarea");
  await p.keyboard.press("Shift"); await wait(80);
  ok(await p.evaluate(() => /Shift/.test((document.querySelector(".nx-sticky") || {}).textContent || "")), "a pill shows Shift is held");
  await p.keyboard.press("a"); await p.keyboard.press("b"); await wait(100);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").value === "Ab" && !document.querySelector(".nx-sticky")), "Shift, then a, types a capital A (just once)");
  await p.evaluate(() => { NX.open("calculator"); }); await wait(400);
  await p.keyboard.press("Control"); await wait(80); await p.keyboard.press("w"); await wait(300);
  ok(await p.evaluate(() => !NX.wins.has("calculator") && NX.wins.has("notepad")), "Ctrl, then W, closes the window in front");
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = ""; t.dispatchEvent(new Event("input")); NX.setPref("stickyKeys", false); }); await wait(500); await p.evaluate(() => NX.closeAll());
  // the on-screen keyboard types where you are typing
  await p.evaluate(() => { NX.closeAll(); NX.setData("np-tabs", null); NX.setData("np-text", ""); NX.open("notepad"); }); await wait(500);
  await p.focus(".win[data-app=notepad] textarea");
  await p.keyboard.down("Control"); await p.keyboard.down("Meta"); await p.keyboard.press("o"); await p.keyboard.up("Meta"); await p.keyboard.up("Control"); await wait(200);
  ok(await p.evaluate(() => !!document.querySelector(".nx-osk")), "Ctrl + Nebulux + O shows the on-screen keyboard");
  for (const k of ["shift", "h", "i", "x", "bs", "sym", "!"]) { await p.click('.nx-osk [data-k="' + k + '"]'); await wait(40); }
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").value === "Hi!"), "clicking its keys types (Shift, Backspace and symbols too)");
  await p.click('.nx-osk [data-k="close"]'); await wait(100);
  ok(await p.evaluate(() => !document.querySelector(".nx-osk")), "and it hides");
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = ""; t.dispatchEvent(new Event("input")); }); await wait(500); await p.evaluate(() => NX.closeAll());
  // Quick Settings > Accessibility
  await p.evaluate(() => { NX.closeAll(); NX.setPref("stickyKeys", false); }); await p.click("#tb-qs"); await wait(300);
  await p.click("#qs [data-k=access]"); await wait(200);
  ok(await p.evaluate(() => /Narrator/.test(document.querySelector("#qs").textContent) && !!document.querySelector('#qs [data-qa="stickyKeys"]')), "Quick Settings has an Accessibility panel");
  await p.click('#qs .qs-arow:has([data-qa="stickyKeys"])'); await wait(200);
  ok(await p.evaluate(() => NX.prefs().stickyKeys === true && !document.querySelector("#qs").hidden), "its switches work and the panel stays open");
  await p.evaluate(() => { NX.setPref("stickyKeys", false); NX.shell.closeFlyouts(); }); await wait(200);
  // Show messages for: a message stays as long as asked
  await p.evaluate(() => { document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); NX.setPref("toastSecs", 7); NX.toast("Long message"); }); await wait(4500);
  ok(await p.evaluate(() => [...document.querySelectorAll("#toasts .toast")].some((t) => /Long message/.test(t.textContent) && !t.classList.contains("out"))), "Show messages for keeps a message up longer");
  await p.evaluate(() => { NX.setPref("toastSecs", 3.2); document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); });
  // Hover Text: hold Alt over words and they show big
  await p.evaluate(() => { NX.closeAll(); NX.setPref("hoverText", true); NX.open("calculator"); }); await wait(500);
  { const b = await p.$(".win[data-app=calculator] [data-k='7']"), r = await b.boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); }
  await p.keyboard.down("Alt"); await wait(150);
  ok(await p.evaluate(() => { const h = document.querySelector(".nx-hover"); return !!h && !h.hidden && h.textContent === "7"; }), "Hover Text shows the words under the pointer while Alt is held");
  await p.keyboard.up("Alt"); await wait(100);
  ok(await p.evaluate(() => document.querySelector(".nx-hover").hidden), "and goes when Alt is let go");
  await p.evaluate(() => { NX.setPref("hoverText", false); NX.closeAll(); });
  // Start from the keyboard: typing after clicking Start searches; the arrow keys move between the pinned apps
  await p.evaluate(() => { NX.closeAll(); NX.shell.closeFlyouts(); }); await wait(200);
  await p.click("#tb-start"); await wait(300); await p.keyboard.type("sett"); await wait(300);
  ok(await p.evaluate(() => document.querySelector("#start .sm-search input").value === "sett"), "typing after clicking Start goes into its search");
  await p.keyboard.press("Enter"); await wait(600);
  ok(await p.evaluate(() => NX.wins.has("settings")), "and Enter opens the best match");
  await p.evaluate(() => { NX.closeAll(); NX.shell.closeFlyouts(); }); await wait(200);
  // 4.8.6: the desktop menu is laid out like Windows 11, with View, Sort by and New opening beside it, and it never goes under the taskbar
  if (W >= 700) {
    const dm = (x, y) => p.evaluate((x, y) => document.querySelector("#desktop").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y })), x, y);
    await p.evaluate(() => { NX.fsClip = null; NX.fxUndo = null; }); // nothing copied or to undo, so no Paste or Undo (they have their own checks)
    await dm(W / 2, H - 70); await wait(250);
    const mb = await p.evaluate(() => { const m = document.querySelector("#ctx"), t = document.querySelector("#taskbar"); return { bottom: m.getBoundingClientRect().bottom, tb: t.getBoundingClientRect().top, top: [...m.querySelectorAll(":scope > button, :scope > .ctx-subw > button")].slice(0, 4).map((b) => b.textContent.trim()).join() }; });
    ok(mb.bottom <= mb.tb && mb.top === "View,Sort by,Refresh,New", "the desktop menu starts with View, Sort by, Refresh and New, and stays above the taskbar (" + mb.top + ")");
    await p.keyboard.press("ArrowRight"); await wait(150);
    ok(await p.evaluate(() => { const sub = document.querySelector("#ctx .ctx-sub"); return !sub.hidden && sub.contains(document.activeElement) && document.activeElement.textContent.trim() === "Large icons"; }), "the Right arrow opens View's menu at Large icons");
    await p.keyboard.press("ArrowLeft"); await wait(100);
    ok(await p.evaluate(() => document.querySelector("#ctx .ctx-sub").hidden && document.activeElement.dataset.sub === "0" && !document.querySelector("#ctx").hidden), "and Left closes it, back on View");
    await p.keyboard.press("Escape"); await wait(150);
    await dm(W - 30, 120); await wait(250);
    const nb = await p.evaluate(() => { const r = [...document.querySelectorAll("#ctx [data-sub]")].find((b) => b.textContent.trim() === "New").getBoundingClientRect(); return { x: r.x, y: r.y, height: r.height }; });
    await p.mouse.move(nb.x + 20, nb.y + nb.height / 2); await wait(450);
    const sr = await p.evaluate(() => { const sub = [...document.querySelectorAll("#ctx [data-sub]")].find((b) => b.textContent.trim() === "New").nextElementSibling, r = sub.getBoundingClientRect(); return { open: !sub.hidden, left: r.left, right: r.right, items: [...sub.querySelectorAll("button")].map((b) => b.textContent.trim()).slice(0, 2).join() }; });
    ok(sr.open && sr.right <= W && sr.right <= nb.x + 16 && sr.items === "Folder,Text document", "pointing at New opens its menu, on the left when there's no room on the right (" + sr.items + " " + [sr.open, Math.round(sr.left), Math.round(sr.right), Math.round(nb.x)] + ")");
    await p.keyboard.press("Escape"); await wait(100); await p.keyboard.press("Escape"); await wait(150);
  }
  // 4.8.7: a file's right-click menu starts with a row of icons: Cut, Copy, Rename, Delete (their names on hover)
  if (W >= 700) {
    await p.evaluate(async () => { NX.closeAll(); NX.open("files", { path: await NX.folder("Documents") }); }); await wait(800);
    await p.evaluate(() => { const it = [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((e) => /Welcome/.test(e.textContent)), r = it.getBoundingClientRect(); it.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 30, clientY: r.y + 30 })); }); await wait(250);
    const row = await p.evaluate(() => { const r = document.querySelector("#ctx > .ctx-row"); return r ? [...r.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") + (b.title === b.getAttribute("aria-label") ? "" : "!")).join() : ""; });
    ok(row === "Cut,Copy,Rename,Delete", "a file's right-click menu starts with Cut, Copy, Rename and Delete as icons (" + row + ")");
    await p.keyboard.press("ArrowDown"); await wait(80);
    ok(await p.evaluate(() => document.activeElement.getAttribute("aria-label") === "Copy"), "and the arrow keys move through them");
    await p.keyboard.press("Escape"); await wait(150);
    await p.evaluate(() => NX.closeAll());
  }
  // 4.8.7: a file on the desktop has the same icon row, and Rename there works
  if (W >= 700) {
    const res = await p.evaluate(async () => { const d = await NX.folder("Desktop"); await NX.fs.write(d + "/plan.txt", "hi"); NX.filesChanged(); await new Promise((r) => setTimeout(r, 700));
      const b = [...document.querySelectorAll("#icons .dicon")].find((e) => /plan\.txt/.test(e.textContent)); if (!b) return "no icon"; const r = b.getBoundingClientRect();
      b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: r.y + 20 })); await new Promise((r) => setTimeout(r, 200));
      const row = [...document.querySelectorAll("#ctx > .ctx-row button")].map((x) => x.getAttribute("aria-label")).join(); document.querySelector("#ctx .ctx-row button[aria-label=Rename]").click(); await new Promise((r) => setTimeout(r, 300));
      const i = document.querySelector(".nx-ask input"); if (!i) return row + " no dialog"; const ir = i.getBoundingClientRect(); const top = document.elementFromPoint(ir.x + 5, ir.y + 5) === i; i.value = "plan2.txt"; i.form.requestSubmit(); await new Promise((r) => setTimeout(r, 900));
      const after = [...document.querySelectorAll("#icons .dicon")].map((e) => e.textContent.trim()).filter((t) => /plan/.test(t)).join(); await NX.fs.remove([d + "/plan2.txt"]).catch(() => {}); NX.filesChanged(); return row + "|" + top + "|" + after; });
    ok(res === "Cut,Copy,Rename,Delete|true|plan2.txt", "a file on the desktop has Cut, Copy, Rename and Delete icons, and Rename works (" + res + ")");
  }
  // 4.8.7: after Copy, the desktop's right-click menu has Paste, and it puts the file on the desktop
  if (W >= 700) {
    const res = await p.evaluate(async () => { const doc = await NX.folder("Documents"); await NX.fs.write(doc + "/pasteme.txt", "x"); NX.fsClip = { move: false, paths: [doc + "/pasteme.txt"] };
      document.querySelector("#desktop").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 700, clientY: 300 })); await new Promise((r) => setTimeout(r, 200));
      const b = [...document.querySelectorAll("#ctx > button")].find((x) => x.textContent.trim() === "Paste"); if (!b) return "no Paste"; b.click(); await new Promise((r) => setTimeout(r, 900));
      const on = [...document.querySelectorAll("#icons .dicon")].some((e) => /pasteme\.txt/.test(e.textContent)); NX.fsClip = null; const d = await NX.folder("Desktop"); await NX.fs.remove([d + "/pasteme.txt", doc + "/pasteme.txt"]).catch(() => {}); NX.filesChanged(); return on ? "ok" : "not on the desktop"; });
    ok(res === "ok", "after Copy, Paste on the desktop's menu puts the file on the desktop (" + res + ")");
  }
  // 4.8.7: drag on an empty part of a folder to draw a box that selects what it touches; letting go keeps them, a click on empty space clears
  if (W >= 700) {
    await p.evaluate(async () => { const d = await NX.folder("Documents"); for (let i = 0; i < 12; i++) await NX.fs.write(d + "/lz" + String(i).padStart(2, "0") + ".txt", "x"); NX.closeAll(); NX.open("files", { path: d }); }); await wait(900);
    const L = await p.evaluate(() => { const r = document.querySelector(".win[data-app=files] .fx-list").getBoundingClientRect(), its = [...document.querySelectorAll(".win[data-app=files] .fx-item")].map((e) => e.getBoundingClientRect()); return { x: r.x, y: r.y, tx: its[2].x + its[2].width / 2, ty: its[2].y + its[2].height / 2 }; });
    await p.mouse.move(L.x + 4, L.y + 4); await p.mouse.down(); await p.mouse.move(L.x + 40, L.y + 40, { steps: 4 }); await p.mouse.move(L.tx, L.ty + 110, { steps: 8 });
    const mid = await p.evaluate(() => (document.querySelector(".fx-lasso") ? "box " : "no box ") + document.querySelectorAll(".win[data-app=files] .fx-item.sel").length);
    await p.mouse.up(); await wait(150);
    const kept = await p.evaluate(() => (document.querySelector(".fx-lasso") ? "box " : "") + document.querySelectorAll(".win[data-app=files] .fx-item.sel").length);
    ok(/^box [4-9]$/.test(mid) && kept === mid.slice(4), "dragging in a folder draws a box that selects what it touches, and letting go keeps them (" + mid + " -> " + kept + ")");
    await p.mouse.click(L.x + 4, L.y + 4); await wait(150);
    ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=files] .fx-item.sel").length === 0), "and a click on empty space clears the selection");
    await p.evaluate(async () => { const d = await NX.folder("Documents"); await NX.fs.remove([...Array(12)].map((_, i) => d + "/lz" + String(i).padStart(2, "0") + ".txt")).catch(() => {}); NX.closeAll(); });
  }
  // 4.8.7: Cut a file on the desktop (it fades), Paste it in File Explorer, and it leaves the desktop right away
  if (W >= 700) {
    const res = await p.evaluate(async () => { const d = await NX.folder("Desktop"), doc = await NX.folder("Documents"); await NX.fs.write(d + "/cutme.txt", "x"); NX.closeAll(); NX.filesChanged(); await new Promise((r) => setTimeout(r, 700));
      const ic = () => [...document.querySelectorAll("#icons .dicon")].find((e) => /cutme/.test(e.textContent)); if (!ic()) return "no icon"; const r = ic().getBoundingClientRect();
      ic().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: r.y + 20 })); await new Promise((r) => setTimeout(r, 200));
      document.querySelector("#ctx .ctx-row button[aria-label=Cut]").click(); await new Promise((r) => setTimeout(r, 100)); const faded = getComputedStyle(ic()).opacity === "0.5";
      NX.open("files", { path: doc }); await new Promise((r) => setTimeout(r, 900)); const w = document.querySelector(".win[data-app=files]"), wr = w.querySelector(".fx-list").getBoundingClientRect();
      w.querySelector(".fx-list").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: wr.right - 30, clientY: wr.bottom - 20 })); await new Promise((r) => setTimeout(r, 200));
      const ps = [...document.querySelectorAll("#ctx button")].find((x) => x.textContent.trim() === "Paste"); if (!ps) return "no Paste"; ps.click(); await new Promise((r) => setTimeout(r, 1000));
      const gone = !ic(), there = [...w.querySelectorAll(".fx-item")].some((e) => /cutme/.test(e.textContent)); await NX.fs.remove([doc + "/cutme.txt"]).catch(() => {}); NX.closeAll(); return faded + "," + gone + "," + there; });
    ok(res === "true,true,true", "a cut desktop file fades, and after Paste in File Explorer it leaves the desktop at once (" + res + ")");
  }
  // 4.8.7: search finds things by the words people use: habit words for apps, and settings word by word
  {
    const res = await p.evaluate(async () => { NX.closeAll(); NX.shell.closeFlyouts(); document.querySelector("#tb-start").click(); await new Promise((r) => setTimeout(r, 400)); const out = {};
      for (const q of ["cmd", "control panel", "screenshot", "word", "excel", "dark mode", "change password", "mouse speed", "font size", "keyboard layout"]) { const si = document.querySelector(".sm-search input"); si.value = q; si.oninput(); await new Promise((r) => setTimeout(r, 120));
        out[q] = [...document.querySelectorAll("#start .sm-results .sm-res")].map((e) => (e.querySelector("b") || e).textContent.trim()).slice(0, 3).join("|"); }
      return out; });
    const first = (q) => (res[q] || "").split("|")[0], has = (q, t) => (res[q] || "").split("|").includes(t);
    ok(first("cmd") === "Terminal" && first("control panel") === "Settings" && first("screenshot") === "Snipping Tool", "Start finds Terminal for cmd, Settings for control panel and Snipping Tool for screenshot (" + [res.cmd, res["control panel"], res.screenshot].join(" / ") + ")");
    ok(first("word") === "Nebulux Write" && first("excel") === "Nebulux Sheets", "word finds Nebulux Write first and excel finds Nebulux Sheets (" + res.word + " / " + res.excel + ")");
    ok(has("dark mode", "Personalization") && first("change password") === "Accounts" && has("mouse speed", "Bluetooth & devices") && has("font size", "Accessibility") && has("keyboard layout", "Time & language"), "settings are found word by word (" + ["dark mode", "change password", "mouse speed", "font size", "keyboard layout"].map((q) => res[q]).join(" / ") + ")");
    await p.evaluate(() => { const si = document.querySelector(".sm-search input"); si.value = "cmd"; si.oninput(); }); await wait(150); await p.keyboard.press("Enter"); await wait(700);
    ok(await p.evaluate(() => NX.wins.has("terminal")), "and Enter after cmd opens Terminal");
    await p.evaluate(() => { NX.closeAll(); NX.shell.closeFlyouts(); }); await wait(200);
  }
  // 4.8.7: Settings' own Find a setting matches word by word too, and Enter opens the best page
  {
    const res = await p.evaluate(async () => { NX.closeAll(); NX.open("settings"); await new Promise((r) => setTimeout(r, 700)); const w = document.querySelector(".win[data-app=settings]"), out = [];
      for (const q of ["dark mode", "change password", "mouse speed", "font size", "xyzzy"]) { const i = w.querySelector(".s-search input"); i.value = q; i.oninput(); await new Promise((r) => setTimeout(r, 150)); out.push((w.querySelector(".s-side nav [data-p]") || w.querySelector(".s-none") || {}).textContent.trim()); }
      const i = w.querySelector(".s-search input"); i.value = "change password"; i.oninput(); await new Promise((r) => setTimeout(r, 150)); w.querySelector(".s-search input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); await new Promise((r) => setTimeout(r, 300));
      out.push((w.querySelector(".s-nav.on") || {}).textContent.trim()); NX.closeAll(); return out.join("|"); });
    ok(res === "Personalization|Accounts|Bluetooth & devices|Accessibility|No settings match.|Accounts", "Find a setting in Settings finds dark mode, change password, mouse speed and font size, and Enter opens the page (" + res + ")");
  }
  // 4.8.7: Details view: drag a column heading's edge to resize it (heading and rows together, no sorting), it's remembered, double-click resets
  if (W >= 700) {
    await p.evaluate(async () => { NX.setData("fx-cols", null); NX.setData("fx-view", "list"); NX.closeAll(); NX.open("files", { path: await NX.folder("Documents") }); }); await wait(900);
    const crumbsOk = await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-crumbs .fx-cr")].map((b) => b.getBoundingClientRect().width > 20 && b.textContent.trim()).join());
    ok(crumbsOk === "Home,Documents", "the address bar shows Home and Documents (" + crumbsOk + ")");
    const g = () => p.evaluate(() => { const h = document.querySelector(".win[data-app=files] .fx-head"), it = document.querySelector(".win[data-app=files] .fx-list.list .fx-item"); return { c: getComputedStyle(h).gridTemplateColumns.split(" ").map((x) => Math.round(parseFloat(x))), d: Math.round(it.children[2].getBoundingClientRect().x - h.children[1].getBoundingClientRect().x), sort: h.textContent }; });
    const g0 = await g(), e = await p.evaluate(() => { const r = document.querySelector(".win[data-app=files] .fx-colr[data-c='0']").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.move(e.x, e.y); await p.mouse.down(); await p.mouse.move(e.x + 60, e.y, { steps: 6 }); await p.mouse.up(); await wait(200);
    const g1 = await g();
    ok(Math.abs(g1.c[0] - g0.c[0] - 60) <= 2 && Math.abs(g1.d - g0.d) <= 1 && g1.sort === g0.sort, "dragging the Name column's edge widens it, the rows follow, and it doesn't sort (" + JSON.stringify(g0) + " -> " + JSON.stringify(g1) + ")");
    await p.evaluate(async () => { NX.closeAll(); NX.open("files", { path: await NX.folder("Documents") }); }); await wait(900);
    const g2 = await g(); ok(g2.c[0] === g1.c[0], "the width is remembered when File Explorer opens again (" + g2.c[0] + ")");
    const e2 = await p.evaluate(() => { const r = document.querySelector(".win[data-app=files] .fx-colr[data-c='0']").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.click(e2.x, e2.y, { clickCount: 2 }); await wait(200);
    const g3 = await g(); ok(g3.c[0] === g0.c[0] && await p.evaluate(() => NX.data("fx-cols", null) === null), "double-clicking the edge goes back to the usual widths (" + g3.c[0] + ")");
    await p.evaluate(() => { NX.setData("fx-view", "grid"); NX.closeAll(); });
  }
  // 4.8.7: View > Show desktop icons hides every desktop icon and brings them back (remembered)
  if (W >= 700) {
    const res = await p.evaluate(async () => { NX.closeAll(); NX.shell.closeFlyouts(); const D = document.querySelector("#desktop");
      const pick = async () => { D.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 700, clientY: 300 })); await new Promise((r) => setTimeout(r, 200)); document.querySelector("#ctx [data-sub]").click(); await new Promise((r) => setTimeout(r, 250)); [...document.querySelectorAll("#ctx .ctx-sub button")].find((x) => x.textContent.trim() === "Show desktop icons").click(); await new Promise((r) => setTimeout(r, 250)); return getComputedStyle(document.querySelector("#icons")).visibility + (NX.prefs().deskIcons === false ? ",off" : ",on"); };
      const a1 = await pick(), a2 = await pick(); return a1 + "|" + a2; });
    ok(res === "hidden,off|visible,on", "View > Show desktop icons hides the desktop icons and shows them again (" + res + ")");
  }
  // 4.8.7: icon sizes: View lists Extra large to Small icons with Details and Columns; Ctrl + wheel over a folder steps through them (below Small is Details),
  // and doesn't zoom the window (it still does over the side bar)
  if (W >= 700) {
    await p.evaluate(async () => { NX.setData("fx-isz", "m"); NX.setData("fx-view", "grid"); NX.closeAll(); NX.open("files", { path: await NX.folder("Documents") }); }); await wait(900);
    await p.evaluate(() => document.querySelector(".win[data-app=files] .fx-tools [data-t=view]").click()); await wait(200);
    const vm = await p.evaluate(() => [...document.querySelectorAll("#ctx button")].map((b) => b.textContent.trim()).join());
    ok(vm.startsWith("Extra large icons,Large icons,Medium icons,Small icons,Details,Columns"), "View lists the icon sizes, Details and Columns (" + vm + ")");
    await p.keyboard.press("Escape"); await wait(150);
    const st = () => p.evaluate(() => { const L = document.querySelector(".win[data-app=files] .fx-list"); return (L.classList.contains("grid") ? L.dataset.isz : L.classList.contains("list") ? "details" : "?") + "@" + (NX.wins.get("files").zoom || 1); });
    const c = await p.evaluate(() => { const r = document.querySelector(".win[data-app=files] .fx-list").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.move(c.x, c.y); await p.keyboard.down("Control"); const seq = [];
    for (const d of [-100, -100, 100, 100, 100, -100]) { await p.mouse.wheel({ deltaY: d }); await wait(250); seq.push(await st()); }
    const sb = await p.evaluate(() => { const r = document.querySelector(".win[data-app=files] .fx-side").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.move(sb.x, sb.y); await p.mouse.wheel({ deltaY: -100 }); await wait(250); await p.keyboard.up("Control"); const side = await st();
    ok(seq.join() === "l@1,xl@1,l@1,m@1,s@1,m@1", "Ctrl + wheel over a folder steps through the icon sizes without zooming the window (" + seq.join() + ")");
    ok(/@1\.1$/.test(side), "and over the side bar it still zooms the window (" + side + ")");
    await p.mouse.move(c.x, c.y); await p.keyboard.down("Control"); for (let i = 0; i < 3; i++) { await p.mouse.wheel({ deltaY: 100 }); await wait(250); } await p.keyboard.up("Control");
    ok((await st()).startsWith("details") && await p.evaluate(() => NX.data("fx-view", "") === "list"), "and below Small icons comes Details (" + (await st()) + ")");
    await p.evaluate(() => { const w = NX.wins.get("files"); if (w && NX.winZoom) { NX.winZoom(w, -1); } NX.setData("fx-isz", "m"); NX.setData("fx-view", "grid"); NX.closeAll(); }); await wait(200);
  }
  // 4.8.7: the arrow after a folder in the address bar lists the folders inside it, and picking one goes there
  {
    const res = await p.evaluate(async () => { const doc = await NX.folder("Documents"); await NX.fs.create(doc, "Projects", true).catch(() => {}); NX.closeAll(); NX.open("files", { path: doc }); await new Promise((r) => setTimeout(r, 900));
      const w = document.querySelector(".win[data-app=files]"), out = []; w.querySelectorAll(".fx-crumbs [data-sub]")[0].click(); await new Promise((r) => setTimeout(r, 300));
      out.push([...document.querySelectorAll("#ctx button")].map((b) => b.textContent.trim()).join(",")); NX.shell.closeFlyouts && NX.shell.closeFlyouts(); document.body.click(); await new Promise((r) => setTimeout(r, 150));
      w.querySelectorAll(".fx-crumbs [data-sub]")[1].click(); await new Promise((r) => setTimeout(r, 300)); const pj = [...document.querySelectorAll("#ctx button")].find((b) => b.textContent.trim() === "Projects"); if (!pj) return out.join("|") + "|no Projects";
      pj.click(); await new Promise((r) => setTimeout(r, 600)); out.push([...w.querySelectorAll(".fx-crumbs .fx-cr")].map((b) => b.textContent.trim()).join(">"));
      await NX.fs.remove([doc + "/Projects"]).catch(() => {}); NX.closeAll(); return out.join("|"); });
    ok(res === "Desktop,Documents,Downloads,Music,Pictures,Videos|Home>Documents>Projects", "the address bar's arrows list the folders inside, and picking one goes there (" + res + ")");
  }
  // 4.8.7: a desktop file deleted from its menu comes back with Undo delete on the desktop menu or Ctrl + Z on the desktop; Ctrl + Z in an app leaves it alone
  if (W >= 700) {
    const names = () => p.evaluate(async () => ((await NX.fs.list(await NX.folder("Desktop"))).entries || []).map((e) => e.name).filter((n) => /^undo-me/.test(n)).sort().join());
    await p.evaluate(async () => { NX.closeAll(); NX.fxUndo = null; const d = await NX.folder("Desktop"); await NX.fs.write(d + "/undo-me.txt", "hi"); NX.filesChanged(); }); await wait(800);
    const ic = await p.evaluate(() => { const b = [...document.querySelectorAll("#icons .dicon")].find((x) => x.textContent.includes("undo-me.txt")); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (ic) { await p.mouse.click(ic.x, ic.y, { button: "right" }); await wait(250); await p.evaluate(() => [...document.querySelectorAll("#ctx .ctx-row button")].find((b) => /Delete/.test(b.getAttribute("aria-label") || "")).click()); await wait(900); }
    const gone = await names();
    await p.mouse.click(700, 300, { button: "right" }); await wait(250);
    const dm = await p.evaluate(() => [...document.querySelectorAll("#ctx > button")].map((b) => b.textContent.trim()).includes("Undo delete")); await p.keyboard.press("Escape"); await wait(150);
    await p.mouse.click(700, 300); await wait(150); await p.keyboard.down("Control"); await p.keyboard.press("z"); await p.keyboard.up("Control"); await wait(900);
    const back = await names();
    ok(ic && gone === "" && dm && back === "undo-me.txt", "a desktop file deleted by mistake comes back: Undo delete on the desktop menu, Ctrl + Z on the desktop (" + [!!ic, gone, dm, back].join("|") + ")");
    await p.evaluate(async () => { const d = await NX.folder("Desktop"); const r = await NX.fs.rename(d + "/undo-me.txt", "undo-me2.txt"); NX.fxUndo = { renames: [[r.path, "undo-me.txt"]] }; NX.filesChanged(); NX.open("notepad"); }); await wait(800);
    const np = await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad]").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.click(np.x, np.y); await p.keyboard.down("Control"); await p.keyboard.press("z"); await p.keyboard.up("Control"); await wait(600);
    ok(await names() === "undo-me2.txt", "and Ctrl + Z inside an app doesn't undo something on the desktop (" + (await names()) + ")");
    await p.evaluate(async () => { NX.fxUndo = null; NX.closeAll(); const d = await NX.folder("Desktop"); await NX.fs.remove([d + "/undo-me2.txt"], true).catch(() => {}); NX.filesChanged(); }); await wait(300);
  }
  // 4.8.7: the Details and Icons buttons at the bottom right of File Explorer switch the layout and show which one is on
  {
    const vb = await p.evaluate(async () => { NX.setData("fx-view", "grid"); NX.closeAll(); NX.open("files", { path: await NX.folder("Documents") }); await new Promise((r) => setTimeout(r, 900));
      const w = document.querySelector(".win[data-app=files]"), st = () => [...w.querySelectorAll("[data-vb]")].map((b) => b.dataset.vb + (b.classList.contains("on") ? "*" : "")).join() + ":" + w.querySelector(".fx-list").classList.contains("list");
      const o = [st()]; w.querySelector("[data-vb=list]").click(); await new Promise((r) => setTimeout(r, 300)); o.push(st()); w.querySelector("[data-vb=grid]").click(); await new Promise((r) => setTimeout(r, 300)); o.push(st()); NX.closeAll(); return o.join("|"); });
    ok(vb === "list,grid*:false|list*,grid:true|list,grid*:false", "the Details and Icons buttons in the status bar switch the layout (" + vb + ")");
  }
  // making File Explorer narrower keeps the folder you're in in view in the address bar
  if (W >= 700) {
    const cr = await p.evaluate(async () => { const pics = await NX.folder("Pictures"), deep = NX.fs.join(pics, "A folder with a rather long name"); await NX.fs.create(pics, "A folder with a rather long name", true).catch(() => {}); NX.closeAll(); NX.open("files", { path: deep }); await new Promise((r) => setTimeout(r, 900));
      const w = document.querySelector(".win[data-app=files]"); w.style.width = "480px"; await new Promise((r) => setTimeout(r, 500)); const c = w.querySelector(".fx-crumbs"), l = [...c.querySelectorAll(".fx-cr")].pop(), a = c.getBoundingClientRect(), z = l.getBoundingClientRect();
      const o = { over: c.scrollWidth > c.clientWidth, end: Math.round(c.scrollLeft + c.clientWidth - c.scrollWidth), right: z.right <= a.right + 1 }; NX.closeAll(); await NX.fs.remove([deep], true).catch(() => {}); return o; });
    ok(cr.over && Math.abs(cr.end) <= 1 && cr.right, "a narrower File Explorer keeps the current folder in view in the address bar (" + JSON.stringify(cr) + ")");
  }
  // desktop files have Properties too (right-click, or Alt + Enter), the same window File Explorer shows
  if (W >= 700) {
    await p.evaluate(async () => { NX.closeAll(); const d = await NX.folder("Desktop"); await NX.fs.write(d + "/props-me.txt", "hello there"); NX.setData("file-tags", Object.assign({}, NX.data("file-tags", {}), { [d + "/props-me.txt"]: { c: "red", name: "props-me.txt", dir: false, kind: "file" } })); NX.filesChanged(); }); await wait(800);
    const ic = await p.evaluate(() => { const b = [...document.querySelectorAll("#icons .dicon")].find((x) => x.textContent.includes("props-me.txt")); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    let dlg = "no icon", alt = false;
    if (ic) {
      await p.mouse.click(ic.x, ic.y, { button: "right" }); await wait(250);
      await p.evaluate(() => { const b = [...document.querySelectorAll("#ctx > button")].find((x) => x.textContent.trim() === "Properties"); if (b) b.click(); }); await wait(500);
      dlg = await p.evaluate(() => { const d = document.querySelector(".fx-props"); return d ? d.innerText.replace(/\s+/g, " ") : "none"; });
      await p.keyboard.press("Escape"); await wait(200);
      await p.evaluate(() => [...document.querySelectorAll("#icons .dicon")].find((x) => x.textContent.includes("props-me.txt")).focus()); await p.keyboard.down("Alt"); await p.keyboard.press("Enter"); await p.keyboard.up("Alt"); await wait(500);
      alt = await p.evaluate(() => !!document.querySelector(".fx-props") && !document.querySelector(".win[data-app=notepad]"));
    }
    ok(/props-me\.txt.*Size 11 bytes.*Tag Red/.test(dlg) && alt, "a desktop file's Properties (with its tag) opens from its menu and with Alt + Enter (" + dlg.slice(0, 60) + "|" + alt + ")");
    await p.evaluate(async () => { document.querySelectorAll(".fx-props").forEach((x) => x.remove()); NX.closeAll(); const d = await NX.folder("Desktop"); await NX.fs.remove([d + "/props-me.txt"], true).catch(() => {}); const T = Object.assign({}, NX.data("file-tags", {})); delete T[d + "/props-me.txt"]; NX.setData("file-tags", T); NX.filesChanged(); }); await wait(300);
  }
  // desktop files selected with the box: Delete, Ctrl + Z, F2, Ctrl + C and Ctrl + V on the desktop, like Windows; the same keys in an app leave them alone
  if (W >= 700) {
    const names = () => p.evaluate(async () => ((await NX.fs.list(await NX.folder("Desktop"))).entries || []).map((e) => e.name).filter((n) => /^dk/.test(n)).sort().join());
    const at = (n) => p.evaluate((n) => { const b = [...document.querySelectorAll("#icons .dicon")].find((x) => x.textContent.trim() === n); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, l: r.left, t: r.top, r: r.right, b: r.bottom }; }, n);
    const pick = async (n) => { const q = await at(n); if (!q) return ""; await p.mouse.click(700, 300); await wait(100); await p.mouse.move(q.r + 40, q.b - 5); await p.mouse.down(); await p.mouse.move(q.x, q.y, { steps: 6 }); await p.mouse.move(q.l + 5, q.t + 5, { steps: 4 }); await p.mouse.up(); await wait(200); return p.evaluate(() => [...document.querySelectorAll("#icons .dicon.sel")].map((x) => x.textContent.trim()).join()); };
    const key = async (k, ctrl) => { if (ctrl) await p.keyboard.down("Control"); await p.keyboard.press(k); if (ctrl) await p.keyboard.up("Control"); await wait(900); };
    await p.evaluate(async () => { NX.closeAll(); NX.fsClip = null; NX.fxUndo = null; const d = await NX.folder("Desktop"); await NX.fs.write(d + "/dk1.txt", "a"); await NX.fs.write(d + "/dk2.txt", "b"); NX.filesChanged(); }); await wait(900);
    const r = [];
    r.push(await pick("dk1.txt")); await key("Delete"); r.push(await names());
    await p.mouse.click(700, 300); await key("z", true); r.push(await names());
    r.push(await pick("dk2.txt")); await p.keyboard.press("F2"); await wait(400);
    if (await p.evaluate(() => [...document.querySelectorAll("input")].some((x) => x.value === "dk2.txt"))) { await key("a", true); await p.keyboard.type("dk3.txt"); await key("Enter"); }
    r.push(await names());
    await pick("dk3.txt"); await key("c", true); await p.mouse.click(700, 300); await key("v", true); r.push(await names());
    ok(r.join("|") === "dk1.txt|dk2.txt|dk1.txt,dk2.txt|dk2.txt|dk1.txt,dk3.txt|dk1.txt,dk3 (2).txt,dk3.txt", "desktop files picked with the box: Delete, Ctrl + Z, F2 and Ctrl + C, Ctrl + V work on the desktop (" + r.join("|") + ")");
    await p.mouse.click(700, 300); await key("a", true); const sa = await p.evaluate(() => document.querySelectorAll("#icons .dicon.sel").length + "/" + document.querySelectorAll("#icons .dicon").length);
    await p.keyboard.press("Escape"); await wait(150); const se = await p.evaluate(() => document.querySelectorAll("#icons .dicon.sel").length);
    ok(sa.split("/")[0] === sa.split("/")[1] && +sa.split("/")[0] > 3 && se === 0, "Ctrl + A on the desktop selects every icon, and Escape lets go (" + sa + ", " + se + ")");
    await p.evaluate(() => { NX.fsClip = null; NX.fxUndo = null; NX.open("notepad"); }); await wait(800);
    const np = await p.evaluate(() => { const e = document.querySelector(".win[data-app=notepad] textarea, .win[data-app=notepad] [contenteditable]"); const q = e.getBoundingClientRect(); return { x: q.x + 50, y: q.y + 30 }; });
    await pick("dk1.txt"); await p.mouse.click(np.x, np.y); await p.keyboard.type("hi"); await key("a", true); await key("c", true); await p.keyboard.press("Delete"); await key("x", true); await key("v", true);
    ok(await p.evaluate(() => NX.fsClip === null) && (await names()) === "dk1.txt,dk3 (2).txt,dk3.txt", "and the same keys inside an app leave the desktop files alone (" + (await names()) + ")");
    await p.evaluate(async () => { NX.closeAll(); NX.fsClip = null; NX.fxUndo = null; const d = await NX.folder("Desktop"); for (const e of ((await NX.fs.list(d)).entries || [])) if (/^dk/.test(e.name)) await NX.fs.remove([e.path], true).catch(() => {}); NX.filesChanged(); }); await wait(300);
  }
  // 4.8.6: Task View hides the windows themselves while their cards show, and brings them back after
  if (W >= 700) {
    await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(400);
    // the windows fade, so wait for the fade to finish (a busy computer can take longer than 300 ms)
    const opAt = (want) => p.evaluate(async (want) => { let o = ""; for (let i = 0; i < 40; i++) { o = getComputedStyle(document.querySelector("#windows")).opacity; if (o === want) break; await new Promise((r) => setTimeout(r, 50)); } return o; }, want);
    await p.evaluate(() => NX.taskView()); const tvOn = await opAt("0");
    await p.evaluate(() => NX.taskView()); const tvOff = await opAt("1");
    ok(tvOn === "0" && tvOff === "1", "Task View hides the windows behind its cards, and they're back after (" + tvOn + ", " + tvOff + ")");
    await p.evaluate(() => NX.closeAll());
  }
  // 4.8.6: Pinned is one page of 3 rows with page dots; the wheel and the dots turn the page; Recommended is in view
  if (W >= 700) {
    await p.click("#tb-start"); await wait(300);
    const pg = await p.evaluate(() => { const S = document.querySelector("#start"), r = S.querySelector(".sm-rec").getBoundingClientRect(), sr = S.getBoundingClientRect(); return { tiles: S.querySelectorAll(".sm-grid .sm-tile").length, dots: S.querySelectorAll(".sm-dot").length, on: [...S.querySelectorAll(".sm-dot")].findIndex((d) => d.classList.contains("on")), first: S.querySelector(".sm-grid .sm-tile").textContent.trim(), recIn: r.top > sr.top && r.bottom <= sr.bottom }; });
    ok(pg.tiles === 18 && pg.dots >= 2 && pg.on === 0, "Start shows one page of 18 pinned apps with page dots (" + pg.tiles + ", " + pg.dots + " dots)");
    ok(pg.recIn, "and Recommended is in view without scrolling");
    await p.evaluate(() => document.querySelector("#start .sm-pins").dispatchEvent(new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true }))); await wait(150);
    const pg2 = await p.evaluate(() => ({ on: [...document.querySelectorAll("#start .sm-dot")].findIndex((d) => d.classList.contains("on")), first: document.querySelector("#start .sm-grid .sm-tile").textContent.trim() }));
    ok(pg2.on === 1 && pg2.first !== pg.first, "the mouse wheel turns to the next page");
    await p.evaluate(() => document.querySelector("#start [data-pg='0']").click()); await wait(150);
    ok(await p.evaluate((f) => document.querySelector("#start .sm-dot").classList.contains("on") && document.querySelector("#start .sm-grid .sm-tile").textContent.trim() === f, pg.first), "and a dot goes back to the first page");
    await p.keyboard.press("Escape"); await wait(250);
    await p.click("#tb-start"); await wait(300);
    ok(await p.evaluate(() => document.querySelector("#start .sm-dot").classList.contains("on")), "Start opens at the first page again");
    const h1 = await p.evaluate(() => Math.round(document.querySelector("#start").getBoundingClientRect().height));
    await p.evaluate(() => document.querySelector("#start [data-allapps]").click()); await wait(250);
    const aa = await p.evaluate(() => { const b = document.querySelector("#start .sm-body"), t0 = b.scrollTop; b.scrollTop = 400; const moved = b.scrollTop > t0; b.scrollTop = 0; return { moved, h: Math.round(document.querySelector("#start").getBoundingClientRect().height) }; });
    ok(aa.moved, "All apps scrolls");
    ok(Math.abs(aa.h - h1) <= 1, "and Start keeps the same height in All apps, like Windows (" + h1 + ", " + aa.h + ")");
    await p.keyboard.press("Escape"); await wait(250);
  }
  await p.click("#tb-start"); await wait(300); await p.evaluate(() => document.querySelector("#start .sm-tile").focus());
  const t0 = await p.evaluate(() => document.activeElement.textContent.trim()); await p.keyboard.press("ArrowRight"); await wait(80);
  const t1 = await p.evaluate(() => document.activeElement.textContent.trim()); await p.keyboard.press("ArrowDown"); await wait(80);
  const t2 = await p.evaluate(() => document.activeElement.classList.contains("sm-tile") ? document.activeElement.textContent.trim() : "");
  ok(t0 && t1 && t2 && t1 !== t0 && t2 !== t1, "the arrow keys move between Start's pinned apps");
  await p.keyboard.press("Escape"); await p.evaluate(() => NX.shell.closeFlyouts());
  // the calendar flyout's month folds away
  await p.evaluate(() => { NX.setData("cal-fold", false); NX.shell.closeFlyouts(); }); await p.click("#tb-clock"); await wait(300);
  await p.click("#cal .cal-fold"); await wait(200);
  ok(await p.evaluate(() => NX.data("cal-fold", false) === true && getComputedStyle(document.querySelector("#cal .cal-g")).display === "none" && !document.querySelector("#cal").hidden), "the month in the calendar flyout folds away");
  await p.click("#cal .cal-fold"); await wait(200);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector("#cal .cal-g")).display !== "none"), "and comes back");
  await p.evaluate(() => NX.shell.closeFlyouts());
  // the browser's page keys never reach the browser: no reload, print or "back" for the whole screen
  ok(await p.evaluate(() => { NX.closeAll(); const k = (o) => { const e = new KeyboardEvent("keydown", Object.assign({ bubbles: true, cancelable: true }, o)); document.body.dispatchEvent(e); return e.defaultPrevented; }; return k({ key: "F5" }) && k({ key: "r", ctrlKey: true }) && k({ key: "p", ctrlKey: true }) && k({ key: "ArrowLeft", altKey: true }) && k({ key: "F11" }) && !k({ key: "c", ctrlKey: true }) && !k({ key: "a" }); }), "F5, Ctrl + R, Ctrl + P, Alt + Left and F11 never reach the browser (Ctrl + C and typing still do)");
  ok(await p.evaluate(async () => { NX.setData("np-tabs", null); NX.setData("np-text", ""); NX.open("notepad"); await new Promise((r) => setTimeout(r, 400)); const t = document.querySelector(".win[data-app=notepad] textarea"); t.focus(); t.dispatchEvent(new KeyboardEvent("keydown", { key: "F5", bubbles: true, cancelable: true })); const ok1 = /[0-9]/.test(t.value); t.value = ""; t.dispatchEvent(new Event("input")); await new Promise((r) => setTimeout(r, 500)); NX.closeAll(); return ok1; }), "Notepad still gets F5 for the date and time");
  ok(await p.evaluate(async () => { const f = await NX.fs.create("/Documents", "Saveme.txt", false); NX.open("notepad", { file: f.path }); await new Promise((r) => setTimeout(r, 500)); const t = document.querySelector(".win[data-app=notepad] textarea"); t.focus(); t.value = "kept"; t.dispatchEvent(new Event("input")); t.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 300)); const txt = await NX.fs.read(f.path); const toast = ((NX.notes || [])[0] || {}).text; NX.closeAll(); await NX.fs.remove([f.path], true); return txt === "kept" && /Saved Saveme.txt/.test(toast); }), "Ctrl + S saves in Notepad");
  // File Explorer: Ctrl + Shift + N makes a new folder
  await p.evaluate(() => { NX.closeAll(); NX.open("files", { place: "Documents" }); }); await wait(600);
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.down("Control"); await p.keyboard.down("Shift"); await p.keyboard.press("N"); await p.keyboard.up("Shift"); await p.keyboard.up("Control"); await wait(300);
  ok(await p.evaluate(() => /New folder/.test((document.querySelector(".win[data-app=files] .nx-ask-card") || {}).textContent || "")), "Ctrl + Shift + N in File Explorer asks for a new folder's name");
  await p.keyboard.press("Escape"); await p.evaluate(() => NX.closeAll());
  // Ctrl + P prints the note (here the printer is stood in for)
  ok(await p.evaluate(async () => { NX.closeAll(); NX.setData("np-tabs", null); NX.setData("np-text", ""); NX.open("notepad"); await new Promise((r) => setTimeout(r, 400)); const t = document.querySelector(".win[data-app=notepad] textarea"); t.focus(); t.value = "Print <me>"; t.dispatchEvent(new Event("input")); const o = NX.printDoc; let got = null; NX.printDoc = (title, html) => { got = [title, html]; }; t.dispatchEvent(new KeyboardEvent("keydown", { key: "p", ctrlKey: true, bubbles: true, cancelable: true })); NX.printDoc = o; t.value = ""; t.dispatchEvent(new Event("input")); await new Promise((r) => setTimeout(r, 500)); NX.closeAll(); return !!got && got[1].includes("Print &lt;me&gt;"); }), "Ctrl + P in Notepad prints the note");
  // Nebulux + M minimizes everything, Nebulux + Shift + M brings it back
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); NX.open("notes"); }); await wait(500);
  await p.keyboard.down("Meta"); await p.keyboard.press("m"); await p.keyboard.up("Meta"); await wait(300);
  ok(await p.evaluate(() => [...NX.wins.values()].every((w) => w.min)), "Nebulux + M minimizes every window");
  await p.keyboard.down("Meta"); await p.keyboard.down("Shift"); await p.keyboard.press("M"); await p.keyboard.up("Shift"); await p.keyboard.up("Meta"); await wait(400);
  ok(await p.evaluate(() => [...NX.wins.values()].every((w) => !w.min)), "and Nebulux + Shift + M brings them back");
  await p.evaluate(() => NX.closeAll());
  // Text replacements: add one in Settings, then "omw " and "addr," become their phrases while typing
  await p.evaluate(() => { NX.closeAll(); NX.setData("text-repl", null); NX.open("settings", { page: "devices" }); }); await wait(500);
  await p.type(".win[data-app=settings] .s-radd [name=k]", "addr"); await p.type(".win[data-app=settings] .s-radd [name=v]", "12 Main Street");
  await p.evaluate(() => document.querySelector(".win[data-app=settings] .s-radd").requestSubmit()); await wait(200);
  ok(await p.evaluate(() => NX.textRepl().some(([k, v]) => k === "addr" && v === "12 Main Street") && /12 Main Street/.test(document.querySelector(".win[data-app=settings] .s-repl").textContent)), "Settings adds a text replacement");
  await p.evaluate(() => { NX.closeAll(); NX.setData("np-tabs", null); NX.setData("np-text", ""); NX.open("notepad"); }); await wait(500);
  await p.focus(".win[data-app=notepad] textarea"); await p.keyboard.type("omw and addr, done"); await wait(100);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").value === "On my way! and 12 Main Street, done"), "typing a code and a space or comma puts in its phrase");
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = ""; t.dispatchEvent(new Event("input")); NX.setData("text-repl", null); }); await wait(500); await p.evaluate(() => NX.closeAll());
  // Alt + Space: the window menu, all by keyboard; Move with the arrow keys
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); const w = NX.wins.get("clock"); if (w.max) NX.toggleMax("clock"); w.x = 20; }); await wait(500);
  const x0 = await p.evaluate(() => NX.wins.get("clock").x);
  await p.keyboard.down("Alt"); await p.keyboard.press("Space"); await p.keyboard.up("Alt"); await wait(200);
  ok(await p.evaluate(() => !document.querySelector("#ctx").hidden && document.activeElement.closest("#ctx") && /Move/.test(document.querySelector("#ctx").textContent)), "Alt + Space opens the window menu, ready for the keyboard");
  for (let k = 0; k < 6; k++) { if (await p.evaluate(() => /^Move$/.test(document.activeElement.textContent.trim()))) break; await p.keyboard.press("ArrowDown"); }
  await p.keyboard.press("Enter"); await wait(100); await p.keyboard.press("ArrowRight"); await p.keyboard.press("ArrowRight"); await p.keyboard.press("Enter"); await wait(100);
  ok(await p.evaluate((x0) => NX.wins.get("clock").x === x0 + 48 && !NX.wins.get("clock").el.classList.contains("kbmove"), x0), "Move moves the window with the arrow keys");
  await p.evaluate(() => { NX.closeAll(); NX.open("files", { place: "Documents" }); }); await wait(700);
  await p.evaluate(() => document.querySelector(".win[data-app=files] .fx-item").focus()); await p.keyboard.press("ContextMenu"); await wait(200);
  ok(await p.evaluate(() => !document.querySelector("#ctx").hidden && /Open/.test(document.querySelector("#ctx").textContent)), "the Menu key opens a file's right-click menu");
  await p.keyboard.press("Escape"); await wait(100);
  ok(await p.evaluate(() => document.querySelector("#ctx").hidden && !!document.activeElement.closest(".fx-item")), "and Esc closes it and goes back to the file");
  await p.evaluate(() => NX.closeAll());
  // rename several files at once: one name, numbered, each keeps its type
  await p.evaluate(async () => { NX.closeAll(); const f = await NX.fs.create("/Documents", "Batch", true); for (const n of ["a.txt", "b.txt", "c.md"]) await NX.fs.write(f.path + "/" + n, n); NX.open("files", { path: f.path }); }); await wait(700);
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control"); await p.keyboard.press("F2"); await wait(300);
  ok(await p.evaluate(() => /Rename 3 items/.test((document.querySelector(".win[data-app=files] .fx-ren") || {}).textContent || "")), "F2 with several files selected opens Rename 3 items");
  const prev = await p.evaluate(() => { const i = document.querySelector('.fx-ren [data-ro="base"]'); i.value = "Notes"; i.dispatchEvent(new Event("input", { bubbles: true })); return [...document.querySelectorAll(".fx-ren-row b")].map((b) => b.textContent).join(","); });
  ok(prev === "Notes (1).txt,Notes (2).txt,Notes (3).md", "it shows how they'll be named as you type", prev);
  await p.keyboard.press("Enter"); await wait(900);
  ok(await p.evaluate(async () => (await NX.fs.list("/Documents/Batch")).entries.map((e) => e.name).sort().join(",") === "Notes (1).txt,Notes (2).txt,Notes (3).md"), "and numbers them, each keeping its type");
  // Find and replace, a clash shown in red, then Ctrl + Z puts every name back
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control"); await p.keyboard.press("F2"); await wait(300);
  await p.evaluate(() => document.querySelector('.fx-ren [data-rm="replace"]').click()); await wait(100);
  const clash = await p.evaluate(() => { const set = (k, v) => { const i = document.querySelector('.fx-ren [data-ro="' + k + '"]'); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }; set("find", "Notes (1)"); set("with", "Notes (2)"); return { bad: document.querySelectorAll(".fx-ren-row.bad").length, off: document.querySelector('.fx-ren [data-rb="ok"]').disabled, msg: document.querySelector(".fx-ren-msg").textContent }; });
  ok(clash.bad === 1 && clash.off && /same as another/.test(clash.msg), "a name that would clash is shown and Rename waits", clash);
  await p.evaluate(() => { const set = (k, v) => { const i = document.querySelector('.fx-ren [data-ro="' + k + '"]'); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }; set("find", "notes"); set("with", "Page"); document.querySelector('.fx-ren [data-rb="ok"]').click(); }); await wait(900);
  ok(await p.evaluate(async () => (await NX.fs.list("/Documents/Batch")).entries.map((e) => e.name).sort().join(",") === "Page (1).txt,Page (2).txt,Page (3).md"), "Find and replace renames them all");
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.down("Control"); await p.keyboard.press("z"); await p.keyboard.up("Control"); await wait(900);
  ok(await p.evaluate(async () => { const L = (await NX.fs.list("/Documents/Batch")).entries.map((e) => e.name).sort().join(","); await NX.fs.remove(["/Documents/Batch"], true); NX.closeAll(); return L === "Notes (1).txt,Notes (2).txt,Notes (3).md"; }), "and Ctrl + Z puts every name back");
  // Ctrl + Z undoes a rename
  await p.evaluate(async () => { NX.closeAll(); const f = await NX.fs.create("/Documents", "Undo", true); await NX.fs.write(f.path + "/old.txt", "x"); NX.open("files", { path: f.path }); }); await wait(700);
  await p.evaluate(() => document.querySelector(".win[data-app=files] .fx-item").click()); await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.press("F2"); await wait(300);
  await p.evaluate(() => { const f = document.querySelector(".win[data-app=files] .nx-ask-card"); f.querySelector("input").value = "new.txt"; f.requestSubmit(); }); await wait(600);
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.down("Control"); await p.keyboard.press("z"); await p.keyboard.up("Control"); await wait(800);
  ok(await p.evaluate(async () => { const L = (await NX.fs.list("/Documents/Undo")).entries.map((e) => e.name).join(","); await NX.fs.remove(["/Documents/Undo"], true); NX.closeAll(); return L === "old.txt"; }), "Ctrl + Z undoes a rename in File Explorer");
  // searching Start for a setting opens its page and points at it
  await p.evaluate(() => { NX.closeAll(); NX.shell.closeFlyouts(); }); await p.click("#tb-start"); await wait(300); await p.keyboard.type("mono audio"); await wait(400);
  await p.evaluate(() => document.querySelector('#start [data-spage="access"]').click()); await wait(700);
  ok(await p.evaluate(() => { const h = document.querySelector(".win[data-app=settings] .s-found"); return !!h && /Mono audio/.test(h.textContent); }), "searching Start for a setting opens its page and highlights it");
  await p.evaluate(() => NX.closeAll());
  // Settings' own search: Enter goes to the setting
  await p.evaluate(() => { NX.closeAll(); NX.open("settings"); }); await wait(500);
  await p.type(".win[data-app=settings] .s-search input", "sticky keys"); await p.keyboard.press("Enter"); await wait(400);
  ok(await p.evaluate(() => { const h = document.querySelector(".win[data-app=settings] .s-found"); return !!h && /Sticky Keys/.test(h.textContent); }), "Enter in Settings' search goes to the setting and lights it up");
  await p.evaluate(() => NX.closeAll());
  // Start does quick actions too: Enter on "timer 5 min" starts a timer
  await p.evaluate(() => { NX.closeAll(); NX.shell.closeFlyouts(); NX.setData("timers", []); }); await p.click("#tb-start"); await wait(300); await p.keyboard.type("timer 5 min"); await wait(500); await p.keyboard.press("Enter"); await wait(300);
  ok(await p.evaluate(() => { const t = NX.timers.list()[0]; const ok = !!t && t.on && t.len === 300000; NX.setData("timers", null); return ok; }), "Start's search starts a timer from timer 5 min");
  await p.evaluate(() => NX.shell.closeFlyouts());
  // File Explorer: the arrow keys move between files, Shift picks a range
  await p.evaluate(async () => { NX.closeAll(); const f = await NX.fs.create("/Documents", "Arrows", true); for (const n of ["a.txt", "b.txt", "c.txt", "d.txt"]) await NX.fs.write(f.path + "/" + n, n); NX.setData("fx-view", "list"); NX.open("files", { path: f.path }); }); await wait(700);
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.press("Home"); await p.keyboard.press("ArrowDown"); await wait(100);
  ok(await p.evaluate(() => { const s = [...document.querySelectorAll(".win[data-app=files] .fx-item.sel")]; return s.length === 1 && /b.txt/.test(s[0].textContent) && document.activeElement === s[0]; }), "the arrow keys move between files in File Explorer");
  await p.keyboard.down("Shift"); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await p.keyboard.up("Shift"); await wait(100);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=files] .fx-item.sel").length === 3), "and Shift + arrows pick a range");
  await p.keyboard.press("Home"); await p.keyboard.type("c"); await wait(100);
  ok(await p.evaluate(() => { const s = [...document.querySelectorAll(".win[data-app=files] .fx-item.sel")]; return s.length === 1 && /c.txt/.test(s[0].textContent); }), "typing a letter jumps to the file that starts with it");
  await p.keyboard.down("Alt"); await p.keyboard.press("Enter"); await p.keyboard.up("Alt"); await wait(300);
  ok(await p.evaluate(() => { const d = document.querySelector(".fx-props"); const ok = !!d && /c.txt/.test(d.textContent); if (d) d.remove(); return ok; }), "Alt + Enter shows the file's Properties");
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.press("Escape"); await wait(100);
  ok(await p.evaluate(() => !document.querySelector(".win[data-app=files] .fx-item.sel") && !!NX.wins.get("files")), "Esc lets go of the selection, and the window stays open");
  await p.keyboard.down("Alt"); await p.keyboard.press("ArrowUp"); await p.keyboard.up("Alt"); await wait(500);
  ok(await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-item")].some((b) => /Arrows/.test(b.textContent))), "Alt + Up goes up a folder");
  await p.keyboard.down("Control"); await p.keyboard.press("l"); await p.keyboard.up("Control"); await wait(150);
  ok(await p.evaluate(() => { const i = document.querySelector(".win[data-app=files] .fx-pathin"); return !!i && document.activeElement === i && i.value === "/Documents"; }), "Ctrl + L turns the address bar into a box to type a place");
  await p.keyboard.press("End"); await p.keyboard.type("/Arrows"); await p.keyboard.press("Enter"); await wait(500);
  ok(await p.evaluate(() => !document.querySelector(".win[data-app=files] .fx-pathin") && [...document.querySelectorAll(".win[data-app=files] .fx-item")].some((b) => /c.txt/.test(b.textContent))), "typing a folder and Enter goes there");
  await p.keyboard.down("Control"); await p.keyboard.press("l"); await p.keyboard.up("Control"); await p.keyboard.type("Pictures"); await p.keyboard.press("Enter"); await wait(500);
  ok(await p.evaluate(() => /Pictures/.test(document.querySelector(".win[data-app=files] .fx-crumbs").textContent)), "a plain name like Pictures finds the folder in your home folder");
  await p.keyboard.down("Control"); await p.keyboard.press("l"); await p.keyboard.up("Control"); await p.keyboard.type("~/Documents/Arrows"); await p.keyboard.press("Enter"); await wait(500);
  ok(await p.evaluate(() => /Arrows/.test(document.querySelector(".win[data-app=files] .fx-crumbs").textContent)), "~ means your home folder");
  await p.evaluate(() => { const l = document.querySelector(".win[data-app=files] .fx-list"), r = l.getBoundingClientRect(); l.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.right - 20, clientY: r.bottom - 20 })); }); await wait(200);
  ok(await p.evaluate(() => { const t = document.querySelector("#ctx").textContent; return /Sort by/.test(t) && /Date changed/.test(t) && /Details/.test(t) && /Properties/.test(t); }), "right-clicking a folder's empty space offers Sort by, View and Properties");
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => b.textContent.trim() === "Properties").click()); await wait(400);
  ok(await p.evaluate(() => { const d = document.querySelector(".fx-props"); const ok = !!d && /Arrows/.test(d.textContent) && /Folder/.test(d.textContent); if (d) d.remove(); document.querySelector(".win[data-app=files] .fx-list").focus(); return ok; }), "and Properties shows the folder");
  await p.keyboard.down("Control"); await p.keyboard.press("l"); await p.keyboard.up("Control"); await p.keyboard.type("/Nope"); await p.keyboard.press("Enter"); await wait(300);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=files] .fx-pathin")), "a place that isn't there keeps the box open");
  await p.keyboard.press("Escape"); await p.keyboard.down("Control"); await p.keyboard.press("e"); await p.keyboard.up("Control"); await wait(100);
  ok(await p.evaluate(() => !document.querySelector(".win[data-app=files] .fx-pathin") && document.activeElement === document.querySelector(".win[data-app=files] .fx-search input")), "Esc puts the path back, Ctrl + E jumps to search");
  await p.evaluate(async () => { NX.setData("fx-view", "grid"); NX.closeAll(); await NX.fs.remove(["/Documents/Arrows"], true); });
  // the Windows keys: Nebulux + X (the quick link menu, also a right-click on Start), + A, + I
  await p.evaluate(() => { NX.closeAll(); NX.shell.closeFlyouts(); }); await p.keyboard.down("Meta"); await p.keyboard.press("x"); await p.keyboard.up("Meta"); await wait(200);
  ok(await p.evaluate(() => { const m = document.querySelector("#ctx"); return !m.hidden && /Task Manager/.test(m.textContent) && /Shut down/.test(m.textContent); }), "Nebulux + X opens the quick link menu");
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Task Manager/.test(b.textContent)).click()); await wait(500);
  ok(await p.evaluate(() => !!NX.wins.get("taskmgr")), "and Task Manager in it opens Task Manager");
  await p.evaluate(() => { NX.closeAll(); const b = document.querySelector("#tb-start"), r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 10, clientY: r.y + 10 })); }); await wait(200);
  ok(await p.evaluate(() => !document.querySelector("#ctx").hidden && /Installed apps/.test(document.querySelector("#ctx").textContent) && document.querySelector("#start").hidden), "right-clicking Start opens the same menu");
  await p.keyboard.press("Escape"); await p.keyboard.down("Meta"); await p.keyboard.press("i"); await p.keyboard.up("Meta"); await wait(500);
  ok(await p.evaluate(() => !!NX.wins.get("settings")), "Nebulux + I opens Settings");
  await p.evaluate(() => NX.closeAll()); await p.keyboard.down("Meta"); await p.keyboard.press("a"); await p.keyboard.up("Meta"); await wait(250);
  ok(await p.evaluate(() => !document.querySelector("#qs").hidden), "Nebulux + A opens Quick Settings");
  await p.evaluate(() => NX.shell.closeFlyouts()); await p.keyboard.down("Meta"); await p.keyboard.press("k"); await p.keyboard.up("Meta"); await wait(300);
  ok(await p.evaluate(() => !document.querySelector("#qs").hidden && (document.querySelector("#qs .qs-subh b") || {}).textContent === "Cast"), "Nebulux + K opens Cast in Quick Settings");
  await p.evaluate(() => NX.shell.closeFlyouts()); await p.keyboard.down("Control"); await p.keyboard.down("Meta"); await p.keyboard.press("c"); await p.keyboard.up("Meta"); await p.keyboard.up("Control"); await wait(150);
  ok(await p.evaluate(() => NX.prefs().colorFilter && NX.prefs().colorFilter !== "none" && [...document.documentElement.classList].some((c) => c.startsWith("cf-"))), "Ctrl + Nebulux + C turns color filters on");
  await p.keyboard.down("Control"); await p.keyboard.down("Meta"); await p.keyboard.press("c"); await p.keyboard.up("Meta"); await p.keyboard.up("Control"); await wait(150);
  ok(await p.evaluate(() => NX.prefs().colorFilter === "none" && ![...document.documentElement.classList].some((c) => c.startsWith("cf-"))), "and off again");
  await p.keyboard.down("Alt"); await p.keyboard.down("Shift"); await p.keyboard.press("PrintScreen"); await p.keyboard.up("Shift"); await p.keyboard.up("Alt"); await wait(150);
  ok(await p.evaluate(() => !!document.documentElement.dataset.ct), "Left Alt + Left Shift + Print Screen turns a contrast theme on");
  await p.keyboard.down("Alt"); await p.keyboard.down("Shift"); await p.keyboard.press("PrintScreen"); await p.keyboard.up("Shift"); await p.keyboard.up("Alt"); await wait(150);
  ok(await p.evaluate(() => !document.documentElement.dataset.ct), "and the same keys turn it off");
  await p.evaluate(() => NX.shell.closeFlyouts());
  await p.evaluate(() => { NX.closeAll(); const t = document.querySelector("#taskbar"), r = t.getBoundingClientRect(); t.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.right - 400, clientY: r.y + 10 })); }); await wait(200);
  ok(await p.evaluate(() => !document.querySelector("#ctx").hidden && /Task Manager/.test(document.querySelector("#ctx").textContent) && /Taskbar settings/.test(document.querySelector("#ctx").textContent)), "right-clicking the taskbar offers Task Manager and Taskbar settings");
  await p.keyboard.press("Escape");
  // Start the week on Monday (Settings > Time & language): Calendar and the taskbar calendar both follow it
  await p.evaluate(() => { NX.closeAll(); NX.setPref("weekMon", true); NX.open("calendar"); }); await wait(500);
  ok(await p.evaluate(() => { const w = document.querySelector(".win[data-app=calendar] .ca-wd span"), c = document.querySelector(".win[data-app=calendar] .ca-d"); return w && w.textContent === "Mon" && new Date(c.dataset.day + "T12:00").getDay() === 1; }), "Start the week on Monday puts Monday first in Calendar");
  await p.evaluate(() => { NX.closeAll(); document.querySelector("#tb-clock").click(); }); await wait(300);
  ok(await p.evaluate(() => document.querySelector("#cal .cal-g i").textContent === "M"), "and in the taskbar's calendar");
  await p.evaluate(() => { NX.shell.closeFlyouts(); NX.setPref("weekMon", false); });
  // All apps: a letter heading opens the A to Z grid, and a letter jumps there
  await p.evaluate(() => { NX.closeAll(); NX.setPref("allView", "list"); document.querySelector("#tb-start").click(); }); await wait(300);
  await p.evaluate(() => [...document.querySelectorAll("#start button")].find((b) => /All apps/.test(b.textContent)).click()); await wait(300);
  await p.evaluate(() => document.querySelector("#start [data-letter]").click()); await wait(150);
  ok(await p.evaluate(() => document.querySelectorAll("#start .sm-jump button").length === 26 && !!document.querySelector("#start .sm-jump [data-to=P]:not([disabled])")), "a letter in All apps shows every letter, ready to jump");
  await p.evaluate(() => document.querySelector("#start .sm-jump [data-to=P]").click()); await wait(200);
  ok(await p.evaluate(() => !document.querySelector("#start .sm-jump") && document.activeElement === document.querySelector('#start [data-letter="P"]')), "and a letter jumps to its apps");
  await p.evaluate(() => NX.shell.closeFlyouts());
  // quarters: Nebulux + Left then Up is the top-left quarter; Down goes back to the half; Right then Down is the bottom-right quarter
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); }); await wait(400);
  const q = await p.evaluate(() => { const w = NX.wins.get("clock"), out = []; NX.snap("clock", "left"); NX.snap("clock", "max"); out.push([w.snap, w.x, w.y, w.h]); NX.snap("clock", "down"); out.push([w.snap, w.h]); NX.snap("clock", "right"); NX.snap("clock", "down"); out.push([w.snap, w.x > 0, w.y > 0]); NX.snap("clock", "down"); out.push(w.min); return { out, H: document.getElementById("windows").clientHeight }; });
  ok(q.out[0][0] === "q-tl" && q.out[0][1] === 0 && q.out[0][2] === 0 && q.out[0][3] < q.H * 0.6, "Nebulux + Left then Up snaps to the top-left quarter");
  ok(q.out[1][0] === "left" && q.out[1][1] > q.H * 0.8, "Down goes back to the left half");
  ok(q.out[2][0] === "q-br" && q.out[2][1] && q.out[2][2], "Nebulux + Right then Down snaps to the bottom-right quarter");
  ok(q.out[3] === true, "and Down once more minimizes it");
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); }); await wait(400); await p.keyboard.down("Meta"); await p.keyboard.down("Shift"); await p.keyboard.press("ArrowUp"); await p.keyboard.up("Shift"); await p.keyboard.up("Meta"); await wait(200);
  ok(await p.evaluate(() => { const w = NX.wins.get("clock"); return innerWidth < 700 ? !!w : w.y === 0 && w.h === document.getElementById("windows").clientHeight && !w.max; }), "Nebulux + Shift + Up stretches the window from top to bottom (phones: windows are already full size)");
  await p.evaluate(() => NX.closeAll());
  // Toggle Keys: Caps Lock makes a sound (the test browser is muted; NX.toggleTone.last says which one)
  await p.evaluate(() => { NX.closeAll(); NX.setPref("toggleKeys", true); }); await wait(50);
  const tk1 = await p.evaluate(() => { dispatchEvent(new KeyboardEvent("keydown", { key: "CapsLock", modifierCapsLock: true })); return NX.toggleTone.last; });
  const tk2 = await p.evaluate(() => { dispatchEvent(new KeyboardEvent("keydown", { key: "CapsLock", modifierCapsLock: false })); return NX.toggleTone.last; });
  ok(tk1 === "high" && tk2 === "low", "Toggle Keys: a high sound when Caps Lock turns on, a low one when it turns off");
  await p.evaluate(() => NX.setPref("toggleKeys", false));
  // Filter Keys: a key pressed twice quickly types once
  await p.evaluate(() => { NX.closeAll(); NX.setPref("filterKeys", true); NX.open("notepad"); }); await wait(500);
  await p.evaluate(() => { const ta = NX.wins.get("notepad").np.ta; ta.value = ""; ta.focus(); }); await p.keyboard.press("a"); await p.keyboard.press("a"); await p.keyboard.press("b"); await wait(600); await p.keyboard.press("b");
  ok(await p.evaluate(() => NX.wins.get("notepad").np.ta.value === "abb"), "Filter Keys: the same key twice right away types once, and again after a pause");
  await p.evaluate(() => { NX.setPref("filterKeys", false); NX.wins.get("notepad").np.ta.value = ""; NX.closeAll(); });
  // Notepad's Font button: typewriter, clean, book, and back
  await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(500);
  const fonts = await p.evaluate(() => { const W = NX.wins.get("notepad"), out = []; for (let i = 1; i < 4; i++) { W.np2.menu("view").find((m) => m[0] === "Font")[1][i % 3][1](); out.push(W.np.ta.dataset.font); } return out; });
  ok(fonts.join() === "sans,serif,mono", "Notepad's View menu changes to the clean, book and typewriter fonts");
  await p.evaluate(() => NX.closeAll());
  // Calculator: Ctrl + V pastes a number you copied
  await p.evaluate(() => { NX.closeAll(); NX.open("calculator"); navigator.clipboard.readText = async () => "1,234.5"; }); await wait(500);
  await p.keyboard.down("Control"); await p.keyboard.press("v"); await p.keyboard.up("Control"); await wait(200);
  ok(await p.evaluate(() => /1,?234.5/.test(document.querySelector(".win[data-app=calculator] .c-val").textContent)), "Ctrl + V pastes a copied number into Calculator");
  await p.evaluate(() => NX.closeAll());
  // Clock's stopwatch from the keyboard: Space starts, L takes a lap, R resets
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); }); await wait(400);
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=clock] .clk-tabs button")].find((b) => b.dataset.v === "sw").click()); await wait(100);
  await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.keyboard.press(" "); await wait(300); await p.keyboard.press("l"); await wait(100);
  ok(await p.evaluate(() => /Pause/.test(document.querySelector(".win[data-app=clock] [data-a=sws]").textContent) && document.querySelectorAll(".win[data-app=clock] .clk-laps li").length === 1), "Space starts Clock's stopwatch and L takes a lap");
  await p.keyboard.press(" "); await wait(50); await p.keyboard.press("r"); await wait(100);
  ok(await p.evaluate(() => /Start/.test(document.querySelector(".win[data-app=clock] [data-a=sws]").textContent) && !document.querySelectorAll(".win[data-app=clock] .clk-laps li").length), "Space pauses it and R resets it");
  await p.evaluate(() => NX.closeAll());
  // Paint's tool keys: R for rectangle, E for eraser, ] makes it bigger
  await p.evaluate(() => { NX.closeAll(); NX.open("paint"); }); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=paint] .content, .win[data-app=paint] [data-t=brush]").closest(".win").querySelector("[data-t=brush]").parentElement.closest("[tabindex]").focus());
  const s0 = await p.evaluate(() => +document.querySelector(".win[data-app=paint] .p-bar input[type=range]").value);
  await p.keyboard.press("r"); await wait(50); const onR = await p.evaluate(() => document.querySelector(".win[data-app=paint] [data-t=rect]").classList.contains("on"));
  await p.keyboard.press("e"); await p.keyboard.press("]"); await wait(50);
  ok(onR && await p.evaluate((s0) => document.querySelector(".win[data-app=paint] [data-t=eraser]").classList.contains("on") && +document.querySelector(".win[data-app=paint] .p-bar input[type=range]").value > s0, s0), "Paint: R picks the rectangle, E the eraser, and ] makes it bigger");
  await p.evaluate(() => NX.closeAll());
  await p.evaluate(() => { NX.closeAll(); window.__open0 = window.open; window.open = (u) => { window.__opened = u; return null; }; }); await p.keyboard.down("Meta"); await p.keyboard.press("c"); await p.keyboard.up("Meta"); await wait(500);
  ok(await p.evaluate(() => { const ok = !!NX.wins.get("nebuluxai") || /nebuluxai.com/.test(window.__opened || ""); window.open = window.__open0; return ok; }), "Nebulux + C opens Nebulux AI");
  await p.evaluate(() => NX.closeAll());
  // the Mac layout: a menu bar on top with the app you are using, menus that work, and the dock
  await p.evaluate(() => { NX.closeAll(); NX.setPref("layout", "mac"); NX.open("notepad"); }); await wait(700);
  ok(await p.evaluate(() => { const b = document.querySelector("#nx-menubar"); return !!b && /Notepad/.test(b.querySelector(".mb-app").textContent) && document.getElementById("desktop").classList.contains("macl"); }), "the Mac layout shows a menu bar with the app you are using");
  await p.evaluate(() => document.querySelector("#nx-menubar [data-m=Window]").click()); await wait(150);
  ok(await p.evaluate(() => { const m = document.querySelector("#nx-mbm"); return !!m && /Minimize/.test(m.textContent) && /Notepad/.test(m.textContent); }), "its Window menu lists Minimize and your windows");
  await p.evaluate(() => [...document.querySelectorAll("#nx-mbm button")].find((b) => (b.querySelector("span") || b).textContent === "Minimize").click()); await wait(300);
  ok(await p.evaluate(() => NX.wins.get("notepad").min && !document.querySelector("#nx-mbm")), "and Minimize minimizes the window");
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); }); await wait(400); await p.evaluate(() => NX.focus("clock")); await p.keyboard.down("Control"); await p.keyboard.press("q"); await p.keyboard.up("Control"); await wait(300);
  ok(await p.evaluate(() => !NX.wins.get("clock")), "in the Mac layout, Ctrl + Q quits the app in front");
  await p.evaluate(() => document.querySelector("#nx-menubar [data-m=Edit]").click()); await wait(150);
  ok(await p.evaluate(() => /Ctrl\+C/.test(document.querySelector("#nx-mbm").textContent)), "and menus show each item's shortcut");
  await p.keyboard.press("Escape");
  ok(await p.evaluate(() => document.querySelector("#windows").getBoundingClientRect().top >= 27), "windows start below the menu bar");
  await p.evaluate(() => NX.macBin()); await wait(100);
  ok(await p.evaluate(() => !!document.querySelector("#tb-macbin") && getComputedStyle(document.querySelector("#icons .dbin") || document.body).display !== "block"), "the dock ends with the Recycle Bin");
  await p.evaluate(() => NX.aboutPC()); await wait(200);
  ok(await p.evaluate(() => { const o = document.querySelector("#nx-about"); const ok = !!o && new RegExp("Version " + NX.version.replace(/\./g, "\\.")).test(o.textContent); if (o) o.remove(); return ok; }), "About This PC shows the version");
  await p.keyboard.down("Control"); await p.keyboard.press("ArrowUp"); await p.keyboard.up("Control"); await wait(300);
  ok(await p.evaluate(() => { const t = document.querySelector("#taskview"); const ok = !!t && !t.hidden; NX.shell.closeFlyouts(); if (t) t.hidden = true; return ok; }), "Ctrl + Up shows all windows, like Mission Control");
  await p.evaluate(() => { NX.closeAll(); document.querySelector("#tb-start").click(); }); await wait(300);
  ok(await p.evaluate(() => { const g = document.querySelector("#nx-grid"); const ok = !!g && document.querySelector("#start").hidden; if (g) g.remove(); return ok; }), "in the Mac layout, the first dock icon opens every app, like Launchpad");
  await p.evaluate(() => { NX.setPref("layout", "win"); NX.closeAll(); }); await wait(200);
  ok(await p.evaluate(() => { NX.macBin(); return !document.querySelector("#tb-macbin"); }), "and the Windows layout takes it off the taskbar");
  ok(await p.evaluate(() => !document.querySelector("#nx-menubar") && !document.getElementById("desktop").classList.contains("macl")), "the Windows layout takes the menu bar away again");
  // Run (Nebulux + R): an app by its short name, a folder, and something that isn't there
  await p.evaluate(() => NX.closeAll()); await p.keyboard.down("Meta"); await p.keyboard.press("r"); await p.keyboard.up("Meta"); await wait(200);
  ok(await p.evaluate(() => !!document.querySelector("#nx-run") && document.activeElement === document.querySelector("#nx-run input")), "Nebulux + R opens Run, ready to type");
  await p.keyboard.type("calc"); await p.keyboard.press("Enter"); await wait(500);
  ok(await p.evaluate(() => !!NX.wins.get("calculator") && !document.querySelector("#nx-run")), "Run opens calc as Calculator");
  await p.evaluate(() => { NX.closeAll(); NX.runBox(); }); await wait(100); await p.evaluate(() => { document.querySelector("#nx-run input").value = "~/Documents"; }); await p.keyboard.press("Enter"); await wait(600);
  ok(await p.evaluate(() => !!NX.wins.get("files") && /Documents/.test(document.querySelector(".win[data-app=files] .fx-crumbs").textContent)), "Run opens ~/Documents in File Explorer");
  await p.evaluate(() => { NX.closeAll(); NX.runBox(); }); await wait(100); await p.evaluate(() => { document.querySelector("#nx-run input").value = "nothingcalledthis"; }); await p.keyboard.press("Enter"); await wait(300);
  ok(await p.evaluate(() => /can't find nothingcalledthis/.test(document.querySelector("#nx-run .nx-run-msg").textContent)), "and says so when it can't find what you typed");
  await p.keyboard.press("Escape"); await wait(100);
  ok(await p.evaluate(() => !document.querySelector("#nx-run")), "Esc closes Run");
  // Columns view (like the Mac's Finder): each folder on the way is a column, and a click in one goes there
  await p.evaluate(async () => { NX.closeAll(); const d = await NX.folder("Documents"), a = await NX.fs.create(d, "ColA", true), b2 = await NX.fs.create(a.path, "ColB", true); await NX.fs.write(b2.path + "/x.txt", "x"); NX.setData("fx-view", "cols"); NX.open("files", { path: b2.path }); }); await wait(900);
  ok(await p.evaluate(() => { const L = document.querySelector(".win[data-app=files] .fx-list.cols"); return !!L && L.querySelectorAll(".fx-col").length >= 3 && !!L.querySelector(".fx-ci.on") && /x\.txt/.test(L.querySelector(".fx-colh").textContent); }), "Columns view shows each folder on the way, and this folder's files last");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-ci")].find((x) => (x.textContent || "").trim() === "ColA").click()); await wait(600);
  ok(await p.evaluate(() => /ColB/.test(document.querySelector(".win[data-app=files] .fx-colh").textContent)), "and a click on a folder in a column goes there");
  await p.evaluate(() => { NX.setData("fx-view", "grid"); NX.closeAll(); });
  // Settings: the arrow keys move through the page list
  await p.evaluate(() => { NX.closeAll(); NX.open("settings"); }); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] .s-side nav [data-p]").focus()); await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowDown"); await wait(100);
  ok(await p.evaluate(() => document.activeElement.dataset.p === [...document.querySelectorAll(".win[data-app=settings] .s-side nav [data-p]")][2].dataset.p), "the arrow keys move through Settings' pages");
  await p.keyboard.down("Control"); await p.keyboard.press("f"); await p.keyboard.up("Control"); await wait(100);
  ok(await p.evaluate(() => document.activeElement === document.querySelector(".win[data-app=settings] .s-search input")), "Ctrl + F in Settings jumps to Find a setting");
  await p.evaluate(() => NX.closeAll());
  // Narrator (the test browser is muted; NX.narrator.last is what it said)
  await p.evaluate(() => { NX.closeAll(); NX.setPref("narrator", true); }); await wait(200);
  ok(await p.evaluate(() => /Narrator is on/.test(NX.narrator.last)), "turning Narrator on says so");
  await p.evaluate(() => NX.open("calculator")); await wait(500);
  ok(await p.evaluate(() => NX.narrator.said.includes("Calculator window")), "Narrator names a window that opens");
  ok(await p.evaluate(() => { const b = document.querySelector(".win[data-app=calculator] [data-k='7']"); b.focus(); return NX.narrator.last === "7, button"; }), "Narrator reads the button the keyboard is on");
  ok(await p.evaluate(async () => { NX.open("settings", { page: "access" }); await new Promise((r) => setTimeout(r, 500)); const c = document.querySelector(".win[data-app=settings] input[data-pref=bigfocus]"); c.focus(); return /switch, off$/.test(NX.narrator.last); }), "and a switch with its state");
  ok(await p.evaluate(() => { NX.toast("Hello there."); return NX.narrator.last === "Hello there."; }), "and messages");
  await p.evaluate(() => NX.open("clock")); await p.waitForFunction(() => { const w = document.querySelector(".win[data-app=clock]"); return w && w.contains(document.activeElement); }, { timeout: 5000 }).catch(() => {}); await wait(300);
  await p.keyboard.down("CapsLock"); await p.keyboard.press("w"); await p.keyboard.up("CapsLock"); await wait(100);
  ok(await p.evaluate(() => /^Clock window./.test(NX.narrator.last)), "Narrator: Caps Lock + W reads the window");
  await p.keyboard.down("CapsLock"); await p.keyboard.press("t"); await p.keyboard.up("CapsLock"); for (let i = 0; i < 20 && !(await p.evaluate(() => /20[0-9][0-9]$/.test(NX.narrator.last))); i++) await wait(100);
  ok(await p.evaluate(() => /20[0-9][0-9]$/.test(NX.narrator.last)), "and Caps Lock + T reads the time and date");
  await p.keyboard.down("Control"); await p.keyboard.down("Meta"); await p.keyboard.press("Enter"); await p.keyboard.up("Meta"); await p.keyboard.up("Control"); for (let i = 0; i < 20 && (await p.evaluate(() => !!NX.prefs().narrator)); i++) await wait(100);
  ok(await p.evaluate(() => !NX.prefs().narrator && NX.narrator.last === "Narrator is off."), "Ctrl + Nebulux + Enter turns Narrator off", await p.evaluate(() => [NX.prefs().narrator, NX.narrator.last]));
  await p.keyboard.down("Control"); await p.keyboard.down("Meta"); await p.keyboard.press("Enter"); await p.keyboard.up("Meta"); await p.keyboard.up("Control"); await wait(200);
  ok(await p.evaluate(() => !NX.prefs().narrator), "and pressing it again doesn't turn Narrator back on (it kept turning on by itself)");
  ok(await p.evaluate(() => { document.querySelector(".win[data-app=settings] [data-pg], .win[data-app=settings] button").focus(); return NX.narrator.last === "Narrator is off."; }), "and then it's quiet", await p.evaluate(() => [NX.narrator.last, NX.prefs().narrator, NX.narrator.said.slice(-4)]));
  await p.evaluate(() => NX.closeAll());
  // PDF files open in PDF Viewer; Open with lists the apps for a file
  ok(await p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), NL = String.fromCharCode(10);
    const pdf = ["%PDF-1.4", "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj", "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj", "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj", "trailer<</Root 1 0 R>>", "%%EOF"].join(NL);
    const r = await NX.fs.upload("/Documents", "Guide.pdf", new Blob([pdf], { type: "application/pdf" }));
    NX.closeAll(); NX.openFile({ name: "Guide.pdf", path: r.path, kind: "pdf" }); await w(800);
    const win = document.querySelector(".win[data-app=pdf]"), fr = win && win.querySelector("iframe.pdfv-frame");
    const ok1 = !!fr && fr.src.startsWith("blob:") && /Guide.pdf/.test(win.querySelector(".wt-name").textContent);
    const ow = NX.openWith({ name: "Guide.pdf", path: r.path, kind: "pdf" }).map((x) => x[0]).join(",");
    const ow2 = NX.openWith({ name: "x.log", path: "/Documents/x.log", kind: "text" }).map((x) => x[0]).join(",");
    await NX.fs.remove([r.path], true); NX.closeAll();
    return ok1 && ow === "PDF Viewer,Notepad" && ow2 === "Notepad" ? true : JSON.stringify([ok1, ow, ow2]);
  }).then((r) => r === true || (console.log(r), false)), "a PDF opens in PDF Viewer, and Open with lists the apps for a file");
  // Edit in Paint: a picture opens on Paint's canvas
  ok(await p.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 120; c.height = 80; const g = c.getContext("2d"); g.fillStyle = "#ff0000"; g.fillRect(0, 0, 120, 80);
    const r = await NX.fs.upload("/Pictures", "Red.png", await new Promise((ok) => c.toBlob(ok, "image/png")));
    NX.closeAll(); const ow = NX.openWith({ name: "Red.png", path: r.path, kind: "image" }).map((x) => x[0]).join(",");
    NX.open("paint", { path: r.path }); await new Promise((ok) => setTimeout(ok, 900));
    const w = NX.wins.get("paint"), cv = w.el.querySelector("canvas"), px = w.paintTest.pixel(Math.floor(cv.width / 2), Math.floor(cv.height / 2));
    const title = w.el.querySelector(".wt-name").textContent;
    await NX.fs.remove([r.path], true); NX.closeAll();
    return ow === "Photos,Paint" && px[0] > 240 && px[1] < 20 && /Red.png/.test(title) ? true : JSON.stringify([ow, px, title]);
  }).then((r) => r === true || (console.log(r), false)), "Open with offers Paint for a picture, and Paint opens it");
  // captions: a .srt next to a video shows as subtitles
  ok(await p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), NL = String.fromCharCode(10);
    const c = document.createElement("canvas"); c.width = 64; c.height = 48; const st = c.captureStream(10), rec = new MediaRecorder(st, { mimeType: "video/webm" }), parts = [];
    rec.ondataavailable = (e) => parts.push(e.data); rec.start(); const g = c.getContext("2d"); for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? "#f00" : "#00f"; g.fillRect(0, 0, 64, 48); await w(60); } rec.stop(); await w(200);
    const v = await NX.fs.upload("/Videos", "Clip.webm", new Blob(parts, { type: "video/webm" }));
    await NX.fs.write("/Videos/Clip.srt", ["1", "00:00:00,000 --> 00:00:05,000", "Hello there", ""].join(NL));
    NX.closeAll(); NX.open("media", { path: v.path, list: [{ name: "Clip.webm", path: v.path, kind: "video" }] }); await w(1200);
    const win = NX.wins.get("media"), tr = win && win.captions && win.captions.track();
    const ok1 = !!tr && tr.mode === "showing" && !!win.el.querySelector(".mp-cc.on");
    win.el.querySelector(".mp-cc").click(); const ok2 = tr && tr.mode === "hidden"; win.el.querySelector(".mp-cc").click();
    NX.closeAll(); await NX.fs.remove(["/Videos/Clip.srt", v.path], true);
    return ok1 && ok2 ? true : JSON.stringify([!!win, !!tr, tr && tr.mode, ok2]);
  }).then((r) => r === true || (console.log(r), false)), "a .srt file next to a video shows as captions, and CC turns them off");
  // double-click a ZIP file: Extract all?
  ok(await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); const f = await NX.fs.create("/Documents", "Packed", true); await NX.fs.write(f.path + "/p.txt", "packed"); const z = await NX.fs.zip([f.path]); await NX.fs.remove([f.path], true); NX.closeAll(); NX.open("files", { place: "Documents" }); await w(700); const it = [...document.querySelectorAll(".fx-item")].find((x) => x.dataset.k === z.path); if (!it) return "no item"; it.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); await w(300); const form = document.querySelector(".nx-ask-card"); if (!form || !/Extract all/.test(form.textContent)) return "no ask"; form.requestSubmit(); await w(800); const t = await NX.fs.read("/Documents/Packed/p.txt").catch(() => null); await NX.fs.remove(["/Documents/Packed", z.path], true); NX.closeAll(); return t === "packed" || "text " + t; }).then((r) => r === true || (console.log(r), false)), "double-clicking a ZIP file asks, then extracts it");
  // a PIN: set it in Settings > Accounts (with the password), then sign in with it; the password still works
  await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "accounts" }); }); await wait(500);
  await p.type(".win[data-app=settings] #s-pinpw", "nebula1"); await p.type(".win[data-app=settings] #s-pin", "2468");
  await p.click(".win[data-app=settings] #s-pinset"); await wait(1500);
  ok(await p.evaluate(() => NX.hasPin(NX.me.id) && !JSON.stringify(NX.users()).includes("2468")), "Settings sets up a PIN (and only its hash is kept)");
  await p.evaluate(() => { NX.closeAll(); NX.shell.signOut(); }); await wait(1200); await p.keyboard.press("Enter"); await wait(400);
  ok(await p.evaluate(() => (document.querySelector("#lock input") || {}).placeholder === "PIN"), "the sign-in screen asks for the PIN");
  await p.type("#lock input", "1111"); await p.keyboard.press("Enter"); await wait(1500);
  ok(await p.evaluate(() => !document.querySelector("#lock").hidden && /PIN is incorrect/.test(document.querySelector("#lock .lk-err").textContent)), "a wrong PIN doesn't sign in");
  await p.type("#lock input", "2468"); await p.keyboard.press("Enter"); await wait(1800);
  ok(await p.evaluate(() => document.querySelector("#lock").hidden && NX.me && NX.me.name === "Ada"), "the right PIN signs in");
  await p.evaluate(() => NX.shell.signOut()); await wait(1200); await p.keyboard.press("Enter"); await wait(400);
  await p.evaluate(() => document.querySelector('#lock [data-a="usepw"]').click()); await wait(200);
  await p.type("#lock input", "nebula1"); await p.keyboard.press("Enter"); await wait(1800);
  ok(await p.evaluate(() => document.querySelector("#lock").hidden && NX.me && NX.me.name === "Ada"), "and Sign in with your password instead still works");
  await p.evaluate(() => NX.removePin(NX.me.id, "nebula1")); await wait(1200);
  ok(await p.evaluate(() => !NX.hasPin(NX.me.id)), "the PIN can be removed");
  // the sign-in screen's Accessibility button: sign in with only the on-screen keyboard
  await p.evaluate(() => NX.shell.signOut()); await wait(1200);
  await p.evaluate(() => document.querySelector("#lk-access").click()); await wait(150);
  ok(await p.evaluate(() => !document.querySelector("#lk-amenu").hidden && /Narrator/.test(document.querySelector("#lk-amenu").textContent)), "the sign-in screen has Accessibility: Narrator and the on-screen keyboard");
  await p.evaluate(() => document.querySelector('#lk-amenu [data-la="osk"]').click()); await wait(200);
  for (const k of [..."nebula1", "enter"]) { await p.click('.nx-osk [data-k="' + k + '"]'); await wait(40); }
  await wait(1200);
  ok(await p.evaluate(() => !document.querySelector("#desktop").hidden && NX.me && NX.me.name === "Ada"), "typing the password on the on-screen keyboard signs in");
  await p.evaluate(() => NX.osk && NX.osk(false));
  // 4.8.4: the sign-in screen's Narrator goes off after signing in (it used to stay on at every start)
  await p.evaluate(() => NX.shell.signOut()); await wait(1200);
  await p.evaluate(() => document.querySelector("#lk-access").click()); await wait(150);
  await p.evaluate(() => document.querySelector('#lk-amenu [data-la="narrator"]').click()); await wait(150);
  ok(await p.evaluate(() => NX.get("lock-narrator", false) === true), "the sign-in screen's Narrator turns on from its Accessibility menu");
  await p.evaluate(() => { const i = document.querySelector("#lock input[type=password]"); i.focus(); }); await p.keyboard.type("nebula1"); await p.keyboard.press("Enter"); await wait(1500);
  ok(await p.evaluate(() => NX.me && NX.get("lock-narrator", false) === false && !NX.prefs().narrator), "and after signing in it's off again, so the next start is quiet");
  // 4.8.3: Word and Excel files (a small stored ZIP built here, like the ones Word and Excel make)
  const office = await p.evaluate(async () => {
    const zip = (files) => { const enc = new TextEncoder(), parts = [], cen = []; let off = 0; for (const [n, t] of files) { const name = enc.encode(n), data = enc.encode(t); const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true); parts.push(new Uint8Array(h.buffer), name, data); cen.push(new Uint8Array(c.buffer), name); off += 30 + name.length + data.length; } const cs = cen.reduce((x, y) => x + y.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true); const all = [...parts, ...cen, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((x, y) => x + y.length, 0)); let k = 0; for (const x of all) { out.set(x, k); k += x.length; } return out; };
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const doc = await NX.docxToHTML(zip([["word/document.xml", `<w:document ${W}><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Report</w:t></w:r></w:p><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>bold</w:t></w:r><w:r><w:t xml:space="preserve"> text &lt;b&gt;</w:t></w:r></w:p><w:p><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>one</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>A1</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`]]));
    const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const rows = await NX.xlsxRows(zip([["xl/sharedStrings.xml", `<sst ${S}><si><t>Name</t></si><si><r><t>Ad</t></r><r><t>a</t></r></si></sst>`], ["xl/worksheets/sheet1.xml", `<worksheet ${S}><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1"><v>7</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" t="inlineStr"><is><t>hi</t></is></c></row></sheetData></worksheet>`]]));
    const P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
    const sp = (ph, ...ps) => `<p:sp><p:nvSpPr><p:nvPr>${ph ? `<p:ph type="${ph}"/>` : ""}</p:nvPr></p:nvSpPr><p:txBody>${ps.map((t) => `<a:p><a:r><a:t>${t}</a:t></a:r></a:p>`).join("")}</p:txBody></p:sp>`;
    const show = await NX.pptxSlides(zip([["ppt/slides/slide10.xml", `<p:sld ${P}><p:cSld><p:spTree>${sp("title", "Last")}</p:spTree></p:cSld></p:sld>`], ["ppt/slides/slide2.xml", `<p:sld ${P}><p:cSld><p:spTree>${sp("title", "Plan")}${sp("", "Step one", "Step two")}</p:spTree></p:cSld></p:sld>`], ["ppt/slides/slide1.xml", `<p:sld ${P}><p:cSld><p:spTree>${sp("ctrTitle", "Hello")}</p:spTree></p:cSld></p:sld>`]]));
    let bad = ""; try { await NX.docxToHTML(zip([["x.txt", "no"]])); } catch (e) { bad = e.message; }
    return { doc, rows: JSON.stringify(rows), bad, show: JSON.stringify(show) };
  });
  ok(office.doc === "<h1>Report</h1><p><b>bold</b> text &lt;b&gt;</p><ul><li>one</li></ul><table><tr><td>A1</td></tr></table>", "a Word document becomes headings, bold, lists and tables, and its text can't add tags (" + office.doc + ")");
  ok(office.rows === '[["Name","","7"],["Ada","hi"]]', "an Excel workbook's first sheet becomes rows of cells (" + office.rows + ")");
  ok(/isn't a Word document/.test(office.bad), "a file that isn't a Word document says so");
  ok(office.show === '[{"layout":"title","title":"Hello","body":""},{"layout":"content","title":"Plan","body":"Step one\\nStep two"},{"layout":"blank","title":"Last","body":""}]', "a PowerPoint show becomes slides in order, with titles and text (" + office.show + ")");
  ok(errs.length === 0, "no page errors " + errs.join(" | "));
  await c.close(); b.disconnect();
  console.log(failed ? failed + " failed" : "all passed"); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
