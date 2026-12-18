// App history (5.0.2): system/helper/appuse.js against a pretend /proc and battery, in plain node.
// node tests/appuse.cjs
"use strict";
const fs = require("fs"), os = require("os"), path = require("path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nx-appuse-")), proc = path.join(dir, "proc"), power = path.join(dir, "power"), file = path.join(dir, "appuse.json");
let fails = 0; const ok = (c, m, x) => { console.log((c ? "ok   " : "FAIL ") + m + (c || x === undefined ? "" : " " + JSON.stringify(x))); if (!c) fails++; };
// a program: its name, parent, processor ticks (100 a second), start time and command line
const put = (pid, comm, ppid, ticks, start, cmd) => { const d = path.join(proc, String(pid)); fs.mkdirSync(d, { recursive: true }); const half = Math.floor(ticks / 2);
  fs.writeFileSync(path.join(d, "stat"), `${pid} (${comm}) S ${ppid} ${pid} ${pid} 0 -1 4194560 100 0 0 0 ${half} ${ticks - half} 0 0 20 0 1 0 ${start} 1000 100`);
  fs.writeFileSync(path.join(d, "cmdline"), cmd.split(" ").join("\0") + "\0"); };
const gone = (pid) => fs.rmSync(path.join(proc, String(pid)), { recursive: true, force: true });
const battery = (st) => { fs.mkdirSync(path.join(power, "BAT0"), { recursive: true }); fs.writeFileSync(path.join(power, "BAT0", "type"), "Battery\n"); fs.writeFileSync(path.join(power, "BAT0", "status"), st + "\n"); fs.mkdirSync(path.join(power, "AC"), { recursive: true }); fs.writeFileSync(path.join(power, "AC", "type"), "Mains\n"); };

(async () => {
  battery("Charging");
  put(100, "chromium", 1, 1000, 50, "/usr/lib/chromium/chromium --class=NebuluxShell --app=http://127.0.0.1:7777/");
  put(101, "chromium", 100, 500, 51, "/usr/lib/chromium/chromium --type=zygote");
  put(102, "chromium", 101, 3000, 52, "/usr/lib/chromium/chromium --type=renderer");
  put(200, "chromium", 1, 100, 60, "/usr/lib/chromium/chromium --user-data-dir=/home/n/.config/nebulux-apps/youtube --app=https://www.youtube.com/");
  put(201, "chromium", 200, 100, 61, "/usr/lib/chromium/chromium --type=gpu-process");
  put(300, "vlc", 1, 50, 70, "/usr/bin/vlc movie.mkv");
  put(400, "node", 1, 10, 40, "node /usr/local/lib/nebulux/nebulux-helper.js /usr/local/share/nebulux");
  const api = {}; require("../system/helper/appuse.js")({ api, FAKE: false, proc, power, file, manual: true });
  ok(typeof api["GET /appuse"] === "function" && typeof api.appuseSample === "function", "App history answers on GET /appuse");
  api.appuseSample(); let r = await api["GET /appuse"](); ok(r.hours.length === 0, "the first look only learns what is already running (nothing counted yet)", r.hours);
  // a minute later: the shell's page used 6 s, YouTube's graphics 2 s, VLC 1 s, and a new program started and used 0.5 s
  put(102, "chromium", 101, 3600, 52, "/usr/lib/chromium/chromium --type=renderer");
  put(201, "chromium", 200, 300, 61, "/usr/lib/chromium/chromium --type=gpu-process");
  put(300, "vlc", 1, 150, 70, "/usr/bin/vlc movie.mkv");
  put(500, "gimp-2.10", 1, 50, 900, "/usr/bin/gimp-2.10");
  api.appuseSample(); r = await api["GET /appuse"](); const H = r.hours[r.hours.length - 1];
  ok(r.hours.length === 1 && H.h === Math.floor(Date.now() / 3600000) * 3600000, "it adds up by the hour", r.hours);
  ok(H.a.shell === 6, "a page inside Nebulux OS counts for Nebulux OS (its parent's parent)", H.a);
  ok(H.a["w:youtube"] === 2, "a web app's graphics helper counts for that web app", H.a);
  ok(H.a["p:vlc"] === 1, "a Linux app counts under its own name", H.a);
  ok(H.a["p:gimp-2.10"] === 0.5, "a program that started since the last look counts all of its time", H.a);
  ok(!H.b || !Object.keys(H.b).length, "nothing counts as on battery while it's charging", H.b);
  // a program ended and its number was used again by a new one: only the new one's time counts
  gone(300); put(300, "steam", 1, 40, 950, "/usr/bin/steam");
  battery("Discharging"); put(100, "chromium", 1, 1200, 50, "/usr/lib/chromium/chromium --class=NebuluxShell --app=http://127.0.0.1:7777/");
  api.appuseSample(); r = await api["GET /appuse"](); const H2 = r.hours[r.hours.length - 1];
  ok(H2.a["p:steam"] === 0.4 && H2.a["p:vlc"] === 1, "a reused program number isn't mixed up with the one before", H2.a);
  ok(H2.a.shell === 8 && H2.b.shell === 2 && H2.bm === 1, "on battery it's counted twice: in all and in on battery", H2);
  // it's saved on the way out and read back next time
  process.emit("exit"); const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  ok(saved.hours.length === 1 && saved.hours[0].a.shell === 8, "it's kept on the computer and survives a restart", saved);
  const api2 = {}; require("../system/helper/appuse.js")({ api: api2, FAKE: false, proc, power, file, manual: true });
  ok((await api2["GET /appuse"]()).hours[0].a["w:youtube"] === 2, "a new start reads it back");
  await api2["POST /appuse/clear"](); ok((await api2["GET /appuse"]()).hours.length === 0 && JSON.parse(fs.readFileSync(file, "utf8")).hours.length === 0, "Clear forgets it");
  // 8 days of hours are cut to the last 7
  const many = []; for (let i = 0; i < 200; i++) many.push({ h: 3600000 * (i + 1), a: { shell: 1 }, b: {} });
  fs.writeFileSync(file, JSON.stringify({ hours: many })); const api3 = {}; require("../system/helper/appuse.js")({ api: api3, FAKE: false, proc, power, file, manual: true });
  put(102, "chromium", 101, 4000, 52, "/usr/lib/chromium/chromium --type=renderer"); api3.appuseSample(); put(102, "chromium", 101, 4100, 52, "/usr/lib/chromium/chromium --type=renderer"); api3.appuseSample();
  ok((await api3["GET /appuse"]()).hours.length === 168, "only the last 7 days are kept");
  const f = {}; require("../system/helper/appuse.js")({ api: f, FAKE: true, manual: true }); const fh = (await f["GET /appuse"]()).hours;
  ok(fh.length > 50 && fh.some((x) => x.a["w:youtube"]) && fh.some((x) => x.bm), "the test helper has a made-up week", fh.length);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(fails ? fails + " failed" : "all ok"); process.exitCode = fails ? 1 : 0;
})();
