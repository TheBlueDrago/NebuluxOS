// What came with 4.9.9: Family (children's accounts, screen time, apps, websites). node tests/apps59.cjs [W H] [theme] (port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), OS = "http://127.0.0.1:7777/";
const w = +process.argv[2] || 1366, h = +process.argv[3] || 768, theme = process.argv[4] || "dark"; let failed = 0;
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };

// the website rules on their own: what each one catches
{
  const R = require("../system/helper/family.js").rules({ yt: true, block: ["example.com", "bad name"] }), re = (r) => new RegExp(r.condition.regexFilter);
  const g = R.find((r) => r.action.type === "redirect" && r.action.redirect.transform && r.action.redirect.transform.queryTransform.addOrReplaceParams[0].key === "safe");
  const ga = R.find((r) => r.action.type === "allow" && /google/.test(r.condition.regexFilter));
  const ads = R.filter((r) => r.action.type === "redirect" && r.action.redirect.url && r.condition.regexFilter), ad = { condition: { regexFilter: ads.map((r) => "(?:" + r.condition.regexFilter + ")").join("|") } };
  ok(R.length === 11 && R.every((r, i) => r.id === 900 + i), "the website rules: 11 of them, numbered 900 and up", R.map((r) => r.id));
  ok(R.some((r) => r.condition.requestDomains && r.condition.requestDomains.join() === "duckduckgo.com" && r.action.redirect.url === "http://127.0.0.1:7777/blocked.html") && !R.some((r) => /duckduckgo/.test(r.condition.regexFilter || "")), "DuckDuckGo doesn't open for a child (Nebulux OS searches with Google)");
  ok(re(g).test("https://www.google.com/search?q=cats") && re(g).test("https://google.co.uk/search?q=x") && !re(g).test("https://www.google.com/maps?q=x"), "Google searches get SafeSearch");
  ok(re(ga).test("https://www.google.com/search?q=cats&safe=active") && ga.priority > g.priority, "and a search that has it already goes through");
  ok(re(ad).test("https://www.pornhub.com/") && re(ad).test("http://xnxx.com") && !re(ad).test("https://www.essex.ac.uk/") && !re(ad).test("https://example.com/porn-facts") && !re(ad).test("https://www.wikipedia.org/"), "grown-up sites are caught by name, but not Essex or a page that only mentions it");
  ok(R.some((r) => r.action.type === "modifyHeaders" && r.action.requestHeaders[0].header === "YouTube-Restrict" && r.condition.requestDomains.includes("youtube.com")), "YouTube gets Restricted Mode");
  ok(R.some((r) => r.condition.requestDomains && r.condition.requestDomains.length === 1 && r.condition.requestDomains[0] === "example.com" && r.action.redirect.url === "http://127.0.0.1:7777/blocked.html"), "the sites a grown-up blocked go to the blocked page (and a bad name is left out)");
  ok(require("../system/helper/family.js").rules({ yt: false, block: [] }).length === 9, "without YouTube or blocked sites there are just the 9 search and grown-up rules");
  ok(ads.length === 4 && R.every((r) => !r.condition.regexFilter || r.condition.regexFilter.length < 110), "the grown-up site names are split over 4 short rules (the browser refuses a pattern that is too big, and then none go in)", ads.map((r) => r.condition.regexFilter.length));
}

(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 });
  const c = await b.createBrowserContext(), p = await c.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.setViewport({ width: w, height: h }); await p.goto(OS + "?fast", { waitUntil: "load" }); await wait(700);
  const H = await p.evaluate(() => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" })); await p.evaluate((q) => fetch("/api/fake/reset", { method: "POST", headers: q }), H);
  await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(700);
  await p.evaluate((l) => { NX.setPref("theme", l ? "light" : "dark"); document.documentElement.dataset.theme = l ? "light" : "dark"; NX.set("family-rules", {}); NX.set("family-used", {}); }, theme === "light");
  const A = ".win[data-app=family] ";
  const until = async (f, ms = 8000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(120); } return false; };
  const txt = (s) => p.evaluate((s) => (document.querySelector(s) || {}).textContent || "", s);
  const web = () => p.evaluate((q) => fetch("/api/family/web", { headers: q }).then((r) => r.json()), H);
  const approve = async (pw) => { await p.waitForSelector(".fam-ask input[name=p]", { visible: true, timeout: 5000 }); await p.type(".fam-ask input[name=p]", pw); await p.click(".fam-ask [type=submit]"); await wait(500); };
  const signIn = async (name, pw) => {
    await p.evaluate(() => NX.shell.signOut()); await wait(1300);
    const id = await p.evaluate((n) => NX.users().find((u) => u.name === n).id, name);
    await p.evaluate((id) => { const L = document.querySelector("#lock"); if (L.className === "locked") L.click(); document.querySelector(`#lock [data-u="${id}"]`).click(); }, id); await wait(400);
    if (pw != null) { await p.type("#lk-panel input[name=p]", pw); await p.keyboard.press("Enter"); await wait(1400); }
  };
  try {
    // ---------- a grown-up adds a child ----------
    await p.evaluate(() => NX.open("family")); await wait(600);
    ok(await until(() => /Add a child/.test(document.querySelector(".win[data-app=family] .famy-main").textContent) && document.querySelector(".win[data-app=family] .famy-new")), "Family starts on Add a child");
    await p.type(A + ".famy-new [name=n]", "Milo"); await p.type(A + ".famy-new [name=p]", "milo1"); await p.type(A + ".famy-new [name=p2]", "milo2"); await p.click(A + ".famy-new [type=submit]"); await wait(300);
    ok(/don't match/.test(await txt(A + ".famy-msg")), "it says when the two passwords don't match");
    await p.evaluate((A) => { const f = document.querySelector(A + ".famy-new"); f.p2.value = "milo1"; }, A); await p.click(A + ".famy-new [type=submit]"); await wait(500);
    const kid = await p.evaluate(() => (NX.users().find((u) => u.name === "Milo") || {}));
    ok(kid.kid === true && !kid.guest, "Milo's account is a child's account");
    ok(await p.evaluate((A) => document.querySelector(A + ".famy-kid.on") && /Milo/.test(document.querySelector(A + ".famy-kid.on").textContent) && document.querySelector(A + '[data-tab="time"][aria-selected=true]'), A), "and Family shows Milo, on Screen time");
    ok(await p.evaluate((id) => { const r = NX.family.rules(id); return r.web && r.yt && r.store && !r.winprogs && r.apps.includes("terminal") && !r.limitOn && !r.hoursOn; }, kid.id), "at first: websites filtered, Terminal and Windows programs off, the Store asks, no time limit");

    // ---------- screen time ----------
    await p.click(A + '[data-tog="limitOn"]'); await wait(250);
    ok(await p.evaluate((A) => document.querySelectorAll(A + ".famy-days select").length === 7, A), "turning on the daily limit shows a limit for each day");
    await p.select(A + "[data-all]", "30"); await wait(250);
    ok(await p.evaluate((id) => NX.family.rules(id).limit.every((m) => m === 30), kid.id), "Every day sets all seven days");
    await p.select(A + '[data-day="6"]', "120"); await wait(200);
    ok(await p.evaluate((id) => NX.family.rules(id).limit[6] === 120 && NX.family.rules(id).limit[0] === 30, kid.id), "and one day can be different (Saturday 2 hours)");
    await p.click(A + '[data-tog="hoursOn"]'); await wait(250);
    ok(await p.evaluate((A) => document.querySelectorAll(A + "[data-h]").length === 2, A), "Computer time shows From and To");
    ok(await p.evaluate(() => { const F = NX.family, r = { from: "07:00", to: "21:00" }, at = (hh, mm) => { const d = new Date(); d.setHours(hh, mm, 0, 0); return d; };
      const late = { from: "20:00", to: "02:00" }; return F.inHours(r, at(7, 0)) && F.inHours(r, at(20, 59)) && !F.inHours(r, at(21, 0)) && !F.inHours(r, at(6, 59)) && F.inHours(late, at(23, 0)) && F.inHours(late, at(1, 0)) && !F.inHours(late, at(12, 0)); }), "computer time works out the hours, also past midnight");
    await p.click(A + '[data-tog="hoursOn"]'); await wait(200);

    // ---------- apps ----------
    await p.click(A + '[data-tab="apps"]'); await wait(300);
    ok(await p.evaluate((A) => document.querySelector(A + '[data-tog="app:terminal"]').getAttribute("aria-checked") === "false" && document.querySelector(A + '[data-tog="app:notepad"]').getAttribute("aria-checked") === "true", A), "Apps: Terminal is off, Notepad is on");
    await p.type(A + ".famy-find", "note"); await wait(200);
    ok(await p.evaluate((A) => { const v = [...document.querySelectorAll(A + ".famy-apps .famy-app")].filter((x) => !x.hidden); return v.length >= 1 && v.every((x) => /note/i.test(x.textContent)); }, A), "Find an app narrows the list");
    await p.click(A + '[data-tog="app:notepad"]'); await wait(250);
    ok(await p.evaluate((id) => NX.family.rules(id).apps.includes("notepad"), kid.id), "turning Notepad off saves it");

    // ---------- websites ----------
    await p.click(A + '[data-tab="web"]'); await wait(300);
    await p.type(A + ".famy-addsite [name=s]", "https://www.Example.com/page?x=1"); await p.keyboard.press("Enter"); await wait(300);
    ok(await p.evaluate((id) => JSON.stringify(NX.family.rules(id).block) === '["example.com"]', kid.id) && /example\.com/.test(await txt(A + ".famy-sites")), "blocking a website keeps just its name: example.com");
    await p.type(A + ".famy-addsite [name=s]", "games.test"); await p.keyboard.press("Enter"); await wait(300);
    await p.click(A + '[data-unblock="games.test"]'); await wait(250);
    ok(await p.evaluate((id) => JSON.stringify(NX.family.rules(id).block) === '["example.com"]', kid.id), "Allow takes one off the list");
    await p.screenshot({ path: __dirname + "/shots/apps59-family-" + w + ".png" });

    // ---------- Milo signs in ----------
    ok(!(await web()).on, "while a grown-up is signed in the website filter is off");
    await signIn("Milo", "milo1");
    ok(await p.evaluate(() => NX.me && NX.me.name === "Milo" && NX.me.kid), "Milo signs in");
    ok(await until(async () => (await (await fetch("/api/family/web", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).on, 4000), "and the website filter turns on for him", await web());
    await p.evaluate(() => NX.open("notepad")); await wait(500);
    ok(await p.evaluate(() => !NX.wins.has("notepad") && /Notepad is turned off/.test((document.querySelector(".nx-ask") || {}).textContent || "")), "Notepad doesn't open: it says a grown-up turned it off");
    await p.click(".nx-ask [type=submit]"); await wait(300);
    ok(await p.evaluate(() => !!document.querySelector(".fam-ask") && /Ada/.test(document.querySelector(".fam-ask").textContent)), "Ask a grown-up: Ada can say yes");
    await p.type(".fam-ask input[name=p]", "wrong1"); await p.click(".fam-ask [type=submit]"); await wait(500);
    ok(/incorrect/.test(await txt(".fam-err")), "a wrong password doesn't work");
    await p.evaluate(() => { document.querySelector(".fam-ask input[name=p]").value = ""; }); await approve("nebula1");
    ok(await until(() => NX.wins.has("notepad"), 3000) && await p.evaluate((id) => !NX.family.rules(id).apps.includes("notepad"), kid.id), "with Ada's password Notepad opens, and stays on for Milo");
    await p.evaluate(() => NX.closeAll()); await wait(300);
    await p.evaluate(() => NX.openExe("/home/nebulux/Downloads/game.exe")); await wait(400);
    ok(/Windows programs are turned off/.test(await txt(".nx-ask")), "Windows programs don't open for him");
    await p.click(".nx-ask [data-x]"); await wait(200);
    ok(await p.evaluate(() => !document.querySelector(".nx-ask") && !document.querySelector(".fam-ask")), "OK just closes the note");

    // ---------- the Store asks ----------
    const app = await p.evaluate(() => Object.keys(NX.apps).find((id) => !NX.apps[id].builtIn && !NX.apps[id].transient && !NX.prefs().installed.includes(id) && NX.apps[id].url));
    await p.evaluate(() => NX.open("store")); await wait(800);
    await p.evaluate((id) => { const g = document.querySelector(`.win[data-app=store] [data-get="${id}"]`); if (g) g.click(); else NX.family.storeAsk(id); }, app); await wait(400);
    ok(await p.evaluate(() => /would like this app/.test((document.querySelector(".fam-ask") || {}).textContent || "")), "getting an app from the Store asks a grown-up first");
    await p.click(".fam-ask [data-x]"); await wait(1500);
    ok(await p.evaluate((id) => !NX.prefs().installed.includes(id), app), "Cancel: nothing is installed");
    await p.evaluate(() => NX.closeAll()); await wait(300);

    // ---------- Milo's own view, and Settings ----------
    await p.evaluate(() => NX.open("family")); await wait(500);
    ok(/Your computer time/.test(await txt(A + ".famy-main")) && /left/.test(await txt(A + ".famy-big")) && await p.evaluate((A) => document.querySelector(A + ".famy-side").hidden, A), "Milo sees his own time left in Family, and can't change it");
    await p.evaluate(() => { NX.closeAll(); NX.open("settings", { page: "accounts" }); }); await wait(700);
    await p.evaluate(() => { const b = [...document.querySelectorAll(".win[data-app=settings] [data-p], .win[data-app=settings] .s-nav button")].find((x) => /Accounts/.test(x.textContent)); if (b) b.click(); }); await wait(500);
    ok(await p.evaluate(() => /Other users/.test(document.querySelector(".win[data-app=settings]").textContent) && !document.querySelector(".win[data-app=settings] [data-rmuser]")), "in Settings Milo can't remove other accounts");
    ok(await p.evaluate(() => /Your computer time/.test(document.querySelector(".win[data-app=settings]").textContent)), "and Settings shows Your computer time");
    await p.evaluate(() => NX.closeAll()); await wait(300);

    // ---------- time's up ----------
    const lim = await p.evaluate((id) => NX.family.limitMin(id), kid.id);
    await p.evaluate((id, lim) => { const r = NX.family.rec(id); r.secs = (lim - 4) * 60; r.warned = []; NX.family.setRec(id, r); NX.family.check(); }, kid.id, lim); await wait(300);
    ok(await p.evaluate(() => /5 minutes of computer time left/.test(document.body.textContent)), "5 minutes before the end a note says so");
    await p.evaluate((id, lim) => { const r = NX.family.rec(id); r.secs = (lim - 0.5) * 60; NX.family.setRec(id, r); NX.family.check(); }, kid.id, lim); await wait(300);
    ok(await p.evaluate(() => /1 minute of computer time left/.test(document.body.textContent)), "and 1 minute before");
    await p.evaluate((id, lim) => { const r = NX.family.rec(id); r.secs = lim * 60; NX.family.setRec(id, r); NX.family.check(); }, kid.id, lim); await wait(900);
    ok(await p.evaluate(() => !document.querySelector("#lock").hidden && NX.me === null), "when time's up the computer locks");
    await p.evaluate(() => { const L = document.querySelector("#lock"); if (L.className === "locked") L.click(); }); await wait(400);
    ok(/Time's up for today/.test(await txt("#lk-panel")) && await p.evaluate(() => !document.querySelector("#lk-panel input[name=p]")), "the sign-in screen says Time's up, with no password box");
    await p.click("#lk-panel [data-fam=ask]"); await wait(300);
    ok(await p.evaluate(() => document.querySelectorAll(".fam-ask select option").length === 5), "Ask a grown-up for more time: 15 minutes up to the rest of today");
    await p.select(".fam-ask select", "15"); await approve("nebula1");
    ok(await p.evaluate(() => !!document.querySelector("#lk-panel input[name=p]")), "with a grown-up's password Milo can sign in again");
    await p.type("#lk-panel input[name=p]", "milo1"); await p.keyboard.press("Enter"); await wait(1400);
    ok(await p.evaluate((id) => NX.me && NX.me.id === id && NX.family.granted(id) && Math.abs(NX.family.rec(id).until - Date.now() - 15 * 60e3) < 60e3, kid.id), "and he has 15 more minutes");

    // ---------- the sign-in screen with children ----------
    await p.evaluate(() => NX.shell.signOut()); await wait(1300);
    await p.evaluate(() => { const L = document.querySelector("#lock"); if (L.className === "locked") L.click(); const a = document.querySelector('#lock [data-a="add"]'); a.click(); }); await wait(400);
    ok(await p.evaluate(() => /Add an account\?/.test((document.querySelector(".fam-ask") || {}).textContent || "")), "Add account asks a grown-up when there are children");
    await p.click(".fam-ask [data-x]"); await wait(300);
    ok(await p.evaluate(() => !document.querySelector(".fam-ask") && document.querySelector("#oobe").hidden), "Cancel stays on the sign-in screen");

    // ---------- Ada again ----------
    await signIn("Ada", "nebula1");
    ok(await until(async () => !(await (await fetch("/api/family/web", { headers: { "x-nx": window.NX_NATIVE.token } })).json()).on, 4000), "when Ada signs in the website filter turns off");
    await p.evaluate(() => NX.open("family")); await wait(600);
    ok(await p.evaluate((A) => document.querySelectorAll(A + ".famy-col").length === 7 && /Has extra time/.test(document.querySelector(A + ".famy-head").textContent), A), "Overview: a week of screen time, and Milo has extra time");
    await p.click(A + "[data-do=ungive]"); await wait(250);
    ok(await p.evaluate((id) => !NX.family.granted(id) && NX.family.why(id) === "time", kid.id), "End extra time: his time is up again");
    await p.click(A + '[data-give="30"]'); await wait(250);
    ok(await p.evaluate((id) => NX.family.granted(id) && NX.family.why(id) === "", kid.id), "giving 30 minutes from Family works");
    await p.click(A + '[data-tab="acct"]'); await wait(300);
    await p.type(A + ".famy-pw [name=p]", "newpw1"); await p.type(A + ".famy-pw [name=p2]", "newpw1"); await p.click(A + ".famy-pw [type=submit]"); await wait(500);
    ok(await p.evaluate(async (id) => { try { await NX.checkPassword(id, "newpw1"); return true; } catch (e) { return false; } }, kid.id), "a grown-up can set a new password for Milo");
    await p.evaluate(() => { const w = document.querySelector(".win[data-app=family]"); window.__w = w.style.width; w.style.width = "420px"; }); await wait(400);
    ok(await p.evaluate((A) => document.querySelector(A + ".famy").classList.contains("one"), A), "a narrow window puts the children on top");
    await p.evaluate(() => { const w = document.querySelector(".win[data-app=family]"); w.style.width = window.__w; }); await wait(300); // (a window always has a width of its own)
    await p.click(A + "[data-do=rm]"); await p.waitForSelector(".nx-ask [type=submit]", { visible: true, timeout: 5000 }); await p.click(".nx-ask [type=submit]"); await wait(400);
    ok(await p.evaluate((id) => !NX.users().some((u) => u.id === id) && !NX.get("family-rules", {})[id], kid.id), "Remove takes Milo's account and his limits away");
    ok(/Add a child/.test(await txt(A + ".famy-main")), "and Family is back to Add a child");
    ok(await p.evaluate(() => NX.icon("family", 20).includes("svg")), "the Family icon draws");
    const bl = await p.evaluate(() => fetch("/blocked.html").then(async (r) => ({ s: r.status, t: await r.text() })));
    ok(bl.s === 200 && /This website is blocked/.test(bl.t), "the blocked page is there");
  } catch (e) { ok(false, "Family stopped: " + e.message); }
  ok(!errs.length, "no errors", errs.slice(0, 3));
  await c.close();
  console.log(failed ? failed + " FAILED" : "all passed"); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
