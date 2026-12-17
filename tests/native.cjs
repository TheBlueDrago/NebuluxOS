// Nebulux OS real-computer mode, end to end: the system helper (run with NX_FAKE=1 for made-up Wi-Fi and Bluetooth
// devices) serves the OS, and a browser with the OS extension loaded (like the USB's built-in browser) drives it.
// Checks: the helper's key is required, Wi-Fi connect (wrong and right password), Bluetooth add and pair, volume,
// real Google inside an OS window (search, address bar), pop-ups opening inside the OS instead of a new tab, web apps
// in their own windows, and Shut down reaching the computer.
//   NX_FAKE=1 node system/helper/nebulux-helper.js .     then start Edge or Chrome with
//   --remote-debugging-port=9334 --load-extension=<repo>/system/browser-ext, then: node tests/native.cjs [W H]
const puppeteer = require(process.env.PUPPETEER || "C:/nebulux-orbit/node_modules/puppeteer-core"), path = require("path"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const W = +process.argv[2] || 1366, H = +process.argv[3] || 768, OS = "http://127.0.0.1:7777/";
let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:" + (process.env.PORT || 9334), protocolTimeout: 120000 });
  for (const pg of await b.pages()) if (pg.url().startsWith(OS)) await pg.close();
  const p = await b.newPage(), errs = [];
  p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/status of 40[034]/.test(m.text()) && !/report-only Content Security Policy/.test(m.text())) errs.push("console: " + m.text()); }); // (websites' own report-only notes aren't Nebulux OS errors)
  await p.setViewport({ width: W, height: H });
  await p.goto(OS + "?fast", { waitUntil: "load" }); await wait(800);
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: "load" }); await wait(800);
  const shot = (n) => p.screenshot({ path: path.join(__dirname, "shots", "native-" + n + "-" + W + ".png") });
  const txt = () => p.evaluate(() => document.body.innerText);
  const fake = () => p.evaluate(async () => (await fetch("/api/fake", { headers: { "x-nx": window.NX_NATIVE.token } })).json());
  const until = async (fn, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { if (await fn()) return true; await wait(200); } return false; };

  await p.evaluate(async () => fetch("/api/fake/reset", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token } }));
  await p.evaluate(async () => fetch("/api/fake/update-reset", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token } }));
  await p.evaluate(async () => { await fetch("/api/fake/webapps-on", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" }, body: JSON.stringify({ on: false }) }); NX.webAppOK = false; }); // a run that stopped early may have left it on
  ok(await p.evaluate(() => NX.native === true && NX.webFrames === true), "the helper puts the OS in real-computer mode");
  ok(await p.evaluate(() => document.documentElement.getAttribute("data-nxext") === "1"), "the OS browser extension is running");
  ok(await p.evaluate(async () => (await fetch("/api/info")).status === 403), "system calls without this boot's key are refused");
  ok(await p.evaluate(async () => (await fetch("/system/helper/nebulux-helper.js")).status === 404), "the helper doesn't serve its own files");

  // sign up
  ok(await until(() => p.evaluate(() => !document.querySelector("#oobe").hidden)), "the first start goes to first-time setup");
  // 3.2: with Wi-Fi off, the network step of setup offers to turn it on, and then lists the networks
  await p.evaluate(async () => { NX.realOnline = NX.online; NX.online = () => false; await fetch("/api/wifi/radio", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" }, body: JSON.stringify({ on: false }) }); });
  await require("./setup.cjs")(p, "Ada", "nebula1", ok, { network: async () => {
    ok(await until(() => p.evaluate(() => /Turn on Wi-Fi/.test((document.querySelector("#oobe .ob-fix") || {}).textContent || ""))), "with Wi-Fi off, setup offers Turn on Wi-Fi");
    await p.evaluate(() => document.querySelector("#oobe .ob-fix").click());
    ok(await until(() => p.evaluate(() => document.querySelectorAll("#oobe .ob-net").length === 4)), "and then lists the networks nearby");
    await p.evaluate(() => { NX.online = NX.realOnline; });
  } });
  ok(await p.evaluate(() => !document.querySelector("#desktop").hidden), "signed in");
  ok(await until(() => p.evaluate(() => { const b = document.querySelector("#tb-tray .tb-batt"); return !!b && /76%/.test(b.title); })), "the taskbar shows the real battery level");

  // Wi-Fi
  await p.evaluate(() => NX.open("settings", { page: "network" })); await wait(400);
  ok(await until(() => p.evaluate(() => document.querySelectorAll("#s-wlist .s-net").length === 4)), "Settings lists the Wi-Fi networks nearby");
  ok(/Connected to Home Wi-Fi/.test(await txt()), "and says which one this computer is on");
  const connectTo = (name) => p.evaluate((name) => { const r = [...document.querySelectorAll("#s-wlist .s-net")].find((x) => x.querySelector("b").textContent === name); r.querySelector("[data-wc]").click(); }, name);
  await connectTo("Neighbor 5G"); await wait(200);
  ok(await p.evaluate(() => !!document.querySelector(".s-pwf input")), "a secured network asks for its password");
  await p.type(".s-pwf input", "short"); await p.click(".s-pwf [type=submit]"); await wait(200);
  ok(/at least 8 characters/.test(await txt()), "a too-short password is caught before trying");
  await p.evaluate(() => { document.querySelector(".s-pwf input").value = ""; }); await p.type(".s-pwf input", "wrongpass1"); await p.click(".s-pwf [type=submit]");
  ok(await until(() => p.evaluate(() => /password is wrong/.test(document.querySelector(".s-pwf .s-msg").textContent))), "a wrong password says so");
  await p.type(".s-pwf input", "rightpass1"); await p.click(".s-pwf [type=submit]");
  ok(await until(async () => (await fake()).conn === "Neighbor 5G"), "the right password connects to the network");
  ok(await until(() => p.evaluate(() => /Connected to Neighbor 5G/.test(document.body.innerText))), "and Settings shows the new connection");
  await shot("wifi");

  // Bluetooth
  await p.evaluate(() => NX.open("settings", { page: "devices" })); await wait(500);
  await p.evaluate(() => document.querySelector("#s-bscan").click());
  ok(await until(() => p.evaluate(() => /Nearby/.test(document.querySelector("#s-blist").innerText) && /Nebulux Earbuds/.test(document.querySelector("#s-blist").innerText))), "Add device finds Bluetooth devices nearby");
  await p.evaluate(() => document.querySelector("[data-bpair]").click());
  ok(await until(async () => (await fake()).bt.find((d) => d.name === "Nebulux Earbuds").paired), "Pair pairs the device");
  ok(await until(() => p.evaluate(() => [...document.querySelectorAll("#s-blist .s-net")].some((r) => /Nebulux Earbuds/.test(r.innerText) && /Connected/.test(r.innerText) && r.querySelector("[data-brm]")))), "and it shows under your devices as connected");
  await shot("bt");

  // volume reaches the speakers
  await p.evaluate(() => NX.open("settings", { page: "system" })); await wait(400);
  await p.evaluate(() => { const s = document.querySelector("[data-pref=volume]"); s.value = 25; s.dispatchEvent(new Event("input")); });
  ok(await until(async () => (await fake()).vol === 25), "the volume slider changes the computer's volume");
  // Wi-Fi switch reaches the hardware
  await p.evaluate(() => NX.open("settings", { page: "network" })); await wait(400);
  await p.evaluate(() => { const t = document.querySelector("[data-pref=wifi]"); t.click(); });
  ok(await until(async () => (await fake()).wifiOn === false), "the Wi-Fi switch turns the computer's Wi-Fi off");
  await p.evaluate(() => { const t = document.querySelector("[data-pref=wifi]"); t.click(); });
  ok(await until(async () => (await fake()).wifiOn === true), "and back on");
  await p.evaluate(() => NX.open("settings", { page: "about" })); await wait(600);
  ok(/Linux 6\.1\.0-nebulux/.test(await txt()) && /Installed memory/.test(await txt()), "About shows the real kernel and memory");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  // Google inside an OS window
  await p.click("#tb-apps [data-app=google]");
  ok(await until(() => p.evaluate(() => !!document.querySelector(".win[data-app=google] iframe.webview"))), "Google opens as a browser window inside the OS");
  const gframe = async () => p.frames().find((f) => /google\.com/.test(f.url()));
  ok(await until(async () => !!(await gframe()), 15000), "real Google loads inside it");
  await wait(1500);
  const gt = await (await gframe()).evaluate(() => document.title).catch((e) => "error " + e.message);
  ok(/Google/.test(gt), "the page inside is Google itself (" + gt + ")");
  ok(await until(() => p.evaluate(() => /google\.com/.test(document.querySelector(".win[data-app=google] .wv-addr input").value))), "the address bar shows where it is");
  await shot("google");
  // (wait for the page to finish loading first: the address bar fills in again when it does)
  await wait(2000); await p.click(".win[data-app=google] .wv-addr input"); await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control"); await p.keyboard.type("nebulux os"); await p.keyboard.press("Enter");
  // (Google may show an automated test browser its "unusual traffic" page instead of results; that still counts)
  const SEARCHED = /google\.com\/(search\?q=nebulux|sorry\/.*nebulux)/;
  ok(await until(async () => p.frames().some((f) => SEARCHED.test(f.url())), 15000), "typing in the address bar searches Google in the window");
  if (!p.frames().some((f) => SEARCHED.test(f.url()))) console.log("  frames:", p.frames().map((f) => f.url().slice(0, 160)).join(" | "), "\n  bar:", await p.evaluate(() => document.querySelector(".win[data-app=google] .wv-addr input").value));
  await wait(2500); await shot("google-search");

  // a pop-up from a website opens inside the OS, not over it
  const before = (await b.pages()).length;
  // (Google's unusual-traffic page can reload itself mid-step: try again on the fresh frame)
  for (let k = 0; k < 4; k++) { const gf = p.frames().find((f) => SEARCHED.test(f.url())) || p.frames().find((f) => /google.com/.test(f.url())); try { await gf.evaluate(() => { window.open("https://example.com/", "_blank"); }); break; } catch (e) { await wait(1500); } }
  ok(await until(async () => p.frames().some((f) => /example\.com/.test(f.url())), 15000), "a pop-up from a website opens in the OS window instead of a new tab");
  ok(await until(async () => (await b.pages()).length === before, 5000), "and no extra tab is left over");
  ok(await until(() => p.evaluate(() => /example\.com/.test(document.querySelector(".win[data-app=google] .wv-addr input").value))), "the address bar follows it");
  await p.click(".win[data-app=google] [data-w=back]");
  ok(await until(async () => !p.frames().some((f) => /example\.com/.test(f.url())) && p.frames().some((f) => SEARCHED.test(f.url())), 10000), "Back goes back to the search results");

  // dragging a window over a website still works
  const r0 = await p.evaluate(() => { const r = document.querySelector(".win[data-app=google]").getBoundingClientRect(); return { x: r.x, y: r.y }; });
  await p.mouse.move(r0.x + 300, r0.y + 18); await p.mouse.down(); await p.mouse.move(r0.x + 250, r0.y + 220, { steps: 8 }); await p.mouse.up(); await wait(200);
  const r1 = await p.evaluate(() => { const r = document.querySelector(".win[data-app=google]").getBoundingClientRect(); return { x: r.x, y: r.y }; });
  if (W >= 700) ok(Math.abs(r1.y - r0.y - 202) < 4, "a website window drags smoothly, even over the page"); // (phones open windows full screen)
  await p.evaluate(() => NX.close("google")); await wait(300);

  // web apps in their own window
  await p.evaluate(() => NX.install ? NX.install("nebuluxai") : null); await wait(2500);
  await p.evaluate(() => NX.open("nebuluxai")); await wait(500);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=nebuluxai] iframe.webview")), "Nebulux AI opens in its own window");
  ok(await until(async () => p.frames().some((f) => /nebuluxai\.com/.test(f.url())), 15000), "with the real site inside");
  await shot("webapp");
  await p.evaluate(() => NX.close("nebuluxai")); await wait(300);

  // ---------- 1.2: a TV on HDMI, sound on the TV, wireless display ----------
  const api = (m, u, body) => p.evaluate(async (m, u, body) => (await fetch("/api" + u, { method: m, headers: { "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })).json(), m, u, body);
  await api("POST", "/fake/reset-files");
  await api("POST", "/fake/tv", { on: true });
  ok(await until(async () => (await api("POST", "/display/get", {})).mode === "mirror", 9000), "plugging in a TV shows the same picture on it by itself");
  ok(await until(() => p.evaluate(() => /TV or monitor is connected/.test(document.querySelector("#toasts").innerText)), 4000), "and says so");
  await p.evaluate(() => NX.open("settings", { page: "system" })); await wait(500);
  ok(await until(() => p.evaluate(() => /TV or monitor \(HDMI-1\)/.test(document.querySelector("#s-dlist").innerText) && document.querySelector("[data-dm=mirror]").classList.contains("on"))), "Settings shows the TV, set to Duplicate");
  await p.evaluate(() => document.querySelector("[data-dm=external]").click());
  ok(await until(async () => (await api("POST", "/display/get", {})).mode === "external"), "Second screen only shows Nebulux OS on the TV only");
  ok(await until(() => p.evaluate(() => document.querySelector("[data-dm=external]") && document.querySelector("[data-dm=external]").classList.contains("on"))), "and Settings shows it");
  await p.evaluate(() => document.querySelector("[data-dm=mirror]").click()); await until(async () => (await api("POST", "/display/get", {})).mode === "mirror");
  // the left-handed mouse: Settings > Bluetooth & devices > Primary mouse button reaches the mouse
  await p.evaluate(() => NX.open("settings", { page: "devices" })); await until(() => p.evaluate(() => !!document.querySelector("[data-mbtn]")));
  await p.evaluate(() => { const s = document.querySelector("[data-mbtn]"); s.value = "right"; s.dispatchEvent(new Event("change")); });
  ok(await until(async () => (await api("GET", "/fake/mouse")).left === true), "Primary mouse button: Right makes the mouse left-handed");
  await p.evaluate(() => NX.setPref("mouseLeft", false)); ok(await until(async () => (await api("GET", "/fake/mouse")).left === false), "and Left puts it back");
  await p.evaluate(() => NX.open("settings", { page: "system" })); await wait(400);
  // Nebulux + P: the Project panel does the same
  await p.evaluate(() => NX.project()); await until(() => p.evaluate(() => !!document.querySelector("#nx-proj [data-m=internal]")));
  ok(await p.evaluate(() => document.querySelector("#nx-proj [data-m=mirror]").classList.contains("on")), "Nebulux + P shows the screens, set to Duplicate");
  await p.evaluate(() => document.querySelector("#nx-proj [data-m=external]").click());
  ok(await until(async () => (await api("POST", "/display/get", {})).mode === "external") && !(await p.evaluate(() => !!document.querySelector("#nx-proj"))), "and Second screen only in it switches the screens");
  await api("POST", "/display/set", { mode: "mirror" }); await wait(300);
  ok(await until(() => p.evaluate(() => /TV \(HDMI\)/.test(document.querySelector("#s-alist").innerText))), "the TV's speakers are offered for sound");
  await p.evaluate(() => [...document.querySelectorAll("#s-alist .s-net")].find((r) => /TV/.test(r.innerText)).querySelector("[data-ao]").click());
  ok(await until(async () => (await api("GET", "/audio")).outputs.find((o) => /TV/.test(o.label)).active), "Use this plays the sound on the TV");
  await shot("tv");
  await p.evaluate(() => document.querySelector("[data-cast=start]").click());
  ok(await until(async () => (await api("GET", "/cast")).running), "Wireless display: Connect starts casting");
  ok(await until(() => p.evaluate(() => !!document.querySelector("[data-cast=stop]"))), "and offers Stop");
  await p.evaluate(() => document.querySelector("[data-cast=stop]").click());
  ok(await until(async () => !(await api("GET", "/cast")).running), "Stop ends it");
  await api("POST", "/fake/tv", { on: false });
  ok(await until(() => p.evaluate(() => /TV or monitor was unplugged/.test(document.querySelector("#toasts").innerText)), 9000), "unplugging the TV is noticed");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  // ---------- 1.2: the real files, a USB drive, screenshots ----------
  await p.evaluate(() => NX.open("files")); await wait(800);
  const fxNames = () => p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-item .fx-n")].map((x) => x.textContent));
  ok(await until(() => p.evaluate(() => /MY USB/.test(document.querySelector(".win[data-app=files] .fx-side").innerText))), "File Explorer lists the plugged-in USB drive");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-place")].find((b) => /MY USB/.test(b.innerText)).click()); await wait(600);
  ok((await fxNames()).includes("From my USB.txt"), "opening it shows the files on it");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((b) => /From my USB/.test(b.innerText)).click()); await wait(150);
  await p.click(".win[data-app=files] [data-t=copy]"); await wait(150);
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-place")].find((b) => b.innerText.trim() === "Documents").click()); await wait(500);
  await p.click(".win[data-app=files] [data-t=paste]"); await wait(600);
  ok(await until(async () => (await fxNames()).includes("From my USB.txt") && (await fxNames()).includes("Welcome.txt")), "a file copies from the USB drive into Documents");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-place")].find((b) => /MY USB/.test(b.innerText)).click()); await wait(500);
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((b) => /From my USB/.test(b.innerText)).click()); await wait(150);
  await p.click(".win[data-app=files] [data-t=delete]"); await wait(300);
  ok(await p.evaluate(() => /USB drives have no Recycle Bin/.test((document.querySelector(".nx-ask") || {}).innerText || "")), "deleting on a USB drive warns it can't be brought back");
  await p.click(".nx-ask [type=submit]"); await wait(600);
  ok(await until(async () => !(await fxNames()).includes("From my USB.txt")), "and then deletes it");
  await p.evaluate(() => document.querySelector(".win[data-app=files] [data-eject]").click());
  ok(await until(() => p.evaluate(() => /safe to take out MY USB/.test(document.querySelector("#toasts").innerText))), "Eject says it's safe to take the drive out");
  ok(await until(() => p.evaluate(() => !/MY USB/.test(document.querySelector(".win[data-app=files] .fx-side").innerText))), "and the drive leaves the list");
  await shot("files");
  // the file rules: a key is needed, and nothing outside your folders or drives
  ok(await p.evaluate(async () => (await fetch("/api/files/raw?path=" + encodeURIComponent("C:/Windows/win.ini"))).status === 403), "file addresses without the key are refused");
  ok(await p.evaluate(async () => (await fetch(NX.rawURL("C:/Windows/win.ini"))).status === 404), "files outside your folders and USB drives can't be opened");
  ok(await p.evaluate(async () => { try { await NX.fs.list("C:/Windows"); return false; } catch (e) { return /only opens your own folders/.test(e.message); } }), "and folders outside them can't be listed");
  ok(await p.evaluate(async () => { const pl = await NX.fs.places(); try { await NX.fs.rename(pl.folders[1].path, "Stuff"); return false; } catch (e) { return /can't be changed/.test(e.message); } }), "your main folders can't be renamed or deleted");
  // screenshots: Windows + Shift + S
  await p.evaluate(() => NX.close("files")); await wait(300);
  await p.keyboard.down("Meta"); await p.keyboard.down("Shift"); await p.keyboard.press("KeyS"); await p.keyboard.up("Shift"); await p.keyboard.up("Meta");
  ok(await until(async () => p.evaluate(async () => { const pl = await NX.fs.places(); return (await NX.fs.list(pl.folders[3].path + (pl.sep) + "Screenshots")).entries.some((e) => /^Screenshot .*\.png$/.test(e.name)); })), "Windows + Shift + S saves a screenshot in Pictures > Screenshots");
  ok(await p.evaluate(() => document.querySelector("#start").hidden), "and doesn't open Start");
  ok(await until(() => p.evaluate(() => { const i = document.querySelector("#nx-snip img"); return !!i && i.naturalWidth > 0; })), "Nebulux + Shift + S lets you pick part of the screen");
  await p.evaluate(() => NX.snipTest.select(10, 10, 200, 120));
  ok(await until(async () => p.evaluate(async () => { const pl = await NX.fs.places(); return (await NX.fs.list(pl.folders[3].path + (pl.sep) + "Screenshots")).entries.some((e) => /\(part\)\.png$/.test(e.name)); })), "and saves just that part");
  ok(await until(() => p.evaluate(() => { const i = document.querySelector("#nx-shot img"); return !!i && i.naturalWidth > 0 && !document.querySelector("#nx-snip"); })), "with a picture of it floating in the corner");
  await p.evaluate(() => { const s = document.querySelector("#nx-shot"); if (s) s.remove(); });
  await p.evaluate(() => NX.open("photos")); await wait(800);
  ok(await until(() => p.evaluate(() => { const i = document.querySelector(".win[data-app=photos] .ph-tile img"); return !!i && i.naturalWidth > 0; })), "Photos shows the screenshot from the real files");
  await p.evaluate(() => NX.close("photos")); await wait(200);

  // ---------- 1.3: solid look by default here, Task Manager with the real processor ----------
  ok(await p.evaluate(() => document.documentElement.classList.contains("nofx")), "on the real OS, transparency is off by default (faster without graphics acceleration)");
  await p.evaluate(() => NX.open("taskmgr")); await wait(300);
  await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] [data-tab=perf]").click());
  ok(await until(() => p.evaluate(() => /Processor\s*\d+%/.test(document.querySelector(".win[data-app=taskmgr]").innerText)), 6000), "Task Manager shows how busy the processor is");
  await p.evaluate(() => NX.close("taskmgr")); await wait(200);

  // ---------- 2.0: shortcuts caught by the window manager reach the OS ----------
  await p.evaluate(() => NX.open("notepad")); await wait(400);
  await api("POST", "/fake/key", { key: "start" });
  ok(await until(() => p.evaluate(() => !document.querySelector("#start").hidden), 4000), "the Windows key from the window manager opens Start");
  await api("POST", "/fake/key", { key: "desk" });
  ok(await until(() => p.evaluate(() => document.querySelector("#start").hidden && [...NX.wins.values()].every((w) => w.min)), 4000), "and Windows + D shows the desktop");
  await p.evaluate(() => NX.close("notepad")); await wait(200);
  ok(await p.evaluate(() => NX.browserOK === false && NX.webFrames === true), "with no real browser (the test helper), websites open in OS windows instead");

  // ---------- 3.1: real apps from the Store (Flathub), on the taskbar ----------
  await p.evaluate(() => NX.open("store")); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=store] .st-card[data-app=spotify]").click()); await wait(300);
  ok(await p.evaluate(() => /As a real app on this computer/.test(document.querySelector(".win[data-app=store]").innerText)), "the Store says Spotify installs as a real app");
  await p.evaluate(() => document.querySelector(".win[data-app=store] [data-get=spotify]").click());
  ok(await until(() => p.evaluate(() => NX.isNative("spotify") && NX.prefs().installed.includes("spotify")), 12000), "Get installs the real Spotify app");
  await p.evaluate(() => NX.close("store")); await wait(300);
  await p.evaluate(() => NX.open("spotify")); await wait(800);
  ok(await p.evaluate(() => !document.querySelector(".win[data-app=spotify]")), "it opens as its own app, not in a Nebulux OS window");
  ok(await until(() => p.evaluate(() => !!document.querySelector("#tb-apps [data-app=spotify].run")), 8000), "and shows on the taskbar while it's open");

  // ---------- 3.2: the clipboard from real apps and the browser joins clipboard history ----------
  await p.evaluate(async () => fetch("/api/fake/clip", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" }, body: JSON.stringify({ text: "copied in a real app" }) }));
  ok(await until(() => p.evaluate(() => NX.clip.list().some((x) => x.t === "copied in a real app")), 6000), "text copied in real apps and the browser joins clipboard history");

  // ---------- 3.2: Settings > System > Storage ----------
  await p.evaluate(() => NX.open("settings", { page: "system" }));
  ok(await until(() => p.evaluate(() => /19.5 GB free/.test((document.querySelector("#s-store") || {}).innerText || "") && document.querySelectorAll("#s-store .s-str").length >= 5)), "Storage shows how full the USB is and what uses it");
  ok(await until(() => p.evaluate(() => !!document.querySelector("#s-stclean"))), "it offers to clean up temporary files");
  await p.evaluate(() => document.querySelector("#s-stclean").click());
  ok(await until(() => p.evaluate(() => [...document.querySelectorAll(".toast")].some((t) => /Cleaned up 320 MB/.test(t.textContent)) && !document.querySelector("#s-stclean"))), "Clean up frees them and says how much");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  // ---------- 3.2: the connected network's Properties, and the battery time left ----------
  await p.evaluate(() => NX.open("settings", { page: "network" }));
  await until(() => p.evaluate(() => !!document.querySelector("#s-wlist [data-wprop]")));
  await p.evaluate(() => document.querySelector("#s-wlist [data-wprop]").click());
  ok(await until(() => p.evaluate(() => { const t = (document.querySelector("#s-wlist .s-wprops") || {}).innerText || ""; return /5 GHz/.test(t) && t.includes("192.168.1.42") && t.includes("866 Mbit"); })), "Properties shows the band, speed and IP address of the Wi-Fi network");
  await p.evaluate(() => NX.close("settings")); await wait(300);
  ok(await until(() => p.evaluate(() => NX.battLeft() === "About 3 h 25 min left"), 35000), "the real battery says how long it lasts");

  await p.evaluate(() => NX.open("settings", { page: "devices" }));
  ok(await until(() => p.evaluate(() => /Wireless Mouse[\s\S]*battery 64%/.test((document.querySelector("#s-blist") || {}).innerText || ""))), "Bluetooth devices show their battery");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  await p.evaluate(() => NX.open("settings", { page: "devices" })); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=tpTap]").click()); await wait(1200);
  ok((await fake()).touchpad && (await fake()).touchpad.tap === false, "Touchpad settings turn tap to click off on the computer");
  await p.evaluate(() => { document.querySelector(".win[data-app=settings] [data-pref=tpTap]").click(); NX.close("settings"); }); await wait(1200);

  // ---------- 3.2: the power button, and signing in again after sleep ----------
  await p.evaluate(() => NX.open("settings", { page: "system" })); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pkey=off]").click());
  ok(await until(async () => (await fake()).powerkey === "poweroff"), "Settings > System > Power sets what the power button does");
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pkey=sleep]").click()); await until(async () => (await fake()).powerkey === "suspend");
  await p.evaluate(() => NX.close("settings")); await wait(300);
  await p.evaluate(async () => fetch("/api/fake/resume", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token } }));
  ok(await until(() => p.evaluate(() => !document.querySelector("#lock").hidden)), "after sleep, the lock screen comes up");
  await p.mouse.click(W / 2, H / 2); await wait(500); await p.type("#lk-panel input[name=p]", "nebula1"); await p.keyboard.press("Enter");
  ok(await until(() => p.evaluate(() => document.querySelector("#lock").hidden && !!NX.me)), "and signing in again goes back to the desktop");

  // ---------- 3.2: Snipping Tool crops a screenshot ----------
  await p.evaluate(() => { NX.closeAll(); NX.open("snip"); }); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=snip] [data-s]").click());
  await until(() => p.evaluate(() => { const i = document.querySelector(".win[data-app=snip] .sn-view img"); return !!i && i.naturalWidth === 320; }), 8000);
  await p.evaluate(() => document.querySelector(".win[data-app=snip] [data-o=crop]").click()); await wait(200);
  await p.evaluate(() => { const w = NX.wins.get("snip"), b = document.querySelector(".win[data-app=snip] .sn-view img").getBoundingClientRect(); w.snipSelect(b.width * 0.25, b.height * 0.25, b.width / 2, b.height / 2); document.querySelector(".win[data-app=snip] [data-c=save]").click(); });
  ok(await until(() => p.evaluate(() => { const w = NX.wins.get("snip"), i = document.querySelector(".win[data-app=snip] .sn-view img"); return !!w.snipLast && w.snipLast.name.endsWith("(cropped).png") && i.naturalWidth === 160 && i.naturalHeight === 100; }), 8000), "Snipping Tool crops a screenshot and saves just that part");
  await p.evaluate(() => NX.closeAll()); await wait(300);

  // ---------- 3.2: Mobile hotspot ----------
  await p.evaluate(() => NX.open("settings", { page: "network" }));
  await until(() => p.evaluate(() => !!document.querySelector("#s-hotf")));
  await p.evaluate(() => { const f = document.querySelector("#s-hotf"); f.n.value = "Ada Phone Share"; f.p.value = "share12345"; f.querySelector("[type=submit]").click(); });
  ok(await until(async () => (await fake()).hotspot && (await fake()).hotspot.name === "Ada Phone Share"), "Mobile hotspot turns on with its name and password");
  ok(await until(() => p.evaluate(() => /Sharing as Ada Phone Share/.test(document.querySelector("#s-hot").innerText) && /share12345/.test(document.querySelector("#s-hot").innerText))), "and shows what to pick on the phone");
  ok(await p.evaluate(() => !!document.querySelector("#s-hot .s-qr svg") && document.querySelectorAll("#s-hot .s-qr svg rect, #s-hot .s-qr svg path").length > 0), "with a QR code the phone can scan to join");
  await p.evaluate(() => document.querySelector("#s-hot").scrollIntoView()); await shot("hotspot-qr");
  await p.evaluate(() => document.querySelector("#s-hotoff").click());
  ok(await until(async () => !(await fake()).hotspot), "and turns off");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  await p.evaluate(() => NX.open("settings", { page: "time" })); await wait(400);
  await p.evaluate(() => { const s = document.querySelector(".win[data-app=settings] #s-kb"); s.value = "de"; s.dispatchEvent(new Event("change")); });
  ok(await until(async () => (await fake()).kb === "de"), "Settings > Time & language changes the keyboard layout on the computer");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  // ---------- 3.2: the time zone ----------
  ok(await until(async () => (await fake()).tz === "America/Chicago", 8000), "the time zone is looked up by itself after signing in");
  await p.evaluate(() => NX.open("settings", { page: "time" })); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=tzAuto]").click()); await wait(400);
  await p.evaluate(() => { const s = document.querySelector(".win[data-app=settings] #s-tz"); s.disabled = false; s.value = "Europe/Paris"; s.dispatchEvent(new Event("change")); });
  ok(await until(async () => (await fake()).tz === "Europe/Paris"), "with automatic off, a time zone can be picked");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  await p.evaluate(() => NX.hwKey("mic-mute"));
  ok(await until(async () => (await fake()).micMuted === true) && await p.evaluate(() => /Microphone off/.test(document.querySelector("#osd").textContent)), "the microphone key mutes the microphone, and says so");
  await p.evaluate(() => NX.hwKey("mic-mute")); await until(async () => (await fake()).micMuted === false);

  // ---------- 3.2: display scale ----------
  await p.evaluate(() => NX.open("settings", { page: "system" })); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-scale=\"1.25\"]").click()); await wait(300);
  await p.evaluate(() => document.querySelector(".win[data-app=settings] .nx-ask [type=submit], .win[data-app=settings] .nx-ask .primary").click());
  ok(await until(() => p.evaluate(async () => (await (await fetch("/api/scale", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).scale === "1.25")), "Settings > System > Display > Scale saves the new size");
  await p.evaluate(async () => { await fetch("/api/scale", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" }, body: JSON.stringify({ scale: "1" }) }); NX.close("settings"); }); await wait(300);

  // ---------- 3.2.1: apps from the web open as their own apps (no browser), streaming apps get protected video ----------
  const HDR = () => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" });
  await p.evaluate(async (h) => fetch("/api/fake/webapps-on", { method: "POST", headers: h, body: JSON.stringify({ on: true }) }), await p.evaluate(HDR));
  await p.evaluate(() => fetch("/api/webapp", { headers: { "x-nx": window.NX_NATIVE.token } }).then((r) => r.json()).then((r) => { NX.webAppOK = r.available; NX.drmReady = r.drm; }));
  await p.evaluate(() => { window.__launchSeen = ""; new MutationObserver(() => { const c = document.querySelector("#nx-launch .nl-card"); if (c) window.__launchSeen = c.innerText; }).observe(document.body, { childList: true, subtree: true }); NX.open("poki"); }); await wait(600);
  const opened = async () => (await p.evaluate(async () => (await (await fetch("/api/fake/webapps", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).opened));
  ok(await until(async () => (await opened()).some((a) => a.id === "poki" && a.url === "https://poki.com/" && !a.drm)) && await p.evaluate(() => !document.querySelector(".win[data-app=poki]")), "Poki opens as its own app, not in a browser or a Nebulux OS window");
  ok(await until(() => p.evaluate(() => !!document.querySelector("#tb-apps [data-app=poki].run"))), "and it has its own place on the taskbar");
  ok(await p.evaluate(() => /Opening Poki/.test(window.__launchSeen)) && await until(() => p.evaluate(() => !document.querySelector("#nx-launch .nl-card"))), "a launch card says Opening Poki, and goes away once its window is up");
  await p.evaluate(() => { const b = document.querySelector("#tb-apps [data-app=poki]"), r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 5 })); });
  ok(await p.evaluate(() => { const L = [...document.querySelectorAll("#ctx button")].map((b) => b.textContent); return L.some((t) => /Reload/.test(t)) && L.some((t) => /Open in Google/.test(t)); }), "a web app's taskbar menu has Reload and Open in Google");
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Reload/.test(b.textContent)).click());
  ok(await until(async () => (await p.evaluate(async () => (await (await fetch("/api/webapp/reloads", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).reloads)).includes("nebuluxapp-poki")), "Reload loads the app's page again");
  await p.evaluate(() => { const b = document.querySelector("#tb-apps [data-app=poki]"), r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 5 })); });
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Close window/.test(b.textContent)).click());
  ok(await until(() => p.evaluate(() => !document.querySelector("#tb-apps [data-app=poki]"))), "right-click Close window on the taskbar closes it");
  await p.evaluate(() => NX.open("netflix"));
  ok(await until(async () => (await opened()).some((a) => a.id === "netflix"), 4000) && await until(() => p.evaluate(() => NX.drmReady === true && NX.isNative("chrome")), 15000), "Netflix opens at once while its movie player is set up in the background");
  await p.evaluate(() => NX.open("google", { q: "nebulux os" }));
  ok(await until(async () => (await opened()).some((a) => a.id === "google" && a.url === "https://www.google.com/search?q=nebulux%20os" && a.bar)), "Google opens as a full browser window with an address bar, with the search");
  await p.evaluate(async (h) => fetch("/api/fake/webapps-on", { method: "POST", headers: h, body: JSON.stringify({ on: false }) }), await p.evaluate(HDR)); await p.evaluate(() => { NX.webAppOK = false; });

  // ---------- 3.2: Known networks, a hidden network, Show password ----------
  await p.evaluate(() => NX.open("settings", { page: "network" }));
  ok(await until(() => p.evaluate(() => document.querySelectorAll("#s-known [data-forget]").length === 2)), "Known networks lists the saved Wi-Fi networks");
  await p.evaluate(() => [...document.querySelectorAll("#s-known .s-net")].find((r) => /School Wi-Fi/.test(r.textContent)).querySelector("[data-forget]").click());
  ok(await until(() => p.evaluate(() => document.querySelectorAll("#s-known [data-forget]").length === 1 && !/School Wi-Fi/.test(document.querySelector("#s-known").textContent))), "Forget removes a saved network");
  await p.evaluate(() => document.querySelector("#s-hidgo").click()); await wait(150);
  await p.type("#s-hidf [name=ssid]", "Hidden Lb"); await p.type("#s-hidf [name=pw]", "secretpass"); await p.evaluate(() => document.querySelector("#s-hidf [type=submit]").click());
  ok(await until(() => p.evaluate(() => /No network called Hidden Lb answered/.test(document.querySelector("#s-hidmsg").textContent))), "a hidden network with the wrong name says so");
  await p.evaluate(() => { const i = document.querySelector("#s-hidf [name=ssid]"); i.value = "Hidden Lab"; document.querySelector("#s-hidf [type=submit]").click(); });
  ok(await until(() => p.evaluate(() => document.querySelector("#s-hidf").hidden)), "joining a hidden network connects");
  await until(() => p.evaluate(() => [...document.querySelectorAll("#s-wlist .s-net")].some((x) => /School Net/.test(x.textContent))));
  ok(await p.evaluate(() => /School or work network/.test([...document.querySelectorAll("#s-wlist .s-net")].find((x) => /School Net/.test(x.textContent)).textContent)), "school and work networks are marked as such");
  await p.evaluate(() => [...document.querySelectorAll("#s-wlist .s-net")].find((x) => /School Net/.test(x.textContent)).querySelector("[data-wc]").click()); await wait(200);
  ok(await p.evaluate(() => !!document.querySelector("#s-wlist .s-pwf .s-pwu")), "and ask for a username as well as a password");
  await p.type("#s-wlist .s-pwf .s-pwu", "student"); await p.type("#s-wlist .s-pwf input[type=password]", "wrongpass"); await p.evaluate(() => document.querySelector("#s-wlist .s-pwf [type=submit]").click());
  ok(await until(() => p.evaluate(() => /username or password is wrong/.test((document.querySelector("#s-wlist .s-pwf .s-msg") || {}).textContent || ""))), "a wrong school password says so");
  await p.type("#s-wlist .s-pwf input[type=password]", "schoolpass"); await p.evaluate(() => document.querySelector("#s-wlist .s-pwf [type=submit]").click());
  ok(await until(async () => (await fake()).conn === "School Net"), "the right username and password connect to the school network");
  await until(() => p.evaluate(() => [...document.querySelectorAll("#s-wlist .s-net")].some((x) => x.textContent.includes("School Net") && x.textContent.includes("Connected")))); await wait(400);
  await p.evaluate(() => { const r = [...document.querySelectorAll("#s-wlist .s-net")].find((x) => /Neighbor 5G/.test(x.textContent)); r.querySelector("[data-wc]").click(); }); await wait(200);
  await p.evaluate(() => document.querySelector("#s-wlist .s-pwf [data-show]").click());
  ok(await p.evaluate(() => document.querySelector("#s-wlist .s-pwf input").type === "text" && document.querySelector("#s-wlist .s-pwf [data-show]").textContent === "Hide"), "Show password shows the Wi-Fi password while typing it");
  await p.evaluate(() => { NX.close("settings"); }); await wait(300);
  await p.evaluate(async () => fetch("/api/fake/reset", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token } }));

  // ---------- 3.2: the network troubleshooter ----------
  await p.evaluate(() => NX.open("settings", { page: "network" })); await wait(500);
  await p.evaluate(() => document.querySelector("#s-diag").click());
  ok(await until(() => p.evaluate(() => document.querySelectorAll("#s-diagout .s-dc").length >= 5)), "the network troubleshooter runs its checks");
  const dtx = await p.evaluate(() => (document.querySelector("#s-diagout") || {}).innerText || "");
  ok(/Realtek RTL8852BE/.test(dtx) && /Driver: rtw89_8852be/.test(dtx) && /Everything works/.test(dtx), "it names the Wi-Fi chip and its driver, and says everything works" + (/Everything works/.test(dtx) ? "" : " [" + dtx.replace(/s+/g, " ").slice(0, 300) + "]"));
  await p.evaluate(() => document.querySelector("#s-drep").click());
  ok(await until(() => p.evaluate(async () => { const d = (await NX.fs.places()).folders.find((f) => f.name === "Documents"); return (await NX.fs.list(d.path)).entries.some((e) => /^Nebulux network report/.test(e.name)); })), "Save a report puts it in Documents");
  await p.evaluate(() => NX.close("settings")); await wait(400);
  await p.evaluate(() => NX.shell.troubleshoot());
  ok(await until(() => p.evaluate(() => document.querySelectorAll(".win[data-app=settings] #s-diagout .s-dc").length >= 5)), "Troubleshoot (from quick settings) opens the troubleshooter and runs it");
  await p.evaluate(() => NX.close("settings")); await wait(300);

  // ---------- 3.1: a USB that doesn't save changes offers a guest start ----------
  await p.evaluate(() => localStorage.clear()); await p.goto(OS + "?fast&nopersist", { waitUntil: "load" }); await wait(1200);
  ok(await until(() => p.evaluate(() => /doesn't save changes/.test((document.querySelector("#oobe h1") || {}).textContent || ""))), "a USB that doesn't save changes offers to skip setup");
  await p.click("#oobe .ob-guestgo");
  ok(await until(() => p.evaluate(() => !document.querySelector("#desktop").hidden && NX.me && NX.me.guest)), "Start without setting up goes straight to the desktop as Guest");
  await p.evaluate(() => NX.shell.signOut()); await wait(1200);
  ok(await p.evaluate(() => !!document.querySelector("#lk-panel .lk-guest") && !document.querySelector("#lk-panel input[type=password]")), "Guest signs in without a password");
  await p.evaluate(() => document.querySelector("#lk-panel .lk-guest").click()); await wait(900);
  ok(await p.evaluate(() => !document.querySelector("#desktop").hidden), "and one press signs Guest in");

  // ---------- 3.1: Nebulux OS updates itself, and says what's new ----------
  await p.evaluate(async () => fetch("/api/fake/update-reset", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token } }));
  await p.goto(OS + "?fast&upd&nopersist", { waitUntil: "load" }); await wait(1200);
  await p.evaluate(() => document.querySelector("#lk-panel .lk-guest").click());
  ok(await until(() => p.evaluate(() => !!document.querySelector(".upd-pop")), 9000), "after sign-in, an update reminder pops up");
  ok(/Nebulux OS 3.2 is ready/.test(await txt()) && await p.evaluate(() => ["Update now", "Remind me later", "Never"].every((t) => [...document.querySelectorAll(".upd-pop button")].some((b) => b.textContent === t)) && document.querySelectorAll(".upd-pop button").length === 3), "it offers Update now, Remind me later and Never");
  await p.evaluate(() => document.querySelector(".upd-pop [data-u=remind]").click()); await wait(200);
  await p.evaluate(() => { document.querySelector("#tb-start").click(); }); await wait(300); await p.evaluate(() => document.querySelector("#start .sm-pwb").click()); await wait(200);
  ok(await p.evaluate(() => !!document.querySelector("#start [data-pw=update]") && /Update and restart/.test(document.querySelector("#start [data-pw=update]").textContent)), "Start's power menu offers Update and restart when an update is ready");
  await p.evaluate(() => NX.shell.closeFlyouts());
  ok(await p.evaluate(() => !document.querySelector(".upd-pop") && NX.get("upd-remind", 0) - Date.now() > 29 * 60000), "Remind me asks again in 30 minutes");
  await p.evaluate(() => { NX.set("upd-remind", 0); NX.update.consider(); });
  ok(await until(() => p.evaluate(() => !!document.querySelector(".upd-pop")), 6000), "and asks again when the time comes");
  await p.evaluate(() => document.querySelector(".upd-pop [data-u=never]").click()); await wait(200);
  await p.evaluate(() => NX.update.consider()); await wait(4500);
  ok(await p.evaluate(() => NX.get("upd-skip") === "3.2" && !document.querySelector(".upd-pop")), "Never skips that update");
  await p.evaluate(() => { NX.set("upd-skip", null); NX.update.consider(); });
  ok(await until(() => p.evaluate(() => !!document.querySelector(".upd-pop")), 6000), "the reminder is back when it isn't skipped");
  await p.evaluate(() => document.querySelector(".upd-pop [data-u=remind]").click()); await wait(200);
  await p.evaluate(() => NX.open("settings", { page: "update" }));
  ok(await until(() => p.evaluate(() => /3.2 is ready. It installs by itself the next time the computer starts/.test((document.querySelector("#s-updnow") || {}).textContent || ""))), "Settings > Nebulux Update says it installs by itself at the next start");
  await p.evaluate(() => document.querySelector("#s-updgo").click());
  ok(await until(() => p.evaluate(() => /up to date/.test((document.querySelector("#s-updnow") || {}).textContent || "")), 8000), "Update now installs it");
  // an update nobody answered installs by itself when the computer starts, before anyone signs in
  await p.evaluate(async () => fetch("/api/fake/update-reset", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token } }));
  await p.evaluate(() => { NX.set("upd-skip", null); NX.set("upd-remind", 0); });
  await p.goto(OS + "?fast&updstart&nopersist", { waitUntil: "load" });
  ok(await until(() => p.evaluate(() => /Updating to Nebulux OS 3.2/.test(document.querySelector("#off") ? document.querySelector("#off").innerText : "")), 8000), "an update installs by itself when the computer starts");
  ok(await until(async () => (await p.evaluate(async () => (await (await fetch("/api/update", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).available)) === false, 10000), "and the computer is up to date afterwards");
  await p.goto(OS + "?fast&nopersist", { waitUntil: "load" }); await wait(1200);
  await p.evaluate(() => document.querySelector("#lk-panel .lk-guest").click()); await wait(800);
  await p.evaluate(() => NX.close("settings")); await wait(300);
  await p.evaluate(() => { NX.set("seen-whatsnew-" + NX.me.id, "3.0"); NX.update.whatsNew(); });
  ok(await p.evaluate(() => document.querySelectorAll(".wn-pop .wn-item").length === NX.whatsNew.length && (/^\d+\.0$/.test(NX.version) ? document.querySelector(".wn-pop .wn-ver").textContent === NX.version : document.querySelector(".wn-pop").innerText.includes("What's new in Nebulux OS " + NX.version)) && document.querySelector(".wn-pop").innerText.includes(NX.version)), "after an update, What's new lists everything added");
  await p.evaluate(() => document.querySelector(".wn-pop [data-w=ok]").click()); await wait(200);
  await p.evaluate(() => NX.update.whatsNew());
  ok(await p.evaluate(() => !document.querySelector(".wn-pop")), "and shows only once");

  // Back up to a USB drive (Settings > System)
  await p.evaluate(async () => fetch("/api/fake/reset-files", { method: "POST", headers: { "x-nx": window.NX_NATIVE.token } })); // the USB drive was ejected earlier: plug it back in
  await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "system" }); });
  ok(await until(() => p.evaluate(() => !!document.querySelector("#s-bkgo")), 8000), "Settings > System offers Back up to the USB drive");
  await p.evaluate(() => document.querySelector("#s-bkgo").click());
  ok(await until(() => p.evaluate(() => /^Done/.test(document.querySelector("#s-bkmsg").textContent)), 15000), "Back up now copies the files to the drive");
  ok(await p.evaluate(async () => { const b = NX.data("backup-last", {}); const l = await NX.fs.list(b.path); const names = l.entries.map((e) => e.name); return ["Documents", "Pictures"].every((n) => names.includes(n)); }), "and the backup has Documents and Pictures in it");
  await p.evaluate(() => NX.closeAll());

  // screen recording from Snipping Tool
  await p.evaluate(() => { NX.closeAll(); NX.open("snip"); });
  ok(await until(() => p.evaluate(() => !!document.querySelector(".win[data-app=snip] [data-rec]")), 6000), "Snipping Tool has Record screen");
  await p.evaluate(() => document.querySelector(".win[data-app=snip] [data-rec]").click());
  ok(await until(() => p.evaluate(() => !!document.querySelector("#nx-rec")), 8000), "recording shows the red pill with Stop");
  await p.evaluate(() => document.querySelector("#nx-rec [data-stop]").click());
  ok(await until(() => p.evaluate(async () => !document.querySelector("#nx-rec") && (await NX.fs.list(await NX.folder("Videos"))).entries.some((e) => /^Screen recording/.test(e.name))), 8000), "Stop saves the recording in Videos");
  await p.evaluate(() => NX.closeAll());

  // words inside text files, from the helper
  ok(await p.evaluate(async () => { await NX.fs.write((await NX.folder("Documents")) + "/Words.txt", "the purple giraffe dances"); const h = await NX.fs.searchText("giraffe"); return h.some((x) => /Words.txt$/.test(x.name) && /giraffe/.test(x.snippet)); }), "the helper finds words inside text files");

  // Compress to ZIP file, then Extract all
  ok(await p.evaluate(async () => { const D = await NX.folder("Documents"), f = await NX.fs.create(D, "Zipme", true); await NX.fs.write(f.path + "/a.txt", "zip me up ".repeat(50)); const sub = await NX.fs.create(f.path, "Inner", true); await NX.fs.write(sub.path + "/b.txt", "inner words"); const z = await NX.fs.zip([f.path]); if (!/Zipme.zip$/.test(z.path)) return "name " + z.path; await NX.fs.remove([f.path], true); const u = await NX.fs.unzip(z.path); const a = await NX.fs.read(u.path + "/a.txt"), b = await NX.fs.read(u.path + "/Inner/b.txt").catch(() => null); await NX.fs.remove([u.path, z.path], true); return u.files === 2 && a === "zip me up ".repeat(50) && b === "inner words" ? true : JSON.stringify([u, a.length, b]); }).then((r) => r === true || (console.log(r), false)), "Compress to ZIP file and Extract all bring the files back");
  // Task Manager > Processes: the programs on the computer; End task only for your own, never Nebulux OS's parts
  await p.evaluate(() => { NX.closeAll(); NX.open("taskmgr"); }); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] [data-tab=procs]").click()); await wait(1800);
  ok(await p.evaluate(() => { const t = document.querySelector(".win[data-app=taskmgr]").textContent; return /VLC/.test(t) && /Web engine/.test(t) && document.querySelectorAll(".win[data-app=taskmgr] [data-pend]").length === 1; }), "Task Manager lists the processes, with End task only for your own apps");
  await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] [data-pend]").click()); await wait(400);
  ok(await p.evaluate(() => !/VLC/.test(document.querySelector(".win[data-app=taskmgr] .tm-body").textContent)), "and End task ends it");
  // 4.8.5: search and sort the processes, the Startup tab, and the Network and Storage cards
  await p.evaluate(() => { const q = document.querySelector(".win[data-app=taskmgr] .tm-q"); q.value = "system"; q.dispatchEvent(new Event("input")); }); await wait(300);
  ok(await p.evaluate(() => { const r = [...document.querySelectorAll(".win[data-app=taskmgr] .tm-pr b")].map((b) => b.textContent); return r.length === 1 && r[0] === "System" && /1 found/.test(document.querySelector(".win[data-app=taskmgr] .tm-cnt").textContent); }), "Task Manager: searching the processes shows only the ones that match");
  await wait(1200);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] .tm-q").value === "system" && document.querySelectorAll(".win[data-app=taskmgr] .tm-pr").length === 1), "and the search stays while the list updates every second");
  await p.evaluate(() => { const q = document.querySelector(".win[data-app=taskmgr] .tm-q"); q.value = ""; q.dispatchEvent(new Event("input")); document.querySelector(".win[data-app=taskmgr] [data-sort=mem]").click(); }); await wait(200);
  ok(await p.evaluate(() => { const m = [...document.querySelectorAll(".win[data-app=taskmgr] .tm-pr")].map((r) => r.querySelector("b").textContent); return m.join() === "VLC,Web engine,System" && document.querySelector(".win[data-app=taskmgr] [data-sort=mem]").classList.contains("on"); }), "clicking Memory sorts by memory");
  ok(await p.evaluate(() => [...document.querySelectorAll(".win[data-app=taskmgr] .tm-part")].map((b) => b.querySelector("b").textContent + b.getAttribute("aria-expanded")).join() === "Appstrue,Nebulux OStrue,Systemfalse"), "Processes are in three groups, with the quiet system parts closed");
  await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] [data-part=s]").click()); await wait(200);
  ok(await p.evaluate(() => [...document.querySelectorAll(".win[data-app=taskmgr] .tm-pr")].some((r) => /Linux kernel/.test(r.textContent) && /70 parts/.test(r.textContent))), "opening System shows its parts counted together");
  await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] [data-part=s]").click()); await wait(100);
  await p.evaluate(() => { const q = document.querySelector(".win[data-app=taskmgr] .tm-q"); q.value = "kworker/69"; q.dispatchEvent(new Event("input")); }); await wait(200);
  ok(await p.evaluate(() => [...document.querySelectorAll(".win[data-app=taskmgr] .tm-pr b")].map((b) => b.textContent).join() === "kworker/69" && /System/.test(document.querySelector(".win[data-app=taskmgr] .tm-pr .tm-why").textContent)), "and searching finds one quiet system part by its name");
  await p.evaluate(() => { const q = document.querySelector(".win[data-app=taskmgr] .tm-q"); q.value = ""; q.dispatchEvent(new Event("input")); });
  await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] [data-sort=name]").click()); await wait(200);
  ok(await p.evaluate(() => { const m = [...document.querySelectorAll(".win[data-app=taskmgr] .tm-pr b")].map((b) => b.textContent); return m.join() === "VLC,System,Web engine"; }), "and Name sorts A to Z in each group");
  await p.evaluate(() => document.querySelector(".win[data-app=taskmgr] [data-tab=perf]").click());
  ok(await until(() => p.evaluate(() => { const t = document.querySelector(".win[data-app=taskmgr]").innerText; return /Network\s*Down [\d.]+ (B|KB|MB)\/s/.test(t) && /Storage\s*[\d.]+ GB free of [\d.]+ GB/.test(t); }), 5000), "Performance shows the network speed and how full the USB is");
  ok(await until(() => p.evaluate(() => /Battery\s*76%\s*About 3 h 25 min left/.test(document.querySelector(".win[data-app=taskmgr]").innerText))), "and the battery, with the time left");
  await p.evaluate(() => { NX.setPref("startup", []); document.querySelector(".win[data-app=taskmgr] [data-tab=startup]").click(); }); await wait(200);
  await p.evaluate(() => document.querySelector('.win[data-app=taskmgr] [data-su="files"]').click()); await wait(200);
  ok(await p.evaluate(() => (NX.prefs().startup || []).includes("files") && /Opens/.test(document.querySelector('.win[data-app=taskmgr] [data-su="files"]').parentElement.textContent)), "Startup: switching an app on makes it open when you sign in");
  await p.evaluate(() => { document.querySelector('.win[data-app=taskmgr] [data-su="files"]').click(); }); await wait(100);
  // 4.8.5: File Explorer's Home shows the drives and how much room is left on each
  await p.evaluate(() => { NX.closeAll(); NX.open("files"); });
  ok(await until(() => p.evaluate(() => { const t = [...document.querySelectorAll(".win[data-app=files] .fx-drv")].map((b) => b.innerText); return t.length === 2 && /This computer\s*[\d.]+ GB free of [\d.]+ GB/.test(t[0]) && /MY USB\s*[\d.]+ GB free of [\d.]+ GB/.test(t[1]); })), "File Explorer Home shows This computer and the USB drive with how much room is left");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-drv")].find((b) => /MY USB/.test(b.textContent)).click());
  ok(await until(() => p.evaluate(() => /MY USB/.test(document.querySelector(".win[data-app=files] .wt-name").textContent))), "and clicking the USB drive opens it");
  await p.evaluate(() => NX.closeAll());
  // 4.8.5: a download from the web browser finishing says so, and the message opens the file
  await wait(3500);
  await p.evaluate(() => NX.api("POST", "/fake/download", { name: "Report " + Date.now() + ".txt", text: "hello from the web" }));
  ok(await until(() => p.evaluate(() => (NX.notes || []).some((n) => /^Downloaded Report \d+\.txt\. Click here to open it\.$/.test(n.text)))), "a finished download says Downloaded and its name");
  await p.evaluate(() => { const t = [...document.querySelectorAll("#toasts .toast")].find((x) => /Downloaded Report/.test(x.textContent)); t && t.click(); });
  ok(await until(() => p.evaluate(() => { const w = document.querySelector(".win[data-app=notepad] textarea"); return !!w && /hello from the web/.test(w.value); })), "and clicking the message opens the file");
  ok(await p.evaluate(async () => { const n0 = NX.notes.length; await NX.fs.write((await NX.folder("Downloads")) + "/Mine.txt", "saved by me"); await new Promise((r) => setTimeout(r, 4000)); return !NX.notes.slice(0, NX.notes.length - n0).some((n) => /Downloaded Mine/.test(n.text)); }), "a file you save in Downloads yourself isn't announced");
  await p.evaluate(() => NX.closeAll());
  // 4.8.5: when the computer is almost full, a message says so once a day and opens Storage
  ok(await p.evaluate(async () => { NX.setData("space-warned", ""); return (await NX.spaceCheck()) === false; }), "no warning while there's room");
  await p.evaluate(() => NX.api("POST", "/fake/full", { on: true }));
  ok(await p.evaluate(async () => (await NX.spaceCheck()) === true && /^Your computer is almost full: 600 MB left\. Click here to free up space\.$/.test(NX.notes[0].text)), "when it's almost full, a message says how much is left");
  ok(await p.evaluate(async () => (await NX.spaceCheck()) === false), "and it says so only once a day");
  await p.evaluate(() => { const t = [...document.querySelectorAll("#toasts .toast")].find((x) => /almost full/.test(x.textContent)); t && t.click(); });
  ok(await until(() => p.evaluate(() => !!document.querySelector(".win[data-app=settings] #s-store"))), "clicking it opens Settings at Storage");
  await p.evaluate(() => NX.api("POST", "/fake/full", { on: false })); await p.evaluate(() => NX.closeAll());
  await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "system" }); });
  ok(await until(() => p.evaluate(() => !!document.querySelector('.win[data-app=settings] [data-stgo="f:Downloads"]'))), "Settings > Storage: the folders can be clicked");
  await p.evaluate(() => document.querySelector('.win[data-app=settings] [data-stgo="f:Downloads"]').click());
  ok(await until(() => p.evaluate(() => /^Downloads - File Explorer/.test((document.querySelector(".win[data-app=files] .wt-name") || {}).textContent || ""))), "and Downloads opens in File Explorer");
  await p.evaluate(() => document.querySelector('.win[data-app=settings] [data-stgo="bin"]').click());
  ok(await until(() => p.evaluate(() => /^Recycle Bin - File Explorer/.test((document.querySelector(".win[data-app=files] .wt-name") || {}).textContent || ""))), "and the Recycle Bin opens too");
  ok(await p.evaluate(() => { const t = document.querySelector(".win[data-app=settings] .s-sth").textContent; return /19\.5 GB free/.test(t); }), "Settings shows 19.5 GB free");
  await p.evaluate(() => { NX.close("files"); NX.open("files"); });
  ok(await until(() => p.evaluate(() => /This computer\s*19\.5 GB free of 28\.6 GB/.test(([...document.querySelectorAll(".win[data-app=files] .fx-drv")][0] || {}).innerText || ""))), "and File Explorer counts it the same way");
  await p.evaluate(() => NX.closeAll());
  // 4.8.5: right-click a USB drive on Home: Eject; plugged back in, it says Click to open and opens
  await p.evaluate(() => { NX.closeAll(); NX.open("files"); });
  await until(() => p.evaluate(() => !!document.querySelector(".win[data-app=files] .fx-drv[data-ddev]")));
  { const r = await p.evaluate(() => { const e = document.querySelector(".win[data-app=files] .fx-drv[data-ddev]").getBoundingClientRect(); return { x: e.x + 20, y: e.y + 20 }; }); await p.mouse.click(r.x, r.y, { button: "right" }); await wait(250); }
  ok(await p.evaluate(() => [...document.querySelectorAll("#ctx button")].some((b) => /^Eject MY USB/.test(b.textContent.trim()))), "File Explorer Home: right-clicking a USB drive offers Eject");
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /^Eject MY USB/.test(b.textContent.trim())).click());
  ok(await until(() => p.evaluate(() => (NX.notes || []).some((n) => /safe to take out MY USB/.test(n.text)) && document.querySelectorAll(".win[data-app=files] .fx-drv").length === 1)), "and ejecting it takes it off Home");
  await p.evaluate(() => NX.api("POST", "/fake/plug"));
  await p.evaluate(() => document.querySelector(".win[data-app=files] [data-n=reload]").click());
  ok(await until(() => p.evaluate(() => /MY USB\s*Click to open/.test(((document.querySelector(".win[data-app=files] .fx-drv[data-dmount]") || {}).innerText) || ""))), "plugged back in, it says Click to open");
  await p.evaluate(() => document.querySelector(".win[data-app=files] .fx-drv[data-dmount]").click());
  ok(await until(() => p.evaluate(() => /MY USB/.test(document.querySelector(".win[data-app=files] .wt-name").textContent))), "and clicking it opens the drive");
  await p.evaluate(() => NX.closeAll());
  // 4.8.5: Downloads shows a finished download by itself, and one still downloading says so
  await wait(3500);
  await p.evaluate(async () => { NX.closeAll(); NX.open("files", { path: await NX.folder("Downloads") }); }); await wait(800);
  const fsx = require("fs"), px = require("path"), D = px.join(require("os").tmpdir(), "nx-fake-home", "Downloads"), nm = "live-" + Date.now() + ".txt";
  fsx.writeFileSync(px.join(D, nm + ".crdownload"), "x");
  await p.evaluate(() => document.querySelector(".win[data-app=files] [data-n=reload]").click());
  ok(await until(() => p.evaluate((nm) => [...document.querySelectorAll(".win[data-app=files] .fx-item")].some((i) => i.textContent.includes(nm + ".crdownload") && /Downloading\.\.\./.test(i.textContent)), nm)), "File Explorer: a file still downloading says Downloading...");
  fsx.renameSync(px.join(D, nm + ".crdownload"), px.join(D, nm));
  ok(await until(() => p.evaluate((nm) => [...document.querySelectorAll(".win[data-app=files] .fx-item .fx-n")].some((i) => i.textContent === nm), nm)), "and when it finishes, Downloads shows it by itself");
  await p.evaluate(() => NX.closeAll());
  await wait(3500);
  await p.evaluate(() => NX.api("POST", "/fake/download", { name: "setup-" + Date.now() + ".zip" }));
  ok(await until(() => p.evaluate(() => (NX.notes || []).some((n) => /^Downloaded setup-\d+\.zip\./.test(n.text)))), "a downloaded ZIP file says so too");
  await p.evaluate(() => { const t = [...document.querySelectorAll("#toasts .toast")].find((x) => /Downloaded setup/.test(x.textContent)); t && t.click(); });
  ok(await until(() => p.evaluate(() => /^Downloads - File Explorer/.test((document.querySelector(".win[data-app=files] .wt-name") || {}).textContent || ""))), "and clicking it opens Downloads, where the newest is first");
  ok(await p.evaluate(() => /^setup-\d+\.zip$/.test((document.querySelector(".win[data-app=files] .fx-item .fx-n") || {}).textContent || "")), "with the download at the top");
  await p.evaluate(() => NX.closeAll());
  ok(await p.evaluate(async () => { try { await NX.api("POST", "/processes/end", { pid: 101 }); return false; } catch (e) { return /part of Nebulux OS/.test(e.message); } }), "the system helper won't end Nebulux OS's own parts");
  await p.evaluate(() => NX.closeAll());

  // the volume mixer: each app playing sound, with its own volume
  await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "system" }); }); await wait(1200);
  ok(await p.evaluate(() => /YouTube/.test(document.querySelector(".win[data-app=settings] .s-mixl").textContent) && document.querySelectorAll(".win[data-app=settings] [data-mxv]").length === 2), "the volume mixer lists the apps playing sound");
  await p.evaluate(() => { const r = document.querySelector('.win[data-app=settings] [data-mxv="7"]'); r.value = 30; r.dispatchEvent(new Event("input")); }); await wait(500);
  ok(await p.evaluate(async () => (await NX.api("GET", "/audio/apps")).apps.find((x) => x.id === 7).vol === 30), "and moving an app's slider sets its volume");
  await p.evaluate(() => NX.closeAll());

  // Screen and sleep: after the set time with nobody at the keyboard or mouse (over every window), the screen goes off
  ok(await p.evaluate(async () => { const n0 = (await NX.api("GET", "/fake/screen-off")).n; NX.setPref("screenOffMin", 1); NX.setPref("sleepMin", 0); await NX.api("POST", "/fake/idle", { ms: 30000 }); await NX.idleTick(); const n1 = (await NX.api("GET", "/fake/screen-off")).n; await NX.api("POST", "/fake/idle", { ms: 70000 }); await NX.idleTick(); const n2 = (await NX.api("GET", "/fake/screen-off")).n; await NX.api("POST", "/fake/idle", { ms: 0 }); NX.setPref("screenOffMin", 0); return n1 === n0 && n2 === n0 + 1; }), "the screen turns off after the time in Screen and sleep (not before)");

  // a screenshot also goes on the clipboard (Ctrl + V pastes it anywhere)
  ok(await p.evaluate(async () => { const r = await NX.screenshot(true); const c = await NX.api("GET", "/fake/clip-image"); return !!r && c.path === r.path; }), "a screenshot is copied to the clipboard too");

  // Night light warms the whole display (every window), and the OS screen's own tint steps aside
  await p.evaluate(() => { NX.setPref("nightStr", 100); NX.setPref("night", true); }); await wait(500);
  ok(await p.evaluate(async () => (await NX.api("GET", "/fake/night")).gamma === "1:0.780:0.450" && document.documentElement.classList.contains("night-hw")), "Night light warms the whole display on the USB");
  await p.evaluate(() => NX.setPref("night", false)); await wait(500);
  ok(await p.evaluate(async () => (await NX.api("GET", "/fake/night")).gamma === "1:1:1"), "and turning it off puts the colors back");

  ok(await p.evaluate(async () => { if (NX.hw.brightness) return true; NX.setPref("brightness", 60); await new Promise((r) => setTimeout(r, 600)); const b = (await NX.api("GET", "/fake/night")).bright; NX.setPref("brightness", 100); await new Promise((r) => setTimeout(r, 600)); return b === 0.6 && document.documentElement.classList.contains("dim-hw"); }), "with no backlight, brightness dims the whole display");

  // Snipping Tool: Copy text reads the words in a screenshot
  ok(await p.evaluate(async () => { const r = await NX.screenshot(true); return (await NX.api("POST", "/ocr", { path: r.path })).text === "Hello from the screenshot"; }), "Snipping Tool can read the text in a screenshot");

  // Mono audio reaches the sound system
  await p.evaluate(() => NX.setPref("monoAudio", true)); await wait(500);
  ok(await p.evaluate(async () => (await NX.api("GET", "/sound/mono")).on === true), "Mono audio turns on in the sound system");
  await p.evaluate(() => NX.setPref("monoAudio", false)); await wait(500);
  ok(await p.evaluate(async () => (await NX.api("GET", "/sound/mono")).on === false), "and off");
  // power reaches the computer
  await p.click("#tb-start"); await wait(300); await p.click("#start .sm-pwb"); await wait(150); await p.click("#start [data-pw=off]");
  ok(await until(async () => (await fake()).power === "poweroff", 5000), "Shut down turns the computer off");
  ok(errs.length === 0, "no page errors " + errs.join(" | "));
  await p.close(); b.disconnect();
  console.log(failed ? failed + " failed" : "all passed"); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
