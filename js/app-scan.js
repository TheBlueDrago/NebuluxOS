// Scan, new in 4.9.8: scan paper with a scanner or an all-in-one printer (on the network or by USB), or with the camera.
// Pages are saved in Pictures/Scans as you scan. Turn them, put them in order, and save them all as one PDF.
// Kept here: "scan-set" { device, source, mode, dpi, keep }
"use strict";
(function () {
  const esc = (s) => NX.esc(s == null ? "" : String(s));
  const svg = (d, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    scan: '<rect x="3" y="12" width="18" height="7" rx="2"/><path d="M7 12V5h10v7M3 15h18M7 8h10"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    ref: '<path d="M20 11a8 8 0 10-2.3 5.7"/><path d="M20 5v6h-6"/>', left: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-2"/>', right: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h2"/>',
    del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', pdf: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>', back: '<path d="M15 6l-6 6 6 6"/>', fwd: '<path d="M9 6l6 6-6 6"/>',
    photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  };
  const ic = (k, s) => svg(IC[k], s);
  const stamp = () => { const d = new Date(), z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}`; };
  const img = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("A page couldn't be read.")); i.src = url; });
  // a page drawn turned the way it is shown
  const turned = async (pg, max) => { const i = await img(await NX.fs.url(pg.path)), r = ((pg.rot || 0) % 360 + 360) % 360, s = Math.min(1, (max || 1e9) / Math.max(i.naturalWidth, i.naturalHeight));
    const w = Math.round(i.naturalWidth * s), h = Math.round(i.naturalHeight * s), side = r === 90 || r === 270, c = document.createElement("canvas"); c.width = side ? h : w; c.height = side ? w : h;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.rotate(r * Math.PI / 180); g.drawImage(i, -w / 2, -h / 2, w, h); return c; };
  const blobOf = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));

  // a scan that ends while the Scan window is closed: a note says where the pages went
  NX.scanEvent = (e) => { if (!e || !e.done || document.querySelector(".win[data-app=scan]")) return; if (e.error && e.error !== "Stopped.") NX.toast("Scan: " + e.error); else if (e.files && e.files.length) NX.toast((e.files.length === 1 ? "Your scan is" : e.files.length + " scanned pages are") + " in Pictures, in the Scans folder.", () => NX.openFile({ path: e.files[0], name: NX.fs.base(e.files[0]) })); };

  NX.apps.scan = { name: "Scan", icon: "scan", builtIn: true, category: "Productivity", rating: "4.6", size: "1 MB", w: 1080, h: 720, minW: 360, minH: 460,
    desc: "Scan paper with your scanner, all-in-one printer or camera. Save pages as pictures or as one PDF.",
    open(body, win) {
      const set = Object.assign({ source: "flatbed", mode: "color", dpi: 300, keep: true }, NX.data("scan-set", {}));
      body.innerHTML = `<div class="scnr"><aside class="scnr-side" aria-label="Scan settings"><h2>Scan</h2>
          <label class="scnr-f">Scanner<span class="scnr-dev"><select name="device" aria-label="Scanner"><option>Looking for scanners...</option></select><button class="scnr-ib" data-a="refresh" title="Look again" aria-label="Look for scanners again">${ic("ref")}</button></span></label>
          <p class="scnr-none" hidden></p>
          <label class="scnr-f">Where the paper is<select name="source"><option value="flatbed">On the glass (flatbed)</option><option value="feeder">In the page feeder</option></select></label>
          <label class="scnr-f">Color<select name="mode"><option value="color">Color</option><option value="gray">Grayscale</option><option value="bw">Black and white</option></select></label>
          <label class="scnr-f">Sharpness<select name="dpi"><option value="150">Draft (150 dpi)</option><option value="200">Good (200 dpi)</option><option value="300">Sharp (300 dpi)</option><option value="600">Very sharp (600 dpi)</option></select></label>
          <button class="scnr-go" data-a="scan">${ic("scan", 20)}<span>Scan</span></button>
          <button class="scnr-b" data-a="camera">${ic("cam")}<span>Scan with the camera</span></button>
          <p class="scnr-small">Pages are saved in Pictures, in the Scans folder, as soon as they're scanned.</p></aside>
        <main class="scnr-main"><div class="scnr-top"><b class="scnr-count"></b><span class="scnr-sp"></span><button class="scnr-b" data-a="photos" disabled>${ic("photo")}<span>Open in Photos</span></button><button class="scnr-b" data-a="clear" disabled>${ic("x")}<span>Start over</span></button><button class="scnr-go sm" data-a="pdf" disabled>${ic("pdf")}<span>Save as PDF</span></button></div>
          <div class="scnr-pages" aria-live="polite"></div></main>
        <div class="scnr-busy" hidden><div class="scnr-bc"><div class="scnr-spin"></div><b>Scanning...</b><p>Leave the lid closed until it's done.</p><button class="scnr-b" data-a="stop">Stop</button></div></div>
        <div class="scnr-camw" hidden><div class="scnr-cam"><video playsinline muted></video><div class="scnr-cbar"><label class="scnr-sw"><input type="checkbox" name="doc" checked><span>Make it look like paper</span></label><span class="scnr-sp"></span><button class="scnr-b" data-a="camclose">Close</button><button class="scnr-go sm" data-a="snap">${ic("cam")}<span>Take the page</span></button></div></div></div>
      </div>`;
      const $ = (s) => body.querySelector(s), root = $(".scnr"), sel = $("[name=device]");
      let pages = [], devices = [], poll = 0, alive = true, stream = null, drag = -1;
      ["source", "mode", "dpi"].forEach((k) => ($(`[name=${k}]`).value = String(set[k])));
      const keep = () => NX.setData("scan-set", set);
      const call = (m, p, b) => NX.api(m, p, b);

      const find = async (fresh) => {
        if (!NX.native) { sel.innerHTML = "<option>No scanner here</option>"; sel.disabled = true; none("Scanners work on Nebulux OS, started from the USB. The camera works here too."); return; }
        sel.innerHTML = "<option>Looking for scanners...</option>"; sel.disabled = true; $("[data-a=scan]").disabled = true;
        let r; try { r = await call("POST", "/scan/list", { fresh: !!fresh }); } catch (e) { r = { available: true, devices: [], error: e.message }; } if (!alive) return;
        devices = r.devices || [];
        if (!r.available) { sel.innerHTML = "<option>No scanner programs</option>"; none("Scanning comes with the Nebulux OS 4.9.8 USB. Make a new USB from the newest download to get it. The camera works now."); return; }
        if (!devices.length) { sel.innerHTML = "<option>No scanner found</option>"; none("Turn the scanner or printer on, and connect it to this computer or to the same Wi-Fi. Then press the Look again button."); return; }
        sel.innerHTML = devices.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}${d.kind === "network" ? " (network)" : d.kind === "USB" ? " (USB)" : ""}</option>`).join(""); sel.disabled = false;
        if (set.device && devices.some((d) => d.id === set.device)) sel.value = set.device; set.device = sel.value; none(""); $("[data-a=scan]").disabled = false;
      };
      const none = (t) => { const p = $(".scnr-none"); p.hidden = !t; p.textContent = t; };

      const draw = () => {
        const n = pages.length; $(".scnr-count").textContent = n ? (n === 1 ? "1 page" : n + " pages") : "";
        ["photos", "clear", "pdf"].forEach((k) => ($(`[data-a=${k}]`).disabled = !n));
        $(".scnr-pages").innerHTML = n ? pages.map((p, i) => `<figure class="scnr-pg" data-i="${i}" draggable="true"><div class="scnr-im"><img alt="Page ${i + 1}" style="transform:rotate(${p.rot || 0}deg)" data-src="${esc(p.path)}"></div>
            <figcaption><span>Page ${i + 1}</span><span class="scnr-pa"><button class="scnr-ib" data-p="left" title="Turn left" aria-label="Turn page ${i + 1} left">${ic("left", 16)}</button><button class="scnr-ib" data-p="right" title="Turn right" aria-label="Turn page ${i + 1} right">${ic("right", 16)}</button><button class="scnr-ib" data-p="earlier" title="Move earlier" aria-label="Move page ${i + 1} earlier"${i ? "" : " disabled"}>${ic("back", 16)}</button><button class="scnr-ib" data-p="later" title="Move later" aria-label="Move page ${i + 1} later"${i < n - 1 ? "" : " disabled"}>${ic("fwd", 16)}</button><button class="scnr-ib" data-p="del" title="Delete this page" aria-label="Delete page ${i + 1}">${ic("del", 16)}</button></span></figcaption></figure>`).join("")
          : `<div class="scnr-empty">${NX.icon("scan", 64)}<h3>Put a page on the scanner</h3><p>Then press Scan. Every page you scan shows here, and you can save them all as one PDF.</p></div>`;
        body.querySelectorAll(".scnr-pg img[data-src]").forEach(async (im) => { try { im.src = await NX.fs.url(im.dataset.src) + (NX.native ? "&t=" : "#") + Date.now(); } catch (e) { /* gone */ } });
      };

      const watch = () => { clearTimeout(poll); poll = setTimeout(async () => { if (!alive) return; let j; try { j = await call("GET", "/scan/job"); } catch (e) { j = { done: true, error: e.message, files: [] }; }
        if (!j.done) return watch(); busy(false);
        if (j.error && j.error !== "Stopped.") NX.toast(j.error); else if (j.files && j.files.length) { pages.push(...j.files.map((p) => ({ path: p, rot: 0 }))); draw(); NX.filesChanged && NX.filesChanged(); const g = $(".scnr-pages"); g.scrollTop = g.scrollHeight; } }, 500); };
      const busy = (on) => { $(".scnr-busy").hidden = !on; root.classList.toggle("scanning", on); };
      const scan = async () => { if (!sel.value || sel.disabled) return; set.device = sel.value; keep(); busy(true);
        try { await call("POST", "/scan/go", { device: sel.value, source: set.source, mode: set.mode, dpi: +set.dpi }); watch(); } catch (e) { busy(false); NX.toast(e.message); } };

      const savePdf = async () => {
        if (!pages.length) return; const b = $("[data-a=pdf]"); b.disabled = true; const lab = b.querySelector("span"); lab.textContent = "Making the PDF...";
        try {
          const list = [];
          for (const pg of pages) { const c = await turned(pg, 2600), jpeg = new Uint8Array(await (await blobOf(c, "image/jpeg", 0.88)).arrayBuffer());
            // the page keeps its shape; a letter page is 612 points wide
            const W = 612, H = Math.round(612 * c.height / c.width); list.push({ w: W, h: H, marks: [{ k: "img", x: 0, y: 0, w: W, h: H, img: { w: c.width, h: c.height, jpeg } }] }); }
          const bytes = await NX.pdfKit.build(list), dir = await NX.folder("Documents"), r = await NX.fs.upload(dir, "Scan " + stamp() + ".pdf", new Blob([bytes], { type: "application/pdf" }));
          NX.filesChanged && NX.filesChanged(); NX.toast("Saved " + (r.name || "the PDF") + " in Documents.", () => NX.openFile({ path: r.path, name: r.name }));
        } catch (e) { NX.toast("The PDF couldn't be made: " + e.message); }
        lab.textContent = "Save as PDF"; b.disabled = !pages.length;
      };
      const turn = async (i, by) => { const pg = pages[i]; pg.rot = ((pg.rot || 0) + by + 360) % 360; draw();
        // the saved picture is turned too, so Photos and File Explorer show it the right way
        clearTimeout(pg.t); pg.t = setTimeout(async () => { try { const c = await turned(pg); await NX.fs.save(pg.path, await blobOf(c, "image/png")); pg.rot = 0; draw(); } catch (e) { NX.toast(e.message); } }, 900); };

      // the camera: hold the page up (or lay it flat) and take it
      const camera = async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return NX.toast("There's no camera here.");
        try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: "environment" }, audio: false }); }
        catch (e) { return NX.toast(e && e.name === "NotAllowedError" ? "The camera wasn't allowed." : "No camera was found."); }
        const v = $(".scnr-cam video"); v.srcObject = stream; await v.play().catch(() => {}); $(".scnr-camw").hidden = false;
      };
      const camOff = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; $(".scnr-camw").hidden = true; };
      const snap = async () => {
        const v = $(".scnr-cam video"); if (!v.videoWidth) return; const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext("2d"); g.drawImage(v, 0, 0);
        if ($("[name=doc]").checked) { // paper look: gray, the paper made white and the writing made dark
          const d = g.getImageData(0, 0, c.width, c.height), a = d.data, H = new Uint32Array(256); for (let i = 0; i < a.length; i += 4) H[(a[i] * 77 + a[i + 1] * 150 + a[i + 2] * 29) >> 8]++;
          const n = a.length / 4; let lo = 0, hi = 255, s = 0; while (s < n * 0.02 && lo < 255) s += H[lo++]; s = 0; while (s < n * 0.25 && hi > 0) s += H[hi--]; hi = Math.max(lo + 20, hi);
          for (let i = 0; i < a.length; i += 4) { const y = (a[i] * 77 + a[i + 1] * 150 + a[i + 2] * 29) >> 8, k = Math.max(0, Math.min(255, (y - lo) * 255 / (hi - lo))); a[i] = a[i + 1] = a[i + 2] = k; } g.putImageData(d, 0, 0); }
        try { const dir = await NX.folder("Pictures"); let scans; try { scans = (await NX.fs.list(dir)).entries.find((e) => e.dir && e.name === "Scans"); } catch (e) { scans = null; } const to = scans ? scans.path : (await NX.fs.create(dir, "Scans", true)).path;
          const r = await NX.fs.upload(to, "Scan " + stamp() + ".png", await blobOf(c, "image/png")); pages.push({ path: r.path, rot: 0 }); draw(); NX.toast("Page " + pages.length + " taken. Take another, or close the camera."); } catch (e) { NX.toast(e.message); }
      };

      body.addEventListener("change", (e) => { const n = e.target.name; if (n === "device") set.device = e.target.value; else if (n === "source" || n === "mode") set[n] = e.target.value; else if (n === "dpi") set.dpi = +e.target.value; else return; keep(); });
      body.addEventListener("click", async (e) => {
        const p = e.target.closest("[data-p]"); if (p && !p.disabled) { const i = +p.closest("[data-i]").dataset.i, k = p.dataset.p;
          if (k === "left") return turn(i, -90); if (k === "right") return turn(i, 90);
          if (k === "earlier" || k === "later") { const j = i + (k === "earlier" ? -1 : 1); pages.splice(j, 0, pages.splice(i, 1)[0]); return draw(); }
          if (k === "del") { const pg = pages[i]; if (!(await NX.ask(body, { title: "Delete page " + (i + 1) + "?", text: "Its picture goes to the Recycle Bin.", ok: "Delete", cancel: "Cancel" }))) return; pages.splice(i, 1); draw(); try { await NX.fs.remove([pg.path]); } catch (er) { /* already gone */ } return; } }
        const b = e.target.closest("[data-a]"); if (!b || b.disabled) return; const a = b.dataset.a;
        if (a === "scan") scan(); else if (a === "refresh") find(true); else if (a === "stop") { try { await call("POST", "/scan/stop"); } catch (er) { /* done anyway */ } }
        else if (a === "pdf") savePdf(); else if (a === "photos") NX.openFile({ path: pages[0].path, name: NX.fs.base(pages[0].path) }, pages.map((x) => ({ path: x.path, name: NX.fs.base(x.path) })));
        else if (a === "clear") { if (await NX.ask(body, { title: "Start over?", text: "The pages stay saved in Pictures, in the Scans folder.", ok: "Start over", cancel: "Cancel" })) { pages = []; draw(); } }
        else if (a === "camera") camera(); else if (a === "camclose") camOff(); else if (a === "snap") snap();
      });
      body.addEventListener("dblclick", (e) => { const f = e.target.closest(".scnr-pg"); if (f) { const pg = pages[+f.dataset.i]; NX.openFile({ path: pg.path, name: NX.fs.base(pg.path) }); } });
      // pages can be dragged into a new order
      body.addEventListener("dragstart", (e) => { const f = e.target.closest(".scnr-pg"); if (!f) return; drag = +f.dataset.i; e.dataTransfer.setData("text/nx-files", JSON.stringify([pages[drag].path])); e.dataTransfer.effectAllowed = "copyMove"; });
      body.addEventListener("dragover", (e) => { if (drag >= 0 && e.target.closest(".scnr-pg")) e.preventDefault(); });
      body.addEventListener("drop", (e) => { const f = e.target.closest(".scnr-pg"); if (drag < 0 || !f) return; e.preventDefault(); const to = +f.dataset.i; if (to !== drag) { pages.splice(to, 0, pages.splice(drag, 1)[0]); draw(); } drag = -1; });
      body.addEventListener("dragend", () => (drag = -1));
      body.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$(".scnr-camw").hidden) { e.stopPropagation(); camOff(); } });
      const ro = new ResizeObserver(() => root.classList.toggle("one", body.clientWidth < 700)); ro.observe(body);
      win.onclose = () => { alive = false; clearTimeout(poll); camOff(); ro.disconnect(); };
      draw(); find(false);
      // a scan that was running when the window closed shows when it opens again
      if (NX.native) call("GET", "/scan/job").then((j) => { if (j && !j.none && !j.done) { busy(true); watch(); } }).catch(() => {});
    } };
})();
