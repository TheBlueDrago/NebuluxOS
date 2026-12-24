// The checks of pop-real.sh: how long one plain window covers the whole screen, looked at about 200 times a second, while the
// windows for messages and the keyboard open: normally, on a very slow computer, and when everything stops at that moment (like sleep).
const puppeteer = require(process.env.PUPPETEER), { execFileSync } = require("child_process"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
const sh = (c) => { try { return execFileSync("bash", ["-c", c], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return (e.stdout || "").trim(); } };
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 5000)) { if (await f()) return true; await wait(60); } return false; };
const link = require("../system/helper/xlink.js")({}), SW = 1366, SH = 768; // (only to look: it hides nothing itself)
const find = (name) => +sh(`xdotool search --name '^Nebulux OS ${name}$' | tail -1`) || 0, box = (id) => { const m = /X=(-?\d+)\nY=(-?\d+)\nWIDTH=(\d+)\nHEIGHT=(\d+)/.exec(sh("xdotool getwindowgeometry --shell " + id)) || []; return m.slice(1).map(Number); };
const active = () => +sh("xdotool getactivewindow");
// one color in nine places far from each other: a plain window as big as the screen (the two dark ones are Nebulux OS itself while it signs in)
let root = 0, looking = true, now = null; const at = [[30, 30], [SW / 2, 30], [SW - 30, 30], [30, SH / 2], [SW / 2, SH / 2 + 40], [SW - 30, SH / 2], [60, SH - 120], [SW / 2, SH - 120], [SW - 60, SH - 120]];
const start = () => (now = { n: 0, all: 0, long: 0, from: 0, colors: {}, gap: 0, last: Date.now() });
const watch = async () => { while (looking) { const L = await Promise.all(at.map(([x, y]) => link.image(root, Math.round(x), Math.round(y), 1, 1))), t = Date.now(), W = now; if (W) { W.n++; W.gap = Math.max(W.gap, t - W.last); const c = L.every((b) => b && b.compare(L[0], 0, 3, 0, 3) === 0) ? "#" + [L[0][2], L[0][1], L[0][0]].map((v) => v.toString(16).padStart(2, "0")).join("") : ""; if (c && !/^#(0b0620|05030c)$/.test(c)) { if (!W.from) W.from = t; else { W.all += t - W.last; W.long = Math.max(W.long, t - W.from); W.colors[c] = (W.colors[c] || 0) + t - W.last; } } else W.from = 0; W.last = t; } await wait(4); } };
const told = (what, W, most) => { console.log("     " + what + ": looked " + W.n + " times (at most " + W.gap + " ms apart), covered " + W.all + " ms in all, " + W.long + " ms at once", JSON.stringify(W.colors)); ok(W.long <= most, what + ": nothing plain covers the screen", W); };
setTimeout(() => { console.log("FAIL it took too long"); process.exit(1); }, 280000).unref();
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null }), p = (await b.pages()).find((x) => /7777/.test(x.url())), errs = []; p.on("pageerror", (e) => errs.push(e.message)); const ev = (f, ...a) => p.evaluate(f, ...a);
  root = parseInt((/Window id: (0x[0-9a-f]+)/.exec(sh("xwininfo -root")) || [])[1], 16); await until(() => link.ok()); const chrome = +sh("pgrep -of 'class=NebuluxShell'"); console.log("     the browser is", chrome, "and the screen", root); watch();
  await until(() => ev(() => !!document.querySelector("#oobe .ob-guestset, #oobe input[name=n]")), 15000); await ev(() => { const g = document.querySelector("#oobe .ob-guestset"); if (g) g.click(); }); await wait(300);
  await p.exposeFunction("__signin", start); await ev(() => document.addEventListener("nx:signin", () => window.__signin())); await require("./setup.cjs")(p, "Ada", "nebula1"); if (!now) start();
  // 1. right after signing in
  ok(await until(() => find("messages"), 15000), "the window for messages opens after signing in"); await wait(2500); let W = now, id = find("messages"); told("signing in", W, 40);
  const right = async (what) => { id = find("messages"); ok(id > 0 && (await until(() => { const g = box(id); return g[2] === 340 && g[3] === 60; }, 4000)), what + ": the window for messages is small", box(id)); ok(id > 0 && active() !== id, what + ": and it doesn't have the keyboard"); }; await right("signing in");
  const H = await ev(() => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" })), post = (u, d) => ev((u, d, h) => fetch("/api" + u, { method: "POST", headers: h, body: JSON.stringify(d) }).then((r) => r.json()), u, d, H);
  const close = async () => { const q = (await b.pages()).find((x) => /pop\.html/.test(x.url())); if (q) await q.close(); await until(() => !find("messages"), 5000); };
  // 2. everything in the browser stops for 2.5 s at that moment, each time a little later
  for (const d of [120, 260, 400, 600, 900]) { await close(); start(); post("/pop/ready", {}).catch(() => {}); await wait(d); process.kill(chrome, "SIGSTOP"); await wait(2500); process.kill(chrome, "SIGCONT"); await until(() => find("messages"), 15000); await wait(1800); told("it stops after " + d + " ms", now, 40); await right("it stops after " + d + " ms"); }
  // 3. a very slow computer: the whole browser gets a tenth of one processor
  sh("sudo mkdir -p /sys/fs/cgroup/nxslow; echo '10000 100000' | sudo tee /sys/fs/cgroup/nxslow/cpu.max; for x in $(pgrep -f 'user-data-dir=/tmp/p'); do echo $x | sudo tee /sys/fs/cgroup/nxslow/cgroup.procs; done"); console.log("     slow:", sh("cat /sys/fs/cgroup/nxslow/cpu.max; wc -l < /sys/fs/cgroup/nxslow/cgroup.procs").replace(/\n/g, ", "));
  await close(); start(); const t0 = Date.now(); post("/pop/ready", {}).catch(() => {}); ok(await until(() => find("messages"), 40000), "it opens on a very slow computer too"); console.log("     after", Date.now() - t0, "ms"); await wait(6000); told("a very slow computer", now, 60); await right("a very slow computer");
  sh("for x in $(cat /sys/fs/cgroup/nxslow/cgroup.procs); do echo $x | sudo tee /sys/fs/cgroup/cgroup.procs; done"); await wait(1500);
  // 4. the keyboard over an app
  sh("(xterm -title app -geometry 70x18+300+100 -e cat >/dev/null 2>&1 &)"); await until(() => +sh("xdotool search --onlyvisible --name '^app$' | tail -1"), 8000); await wait(800); const app = +sh("xdotool search --onlyvisible --name '^app$' | tail -1"); sh("wmctrl -i -a " + app); await wait(400);
  start(); const k = await post("/osk", { on: true, w: 860, h: 300 }); await wait(900); told("the keyboard opens", now, 40); const kb = find("keyboard"), g = box(kb); ok(k.ok && g[2] === 860 && g[3] === 300 && g[1] > 300, "the keyboard has its size and place", [k, g]); const c = await link.image(root, g[0] + 3, g[1] + 3, 1, 1), hex = c ? [c[2], c[1], c[0]].map((v) => v.toString(16).padStart(2, "0")).join("") : ""; ok(/^(1d1230|f1edfb)$/.test(hex), "and it's in front of the app", hex); ok(active() === app, "and the app still has the keyboard", [active(), app, kb]); sh("scrot -o out/keyboard.png");
  await post("/osk", { on: false });
  // 5. a message comes back by itself when its window is gone (or the helper started again)
  await close(); const r1 = await post("/pop", { on: true, kind: "msg", w: 340, h: 60 }); await wait(300); const r2 = await post("/pop", { on: true, kind: "msg", w: 340, h: 60 }); await until(() => find("messages"), 8000); await wait(1800); const r3 = await post("/pop", { on: true, kind: "msg", w: 340, h: 60 }); ok(r3.ok, "the window for messages comes back when it's needed", [r1, r2, r3]); await right("and then"); await post("/pop", { on: false });
  ok(!errs.length, "no script errors", errs); looking = false; console.log(failed ? "FAIL " + failed + " failed" : "all good"); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
