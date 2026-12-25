// Real-computer mode. When Nebulux OS boots from its USB, the system helper serves these pages and adds NX_NATIVE
// (with this boot's key). Then the OS controls the real hardware: Wi-Fi, Bluetooth, volume, brightness and power, and
// websites open inside OS windows. In a normal browser tab none of this runs, and the OS works as before.
"use strict";
(function () {
  const N = window.NX_NATIVE && typeof window.NX_NATIVE.token === "string" ? window.NX_NATIVE : null;
  NX.native = !!N;
  NX.webFrames = !!N; // websites show inside OS windows (the USB's browser lets them)
  NX.hw = { brightness: false, volume: false };
  // Lite glass: when the screen is drawn without the graphics chip (the USB's safe default), blurring what's behind every
  // window, menu and the taskbar is done by the processor and makes everything feel slow. Then the glass is solid instead.
  if (N) { const soft = (() => { try { const g = document.createElement("canvas").getContext("webgl"); if (!g) return true; const d = g.getExtension("WEBGL_debug_renderer_info"); return /swiftshader|llvmpipe|softpipe|software/i.test(d ? String(g.getParameter(d.UNMASKED_RENDERER_WEBGL)) : ""); } catch (e) { return true; } })(); NX.liteGlass = soft; if (soft) document.documentElement.classList.add("nx-lite"); }
  // 5.1: a network that comes or goes (Wi-Fi connects, a cable goes in) makes the browser engine drop what still waits for a connection,
  // also to this computer itself. What only reads is asked again, and pictures are loaded again. (The page's own parts: index.html.)
  if (N) {
    const get = window.fetch.bind(window), pause = [100, 400, 1000, 2500], own = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; } };
    window.fetch = async (u, o) => { const again = !(o && o.method && !/^get$/i.test(o.method)) && own(u && u.url || u); for (let i = 0; ; i++) try { return await get(u, o); } catch (e) { if (!again || i >= pause.length || (o && o.signal && o.signal.aborted)) throw e; await new Promise((r) => setTimeout(r, pause[i])); } };
    // (a picture the helper did answer about is really broken: it isn't tried again)
    const tries = new WeakMap(); performance.addEventListener("resourcetimingbufferfull", () => performance.clearResourceTimings());
    addEventListener("error", (e) => { const i = e.target, u = i && i.tagName === "IMG" ? i.src : "", n = tries.get(i) || 0; if (!u || n > 2 || /^(data|blob):/.test(u) || !own(u)) return; const r = performance.getEntriesByName(u).pop(); if (r && r.responseStatus) return; tries.set(i, n + 1); e.stopPropagation(); setTimeout(() => { if (i.src === u) i.src = u; }, 250 * 2 ** n); }, true);
  }
  // What the page asks the system goes over one line (5.1, system/helper/line.js), so a slow answer holds up nothing else. While
  // there's no line (the page is still loading, or the helper is starting again) a question is a connection of its own, like before.
  let ws = null, nth = 0; const asked = new Map();
  NX.tellHelper = async (method, path, text) => { // [code, text]
    if (ws && ws.readyState === 1 && (!text || text.length < 2e7)) try { return await new Promise((ok, no) => { const n = String(++nth); asked.set(n, [ok, no]); ws.send(n + " " + method + " " + path + (text ? " " + text : "")); }); } catch (e) { if (method !== "GET") throw e; } // (the line was cut before the answer came: a question is asked again)
    return fetch("/api" + path, { method, headers: { "x-nx": N.token, "Content-Type": "application/json" }, body: text || undefined, cache: "no-store" }).then(async (r) => [r.status, await r.text()]);
  };
  NX.api = async (method, path, body) => {
    if (!N) throw new Error("Only on the real Nebulux OS.");
    const [code, text] = await NX.tellHelper(method, path, body ? JSON.stringify(body) : ""); let j = {}; try { j = JSON.parse(text); } catch (e) { j = {}; }
    if (code !== 200) throw new Error((j && j.error) || "The system didn't answer.");
    return j;
  };

  // pages shown in OS windows say where they are, and pop-ups come here to open in a Google window
  addEventListener("message", (e) => {
    const d = e.data; if (!d || typeof d !== "object" || typeof d.nx !== "string") return;
    if (d.nx === "open" && e.source === window && typeof d.url === "string" && /^https?:/i.test(d.url)) { if (NX.me && NX.openWeb) NX.openWeb(d.url); return; }
    if (d.nx === "loc" || d.nx === "open") {
      for (const f of document.querySelectorAll("iframe.webview")) if (f.contentWindow === e.source) {
        if (d.nx === "loc" && f._onloc) f._onloc(String(d.url || ""), String(d.title || ""));
        if (d.nx === "open" && NX.me && NX.openWeb && /^https?:/i.test(d.url)) NX.openWeb(d.url);
      }
    }
  });
  // clicking inside a website doesn't reach the OS, so bring its window to the front when focus moves into it
  addEventListener("blur", () => setTimeout(() => {
    const a = document.activeElement; if (!a || a.tagName !== "IFRAME") return;
    const w = a.closest(".win"); if (w && NX.wins.has(w.dataset.app)) NX.focus(w.dataset.app);
    document.dispatchEvent(new CustomEvent("nx:framefocus"));
  }, 0));

  NX.browserOK = false; NX.browserRunning = false; NX.persistent = true;
  if (!N) return;
  addEventListener("load", () => NX.api("POST", "/diag", { stage: "page-ready", size: devicePixelRatio + " " + innerWidth + "x" + innerHeight }).catch(() => {}));
  // (only in tests, NX_TRACE: which keys arrive here, and what Start does with them)
  if (N.trace) {
    const say = (t) => NX.api("POST", "/diag", { trace: t }).catch(() => {}), at = () => { const e = document.activeElement; return (document.hasFocus() ? "" : "no focus, ") + (e ? e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") : "nothing") + " front " + NX.xfront; };
    addEventListener("keydown", (e) => { const i = document.querySelector("#start:not([hidden]) .sm-search input"); say("key " + e.key + (e.repeat ? " again" : "") + " (" + at() + ")" + (i ? " start [" + i.value + "]" : "")); }, true);
    for (const k of ["nx:clock", "nx:zone"]) document.addEventListener(k, () => setTimeout(() => say("the taskbar shows " + document.getElementById("tb-time").textContent), 2500));
    for (const k of ["focus", "blur"]) addEventListener(k, (e) => { if (e.target === window) say(k); }); document.addEventListener("nx:key", (e) => say("shortcut " + e.detail + " (" + at() + ")"));
    addEventListener("load", () => { const s = document.getElementById("start"); if (s) new MutationObserver(() => say("start " + (s.hidden ? "closed" : "open") + " (" + at() + ")")).observe(s, { attributes: true, attributeFilter: ["hidden"] }); });
  }
  const system = () => NX.api("GET", "/system").catch((e) => new Promise((ok) => setTimeout(ok, 15000)).then(system)); // (a computer that's still busy starting: it's asked again)
  system().then(async (s) => { const keeps = s.persistent !== false && !(N.fake && /[?&]nopersist/.test(location.search));
    if (!keeps) { try { NX.saving = await NX.api("GET", "/saving"); } catch (e) { NX.saving = null; } } // (5.1: whether saving can be turned on for this USB)
    NX.persistent = keeps; document.dispatchEvent(new CustomEvent("nx:system")); }).catch(() => {});
  document.documentElement.classList.add("native");
  document.addEventListener("nx:winopen", (e) => NX.api("POST", "/diag", { open: e.detail }).catch(() => {}));
  // the boot test's app check (Ctrl + Alt + Shift + F12): Store apps open one after another, each named in the test log
  NX.appSweep = async (ids) => { ids = ids || ["spotify", "discord", "twitch", "soundcloud", "poki", "wikipedia"]; let prev = null;
    for (const id of ids) { if (!NX.apps[id]) continue; if (prev && NX.nativeClose) { await NX.nativeClose(prev); await new Promise((r) => setTimeout(r, 1500)); } await NX.api("POST", "/diag", { sweep: id }).catch(() => {}); NX.open(id); prev = id; await new Promise((r) => setTimeout(r, 28000)); }
    await new Promise((r) => setTimeout(r, 25000)); if (prev && NX.nativeClose) NX.nativeClose(prev); await NX.api("POST", "/diag", { sweep: "done" }).catch(() => {}); };
  document.addEventListener("nx:key", (e) => { if (e.detail === "appsweep" && !NX.appSweep.on) { NX.appSweep.on = true; NX.appSweep().finally(() => { NX.appSweep.on = false; }); } });
  // ---------- real apps (Flathub) ----------
  // The time zone, and the right time with it, as soon as there's internet. (Before 5.1 it was looked up once, right after signing in: with Wi-Fi
  // connected a little later, the clock stayed wrong by hours until the next start.)
  let tzDone = false, tzT = 0, tzN = 0; const TZW = [5, 10, 15, 30, 60, 120, 300], tzSoon = (ms) => { clearTimeout(tzT); tzT = setTimeout(tzLook, ms); };
  const tzLook = async () => { if (tzDone || !NX.me || NX.prefs().tzAuto === false) return; tzDone = true; try { const r = await NX.api("POST", "/timezone", { detect: true }); document.dispatchEvent(new CustomEvent("nx:zone", { detail: r.zone })); } catch (e) { tzDone = false; tzSoon(1000 * TZW[Math.min(tzN++, TZW.length - 1)]); } };
  addEventListener("online", () => { if (!tzDone) { tzN = 0; tzSoon(1200); } });
  document.addEventListener("nx:resumed", (e) => { if (+e.detail > 3600) { tzDone = false; tzN = 0; tzSoon(4000); } }); // (a laptop may be somewhere else now)
  // the computer's clock was set right: what goes on until a certain time moves along, so "for an hour" stays an hour
  document.addEventListener("nx:clock", (e) => { const by = +e.detail || 0, U = NX.get("family-used", {}); let moved = false;
    NX.here(() => { for (const k of ["awakeUntil", "dndUntil"]) { const v = +NX.prefs()[k]; if (v > 0) NX.setPref(k, v + by); } });
    for (const r of Object.values(U)) if (r && r.until > 0) { r.until += by; moved = true; } if (moved) NX.set("family-used", U); });
  NX.scale = "1"; if (N) NX.api("GET", "/scale").then((r) => { NX.scale = r.scale || "1"; NX.scaleRight = r.right; }).catch(() => {});
  NX.nativeInstalled = new Set(); NX.nativeRunning = new Set(); NX.nativeActive = new Set(); NX.nativeOK = false;
  // apps from the web opened as their own apps this session (window class NebuluxApp-<id>)
  NX.webOpened = new Set();
  const webWm = (id) => "nebuluxapp-" + id;
  const nativeMap = () => { const m = {}; for (const [id, a] of Object.entries(NX.apps)) if (a.native && NX.nativeInstalled.has(a.native.flatpak)) m[id] = a.native.wm; for (const id of NX.webOpened) if (!m[id]) m[id] = webWm(id); return m; };
  const wmOf = (id) => { const a = NX.apps[id]; return a && (a.transient || NX.isNative(id)) ? a.native.wm : webWm(id); };
  // the window names of everything open, the windows of no known app too (so Start and the OS's windows can tuck them away)
  const allMap = () => { const m = nativeMap(); for (const id of NX.nativeRunning) if (NX.apps[id] && NX.apps[id].transient) m[id] = NX.apps[id].native.wm; return m; };
  NX.isNative = (id) => { const a = NX.apps[id]; return !!(a && a.native && NX.nativeInstalled.has(a.native.flatpak)); };
  const nativeState = () => NX.api("GET", "/native").then((r) => { NX.nativeOK = !!r.available; NX.nativeInstalled = new Set(r.installed || []); return r; });
  nativeState().catch(() => {});
  NX.installNative = (id, onTick) => new Promise((done, fail) => {
    const a = NX.apps[id]; NX.api("POST", "/native/install", { app: a.native.flatpak }).catch(fail);
    const t = setInterval(async () => {
      let r; try { r = await nativeState(); } catch (e) { return; }
      const j = (r.jobs || {})[a.native.flatpak] || {};
      if (j.state === "done" || NX.nativeInstalled.has(a.native.flatpak)) { clearInterval(t); done(); }
      else if (j.state === "failed") { clearInterval(t); fail(new Error(j.msg || "The app couldn't be installed.")); }
      else if (onTick) onTick(j);
    }, 1500);
  });
  NX.uninstallNative = (id) => NX.api("POST", "/native/uninstall", { app: NX.apps[id].native.flatpak }).then(nativeState);
  // The launch card: while an app is starting (real apps and web apps can take a few seconds from a USB stick), its logo
  // and "Opening ..." show in the middle of the screen, so a click never looks like it did nothing. It goes away as soon
  // as the app's window is on screen (checked every second), or after 45 seconds.
  const launching = new Map();
  NX.launchCard = (id, wm) => {
    const a = NX.apps[id]; if (!a || launching.has(id)) return;
    let box = document.getElementById("nx-launch"); if (!box) { box = document.createElement("div"); box.id = "nx-launch"; box.setAttribute("role", "status"); box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    const card = document.createElement("div"); card.className = "nl-card";
    card.innerHTML = `<div class="nl-ico"><span class="nl-halo" aria-hidden="true">${NX.icon(a.icon || id, 64)}</span><span class="nl-ring" aria-hidden="true"></span>${NX.icon(a.icon || id, 64)}</div><b>Opening ${NX.esc(a.name)}</b><small class="nl-sub">Getting it ready</small><span class="nl-bar"><i></i></span>`;
    box.appendChild(card);
    const t0 = NX.tick(), close = () => { if (!launching.has(id)) return; clearInterval(launching.get(id)); launching.delete(id); card.classList.add("out"); setTimeout(() => card.remove(), 260); };
    launching.set(id, setInterval(async () => {
      if (NX.tick() - t0 > 90000) return close();
      // taking a long time: offer to start it again instead of leaving you waiting
      if (NX.tick() - t0 > 20000 && !card.querySelector(".nl-slow")) {
        card.insertAdjacentHTML("beforeend", `<div class="nl-slow"><small>${NX.esc(a.name)} is taking longer than usual.</small><div><button class="btn sm primary" data-nl="retry">Try again</button><button class="btn sm" data-nl="wait">Keep waiting</button>${id !== "google" && (a.url || a.browser) ? `<button class="btn sm" data-nl="google">Open in Google</button>` : ""}</div></div>`);
        const og = card.querySelector("[data-nl=google]"); if (og) og.onclick = () => { close(); NX.open("google", { url: a.url || a.browser }); };
        card.querySelector("[data-nl=retry]").onclick = () => { close(); NX.webOpened.delete(id); NX.api("POST", "/native/close", { wm }).catch(() => {}).finally(() => setTimeout(() => NX.open(id), 800)); };
        card.querySelector("[data-nl=wait]").onclick = () => { const sl = card.querySelector(".nl-slow"); if (sl) sl.innerHTML = "<small>Still opening...</small>"; };
      }
      try { const r = await NX.api("POST", "/native/running", { apps: { [id]: wm } }); openQueued(r); if ((r.running || []).includes(id)) { close(); nativeRunning(); } } catch (e) { /* try again next second */ }
    }, 1000));
    return close;
  };
  NX.openNative = (id) => { const a = NX.apps[id];
    if (id === "wine") { NX.toast("Windows programs are ready. Double-click an .exe or .msi file to open it."); NX.open("files"); return Promise.resolve(); } if (NX.browserHide) NX.browserHide(); NX.nativeRunning.add(id); NX.shell && NX.shell.taskbar(); const close = NX.launchCard(id, a.native.wm); return NX.api("POST", "/native/open", { app: a.native.flatpak, wm: a.native.wm }).then((r) => { if (r && r.shown && close) close(); return r; }).catch((e) => { if (close) close(); NX.toast(e.message); }); };
  NX.nativeEnd = (id) => NX.api("POST", "/native/end", { wm: wmOf(id) }).then(() => { NX.webOpened.delete(id); NX.toast((NX.apps[id] && NX.apps[id].name || "The app") + " was ended."); setTimeout(nativeRunning, 400); }).catch((e) => NX.toast(e.message));
  NX.nativeClose = (id) => { return NX.api("POST", "/native/close", { wm: wmOf(id) }).then(() => { NX.webOpened.delete(id); setTimeout(nativeRunning, 400); }).catch((e) => NX.toast(e.message)); };
  NX.nativeToggle = (id) => NX.api("POST", "/native/toggle", { wm: wmOf(id), was: NX.realWas ? NX.realWas() : 0 }).then(() => setTimeout(nativeRunning, 300)).catch(() => {});
  NX.nativeShow = (id) => (NX.nativeActive.has(id) ? Promise.resolve() : NX.nativeToggle(id));
  // a web app that's stuck (a white page, half loaded): load it again, like pressing F5 in it
  NX.webAppReload = (id) => NX.api("POST", "/webapp/reload", { wm: webWm(id) }).then((r) => { if (!r || !r.ok) NX.toast("Couldn't reload " + NX.apps[id].name + ". Try closing it and opening it again."); }).catch((e) => NX.toast(e.message));
  // Start, the desktop and the OS's own windows need the keyboard: the app window in front steps aside. Asked whenever an
  // app is running (not only when the last check saw one in front: a window that just opened may not have been seen yet)
  NX.nativeHideActive = () => { if (NX.nativeActive.size || NX.nativeRunning.size || (NX.webOpened && NX.webOpened.size)) NX.api("POST", "/native/hide", { apps: allMap() }).catch(() => {}); };
  // what real apps asked to open ("Show in folder"): handed over once, to whichever check asks first
  function openQueued(r) { for (const f of r.open || []) { try { NX.openFile(f, []); } catch (e) { /* the rest still open */ } } }
  async function nativeRunning() {
    const m = nativeMap(); if (!Object.keys(m).length && !NX.xwatch) { if (NX.nativeRunning.size) { NX.nativeRunning.clear(); NX.shell && NX.shell.taskbar(); } return; }
    try { const r = await NX.api("POST", "/native/running", { apps: m }); openQueued(r); const s = new Set(r.running || []), a = new Set(r.active || []); const names = (NX.othersKey || ""); if (NX.othersSeen) { NX.othersSeen(r.others); for (const o of r.others || []) { s.add(o.key); if (o.active) a.add(o.key); } } NX.othersKey = (r.others || []).map((o) => o.key + o.name).join("|"); const changed = names !== NX.othersKey || [...s].join() !== [...NX.nativeRunning].join() || [...a].join() !== [...NX.nativeActive].join(); NX.nativeRunning = s; NX.nativeActive = a; if (changed && NX.shell) NX.shell.taskbar(); } catch (e) { /* next time */ }
  }
  setInterval(() => { if (NX.me) nativeRunning(); }, 3000);
  NX.nativeCheck = () => nativeRunning(); NX.nativeWm = allMap; // (js/wins.js)

  // Apps from the web (Netflix, Poki, YouTube, Google...) open as their own apps: their own window, no tabs and no
  // address bar. Streaming apps need protected video, so the first one sets that up once (the Google Chrome engine,
  // from Flathub, out of sight: the window is still just "Netflix").
  // (and the cloud gaming services, which only accept Google Chrome)
  const DRM = new Set(["netflix", "disneyplus", "primevideo", "hulu", "max", "crunchyroll", "tubi", "spotify", "applemusic"]);
  NX.webAppOK = false; NX.drmReady = false;
  const webState = () => NX.api("GET", "/webapp").then((r) => { NX.webAppOK = !!r.available; NX.drmReady = !!r.drm; }).catch(() => {});
  webState();
  let drmJob = null;
  NX.webAppOpen = async (id, url, fresh) => { // fresh: a search or a link, so it opens even if the app is already open
    const a = NX.apps[id]; url = url || a.url || a.browser; if (!url) return;
    const drm = DRM.has(id);
    // the movie player (Google's engine) installs once in the background; the app opens right away and doesn't wait for it
    if (drm && !NX.drmReady && NX.apps.chrome && NX.apps.chrome.native && !drmJob) {
      NX.toast(a.name + " is opening. Its movie player is being set up in the background (a few minutes, only once); then close and open " + a.name + " again to watch.");
      drmJob = NX.installNative("chrome").then(() => { NX.drmReady = true; NX.toast("The movie player is ready. Close and open " + a.name + " again to watch."); }).catch((e) => { NX.toast("The movie player couldn't be set up: " + e.message); }).finally(() => { drmJob = null; });
    }
    NX.webOpened.add(id); NX.nativeRunning.add(id); NX.shell && NX.shell.taskbar();
    const close = NX.launchCard(id, webWm(id));
    try { const r = await NX.api("POST", "/webapp/open", { id, url, drm, url2: !!fresh, bar: id === "google" /* Google: a full browser window with an address bar and tabs */ }); if (r && r.shown && close) close(); } catch (e) { if (close) close(); NX.toast(e.message); }
    setTimeout(nativeRunning, 1500);
  };
  // shortcuts caught by the window manager (so they work over the web browser too) come in here
  // (The line closes with the page: the browser engine keeps a page you left for a while, and its connections with it. Before that,
  // after six page loads in a short time the next one waited half a minute.)
  let left = false, was = false, misses = 0, es = null, sleptId = 0;
  const line = () => {
    if (left) return; let w; try { w = new WebSocket("ws://" + location.host + "/api/line?k=" + encodeURIComponent(N.token)); } catch (e) { return older(); }
    w.onopen = () => { ws = w; was = true; };
    w.onmessage = (e) => { const t = e.data, i = t.indexOf(" "), n = t.slice(0, i); if (n === "e") return heard({ data: t.slice(i + 1) }); const a = asked.get(n), j = t.indexOf(" ", i + 1); if (a) { asked.delete(n); a[0]([+t.slice(i + 1, j), t.slice(j + 1)]); } };
    w.onclose = () => { if (ws === w) { ws = null; const L = [...asked.values()]; asked.clear(); for (const a of L) a[1](new Error("The system didn't answer.")); } if (left || es) return; if (!was && ++misses > 3) return older(); setTimeout(line, 600); }; // (the helper starts again: the line is back soon)
  };
  const older = () => { if (!es && !left) try { es = new EventSource("/api/events?k=" + encodeURIComponent(N.token)); es.onmessage = heard; } catch (e) { /* no event stream */ } }; // (a helper from before 5.1, just after an update)
  addEventListener("pagehide", () => { left = true; if (ws) ws.close(); if (es) es.close(); es = null; }); addEventListener("pageshow", (e) => { if (e.persisted) { left = false; line(); } });
  const heard = (e) => { let d = {}; try { d = JSON.parse(e.data); } catch (er) { return; } if (d.term) { if (NX.termEvent) NX.termEvent(d); return; } if (d.lastcall) { if (NX.lastCall) NX.lastCall(String(d.lastcall)); return; } if (d.slept && d.id !== sleptId) { sleptId = d.id; NX.tickOn(d.slept); } if (d.clock) { document.dispatchEvent(new CustomEvent("nx:clock", { detail: d.clock })); return; } if (d.phone) { document.dispatchEvent(new CustomEvent("nx:phone")); return; } if (d.mail) { if (NX.mailEvent) NX.mailEvent(d.mail); return; } if (d.sec) { if (NX.secEvent) NX.secEvent(d.sec); return; } if (d.scan) { if (NX.scanEvent) NX.scanEvent(d.scan); return; } if (d.rdp) { if (NX.rdpEvent) NX.rdpEvent(d.rdp); return; } if (d.vt) { if (NX.vtEvent) NX.vtEvent(d.vt); return; } if (d.cap) { if (NX.capEvent) NX.capEvent(d.cap); return; } if (d.va) { if (NX.vaEvent) NX.vaEvent(d.va); return; } if (d.notify) { if (NX.extNotify) NX.extNotify(d.notify); return; } if (d.media) { if (NX.mediaEvent) NX.mediaEvent(d.media); return; } if (d.notifyGone) return; if (d.kb) { if (NX.kbEvent) NX.kbEvent(d.kb); return; } if (d.gesture) { if (NX.gestureEvent) NX.gestureEvent(d.gesture); return; } if (d.key === "sec") NX.api("POST", "/here").catch(() => {}); /* the page isn't stuck: system/helper/guard.js */ if (d.key) document.dispatchEvent(new CustomEvent("nx:key", { detail: d.key })); if (d.resumed && (!d.id || d.id !== NX.wokeId)) { NX.wokeId = d.id; document.dispatchEvent(new CustomEvent("nx:resumed", { detail: d.resumed })); } if (!d.key && !d.resumed) document.dispatchEvent(new CustomEvent("nx:sys", { detail: d })); }; line();
  // the real web browser (on the USB system): Google, YouTube and websites open in it, with tabs and Google sign-in
  NX.browserOpen = (url, app) => { NX.browserShown = true; NX.browserRunning = true; NX.shell && NX.shell.taskbar(); return NX.api("POST", "/browser/open", { url, app: !!app }).catch((e) => NX.toast(e.message)); };
  NX.browserHide = () => { if (!NX.browserRunning || NX.browserShown === false) return; NX.browserShown = false; NX.api("POST", "/browser/hide").catch(() => {}); };
  NX.browserToggle = () => NX.api("POST", "/browser/toggle", { was: NX.realWas ? NX.realWas() : 0 }).then((r) => { NX.browserShown = !!r.shown; NX.browserRunning = !!r.running; NX.shell && NX.shell.taskbar(); }).catch(() => {});
  let webSaid = false; // (asked until there's an answer: without one every website opened in the simple window until the next start)
  const browserState = () => NX.api("GET", "/browser").then((b) => { webSaid = true; const was = NX.browserRunning; NX.browserOK = !!b.available; NX.browserRunning = !!b.running; if (!b.running) NX.browserShown = false; if (was !== NX.browserRunning && NX.shell) NX.shell.taskbar(); }).catch(() => {});
  browserState(); setInterval(() => { if (NX.me && (NX.browserOK || !webSaid)) browserState(); }, 3000);
  // a file's own address, for pictures, music and videos (the key rides along, as they can't send headers)
  NX.rawURL = (p, dl) => "/api/files/raw?k=" + encodeURIComponent(N.token) + "&path=" + encodeURIComponent(p) + (dl ? "&dl=1" : "");
  NX.apiUpload = async (dir, name, blob, replace) => {
    const r = await fetch("/api/files/upload?dir=" + encodeURIComponent(dir) + "&name=" + encodeURIComponent(name) + (replace ? "&replace=1" : ""), { method: "POST", headers: { "x-nx": N.token }, body: blob });
    let j = {}; try { j = await r.json(); } catch (e) { j = {}; }
    if (!r.ok) throw new Error(j.error || "The file couldn't be saved."); return j;
  };

  // a TV or monitor plugged in shows the same picture (like Windows), and USB drives open by themselves
  let lastExt = null, knownDrives = null, watching = false;
  let lastSig = null, lastDl = null;
  async function watch(force) {
    if (!NX.me || watching) return; watching = true;
    try {
      const ch = await NX.api("GET", "/changes"), sig = ch.sig;
      if (!force && sig === lastSig) return; lastSig = sig;
      // 4.8.5: a download from the web browser finished: say so, and the message opens it
      const dls = ch.downloads || [];
      if (lastDl === null) lastDl = dls.reduce((m, x) => Math.max(m, x.seq), 0);
      else for (const x of dls) if (x.seq > lastDl) { lastDl = x.seq; const f = { name: x.name, path: x.path, dir: false }; NX.toast("Downloaded " + x.name + ". Click here to open it.", () => (/\.(zip|tar|gz|tgz|xz|bz2|7z|rar|deb|rpm|appimage|iso|img|bin|dmg|apk|jar)$/i.test(x.name) ? NX.open("files", { path: x.path.slice(0, x.path.length - x.name.length - 1) }) : NX.openFile(f))); document.dispatchEvent(new CustomEvent("nx:download", { detail: f })); }
      const d = await NX.api("POST", "/display/get", { probe: false });
      const ext = d.error ? lastExt || null : d.ext || null; if (!d.error) NX.dupNow = !!ext && d.mode === "mirror"; // (5.0.9: the screen is duplicated: notifications wait)
      if (!d.error && (lastExt !== null || ext)) {
        if (ext && ext !== lastExt && d.mode === "internal") { // your last choice, or the same picture on both (like Windows)
          const m = NX.data("tv-mode", "mirror");
          try { const dr = await NX.api("POST", "/display/set", { mode: m, side: NX.data("tv-side", "right") }); NX.toast(m === "extend" ? "A TV or monitor is connected and gives you extra room. Nebulux + Shift + Left or Right moves an app there." : m === "external" ? "A TV or monitor is connected, and Nebulux OS shows on it only." : "A TV or monitor is connected and shows the same picture. Change it in Settings > System."); NX.dupNow = !!(dr && dr.ext) && dr.mode === "mirror"; } catch (e) { NX.toast(e.message); }
        } else if (ext && ext !== lastExt) NX.toast("A TV or monitor is connected. Choose how to use it in Settings > System.");
        if (!ext && lastExt) { NX.toast("The TV or monitor was unplugged."); NX.api("POST", "/display/set", { mode: "internal" }).catch(() => {}); }
        if (ext !== lastExt) document.dispatchEvent(new CustomEvent("nx:display"));
      }
      lastExt = ext || "";
      const { drives } = await NX.api("GET", "/drives"), ids = drives.map((x) => x.dev);
      if (knownDrives) for (const dr of drives) if (!knownDrives.includes(dr.dev)) {
        try { const mnt = dr.mount || (await NX.api("POST", "/drives/mount", { dev: dr.dev })).mount; NX.autoPlay(dr.label || "The USB drive", mnt); } catch (e) { NX.toast(e.message); }
      }
      if (knownDrives && (ids.length !== knownDrives.length || ids.some((x) => !knownDrives.includes(x)))) document.dispatchEvent(new CustomEvent("nx:drives"));
      knownDrives = ids;
    } catch (e) { lastSig = null; /* (no answer: the next look asks again) */ } finally { watching = false; }
  }
  // 5.0.6: AutoPlay, like Windows: a plugged-in drive opens, has its photos imported, or a small card asks what to do
  // (Settings > Bluetooth & devices > AutoPlay). "Take no action" still leaves a message that opens it.
  NX.autoPlay = (label, mnt, now) => {
    const how = NX.data("autoplay", "ask"), open = () => NX.open("files", { path: mnt }), photos = () => NX.open("photos", { importFrom: { name: label, path: mnt } });
    if (how === "open") return open(); if (how === "photos") return photos();
    if (how === "none") { NX.toast(label + " is ready. Click here to open it.", open); return; }
    if (NX.xfront && !now) { NX.toast(label + " is plugged in. Click here to choose what to do with it.", { label: "Choose", go: () => NX.autoPlay(label, mnt, true), ms: 8000 }); return; } // (it doesn't take the keyboard from a program)
    const old = document.getElementById("nx-autoplay"); if (old) old.remove();
    const c = document.createElement("div"); c.id = "nx-autoplay"; c.setAttribute("role", "dialog"); c.setAttribute("aria-label", "AutoPlay: " + label);
    c.innerHTML = `<div class="ap-head">${NX.icon("usb", 28)}<div><b>${NX.esc(label)}</b><span>Choose what to do with this drive.</span></div><button class="ap-x" data-ap="x" aria-label="Close" title="Close">${NX.icon("close", 14)}</button></div>
      <button class="ap-o" data-ap="open">${NX.icon("files", 22)}<span><b>Open folder to view files</b><small>File Explorer</small></span></button>
      ${NX.apps.photos ? `<button class="ap-o" data-ap="photos">${NX.icon("photos", 22)}<span><b>Import photos and videos</b><small>Photos</small></span></button>` : ""}
      <button class="ap-o" data-ap="none">${NX.icon("blank", 22)}<span><b>Take no action</b></span></button>
      <label class="ap-always"><input type="checkbox"> Always do this for drives</label>`;
    document.body.appendChild(c); NX.corner(c); if (now && NX.inFront) NX.inFront(c); if (now) c.querySelector("[data-ap=open]").focus({ preventScroll: true }); let t = setTimeout(() => { c.remove(); NX.toast(label + " is ready. Click here to open it.", open); }, 20000);
    c.addEventListener("pointerenter", () => clearTimeout(t));
    c.onclick = (e) => { const b = e.target.closest("[data-ap]"); if (!b) return; const k = b.dataset.ap; clearTimeout(t); c.remove();
      if (k !== "x" && c.querySelector(".ap-always input").checked) { NX.setData("autoplay", k); NX.toast("AutoPlay will do this every time. Change it in Settings > Bluetooth & devices."); }
      if (k === "open") open(); else if (k === "photos") photos(); else if (k === "x") NX.toast(label + " is ready. Click here to open it.", open); };
    c.addEventListener("keydown", (e) => { if (e.key === "Escape") { clearTimeout(t); c.remove(); } });
  };
  setInterval(watch, 3000);
  document.addEventListener("nx:signin", () => { lastExt = null; knownDrives = null; lastSig = null; lastDl = null; watch(true);
    setTimeout(() => NX.api("POST", "/diag", { ext: document.documentElement.hasAttribute("data-nxext"), w: innerWidth, h: innerHeight, voices: window.speechSynthesis && speechSynthesis.getVoices ? speechSynthesis.getVoices().length : -1 }).catch(() => {}), 2500);
    if (!document.documentElement.hasAttribute("data-nxext") && !N.fake) setTimeout(() => { if (!document.documentElement.hasAttribute("data-nxext")) { console.error("Nebulux OS: the web windows extension isn't running"); NX.toast("Web windows aren't fully ready: links that open new tabs may not work. Restart to fix it."); } }, 4000);
  });
  // settings changes reach the hardware (a short wait so dragging a slider doesn't flood the system)
  const later = {}; const soon = (k, fn) => { clearTimeout(later[k]); later[k] = setTimeout(fn, 120); };
  // 5.0.9: Battery saver lowers the screen's brightness by a third while it's on (Settings, System, Power & battery, on unless
  // turned off) and puts it back when it goes off. The brightness you set (the slider) stays what it was.
  NX.saverDims = () => !!(NX.me && NX.saverOn && NX.saverOn() && NX.prefs().saverDim !== false);
  NX.screenBright = () => { const b = +NX.prefs().brightness, v = b >= 0 ? b : 100; return NX.saverDims() ? Math.max(10, Math.round(v * 0.7)) : v; };
  let sentBright = null; const sendBright = (always) => { const v = NX.screenBright(); if (!always && v === sentBright) return; sentBright = v; NX.api("POST", "/brightness", { brightness: v }).catch(() => {}); };
  let syncing = false;
  document.addEventListener("nx:prefs", (e) => {
    if (!NX.me || syncing) return; const k = e.detail, p = NX.prefs();
    if (k === "mouse" || k === "mouseLeft") soon("mouse", () => NX.api("POST", "/mouse", { speed: p.mouse, left: !!p.mouseLeft }).catch(() => {}));
    if (k === "tzAuto" && p.tzAuto !== false) NX.api("POST", "/timezone", { detect: true }).then((r) => NX.toast("Time zone: " + String(r.zone).replace(/_/g, " ") + ".")).catch((e) => NX.toast(e.message));
    if (k === "kbDelay" || k === "kbRate") soon("keyrep", () => NX.api("POST", "/keyrepeat", { delay: p.kbDelay != null ? p.kbDelay : 2, rate: p.kbRate != null ? p.kbRate : 8 }).catch(() => {}));
    if (k === "tpTap" || k === "tpNatural") soon("touchpad", () => NX.api("POST", "/touchpad", { tap: p.tpTap !== false, natural: p.tpNatural !== false }).catch(() => {}));
    if (k === "volume") soon(k, () => NX.api("POST", "/volume", { volume: p.volume }).catch(() => {}));
    if (k === "brightness" && NX.hw.brightness) soon(k, () => sendBright(true));
    if (["battery", "saver", "saverAuto", "saverAt", "saverDim"].includes(k) && NX.hw.brightness) soon("brightness", () => sendBright(false));
    if (k === "wifi") soon(k, () => NX.api("POST", "/wifi/radio", { on: p.wifi }).catch((er) => NX.toast(er.message)));
    if (k === "bt") soon(k, () => NX.api("POST", "/bt/power", { on: p.bt }).catch((er) => NX.toast(er.message)));
  });
  // the real battery (laptops); desktops have none, and the battery icon goes away
  NX.battery = null;
  const battery = () => NX.api("GET", "/battery").then((b) => { NX.battery = b; document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "battery" })); }).catch(() => {});
  const told = () => document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "battery" }));
  if (N) { battery(); setInterval(battery, 30000); }
  else if (navigator.getBattery) navigator.getBattery().then((b) => {
    const read = () => { const t = b.charging ? b.chargingTime : b.dischargingTime; NX.battery = { present: true, percent: Math.round(b.level * 100), charging: b.charging, minutes: isFinite(t) && t > 0 ? Math.round(t / 60) : 0 }; told(); };
    read();
    ["levelchange", "chargingchange", "dischargingtimechange", "chargingtimechange"].forEach((ev) => b.addEventListener(ev, read));
  }).catch(() => {});
  // 4.8.5: when the place your files are kept is almost full, say so (once a day), and the message opens Storage
  NX.spaceCheck = async () => {
    if (!NX.me || !NX.native) return false;
    try {
      const d = (await NX.api("GET", "/stats")).disk; if (!d || !d.total) return false;
      if (d.free / d.total >= 0.08 && d.free >= 1073741824) return false;
      const day = new Date().toDateString(); if (NX.data("space-warned", "") === day) return false; NX.setData("space-warned", day);
      const left = d.free >= 1e9 ? (d.free / 1e9).toFixed(1) + " GB" : Math.round(d.free / 1e6) + " MB"; // the same units as Settings > Storage
      NX.toast("Your computer is almost full: " + left + " left. Click here to free up space.", () => { NX.open("settings", { page: "system" }); setTimeout(() => { const e = document.querySelector(".win[data-app=settings] #s-store"); if (e) e.scrollIntoView({ block: "center", behavior: "smooth" }); }, 600); });
      return true;
    } catch (e) { return false; }
  };
  if (NX.native) { document.addEventListener("nx:signin", () => setTimeout(NX.spaceCheck, 20000)); setInterval(NX.spaceCheck, 30 * 60000); }
  // at sign-in: your volume goes to the speakers, and the Wi-Fi and Bluetooth switches show the real state
  document.addEventListener("nx:signin", async () => {
    try { const b = await NX.api("GET", "/brightness"); NX.hw.brightness = b.brightness != null; if (NX.hw.brightness) sendBright(true); } catch (e) { NX.hw.brightness = false; }
    NX.api("POST", "/volume", { volume: NX.prefs().volume }).catch(() => {});
    // (5.0.9: the keyboard goes first: setting a keyboard puts key repeat, Mouse keys and Filter keys back to how they start)
    const kbDone = (async () => { try { if (NX.kbLang) await NX.kbLang.apply(); else if (NX.prefs().keyboard) await NX.api("POST", "/keyboard", { layout: NX.prefs().keyboard }); } catch (e) { /* it shows its own message */ } })(); // (4.10.1: all of this person's keyboards)
    // the time zone, looked up once each start when Set time zone automatically is on
    if (!tzDone) { tzN = 0; tzSoon(1000); }
    NX.api("POST", "/mouse", { speed: NX.prefs().mouse, left: !!NX.prefs().mouseLeft }).catch(() => {});
    NX.api("POST", "/touchpad", { tap: NX.prefs().tpTap !== false, natural: NX.prefs().tpNatural !== false }).catch(() => {});
    kbDone.then(() => {
      if (NX.prefs().kbDelay != null || NX.prefs().kbRate != null) NX.api("POST", "/keyrepeat", { delay: NX.prefs().kbDelay != null ? NX.prefs().kbDelay : 2, rate: NX.prefs().kbRate != null ? NX.prefs().kbRate : 8 }).catch(() => {}); // 5.0.2: only once someone changed it
      NX.api("POST", "/mousekeys", { on: !!NX.prefs().mouseKeys }).catch(() => {}); // 4.10.1: each account has its own
      { const q = NX.prefs(); if (q.filterKeys || NX.get("fk-was", false)) NX.api("POST", "/filterkeys", { on: !!q.filterKeys, hold: q.filterHold != null ? +q.filterHold : 500, bounce: q.filterBounce !== false }).then(() => NX.set("fk-was", !!q.filterKeys)).catch(() => {}); } // (and Filter keys)
    });
    try {
      const [w, b] = await Promise.all([NX.api("GET", "/wifi").catch(() => null), NX.api("GET", "/bt").catch(() => null)]);
      syncing = true;
      if (w && w.device) NX.setPref("wifi", !!w.on);
      if (b && b.available) NX.setPref("bt", !!b.on);
      if ((w && w.on) || (b && b.on)) NX.setPref("airplane", false);
    } finally { syncing = false; }
    document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "brightness" }));
  });
})();
