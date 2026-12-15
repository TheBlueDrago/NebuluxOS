// A closer look at Windows programs in the cloud: does an installer take clicks and keys after another program was open?
const { api, run, wait, until } = require("./real-helper.cjs"), fs = require("fs"), path = require("path"), HOME = require("os").homedir(), D = path.join(HOME, "Downloads"), V = path.join(HOME, ".var/app/org.winehq.Wine");
const shot = (n) => run("scrot", ["-o", "out/" + n + ".png"]), sh = async (c) => { const r = await run("bash", ["-c", c], 60000); console.log("$ " + c + "\n" + (r.out + r.err).trim().split("\n").slice(0, 40).join("\n")); };
const others = async () => (await api["POST /native/running"]({ apps: {} })).others, done = () => fs.existsSync(path.join(V, "data/wine/drive_c/Program Files/7-Zip/7zFM.exe"));
(async () => {
  await api["POST /wine/setup"](); await until(async () => (await api["GET /wine"]()).ready, 900);
  const open = async (f, re) => { await api["POST /wine/open"]({ path: path.join(D, f) }); const w = await until(async () => (await others()).find((o) => re.test(o.name + o.cls)), 90); await wait(4000); console.log("ok   " + f + " " + JSON.stringify(w)); return w; };
  const state = () => sh("wmctrl -lGx; xdotool getactivewindow getwindowname; xdotool getmouselocation; ps aux | grep -i '\\.exe' | grep -v grep | awk '{print $2,$3,$8,$11,$12,$13}'");
  const w = await open("Hello 64.exe", /hello/i); await state(); await api["POST /native/close"]({ wm: w.key }); await wait(3000); console.log("ok   closed"); await state();
  await open("7z.exe", /7-zip/i); await state(); await run("xdotool", ["mousemove", "--sync", "620", "478"]); await wait(500); await run("xdotool", ["click", "1"]); await wait(8000); await shot("q1"); console.log("ok   after a click: installed " + done()); await state();
  if (!done()) { await run("xdotool", ["key", "alt+i"]); await wait(6000); console.log("ok   after Alt+I: " + done()); await run("xdotool", ["key", "Return"]); await wait(6000); console.log("ok   after Return: " + done()); await run("xdotool", ["mousemove", "--sync", "640", "312"]); await run("xdotool", ["click", "1"]); await wait(1000); await run("xdotool", ["mousemove", "--sync", "620", "478"]); await wait(500); await run("xdotool", ["mousedown", "1"]); await wait(200); await run("xdotool", ["mouseup", "1"]); await wait(8000); console.log("ok   after the title bar and a slow click: " + done()); await shot("q2"); await state(); }
  process.exit(0);
})();
