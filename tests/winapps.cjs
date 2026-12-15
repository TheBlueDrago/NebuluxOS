// Windows programs and real apps, on the made-up real computer (a helper with NX_FAKE=1 on port 7777): opening an .exe
// asks first, offers to set Wine up, opens it; installed Windows programs show in Start; a window of no known app gets a
// place on the taskbar; the Store shows real apps first, with their size and updates. node tests/winapps.cjs [W H]
const puppeteer = require(process.env.PUPPETEER || "C:/nebulux-orbit/node_modules/puppeteer-core"), path = require("path"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const W = +process.argv[2] || 1366, H = +process.argv[3] || 768; let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 }), c = await b.createBrowserContext(), p = await c.newPage(), errs = [];
  p.on("pageerror", (e) => errs.push(e.message)); await p.setViewport({ width: W, height: H });
  await p.goto("http://127.0.0.1:7777/?fast", { waitUntil: "load" }); await wait(500);
  const api = (m, u, body) => p.evaluate((m, u, body) => NX.api(m, u, body), m, u, body), until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { if (await f()) return true; await wait(150); } return false; };
  const shot = (n) => p.screenshot({ path: path.join(__dirname, "shots", "win-" + n + "-" + W + ".png") }), ask = () => p.evaluate(() => (document.querySelector(".nx-ask") || { innerText: "" }).innerText), yes = () => p.click(".nx-ask [type=submit]"), no = () => p.click(".nx-ask [data-x]");
  await api("POST", "/fake/reset"); await api("POST", "/fake/update-reset"); await api("POST", "/fake/reset-files").catch(() => {}); await api("POST", "/fake/wine", { ready: false, programs: [], clear: true }); await api("POST", "/fake/others", { others: [] });
  await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(1500);
  const dl = (await api("GET", "/files/places")).folders.find((f) => f.name === "Downloads").path;
  const up = (n) => p.evaluate(async (d, n) => { await NX.apiUpload(d, n, new Blob(["MZ made up"])); }, dl, n);
  await up("Setup Game.exe"); await up("Tool.msi");
  await p.evaluate((d) => NX.open("files", { path: d }), dl); await until(() => p.evaluate(() => [...document.querySelectorAll(".fx-n")].some((x) => x.textContent === "Setup Game.exe")));
  ok(await p.evaluate(() => { const it = [...document.querySelectorAll(".fx-item")].find((x) => x.querySelector(".fx-n").textContent === "Setup Game.exe"); return /EXE/.test(it.innerHTML); }), "an .exe has its own icon in File Explorer");
  const dbl = async (n) => { const at = await p.evaluate((n) => { const r = [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((x) => x.querySelector(".fx-n").textContent === n).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, n); await p.mouse.click(at[0], at[1], { clickCount: 2 }); await wait(500); };
  await dbl("Setup Game.exe"); ok(/Open this Windows program\?/.test(await ask()) && /Only open programs you trust/.test(await ask()), "double-clicking an .exe asks first"); await shot("trust");
  await no(); await wait(300); ok((await api("POST", "/fake/wine", {})).opened.length === 0, "Don't open leaves it closed");
  await dbl("Setup Game.exe"); await yes(); ok(await until(async () => /Set up Windows programs\?/.test(await ask())), "the first time, it offers to set Windows programs up"); ok(/about 1 GB/.test(await ask()) && /not all of them/.test(await ask()), "and says how big that is and that not every program works"); await shot("setup");
  await yes(); ok(await until(() => p.evaluate(() => !!document.querySelector(".wp-pop"))), "a window shows it being set up"); await shot("progress");
  ok(await until(async () => (await api("POST", "/fake/wine", {})).opened.includes("Setup Game.exe"), 12000), "then the program opens by itself"); ok(await p.evaluate(() => !document.querySelector(".wp-pop")), "and the set-up window is gone");
  // its window gets a place on the taskbar
  await api("POST", "/fake/others", { others: [{ key: "xw-setup-game-exe", name: "Setup Game", cls: "setup game.exe", exe: true, active: true }] });
  ok(await until(() => p.evaluate(() => !!document.querySelector("#tb-apps [data-app=xw-setup-game-exe]"))), "the Windows program's window is on the taskbar"); await wait(600); await shot("taskbar");
  ok(await until(() => p.evaluate(() => !document.querySelector(".nl-card:not(.out)")), 4000), "the Opening card goes away when the window is there");
  await p.evaluate(() => NX.open("taskmgr")); await wait(700); ok(/Setup Game/.test(await p.evaluate(() => document.querySelector(".win[data-app=taskmgr]").innerText)), "Task Manager lists it"); await p.evaluate(() => NX.close("taskmgr"));
  ok(await p.evaluate(() => { NX.open("store"); return !document.querySelector(".win[data-app=store] [data-app^=xw-]"); }), "the Store doesn't list it"); await p.evaluate(() => NX.close("store"));
  // the installer added a program: it shows in Start, and opens from there
  await api("POST", "/fake/wine", { programs: [{ name: "Star Game", file: "Programs/Star Game.desktop", icon: "" }] }); await p.evaluate(() => NX.nativeClose("xw-setup-game-exe"));
  ok(await until(() => p.evaluate(() => !document.querySelector("#tb-apps [data-app=xw-setup-game-exe]"))), "closing it from the taskbar takes it off"); ok(await until(() => p.evaluate(() => !!NX.apps["wp-star-game"])), "a program it installed is an app now");
  await p.evaluate(() => NX.shell.start ? 0 : 0); await p.keyboard.down("Meta"); await wait(50); await p.keyboard.up("Meta"); await wait(400); await p.keyboard.type("star game", { delay: 20 }); await wait(500);
  ok(/Star Game/.test(await p.evaluate(() => document.querySelector("#start").innerText)), "Start finds it"); await shot("start"); await p.keyboard.press("Enter"); ok(await until(async () => (await api("POST", "/fake/wine", {})).opened.includes("Star Game")), "and opens it");
  await dbl("Setup Game.exe").catch(() => {}); await wait(500); ok(!(await ask()), "a program you said yes to doesn't ask again");
  // a folder that a real app opens ("Show in folder") comes up in File Explorer
  await p.evaluate(() => NX.close("files")); await wait(300); await api("POST", "/fake/open", { what: dl }); ok(await until(() => p.evaluate(() => /Downloads/.test((document.querySelector(".win[data-app=files]") || { textContent: "" }).textContent))), "a folder opened by a real app shows in File Explorer");
  // Settings
  await p.evaluate(() => { NX.close("files"); NX.open("settings", { page: "apps" }); }); await wait(700);
  ok(/Windows programs are ready/.test(await p.evaluate(() => document.querySelector(".win[data-app=settings]").innerText)), "Settings > Apps has Windows programs"); await p.evaluate(() => document.querySelector("[data-wman]").scrollIntoView({ block: "center" })); await shot("settings"); await p.evaluate(() => document.querySelector("[data-wman]").click()); ok(await until(async () => (await api("POST", "/fake/wine", {})).opened.includes("uninstaller")), "and opens Add or remove programs"); await p.evaluate(() => NX.close("settings"));
  // the Store: real apps first, a website says it's online, and shows the real apps for the same job
  await p.evaluate(() => NX.open("store")); await wait(900); await shot("store");
  await p.evaluate(() => document.querySelector(".st-nav[data-view=Productivity]").click()); await wait(400); await shot("store-work");
  const order = await p.evaluate(() => [...document.querySelectorAll(".st-grid .st-card")].map((x) => [x.dataset.app, /Online/.test(x.querySelector("small").textContent)])); ok(order.length > 25 && order.findIndex((x) => x[1]) > 5 && order.slice(order.findIndex((x) => x[1])).every((x) => x[1]), "real apps come before websites (" + order.slice(0, 6).map((x) => x[0]) + ")");
  await p.evaluate(() => NX.open("store", { app: "teams" })); await wait(400); ok(await p.evaluate(() => /the website, in its own window/.test(document.querySelector(".st-detail").innerText) && !!document.querySelector(".st-real [data-app=teamsapp]")), "a website's page says so and shows the real app"); await shot("store-teams");
  await p.evaluate(() => NX.open("store", { app: "onlyoffice" })); await wait(400); ok(/397 MB/.test(await p.evaluate(() => document.querySelector(".st-detail").innerText)), "a real app shows its true size");
  await p.evaluate(() => document.querySelector(".st-detail [data-get]").click()); ok(await until(() => p.evaluate(() => NX.prefs().installed.includes("onlyoffice")), 12000), "ONLYOFFICE installs");
  await p.evaluate(() => document.querySelector(".st-nav.lib").click()); await wait(800); ok(/App updates/.test(await p.evaluate(() => document.querySelector(".st-main").innerText)), "Library has App updates"); await p.evaluate(() => document.querySelector("[data-upd]").click()); ok(await until(() => p.evaluate(() => /Updating/.test(document.querySelector(".st-upd").innerText)), 4000), "Update all starts"); ok(await until(() => p.evaluate(() => /just now/.test(document.querySelector(".st-upd").innerText)), 8000), "and says when it's done"); await shot("library");
  // the system tools
  await p.evaluate(() => { NX.close("store"); NX.open("devmgr"); }); await wait(500); const tool = (id) => p.evaluate((id) => document.querySelector(".win[data-app=" + id + "]").innerText, id);
  ok(/1 device has no driver/.test(await tool("devmgr")) && /Nebula Graphics 600/.test(await tool("devmgr")), "Device Manager lists the devices and says which has no driver"); await p.evaluate(() => { NX.close("devmgr"); NX.open("sysinfo"); }); await wait(500);
  ok(/Nebula Book 14/.test(await tool("sysinfo")) && /Star SSD/.test(await tool("sysinfo")), "System Information shows the computer"); await p.type(".win[data-app=sysinfo] input", "secure"); ok(/Secure Boot/.test(await tool("sysinfo")) && !/Nebula Book/.test(await tool("sysinfo")), "and finds things in it"); await p.evaluate(() => { NX.close("sysinfo"); NX.open("cleanup"); }); await wait(600);
  ok(/Temporary files/.test(await tool("cleanup")), "Disk Cleanup adds up what can go"); await p.evaluate(() => { const c = document.querySelector("[data-p=trash]"); if (c.checked) c.click(); }); await p.evaluate(() => document.querySelector(".win[data-app=cleanup] [data-a=go]").click()); ok(await until(async () => (await api("GET", "/storage")).cache === 0), "and cleans up"); await p.evaluate(() => { NX.close("cleanup"); NX.open("charmap"); }); await wait(400);
  await p.type(".win[data-app=charmap] input", "euro"); await wait(150); await p.evaluate(() => document.querySelector(".win[data-app=charmap] .tls-ch button").click()); ok(await p.evaluate(() => document.querySelector(".tls-out").value) === "\u20ac", "Character Map finds the euro sign"); const wide = await p.evaluate(() => { const w = document.querySelector(".win[data-app=charmap] .win-body"); return w.scrollWidth <= w.clientWidth + 1; }); ok(wide, "and fits its window"); await p.evaluate(() => NX.close("charmap"));
  // taking a real app off the PC from Settings removes its files too
  await p.evaluate(() => NX.open("settings", { page: "apps" })); await wait(600); await p.evaluate(() => document.querySelector("[data-uninstall=onlyoffice]").click()); ok(await until(async () => !(await api("GET", "/native")).installed.includes("org.onlyoffice.desktopeditors")), "Uninstall in Settings removes the real app");
  ok(!errs.length, "no errors " + errs.slice(0, 4)); console.log(failed ? failed + " failed" : "all passed"); await c.close(); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack); process.exit(1); });
