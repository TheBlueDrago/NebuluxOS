// The checks of last-real.sh: when the system says that it's turning off, the page keeps what isn't saved and the lock is let go soon.
const puppeteer = require(process.env.PUPPETEER), { execFileSync } = require("child_process"), fs = require("fs"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0; const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
const sh = (c) => { try { return execFileSync("bash", ["-c", c], { timeout: 15000, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { return (e.stdout || "").trim(); } };
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < (ms || 5000)) { if (await f()) return true; await wait(25); } return false; }, held = () => fs.existsSync("/tmp/lock");
setTimeout(() => { console.log("FAIL it took too long"); process.exit(1); }, 240000).unref();
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null }), p = (await b.pages()).find((x) => /7777/.test(x.url())), errs = []; p.on("pageerror", (e) => errs.push(e.message)); const ev = (f, ...a) => p.evaluate(f, ...a);
  await until(() => ev(() => !!document.querySelector("#oobe .ob-guestset, #oobe input[name=n]")), 15000); await ev(() => { const g = document.querySelector("#oobe .ob-guestset"); if (g) g.click(); }); await wait(300); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(3000);
  const off = async (what, most) => {
    ok(await until(held, 8000), what + ": the lock is held"); const t0 = Date.now(); fs.writeFileSync("/tmp/off-true", ""); const said = await until(() => ev(() => !document.querySelector("#off").hidden && /Shutting down/.test(document.querySelector("#off").innerText)), 3000), t1 = Date.now() - t0, gone = await until(() => !held(), 20000), ms = Date.now() - t0;
    console.log("     " + what + ": said after " + t1 + " ms, the computer may go on after " + ms + " ms"); ok(said, what + ": the screen says it's shutting down"); ok(gone && ms < most, what + ": the computer doesn't wait long", ms); return ms; };
  const back = async (what) => { fs.writeFileSync("/tmp/off-false", ""); ok(await until(() => ev(() => document.querySelector("#off").hidden), 4000), what + ": called off, the desktop is back"); };
  await off("an empty desktop", 2500); await back("an empty desktop");
  await ev(() => { for (const a of ["settings", "files", "notepad", "calc"]) NX.open(a); }); await wait(1500); await ev(() => { NX.setData("test-last", "x".repeat(200000)); }); await off("four windows", 4000); await back("four windows");
  // everything stops for 15 s, like sleep, and goes on
  const pids = sh("pgrep -f 'user-data-dir=/tmp/p'; pgrep -f nebulux-helper.js").split("\n").map(Number).filter((x) => x && x !== process.pid); for (const x of pids) try { process.kill(x, "SIGSTOP"); } catch (e) { /* gone */ } await wait(15000); for (const x of pids) try { process.kill(x, "SIGCONT"); } catch (e) { /* gone */ }
  await wait(3000); await off("after everything stood still", 4000); await back("after everything stood still");
  // the page itself hangs: the computer turns off after 5 seconds
  ok(await until(held, 8000), "the lock is held again"); ev(() => { const e = performance.now() + 9000; while (performance.now() < e); }).catch(() => {}); await wait(300); const t0 = Date.now(); fs.writeFileSync("/tmp/off-true", ""); await until(() => !held(), 20000); const ms = Date.now() - t0; console.log("     a page that hangs: " + ms + " ms"); ok(ms > 4000 && ms < 7000, "a page that hangs only holds it up for 5 seconds", ms);
  ok(!errs.length, "no script errors", errs); console.log(failed ? "FAIL " + failed + " failed" : "all good"); process.exit(failed ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
