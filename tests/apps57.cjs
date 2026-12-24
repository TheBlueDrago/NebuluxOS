// What came with 4.9.7: Mail, its own app (accounts, reading, writing, drafts, attachments, folders). node tests/apps57.cjs [W H] (port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), OS = "http://127.0.0.1:7777/";
const w = +process.argv[2] || 1366, h = +process.argv[3] || 768, theme = process.argv[4] || "dark"; let failed = 0;
const ok = (c, m, x) => { if (!c) { failed++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  ", m); };
async function part(b, name, fn) {
  console.log("-- " + name); const c = await b.createBrowserContext(), p = await c.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.setViewport({ width: w, height: h }); await p.goto(OS + "?fast", { waitUntil: "load" }); await wait(700);
  const H = await p.evaluate(() => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" })); await p.evaluate((q) => fetch("/api/fake/reset", { method: "POST", headers: q }), H); await require("./setup.cjs")(p, "Ada", "nebula1"); await wait(700);
  try { await fn(p); } catch (e) { ok(false, name + " stopped: " + e.message); } ok(!errs.length, name + ": no errors", errs.slice(0, 3)); await c.close();
}
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 });
  const tiny = w < 700;
  await part(b, "Mail", async (p) => {
  const phone = w < 700; const H0 = await p.evaluate(() => ({ "x-nx": window.NX_NATIVE.token, "Content-Type": "application/json" }));
  await p.evaluate((l) => { NX.setPref("theme", l ? "light" : "dark"); document.documentElement.dataset.theme = l ? "light" : "dark"; NX.closeAll(); NX.setData("mail-set", { undo: 0 }); NX.setData("mail-drafts", []); }, theme === "light");
  await p.evaluate(async (h) => { const r = await fetch("/api/mail/accounts", { headers: h }); const j = await r.json(); for (const a of j.accounts) await fetch("/api/mail/remove", { method: "POST", headers: h, body: JSON.stringify({ id: a.id }) }); await fetch("/api/fake/mail-reset", { method: "POST", headers: h, body: "{}" }); }, H0);
  const A = ".win[data-app=mail] ";
  const until = async (f, ms = 8000, arg) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(f, arg).catch(() => false)) return true; await wait(120); } return false; };
  const click = async (sel) => { if (phone && /\.ml-m\[|\.ml-m\.draft|\.ml-new|\.ml-f\[|data-a=set/.test(sel) && await p.evaluate(() => document.querySelector(".win[data-app=mail] .ml").classList.contains("reading"))) { const bk = await p.$(".win[data-app=mail] .ml-rt [data-r=back], .win[data-app=mail] .ml-rt [data-c=close]"); if (bk) { await bk.click(); await wait(300); } }
    if (phone && /\.ml-f\[|\.ml-new|data-a=set/.test(sel) && !await p.evaluate(() => document.querySelector(".win[data-app=mail] .ml").classList.contains("navo"))) { await p.click(".win[data-app=mail] [data-a=nav]").then(() => wait(250)).catch(async (e) => { console.log("NAVFAIL", sel, await p.evaluate(() => document.querySelector(".win[data-app=mail] .ml").className + " " + getComputedStyle(document.querySelector(".win[data-app=mail] .ml-mid")).display)); throw e; }); await wait(300); }
    await p.waitForSelector(sel, { visible: true, timeout: 6000 }); await p.click(sel).catch((e) => (/detached|not clickable/.test(e.message) ? wait(300).then(() => p.click(sel)) : Promise.reject(e))).catch(async (e) => { console.log("CLICKFAIL", sel, await p.evaluate(() => document.querySelector(".win[data-app=mail] .ml").className)); throw e; }); if (phone) await wait(350); };
  await p.evaluate(() => NX.open("mail")); await wait(700);
  ok(await until(() => /Welcome to Mail/.test(document.querySelector(".win[data-app=mail] .ml-read").textContent)), "with no account, Mail starts at adding one");
 
  ok(await p.evaluate((A) => [...document.querySelectorAll(A + ".ml-prov button span")].map((b) => b.textContent.trim()).join(",") === "Gmail,Yahoo Mail,iCloud Mail,AOL Mail,Outlook.com,Other email", A), "the services: Gmail, Yahoo, iCloud, AOL, Outlook.com, Other");
  await click(A + '.ml-prov [data-p="microsoft"]'); ok(await until(() => /Microsoft's own sign-in/.test(document.querySelector(".win[data-app=mail] .ml-add").textContent)), "Outlook.com points to the Outlook app");
  await click(A + '[data-p="back"]'); await click(A + '.ml-prov [data-p="gmail"]');
  ok(await until(() => /app password/.test(document.querySelector(".win[data-app=mail] .ml-help").textContent) && !!document.querySelector(".win[data-app=mail] [data-p=link]")), "Gmail says how to make an app password, with a button");
  // 5.1: the cursor goes into the first field by itself, but it stays where you put it (the rest of a password was typed into the email field)
  await click(A + '[data-p="back"]'); ok(await p.evaluate(async (A) => { document.querySelector(A + '.ml-prov [data-p=""]').click(); await new Promise((r) => setTimeout(r, 150)); return document.activeElement.name; }, A) === "email", "the cursor is in the first field");
  await click(A + '[data-p="back"]'); ok(await p.evaluate(async (A) => { document.querySelector(A + '.ml-prov [data-p=""]').click(); document.querySelector(A + "input[name=pass]").focus(); await new Promise((r) => setTimeout(r, 150)); return document.activeElement.name; }, A) === "pass", "in another field already, it stays there");
  await click(A + '[data-p="back"]'); await click(A + '.ml-prov [data-p=""]');
  await p.type(A + "input[name=email]", "ada@nebulux.test"); await p.type(A + "input[name=pass]", "wrong"); await p.evaluate((A) => document.querySelector(A + "input[name=email]").dispatchEvent(new Event("change")), A); await wait(300);
  ok(await p.evaluate((A) => document.querySelector(A + "input[name=ih]").value === "127.0.0.1", A), "the server settings fill in by themselves");
  await click(A + ".ml-af [type=submit]"); ok(await until(() => /isn't right/.test(document.querySelector(".win[data-app=mail] .ml-msg").textContent)), "a wrong password says so");
 
  await p.evaluate((A) => { const i = document.querySelector(A + "input[name=pass]"); i.value = ""; }, A); await p.type(A + "input[name=pass]", "nebula1"); await click(A + ".ml-af [type=submit]");
  ok(await until(() => document.querySelectorAll(".win[data-app=mail] .ml-m[data-uid]").length === 6, 12000), "signed in: the Inbox shows 6 emails");
  ok(await p.evaluate((A) => { const F = [...document.querySelectorAll(A + ".ml-f[data-f]")].map((b) => b.querySelector("span").textContent); return F[0] === "Inbox" && F.includes("Sent") && F.includes("Trash") && F.includes("Family"); }, A), "the folders show, Inbox first");
  ok(await p.evaluate((A) => document.querySelector(A + '.ml-f[data-f="INBOX"] b').textContent === "4", A), "the Inbox says 4 unread");
  ok(await p.evaluate((A) => [...document.querySelectorAll(A + ".ml-g")].map((g) => g.textContent).includes("Today"), A), "emails are grouped by day");
  ok(await p.evaluate((A) => document.querySelectorAll(A + ".ml-m.new").length === 4 && document.querySelector(A + ".ml-m .ml-m3") && /New this week/.test(document.querySelector(A + ".ml-m .ml-m3").textContent), A), "unread ones stand out, with a preview line");
 
  // reading: pictures from the web held back, the picture inside shows
  const luna = await p.evaluate((A) => [...document.querySelectorAll(A + ".ml-m[data-uid]")].find((r) => /table/.test(r.textContent)).dataset.uid, A);
  await click(A + `.ml-m[data-uid="${luna}"]`);
  ok(await until(() => { const f = document.querySelector(".win[data-app=mail] .ml-body"); return f && f.contentDocument && /table for two/.test(f.contentDocument.body.textContent); }), "the email opens");
  ok(await p.evaluate((A) => { const d = document.querySelector(A + ".ml-body").contentDocument; return !d.querySelector("script") && !/alert/.test(d.body.textContent) && !!d.querySelector('img[src^="data:image/png"]'); }, A), "no scripts; the picture inside the email shows");
  ok(await p.evaluate((A) => !document.querySelector(A + ".ml-bar.pics").hidden, A), "pictures from the web are held back, and it says so");
  ok(await p.evaluate((A) => /Zo\u00eb from Caf\u00e9 Luna/.test(document.querySelector(A + ".ml-fn").textContent) && document.querySelector(A + ".ml-subj").textContent === "Your table is ready \u2014 see you soon", A), "the sender and subject");
  ok(await until((A) => !document.querySelector(`${A}.ml-m[data-uid="${document.querySelector(A + ".ml-m.on").dataset.uid}"]`).classList.contains("new") && document.querySelector(A + '.ml-f[data-f="INBOX"] b').textContent === "3", 3000, A), "reading it marks it read: 3 unread now");
 
  await click(A + "[data-r=pics]"); ok(await until((A) => /img-src data: https:/.test(document.querySelector(A + ".ml-body").srcdoc) && document.querySelector(A + ".ml-bar.pics").hidden, 3000, A), "Show pictures lets them in");
  // a link opens in the browser
  await until((A) => { const d = document.querySelector(A + ".ml-body").contentDocument; return d && d.readyState === "complete" && d.querySelector("a"); }, 3000, A); await wait(300);
  const opened = await p.evaluate(async (A) => { let got = null; const o0 = NX.open; NX.open = (id, o) => { got = [id, o && o.url]; }; document.querySelector(A + ".ml-body").contentDocument.querySelector("a").click(); NX.open = o0; return got; }, A);
  ok(opened && opened[0] === "google" && /example\.com\/menu/.test(opened[1]), "a link in an email opens in the browser");
  // attachments
  const trip = await p.evaluate((A) => [...document.querySelectorAll(A + ".ml-m[data-uid]")].find((r) => /trip/.test(r.textContent)).dataset.uid, A);
  await click(A + `.ml-m[data-uid="${trip}"]`); ok(await until(() => document.querySelectorAll(".win[data-app=mail] .ml-file").length === 2), "attachments show: " + await p.evaluate((A) => [...document.querySelectorAll(A + ".ml-file b")].map((b) => b.textContent).join(", "), A));
  await click(A + '.ml-file[title="plan.txt"] [data-fa=save]'); ok(await until(() => [...document.querySelectorAll(".toast")].some((t) => /Saved plan.*\.txt in Downloads/.test(t.textContent))), "Save puts it in Downloads");
 
  // reply
  await click(A + "[data-r=reply]"); ok(await until(() => !!document.querySelector(".win[data-app=mail] .ml-cmp")), "Reply opens a new email");
  ok(await p.evaluate((A) => { const c = document.querySelectorAll(A + ".ml-chips[data-k=to] .ml-chip"); return c.length === 1 && /Grace Hopper/.test(c[0].textContent) && document.querySelector(A + ".ml-sj").value === "Re: The trip plan, with the map" && /blockquote/i.test(document.querySelector(A + ".ml-ed").innerHTML); }, A), "to the sender, Re: subject, the email quoted below");
  await p.click(A + ".ml-ed"); await p.keyboard.down("Control"); await p.keyboard.press("Home"); await p.keyboard.up("Control"); await p.keyboard.type("Sounds great, see you there.");
 
  await wait(1100); ok(await p.evaluate(() => NX.data("mail-drafts", []).length === 1 && /Sounds great/.test(NX.data("mail-drafts", [])[0].html)), "the draft is kept as you type");
  await click(A + ".ml-send"); ok(await until(() => [...document.querySelectorAll(".toast")].some((t) => /^Sent\./.test(t.textContent)), 8000), "Send sends it");
  ok(await p.evaluate(() => !NX.data("mail-drafts", []).length), "the draft goes away once it's sent");
  // a new email to myself, with an attachment, with suggestions from Contacts
  await p.evaluate(() => NX.setData("contacts", [{ id: "c1", first: "Bea", last: "Bright", email: "bea@nebulux.test", emails: [{ t: "Personal", v: "bea@nebulux.test" }] }]));
  await click(A + ".ml-new"); await until(() => !!document.querySelector(".win[data-app=mail] .ml-cmp"));
  await p.type(A + "[data-row=to] input", "be"); ok(await until(() => { const s = document.querySelector(".win[data-app=mail] .ml-sug"); return s && !s.hidden && /Bea Bright/.test(s.textContent); }), "names from Contacts come up as you type");
  await p.keyboard.press("Enter"); ok(await p.evaluate((A) => /Bea Bright/.test(document.querySelector(A + ".ml-chips[data-k=to]").textContent), A), "Enter picks the name");
  await p.type(A + "[data-row=to] input", "ada@nebulux.test,"); await p.type(A + "[data-row=to] input", "not an address"); await p.keyboard.press("Enter");
  ok(await p.evaluate((A) => document.querySelectorAll(A + ".ml-chips[data-k=to] .ml-chip").length === 3 && document.querySelectorAll(A + ".ml-chip.bad").length === 1, A), "a comma makes a new name; a wrong address is marked");
  await p.click(A + ".ml-chip.bad button"); ok(await p.evaluate((A) => !document.querySelector(A + ".ml-chip.bad"), A), "x takes it off");
  await p.type(A + ".ml-sj", "Photos from the trip"); await p.click(A + ".ml-ed"); await p.keyboard.type("Here they are, I've attached one.");
  await p.keyboard.down("Control"); await p.keyboard.press("a"); await p.keyboard.up("Control"); await p.click(A + "[data-x=bold]"); ok(await p.evaluate((A) => /<(b|strong)>/.test(document.querySelector(A + ".ml-ed").innerHTML), A), "bold");
  await click(A + ".ml-send"); ok(await until(() => /attach a file/.test((document.querySelector(".win[data-app=mail] .nx-ask") || {}).textContent || "")), "it asks if a file was meant to be attached");
  await p.click(A + ".nx-ask [data-x]"); await wait(200);
  await p.evaluate(async () => { await NX.fs.write((await NX.fs.places()).folders.find((f) => f.name === "Documents").path + "/trip notes.txt", "Museum, park."); });
  await click(A + "[data-c=attach]"); await p.waitForSelector(A + ".nx-pick", { visible: true }); await wait(400);
  await p.evaluate((A) => { const b = [...document.querySelectorAll(A + ".nx-pick [data-i]")].find((x) => /trip notes/.test(x.textContent)); b.click(); }, A); await p.evaluate((A) => document.querySelector(A + ".nx-pick form").requestSubmit(), A);
  ok(await until(() => /trip notes\.txt/.test(document.querySelector(".win[data-app=mail] .ml-att").textContent)), "Attach adds a file");
 
  await click(A + ".ml-send"); ok(await until(() => [...document.querySelectorAll(".toast")].some((t) => /^Sent\./.test(t.textContent)), 8000), "sent with the file");
  await click(A + "[data-a=sync]"); ok(await until(() => [...document.querySelectorAll(".win[data-app=mail] .ml-m[data-uid]")].some((r) => /Photos from the trip/.test(r.textContent) && r.querySelector(".ml-m1 svg"))), "it came back to my Inbox, with its attachment");
  ok(await p.evaluate(() => NX.data("mail-people", []).some((x) => x.email === "bea@nebulux.test")), "people written to are remembered");
  // flag, unread, archive, delete, move by menu
  const chess = await p.evaluate((A) => [...document.querySelectorAll(A + ".ml-m[data-uid]")].find((r) => /Chess/.test(r.textContent)).dataset.uid, A);
  if (phone) { await click(A + `.ml-m[data-uid="${chess}"]`); await click(A + ".ml-rt [data-r=flag]"); } else { await p.hover(A + `.ml-m[data-uid="${chess}"]`); await click(A + `.ml-m[data-uid="${chess}"] [data-q=flag]`); } ok(await until((u) => document.querySelector(`.win[data-app=mail] .ml-m[data-uid="${u}"]`).classList.contains("flg"), 3000, chess), "flag from the list");
  await click(A + `.ml-m[data-uid="${chess}"]`); await until(() => !!document.querySelector(".win[data-app=mail] [data-r=archive]")); await click(A + "[data-r=archive]");
  ok(await until((u) => !document.querySelector(`.win[data-app=mail] .ml-m[data-uid="${u}"]`) && [...document.querySelectorAll(".toast")].some((t) => /Moved to Archive/.test(t.textContent)), 5000, chess), "Archive takes it out of the Inbox");
  await click(A + '.ml-f[data-f="Archive"]'); ok(await until(() => [...document.querySelectorAll(".win[data-app=mail] .ml-m[data-uid]")].some((r) => /Chess/.test(r.textContent) && r.classList.contains("flg"))), "and it's in Archive, still flagged");
  await click(A + '.ml-f[data-f="INBOX"]'); await until(() => document.querySelectorAll(".win[data-app=mail] .ml-m[data-uid]").length > 3);
  const store = await p.evaluate((A) => [...document.querySelectorAll(A + ".ml-m[data-uid]")].find((r) => /3 apps/.test(r.textContent)).dataset.uid, A);
  const r0 = await p.$(A + `.ml-m[data-uid="${store}"]`); const bx = await r0.boundingBox(); await p.mouse.click(bx.x + 60, bx.y + 20, { button: "right" });
  ok(await until(() => { const m = document.getElementById("ctx"); return m && !m.hidden && /Reply all/.test(m.textContent) && /Move to Junk/.test(m.textContent); }), "right-click has Reply, Move to, Junk, Delete");
 
  await p.evaluate(() => [...document.querySelectorAll("#ctx button")].find((b) => b.textContent.trim() === "Delete").click());
  ok(await until((u) => !document.querySelector(`.win[data-app=mail] .ml-m[data-uid="${u}"]`) && [...document.querySelectorAll(".toast")].some((t) => /Moved to Trash/.test(t.textContent)), 5000, store), "Delete moves it to Trash");
  // search
  await p.type(A + ".ml-q input", "slides"); await p.keyboard.press("Enter"); ok(await until(() => { const R = document.querySelectorAll(".win[data-app=mail] .ml-m[data-uid]"); return R.length >= 1 && [...R].every((r) => /Tuesday/i.test(r.textContent)) && /Search results/.test(document.querySelector(".win[data-app=mail] .ml-ft").textContent); }), "search finds words inside emails");
  await p.focus(A + ".ml-q input"); await p.keyboard.press("Escape"); ok(await until(() => document.querySelector(".win[data-app=mail] .ml-ft").textContent === "Inbox"), "Esc goes back to the Inbox");
  // new mail while it's open
  await p.evaluate(async (h) => { await fetch("/api/mail/check", { method: "POST", headers: h, body: JSON.stringify({ quiet: true }) }); await fetch("/api/fake/mail", { method: "POST", headers: h, body: JSON.stringify({ subject: "Lunch today?", from: "Cy <cy@nebulux.test>" }) }); await fetch("/api/mail/check", { method: "POST", headers: h, body: "{}" }); }, H0);
  ok(await until(() => [...document.querySelectorAll(".win[data-app=mail] .ml-m[data-uid]")].some((r) => /Lunch today/.test(r.textContent)), 8000), "new mail shows up by itself");
  // keys: down arrow reads the next, Delete deletes
  if (!phone) {await p.click(A + ".ml-m[data-uid]"); await wait(400); const before = await p.evaluate((A) => document.querySelector(A + ".ml-m.on").dataset.uid, A);
  await p.keyboard.press("ArrowDown"); await wait(500); ok(await p.evaluate((b) => document.querySelector(".win[data-app=mail] .ml-m.on").dataset.uid !== b, before), "the down arrow goes to the next email"); }
  // Drafts: a draft that wasn't sent shows there and opens again
  await click(A + ".ml-new"); await until(() => !!document.querySelector(".win[data-app=mail] .ml-cmp")); await p.type(A + ".ml-sj", "Half written"); await wait(1100);
  await click(A + '.ml-f[data-f="Drafts"]'); ok(await until(() => [...document.querySelectorAll(".win[data-app=mail] .ml-m.draft")].some((r) => /Half written/.test(r.textContent))), "a draft waits in Drafts");
  ok(await p.evaluate((A) => /\b1\b/.test(document.querySelector(A + '.ml-f[data-f="Drafts"] b').textContent), A), "Drafts counts it");
  await click(A + ".ml-m.draft"); ok(await until(() => document.querySelector(".win[data-app=mail] .ml-sj") && document.querySelector(".win[data-app=mail] .ml-sj").value === "Half written"), "it opens to keep writing");
  await click(A + "[data-c=discard]"); await until(() => !!document.querySelector(".win[data-app=mail] .nx-ask")); await p.evaluate((A) => document.querySelector(A + ".nx-ask form").requestSubmit(), A);
  ok(await until(() => !NX.data("mail-drafts", []).length), "Discard throws it away");
  // settings
  await click(A + "[data-a=set]"); ok(await until(() => !!document.querySelector(".win[data-app=mail] .ml-set")), "Settings open");
 
  await p.evaluate((A) => { const f = document.querySelector(A + ".ml-set"); f.elements.sig.value = "Ada\nSent from Nebulux"; f.elements.dense.checked = true; f.requestSubmit(); }, A);
  ok(await until(() => document.querySelector(".win[data-app=mail] .ml").classList.contains("dense")), "Fit more messages");
  await click(A + ".ml-new"); ok(await until(() => /Sent from Nebulux/.test((document.querySelector(".win[data-app=mail] .ml-ed") || {}).textContent || "")), "the signature goes into new emails");
  await click(A + "[data-c=close]");
  // mailto and Send by email from elsewhere
  await p.evaluate(() => NX.open("mail", { to: "grace@nebulux.test", subject: "Hi" })); ok(await until(() => { const c = document.querySelector(".win[data-app=mail] .ml-chips[data-k=to]"); return c && /grace@nebulux\.test/.test(c.textContent) && document.querySelector(".win[data-app=mail] .ml-sj").value === "Hi"; }), "other apps can start an email");
  await click(A + "[data-c=close]");
  if (phone) { ok(await p.evaluate((A) => document.querySelector(A + ".ml").classList.contains("one"), A), "a phone shows one part at a time");
    await click(A + '.ml-f[data-f="INBOX"]'); await click(A + ".ml-m[data-uid]"); ok(await until(() => document.querySelector(".win[data-app=mail] .ml").classList.contains("reading")), "an email fills the screen");
    await click(A + ".ml-rt [data-r=back]"); ok(await until(() => !document.querySelector(".win[data-app=mail] .ml").classList.contains("reading")), "back to the list");
    await click(A + "[data-a=nav]"); ok(await until(() => document.querySelector(".win[data-app=mail] .ml").classList.contains("navo")), "the folders slide in"); }
  // dark and light: text readable
  ok(await p.evaluate((A) => { const c = getComputedStyle(document.querySelector(A + ".ml-m2")).color, b = getComputedStyle(document.querySelector(A + ".ml-mid")).backgroundColor; return c !== b; }, A), "the list is readable");
  await p.evaluate(() => NX.setData("mail-set", { undo: 0, dense: false }));
  });
  console.log(failed ? failed + " FAILED" : "all passed"); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
