// A closer look at Windows programs in the cloud: where Wine keeps its files, and whether clicks and keys arrive.
const { api, run, wait, until } = require("./real-helper.cjs"), fs = require("fs"), path = require("path"), HOME = require("os").homedir(), D = path.join(HOME, "Downloads"), V = path.join(HOME, ".var/app/org.winehq.Wine");
const shot = (n) => run("scrot", ["-o", "out/" + n + ".png"]), sh = async (c) => { const r = await run("bash", ["-c", c], 60000); console.log("$ " + c + "\n" + (r.out + r.err).trim().split("\n").slice(0, 40).join("\n")); };
(async () => {
  await api["POST /wine/setup"](); await until(async () => (await api["GET /wine"]()).ready, 900);
  await api["POST /wine/open"]({ path: path.join(D, "7z.exe") }); await until(async () => /7-Zip/.test((await run("wmctrl", ["-lx"])).out), 90); await wait(4000); await shot("p0"); await sh("wmctrl -lG; xdotool getactivewindow getwindowname; cat /tmp/nebulux-windows-program.log | tail -15; ls " + V + "/data; find " + V + " -maxdepth 4 | head -30");
  await run("xdotool", ["mousemove", "--sync", "620", "478"]); await wait(500); await run("xdotool", ["click", "1"]); await wait(5000); await shot("p1"); await run("xdotool", ["key", "alt+i"]); await wait(5000); await shot("p2"); await run("xdotool", ["key", "Return"]); await wait(8000); await shot("p3");
  await sh("cat /tmp/nebulux-windows-program.log | tail -15; find " + V + " -iname '*7z*' | head; find " + V + " -iname '*.lnk' | head; find " + V + " -type d -iname 'Start Menu' | head; ls -la " + V + "/data/wine/drive_c " + V + "/data/wine/drive_c/users/*");
  await sh("timeout 90 flatpak run --user --env=WINEDEBUG=err+all org.winehq.Wine " + D + "/7z.exe /S 2>&1 | tail -15; find " + V + " -iname '*7z*' | head; find " + V + " -iname '*.lnk' | head"); console.log(JSON.stringify((await api["GET /wine"]()).programs.map((x) => [x.name, x.file, x.exe, x.icon.length])));
  process.exit(0);
})();
