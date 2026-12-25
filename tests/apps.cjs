// Nebulux OS 3.3 apps, end to end in a browser: Camera (photo saved in Pictures, video in Videos), Voice Recorder
// (saved in Music), Weather (a city search, when online), the keyboard shortcut guide and a new background every day.
// Uses a made-up camera and microphone, never the real ones. node tests/apps.cjs (Edge or Chrome on port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), path = require("path"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(__dirname, "shots"), W = +process.argv[2] || 1366, H = +process.argv[3] || 768; let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 }); const c = await b.createBrowserContext(), p = await c.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/status of (429|50\d)/.test(m.text()) && !/^https:\/\//.test((m.location() || {}).url || "") && !/blocked by CORS policy/.test(m.text())) errs.push("console: " + m.text()); }); // (a busy weather or dictionary service isn't a Nebulux OS error)
  // a made-up camera and microphone (a moving picture and a tone), so the test never uses the real ones
  await p.evaluateOnNewDocument(() => { navigator.mediaDevices.getDisplayMedia = async () => { const cv = document.createElement("canvas"); cv.width = 800; cv.height = 450; const g = cv.getContext("2d"); g.fillStyle = "#334"; g.fillRect(0, 0, 800, 450); g.fillStyle = "#fff"; g.font = "bold 40px sans-serif"; g.fillText("Test screen", 40, 100); setInterval(() => g.fillRect(0, 0, 1, 1), 50); return cv.captureStream(10); }; });
  await p.evaluateOnNewDocument(() => { navigator.mediaDevices.getUserMedia = async (c) => { const tracks = []; if (c.video) { const cv = document.createElement("canvas"); cv.width = 640; cv.height = 360; const g = cv.getContext("2d"); let t = 0; setInterval(() => { t++; g.fillStyle = "hsl(" + (t * 3 % 360) + ",70%,45%)"; g.fillRect(0, 0, 640, 360); g.fillStyle = "#fff"; g.font = "bold 60px sans-serif"; g.fillText("Test camera " + t, 40, 200); }, 50); tracks.push(...cv.captureStream(20).getVideoTracks()); } if (c.audio) { const ac = new AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.connect(d); o.start(); tracks.push(...d.stream.getAudioTracks()); } return new MediaStream(tracks); }; });
  await p.setViewport({ width: W, height: H }); await p.goto("file:///C:/NebuluxOS/index.html?fast"); await wait(500);
  await require("C:/NebuluxOS/tests/setup.cjs")(p, "Ada", "nebula1");
  const shot = async (n) => { await wait(600); await p.screenshot({ path: path.join(OUT, "apps-" + n + "-" + W + ".png") }); };
  await p.evaluate(() => { document.querySelectorAll(".toast").forEach((x) => x.remove()); NX.open("camera"); });
  await p.waitForFunction(() => { const v = document.querySelector(".win[data-app=camera] video"); return v && v.videoWidth > 0; }, { timeout: 10000 }).catch(() => {});
  await shot("camera");
  await p.click(".win[data-app=camera] .cam-shoot"); await wait(1500);
  const pics = await p.evaluate(async () => (await NX.fs.list(await NX.folder("Pictures"))).entries.map((e) => e.name).filter((n) => /^Photo/.test(n)));
  ok(pics.length === 1 && await p.evaluate(() => !document.querySelector(".cam-last").hidden), "Camera takes a photo and saves it in Pictures");
  // that photo as the background, from Photos
  await p.click(".win[data-app=camera] .cam-last"); await wait(800);
  await p.evaluate(() => document.querySelector(".win[data-app=photos] .ph-tile").click()); await wait(700);
  await p.evaluate(() => document.querySelector(".win[data-app=photos] .ph-wall").click()); await wait(1500);
  ok(await p.evaluate(() => NX.prefs().wallpaper === "custom" && !!NX.data("wall-custom", null)), "Photos makes a picture your background");
  // Favorites
  await p.evaluate(() => document.querySelector(".win[data-app=photos] [data-p=fav]").click()); await wait(200);
  ok(await p.evaluate(() => NX.data("photo-favs", []).length === 1 && document.querySelector(".win[data-app=photos] .ph-fav").classList.contains("on")), "Photos: the heart makes a picture a favorite");
  // and Edit: a look, brighter, saved as a copy
  await p.evaluate(() => document.querySelector(".win[data-app=photos] [data-p=edit]").click()); await wait(300);
  await p.evaluate(() => { const r = document.querySelector(".ph-ed [data-ed=b]"); r.value = 130; r.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector(".ph-ed [data-look=bw]").click(); });
  ok(await p.evaluate(() => /grayscale\(1\)/.test(document.querySelector(".win[data-app=photos] .ph-view img").style.filter) && /brightness\(1\.3\)/.test(document.querySelector(".win[data-app=photos] .ph-view img").style.filter)), "Photos > Edit shows the changes right away");
  await shot("photos-edit");
  // Crop: keep the middle half
  const nat = await p.evaluate(() => { const i = document.querySelector(".win[data-app=photos] .ph-view img"); return [i.naturalWidth, i.naturalHeight]; });
  await p.evaluate(() => document.querySelector(".ph-ed [data-ed2=crop]").click());
  const ib = await p.evaluate(() => { const r = document.querySelector(".win[data-app=photos] .ph-view img").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
  await p.mouse.move(ib[0] + ib[2] * .25, ib[1] + ib[3] * .25); await p.mouse.down(); await p.mouse.move(ib[0] + ib[2] * .75, ib[1] + ib[3] * .75, { steps: 6 }); await p.mouse.up(); await wait(200);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=photos] .ph-cbox")), "Photos > Edit > Crop shows the part you keep");
  await shot("photos-crop");
  await p.evaluate(() => document.querySelector(".ph-ed [data-ed2=save]").click()); await wait(1500);
  ok((await p.evaluate(async () => (await NX.fs.list(await NX.folder("Pictures"))).entries.map((e) => e.name))).some((n) => /\(edited\)\.jpg$/.test(n)) && await p.evaluate(() => !document.querySelector(".ph-ed")), "and saves the edited picture as a copy");
  const cropped = await p.evaluate(() => { const i = document.querySelector(".win[data-app=photos] .ph-view img"); return [i.naturalWidth, i.naturalHeight]; });
  ok(Math.abs(cropped[0] - nat[0] / 2) <= 3 && Math.abs(cropped[1] - nat[1] / 2) <= 3, "cropped to just that part (" + cropped.join("x") + " from " + nat.join("x") + ")");
  await p.evaluate(() => document.querySelector(".win[data-app=photos] [data-p=all]").click()); await wait(600);
  await p.evaluate(() => document.querySelector(".win[data-app=photos] [data-p=favs]").click()); await wait(600);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=photos] .ph-tile").length === 1 && !!document.querySelector(".win[data-app=photos] .ph-tile .ph-heart")), "and Favorites shows only those");
  await p.evaluate(() => { NX.setData("photo-favs", []); NX.setPref("wallpaper", 0); NX.closeAll(); });
  await shot("camera-after");
  await p.evaluate(() => { NX.closeAll(); NX.open("recorder"); }); await wait(500);
  await p.click(".win[data-app=recorder] .vr-go"); await wait(2500); await shot("recorder-rec"); await p.click(".win[data-app=recorder] .vr-go"); await wait(1500);
  const recs = await p.evaluate(async () => (await NX.fs.list(await NX.folder("Music"))).entries.map((e) => e.name).filter((n) => /^Recording/.test(n)));
  ok(recs.length === 1 && await p.evaluate(() => document.querySelectorAll(".vo-item").length === 1), "Voice Recorder records and saves it in Music"); await shot("recorder");
  // a short video
  await p.evaluate(() => { NX.closeAll(); NX.open("camera"); }); await p.waitForFunction(() => { const v = document.querySelector(".win[data-app=camera] video"); return v && v.videoWidth > 0; }, { timeout: 10000 }).catch(() => {});
  await p.click(".win[data-app=camera] [data-mode=video]"); await p.click(".win[data-app=camera] .cam-shoot"); await wait(2200);
  ok(await p.evaluate(() => !document.querySelector(".cam-rec").hidden), "Video mode records, with a timer showing"); await p.click(".win[data-app=camera] .cam-shoot"); await wait(1500);
  ok((await p.evaluate(async () => (await NX.fs.list(await NX.folder("Videos"))).entries.map((e) => e.name))).some((n) => /^Video .*\.webm$/.test(n)), "and the video is saved in Videos");
  await p.evaluate(() => { NX.closeAll(); NX.open("weather"); }); await wait(800); await shot("weather-empty");
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=weather] .wa-find input") && !!document.querySelector("[data-here]")), "Weather asks for a city or your location");
  await p.evaluate(() => { document.querySelector(".wa-find input").value = "Chicago"; document.querySelector(".wa-find").requestSubmit(); });
  const online = await p.waitForFunction(() => document.querySelector(".wa-now"), { timeout: 15000 }).then(() => true).catch(() => false); await shot("weather");
  if (online) ok(await p.evaluate(() => /Chicago/.test(document.querySelector(".wa-head h2").textContent) && document.querySelectorAll(".wa-hours > div").length >= 20 && document.querySelectorAll(".wa-days > div").length === 10), "it shows now, 24 hours and 10 days");
  else console.log("(offline: the forecast part was skipped)");
  // saved cities
  await p.evaluate(() => document.querySelector(".win[data-app=weather] [data-star]").click()); await wait(400);
  ok(await p.evaluate(() => NX.data("wx-cities", []).some((c) => /Chicago/.test(c.name)) && /Chicago/.test(document.querySelector(".win[data-app=weather] .wa-cities").textContent)), "Weather saves a city to come back to");
  await p.evaluate(() => NX.setData("wx-cities", []));
  if (online) {
    await p.evaluate(() => NX.wxInfo.refresh()); await wait(1500);
    await p.evaluate(() => NX.shell.lockKeep()); await wait(1300); await shot("lock-weather");
    ok(await p.evaluate(() => { const e = document.querySelector("#lk-wx"); return e && !e.hidden && /°/.test(e.textContent); }), "the lock screen shows the weather under the date");
    await p.keyboard.press("Enter"); await wait(400);
    const pw = await p.$("#lock input[type=password]"); if (pw) { await pw.type("nebula1"); await p.keyboard.press("Enter"); }
    await p.waitForFunction(() => !document.querySelector("#desktop").hidden, { timeout: 8000 }).catch(() => {});
  }
  await p.evaluate(() => { NX.closeAll(); NX.shortcuts(); }); await shot("keys");
  ok(await p.evaluate(() => document.querySelectorAll("#nx-keys .nk-row").length >= 18), "Nebulux + / shows the keyboard shortcuts");
  await p.keyboard.press("Escape"); ok(await p.evaluate(() => !document.querySelector("#nx-keys")), "and Escape closes it");
  await p.evaluate(() => { NX.setPref("wallpaper", 0); NX.setPref("dailyWall", true); }); await wait(300);
  ok(await p.evaluate(() => { const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000), pool = NX.wallpapers.map((w, i) => [w, i]).filter(([w]) => !w.light).map(([, i]) => i); return NX.prefs().wallpaper === pool[day % pool.length]; }), "A new background every day picks today's background");
  // Clock: world clocks
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); }); await wait(700);
  await p.type(".win[data-app=clock] .wc-add input", "Tokyo"); await p.keyboard.press("Enter"); await wait(1300); await shot("worldclock");
  ok(await p.evaluate(() => { const r = document.querySelector(".win[data-app=clock] .wc-row"); return !!r && /Tokyo/.test(r.textContent) && /\d/.test(r.querySelector("strong").textContent) && /Today|Tomorrow|Yesterday/.test(r.textContent); }), "Clock shows the time in another city");
  await p.evaluate(() => document.querySelector(".win[data-app=clock] [data-wcdel]").click()); await wait(1200);
  ok(await p.evaluate(() => !document.querySelector(".win[data-app=clock] .wc-row") && NX.data("world-clocks", []).length === 0), "and removes it");
  // Clock: a countdown to a day 10 days from now
  await p.evaluate(() => document.querySelector(".win[data-app=clock] [data-v=cd]").click()); await wait(300);
  await p.evaluate(() => { const f = document.querySelector(".win[data-app=clock] .cd-new"), d = new Date(); d.setDate(d.getDate() + 10); f.n.value = "Trip"; f.d.value = d.toLocaleDateString("en-CA"); f.requestSubmit(); }); await wait(300);
  ok(await p.evaluate(() => { const r = document.querySelector(".win[data-app=clock] .cd-row"); return !!r && r.querySelector(".cd-n").textContent === "10" && /Trip/.test(r.textContent) && /days to go/.test(r.textContent); }), "Clock counts down the days to something: 10 days to go");
  await shot("countdown");
  await p.evaluate(() => { NX.setData("countdowns", []); NX.closeAll(); });
  // Calculator: the unit converter
  await p.evaluate(() => { NX.open("calculator"); }); await wait(600);
  await p.evaluate(() => document.querySelector(".win[data-app=calculator] [data-m=conv]").click()); await wait(300);
  const cv = async (cat, a, ua, ub) => p.evaluate((cat, a, ua, ub) => { const w = document.querySelector(".win[data-app=calculator]"), set = (s, v) => { const e = w.querySelector(s); e.value = v; e.dispatchEvent(new Event(e.tagName === "INPUT" ? "input" : "change", { bubbles: true })); };
    set(".cv-cat", cat); set(".cv-a", a); set(".cv-ua", ua); set(".cv-ub", ub); return w.querySelector(".cv-b").textContent; }, cat, a, ua, ub);
  ok(await cv("Length", "1", "Miles", "Kilometers") === "1.609344", "Calculator converts 1 mile to 1.609344 km");
  ok(await cv("Temperature", "100", "Celsius", "Fahrenheit") === "212", "and 100 C to 212 F");
  ok(await cv("Weight", "1", "Kilograms", "Pounds") === "2.204622622", "and 1 kg to 2.204622622 lb");
  await shot("converter");
  // Scientific
  await p.evaluate(() => document.querySelector(".win[data-app=calculator] [data-m=sci]").click()); await wait(200);
  const sciR = await p.evaluate(() => { const E = (x) => { try { return NX.calcEval(x, true); } catch (e) { return "err"; } }; return [E("2^10"), +E("sin(30)").toFixed(9), +E("log(100)+ln(e)").toFixed(9), E("3!"), E("2(3+4)"), +E("sqrt(16)*π").toFixed(6), E("1/0"), E("2+*3"), E("-2^2"), E("10%"), +E("cos(60)").toFixed(9), E("(1+2")]; });
  ok(JSON.stringify(sciR) === JSON.stringify([1024, 0.5, 3, 6, 14, 12.566371, null, "err", -4, 0.1, 0.5, "err"]), "Scientific works out 2^10, sin(30), log, ln, 3!, brackets and pi: " + JSON.stringify(sciR));
  for (const k of ["2", "x^y", "8", "="]) await p.evaluate((k) => [...document.querySelectorAll(".win[data-app=calculator] .sc-keys button")].find((b) => b.textContent === k).click(), k);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=calculator] .sc-out").textContent === "256"), "and its buttons work: 2 ^ 8 = 256");
  await shot("scientific"); await p.evaluate(() => NX.closeAll());
  // Snipping Tool: draw on a screenshot
  await p.evaluate(() => { NX.closeAll(); NX.open("snip"); }); await wait(500);
  await p.click(".win[data-app=snip] [data-s]"); await p.waitForFunction(() => { const i = document.querySelector(".win[data-app=snip] .sn-view img"); return i && i.naturalWidth > 0 && document.querySelector(".win[data-app=snip] [data-o=draw]"); /* (the button comes a moment after the picture) */ }, { timeout: 30000 }).catch(async () => console.log("no picture:", await p.evaluate(() => [document.querySelector(".win[data-app=snip] .win-body").innerText.slice(0, 200), [...document.querySelectorAll("#toasts .toast")].map((x) => x.textContent).join(" | "), [...NX.wins.values()].map((x) => x.id + x.min).join()].join(" ~ "))));
  await p.evaluate(() => { NX.focus("snip"); document.querySelector(".win[data-app=snip] [data-o=draw]").click(); }); await wait(300);
  await p.evaluate(() => { const w = NX.wins.get("snip"); w.snipInk.line(20, 20, 200, 120); }); await shot("snip-draw");
  await p.evaluate(() => document.querySelector(".win[data-app=snip] [data-d=save]").click()); await wait(1500);
  const snipNames = await p.evaluate(async () => (await NX.fs.list(await NX.folder("Pictures"))).entries.map((e) => e.name).join(", "));
  ok(/\(drawing\)\.png/.test(snipNames), "Snipping Tool draws on a screenshot and saves it as a copy");
  await p.evaluate(() => NX.closeAll());
  // Media Player: shuffle and repeat
  await p.evaluate(() => { NX.closeAll(); NX.open("media"); }); await p.waitForFunction(() => document.querySelectorAll(".win[data-app=media] .mp-item").length > 0, { timeout: 8000 }).catch(() => {}); await wait(300);
  await p.click(".win[data-app=media] [data-mpc=shuffle]"); await p.click(".win[data-app=media] [data-mpc=repeat]"); await p.click(".win[data-app=media] [data-mpc=repeat]"); await wait(200);
  ok(await p.evaluate(() => NX.data("mp-shuffle", false) === true && NX.data("mp-repeat", "off") === "one" && document.querySelector("[data-mpc=repeat]").classList.contains("on") && document.querySelector("[data-mpc=repeat] i").textContent === "1"), "Media Player has Shuffle and Repeat (all, then this one)");
  await shot("media");
  await p.evaluate(() => { NX.setData("mp-shuffle", false); NX.setData("mp-repeat", "off"); const b = [...document.querySelectorAll(".win[data-app=media] .mp-item")].find((x) => /Recording/.test(x.textContent)); b && b.click(); }); await wait(1200);
  ok(await p.evaluate(() => { const a = document.querySelector(".win[data-app=media] .mp-music"); return !!a && a.querySelectorAll(".mp-bars i").length === 28 && (a.classList.contains("playing") || document.querySelector(".win[data-app=media] video, .win[data-app=media] audio").paused); }), "a song shows dancing bars while it plays");
  await shot("media-song");
  await p.evaluate(() => { NX.setData("mp-speed", 1); document.querySelector(".win[data-app=media] [data-mpc=speed]").click(); document.querySelector(".win[data-app=media] [data-mpc=speed]").click(); }); await wait(200);
  ok(await p.evaluate(() => NX.data("mp-speed", 1) === 1.5 && document.querySelector(".win[data-app=media] video, .win[data-app=media] audio").playbackRate === 1.5 && document.querySelector(".win[data-app=media] [data-mpc=speed]").textContent === "1.5x"), "Media Player's speed button changes the playback speed");
  await p.evaluate(() => { NX.setData("mp-speed", 1); const m = document.querySelector(".win[data-app=media] video, .win[data-app=media] audio"); if (m) m.playbackRate = 1; });
  await p.evaluate(() => { const m = document.querySelector(".win[data-app=media] video, .win[data-app=media] audio"); m.muted = true; m.loop = true; m.play().catch(() => {}); document.querySelector(".win[data-app=media] .mp-stage").focus(); }); await wait(300);
  await p.keyboard.press("Space"); await wait(300);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=media] video, .win[data-app=media] audio").paused), "Space pauses Media Player");
  await p.evaluate(() => { const m = document.querySelector(".win[data-app=media] video, .win[data-app=media] audio"); if (m) { m.loop = true; m.muted = true; m.play().catch(() => {}); } NX.shell.lockKeep(); }); await wait(1600); await shot("lock-np");
  await p.waitForFunction(() => { const n = document.querySelector("#lk-np"); return !!n && /Recording/.test(n.textContent); }, { timeout: 4000 }).catch(() => {});
  ok(await p.evaluate(() => { const n = document.querySelector("#lk-np"); return !!n && /Recording/.test(n.textContent); }), "the lock screen shows what's playing");
  await p.evaluate(() => document.querySelector("#lk-np [data-lknp=play]").click()); await wait(300);
  ok(await p.evaluate(() => !NX.nowPlaying() || NX.nowPlaying().playing === false || document.querySelector(".win[data-app=media] video, .win[data-app=media] audio").paused), "and its pause button pauses it");
  await p.keyboard.press("Enter"); await wait(600); { const pw = await p.$("#lock input[type=password]"); if (pw) { await pw.type("nebula1"); await p.keyboard.press("Enter"); } } await p.waitForFunction(() => document.querySelector("#lock").hidden, { timeout: 8000 }).catch(() => {}); await wait(400);
  await p.evaluate(() => { const b = [...document.querySelectorAll(".win[data-app=media] .mp-item")].find((x) => /Video/.test(x.textContent)); if (b) b.click(); }); await wait(800);
  ok(await p.evaluate(() => !document.pictureInPictureEnabled || !!document.querySelector(".win[data-app=media] .mp-pip")), "a video in Media Player has Picture in picture");
  await p.evaluate(() => { const m = document.querySelector(".win[data-app=media] video"); if (m) m.muted = true; document.querySelector("#tb-tray").click(); }); await wait(500);
  ok(await p.evaluate(() => !!document.querySelector("#qs .qs-np") && /Video/.test(document.querySelector("#qs .qs-np").textContent)), "quick settings shows what's playing, with play and pause");
  await p.evaluate(() => NX.shell.closeFlyouts());
  await p.evaluate(() => NX.closeAll());
  // the taskbar: drag File Explorer to after YouTube
  const tbr = async (id) => p.evaluate((id) => { const r = document.querySelector(`#tb-apps [data-app="${id}"]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; }, id);
  const f0 = await tbr("files"), y0 = await tbr("youtube");
  await p.mouse.move(f0.x, f0.y); await p.mouse.down(); await p.mouse.move(f0.x + 20, f0.y, { steps: 3 }); await p.mouse.move(y0.x + y0.w * .4, f0.y, { steps: 8 }); await p.mouse.up(); await wait(400);
  const order = await p.evaluate(() => NX.prefs().pinned.slice(0, 5).join(","));
  ok(order === "settings,google,youtube,files,store" && await p.evaluate(() => [...document.querySelectorAll("#tb-apps .tb-app")].map((b) => b.dataset.app).slice(0, 5).join(",")) === order && !(await p.evaluate(() => !!document.querySelector(".win[data-app=files]"))), "Dragging a taskbar app moves it (and doesn't open it): " + order);
  // File Explorer: color tags
  await p.evaluate(() => { NX.closeAll(); NX.open("files", { place: "Pictures" }); }); await wait(900);
  const fx0 = await p.evaluate(() => { const b = document.querySelector(".win[data-app=files] .fx-item"), r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, b.title]; });
  await p.mouse.click(fx0[0], fx0[1], { button: "right" }); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Tag with a color/.test(b.textContent)).click()); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => b.textContent === "Green").click()); await wait(400);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=files] .fx-item .fx-tag") && [...document.querySelectorAll(".win[data-app=files] .fx-side .fx-place")].some((b) => /Green/.test(b.textContent))), "File Explorer: a file gets a color tag, and Tags shows in the sidebar");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-side .fx-place")].find((b) => /Green/.test(b.textContent)).click()); await wait(500);
  ok(await p.evaluate((n) => { const it = [...document.querySelectorAll(".win[data-app=files] .fx-item")]; return it.length === 1 && it[0].title === n && /Green tag/.test(document.querySelector(".win[data-app=files] .wt-name").textContent); }, fx0[2]), "and the Green tag lists just that file");
  await shot("tags");
  await p.mouse.click(fx0[0] + 0, fx0[1], { button: "right" }); await wait(200);
  await p.evaluate(() => { const b = [...document.querySelectorAll("#ctx button")].find((x) => x.textContent === "Properties"); if (b) b.click(); }); await wait(300);
  ok(await p.evaluate(() => { const d = document.querySelector(".fx-props"); return !!d && /Type/.test(d.textContent) && /Size/.test(d.textContent) && /Green/.test(d.textContent); }), "Properties shows a file's type, size and tag");
  await p.evaluate(() => { const d = document.querySelector(".fx-props"); if (d) d.remove(); NX.setData("file-tags", {}); });
  // File Explorer: Recent
  await p.evaluate(() => { NX.closeAll(); NX.setData("recent-files", [{ name: "Trip plan.txt", path: "/Documents/Trip plan.txt", kind: "text", at: Date.now() }]); NX.open("files"); }); await wait(800);
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-side .fx-place")].find((b) => /Recent/.test(b.textContent)).click()); await wait(500);
  ok(await p.evaluate(() => { const it = [...document.querySelectorAll(".win[data-app=files] .fx-item")]; return it.length === 1 && it[0].title === "Trip plan.txt" && /Recent/.test(document.querySelector(".win[data-app=files] .wt-name").textContent); }), "File Explorer: Recent shows the files you opened lately");
  await p.evaluate(() => { NX.setData("recent-files", []); NX.closeAll(); });
  // File Explorer: sorting
  await p.evaluate(() => { NX.closeAll(); NX.open("files", { place: "Pictures" }); }); await wait(900);
  await p.evaluate(() => document.querySelector(".win[data-app=files] [data-t=sort]").click()); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /^Size/.test(b.textContent)).click()); await wait(400);
  const sizes = await p.evaluate(async () => { const names = [...document.querySelectorAll(".win[data-app=files] .fx-item")].map((b) => b.title), all = (await NX.fs.list(await NX.folder("Pictures"))).entries; return names.map((n) => (all.find((e) => e.name === n) || {}).size || 0); });
  ok(sizes.length >= 2 && sizes.every((s, i) => !i || sizes[i - 1] >= s) && /Size/.test(await p.evaluate(() => document.querySelector(".win[data-app=files] [data-t=sort]").title)), "File Explorer sorts by size, largest first");
  await p.evaluate(() => NX.setData("fx-sort", { k: "name", d: 1 }));
  // Paint: a box and a fill
  await p.evaluate(() => { NX.closeAll(); NX.open("paint"); }); await wait(700);
  const cvb = await p.evaluate(() => { const r = document.querySelector(".win[data-app=paint] canvas").getBoundingClientRect(); return [r.x, r.y]; });
  await p.evaluate(() => document.querySelector(".win[data-app=paint] [data-t=rect]").click());
  await p.mouse.move(cvb[0] + 40, cvb[1] + 40); await p.mouse.down(); await p.mouse.move(cvb[0] + 160, cvb[1] + 120, { steps: 6 }); await p.mouse.up(); await wait(200);
  ok(await p.evaluate(() => { const px = NX.wins.get("paint").paintTest.pixel(40, 80); return px[0] < 200 || px[2] < 200; }), "Paint draws a box");
  await p.evaluate(() => { const t = NX.wins.get("paint").paintTest; t.setCol("#22c55e"); t.fillAt(100, 80); });
  ok(await p.evaluate(() => { const t = NX.wins.get("paint").paintTest, inside = t.pixel(100, 80), outside = t.pixel(300, 200); return inside[1] > 150 && inside[0] < 80 && outside.join() === "255,255,255"; }), "and Fill pours color inside it, not outside");
  await shot("paint");
  // Notepad: line and column, word wrap
  await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(500);
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = ""; t.focus(); }); await p.keyboard.type("ab"); await p.keyboard.press("Enter"); await p.keyboard.type("cd");
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] .np-pos").textContent === "Ln 2, Col 3"), "Notepad shows the line and column");
  await p.click(".win[data-app=notepad] [data-a=wrap]");
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").wrap === "off" && NX.data("np-wrap", true) === false), "and Word wrap turns off (and stays off)");
  await p.click(".win[data-app=notepad] [data-a=wrap]");
  // Notepad Versions: keep a version, change the text, go back
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = "First draft"; t.dispatchEvent(new Event("input")); NX.wins.get("notepad").npKeep(true); t.value = "Second draft"; t.dispatchEvent(new Event("input")); }); await wait(600);
  await p.evaluate(() => document.querySelector(".win[data-app=notepad] [data-a=ver]").click()); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /First draft/.test(b.textContent)).click()); await wait(600);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=notepad] textarea").value === "First draft" && (NX.data("np-versions", {})[Object.keys(NX.data("np-versions", {}))[0]] || []).some((v) => v.t === "Second draft")), "Notepad Versions goes back to an earlier version, keeping the newer one");
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad] textarea"); t.value = "ab\ncd"; t.dispatchEvent(new Event("input")); NX.setData("np-versions", {}); }); await wait(600);
  // Notepad tabs: a second note, named from its first line, and switching keeps each one
  await p.click(".win[data-app=notepad] .np-tadd"); await wait(300); await p.keyboard.type("Shopping list"); await wait(700);
  const tabsNow = await p.evaluate(() => NX.wins.get("notepad").np2.tabs());
  ok(tabsNow.length === 2 && tabsNow[1].on && tabsNow[1].name === "Shopping list", "Notepad tabs: a new tab is named from its first line");
  await p.evaluate(() => document.querySelector(".win[data-app=notepad] [data-ti='0']").click()); await wait(400);
  ok(await p.evaluate(() => /^ab\ncd$/.test(document.querySelector(".win[data-app=notepad] textarea").value)), "and switching back shows the first note");
  await shot("notepad-tabs");
  await p.evaluate(() => document.querySelector(".win[data-app=notepad] [data-tx='1']").click()); await wait(400);
  ok(await p.evaluate(() => NX.wins.get("notepad").np2.tabs().length === 1), "and a tab closes with its x");
  // Alt + F4 closes the window you're using
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); NX.open("weather"); }); await wait(500);
  await p.keyboard.down("Alt"); await p.keyboard.press("F4"); await p.keyboard.up("Alt"); await wait(400);
  ok(await p.evaluate(() => !NX.wins.has("weather") && NX.wins.has("clock")), "Alt + F4 closes the window you're using");
  // Keep on top (right-click a title bar)
  await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); NX.open("clock"); }); await wait(600);
  const tbN = await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad] .wt-name").getBoundingClientRect(); return [r.x + 10, r.y + r.height / 2]; });
  await p.evaluate(() => NX.focus("notepad")); await p.mouse.click(tbN[0], tbN[1], { button: "right" }); await wait(300);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Keep on top/.test(b.textContent)).click()); await wait(200);
  await p.evaluate(() => NX.focus("clock")); await wait(200);
  ok(await p.evaluate(() => +getComputedStyle(document.querySelector(".win[data-app=notepad]")).zIndex > +getComputedStyle(document.querySelector(".win[data-app=clock]")).zIndex), "Keep on top keeps a window above the others");
  await p.evaluate(() => NX.closeAll());
  // Sticky Notes on the desktop
  await p.evaluate(() => { NX.closeAll(); NX.open("notes"); }); await wait(500);
  await p.click(".win[data-app=notes] [data-a=new]"); await wait(200); await p.keyboard.type("Call grandma"); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=notes] .stn-pin").click()); await wait(900);
  ok(await p.evaluate(() => { const d = document.querySelector("#nx-dnotes .dn-note .sn-ed"); return !!d && d.innerText.trim() === "Call grandma"; }), "a sticky note can be pinned to the desktop");
  await p.evaluate(() => NX.closeAll()); await wait(300);
  await p.evaluate(() => { const d = document.querySelector("#nx-dnotes .dn-note .sn-ed"); d.focus(); d.textContent += " at 6"; d.dispatchEvent(new Event("input")); }); await wait(600);
  ok(await p.evaluate(() => NX.data("sticky-notes", []).some((n) => n.t === "Call grandma at 6" && n.pin)), "it stays there with the app closed, and saves what you type in it");
  await shot("desk-note");
  await p.evaluate(() => document.querySelector("#nx-dnotes .dn-un").click()); await wait(500);
  ok(await p.evaluate(() => !document.querySelector("#nx-dnotes") && !NX.data("sticky-notes", []).some((n) => n.pin)), "and comes off the desktop with its x");
  // Star Tiles: one move from solved, then solve it
  await p.evaluate(() => { NX.closeAll(); NX.install("tiles"); NX.open("tiles"); }); await wait(500);
  ok(await p.evaluate(() => { const c = NX.wins.get("tiles").tiles.cells(); return c.length === 16 && new Set(c).size === 16 && document.querySelectorAll(".win[data-app=tiles] .tl-c").length === 15; }), "Star Tiles deals a puzzle of 15 tiles");
  await p.evaluate(() => NX.wins.get("tiles").tiles.set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]));
  await p.evaluate(() => document.querySelector(".win[data-app=tiles] [data-i='15']").click()); await wait(200);
  ok(await p.evaluate(() => /Solved|New best/.test(document.querySelector(".win[data-app=tiles] .tl-msg").textContent) && NX.data("tiles-best", null).moves === 1), "and knows when it's solved, keeping your best");
  await shot("tiles");
  // ---------- 4.0 ----------
  // Quick Search: Nebulux + Space
  await p.evaluate(() => NX.closeAll()); await p.keyboard.down("Meta"); await p.keyboard.press("Space"); await p.keyboard.up("Meta"); await wait(300);
  ok(await p.evaluate(() => !!document.querySelector("#nx-qs input") && document.activeElement === document.querySelector("#nx-qs input")), "Nebulux + Space opens Quick Search");
  await p.keyboard.type("12*12"); await wait(300);
  ok(await p.evaluate(() => /= 144/.test(document.querySelector("#nx-qs .qs2-it").textContent)), "it does sums: 12*12 = 144");
  await p.evaluate(() => { const i = document.querySelector("#nx-qs input"); i.value = ""; }); await p.keyboard.type("camer"); await wait(500);
  ok(await p.evaluate(() => /Camera/.test(document.querySelector("#nx-qs .qs2-it.on").textContent)), "and finds apps");
  await shot("quicksearch");
  await p.keyboard.press("Enter"); await wait(600);
  ok(await p.evaluate(() => !document.querySelector("#nx-qs") && !!document.querySelector(".win[data-app=camera]")), "Enter opens the top result");
  await p.evaluate(() => NX.closeAll()); await p.evaluate(() => NX.quickSearch()); await p.keyboard.type("grocer"); await wait(900);
  ok(await p.evaluate(() => [...document.querySelectorAll("#nx-qs .qs2-it")].some((b) => /Groceries|grocer/i.test(b.textContent))), "and files");
  ok(await p.evaluate(() => { const a = NX.qsConvert("5 km in miles"), b = NX.qsConvert("212 f to c"), c = NX.qsConvert("2 cups to ml"), d = NX.qsConvert("5 km to kg"); return a.value === 3.1068560 && b.value === 100 && c.value === 473.17647 && d === null; }), "Quick Search converts: 5 km in miles, 212 f to c, 2 cups to ml");
  await p.evaluate(() => { const i = document.querySelector("#nx-qs input"); i.value = "5 km in miles"; i.dispatchEvent(new Event("input")); }); await wait(300);
  ok(await p.evaluate(() => /3\.1068/.test(document.querySelector("#nx-qs .qs2-it").textContent)), "and shows the answer first");
  await p.evaluate(() => { const i = document.querySelector("#nx-qs input"); i.value = "netfl"; i.dispatchEvent(new Event("input")); }); await wait(400);
  ok(await p.evaluate(() => [...document.querySelectorAll("#nx-qs .qs2-it")].some((b) => /Netflix/.test(b.textContent) && /Nebulux Store/.test(b.textContent))), "and apps you can get from the Nebulux Store");
  await p.keyboard.press("Escape"); await wait(200);
  // a hot corner can make a new sticky note
  await p.evaluate(() => NX.cornerActions.note[1]()); await wait(300);
  ok(await p.evaluate(() => document.activeElement && document.activeElement.closest && !!document.activeElement.closest("#nx-dnotes")), "a hot corner can start a new sticky note on the desktop");
  await p.evaluate(() => { NX.setData("sticky-notes", []); NX.deskNotes(); });
  // Peek: Space on a file
  await p.evaluate(() => NX.open("files", { place: "Pictures" })); await wait(900);
  await p.evaluate(() => { const b = document.querySelector(".win[data-app=files] .fx-item"); b.click(); b.focus(); }); await wait(200);
  await p.keyboard.press("Space"); await wait(800);
  ok(await p.evaluate(() => !!document.querySelector("#nx-peek img")), "Space on a picture in File Explorer shows it right away (Peek)");
  await shot("peek");
  await p.keyboard.press("Space"); await wait(200);
  ok(await p.evaluate(() => !document.querySelector("#nx-peek")), "and Space closes it");
  // App Grid
  await p.evaluate(() => { NX.closeAll(); NX.appGrid(); }); await wait(400);
  ok(await p.evaluate(() => document.querySelectorAll("#nx-grid .ag-app").length >= 10), "the App Grid shows every app");
  await shot("appgrid");
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowRight"); await wait(100);
  ok(await p.evaluate(() => document.activeElement === document.querySelectorAll("#nx-grid .ag-app")[1]), "arrow keys move through the App Grid");
  await p.evaluate(() => document.querySelector("#nx-grid .ag-q").focus());
  await p.keyboard.type("weath"); await p.keyboard.press("Enter"); await wait(600);
  ok(await p.evaluate(() => !document.querySelector("#nx-grid") && !!document.querySelector(".win[data-app=weather]")), "and type + Enter opens one");
  // hot corners
  await p.evaluate(() => { NX.closeAll(); NX.setPref("corners", { tr: "grid" }); }); await p.mouse.move(W / 2, H / 2); await p.mouse.move(W - 1, 0, { steps: 5 }); await wait(500);
  ok(await p.evaluate(() => !!document.querySelector("#nx-grid")), "a hot corner opens what you chose (top right: App Grid)");
  await p.evaluate(() => { document.querySelector("#nx-grid").remove(); NX.setPref("corners", {}); }); await p.mouse.move(W / 2, H / 2);
  // grow taskbar icons
  await p.evaluate(() => NX.setPref("magnify", true)); const tbi = await p.evaluate(() => { const r = document.querySelector("#tb-apps .tb-app").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await p.mouse.move(tbi[0], tbi[1], { steps: 3 }); await wait(200);
  ok(await p.evaluate(() => /scale\(1\.[2-6]/.test(document.querySelector("#tb-apps .tb-app .ico").style.transform)), "taskbar icons grow under the pointer when turned on");
  await p.evaluate(() => NX.setPref("magnify", false)); await p.mouse.move(W / 2, H / 3);
  // shake to find the pointer
  const found0 = await p.evaluate(() => NX.pointerFound || 0);
  for (let k = 0; k < 8; k++) { const sw = Math.min(220, W / 2 - 10); await p.mouse.move(k % 2 ? W / 2 + sw : W / 2 - sw, H / 3, { steps: 4 }); }
  ok(await p.evaluate((f) => (NX.pointerFound || 0) > f, found0), "shaking the pointer makes it easy to find");
  // a background that follows the day
  await p.evaluate(() => { NX.setPref("dailyWall", false); NX.setPref("dynWall", true); }); await wait(300);
  ok(await p.evaluate(() => NX.prefs().wallpaper === NX.dayWall(new Date().getHours()) && [NX.dayWall(8), NX.dayWall(13), NX.dayWall(18), NX.dayWall(23)].join() === "9,5,2,3"), "Background follows the day: morning, midday, sunset and night");
  await p.evaluate(() => { NX.setPref("dynWall", false); NX.setPref("wallpaper", 0); });
  // desktop widgets
  await p.evaluate(() => { NX.closeAll(); NX.setData("events", [{ id: "e1", date: "2099-01-01", time: "", title: "Far away", told: "", color: "#22c55e" }]); NX.open("settings", { page: "personal" }); }); await wait(700);
  await p.evaluate(() => ["clock", "events", "battery"].forEach((k) => { const c = document.querySelector(`.win[data-app=settings] [data-dwk=${k}]`); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); })); await wait(300);
  await p.evaluate(() => NX.closeAll()); await wait(300);
  ok(await p.evaluate(() => { const b = document.getElementById("nx-dwidgets"); return !!b && b.querySelectorAll(".dw").length === 3 && /Far away/.test(b.querySelector(".dw-ev").textContent) && /\d/.test(b.querySelector(".dw-clock b").textContent); }), "Desktop widgets show the clock, what's up next and the battery");
  await shot("deskwidgets");
  await p.evaluate(() => document.querySelector("#nx-dwidgets .dw-ev").click()); await wait(500);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=calendar]")), "and clicking Up next opens Calendar");
  await p.evaluate(() => { NX.setPref("deskWidgets", []); NX.setData("events", []); NX.closeAll(); }); await wait(200);
  // Stage
  await p.evaluate(() => { NX.closeAll(); NX.setPref("stage", true); NX.open("notepad"); NX.open("clock"); NX.open("weather"); }); await wait(900);
  ok(await p.evaluate(() => !NX.wins.get("weather").min && NX.wins.get("clock").min && NX.wins.get("notepad").min && document.querySelectorAll("#nx-stage .stg-card").length === 2), "Stage: only the window you're using stays out, the others wait on the left");
  await shot("stage");
  await p.evaluate(() => document.querySelector("#nx-stage [data-stage=notepad]").click()); await wait(700);
  ok(await p.evaluate(() => !NX.wins.get("notepad").min && NX.wins.get("weather").min && !!document.querySelector("#nx-stage [data-stage=weather]")), "and clicking a card swaps it in");
  await p.evaluate(() => { NX.setPref("stage", false); NX.closeAll(); }); await wait(400);
  ok(await p.evaluate(() => !document.getElementById("nx-stage") && !document.getElementById("desktop").classList.contains("stage")), "and Stage turns off cleanly");
  // auto-hide the taskbar
  await p.evaluate(() => NX.setPref("tbAuto", true)); await p.mouse.move(W / 2, H / 2); await wait(500);
  const tbTop = () => p.evaluate(() => document.getElementById("taskbar").getBoundingClientRect().top);
  ok(await tbTop() >= H - 2, "Hide the taskbar: it slides away");
  await p.mouse.move(W / 2, H - 1, { steps: 4 }); await wait(400);
  ok(await tbTop() < H - 30, "and comes back when the pointer touches the bottom");
  await p.mouse.move(W / 2, H / 2, { steps: 4 }); await wait(1100);
  ok(await tbTop() >= H - 2, "and slides away again after");
  await p.evaluate(() => NX.setPref("tbAuto", false)); await wait(400);
  // seconds in the clock and the battery percentage
  await p.evaluate(() => { NX.setPref("clockSec", true); NX.setPref("battPct", true); }); await wait(1200);
  ok(await p.evaluate(() => /\d:\d\d:\d\d/.test(document.getElementById("tb-time").textContent) && (!NX.batt() || /\d+%/.test((document.querySelector(".tb-bpct") || {}).textContent || ""))), "the taskbar can show seconds and the battery percentage");
  await p.evaluate(() => { NX.setPref("clockSec", false); NX.setPref("battPct", false); });
  // Screen time
  await p.evaluate(() => { NX.closeAll(); NX.open("weather"); }); await wait(300);
  await p.evaluate(() => { NX.screenTimeTick(1500); NX.screenTimeTick(1500); });
  await p.evaluate(() => NX.open("settings", { page: "system" })); await wait(800);
  await p.evaluate(() => NX.screenTimeTick(30));
  ok(await p.evaluate(() => (NX.screenTime().weather || 0) >= 3000 && /Weather/.test(document.querySelector("#s-st").textContent) && /\d+ min/.test(document.querySelector("#s-st").textContent)), "Settings > System shows screen time for each app today");
  await p.evaluate(() => document.querySelector("#s-st").scrollIntoView()); await shot("screentime");
  // Reminders
  await p.evaluate(() => { NX.closeAll(); NX.setData("todos", []); NX.open("reminders"); }); await wait(500);
  await p.evaluate(() => { const f = document.querySelector(".win[data-app=reminders] .rm-add"); f.t.value = "Feed the cat"; const d = new Date(Date.now() - 60000); f.d.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); f.requestSubmit(); }); await wait(300);
  ok(await p.evaluate(() => /Feed the cat/.test(document.querySelector(".win[data-app=reminders] .rm-list").textContent) && /1 to do/.test(document.querySelector(".win[data-app=reminders] .rm-head").textContent)), "Reminders adds something to do");
  await p.evaluate(() => NX.todosTick()); await wait(300);
  ok(await p.evaluate(() => /Reminder: Feed the cat/.test((document.querySelector("#nx-alarm") || {}).textContent || "") && NX.data("todos", [])[0].rang), "and rings when it's due");
  await p.evaluate(() => document.querySelectorAll("#nx-alarm [data-al=off]").forEach((b) => b.click()));
  await shot("reminders");
  await p.evaluate(() => { document.querySelector(".win[data-app=reminders] .rm-it input").click(); }); await wait(500);
  ok(await p.evaluate(() => NX.data("todos", [])[0].done && /All done/.test(document.querySelector(".win[data-app=reminders] .rm-head").textContent)), "and checks it off");
  await p.evaluate(() => { NX.closeAll(); NX.setData("todos", [{ id: "t1", text: "Return library book", due: "", done: false }]); NX.setPref("deskWidgets", ["todos"]); }); await wait(300);
  ok(await p.evaluate(() => /Return library book/.test((document.querySelector("#nx-dwidgets .dw-todo") || {}).textContent || "")), "a Reminders desktop widget lists what's left to do");
  await p.evaluate(() => NX.quickSearch()); await p.keyboard.type("library"); await wait(400);
  ok(await p.evaluate(() => [...document.querySelectorAll("#nx-qs .qs2-it")].some((b) => /Return library book/.test(b.textContent))), "and Quick Search finds reminders");
  await p.keyboard.press("Escape");
  await p.evaluate(() => { NX.setData("todos", []); NX.setPref("deskWidgets", []); NX.closeAll(); });
  // Calendar app
  await p.evaluate(() => { NX.closeAll(); NX.setData("events", []); NX.open("calendar"); }); await wait(600);
  await p.evaluate(() => document.querySelector(".win[data-app=calendar] [data-a=new]").click()); await wait(200);
  await p.evaluate(() => { const f = document.querySelector(".win[data-app=calendar] .ca-add"); f.all.click(); f.n.value = "Dentist"; f.t.value = "15:30"; f.t.dispatchEvent(new Event("input", { bubbles: true })); f.t.dispatchEvent(new Event("change", { bubbles: true })); f.querySelectorAll("[name=c]")[3].checked = true; f.requestSubmit(); }); await wait(300);
  ok(await p.evaluate(() => { const d = [...document.querySelectorAll(".win[data-app=calendar] .ca-d.today i")].find((x) => /Dentist/.test(x.textContent)); return !!d && NX.data("events", []).some((e) => e.title === "Dentist" && e.time === "15:30" && e.color === "#ec4899"); }), "Calendar adds an event, in its color, on today's square");
  await shot("calendar");
  await p.evaluate(() => document.querySelector(".win[data-app=calendar] [data-ca='1']").click()); await wait(200);
  ok(await p.evaluate(() => { const t = new Date(); t.setMonth(t.getMonth() + 1, 1); return document.querySelector(".win[data-app=calendar] .ca-head h2").textContent === t.toLocaleDateString(undefined, { month: "long", year: "numeric" }); }), "and goes to the next month");
  await p.evaluate(() => { NX.setData("events", []); NX.closeAll(); });
  // Settings > Apps: search your apps
  await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "apps" }); }); await wait(700);
  await p.type(".win[data-app=settings] .s-appq", "camer"); await wait(200);
  ok(await p.evaluate(() => { const v = [...document.querySelectorAll(".win[data-app=settings] [data-appn]")].filter((r) => !r.hidden).map((r) => r.dataset.appn); return v.length === 1 && v[0] === "camera"; }), "Settings > Apps finds an app as you type");
  // Magnifier
  await p.evaluate(() => NX.closeAll()); await p.mouse.move(300, 200);
  await p.keyboard.down("Meta"); await p.keyboard.press("Equal"); await p.keyboard.press("Equal"); await p.keyboard.up("Meta"); await wait(300);
  ok(await p.evaluate(() => NX.magnifier.level() === 2 && /scale\(2\)/.test(document.getElementById("desktop").style.transform)), "Nebulux + Plus zooms in (Magnifier)");
  await shot("magnifier");
  await p.keyboard.down("Meta"); await p.keyboard.press("Escape"); await p.keyboard.up("Meta"); await wait(200);
  ok(await p.evaluate(() => NX.magnifier.level() === 1 && !document.getElementById("desktop").style.transform), "and Nebulux + Esc stops it");
  // Caps Lock warning on password boxes
  ok(await p.evaluate(() => { const i = document.createElement("input"); i.type = "password"; document.body.appendChild(i); i.focus(); const ev = new KeyboardEvent("keydown", { key: "A", bubbles: true, modifierCapsLock: true }); i.dispatchEvent(ev); const shown = !!(i.nextElementSibling && i.nextElementSibling.classList.contains("nx-caps")); i.dispatchEvent(new KeyboardEvent("keyup", { key: "A", bubbles: true })); const gone = !(i.nextElementSibling && i.nextElementSibling.classList.contains("nx-caps")); i.remove(); return shown && gone; }), "a password box says when Caps Lock is on");
  // the accent color from your background
  await p.evaluate(() => { NX.setPref("wallpaper", 1); NX.setPref("accent", "auto"); }); await wait(300);
  const acc1 = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  await p.evaluate(() => NX.setPref("wallpaper", 2)); await wait(300);
  const acc2 = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim());
  ok(/^hsl\(/.test(acc1) && /^hsl\(/.test(acc2) && acc1 !== acc2, "the accent color can follow the background (" + acc1 + ", " + acc2 + ")");
  await p.evaluate(() => { NX.setPref("accent", "#7c5cff"); NX.setPref("wallpaper", 0); });
  // Increase contrast
  await p.evaluate(() => NX.setPref("contrast", true)); await wait(200);
  ok(await p.evaluate(() => document.documentElement.classList.contains("hc") && getComputedStyle(document.documentElement).getPropertyValue("--line").trim() === "#ffffff66"), "Increase contrast makes outlines stronger");
  await p.evaluate(() => NX.setPref("contrast", false));
  // Start: folder shortcuts
  await p.evaluate(() => { NX.closeAll(); document.querySelector("#tb-start, .tb-start, [data-tb=start]").click(); }); await wait(500);
  await p.evaluate(() => document.querySelector('[data-place="Pictures"]').click()); await wait(800);
  ok(await p.evaluate(() => { const w = document.querySelector(".win[data-app=files]"); return !!w && /Pictures/.test(w.textContent); }), "Start's Pictures shortcut opens File Explorer at Pictures");
  await p.evaluate(() => NX.closeAll());
  // Themes
  const thBefore = await p.evaluate(() => JSON.stringify(NX.prefs()));
  await p.evaluate(() => { NX.closeAll(); NX.open("settings"); }); await wait(500);
  await p.evaluate(() => { const w = [...document.querySelectorAll(".win")].pop(); const b = [...w.querySelectorAll(".s-nav button, .s-side button, [data-pg]")].find((x) => /Personalization/.test(x.textContent)); b && b.click(); }); await wait(400);
  ok(await p.evaluate(() => { const b = document.querySelector('[data-look="3"]'); if (!b) return false; b.click(); const q = NX.prefs(); return q.wallpaper === 2 && q.accent === "#f97316" && q.corners40 === "square" && document.querySelector('[data-look="3"]').classList.contains("on"); }), "a Theme sets the background, accent, corners and glass in one click");
  await p.evaluate((j) => { const o = JSON.parse(j); ["wallpaper", "theme", "accent", "corners40", "glass"].forEach((k) => NX.setPref(k, o[k])); NX.closeAll && NX.closeAll(); }, thBefore);
  // Lock screen picture: saved for this computer, used when nobody is signed in
  await p.evaluate(() => NX.setPref("lockPic", 3)); await wait(150);
  ok(await p.evaluate(() => NX.get("lock-wall", 0) === 3), "the lock screen picture is saved for the lock screen");
  await p.evaluate(() => NX.setPref("lockPic", "match")); await wait(150);
  ok(await p.evaluate(() => NX.get("lock-wall", -1) === (typeof NX.prefs().wallpaper === "number" ? NX.prefs().wallpaper : 0)), "Same as my background follows the background");
  // Window buttons: Dots
  await p.evaluate(() => { NX.closeAll(); NX.setPref("wbtn", "dots"); NX.open("notepad"); }); await wait(500);
  ok(await p.evaluate(() => { const b = document.querySelector(".win .wb-close"); return getComputedStyle(b).borderRadius === "50%" && b.getBoundingClientRect().width === 14; }), "Dots window buttons are round");
  await p.evaluate(() => document.querySelector(".win .wb-close").click()); await wait(400);
  ok(await p.evaluate(() => !document.querySelector(".win[data-app=notepad]") || document.querySelector(".nx-dlg, .dlg")), "the red dot closes the window");
  await p.evaluate(() => { NX.setPref("wbtn", "plain"); NX.closeAll(); });
  // a count on Reminders' taskbar button when reminders are due
  await p.evaluate(() => { NX.closeAll(); NX.setData("todos", [{ id: "bd1", text: "Late one", done: false, due: "2020-01-01T09:00", rang: 1 }]); document.dispatchEvent(new CustomEvent("nx:todos")); NX.open("reminders"); }); await wait(600);
  ok(await p.evaluate(() => { const c = document.querySelector('.tb-app[data-app="reminders"] .tb-cnt'); return !!c && c.textContent === "1"; }), "Reminders' taskbar button shows how many are due");
  await p.evaluate(() => { NX.setData("todos", []); document.dispatchEvent(new CustomEvent("nx:todos")); NX.closeAll(); });
  // Pointer color
  await p.evaluate(() => NX.setPref("pointerColor", "accent")); await wait(200);
  ok(await p.evaluate(() => document.documentElement.classList.contains("nx-pc") && /cursor:url/.test(document.getElementById("nx-pointer").textContent) && getComputedStyle(document.body).cursor.includes("url(")), "an accent-colored pointer applies");
  await p.evaluate(() => NX.setPref("pointerColor", "white")); await wait(200);
  ok(await p.evaluate(() => !document.getElementById("nx-pointer") && !document.documentElement.classList.contains("nx-pc")), "White brings back the normal pointer");
  // system sounds (the test browser is muted)
  ok(await p.evaluate(() => { let n = 0; const o = NX.sounds.note; NX.sounds.note = () => n++; NX.setPref("noteSound", true); NX.toast("Sound test"); NX.setPref("noteSound", false); NX.toast("Quiet test"); NX.sounds.note = o; return n === 1 && NX.notes[0].text === "Quiet test"; }), "the notification sound plays only when it's on");
  ok(await p.evaluate(() => typeof NX.sounds.signin === "function"), "there's a sign-in chime");
  // the Recycle Bin on the desktop
  await p.evaluate(async () => { NX.closeAll(); const d = await NX.folder("Documents"); await NX.fs.write(d + "/bin test.txt", "x"); await NX.fs.remove([d + "/bin test.txt"]).catch(() => NX.fs.del && NX.fs.del([d + "/bin test.txt"])); NX.filesChanged(); }); await wait(900);
  ok(await p.evaluate(() => { const b = document.querySelector("#icons .dbin"); return !!b && /Recycle Bin/.test(b.textContent) && NX.binFull === true; }), "the desktop Recycle Bin shows it has something in it");
  await p.evaluate(() => document.querySelector("#icons .dbin").click()); await wait(800);
  ok(await p.evaluate(() => { const w = document.querySelector(".win[data-app=files]"); return !!w && /bin test/.test(w.textContent); }), "and opens the Recycle Bin");
  await p.evaluate(async () => { await NX.fs.emptyTrash(); NX.closeAll(); await NX.binCheck(); });
  ok(await p.evaluate(() => NX.binFull === false), "and is empty again after emptying it");
  // screen saver
  await p.evaluate(() => { NX.closeAll(); NX.saver.preview("stars"); }); await wait(900); await shot("saver-stars");
  ok(await p.evaluate(() => !!document.querySelector("#nx-saver.on canvas")), "the Starfield screen saver shows");
  await p.mouse.move(200, 200); await p.mouse.move(260, 240); await wait(600);
  ok(await p.evaluate(() => !document.querySelector("#nx-saver") && document.querySelector("#lock").hidden), "moving the mouse ends it (a preview doesn't lock)");
  await p.evaluate(() => NX.saver.preview("clock")); await wait(900); await shot("saver-clock");
  ok(await p.evaluate(() => /\d/.test(document.querySelector("#nx-saver .sv-clock b").textContent)), "the Floating clock screen saver shows the time");
  await p.keyboard.press("Shift"); await wait(600);
  await p.evaluate(() => { NX.closeAll(); NX.setPref("saver", false); NX.open("settings", { page: "personal" }); }); await wait(700);
  await p.evaluate(() => { const sel = document.querySelector("[data-saver]"); sel.value = "stars"; sel.dispatchEvent(new Event("change")); }); await wait(300);
  ok(await p.evaluate(() => NX.prefs().scrSaver === "stars" && NX.prefs().saver === false && !!document.querySelector("[data-saverpv]:not([disabled])")), "picking a screen saver in Settings doesn't touch battery saver");
  await p.evaluate(() => { NX.setPref("scrSaver", "off"); NX.closeAll(); });
  // quick settings: Edit hides and shows tiles
  await p.evaluate(() => { NX.closeAll(); NX.setPref("qsHide", []); NX.shell.closeFlyouts(); document.querySelector("#tb-qs").click(); }); await wait(400);
  await p.evaluate(() => document.querySelector("#qs .qs-editb").click()); await wait(200);
  await p.evaluate(() => document.querySelector('#qs .qs-editing [data-k="airplane"]').click()); await wait(200);
  await p.evaluate(() => document.querySelector("#qs .qs-done").click()); await wait(200);
  ok(await p.evaluate(() => !document.querySelector('#qs [data-k="airplane"]') && NX.prefs().qsHide.includes("airplane") && NX.prefs().airplane !== true && !!document.querySelector('#qs [data-k="snip"]')), "Edit in quick settings hides a tile (and there's a Screenshot tile)");
  await p.evaluate(() => { NX.setPref("qsHide", []); NX.shell.closeFlyouts(); });
  // the snap bar: drag a window to the top and drop it on a layout
  if (W > 700) {
    await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(700);
    const t0 = await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad] .wt-name").getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2 }; });
    await p.mouse.move(t0.x, t0.y); await p.mouse.down(); await p.mouse.move(t0.x + 80, t0.y + 60, { steps: 4 }); await p.mouse.move(W / 2, 200, { steps: 5 }); await p.mouse.move(W / 2, 40, { steps: 5 }); await wait(400);
    const zr = await p.evaluate(() => { const i = document.querySelector('#nx-snapbar.near [data-l="4"][data-z="2"]'); if (!i) return null; const r = i.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (zr) { await p.mouse.move(zr.x, zr.y, { steps: 4 }); await wait(200); }
    await p.mouse.up(); await wait(500);
    ok(!!zr && await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad]").getBoundingClientRect(), A = document.querySelector("#windows").getBoundingClientRect(); return Math.abs(r.x - A.width * 2 / 3) < 3 && Math.abs(r.width - A.width / 3) < 3; }), "dragging a window to the top shows the snap bar, and dropping it on a zone snaps it there");
    await p.evaluate(() => NX.closeAll());
  }
  // desktop Stacks
  await p.evaluate(async () => { NX.closeAll(); const d = await NX.folder("Desktop"); for (const n of ["Stack a.txt", "Stack b.txt"]) await NX.fs.write(d + "/" + n, "x"); NX.filesChanged(); NX.setPref("stacks", true); }); await wait(900);
  ok(await p.evaluate(() => [...document.querySelectorAll("#icons .dstack")].some((x) => /Documents/.test(x.textContent))), "Use stacks piles the desktop's files by kind");
  await p.evaluate(() => [...document.querySelectorAll("#icons .dstack")].find((x) => /Documents/.test(x.textContent)).click()); await wait(500);
  ok(await p.evaluate(() => [...document.querySelectorAll("#nx-stack .stk-grid button")].filter((b) => /Stack [ab].txt/.test(b.textContent)).length === 2), "and a stack opens to show its files");
  await p.evaluate(async () => { NX.setPref("stacks", false); const d = await NX.folder("Desktop"); await NX.fs.remove([d + "/Stack a.txt", d + "/Stack b.txt"], true).catch(() => {}); NX.filesChanged(); }); await wait(500);
  // desktop icon sizes
  await p.evaluate(() => { NX.closeAll(); document.querySelector("#desktop").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: Math.min(innerWidth - 60, 600), clientY: 200 })); }); await wait(300);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Small icons/.test(b.textContent)).click()); await wait(300);
  const small = await p.evaluate(() => document.querySelector("#icons .dicon svg").getBoundingClientRect().width);
  await p.evaluate(() => { NX.setPref("iconSize", "large"); NX.shell.icons(); }); await wait(300);
  const large = await p.evaluate(() => document.querySelector("#icons .dicon svg").getBoundingClientRect().width);
  ok(small <= 32 && large >= 56 && await p.evaluate(() => document.querySelector("#icons").dataset.size === "large"), "right-click the desktop > View changes the icon size");
  await p.evaluate(() => { NX.setPref("iconSize", "medium"); NX.shell.icons(); });
  // File Explorer: the Preview pane
  if (W > 700) {
    await p.evaluate(() => { NX.closeAll(); NX.setData("fx-pv", false); NX.open("files", { place: "Documents" }); }); await wait(900);
    await p.evaluate(() => document.querySelector(".win[data-app=files] [data-t=preview]").click()); await wait(200);
    await p.evaluate(() => { const b = [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((x) => /Welcome/.test(x.textContent)); b.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await wait(700);
    ok(await p.evaluate(() => { const pv = document.querySelector(".win[data-app=files] .fx-pv"); return !pv.hidden && /Welcome.txt/.test(pv.textContent) && /Welcome to Nebulux OS/.test(pv.querySelector(".pv-txt").textContent); }), "File Explorer's Preview pane shows the selected file and its first lines");
    await p.evaluate(() => { NX.setData("fx-pv", false); NX.closeAll(); });
  }
  // Ctrl + Alt + Delete
  await p.evaluate(() => { NX.closeAll(); document.dispatchEvent(new CustomEvent("nx:key", { detail: "sec" })); }); await wait(400); await shot("ctrl-alt-del");
  ok(await p.evaluate(() => { const o = document.querySelector("#nx-sec"); return !!o && ["Lock", "Switch user", "Sign out", "Change a password", "Task Manager", "Cancel"].every((t) => [...o.querySelectorAll("button")].some((b) => b.textContent === t)); }), "Ctrl + Alt + Delete shows Lock, Switch user, Sign out, Change a password and Task Manager");
  await p.evaluate(() => document.querySelector("#nx-sec [data-sec=tm]").click()); await wait(600);
  ok(await p.evaluate(() => !document.querySelector("#nx-sec") && !!document.querySelector(".win[data-app=taskmgr]")), "and Task Manager opens from it");
  await p.evaluate(() => NX.closeAll());
  // Focus in the calendar flyout
  await p.evaluate(() => { NX.closeAll(); NX.shell.closeFlyouts(); document.querySelector("#tb-clock").click(); }); await wait(400);
  await p.evaluate(() => { document.querySelector("#cal [data-cf=plus]").click(); document.querySelector("#cal [data-cf=go]").click(); }); await wait(300);
  ok(await p.evaluate(() => NX.focusSession.on() && Math.round(NX.focusSession.len() / 60000) === 30 && NX.prefs().dnd === true && /Focusing/.test(document.querySelector("#cal .cal-focus").textContent)), "Focus in the calendar flyout starts a 30-minute session with Do not disturb");
  await p.evaluate(() => document.querySelector("#cal [data-cf=stop]").click()); await wait(200);
  ok(await p.evaluate(() => !NX.focusSession.on()), "and Stop ends it");
  await p.evaluate(() => NX.shell.closeFlyouts());
  // File Explorer: Gallery shows the pictures from Pictures, Desktop and Downloads
  await p.evaluate(async () => { NX.closeAll(); const cv = document.createElement("canvas"); cv.width = 40; cv.height = 30; cv.getContext("2d").fillRect(0, 0, 40, 30); const bl = await new Promise((r) => cv.toBlob(r, "image/png")); await NX.fs.upload(await NX.folder("Downloads"), "Gallery test.png", bl); NX.open("files"); }); await wait(800);
  await p.evaluate(() => document.querySelector('.win[data-app=files] [data-go="::gallery"]').click()); await wait(900);
  ok(await p.evaluate(() => { const w = document.querySelector(".win[data-app=files]"); return !!w.querySelector(".fx-gal") && [...w.querySelectorAll(".fx-item")].some((b) => /Gallery test.png/.test(b.textContent)) && /Gallery/.test(w.querySelector(".wt-name").textContent); }), "File Explorer's Gallery shows pictures from Downloads too");
  await p.evaluate(() => NX.closeAll());
  // app names on the taskbar
  if (W > 760) {
    await p.evaluate(() => { NX.closeAll(); NX.setPref("tbLabels", true); NX.open("clock"); }); await wait(600);
    ok(await p.evaluate(() => { const l = document.querySelector('.tb-app[data-app="clock"] .tb-lbl'); return !!l && getComputedStyle(l).display !== "none" && l.textContent === "Clock"; }), "Show app names on the taskbar puts the name next to the icon");
    await p.evaluate(() => { NX.setPref("tbLabels", false); NX.closeAll(); });
  }
  // a background for each desktop
  await p.evaluate(() => { NX.closeAll(); NX.taskView(); }); await wait(500);
  await p.evaluate(() => { const c = document.querySelector(".tv-dk"); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: r.x + 20, clientY: r.y + 20 })); }); await wait(300);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => b.textContent === "Solar Flare").click()); await wait(300);
  ok(await p.evaluate(() => /url\(/.test(document.querySelector("#desktop").style.getPropertyValue("--wall")) && NX.data("desks", [])[0].wall === 2), "right-click a desktop in Task View to give it its own background");
  await p.evaluate(() => { const c = document.querySelector(".tv-dk"); const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: r.x + 20, clientY: r.y + 20 })); }); await wait(300);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Same as my background/.test(b.textContent)).click()); await wait(300);
  ok(await p.evaluate(() => !document.querySelector("#desktop").style.getPropertyValue("--wall")), "and Same as my background takes it off");
  await p.keyboard.press("Escape"); await p.evaluate(() => { const t = document.querySelector("#taskview"); if (t) t.hidden = true; NX.closeAll(); });
  // taskbar items
  await p.evaluate(() => { NX.closeAll(); NX.setPref("tbSearch", "hide"); NX.setPref("tbTaskView", false); NX.setPref("tbWidgets", false); }); await wait(200);
  ok(await p.evaluate(() => ["#tb-search", "#tb-tview", "#tb-widgets"].every((q) => getComputedStyle(document.querySelector(q)).display === "none")), "taskbar items: search, Task view and Widgets can be hidden");
  await p.evaluate(() => NX.setPref("tbSearch", "icon")); await wait(200);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector("#tb-search span")).display === "none" && getComputedStyle(document.querySelector("#tb-search")).display !== "none"), "and search can be just the icon");
  await p.evaluate(() => { NX.setPref("tbSearch", "box"); NX.setPref("tbTaskView", true); NX.setPref("tbWidgets", true); });
  // Night light strength
  await p.evaluate(() => { NX.setPref("night", true); NX.setPref("nightStr", 100); }); await wait(600);
  const nsHi = await p.evaluate(() => +getComputedStyle(document.querySelector("#night")).opacity);
  await p.evaluate(() => NX.setPref("nightStr", 10)); await wait(600);
  const nsLo = await p.evaluate(() => +getComputedStyle(document.querySelector("#night")).opacity);
  ok(nsHi > 0.35 && nsLo < 0.15, "Night light strength changes how warm it gets");
  await p.evaluate(() => { NX.setPref("night", false); NX.setPref("nightStr", 50); });
  // your own picture: Choose a fit
  const wBefore = await p.evaluate(() => NX.prefs().wallpaper);
  await p.evaluate(() => { const cv = document.createElement("canvas"); cv.width = 40; cv.height = 30; cv.getContext("2d").fillRect(0, 0, 40, 30); NX.setData("wall-custom", cv.toDataURL()); NX.setPref("wallpaper", "custom"); NX.setPref("wallFit", "fit"); NX.closeAll(); NX.open("settings", { page: "personal" }); }); await wait(700);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector("#desktop")).backgroundSize === "contain" && !!document.querySelector("button[data-wfit=fit].on")), "Choose a fit shows your own picture whole (Fit)");
  await p.evaluate((w) => { NX.setPref("wallFit", "fill"); NX.setPref("wallpaper", w); NX.closeAll(); }, wBefore);
  // drag a window into a corner: a quarter of the screen
  if (W > 700) {
    await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(700);
    const q0 = await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad] .wt-name").getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2 }; });
    const A = await p.evaluate(() => { const r = document.querySelector("#windows").getBoundingClientRect(); return { w: r.width, h: r.height, x: r.x, y: r.y }; });
    await p.mouse.move(q0.x, q0.y); await p.mouse.down(); await p.mouse.move(q0.x + 60, q0.y + 60, { steps: 4 }); await p.mouse.move(A.x + A.w - 2, A.y + A.h - 20, { steps: 8 }); await wait(150); await p.mouse.up(); await wait(500);
    ok(await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad]").getBoundingClientRect(), A = document.querySelector("#windows").getBoundingClientRect(); return Math.abs(r.x - A.width / 2) < 3 && Math.abs(r.width - A.width / 2) < 3 && Math.abs(r.height - A.height / 2) < 3; }), "dragging a window into a corner snaps it to a quarter");
    await p.evaluate(() => NX.closeAll());
  }
  // Snap Assist
  if (W > 700) {
    await p.evaluate(() => { NX.closeAll(); NX.open("calculator"); NX.open("clock"); NX.open("notepad"); }); await wait(700);
    await p.evaluate(() => NX.snap("notepad", "left")); await wait(400); await shot("snap-assist");
    ok(await p.evaluate(() => { const o = document.querySelector("#nx-assist.right"); return !!o && o.querySelectorAll(".as-card").length === 2; }), "after snapping a window left, Snap Assist offers the other windows on the right");
    await p.evaluate(() => document.querySelector('#nx-assist [data-as="clock"]').click()); await wait(500);
    ok(await p.evaluate(() => { const r = document.querySelector(".win[data-app=clock]").getBoundingClientRect(), A = document.querySelector("#windows").getBoundingClientRect(); return !document.querySelector("#nx-assist") && Math.abs(r.x - A.width / 2) < 3 && Math.abs(r.width - A.width / 2) < 3; }), "and picking one fills the right half");
    await p.evaluate(() => NX.closeAll());
  }
  // the lock screen shows the next event and reminders due (only while locked)
  await p.evaluate(() => { NX.closeAll(); const d = new Date(), k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); NX.setData("events", [{ id: "lk1", date: k, time: "23:58", title: "Lock test event", color: "#22c55e" }]); NX.setData("todos", [{ id: "lt", text: "Late", done: false, due: "2020-01-01T09:00", rang: 1 }]); NX.shell.lockKeep(); }); await wait(1600); await shot("lock-next");
  ok(await p.evaluate(() => { const e = document.querySelector("#lk-next"); return !!e && /Lock test event/.test(e.textContent) && /1 reminder due/.test(e.textContent); }), "the lock screen shows your next event and reminders due");
  await p.evaluate(() => NX.toast("Locked test note")); await wait(1300);
  ok(await p.evaluate(() => { const n = document.querySelector("#lk-status .lk-notes"); return !!n && +n.textContent.replace("+", "") >= 1 && !/Locked test note/.test(document.querySelector("#lock").innerText); }), "the lock screen shows how many notifications are waiting, not what they say");
  await p.keyboard.press("Enter"); await wait(600); { const pw = await p.$("#lock input[type=password]"); if (pw) { await pw.type("nebula1"); await p.keyboard.press("Enter"); } } await p.waitForFunction(() => document.querySelector("#lock").hidden, { timeout: 8000 }).catch(() => {}); await wait(400);
  await p.evaluate(() => { NX.setData("events", []); NX.setData("todos", []); });
  // desktop: Sort by name
  const deskBefore = await p.evaluate(() => NX.prefs().desktop.slice());
  await p.evaluate(() => { NX.closeAll(); document.querySelector("#desktop").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: Math.min(innerWidth - 60, 600), clientY: 200 })); }); await wait(300);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => b.textContent.trim() === "Name").click()); await wait(300);
  ok(await p.evaluate(() => { const n = [...document.querySelectorAll("#icons .dicon:not(.dbin):not(.dfile)")].map((b) => b.textContent.trim()); return n.length > 1 && n.every((x, i) => !i || n[i - 1].localeCompare(x) <= 0); }), "right-click the desktop > Sort by name puts the icons A to Z");
  await p.evaluate((d) => { NX.setPref("desktop", d); NX.shell.icons(); }, deskBefore);
  // Quick Search before typing: recent apps and files
  await p.evaluate(() => { NX.closeAll(); NX.setPref("recent", ["calculator", "clock"]); NX.quickSearch(); }); await wait(300);
  ok(await p.evaluate(() => { const r = document.querySelector("#nx-qs .qs2-res"); return !!r && /Recent apps/i.test(r.textContent) && /Calculator/.test(r.textContent); }), "Quick Search shows your recent apps before you type");
  await p.keyboard.press("Enter"); await wait(600);
  ok(await p.evaluate(() => !document.querySelector("#nx-qs") && !!document.querySelector(".win[data-app=calculator]")), "and Enter opens the first one");
  await p.evaluate(() => NX.closeAll());
  // Settings search finds settings by name, not just page names
  await p.evaluate(() => { NX.closeAll(); NX.open("settings"); }); await wait(500);
  await p.type(".win[data-app=settings] .s-search input", "screen saver"); await wait(300);
  ok(await p.evaluate(() => [...document.querySelectorAll(".win[data-app=settings] .s-nav")].map((b) => b.textContent.trim()).join() === "Personalization"), "Find a setting: screen saver finds Personalization");
  await p.evaluate(() => NX.closeAll());
  // the tray's tooltip
  await p.evaluate(() => NX.setPref("volume", 42)); await wait(200);
  ok(await p.evaluate(() => /Volume: 42%/.test(document.querySelector("#tb-qs").title)), "pointing at the tray shows the volume and connection");
  // Paint: the Text tool
  await p.evaluate(() => { NX.closeAll(); NX.open("paint"); }); await wait(800);
  await p.evaluate(() => document.querySelector(".win[data-app=paint] [data-t=text]").click());
  const pc = await p.evaluate(() => { const r = document.querySelector(".win[data-app=paint] canvas").getBoundingClientRect(); return { x: r.x + 40, y: r.y + 40 }; });
  await p.mouse.click(pc.x, pc.y); await wait(300);
  await p.keyboard.type("Hi"); await p.keyboard.press("Enter"); await wait(300);
  ok(await p.evaluate(() => { const c = document.querySelector(".win[data-app=paint] canvas"), d = c.getContext("2d").getImageData(0, 0, Math.min(c.width, 200), Math.min(c.height, 120)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) n++; return n > 30; }), "Paint's Text tool writes text on the picture");
  await p.evaluate(() => NX.closeAll());
  // Start > All apps > Category
  await p.evaluate(() => { NX.closeAll(); NX.shell.closeFlyouts(); NX.setPref("allView", "list"); document.querySelector("#tb-start").click(); }); await wait(400);
  await p.evaluate(() => [...document.querySelectorAll("#start button")].find((x) => /All apps/.test(x.textContent)).click()); await wait(300);
  await p.evaluate(() => document.querySelector('#start [data-av="cat"]').click()); await wait(300);
  ok(await p.evaluate(() => { const c = [...document.querySelectorAll("#start .sm-cat")]; return c.length >= 2 && /Nebulux OS/.test(c[0].textContent) && NX.prefs().allView === "cat"; }), "All apps can show apps by category");
  await p.evaluate(() => document.querySelector("#start .sm-cat .sm-cat-h").click()); await wait(200);
  ok(await p.evaluate(() => document.querySelector("#start .sm-cat").classList.contains("open")), "and a category opens to show all its apps");
  await p.evaluate(() => { NX.setPref("allView", "list"); NX.shell.closeFlyouts(); });
  // Nebulux + Z: snap layouts for the window you're using
  if (W > 700) {
    await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(600);
    await p.evaluate(() => document.dispatchEvent(new CustomEvent("nx:key", { detail: "snapz" }))); await wait(300);
    ok(await p.evaluate(() => !document.querySelector("#snapfly").hidden && document.querySelectorAll("#snapfly .sf-lay").length >= 4), "Nebulux + Z shows the snap layouts");
    await p.keyboard.press("Escape"); await p.evaluate(() => { document.querySelector("#snapfly").hidden = true; NX.closeAll(); });
  }
  // holidays in the calendar (US region)
  ok(await p.evaluate(() => { NX.setPref("region", "US"); const h = NX.holidays(2026); return h.find((x) => x.title === "Thanksgiving").date === "2026-11-26" && h.find((x) => x.title === "Easter").date === "2026-04-05" && h.find((x) => x.title === "Memorial Day").date === "2026-05-25" && NX.calEvents().some((e) => e.holiday); }), "the calendar knows the holidays (Thanksgiving 2026 is Nov 26)");
  await p.evaluate(() => { NX.setPref("holidays", false); });
  ok(await p.evaluate(() => !NX.calEvents().some((e) => e.holiday)), "and they can be turned off");
  await p.evaluate(() => { NX.setPref("holidays", true); });
  ok(await p.evaluate(() => { const D = Date; const fake = new D("2026-11-26T10:00:00"); window.Date = class extends D { constructor(...a) { return a.length ? new D(...a) : new D(fake); } static now() { return fake.getTime(); } }; const g = NX.holidayGreeting(); window.Date = D; return g === "Happy Thanksgiving"; }), "on Thanksgiving the greeting says Happy Thanksgiving");
  // repeating events
  ok(await p.evaluate(() => { const d = new Date(), k = (x) => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); NX.setData("events", [{ id: "rp", date: k(d), time: "", title: "Practice", repeat: "week" }, { id: "m31", date: "2026-01-31", time: "", title: "Month end", repeat: "month" }]); const all = NX.calEvents(), w2 = new Date(d); w2.setDate(d.getDate() + 14); return all.some((e) => e.title === "Practice" && e.date === k(w2)) && all.filter((e) => e.title === "Month end").every((e) => e.date.endsWith("-31")) && NX.occursOn({ date: "2026-01-31", repeat: "year" }, "2027-01-31"); }), "repeating events show every week, month and year");
  await p.evaluate(() => NX.setData("events", []));
  // repeating reminders move on to the next time when checked off
  ok(await p.evaluate(() => { const t = { due: "2020-01-06T09:00", repeat: "week" }, n = NX.nextDue(t), d = new Date(n); return n.endsWith("T09:00") && d > new Date() && d.getDay() === 1; }), "a weekly reminder checked off moves to next week, same day and time");
  // Do not disturb on a schedule, and the hours boxes save
  ok(await p.evaluate(() => { NX.setPref("dnd", false); NX.setPref("dndFrom", "22:00"); NX.setPref("dndTo", "07:00"); NX.setPref("dndSched", true); NX.dndTick(new Date("2026-11-25T23:30:00")); const a = NX.prefs().dnd === true; NX.dndTick(new Date("2026-11-26T08:00:00")); const b = NX.prefs().dnd === false; NX.setPref("dndSched", false); return a && b; }), "Do not disturb comes on in quiet hours and goes off after");
  await p.evaluate(() => { NX.closeAll(); NX.setPref("nightSched", true); NX.open("settings", { page: "system" }); }); await wait(600);
  await p.evaluate(() => { const i = document.querySelector('.win[data-app=settings] [data-time="nightFrom"]'); i.value = "20:15"; i.dispatchEvent(new Event("change")); }); await wait(200);
  ok(await p.evaluate(() => NX.prefs().nightFrom === "20:15"), "changing the night light hours saves them");
  await p.evaluate(() => { NX.setPref("nightSched", false); NX.closeAll(); });
  // clipboard history search
  await p.evaluate(() => { NX.closeAll(); NX.setPref("cliphist", true); NX.setData("clip-history", []); ["one apple", "two pears", "three plums", "four kiwis", "five grapes"].forEach((t) => NX.clip.add(t)); NX.clip.toggle(); }); await wait(300);
  await p.type("#clip .cl-find input", "plum"); await wait(200);
  ok(await p.evaluate(() => [...document.querySelectorAll("#clip .cl-item")].filter((el) => !el.hidden).map((el) => el.querySelector(".cl-t").textContent).join() === "three plums"), "clipboard history can be searched");
  await p.evaluate(() => { NX.clip.close(); NX.setData("clip-history", []); });
  // Get Started > Accessibility turns helpers on
  ok(await p.evaluate(async () => { NX.closeAll(); NX.setPref("stickyKeys", false); NX.open("tips", { page: "access" }); await new Promise((r) => setTimeout(r, 400)); const b = document.querySelector('.win[data-app=tips] [data-go="a:stickyKeys"]'); if (!b) return false; b.click(); const on = NX.prefs().stickyKeys === true && /Turn off Sticky Keys/.test(document.querySelector(".win[data-app=tips]").textContent); NX.setPref("stickyKeys", false); NX.closeAll(); return on; }), "Get Started has an Accessibility page that turns helpers on");
  // Contrast themes
  ok(await p.evaluate(async () => { NX.closeAll(); NX.open("settings", { page: "access" }); await new Promise((r) => setTimeout(r, 400)); const c = document.querySelector(".win[data-app=settings] [data-ctheme]"); c.value = "night"; c.dispatchEvent(new Event("change")); await new Promise((r) => setTimeout(r, 200)); const bg = getComputedStyle(document.querySelector(".win[data-app=settings]")).backgroundColor, on = document.documentElement.dataset.ct === "night"; NX.setPref("contrastTheme", "none"); const off = !document.documentElement.dataset.ct; NX.closeAll(); return on && bg === "rgb(0, 0, 0)" && off; }), "the Night sky contrast theme turns windows black, and None turns it off");
  // Calendar: Week view shows events at their hour; clicking an hour fills in the time
  ok(await p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)), t = new Date(), k = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    NX.closeAll(); NX.setData("events", [{ id: "wk1", date: k(t), time: "09:30", title: "Week test", color: "#7c5cff" }]); NX.setData("ca-view", "month"); NX.open("calendar"); await w(400);
    document.querySelector(".win[data-app=calendar] [data-vw=week]").click(); await w(200);
    const ev = document.querySelector(".win[data-app=calendar] .cw-e"), title = document.querySelector(".win[data-app=calendar] .ca-head h2").textContent;
    const ok1 = !!ev && /Week test/.test(ev.textContent) && ev.style.top === (9.5 * 48) + "px" && title.includes(" to ") && title.endsWith(", " + new Date(new Date().setDate(new Date().getDate() - new Date().getDay() + 6)).getFullYear()) && !title.includes("day:");
    const col = document.querySelector('.win[data-app=calendar] .kd-col[data-day="' + k(t) + '"]'), cr = col.getBoundingClientRect(); col.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: cr.x + 8, clientY: cr.y + cr.height * 15.1 / 24 })); await w(250);
    const ok2 = document.querySelector(".win[data-app=calendar] .ca-add").t.value === "15:00";
    NX.setData("events", []); NX.setData("ca-view", "month"); NX.closeAll();
    return ok1 && ok2 ? true : JSON.stringify([!!ev, ev && ev.style.top, title, ok2]);
  }).then((r) => r === true || (console.log(r), false)), "Calendar's Week view puts events at their hour, and an hour you click fills in the time");
  // Clock's timers: added in the Timer tab, they ring even with Clock closed
  ok(await p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)); NX.closeAll(); NX.setData("timers", null); NX.open("clock"); await w(400);
    document.querySelector(".win[data-app=clock] [data-v=tm]").click(); await w(100);
    const fa = document.querySelector(".win[data-app=clock] .tmr-add"); fa.n.value = "Eggs"; fa.h.value = 0; fa.m.value = 0; fa.s.value = 2; fa.requestSubmit(); await w(100);
    const listed = /Eggs/.test(document.querySelector(".win[data-app=clock] .tmr-list").textContent);
    NX.closeAll(); const o = NX.alarms.ring; let rang = ""; NX.alarms.ring = (x) => { rang = x.name; }; await w(3500); NX.alarms.ring = o;
    const ok = listed && rang === "Eggs: time's up" && !NX.timers.list().find((t) => t.name === "Eggs").on; NX.setData("timers", null); return ok ? true : JSON.stringify([listed, rang]);
  }).then((r) => r === true || (console.log(r), false)), "Clock's timers have names and lengths, and ring with Clock closed");
  // Quick Search: "timer 10 min" starts a timer
  ok(await p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)); NX.closeAll(); NX.setData("timers", []); NX.quickSearch(); await w(300);
    const inp = document.querySelector("#nx-qs input"); if (!inp) return "no input"; inp.value = "timer 10 min"; inp.dispatchEvent(new Event("input", { bubbles: true })); await w(400);
    const b = [...document.querySelectorAll("button, [role=option]")].find((x) => /Start a 10 minute timer/.test(x.textContent)); if (!b) return "no result"; b.click(); await w(200);
    const t = NX.timers.list()[0]; const ok = !!t && t.on && t.len === 600000; NX.setData("timers", null); const q2 = document.querySelector("#nx-qs"); if (q2) q2.remove(); return ok || "timer " + JSON.stringify(t);
  }).then((r) => r === true || (console.log(r), false)), "Quick Search starts a timer from 'timer 10 min'");
  // Quick Search: "remind me to ..." makes a reminder with the right time
  ok(await p.evaluate(() => { const now = Date.now(); const a = NX.parseReminder("remind me to call Sam in 20 minutes"), b = NX.parseReminder("remind me to stretch at 3pm"), c = NX.parseReminder("remind me to buy milk"), d = NX.parseReminder("remind me to pay rent tomorrow at 9:30am");
    return a.text === "Call Sam" && Math.abs(a.when - now - 1200000) < 5000 && b.text === "Stretch" && b.when.getHours() === 15 && c.text === "Buy milk" && !c.when && d.text === "Pay rent" && d.when.getHours() === 9 && d.when.getMinutes() === 30 && d.when.getDate() === new Date(now + 86400000).getDate(); }), "Quick Search understands remind me to ... in 20 minutes, at 3pm, tomorrow at 9:30am");
  ok(await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); NX.closeAll(); NX.setData("todos", []); NX.quickSearch(); await w(300); const inp = document.querySelector("#nx-qs input"); inp.value = "remind me to water plants in 5 min"; inp.dispatchEvent(new Event("input", { bubbles: true })); await w(400); const b = [...document.querySelectorAll("#nx-qs button, #nx-qs [role=option]")].find((x) => /Remind me: Water plants/.test(x.textContent)); if (!b) return false; b.click(); await w(200); const t = NX.data("todos", [])[0]; const q2 = document.querySelector("#nx-qs"); if (q2) q2.remove(); NX.setData("todos", []); return !!t && t.text === "Water plants" && !!t.due; }), "and adds it to Reminders");
  // Paint: Undo and Redo (buttons and Ctrl + Z / Ctrl + Y)
  ok(await p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)); NX.closeAll(); NX.open("paint"); await w(700); const W = NX.wins.get("paint"), T = W.paintTest, cv = W.el.querySelector("canvas");
    T.setCol("#ff0000"); T.fillAt(5, 5); const red = T.pixel(5, 5)[0] > 240;
    W.el.querySelector(".win-body").dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true })); const undone = T.pixel(5, 5).join() === "255,255,255";
    W.el.querySelector(".win-body").dispatchEvent(new KeyboardEvent("keydown", { key: "y", ctrlKey: true, bubbles: true })); const redone = T.pixel(5, 5)[0] > 240 && T.pixel(5, 5)[1] < 20;
    NX.closeAll(); return red && undone && redone ? true : JSON.stringify([red, undone, redone]);
  }).then((r) => r === true || (console.log(r), false)), "Paint undoes and redoes with Ctrl + Z and Ctrl + Y");
  // Rename this PC
  ok(await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); NX.closeAll(); NX.set("pc-name", ""); NX.open("settings", { page: "system" }); await w(400);
    document.querySelector(".win[data-app=settings] [data-pcren]").click(); await w(200); const f = document.querySelector(".win[data-app=settings] .nx-ask-card"); f.querySelector("input").value = "Ada's Laptop!"; f.requestSubmit(); await w(300);
    const shown = document.querySelector(".win[data-app=settings] .s-hero b").textContent; NX.set("pc-name", ""); NX.closeAll(); return shown === "Adas Laptop" && NX.pcName() === "Nebulux PC"; }), "Rename this PC gives the PC a name (letters, numbers and dashes)");
  // Color Picker
  ok(await p.evaluate(async () => { NX.setData("colors", []); NX.colorKeep("#22d3ee"); NX.colorKeep("#7c5cff"); NX.closeAll(); NX.open("colorpick"); await new Promise((r) => setTimeout(r, 400)); const b = document.querySelector(".win[data-app=colorpick]"); const t = b.textContent; const okF = t.includes("#7C5CFF") && t.includes("rgb(124, 92, 255)") && t.includes("hsl(252, 100%, 68%)") && t.includes("Violet"); b.querySelector('[data-h="#22d3ee"]').click(); const okH = b.textContent.includes("rgb(34, 211, 238)"); b.querySelector("[data-copy]").click(); const okC = ((NX.notes || [])[0] || {}).text === "Copied #22D3EE."; NX.closeAll(); return okF && okH && okC ? true : JSON.stringify([okF, okH, okC, t.slice(0, 200), ((NX.notes || [])[0] || {}).text]); }).then((r) => r === true || (console.log(r), false)), "Color Picker shows HEX, RGB and HSL, recent colors, and copies");
  // Calculator > Programmer
  await p.evaluate(() => { NX.closeAll(); NX.open("calculator"); }); await wait(500);
  ok(await p.evaluate(() => { document.querySelector(".win[data-app=calculator] [data-m=prog]").click(); const v = (b) => document.querySelector(".pg-in[data-base='" + b + "']"); const set = (b, x) => { v(b).value = x; v(b).dispatchEvent(new Event("input")); }; set(10, "255"); const a = v(16).value === "FF" && v(8).value === "377" && v(2).value === "11111111"; set(16, "1A"); const b = v(10).value === "26"; document.querySelector("[data-pk=shl]").click(); const c = v(10).value === "52"; set(2, "102"); const d = v(2).classList.contains("bad") && v(10).value === "52"; return a && b && c && d && document.querySelector(".c-keys").hidden; }), "Calculator's Programmer mode shows HEX, DEC, OCT and BIN");
  // Calculator > Graph: functions of x, drawn on the canvas
  ok(await p.evaluate(async () => {
    const w = (ms) => new Promise((r) => setTimeout(r, ms)); NX.closeAll(); NX.setData("calc-graph", ["2x+1", "", ""]); NX.open("calculator"); await w(500);
    document.querySelector(".win[data-app=calculator] [data-m=graph]").click(); await w(300);
    const G = NX.wins.get("calculator").graph, f = G.eval("2x+1"), bad = G.eval("2x+"), sq = G.eval("y = x^2");
    const cv = document.querySelector(".win[data-app=calculator] .gr-plot canvas"), px = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; let lit = 0; for (let k = 3; k < px.length; k += 4) if (px[k]) lit++;
    NX.setData("calc-graph", null); NX.closeAll();
    return f(3) === 7 && bad === false && sq(-3) === 9 && lit > 500;
  }), "Calculator's Graph mode understands 2x+1 and y = x^2 and draws them");
  // Calculator memory: MS, M+, MR
  ok(await p.evaluate(async () => { NX.closeAll(); NX.setData("calc-mem", null); NX.open("calculator"); await new Promise((r) => setTimeout(r, 500)); const k = (x) => document.querySelector('.win[data-app=calculator] [data-k="' + x + '"]').click(); for (const x of ["4", "2", "ms", "c", "8", "m+", "c", "mr"]) k(x); const v = document.querySelector(".win[data-app=calculator] .c-val").textContent; NX.setData("calc-mem", null); NX.closeAll(); return v === "50"; }), "Calculator's memory: MS, M+ and MR");
  // Calculator > Dates
  await p.evaluate(() => { NX.closeAll(); NX.open("calculator"); }); await wait(500);
  ok(await p.evaluate(() => { document.querySelector(".win[data-app=calculator] [data-m=date]").click(); const set = (q, v) => { const i = document.querySelector(q); i.value = v; i.dispatchEvent(new Event("input")); }; set(".cd-a", "2026-11-25"); set(".cd-b", "2026-12-25"); set(".cd-c", "2026-01-30"); set(".cd-n", "30"); return /30 days/.test(document.querySelector(".cd-diff").textContent) && /March 1, 2026/.test(document.querySelector(".cd-sum").textContent); }), "Calculator's Dates counts the days between dates and adds days to a date");
  await p.evaluate(() => NX.closeAll());
  // the Photos desktop widget
  await p.evaluate(async () => { NX.closeAll(); const cv = document.createElement("canvas"); cv.width = 60; cv.height = 40; cv.getContext("2d").fillRect(0, 0, 60, 40); await NX.fs.upload(await NX.folder("Pictures"), "Widget pic.png", await new Promise((r) => cv.toBlob(r, "image/png"))); NX.setPref("deskWidgets", ["photo"]); }); await wait(1500);
  await p.evaluate(() => NX.deskWidgets && NX.deskWidgets()); await wait(300);
  ok(await p.evaluate(() => { const w = document.querySelector("#nx-dwidgets .dw-photo"); return !!w && (!!w.querySelector("img") || /Photos/.test(w.textContent)); }), "the Photos widget shows a picture from Pictures");
  await p.evaluate(() => NX.setPref("deskWidgets", []));
  // Quick Search: define a word (needs the internet; the test only checks it doesn't break without an answer)
  await p.evaluate(() => { NX.closeAll(); NX.quickSearch(); const i = document.querySelector("#nx-qs input"); i.value = "define nebula"; i.dispatchEvent(new Event("input")); }); await wait(2500);
  ok(await p.evaluate(() => { const r = document.querySelector("#nx-qs .qs2-res"); return !!r && /Search Google/.test(r.textContent); }), "Quick Search handles define a word");
  await p.keyboard.press("Escape");
  // Quick Search: time in a city
  await p.evaluate(() => { NX.closeAll(); NX.quickSearch(); const i = document.querySelector("#nx-qs input"); i.value = "time in tokyo"; i.dispatchEvent(new Event("input")); }); await wait(400);
  ok(await p.evaluate(() => /in Tokyo/.test(document.querySelector("#nx-qs .qs2-res").textContent)), "Quick Search tells the time in a city");
  await p.keyboard.press("Escape");
  // lock screen slideshow
  await p.evaluate(() => { NX.closeAll(); NX.setPref("lockPic", "show"); NX.shell.lockKeep(); }); await wait(800);
  const lw0 = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--wall"));
  await p.evaluate(() => NX.lockShowNext()); await wait(400);
  ok(await p.evaluate((w) => getComputedStyle(document.documentElement).getPropertyValue("--wall") !== w, lw0), "the lock screen slideshow moves to the next background");
  await p.keyboard.press("Enter"); await wait(600); { const pw = await p.$("#lock input[type=password]"); if (pw) { await pw.type("nebula1"); await p.keyboard.press("Enter"); } } await p.waitForFunction(() => document.querySelector("#lock").hidden, { timeout: 8000 }).catch(() => {}); await wait(400);
  await p.evaluate(() => NX.setPref("lockPic", "match"));
  // title bar: move a window to a new desktop
  await p.evaluate(() => { NX.closeAll(); NX.open("clock"); }); await wait(500);
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=clock] .titlebar"), r = t.getBoundingClientRect(); t.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 80, clientY: r.y + 10 })); }); await wait(250);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => /Move to a new desktop/.test(b.textContent)).click()); await wait(300);
  ok(await p.evaluate(() => NX.desks.list().length === 2 && NX.wins.get("clock").desk !== NX.desks.current()), "a window can move to a new desktop from its title bar");
  await p.evaluate(() => { const d = NX.desks.list().find((x) => !x.current); NX.closeAll(); if (d) NX.desks.remove(d.id); });
  // Whiteboard: draw a rectangle and a pen line with the mouse, add a sticky note, and it's all kept
  await p.evaluate(() => { NX.closeAll(); NX.setData("wb-board", null); NX.open("whiteboard"); }); await wait(500);
  { const st = await (await p.$(".win[data-app=whiteboard] .wb-stage")).boundingBox(), cx = st.x + st.width / 2, cy = st.y + st.height / 2;
    await p.evaluate(() => document.querySelector(".win[data-app=whiteboard] [data-tool=rect]").click());
    await p.mouse.move(cx - 150, cy - 60); await p.mouse.down(); await p.mouse.move(cx - 40, cy + 30, { steps: 6 }); await p.mouse.up();
    await p.evaluate(() => document.querySelector(".win[data-app=whiteboard] [data-tool=pen]").click());
    await p.mouse.move(cx + 20, cy); await p.mouse.down(); await p.mouse.move(cx + 120, cy + 40, { steps: 8 }); await p.mouse.up();
    await p.evaluate(() => document.querySelector(".win[data-app=whiteboard] [data-tool=note]").click()); await p.mouse.click(cx + 60, cy - 120); await wait(300);
    await p.keyboard.type("Plan the trip"); await p.keyboard.press("Enter"); await wait(300); }
  ok(await p.evaluate(() => { const L = NX.wins.get("whiteboard").wb.items(); return L.length === 3 && L[0].t === "rect" && L[1].t === "pen" && L[2].t === "note" && L[2].s === "Plan the trip" && document.querySelectorAll(".win[data-app=whiteboard] .wb-g [data-i]").length === 3; }), "Whiteboard draws a rectangle and a pen line, and adds a sticky note");
  await wait(600); ok(await p.evaluate(() => (NX.data("wb-board", {}).items || []).length === 3), "and it saves the board by itself");
  await p.evaluate(() => NX.closeAll());
  // Nova Mines: the first click is always safe, right-click flags, and clearing every safe square wins with a best time
  await p.evaluate(() => { NX.closeAll(); NX.setData("mines-lv", "easy"); NX.setData("mines-best-easy", 0); NX.install("mines"); NX.open("mines"); }); await wait(500);
  { const c = await (await p.$(".win[data-app=mines] .mc[data-i='40']")).boundingBox(); await p.mouse.click(c.x + c.width / 2, c.y + c.height / 2); await wait(200); }
  ok(await p.evaluate(() => { const m = NX.wins.get("mines").mines, L = m.cells(); return L.filter((c) => c.m).length === 10 && !L[40].m && L[40].n === 0 && L.filter((c) => c.o).length > 1 && !m.over(); }), "Nova Mines: the first click is safe and opens an empty area");
  { const i = await p.evaluate(() => NX.wins.get("mines").mines.cells().findIndex((c) => !c.o)); const c = await (await p.$(".win[data-app=mines] .mc[data-i='" + i + "']")).boundingBox(); await p.mouse.click(c.x + c.width / 2, c.y + c.height / 2, { button: "right" }); await wait(150);
    ok(await p.evaluate((i) => NX.wins.get("mines").mines.cells()[i].f && document.querySelector(".win[data-app=mines] .mns-left").textContent === "9" && !document.querySelector("#ctx:not([hidden]) button"), i), "right-click puts a flag and the mine count goes down"); }
  await p.evaluate(() => { const m = NX.wins.get("mines").mines; m.cells().forEach((c, i) => { if (c.f) m.flag(i); }); m.cells().forEach((c, i) => { if (!c.m && !c.o) m.press(i); }); }); await wait(200);
  ok(await p.evaluate(() => NX.wins.get("mines").mines.over() && /cleared it/.test(document.querySelector(".win[data-app=mines] .mns-msg").textContent) && NX.data("mines-best-easy", 0) > 0), "opening every safe square wins and keeps a best time");
  await p.evaluate(() => { document.querySelector(".win[data-app=mines] [data-lv=hard]").click(); }); await wait(200);
  ok(await p.evaluate(() => { const m = NX.wins.get("mines").mines; return m.size().join() === "30,16,99" && document.querySelectorAll(".win[data-app=mines] .mc").length === 480 && !m.over(); }), "Hard starts a new 30 by 16 game with 99 mines");
  await p.evaluate(() => { NX.setData("mines-lv", "easy"); NX.closeAll(); });
  // Nova Chess: a click picks a piece and shows its moves, the computer answers, the rules hold (castling, mate)
  await p.evaluate(() => { NX.closeAll(); NX.setData("chess-mode", "cpu0"); NX.install("chess"); NX.open("chess"); }); await wait(500);
  await p.evaluate(() => { const c = NX.wins.get("chess").chess; document.querySelector(".win[data-app=chess] .cq[data-i='" + c.sq("e2") + "']").click(); }); await wait(150);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=chess] .cq.dot").length === 2 && NX.wins.get("chess").chess.legal().length === 20), "Nova Chess: picking a pawn shows its two moves, and there are 20 first moves");
  await p.evaluate(() => { const c = NX.wins.get("chess").chess; document.querySelector(".win[data-app=chess] .cq[data-i='" + c.sq("e4") + "']").click(); }); await wait(1500);
  ok(await p.evaluate(() => { const c = NX.wins.get("chess").chess, S = c.state(); return S.turn === "w" && S.b[c.sq("e4")] === "P" && S.b.filter((x, i) => i < 16 && x === ".").length === 1; }), "the computer answers with a move");
  ok(await p.evaluate(() => { const c = NX.wins.get("chess").chess; document.querySelector(".win[data-app=chess] [data-a=new]").click(); document.querySelector(".win[data-app=chess] [data-m=two]").click();
    for (const [f, t] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) c.move(c.sq(f), c.sq(t)); return /Checkmate! Black wins/.test(c.over()); }), "two players: the quickest checkmate ends the game");
  ok(await p.evaluate(() => { const c = NX.wins.get("chess").chess; document.querySelector(".win[data-app=chess] [data-a=new]").click();
    for (const [f, t] of [["e2", "e4"], ["e7", "e5"], ["g1", "f3"], ["b8", "c6"], ["f1", "c4"], ["g8", "f6"]]) c.move(c.sq(f), c.sq(t)); const okc = c.move(c.sq("e1"), c.sq("g1")), S = c.state(); return okc && S.b[c.sq("g1")] === "K" && S.b[c.sq("f1")] === "R"; }), "castling moves the king and the rook");
  await p.evaluate(() => { NX.setData("chess-mode", "cpu1"); NX.closeAll(); });
  // Star Solitaire: a fair deal, drawing from the stock, a drag to a column, a click to a foundation, Undo, and the finish
  await p.evaluate(() => { NX.closeAll(); NX.setData("sol-draw3", false); NX.install("solitaire"); NX.open("solitaire"); }); await wait(600);
  ok(await p.evaluate(() => { const G = NX.wins.get("solitaire").sol.state(); return G.stock.length === 24 && G.t.every((t, i) => t.length === i + 1 && t[i].up && t.slice(0, i).every((c) => !c.up)) && new Set([...G.stock, ...G.t.flat()].map((c) => c.s + "-" + c.r)).size === 52; }), "Star Solitaire deals 52 different cards: 24 in the stock and 7 columns with the top card up");
  await p.evaluate(() => document.querySelector(".win[data-app=solitaire] .sc[data-p=s]").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1 }))); await wait(150);
  ok(await p.evaluate(() => { const G = NX.wins.get("solitaire").sol.state(); return G.stock.length === 23 && G.waste.length === 1 && G.waste[0].up; }), "a click on the stock turns over a card");
  // set up a known table: a red 7 on column 1 can go on a black 8 in column 2, and an ace goes up by itself on a click
  await p.evaluate(() => { const s = NX.wins.get("solitaire").sol, c = (s, r, up = true) => ({ s, r, up }); s.set({ stock: [], waste: [], f: [[], [], [], []], t: [[c(1, 7)], [c(0, 3, false), c(0, 8)], [c(3, 1)], [], [], [], []] }); }); await wait(150);
  { const a = await (await p.$('.win[data-app=solitaire] .sc[data-p="t:0"]')).boundingBox(), b = await (await p.$('.win[data-app=solitaire] .sc[data-p="t:1"][data-i="1"]')).boundingBox();
    await p.mouse.move(a.x + a.width / 2, a.y + 10); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2, b.y + 30, { steps: 8 }); await p.mouse.up(); await wait(200); }
  ok(await p.evaluate(() => { const G = NX.wins.get("solitaire").sol.state(); return G.t[0].length === 0 && G.t[1].length === 3 && G.t[1][2].r === 7; }), "dragging a red 7 onto a black 8 moves it");
  { const a = await (await p.$('.win[data-app=solitaire] .sc[data-p="t:2"]')).boundingBox(); await p.mouse.click(a.x + a.width / 2, a.y + 10); await wait(200); }
  ok(await p.evaluate(() => { const G = NX.wins.get("solitaire").sol.state(); return G.f.some((f) => f.length === 1 && f[0].r === 1) && !G.t[2].length; }), "a click sends an ace up to a foundation");
  await p.evaluate(() => document.querySelector(".win[data-app=solitaire] [data-a=undo]").click()); await wait(150);
  ok(await p.evaluate(() => NX.wins.get("solitaire").sol.state().t[2].length === 1), "Undo puts it back");
  await p.evaluate(() => { const s = NX.wins.get("solitaire").sol, t = [[], [], [], [], [], [], []]; for (let su = 0; su < 4; su++) for (let r = 13; r >= 1; r--) t[su].push({ s: su, r, up: true }); s.set({ stock: [], waste: [], f: [[], [], [], []], t }); s.finish(); }); await wait(200);
  ok(await p.evaluate(() => NX.wins.get("solitaire").sol.done() && /You won/.test(document.querySelector(".win[data-app=solitaire] .sol-msg").textContent)), "Finish it plays every card up and wins");
  await p.evaluate(() => NX.closeAll());
  // Nova Sudoku: a new puzzle has exactly one answer; a wrong number counts as a mistake; the right numbers solve it
  await p.evaluate(() => { NX.closeAll(); NX.setData("sudoku-lv", "easy"); NX.install("sudoku"); NX.open("sudoku"); }); await wait(1500);
  ok(await p.evaluate(() => { const s = NX.wins.get("sudoku").sudoku, P = s.puzzle(); return P && P.puzzle.filter(Boolean).length >= 40 && s.solutions(P.puzzle) === 1 && P.puzzle.every((v, i) => !v || v === P.sol[i]); }), "Nova Sudoku makes a puzzle with exactly one answer");
  await p.evaluate(() => { const s = NX.wins.get("sudoku").sudoku, P = s.puzzle(), i = P.puzzle.indexOf(0); document.querySelector(".win[data-app=sudoku] .sq[data-i='" + i + "']").click(); }); await wait(100);
  await p.evaluate(() => { const s = NX.wins.get("sudoku").sudoku, P = s.puzzle(), i = P.puzzle.indexOf(0), wrong = P.sol[i] % 9 + 1; document.querySelector(".win[data-app=sudoku] .sdk-pad [data-n='" + wrong + "']").click(); }); await wait(100);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=sudoku] .sdk-mx").textContent === "1" && !!document.querySelector(".win[data-app=sudoku] .sq.bad")), "a number that doesn't fit shows in red and counts as a mistake");
  await p.evaluate(() => { const s = NX.wins.get("sudoku").sudoku, P = s.puzzle(); P.puzzle.forEach((v, i) => { if (!v) { s.pick(i); if (s.grid()[i] !== P.sol[i]) { if (s.grid()[i]) s.put(s.grid()[i]); s.put(P.sol[i]); } } }); }); await wait(150);
  ok(await p.evaluate(() => NX.wins.get("sudoku").sudoku.done() && /Solved in/.test(document.querySelector(".win[data-app=sudoku] .sdk-msg").textContent) && NX.data("sudoku-best-easy", 0) >= 0), "filling in the right numbers solves it");
  await p.evaluate(() => NX.closeAll());
  // Contacts: add someone with a birthday, find them, and their birthday shows in Calendar
  await p.evaluate(() => { NX.closeAll(); NX.setData("contacts", []); NX.open("contacts"); }); await wait(400);
  await p.click(".win[data-app=contacts] [data-a=new]"); await wait(200);
  await p.type(".win[data-app=contacts] [name=first]", "Maya"); await p.type(".win[data-app=contacts] [name=last]", "Lopez"); await p.type(".win[data-app=contacts] [name=phone]", "555-0142");
  await p.evaluate(() => { const i = document.querySelector(".win[data-app=contacts] [name=birthday]"); i.value = "1990-" + String(new Date().getMonth() + 1).padStart(2, "0") + "-15"; });
  await p.click(".win[data-app=contacts] .cts-form [type=submit]"); await wait(200);
  ok(await p.evaluate(() => { const L = NX.data("contacts", []); return L.length === 1 && L[0].first === "Maya" && L[0].phone === "555-0142" && /Maya Lopez/.test(document.querySelector(".win[data-app=contacts] .cts-head h2").textContent) && !!document.querySelector(".win[data-app=contacts] .cts-row.on"); }), "Contacts: a new contact is saved and shown");
  await p.type(".win[data-app=contacts] .cts-q input", "zzz"); await wait(100);
  ok(await p.evaluate(() => !document.querySelector(".win[data-app=contacts] .cts-row") && /No one matches/.test(document.querySelector(".win[data-app=contacts] .cts-list").textContent)), "searching for someone who isn't there shows no one");
  ok(await p.evaluate(() => { const y = new Date().getFullYear(), d = y + "-" + String(new Date().getMonth() + 1).padStart(2, "0") + "-15"; return NX.calEvents().some((e) => e.birthday && e.date === d && /Maya Lopez's birthday/.test(e.title)); }), "their birthday shows up in Calendar");
  await p.evaluate(() => { NX.setData("contacts", []); NX.closeAll(); });
  // Camera effects: pick an effect and the mirror; the preview changes and the choice is kept
  await p.evaluate(() => { NX.closeAll(); NX.setData("cam-fx", "none"); NX.setData("cam-mirror", true); NX.open("camera"); }); await wait(500);
  await p.evaluate(() => { document.querySelector(".win[data-app=camera] .cam-fxb").click(); document.querySelector(".win[data-app=camera] [data-fx=sepia]").click(); document.querySelector(".win[data-app=camera] [data-mirror]").click(); }); await wait(150);
  ok(await p.evaluate(() => { const v = document.querySelector(".win[data-app=camera] video"); return /sepia/.test(v.style.filter) && v.style.transform === "scale(1, 1)" && NX.data("cam-fx") === "sepia" && NX.data("cam-mirror") === false && !document.querySelector(".win[data-app=camera] .cam-fx").hidden; }), "Camera: an effect and the mirror switch change the preview and are kept");
  await p.evaluate(() => { NX.setData("cam-fx", "none"); NX.setData("cam-mirror", true); NX.closeAll(); });
  // Star Spider: 104 cards dealt (54 on the table, 50 in the stock), a run moves, a full king-to-ace run clears
  await p.evaluate(() => { NX.closeAll(); NX.setData("spider-suits", 1); NX.install("spider"); NX.open("spider"); }); await wait(600);
  ok(await p.evaluate(() => { const G = NX.wins.get("spider").spider.state(); return G.stock.length === 50 && G.t.flat().length === 54 && G.t.every((t) => t[t.length - 1].up) && G.t[0].length === 6 && G.t[9].length === 5; }), "Star Spider deals 54 cards in 10 columns and keeps 50 in the stock");
  ok(await p.evaluate(() => { const s = NX.wins.get("spider").spider, c = (r, up = true) => ({ s: 0, r, up }); const run = []; for (let r = 13; r >= 2; r--) run.push(c(r)); s.set({ stock: [], done: [], t: [[c(5, false), ...run], [c(1)], [c(9)], [c(4)], [], [], [], [], [], []] }); const ok1 = s.move(3, 0, 0) === false; const ok2 = s.move(1, 0, 0); const G = s.state(); return ok1 && ok2 && G.done.length === 1 && G.t[0].length === 1 && G.t[0][0].up; }), "a king-to-ace run of one suit clears and the card under it turns up");
  await p.evaluate(() => NX.closeAll());
  // Media Player library: songs from Music (and its album folders), Play all, a new playlist, and a song added to it
  await p.evaluate(async () => { NX.closeAll(); NX.setData("mp-playlists", []); NX.setData("mp-tab", "music"); const mu = await NX.folder("Music"), wav = () => { const n = 800, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, t) => [...t].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0))); w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true); return new Blob([b], { type: "audio/wav" }); };
    await NX.fs.upload(mu, "Morning Song.wav", wav()); const al = (await NX.fs.create(mu, "Space Album", true)).path; await NX.fs.upload(al, "Comet Ride.wav", wav()); await NX.fs.upload(al, "Star Dust.wav", wav()); NX.open("media"); }); await wait(1200);
  ok(await p.evaluate(() => { const t = document.querySelector(".win[data-app=media] .mpl").innerText; return /Comet Ride/.test(t) && /Space Album/.test(t) && /Morning Song/.test(t); }), "Media Player's library lists the songs in Music and its album folders");
  await p.type(".win[data-app=media] .mpl-q input", "star"); await wait(200);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=media] .mpl-row").length === 1), "searching the library narrows it down");
  await p.evaluate(() => { const i = document.querySelector(".win[data-app=media] .mpl-q input"); i.value = ""; i.dispatchEvent(new Event("input")); document.querySelector(".win[data-app=media] [data-tab=lists]").click(); }); await wait(200);
  await p.evaluate(() => document.querySelector(".win[data-app=media] [data-a=plnew]").click()); await wait(300);
  { const inp = await p.$(".win[data-app=media] .nx-ask input"); await inp.click({ clickCount: 3 }); await p.keyboard.type("Road trip"); await p.keyboard.press("Enter"); await wait(300); }
  ok(await p.evaluate(() => { const L = NX.data("mp-playlists", []); return L.length === 1 && L[0].name === "Road trip" && /Road trip/.test(document.querySelector(".win[data-app=media] .mpl-title").textContent); }), "a new playlist is made and opened");
  await p.evaluate(() => document.querySelector(".win[data-app=media] [data-tab=music]").click()); await wait(200);
  await p.evaluate(() => { const b = document.querySelector(".win[data-app=media] .mpl-add"), r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: r.x + 4, clientY: r.y + 4 })); }); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((x) => /Road trip/.test(x.textContent)).click()); await wait(200);
  ok(await p.evaluate(() => NX.data("mp-playlists", [])[0].items.length === 1), "+ adds a song to the playlist");
  await p.evaluate(() => document.querySelector(".win[data-app=media] [data-a=all]").click()); await wait(600);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=media] audio, .win[data-app=media] video") && document.querySelectorAll(".win[data-app=media] .mp-item").length >= 3 && [...document.querySelectorAll(".win[data-app=media] .mp-item")].some((b) => /Comet Ride/.test(b.textContent))), "Play all plays the songs, all of them in Up next");
  await p.evaluate(() => { NX.setData("mp-playlists", []); NX.closeAll(); });
  // Paint layers: a new layer, a box drawn on it, the Background stays white under it, hiding the layer and erasing on it
  await p.evaluate(() => { NX.closeAll(); NX.install("paint"); NX.open("paint"); }); await wait(700);
  await p.evaluate(() => { document.querySelector(".win[data-app=paint] [data-t=layers]").click(); document.querySelector(".win[data-app=paint] [data-l=add]").click(); }); await wait(200);
  ok(await p.evaluate(() => { const t = NX.wins.get("paint").paintTest; return t.layers().length === 2 && t.cur() === 1 && document.querySelectorAll(".win[data-app=paint] .p-wrap canvas").length === 2 && document.querySelectorAll(".win[data-app=paint] .pl-row").length === 2; }), "Paint: Layers adds a new layer and picks it");
  { const r = await (await p.$(".win[data-app=paint] .p-wrap canvas")).boundingBox(); await p.evaluate(() => { const t = NX.wins.get("paint").paintTest; t.setTool("rect"); t.setCol("#ef4444"); });
    await p.mouse.move(r.x + 40, r.y + 40); await p.mouse.down(); await p.mouse.move(r.x + 140, r.y + 120, { steps: 6 }); await p.mouse.up(); await wait(150); }
  ok(await p.evaluate(() => { const t = NX.wins.get("paint").paintTest, top = document.querySelectorAll(".win[data-app=paint] .p-wrap canvas")[1].getContext("2d"), bg = document.querySelectorAll(".win[data-app=paint] .p-wrap canvas")[0].getContext("2d"); return top.getImageData(40, 80, 1, 1).data[3] > 200 && top.getImageData(90, 80, 1, 1).data[3] === 0 && bg.getImageData(40, 80, 1, 1).data.slice(0, 3).join() === "255,255,255"; }), "a box drawn on the new layer stays on it, and the Background under it stays white");
  await p.evaluate(() => { document.querySelector(".win[data-app=paint] .pl-row [data-eye='1']").click(); }); await wait(100);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=paint] .p-wrap canvas")[1].style.visibility === "hidden" && !NX.wins.get("paint").paintTest.layers()[1].show), "the eye hides a layer");
  await p.evaluate(() => { document.querySelector(".win[data-app=paint] .pl-row [data-eye='1']").click(); NX.wins.get("paint").paintTest.setTool("eraser"); }); await wait(100);
  { const r = await (await p.$(".win[data-app=paint] .p-wrap canvas")).boundingBox(); await p.mouse.move(r.x + 40, r.y + 60); await p.mouse.down(); await p.mouse.move(r.x + 40, r.y + 100, { steps: 5 }); await p.mouse.up(); await wait(100); }
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=paint] .p-wrap canvas")[1].getContext("2d").getImageData(40, 80, 1, 1).data[3] === 0), "the eraser on a layer makes it see-through, not white");
  await p.evaluate(() => NX.closeAll());
  // Nebulux Write: type, make a title and bold, save to Documents as a web page, and open it again
  await p.evaluate(() => { NX.closeAll(); NX.setData("write-doc", null); NX.open("write"); }); await wait(500);
  await p.click(".win[data-app=write] .wr-page"); await p.keyboard.type("Trip plan"); await p.evaluate(() => { const s = document.querySelector(".win[data-app=write] [data-sel=block]"); s.value = "h1"; s.dispatchEvent(new Event("change")); });
  await p.keyboard.press("End"); await p.keyboard.press("Enter"); await p.evaluate(() => { const s = document.querySelector(".win[data-app=write] [data-sel=block]"); s.value = "p"; s.dispatchEvent(new Event("change")); });
  await p.click(".win[data-app=write] [data-cmd=bold]"); await p.keyboard.type("Pack the tent"); await p.click(".win[data-app=write] [data-cmd=bold]"); await p.keyboard.type(" and snacks."); await wait(700);
  ok(await p.evaluate(() => { const h = NX.wins.get("write").write.html(); return /<h1[^>]*>Trip plan<\/h1>/i.test(h) && /(<b>|<strong>|font-weight: ?(bold|700))[^]*Pack the tent/i.test(h) && /3 words|6 words|7 words/.test(NX.wins.get("write").write.words()) && (NX.data("write-doc", {}).html || "").includes("Trip plan"); }), "Nebulux Write makes a title and bold text, counts words and keeps the document");
  await p.evaluate(() => document.querySelector(".win[data-app=write] [data-a=save]").click()); await wait(300);
  { const inp = await p.$(".win[data-app=write] .nx-ask input"); await inp.click({ clickCount: 3 }); await p.keyboard.type("Trip plan.html"); await p.keyboard.press("Enter"); await wait(400); }
  ok(await p.evaluate(async () => { const t2 = await NX.fs.read(NX.fs.join(await NX.folder("Documents"), "Trip plan.html")); return /<!DOCTYPE html>/.test(t2) && /Trip plan/.test(t2) && /Pack the tent/.test(t2); }), "Save to Documents writes a web page anyone can open");
  await p.evaluate(async () => { NX.closeAll(); NX.setData("write-doc", null); NX.openFile({ name: "Trip plan.html", path: NX.fs.join(await NX.folder("Documents"), "Trip plan.html"), dir: false }); }); await wait(700);
  ok(await p.evaluate(() => !!NX.wins.get("write") && /Pack the tent/.test(NX.wins.get("write").write.html()) && !/<!DOCTYPE/i.test(NX.wins.get("write").write.html())), "opening the .html file from File Explorer brings it back into Nebulux Write");
  await p.evaluate(() => { const b = document.querySelector("#tb-apps [data-app=write]"), r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 5 })); }); await wait(200);
  ok(await p.evaluate(() => { const t = document.querySelector("#ctx").innerText; document.querySelector("#ctx").hidden = true; return /Recent/i.test(t) && /Trip plan.html/.test(t); }), "Nebulux Write on the taskbar lists its recent documents");
  ok(await p.evaluate(() => { const w = NX.wins.get("write").write; w.find("tent"); const c1 = w.findCount(); w.page.innerHTML += "<p>Tent poles and a tent bag.</p>"; w.find("tent", "camp"); const n = w.replaceAll(); return c1 === "1 of 1" && n === 3 && !/tent/i.test(w.page.innerText) && (w.page.innerText.match(/camp/gi) || []).length === 3; }), "Find and replace finds every match and Replace all changes them");
  await p.evaluate(() => { NX.setData("write-doc", null); NX.closeAll(); });
  // Nebulux Sheets: type numbers and a formula with the keyboard, see the answer, the status bar sum, money format, and CSV
  await p.evaluate(() => { NX.closeAll(); NX.setData("sheet-doc", null); NX.open("sheets"); }); await wait(600);
  await p.evaluate(() => document.querySelector(".win[data-app=sheets] .sh-grid").focus());
  for (const v of ["12", "30", "8"]) { await p.keyboard.type(v); await p.keyboard.press("Enter"); await wait(60); }
  await p.keyboard.type("=SUM(A1:A3)*2"); await p.keyboard.press("Enter"); await wait(150);
  ok(await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; return s.value("A4") === "100" && s.cells().A4 === "=SUM(A1:A3)*2"; }), "Nebulux Sheets: typing numbers and =SUM(A1:A3)*2 gives 100");
  ok(await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; s.set("B1", "=A1/0"); s.set("B2", "=AVERAGE(A1:A3)"); s.set("B3", '=IF(A2>20,"big","small")'); s.set("C1", "=C2"); s.set("C2", "=C1"); return s.value("B1") === "#DIV/0!" && s.value("B2") === "16.6666666667" && s.value("B3") === "big" && s.value("C1") === "#LOOP!"; }), "formulas: AVERAGE, IF, a division by zero and a loop show the right answers and errors");
  await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; s.select(0, 0, 0, 2); }); await wait(100);
  ok(await p.evaluate(() => /Sum 50/.test(NX.wins.get("sheets").sheets.status())), "picking cells shows their sum in the status bar");
  await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; s.select(0, 3); const f = document.querySelector(".win[data-app=sheets] [data-f=nf]"); f.value = "money"; f.dispatchEvent(new Event("change")); }); await wait(100);
  ok(await p.evaluate(() => NX.wins.get("sheets").sheets.value("A4") === "$100.00"), "the money format shows $100.00");
  await p.evaluate(() => { NX.wins.get("sheets").sheets.set("C1", ""); NX.wins.get("sheets").sheets.set("C2", ""); document.querySelector(".win[data-app=sheets] [data-a=save]").click(); }); await wait(300);
  { const inp = await p.$(".win[data-app=sheets] .nx-ask input"); await inp.click({ clickCount: 3 }); await p.keyboard.type("Budget.csv"); await p.keyboard.press("Enter"); await wait(600); }
  ok(await p.evaluate(async () => { const s = await NX.fs.read(NX.fs.join(await NX.folder("Documents"), "Budget.csv")); return /^12,#DIV\/0!/.test(s) && /^\$?100(\.00)?(,|$)/.test(s.split("\n")[3] || ""); }), "Save as CSV writes the values (answers for formulas)");
  await p.evaluate(async () => { NX.closeAll(); NX.setData("sheet-doc", null); NX.openFile({ name: "Budget.csv", path: NX.fs.join(await NX.folder("Documents"), "Budget.csv"), dir: false }); }); await wait(700);
  ok(await p.evaluate(() => !!NX.wins.get("sheets") && NX.wins.get("sheets").sheets.value("A2") === "30"), "opening the .csv from File Explorer brings it into Nebulux Sheets");
  await p.evaluate(() => { NX.setData("sheet-doc", null); NX.closeAll(); });
  // Nebulux Slides: a title slide, a new slide with points, a theme, and presenting with the arrow keys
  await p.evaluate(() => { NX.closeAll(); NX.setData("slides-doc", null); NX.open("slides"); }); await wait(700);
  { const r = await p.evaluate(() => { const q = document.querySelector(".win[data-app=slides] .sl-stage .slph-ctitle").getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); await p.mouse.click(r[0], r[1]); await wait(80); if (!await p.evaluate(() => NX.wins.get("slides").slides.editing())) await p.mouse.click(r[0], r[1]); await wait(80); }
  await p.keyboard.type("Camping trip"); await p.evaluate(() => document.querySelector(".win[data-app=slides] [data-a=add]").click()); await wait(250);
  await p.evaluate(() => { const s = NX.wins.get("slides").slides, e = s.deck().slides[1].els.find((x) => x.ph === "title"); s.startEdit(e.id); }); await wait(80); await p.keyboard.type("What to bring"); await p.keyboard.press("Escape"); await wait(60);
  await p.evaluate(() => { const s = NX.wins.get("slides").slides, e = s.deck().slides[1].els.find((x) => x.ph === "body"); s.startEdit(e.id); }); await wait(80); await p.keyboard.type("Tent"); await p.keyboard.press("Enter"); await p.keyboard.type("Snacks"); await p.keyboard.press("Escape"); await wait(900);
  ok(await p.evaluate(() => { const s = NX.wins.get("slides").slides, d = s.deck(); return d.slides.length === 2 && s.simple(0).title === "Camping trip" && s.simple(1).title === "What to bring" && /Tent\s*\n+\s*Snacks/.test(s.simple(1).body) && document.querySelectorAll(".win[data-app=slides] .sl-th").length === 2 && (NX.data("slides-doc", {}).slides || []).length === 2; }), "Nebulux Slides: a title slide and a slide of points, kept as you type");
  await p.evaluate(() => { NX.wins.get("slides").slides.openSide("design"); document.querySelector('.win[data-app=slides] [data-v="look:ocean"]').click(); }); await wait(150);
  ok(await p.evaluate(() => NX.wins.get("slides").slides.deck().look.id === "ocean" && document.querySelector(".win[data-app=slides] .sl-stage .slp").style.getPropertyValue("--bg") === NX.slides.look("ocean").c.bg), "a theme changes every slide");
  await p.evaluate(() => { NX.wins.get("slides").slides.pick(0); document.querySelector(".win[data-app=slides] [data-a=play]").click(); }); await wait(400);
  await p.keyboard.press("ArrowRight"); await wait(300);
  ok(await p.evaluate(() => { const ov = document.querySelector(".sl-show"); return !!ov && /What to bring/.test(ov.innerText) && /2 \/ 2/.test(ov.innerText) && ov.querySelectorAll(".sl-pg .slp li").length === 2; }), "Present shows the slides full screen and the arrow keys move on");
  await p.keyboard.press("Escape"); await wait(250);
  ok(await p.evaluate(() => !document.querySelector(".sl-show") && NX.wins.get("slides").slides.cur() === 1), "Escape ends the show on the slide you were on");
  ok(await p.evaluate(async () => { const cv = document.createElement("canvas"); cv.width = 20; cv.height = 20; const s = NX.wins.get("slides").slides; await s.setPic(cv.toDataURL("image/png")); await new Promise((r) => setTimeout(r, 150)); const e = s.deck().slides[1].els.find((x) => x.k === "pic"); return !!e && /^pic:/.test(e.src) && !!document.querySelector(".win[data-app=slides] .sl-stage .slpic img"); }), "a picture goes on the slide");
  ok(await p.evaluate(async () => { const s = NX.wins.get("slides").slides; s.addTable(3, 2); s.addChart("bar"); s.add({ k: "box", g: "star5", f: "a3", x: 700, y: 300, w: 90, h: 90, html: "" }); const q = await NX.office.readPptx(new Uint8Array(await (await NX.office.writePptx(s.deck(), "Camping")).arrayBuffer())), k = q.deck.slides[1].els.map((e) => e.k + (e.g || "")); return q.deck.slides.length === 2 && q.deck.look.name === "Ocean" && k.includes("table") && k.includes("chart") && k.includes("boxstar5") && k.includes("pic") && NX.slides.titleOf(q.deck.slides[1]) === "What to bring" && !q.lost.length; }), "a .pptx file keeps the table, the chart, the shape, the picture and the look");
  await p.evaluate(() => { NX.setData("slides-doc", null); NX.closeAll(); });
  // Sheets: insert a row (formulas follow the cells) and sort a column under its header
  await p.evaluate(() => { NX.closeAll(); NX.setData("sheet-doc", null); NX.open("sheets"); }); await wait(500);
  await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; s.set("A1", "Name"); s.set("B1", "Score"); s.set("A2", "Mia"); s.set("B2", "7"); s.set("A3", "Ben"); s.set("B3", "12"); s.set("A4", "Ava"); s.set("B4", "3"); s.set("B5", "=SUM(B2:B4)"); });
  await p.evaluate(() => { const r = NX.wins.get("sheets").sheets.rowHead(2); document.querySelector(".win[data-app=sheets] .sh-grid").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x, clientY: r.y })); }); await wait(150);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((x) => /Insert a row above/.test(x.textContent)).click()); await wait(150);
  ok(await p.evaluate(() => { const s = NX.wins.get("sheets").sheets, c = s.cells(); return c.A4 === "Ben" && !c.A3 && c.B6 === "=SUM(B2:B5)" && s.value("B6") === "22"; }), "Sheets: inserting a row moves the cells down and the formula follows them");
  await p.evaluate(() => NX.wins.get("sheets").sheets.set("B6", ""));
  await p.evaluate(() => { const r = NX.wins.get("sheets").sheets.colHead(1); document.querySelector(".win[data-app=sheets] .sh-grid").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x, clientY: r.y })); }); await wait(150);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((x) => /Sort Z to A by B/.test(x.textContent)).click()); await wait(150);
  ok(await p.evaluate(() => { const c = NX.wins.get("sheets").sheets.cells(); return c.A1 === "Name" && c.A2 === "Ben" && c.B2 === "12" && c.A3 === "Mia" && c.A4 === "Ava"; }), "sorting by a column keeps the header row on top and moves whole rows");
  await p.evaluate(() => { NX.setData("sheet-doc", null); NX.closeAll(); });
  // Sheets charts: picked cells become bars (one series per column, labels from the first column), then a pie
  await p.evaluate(() => { NX.closeAll(); NX.setData("sheet-doc", null); NX.open("sheets"); }); await wait(500);
  await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; s.set("A1", "Item"); s.set("B1", "Cost"); s.set("A2", "Tent"); s.set("B2", "120"); s.set("A3", "Fuel"); s.set("B3", "60"); s.select(0, 0, 1, 2); document.querySelector(".win[data-app=sheets] [data-a=chart]").click(); }); await wait(200);
  ok(await p.evaluate(() => { const c = NX.wins.get("sheets").chart, d = c.data(); return d.labels.join() === "Tent,Fuel" && d.series.length === 1 && d.series[0].name === "Cost" && d.series[0].vals.join() === "120,60" && document.querySelectorAll(".win[data-app=sheets] .sh-chart rect").length === 2; }), "Sheets: Chart draws the picked cells as bars with the right labels");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=sheets] [data-ck=pie]")][0].click()); await wait(100);
  ok(await p.evaluate(() => NX.wins.get("sheets").chart.kind() === "pie" && document.querySelectorAll(".win[data-app=sheets] .sh-chart .sh-chsvg path").length === 2 && /67%/.test(document.querySelector(".win[data-app=sheets] .sh-chart").textContent)), "and as a pie with the share of each");
  await p.evaluate(() => { NX.setData("sheet-doc", null); NX.closeAll(); });
  // Sheets: the fill handle continues 1, 2 into 3, 4, 5 and copies a formula down with its cell names moving; new functions
  await p.evaluate(() => { NX.closeAll(); NX.setData("sheet-doc", null); NX.open("sheets"); }); await wait(500);
  ok(await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; s.set("A1", "1"); s.set("A2", "2"); s.set("B1", "=A1*10"); s.fill(0, 0, 0, 1, 0, 4); s.fill(1, 0, 1, 0, 1, 4); const c = s.cells(); return c.A5 === "5" && c.B5 === "=A5*10" && s.value("B5") === "50"; }), "Sheets: the fill handle continues a number series and moves formulas down");
  ok(await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; s.set("D1", "apple"); s.set("E1", "3"); s.set("D2", "pear"); s.set("E2", "5"); s.set("D3", "apple"); s.set("E3", "4"); s.set("F1", '=SUMIF(D1:D3,"apple",E1:E3)'); s.set("F2", '=COUNTIF(E1:E3,">3")'); s.set("F3", '=VLOOKUP("pear",D1:E3,2,FALSE)'); s.set("F4", "=MEDIAN(E1:E3)"); s.set("F5", '=IFERROR(1/0,"none")'); return s.value("F1") === "7" && s.value("F2") === "2" && s.value("F3") === "5" && s.value("F4") === "4" && s.value("F5") === "none"; }), "SUMIF, COUNTIF, VLOOKUP, MEDIAN and IFERROR work");
  { const a = await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; s.select(1, 4); const b = s.at(1, 4); return { x: b.right - 1, y: b.bottom - 1, h: b.bottom - b.top }; }); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x - 20, a.y + a.h + 4, { steps: 4 }); await p.mouse.move(a.x - 20, a.y + a.h * 2 - 4, { steps: 4 }); await p.mouse.up(); await wait(120); }
  ok(await p.evaluate(() => { const c = NX.wins.get("sheets").sheets.cells(); return c.B6 === "=A6*10" && c.B7 === "=A7*10" && !c.B8; }), "dragging the little square at the corner of the picked cells fills them down");
  await p.evaluate(() => { NX.setData("sheet-doc", null); NX.closeAll(); });
  // Sheets tabs: a second sheet keeps its own cells, and both are kept
  await p.evaluate(() => { NX.closeAll(); NX.setData("sheet-doc", null); NX.open("sheets"); }); await wait(500);
  await p.evaluate(() => { NX.wins.get("sheets").sheets.set("A1", "first"); document.querySelector(".win[data-app=sheets] [data-sadd]").click(); }); await wait(150);
  await p.evaluate(() => NX.wins.get("sheets").sheets.set("A1", "second")); await wait(700);
  ok(await p.evaluate(() => { const s = NX.wins.get("sheets").sheets, B = s.book(), d = NX.data("sheet-doc", {}); return B.length === 2 && B[0].cells.A1 === "first" && B[1].cells.A1 === "second" && B[1].name === "Sheet2" && (d.sheets || []).length === 2 && document.querySelectorAll(".win[data-app=sheets] .sh-tab").length === 2; }), "Sheets: a new sheet tab keeps its own cells, and both are saved");
  await p.evaluate(() => document.querySelector(".win[data-app=sheets] [data-sk='0']").click()); await wait(150);
  ok(await p.evaluate(() => NX.wins.get("sheets").sheets.value("A1") === "first"), "clicking the first tab goes back to its cells");
  await p.evaluate(() => { NX.setData("sheet-doc", null); NX.closeAll(); });
  // Sheets highlights: numbers greater than 10 turn green, and a color scale colors low to high
  await p.evaluate(() => { NX.closeAll(); NX.setData("sheet-doc", null); NX.open("sheets"); }); await wait(500);
  ok(await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; ["5", "12", "30"].forEach((v, k) => s.set("A" + (k + 1), v)); s.select(0, 0, 0, 2); s.addRuleNow("gt", 10); const a = s.bg("A1"), b2 = s.bg("A2"); s.set("B1", "1"); s.set("B2", "50"); s.set("B3", "100"); s.select(1, 0, 1, 2); s.addRuleNow("scale"); return !a && /187, 247, 208|bbf7d0/.test(b2) && s.bg("B1") !== s.bg("B3") && !!s.bg("B2") && NX.data("sheet-doc", null) !== undefined; }), "Sheets: highlight rules color numbers greater than 10, and a color scale colors low to high");
  await p.evaluate(() => { NX.setData("sheet-doc", null); NX.closeAll(); });
  // File Explorer: right-click New spreadsheet makes the file in that folder and opens it in Nebulux Sheets
  await p.evaluate(async () => { NX.closeAll(); NX.setData("sheet-doc", null); NX.open("files", { path: await NX.folder("Documents") }); }); await wait(700);
  await p.evaluate(() => { const l = document.querySelector(".win[data-app=files] .fx-list"), r = l.getBoundingClientRect(); l.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.right - 20, clientY: r.bottom - 20 })); }); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((x) => x.textContent.trim() === "Spreadsheet").click()); await wait(300);
  { const inp = await p.$(".win[data-app=files] .nx-ask input"); await inp.click({ clickCount: 3 }); await p.keyboard.type("Chores.xlsx"); await p.keyboard.press("Enter"); await p.waitForFunction(() => /Chores/.test((document.querySelector(".win[data-app=sheets] .sh-name") || {}).textContent || ""), { timeout: 6000 }).catch(() => {}); }
  ok(await p.evaluate(async () => (await NX.fs.list(await NX.folder("Documents"))).entries.some((e) => e.name === "Chores.xlsx") && !!NX.wins.get("sheets") && /Chores.xlsx/.test(document.querySelector(".win[data-app=sheets] .sh-name").textContent)), "File Explorer's New spreadsheet makes the file and opens it in Nebulux Sheets");
  await p.evaluate(() => { NX.setData("sheet-doc", null); NX.closeAll(); });
  // the desktop's right-click menu makes a new presentation on the desktop and opens it in Nebulux Slides
  await p.evaluate(() => { NX.closeAll(); NX.setData("slides-doc", null); const d = document.getElementById("desktop"); d.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 700, clientY: 300 })); }); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((x) => x.textContent.trim() === "Presentation").click()); await wait(300);
  { const inp = await p.$("#desktop .nx-ask input"); await inp.click({ clickCount: 3 }); await p.keyboard.type("Pitch.pptx"); await p.keyboard.press("Enter"); await p.waitForFunction(() => /Pitch/.test((document.querySelector(".win[data-app=slides] .sh-name") || {}).textContent || ""), { timeout: 6000 }).catch(() => {}); }
  ok(await p.evaluate(async () => (await NX.fs.list(await NX.folder("Desktop"))).entries.some((e) => e.name === "Pitch.pptx") && !!NX.wins.get("slides")), "the desktop's New presentation makes the file on the desktop and opens Nebulux Slides");
  ok(await p.evaluate(async () => (await NX.docFiles(/\.(pptx|slides)$/i)).some((x) => x.name === "Pitch.pptx" && x.where === "Desktop") && /Pitch\.pptx/.test(document.querySelector(".win[data-app=slides] .sh-name").textContent)), "presentations on the desktop are found too, and the name shows in the app");
  await p.evaluate(() => { NX.setData("slides-doc", null); NX.closeAll(); });
  // Default apps: Settings > Apps picks Nebulux Write for text files, and a .txt opens there
  await p.evaluate(() => { NX.closeAll(); NX.setData("write-doc", null); NX.setData("default-apps", {}); NX.open("settings", { page: "apps" }); }); await wait(600); // (a letter that's kept and was never saved would be asked about first: tests/keepsafe.cjs)
  await p.evaluate(() => { const s = document.querySelector(".win[data-app=settings] select[data-defapp=txt]"); s.value = "write"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await wait(100);
  await p.evaluate(async () => { NX.closeAll(); const d = await NX.folder("Documents"), r = await NX.fs.create(d, "Note.txt", false); await NX.fs.write(r.path, "Hello there"); NX.openFile({ name: "Note.txt", path: r.path, dir: false }); }); await wait(700);
  ok(await p.evaluate(() => NX.data("default-apps", {}).txt === "write" && !!NX.wins.get("write") && /Hello there/.test(NX.wins.get("write").write.page.innerText)), "Default apps: picking Nebulux Write for text files opens a .txt in it");
  await p.evaluate(() => { NX.setData("default-apps", {}); NX.setData("write-doc", null); NX.closeAll(); });
  // templates: New in Sheets offers the Monthly budget, and its formulas work out the totals
  await p.evaluate(() => { NX.closeAll(); NX.setData("sheet-doc", null); NX.open("sheets"); }); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=sheets] [data-a=new]").click()); await wait(200);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=sheets] .tp-card").length === 10 && document.querySelectorAll(".win[data-app=sheets] .tp-sh table").length >= 1), "Sheets: New shows Blank and nine templates with pictures of them");
  await p.evaluate(() => document.querySelector(".win[data-app=sheets] [data-tp=budget]").click()); await wait(200);
  ok(await p.evaluate(() => { const s = NX.wins.get("sheets").sheets; return s.value("B6") === "$2,550.00" && s.value("B15") === "$1,850.00" && s.value("B17") === "$700.00" && !document.querySelector(".win[data-app=sheets] .tp-pop"); }), "the Monthly budget template fills in and adds up");
  await p.evaluate(() => { NX.setData("sheet-doc", null); NX.closeAll(); NX.setData("slides-doc", null); NX.open("slides"); }); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=slides] [data-a=file]").click()); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((x) => x.textContent.trim() === "New").click()); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=slides] [data-tp=project]").click()); await wait(250);
  ok(await p.evaluate(() => { const s = NX.wins.get("slides").slides, d = s.deck(); return d.slides.length === 6 && d.look.id === "ocean" && s.simple(1).title === "The question" && document.querySelectorAll(".win[data-app=slides] .sl-th").length === 6; }), "Slides: the School project template makes six slides");
  await p.evaluate(() => { NX.setData("slides-doc", null); NX.closeAll(); });
  // Nebulux Code: a new JavaScript file, colors, a closing bracket, Run with console.log
  await p.evaluate(() => { NX.closeAll(); NX.setData("code-tabs", null); NX.open("code"); }); await wait(600);
  ok(await p.evaluate(() => { const c = NX.wins.get("code").code; return c.tabs()[0].name === "index.html" && /c-tag/.test(c.hl()) && /c-attr|c-str/.test(c.hl()); }), "Nebulux Code opens with a starter web page in color");
  await p.evaluate(() => { const L = NX.wins.get("code").code.tabs(); });
  await p.evaluate(() => { const b2 = document.querySelector(".win[data-app=code] [data-a=newtab]"); b2.click(); }); await wait(250);
  { const inp = await p.$(".win[data-app=code] .nx-ask input"); await inp.click({ clickCount: 3 }); await p.keyboard.type("hello.js"); await p.keyboard.press("Enter"); await wait(250); }
  await p.focus(".win[data-app=code] .cd-ta"); await p.keyboard.type("const n = 2 * 21;"); await p.keyboard.press("Enter"); await p.keyboard.type("console.log(\"answer\", n"); await wait(200);
  ok(await p.evaluate(() => { const c = NX.wins.get("code").code; return /\)$/.test(c.ta.value.trim()) && /c-kw">const/.test(c.hl()) && /c-num">2/.test(c.hl()) && c.tabs()[c.cur()].name === "hello.js"; }), "typing JavaScript gets colors and the bracket closes itself");
  await p.evaluate(() => document.querySelector(".win[data-app=code] [data-a=run]").click()); await wait(1200);
  ok(await p.evaluate(() => /answer 42/.test(NX.wins.get("code").code.console())), "Run runs the JavaScript and shows console.log");
  await p.evaluate(() => { NX.setData("code-tabs", null); NX.closeAll(); });
  // Photos albums: a new album from a picture, then the album shows only that picture
  await p.evaluate(async () => { NX.closeAll(); NX.setData("photo-albums", []); const pics = await NX.folder("Pictures"); for (const n of ["Beach.png", "Forest.png"]) { const cv = document.createElement("canvas"); cv.width = 30; cv.height = 20; cv.getContext("2d").fillRect(0, 0, 30, 20); await NX.fs.upload(pics, n, await new Promise((ok) => cv.toBlob(ok, "image/png"))); } NX.open("photos"); }); await wait(900);
  await p.evaluate(() => { const t2 = [...document.querySelectorAll(".win[data-app=photos] .ph-tile")].find((x) => /Beach/.test(x.title)); t2.click(); }); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=photos] .ph-addalb").click()); await wait(150);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((x) => /New album/.test(x.textContent)).click()); await wait(250);
  { const inp = await p.$(".win[data-app=photos] .nx-ask input"); await inp.click({ clickCount: 3 }); await p.keyboard.type("Summer"); await p.keyboard.press("Enter"); await wait(250); }
  ok(await p.evaluate(() => { const L = NX.data("photo-albums", []); return L.length === 1 && L[0].name === "Summer" && L[0].paths.length === 1 && /Beach/.test(L[0].paths[0]); }), "Photos: Add to album makes a new album with the picture");
  await p.evaluate(() => NX.wins.get("photos").albums.open(NX.data("photo-albums", [])[0].id)); await wait(500);
  ok(await p.evaluate(() => { const t2 = [...document.querySelectorAll(".win[data-app=photos] .ph-tile")]; return t2.length === 1 && /Beach/.test(t2[0].title); }), "the album shows only its pictures");
  await p.evaluate(() => { NX.setData("photo-albums", []); NX.closeAll(); });
  // Nebulux Clips: a short video made in the test opens, the timeline sets where the clip starts and ends, and Save makes a new video
  const clipPath = await p.evaluate(async () => { NX.closeAll(); const cv = document.createElement("canvas"); cv.width = 64; cv.height = 48; const g = cv.getContext("2d"), st = cv.captureStream(15), rec = new MediaRecorder(st, { mimeType: "video/webm" }), parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data); let k = 0; const iv = setInterval(() => { g.fillStyle = "hsl(" + (k++ * 20) + ",80%,50%)"; g.fillRect(0, 0, 64, 48); }, 60); rec.start(200); await new Promise((r) => setTimeout(r, 2200)); rec.stop(); await new Promise((r) => (rec.onstop = r)); clearInterval(iv); const r2 = await NX.fs.upload(await NX.folder("Videos"), "Test video.webm", new Blob(parts, { type: "video/webm" })); return r2.path; });
  await p.evaluate((pth) => NX.open("clips", { path: pth }), clipPath); await wait(1800);
  ok(await p.evaluate(() => { const c = NX.wins.get("clips").clips; return c.dur() > 1 && !document.querySelector(".win[data-app=clips] .vc-ed").hidden; }), "Nebulux Clips opens a video and shows its timeline");
  await p.evaluate(() => NX.wins.get("clips").clips.setRange(250, 750)); await wait(100);
  ok(await p.evaluate(() => /to/.test(NX.wins.get("clips").clips.times()) && /clip 0:01|clip 0:00/.test(NX.wins.get("clips").clips.times())), "the timeline sets where the clip starts and ends");
  await p.evaluate(() => { NX.wins.get("clips").clips.save({ h: 480 }); }); await wait(3500);
  await p.evaluate(() => document.querySelector(".win[data-app=clips] [data-a=frame]").click()); // (waits until the picture is there: it takes 0.2 s, but a busy computer once needed more than the 0.8 s this waited)
  for (let k = 0; k < 40 && !(await p.evaluate(() => !!NX.wins.get("clips").lastFrame)); k++) await wait(200);
  ok(await p.evaluate(async () => { const w = NX.wins.get("clips"); return !!w.lastFrame && (await NX.fs.list(await NX.folder("Pictures"))).entries.some((e) => e.name === w.lastFrame); }), "Save frame saves the picture on screen to Pictures");
  ok(await p.evaluate(async () => { const w = NX.wins.get("clips"); return !!w.lastClip && w.lastClip.size > 0 && (await NX.fs.list(await NX.folder("Videos"))).entries.some((e) => e.name === "Clip of Test video.webm"); }), "Save clip makes a new video in Videos");
  await p.evaluate(() => NX.closeAll());
  // Nebulux Notes: a new note with a checklist, ticking a line off, pinning it, and search
  await p.evaluate(() => { NX.closeAll(); NX.setData("notebook", null); NX.open("notebook"); }); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=notebook] .nb-lh [data-a=new]").click()); await wait(200);
  await p.keyboard.type("Groceries"); await p.keyboard.press("Enter"); await p.evaluate(() => document.querySelector(".win[data-app=notebook] [data-c=check]").click()); await p.keyboard.type("Eggs"); await p.keyboard.press("Enter"); await p.keyboard.type("Milk"); await wait(600);
  ok(await p.evaluate(() => { const D = NX.data("notebook", {}), n = (D.notes || []).find((x) => /Groceries/.test(x.html)); return !!n && /nb-check/.test(n.html) && /Eggs/.test(n.html) && /Milk/.test(n.html) && /Groceries/.test(document.querySelector(".win[data-app=notebook] .nb-n.on").textContent); }), "Nebulux Notes: a new note with a checklist is saved and listed by its first line");
  await p.evaluate(() => { const li = document.querySelector(".win[data-app=notebook] .nb-page .nb-check li"), r = li.getBoundingClientRect(); li.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: r.left + 8, clientY: r.top + 8 })); document.querySelector(".win[data-app=notebook] [data-a=pin]").click(); }); await wait(500);
  ok(await p.evaluate(() => { const n = NX.data("notebook", {}).notes.find((x) => /Groceries/.test(x.html)); return /class="done"/.test(n.html) && n.pinned === true; }), "a click on the circle ticks a line off, and the note can be pinned");
  await p.type(".win[data-app=notebook] .nb-q input", "milk"); await wait(150);
  ok(await p.evaluate(() => { const L = document.querySelectorAll(".win[data-app=notebook] .nb-n"); return L.length === 1 && /Groceries/.test(L[0].textContent); }), "search finds the note by what's inside it");
  await p.evaluate(() => { NX.setData("notebook", null); NX.closeAll(); });
  // Nebulux Vault: make a vault, save a password, lock it; the right master password opens it, a wrong one doesn't, and what's stored is encrypted
  await p.evaluate(() => { NX.closeAll(); NX.setData("vault-box", null); NX.open("vault"); }); await wait(500);
  await p.type(".win[data-app=vault] .vt-p1", "Nebula-Key-2027"); await p.type(".win[data-app=vault] .vt-p2", "Nebula-Key-2027"); await p.keyboard.press("Enter"); await wait(1500);
  ok(await p.evaluate(() => NX.wins.get("vault").vault.unlocked() && !!document.querySelector(".win[data-app=vault] .vt-side")), "Nebulux Vault: a vault is made with a master password");
  await p.evaluate(() => document.querySelector(".win[data-app=vault] [data-a=add]").click()); await wait(150);
  await p.type(".win[data-app=vault] [name=site]", "Nebulux AI"); await p.type(".win[data-app=vault] [name=user]", "ada@example.com"); await p.evaluate(() => document.querySelector(".win[data-app=vault] .vt-edit [type=submit]").click()); await wait(800);
  ok(await p.evaluate(() => { const box = NX.data("vault-box", {}), raw = JSON.stringify(box); return NX.wins.get("vault").vault.items().length === 1 && NX.wins.get("vault").vault.items()[0].pass.length === 16 && !raw.includes("ada@example.com") && !raw.includes("Nebulux AI"); }), "a password is saved, with a strong one made for it, and the stored vault is encrypted");
  await p.evaluate(() => NX.wins.get("vault").vault.lock()); await wait(150);
  await p.type(".win[data-app=vault] .vt-p1", "wrong password"); await p.keyboard.press("Enter"); await wait(1500);
  ok(await p.evaluate(() => !NX.wins.get("vault").vault.unlocked() && /isn't the master password/.test(document.querySelector(".win[data-app=vault] .vt-err").textContent)), "a wrong master password doesn't open it");
  await p.evaluate(() => { document.querySelector(".win[data-app=vault] .vt-p1").value = ""; }); await p.type(".win[data-app=vault] .vt-p1", "Nebula-Key-2027"); await p.keyboard.press("Enter"); await wait(1500);
  ok(await p.evaluate(() => NX.wins.get("vault").vault.unlocked() && NX.wins.get("vault").vault.items()[0].user === "ada@example.com"), "the right one opens it with the password still there");
  ok(await p.evaluate(() => { const v = NX.wins.get("vault").vault, csv = "name,url,username,password,note\r\nExample,https://www.example.com/login,ada,Sup3r-Secret!,\r\n,https://mail.test.org/,ada@test.org,\"pa,ss\"\"word\",work\r\n"; const n = v.importCsv(csv), n2 = v.importCsv(csv), L = v.items(); return n === 2 && n2 === 0 && L.some((x) => x.site === "Example" && x.pass === "Sup3r-Secret!") && L.some((x) => x.site === "mail.test.org" && x.pass === 'pa,ss"word'); }), "Vault imports passwords exported from a browser (.csv), and not twice");
  await p.evaluate(() => { NX.setData("vault-box", null); NX.closeAll(); });
  // live wallpapers: Settings > Personalization turns on the aurora (a canvas behind the icons), and Off takes it away
  await p.evaluate(() => { NX.closeAll(); NX.setPref("liveWall", "off"); NX.open("settings", { page: "personal" }); }); await wait(600);
  await p.evaluate(() => { const s2 = document.querySelector(".win[data-app=settings] select[data-livewall]"); s2.value = "aurora"; s2.dispatchEvent(new Event("change", { bubbles: true })); }); await wait(400);
  ok(await p.evaluate(() => { const c = document.getElementById("nx-live"); return NX.prefs().liveWall === "aurora" && !!c && c.parentElement.id === "desktop" && NX.liveWall.running(); }), "Live wallpaper: the aurora runs on the desktop");
  await p.evaluate(() => NX.setPref("liveWall", "off")); await wait(200);
  ok(await p.evaluate(() => !document.getElementById("nx-live")), "and Off takes it away");
  await p.evaluate(() => NX.closeAll());
  // Contacts: importing a vCard adds the people in it (with phone, email and birthday), and importing it again adds no one twice
  ok(await p.evaluate(() => { NX.setData("contacts", []); const v = "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Lopez;Maya;;;\r\nFN:Maya Lopez\r\nTEL;TYPE=CELL:555-0142\r\nEMAIL:maya@example.com\r\nBDAY:1990-12-15\r\nEND:VCARD\r\nBEGIN:VCARD\r\nVERSION:3.0\r\nFN:Sam Okafor\r\nTEL:555 0199\r\nEND:VCARD\r\n"; const n1 = NX.importVcf(v), n2 = NX.importVcf(v), L = NX.data("contacts", []); NX.setData("contacts", []); return n1 === 2 && n2 === 0 && L.length === 2 && L[0].first === "Maya" && L[0].phone === "555-0142" && L[0].birthday === "1990-12-15" && L[1].last === "Okafor"; }), "Contacts: importing a vCard adds the people in it, and not twice");
  // Calendar: an .ics from another calendar app adds its events (a weekly one keeps repeating), and exporting writes them back out
  ok(await p.evaluate(() => { NX.setData("events", []); const ics = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nDTSTART:20261210T153000\r\nSUMMARY:Dentist\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20261205\r\nRRULE:FREQ=WEEKLY\r\nSUMMARY:Soccer practice\r\nEND:VEVENT\r\nEND:VCALENDAR"; const n1 = NX.importIcs(ics), n2 = NX.importIcs(ics), E = NX.data("events", []), out = NX.exportIcs(); NX.setData("events", []); return n1 === 2 && n2 === 0 && E[0].date === "2026-12-10" && E[0].time === "15:30" && E[1].repeat === "week" && /SUMMARY:Dentist/.test(out) && /RRULE:FREQ=WEEKLY/.test(out); }), "Calendar: importing an .ics adds its events once, and exporting writes them back");
  // the Notes desktop widget shows pinned notes
  ok(await p.evaluate(async () => { NX.closeAll(); NX.setData("notebook", { folders: [{ id: "f0", name: "Notes" }], notes: [{ id: "a", folder: "f0", html: "<h2>Camping list</h2><p>Tent</p>", pinned: true, t: Date.now() }, { id: "b", folder: "f0", html: "<p>Not pinned</p>", pinned: false, t: Date.now() }] }); const was = NX.prefs().deskWidgets; NX.setPref("deskWidgets", ["notes"]); await new Promise((r) => setTimeout(r, 300)); const w = document.querySelector("#nx-dwidgets [data-dw=notes]"), ok2 = !!w && /Camping list/.test(w.textContent) && !/Not pinned/.test(w.textContent); NX.setPref("deskWidgets", was || []); NX.setData("notebook", null); return ok2; }), "the Notes widget shows your pinned notes on the desktop");
  // Notes: Open in Write turns the note into a document
  await p.evaluate(() => { NX.closeAll(); NX.setData("write-doc", null); NX.setData("notebook", { folders: [{ id: "f0", name: "Notes" }], notes: [{ id: "a", folder: "f0", html: "<h2>Trip plan</h2><p>Leave at 8</p>", pinned: false, t: Date.now() }] }); NX.open("notebook"); }); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=notebook] [data-a=towrite]").click()); await wait(900);
  ok(await p.evaluate(() => !!NX.wins.get("write") && /Trip plan/.test(NX.wins.get("write").write.html()) && /Leave at 8/.test(NX.wins.get("write").write.page.innerText)), "Notes: Open in Write makes the note a document in Nebulux Write");
  await p.evaluate(() => { NX.setData("notebook", null); NX.setData("write-doc", null); NX.closeAll(); });
  // Start search finds people in Contacts and words inside Nebulux Notes
  await p.evaluate(() => { NX.closeAll(); NX.setData("contacts", [{ id: "c1", first: "Maya", last: "Lopez", phone: "555-0142" }]); NX.setData("notebook", { folders: [{ id: "f0", name: "Notes" }], notes: [{ id: "n1", folder: "f0", html: "<h2>Camping list</h2><p>Bring the lantern</p>", pinned: false, t: Date.now() }] }); NX.shell.closeFlyouts(); document.querySelector("#tb-start").click(); }); await wait(300);
  await p.type("#start .sm-search input", "maya"); await wait(300);
  ok(await p.evaluate(() => !!document.querySelector("#start [data-sperson=c1]") && /Maya Lopez/.test(document.querySelector("#start [data-sperson=c1]").textContent)), "Start search finds a person in Contacts");
  await p.evaluate(() => { const i = document.querySelector("#start .sm-search input"); i.value = ""; i.dispatchEvent(new Event("input")); }); await wait(150); await p.type("#start .sm-search input", "lantern"); await wait(300);
  ok(await p.evaluate(() => !!document.querySelector("#start [data-snote=n1]") && /Camping list/.test(document.querySelector("#start [data-snote=n1]").textContent)), "and a word inside a note");
  await p.evaluate(() => { NX.shell.closeFlyouts(); NX.setData("contacts", []); NX.setData("notebook", null); });
  // Terminal: type commands to make a folder, write a file, list, read it back, use history and Tab, and open apps
  await p.evaluate(() => { NX.closeAll(); NX.open("terminal", { easy: true }); }); await wait(600);
  { const typeCmd = async (c) => { await p.type(".win[data-app=terminal] .trm-in", c); await p.keyboard.press("Enter"); await wait(250); };
    await typeCmd("cd Documents"); await typeCmd("mkdir \"Term test\""); await p.type(".win[data-app=terminal] .trm-in", "cd Term"); }
  await p.keyboard.press("Tab"); await wait(250);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=terminal] .trm-in").value === 'cd "Term test/"'), "Terminal: Tab finishes a folder name");
  { const typeCmd = async (c) => { await p.type(".win[data-app=terminal] .trm-in", c); await p.keyboard.press("Enter"); await wait(250); };
    await p.keyboard.press("Enter"); await wait(250); await typeCmd("echo Hello from the terminal > hi.txt"); await typeCmd("echo second line >> hi.txt"); await typeCmd("ls"); await typeCmd("cat hi.txt"); await typeCmd("calc 12*(3+4)"); await typeCmd("nope"); }
  ok(await p.evaluate(async () => { const t = NX.wins.get("terminal").term, txt = t.text(); let file = ""; try { file = await NX.fs.read(NX.fs.join(t.cwd(), "hi.txt")); } catch (e) {} return /Term test$/.test(t.cwd()) && file === "Hello from the terminal\nsecond line" && /hi\.txt/.test(txt) && /\n84\n/.test(txt) && /"nope" isn't a command/.test(txt); }), "Terminal makes a folder, goes into it, writes and reads a file, works out a sum and explains a wrong command");
  await p.keyboard.press("ArrowUp"); await wait(100);
  ok(await p.evaluate(() => document.querySelector(".win[data-app=terminal] .trm-in").value === "nope"), "the Up arrow brings back the last command");
  await p.evaluate(() => (document.querySelector(".win[data-app=terminal] .trm-in").value = "")); await p.type(".win[data-app=terminal] .trm-in", "open settings"); await p.keyboard.press("Enter"); await wait(600);
  ok(await p.evaluate(() => !!NX.wins.get("settings")), "open settings opens the Settings app");
  ok(await p.evaluate(async () => { const o = NX.open; let got = null; NX.open = (id, x) => { got = [id, x && x.url]; return null; }; try { await NX.wins.get("terminal").term.run("open nebuluxai.com"); } finally { NX.open = o; } return got && got[0] === "google" && got[1] === "https://nebuluxai.com"; }), "open nebuluxai.com in the Terminal opens it in Google");
  await p.evaluate(() => NX.closeAll());
  await p.evaluate(async () => { NX.open("files", { path: await NX.folder("Pictures") }); }); await wait(700);
  await p.evaluate(() => { const l = document.querySelector(".win[data-app=files] .fx-list"), r = l.getBoundingClientRect(); l.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.right - 20, clientY: r.bottom - 20 })); }); await wait(250);
  await p.evaluate(() => { const b = [...document.querySelectorAll("#ctx button")].find((x) => /Open in Terminal/.test(x.textContent)); if (b) b.click(); }); await wait(700);
  ok(await p.evaluate(() => { const w = NX.wins.get("terminal"); return !!w && /Pictures$/.test(w.term.cwd()); }), "File Explorer's right-click menu opens the Terminal in that folder");
  await p.evaluate(() => NX.closeAll());
  // Photos: Delete sends the picture to the Recycle Bin
  const delPath = await p.evaluate(async () => { NX.closeAll(); const cv = document.createElement("canvas"); cv.width = 40; cv.height = 30; cv.getContext("2d").fillRect(0, 0, 40, 30); const r = await NX.fs.upload(await NX.folder("Pictures"), "Delete me.png", await new Promise((ok) => cv.toBlob(ok, "image/png"))); NX.open("photos", { path: r.path }); return r.path; }); await wait(800);
  await p.evaluate(() => document.querySelector(".win[data-app=photos] .ph-bar").parentElement.focus()); await p.keyboard.press("+"); await p.keyboard.down("Control"); await p.keyboard.press("r"); await p.keyboard.up("Control"); await wait(150);
  ok(await p.evaluate(() => { const t = [...document.querySelectorAll(".win[data-app=photos] img")].map((i) => i.style.transform).join(" "); return t.includes("scale(1.25)") && t.includes("rotate(90deg)") && !!NX.wins.get("photos"); }), "in Photos, + zooms in and Ctrl + R turns the picture");
  await p.keyboard.press("Delete"); await wait(700);
  ok(await p.evaluate(async (pth) => !(await NX.fs.list(await NX.folder("Pictures"))).entries.some((e) => e.path === pth) && (await NX.fs.trash()).entries.some((e) => /Delete me/.test(e.name)), delPath), "Photos' Delete key sends the picture to the Recycle Bin");
  await p.evaluate(async () => { await NX.fs.emptyTrash(); NX.closeAll(); });
  // File Explorer: Ctrl + Z puts back what was just deleted
  await p.evaluate(async () => { NX.closeAll(); await NX.fs.write((await NX.folder("Documents")) + "/Undo me.txt", "x"); NX.open("files", { place: "Documents" }); }); await wait(900);
  await p.evaluate(() => { const b = [...document.querySelectorAll(".win[data-app=files] .fx-item")].find((x) => /Undo me/.test(x.textContent)); b.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await wait(200);
  await p.focus(".win[data-app=files] .fx-list"); await p.keyboard.press("Delete"); await wait(900);
  const gone = await p.evaluate(() => ![...document.querySelectorAll(".win[data-app=files] .fx-item")].some((x) => /Undo me/.test(x.textContent)));
  await p.keyboard.down("Control"); await p.keyboard.press("KeyZ"); await p.keyboard.up("Control"); await wait(900);
  ok(gone && await p.evaluate(() => [...document.querySelectorAll(".win[data-app=files] .fx-item")].some((x) => /Undo me/.test(x.textContent))), "Ctrl + Z in File Explorer puts back a deleted file");
  await p.evaluate(() => NX.closeAll());
  // Storage Sense empties old things from the Recycle Bin
  ok(await p.evaluate(async () => { await NX.fs.emptyTrash(); const d = await NX.folder("Documents"); await NX.fs.write(d + "/Old.txt", "x"); await NX.fs.remove([d + "/Old.txt"]); NX.setPref("storageSense", true); const kept = await NX.storageSense(); const gone = await NX.storageSense(Date.now() + 31 * 86400000); const left = (await NX.fs.trash()).entries.length; NX.setPref("storageSense", false); return kept === 0 && gone === 1 && left === 0; }), "Storage Sense empties Recycle Bin items older than 30 days, and keeps newer ones");
  // Notepad: F5 puts in the date and time
  await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(500);
  await p.evaluate(() => { const ta = document.querySelector(".win[data-app=notepad] textarea"); ta.value = ""; ta.focus(); }); await p.keyboard.press("F5"); await wait(200);
  ok(await p.evaluate(() => /\d{4}|\d{1,2}\/\d{1,2}/.test(document.querySelector(".win[data-app=notepad] textarea").value)), "F5 in Notepad puts in the date and time");
  await p.evaluate(() => { document.querySelector(".win[data-app=notepad] textarea").value = ""; NX.closeAll(); });
  // Settings > About: Copy the device details
  await p.evaluate(() => { NX.closeAll(); NX.setPref("cliphist", true); NX.setData("clip-history", []); NX.open("settings", { page: "about" }); }); await wait(600);
  await p.evaluate(() => document.querySelector("#s-speccopy").click()); await wait(200);
  ok(await p.evaluate(() => ((NX.clip.list()[0] || {}).t || "").startsWith("Nebulux OS " + NX.version) && /Device name: Nebulux PC/.test((NX.clip.list()[0] || {}).t || "")), "About's Copy copies the device details");
  await p.evaluate(() => { NX.setData("clip-history", []); NX.closeAll(); });
  // battery chart
  ok(await p.evaluate(() => { const n = Date.now(); NX.set("batt-log", [{ t: n - 7200000, p: 80, c: false }, { t: n - 3600000, p: 60, c: true }]); return /<svg/.test(NX.battChart()) && /#22c55e/.test(NX.battChart()); }), "the battery chart draws the last 24 hours, with charging times");
  // reopen my apps after signing out and in again
  await p.evaluate(() => { NX.closeAll(); NX.setPref("reopenApps", true); NX.open("clock"); NX.open("calculator"); }); await wait(1500);
  await p.evaluate(() => NX.shell.signOut()); await wait(1200);
  await p.keyboard.press("Enter"); await wait(600); { const pw = await p.$("#lock input[type=password]"); if (pw) { await pw.type("nebula1"); await p.keyboard.press("Enter"); } } await p.waitForFunction(() => document.querySelector("#lock").hidden, { timeout: 8000 }).catch(() => {}); await wait(2600);
  ok(await p.evaluate(() => NX.wins.has("clock") && NX.wins.has("calculator")), "with Reopen my apps on, the apps come back after signing in");
  await p.evaluate(() => { NX.setPref("reopenApps", false); NX.closeAll(); });
  // Quick Search finds words inside text files
  await p.evaluate(async () => { NX.closeAll(); await NX.fs.write((await NX.folder("Documents")) + "/Trip.txt", "Packing list: sunscreen, hiking boots and a zebra hat"); NX.quickSearch(); const i = document.querySelector("#nx-qs input"); i.value = "zebra hat"; i.dispatchEvent(new Event("input")); }); await wait(1200);
  ok(await p.evaluate(() => { const r = document.querySelector("#nx-qs .qs2-res").textContent; return /Inside your files/i.test(r) && /Trip.txt/.test(r); }), "Quick Search finds words inside your text files");
  await p.keyboard.press("Escape");
  // Start: drag a pinned app to move it
  await p.evaluate(() => { NX.closeAll(); NX.setPref("startOrder", []); NX.shell.closeFlyouts(); document.querySelector("#tb-start").click(); }); await wait(400);
  const firstTwo = await p.evaluate(() => { const t = [...document.querySelectorAll("#start .sm-grid .sm-tile")]; const dt = new DataTransfer(); t[3].dispatchEvent(new DragEvent("dragstart", { dataTransfer: dt, bubbles: true })); t[0].dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true })); return t[3].dataset.app; }); await wait(300);
  ok(await p.evaluate((id) => document.querySelector("#start .sm-grid .sm-tile").dataset.app === id && NX.prefs().startOrder[0] === id, firstTwo), "dragging a pinned app in Start moves it");
  // Start: typing a web address offers to open that website first
  await p.evaluate(() => { NX.shell.closeFlyouts(); document.querySelector("#tb-start").click(); }); await wait(300);
  await p.type("#start .sm-search input", "nebuluxai.com"); await wait(200);
  ok(await p.evaluate(() => { const r = document.querySelector("#start .sm-res"); return r && r.dataset.url === "https://nebuluxai.com" && /Open nebuluxai.com/.test(r.textContent) && NX.webAddr("hello world") === "" && NX.webAddr("notes.txt") === ""; }), "Start: a typed web address shows Open nebuluxai.com first");
  await p.evaluate(() => { const i = document.querySelector("#start .sm-search input"); i.value = ""; i.dispatchEvent(new Event("input")); }); await wait(150);
  await p.type("#start .sm-search input", "nebulux arcade"); await wait(200);
  ok(await p.evaluate(() => { const r = document.querySelector("#start .sm-res"); return r && r.dataset.sapp === "arcade" && /Get it from the Nebulux Store/.test(r.textContent); }), "Start: an app you haven't installed shows first, from the Store, before a web search");
  await p.evaluate(() => NX.shell.closeFlyouts());
  // Start folders: drop an app on the middle of another to make a folder, open it, rename it, take an app back out
  await p.evaluate(() => { NX.setPref("startOrder", []); NX.setPref("startFolders", []); NX.shell.closeFlyouts(); document.querySelector("#tb-start").click(); }); await wait(400);
  const pair = await p.evaluate(() => { const t = [...document.querySelectorAll("#start .sm-grid .sm-tile")], r = t[0].getBoundingClientRect(), dt = new DataTransfer(), ids = [t[0].dataset.app, t[2].dataset.app]; t[2].dispatchEvent(new DragEvent("dragstart", { dataTransfer: dt, bubbles: true })); t[0].dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); return ids; }); await wait(300);
  ok(await p.evaluate((ids) => { const first = document.querySelector("#start .sm-grid .sm-tile"), F = NX.prefs().startFolders; return first.classList.contains("sm-fold") && F.length === 1 && F[0].apps.join() === ids.join() && !ids.some((id) => document.querySelector('#start .sm-grid > .sm-tile[data-app="' + id + '"]')); }, pair), "Start: dropping an app on the middle of another makes a folder in its place");
  await p.evaluate(() => document.querySelector("#start .sm-fold").click()); await wait(250);
  { const nm = await p.waitForSelector("#start .sm-fname", { visible: true, timeout: 6000 }).catch(async (e) => { throw new Error(e.message + " " + JSON.stringify(await p.evaluate(() => ({ start: !document.querySelector("#start").hidden, folds: document.querySelectorAll("#start .sm-fold").length, panel: (document.querySelector("#start .sm-fpanel") || {}).outerHTML || "", wins: [...NX.wins.keys()], html: document.querySelector("#start").innerHTML.slice(0, 300) })))); }); await wait(300); await nm.click({ clickCount: 3 }); await p.keyboard.type("Work"); await p.keyboard.press("Enter"); await wait(150); }
  ok(await p.evaluate(() => document.querySelectorAll("#start .sm-fpanel .sm-tile").length === 2 && NX.prefs().startFolders[0].name === "Work"), "the folder opens with its two apps and can be renamed");
  await p.evaluate(() => { const b = document.querySelector("#start .sm-fpanel .sm-tile"), r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 10, clientY: r.y + 10 })); }); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((x) => /Move out of folder/.test(x.textContent)).click()); await wait(300);
  ok(await p.evaluate((ids) => !NX.prefs().startFolders.length && !document.querySelector("#start .sm-fold") && ids.every((id) => document.querySelector('#start .sm-grid .sm-tile[data-app="' + id + '"]')), pair), "taking one of two apps out ends the folder and both apps are back");
  await p.evaluate(() => { NX.setPref("startOrder", []); NX.setPref("startFolders", []); NX.shell.closeFlyouts(); });
  await p.evaluate(() => { NX.setPref("startOrder", []); NX.shell.closeFlyouts(); });
  // Alt + F4 on the desktop: the Shut down box
  await p.evaluate(() => NX.closeAll()); await wait(300);
  await p.keyboard.down("Alt"); await p.keyboard.press("F4"); await p.keyboard.up("Alt"); await wait(300);
  ok(await p.evaluate(() => { const o = document.querySelector("#nx-sd"); return !!o && /Shut down Nebulux OS/.test(o.textContent) && o.querySelectorAll("option").length === 5; }), "Alt + F4 with nothing open shows the Shut down box");
  await p.keyboard.press("Escape"); await wait(150);
  ok(await p.evaluate(() => !document.querySelector("#nx-sd")), "and Esc closes it");
  // Settings > Accessibility > Text size
  ok(await p.evaluate(async () => { NX.open("settings", { page: "access" }); await new Promise((r) => setTimeout(r, 400)); const b = document.querySelector("[data-tsz='125']"); if (!b) return false; b.click(); await new Promise((r) => setTimeout(r, 200)); const z = getComputedStyle(document.querySelector(".win-body")).zoom; const on = document.querySelector("[data-tsz='125']").classList.contains("on"); NX.setPref("textSize", 100); return on && +z === 1.25 && getComputedStyle(document.documentElement).getPropertyValue("--appzoom").trim() === "1"; }), "Text size makes app windows bigger and goes back");
  // alarm sounds (the test browser is muted)
  ok(await p.evaluate(() => { let n = 0; const o = NX.sounds.play; NX.sounds.play = () => n++; NX.setPref("alarmTone", "chime"); NX.alarmTone(); NX.setPref("alarmTone", "bells"); NX.alarmTone(); NX.sounds.play = o; NX.setPref("alarmTone", "beep"); return n === 2; }), "alarms can ring with Chime or Bells");
  // Peek and Shake
  if (W > 700) {
    await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); NX.open("calculator"); NX.open("clock"); }); await wait(700);
    const sd = await p.evaluate(() => { const r = document.querySelector("#tb-showdesk").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.move(sd.x, sd.y); await wait(800);
    ok(await p.evaluate(() => document.querySelector("#desktop").classList.contains("nx-peek") && +getComputedStyle(document.querySelector(".win")).opacity < 0.5), "resting on the far right of the taskbar peeks at the desktop");
    await p.mouse.move(600, 300); await wait(300);
    ok(await p.evaluate(() => !document.querySelector("#desktop").classList.contains("nx-peek")), "and the windows come back when the pointer leaves");
    const tb = await p.evaluate(() => { const r = document.querySelector(".win[data-app=clock] .wt-name").getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; });
    await p.mouse.move(tb.x, tb.y); await p.mouse.down();
    for (let k = 0; k < 6; k++) { await p.mouse.move(tb.x + (k % 2 ? -60 : 60), tb.y, { steps: 3 }); await wait(40); }
    await p.mouse.up(); await wait(500);
    ok(await p.evaluate(() => [...NX.wins.values()].filter((w) => !w.min).map((w) => w.id).join() === "clock"), "shaking a window minimizes the others");
    await p.evaluate(() => NX.closeAll());
  }
  // jump lists: right-click Notepad on the taskbar for its recent files
  await p.evaluate(async () => { NX.closeAll(); const d = await NX.folder("Documents"); await NX.fs.write(d + "/Jump list.txt", "hi"); NX.setData("recent-files", [{ name: "Jump list.txt", path: d + "/Jump list.txt", kind: "text", at: Date.now() }, { name: "Pic.png", path: "/x/Pic.png", kind: "image", at: Date.now() }]); NX.open("notepad"); }); await wait(600);
  await p.evaluate(() => { const b = document.querySelector('.tb-app[data-app="notepad"]'); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: r.x + 10, clientY: r.y })); }); await wait(300);
  ok(await p.evaluate(() => { const m = document.querySelector("#ctx"); return !m.hidden && /Recent/.test(m.textContent) && /Jump list.txt/.test(m.textContent) && !/Pic.png/.test(m.textContent); }), "right-clicking Notepad on the taskbar lists its recent files");
  await p.evaluate(() => { [...document.querySelectorAll("#ctx button")].find((b) => /Jump list/.test(b.textContent)).click(); }); await wait(600);
  ok(await p.evaluate(() => /hi/.test(document.querySelector(".win[data-app=notepad] textarea").value)), "and opens one with a click");
  await p.evaluate(() => { NX.setData("recent-files", []); NX.closeAll(); });
  // Corners and Glass
  await p.evaluate(() => { NX.setPref("corners40", "square"); NX.setPref("glass", "solid"); }); await wait(200);
  ok(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--r-win").trim() === "4px" && document.documentElement.dataset.glass === "solid"), "Square corners and solid glass apply");
  await p.evaluate(() => { NX.setPref("corners40", "round"); NX.setPref("glass", "frosted"); });
  // Accessibility: the large mouse pointer
  await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "access" }); }); await wait(700);
  await p.evaluate(() => { const t = document.querySelector(".win[data-app=settings] [data-pref=bigcursor]"); t.checked = true; t.dispatchEvent(new Event("change", { bubbles: true })); }); await wait(300);
  ok(await p.evaluate(async () => { if (!document.documentElement.classList.contains("bigcursor")) return false; const c = getComputedStyle(document.body).cursor, m = c.match(/url\("([^"]+)"\)/); if (!m) return false; const i = new Image(); i.src = m[1]; await i.decode(); return i.naturalWidth === 48; }), "Large mouse pointer gives a bigger pointer");
  await p.evaluate(() => { NX.setPref("bigcursor", false); NX.closeAll(); });
  // Auto mode: light by day, dark at night
  await p.evaluate(() => { NX.open("settings", { page: "personal" }); }); await wait(700);
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=settings] [data-theme=auto]")][0].click()); await wait(300);
  ok(await p.evaluate(() => { const h = new Date().getHours(), want = h >= 7 && h < 19 ? "light" : "dark"; return NX.prefs().themeAuto === true && NX.prefs().theme === want && document.documentElement.dataset.theme === want; }), "Auto mode picks light by day and dark at night");
  await p.evaluate(() => [...document.querySelectorAll(".win[data-app=settings] [data-theme=dark]")][0].click()); await wait(300);
  ok(await p.evaluate(() => NX.prefs().themeAuto === false && NX.prefs().theme === "dark"), "and choosing Dark turns Auto off");
  // Nebulux Maps (4.8.1): the map draws, zooms and moves; search, saved places and directions (made-up answers from the map services)
  await p.evaluate(() => { NX.closeAll(); window.__f0 = window.fetch; window.fetch = async (u, o) => { u = String(u);
    if (u.includes("photon.komoot.io")) { const q = decodeURIComponent(u.match(/[?&]q=([^&]*)/)[1]).toLowerCase(); const L = { pizza: [[-87.62, 41.89, "Pizza Place", "Chicago"], [-87.65, 41.92, "Pizza Two", "Chicago"]], "navy pier": [[-87.6051, 41.8917, "Navy Pier", "Chicago"]], "willis tower": [[-87.6359, 41.8789, "Willis Tower", "Chicago"]] }[q] || [];
      return new Response(JSON.stringify({ features: L.map(([lo, la, n, c]) => ({ geometry: { coordinates: [lo, la] }, properties: { name: n, city: c, country: "United States" } })) })); }
    if (u.includes("routing.openstreetmap.de")) return new Response(JSON.stringify({ code: "Ok", routes: [{ duration: 600, distance: 3200, geometry: { coordinates: [[-87.6359, 41.8789], [-87.62, 41.885], [-87.6051, 41.8917]] }, legs: [{ steps: [{ maneuver: { type: "depart", modifier: "east", location: [-87.6359, 41.8789] }, name: "W Adams St", distance: 1200 }, { maneuver: { type: "turn", modifier: "left", location: [-87.62, 41.885] }, name: "N Michigan Ave", distance: 2000 }, { maneuver: { type: "arrive", modifier: "right", location: [-87.6051, 41.8917] }, name: "", distance: 0 }] }] }] }));
    return window.__f0(u, o); };
    NX.setData("maps-view", { lat: 41.88, lon: -87.63, z: 12 }); NX.setData("maps-fav", []); NX.open("maps"); });
  await wait(900);
  ok(await p.evaluate(() => { const m = NX.wins.get("maps").maps; return m.tiles() >= 4 && document.querySelectorAll(".win[data-app=maps] .mp-tile").length === m.tiles() && Math.abs(m.view().lat - 41.88) < 1e-6; }), "Nebulux Maps opens where you left it and draws the map");
  ok(await p.evaluate(() => { const m = NX.wins.get("maps").maps; m.zoom(1); const a = m.toPx(41.88, -87.63); return m.view().z === 13 && Math.abs(a.x - document.querySelector(".win[data-app=maps] .mp-map").clientWidth / 2) < 2; }), "it zooms in with the middle staying put");
  const mb = await p.evaluate(() => { const r = document.querySelector(".win[data-app=maps] .mp-map").getBoundingClientRect(); return { x: r.left + r.width * 0.75, y: r.top + r.height * 0.7 }; });
  const lon0 = await p.evaluate(() => NX.wins.get("maps").maps.view().lon);
  await p.mouse.move(mb.x, mb.y); await p.mouse.down(); await p.mouse.move(mb.x - 150, mb.y, { steps: 6 }); await p.mouse.up();
  ok(await p.evaluate((l0) => NX.wins.get("maps").maps.view().lon > l0 + 0.01, lon0), "dragging the map moves it");
  await p.click(".win[data-app=maps] .mp-find input"); await p.keyboard.type("pizza"); await p.keyboard.press("Enter"); await wait(400);
  ok(await p.evaluate(() => document.querySelectorAll(".win[data-app=maps] .mp-res .mp-r").length === 2), "searching shows the places found");
  await p.click(".win[data-app=maps] .mp-res .mp-r"); await wait(300);
  ok(await p.evaluate(() => { const c = document.querySelector(".win[data-app=maps] .mp-card"); return !c.hidden && /Pizza Place/.test(c.textContent) && !!document.querySelector(".win[data-app=maps] .mp-pin.main"); }), "picking one shows it with a pin");
  await p.click(".win[data-app=maps] .mp-card [data-c=fav]"); await wait(200);
  ok(await p.evaluate(() => NX.data("maps-fav", []).length === 1 && /Pizza Place/.test(document.querySelector(".win[data-app=maps] .mp-favs").textContent)), "Save keeps it in Saved places");
  await p.evaluate(() => NX.wins.get("maps").maps.route("Willis Tower", "Navy Pier", "foot")); await wait(300);
  ok(await p.evaluate(() => { const w = document.querySelector(".win[data-app=maps]"), s = w.querySelector(".mp-sum").textContent, L = [...w.querySelectorAll(".mp-steps li")].map((x) => x.textContent); return /10 min/.test(s) && /walking/.test(s) && L.length === 3 && /Head east on W Adams St/.test(L[0]) && /Turn left onto N Michigan Ave/.test(L[1]) && /arrived/.test(L[2]) && w.querySelector(".mp-line").getAttribute("points").split(" ").length === 3; }), "directions show the time, each turn, and the route on the map");
  ok(await p.evaluate(() => { NX.wins.get("maps").maps.search("41.8917, -87.6051"); return /41\.89170/.test(document.querySelector(".win[data-app=maps] .mp-card").textContent); }), "typing coordinates goes right there");
  await shot("maps");
  await p.evaluate(() => { window.fetch = window.__f0; NX.closeAll(); }); await wait(200);
  ok(await p.evaluate(() => { const v = NX.data("maps-view", null); return !!v && v.z >= 13; }), "and Maps remembers the view for next time");

  // Nebulux Backup (4.8.1): back up, change things, restore with Add or Replace
  await p.evaluate(() => { NX.setData("contacts", [{ id: "c9", first: "Rosa", last: "Park" }]); NX.setPref("bkTest", "one"); });
  const bkPath = await p.evaluate(() => NX.backupNow(false));
  ok(await p.evaluate(async (bp) => { const j = NX.backupRead(await NX.fs.read(bp)); return /Backups/.test(bp) && j.data.contacts[0].first === "Rosa" && j.prefs.bkTest === "one" && NX.data("backup-last").path === bp; }, bkPath), "Nebulux Backup saves every app's data and setting to Documents > Backups");
  await p.evaluate(() => { NX.setData("contacts", []); NX.setPref("bkTest", "two"); NX.setData("bk-other", 5); });
  ok(await p.evaluate(async (bp) => { NX.backupApply(NX.backupRead(await NX.fs.read(bp)), "merge"); return NX.data("contacts")[0].first === "Rosa" && NX.prefs().bkTest === "one" && NX.data("bk-other") === 5; }, bkPath), "restoring with Add brings things back and keeps the rest");
  ok(await p.evaluate(async (bp) => { NX.backupApply(NX.backupRead(await NX.fs.read(bp)), "replace"); return NX.data("bk-other", null) === null && NX.data("contacts")[0].first === "Rosa"; }, bkPath), "and Replace puts it back exactly as it was");
  ok(await p.evaluate(() => { try { NX.backupRead("{\"hello\":1}"); return false; } catch (e) { return /isn't a Nebulux backup/.test(e.message); } }), "a file that isn't a backup is refused");
  await p.evaluate(() => NX.open("backup")); await wait(800);
  ok(await p.evaluate(() => { const w = document.querySelector(".win[data-app=backup]"); return /Last backed up/.test(w.textContent) && w.querySelectorAll(".bk-f [data-r]").length >= 1; }), "the Backup app shows the last backup and lists it to restore");
  await shot("backup");
  await p.evaluate(() => { NX.closeAll(); NX.setData("contacts", []); }); await wait(200);

  // Read aloud in Nebulux Write and Notes (4.8.1)
  await p.evaluate(() => NX.open("write")); await wait(600);
  ok(await p.evaluate(() => { const w = NX.wins.get("write"), b = w.el.querySelector(".wr-tools [data-ra]"); if (!b) return false; let said = ""; const ss = window.speechSynthesis, o = ss.speak; ss.cancel(); ss.speak = (u) => { said = u.text; }; w.el.querySelector(".wr-page").innerHTML = "<p>Hello from Write</p>"; getSelection().removeAllRanges(); b.click(); ss.speak = o; return /Hello from Write/.test(said); }), "Read aloud in Nebulux Write reads the page");
  await p.evaluate(() => { NX.closeAll(); NX.open("notebook"); }); await wait(600);
  ok(await p.evaluate(() => !!NX.wins.get("notebook").el.querySelector(".nb-bar [data-ra]")), "and Nebulux Notes has Read aloud too");
  await p.evaluate(() => NX.closeAll()); await wait(200);
  ok(!errs.length, "no page errors " + errs.join(" | "));
  console.log(failed ? failed + " failed" : "all passed"); process.exitCode = failed ? 1 : 0;
  await c.close(); b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
