// What came with 5.0.9: Settings with Back, the parts of a page in the sidebar, and every single setting in Find a setting. node tests/apps61.cjs [W H] [theme] (port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), OS = "http://127.0.0.1:7777/";
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const w = +process.argv[2] || 1366, h = +process.argv[3] || 768, theme = process.argv[4] || "dark"; let failed = 0;
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
async function part(b, name, fn) {
  console.log("-- " + name); const c = await b.createBrowserContext(), p = await c.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.setViewport({ width: w, height: h }); await p.goto(OS + "?fast", { waitUntil: "load" }); await wait(700);
  const H = await p.evaluate(() => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" })); await p.evaluate((q) => fetch("/api/fake/reset", { method: "POST", headers: q }), H); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(700);
  await p.evaluate((l) => { NX.setPref("theme", l ? "light" : "dark"); document.documentElement.dataset.theme = l ? "light" : "dark"; }, theme === "light");
  try { await fn(p, H); } catch (e) { ok(false, name + " stopped: " + e.message); } ok(!errs.length, name + ": no errors", errs.slice(0, 3)); await c.close();
}

(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 });
  await part(b, "Settings: Back, page parts, single settings", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const W = ".win[data-app=settings] ", inp = W + ".s-search input";
    const st = () => p.evaluate((W) => ({ on: (document.querySelector(W + ".s-nav.on") || {}).textContent, back: !!document.querySelector(W + ".s-back"), pts: [...document.querySelectorAll(W + ".s-pt")].map((x) => x.textContent), ptOn: (document.querySelector(W + ".s-pt.on") || {}).textContent, q: document.querySelector(W + ".s-search input").value }), W);
    const type = async (t) => { await p.click(inp, { clickCount: 3 }); await p.keyboard.press("Backspace"); if (t) await p.keyboard.type(t); await wait(250); };
    await p.evaluate(() => { NX.closeAll(); NX.open("settings"); });
    ok(await until((W) => document.querySelector(W + ".s-main h1"), 6000, W), "Settings opens");
    let s = await st();
    ok(/Home/.test(s.on) && !s.back && !s.pts.length, "Home has no Back button and no page parts", s);
    await p.click(W + '.s-side nav [data-p="system"]'); await wait(400); s = await st();
    ok(/System/.test(s.on) && s.back, "opening System from the sidebar shows a Back button next to its name", s);
    ok(s.pts.length >= 5 && s.pts.includes("Display") && s.pts.includes("Storage") && s.pts[0] === "Display", "the parts of System are listed under it in the sidebar", s.pts);
    ok(s.ptOn === "Display", "the part you're looking at is marked", s.ptOn);
    await p.evaluate((W) => [...document.querySelectorAll(W + ".s-pt")].find((x) => x.textContent === "Storage").click(), W); await wait(400);
    const pos = await p.evaluate((W) => { const m = document.querySelector(W + ".s-main"), h = [...m.querySelectorAll("h3")].find((x) => x.textContent.trim() === "Storage"); return Math.round(h.getBoundingClientRect().top - m.getBoundingClientRect().top); }, W);
    s = await st();
    ok(pos >= 0 && pos < 60 && s.ptOn === "Storage", "clicking a part goes to it, and it is marked", { pos, on: s.ptOn });
    await p.evaluate((W) => { document.querySelector(W + ".s-main").scrollTop = 0; }, W); await wait(300); s = await st();
    ok(s.ptOn === "Display", "scrolling back to the top marks the first part again", s.ptOn);
    await p.click(W + ".s-back"); await wait(400); s = await st();
    ok(/Home/.test(s.on) && !s.back, "Back goes back to Home", s);
    await p.click(W + ".s-main h1"); await p.keyboard.down("Alt"); await p.keyboard.press("ArrowRight"); await p.keyboard.up("Alt"); await wait(400); s = await st();
    ok(/System/.test(s.on), "Alt + Right goes forward again", s.on);
    await p.click(W + ".s-main h1"); await p.keyboard.down("Alt"); await p.keyboard.press("ArrowLeft"); await p.keyboard.up("Alt"); await wait(400); s = await st();
    ok(/Home/.test(s.on), "Alt + Left goes back", s.on);
    // Find a setting: the settings themselves, with their page and part
    await p.click(W + '.s-side nav [data-p="system"]'); await wait(200); await type("night light");
    const sg = () => p.evaluate((W) => [...document.querySelectorAll(W + ".s-sg")].map((x) => x.querySelector("b").textContent + " | " + x.querySelector("small").textContent), W);
    let g = await sg();
    ok(g[0] === "Night light | System › Display" && g.length >= 2, "typing finds the single settings, with their page and part", g);
    ok(await p.evaluate((W) => (document.querySelector(W + ".s-sg mark") || {}).textContent === "Night light", W), "the words you typed are marked");
    await p.click(W + ".s-sg"); await wait(250);
    ok(await until((W) => { const r = [...document.querySelectorAll(W + ".s-row")].find((x) => x.querySelector(".s-rt b").textContent === "Night light"); const m = document.querySelector(W + ".s-main"); if (!r || !r.classList.contains("s-found")) return false; const a = r.getBoundingClientRect(), z = m.getBoundingClientRect(); return a.top >= z.top && a.bottom <= z.bottom; }, 3000, W), "clicking one opens its page and lights up that setting where you can see it");
    s = await st();
    ok(s.q === "" && /System/.test(s.on), "and the search is cleared", s);
    ok(await p.evaluate((W) => document.activeElement && document.activeElement.closest(W + ".s-row") && document.activeElement.matches("input"), W), "its switch has the focus, so Space turns it on");
    const cases = [["font size", "Text size | Accessibility › Vision"], ["mouse speed", "Mouse pointer speed | Bluetooth & devices › Mouse"], ["hot corners", "Hot corners | Personalization › Desktops"], ["password", "Change password | Accounts › Sign-in options"], ["graphics chip", "Use the graphics chip for Nebulux OS | System › Display"], ["restore points", "Restore points | System › Recovery"], ["clipboard history", "Clipboard history | System › Clipboard"]];
    for (const [t, want] of cases) { await type(t); g = await sg(); ok(g[0] === want, `"${t}" finds ${want.split(" | ")[0]} first`, g.slice(0, 3)); }
    await type("password"); g = await sg();
    ok(!g.some((x) => /Snipping|Typing|Sign-in sound/.test(x)), "other words don't find settings that only have them inside a word", g);
    await type("xyzzy");
    ok(await p.evaluate((W) => !document.querySelector(W + ".s-sg") && /No settings match/.test(document.querySelector(W + ".s-side").textContent), W), "nothing found says so");
    // Enter: a page when one matches (as before), else the first setting
    await type("restore points"); await p.keyboard.press("Enter"); await wait(300);
    ok(await until((W) => { const r = [...document.querySelectorAll(W + ".s-row")].find((x) => (x.querySelector(".s-rt b") || {}).textContent === "Restore points"); return r && r.classList.contains("s-found"); }, 3000, W), "Enter opens the first setting when no page matches");
    // keys: Down from the search box goes into the list, Up and Down move along it, Up from the top goes back; Esc clears
    await type("caps"); await p.keyboard.press("ArrowDown"); await wait(100);
    const fo = () => p.evaluate(() => { const a = document.activeElement; return a ? (a.matches("input") ? "search" : a.textContent.trim().slice(0, 30)) : ""; });
    const f1 = await fo(); await p.keyboard.press("ArrowDown"); await wait(80); const f2 = await fo(); await p.keyboard.press("ArrowUp"); await wait(80); const f3 = await fo(); await p.keyboard.press("ArrowUp"); await wait(80); const f4 = await fo();
    ok(f1 && f1 !== "search" && f2 && f2 !== f1 && f3 === f1 && f4 === "search", "the arrow keys move through what was found and back to the search box", [f1, f2, f3, f4]);
    await p.keyboard.press("Escape"); await wait(200);
    ok((await st()).q === "" && await p.evaluate((W) => !document.querySelector(W + ".s-sg"), W), "Esc in the search box clears it");
    // typing right after a page opens (while it is still filling in) breaks nothing
    await p.click(W + '.s-side nav [data-p="system"]'); await p.click(inp); await p.keyboard.type("mic"); await wait(900);
    g = await sg();
    ok(g.some((x) => /^Microphone \| System › Input/.test(x)), "settings that fill in a moment later can be found too", g.slice(0, 4));
    // Related settings at the bottom of a page, like Windows
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "devices" }); }); await wait(700);
    const rel = await p.evaluate((W) => { const h = [...document.querySelectorAll(W + ".s-main h3")].pop(); return { last: h && h.textContent, links: [...document.querySelectorAll(W + ".s-rel [data-p]")].map((x) => x.querySelector("b").textContent), inParts: [...document.querySelectorAll(W + ".s-pt")].some((x) => /Related/.test(x.textContent)) }; }, W);
    ok(rel.last === "Related settings" && rel.links.join() === "Sound,Accessibility keyboard,What keys do" && !rel.inParts, "a page ends with Related settings (not listed as one of its parts)", rel);
    await p.evaluate((W) => [...document.querySelectorAll(W + ".s-rel [data-p]")].find((x) => /Sound/.test(x.textContent)).click(), W); await wait(500);
    const at = await p.evaluate((W) => { const m = document.querySelector(W + ".s-main"), h = [...m.querySelectorAll("h3")].find((x) => x.textContent.trim() === "Sound"); return { on: document.querySelector(W + ".s-nav.on").textContent, top: Math.round(h.getBoundingClientRect().top - m.getBoundingClientRect().top), pt: (document.querySelector(W + ".s-pt.on") || {}).textContent, back: !!document.querySelector(W + ".s-back") }; }, W);
    ok(/System/.test(at.on) && at.top >= 0 && at.top < 40 && at.pt === "Sound" && at.back, "a related setting opens its page at the right part, with Back to return", at);
    const all = await p.evaluate(async (W) => { const bad = []; for (const id of ["system", "devices", "network", "personal", "apps", "accounts", "time", "access", "privacy", "update", "about"]) { NX.open("settings", { page: id }); await new Promise((r) => setTimeout(r, 150)); for (const b of document.querySelectorAll(W + ".s-rel [data-p]")) { const f = b.dataset.find; if (!f) continue; const t = b.dataset.p; NX.open("settings", { page: t }); await new Promise((r) => setTimeout(r, 150)); const m = document.querySelector(W + ".s-main"); if (![...m.querySelectorAll("h3, .s-rt b")].some((x) => x.textContent.trim() === f)) bad.push(id + " -> " + t + ": " + f); NX.open("settings", { page: id }); await new Promise((r) => setTimeout(r, 120)); } } return bad; }, W);
    ok(!all.length, "every related setting points at a part that is really there", all);
    await p.evaluate(() => NX.closeAll());
  });
  console.log(failed ? failed + " FAILED" : "all passed"); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
