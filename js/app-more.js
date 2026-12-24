// Nebulux OS 3.3 apps: Camera, Weather and Voice Recorder, the keyboard shortcut guide (Nebulux + /), and a new
// background every day (Settings > Personalization).
"use strict";
(function () {
  const A = NX.apps, $ = (s, r) => (r || document).querySelector(s);
  const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`; };
  const save = async (folder, name, blob) => { const r = await NX.fs.upload(await NX.folder(folder), name, blob); NX.filesChanged && NX.filesChanged(); return r; };
  const camErr = (e, what) => e && (e.name === "NotAllowedError" || e.name === "SecurityError") ? `Nebulux OS isn't allowed to use the ${what}. Allow it when you're asked, then try again.` : e && (e.name === "NotFoundError" || e.name === "OverconstrainedError") ? `No ${what} was found. Plug one in, then try again.` : e && e.name === "NotReadableError" ? `The ${what} is being used by another app. Close it, then try again.` : `The ${what} couldn't start.`;
  const recType = (kind) => ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"].filter((t) => t.startsWith(kind)).find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || "";

  // ---------- Camera: photos and videos from the computer's camera, saved in Pictures > Camera and Videos ----------
  A.camera = { name: "Camera", icon: "camapp", builtIn: true, category: "Photo & video", w: 860, h: 600, minW: 360, minH: 360, desc: "Take photos and videos with your computer's camera, with zoom, effects, a grid and a self-timer, scan pages into Documents, and read QR codes.",
    open(body, win, opts) {
      body.classList.add("cam");
      body.innerHTML = `<div class="cam-view"><video playsinline muted></video><div class="cam-msg" hidden></div><div class="cam-qr" hidden role="status" aria-live="polite"></div><div class="cam-qrhint" hidden>Point the camera at a QR code</div><svg class="cam-page" hidden aria-hidden="true"><polygon/></svg><div class="cam-dochint" hidden>Hold the whole page in the picture</div><div class="cam-doc" hidden role="dialog" aria-label="Your scan"></div><div class="cam-count" hidden></div><div class="cam-flash"></div><div class="cam-fx" hidden role="radiogroup" aria-label="Effects"></div><div class="cam-rec" hidden><i></i><span>0:00</span><button type="button" class="cam-pause" aria-label="Pause">Pause</button></div><div class="cam-grid" hidden></div><div class="cam-tools"><button type="button" data-ct="grid" aria-pressed="false" title="Lines that help you line things up">Grid</button><span class="cam-zoom" role="group" aria-label="Zoom"><button type="button" data-ct="out" aria-label="Zoom out">&minus;</button><b>1x</b><button type="button" data-ct="in" aria-label="Zoom in">+</button></span><button type="button" data-ct="flip" hidden title="Use the other camera">Switch camera</button></div></div>
        <div class="cam-bar"><div class="cam-modes" role="radiogroup" aria-label="Camera mode"><button class="on" data-mode="photo" role="radio" aria-checked="true">Photo</button><button data-mode="video" role="radio" aria-checked="false">Video</button><button data-mode="doc" role="radio" aria-checked="false">Document</button><button data-mode="qr" role="radio" aria-checked="false">QR code</button></div>
        <button class="cam-shoot" aria-label="Take a photo"><i></i></button>
        <div class="cam-side"><button class="cam-fxb" title="Effects" aria-label="Effects" aria-expanded="false">${NX.icon("brush", 18)}<span>Effects</span></button><button class="cam-timer" title="Self-timer" aria-label="Self-timer: off">${NX.icon("time", 18)}<span>Off</span></button><button class="cam-last" aria-label="See your photos" hidden><img alt=""></button></div></div>`;
      const v = $("video", body), msg = $(".cam-msg", body), shoot = $(".cam-shoot", body), count = $(".cam-count", body), recBox = $(".cam-rec", body);
      let stream = null, mode = "photo", timer = 0, rec = null, chunks = [], recT0 = 0, recMs = 0, tick = 0, busy = false, zoom = 1, draw = 0, cams = [];
      const tools = $(".cam-tools", body), grid = $(".cam-grid", body); grid.hidden = !NX.data("cam-grid", false);
      const show = (t) => { msg.hidden = !t; msg.textContent = t || ""; };
      // effects, like Photo Booth: you see them live, and the photo is saved with them (Mirror only flips the preview, like Windows Camera)
      const FX = [["none", "Normal", "none"], ["bw", "Black and white", "grayscale(1) contrast(1.1)"], ["sepia", "Sepia", "sepia(.9) contrast(1.05)"], ["warm", "Warm", "sepia(.3) saturate(1.4) hue-rotate(-10deg) brightness(1.05)"], ["cool", "Cool", "saturate(1.1) hue-rotate(15deg) brightness(1.03) contrast(1.05)"], ["vivid", "Vivid", "saturate(1.9) contrast(1.15)"], ["comic", "Comic", "contrast(1.9) saturate(2.2) brightness(1.1)"], ["dream", "Dream", "blur(1.5px) brightness(1.15) saturate(1.3)"], ["night", "Night", "invert(1) hue-rotate(180deg)"]];
      let fx = NX.data("cam-fx", "none"), mirror = NX.data("cam-mirror", true); if (!FX.some((x) => x[0] === fx)) fx = "none";
      const fxCss = () => (FX.find((x) => x[0] === fx) || FX[0])[2];
      const fxBox = $(".cam-fx", body), fxBtn = $(".cam-fxb", body);
      const flat = () => mode === "doc" || mode === "qr"; // pages and codes are shown the right way round, never mirrored
      const fxApply = () => { v.style.filter = fxCss() === "none" ? "" : fxCss(); v.style.transform = `scale(${mirror && !flat() ? -zoom : zoom},${zoom})`; fxBtn.classList.toggle("on", fx !== "none");
        fxBox.innerHTML = FX.map(([k, t]) => `<button data-fx="${k}" role="radio" aria-checked="${k === fx}" class="${k === fx ? "on" : ""}"><i style="filter:${(FX.find((x) => x[0] === k) || FX[0])[2]}"></i><span>${t}</span></button>`).join("") + `<button data-mirror class="cam-mir${mirror ? " on" : ""}" aria-pressed="${mirror}"><span>Mirror</span></button>`; };
      fxBtn.onclick = () => { fxBox.hidden = !fxBox.hidden; fxBtn.setAttribute("aria-expanded", !fxBox.hidden); };
      fxBox.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.hasAttribute("data-mirror")) { mirror = !mirror; NX.setData("cam-mirror", mirror); } else { fx = b.dataset.fx; NX.setData("cam-fx", fx); } fxApply(); };
      fxApply();
      // the picture as it is saved: zoomed into the middle, with the effect
      const paint = (c) => { const W = v.videoWidth, H = v.videoHeight, w = W / zoom, h = H / zoom, g = c.getContext("2d"); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } g.filter = fxCss(); g.drawImage(v, (W - w) / 2, (H - h) / 2, w, h, 0, 0, W, H); };
      const toolsDraw = () => { $(".cam-zoom b", body).textContent = +zoom.toFixed(2) + "x"; $("[data-ct=out]", body).disabled = zoom <= 1; $("[data-ct=in]", body).disabled = zoom >= 5; const gb = $("[data-ct=grid]", body); gb.classList.toggle("on", !grid.hidden); gb.setAttribute("aria-pressed", !grid.hidden); $("[data-ct=flip]", body).hidden = cams.length < 2; };
      const setZoom = (z) => { zoom = Math.max(1, Math.min(5, Math.round(z * 4) / 4)); fxApply(); toolsDraw(); };
      tools.onclick = (e) => { const b = e.target.closest("[data-ct]"); if (!b) return; const k = b.dataset.ct; if (k === "grid") { grid.hidden = !grid.hidden; NX.setData("cam-grid", !grid.hidden); toolsDraw(); } else if (k === "in") setZoom(zoom + .5); else if (k === "out") setZoom(zoom - .5); else if (!(rec && rec.state !== "inactive")) { const now = stream && stream.getVideoTracks()[0] && stream.getVideoTracks()[0].getSettings().deviceId, i = cams.findIndex((c) => c.deviceId === now); NX.setData("cam-id", cams[(i + 1) % cams.length].deviceId); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; start(); } };
      $(".cam-view", body).addEventListener("wheel", (e) => { if (e.target.closest(".cam-fx")) return; e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? .25 : -.25)); }, { passive: false });
      win.cam = { fx: () => fx, mirror: () => mirror, zoom: () => zoom, setZoom, paint, rec: () => rec && rec.state };
      const start = async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { show("This computer can't use a camera here."); return; }
        show("Starting the camera...");
        const want = NX.data("cam-id", "");
        try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...(want ? { deviceId: { ideal: want } } : {}) }, audio: false }); if (!NX.wins.has("camera")) { stream.getTracks().forEach((t) => t.stop()); return; } v.srcObject = stream; await v.play().catch(() => {}); show(""); cams = navigator.mediaDevices.enumerateDevices ? (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === "videoinput") : []; toolsDraw(); }
        catch (e) { show(camErr(e, "camera")); const again = document.createElement("button"); again.className = "btn sm cam-again"; again.textContent = "Try again"; again.onclick = () => start(); msg.append(document.createElement("br"), again); }
      };
      const stop = () => { clearInterval(qrT); clearInterval(docT); if (rec && rec.state !== "inactive") rec.stop(); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; clearInterval(tick); clearInterval(draw); };
      // Space takes the photo or starts and stops the video, also when no button has the focus
      const keyCam = (e) => { if (!win.el.classList.contains("active") || NX.ctrl(e) || NX.nxKey(e) || e.altKey || /input|textarea|select|button/i.test((document.activeElement || {}).tagName)) return; if (e.key === " " || e.key === "Enter") { e.preventDefault(); shoot.click(); } else if (e.key === "+" || e.key === "=") setZoom(zoom + .5); else if (e.key === "-") setZoom(zoom - .5); };
      addEventListener("keydown", keyCam); win.onclose = () => { removeEventListener("keydown", keyCam); stop(); };
      const countdown = (n) => new Promise((done) => { if (!n) return done(); count.hidden = false; let k = n; count.textContent = k; const t = setInterval(() => { k--; if (k <= 0) { clearInterval(t); count.hidden = true; done(); } else count.textContent = k; }, 1000); });
      const photo = async () => {
        if (!stream || !v.videoWidth || busy) return; busy = true;
        await countdown(timer);
        const c = document.createElement("canvas"); paint(c);
        body.querySelector(".cam-flash").classList.remove("go"); void body.offsetWidth; body.querySelector(".cam-flash").classList.add("go");
        c.toBlob(async (blob) => {
          try { const r = await save("Pictures", "Photo " + stamp() + ".jpg", blob); const last = $(".cam-last", body); $("img", last).src = URL.createObjectURL(blob); last.hidden = false; NX.toast("Saved in Pictures as " + r.name + "."); }
          catch (e) { NX.toast(e.message || "The photo couldn't be saved."); } finally { busy = false; }
        }, "image/jpeg", .92);
      };
      const video = async () => {
        if (!stream) return;
        if (rec && rec.state !== "inactive") { rec.stop(); return; }
        // with an effect or zoom, the video is recorded the way you see it
        let pic = stream.getVideoTracks(), s; if (fx !== "none" || zoom > 1) { const c = document.createElement("canvas"); paint(c); clearInterval(draw); draw = setInterval(() => paint(c), 33); pic = c.captureStream(30).getVideoTracks(); }
        s = new MediaStream(pic); try { const mic = await navigator.mediaDevices.getUserMedia({ audio: true }); s = new MediaStream([...pic, ...mic.getAudioTracks()]); } catch (e) { /* video without sound */ }
        await countdown(timer);
        chunks = []; rec = new MediaRecorder(s, recType("video") ? { mimeType: recType("video") } : undefined);
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = async () => { const secs = (recMs + (recT0 ? Date.now() - recT0 : 0)) / 1000;
          NX.job("camera", "Saving your video"); s.getAudioTracks().forEach((t) => t.stop()); clearInterval(tick); clearInterval(draw); recBox.hidden = true; shoot.classList.remove("recording"); shoot.setAttribute("aria-label", "Start recording");
          try { const r = await save("Videos", "Video " + stamp() + ".webm", await NX.fixWebm(new Blob(chunks, { type: "video/webm" }), secs)); NX.toast("Saved in Videos as " + r.name + ".", () => NX.openFile({ name: r.name, path: r.path, kind: "video" })); } catch (e) { NX.toast(e.message || "The video couldn't be saved."); } finally { NX.job("camera"); }
        };
        rec.start(1000); recT0 = Date.now(); recMs = 0; recBox.hidden = false; recBox.classList.remove("held"); $(".cam-pause", body).textContent = "Pause"; shoot.classList.add("recording"); shoot.setAttribute("aria-label", "Stop recording");
        tick = setInterval(() => { const s2 = Math.floor((recMs + (rec.state === "recording" ? Date.now() - recT0 : 0)) / 1000); $("span", recBox).textContent = Math.floor(s2 / 60) + ":" + String(s2 % 60).padStart(2, "0"); }, 250);
      };
      $(".cam-pause", body).onclick = (e) => { if (!rec || rec.state === "inactive") return; if (rec.state === "recording") { rec.pause(); recMs += Date.now() - recT0; recT0 = 0; } else { rec.resume(); recT0 = Date.now(); } const held = rec.state === "paused"; recBox.classList.toggle("held", held); e.currentTarget.textContent = held ? "Go on" : "Pause"; e.currentTarget.setAttribute("aria-label", held ? "Go on" : "Pause"); e.currentTarget.blur(); };
      // QR codes: a smaller copy of the picture is read a few times a second (never with the effect or the mirror)
      const qrBox = $(".cam-qr", body), qrHint = $(".cam-qrhint", body), qrC = document.createElement("canvas"); let qrT = 0, qrLast = "", qrBusy = false;
      const qrIcons = { url: "globe", wifi: "wifi", email: "mail", phone: "phoneshare", text: "notepad", otp: "shield" };
      const qrShow = (text) => {
        qrLast = text; const { m, title, what } = NX.qrCard(text), main = NX.qrMain(m);
        const act = main ? `<button class="btn primary sm" data-qr="${main[0]}">${NX.esc(main[1])}</button>` : "";
        qrBox.innerHTML = `<span class="cam-qri">${NX.icon(qrIcons[m.kind] || "notepad", 22)}</span><div class="cam-qrt"><b>${NX.esc(title)}</b><span title="${NX.esc(what)}">${NX.esc(what.length > 140 ? what.slice(0, 140) + "..." : what)}</span></div><div class="cam-qra">${act}<button class="btn sm" data-qr="copy">Copy</button><button class="cam-qrx" data-qr="close" aria-label="Close">${NX.icon("close", 14)}</button></div>`;
        qrBox.hidden = false; qrHint.hidden = true; qrBox.classList.remove("go"); void qrBox.offsetWidth; qrBox.classList.add("go");
        qrBox.onclick = async (e) => { const b = e.target.closest("[data-qr]"); if (!b) return; const k = b.dataset.qr;
          if (k === "close") { qrBox.hidden = true; qrHint.hidden = mode !== "qr"; return; }
          const join = k === "join"; if (join) { b.disabled = true; b.textContent = "Joining..."; }
          try { const msg = await NX.qrAct(m, text, k); if (msg) NX.toast(msg); if (join) b.textContent = "Connected"; }
          catch (err) { NX.toast(err.message || "That didn't work."); if (join) { b.disabled = false; b.textContent = "Join"; } }
        };
        win.qrFound = text;
      };
      const qrTick = () => {
        if (mode !== "qr" || !stream || !v.videoWidth || qrBusy || !NX.qrScan || document.hidden) return; qrBusy = true;
        try {
          const W = v.videoWidth, H = v.videoHeight, s = Math.min(1, 720 / Math.max(W, H)), w = W / zoom, h = H / zoom; qrC.width = Math.round(W * s); qrC.height = Math.round(H * s);
          const g = qrC.getContext("2d", { willReadFrequently: true }); g.drawImage(v, (W - w) / 2, (H - h) / 2, w, h, 0, 0, qrC.width, qrC.height);
          const r = NX.qrScan(g.getImageData(0, 0, qrC.width, qrC.height)); if (r && r.text && r.text !== qrLast) qrShow(r.text);
        } catch (e) { /* the next frame */ } finally { qrBusy = false; }
      };
      win.cam.qrShow = qrShow;
      // ---------- Document mode ----------
      const pageSvg = $(".cam-page", body), pagePoly = $("polygon", pageSvg), docHint = $(".cam-dochint", body), docBox = $(".cam-doc", body), docC = document.createElement("canvas"); let docT = 0, docQ = null;
      // where the video's picture is drawn inside the view (object-fit: contain), so the outline sits on the page
      const vidRect = () => { const r = v.getBoundingClientRect(), vr = $(".cam-view", body).getBoundingClientRect(), W = v.videoWidth, H = v.videoHeight, s = Math.min(r.width / W, r.height / H);
        return { x: r.left - vr.left + (r.width - W * s) / 2, y: r.top - vr.top + (r.height - H * s) / 2, w: W * s, h: H * s }; };
      const docTick = () => {
        if (mode !== "doc" || !stream || !v.videoWidth || !NX.docScan || document.hidden || !docBox.hidden) return;
        const W = v.videoWidth, H = v.videoHeight, s = Math.min(1, 320 / Math.max(W, H)), w = W / zoom, h = H / zoom; docC.width = Math.round(W * s); docC.height = Math.round(H * s);
        const g = docC.getContext("2d", { willReadFrequently: true }); g.drawImage(v, (W - w) / 2, (H - h) / 2, w, h, 0, 0, docC.width, docC.height);
        docQ = NX.docScan.findPage(g.getImageData(0, 0, docC.width, docC.height));
        if (!docQ) { pageSvg.toggleAttribute("hidden", true); docHint.hidden = false; return; }
        const R = vidRect(); pageSvg.toggleAttribute("hidden", false); docHint.hidden = true; pageSvg.setAttribute("viewBox", "0 0 " + $(".cam-view", body).clientWidth + " " + $(".cam-view", body).clientHeight);
        pagePoly.setAttribute("points", docQ.map(([x, y]) => (R.x + x * R.w).toFixed(1) + "," + (R.y + y * R.h).toFixed(1)).join(" "));
      };
      const docMode = () => { clearInterval(docT); docT = 0; const on = mode === "doc"; pageSvg.toggleAttribute("hidden", true); docHint.hidden = !on; if (on) docT = setInterval(docTick, 350); else docBox.hidden = true; };
      // the shutter in Document mode: the picture stays still and its corners can be moved
      const docShoot = async () => {
        if (!stream || !v.videoWidth || busy) return;
        const full = document.createElement("canvas"), W = v.videoWidth, H = v.videoHeight, w = W / zoom, h = H / zoom; full.width = W; full.height = H; full.getContext("2d").drawImage(v, (W - w) / 2, (H - h) / 2, w, h, 0, 0, W, H);
        body.querySelector(".cam-flash").classList.remove("go"); void body.offsetWidth; body.querySelector(".cam-flash").classList.add("go");
        let Q = docQ || NX.docScan.findPage(full.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H)) || [[.08, .08], [.92, .08], [.92, .92], [.08, .92]], how = NX.data("cam-doc-how", "clean");
        docBox.innerHTML = `<div class="cam-docpic"><canvas></canvas><svg><polygon/>${[0, 1, 2, 3].map((k) => `<circle r="11" data-k="${k}" tabindex="0" role="slider" aria-label="${["Top left", "Top right", "Bottom right", "Bottom left"][k]} corner" aria-valuetext="Move with the arrow keys"/>`).join("")}</svg></div>
          <div class="cam-docbar"><div class="cam-dochow" role="radiogroup" aria-label="Look">${[["clean", "Clean"], ["bw", "Black and white"], ["photo", "Photo"]].map(([k, t]) => `<button data-how="${k}" role="radio" aria-checked="${k === how}" class="${k === how ? "on" : ""}">${t}</button>`).join("")}</div>
          <span class="cam-docsp"></span><button class="btn" data-d="retake">Retake</button><button class="btn primary" data-d="save">Save scan</button></div>`;
        docBox.hidden = false; body.classList.add("cam-editing"); pageSvg.toggleAttribute("hidden", true); docHint.hidden = true; shoot.hidden = true;
        const cv = $("canvas", docBox), svg = $("svg", docBox), poly = $("polygon", svg), dots = [...svg.querySelectorAll("circle")], pic = $(".cam-docpic", docBox);
        const fit = () => { const r = pic.getBoundingClientRect(), s = Math.min(r.width / W, r.height / H) || 1; cv.style.width = svg.style.width = W * s + "px"; cv.style.height = svg.style.height = H * s + "px"; return { w: W * s, h: H * s }; };
        cv.width = W; cv.height = H; cv.getContext("2d").drawImage(full, 0, 0);
        const drawQ = () => { const { w, h } = fit(); svg.setAttribute("viewBox", `0 0 ${w} ${h}`); poly.setAttribute("points", Q.map(([x, y]) => x * w + "," + y * h).join(" ")); dots.forEach((d, k) => { d.setAttribute("cx", Q[k][0] * w); d.setAttribute("cy", Q[k][1] * h); }); };
        requestAnimationFrame(drawQ); const ro = new ResizeObserver(drawQ); ro.observe(pic);
        let drag = -1;
        svg.onpointerdown = (e) => { const d = e.target.closest("circle"); if (!d) return; drag = +d.dataset.k; svg.setPointerCapture(e.pointerId); e.preventDefault(); };
        svg.onpointermove = (e) => { if (drag < 0) return; const r = svg.getBoundingClientRect(); Q[drag] = [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; drawQ(); };
        svg.onpointerup = svg.onpointercancel = () => { drag = -1; };
        svg.onkeydown = (e) => { const d = e.target.closest("circle"); if (!d) return; const k = +d.dataset.k, st = e.shiftKey ? .05 : .01, m = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key]; if (!m) return; e.preventDefault(); e.stopPropagation(); Q[k] = [Math.max(0, Math.min(1, Q[k][0] + m[0])), Math.max(0, Math.min(1, Q[k][1] + m[1]))]; drawQ(); };
        const close = () => { ro.disconnect(); body.classList.remove("cam-editing"); docBox.hidden = true; docBox.innerHTML = ""; shoot.hidden = false; docHint.hidden = mode !== "doc"; };
        win.cam.docCorners = (q) => { if (q) { Q = q.map((p) => p.slice()); drawQ(); } return Q.map((p) => p.slice()); };
        docBox.onclick = async (e) => {
          const hb = e.target.closest("[data-how]"); if (hb) { how = hb.dataset.how; NX.setData("cam-doc-how", how); docBox.querySelectorAll("[data-how]").forEach((x) => { x.classList.toggle("on", x === hb); x.setAttribute("aria-checked", x === hb); }); return; }
          const b = e.target.closest("[data-d]"); if (!b) return;
          if (b.dataset.d === "retake") return close();
          if (busy) return; busy = true; b.disabled = true; b.textContent = "Saving...";
          try {
            await new Promise((r) => setTimeout(r, 30)); // the button shows Saving... first
            const S = NX.docScan, [ow, oh] = S.pageSize(Q, W, H, 2400), out = new ImageData(ow, oh); if (!S.straighten(full.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H), Q, out)) throw new Error("Those corners don't make a page. Move them to the page's corners.");
            S.clean(out, how); const oc = document.createElement("canvas"); oc.width = ow; oc.height = oh; oc.getContext("2d").putImageData(out, 0, 0);
            const blob = await new Promise((r) => oc.toBlob(r, "image/jpeg", .9)), saved = await save("Documents", "Scan " + stamp() + ".jpg", blob);
            close(); win.cam.lastScan = saved.path;
            NX.toast("Saved in Documents as " + saved.name + "." + (NX.apps.pdf ? " Click here to make it a PDF." : ""), NX.apps.pdf ? () => NX.open("pdf", { pics: [saved.path] }) : undefined);
          } catch (er) { NX.toast(er.message || "The scan couldn't be saved."); b.disabled = false; b.textContent = "Save scan"; } finally { busy = false; }
        };
      };
      const qrMode = () => { clearInterval(qrT); qrT = 0; const on = mode === "qr"; shoot.classList.toggle("gone", on); shoot.setAttribute("aria-hidden", on); shoot.tabIndex = on ? -1 : 0; qrHint.hidden = !on || !qrBox.hidden; if (!on) { qrBox.hidden = true; qrLast = ""; } else qrT = setInterval(qrTick, 280); };
      shoot.onclick = () => { if (document.activeElement === shoot) shoot.blur(); return mode === "photo" ? photo() : mode === "video" ? video() : mode === "doc" ? docShoot() : null; };
      body.querySelector(".cam-modes").onclick = (e) => { const b = e.target.closest("[data-mode]"); if (!b || (rec && rec.state !== "inactive")) return; b.blur(); mode = b.dataset.mode; body.querySelectorAll("[data-mode]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); }); shoot.classList.toggle("video", mode === "video"); shoot.setAttribute("aria-label", mode === "photo" ? "Take a photo" : "Start recording"); qrMode(); docMode(); fxApply(); };
      $(".cam-timer", body).onclick = (e) => { timer = { 0: 3, 3: 10, 10: 0 }[timer]; const b = e.currentTarget; $("span", b).textContent = timer ? timer + "s" : "Off"; b.setAttribute("aria-label", "Self-timer: " + (timer ? timer + " seconds" : "off")); b.classList.toggle("on", !!timer); };
      $(".cam-last", body).onclick = () => NX.open("photos");
      // other apps (Get Help, Start search) can open Camera straight in a mode: { mode: "qr" | "doc" | "video" | "photo" }
      const toMode = (o) => { const b = o && o.mode && body.querySelector('.cam-modes [data-mode="' + o.mode + '"]'); if (b && mode !== o.mode) b.click(); };
      win.onopts = toMode; toMode(opts);
      start();
    } };


  // ---------- Star Tiles: a sliding puzzle. Put the tiles in order 1 to 15 by sliding them into the empty space ----------
  A.tiles = { name: "Star Tiles", icon: "tiles", category: "Games", size: "1 MB", w: 460, h: 580, minW: 340, minH: 460, desc: "A sliding puzzle: put the tiles in order from 1 to 15. Click a tile next to the gap, or use the arrow keys.",
    open(body, win) {
      body.classList.add("tl");
      body.innerHTML = `<div class="tl-top"><span>Moves <b class="tl-m">0</b></span><span>Time <b class="tl-t">0:00</b></span><span>Best <b class="tl-b"></b></span></div><div class="tl-board" role="grid" aria-label="Puzzle"></div><div class="tl-bar"><button class="btn primary" data-tl="new">New game</button><span class="tl-msg" role="status"></span></div>`;
      const board = $(".tl-board", body), mEl = $(".tl-m", body), tEl = $(".tl-t", body), bEl = $(".tl-b", body), msg = $(".tl-msg", body);
      let cells = [], moves = 0, t0 = 0, tick = 0, done = false;
      const best = () => NX.data("tiles-best", null), fmtT = (ms) => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
      const showBest = () => { const b = best(); bEl.textContent = b ? b.moves + (b.moves === 1 ? " move" : " moves") : "none yet"; };
      const solved = () => cells.every((v, i) => v === (i === 15 ? 0 : i + 1));
      const draw = () => { board.innerHTML = cells.map((v, i) => v ? `<button class="tl-c ${v === i + 1 ? "ok" : ""}" data-i="${i}" aria-label="Tile ${v}">${v}</button>` : `<span class="tl-gap" aria-hidden="true"></span>`).join(""); mEl.textContent = moves; };
      const slide = (i) => {
        if (done) return false; const g = cells.indexOf(0), r = (x) => Math.floor(x / 4), c = (x) => x % 4;
        if (!((r(i) === r(g) && Math.abs(c(i) - c(g)) === 1) || (c(i) === c(g) && Math.abs(r(i) - r(g)) === 1))) return false;
        [cells[g], cells[i]] = [cells[i], cells[g]]; moves++; if (!t0) { t0 = Date.now(); tick = setInterval(() => (tEl.textContent = fmtT(Date.now() - t0)), 500); }
        draw();
        if (solved()) { done = true; clearInterval(tick); const ms = Date.now() - t0, b = best(); const rec = !b || moves < b.moves; if (rec) NX.setData("tiles-best", { moves, ms }); showBest(); msg.textContent = (rec ? "New best! " : "Solved! ") + moves + (moves === 1 ? " move in " : " moves in ") + fmtT(ms) + "."; if (NX.beep) NX.beep(); }
        return true;
      };
      const fresh = () => { // a random puzzle that can be solved: random moves away from the finished board
        cells = [...Array(15)].map((_, i) => i + 1).concat(0); let last = -1;
        for (let k = 0; k < 220; k++) { const g = cells.indexOf(0), opts = [g - 4, g + 4, g % 4 ? g - 1 : -1, g % 4 < 3 ? g + 1 : -1].filter((x) => x >= 0 && x < 16 && x !== last); const pick = opts[Math.floor(Math.random() * opts.length)]; [cells[g], cells[pick]] = [cells[pick], cells[g]]; last = g; }
        if (solved()) return fresh();
        moves = 0; t0 = 0; clearInterval(tick); tEl.textContent = "0:00"; done = false; msg.textContent = ""; draw(); showBest();
      };
      board.onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) slide(+b.dataset.i); };
      $("[data-tl=new]", body).onclick = fresh;
      const key = (e) => { if (!win.el.classList.contains("active")) return; const g = cells.indexOf(0), m = { ArrowUp: g + 4, ArrowDown: g - 4, ArrowLeft: g % 4 < 3 ? g + 1 : -1, ArrowRight: g % 4 ? g - 1 : -1 }[e.key]; if (m == null) return; e.preventDefault(); if (m >= 0 && m < 16) slide(m); };
      addEventListener("keydown", key); win.onclose = () => { removeEventListener("keydown", key); clearInterval(tick); };
      win.tiles = { cells: () => cells.slice(), set: (c) => { cells = c.slice(); moves = 0; done = false; draw(); }, slide };
      fresh();
    } };

  // ---------- The keyboard shortcut guide: Nebulux + / (or from Get Started) ----------
  const KEYS = [
    ["The basics", [["Nebulux", "Open or close Start"], ["Nebulux + D", "Show the desktop"], ["Nebulux + E", "Open File Explorer"], ["Nebulux + L", "Lock the computer"], ["Nebulux + W", "Widgets"], ["Nebulux + Space", "Quick Search"], ["Nebulux + G", "Game Bar: screenshots, recording, volume and performance"], ["Nebulux + H", "Voice typing: say it, and it is typed where the cursor is"], ["Nebulux + Ctrl + L", "Live captions for anything the computer plays"], ["Nebulux + Ctrl + S", "Voice access: use the computer by talking"], ["Nebulux + Shift + G", "App Grid: every app"], ["Nebulux + /", "This list of shortcuts"]]],
    ["More Nebulux keys", [["Nebulux + X", "Quick link menu (or right-click Start)"], ["Nebulux + A", "Quick Settings"], ["Nebulux + I", "Settings"], ["Nebulux + N", "Calendar and notifications"], ["Nebulux + R", "Run: open an app, folder, file or website"], ["Nebulux + P", "Project: how a TV or second screen is used"], ["Nebulux + K", "Cast to a wireless display"], ["Nebulux + C", "Nebulux AI"]]],
    ["Accessibility", [["Nebulux + U", "Accessibility settings"], ["Ctrl + Nebulux + Enter", "Narrator off"], ["Ctrl + Nebulux + O", "On-screen keyboard"], ["Nebulux + Plus or Minus", "Magnifier: zoom in and out"], ["Ctrl + Nebulux + C", "Color filters on or off"], ["Left Alt + Left Shift + Print Screen", "Contrast theme on or off"]]],
    ["Windows", [["Alt + Tab", "Switch between windows"], ["Nebulux + Tab", "Task View: every window and desktop"], ["Nebulux + Left or Right", "Snap a window to half the screen"], ["Alt + F4", "Close the window you are using"], ["Nebulux + Z", "Snap layouts for the window you are using"], ["Nebulux + Up", "Make a window full size (on a half: its top quarter)"], ["Nebulux + Shift + Up", "Stretch a window from top to bottom"], ["Nebulux + Down", "Make it smaller, then minimize it"], ["Nebulux + 1 to 9", "Open the app at that place on the taskbar"]]],
    ["Tabs and zoom", [["Ctrl + W", "Close the tab, or the window"], ["Ctrl + T", "New tab (Notepad, File Explorer)"], ["Ctrl + N", "New tab or note"], ["Ctrl + Shift + T", "Bring back the tab you closed"], ["Ctrl + Tab", "Next tab (add Shift to go back)"], ["Ctrl + 1 to 9", "Go to a tab"], ["Ctrl + Plus or Minus", "Zoom the window you are in"], ["Ctrl + 0", "Zoom back to 100%"], ["Alt + Space", "The window menu: move, size, minimize, close"], ["Shift + F10", "The right-click menu for what the keyboard is on"], ["Ctrl + S", "Save (Notepad, Paint)"], ["Ctrl + P", "Print or save as PDF (Notepad, Photos)"], ["Ctrl + Shift + N", "New folder (File Explorer)"], ["Ctrl + /", "This list of shortcuts"], ["Ctrl + Nebulux + Enter", "Narrator off"], ["Nebulux + .", "Symbols: ©, °, arrows, accents and more"], ["Nebulux + Shift + C", "Pick a color from the screen"], ["Ctrl + Nebulux + O", "On-screen keyboard"], ["Nebulux + M", "Minimize every window (Shift brings them back)"], ["Nebulux + Home", "Minimize all but the window you're in"], ["Nebulux + T", "Go to the taskbar (then the arrow keys)"], ["Nebulux + B", "Go to the icons on the right of the taskbar"]]],
    ["Desktops", [["Ctrl + Nebulux + D", "Add a desktop"], ["Ctrl + Nebulux + Left or Right", "Switch desktops"], ["Ctrl + Nebulux + F4", "Close this desktop"]]],
    ["Handy", [["Nebulux + V", "Clipboard history"], ["Nebulux + Shift + V", "Go to the alarm or reminder that's ringing"], ["Print Screen", "Take a screenshot"], ["Nebulux + Shift + S", "Screenshot of part of the screen"], ["Nebulux + Shift + R", "Record the screen, and stop"], ["Ctrl + Shift + Esc", "Task Manager"], ["Ctrl + Alt + Delete", "Lock, switch user, sign out or Task Manager"], ["Ctrl + C", "Copy"], ["Ctrl + V", "Paste"]]],
    ["Text and Notepad", [["Ctrl + F", "Find"], ["F3 or Enter", "Find the next match (add Shift to go back)"], ["Ctrl + H", "Replace"], ["Ctrl + G", "Go to a line"], ["Ctrl + S", "Save"], ["Ctrl + P", "Print"], ["Ctrl + Z", "Undo (Ctrl + Y to redo)"], ["Ctrl + A", "Select everything"]]],
  ];
  NX.shortcuts = () => {
    let o = $("#nx-keys"); if (o) { o.remove(); return; }
    o = document.createElement("div"); o.id = "nx-keys"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Keyboard shortcuts");
    o.innerHTML = `<div class="nk-card"><div class="nk-head"><h2>Keyboard shortcuts</h2><button class="btn" data-close aria-label="Close">Close</button></div><div class="nk-grid">${KEYS.map(([h, rows]) => `<section><h3>${h}</h3>${rows.map(([k, t]) => `<div class="nk-row"><span>${k.split(" + ").map((x) => `<kbd>${NX.esc(x)}</kbd>`).join("<i>+</i>")}</span><p>${NX.esc(t)}</p></div>`).join("")}</section>`).join("")}</div></div>`;
    o.onclick = (e) => { if (e.target === o || e.target.closest("[data-close]")) o.remove(); };
    document.body.appendChild(o); $("[data-close]", o).focus();
  };
  addEventListener("keydown", (e) => {
    if ((e.metaKey || e.getModifierState && e.getModifierState("OS")) && (e.key === "/" || e.key === "?")) { e.preventDefault(); if (NX.me) NX.shortcuts(); }
    else if (e.key === "Escape" && $("#nx-keys")) $("#nx-keys").remove();
  });
  document.addEventListener("nx:key", (e) => { if (e.detail === "keys" && NX.me) NX.shortcuts(); });

  // ---------- A new background every day (Settings > Personalization) ----------
  // a background that follows the day: Morning Haze in the morning, Daybreak at midday, Solar Flare at sunset, Deep Orbit at night
  NX.dayWall = (h) => (h >= 6 && h < 11 ? 9 : h >= 11 && h < 17 ? 5 : h >= 17 && h < 20 ? 2 : 3);
  const daily = () => {
    if (NX.me && NX.prefs().dynWall) { const pick = NX.dayWall(new Date().getHours()); if (pick !== NX.prefs().wallpaper && NX.wallpapers[pick]) NX.setPref("wallpaper", pick); return; }
    if (!NX.me || !NX.prefs().dailyWall) return;
    const p = NX.prefs(), day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
    const pool = NX.wallpapers.map((w, i) => [w, i]).filter(([w]) => !!w.light === (p.theme === "light")).map(([, i]) => i);
    const pick = pool[day % pool.length];
    if (pick != null && pick !== p.wallpaper) NX.setPref("wallpaper", pick);
  };
  NX.dailyWall = daily;
  // Auto mode: light from 7 AM, dark from 7 PM (Settings > Personalization > Choose your mode)
  NX.autoTheme = () => { if (!NX.me) return; const p = NX.prefs(); if (!p.themeAuto) return; const h = new Date().getHours(), want = h >= 7 && h < 19 ? "light" : "dark"; if (p.theme !== want) NX.setPref("theme", want); };
  setInterval(NX.autoTheme, 60000); setTimeout(NX.autoTheme, 1200);
  setInterval(daily, 60000); setTimeout(daily, 1500); document.addEventListener("nx:prefs", (e) => { if (e.detail === "dailyWall" || e.detail === "dynWall" || e.detail === "theme") daily(); });
})();
