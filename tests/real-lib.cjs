// What the tests with a real window manager and a real program share: signing in, a program that fills the screen and writes
// down what's typed (a text window), who is in front, who has the keyboard, and pictures. The tests: over-real, float-real.
const puppeteer = require(process.env.PUPPETEER), fs = require("fs"), { execFileSync, spawn } = require("child_process"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = async (most) => {
  const X = { failed: 0, errs: [], wait }, T = "/tmp/typed", SIZE = process.env.NX_SIZE || "1366,768";
  const ok = (c, m, x) => { if (!c) { X.failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); return c; };
  const sh = (c) => { try { return execFileSync("bash", ["-c", c], { timeout: 15000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return (e.stdout || "").trim(); } };
  const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 5000)) { try { if (await f()) return true; } catch (e) { /* not yet */ } await wait(40); } return false; };
  setTimeout(() => { console.log("FAIL it took too long"); process.exit(1); }, most || 1200000).unref();
  const active = () => +sh("xdotool getactivewindow") || 0, key = (k) => sh("xdotool key " + k), at = (x, y) => { sh(`xdotool mousemove ${Math.round(x)} ${Math.round(y)}`); return +(/window:(\d+)/.exec(sh("xdotool getmouselocation")) || [])[1]; };
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null }), p = (await b.pages()).find((x) => /7777/.test(x.url())), ev = (f, ...a) => p.evaluate(f, ...a); p.on("pageerror", (e) => X.errs.push(e.message));
  await until(() => ev(() => !!document.querySelector("#oobe .ob-guestset, #oobe input[name=n]")), 15000); await ev(() => { const g = document.querySelector("#oobe .ob-guestset"); if (g) g.click(); }); await wait(300); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(3000); await ev(() => { NX.setPref("dndDup", false); });
  const S = +sh("xdotool search --onlyvisible --class NebuluxShell | tail -1"), shot = (n) => sh(`scrot -o -a 0,0,${SIZE} "$OUT/${n}.png"`), H = await ev(() => innerHeight), W = await ev(() => innerWidth), DESK = at(W - 300, 200);
  // the program
  fs.writeFileSync(T, ""); spawn("xterm", ["-title", "PROGRAM", "-geometry", "90x24+330+140", "-e", "bash", "-c", "stty -icanon -echo min 1 time 0; cat >> " + T], { detached: true, stdio: "ignore" }).unref(); await until(() => sh("wmctrl -l | grep ' PROGRAM$'"), 9000); await wait(700); const app = parseInt(sh("wmctrl -l | grep ' PROGRAM$' | cut -d' ' -f1"), 16);
  sh(`wmctrl -i -r ${app} -b add,maximized_vert,maximized_horz`); await wait(900); const APP = at(300, 300); ok(APP && APP !== DESK, "a program fills the screen", [APP, DESK, app]);
  const typed = () => fs.readFileSync(T, "utf8"), types = async (ms) => until(async () => { const n = typed().length; sh("xdotool type q"); return until(() => typed().length > n, 300); }, ms || 2500), front = async () => { sh(`wmctrl -i -a ${app}`); await until(() => active() === app, 2500); await wait(900); };
  // which parts of something are in front of the program: its middle and four points inside, each asked from the screen itself
  const seen = async (sel) => { const L = await ev((sel) => [...document.querySelectorAll(sel)].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }).filter((r) => r[2] > 3 && r[3] > 3), sel); if (!L.length) return "it isn't there"; let bad = 0, n = 0; for (const [x, y, w, h] of L) for (const [a, c] of [[.5, .5], [.12, .5], [.88, .5], [.5, .16], [.5, .84]]) { const X = x + w * a, Y = y + h * c; if (X < 1 || Y < 1 || X > W - 2 || Y > H - 2) continue; n++; if (at(X, Y) === X_APP()) bad++; } return bad ? bad + " of " + n + " points are behind the program" : ""; };
  let nowApp = APP; const X_APP = () => nowApp;
  const over = async (sel, what, x) => { let r = ""; await until(async () => !(r = await seen(sel)), 1800); return ok(!r, what, x ? [r, x] : r); };
  // the colors on the screen at these points (what's really drawn there; "at" only says who would get a click)
  const look = async (pts) => { sh("scrot -o -a 0,0," + SIZE + " /tmp/look.png"); const d = fs.readFileSync("/tmp/look.png").toString("base64"); return ev(async (d, pts) => { const im = new Image(); im.src = "data:image/png;base64," + d; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im, 0, 0); return pts.map(([x, y]) => [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3)); }, d, pts); };
  const white = (c) => c.every((v) => v > 240), end = () => { ok(!X.errs.length, "no script errors", X.errs.slice(0, 4)); console.log(X.failed ? "FAIL " + X.failed + " failed" : "all good"); process.exit(X.failed ? 1 : 0); };
  return Object.assign(X, { ok, sh, until, active, key, at, p, ev, S, W, H, DESK, app, APP, shot, typed, types, front, seen, over, look, white, end, appIs: (f) => { nowApp = f; } });
};
