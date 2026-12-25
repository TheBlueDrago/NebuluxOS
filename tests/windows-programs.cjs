// Windows programs: the helper sets up Wine, opens .exe files, installs two real programs (7-Zip and Notepad++), lists them for Start and
// opens them from there. Several at once, from a USB drive that's plugged in later, after a restart of the helper, and after a set-up that
// was cut off (5.1). In the end Settings > Apps lists them, and takes them off again with their own uninstallers (5.2). Cloud only (.github/workflows/exe.yml), on the cloud's own Linux or on Debian 12, like the USB (tests/windows-debian.sh).
const { api, run, wait, until, ok, bad } = require("./real-helper.cjs"), fs = require("fs"), path = require("path"), os = require("os"), HOME = os.homedir(), D = path.join(HOME, "Downloads"), V = path.join(HOME, ".var/app/org.winehq.Wine/data"), C = path.join(V, "wine/drive_c");
let A = api; const shot = (n) => run("scrot", ["-o", "out/" + n + ".png"]), secs = (t) => ((Date.now() - t) / 1000).toFixed(1) + " s";
const others = async () => (await A["POST /native/running"]({ apps: {} })).others, open = (f) => A["POST /wine/open"]({ path: path.join(D, f) }), show = (re, s = 60) => until(async () => (await others()).find((o) => o.exe && re.test(o.name + " " + o.cls)), s), close = (o) => A["POST /native/close"]({ wm: o.key });
const sh = async (c) => (await run("bash", ["-c", c], 60000)).out.trim(), boxes = async () => +(await sh("flatpak ps --columns=application | grep -c Wine")), servers = async () => +(await sh("pgrep -c wineserver"));
const click = async (name, x, y) => { const id = (await sh("xdotool search --onlyvisible --name '" + name + "' | tail -1")); if (id) await run("xdotool", ["windowactivate", id, "mousemove", "--sync", "--window", id, String(x), String(y), "sleep", "0.3", "click", "1"]); return id; };
const classes = () => { let t = ""; try { t = fs.readFileSync(path.join(V, "wine/system.reg"), "utf8"); } catch (e) { return 0; } return (t.match(/^\[Software\\\\Classes\\\\CLSID\\\\\{[0-9a-f-]+\}\]/gim) || []).length * (/\{00021401-0000-0000-c000-000000000046\}/i.test(t) ? 1 : 0); };
const again = () => { for (const k of Object.keys(require.cache)) if (/system[\\/]helper[\\/]/.test(k)) delete require.cache[k]; const B = {}; require("../system/helper/more.js")({ api: B, run, FAKE: false }); return B; }; // a helper that was started again
const quit = async () => { for (let k = 0; k < 4; k++) { for (const o of (await others()).filter((x) => x.exe)) await close(o); await wait(1200); if (!(await others()).some((x) => x.exe)) break; await run("xdotool", ["key", "Return"]); } };
(async () => {
  ok(!(await A["GET /wine"]()).ready, "Wine isn't there before it's set up");
  let t = Date.now(); await A["POST /wine/setup"]();
  const j = await until(async () => { const r = await A["GET /wine"](); return r.ready && r.prepared ? { state: "done" } : r.job && r.job.state === "failed" ? r.job : null; }, 1200);
  if (!ok(j && j.state === "done", "Windows programs are set up (" + secs(t) + ") " + ((j && j.msg) || ""))) process.exit(1);
  const n0 = classes(); ok(n0 > 500, "Wine's own settings are complete before anything opens (" + n0 + " parts of Windows known)");
  ok(await until(async () => !(await boxes()) && !(await servers()), 20), "and nothing of it keeps running");
  let opened = ""; A["POST /browser/open"] = async (b) => { opened = b.url; return { ok: true }; };
  // a link and a folder that an app in its own box opens come to Nebulux OS
  await run("flatpak", ["run", "--user", "--command=xdg-open", "org.winehq.Wine", "https://example.com/from-an-app"], 30000); ok(await until(async () => opened === "https://example.com/from-an-app", 15), "a web link in a real app opens in Nebulux OS's browser: " + opened);
  await run("flatpak", ["run", "--user", "--command=xdg-open", "org.winehq.Wine", path.join(HOME, "Documents")], 30000); const fo = await until(async () => ((await A["POST /native/running"]({ apps: {} })).open || [])[0], 15); ok(fo && fo.dir && fo.name === "Documents", "a folder a real app opens shows in File Explorer: " + JSON.stringify(fo));
  // two at once, the second while the first is open
  t = Date.now(); await open("Hello 64.exe"); let w = await show(/hello 64/i); const first = secs(t); await shot("Hello-64-exe"); ok(w && w.name === "Hello Nebulux", "Hello 64.exe opens (" + first + "), with a place on the taskbar: " + JSON.stringify(w));
  t = Date.now(); const r32 = await open("Hello 32.exe"); w = await show(/hello 32/i); await shot("Hello-32-exe"); ok(w && w.key === r32.wm, "Hello 32.exe opens next to it (" + secs(t) + ")"); ok(await show(/hello 64/i, 2), "and the first one is still there");
  ok((await boxes()) === 1 && (await servers()) === 1, "all in one box, with one Wine server: " + (await boxes()) + ", " + (await servers()));
  for (const n of ["hello 64", "hello 32"]) { const o = await show(new RegExp(n, "i"), 2); await close(o); ok(await until(async () => !(await others()).some((x) => x.key === o.key), 10), n + " closes from the taskbar"); }
  fs.mkdirSync(path.join(HOME, ".config", "secret"), { recursive: true }); fs.writeFileSync(path.join(HOME, ".config", "secret", "a.txt"), "x");
  ok(!(await run("flatpak", ["run", "--user", "--command=ls", "org.winehq.Wine", path.join(HOME, ".config", "secret")], 20000)).ok, "Windows programs can't read the web browser's folder");
  for (const f of ["7z.exe", "7z.msi", "npp.exe"]) console.log(f, fs.existsSync(path.join(D, f)) ? fs.statSync(path.join(D, f)).size : "missing");
  // a real installer after other programs, clicked through like a person would (up to 5.0 its server had stopped itself by then)
  await open("7z.exe"); w = await show(/7-zip/i, 90); await wait(1500); await shot("7z-setup"); ok(w, "the 7-Zip installer opens"); const in7 = () => fs.existsSync(path.join(C, "Program Files/7-Zip/7zFM.exe"));
  let clicks = 0; while (!in7() && clicks < 3) { clicks++; await click("7-Zip.*Setup", 131, 156); await until(async () => in7(), 12); } await wait(2500); await shot("7z-done"); ok(in7(), "pressing Install installs it (presses: " + clicks + ")");
  // the next installer, while the first one's window is still open
  await open("npp.exe"); w = await show(/npp/i, 90); await wait(2000); await shot("npp-setup"); ok(w, "the Notepad++ installer opens next to it: " + JSON.stringify((await others()).map((x) => x.name)));
  for (let i = 0; i < 9; i++) { await run("xdotool", ["key", "Return"]); await wait(2500); await shot("npp-" + i); }
  await wait(4000); let P = (await A["GET /wine"]()).programs; console.log(JSON.stringify(P.map((x) => [x.name, x.file, x.icon.length])));
  for (const re of [/7-zip/i, /notepad\+\+/i]) { const p = P.find((x) => re.test(x.name)); ok(p && p.icon, "in Start, with its icon: " + (p ? p.name : re)); }
  ok((await servers()) === 1, "the Wine server is still the same one"); await quit();
  const seven = P.find((x) => /7-Zip/.test(x.name)); if (seven) { t = Date.now(); await A["POST /wine/program"]({ file: seven.file }); w = await show(/7zfm/i); await wait(1200); await shot("7z-open"); ok(w, "7-Zip opens from Start (" + secs(t) + "): " + JSON.stringify(w)); }
  // a USB drive that's plugged in while the box is open
  const M = "/media/" + os.userInfo().username, S = M + "/STICK"; console.log(await sh(`dd if=/dev/zero of=/tmp/stick.img bs=1M count=40 status=none; /sbin/mkfs.vfat -n STICK /tmp/stick.img >/dev/null; sudo mkdir -p ${S}; sudo mount -o loop,uid=$(id -u) /tmp/stick.img ${S}; cp "$HOME/Downloads/Read next.exe" ${S}/; echo "from the stick" > ${S}/next.txt; ls ${S}`));
  await A["POST /wine/open"]({ path: S + "/Read next.exe" }); w = await show(/read next/i); await shot("stick"); ok(w && /from the stick/.test(w.name), "a program on a USB drive opens and reads the file next to it: " + (w && w.name)); if (w) { await close(w); await wait(1500); }
  ok(fs.existsSync(S + "/wrote.txt") && /hello/.test(fs.readFileSync(S + "/wrote.txt", "utf8")), "and it can write there"); { const u = await run("sudo", ["umount", S]); ok(u.ok, "the drive can be taken out while other Windows programs are open: " + u.err.trim()); }
  // files that only look like programs
  { const real = fs.readFileSync(path.join(D, "Hello 64.exe")), at = real.readUInt32LE(60), arm = Buffer.from(real), old = Buffer.from(real); arm.writeUInt16LE(0xaa64, at + 4); old.write("NE", at, "latin1"); fs.writeFileSync(path.join(D, "Arm.exe"), arm); fs.writeFileSync(path.join(D, "Old.exe"), old); fs.writeFileSync(path.join(D, "Broken.msi"), "<html>"); fs.writeFileSync(path.join(D, "Half.exe"), real.subarray(0, 40));
    for (const [f, re] of [["Broken.exe", /isn't a Windows program/], ["Half.exe", /only partly downloaded/], ["Broken.msi", /isn't a Windows program/], ["Arm.exe", /ARM chip/], ["Old.exe", /very old/]]) { let m = ""; try { await open(f); } catch (e) { m = e.message; } ok(re.test(m), f + " says what's wrong: " + (m || "(nothing)")); }
    // the right beginning, but the rest never came
    for (const [f, from] of [["Cut.exe", "Hello 64.exe"], ["Cut 7z.exe", "7z.exe"], ["Cut npp.exe", "npp.exe"]]) { const all = fs.readFileSync(path.join(D, from)); let m = ""; fs.writeFileSync(path.join(D, f), all.subarray(0, 3000)); try { await open(f); } catch (e) { m = e.message; } ok(/only partly downloaded/.test(m), f + " (cut off) says what's wrong: " + (m || "(nothing)")); }
    for (const f of ["Hello 64.exe", "Hello 32.exe", "7z.exe", "7z.msi", "npp.exe"]) { const r = await A["POST /wine/check"]({ path: path.join(D, f) }); ok(r.wrong === "", f + " is fine" + (r.wrong ? ", but: " + r.wrong : "")); } }
  // the helper starts again while a program is open: the next one still goes into the same box
  A = again(); await open("Hello 64.exe"); w = await show(/hello 64/i); ok(w && (await boxes()) === 1 && (await servers()) === 1, "after a restart of the helper programs still share one box: " + (await boxes()) + ", " + (await servers())); ok(!seven || (await show(/7zfm/i, 2)), "and the open ones stay open");
  await quit(); t = Date.now(); ok(await until(async () => !(await boxes()) && !(await servers()), 30), "after the last program the box ends by itself (" + secs(t) + ")");
  ok(classes() >= n0, "and the settings are saved completely (" + classes() + ")");
  // two at the very same time, with no box yet
  await Promise.all([open("Hello 64.exe"), open("Hello 32.exe")]); ok((await show(/hello 64/i)) && (await show(/hello 32/i)), "two programs started at the same time both open"); ok((await boxes()) === 1 && (await servers()) === 1, "in one box"); await quit(); await until(async () => !(await boxes()), 30);
  // a set-up from before 5.1 that was cut off half way: shortcuts can't be made, so nothing shows up in Start. It repairs itself
  const reg = path.join(V, "wine/system.reg"); fs.writeFileSync(reg, fs.readFileSync(reg, "utf8").split(/\n(?=\[)/).filter((x) => !/^\[Software\\\\(Wow6432Node\\\\)?Classes\\\\(Wow6432Node\\\\)?CLSID\\\\/i.test(x)).join("\n")); fs.rmSync(path.join(V, "nebulux-ready"), { force: true });
  A = again(); let g = await A["GET /wine"](); ok(classes() === 0 && g.ready && !g.prepared && g.programs.length === P.length, "a damaged set-up is noticed, and the programs stay in Start");
  t = Date.now(); await A["POST /wine/setup"](); ok(await until(async () => (await A["GET /wine"]()).prepared, 400), "it repairs itself (" + secs(t) + ")"); ok(classes() >= n0, "completely (" + classes() + ")");
  t = Date.now(); const np = P.find((x) => /notepad\+\+/i.test(x.name)); if (np) { await A["POST /wine/program"]({ file: np.file }); w = await show(/notepad\+\+/i); await wait(1200); await shot("npp-open"); ok(w, "and Notepad++ opens from Start (" + secs(t) + ")"); }
  await quit(); await until(async () => !(await boxes()), 30);
  // Settings > Display > Scale counts for Windows programs too
  { const sc = require("../system/helper/scale.js")({ HOME, FAKE: false, run }), wide = async (f, re) => { await open(f); const x = await show(re, 90); await wait(1800); const id = ((await run("wmctrl", ["-lx"])).out.split("\n").find((l) => re.test(l)) || "").split(" ")[0], g = (await run("xdotool", ["getwindowgeometry", id])).out, s = ((/Geometry: (\d+)x(\d+)/.exec(g) || [0, 0, 0]).slice(1)).map(Number); await shot("scale-" + sc.read() + "-" + f.replace(/\W/g, "-")); if (x) await close(x); await wait(700); return s; }, R = {};
    for (const s of ["1", "1.5", "2"]) { await sc.set(s); t = Date.now(); R[s] = [await wide("Hello 64.exe", /hello 64/i), await wide("7z.exe", /7z\.exe|7-zip/i), await wide("npp.exe", /npp/i)]; console.log("     at " + s + ": " + JSON.stringify(R[s]) + " " + secs(t)); }
    for (const s of ["1.5", "2"]) ok(R[s].slice(1).every((x, i) => Math.abs(x[0] / R["1"][i + 1][0] / +s - 1) < 0.15), "Windows programs are " + s + " times as big at " + +s * 100 + "%"); await sc.set("1"); const back = await wide("7z.exe", /7z\.exe|7-zip/i); ok(back[0] === R["1"][1][0], "and back at 100%: " + back); }
  await open("7z.msi"); w = await show(/msiexec/i); await wait(2000); await shot("msi"); ok(w, "an .msi installer opens: " + JSON.stringify(w)); await quit();
  // Settings > Apps: what's installed, and taking it off again with its own uninstaller (5.2)
  { const list = async () => { const r = await A["GET /wine"](); return { ...r, one: (re) => r.installed.find((x) => re.test(x.name)) }; }; await until(async () => !(await boxes()), 30); let L = await list(); console.log("     installed: " + JSON.stringify(L.installed.map((x) => [x.key, x.name, x.version, x.publisher, x.size, x.icon.length])) + " in Start: " + JSON.stringify(L.programs.map((x) => [x.name, x.un])));
    const Z = L.one(/7-zip/i), N = L.one(/notepad\+\+/i); ok(Z && Z.version && /Pavlov/.test(Z.publisher) && Z.size > 1e6 && Z.icon, "7-Zip is listed with its version, who made it, its size and its icon"); ok(N && N.version && N.publisher && N.icon, "and Notepad++"); ok(L.installed.length === 2, "and nothing that belongs to Wine itself: " + L.installed.map((x) => x.name));
    ok(Z && N && L.programs.every((x) => x.un === (/7-zip/i.test(x.name) ? Z.key : N.key)), "each program in Start knows what it belongs to");
    for (const [P, re, dir, n] of [[Z, /7-?zip|uninst/i, "Program Files/7-Zip/7zFM.exe", "7-Zip"], [N, /notepad|uninst|un_a|au_/i, "Program Files/Notepad++/notepad++.exe", "Notepad++"]]) { if (!P) continue;
      const had = fs.existsSync(path.join(C, dir)); t = Date.now(); await A["POST /wine/uninstall"]({ key: P.key }); w = await show(re, 60); await wait(1500); await shot("un-" + n.replace(/\W/g, "")); ok(had && w, n + "'s own uninstaller opens (" + secs(t) + "): " + JSON.stringify(w && w.name));
      for (let i = 0; i < 8 && (await list()).one(new RegExp(n.replace(/\+/g, "\\+"), "i")); i++) { await run("xdotool", ["key", "Return"]); await wait(2500); await shot("un-" + n.replace(/\W/g, "") + "-" + i); }
      await quit(); ok(await until(async () => { L = await list(); return !L.one(new RegExp(n.replace(/\+/g, "\\+"), "i")) && !L.programs.some((x) => x.un === P.key || x.name.includes(n)); }, 60), n + " is off the list and out of Start (" + secs(t) + "): " + JSON.stringify([L.installed.map((x) => x.name), L.programs.map((x) => x.name)])); ok(!fs.existsSync(path.join(C, dir)), "and its files are gone"); }
  }
  // updates for the installed apps
  await A["POST /native/update"](); const u = await until(async () => { const r = await A["GET /native/updates"](); return !r.updating ? r : null; }, 600); ok(u && u.result && !u.result.error && u.last > 0, "apps can be updated: " + JSON.stringify(u)); ok((await A["GET /wine"]()).prepared, "and Windows programs stay ready");
  process.exit(bad() ? 1 : 0);
})().catch((e) => { console.log("FAIL stopped: " + e.stack); process.exit(1); });
