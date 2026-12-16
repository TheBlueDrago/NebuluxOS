// The checks of windows-keys.sh: shortcuts over a full-size app, with the real window manager.
const puppeteer = require(process.env.PUPPETEER), { execFileSync, spawn } = require("child_process"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
const sh = (c) => { try { return execFileSync("bash", ["-c", c], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return (e.stdout || "").trim(); } };
const shot = (n) => sh(`scrot -o "$OUT/${n}.png"`), key = (k) => sh(`xdotool key ${k}`), active = () => +sh("xdotool getactivewindow");
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 5000)) { if (await f()) return true; await wait(100); } return false; };
const at = (x, y) => { sh(`xdotool mousemove ${Math.round(x)} ${Math.round(y)}`); return +(/window:(\d+)/.exec(sh("xdotool getmouselocation")) || [])[1]; };
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null }), p = (await b.pages()).find((x) => /7777/.test(x.url())), errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await until(() => p.evaluate(() => !!document.querySelector("#oobe .ob-guestset, #oobe input[name=n]")), 15000); await p.evaluate(() => { const g = document.querySelector("#oobe .ob-guestset"); if (g) g.click(); }); await wait(300);
  await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(2500); const ev = (f, ...a) => p.evaluate(f, ...a), S = active();
  spawn("xterm", ["-title", "app", "-geometry", "70x18+300+200", "-e", "cat > /tmp/typed"], { detached: true, stdio: "ignore" }).unref(); await until(() => sh("xdotool search --onlyvisible --name '^app$'")); await wait(600); const app = +sh("xdotool search --name '^app$' | tail -1");
  for (let i = 0; i < 3; i++) { key("super+Up"); await wait(500); } const SW = await ev(() => innerWidth), SH = await ev(() => innerHeight), under = at(300, 300), front = async () => { sh(`wmctrl -i -a ${app}`); await until(() => active() === app, 2000); await wait(350); };
  // what appears in the page when a shortcut is pressed: the newest fixed element that can be seen
  const mark = () => ev(() => { window.__old = new Set([...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 60 && r.height > 30 && getComputedStyle(e).visibility !== "hidden"; })); });
  const fresh = () => ev(() => { const L = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return !window.__old.has(e) && r.width > 60 && r.height > 30 && getComputedStyle(e).visibility !== "hidden" && !e.closest("#toasts") && !e.closest("#osd"); }); const e = L[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { id: e.id || e.className, x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 60) }; });
  for (const [k, name] of [["super+v", "Clipboard"], ["super+period", "Symbols"], ["super+shift+s", "Snipping"], ["super+shift+c", "Color"], ["ctrl+super+o", "On-screen keyboard"], ["super+space", "Quick search"], ["super+g", "App grid"], ["super+slash", "Shortcuts"], ["ctrl+alt+Delete", "Security"], ["super+z", "Snap layouts"], ["super+a", "Quick settings"], ["super+n", "Notifications"], ["super+w", "Widgets"], ["super+x", "Menu"], ["super+r", "Run"], ["super+k", "Cast"], ["super+p", "Project"], ["super+Tab", "Task View"], ["super+t", "Taskbar"], ["super+e", "File Explorer"], ["super+i", "Settings"], ["ctrl+shift+Escape", "Task Manager"], ["super+u", "Accessibility"], ["super+equal", "Magnifier"]]) {
    await front(); await mark(); key(k); await wait(1300); const f = await fresh(), top = f ? at(f.x, f.y) : 0; shot("k-" + name.replace(/ /g, ""));
    ok(f && top !== under, name + (f ? " [" + f.id + "]" : " [nothing new]"), { top, under, active: active() === app ? "app" : active() === S ? "shell" : active() });
    key("Escape"); await wait(700); const back = active() === app; console.log("     after Escape:", back ? "the app is back" : "Nebulux OS stays in front"); await ev(() => { document.querySelectorAll(".nx-sym").forEach((x) => x.remove()); NX.osk(false); NX.magnifier.zoom(0); for (const id of [...NX.wins.keys()]) NX.close(id); }); await wait(300);
  }
  ok(!errs.length, "no errors in the page", errs); console.log(failed ? failed + " failed" : "all ok"); process.exit(0);
})().catch((e) => { console.log("FAIL", e.stack); process.exit(1); });
