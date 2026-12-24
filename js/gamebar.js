// Game Bar (4.10.0): Nebulux + G over anything, games included. Take a screenshot, record the screen, set the volume,
// and watch how hard the computer is working (processor, graphics, memory and frames a second). Pin the performance
// card and it stays in a corner while you play. Widgets can be moved, and they stay where you put them.
"use strict";
(function () {
  const $ = (s, r) => (r || document).querySelector(s), esc = (s) => NX.esc(s == null ? "" : String(s));
  const st = () => Object.assign({ pos: {}, show: { cap: true, aud: true, perf: true }, pin: false, metric: "cpu" }, NX.data("gamebar", null) || {});
  const save = (o) => NX.setData("gamebar", Object.assign(st(), o));
  let bar = null, pinned = null, poll = 0, fpsRaf = 0, frames = 0, fpsAt = 0, fps = null, last = null, prevKey = null;
  const hist = { cpu: [], gpu: [], ram: [], fps: [] }, N = 60;
  const pct = (n) => (n == null || isNaN(n) ? "--" : Math.round(n) + "%");
  const LBL = { cpu: "Processor", gpu: "Graphics", ram: "Memory", fps: "Frames a second" };

  // ---------- numbers: from the helper on the real computer ----------
  // Frames a second: of the program in front, or the one the bar is open over (5.1; before, a game's own were never counted). On the
  // desktop, those of Nebulux OS, counted here; not while a game is in front, because that only takes power from the game.
  let prog = 0;
  const countFrames = (now) => { frames++; if (now - fpsAt >= 1000) { fps = Math.round((frames * 1000) / (now - fpsAt)); frames = 0; fpsAt = now; } fpsRaf = requestAnimationFrame(countFrames); };
  async function sample() {
    if (!NX.me && bar) close(); // locked or signed out
    let p = null;
    const of = (NX.native && NX.me && (NX.xfront || (NX.overApp && NX.overApp()))) || 0; let own = null; if (of !== prog) { prog = of; hist.fps.length = 0; }
    if (of) { cancelAnimationFrame(fpsRaf); fpsRaf = 0; } else if (!fpsRaf && poll) { fps = null; frames = 0; fpsAt = performance.now(); fpsRaf = requestAnimationFrame(countFrames); }
    if (NX.native) { const f = of ? NX.api("POST", "/fps", { id: of }).catch(() => ({})) : {}; try { p = await NX.api("GET", "/perf"); } catch (e) { p = null; } own = (await f).fps; }
    const th = p && p.threads ? p.threads.filter((x) => x != null) : [];
    const cpu = th.length ? th.reduce((a, b) => a + b, 0) / th.length : null;
    const gpu = p && p.gpu && p.gpu.busy != null ? p.gpu.busy : null;
    const ram = p && p.mem && p.mem.total ? (p.mem.used / p.mem.total) * 100 : performance.memory ? (performance.memory.usedJSHeapSize / performance.memory.jsHeapSizeLimit) * 100 : null;
    last = { cpu, gpu, ram, fps: of ? own : fps, ghz: p && p.ghz, temp: p && p.temp, memUsed: p && p.mem && p.mem.used, memTotal: p && p.mem && p.mem.total, gpuName: p && p.gpu && p.gpu.name };
    for (const k of Object.keys(hist)) { hist[k].push(last[k]); if (hist[k].length > N) hist[k].shift(); }
    drawPerf(); drawPin();
  }
  const gb = (n) => (n / 1073741824).toFixed(1), progName = () => { const w = (NX.xwins || []).find((x) => x.id === prog), a = w && NX.apps[w.app]; return (a && a.name) || (w && w.title) || "the program in front"; };
  function spark(c, k) {
    if (!c) return; const r = c.getBoundingClientRect(), d = devicePixelRatio || 1; if (!r.width) return;
    c.width = r.width * d; c.height = r.height * d; const g = c.getContext("2d"); g.scale(d, d);
    const L = hist[k], max = k === "fps" ? Math.max(60, ...L.filter((x) => x != null)) : 100, w = r.width, h = r.height;
    const css = getComputedStyle(document.documentElement), acc = css.getPropertyValue("--accent").trim() || "#7c5cff";
    g.strokeStyle = css.getPropertyValue("--line").trim() || "#fff2"; g.lineWidth = 1; for (const y of [0.25, 0.5, 0.75]) { g.beginPath(); g.moveTo(0, h * y); g.lineTo(w, h * y); g.stroke(); }
    const pts = L.map((v, i) => (v == null ? null : [w - (L.length - 1 - i) * (w / (N - 1)), h - (Math.min(v, max) / max) * (h - 4) - 2])).filter(Boolean);
    if (pts.length < 2) return;
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = acc; g.lineWidth = 2; g.lineJoin = "round"; g.stroke();
    g.lineTo(pts[pts.length - 1][0], h); g.lineTo(pts[0][0], h); g.closePath(); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, acc + "55"); gr.addColorStop(1, acc + "00"); g.fillStyle = gr; g.fill();
  }
  function drawPerf() {
    const w = bar && $(".gb-perf", bar); if (!w || !last) return; const m = st().metric;
    w.querySelectorAll("[data-m]").forEach((b) => { const k = b.dataset.m; b.querySelector("b").textContent = k === "fps" ? (last.fps == null ? "--" : last.fps) : pct(last[k]); b.classList.toggle("on", k === m); b.setAttribute("aria-pressed", k === m); });
    const big = $(".gb-big", w); big.querySelector("b").textContent = m === "fps" ? (last.fps == null ? "--" : last.fps) : pct(last[m]); big.querySelector("small").textContent = LBL[m];
    const more = $(".gb-more", w); more.textContent = m === "cpu" ? [last.ghz ? last.ghz.toFixed(2) + " GHz" : "", last.temp ? last.temp + " C" : ""].filter(Boolean).join(" · ") : m === "ram" && last.memTotal ? gb(last.memUsed) + " of " + gb(last.memTotal) + " GB" : m === "gpu" ? (last.gpuName || (last.gpu == null ? "This graphics chip doesn't say how busy it is" : "")) : prog ? "Counted in " + progName() : "Counted on the Nebulux OS screen";
    spark($("canvas", w), m);
  }
  function drawPin() {
    if (!pinned) return; pinned.hidden = !NX.me; if (!last) return; if (NX.popPin) setTimeout(() => NX.popPin(pinned), 0);
    pinned.innerHTML = `<span><small>CPU</small><b>${pct(last.cpu)}</b></span><span><small>GPU</small><b>${pct(last.gpu)}</b></span><span><small>RAM</small><b>${pct(last.ram)}</b></span><span><small>FPS</small><b>${last.fps == null ? "--" : last.fps}</b></span>`;
  }
  const running = () => !!(bar || pinned);
  function startPoll() { if (poll) return; fpsAt = performance.now(); frames = 0; fpsRaf = requestAnimationFrame(countFrames); sample(); poll = setInterval(sample, 1000); }
  function stopPoll() { if (running()) return; clearInterval(poll); poll = 0; cancelAnimationFrame(fpsRaf); fpsRaf = 0; }

  // ---------- the pinned card: stays in a corner, over games too ----------
  function pin(on) {
    save({ pin: on });
    if (on && !pinned) { pinned = document.createElement("div"); pinned.id = "gb-pinned"; pinned.setAttribute("aria-label", "Performance"); pinned.setAttribute("role", "status"); document.body.appendChild(pinned); startPoll(); drawPin(); }
    if (!on && pinned) { pinned.remove(); pinned = null; stopPoll(); if (NX.popPin) NX.popPin(null); }
    const b = bar && $("[data-pin]", bar); if (b) { b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.title = on ? "Unpin" : "Pin it on the screen"; }
  }

  // ---------- the bar ----------
  const WID = {
    cap: ["Capture", () => `<div class="gb-cap"><button class="gb-cb" data-c="shot" title="Take a screenshot (Print Screen)">${NX.icon("camera", 22)}<span>Screenshot</span></button><button class="gb-cb" data-c="rec" title="Record the screen (Nebulux + Shift + R)"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="5" fill="#ef4444"/></svg><span>${document.getElementById("nx-rec") ? "Stop recording" : "Record"}</span></button></div><button class="gb-link" data-c="see">See my captures</button>`],
    aud: ["Audio", () => { const p = NX.prefs(); return `<div class="gb-aud"><button class="gb-mute" data-mute aria-label="${p.volume ? "Mute" : "Unmute"}">${NX.icon(p.volume ? "volume" : "mute", 20)}</button><input type="range" min="0" max="100" value="${p.volume}" aria-label="Volume" data-vol><b>${p.volume}</b></div><button class="gb-link" data-c="sound">Sound settings</button>`; }],
    perf: ["Performance", () => `<div class="gb-perf"><div class="gb-big"><b>--</b><small></small></div><canvas aria-hidden="true"></canvas><p class="gb-more"></p><div class="gb-ms">${Object.keys(LBL).map((k) => `<button data-m="${k}"><small>${{ cpu: "CPU", gpu: "GPU", ram: "RAM", fps: "FPS" }[k]}</small><b>--</b></button>`).join("")}</div></div>`],
  };
  const DEF = { cap: [24, 90], aud: [24, 300], perf: [-344, 90] };
  function place(w, k) {
    const s = st().pos[k], W = innerWidth, H = innerHeight - 48;
    let [x, y] = s || DEF[k]; if (x < 0) x = W + x;
    // a narrow screen (a phone or a small window): cards that weren't moved go one under another, so none hides another
    if (!s && W < 700) { x = 12; y = 70; for (const o of bar.querySelectorAll(".gb-w")) { if (o === w) break; if (o.style.top) y = Math.max(y, parseFloat(o.style.top) + o.offsetHeight + 10); } }
    x = Math.max(8, Math.min(W - w.offsetWidth - 8, x)); y = Math.max(70, Math.min(H - w.offsetHeight - 8, y));
    w.style.left = x + "px"; w.style.top = y + "px";
  }
  function drag(w, k) {
    const h = $(".gb-wh", w);
    h.onpointerdown = (e) => {
      if (e.target.closest("button")) return; e.preventDefault(); h.setPointerCapture(e.pointerId);
      const r = w.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      h.onpointermove = (m) => { w.style.left = Math.max(0, Math.min(innerWidth - r.width, m.clientX - dx)) + "px"; w.style.top = Math.max(60, Math.min(innerHeight - 60, m.clientY - dy)) + "px"; };
      h.onpointerup = () => { h.onpointermove = h.onpointerup = null; const pos = st().pos; pos[k] = [parseFloat(w.style.left), parseFloat(w.style.top)]; save({ pos }); };
    };
  }
  function draw() {
    const s = st(), now = new Date();
    bar.innerHTML = `<div class="gb-top" role="toolbar" aria-label="Game Bar"><span class="gb-logo">${NX.icon("gamebar", 22)}</span>
      ${Object.entries(WID).map(([k, [name]]) => `<button class="gb-tb${s.show[k] ? " on" : ""}" data-w="${k}" aria-pressed="${!!s.show[k]}">${name}</button>`).join("")}
      <span class="gb-time">${now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span><button class="gb-x" data-close aria-label="Close Game Bar">${NX.icon("close", 14)}</button></div>
      ${Object.entries(WID).filter(([k]) => s.show[k]).map(([k, [name, body]]) => `<section class="gb-w" data-k="${k}" aria-label="${name}"><header class="gb-wh"><b>${name}</b>${k === "perf" ? `<button class="gb-pin${s.pin ? " on" : ""}" data-pin aria-pressed="${!!s.pin}" title="${s.pin ? "Unpin" : "Pin it on the screen"}">${NX.icon("pin", 14)}</button>` : ""}</header><div class="gb-wb">${body()}</div></section>`).join("")}
      <p class="gb-hint">Nebulux + G opens and closes Game Bar. Drag a card by its name to move it.</p>`;
    bar.querySelectorAll(".gb-w").forEach((w) => { place(w, w.dataset.k); drag(w, w.dataset.k); });
    wire(); drawPerf();
  }
  async function capDir(sub) { try { const pl = await NX.fs.places(); return pl.home + pl.sep + sub; } catch (e) { return null; } }
  function wire() {
    bar.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { const show = st().show; show[b.dataset.w] = !show[b.dataset.w]; save({ show }); draw(); }));
    $("[data-close]", bar).onclick = () => close();
    const pb = $("[data-pin]", bar); if (pb) pb.onclick = () => pin(!st().pin);
    bar.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { save({ metric: b.dataset.m }); drawPerf(); }));
    bar.querySelectorAll("[data-c]").forEach((b) => (b.onclick = async () => {
      const c = b.dataset.c;
      if (c === "shot") { close(); setTimeout(() => NX.screenshot && NX.screenshot().catch((e) => NX.toast(e.message)), 300); }
      if (c === "rec") { close(); if (document.getElementById("nx-rec")) NX.screenRec.stop(); else if (!NX.native) NX.toast("Recording the screen works when Nebulux OS runs from the USB drive."); else NX.screenRec.start(); }
      if (c === "see") { const p = await capDir("Pictures" + ((await NX.fs.places().catch(() => ({ sep: "/" }))).sep || "/") + "Screenshots"); close(); NX.open("files", p ? { path: p } : undefined); }
      if (c === "sound") { close(); NX.open("settings", { page: "system" }); }
    }));
    const v = $("[data-vol]", bar);
    if (v) {
      const fill = () => v.style.setProperty("--fill", v.value + "%"); fill();
      v.oninput = () => { NX.setPref("volume", +v.value); fill(); v.nextElementSibling.textContent = v.value; $("[data-mute]", bar).innerHTML = NX.icon(+v.value ? "volume" : "mute", 20); };
      $("[data-mute]", bar).onclick = () => { const p = NX.prefs(); if (p.volume) { NX.setData("gb-vol", p.volume); v.value = 0; } else v.value = NX.data("gb-vol", 50) || 50; v.oninput(); };
    }
  }
  let tick = 0;
  function open() {
    if (bar || !NX.me) return; if (NX.shell) NX.shell.closeFlyouts();
    prevKey = document.activeElement; bar = document.createElement("div"); bar.id = "gbar"; bar.setAttribute("role", "dialog"); bar.setAttribute("aria-label", "Game Bar");
    bar.onpointerdown = (e) => { if (e.target === bar) close(); };
    bar.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    document.body.appendChild(bar); draw(); startPoll(); tick = setInterval(() => { const t = bar && $(".gb-time", bar); if (t) t.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }, 15000);
    requestAnimationFrame(() => bar && bar.classList.add("in")); setTimeout(() => { const f = bar && $(".gb-tb", bar); if (f) f.focus(); }, 60);
  }
  function close() { if (!bar) return; clearInterval(tick); bar.remove(); bar = null; stopPoll(); if (prevKey && prevKey.focus && document.contains(prevKey)) prevKey.focus(); }
  const toggle = () => (bar ? close() : open());
  NX.gameBar = { open, close, toggle, pin, isOpen: () => !!bar, sample };

  // Nebulux + G (on the USB the window manager sends it, so it works over full-screen games and Windows programs too)
  addEventListener("keydown", (e) => { if (NX.meta(e) && !e.ctrlKey && !e.altKey && !e.shiftKey && /^g$/i.test(e.key)) { if (NX.metaUsed) NX.metaUsed(); if (NX.prefs().gbKey === false) return; e.preventDefault(); e.stopImmediatePropagation(); toggle(); } }, true);
  document.addEventListener("nx:key", (e) => { if (e.detail === "gamebar" && NX.prefs().gbKey !== false) toggle(); });
  document.addEventListener("nx:signin", () => { if (st().pin && !pinned) pin(true); });
  // Start, search and the Store open it like an app
  NX.apps.gamebar = { name: "Game Bar", icon: "gamebar", builtIn: true, category: "Games", size: "1 MB", desc: "Screenshots, screen recording, volume and performance over any game. Press Nebulux + G.", open() { setTimeout(() => { if (NX.close) NX.close("gamebar", true); open(); }, 0); } };
  const open0 = NX.open; NX.open = (id, o) => { if (id === "gamebar") { open(); return null; } return open0(id, o); };
})();
