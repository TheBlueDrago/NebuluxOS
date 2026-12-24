// Makes the wallpaper files from a painted .bmp, with the test browser (Edge or Chrome on --remote-debugging-port=9333):
//   node tools/wallsave.cjs IN.bmp OUT WIDTH QUALITY [IN.bmp OUT WIDTH QUALITY ...]     OUT ends in .jpg, .webp or .png
const puppeteer = require(process.env.PUPPETEER || "C:/nebulux-orbit/node_modules/puppeteer-core"), fs = require("fs"), path = require("path");
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 300000 }), c = await b.createBrowserContext(), p = await c.newPage(); await p.goto("file:///" + path.join(__dirname, "wallgen.html").split(path.sep).join("/"), { waitUntil: "load" });
  for (let i = 2; i < process.argv.length; i += 4) { const [src, out, w, q] = process.argv.slice(i, i + 4);
    const d = await p.evaluate(async (u, w, type, q) => { const im = new Image(); im.src = u; await im.decode(); const h = Math.round((w * im.height) / im.width), k = document.createElement("canvas"); k.width = w; k.height = h; const x = k.getContext("2d"); x.imageSmoothingQuality = "high"; let s = im, sw = im.width, sh = im.height; while (sw / 2 >= w) { const t = document.createElement("canvas"); t.width = sw >> 1; t.height = sh >> 1; const y = t.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(s, 0, 0, t.width, t.height); s = t; sw >>= 1; sh >>= 1; } x.drawImage(s, 0, 0, w, h); return k.toDataURL(type, q); }, "file:///" + path.resolve(src).split(path.sep).join("/"), +w, /webp$/.test(out) ? "image/webp" : /png$/.test(out) ? "image/png" : "image/jpeg", +q);
    fs.writeFileSync(out, Buffer.from(d.split(",")[1], "base64")); console.log(path.basename(out), Math.round(fs.statSync(out).size / 1024) + " KB"); }
  await c.close(); b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
