// New Nebulux OS pictures for the ad (the OS itself, from the files), 1440x900 at 1.5x like the other shots.
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), path = require("path"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(__dirname, "shots");
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333" }); const c = await b.createBrowserContext(), p = await c.newPage();
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
  await p.goto("file:///C:/NebuluxOS/index.html?fast&mute"); await wait(500);
  await require("C:/NebuluxOS/tests/setup.cjs")(p, "Ada", "nebula1");
  await p.evaluate(() => { document.querySelectorAll(".toast,.nx-toast").forEach((t) => t.remove()); });
  const shot = async (n) => { await wait(1500); await p.evaluate(() => document.querySelectorAll(".toast,.nx-toast,.ntf-pop").forEach((t) => t.remove())); await p.screenshot({ path: path.join(OUT, n + ".jpg"), type: "jpeg", quality: 88 }); console.log("shot", n); };
  // Vault: make a vault and keep a few passwords
  await p.evaluate(() => { NX.closeAll(); NX.open("vault"); }); await wait(600);
  await p.evaluate(() => { const w = document.querySelector(".win[data-app=vault]"); w.querySelector(".vt-p1").value = "Nebula-Rocket-2026!"; w.querySelector(".vt-p2").value = "Nebula-Rocket-2026!"; w.querySelector(".vt-form").requestSubmit(); }); await wait(1500);
  await p.evaluate(() => { const v = NX.wins.get("vault").vault; v.importCsv("name,url,username,password\nSchool portal,https://school.example.com,ada.l,Kq8!vR2#pZ\nEmail,https://mail.example.com,ada@example.com,T7$wL9@mXc\nGame account,https://games.example.com,StarAda,Hn4%yB6^qE\nBank,https://bank.example.com,ada.l,Zu2&fJ5*rD\nMusic,https://music.example.com,ada.l,Wc3!kS8#tN"); });
  await p.evaluate(() => NX.wins.get("vault").vault.refresh()); await wait(600);
  await p.evaluate(() => { const w = document.querySelector(".win[data-app=vault]"); const r = w.querySelector("[data-id]"); if (r) r.click(); }); 
  await shot("vault");
  await p.evaluate(() => NX.wins.get("vault").vault.lock()); await shot("vault-lock");
  // Write with a page
  await p.evaluate(() => { NX.closeAll(); NX.open("write"); }); await wait(800);
  await p.evaluate(() => { const W = NX.wins.get("write").write; W.page.innerHTML = "<h1>My science report</h1><h2>The planets of our solar system</h2><p>Our solar system has eight planets that travel around the Sun. The four closest to the Sun are small and rocky: Mercury, Venus, Earth and Mars. The four farther out are giants made mostly of gas and ice: Jupiter, Saturn, Uranus and Neptune.</p><h2>Why Mars is red</h2><p>Mars looks red because its ground is full of iron dust that has rusted. Scientists have sent rovers to drive across it and study the rocks.</p><ul><li>Jupiter is the biggest planet.</li><li>Saturn has the brightest rings.</li><li>Venus is the hottest planet.</li></ul>"; W.page.dispatchEvent(new Event("input")); });
  await shot("write");
  // Translate
  await p.evaluate(() => { NX.closeAll(); NX.open("translate"); }); await wait(800);
  await p.evaluate(async () => { const w = document.querySelector(".win[data-app=translate]"); const i = w.querySelector("textarea"); i.value = "Good morning! Would you like to go to the beach this weekend?"; i.dispatchEvent(new Event("input")); });
  await wait(4000); await shot("translate");
  // Start with the new apps
  await p.evaluate(() => { NX.closeAll(); NX.open("atlas"); }); await wait(1500); await p.evaluate(() => NX.wins.get("atlas").atlas.show("JP")); await wait(2500); await shot("atlas");
  await c.close(); b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
