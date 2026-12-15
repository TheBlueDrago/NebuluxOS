// Windows programs: the helper sets up Wine, opens .exe files, installs a real program (7-Zip and Notepad++), lists it
// for Start and opens it from there. Cloud only (.github/workflows/exe.yml).
const { api, run, wait, until, ok, bad } = require("./real-helper.cjs"), fs = require("fs"), path = require("path"), HOME = require("os").homedir(), D = path.join(HOME, "Downloads");
const shot = (n) => run("scrot", ["-o", "out/" + n + ".png"]);
const others = async () => (await api["POST /native/running"]({ apps: {} })).others;
(async () => {
  ok(!(await api["GET /wine"]()).ready, "Wine isn't there before it's set up");
  const t = Date.now(); await api["POST /wine/setup"]();
  const j = await until(async () => { const r = await api["GET /wine"](); return r.ready ? { state: "done" } : r.job && r.job.state === "failed" ? r.job : null; }, 900);
  if (!ok(j && j.state === "done", "Windows programs are set up (" + Math.round((Date.now() - t) / 1000) + " s) " + ((j && j.msg) || ""))) process.exit(1);
  let opened = ""; api["POST /browser/open"] = async (b) => { opened = b.url; return { ok: true }; };
  // a link and a folder that an app in its own box opens come to Nebulux OS
  console.log((await run("flatpak", ["run", "--user", "--command=xdg-open", "org.winehq.Wine", "https://example.com/from-an-app"], 30000)).err); ok(await until(async () => opened === "https://example.com/from-an-app", 15), "a web link in a real app opens in Nebulux OS's browser: " + opened);
  await run("flatpak", ["run", "--user", "--command=xdg-open", "org.winehq.Wine", path.join(HOME, "Documents")], 30000); const fo = await until(async () => ((await api["POST /native/running"]({ apps: {} })).open || [])[0], 15); ok(fo && fo.dir && fo.name === "Documents", "a folder a real app opens shows in File Explorer: " + JSON.stringify(fo));
  for (const n of ["Hello 64.exe", "Hello 32.exe"]) {
    const r = await api["POST /wine/open"]({ path: path.join(D, n) }); const w = await until(async () => (await others()).find((o) => o.key === r.wm), 120); await shot(n.replace(/\W/g, "-"));
    ok(w && w.name === "Hello Nebulux" && w.exe, n + " opens, and has a place on the taskbar: " + JSON.stringify(w));
    const c = await api["POST /native/close"]({ wm: r.wm }); ok(await until(async () => !(await others()).some((o) => o.key === r.wm), 10), "and closes from there");
  }
  const cfg = fs.existsSync(path.join(HOME, ".config")); fs.mkdirSync(path.join(HOME, ".config", "secret"), { recursive: true }); fs.writeFileSync(path.join(HOME, ".config", "secret", "a.txt"), "x");
  const see = await run("flatpak", ["run", "--user", "--command=ls", "org.winehq.Wine", path.join(HOME, ".config", "secret")], 20000); ok(!see.ok, "Windows programs can't read the web browser's folder");
  for (const f of ["7z.exe", "7z.msi", "npp.exe"]) console.log(f, fs.existsSync(path.join(D, f)) ? fs.statSync(path.join(D, f)).size : "missing");
  // a real installer, clicked through like a person would
  await api["POST /wine/open"]({ path: path.join(D, "7z.exe") }); let w = await until(async () => (await others()).find((o) => /7-zip/i.test(o.name)), 90); await wait(1500); await shot("7z-setup"); console.log(JSON.stringify(w));
  ok(w, "the 7-Zip installer opens"); const in7 = () => fs.existsSync(path.join(HOME, ".var/app/org.winehq.Wine/data/wine/drive_c/Program Files/7-Zip/7zFM.exe")); let clicks = 0; while (!in7() && clicks < 5) { clicks++; await wait(2500); await run("xdotool", ["mousemove", "--sync", String(612 + clicks * 4), "478"]); await wait(500); await run("xdotool", ["click", "1"]); await wait(8000); } ok(in7(), "pressing Install installs it (presses: " + clicks + ")"); await shot("7z-done"); await run("xdotool", ["key", "Return"]); await wait(3000);
  let P = (await api["GET /wine"]()).programs; console.log(JSON.stringify(P.map((x) => [x.name, x.file, x.icon.length])));
  await api["POST /wine/open"]({ path: path.join(D, "npp.exe") }); w = await until(async () => (await others()).find((o) => /install|notepad|select/i.test(o.name)), 90); await wait(2000); await shot("npp-setup"); console.log(JSON.stringify(await others()));
  for (let i = 0; i < 9; i++) { await run("xdotool", ["key", "Return"]); await wait(2500); await shot("npp-" + i); }
  await wait(6000); P = (await api["GET /wine"]()).programs; console.log(JSON.stringify(P.map((x) => [x.name, x.file, x.icon.length])));
  const M = path.join(HOME, ".var/app/org.winehq.Wine/data/applications"); console.log((await run("find", [M, "-name", "*.desktop"])).out); for (const f of (await run("find", [M, "-name", "*.desktop"])).out.trim().split("\n").slice(0, 4)) if (f) console.log(fs.readFileSync(f, "utf8"));
  console.log((await run("find", [path.join(HOME, "Desktop"), path.join(HOME, ".var/app/org.winehq.Wine/data/wine/drive_c"), "-name", "*.lnk"])).out);
  for (const o of await others()) await api["POST /native/close"]({ wm: o.key }); await wait(3000);
  const seven = P.find((x) => /7-Zip/.test(x.name)); if (ok(seven, "7-Zip is listed for Start, with its icon: " + !!(seven && seven.icon))) { await api["POST /wine/program"]({ file: seven.file }); w = await until(async () => (await others()).find((o) => /7zfm|7-zip/i.test(o.cls + o.name)), 60); await wait(1500); await shot("7z-open"); ok(w, "and opens from Start: " + JSON.stringify(w)); if (w) await api["POST /native/close"]({ wm: w.key }); }
  // the .msi kind
  await api["POST /wine/open"]({ path: path.join(D, "7z.msi") }); w = await until(async () => (await others()).find((o) => /7-zip/i.test(o.name) || /msiexec/.test(o.cls)), 60); await wait(2000); await shot("msi"); ok(w, "an .msi installer opens: " + JSON.stringify(w));
  await api["POST /native/update"]({}); const u = await until(async () => { const r = await api["GET /native/updates"](); return r.updating ? null : r; }, 300); ok(u && u.result && !u.result.error, "apps can be updated: " + JSON.stringify(u));
  process.exit(bad() ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack); process.exit(1); });
