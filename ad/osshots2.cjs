const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), path = require("path"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333" }); const c = await b.createBrowserContext(), p = await c.newPage();
  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1.5 });
  await p.goto("file:///C:/NebuluxOS/index.html?fast&mute"); await wait(500);
  await require("C:/NebuluxOS/tests/setup.cjs")(p, "Ada", "nebula1");
  await p.evaluate(() => { NX.closeAll(); NX.set("seen-whatsnew-" + NX.me.id, "0"); NX.update.whatsNew(); }); await wait(2000);
  await p.evaluate(() => document.querySelectorAll(".toast,.nx-toast,.ntf-pop").forEach((t) => t.remove()));
  await p.screenshot({ path: path.join(__dirname, "shots", "whatsnew.jpg"), type: "jpeg", quality: 88 }); console.log("shot whatsnew");
  await c.close(); b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
