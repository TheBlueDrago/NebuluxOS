// What came with 5.0.9: Settings with Back, the parts of a page in the sidebar, and every single setting in Find a setting. node tests/apps61.cjs [W H] [theme] (port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), OS = "http://127.0.0.1:7777/";
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const w = +process.argv[2] || 1366, h = +process.argv[3] || 768, theme = process.argv[4] || "dark"; let failed = 0;
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
async function part(b, name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return; // ONLY="part name" runs just that part
  console.log("-- " + name); const c = await b.createBrowserContext(), p = await c.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.setViewport({ width: w, height: h }); await p.goto(OS + "?fast", { waitUntil: "load" }); await wait(700);
  const H = await p.evaluate(() => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" })); await p.evaluate((q) => fetch("/api/fake/reset", { method: "POST", headers: q }), H); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(700);
  await p.evaluate((l) => { NX.setPref("theme", l ? "light" : "dark"); document.documentElement.dataset.theme = l ? "light" : "dark"; }, theme === "light");
  try { await fn(p, H); } catch (e) { ok(false, name + " stopped: " + e.message); } ok(!errs.length, name + ": no errors", errs.slice(0, 3)); await c.close();
}

(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 });
  await part(b, "Settings: Back, page parts, single settings", async (p) => {
    if (await p.evaluate(() => innerWidth < 700)) return; // (on a phone the list of pages is a screen of its own, with no sidebar beside the page)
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
  await part(b, "Settings: small typos are forgiven", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const W = ".win[data-app=settings] ", inp = W + ".s-search input";
    const type = async (t) => { await p.click(inp, { clickCount: 3 }); await p.keyboard.press("Backspace"); if (t) await p.keyboard.type(t); await wait(300); };
    const nav = () => p.evaluate((W) => [...document.querySelectorAll(W + ".s-side nav [data-p]")].map((x) => x.textContent.trim()), W);
    const sg = () => p.evaluate((W) => [...document.querySelectorAll(W + ".s-sg b")].map((x) => x.textContent), W);
    await p.evaluate(() => { NX.closeAll(); NX.open("settings"); });
    ok(await until((W) => document.querySelector(W + ".s-search input"), 6000, W), "Settings opens");
    await type("bluetoth"); let n = await nav();
    ok(n[0] === "Bluetooth & devices", "bluetoth (a letter missing) finds Bluetooth & devices", n);
    await type("brigthness"); let s = await sg();
    ok(s[0] === "Brightness", "brigthness (two letters swapped) finds Brightness", s);
    await type("nigth light"); s = await sg();
    ok(s[0] === "Night light", "nigth light finds Night light", s);
    await type("pasword"); s = await sg();
    ok(s[0] === "Change password", "pasword finds Change password", s);
    await type("keybaord"); n = await nav();
    ok(n.includes("Bluetooth & devices"), "keybaord finds the page with the keyboard", n);
    await type("wallpapr"); n = await nav(); s = await sg();
    ok(n.includes("Personalization") || s.some((x) => /Background/.test(x)), "wallpapr finds the background", { n, s });
    await type("qwrtzp"); ok(await p.evaluate((W) => /No settings match/.test(document.querySelector(W + ".s-side").textContent), W), "a word that is nothing like a setting still finds nothing");
    // words typed right find just what they found before (typo matches only come when nothing matches as typed)
    const same = await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"), qs = ["sound", "display", "password", "mouse speed", "dark mode", "night light", "storage", "printer", "wifi", "time zone"];
      const a = qs.map((q) => NX.settingsFind(P, q).map((x) => x.id).join()), keep = NX.nearWord; NX.nearWord = () => false; const b2 = qs.map((q) => NX.settingsFind(P, q).map((x) => x.id).join()); NX.nearWord = keep;
      return a.every((x, i) => x === b2[i]) ? "" : JSON.stringify([a, b2]); });
    ok(!same, "words typed right find exactly what they found before", same);
    // Start's search uses the same pages
    await p.evaluate(() => { NX.closeAll(); NX.shell.toggleStart(true); }); await wait(300);
    await p.type("#start .sm-search input", "bluetoth"); await wait(400);
    ok(await until(() => !!document.querySelector("#start [data-spage=devices]")), "Start search: bluetoth shows Bluetooth & devices");
    await p.evaluate(() => { (document.querySelector("#start").hidden || NX.shell.toggleStart()); NX.closeAll(); });
  });
  // a page fills in for a moment after it opens (the screens, the sound devices); what you picked must not slide out of view
  await part(b, "A setting you pick stays in view while the page fills in", async (p) => {
    const W = ".win[data-app=settings] ", until = async (f, ms, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(60); } return false; };
    const lit = (W) => { const r = document.querySelector(W + ".s-found"), m = document.querySelector(W + ".s-main"); if (!r || !m) return false; const a = r.getBoundingClientRect(), z = m.getBoundingClientRect(); return a.top >= z.top - 1 && a.bottom <= z.bottom + 1; };
    const late = (sel) => p.evaluate((W, sel) => { const r = sel ? [...document.querySelectorAll(W + ".s-main h3")].find((x) => x.textContent.trim() === sel) : document.querySelector(W + ".s-found") || window.__row; window.__row = r; const d = document.createElement("div"); d.style.height = "900px"; r.before(d); }, W, sel || "");
    const pick = async (q) => { await p.evaluate(async (W, q) => { NX.closeAll(); NX.open("settings"); await new Promise((r) => setTimeout(r, 500)); const i = document.querySelector(W + ".s-search input"); i.value = q; i.dispatchEvent(new Event("input", { bubbles: true })); await new Promise((r) => setTimeout(r, 200)); document.querySelector(W + ".s-sg").click(); }, W, q); return until(lit, 1500, W); };
    ok(await pick("night light"), "a setting picked from the matches is lit, in view");
    await late(); await wait(350); ok(await p.evaluate(lit, W), "something above it arrives a moment later: it is brought back into view, still lit");
    await p.evaluate(() => NX.open("settings", { page: "system" })); ok(await until(lit, 700, W), "the page is drawn again while it is lit: it is lit there too");
    ok(await pick("night light"), "picked once more"); const c = await p.evaluate((W) => { const z = document.querySelector(W + ".s-main").getBoundingClientRect(); return { x: z.left + z.width / 2, y: z.top + z.height / 2 }; }, W);
    await p.mouse.move(c.x, c.y); await p.mouse.wheel({ deltaY: 60 }); await wait(200); await late(); await wait(400);
    ok(await p.evaluate((W) => { const a = window.__row.getBoundingClientRect(), z = document.querySelector(W + ".s-main").getBoundingClientRect(); return a.bottom > z.bottom; }, W), "after you scroll yourself, the page stays where you left it");
    // a part of a page, from Related settings: its heading stays at the top
    await p.evaluate(async (W) => { NX.closeAll(); NX.open("settings", { page: "devices" }); await new Promise((r) => setTimeout(r, 500)); [...document.querySelectorAll(W + ".s-rel [data-p]")].find((x) => /Sound/.test(x.textContent)).click(); }, W); await wait(300);
    const top = () => p.evaluate((W) => { const m = document.querySelector(W + ".s-main"), h = [...m.querySelectorAll("h3")].find((x) => x.textContent.trim() === "Sound"); return Math.round(h.getBoundingClientRect().top - m.getBoundingClientRect().top); }, W);
    const t1 = await top(); await late("Sound"); await wait(350); const t2 = await top(); ok(t1 >= 0 && t1 < 40 && t2 >= 0 && t2 < 40, "a related setting's part stays at the top too", [t1, t2]);
    await p.evaluate((W) => { document.querySelector(W + ".s-main").scrollTop = 0; }, W); await wait(400); ok(await p.evaluate((W) => document.querySelector(W + ".s-main").scrollTop === 0, W), "and nothing pulls it back once it is scrolled away");
    await p.evaluate(() => { delete window.__row; NX.closeAll(); });
  });
  await part(b, "Start layout", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    // a known Recommended: ten recently opened apps, no recent files, nothing just added
    const keep = await p.evaluate(() => { const k = { recent: NX.prefs().recent, files: NX.data("recent-files", []), added: NX.data("app-added", {}), layout: NX.prefs().startLayout };
      NX.setPref("recent", Object.keys(NX.apps).filter((id) => NX.apps[id].builtIn && !NX.apps[id].url).slice(0, 10)); NX.setData("recent-files", []); NX.setData("app-added", {}); return k; });
    const look = () => p.evaluate(() => { const S = document.querySelector("#start"), sr = S.getBoundingClientRect(), rec = [...S.querySelectorAll(".sm-rec .sm-res")], last = rec[rec.length - 1];
      return { tiles: S.querySelectorAll(".sm-grid .sm-tile").length, rec: rec.length, recIn: !!last && last.getBoundingClientRect().bottom <= sr.bottom + 1, rows: getComputedStyle(S).getPropertyValue("--sm-rows").trim() }; });
    const openStart = async () => { await p.evaluate(() => { NX.closeAll(); (document.querySelector("#start").hidden || NX.shell.toggleStart()); NX.shell.toggleStart(true); }); await wait(350); };
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "personal" }); });
    ok(await until(() => document.querySelectorAll(".win[data-app=settings] [data-slayout]").length === 3), "Settings > Personalization has Start layout with three choices");
    ok(await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-slayout=default]").classList.contains("on")), "Default is picked at first");
    const W = await p.evaluate(() => innerWidth);
    await openStart(); let s = await look();
    ok(s.rec === 6 && (W < 700 || s.tiles === 18), "Default: three rows of pinned apps and six recommended", s);
    await p.evaluate(() => { (document.querySelector("#start").hidden || NX.shell.toggleStart()); NX.open("settings", { page: "personal" }); }); await wait(300);
    await p.click(".win[data-app=settings] [data-slayout=pins]"); await wait(200);
    ok(await p.evaluate(() => NX.prefs().startLayout === "pins" && document.querySelector(".win[data-app=settings] [data-slayout=pins]").classList.contains("on")), "More pins is picked and kept");
    await openStart(); s = await look();
    ok(s.rec === 2 && s.rows === "4" && (W < 700 || s.tiles === 24) && s.recIn, "More pins: four rows of pinned apps, two recommended, all in view", s);
    await p.evaluate(() => { (document.querySelector("#start").hidden || NX.shell.toggleStart()); NX.open("settings", { page: "personal" }); }); await wait(300);
    await p.click(".win[data-app=settings] [data-slayout=recs]"); await wait(200);
    await openStart(); s = await look();
    ok(s.rec === 8 && s.rows === "2" && (W < 700 || (s.tiles === 12 && s.recIn)), "More recommendations: two rows of pinned apps, eight recommended, all in view (on a phone, in one column that scrolls)", s);
    // the page dots still turn the pages of pinned apps
    const dots = await p.evaluate(() => document.querySelectorAll("#start .sm-dot").length);
    ok(dots >= 2, "and the pinned apps that don't fit are on the next pages", dots);
    ok(await p.evaluate(() => (NX.settingsFind(NX.settingsPages.filter((x) => !x.under), "start layout")[0] || {}).id === "personal"), "finding \"start layout\" opens Personalization");
    await p.evaluate((k) => { (document.querySelector("#start").hidden || NX.shell.toggleStart()); NX.setPref("recent", k.recent); NX.setData("recent-files", k.files); NX.setData("app-added", k.added); NX.setPref("startLayout", k.layout || "default"); NX.closeAll(); }, keep);
  });
  await part(b, "Typing helpers", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const KEYS = ["typeCaps", "typePeriod", "typeSmart"], keep = await p.evaluate((K) => K.map((k) => NX.prefs()[k]), KEYS);
    await p.evaluate((K) => { K.forEach((k) => NX.setPref(k, false)); NX.closeAll(); NX.open("settings", { page: "devices" }); }, KEYS);
    ok(await until((K) => K.every((k) => { const i = document.querySelector(".win[data-app=settings] [data-pref=" + k + "]"); return i && !i.checked; }), 6000, KEYS), "Settings > Keyboard has the three typing switches, off at first");
    const SAY = "hello world  this is \"it\" -- done";
    const inNotepad = async () => { await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await until(() => !!document.querySelector(".win[data-app=notepad] textarea"));
      await p.evaluate(() => { const t = [...document.querySelectorAll(".win[data-app=notepad] textarea")].pop(); t.value = ""; t.focus(); }); await p.keyboard.type(SAY); await wait(150);
      return p.evaluate(() => [...document.querySelectorAll(".win[data-app=notepad] textarea")].pop().value); };
    let v = await inNotepad();
    ok(v === SAY, "with them off, what you type is left alone", v);
    // turn them on with the switches
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "devices" }); }); await until((K) => !!document.querySelector(".win[data-app=settings] [data-pref=" + K[0] + "]"), 6000, KEYS);
    for (const k of KEYS) await p.evaluate((k) => document.querySelector(".win[data-app=settings] [data-pref=" + k + "]").click(), k);
    await wait(200); ok(await p.evaluate((K) => K.every((k) => NX.prefs()[k] === true), KEYS), "the switches turn them on");
    const WANT = "Hello world. This is \u201cit\u201d \u2014 done";
    v = await inNotepad();
    ok(v === WANT, "Notepad: a capital letter, a period from two spaces, curly quotes and a long dash", v);
    // a document (a page you can edit, not a text box)
    await p.evaluate(() => { NX.closeAll(); NX.open("write"); });
    ok(await until(() => !!document.querySelector(".win[data-app=write] .wr-page[contenteditable=true]"), 8000), "Write opens");
    await p.evaluate(() => { const pg = document.querySelector(".win[data-app=write] .wr-page"); pg.focus(); const r = document.createRange(); r.selectNodeContents(pg.querySelector("p") || pg); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); });
    await p.keyboard.type(SAY); await wait(200);
    v = await p.evaluate(() => document.querySelector(".win[data-app=write] .wr-page").innerText.replace(/\u00a0/g, " ").trim());
    ok(v.startsWith(WANT), "Write: the same in a document", v);
    // never in Terminal or Nebulux Code
    for (const [app, sel] of [["terminal", "textarea, input"], ["code", ".cd-ta"]]) {
      await p.evaluate((a) => { NX.closeAll(); NX.open(a); }, app);
      if (!await until((q) => !!document.querySelector(q), 8000, ".win[data-app=" + app + "] " + sel.split(",")[0])) { ok(false, app + " opens"); continue; }
      const r = await p.evaluate((q) => { const t = [...document.querySelectorAll(q)].pop(); return { off: t.getAttribute("autocapitalize") === "off" || !!t.closest("[autocapitalize=off]"), inside: !!t.closest(".win") }; }, ".win[data-app=" + app + "] " + sel.split(",")[0]);
      ok(r.off && r.inside, app + ": its typing box asks for no changes (autocapitalize off)", r);
    }
    await p.evaluate(() => NX.closeAll()); await until(() => !document.querySelector(".win[data-app=code]"), 4000); // (the window that is closing goes first)
    await p.evaluate(() => NX.open("code")); await until(() => !!document.querySelector(".win[data-app=code] .cd-ta"), 8000); await wait(400);
    await p.evaluate(() => { const t = document.querySelector(".win[data-app=code] .cd-ta"); t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    const before = await p.evaluate(() => document.querySelector(".win[data-app=code] .cd-ta").value.length);
    await p.keyboard.type("\nlet s = \"x\" -- y"); await wait(150);
    v = await p.evaluate((n) => document.querySelector(".win[data-app=code] .cd-ta").value.slice(n), before);
    ok(!/[\u201c\u201d\u2014]/.test(v) && /"x"/.test(v), "Nebulux Code: quotes and hyphens stay as typed", v);
    await p.evaluate((a) => { a[0].forEach((k, i) => NX.setPref(k, a[1][i] === true)); NX.closeAll(); }, [KEYS, keep]);
  });
  await part(b, "Click the background to show the desktop", async (p) => {
    const keep = await p.evaluate(() => NX.prefs().clickDesk);
    await p.evaluate(() => { NX.closeAll(); NX.setPref("clickDesk", false); NX.open("notepad"); NX.open("calculator"); }); await wait(900);
    await p.evaluate(() => { for (const w of NX.wins.values()) NX.snap && NX.snap(w.id, "left"); }); await wait(500);
    // an empty part of the background: no window, icon or widget there
    const spot = () => p.evaluate(() => { for (let y = innerHeight - 140; y > 70; y -= 37) for (let x = innerWidth - 30; x > innerWidth / 2; x -= 41) { const el = document.elementFromPoint(x, y); if (el && (el.id === "desktop" || el.id === "icons" || el.id === "nx-living")) return [x, y]; } return null; });
    const up = () => p.evaluate(() => [...NX.wins.values()].filter((w) => !w.min).length);
    const at = await spot(); ok(!!at, "there is an empty part of the background to click", at); if (!at) return;
    await p.mouse.click(at[0], at[1]); await wait(350);
    ok(await up() === 2, "off: a click on the background leaves the windows where they are");
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "personal" }); });
    ok(await (async () => { for (let i = 0; i < 60; i++) { if (await p.evaluate(() => !!document.querySelector(".win[data-app=settings] [data-pref=clickDesk]"))) return true; await wait(100); } return false; })(), "Settings > Personalization has the switch");
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=clickDesk]").click()); await wait(150);
    ok(await p.evaluate(() => NX.prefs().clickDesk === true), "and it turns it on");
    await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); NX.open("calculator"); }); await wait(900);
    await p.evaluate(() => { for (const w of NX.wins.values()) NX.snap && NX.snap(w.id, "left"); }); await wait(500);
    const at2 = (await spot()) || at;
    await p.mouse.click(at2[0], at2[1]); await wait(450);
    ok(await up() === 0, "on: a click on the background moves every window out of the way");
    await p.mouse.click(at2[0], at2[1]); await wait(450);
    ok(await up() === 2, "and another click brings them back");
    await p.mouse.move(at2[0], at2[1]); await p.mouse.down(); await p.mouse.move(at2[0] - 70, at2[1] - 50, { steps: 6 }); await p.mouse.up(); await wait(350);
    ok(await up() === 2, "a drag on the background doesn't");
    await p.evaluate(() => NX.shell.toggleStart(true)); await wait(350);
    const at3 = (await spot()) || at2;
    await p.mouse.click(at3[0], at3[1]); await wait(400);
    ok(await p.evaluate(() => document.querySelector("#start").hidden) && await up() === 2, "a click that closes Start only closes Start");
    await p.mouse.click(at3[0], at3[1], { button: "right" }); await wait(300);
    ok(await up() === 2, "a right-click on the background opens its menu and leaves the windows", await up());
    await p.keyboard.press("Escape"); await wait(200);
    await p.evaluate((k) => { NX.setPref("clickDesk", !!k); NX.closeAll(); }, keep);
  });
  await part(b, "Announce the time", async (p) => {
    const keep = await p.evaluate(() => ({ e: NX.prefs().announceEvery, c: NX.prefs().clock24, d: NX.prefs().dnd }));
    await p.evaluate(() => { NX.closeAll(); NX.setPref("announceEvery", 0); NX.open("settings", { page: "time" }); });
    let has = false; for (let i = 0; i < 60 && !has; i++) { has = await p.evaluate(() => !!document.querySelector(".win[data-app=settings] [data-pref=announceEvery]")); if (!has) await wait(100); }
    ok(has && await p.evaluate(() => [...document.querySelector(".win[data-app=settings] [data-pref=announceEvery]").options].map((o) => o.textContent).join() === "Off,On the hour,On the half hour,On the quarter hour"), "Settings > Time & language has Announce the time: Off, on the hour, the half hour or the quarter hour");
    const r = await p.evaluate(() => { NX.setPref("clock24", false); NX.setPref("dnd", false); const at = (h, m) => NX.announceTick(new Date(2026, 0, 5, h, m, 3)); const out = {};
      out.off = at(15, 0);
      const s = document.querySelector(".win[data-app=settings] [data-pref=announceEvery]"); s.value = "30"; s.dispatchEvent(new Event("input")); s.dispatchEvent(new Event("change"));
      out.saved = NX.prefs().announceEvery; out.preview = (NX.timeSaid || []).slice(-1)[0] || "";
      out.half = at(15, 30); out.again = at(15, 30); out.notYet = at(15, 31); out.hour = at(16, 0); out.quarter = at(16, 15);
      NX.setPref("announceEvery", 15); out.q = at(16, 45); NX.setPref("clock24", true); out.h24 = at(17, 0); NX.setPref("clock24", false);
      NX.setPref("dnd", true); out.dnd = at(17, 30); NX.setPref("dnd", false); return out; });
    ok(r.off === null, "off: nothing is said", r.off);
    ok(r.saved === 30 && /^It's \d/.test(r.preview), "picking it saves it and says the time once to hear the voice", r);
    ok(r.half === "It's 3:30" && r.again === null && r.notYet === null, "on the half hour it says \"It's 3:30\", once", r);
    ok(r.hour === "It's 4 o'clock" && r.quarter === null, "on the hour it says \"It's 4 o'clock\" (and not at a quarter past)", r);
    ok(r.q === "It's 4:45" && r.h24 === "It's 17:00", "on the quarter hour too, and with the 24-hour clock it says 17:00", r);
    ok(r.dnd === null, "not while Do not disturb is on", r.dnd);
    await p.evaluate((k) => { NX.setPref("announceEvery", k.e || 0); NX.setPref("clock24", !!k.c); NX.setPref("dnd", !!k.d); NX.closeAll(); }, keep);
  });
  await part(b, "Snap windows switch", async (p) => {
    const W = await p.evaluate(() => innerWidth); if (W < 700) return;
    const keep = await p.evaluate(() => NX.prefs().snapOn);
    const dragLeft = async () => {
      await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(700);
      const t0 = await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad] .wt-name").getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2 }; });
      const A = await p.evaluate(() => { const r = document.querySelector("#windows").getBoundingClientRect(); return { x: r.x, y: r.y, h: r.height }; });
      await p.mouse.move(t0.x, t0.y); await p.mouse.down(); await p.mouse.move(t0.x + 60, t0.y + 50, { steps: 4 }); await p.mouse.move(A.x + 1, A.y + A.h / 2, { steps: 8 }); await wait(200);
      const hint = await p.evaluate(() => (document.getElementById("snaphint") || {}).className || ""); await p.mouse.up(); await wait(450);
      return p.evaluate((hint) => { const w = NX.wins.get("notepad"), r = document.querySelector(".win[data-app=notepad]").getBoundingClientRect(), A = document.querySelector("#windows").getBoundingClientRect(); return { hint, snap: w.snap || null, half: Math.abs(r.width - A.width / 2) < 3 && Math.abs(r.x - A.x) < 3 }; }, hint);
    };
    await p.evaluate(() => NX.setPref("snapOn", true)); let s = await dragLeft();
    ok(/left/.test(s.hint) && s.half, "Snap windows on: dragging a window to the left edge snaps it to the left half", s);
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "personal" }); }); await wait(600);
    ok(await p.evaluate(() => { const i = document.querySelector(".win[data-app=settings] [data-pref=snapOn]"); return !!i && i.checked; }), "Settings > Personalization has Snap windows, on at first");
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=snapOn]").click()); await wait(150);
    ok(await p.evaluate(() => NX.prefs().snapOn === false), "and it turns snapping off");
    s = await dragLeft();
    ok(!s.hint && !s.half && !s.snap, "off: the window goes where it is dropped, with no snap outline", s);
    await p.evaluate(() => { const w = [...document.querySelectorAll(".win[data-app=notepad] .wb-max")].pop(); w.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })); }); await wait(800);
    ok(await p.evaluate(() => document.querySelector("#snapfly").hidden), "and pointing at maximize shows no layouts");
    await p.evaluate(() => NX.snap("notepad", "right")); await wait(300);
    ok(await p.evaluate(() => NX.wins.get("notepad").snap === "right"), "the Nebulux + arrow keys way still snaps it");
    await p.evaluate((k) => { NX.setPref("snapOn", k !== false); NX.closeAll(); }, keep);
  });
  await part(b, "Multitasking: the two snap layout switches", async (p) => {
    const W = await p.evaluate(() => innerWidth); if (W < 700) return;
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "personal" }); }); await until(() => !!document.querySelector(".win[data-app=settings] [data-pref=snapHover]"));
    ok(await p.evaluate(() => { const h = [...document.querySelectorAll(".win[data-app=settings] .s-main h3")].map((x) => x.textContent.trim()); return h.includes("Multitasking"); }), "Personalization has a Multitasking part");
    ok(await p.evaluate(() => [...document.querySelectorAll(".win[data-app=settings] .s-pt")].some((x) => x.textContent === "Multitasking")), "and it is listed in the sidebar");
    ok(await p.evaluate(() => { const s = [...document.querySelectorAll(".win[data-app=settings] .s-main h3, .win[data-app=settings] .s-main .s-row b")].map((x) => x.textContent.trim()), i = s.indexOf("Multitasking"); return i > 0 && ["Snap windows", "Layouts on the maximize button", "Layouts at the top of the screen", "Snap Assist", "Shake a window"].every((t, k) => s[i + 1 + k] === t); }), "with Snap windows, its two layout switches, Snap Assist and Shake a window");
    ok(await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return NX.settingsFind(P, "multitasking")[0].id === "personal"; }), "multitasking finds Personalization");
    const hover = async () => { await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await until(() => !!document.querySelector(".win[data-app=notepad] .wb-max")); await wait(300);
      await p.evaluate(() => document.querySelector(".win[data-app=notepad] .wb-max").dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }))); await wait(800);
      const shown = await p.evaluate(() => !document.querySelector("#snapfly").hidden); await p.evaluate(() => { const s = document.querySelector("#snapfly"); if (s) s.hidden = true; }); return shown; };
    const top = async () => { await p.evaluate(() => { NX.closeAll(); NX.open("notepad"); }); await wait(700);
      const t0 = await p.evaluate(() => { const r = document.querySelector(".win[data-app=notepad] .wt-name").getBoundingClientRect(); return { x: r.x + 30, y: r.y + r.height / 2 }; });
      await p.mouse.move(t0.x, t0.y); await p.mouse.down(); await p.mouse.move(t0.x + 80, t0.y + 60, { steps: 4 }); await p.mouse.move(W / 2, 200, { steps: 5 }); await p.mouse.move(W / 2, 40, { steps: 5 }); await wait(300);
      const shown = await p.evaluate(() => !!document.querySelector("#nx-snapbar.near")); await p.mouse.move(W / 2, 300, { steps: 4 }); await p.mouse.up(); await wait(300); return shown; };
    const keep = await p.evaluate(() => ({ h: NX.prefs().snapHover, t: NX.prefs().snapTop, o: NX.prefs().snapOn }));
    await p.evaluate(() => { NX.setPref("snapOn", true); NX.setPref("snapHover", true); NX.setPref("snapTop", true); });
    ok(await hover(), "both on: pointing at maximize shows the layouts");
    ok(await top(), "and dragging to the top shows the snap bar");
    await p.evaluate(() => NX.setPref("snapHover", false));
    ok(!(await hover()), "Layouts on the maximize button off: no layouts there");
    ok(await top(), "while the snap bar still shows");
    await p.evaluate(() => { NX.setPref("snapHover", true); NX.setPref("snapTop", false); });
    ok(!(await top()), "Layouts at the top of the screen off: no snap bar");
    ok(await hover(), "while the maximize button still shows its layouts");
    await p.evaluate((k) => { NX.setPref("snapHover", k.h !== false); NX.setPref("snapTop", k.t !== false); NX.setPref("snapOn", k.o !== false); NX.closeAll(); }, keep);
  });
  await part(b, "Recently changed on Settings Home", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const keep = await p.evaluate(() => ({ sa: NX.prefs().snapAssist, sl: NX.prefs().startLayout }));
    await p.evaluate(() => { NX.setData("set-recent", []); NX.closeAll(); NX.open("settings"); }); await until(() => !!document.querySelector(".win[data-app=settings] .s-main h1"));
    ok(await p.evaluate(() => ![...document.querySelectorAll(".win[data-app=settings] .s-main h3")].some((h) => h.textContent === "Recently changed")), "nothing changed yet: Home has no Recently changed");
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "personal" }); }); await until(() => !!document.querySelector(".win[data-app=settings] [data-pref=snapAssist]"));
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=snapAssist]").click()); await wait(150);
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-slayout=pins]").click()); await wait(250);
    let L = await p.evaluate(() => NX.data("set-recent", []));
    ok(L.length === 2 && L[0].t === "Start layout" && L[1].t === "Snap Assist" && L.every((x) => x.p === "personal"), "changing Snap Assist, then Start layout, keeps both, newest first", L);
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-slayout=default]").click()); await wait(250);
    L = await p.evaluate(() => NX.data("set-recent", []));
    ok(L.length === 2 && L[0].t === "Start layout", "changing one again moves it to the top, once", L.map((x) => x.t));
    await p.evaluate(() => { NX.closeAll(); NX.open("settings"); }); await until(() => !!document.querySelector(".win[data-app=settings] .s-recent"));
    const h = await p.evaluate(() => [...document.querySelectorAll(".win[data-app=settings] .s-recent")].map((x) => [x.querySelector("b").textContent, x.querySelector("small").textContent]));
    ok(h.length === 2 && h[0][0] === "Start layout" && /^Personalization \u00b7 Just now$/.test(h[0][1]) && h[1][0] === "Snap Assist", "Home shows Recently changed with the page and when", h);
    ok(await p.evaluate(() => !document.querySelector(".win[data-app=settings]:not(.closing) .s-side .s-pt")), "with Recently changed too, Home lists no parts in the sidebar (the arrow keys go page to page)", await p.evaluate(() => [...document.querySelectorAll(".win[data-app=settings] .s-side .s-pt")].map((x) => x.textContent + (x.closest(".win").classList.contains("closing") ? " (closing)" : ""))));
    await p.evaluate(() => document.querySelectorAll(".win[data-app=settings] .s-recent")[1].click()); await wait(700);
    ok(await p.evaluate(() => { const m = document.querySelector(".win[data-app=settings] .s-main"), r = [...m.querySelectorAll(".s-row")].find((x) => (x.querySelector(".s-rt b") || {}).textContent === "Snap Assist"); if (!r || !/Personalization/.test(document.querySelector(".win[data-app=settings] .s-nav.on").textContent)) return false; const a = r.getBoundingClientRect(), b2 = m.getBoundingClientRect(); return a.top >= b2.top - 1 && a.bottom <= b2.bottom + 1; }), "clicking one goes to that setting, in view");
    await p.evaluate((k) => { NX.setPref("snapAssist", k.sa !== false); NX.setPref("startLayout", k.sl); NX.setData("set-recent", []); NX.closeAll(); }, keep);
  });
  await part(b, "A message on the lock screen", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    await p.evaluate(() => { NX.set("lock-msg", ""); NX.closeAll(); NX.open("settings", { page: "personal" }); }); await until(() => !!document.querySelector(".win[data-app=settings] [data-lockmsg]"));
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-lockmsg]").scrollIntoView({ block: "center" })); await wait(150);
    await p.click(".win[data-app=settings] [data-lockmsg]"); await p.keyboard.type("If found, call 555 0100 <b>now</b>"); await wait(700);
    ok(await p.evaluate(() => NX.get("lock-msg", "") === "If found, call 555 0100 <b>now</b>"), "typing it in Settings saves it for the whole computer");
    ok(await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return NX.settingsFind(P, "lock screen message")[0].id === "personal"; }), "lock screen message finds Personalization");
    await p.evaluate(() => (NX.shell.lockKeep ? NX.shell.lockKeep() : NX.shell.lock())); await wait(1400);
    const m = await p.evaluate(() => { const e = document.getElementById("lk-msg"); return e ? { t: e.textContent, vis: !e.hidden && e.getBoundingClientRect().height > 0, b: !!e.querySelector("b") } : null; });
    ok(m && m.vis && m.t === "If found, call 555 0100 <b>now</b>" && !m.b, "the lock screen shows it, as plain words", m);
    await p.screenshot({ path: "tests/shots/509-lockmsg.png" });
    await p.evaluate(() => NX.set("lock-msg", "")); await wait(1300);
    ok(await p.evaluate(() => { const e = document.getElementById("lk-msg"); return !e || e.hidden; }), "an empty message shows nothing");
  });
  await part(b, "Do not disturb by itself: games and presenting", async (p, H) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const api = (path, body) => p.evaluate((H, path, body) => fetch("/api" + path, { method: "POST", headers: H, body: JSON.stringify(body || {}) }).then((r) => r.json()).catch(() => ({})), H, path, body);
    const shows = async (t) => { await p.evaluate((t) => NX.toast(t), t); await wait(300); return p.evaluate((t) => ({ shown: [...document.querySelectorAll("#toasts .toast")].some((x) => x.textContent.includes(t)), kept: NX.notes.some((n) => n.text === t) }), t); };
    await p.evaluate(() => { NX.closeAll(); NX.setPref("dnd", false); NX.setPref("dndGame", undefined); NX.setPref("dndDup", undefined); document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); });
    await p.evaluate(() => NX.open("mines")); ok(await until(() => !!document.querySelector(".win[data-app=mines].active")), "a game opens in front");
    ok(await p.evaluate(() => NX.gameFront() && NX.autoQuiet()), "a game in front turns Do not disturb on by itself");
    let s = await shows("Game ping one");
    ok(!s.shown && s.kept, "a notification waits in the notification center instead of popping up over the game", s);
    ok(await p.evaluate(() => NX.prefs().dnd === false), "without moving the Do not disturb switch");
    const ann = await p.evaluate(() => { NX.setPref("announceEvery", 15); const a = NX.announceTick(new Date(2026, 0, 5, 9, 15, 2)); NX.setPref("announceEvery", 0); return a; });
    ok(ann === null, "time announcements wait during a game too", ann);
    await p.evaluate(() => NX.open("notepad")); await until(() => !!document.querySelector(".win[data-app=notepad].active"));
    s = await shows("Game ping two");
    ok(s.shown && !(await p.evaluate(() => NX.gameFront())), "another app in front: notifications pop up again", s);
    const ann2 = await p.evaluate(() => { NX.setPref("announceEvery", 15); const a = NX.announceTick(new Date(2026, 0, 5, 9, 45, 2)); NX.setPref("announceEvery", 0); return a; });
    ok(typeof ann2 === "string" && ann2.length > 3, "and the time is announced again", ann2);
    await p.evaluate(() => { NX.focus("mines"); NX.setPref("dndGame", false); }); await wait(200);
    s = await shows("Game ping three");
    ok(s.shown, "Do not disturb when playing a game off: notifications pop up during games", s);
    await p.evaluate(() => { NX.setPref("dndGame", undefined); NX.closeAll(); }); await wait(400);
    await api("/fake/tv", { on: true });
    ok(await until(() => NX.dupNow === true, 14000), "a TV plugged in shows the same picture: Do not disturb comes on by itself");
    s = await shows("Present ping one");
    ok(!s.shown && s.kept, "notifications wait while you present", s);
    await p.evaluate(() => NX.open("settings", { page: "system" })); ok(await until(() => !!document.querySelector(".win[data-app=settings] [data-dm=extend]"), 9000), "Settings shows how to use the TV");
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-dm=extend]").click());
    ok(await until(() => NX.dupNow === false, 6000), "Extend instead of Duplicate: no longer quiet");
    s = await shows("Present ping two"); ok(s.shown, "so notifications pop up again", s);
    await until(() => !!document.querySelector(".win[data-app=settings] [data-dm=mirror]"), 6000);
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-dm=mirror]").click());
    ok(await until(() => NX.dupNow === true, 6000), "Duplicate again: quiet again");
    await p.evaluate(() => NX.setPref("dndDup", false)); s = await shows("Present ping three");
    ok(s.shown, "Do not disturb when duplicating your display off: they pop up", s);
    await api("/fake/tv", { on: false }); ok(await until(() => NX.dupNow === false, 14000), "the TV unplugged: not presenting any more");
    await p.evaluate(() => { NX.setPref("dndDup", undefined); NX.closeAll(); NX.open("settings", { page: "access" }); });
    ok(await until(() => { const g = document.querySelector(".win[data-app=settings] [data-pref=dndGame]"), d = document.querySelector(".win[data-app=settings] [data-pref=dndDup]"); return !!g && g.checked && !!d && d.checked; }), "Settings > Accessibility has both rules, on at first");
    await p.evaluate(() => document.querySelector(".win[data-app=settings] [data-pref=dndGame]").click()); await wait(200);
    ok(await p.evaluate(() => NX.prefs().dndGame === false), "and its switch turns the game rule off");
    const f = await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return [NX.settingsFind(P, "do not disturb when playing a game")[0].id, NX.settingsFind(P, "presenting")[0].id]; });
    ok(f[0] === "access" && f[1] === "access", "do not disturb when playing a game, and presenting, find them", f);
    await p.evaluate(() => { NX.setPref("dndGame", undefined); NX.closeAll(); NX.open("settings", { page: "system" }); });
    ok(await until(() => !!document.querySelector(".win[data-app=settings] .s-rel [data-p=access][data-find=Interaction]")), "System's Related settings lead to Notifications");
    await p.evaluate(() => NX.closeAll());
  });
  await part(b, "Gaming in Settings and Game Mode", async (p, H) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const api = (path, body) => p.evaluate((H, path, body) => fetch("/api" + path, { method: "POST", headers: H, body: JSON.stringify(body || {}) }).then((r) => r.json()).catch(() => ({})), H, path, body);
    const get = (path) => p.evaluate((H, path) => fetch("/api" + path, { headers: H }).then((r) => r.json()).catch(() => ({})), H, path);
    const mode = async () => (await get("/power/mode")).mode;
    const bat = () => p.evaluate(async () => { NX.battery = await NX.api("GET", "/battery"); document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "battery" })); return NX.battery; });
    const W = ".win[data-app=settings] ";
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "gaming" }); });
    ok(await until((W) => /Gaming/.test((document.querySelector(W + ".s-main h1") || {}).textContent || ""), 6000, W), "Settings has a Gaming page");
    const pg = await p.evaluate((W) => ({ h3: [...document.querySelectorAll(W + ".s-main h3")].map((x) => x.textContent), gb: (document.querySelector(W + "[data-pref=gbKey]") || {}).checked, gm: (document.querySelector(W + "[data-pref=gameMode]") || {}).checked, dg: (document.querySelector(W + "[data-pref=dndGame]") || {}).checked, fps: (document.querySelector(W + "[data-pref=recFps]") || {}).value, nav: [...document.querySelectorAll(W + ".s-nav span")].map((x) => x.textContent.trim()).filter(Boolean) }), W);
    ok(["Game Bar", "Captures", "Game Mode"].every((x) => pg.h3.includes(x)), "with Game Bar, Captures and Game Mode", pg.h3);
    ok(pg.gb === true && pg.gm === true && pg.dg === true && pg.fps === "15", "the Game Bar shortcut, Game Mode and Do not disturb while playing are on; recordings are 15 frames a second", pg);
    ok(pg.nav.indexOf("Gaming") === pg.nav.indexOf("Time & language") + 1 && pg.nav.indexOf("Accessibility") === pg.nav.indexOf("Gaming") + 1, "it sits between Time & language and Accessibility", pg.nav);
    const f = await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return ["game mode", "game bar", "recording frame rate", "gaming", "fps"].map((q) => (NX.settingsFind(P, q)[0] || {}).id); });
    ok(f.every((x) => x === "gaming"), "game mode, game bar, recording frame rate, gaming and fps find it", f);
    // the Game Bar shortcut can be turned off
    const key = () => p.evaluate(() => { dispatchEvent(new KeyboardEvent("keydown", { key: "g", metaKey: true, bubbles: true, cancelable: true })); return new Promise((r) => setTimeout(() => r(NX.gameBar.isOpen()), 300)); });
    await p.evaluate((W) => document.querySelector(W + "[data-pref=gbKey]").click(), W); await wait(200);
    ok(await p.evaluate(() => NX.prefs().gbKey === false), "the shortcut switch turns off");
    ok(!(await key()), "then Nebulux + G doesn't open Game Bar");
    ok(!(await p.evaluate(() => { document.dispatchEvent(new CustomEvent("nx:key", { detail: "gamebar" })); return new Promise((r) => setTimeout(() => r(NX.gameBar.isOpen()), 300)); })), "not over a full-screen game either (the key from the window manager)");
    await until((W) => !!document.querySelector(W + "[data-pref=gbKey]"), 3000, W);
    await p.evaluate((W) => document.querySelector(W + "[data-pref=gbKey]").click(), W); await wait(200);
    ok(await key(), "switched on again: Nebulux + G opens it");
    await p.evaluate(() => NX.gameBar.close()); await wait(200);
    await p.evaluate(() => NX.focus("settings")); await until((W) => !!document.querySelector(W + "[data-gbopen]"), 3000, W);
    await p.evaluate((W) => document.querySelector(W + "[data-gbopen]").click(), W);
    ok(await until(() => NX.gameBar.isOpen(), 3000), "Open Game Bar opens it");
    await p.evaluate(() => NX.gameBar.close()); await wait(200);
    // where captures go
    await p.evaluate(() => NX.focus("settings")); await until((W) => !!document.querySelector(W + "[data-capdir]"), 3000, W);
    await p.evaluate((W) => document.querySelector(W + '[data-capdir="Pictures/Screenshots"]').click(), W);
    ok(await until(() => { const c = document.querySelector(".win[data-app=files] .fx-crumbs"); return !!c && /Screenshots/.test(c.textContent) && /Pictures/.test(c.textContent); }, 8000), "Open folder shows Pictures > Screenshots in Files, made if it wasn't there yet");
    await p.evaluate(() => NX.close && NX.close("files")); await wait(300);
    await p.evaluate(() => NX.focus("settings")); await until((W) => !!document.querySelector(W + "[data-pref=recFps]"), 3000, W);
    await p.select(W + "[data-pref=recFps]", "30"); await p.evaluate((W) => document.querySelector(W + "[data-pref=recFps]").dispatchEvent(new Event("input", { bubbles: true })), W); await wait(200);
    ok(await p.evaluate(() => NX.prefs().recFps === 30), "recordings can be 30 frames a second");
    await p.evaluate(() => NX.screenRec.start());
    ok(await until(async () => (await (await fetch("/api/screenrec", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).recording === true, 8000), "a recording starts");
    ok((await get("/screenrec")).fps === 30, "at 30 frames a second", await get("/screenrec"));
    await p.evaluate(() => NX.screenRec.stop()); await until(async () => !(await (await fetch("/api/screenrec", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).recording, 8000);
    await p.evaluate(() => NX.setPref("recFps", undefined));
    // Game Mode: best performance while a game is in front and it's plugged in
    await api("/fake/power", { modes: ["power-saver", "balanced", "performance"], mode: "balanced" }); await api("/fake/ac", { on: true }); await bat();
    await p.evaluate(() => { NX.closeAll(); NX.set("gm-prev", null); NX.setPref("dndGame", false); });
    await p.evaluate(() => NX.open("mines")); await until(() => !!document.querySelector(".win[data-app=mines].active"));
    ok(await until(() => NX.gameMode.active(), 5000), "a game in front turns Game Mode on");
    ok(await until(async () => (await (await fetch("/api/power/mode", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).mode === "performance", 5000), "plugged in: the computer goes to best performance", await mode());
    await p.evaluate(() => { NX.toast("ignore"); document.querySelectorAll("#toasts .toast").forEach((t) => t.remove()); NX.notes.length = 0; });
    await p.evaluate(() => NX.update.consider()); await wait(4500);
    ok(await p.evaluate(() => !NX.notes.some((n) => /update is ready/.test(n.text || "")) && !document.querySelector(".upd-pop")), "an update waits until the game is done (no message, no dialog)");
    await p.evaluate(() => NX.open("notepad")); await until(() => !!document.querySelector(".win[data-app=notepad].active"));
    ok(await until(() => !NX.gameMode.active(), 5000), "another app in front: Game Mode goes off");
    ok(await until(async () => (await (await fetch("/api/power/mode", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).mode === "balanced", 5000) && await p.evaluate(() => NX.get("gm-prev", null) === null), "and the power mode goes back to what it was", await mode());
    await p.evaluate(() => NX.update.consider());
    ok(await until(() => NX.notes.some((n) => /update is ready/.test(n.text || "")), 6000), "then the update is offered");
    await until(() => !!document.querySelector(".upd-pop"), 5000); await p.evaluate(() => { const d = document.querySelector(".upd-pop"); if (d) d.remove(); });
    // on battery: no best performance, so the battery lasts
    await api("/fake/ac", { on: false }); await bat();
    await p.evaluate(() => NX.focus("mines")); ok(await until(() => NX.gameMode.active(), 5000), "on battery Game Mode still comes on (updates wait)");
    await wait(2500); ok((await mode()) === "balanced", "but the power mode stays", await mode());
    await api("/fake/ac", { on: true }); await bat();
    ok(await until(async () => (await (await fetch("/api/power/mode", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).mode === "performance", 5000), "plugged in during the game: best performance", await mode());
    await api("/fake/ac", { on: false }); await bat();
    ok(await until(async () => (await (await fetch("/api/power/mode", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).mode === "balanced", 5000), "unplugged during the game: back to the mode from before", await mode());
    // someone picks a mode during the game: theirs stays
    await api("/fake/ac", { on: true }); await bat(); await until(async () => (await (await fetch("/api/power/mode", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).mode === "performance", 5000);
    await api("/power/mode", { mode: "power-saver" });
    await p.evaluate(() => NX.focus("notepad")); await until(() => !NX.gameMode.active(), 5000); await wait(600);
    ok((await mode()) === "power-saver" && await p.evaluate(() => NX.get("gm-prev", null) === null), "a mode picked during the game stays afterwards", await mode());
    // off, and computers without a best performance mode
    await api("/fake/power", { mode: "balanced" });
    await p.evaluate(() => NX.setPref("gameMode", false)); await p.evaluate(() => NX.focus("mines")); await wait(2600);
    ok(!(await p.evaluate(() => NX.gameMode.active())) && (await mode()) === "balanced", "Game Mode off: nothing changes during games");
    await p.evaluate(() => { NX.setPref("gameMode", undefined); NX.focus("notepad"); }); await until(() => !NX.gameMode.active(), 5000);
    await api("/fake/power", { modes: ["power-saver", "balanced"], mode: "balanced" });
    await p.evaluate(() => NX.focus("mines")); ok(await until(() => NX.gameMode.active(), 5000), "a computer without best performance still gets Game Mode");
    await wait(600); ok((await mode()) === "balanced" && await p.evaluate(() => NX.get("gm-prev", null) === null), "and its power mode isn't touched", await mode());
    await p.evaluate(() => NX.focus("notepad")); await until(() => !NX.gameMode.active(), 5000);
    // the computer went off in the middle of a game
    await api("/fake/power", { modes: ["power-saver", "balanced", "performance"], mode: "performance" });
    await p.evaluate(() => NX.set("gm-prev", "balanced"));
    ok(await until(async () => (await (await fetch("/api/power/mode", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).mode === "balanced", 6000), "a mode left over from a game that didn't finish goes back", await mode());
    // a real game window (an installed game) counts as a game too
    const nat = await p.evaluate(() => { const id = Object.keys(NX.apps).find((k) => NX.apps[k].category === "Games" && NX.apps[k].native), keep = [NX.xwins, NX.xfront]; NX.xwins = [{ id: 4242, app: id, title: "Game" }]; NX.xfront = 4242; const g = NX.gameFront(); NX.xwins = [{ id: 4243, app: "google", title: "Web" }]; NX.xfront = 4243; const w = NX.gameFront(); [NX.xwins, NX.xfront] = keep; return { id, g, w }; });
    ok(!!nat.id && nat.g === true && nat.w === false, "an installed game in front counts as a game, the web browser doesn't", nat);
    await p.evaluate(() => { NX.setPref("dndGame", undefined); NX.closeAll(); NX.open("settings", { page: "gaming" }); });
    ok(await until((W) => !!document.querySelector(W + ".s-rel [data-p=system][data-find=Power]"), 6000, W), "Gaming's Related settings lead to the power mode");
    await p.evaluate(() => NX.closeAll());
  });
  await part(b, "Double-click a title bar", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const now = () => p.evaluate(() => { const w = NX.wins.get("notepad"); return { max: !!(w && w.max), min: !!(w && w.min) }; });
    const dbl = () => p.evaluate(() => { const t = document.querySelector(".win[data-app=notepad]:not(.closing) .titlebar"); t.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); return new Promise((r) => setTimeout(() => { const w = NX.wins.get("notepad"); r({ max: !!(w && w.max), min: !!(w && w.min) }); }, 400)); });
    await p.evaluate(() => { NX.closeAll(); NX.setPref("titleDbl", undefined); }); await wait(500); await p.evaluate(() => NX.open("notepad")); await until(() => !!document.querySelector(".win[data-app=notepad]:not(.closing) .titlebar")); await wait(300);
    const s0 = await now(); // (a phone opens windows maximized)
    let s = await dbl(); ok(s.max !== s0.max && !s.min, "at first a double-click maximizes (or restores a maximized window)", [s0, s]);
    s = await dbl(); ok(s.max === s0.max, "and again goes back", s);
    await p.evaluate(() => NX.open("settings", { page: "personal" }));
    ok(await until(() => !!document.querySelector(".win[data-app=settings] [data-titledbl]"), 8000), "Settings, Personalization, Multitasking has Double-click a title bar to");
    await p.select(".win[data-app=settings] [data-titledbl]", "min"); await wait(200);
    ok(await p.evaluate(() => NX.prefs().titleDbl === "min"), "Minimize can be picked");
    await p.evaluate(() => NX.focus("notepad")); await wait(200); s = await dbl(); ok(s.min, "then a double-click minimizes", s);
    await p.evaluate(() => { NX.setPref("titleDbl", "none"); NX.focus("notepad"); }); await wait(300); const s1 = await now(); s = await dbl(); ok(!s.min && s.max === s1.max, "Do nothing: nothing happens", [s1, s]);
    const f = await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return (NX.settingsFind(P, "double-click title bar")[0] || {}).id; });
    ok(f === "personal", "finding it opens Personalization", f);
    await p.evaluate(() => { NX.setPref("titleDbl", undefined); NX.closeAll(); });
  });
  await part(b, "Fonts in Personalization, and a sound when the volume changes", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "personal" }); });
    ok(await until(() => !!document.querySelector(".win[data-app=settings] [data-fontsopen]"), 8000), "Personalization has Fonts, with Open Fonts");
    await p.click(".win[data-app=settings] [data-fontsopen]");
    ok(await until(() => NX.wins.has("fonts") && !!document.querySelector(".win[data-app=fonts] .fnt-list"), 8000), "Open Fonts opens the Fonts app");
    const fp = await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return ["fonts", "install fonts"].map((q) => (NX.settingsFind(P, q)[0] || {}).id); });
    ok(fp[0] === "personal" && fp[1] === "personal", "finding fonts or install fonts opens Personalization", fp);
    // the volume click: off at first, then one click when the volume stops changing
    await p.evaluate(() => { NX.closeAll(); window.__vc = 0; NX.sounds.vol = () => { window.__vc++; }; NX.setPref("volFeedback", undefined); });
    await p.evaluate(() => NX.open("settings", { page: "system" }));
    ok(await until(() => !!document.querySelector('.win[data-app=settings] input[data-pref="volFeedback"]'), 8000), "System, Sound has Play a sound when the volume changes");
    ok(await p.evaluate(() => !document.querySelector('.win[data-app=settings] input[data-pref="volFeedback"]').checked), "it starts off");
    await p.evaluate(() => NX.setPref("volume", 40)); await wait(500);
    ok(await p.evaluate(() => window.__vc === 0), "while it is off, changing the volume makes no sound", await p.evaluate(() => window.__vc));
    await p.evaluate(() => { const c = document.querySelector('.win[data-app=settings] input[data-pref="volFeedback"]'); c.click(); }); await wait(200);
    ok(await p.evaluate(() => NX.prefs().volFeedback === true), "the switch turns it on");
    await p.evaluate(async () => { for (const v of [42, 44, 46, 48, 50]) { NX.setPref("volume", v); await new Promise((r) => setTimeout(r, 40)); } }); await wait(500);
    ok(await p.evaluate(() => window.__vc === 1), "dragging the volume clicks once, when it stops", await p.evaluate(() => window.__vc));
    await p.evaluate(() => NX.setPref("brightness", 60)); await wait(400);
    ok(await p.evaluate(() => window.__vc === 1), "other settings make no click");
    const vf = await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return (NX.settingsFind(P, "volume feedback")[0] || {}).id; });
    ok(vf === "system", "finding volume feedback opens System", vf);
    await p.evaluate(() => { NX.setPref("volFeedback", undefined); NX.setPref("volume", 50); NX.closeAll(); });
  });
  await part(b, "Battery saver turns on at a level you pick", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const set = (pc, ch) => p.evaluate((pc, ch) => { NX.battery = { present: true, percent: pc, charging: !!ch, minutes: 90 }; document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "battery" })); }, pc, ch);
    const SEL = '.win[data-app=settings]:not(.closing) select[data-pref="saverAt"]';
    await p.evaluate(() => { NX.closeAll(); NX.setPref("saver", false); NX.setPref("saverAuto", undefined); NX.setPref("saverAt", undefined); });
    await set(25);
    ok(await p.evaluate(() => NX.saverAt() === 20 && !NX.saverOn()), "at first it turns on at 20%, so not at 25%");
    await p.evaluate(() => NX.open("settings", { page: "system" }));
    ok(await until((S) => !!document.querySelector(S), 8000, SEL), "System, Power & battery has the level next to Turn on Battery saver by itself");
    ok(await p.evaluate((S) => document.querySelector(S).value === "20" && !document.querySelector(S).disabled, SEL), "showing 20%");
    await p.select(SEL, "30"); await wait(300);
    ok(await p.evaluate(() => NX.prefs().saverAt === 30 && NX.saverOn()), "picking 30% turns it on at 25%", await p.evaluate(() => NX.prefs().saverAt));
    await set(25, true); ok(await p.evaluate(() => !NX.saverOn()), "but never while charging");
    await p.evaluate(() => NX.setPref("saverAt", 100)); await set(90);
    ok(await p.evaluate(() => NX.saverOn()), "Always: on whenever the computer runs on battery");
    await p.evaluate(() => NX.setPref("saverAt", 10)); await set(15);
    ok(await p.evaluate(() => !NX.saverOn()), "10%: not yet at 15%");
    // the warning at 20% tells the truth about Battery saver
    await p.evaluate(() => { window.__t = []; const t0 = NX.toast; NX.toast = (x, ...a) => { window.__t.push(String(x)); return t0(x, ...a); }; }); await set(60); await set(19);
    const tw = await p.evaluate(() => window.__t.find((x) => /Battery is at/.test(x)) || "");
    ok(/Turn on Battery saver/.test(tw) && !/Battery saver is on/.test(tw), "at 19% with the level at 10%, the warning doesn't say Battery saver is on", tw);
    await p.evaluate(() => NX.setPref("saverAuto", false)); await p.evaluate(() => { NX.closeAll(); }); await wait(500); await p.evaluate(() => NX.open("settings", { page: "system" }));
    ok(await until((S) => !!document.querySelector(S) && document.querySelector(S).disabled, 8000, SEL), "with the switch off, the level can't be changed");
    const fz = await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return (NX.settingsFind(P, "energy saver")[0] || {}).id; });
    ok(fz === "system", "finding energy saver opens System", fz);
    await p.evaluate(() => { NX.setPref("saverAuto", undefined); NX.setPref("saverAt", undefined); NX.setPref("saver", false); NX.closeAll(); }); await set(76); await wait(600);
  });
  await part(b, "Battery saver lowers the screen brightness, and puts it back", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(100); } return false; };
    const set = (pc, ch) => p.evaluate((pc, ch) => { NX.battery = { present: true, percent: pc, charging: !!ch, minutes: 90 }; document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "battery" })); }, pc, ch);
    const screen = (v) => until((v) => NX.api("GET", "/brightness").then((r) => r.brightness === v), 4000, v);
    const shown = () => p.evaluate(() => NX.api("GET", "/brightness").then((r) => r.brightness));
    await p.evaluate(() => { NX.closeAll(); NX.setPref("saver", false); NX.setPref("saverAuto", undefined); NX.setPref("saverAt", undefined); NX.setPref("saverDim", undefined); NX.setPref("brightness", 80); });
    await set(76);
    ok(await p.evaluate(() => NX.hw.brightness === true) && await screen(80), "the screen's brightness can be changed here, and it is 80%", await shown());
    await set(15);
    ok(await p.evaluate(() => NX.saverOn()) && await screen(56), "at 15% Battery saver comes on and the screen goes a third darker (80% to 56%)", await shown());
    ok(await p.evaluate(() => NX.prefs().brightness === 80), "while the brightness you set stays 80%");
    await p.evaluate(() => NX.open("settings", { page: "system" }));
    const T = '.win[data-app=settings]:not(.closing) input[data-pref="saverDim"]';
    ok(await until((S) => { const t = document.querySelector(S); return !!t && t.checked && /Lower the screen brightness with Battery saver/.test(t.closest(".s-row, .row, div").parentElement.textContent); }, 8000, T), "Power & battery has Lower the screen brightness with Battery saver, on at first");
    await p.evaluate((S) => document.querySelector(S).click(), T);
    ok(await p.evaluate(() => NX.prefs().saverDim === false) && await screen(80), "turned off, the screen goes back to 80% though Battery saver stays on", await shown());
    await p.evaluate(() => NX.setPref("saverDim", true));
    ok(await screen(56), "turned on again, it is darker again", await shown());
    await p.evaluate(() => NX.setPref("brightness", 50));
    ok(await screen(35), "moving the brightness slider while Battery saver is on: a third below the new level (50% to 35%)", await shown());
    await set(15, true);
    ok(await p.evaluate(() => !NX.saverOn()) && await screen(50), "plugged in, Battery saver goes off and the brightness is back to 50%", await shown());
    const fz = await p.evaluate(() => { const P = NX.settingsPages.filter((x) => !x.under && x.id !== "home"); return (NX.settingsFind(P, "dim the screen with battery saver")[0] || {}).id; });
    ok(fz === "system", "finding dim the screen with battery saver opens System", fz);
    await p.evaluate(() => { NX.setPref("saverDim", undefined); NX.setPref("saverAuto", undefined); NX.setPref("saverAt", undefined); NX.setPref("saver", false); NX.setPref("brightness", 80); NX.closeAll(); }); await set(76); await wait(600);
  });
  await part(b, "The background never goes blank when a new picture is slow or fails to arrive", async (p) => {
    const until = async (f, ms = 6000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(150); } return false; };
    const cdp = await p.target().createCDPSession(), tag = "t" + Date.now(); let n = 0, mode = "hang";
    cdp.on("Fetch.requestPaused", (e) => { n++; if (n === 1 && mode === "hang") return; if (n === 1) return cdp.send("Fetch.failRequest", { requestId: e.requestId, errorReason: "Failed" }).catch(() => {}); cdp.send("Fetch.continueRequest", { requestId: e.requestId }).catch(() => {}); });
    await cdp.send("Fetch.enable", { patterns: ["13", "15"].map((i) => ({ urlPattern: "*img/wall-" + i + ".jpg*" + tag + "*", requestStage: "Request" })) }); // (in these patterns * is any text, ? is one letter, and there are no [ ] sets)
    const W = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--wall").trim());
    await p.evaluate(() => { NX.closeAll(); window.__wu = NX.wallpaperURL; }); await wait(400);
    const before = await W();
    // the new picture's download hangs (never answered)
    await p.evaluate((tag) => { NX.wallpaperURL = () => new URL("img/wall-13.jpg?" + tag, location.href).href; document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "wallpaper-time" })); }, tag);
    await wait(2500);
    ok((await W()) === before, "while the new picture hangs, the desktop keeps the picture it has, not a plain dark color", await W());
    ok(await until((tag) => getComputedStyle(document.documentElement).getPropertyValue("--wall").includes("wall-13.jpg?" + tag + "&nxr=1"), 16000, tag), "10 seconds later it asks again, and the new picture goes up", n);
    // the next picture's download fails
    n = 0; mode = "fail"; const mid = await W();
    await p.evaluate((tag) => { NX.wallpaperURL = () => new URL("img/wall-15.jpg?" + tag, location.href).href; document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "wallpaper-time" })); }, tag);
    await wait(500);
    ok((await W()) === mid, "when a download fails, the picture before stays", await W());
    ok(await until((tag) => getComputedStyle(document.documentElement).getPropertyValue("--wall").includes("wall-15.jpg?" + tag + "&nxr=1"), 6000, tag), "and it tries again a second later and shows the new one", n);
    await cdp.send("Fetch.disable"); await cdp.detach();
    await p.evaluate(() => { NX.wallpaperURL = window.__wu; document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "wallpaper-time" })); }); await wait(800);
    ok(/img\/wall-\d+\.jpg\)?$/.test(await W()), "and the normal background comes back afterwards", await W());
  });
  await part(b, "Setup offers a guest start on a USB that doesn't save changes, however late the computer answers", async (p, H) => {
    let delay = 0; await p.setRequestInterception(true);
    p.on("request", (r) => { if (delay && /\/api\/system(\?|$)/.test(r.url())) setTimeout(() => r.continue().catch(() => {}), delay); else r.continue().catch(() => {}); });
    const h1 = () => p.evaluate(() => (document.querySelector("#oobe h1") || {}).textContent || "");
    const setup = async (ms, q) => { delay = 0; await p.evaluate((x) => fetch("/api/fake/reset", { method: "POST", headers: x }), H).catch(() => {}); await p.evaluate(() => localStorage.clear()); delay = ms; await p.goto(OS + "?fast" + q, { waitUntil: "load" }); await wait(700); };
    const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(100); } return false; };
    for (const ms of [0, 1500]) { await setup(ms, "&nopersist"); ok(await until(async () => /doesn't save changes/.test(await h1()), 5000), "setup offers to start without setting up" + (ms ? ", also when the answer comes 1.5 seconds late" : ""), await h1()); }
    await setup(1500, "&nopersist"); await p.focus("#oobe [name=n]"); await p.keyboard.type("Sam"); await wait(1800);
    ok(/Who's going to use/.test(await h1()) && await p.evaluate(() => document.querySelector("#oobe [name=n]").value === "Sam"), "a name that's being typed stays", await h1());
    await setup(0, ""); await wait(800);
    ok(/Who's going to use/.test(await h1()), "a USB that saves changes goes straight to setup", await h1());
    delay = 0; await p.setRequestInterception(false);
  });
  console.log(failed ? failed + " FAILED" : "all passed"); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
