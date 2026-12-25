// Nebulux OS shell: boot, lock screen and sign-in, the desktop with icons, the taskbar, Start, quick settings, the
// calendar, notifications and power (sign out, restart, shut down).
"use strict";
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const visibleApps = () => { const p = NX.prefs(); return Object.keys(NX.apps).filter((id) => NX.apps[id].builtIn || p.installed.includes(id)); };
  NX.fmtTime = (d, sec) => d.toLocaleTimeString([], { hour: NX.prefs().clock24 ? "2-digit" : "numeric", minute: "2-digit", second: sec ? "2-digit" : undefined, hour12: !NX.prefs().clock24 });
  NX.notes = [];
  // Do not disturb comes on by itself while a video, game or app is full screen (Settings > Accessibility, 5.0.1);
  // (an outside window in front that is full screen: js/pops.js asks the helper before showing anything over it)
  // 5.0.9: Do not disturb also comes on by itself while you play a game (its window in front) and while the screen is
  // duplicated on a TV or projector, so a presentation isn't interrupted (each can be turned off in Settings)
  NX.gameFront = () => { if (!NX.me) return false; if (NX.xfront) { const x = (NX.xwins || []).find((w) => w.id === NX.xfront), a = x && NX.apps[x.app]; return !!a && a.category === "Games"; } if (!NX.topWin) return false; const w = NX.topWin(), id = w && w.el && w.el.dataset.app, a = id && NX.apps[id]; return !!a && w.el.classList.contains("active") && a.category === "Games" && id !== "gamebar"; };
  NX.autoQuiet = () => !!NX.me && ((NX.prefs().dndFull !== false && !!document.fullscreenElement) || (NX.prefs().dndGame !== false && NX.gameFront()) || (NX.prefs().dndDup !== false && !!NX.dupNow));
  // rich (5.0.1): { head, title, body } shows like a Windows notification: who sent it small on top, the title in bold, then the message
  NX.richHtml = (R) => `<span class="nt-rich">${R.head ? `<small class="nt-head">${NX.esc(R.head)}</small>` : ""}<b class="nt-title">${NX.esc(R.title)}</b>${R.body ? `<span class="nt-body">${NX.esc(R.body)}</span>` : ""}</span>`;
  // a message can have a button: NX.toast(text, { label, go, ms }) (ms: how long it stays, at least)
  NX.toastBtn = (a) => (a && typeof a === "object" && typeof a.go === "function" && a.label ? a : null);
  // how long it stays: what Settings > Accessibility says, and longer when it asks for that or when there's more to read (5.2: about 14 letters a
  // second. Until then the longest messages were gone after 3 seconds like the shortest)
  NX.toastStay = (text, act) => Math.max(Math.max(3.2, +(NX.me && NX.prefs().toastSecs) || 3.2) * 1000, (act && typeof act === "object" && +act.ms) || 0, Math.min(10000, 1400 + String(text || "").length * 70));
  NX.toast = (text, act, pic, rich) => { const stay = NX.toastStay(text, act), prio = !!(rich && rich.prio), btn = NX.toastBtn(act); if (btn) act = btn.go; pic = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(pic || "") ? pic : ""; rich = rich && typeof rich === "object" && rich.title ? { head: String(rich.head || "").slice(0, 60), title: String(rich.title).slice(0, 200), body: String(rich.body || "").slice(0, 400) } : null; // pic: a website's or app's own picture (5.0.1) // act: optional, what clicking the message does (4.8.3), here or later in the notification center (5.0.0)
    NX.notes.unshift({ text: String(text), at: Date.now(), act: typeof act === "function" ? act : null, pic, rich }); NX.notes.length = Math.min(NX.notes.length, 30); NX.unread = (NX.unread || 0) + 1;
    if (NX.me) { const c = document.getElementById("tb-badge"); if (c) { c.textContent = NX.unread > 9 ? "9+" : NX.unread; c.hidden = false; } }
    if (NX.me && ((NX.prefs().dnd && !prio) || NX.autoQuiet())) return; // Do not disturb (5.0.8: priority apps still show) (or something full screen): kept in the notification center, not shown
    if (NX.onToast) NX.onToast(text);
    const box = $("#toasts"), t = document.createElement("div"); t.className = "toast"; t.innerHTML = `${pic ? `<img class="nt-pic" src="${pic}" alt="">` : NX.icon(NX.noteIcon ? NX.noteIcon(text) : "logo", 18)}<span>${rich ? NX.richHtml(rich) : NX.esc(text)}</span>${btn ? `<button type="button" class="btn sm toast-b">${NX.esc(btn.label)}</button>` : ""}`; if (rich) t.classList.add("rich");
    box.appendChild(t); while (box.children.length > 3) box.firstChild.remove();
    t.title = typeof act === "function" ? "Click to open" : "Click to close"; if (typeof act === "function") t.classList.add("does"); t.onclick = () => { if (typeof act === "function") { try { act(); } catch (e) { /* fine */ } } t.classList.add("out"); setTimeout(() => t.remove(), 350); };
    let gone = 0; // (it never goes while the pointer is on it)
     t.style.setProperty("--ts", stay + "ms");
    const later = (ms) => { clearTimeout(gone); gone = setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, ms); };
    t.addEventListener("mouseenter", () => clearTimeout(gone)); t.addEventListener("mouseleave", () => later(1500));
    later(stay);
  };
  // the internet: this computer's real connection, plus the OS's own Wi-Fi switch and airplane mode
  NX.online = () => navigator.onLine !== false;
  NX.netOK = () => { const p = NX.prefs(); return NX.native ? NX.online() : NX.online() && p.wifi && !p.airplane; }; // on the real OS, a cable counts too
  NX.netWhy = () => { const p = NX.prefs(); if (NX.native) return p.airplane ? "Airplane mode is on. Turn it off and connect to Wi-Fi to go online." : "This computer isn't connected to the internet. Connect to Wi-Fi in quick settings or Settings."; return p.airplane ? "Airplane mode is on. Turn it off in quick settings to go online." : !p.wifi ? "Wi-Fi is off. Turn it on in quick settings to go online." : "This computer isn't connected to the internet."; };
  const netChange = (on) => { if (NX.me) { tray(); NX.toast(on ? "You're back online." : "The internet connection was lost."); } document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "net" })); };
  addEventListener("online", () => netChange(true)); addEventListener("offline", () => netChange(false));
  let actx = null;
  NX.beep = (f) => { try { const v = NX.prefs().volume / 100; if (!v) return; actx = NX.audio(); if (!actx) return; const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f || 880; o.type = "sine"; g.gain.setValueAtTime(0.0001, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.18 * v, actx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.35); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.4); } catch (e) { /* no sound */ } };

  // ---------- look: theme, accent, wallpaper, brightness, night light ----------
  let lastWall = null, shownWall = null;
  // a picture loads, or is tried again a little later with a fresh address (a failed one isn't fetched again by itself)
  const wallLoad = (u, n, done) => {
    const i = new Image(); let over = false; i.decoding = "async";
    const fail = () => { if (over) return; over = true; clearTimeout(slow); if (n >= 5) return; setTimeout(() => { const base = String(u).replace(/[?&]nxr=\d+$/, ""), again = /^(data|blob):/.test(base) || !base.startsWith(location.origin + "/") ? base : base + (base.includes("?") ? "&" : "?") + "nxr=" + (n + 1); wallLoad(again, n + 1, done); }, [1000, 3000, 8000, 20000, 60000][n]); };
    const slow = setTimeout(fail, 10000); // nothing came in 10 seconds (a request that hangs): asked for again
    i.onload = () => { if (over) return; over = true; clearTimeout(slow); done(u); };
    i.onerror = fail;
    i.src = u;
  };
  function applyLook() {
    const p = NX.prefs(), root = document.documentElement;
    root.dataset.theme = NX.me ? p.theme : "dark"; root.style.setProperty("--accent", p.accent === "auto" && NX.autoAccent ? NX.autoAccent() : p.accent);
    const sv = !!(NX.me && NX.saverOn()); root.classList.toggle("saver", sv);
    root.classList.toggle("nofx", !NX.fx() || sv);
    root.classList.toggle("noanim", !!(NX.me && (p.anim === false || sv)));
    // Settings > Accessibility > Text size: everything inside app windows grows
    root.style.setProperty("--appzoom", NX.me && +p.textSize > 100 ? String(+p.textSize / 100) : "1");
    root.classList.toggle("bigfocus", !!(NX.me && p.bigfocus)); root.classList.toggle("readspace", !!(NX.me && p.readSpace));
    root.dataset.caps = NX.me && p.captionStyle ? p.captionStyle : "default";
    // Settings > Accessibility > Contrast themes
    { const ct = NX.me && ["aquatic", "desert", "dusk", "night"].includes(p.contrastTheme) ? p.contrastTheme : null; if (ct) { root.dataset.ct = ct; root.dataset.theme = ct === "desert" ? "light" : "dark"; } else delete root.dataset.ct; } // 5.1: a contrast theme brings its own light or dark, so no dark words land on a dark background
    const cf = NX.me ? p.colorFilter || "none" : "none"; root.classList.toggle("cf-gray", cf === "gray"); root.classList.toggle("cf-invert", cf === "invert"); ["protan", "deutan", "tritan"].forEach((k) => root.classList.toggle("cf-" + k, cf === k)); root.classList.toggle("bigcursor", !!(NX.me && p.bigcursor)); root.classList.toggle("hc", !!(NX.me && p.contrast)); if (NX.pointerApply) NX.pointerApply(); root.dataset.wbtn = NX.me ? p.wbtn || "plain" : "plain"; root.dataset.corners = NX.me ? p.corners40 || "round" : "round"; root.dataset.glass = NX.me ? p.glass || "frosted" : "frosted"; root.classList.toggle("bigscroll", !!(NX.me && p.bigscroll));
    // the lock screen picture (Settings > Personalization): saved for this computer so it shows before anyone signs in
    if (NX.me) NX.set("lock-show", p.lockPic === "show" ? 1 : 0);
    // 5.0.6: the lock screen can show your own picture, and "Same as my background" follows a background that is your own picture
    if (NX.me && p.lockPic === "match" && p.wallpaper === "custom" && NX.lockOwnFrom) NX.lockOwnFrom(NX.data("wall-custom", ""));
    if (NX.me && p.lockPic !== "show") { const own = p.lockPic === "own" || ((p.lockPic == null || p.lockPic === "match") && p.wallpaper === "custom"), lp = own && NX.get("lock-own", "") ? "own" : p.lockPic === "potd" ? "potd" : p.lockPic == null || p.lockPic === "match" || p.lockPic === "own" ? (typeof p.wallpaper === "number" ? p.wallpaper : NX.defaultWall) : +p.lockPic; if (NX.get("lock-wall", 0) !== lp) NX.set("lock-wall", lp); }
    const lw = NX.get("lock-wall", NX.defaultWall), potd = !NX.me && lw === "potd" && NX.get("lock-potd", null), own = !NX.me && lw === "own" && NX.get("lock-own", ""), wall = own ? own : potd && potd.url ? potd.url : NX.wallpaperURL(NX.me ? p.wallpaper : (typeof lw === "number" && NX.wallpapers[lw] ? lw : NX.defaultWall), innerWidth * Math.min(2, devicePixelRatio || 1), innerHeight * Math.min(2, devicePixelRatio || 1));
    if (wall !== lastWall) {
      const was = lastWall; lastWall = wall;
      // a new background fades in over the old one (not when signing in, and not with animations off)
      const put = (u) => {
        const D = $("#desktop"), now = shownWall;
        if (now && NX.me && D && !D.hidden && !root.classList.contains("noanim") && !root.classList.contains("nx-lite") && !D.style.getPropertyValue("--wall")) {
          const f = document.createElement("div"); f.className = "wall-fade"; f.style.backgroundImage = `url(${now})`; D.insertBefore(f, D.firstChild);
          requestAnimationFrame(() => requestAnimationFrame(() => f.classList.add("go"))); setTimeout(() => f.remove(), 900);
        }
        shownWall = u; root.style.setProperty("--wall", `url(${u})`);
      };
      // 5.0.9: the new picture is loaded before it replaces the old one. If loading it fails (the network changing
      // cancels it, or a very busy moment), the old picture stays and it tries again, instead of a plain dark desktop.
      // The first picture goes up at once (so starting isn't slower) and is put up again if it didn't load.
      if (!was) put(wall);
      wallLoad(wall, 0, (u) => { if (lastWall === wall && u !== shownWall) put(u); });
    }
    $("#dim").style.opacity = NX.me && !NX.hw.brightness ? ((100 - p.brightness) / 100) * 0.75 : 0; $("#night").classList.toggle("on", !!(NX.me && p.night)); $("#night").style.setProperty("--ns", ((NX.me && p.nightStr) || 50) / 100);
    $("#desktop").classList.toggle("tb-left", p.align === "left");
  }
  let resizeT = 0; addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => { applyLook(); if (NX.me) icons(); }, 150); });
  document.addEventListener("nx:prefs", (e) => { applyLook(); const k = e.detail; if (["battPct", "volume", "airplane", "wifi"].includes(k)) tray(); if (k === "clockSec") clock(); if (["installed", "pinned", "desktop", "align", "tbWants"].includes(k)) { icons(); taskbar(); } if (["wifi", "bt", "airplane", "volume", "brightness", "night", "theme", "net", "battery", "dnd", "saver", "saverAuto"].includes(k)) { tray(); if (qsMain()) qsDraw(); } if (k === "clock24") clock(); });

  // 4.8.3: see-through (blur) effects are what makes slow computers lag. They start off when the computer draws without a
  // graphics chip (software rendering), and the lag guard below turns them off by itself if frames drop while a panel opens.
  // A choice made in Settings > Personalization > Transparency effects always wins.
  NX.softGPU = (() => { try { const g = document.createElement("canvas").getContext("webgl"); if (!g) return true; const d = g.getExtension("WEBGL_debug_renderer_info"); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(d ? String(g.getParameter(d.UNMASKED_RENDERER_WEBGL)) : ""); } catch (e) { return true; } })();
  NX.autoLite = () => NX.softGPU || localStorage.getItem("nx-lagcheck") === "lite";
  NX.fx = () => { const v = NX.me ? NX.prefs().transparency : undefined; return v == null ? !NX.native && !NX.autoLite() : !!v; };
  (() => {
    let checks = 0, busy = false;
    const watch = () => {
      if (busy || checks >= 4 || !NX.me || localStorage.getItem("nx-lagcheck") || NX.prefs().transparency != null || !NX.fx()) return;
      busy = true; checks++;
      const f = []; let last = performance.now(); const end = last + 900;
      const tick = (t) => { f.push(t - last); last = t; if (t < end) return requestAnimationFrame(tick);
        busy = false; f.shift(); if (f.length < 5) return;
        const avg = f.reduce((a, b) => a + b, 0) / f.length, slow = f.filter((x) => x > 50).length;
        if (avg > 30 || slow >= 6) { localStorage.setItem("nx-lagcheck", "lite"); applyLook(); NX.toast && NX.toast("See-through effects are off so Nebulux OS runs smoothly on this computer. You can turn them on in Settings > Personalization."); }
        else if (checks >= 4) localStorage.setItem("nx-lagcheck", "ok");
      };
      requestAnimationFrame(tick);
    };
    document.addEventListener("pointerdown", watch, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Meta" || e.metaKey) watch(); }, true);
  })();
  NX.fast = /[?&]fast(&|=|$)/.test(location.search); // tests skip the boot animation
  // ---------- boot ----------
  function boot() {
    const b = $("#boot"); b.hidden = false; $("#lock").hidden = true; $("#desktop").hidden = true; $("#off").hidden = true;
    if (NX.native && !boot.again) { boot.again = true; b.hidden = true; lock(); return; }
    applyLook(); setTimeout(() => { b.classList.add("out"); setTimeout(() => { b.hidden = true; b.classList.remove("out"); lock(); }, 400); }, NX.fast ? 50 : NX.native ? 500 : 1300);
  }

  // ---------- lock screen and sign-in ----------
  let lockT = 0, chosen = null, mode = "";
  // the lock screen's corner: the network and the battery, like the taskbar
  function lkStatus() {
    const el = $("#lk-status"); if (!el) return; const b = batt(), net = NX.netOK ? NX.netOK() : true;
    const nn = $("#lock") && $("#lock").className === "locked" && lockedBy ? NX.unread || 0 : 0; // only while someone locked it, and only how many
    const html = `${nn ? `<span class="lk-notes" title="${nn} new notification${nn === 1 ? "" : "s"}">${NX.icon("bell", 18)}<small>${nn > 9 ? "9+" : nn}</small></span>` : ""}<span title="${net ? "Connected" : "Not connected"}">${NX.icon(net ? "wifi" : "wifioff", 18)}</span>${b ? `<span class="lk-batt" title="${battText()}">${NX.battIcon(22)}<small>${b.percent}%</small></span>` : ""}`;
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  // the lock screen's weather: the last forecast Widgets got (up to 3 hours old)
  function lkWeather() {
    let el = $("#lk-wx"); const d = $("#lk-date"); if (!el && d) { el = document.createElement("div"); el.id = "lk-wx"; d.after(el); } if (!el) return;
    const w = NX.get("wx-lock", null), fresh = !!(w && NX.fresh(w.at, 3 * 3600000) && NX.wxInfo);
    const html = fresh ? NX.wxInfo.icon(w.code, 30) + "<span>" + w.now + "°" + w.unit + "  " + NX.esc(NX.wxInfo.name(w.code)) + "</span>" : "";
    if (el.innerHTML !== html) el.innerHTML = html; el.hidden = !fresh;
  }
  // 5.0.9: a message on the lock screen (Settings > Personalization), for everyone who sees this computer locked
  function lkMsg() { const t = String(NX.get("lock-msg", "") || "").slice(0, 120); let m = $("#lk-msg"); if (!m) { if (!t) return; m = document.createElement("div"); m.id = "lk-msg"; m.className = "lk-msg"; m.setAttribute("role", "note"); $("#lock").appendChild(m); } if (m.textContent !== t) m.textContent = t; m.hidden = !t; }
  function lock(clockFirst) {
    NX.me = null; applyLook(); const L = $("#lock"); L.hidden = false; L.className = clockFirst ? "locked" : "signin"; $("#desktop").hidden = true;
    const tick = () => { const d = new Date(); L.dataset.time = NX.fmtTime ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : ""; $("#lk-time").textContent = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, ""); $("#lk-date").textContent = d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }); lkStatus(); lkWeather(); lkMsg(); };
    tick(); clearInterval(lockT); lockT = setInterval(tick, 1000);
    const users = NX.users(); chosen = (users.find((u) => u.id === NX.get("lastUser")) || users[0] || null); mode = users.length ? "signin" : "setup";
    if (!users.length && NX.oobe) { L.hidden = true; clearInterval(lockT); NX.oobe((u) => { L.hidden = false; enter(u); }); return; }
    signinDraw();
    if (!clockFirst) setTimeout(() => { const i = $("#lock input"); if (i) i.focus(); }, 60);
  }
  // 5.1: you can type your password right away on the lock screen: what's typed before its box is there goes into it
  let early = null, go = false; // (go: Enter was pressed too, so a password typed very fast signs you in)
  function reveal(first) { const L = $("#lock"); if (L.className !== "locked") return; L.className = "signin"; early = first || ""; go = false; setTimeout(() => { const i = $("#lock input"); if (i) { i.focus(); if (early && i.type !== "checkbox") { i.value += early; i.dispatchEvent(new Event("input", { bubbles: true })); if (go && i.form && i.isConnected) i.form.requestSubmit(); } } early = null; }, 260); }
  let usePw = false; // "Sign in with your password instead"
  function signinDraw() {
    const users = NX.users(), box = $("#lk-panel"); if (chosen && mode !== "setup") NX.readAhead(chosen.id); // their things are read while they type
    if (mode === "setup") {
      box.innerHTML = `<div class="lk-av new">${NX.icon("logo", 120)}</div><h2>${users.length ? "Add an account" : "Welcome to Nebulux OS"}</h2><p class="lk-sub">${users.length ? "Make a new account on this PC." : (NX.native ? "Make your account to get started. It stays on this computer." : "Make your account to get started. It stays on this PC, in this browser.")}</p>
        <form class="lk-form" autocomplete="off"><input name="n" maxlength="24" placeholder="Your name" aria-label="Your name" autocomplete="username"><input name="p" type="password" maxlength="64" placeholder="Password" aria-label="Password" autocomplete="new-password"><input name="p2" type="password" maxlength="64" placeholder="Password again" aria-label="Password again" autocomplete="new-password"><button class="btn primary wide" type="submit">Make my account</button></form><p class="lk-err" role="alert"></p>
        ${users.length ? `<button class="lk-link" data-a="back">Back to sign in</button>` : ""}`;
      const f = $(".lk-form", box), er = $(".lk-err", box);
      f.onsubmit = async (e) => {
        e.preventDefault(); const n = f.n.value, p = f.p.value;
        if (p !== f.p2.value) { er.textContent = "The two passwords don't match."; return; }
        const btn = $("button", f); btn.disabled = true; er.textContent = "";
        try { const u = await NX.addUser(n, p); enter(u); } catch (err) { er.textContent = err.message; btn.disabled = false; }
      };
    } else {
      const u = chosen;
      if (!u.guest && NX.family && NX.family.gate(u, box, signinDraw)) { /* the family screen is showing: time's up, or not computer time */ }
      else if (u.guest) {
        box.innerHTML = `${NX.avatar(u, "lk-av", "div")}<h2>${NX.esc(u.name)}</h2><button class="btn primary wide lk-guest">Sign in</button>`;
        $(".lk-guest", box).onclick = async () => { if (NX.family && NX.family.kids().length && !(await NX.family.approve($("#lock"), { title: "Sign in as Guest?", text: "There are children's accounts on this computer, so a grown-up says yes to Guest.", ok: "Sign in" }))) return; enter(await NX.checkPassword(u.id, "")); };
        setTimeout(() => { const g = $(".lk-guest", box); if (g) g.focus(); }, 60);
      } else {
      const pin = NX.hasPin && NX.hasPin(u.id) && !usePw;
      box.innerHTML = `${NX.avatar(u, "lk-av", "div")}<h2>${NX.esc(u.name)}</h2>
        <form class="lk-form pw ${pin ? "pin" : ""}"><input name="p" type="password" maxlength="${pin ? 12 : 64}" placeholder="${pin ? "PIN" : "Password"}" aria-label="${pin ? "PIN" : "Password"}" ${pin ? 'inputmode="numeric" pattern="[0-9]*"' : ""} autocomplete="current-password"><button class="lk-go" type="submit" aria-label="Sign in">${NX.icon("arrow", 18)}</button></form><p class="lk-err" role="alert"></p>
        ${pin ? `<button class="lk-link" data-a="usepw">Sign in with your password instead</button>` : (NX.hasPin && NX.hasPin(u.id) ? `<button class="lk-link" data-a="usepin">Sign in with your PIN</button>` : `<button class="lk-link" data-a="forgot">I forgot my password</button>`)}`;
      }
      const f = $(".lk-form", box), er = $(".lk-err", box);
      if (f) f.onsubmit = async (e) => {
        const isPin = f.classList.contains("pin");
        e.preventDefault(); const p = f.p.value; if (!p) { er.textContent = isPin ? "Type your PIN." : "Type your password."; return; }
        const btn = $("button", f); btn.disabled = true; er.textContent = ""; box.classList.add("busy");
        try { const me = isPin ? await NX.checkPin(u.id, p) : await NX.checkPassword(u.id, p); usePw = false; enter(me); } catch (err) { er.textContent = err.message; f.p.value = ""; btn.disabled = false; box.classList.remove("busy"); f.p.focus(); box.classList.add("shake"); setTimeout(() => box.classList.remove("shake"), 400); }
      };
    }
    $("#lk-users").innerHTML = users.length ? users.map((x) => `<button class="lk-user ${chosen && x.id === chosen.id && mode !== "setup" ? "on" : ""}" data-u="${x.id}">${NX.avatar(x, "av")}<span>${NX.esc(x.name)}</span></button>`).join("") + (users.length < 8 ? `<button class="lk-user ${mode === "setup" ? "on" : ""}" data-a="add"><span class="av plus">+</span><span>Add account</span></button>` : "") : "";
    document.querySelectorAll("#lock [data-u]").forEach((b) => (b.onclick = () => { chosen = NX.users().find((x) => x.id === b.dataset.u); mode = "signin"; signinDraw(); reveal(); setTimeout(() => { const i = $("#lock input"); i && i.focus(); }, 30); }));
    document.querySelectorAll("#lock [data-a]").forEach((b) => (b.onclick = async () => {
      const a = b.dataset.a;
      if (a === "add" && NX.family && NX.family.kids().length && !(await NX.family.approve($("#lock"), { title: "Add an account?", text: "There are children's accounts on this computer, so a grown-up says yes to new accounts.", ok: "Go on" }))) return;
      if (a === "add") {
        if (NX.oobe) { const L = $("#lock"); L.hidden = true; clearInterval(lockT); NX.oobe((u) => { L.hidden = false; enter(u); }, { cancel: () => { L.hidden = false; lock(); } }); return; }
        mode = "setup"; signinDraw(); reveal(); setTimeout(() => { const i = $("#lock input"); i && i.focus(); }, 30);
      }
      if (a === "back") { mode = "signin"; chosen = chosen || NX.users()[0]; signinDraw(); }
      if (a === "usepw" || a === "usepin") { usePw = a === "usepw"; signinDraw(); setTimeout(() => { const i = $("#lock input"); i && i.focus(); }, 30); return; }
      if (a === "forgot") { $(".lk-err").textContent = "Passwords on Nebulux OS stay on this PC and can't be recovered. You can add a new account below."; }
    }));
  }
  function enter(u) {
    // 5.1: someone else signs in while your apps are open behind the lock screen: a copy of what isn't saved is kept for you
    if (lockedBy && lockedBy !== u.id && !enter.kept && NX.unsavedWork().length) { enter.kept = true; Promise.race([NX.rescueAll(lockedBy), new Promise((r) => setTimeout(r, 8000))]).catch(() => {}).then(() => { enter(u); enter.kept = false; }); return; }
    const back = lockedBy === u.id; if (lockedBy && !back) NX.closeAll(); lockedBy = null; // someone else signing in doesn't see your apps
    NX.me = u; NX.set("lastUser", u.id); clearInterval(lockT);
    const L = $("#lock"); L.className = "out"; setTimeout(() => { L.hidden = true; }, 350);
    $("#desktop").hidden = false; applyLook(); icons(); taskbar(); tray(); clock(); closeFlyouts();
    { const D = $("#desktop"); D.classList.remove("nx-arrive"); void D.offsetWidth; D.classList.add("nx-arrive"); setTimeout(() => D.classList.remove("nx-arrive"), 900); }
    document.dispatchEvent(new CustomEvent("nx:signin", { detail: { back } }));
    if (!back) NX.unread = 0; const bd = document.getElementById("tb-badge"); if (bd) { bd.textContent = NX.unread > 9 ? "9+" : NX.unread; bd.hidden = !NX.unread; } // (what came while it was locked is still new)
    if (!back) setTimeout(() => { const h = new Date().getHours(); const hol = NX.holidayGreeting ? NX.holidayGreeting() : ""; NX.toast((hol || (h < 5 ? "Welcome back" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening")) + ", " + u.name + "."); }, 500); // a greeting for the time of day
  }
  async function signOut() {
    if (signOut.on || !NX.me) return; signOut.on = true; closeFlyouts();
    try { if (NX.leaving && !(await NX.leaving("out"))) return; } finally { signOut.on = false; }
    lockedBy = null; NX.set("lk-next", null); closeFlyouts(); const kept = NX.flushAll(); NX.closeAll();
    setTimeout(async () => { await Promise.race([kept, new Promise((r) => setTimeout(r, 3000))]); await NX.jobsDone(15000); NX.saveNow(); lock(); }, 160);
  }
  // Lock: the lock screen comes up, and your apps stay open behind it
  let lockedBy = null;
  // after the computer sleeps, sign in again (Guest has no password, so it just carries on)
  // startup apps (Settings > Apps): opened once each time someone signs in (not when coming back from the lock screen)
  document.addEventListener("nx:signin", (e) => { if (e.detail && e.detail.back) return; const L = (NX.prefs().startup || []).filter((id) => NX.apps[id] && !NX.wins.has(id)); if (!L.length) return; setTimeout(() => L.forEach((id, i) => setTimeout(() => NX.me && NX.open(id), i * 250)), 1200); });
  // 5.0.2: Settings > Accounts > "Ask me to sign in again" can be Never, so waking up goes straight back to the desktop
  const wakeAsks = () => NX.prefs().wakeSignIn !== "never";
  const wakeLock = () => { if (NX.me && !NX.me.guest && $("#lock").hidden && wakeAsks()) lockKeep(); }; // (leave.js calls it before the computer sleeps)
  document.addEventListener("nx:resumed", wakeLock);
  function lockKeep() { if (!NX.me) return; NX.flushAll(); lockedBy = NX.me.id; if (NX.lockNextSave) NX.lockNextSave(); closeFlyouts(); lock(true); NX.saveNow(); }
  // 5.1: changes that can't be saved (a full drive, or one that can't be written to) are said once, and again when it works
  let noSave = "";
  document.addEventListener("nx:nosave", (e) => { const w = e.detail.why; if (noSave || !NX.me || (e.detail.tries < 3 && !/^(full|readonly|browser)$/.test(w))) return; noSave = w;
    NX.toast(w === "full" ? "Your storage is full, so your latest changes aren't being saved. Click here to free up space." : w === "readonly" ? "This drive can't be written to right now, so your latest changes aren't being saved. Copy anything important to another drive." : w === "browser" ? "This browser has no more room, so your longest documents aren't being saved. Save them as files to keep them." : "Your latest changes aren't being saved yet. Nebulux OS keeps trying.", w === "full" ? () => NX.open("settings", { page: "system", find: "Storage" }) : null); });
  document.addEventListener("nx:saved", () => { if (noSave && NX.me) NX.toast("Everything is saved again."); noSave = ""; });
  // a damaged file was noticed and the last good one is used (system/helper/state.js)
  document.addEventListener("nx:signin", (e) => { if (e.detail && e.detail.back) return; const n = NX.saveInfo().damaged; if (!n || n === lockKeep.said) return; lockKeep.said = n; const d = /^copy:(\d{4})(\d\d)(\d\d)/.exec(n), day = d ? new Date(+d[1], +d[2] - 1, +d[3]).toLocaleDateString([], { month: "long", day: "numeric" }) : "";
    setTimeout(() => NX.me && NX.toast(n === "lost" ? "Some of your settings and app data were damaged and couldn't be read. Your files are fine." : d ? `Some of your settings and app data were damaged, so Nebulux OS went back to the copy from ${day}. Your files are fine.` : "A file with your settings was damaged, so Nebulux OS used the one saved just before it. Your files are fine."), 2500); });
  // Sleep: the computer sleeps (on the real OS); press a key or click to wake it, then sign in again
  function sleep() {
    closeFlyouts(); if (wakeAsks() || (NX.me && NX.me.guest)) lockKeep();
    if (NX.native) { setTimeout(async () => { await NX.flushAll(); await NX.saveNow(3000); NX.api("POST", "/power", { kind: "sleep" }).catch((e) => NX.toast(e.message)); }, 400); return; }
    const o = $("#off"); o.hidden = false; o.innerHTML = ""; o.classList.add("sleeping");
    const wake = () => { o.hidden = true; o.classList.remove("sleeping"); removeEventListener("keydown", wake, true); o.removeEventListener("pointerdown", wake); };
    setTimeout(() => { addEventListener("keydown", wake, true); o.addEventListener("pointerdown", wake); }, 300);
  }
  async function power(kind, sure) {
    if (power.asks) return; let free = NX.frontHold ? NX.frontHold(() => { if (!power.asks) return; if (NX.stopLeaving) NX.stopLeaving(); NX.toast("The computer stays on."); }) : () => {}; // (in front of programs, until it's off)
    if (!sure) { // 5.1: work that isn't saved, things still running, and on a USB that doesn't save changes what would be gone: all said first
      power.asks = true; closeFlyouts(); let go = true;
      try { go = await NX.leaving(kind, lockedBy); if (go && NX.screenRec && NX.screenRec.on()) await NX.screenRec.stop(); if (go && NX.native && NX.persistent === false && !NX.savingMade && NX.loseAll) go = await NX.loseAll(kind).catch(() => true); } finally { power.asks = false; }
      if (!go) return free();
    }
    if (!NX.native) free();
    closeFlyouts(); const kept = NX.flushAll(); NX.closeAll(); document.body.classList.add("nx-going"); setTimeout(() => { NX.me = null; }, 700); // (an app that finishes saving a moment later still can)
    const o = $("#off"); o.hidden = false; o.innerHTML = `<div class="off-msg">${NX.icon("logo", 56)}<span class="spin"></span><b>${kind === "restart" ? "Restarting" : "Shutting down"}</b>${NX.savingMade ? "<small>Saving your things to the USB. Keep it plugged in.</small>" : ""}</div>`;
    $("#desktop").hidden = true; $("#lock").hidden = true;
    if (NX.native) { // the real computer restarts or turns off
      setTimeout(async () => { await Promise.race([kept, new Promise((r) => setTimeout(r, 6000))]); await NX.jobsDone(20000); await NX.saveNow(6000); NX.api("POST", "/power", { kind }).catch((e) => { // (everything is on the drive first)
        o.innerHTML = `<div class="off-msg">${NX.icon("logo", 56)}<b>Couldn't ${kind === "restart" ? "restart" : "shut down"}: ${NX.esc(e.message)}</b></div>`; setTimeout(() => { o.hidden = true; document.body.classList.remove("nx-going"); free(); boot(); }, 2500); }); }, 900);
      return;
    }
    setTimeout(() => {
      document.body.classList.remove("nx-going"); if (kind === "restart") { o.hidden = true; boot(); return; }
      o.innerHTML = `<button class="off-on" aria-label="Turn on">${NX.icon("power", 34)}<span>Turn on</span></button>`; $(".off-on", o).onclick = () => { o.hidden = true; boot(); };
    }, 1400);
  }

  // ---------- desktop icons ----------
  let sel = null;
  function icons() {
    if (!NX.me) return; const box = $("#icons"), p = NX.prefs(), list = p.desktop.filter((id) => NX.apps[id] && (NX.apps[id].builtIn || p.installed.includes(id)));
    const isz = ["small", "large"].includes(p.iconSize) ? p.iconSize : "medium"; box.dataset.size = isz;
    box.style.visibility = p.deskIcons === false ? "hidden" : ""; // 4.8.7: View > Show desktop icons can hide them all (they keep their places)
    const rows = Math.max(1, Math.floor((box.clientHeight || innerHeight - 60) / ({ small: 80, medium: 96, large: 124 }[isz])));
    const bin = p.deskBin !== false, nb = list.length;
    box.dataset.apps = nb + (bin ? 1 : 0); box.dataset.rows = rows; if (NX.deskKeep) NX.deskKeep(); const files = box.dataset.who === NX.me.id ? [...box.querySelectorAll(".dfile")] : []; box.dataset.who = NX.me.id; // (the files stay while the apps are drawn again, so they don't blink; never someone else's)
    box.innerHTML = list.map((id, i) => `<button class="dicon" data-app="${id}" style="grid-row:${(i % rows) + 1};grid-column:${Math.floor(i / rows) + 1}">${NX.icon(NX.apps[id].icon || id, 40)}<span>${NX.esc(NX.apps[id].name)}</span></button>`).join("")
      + (bin ? `<button class="dicon dbin" style="grid-row:${(nb % rows) + 1};grid-column:${Math.floor(nb / rows) + 1}">${NX.icon(NX.binFull ? "binfull" : "binempty", 40)}<span>Recycle Bin</span></button>` : "");
    const db = box.querySelector(".dbin"); if (db) { db.onclick = (e) => { e.stopPropagation(); NX.open("files", { path: "::trash" }); }; db.onkeydown = (e) => { if (e.key === "Enter") NX.open("files", { path: "::trash" }); }; db.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); menu(e.clientX, e.clientY, [["Open", () => NX.open("files", { path: "::trash" })], ["Empty Recycle Bin", async () => { if (!(await NX.ask(document.getElementById("desktop"), { title: "Empty the Recycle Bin?", text: "Everything in it will be deleted for good.", ok: "Empty it", danger: true }))) return; await NX.fs.emptyTrash(); NX.binCheck && NX.binCheck(); }]]); }; }
    files.forEach((f) => box.appendChild(f)); box.querySelectorAll(".dicon").forEach((b) => (b.draggable = true)); setTimeout(iconsDone, 0);
    box.querySelectorAll(".dicon:not(.dbin):not(.dfile)").forEach((b) => {
      // one click opens it (a slow double-click on a slow computer used to do nothing)
      b.onclick = (e) => { e.stopPropagation(); box.querySelectorAll(".dicon").forEach((x) => x.classList.toggle("sel", x === b)); sel = b.dataset.app; NX.open(b.dataset.app); };
      b.onkeydown = (e) => { if (e.key === "Enter") NX.open(b.dataset.app); };
      b.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); const id = b.dataset.app, a = NX.apps[id]; menu(e.clientX, e.clientY, [["Open", () => NX.open(id)], [NX.prefs().pinned.includes(id) ? "Unpin from taskbar" : "Pin to taskbar", () => pin(id)], ["Hide from desktop", () => NX.setPref("desktop", NX.prefs().desktop.filter((x) => x !== id))], ...(NX.canRemove(id) ? [["Uninstall", () => { NX.removeApp(id); }]] : [])]); };
    });
  }
  const iconsDone = () => document.dispatchEvent(new CustomEvent("nx:icons"));
  const pin = (id) => { const p = NX.prefs(); NX.setPref("pinned", p.pinned.includes(id) ? p.pinned.filter((x) => x !== id) : [...p.pinned, id]); };

  // (the Desktop folder's files are added by win11.js when the icons are drawn)
  // ---------- context menu ----------
  // 4.0: every menu item gets a small icon that matches what it does
  const MICON = [[/zip file|^extract/i, "fzip"], [/^send to/i, "fusb"], [/copy as path/i, "copy"], [/^new document/i, "write"], [/^new spreadsheet/i, "sheets"], [/^new presentation/i, "slides"], [/in terminal/i, "terminal"], [/^select all/i, "check"], [/^sort by/i, "listv"], [/^view$|^icons$/i, "grid"], [/^details$/i, "listv"], [/^new folder/i, "folder"], [/stacks/i, "copy"], [/^new text|^new note|sticky/i, "ftext"], [/^refresh/i, "reload"], [/widgets/i, "apps"], [/background/i, "brush"], [/display/i, "display"], [/personaliz/i, "brush"], [/file explorer/i, "folder"],
    [/^open in new tab/i, "plus"], [/^open/i, "fwd"], [/^cut$/i, "cut"], [/^copy$/i, "copy"], [/^paste$/i, "paste"], [/^rename/i, "rename"], [/^delete|for good|^empty/i, "trash"], [/^restore$/i, "restart"], [/properties/i, "info"], [/tag/i, "tag"],
    [/unpin|pin to|quick access|taskbar/i, "pin"], [/^close/i, "close"], [/^minimize/i, "min"], [/^maximize|^restore/i, "max"], [/on top/i, "up"], [/uninstall/i, "trash"], [/settings/i, "settings"], [/desktop/i, "display"]];
  const micon = (t) => { const m = MICON.find(([re]) => re.test(t)); return m ? NX.icon(m[1], 15) : `<span class="ctx-sp"></span>`; };
  // 4.8.6: an item can open a submenu, like Windows (View, Sort by, New): [label, [items], icon]
  const menuOne = ([t, fn, ic], i, pre) => fn === null ? (t ? `<div class="ctx-h">${NX.esc(t)}</div>` : `<i class="ctx-sep"></i>`)
    : Array.isArray(fn) ? `<div class="ctx-subw"><button data-sub="${pre}${i}" aria-haspopup="menu" aria-expanded="false">${ic ? NX.icon(ic, 16) : micon(t)}<span>${NX.esc(t)}</span><i class="ctx-more">${NX.icon("chevron", 12)}</i></button><div class="ctx ctx-sub" role="menu" hidden>${menuItems(fn, pre + i + ".")}</div></div>`
    : `<button data-i="${pre}${i}">${ic ? NX.icon(ic, 16) : micon(t)}<span>${NX.esc(t)}</span></button>`;
  // 4.8.7: items marked "row" (Cut, Copy, Rename, Delete) sit together as a row of icons at the top; their names show on hover
  const menuItems = (items, pre) => { let h = "", row = ""; const flush = () => { if (row) { h += `<div class="ctx-row" role="group">${row}</div><i class="ctx-sep"></i>`; row = ""; } };
    items.forEach((it, i) => { if (it[3] === "row" && typeof it[1] === "function") { row += `<button data-i="${pre}${i}" title="${NX.esc(it[0])}" aria-label="${NX.esc(it[0])}">${NX.icon(it[2] || "blank", 17)}<span class="ctx-vh">${NX.esc(it[0])}</span></button>`; return; } flush(); h += menuOne(it, i, pre); });
    flush(); return h; };
  // the room above the taskbar
  const menuFloor = () => { const tb = document.getElementById("taskbar"); const r = tb && !tb.hidden ? tb.getBoundingClientRect() : null; return r && r.height && r.top > innerHeight / 2 ? r.top : innerHeight; };
  function subOpen(b, focus) {
    const m = $("#ctx"), w = b.parentElement, sub = w.querySelector(":scope > .ctx-sub");
    w.parentElement.querySelectorAll(":scope > .ctx-subw > .ctx-sub").forEach((o) => { if (o !== sub && !o.hidden) { o.hidden = true; o.previousElementSibling.setAttribute("aria-expanded", "false"); o.previousElementSibling.classList.remove("open"); } });
    sub.hidden = false; b.setAttribute("aria-expanded", "true"); b.classList.add("open");
    sub.style.left = ""; sub.style.right = ""; sub.style.top = "";
    const br = b.getBoundingClientRect(), sr = sub.getBoundingClientRect(), floor = menuFloor();
    // to the right of the item, or to the left when there's no room
    if (br.right + sr.width - 4 > innerWidth - 4) sub.style.left = (br.left - w.getBoundingClientRect().left - sr.width + 4) + "px"; else sub.style.left = (br.width - 4) + "px";
    let top = -6; if (br.top + top + sr.height > floor - 6) top = Math.max(6 - br.top, floor - 6 - br.top - sr.height); sub.style.top = top + "px";
    if (focus) { const f = sub.querySelector(":scope > button, :scope > .ctx-subw > button"); if (f) f.focus({ preventScroll: true }); }
  }
  const subClose = (sub) => { if (!sub || sub.hidden) return; sub.hidden = true; sub.querySelectorAll(".ctx-sub").forEach((x) => (x.hidden = true)); const b = sub.previousElementSibling; b.setAttribute("aria-expanded", "false"); b.classList.remove("open"); };
  function menu(x, y, items, over) { // over: "start" keeps Start open under its own menu, like Windows
    closeFlyouts(over); const m = $("#ctx"); m.innerHTML = menuItems(items, ""); m.style.maxHeight = ""; m.hidden = false;
    // below the pointer when it fits, otherwise above it (never under the taskbar); a very long menu scrolls
    const floor = menuFloor(), r = m.getBoundingClientRect(); if (r.height > floor - 12) m.style.maxHeight = (floor - 12) + "px";
    const h = m.getBoundingClientRect().height; m.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + "px"; m.style.top = Math.max(6, y + h <= floor - 6 ? y : y - h >= 6 ? y - h : floor - 6 - h) + "px";
    const pick = (path) => path.split(".").reduce((L, k, i, a) => (i === a.length - 1 ? L[+k] : L[+k][1]), items);
    m.querySelectorAll("button[data-i]").forEach((b) => (b.onclick = () => { m.hidden = true; menuBack(); pick(b.dataset.i)[1](); }));
    m.querySelectorAll("button[data-sub]").forEach((b) => { let t = 0;
      b.onclick = (e) => { e.stopPropagation(); const sub = b.nextElementSibling; clearTimeout(t); if (sub.hidden || e.pointerType === "mouse") subOpen(b, e.detail === 0); else subClose(sub); }; // (pointing at it may have opened it already: a click with the mouse never closes it again)
      b.parentElement.onpointerenter = () => { clearTimeout(t); t = setTimeout(() => subOpen(b, false), 180); };
      b.parentElement.onpointerleave = () => { clearTimeout(t); t = setTimeout(() => subClose(b.nextElementSibling), 300); }; });
    // pointing at a plain item closes the other submenus at its level
    m.querySelectorAll("button[data-i]").forEach((b) => b.addEventListener("pointerenter", () => b.parentElement.querySelectorAll(":scope > .ctx-subw > .ctx-sub").forEach(subClose)));
    // the keyboard (4.4): the first item is ready, Up and Down (and Home, End) move, Enter picks, Esc closes and goes back
    m.setAttribute("role", "menu"); m.querySelectorAll("button").forEach((b) => b.setAttribute("role", "menuitem"));
    menuFrom = document.activeElement && document.activeElement !== document.body && !m.contains(document.activeElement) ? document.activeElement : menuFrom;
    const first = m.querySelector("button"); if (first) first.focus({ preventScroll: true });
  }
  let menuFrom = null; const menuBack = () => { const f = menuFrom; menuFrom = null; if (f && f.isConnected) try { f.focus({ preventScroll: true }); } catch (e) { /* gone */ } };
  addEventListener("keydown", (e) => {
    const m = document.getElementById("ctx"); if (!m || m.hidden) return;
    const lvl = document.activeElement && m.contains(document.activeElement) ? document.activeElement.closest(".ctx") : m;
    const L = [...lvl.querySelectorAll(":scope > button, :scope > .ctx-subw > button, :scope > .ctx-row > button")], i = L.indexOf(document.activeElement);
    if (e.key === "ArrowRight" && document.activeElement && document.activeElement.dataset.sub) { e.preventDefault(); e.stopPropagation(); subOpen(document.activeElement, true); return; }
    if ((e.key === "ArrowLeft" || e.key === "Escape") && lvl !== m) { e.preventDefault(); e.stopPropagation(); const b = lvl.previousElementSibling; subClose(lvl); b.focus(); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); const n = L.length; if (n) L[((i < 0 ? (e.key === "ArrowDown" ? -1 : 0) : i) + (e.key === "ArrowDown" ? 1 : -1) + n) % n].focus(); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); e.stopPropagation(); (e.key === "Home" ? L[0] : L[L.length - 1]).focus(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); m.hidden = true; menuBack(); }
    else if (e.key === "Tab") { e.preventDefault(); }
  }, true);

  // ---------- taskbar ----------
  // 5.0.3, like Windows: an app doing something long (File Explorer copying) shows a green bar under its taskbar icon.
  // NX.tbProgress(id, percent) shows or moves it; NX.tbProgress(id, null) takes it away.
  const tbProg = new Map();
  NX.tbProgress = (id, pc) => {
    if (pc == null) tbProg.delete(id); else tbProg.set(id, Math.max(2, Math.min(100, Math.round(pc))));
    const b = document.querySelector(`#tb-apps .tb-app[data-app="${id}"]`); if (!b) return; let s = b.querySelector(".tb-prog");
    if (pc == null) { if (s) s.remove(); return; } if (!s) { s = document.createElement("s"); s.className = "tb-prog"; b.appendChild(s); } s.style.setProperty("--p", tbProg.get(id) + "%");
  };
  function taskbar() {
    if (!NX.me) return; const p = NX.prefs(), running = [...NX.wins.values()].filter(((w) => !w.desk || !NX.desks || NX.prefs().deskTaskbarAll || w.desk === NX.desks.current())).map((w) => w.base).filter((x, i, L) => L.indexOf(x) === i), ids = [...p.pinned.filter((id) => NX.apps[id] && (NX.apps[id].builtIn || p.installed.includes(id))), ...running.filter((id) => !p.pinned.includes(id)), ...[...(NX.nativeRunning || [])].filter((id) => NX.apps[id] && !p.pinned.includes(id) && !running.includes(id))];
    // 5.1: the icons stay, and only change. All of them were made again each time before: a click got lost when that happened
    // while the button was down, the keyboard lost its place on the taskbar, and the line under an icon never moved.
    const box = $("#tb-apps"), top = topOwn(), old = new Map([...box.querySelectorAll(":scope > .tb-app")].map((b) => [b.dataset.app, b])), after = (e) => { do e = e && e.nextElementSibling; while (e && !e.classList.contains("tb-app")); return e; };
    let next = box.querySelector(":scope > .tb-app");
    for (const id of new Set(ids)) { const ic = String(NX.apps[id].icon || id); let b = old.get(id); if (b && b.dataset.ic !== ic) { if (b === next) next = after(next); b.remove(); b = null; } old.delete(id);
      if (!b) { b = document.createElement("button"); b.className = "tb-app"; b.dataset.app = id; b.dataset.ic = ic; b.innerHTML = NX.icon(ic, 26) + '<span class="tb-lbl"></span><i></i>'; tbWire(b); }
      if (b === next) next = after(next); else box.insertBefore(b, next); tbLook(b, id, top); }
    for (const b of old.values()) b.remove();
  }
  // the other program in front (while a menu is open over it, it still counts), and the window of Nebulux OS with the keyboard
  // (none after a click on the desktop, and none while another program is in front)
  const progFront = () => NX.xfront || (NX.overApp ? NX.overApp() : 0), topOwn = () => { const w = progFront() ? null : NX.topWin(); return w && w.el.classList.contains("active") ? w : null; };
  const caller = (id, but) => (NX.prefs().tbWants !== false && (NX.xwins || []).find((v) => v.app === id && v.wants && v.id !== but)) || null; // (the window that wants to be looked at)
  function tbLook(b, id, top) {
    const a = NX.apps[id], W = hereOf(id), w = W[0] || (id === "google" && NX.browserRunning ? { browser: true } : null) || (NX.nativeRunning && NX.nativeRunning.has(id) ? { nat: true } : null), pf = progFront(), x = pf && (NX.xwins || []).find((v) => v.id === pf);
    const put = (n, v) => { if (b.getAttribute(n) !== v) b.setAttribute(n, v); }, part = (sel, html) => { const o = b.querySelector(sel); if (!html) { if (o) o.remove(); } else if (!o) b.insertAdjacentHTML("beforeend", html); else if (o.outerHTML !== html) o.outerHTML = html; };
    b.classList.toggle("run", !!w); b.classList.toggle("many", W.length > 1); b.classList.toggle("act", !!w && (w.el ? top === w : x ? x.app === id : !top && !!(w.browser ? NX.browserShown : NX.nativeActive.has(id)))); // (only the one in front)
    // 5.1: a program that wants to be looked at (a message came, something is done) lights up until you open it
    const want = !!caller(id, pf); b.classList.toggle("wants", want);
    put("title", a.name + (want ? " wants your attention" : "")); put("aria-label", a.name + (W.length > 1 ? ", " + W.length + " windows" : "") + (want ? ", wants your attention" : "")); const l = b.querySelector(".tb-lbl"), s = (w && w.el && w.el.querySelector(".wt-name") ? w.el.querySelector(".wt-name").textContent : a.name).replace(/ - [^-]+$/, ""); if (l.textContent !== s) l.textContent = s;
    const n = NX.appBadge && NX.appBadge(id); part(".tb-cnt", n ? `<b class="tb-cnt">${n}</b>` : ""); if (tbProg.has(id)) NX.tbProgress(id, tbProg.get(id)); else part(".tb-prog", "");
  }
  let press = null; // (what was in front when the button went down: the click itself takes the front from another program)
  function tbWire(b) {
      b.addEventListener("pointerdown", () => { press = { b, top: topOwn() }; }, true);
      b.onmousedown = (e) => { if (e.button === 1) e.preventDefault(); }; b.onauxclick = (e) => { if (e.button !== 1) return; e.preventDefault(); peekHide(); closeFlyouts(); NX.openNew(b.dataset.app); }; // 5.1: the middle button, or Shift + click, opens another window
      b.onclick = (e) => { const id = b.dataset.app, W = hereOf(id), w = W[0], front = e.detail && press && press.b === b ? press.top : topOwn(); press = null; closeFlyouts(); if (e.shiftKey && NX.multi(id)) { peekHide(); NX.openNew(id); return; } const c = b.classList.contains("wants") && caller(id, 0); if (c) { peekHide(); NX.realFocus(c.id); return; }
        if (W.length > 1) { if (NX.browserHide) NX.browserHide(); if (!e.detail) return NX.focus(W[W.length - 1].id); /* (Nebulux + its number: one after another) */ clearTimeout(peekOut); clearTimeout(peekT); const P = $("#tb-peek"); if (P && !P.hidden && P.dataset.by === "click" && P.dataset.of === id) peekHide(); else { peek(b); $("#tb-peek").dataset.by = "click"; } return; } peekHide(); /* (no preview over the window you just picked) */ if (id === "google" && NX.browserOK && NX.browserRunning) { NX.browserToggle(); return; }
        if (NX.nativeRunning && NX.nativeRunning.has(id)) { NX.nativeToggle(id); return; } if (NX.browserHide) NX.browserHide(); if (!w) NX.open(id); else if (!w.min && w === front) NX.minimize(w.id); else NX.focus(w.id); };
      b.onpointerenter = (e) => { if (e.pointerType === "mouse") peekSoon(b); };
      b.onpointerleave = () => peekLeave();
      b.oncontextmenu = (e) => { e.preventDefault(); peekHide(); const id = b.dataset.app, W = hereOf(id), w = W[0]; const JK = { notepad: ["text"], photos: ["image"], media: ["video", "audio"], files: null }, FIC = { image: "fimage", video: "fvideo", audio: "faudio", text: "ftext", pdf: "fpdf" };
      const EXT = { write: /\.(docx?|docm|dotx|html?)$/i, sheets: /\.(xlsx|xlsm|csv|tsv)$/i, slides: /\.(pptx|ppsx|potx|slides)$/i }; // the office apps list their own recent files
      const jl = (id in JK || id in EXT) && NX.prefs().showrecent !== false ? NX.data("recent-files", []).filter((f) => (EXT[id] ? EXT[id].test(f.name || "") : !JK[id] || JK[id].includes(f.kind))).slice(0, 5) : [];
      menu(e.clientX, e.clientY - 10, [...(jl.length ? [["Recent", null], ...jl.map((f) => [f.name, () => NX.openFile(f), FIC[f.kind] || "file"]), ["", null]] : []), [NX.apps[id].name, () => NX.open(id)], ...(NX.multi(id) && w ? [["New window", () => NX.openNew(id), "plus"]] : []), ...(NX.apps[id].transient ? [] : [[NX.prefs().pinned.includes(id) ? "Unpin from taskbar" : "Pin to taskbar", () => pin(id)]]), ...(w ? [[W.length > 1 ? "Close all windows" : "Close window", () => W.forEach((x) => NX.close(x.id))], ["End task", () => { W.forEach((x) => NX.close(x.id)); NX.toast((NX.apps[id] && NX.apps[id].name || id) + " was closed."); }, "taskmgr"]] : NX.nativeRunning && NX.nativeRunning.has(id) && NX.nativeClose ? [...(NX.webOpened && NX.webOpened.has(id) && NX.webAppReload ? [["Reload", () => NX.webAppReload(id), "reload"], ...(id !== "google" && (NX.apps[id].url || NX.apps[id].browser) ? [["Open in Google", () => NX.open("google", { url: NX.apps[id].url || NX.apps[id].browser })]] : [])] : []), ["Close window", () => NX.nativeClose(id)], ...(NX.nativeEnd ? [["End task", () => NX.nativeEnd(id), "taskmgr"]] : [])] : [])]); };
      // drag a pinned app sideways to put it somewhere else on the taskbar
      b.onpointerdown = (e) => {
        if (e.button !== 0 || !NX.prefs().pinned.includes(b.dataset.app)) return;
        const x0 = e.clientX; let moved = false;
        const move = (ev) => { const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 8) return; if (!moved) { moved = true; peekHide(); b.classList.add("tb-drag"); try { b.setPointerCapture(ev.pointerId); } catch (er) { /* fine */ } } b.style.transform = `translateX(${dx}px)`; };
        const up = (ev) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); if (!moved) return;
          b.classList.remove("tb-drag"); b.style.transform = ""; const swallow = (ce) => { ce.stopPropagation(); ce.preventDefault(); }; b.addEventListener("click", swallow, { capture: true, once: true }); setTimeout(() => b.removeEventListener("click", swallow, true), 50);
          const pins = NX.prefs().pinned.filter((id) => NX.apps[id] && (NX.apps[id].builtIn || NX.prefs().installed.includes(id))), others = [...$("#tb-apps").querySelectorAll(".tb-app")].filter((x) => x !== b && pins.includes(x.dataset.app));
          let at = others.findIndex((x) => { const r = x.getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; }); if (at < 0) at = others.length;
          const order = others.map((x) => x.dataset.app); order.splice(at, 0, b.dataset.app);
          const rest = NX.prefs().pinned.filter((id) => !order.includes(id)); NX.setPref("pinned", [...order, ...rest]); taskbar(); };
        addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
      };
  }
  // the windows of an app on this desktop, the front one first
  function hereOf(id) { return NX.winsOf(id).filter((w) => !w.desk || !NX.desks || NX.prefs().deskTaskbarAll || w.desk === NX.desks.current()); }
  // taskbar previews: hovering an open app shows a small picture of its window, its title and a close button
  let peekT = 0, peekOut = 0;
  document.addEventListener("pointerdown", (e) => { const P = $("#tb-peek"); if (P && !P.hidden && !(e.target.closest && e.target.closest("#tb-peek, .tb-app"))) peekHide(); }, true);
  function peekSoon(b) { clearTimeout(peekOut); clearTimeout(peekT); peekT = setTimeout(() => peek(b), $("#tb-peek") && !$("#tb-peek").hidden ? 0 : 450); }
  function peekLeave() { clearTimeout(peekT); clearTimeout(peekOut); peekOut = setTimeout(peekHide, 250); }
  function peekHide() { clearTimeout(peekT); const P = $("#tb-peek"); if (P) { P.hidden = true; P.innerHTML = ""; } }
  function peekPic(w, shot, W, r, k) {
    if (w.el.querySelector("iframe") || w.min || !r.width) shot.innerHTML = `<div class="pk-ico">${NX.icon(w.app.icon || w.base, 44)}</div>`;
    else { const c = NX.winClone(w.el); c.classList.add("pk-clone"); c.classList.remove("opening", "closing", "minimized", "offdesk"); Object.assign(c.style, { position: "absolute", left: "0", top: "0", width: r.width + "px", height: r.height + "px", transform: "translateX(" + Math.round((W - r.width * k) / 2) + "px) scale(" + k + ")", transformOrigin: "0 0", pointerEvents: "none", zIndex: 0, margin: 0 }); c.setAttribute("aria-hidden", "true"); c.inert = true; shot.appendChild(c); }
  }
  // 5.1: an app with several windows: each with its picture, always in the same order
  function peekMany(b, id, all, P) {
    const num = (w) => +((/-(\d+)$/.exec(w.id) || [0, 1])[1]), L = [...all].sort((x, y) => num(x) - num(y)), top = NX.topWin();
    P.innerHTML = `<div class="pk-many own">${L.map((w) => { const t = NX.esc(w.el.querySelector(".wt-name").textContent); return `<div class="pk-one ${w === top && w.el.classList.contains("active") ? "on" : ""}" data-w="${w.id}"><div class="pk-top">${NX.icon(w.app.icon || id, 16)}<span>${t}</span><button class="pk-x" aria-label="Close ${t}">${NX.icon("close", 12)}</button></div><div class="pk-shot"></div></div>`; }).join("")}</div>`; P.hidden = false;
    for (const w of L) { const r = w.el.getBoundingClientRect(); const o = P.querySelector(`[data-w="${w.id}"] .pk-shot`), pw = o.clientWidth || 220; peekPic(w, o, pw, r, Math.min(pw / Math.max(1, r.width), (o.clientHeight || 136) / Math.max(1, r.height))); }
    const place = () => { const br = b.getBoundingClientRect(); P.hidden = false; const pw = P.offsetWidth; P.style.left = Math.round(Math.max(8, Math.min(innerWidth - pw - 8, br.left + br.width / 2 - pw / 2))) + "px"; P.style.bottom = Math.round(innerHeight - br.top + 8) + "px"; };
    P.onclick = (e) => { const o = e.target.closest(".pk-one"); if (!o) return; if (e.target.closest(".pk-x")) { e.stopPropagation(); NX.close(o.dataset.w); if (!NX.wins.has(o.dataset.w)) o.remove(); if (!P.querySelector(".pk-one")) return peekHide(); b = document.querySelector(`#tb-apps .tb-app[data-app="${id}"]`) || b; place(); return; } peekHide(); if (NX.browserHide) NX.browserHide(); NX.focus(o.dataset.w); };
    place();
  }
  function peek(b) {
    const id = b.dataset.app, all = hereOf(id), w = all[0]; if ((!w && !(NX.native && NX.xwins.length)) || !document.body.contains(b)) { peekHide(); return; }
    let P = $("#tb-peek"); if (!P) { P = document.createElement("div"); P.id = "tb-peek"; P.hidden = true; document.body.appendChild(P); } if (!P.onpointerenter) { P.onpointerenter = () => clearTimeout(peekOut); P.onpointerleave = peekLeave; }
    P.dataset.of = id; P.dataset.by = ""; if (!w) return peekReal(b, id, P); if (all.length > 1) return peekMany(b, id, all, P); const id2 = w.id;
    const title = w.el.querySelector(".wt-name").textContent, W = 220, r = w.el.getBoundingClientRect(), k = Math.min(W / Math.max(1, r.width), 140 / Math.max(1, r.height)), H = Math.round(Math.max(60, Math.min(140, r.height * k)));
    P.innerHTML = `<div class="pk-top">${NX.icon(w.app.icon || id, 16)}<span>${NX.esc(title)}</span><button class="pk-x" aria-label="Close ${NX.esc(w.app.name)}">${NX.icon("close", 12)}</button></div><div class="pk-shot" style="height:${H}px"></div>`;
    // a still picture of the window (a copy, so nothing in it runs); web pages show the app's icon instead
    peekPic(w, P.querySelector(".pk-shot"), W, r, k);
    const grp = NX.snapGroupOf && NX.snapGroupOf(id2);
    if (grp) { const names = grp.ids.map((i) => NX.wins.get(i)).filter(Boolean); P.insertAdjacentHTML("beforeend", `<button class="pk-grp" aria-label="Bring back the snap group: ${NX.esc(names.map((x) => x.app.name).join(", "))}"><span class="pk-gi">${names.map((x) => NX.icon(x.app.icon || x.id, 16)).join("")}</span><span>Snap group</span></button>`);
      P.querySelector(".pk-grp").onclick = (e) => { e.stopPropagation(); peekHide(); if (NX.browserHide) NX.browserHide(); NX.restoreGroup(id2); }; }
    P.querySelector(".pk-x").onclick = (e) => { e.stopPropagation(); peekHide(); NX.close(id2); };
    P.onclick = () => { peekHide(); if (NX.browserHide) NX.browserHide(); NX.focus(id2); };
    const br = b.getBoundingClientRect(); P.hidden = false; const pw = P.offsetWidth;
    P.style.left = Math.round(Math.max(8, Math.min(innerWidth - pw - 8, br.left + br.width / 2 - pw / 2))) + "px"; P.style.bottom = Math.round(innerHeight - br.top + 8) + "px";
  }
  // a real app: every window it has, side by side, each with its last picture
  async function peekReal(b, id, P) {
    if (NX.realRefresh) await NX.realRefresh(); const L = NX.xwins.filter((x) => x.app === id).slice(0, Math.max(1, Math.floor((innerWidth - 20) / 236))); if (!L.length || !b.isConnected || !b.matches(":hover")) return peekHide(); const a = NX.apps[id] || {};
    P.innerHTML = `<div class="pk-many">${L.map((x) => `<div class="pk-one" data-x="${x.id}"><div class="pk-top">${NX.icon(a.icon || id, 16)}<span>${NX.esc(x.title || a.name || "Window")}</span><button class="pk-x" aria-label="Close ${NX.esc(x.title || a.name || "this window")}">${NX.icon("close", 12)}</button></div><div class="pk-shot" style="height:136px"><div class="pk-ico">${NX.icon(a.icon || id, 44)}</div></div></div>`).join("")}</div>`;
    P.onclick = (e) => { const o = e.target.closest(".pk-one"); if (!o) return; const x = +o.dataset.x; if (e.target.closest(".pk-x")) { e.stopPropagation(); NX.realClose(x); NX.xwins = NX.xwins.filter((w) => w.id !== x); o.remove(); if (!P.querySelector(".pk-one")) peekHide(); return; } peekHide(); NX.realFocus(x); };
    const br = b.getBoundingClientRect(); P.hidden = false; const pw = P.offsetWidth; P.style.left = Math.round(Math.max(8, Math.min(innerWidth - pw - 8, br.left + br.width / 2 - pw / 2))) + "px"; P.style.bottom = Math.round(innerHeight - br.top + 8) + "px";
    NX.realShots(L.map((x) => x.id), (x) => P.querySelector(`.pk-one[data-x="${x}"] .pk-shot`));
  }
  NX.peek = { show: peek, hide: peekHide };
  function tray() {
    if (!NX.me) return; const p = NX.prefs();
    $("#tb-qs").title = [p.airplane ? "Airplane mode is on" : NX.netOK() ? "Connected to the internet" : "Not connected", "Volume: " + (p.volume || 0) + "%", ...(batt() ? [battText()] : [])].join("\n");
    $("#tb-tray").innerHTML = `${NX.icon(p.airplane ? "plane" : NX.netOK() ? "wifi" : "wifioff", 16)}${NX.icon("volume", 16)}${batt() ? `<span class="tb-batt" title="${battText()}">${NX.battIcon(20)}${p.battPct ? `<small class="tb-bpct">${batt().percent}%</small>` : ""}</span>` : ""}`;
  }
  // the battery: this computer's own, on the real OS and in a browser tab (none on a desktop PC). The bar inside the
  // icon goes down with it and changes color: green while charging, orange at 20% or less, red at 10% or less, and
  // yellow while Battery saver is on.
  const batt = () => NX.battery ? (NX.battery.present ? NX.battery : null) : NX.native ? null : { percent: 100, charging: false };
  NX.batt = batt;
  // 5.0.9: the level Battery saver turns itself on at (Settings, System, Power & battery): 10% to 50%, or Always on battery
  NX.saverAt = () => { const v = +NX.prefs().saverAt; return [10, 20, 30, 40, 50, 100].includes(v) ? v : 20; };
  NX.saverOn = () => { const b = batt(), p = NX.prefs(); return !!b && !b.charging && (!!p.saver || (p.saverAuto !== false && b.percent <= NX.saverAt())); };
  NX.battIcon = (size) => {
    const b = batt(); if (!b) return "";
    const pc = Math.max(0, Math.min(100, b.percent)), w = Math.max(pc > 0 ? 1.5 : 0, 22 * pc / 100);
    const c = NX.saverOn() ? "saver" : b.charging ? "charging" : pc <= 10 ? "critical" : pc <= 20 ? "low" : "ok";
    return `<svg class="nx-batt b-${c}" width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true"><rect x="5" y="15" width="34" height="18" rx="4" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="40" y="20.5" width="3.5" height="7" rx="1.2" fill="currentColor"/><rect class="nx-bfill" x="9" y="19" width="${w.toFixed(1)}" height="10" rx="1.6"/>${b.charging ? `<path d="M23.5 16.5l-5 8.5h4.5l-2 6.5 6-9h-4.6z" fill="#fff" stroke="#0006" stroke-width=".8"/>` : ""}</svg>`;
  };
  // "About 3 h 20 min left" or "1 h 5 min until full", when the battery says
  NX.battLeft = () => { const b = batt(); if (!b || !b.minutes || (b.charging && b.percent >= 100)) return ""; const h = Math.floor(b.minutes / 60), m = b.minutes % 60, t = (h ? h + " h " : "") + (h && !m ? "" : m + " min"); return b.charging ? t.trim() + " until full" : "About " + t.trim() + " left"; };
  const battText = () => { const b = batt(); return b ? "Battery " + b.percent + "%" + (b.charging ? ", charging" : NX.saverOn() ? ", Battery saver on" : "") + (NX.battLeft() ? ". " + NX.battLeft() : "") : ""; };
  // low battery: a warning at 20% and 10% (once each time it gets there)
  let lowTold = 101;
  document.addEventListener("nx:prefs", (e) => {
    if (e.detail === "saver" && NX.me && NX.prefs().saver === false && NX.saverOn()) NX.setPref("saverAuto", false); // turned off by hand while low
    if (e.detail !== "battery" || !NX.me) return; const b = batt(); if (!b) return;
    if (b.charging || b.percent > 20) { lowTold = 101; return; }
    const lvl = b.percent <= 10 ? 10 : 20; if (lvl >= lowTold) return; lowTold = lvl;
    NX.toast(lvl === 10 ? "Battery is very low (" + b.percent + "%). Plug in your computer soon." : "Battery is at " + b.percent + "%." + (NX.saverOn() ? " Battery saver is on." : " Turn on Battery saver to make it last longer."));
  });
  // 5.0.6: additional clocks (Settings > Time & language): up to two more time zones, in the calendar and the clock's tooltip
  NX.extraClocks = () => { const v = NX.prefs().extraClocks; return (Array.isArray(v) ? v : []).filter((z) => { try { new Intl.DateTimeFormat(undefined, { timeZone: z }); return true; } catch (e) { return false; } }).slice(0, 2); };
  NX.clockIn = (z, d) => { d = d || new Date(); const city = z.split("/").pop().replace(/_/g, " "), part = (o) => new Intl.DateTimeFormat("en-CA", Object.assign({ timeZone: z }, o)).format(d);
    const there = part({ year: "numeric", month: "2-digit", day: "2-digit" }), here = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const day = there === here ? "Today" : there > here ? "Tomorrow" : "Yesterday";
    const off = (tz) => { const s = new Date(d.toLocaleString("en-US", { timeZone: tz })), u = new Date(d.toLocaleString("en-US", { timeZone: "UTC" })); return Math.round((s - u) / 60000); };
    const diff = off(z) - off(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"), h = Math.abs(diff) / 60, hs = (Number.isInteger(h) ? h : h.toFixed(1)) + (h === 1 ? " hour" : " hours");
    const time = d.toLocaleTimeString(undefined, { timeZone: z, hour: "numeric", minute: "2-digit", hour12: !NX.prefs().clock24 });
    return { city, time, day, ahead: diff === 0 ? "Same time as here" : hs + (diff > 0 ? " ahead" : " behind") }; };
  function clock() { const d = new Date(); $("#tb-time").textContent = NX.fmtTime(d, !!NX.prefs().clockSec); $("#tb-date").textContent = d.toLocaleDateString(); const full = d.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" }); const tip = [full, ...NX.extraClocks().map((z) => { const c = NX.clockIn(z, d); return c.city + ": " + c.day + ", " + c.time; })].join("\n"); if ($("#tb-clock").title !== tip) $("#tb-clock").title = tip; }
  setInterval(() => { if (NX.me) clock(); }, 1000);
  // Night light on a schedule: on at "nightFrom", off at "nightTo" (it can run past midnight). Turning it on or off
  // by hand still works; the schedule takes over again at the next on or off time.
  let nightWas = null;
  const inHours = (from, to, d) => { const m = d.getHours() * 60 + d.getMinutes(), f = (s) => { const [h, mi] = String(s).split(":").map(Number); return h * 60 + mi; }, a = f(from), b = f(to); return a === b ? false : a < b ? m >= a && m < b : m >= a || m < b; };
  function nightTick(force) {
    if (!NX.me) { nightWas = null; return; }
    const p = NX.prefs(); if (!p.nightSched) { nightWas = null; return; }
    const want = inHours(p.nightFrom || "21:00", p.nightTo || "07:00", new Date());
    if (force || nightWas === null || want !== nightWas) { nightWas = want; if (!!p.night !== want) NX.setPref("night", want); }
  }
  setInterval(() => nightTick(false), 30000);
  document.addEventListener("nx:signin", () => { nightWas = null; nightTick(true); });
  document.addEventListener("nx:prefs", (e) => { if (e.detail === "nightSched") { nightWas = null; nightTick(true); } });

  // ---------- flyouts: Start, quick settings, calendar ----------
  function closeFlyouts(except) { if (except !== "qs") qsEdit = false; if (except && NX.browserHide) NX.browserHide(); for (const id of ["start", "qs", "cal", "ctx", "widgets", "snapfly", "clip"]) if (id !== except) $("#" + id).hidden = true; $("#tb-start").classList.toggle("on", except === "start"); }
  // put app `from` in a folder with `to` (an app or "fld:<id>"); the new folder takes `to`'s place
  // until you change your Start folders, Write, Sheets and Slides come together in an Office folder
  const startFolders = (p) => (Array.isArray(p.startFolders) ? p.startFolders : NX.apps.write && NX.apps.sheets && NX.apps.slides ? [{ id: "office", name: "Office", apps: ["write", "sheets", "slides"] }] : []);
  NX.startFolder = (to, from) => {
    const p = NX.prefs(), F = startFolders(p).map((x) => ({ ...x, apps: x.apps.filter((a) => a !== from) }));
    if (to.startsWith("fld:")) { const fo = F.find((x) => "fld:" + x.id === to); if (fo) fo.apps.push(from); }
    else { const id = Date.now().toString(36), ord = [...(p.startOrder || [])], at = ord.indexOf(to); F.push({ id, name: "Folder", apps: [to, from] }); if (at >= 0) ord.splice(at, 1, "fld:" + id); else ord.push("fld:" + id); NX.setPref("startOrder", ord.filter((x) => x !== from)); }
    // a folder left with one app goes away and the app is back on its own
    let ord = [...(NX.prefs().startOrder || [])]; for (const x of F) if (x.apps.length === 1) ord = ord.map((k) => (k === "fld:" + x.id ? x.apps[0] : k));
    NX.setPref("startOrder", ord); NX.setPref("startFolders", F.filter((x) => x.apps.length > 1));
    return F;
  };
  NX.startUnfold = (fid, app) => { const p = NX.prefs(); let F = startFolders(p).map((x) => (x.id === fid ? { ...x, apps: x.apps.filter((a) => a !== app) } : x)); const gone = F.find((x) => x.id === fid && x.apps.length < 2);
    // 4.8.6: the app comes out right after its folder (it used to go to the end of Pinned, now maybe pages away)
    let ord = (p.startOrder || []).filter((k) => k !== app); const at = ord.indexOf("fld:" + fid);
    if (gone) { F = F.filter((x) => x !== gone); ord = ord.map((k) => (k === "fld:" + fid ? gone.apps[0] : k)).filter(Boolean); }
    if (at >= 0) ord.splice(at + 1, 0, app);
    NX.setPref("startOrder", ord); NX.setPref("startFolders", F); };
  function foldOpen(S, fid) {
    const fo = startFolders(NX.prefs()).find((x) => x.id === fid); if (!fo) return; const old = S.querySelector(".sm-fpanel"); if (old) old.remove();
    const all = visibleApps(), apps = fo.apps.filter((a) => all.includes(a));
    const P = document.createElement("div"); P.className = "sm-fpanel"; P.dataset.fid = fid; P.innerHTML = `<div class="sm-fbox" role="dialog" aria-label="Folder"><input class="sm-fname" value="${NX.esc(fo.name)}" aria-label="Folder name" maxlength="40"><div class="sm-grid sm-fgrid">${apps.map((id) => `<button class="sm-tile" data-app="${id}">${NX.icon(NX.apps[id].icon || id, 36)}<span>${NX.esc(NX.apps[id].name)}</span></button>`).join("")}</div><p class="sm-fhint">Right-click an app to take it out of the folder.</p></div>`;
    S.appendChild(P);
    const nm = P.querySelector(".sm-fname"), keep = () => { const v = nm.value.trim() || "Folder"; NX.setPref("startFolders", startFolders(NX.prefs()).map((x) => (x.id === fid ? { ...x, name: v } : x))); };
    nm.onchange = keep; nm.onkeydown = (e) => { if (e.key === "Enter") { keep(); nm.blur(); } e.stopPropagation(); };
    P.onclick = (e) => { if (e.target === P) { keep(); P.remove(); startDraw(""); } };
    P.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); keep(); P.remove(); startDraw(""); } };
    P.querySelectorAll("[data-app]").forEach((b) => { b.onclick = () => { closeFlyouts(); NX.open(b.dataset.app); };
      b.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); menu(e.clientX, e.clientY, [["Open", () => { closeFlyouts(); NX.open(b.dataset.app); }], ["Move out of folder", () => { NX.startUnfold(fid, b.dataset.app); startDraw(""); const f2 = startFolders(NX.prefs()).find((x) => x.id === fid); if (f2) foldOpen($("#start"), fid); }]]); }; });
  }
  NX.startFoldOpen = (fid) => foldOpen($("#start"), fid);
  // a web address typed in Start (nebuluxai.com, https://...) opens that website
  const webAddr = (q) => { const t = String(q || "").trim(); if (!/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(t) || /\s/.test(t) || /\.(txt|md|png|jpe?g|gif|webp|mp3|mp4|webm|pdf|zip|vcf|csv|json|html?|docx?|xlsx?|pptx?)$/i.test(t)) return ""; return /^https?:/i.test(t) ? t : "https://" + t; };
  NX.webAddr = webAddr;
  // 4.8.7: words people type from habit find the right app (cmd finds Terminal, control panel finds Settings, screenshot finds Snipping Tool)
  const ALIAS = { diskmgmt: "diskmgmt.msc|disk management|disks|partitions|partition|volumes|drives|format", eventvwr: "eventvwr|eventvwr.msc|event log|logs|errors|journal|journalctl", gamebar: "game bar|xbox|fps|frames per second|record game|performance overlay", rdp: "mstsc|remote desktop|rdp|remote", sysinfo: "msinfo32|msinfo|system info|about this computer|specs|specifications|pc info", devmgr: "devmgmt.msc|devmgmt|devices|drivers|hardware", cleanup: "cleanmgr|clean up|free up space|disk clean|storage", routines: "task scheduler|taskschd|taskschd.msc|automation|automations|shortcuts|schedule|auto shutdown|shut down timer|shutdown timer", phoneshare: "nearby sharing|near share|airdrop|send to phone|phone link|qr code|wifi share", fonts: "font|typeface|ttf|otf|install font|lettering", charmap: "symbols|special characters|accents|emoji and symbols", terminal: "cmd|command prompt|command line|powershell|shell|bash|console", settings: "control panel|preferences|options|configuration|system settings", snip: "screenshot|screen shot|print screen|prtsc|screen capture|capture|screen recording|record screen",
    write: "word|word processor|document|docx|writer", sheets: "excel|spreadsheet|xlsx|table", slides: "powerpoint|presentation|pptx|slideshow", files: "explorer|file manager|my computer|this pc|computer|my files|documents|folders", google: "browser|internet|web browser|chrome",
    taskmgr: "processes|end task|ctrl alt delete|activity monitor|system monitor", media: "music|video|movies|music player|video player", photos: "pictures|photo|image viewer|images|gallery", store: "app store|install apps|get apps", recorder: "microphone|sound recorder|audio recorder",
    camera: "webcam", pdf: "pdf reader", code: "text editor|code editor|ide|programming", vault: "passwords|password manager", tips: "help|getting started", notebook: "onenote|notebook", calendar: "schedule|events|agenda", contacts: "people|address book", maps: "directions|navigation" };
  // how well an app matches: its name first (exact, then starting with it, then a word starting with it), then a habit word
  const appScore = (id, ql) => { const n = NX.apps[id].name.toLowerCase(), m = n.replace(/^nebulux /, ""); if (n === ql || m === ql) return 0;
    const al = ALIAS[id] ? ALIAS[id].split("|") : []; if (al.includes(ql)) return 0.5;
    if (n.startsWith(ql) || m.startsWith(ql)) return 1; if (n.split(/\s+/).some((w) => w.startsWith(ql))) return 2; if (ql.length >= 3 && al.some((a) => a.startsWith(ql))) return 2.5; if (n.includes(ql)) return 3; return 9; };
  NX.appScore = appScore;
  // nothing you have matches, but the Store has it: offer that app first (Enter opens its Store page), before a web search
  const storeHits = (q, list) => { if (list.length || webAddr(q)) return ""; const ql = String(q || "").trim().toLowerCase(); if (ql.length < 3) return "";
    const ids = Object.keys(NX.apps).filter((id) => !NX.apps[id].builtIn && !list.includes(id) && NX.apps[id].category && NX.apps[id].name.toLowerCase().includes(ql)).slice(0, 2);
    return ids.map((id) => `<button class="sm-res" data-sapp="${id}">${NX.icon(NX.apps[id].icon || id, 32)}<span><b>${NX.esc(NX.apps[id].name)}</b><small>Get it from the Nebulux Store</small></span></button>`).join(""); };
  // 4.8.6: Pinned shows one page at a time (3 rows), with dots to move between pages, so Start opens quicker and Recommended stays in view
  var smPage = 0;
  // 5.0.9: the layout of Start (Settings > Personalization > Start): More pins is four rows of pinned apps and one of
  // recommended, Default three and three, More recommendations two rows of pinned apps and four of recommended
  const smRows = () => ({ pins: 4, recs: 2 })[NX.prefs().startLayout] || 3, smRecs = () => ({ pins: 2, recs: 8 })[NX.prefs().startLayout] || 6;
  const smPer = () => (matchMedia("(max-width:700px)").matches ? 4 : 6) * smRows();
  function startDraw(q, view) { const P = !q && !view ? $("#start .sm-fpanel") : null, fid = P ? P.dataset.fid : ""; startAll(q, view); if (fid) foldOpen($("#start"), fid); } // (an open folder stays open when Start is drawn again)
  function startAll(q, view) {
    const p = NX.prefs(), all = visibleApps(), me = NX.me;
    if (view === "all" && !q) return allAppsDraw(all, me);
    // everyday apps come first; your own order for the pinned apps wins over it (drag a tile onto another to move it there)
    const FIRST = ["files", "google", "youtube", "store", "settings", "fld:office", "write", "sheets", "slides", "notebook", "calendar", "reminders", "contacts", "weather", "photos", "media", "camera", "recorder", "paint", "clock", "calculator", "snip", "sticky", "notepad", "maps", "ai", "arcade", "code", "taskmgr"];
    const ord = p.startOrder || [], rank = (id) => { const i = ord.indexOf(id), j = FIRST.indexOf(id); return i >= 0 ? i : j >= 0 ? 1000 + j : 2000 + all.indexOf(id); };
    // Start folders (like Windows 11): drop a pinned app on the middle of another to put them in a folder
    const FOLD = startFolders(p).map((fo) => ({ ...fo, apps: fo.apps.filter((id) => all.includes(id)) })).filter((fo) => fo.apps.length), inFold = new Set(FOLD.flatMap((fo) => fo.apps));
    const qs = q ? q.trim().toLowerCase() : "", list = q ? all.map((id) => [id, appScore(id, qs)]).filter((x) => x[1] < 9).sort((a, b) => a[1] - b[1]).map((x) => x[0]) : [...all.filter((id) => !inFold.has(id)), ...FOLD.map((fo) => "fld:" + fo.id)].sort((a, b) => rank(a) - rank(b));
    const tileHTML = (id) => { if (id.startsWith("fld:")) { const fo = FOLD.find((x) => "fld:" + x.id === id); return `<button class="sm-tile sm-fold" data-fold="${fo.id}" aria-label="Folder ${NX.esc(fo.name)}, ${fo.apps.length} apps"><span class="sm-fic">${fo.apps.slice(0, 4).map((a) => NX.icon(NX.apps[a].icon || a, 16)).join("")}</span><span>${NX.esc(fo.name)}</span></button>`; }
      return `<button class="sm-tile" data-app="${id}">${NX.icon(NX.apps[id].icon || id, 36)}<span>${NX.esc(NX.apps[id].name)}</span></button>`; };
    const rec = p.recent.filter((id) => all.includes(id)).slice(0, Math.max(4, smRecs()));
    $("#start").style.setProperty("--sm-rows", smRows()); $("#start").innerHTML = `<label class="sm-search">${NX.icon("search", 16)}<input placeholder="Search for apps, settings and the web" aria-label="Search" value="${NX.esc(q || "")}"></label>
      <div class="sm-body ${q ? "sm-searching" : ""}">${q ? `<div class="sm-split"><div class="sm-left"><h4>Best match</h4><div class="sm-results">${webAddr(q) ? `<button class="sm-res" data-url="${NX.esc(webAddr(q))}">${NX.icon("google", 32)}<span><b>Open ${NX.esc(q.trim())}</b><small>Go to this website</small></span></button>` : ""}${list.map((id) => `<button class="sm-res" data-app="${id}">${NX.icon(NX.apps[id].icon || id, 32)}<span><b>${NX.esc(NX.apps[id].name)}</b><small>App</small></span></button>`).join("")}${storeHits(q, list.filter((id) => ![0.5, 2.5].includes(appScore(id, qs))))}<button class="sm-res" data-web="1">${NX.icon("google", 32)}<span><b>${NX.esc(q)}</b><small>Search the web with Google</small></span></button></div></div><aside class="sm-detail" aria-label="Details"></aside></div>` :
      `<div class="sm-h"><h4>Pinned</h4><button class="sm-all" data-allapps="1">All apps ${NX.icon("chevron", 12)}</button></div>${(() => { const per = smPer(), pages = Math.max(1, Math.ceil(list.length / per)); smPage = Math.min(Math.max(0, smPage), pages - 1); return `<div class="sm-pins"><div class="sm-grid">${list.slice(smPage * per, smPage * per + per).map(tileHTML).join("")}</div>${pages > 1 ? `<div class="sm-dots" role="tablist" aria-label="Pinned pages">${Array.from({ length: pages }, (x, i) => `<button class="sm-dot ${i === smPage ? "on" : ""}" data-pg="${i}" role="tab" aria-selected="${i === smPage}" aria-label="Page ${i + 1} of ${pages}"></button>`).join("")}</div>` : ""}</div>`; })()}
      <div class="sm-h"><h4>Recommended</h4>${NX.prefs().showrecent !== false && NX.data("recent-files", []).length ? `<button class="sm-all" data-recmore="1">More ${NX.icon("chevron", 11)}</button>` : ""}</div><div class="sm-rec">${recHTML(rec)}</div>`}</div>
      ${smFoot(me)}`;
    const S = $("#start"), si = $(".sm-search input", S);
    si.oninput = () => { const pos = si.selectionStart; startDraw(si.value); const n = $(".sm-search input"); n.focus(); n.setSelectionRange(pos, pos); };
    si.onkeydown = (e) => { if (e.key === "Enter") { const f = $(".sm-res", S); if (f) f.click(); } };
    if (q) { wireDetail(S); startExtras(q, S); }
    S.querySelectorAll("[data-app]").forEach((b) => { smApp(b); });
    const web = $("[data-web]", S); if (web) web.onclick = () => { closeFlyouts(); NX.searchWeb(q); };
    S.querySelectorAll("[data-sapp]").forEach((b) => (b.onclick = () => { closeFlyouts(); NX.open("store", { app: b.dataset.sapp }); }));
    const go = $("[data-url]", S); if (go) go.onclick = () => { closeFlyouts(); NX.open("google", { url: go.dataset.url }); };
    const st = $("[data-store]", S); if (st) st.onclick = () => { closeFlyouts(); NX.open("store"); };
    const aa = $("[data-allapps]", S); if (aa) aa.onclick = (e) => { e.stopPropagation(); startDraw("", "all"); };
    S.querySelectorAll("[data-rfile]").forEach((b) => (b.onclick = () => { const f = NX.data("recent-files", [])[+b.dataset.rfile]; closeFlyouts(); if (f) NX.openFile(f); }));
    S.querySelectorAll("[data-rfile]").forEach((b) => (b.oncontextmenu = (e) => { const f = NX.data("recent-files", [])[+b.dataset.rfile]; if (!f) return; e.preventDefault(); e.stopPropagation();
      NX.menu(e.clientX, e.clientY, [["Open", () => { closeFlyouts(); NX.openFile(f); }, "fwd"], ["Open file location", () => { closeFlyouts(); NX.open("files", { path: NX.fs.parent(f.path), select: f.path }); }, "folder"], ["Remove from list", () => { NX.setData("recent-files", NX.data("recent-files", []).filter((x) => x.path !== f.path)); if (!S.hidden) startDraw(""); }, "close"]], "start"); }));
    S.querySelectorAll("[data-rfile]").forEach((b) => { const f = NX.data("recent-files", [])[+b.dataset.rfile]; if (f && f.kind === "image" && NX.fs && NX.fs.url) NX.fs.url(f.path).then((u) => { const i = b.querySelector("svg"); if (i) i.outerHTML = `<img class="sm-thumb" src="${NX.esc(u)}" alt="">`; }).catch(() => {}); });
    S.querySelectorAll("[data-tip]").forEach((b) => (b.onclick = () => { const t = TIPS.find((x) => x.id === b.dataset.tip); closeFlyouts(); if (t.go) t.go(); else NX.open(t.app); }));
    $("[data-me]", S).onclick = (e) => { e.stopPropagation(); acctCard(S); };
    smFootWire(S);
    S.querySelectorAll("[data-pg]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); smPage = +b.dataset.pg; startDraw(""); const d = S.querySelector(".sm-dot.on"); if (d) d.focus(); }));
    // the mouse wheel over Pinned turns the page
    const pins = S.querySelector(".sm-pins"); if (pins && pins.querySelector(".sm-dots")) { let wt = 0; pins.onwheel = (e) => { e.preventDefault(); const now = NX.tick(); if (now - wt < 350 || !e.deltaY) return; const n = pins.querySelectorAll(".sm-dot").length, to = smPage + (e.deltaY > 0 ? 1 : -1); if (to < 0 || to >= n) return; wt = now; smPage = to; startDraw(""); }; }
    const keyOf = (t) => t.dataset.app || "fld:" + t.dataset.fold;
    S.querySelectorAll(".sm-grid .sm-tile[data-fold]").forEach((t) => (t.onclick = (e) => { e.stopPropagation(); foldOpen(S, t.dataset.fold); }));
    S.querySelectorAll(".sm-grid .sm-tile[data-app], .sm-grid .sm-tile[data-fold]").forEach((t) => { t.draggable = true;
      t.ondragstart = (e) => { e.dataTransfer.setData("text/nx-pin", keyOf(t)); e.dataTransfer.effectAllowed = "move"; t.classList.add("dragging"); };
      t.ondragend = () => t.classList.remove("dragging");
      t.ondragover = (e) => { e.preventDefault(); t.classList.add("drop"); }; t.ondragleave = () => t.classList.remove("drop");
      t.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); /* (Start is drawn again, so the desktop below couldn't tell it was dropped in Start) */ t.classList.remove("drop"); const from = e.dataTransfer.getData("text/nx-pin"), to = keyOf(t); if (!from || from === to) return;
        const r = t.getBoundingClientRect(), mid = Math.abs(e.clientX - (r.left + r.width / 2)) < r.width * 0.28;
        if (mid && !from.startsWith("fld:")) { NX.setPref("startOrder", list.slice()); NX.startFolder(to, from); startDraw(""); return; }
        const cur = list.filter((x) => x !== from); cur.splice(cur.indexOf(to), 0, from); NX.setPref("startOrder", cur); startDraw(""); };
    });
    const rm = $("[data-recmore]", S); if (rm) rm.onclick = (e) => { e.stopPropagation(); closeFlyouts(); NX.open("files", { path: "::recent" }); };
  }
  // Recommended: recently opened files first (like Windows 11), then recently used apps
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "Just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : new Date(t).toLocaleDateString(); };
  const FICON = { image: "fimage", video: "fvideo", audio: "faudio", text: "ftext", pdf: "fpdf" };
  const TIPS = [
    { id: "look", icon: "settings", name: "Make it yours", text: "Background, colors, dark or light", go: () => NX.open("settings", { page: "personal" }), done: () => { const p = NX.prefs(); return p.wallpaper !== NX.defaultWall || !!p.lockPic; } },
    { id: "basics", icon: "tips", name: "Get to know Nebulux OS", text: "Short tips with pictures", app: "tips" },
    { id: "store", icon: "store", name: "Find more apps", text: "Free, in the Nebulux Store", app: "store" },
    { id: "write", icon: "write", name: "Write something", text: "Letters, homework and reports", app: "write" },
    { id: "photos", icon: "photos", name: "See your photos", text: "From a camera, phone or USB drive", app: "photos" },
    { id: "calendar", icon: "calendar", name: "Plan your week", text: "Add a class, a game or a birthday", app: "calendar" },
    { id: "help", icon: "help", name: "Need a hand?", text: "Answers and fixes in Get Help", app: "help" },
  ];
  // a tip goes away once that app has been opened (or the thing has been done)
  const startTips = () => { const seen = NX.prefs().recent || []; return TIPS.filter((t) => (!t.app || (NX.apps[t.app] && visibleApps().includes(t.app) && !seen.includes(t.app))) && !(t.done && t.done())); };
  function recHTML(rec) {
    const N = smRecs(), nf = Math.ceil(N * 2 / 3), files = NX.prefs().showrecent === false ? [] : NX.data("recent-files", []).slice(0, nf), out = []; // (6 places: up to 4 files)
    // 5.0.3, like Windows: apps added in the last 3 days come first, marked Recently added, until they have been opened
    const added = NX.prefs().showadded === false ? [] : Object.entries(NX.data("app-added", {})).filter(([id, t]) => NX.apps[id] && Date.now() - t < 3 * 864e5 && NX.prefs().installed.includes(id) && !(NX.prefs().recent || []).includes(id)).sort((a, b) => b[1] - a[1]).slice(0, Math.min(2, N)).map(([id]) => id);
    added.forEach((id) => out.push(`<button class="sm-res" data-app="${id}">${NX.icon(NX.apps[id].icon || id, 30)}<span><b>${NX.esc(NX.apps[id].name)}</b><small>Recently added</small></span></button>`));
    files.slice(0, Math.max(0, nf - added.length)).forEach((f, i) => out.push(`<button class="sm-res" data-rfile="${i}">${NX.icon(FICON[f.kind] || "file", 30)}<span><b>${NX.esc(f.name)}</b><small>${ago(f.at)}</small></span></button>`));
    rec = rec.filter((id) => !added.includes(id)); rec.slice(0, Math.max(0, N - out.length)).forEach((id) => out.push(`<button class="sm-res" data-app="${id}">${NX.icon(NX.apps[id].icon || id, 30)}<span><b>${NX.esc(NX.apps[id].name)}</b><small>Recently opened</small></span></button>`));
    // 5.1: while there is little to show (a new account), things worth trying fill the places
    if (NX.prefs().startTips !== false) startTips().slice(0, Math.max(0, N - out.length)).forEach((t) => out.push(`<button class="sm-res" data-tip="${t.id}">${NX.icon(t.icon, 30)}<span><b>${t.name}</b><small>${t.text}</small></span></button>`));
    return out.length ? out.join("") : `<p class="sm-empty">The apps and files you open will show up here.</p>`;
  }
  // the bottom of Start: you, the folder shortcuts and the power button (both Start views)
  // 5.0.6: the folders next to the power button are your choice (Settings > Personalization > Start), in this order
  NX.startPlaces = [["Settings", "gear"], ["File Explorer", "files"], ["Documents", "file"], ["Downloads", "download"], ["Music", "sound"], ["Pictures", "folder"], ["Videos", "play"], ["Personal folder", "user"]];
  NX.startPlacesOn = () => { const v = NX.prefs().startPlaces; return Array.isArray(v) ? v : ["Documents", "Downloads", "Pictures", "Settings"]; };
  const smFoot = (me) => `<div class="sm-foot"><button class="sm-me" data-me="1">${NX.avatar(me, "av")}<span>${NX.esc(me.name)}</span></button><div class="sm-right"><div class="sm-places">${((on) => NX.startPlaces.filter(([n]) => on.includes(n)))(NX.startPlacesOn()).map(([n, ic]) => `<button data-place="${n}" title="${n}" aria-label="${n}">${NX.icon(ic, 17)}</button>`).join("")}</div><div class="sm-pw"><button class="sm-pwb" aria-label="Power" title="Power">${NX.icon("power", 18)}</button><div class="sm-pwm" hidden><button data-pw="lock">${NX.icon("lock", 16)}Lock</button><button data-pw="out">${NX.icon("signout", 16)}Sign out</button><button data-pw="sleep">${NX.icon("moon", 16)}Sleep</button>${NX.update && NX.update.info && NX.update.info.available ? `<button data-pw="update">${NX.icon("download", 16)}Update and restart</button>` : ""}<button data-pw="restart">${NX.icon("restart", 16)}Restart</button><button data-pw="off">${NX.icon("power", 16)}Shut down</button></div></div></div></div>`;
  // 5.0.8: the account card. Your picture in Start shows your account, Manage my account, Lock, Sign out, and the
  // other people on this computer to switch to (your apps stay open)
  function acctCard(S) {
    const old = $(".sm-acct", S); if (old) { old.remove(); return; }
    const me = NX.me; if (!me) return; const kid = NX.family && NX.family.isKid(me), others = NX.users().filter((u) => u.id !== me.id).slice(0, 5);
    const c = document.createElement("div"); c.className = "sm-acct"; c.setAttribute("role", "dialog"); c.setAttribute("aria-label", "Your account");
    c.innerHTML = `<div class="sa-top">${NX.avatar(me, "av big")}<div><b>${NX.esc(me.name)}</b><small>${kid ? "Child account" : "Local account"} on this computer</small><button class="sa-link" data-sa="manage">Manage my account</button></div></div>
      ${others.length ? `<div class="sa-h">Switch to</div><div class="sa-us">${others.map((u) => `<button class="sa-u" data-sau="${NX.esc(u.id)}">${NX.avatar(u, "av")}<span>${NX.esc(u.name)}</span></button>`).join("")}</div>` : ""}
      <div class="sa-foot"><button class="sa-b" data-sa="lock">${NX.icon("lock", 16)}<span>Lock</span></button><button class="sa-b" data-sa="out">${NX.icon("signout", 16)}<span>Sign out</span></button></div>`;
    $(".sm-foot", S).appendChild(c);
    c.addEventListener("click", (e) => e.stopPropagation());
    c.querySelectorAll("[data-sa]").forEach((b) => (b.onclick = () => { const k = b.dataset.sa; if (k === "manage") { closeFlyouts(); NX.open("settings", { page: "accounts" }); } else if (k === "lock") lockKeep(); else signOut(); }));
    c.querySelectorAll("[data-sau]").forEach((b) => (b.onclick = () => { const id = b.dataset.sau; lockKeep(); setTimeout(() => { const u = document.querySelector(`#lock [data-u="${CSS.escape(id)}"]`); if (u) u.click(); }, 60); }));
    const away = (e) => { if (!c.isConnected) return S.removeEventListener("click", away, true); if (!c.contains(e.target) && !e.target.closest("[data-me]")) { c.remove(); S.removeEventListener("click", away, true); } };
    S.addEventListener("click", away, true);
    const f = c.querySelector("button"); if (f) f.focus({ preventScroll: true });
  }
  function smFootWire(S) {
    $(".sm-pwb", S).onclick = (e) => { e.stopPropagation(); const m = $(".sm-pwm", S); m.hidden = !m.hidden; };
    S.querySelectorAll("[data-place]").forEach((b) => (b.onclick = () => { closeFlyouts(); const n = b.dataset.place; if (n === "Settings") NX.open("settings"); else if (n === "File Explorer" || n === "Personal folder") NX.open("files"); else NX.open("files", { place: n }); }));
    S.querySelectorAll("[data-pw]").forEach((b) => (b.onclick = () => { const k = b.dataset.pw; if (k === "update") { closeFlyouts(); NX.toast("Updating Nebulux OS. Keep the computer on."); NX.update.install().catch((e) => NX.toast(e.message)); return; } if (k === "lock") lockKeep(); else if (k === "out") signOut(); else if (k === "sleep") sleep(); else power(k === "restart" ? "restart" : "off"); }));
  }
  // All apps: every app, A to Z, with letter headings
  // All apps by category (like Windows 11's newest Start): a card for each kind of app, with its first apps showing
  function catHTML(list) {
    const G = new Map(); for (const id of list) { const a = NX.apps[id], c = a.category || (a.builtIn ? "Nebulux OS" : "Other"); if (!G.has(c)) G.set(c, []); G.get(c).push(id); }
    const order = [...G.keys()].sort((x, y) => (x === "Nebulux OS" ? -1 : y === "Nebulux OS" ? 1 : G.get(y).length - G.get(x).length));
    return `<div class="sm-cats">${order.map((c) => { const ids = G.get(c); return `<div class="sm-cat"><button class="sm-cat-h"><b>${NX.esc(c)}</b><small>${ids.length}</small></button><div class="sm-cat-g">${ids.map((id, k) => `<button class="sm-cat-a ${k > 3 ? "more" : ""}" data-app="${id}" title="${NX.esc(NX.apps[id].name)}">${NX.icon(NX.apps[id].icon || id, 34)}<span>${NX.esc(NX.apps[id].name)}</span></button>`).join("")}</div></div>`; }).join("")}</div>`;
  }
  // an app in Start: click opens it, right-click has its menu, and it can be dragged to the desktop or the taskbar (5.1: in All apps too)
  function smApp(b) {
    b.draggable = true; b.onclick = () => { closeFlyouts(); NX.open(b.dataset.app); };
    b.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); const id = b.dataset.app, a = NX.apps[id], p = NX.prefs(); menu(e.clientX, e.clientY, [["Open", () => { closeFlyouts(); NX.open(id); }], [p.pinned.includes(id) ? "Unpin from taskbar" : "Pin to taskbar", () => pin(id)], [p.desktop.includes(id) ? "Remove from desktop" : "Add to desktop", () => NX.setPref("desktop", p.desktop.includes(id) ? p.desktop.filter((x) => x !== id) : [...p.desktop, id])], ...(NX.canRemove(id) ? [["Uninstall", () => { closeFlyouts(); NX.removeApp(id); }]] : [])], "start"); };
  }
  function allAppsDraw(all, me) {
    const S = $("#start"), list = [...all].sort((a, b) => NX.apps[a].name.localeCompare(NX.apps[b].name)), view = NX.prefs().allView === "cat" ? "cat" : "list";
    let letter = "", rows = "";
    for (const id of list) { const L = NX.apps[id].name[0].toUpperCase(); if (L !== letter) { letter = L; rows += `<button class="sm-letter" data-letter="${NX.esc(L)}" aria-label="${NX.esc(L)}: jump to another letter">${NX.esc(L)}</button>`; } rows += `<button class="sm-res" data-app="${id}">${NX.icon(NX.apps[id].icon || id, 28)}<span><b>${NX.esc(NX.apps[id].name)}</b></span>${NX.newBadge && NX.newBadge(id) ? `<em class="sm-new">New</em>` : ""}</button>`; }
    S.innerHTML = `<label class="sm-search">${NX.icon("search", 16)}<input placeholder="Search for apps, settings and the web" aria-label="Search"></label>
      <div class="sm-body"><div class="sm-h"><h4>All apps</h4><div class="seg sm-av">${[["cat", "Category"], ["list", "List"]].map(([v, t]) => `<button data-av="${v}" class="${view === v ? "on" : ""}">${t}</button>`).join("")}</div><button class="sm-all" data-back="1">${NX.icon("back", 12)} Back</button></div>${view === "cat" ? catHTML(list) : `<div class="sm-allist">${rows}<button class="sm-res" data-store="1">${NX.icon("store", 28)}<span><b>Get more apps</b><small>Nebulux Store</small></span></button></div>`}</div>
      ${smFoot(me)}`;
    S.querySelectorAll("[data-app]").forEach(smApp);
    $("[data-back]", S).onclick = (e) => { e.stopPropagation(); startDraw(""); };
    // click a letter: every letter shows, and a click on one jumps to its apps (like Windows' All apps)
    S.querySelectorAll("[data-letter]").forEach((h) => (h.onclick = (e) => {
      e.stopPropagation(); const box = $(".sm-allist", S); if (!box || box.querySelector(".sm-jump")) return;
      const have = new Set([...S.querySelectorAll("[data-letter]")].map((x) => x.dataset.letter)), j = document.createElement("div"); j.className = "sm-jump";
      j.innerHTML = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => `<button data-to="${c}" ${have.has(c) ? "" : "disabled"}>${c}</button>`).join("");
      box.appendChild(j); const first = j.querySelector(`[data-to="${h.dataset.letter}"]`) || j.querySelector("button:not([disabled])"); if (first) first.focus();
      j.onclick = (ev) => { const b = ev.target.closest("[data-to]"); ev.stopPropagation(); j.remove(); if (!b) return; const t = S.querySelector(`[data-letter="${b.dataset.to}"]`); if (t) { t.scrollIntoView({ block: "start" }); t.focus({ preventScroll: true }); } };
      j.onkeydown = (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); j.remove(); h.focus(); } };
    }));
    const stb = $("[data-store]", S); if (stb) stb.onclick = () => { closeFlyouts(); NX.open("store"); };
    S.querySelectorAll("[data-av]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); NX.setPref("allView", b.dataset.av); allAppsDraw(all, me); }));
    S.querySelectorAll(".sm-cat-h").forEach((h) => (h.onclick = (e) => { e.stopPropagation(); h.parentElement.classList.toggle("open"); }));
    $("[data-me]", S).onclick = (e) => { e.stopPropagation(); acctCard(S); }; smFootWire(S);
    const si = $(".sm-search input", S); si.oninput = () => { startDraw(si.value); const n = $(".sm-search input"); n.focus(); };
  }
  // the details panel of Start search
  function wireDetail(S) {
    const box = $(".sm-results", S), pane = $(".sm-detail", S); if (!box || !pane) return;
    const show = (b) => {
      if (!b) { pane.innerHTML = ""; return; }
      box.querySelectorAll(".sm-res").forEach((x) => x.classList.toggle("on", x === b));
      const id = b.dataset.app;
      if (id && NX.apps[id]) {
        const a = NX.apps[id], p = NX.prefs(), pinned = p.pinned.includes(id), onDesk = p.desktop.includes(id);
        pane.innerHTML = `<div class="sm-dt">${NX.icon(a.icon || id, 72)}<b>${NX.esc(a.name)}</b><small>App${a.publisher ? " · " + NX.esc(a.publisher) : ""}</small></div>
          <div class="sm-dacts"><button data-da="open">${NX.icon("fwd", 16)}Open</button><button data-da="pin">${NX.icon("taskbar", 16)}${pinned ? "Unpin from taskbar" : "Pin to taskbar"}</button><button data-da="desk">${NX.icon("display", 16)}${onDesk ? "Hide from desktop" : "Show on desktop"}</button>${NX.canRemove(id) ? `<button data-da="uninstall">${NX.icon("trash", 16)}Uninstall</button>` : ""}</div>`;
        pane.querySelectorAll("[data-da]").forEach((x) => (x.onclick = async (e) => {
          e.stopPropagation(); const k = x.dataset.da, P = NX.prefs();
          if (k === "open") { closeFlyouts(); NX.open(id); return; }
          if (k === "pin") { pin(id); NX.toast(a.name + (P.pinned.includes(id) ? " is unpinned from the taskbar." : " is pinned to the taskbar.")); }
          if (k === "desk") NX.setPref("desktop", P.desktop.includes(id) ? P.desktop.filter((v) => v !== id) : [...P.desktop, id]);
          if (k === "uninstall") { closeFlyouts(); NX.removeApp(id); return; }
          show(b);
        }));
        return;
      }
      const t = b.querySelector("b"), sm = b.querySelector("small"), f = b.nxFile;
      if (f) { // a file: what it looks like, where it is, and what you can do with it
        const im = b.querySelector("img.sm-thumb"), sv = b.querySelector("svg");
        pane.innerHTML = `<div class="sm-dt">${im ? `<img class="sm-dpic" src="${NX.esc(im.src)}" alt="">` : sv ? sv.outerHTML.replace(/width="\d+" height="\d+"/, 'width="72" height="72"') : ""}<b>${NX.esc(f.name)}</b><small>${f.dir ? "Folder" : "File"}${f.mtime ? ", changed " + new Date(f.mtime).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : ""}</small><small class="sm-dwhere">${NX.esc(f.snippet ? f.where : "In " + f.where)}</small></div>
          <div class="sm-dacts"><button data-da="open">${NX.icon("fwd", 16)}Open</button><button data-da="loc">${NX.icon("folder", 16)}Open file location</button><button data-da="path">${NX.icon("copy", 16)}Copy as path</button></div>`;
        pane.querySelector("[data-da=open]").onclick = (e) => { e.stopPropagation(); b.click(); }; pane.querySelector("[data-da=loc]").onclick = (e) => { e.stopPropagation(); closeFlyouts(); NX.open("files", { path: f.dirPath, select: f.path }); };
        pane.querySelector("[data-da=path]").onclick = (e) => { e.stopPropagation(); if (navigator.clipboard) navigator.clipboard.writeText('"' + f.path + '"').catch(() => {}); if (NX.clip) NX.clip.add('"' + f.path + '"'); closeFlyouts(); NX.toast("The path is copied."); }; return;
      }
      pane.innerHTML = `<div class="sm-dt">${b.querySelector("svg") ? b.querySelector("svg").outerHTML.replace(/width="\d+" height="\d+"/, 'width="72" height="72"') : ""}<b>${t ? NX.esc(t.textContent) : ""}</b><small>${sm ? NX.esc(sm.textContent) : ""}</small></div><div class="sm-dacts"><button data-da="open">${NX.icon("fwd", 16)}Open</button></div>`;
      pane.querySelector("[data-da=open]").onclick = (e) => { e.stopPropagation(); b.click(); };
    };
    // (a result that comes up under a pointer that isn't moving doesn't take the place of the best match)
    box.addEventListener("pointermove", (e) => { if (!e.movementX && !e.movementY) return; const b = e.target.closest(".sm-res"); if (b && !b.classList.contains("on")) { box.dataset.mine = 1; show(b); } });
    box.addEventListener("focusin", (e) => { const b = e.target.closest(".sm-res"); if (b) { box.dataset.mine = 1; if (!b.classList.contains("on")) show(b); } });
    box.nxShow = show; show(box.querySelector(".sm-res"));
  }
  // Settings pages and files that match a Start search (files are looked up in your main folders)
  let searchGen = 0;
  async function startExtras(q, S) {
    const gen = ++searchGen, ql = q.toLowerCase(), box = $(".sm-results", S); if (!box) return;
    const web = box.querySelector("[data-web]");
    // quick actions, like in Quick Search: a sum, a timer, a reminder
    { const acts = [];
      if (/[0-9)]/.test(q) && /[-+*/^%()]|sqrt|sin|cos|tan|log/.test(q) && NX.calcEval) { try { const v = NX.calcEval(q, true); if (isFinite(v)) { const r2 = String(+v.toPrecision(12)); acts.push([NX.icon("calculator", 28), "= " + r2, "Copy the answer", () => { navigator.clipboard && navigator.clipboard.writeText(r2).catch(() => {}); if (NX.clip) NX.clip.add(r2); NX.toast("Copied " + r2 + "."); }]); } } catch (e) { /* not a sum */ } }
      const tm = NX.parseTimer && NX.parseTimer(q); if (tm) acts.push([NX.icon("clock", 28), "Start a " + tm.one + " timer", "Clock", () => NX.startTimer(tm)]);
      const q49 = NX.parseQuick49 && NX.parseQuick49(q); if (q49) { const [t49, s49, i49] = NX.quick49Label(q49); acts.push([NX.icon(i49, 28), t49, s49, () => NX.quick49(q49)]); }
      const rm = /^remind me /i.test(q) && NX.parseReminder ? NX.parseReminder(q) : null; if (rm) acts.push([NX.icon("reminders", 28), "Remind me: " + rm.text, rm.when ? rm.when.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }) : "Reminders", () => { NX.addReminder(rm.text, rm.when); NX.toast("Reminder added" + (rm.when ? " for " + NX.fmtTime(rm.when) + "." : ".")); }]);
      if (acts.length) { box.insertAdjacentHTML("afterbegin", `<h4 class="sm-sub">Do it now</h4>` + acts.map(([ic, t, sub], i) => `<button class="sm-res sm-act" data-sact="${i}">${ic}<span><b>${NX.esc(t)}</b><small>${NX.esc(sub)}</small></span></button>`).join(""));
        box.querySelectorAll("[data-sact]").forEach((b) => (b.onclick = () => { closeFlyouts(); acts[+b.dataset.sact][3](); })); } }
    // 4.10.1: a question ("my wifi doesn't work", "no sound") shows Get Help's answers
    if (NX.help && /\s/.test(ql) && ql.length > 4 && NX.help.isQuestion(ql)) { const hs = NX.help.find(ql).slice(0, 2), web = box.querySelector("[data-web]");
      if (hs.length && web) { web.insertAdjacentHTML("beforebegin", `<h4 class="sm-sub">Get Help</h4>` + hs.map((h) => `<button class="sm-res" data-shelp="${h.id}">${NX.icon("help", 28)}<span><b>${NX.esc(h.title)}</b><small>Get Help: steps to fix it</small></span></button>`).join(""));
        box.querySelectorAll("[data-shelp]").forEach((b) => (b.onclick = () => { closeFlyouts(); NX.open("help", { id: b.dataset.shelp }); })); } }
    // people in Contacts and notes in Nebulux Notes that match what you typed (4.8)
    if (ql.length >= 2) {
      const ppl = (NX.data("contacts", []) || []).filter((c) => [c.first, c.last, c.company, c.email, c.phone].some((x) => (x || "").toLowerCase().includes(ql))).slice(0, 3);
      const nb = NX.data("notebook", null), notes = nb && nb.notes ? nb.notes.filter((n) => n.html.replace(/<[^>]+>/g, " ").toLowerCase().includes(ql)).slice(0, 3) : [];
      const ntitle = (n) => { const d = document.createElement("textarea"); d.innerHTML = n.html.replace(/<(br|\/p|\/h\d|\/li|\/div)[^>]*>/gi, "\n").replace(/<[^>]+>/g, ""); return (d.value.split("\n").map((x) => x.trim()).filter(Boolean)[0] || "Note").slice(0, 60); };
      if (ppl.length && NX.apps.contacts) { web.insertAdjacentHTML("beforebegin", `<h4 class="sm-sub">People</h4>` + ppl.map((c) => `<button class="sm-res" data-sperson="${NX.esc(c.id)}">${NX.icon("contacts", 28)}<span><b>${NX.esc([c.first, c.last].filter(Boolean).join(" ") || c.company || "Contact")}</b><small>${NX.esc(c.phone || c.email || "Contacts")}</small></span></button>`).join(""));
        box.querySelectorAll("[data-sperson]").forEach((b) => (b.onclick = () => { closeFlyouts(); NX.open("contacts"); setTimeout(() => { const w = NX.wins.get("contacts"); if (w && w.contacts) w.contacts.pick(b.dataset.sperson); }, 200); })); }
      if (notes.length && NX.apps.notebook) { web.insertAdjacentHTML("beforebegin", `<h4 class="sm-sub">Notes</h4>` + notes.map((n) => `<button class="sm-res" data-snote="${NX.esc(n.id)}">${NX.icon("notebook", 28)}<span><b>${NX.esc(ntitle(n))}</b><small>Nebulux Notes</small></span></button>`).join(""));
        box.querySelectorAll("[data-snote]").forEach((b) => (b.onclick = () => { closeFlyouts(); NX.open("notebook"); setTimeout(() => { const w = NX.wins.get("notebook"); if (w && w.notebook) w.notebook.pick(b.dataset.snote); }, 200); })); }
    }
    // 4.8.7: settings match word by word, and words like "change", "how to" or "turn on" are skipped ("change password", "dark mode", "mouse speed")
    const pages = NX.settingsFind ? NX.settingsFind((NX.settingsPages || []).filter((pg) => pg.id !== "home"), ql).slice(0, 3) : [];
    if (pages.length) { web.insertAdjacentHTML("beforebegin", `<h4 class="sm-sub">Settings</h4>` + pages.map((pg) => `<button class="sm-res" data-spage="${pg.id}"><span class="s-ri sr-sri" data-ri="${pg.icon}">${NX.icon(pg.icon, 18)}</span><span><b>${NX.esc(pg.name)}</b><small>Settings</small></span></button>`).join(""));
      box.querySelectorAll("[data-spage]").forEach((b) => (b.onclick = () => { closeFlyouts(); NX.open("settings", { page: b.dataset.spage, find: ql }); })); }
    bestMatch(S); if (!NX.fs || ql.length < 2) return;
    // 5.1: files in any of your folders, also deep inside them, and then the words in them
    await new Promise((r) => setTimeout(r, 90)); if (gen !== searchGen) return; let found = []; try { found = await NX.findFiles(q); } catch (e) { /* no files */ }
    if (gen !== searchGen || !document.body.contains(web)) return; if (found.length) files(found, "Files"); bestMatch(S);
    if (ql.length < 3 || !NX.fs.searchText) return; const hits = await NX.fs.searchText(q).catch(() => []); if (gen !== searchGen || !document.body.contains(web)) return;
    const more = hits.filter((h) => !found.some((e) => e.path === h.path)).slice(0, 3).map((h) => ({ ...h, kind: NX.fs.kindOf ? NX.fs.kindOf(h.name) : "text", dirPath: NX.fs.parent(h.path), where: "..." + h.snippet + "..." })); if (more.length) { files(more, "Inside your files"); bestMatch(S); }
    function files(L, title) {
    const FI = { folder: "folder", image: "fimage", video: "fvideo", audio: "faudio", text: "ftext", pdf: "fpdf" };
    web.insertAdjacentHTML("beforebegin", `<h4 class="sm-sub">${title}</h4>` + L.map((e, i) => `<button class="sm-res" data-sfile="${i}" data-new>${NX.icon(FI[e.dir ? "folder" : e.kind] || "file", 28)}<span><b>${NX.esc(e.name)}</b><small>${NX.esc(e.where)}</small></span></button>`).join(""));
    box.querySelectorAll("[data-sfile][data-new]").forEach((b) => { const e = L[+b.dataset.sfile]; b.removeAttribute("data-new"); b.nxFile = e; b.onclick = () => { closeFlyouts(); if (e.dir) NX.open("files", { path: e.path }); else NX.openFile(e); };
      if (e.kind === "image" && NX.fs.url) NX.fs.url(e.path).then((u) => { const i = b.querySelector("svg"); if (i) i.outerHTML = `<img class="sm-thumb" src="${NX.esc(u)}" alt="">`; }).catch(() => {}); });
    }
  }
  // the best match is on top, whatever kind it is; it's the one that's picked and the one Enter opens
  function bestMatch(S) {
    const box = $(".sm-results", S), top = box && box.parentElement.querySelector(":scope > h4"), first = box && box.firstElementChild; if (!first || !top) return; let doNow = false;
    if (first.matches("h4.sm-sub")) { doNow = first.textContent === "Do it now"; if (!doNow) { const b = first.nextElementSibling; box.prepend(b); const n = first.nextElementSibling; if (!n || n.matches("h4,[data-web]")) first.remove(); } }
    top.hidden = doNow; if (box.nxShow && !box.dataset.mine) box.nxShow($(".sm-res", box));
  }
  function toggleStart(focus) { if (NX.browserHide) NX.browserHide(); if (NX.nativeHideActive) NX.nativeHideActive(); const S = $("#start"); if (!S.hidden) { closeFlyouts(); return; } closeFlyouts("start"); smPage = 0; startDraw(""); S.hidden = false; if (focus) NX.focusSoon(() => $(".sm-search input"), 30); }
  var qsEdit = false; // Edit mode: tap tiles to show or hide them
  // 5.0.3: Mobile hotspot in Quick Settings (needs Wi-Fi). Turning it on uses the name and password last used in Settings.
  const qsHot = { on: false, wifi: false, busy: false };
  async function qsHotCheck() { if (!NX.native) return; try { const h = await NX.api("GET", "/hotspot"), w = qsHot.wifi ? { device: true } : await NX.api("GET", "/wifi").catch(() => ({})); const was = qsHot.on + "," + qsHot.wifi; qsHot.on = !!h.on; qsHot.wifi = !!(w.device || h.on); if (was !== qsHot.on + "," + qsHot.wifi && qsMain() && !qsEdit) qsDraw(); } catch (e) { /* no helper */ } }
  async function qsHotToggle() {
    if (qsHot.busy) return; const saved = NX.data("hotspot", null);
    if (!qsHot.on && !(saved && saved.name && saved.pw)) { closeFlyouts(); NX.open("settings", { page: "network" }); NX.toast("Give your hotspot a name and password once, then Quick Settings can turn it on."); return; }
    qsHot.busy = true;
    try { if (qsHot.on) { await NX.api("POST", "/hotspot", { on: false }); qsHot.on = false; NX.toast("Mobile hotspot is off."); } else { await NX.api("POST", "/hotspot", { on: true, name: saved.name, password: saved.pw }); qsHot.on = true; NX.toast("Mobile hotspot is on: " + saved.name + "."); } }
    catch (e) { NX.toast(e.message); } finally { qsHot.busy = false; } if (qsMain()) qsDraw();
  }
  // what is playing changed (a web window paused, the next song): Quick Settings shows it at once (5.0.1)
  document.addEventListener("nx:media", () => { if (qsMain() && !qsEdit) qsDraw(); });
  // Quick Settings is open on its main page (not the Wi-Fi, Bluetooth, sound or accessibility list, which stay put when a setting changes)
  function qsMain() { const q = document.getElementById("qs"); return !!q && !q.hidden && !q.querySelector(".qs-sub"); }
  function qsDraw() {
    const p = NX.prefs(), t = (k, icon, label, on, more) => more ? `<div class="qs-t qs-split ${on ? "on" : ""}"><button class="qs-main" data-k="${k}" aria-label="${label}">${NX.icon(icon, 18)}</button><button class="qs-more" data-more="${k}" aria-label="${label} list">${NX.icon("chevron", 12)}</button><span>${label}</span></div>` : `<button class="qs-t ${on ? "on" : ""}" data-k="${k}">${NX.icon(icon, 18)}<span>${label}</span></button>`;
    const hide = p.qsHide || [], tiles = [["wifi", t("wifi", "wifi", "Wi-Fi", p.wifi && !p.airplane, true)], ["bt", t("bt", "bt", "Bluetooth", p.bt && !p.airplane, true)], ["airplane", t("airplane", "plane", "Airplane mode", p.airplane)], ["night", t("night", "moon", "Night light", p.night)], ["theme", t("theme", "contrast", p.theme === "dark" ? "Dark mode" : "Light mode", p.theme === "dark")], ["dnd", t("dnd", "bell", "Do not disturb", !!p.dnd)], ...(NX.awake ? [["awake", t("awake", "sun", NX.awake.on() ? (NX.awake.left() ? "Awake, " + NX.awake.left() : "Staying awake") : "Stay awake", NX.awake.on())]] : []), ...(batt() ? [["saver", t("saver", "leaf", "Battery saver", NX.saverOn())]] : []), ["cast", t("cast", "cast", "Cast", false)], ...(NX.native && NX.project ? [["project", t("project", "extend", "Project", false)]] : []), ...(NX.native && qsHot.wifi ? [["hotspot", t("hotspot", "share", "Mobile hotspot", qsHot.on)]] : []), ...(NX.kbLang && NX.kbLang.list().length > 1 ? [["kbd", t("kbd", "keyboard", NX.esc([].concat(NX.kbLang.code(NX.kbLang.current()) || "Keyboard").join(" ")), false)]] : []), ["snip", t("snip", "shot", "Screenshot", false)], ["bigcursor", t("bigcursor", "mouse", "Large pointer", !!p.bigcursor)], ...(NX.native && NX.liveCaptions ? [["captions", t("captions", "cc", "Live captions", NX.liveCaptions.isOn())]] : []), ["access", t("access", "access", "Accessibility", !!(p.narrator || p.stickyKeys || p.bigfocus || (p.colorFilter && p.colorFilter !== "none")), true)], ...(NX.native && NX.vpnHas ? [["vpn", t("vpn", "shield", "VPN", !!NX.vpnOn)]] : [])];
    $("#qs").innerHTML = `<div class="qs-grid ${qsEdit ? "qs-editing" : ""}">${tiles.filter(([k]) => qsEdit || !hide.includes(k)).map(([k, h]) => qsEdit ? h.replace(/class="qs-t/, `class="qs-t ${hide.includes(k) ? "qs-hid" : "qs-shown"}`) : h).join("")}</div>
      <label class="qs-sl">${NX.icon("sun", 18)}<input type="range" min="30" max="100" value="${p.brightness}" data-s="brightness" aria-label="Brightness"></label><label class="qs-sl">${NX.icon("volume", 18)}<input type="range" min="0" max="100" value="${p.volume}" data-s="volume" aria-label="Volume"><button class="qs-slm" data-qsnd="1" aria-label="Sound output and volume mixer" title="Sound output and volume mixer">${NX.icon("chevron", 14)}</button></label>
      ${NX.mediaCard ? NX.mediaCard() : ""}
      <div class="qs-foot"><button class="qs-batt" aria-label="Power and battery settings" ${batt() ? "" : "hidden"}>${batt() ? `${NX.battIcon(20)} ${batt().percent}%${batt().charging ? " (charging)" : ""}${NX.battLeft() ? `<small class="qs-left">${NX.battLeft()}</small>` : ""}` : ""}</button>${qsEdit ? `<button class="btn primary qs-done">Done</button>` : `<button class="qs-editb" aria-label="Edit quick settings" title="Edit quick settings">${NX.icon("rename", 18)}</button>`}<button class="qs-set" aria-label="All settings">${NX.icon("gear", 18)}</button></div>`;
    const Q = $("#qs");
    if (NX.mediaWire) NX.mediaWire(Q, qsDraw);
    Q.querySelectorAll("[data-k]").forEach((b) => (b.onclick = (ev) => {
      const k = b.dataset.k, P = NX.prefs();
      if (qsEdit) { ev.stopPropagation(); const h = (P.qsHide || []).slice(), at = h.indexOf(k); if (at >= 0) h.splice(at, 1); else h.push(k); NX.setPref("qsHide", h); qsDraw(); return; }
      if (k === "snip") { closeFlyouts(); setTimeout(() => NX.snipArea && NX.snipArea(), 250); return; }
      if (k === "bigcursor") { NX.setPref("bigcursor", !P.bigcursor); qsDraw(); return; }
      if (k === "store") { closeFlyouts(); NX.open("store"); return; }
      if (k === "cast") { qsMore("cast"); return; }
      if (k === "project") { closeFlyouts(); NX.project(); return; }
      if (k === "hotspot") { qsHotToggle(); return; }
      if (k === "kbd") { const L = NX.kbLang.list(), i = Math.max(0, L.indexOf(NX.kbLang.current())); NX.kbLang.pick((i + 1) % L.length).then(() => { if (qsMain()) qsDraw(); }); return; }
      if (k === "access") { qsAccess(); return; }
      if (k === "vpn") { if (NX.vpnQuick) NX.vpnQuick(); return; }
      if (k === "captions") { if (NX.liveCaptions) NX.liveCaptions.toggle(); qsDraw(); return; }
      if (k === "theme") { NX.setPref("themeAuto", false); NX.setPref("theme", P.theme === "dark" ? "light" : "dark"); }
      else if (k === "airplane") { NX.setPref("airplane", !P.airplane); if (!P.airplane) { NX.setPref("wifi", false); NX.setPref("bt", false); } }
      else if (k === "dnd") NX.setPref("dnd", !P.dnd);
      else if (k === "awake") { const on = NX.awake.on(); NX.awake.set(on ? 0 : -1); NX.toast(on ? "Stay awake is off. The screen turns off and the computer sleeps as set in Settings." : "Staying awake until you turn it off: the screen stays on and the computer won't sleep."); }
      else if (k === "saver") { const on = NX.saverOn(); NX.setPref("saver", !on); if (on) NX.setPref("saverAuto", false); NX.toast(on ? "Battery saver is off." : "Battery saver is on: effects and animations are off to save power."); }
      else { NX.setPref(k, !(P[k] && !P.airplane)); if (k !== "night") NX.setPref("airplane", false); }
      qsDraw();
    }));
    const fill = (s) => s.style.setProperty("--fill", ((s.value - s.min) / (s.max - s.min)) * 100 + "%");
    Q.querySelectorAll("[data-s]").forEach((s) => { fill(s); s.oninput = () => { fill(s); NX.setPref(s.dataset.s, +s.value); }; });
    $(".qs-set", Q).onclick = () => { qsEdit = false; closeFlyouts(); NX.open("settings"); };
    const qe = $(".qs-editb", Q); if (qe) qe.onclick = (e) => { e.stopPropagation(); qsEdit = true; qsDraw(); };
    const qd = $(".qs-done", Q); if (qd) qd.onclick = (e) => { e.stopPropagation(); qsEdit = false; qsDraw(); };
    $(".qs-batt", Q).onclick = () => { closeFlyouts(); NX.open("settings", { page: "system" }); };
    Q.querySelectorAll("[data-more]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); if (qsEdit) { b.parentElement.querySelector("[data-k]").click(); return; } qsMore(b.dataset.more); }));
    const qn = $("[data-qsnd]", Q); if (qn) qn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); if (!qsEdit) qsSound(); };
  }
  // Quick Settings > the arrow by the volume (5.0.1, like Windows 11): which speaker or headphones play the sound, and
  // each app's own volume (the volume mixer), without opening Settings
  function qsSound() {
    const Q = $("#qs"), back = (e) => { e.stopPropagation(); qsDraw(); };
    Q.innerHTML = `<div class="qs-sub qs-snd"><div class="qs-subh"><button class="qs-back" aria-label="Back">${NX.icon("back", 16)}</button><b>Sound output</b></div><div class="qs-list qs-outs"><p class="qs-note">Looking...</p></div>
      <b class="qs-subt">Volume mixer</b><div class="qs-list qs-mix"></div><button class="qs-link" data-go="system">More volume settings</button></div>`;
    $(".qs-back", Q).onclick = back;
    $(".qs-link", Q).onclick = () => { closeFlyouts(); NX.open("settings", { page: "system" }); };
    const outs = $(".qs-outs", Q), mix = $(".qs-mix", Q);
    if (!NX.native) { outs.innerHTML = `<p class="qs-note">The speakers and headphones this computer plays through are picked on the real Nebulux OS (from the USB).</p>`; mix.innerHTML = `<p class="qs-note">On the USB, each app playing sound gets its own volume here.</p>`; return; }
    const drawOuts = (o) => {
      if (!Q.contains(outs)) return; const L = (o && o.outputs) || [];
      outs.innerHTML = L.length ? L.map((x, i) => `<div class="qs-item ${x.active ? "on" : ""}"><button class="qs-row" data-out="${i}" aria-pressed="${!!x.active}">${NX.icon(/hdmi|tv|monitor/i.test(x.id + x.label) ? "cast" : /head|blue|bt/i.test(x.id + x.label) ? "bt" : "volume", 18)}<span><b>${NX.esc(x.label)}</b>${x.active ? "<small>Playing here</small>" : ""}</span></button></div>`).join("") : `<p class="qs-note">No speakers or headphones found.</p>`;
      outs.querySelectorAll("[data-out]").forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); const x = L[+b.dataset.out]; if (x.active) return; b.disabled = true; try { drawOuts(await NX.api("POST", "/audio", { id: x.id })); NX.toast("Sound plays through " + x.label + " now."); } catch (er) { b.disabled = false; NX.toast(er.message); } }));
    };
    const drawMix = (r) => {
      if (!Q.contains(mix)) return; const L = (r && r.apps) || [], sys = NX.prefs().volume;
      mix.innerHTML = `<div class="qs-mixa"><span class="qs-mixn"><span class="qs-mixm" aria-hidden="true">${NX.icon("volume", 16)}</span><b>System</b></span><input type="range" min="0" max="100" value="${sys}" data-mxs aria-label="System volume"><small>${sys}</small></div>` +
        L.map((a) => `<div class="qs-mixa"><span class="qs-mixn"><button class="qs-mixm" data-mxm="${a.id}" aria-pressed="${!!a.muted}" aria-label="${a.muted ? "Unmute" : "Mute"} ${NX.esc(a.name)}" title="${a.muted ? "Unmute" : "Mute"}">${NX.icon(a.muted ? "mute" : "volume", 16)}</button><b>${NX.esc(a.name)}</b></span><input type="range" min="0" max="100" value="${Math.min(100, a.vol)}" data-mxv="${a.id}" aria-label="Volume for ${NX.esc(a.name)}"><small>${Math.min(100, a.vol)}</small></div>`).join("") +
        (L.length ? "" : `<p class="qs-note">Apps show here while they play sound.</p>`);
      const fill = (s) => s.style.setProperty("--fill", s.value + "%");
      mix.querySelectorAll("input[type=range]").forEach((s) => { fill(s); s.onclick = (e) => e.stopPropagation(); });
      const ss = $("[data-mxs]", mix); ss.oninput = () => { fill(ss); ss.nextElementSibling.textContent = ss.value; NX.setPref("volume", +ss.value); };
      mix.querySelectorAll("[data-mxv]").forEach((s) => (s.oninput = () => { fill(s); s.nextElementSibling.textContent = s.value; clearTimeout(s.t); s.t = setTimeout(() => NX.api("POST", "/audio/app-volume", { id: +s.dataset.mxv, vol: +s.value }).catch((er) => NX.toast(er.message)), 120); }));
      mix.querySelectorAll("[data-mxm]").forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); const m = b.getAttribute("aria-pressed") !== "true", s = $(`[data-mxv="${b.dataset.mxm}"]`, mix); try { await NX.api("POST", "/audio/app-volume", { id: +b.dataset.mxm, vol: s ? +s.value : 100, muted: m }); drawMix(await NX.api("GET", "/audio/apps")); } catch (er) { NX.toast(er.message); } }));
    };
    NX.api("GET", "/audio").then(drawOuts).catch(() => drawOuts(null));
    NX.api("GET", "/audio/apps").then(drawMix).catch(() => drawMix(null));
  }
  NX.qsSound = () => qsSound();
  // ---------- the lists inside quick settings: Wi-Fi networks, Bluetooth devices, Cast ----------
  // Quick Settings > Accessibility (like Windows): the helpers you might need right now, one click each
  function qsAccess() {
    const Q = $("#qs"), p = NX.prefs(), sw = (k, on, name) => `<label class="qs-arow"><span>${name}</span><span class="tg"><input type="checkbox" ${on ? "checked" : ""} data-qa="${k}" aria-label="${name}" role="switch"><i></i></span></label>`;
    Q.innerHTML = `<div class="qs-sub"><div class="qs-subh"><button class="qs-back" aria-label="Back">${NX.icon("back", 16)}</button><b>Accessibility</b></div><div class="qs-list qs-alist">
      ${sw("narrator", !!p.narrator, "Narrator")}${sw("stickyKeys", !!p.stickyKeys, "Sticky Keys")}${sw("bigfocus", !!p.bigfocus, "Bold focus outline")}${sw("colorFilter", !!(p.colorFilter && p.colorFilter !== "none"), "Color filter")}
      <button class="qs-arow qs-abtn" data-qb="osk"><span>On-screen keyboard</span>${NX.icon("chevron", 14)}</button><button class="qs-arow qs-abtn" data-qb="mag"><span>Magnifier</span>${NX.icon("chevron", 14)}</button></div>
      <button class="qs-link" data-go="access">More accessibility settings</button></div>`;
    $(".qs-back", Q).onclick = (e) => { e.stopPropagation(); qsDraw(); };
    $(".qs-link", Q).onclick = () => { closeFlyouts(); NX.open("settings", { page: "access" }); };
    Q.querySelectorAll("[data-qa]").forEach((i) => { i.onclick = (e) => e.stopPropagation(); i.onchange = () => { const k = i.dataset.qa; if (k === "colorFilter") NX.setPref("colorFilter", i.checked ? (NX.prefs().lastColorFilter || "gray") : "none"); else NX.setPref(k, i.checked); }; });
    Q.querySelectorAll("[data-qb]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); closeFlyouts(); if (b.dataset.qb === "osk") NX.osk && NX.osk(true); else NX.magnifier && NX.magnifier.zoom(1); }));
  }
  function qsMore(kind) {
    const Q = $("#qs"), p = NX.prefs(), title = { wifi: "Wi-Fi", bt: "Bluetooth", cast: "Cast" }[kind], go = { wifi: "network", bt: "devices", cast: "system" }[kind];
    const on = kind === "cast" ? null : !!(p[kind] && !p.airplane);
    Q.innerHTML = `<div class="qs-sub"><div class="qs-subh"><button class="qs-back" aria-label="Back">${NX.icon("back", 16)}</button><b>${title}</b>${on == null ? "" : `<label class="tg"><input type="checkbox" ${on ? "checked" : ""} data-qt="${kind}"><i></i></label>`}</div><div class="qs-list"><p class="qs-note">Looking...</p></div>
      <button class="qs-link" data-go="${go}">${kind === "wifi" ? "More Wi-Fi settings" : kind === "bt" ? "More Bluetooth settings" : "Display settings"}</button></div>`;
    $(".qs-back", Q).onclick = (e) => { e.stopPropagation(); qsDraw(); };
    $(".qs-link", Q).onclick = () => { closeFlyouts(); NX.open("settings", { page: go }); };
    const tq = Q.querySelector("[data-qt]"); if (tq) tq.onchange = () => { NX.setPref(kind, tq.checked); if (tq.checked) NX.setPref("airplane", false); setTimeout(() => qsMore(kind), 1500); };
    const list = Q.querySelector(".qs-list"), note = (t) => (list.innerHTML = `<p class="qs-note">${t}</p>`);
    // when Wi-Fi isn't working: a Troubleshoot button that opens the troubleshooter and runs it
    const noteFix = (t) => { list.innerHTML = `<p class="qs-note">${t}</p><div class="qs-fixw"><button class="btn sm primary qs-fix">Troubleshoot</button></div>`; $(".qs-fix", list).onclick = (e) => { e.stopPropagation(); NX.shell.troubleshoot(); }; };
    if (!NX.native) {
      note(kind === "wifi" ? (NX.netOK() ? "Connected to the internet through this computer's connection." : NX.netWhy()) : kind === "bt" ? "Bluetooth devices connect on the real Nebulux OS (from the USB), or through Settings in Edge and Chrome." : "On the real Nebulux OS (from the USB), cast to a TV that supports screen mirroring, or plug one into the HDMI port.");
      return;
    }
    if (kind === "wifi") {
      if (!on) return note("Wi-Fi is off.");
      NX.api("GET", "/wifi").then((w) => {
        if (!w.device) return noteFix(NX.esc(w.error || "This computer has no Wi-Fi that Nebulux OS can use. A network cable works too."));
        if (w.error) return noteFix(NX.esc(w.error));
        if (!w.networks.length) return noteFix("No networks found yet. Wait a moment, or troubleshoot.");
        list.innerHTML = w.networks.slice(0, 12).map((n, i) => `<div class="qs-item ${n.active ? "on" : ""}" data-i="${i}"><button class="qs-row" data-row="${i}">${NX.icon("wifi", 18)}<span><b>${NX.esc(n.ssid)}</b><small>${n.active ? "Connected" : n.secure ? "Secured" : "Open"}</small></span></button></div>`).join("");
        list.querySelectorAll("[data-row]").forEach((r) => (r.onclick = (e) => {
          e.stopPropagation(); const n = w.networks[+r.dataset.row], item = r.parentNode;
          if (item.querySelector(".qs-act")) return;
          // school and work networks need a username too: that's in Settings, with room to type
          if (n.enterprise && !n.active) { closeFlyouts(); NX.open("settings", { page: "network" }); NX.toast(n.ssid + " needs your username and password. Press Connect next to it."); return; }
          item.insertAdjacentHTML("beforeend", n.active ? `<div class="qs-act"><button class="btn sm" data-dis="1">Disconnect</button></div>` : `<form class="qs-act">${n.secure ? `<input type="password" placeholder="Network password" aria-label="Password for ${NX.esc(n.ssid)}" maxlength="63">` : ""}<button class="btn sm primary" type="submit">Connect</button><p class="qs-err"></p></form>`);
          const d = item.querySelector("[data-dis]"); if (d) d.onclick = () => NX.api("POST", "/wifi/disconnect").then(() => qsMore("wifi"));
          const f = item.querySelector("form"); if (!f) return; const pi = f.querySelector("input"); if (pi) pi.focus();
          f.onsubmit = (ev) => { ev.preventDefault(); const b = f.querySelector("button"); b.disabled = true; b.textContent = "Connecting...";
            NX.api("POST", "/wifi/connect", { ssid: n.ssid, password: pi ? pi.value : "" }).then(() => { NX.toast("Connected to " + n.ssid + "."); qsMore("wifi"); }).catch((er) => { b.disabled = false; b.textContent = "Connect"; f.querySelector(".qs-err").textContent = er.message; }); };
        }));
      }).catch((e) => note(e.message));
    }
    if (kind === "bt") {
      if (!on) return note("Bluetooth is off.");
      NX.api("GET", "/bt").then((b) => {
        if (!b.available) return note(b.error || "This computer has no Bluetooth that Nebulux OS can use.");
        list.innerHTML = (b.devices.length ? b.devices.map((d) => `<div class="qs-item"><div class="qs-row">${NX.icon("bt", 18)}<span><b>${NX.esc(d.name)}</b><small>${d.connected ? "Connected" : "Paired"}</small></span></div></div>`).join("") : `<p class="qs-note">No devices yet.</p>`) + `<button class="btn sm" data-add="1">Add a device</button>`;
        list.querySelector("[data-add]").onclick = () => { closeFlyouts(); NX.open("settings", { page: "devices" }); setTimeout(() => { const s = document.querySelector("#s-bscan"); if (s && !s.disabled) s.click(); }, 700); };
      }).catch((e) => note(e.message));
    }
    if (kind === "cast") {
      NX.api("GET", "/cast").then((c) => {
        list.innerHTML = `<p class="qs-note">Show Nebulux OS on a TV. With a wire: plug the TV into the HDMI port and it shows the same picture by itself.</p>` + (c.available ? (c.running ? `<div class="qs-castbtns"><button class="btn sm" data-c="show">Show the TV list</button><button class="btn sm" data-c="stop">Stop casting</button></div>` : `<button class="btn sm primary" data-c="start">Find wireless displays</button><p class="qs-note">For TVs with screen mirroring (Miracast). The computer's Wi-Fi needs to support it too.</p>`) : "");
        list.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { b.disabled = true; NX.api("POST", "/cast/" + b.dataset.c).then(() => qsMore("cast")).catch((e) => NX.toast(e.message)); }));
      }).catch((e) => note(e.message));
    }
  }
  let calM = null;
  // events: a reminder when one starts (checked every 15 seconds)
  let calSel = null;
  function eventsTick(now) {
    if (!NX.me) return NX.here(() => eventsTick(now)); const d = now || new Date(); // (also while the screen is locked)
    const L = NX.data("events", []); let ch = false; const up = [];
    // each one when its reminder is due (when it starts, or minutes, hours or days ahead), also up to 10 minutes late (the computer was asleep)
    const day = (x) => x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"), ahead = (n) => (n >= 10080 ? "In a week: " : n >= 1440 ? "Tomorrow: " : n >= 60 ? "In 1 hour: " : "In " + n + " minutes: ");
    for (const e of L) { const r = e.remind == null ? (e.time ? 0 : -1) : +e.remind; if (r < 0 || (!e.repeat && e.told)) continue; const then = new Date(d.getTime() + r * 60000), on = day(then); if (e.repeat && NX.occursOn ? e.toldOn === on || !NX.occursOn(e, on) : e.date !== on) continue; const late = then - new Date(on + "T" + (e.time || "09:00")); if (late < 0 || late >= 600000) continue;
      if (e.repeat) e.toldOn = on; else e.told = "1"; ch = true; up.push({ kind: "Event", soft: true, quiet: !!NX.prefs().dnd, name: e.title, sub: (r ? ahead(r) : e.time ? "Now: " : "Today: ").replace(/: $/, "") + (e.time ? ", " + NX.fmtTime(new Date(on + "T" + e.time)) : "") + (e.place ? " (" + e.place + ")" : "") }); }
    if (ch) NX.setData("events", L); for (const e of up) NX.alarms.ring(e, d); // a card that stays until you answer it
  }
  setInterval(() => eventsTick(), 15000);
  NX.eventsTick = eventsTick;
  function calDraw() {
    const now = new Date(), m = calM || new Date(now.getFullYear(), now.getMonth(), 1), first = new Date(m.getFullYear(), m.getMonth(), 1), days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    let cells = ""; for (let i = 0; i < (first.getDay() - NX.weekStart() + 7) % 7; i++) cells += "<span></span>";
    const ev = NX.calEvents ? NX.calEvents() : NX.data("events", []), key = (y, mo, d) => y + "-" + String(mo + 1).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    const todayKey = key(now.getFullYear(), now.getMonth(), now.getDate()); calSel = calSel || todayKey;
    for (let d = 1; d <= days; d++) { const k = key(m.getFullYear(), m.getMonth(), d), today = k === todayKey; cells += `<button class="${today ? "today" : ""} ${k === calSel ? "sel" : ""} ${ev.some((e) => e.date === k) ? "has" : ""}" data-day="${k}" aria-label="${k}">${d}</button>`; }
    const dayEv = ev.filter((e) => e.date === calSel).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
    const selD = new Date(calSel + "T12:00");
    const notes = NX.notes.slice(0, 8);
    NX.unread = 0; const bd = document.getElementById("tb-badge"); if (bd) bd.hidden = true;
    $("#cal").innerHTML = `<div class="nc"><div class="nc-h"><b>Notifications</b><span class="nc-hr">${notes.length ? `<button class="nc-clear">Clear all</button>` : ""}${(() => { const P = NX.prefs(), on = !!P.dnd, till = on && P.dndUntil > Date.now() ? NX.fmtTime(new Date(P.dndUntil)) : "", lbl = on ? "Do not disturb is on" + (till ? " until " + till : "") + ". Click to turn it off" : "Turn on Do not disturb"; return `${till ? `<small class="nc-till">Until ${NX.esc(till)}</small>` : ""}<button class="nc-dnd${on ? " on" : ""}" aria-label="${lbl}" title="${lbl}" aria-pressed="${on}">${NX.icon("bell", 15)}</button>`; })()}</span></div><div class="nc-dndm" hidden><button data-dndm="30">For 30 minutes</button><button data-dndm="60">For 1 hour</button><button data-dndm="180">For 3 hours</button><button data-dndm="0">Until I turn it off</button></div>${notes.length ? notes.map((n, ni) => `<div class="nc-item${n.act ? " nc-go" : ""}" data-nci="${ni}"${n.act ? " title=\"Click to open\" role=\"button\" tabindex=\"0\"" : ""}><span class="nc-ic">${n.pic ? `<img class="nt-pic" src="${n.pic}" alt="">` : NX.icon(NX.noteIcon ? NX.noteIcon(n.text) : "logo", 18)}</span><span>${n.rich ? NX.richHtml(n.rich) : NX.esc(n.text)}<small>${new Date(n.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small></span><button class="nc-x" data-ncx="${ni}" aria-label="Dismiss" title="Dismiss">${NX.icon("close", 12)}</button></div>`).join("") : `<p class="nc-none">No new notifications</p>`}${NX.prefs().dnd ? `<p class="nc-dnd">Do not disturb is on. Notifications wait here.</p>` : ""}</div><div class="cal-card ${NX.data("cal-fold", false) ? "folded" : ""}"><div class="cal-top"><b>${now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</b><button class="cal-fold" aria-label="${NX.data("cal-fold", false) ? "Show the month" : "Hide the month"}" aria-expanded="${!NX.data("cal-fold", false)}" title="${NX.data("cal-fold", false) ? "Show the month" : "Hide the month"}">${NX.icon("up", 14)}</button></div>${NX.extraClocks().length ? `<div class="cal-clocks">${NX.extraClocks().map((z) => { const c = NX.clockIn(z); return `<div class="cal-ck" role="button" tabindex="0" title="Open Clock"><b>${NX.esc(c.time)}</b><span>${NX.esc(c.city)}</span><small>${c.day}, ${c.ahead}</small></div>`; }).join("")}</div>` : ""}<div class="cal-h"><span>${m.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span><button data-m="-1" aria-label="Previous month">${NX.icon("up", 14)}</button><button data-m="1" aria-label="Next month" class="dn">${NX.icon("up", 14)}</button></div>
      <div class="cal-g">${NX.weekDays(["S", "M", "T", "W", "T", "F", "S"]).map((x) => `<i>${x}</i>`).join("")}${cells}</div>
      <div class="cal-ev"><b>${calSel === todayKey ? "Today" : selD.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</b>
        ${dayEv.length ? dayEv.map((e) => `<div class="cal-e"><span class="cal-et">${e.time ? NX.esc(NX.fmtTime(new Date(e.date + "T" + e.time))) : "All day"}</span><span class="cal-en">${NX.esc(e.title)}</span>${e.holiday ? "" : `<button data-evdel="${e.id}" aria-label="Delete event">${NX.icon("close", 12)}</button>`}</div>`).join("") : `<p class="cal-none">No events</p>`}
        <form class="cal-add"><input name="t" type="time" aria-label="Time (optional)"><input name="n" maxlength="60" placeholder="Add an event" aria-label="Event name"><button class="btn sm primary" type="submit">Add</button></form></div><div class="cal-focus"></div></div>`;
    if (NX.calFocus) NX.calFocus($("#cal .cal-focus"));
    // like Windows: the month folds away, so more notifications fit
    $("#cal").querySelectorAll(".cal-ck").forEach((k) => (k.onclick = k.onkeydown = (e) => { if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return; e.stopPropagation(); closeFlyouts(); NX.open("clock"); }));
    $("#cal .cal-fold").onclick = (e) => { e.stopPropagation(); NX.setData("cal-fold", !NX.data("cal-fold", false)); calDraw(); };
    // 5.0.8: the bell turns Do not disturb on for a while (or until you turn it off), or off again
    const ncd = $("#cal .nc-dnd"); if (ncd) ncd.onclick = (e) => { e.stopPropagation(); if (NX.prefs().dnd) { NX.setPref("dndUntil", 0); NX.setPref("dnd", false); calDraw(); return; } const m = $("#cal .nc-dndm"); m.hidden = !m.hidden; if (!m.hidden) m.querySelector("button").focus(); };
    $("#cal").querySelectorAll("[data-dndm]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const min = +b.dataset.dndm; NX.setPref("dndUntil", min ? Date.now() + min * 60000 : 0); NX.setPref("dnd", true); calDraw(); }));
    const ncc = $("#cal .nc-clear"); if (ncc) ncc.onclick = (e) => { e.stopPropagation(); NX.notes.length = 0; calDraw(); };
    $("#cal").querySelectorAll(".nc-go").forEach((it) => (it.onclick = it.onkeydown = (e) => { if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return; if (e.target.closest(".nc-x")) return; e.stopPropagation(); e.preventDefault(); const n = notes[+it.dataset.nci], k = NX.notes.indexOf(n); if (k >= 0) NX.notes.splice(k, 1); closeFlyouts(); try { n.act(); } catch (er) { /* fine */ } }));
    $("#cal").querySelectorAll("[data-ncx]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const it = b.closest(".nc-item"); it.classList.add("gone"); setTimeout(() => { NX.notes.splice(+b.dataset.ncx, 1); calDraw(); }, 200); }));
    $("#cal").querySelectorAll("[data-m]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); calM = new Date(m.getFullYear(), m.getMonth() + +b.dataset.m, 1); calDraw(); }));
    $("#cal").querySelectorAll("[data-day]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); calSel = b.dataset.day; calDraw(); }));
    $("#cal").querySelectorAll("[data-evdel]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); NX.setData("events", NX.data("events", []).filter((x) => x.id !== b.dataset.evdel)); calDraw(); }));
    const af = $("#cal .cal-add"); af.onclick = (e) => e.stopPropagation();
    af.onsubmit = (e) => { e.preventDefault(); const t = af.n.value.trim(); if (!t) { af.n.focus(); return; } const L = NX.data("events", []); if (L.length >= 300) { NX.toast("That's a lot of events. Delete some old ones first."); return; }
      L.push({ id: NX.uid(), date: calSel, time: /^\d\d:\d\d$/.test(af.t.value) ? af.t.value : "", title: t.slice(0, 60), told: "" }); NX.setData("events", L); calDraw(); const n2 = $("#cal .cal-add [name=n]"); if (n2) n2.focus(); };
  }

  // ---------- wiring ----------
  function init() {
    $("#lock").addEventListener("click", (e) => { if ($("#lock").className === "locked" && !e.target.closest("button")) reveal(); });
    let winAlone = false, sw = null;
    NX.metaUsed = () => { winAlone = false; }; // a shortcut that stops the key itself (Game Bar, voice typing) says the Nebulux key wasn't pressed alone
    // Alt + Tab: a row of your open windows; let go of Alt to switch
    // 4.0: each item shows a live picture of its window above its icon and name (built once; Tab only moves the highlight)
    const swDraw = () => { const el = document.getElementById("switcher");
      if (el.dataset.n !== String(sw.list.length) || el.hidden) {
        el.dataset.n = sw.list.length;
        el.innerHTML = sw.list.map((w, i) => `<button class="sw-item" data-i="${i}" title="${NX.esc(w.title)}"><span class="sw-pic"></span><span class="sw-name">${NX.icon(w.icon, 18)}<span>${NX.esc(w.x || !w.title || w.title.includes(w.name) ? w.title || w.name : w.title + " - " + w.name)}</span></span></button>`).join("");
        if (NX.realShots) { const L = sw.list; NX.realShots(L.map((w) => w.x), (id) => { const n = el.isConnected && L.findIndex((w) => w.x === id); return n >= 0 ? el.querySelector(`.sw-item[data-i="${n}"] .sw-pic`) : null; }); }
        el.querySelectorAll(".sw-item").forEach((b, i) => { const w = sw.list[i].w, pic = b.querySelector(".sw-pic");
          if (!w) { pic.innerHTML = NX.icon(sw.list[i].icon, 64); return; } // a real app's window: its icon
          if (!w.el || w.el.querySelector("iframe") || !w.el.offsetWidth) { pic.innerHTML = NX.icon(w.app.icon || w.id, 48); return; }
          const r = { width: w.el.offsetWidth, height: w.el.offsetHeight }, PW = 200, PH = 124, k = Math.min(PW / r.width, PH / r.height), c = NX.winClone(w.el);
          c.classList.remove("opening", "closing", "minimized", "offdesk", "maxed");
          Object.assign(c.style, { position: "absolute", left: "0", top: "0", width: r.width + "px", height: r.height + "px", transform: "translate(" + Math.round((PW - r.width * k) / 2) + "px," + Math.round((PH - r.height * k) / 2) + "px) scale(" + k + ")", transformOrigin: "0 0", pointerEvents: "none", margin: 0, opacity: 1 });
          c.inert = true; c.setAttribute("aria-hidden", "true"); pic.appendChild(c); });
        el.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { sw.i = +b.dataset.i; swEnd(); }));
      }
      el.querySelectorAll(".sw-item").forEach((b, i) => b.classList.toggle("on", i === sw.i)); el.hidden = false; };
    const swEnd = (cancel) => { const el = document.getElementById("switcher"); if (!sw) return; const w = sw.list[sw.i]; sw = null; if (w && cancel !== true) NX.goWin(w); if (cancel === true) swNo = NX.tick(); el.hidden = true; };
    const swStep = (d, key) => {
      if (sw) { sw.i = (sw.i + d + sw.list.length) % sw.list.length; swDraw(); return; }
      const list = NX.allWins(!!NX.prefs().deskAltTabAll); if (!list.length) return; const cur = NX.frontKey(), at = list.findIndex((x) => x.key === cur && !x.min);
      sw = { list, i: at < 0 ? 0 : d < 0 ? list.length - 1 : Math.min(1, list.length - 1), key }; swDraw(); if (key) swWatch(sw);
    };
    // caught by the window manager (so it works over every app): the keyboard may still be with the app, so ask whether Alt is down
    // (just called off with Esc: a Tab from before it that arrives late doesn't open the list again)
    let swKeys = 0, swNo = 0; const swKey = async (d) => { if (sw) { swStep(d, true); return; } if (NX.tick() - swNo < 350) return; if (swKeys) { swKeys += d; return; } swKeys = d; if (NX.realRefresh) await Promise.race([NX.realRefresh(), new Promise((ok) => setTimeout(ok, 250))]); let n = swKeys; swKeys = 0; if (!n || !NX.me) return; const s = Math.sign(n); for (; n; n -= s) swStep(s, true); };
    const swWatch = async (mine) => { while (sw === mine) { let r = null; try { r = await NX.api("GET", "/alt"); } catch (e) { r = null; } if (sw !== mine) return; if (!r || !r.down) { swEnd(); return; } await new Promise((ok) => setTimeout(ok, 45)); } };
    const winKeys = (key) => {
      if (key === "alttab") swKey(1); if (key === "altback") swKey(-1);
      if (key === "desk") NX.showDesktop(); if (key === "lock") lockKeep(); if (key === "files") NX.openNew("files"); // (each time a new window, like people are used to)
      if (key === "shot" && NX.screenshot) NX.screenshot().catch((er) => NX.toast(er.message));
      if (key === "snip" && NX.snipArea) NX.snipArea();
      if (key === "tm") NX.open("taskmgr");
      if (key === "tview" && NX.taskView) NX.taskView(); if (key === "widgets" && NX.widgets) NX.widgets(); if (key === "clip" && NX.clip) NX.clip.toggle();
      if (key === "bell" && !(NX.alarms && NX.alarms.focus())) $("#tb-clock").click(); // Nebulux + Shift + V: the alarm or reminder that's there has the keyboard; without one, the notification center
      if (key === "ai") NX.open("nebuluxai"); // Nebulux + C: Nebulux AI, like the Copilot key
      if (key === "tall") { const w = NX.topWin(); if (w && NX.stretchTall) NX.stretchTall(w.id); }
      if (/^snap-/.test(key)) { const w = NX.topWin(); if (w) NX.snap(w.id, key.slice(5)); }
      // like Windows: Nebulux + A Quick Settings, + I Settings, + N the calendar and notifications, + U Accessibility, + X the quick link menu, + Pause About
      if (key === "qs") $("#tb-qs").click(); if (key === "notif") $("#tb-clock").click(); if (key === "run" && NX.runBox) NX.runBox(); if (key === "project" && NX.project) NX.project(); if (key === "cfilter") { const p = NX.prefs(), on = p.colorFilter && p.colorFilter !== "none", next = on ? "none" : p.lastColorFilter || "gray"; NX.setPref("colorFilter", next); NX.toast(on ? "Color filters are off." : "Color filters are on. Ctrl + Nebulux + C turns them off."); }
      if (key === "contrast") { const p = NX.prefs(), ok = ["aquatic", "desert", "dusk", "night"], on = ok.includes(p.contrastTheme); NX.setPref("contrastTheme", on ? "none" : ok.includes(p.lastContrastTheme) ? p.lastContrastTheme : "night"); NX.toast(on ? "Contrast theme is off." : "Contrast theme is on. Left Alt + Left Shift + Print Screen turns it off."); }
      if (key === "cast") { closeFlyouts("qs"); qsDraw(); $("#qs").hidden = false; qsMore("cast"); }
      if (key === "settings") NX.open("settings"); if (key === "access") NX.open("settings", { page: "access" }); if (key === "about") NX.open("settings", { page: "about" });
      if (key === "xmenu") { const r = $("#tb-start").getBoundingClientRect(); quickLinks(r.left, r.top - 8); }
    };
    // the quick link menu: right-click Start, or press Nebulux + X
    const quickLinks = (x, y) => {
      menu(x, y, [["Installed apps", () => NX.open("settings", { page: "apps" }), "apps"], ["Power and sleep", () => NX.open("settings", { page: "system" }), "battery"], ["Network connections", () => NX.open("settings", { page: "network" }), "wifi"],
        ["Task Manager", () => NX.open("taskmgr"), "taskmgr"], ["Settings", () => NX.open("settings"), "settings"], ["File Explorer", () => NX.open("files"), "files"], ["Search", () => toggleStart(true), "search"], ["Run", () => NX.runBox && NX.runBox(), "arrow"], ["", null],
        ["Lock", () => lockKeep(), "lock"], ["Sign out", () => signOut(), "signout"], ["Sleep", () => sleep(), "moon"], ["Restart", () => power("restart"), "restart"], ["Shut down", () => power("off"), "power"], ["", null], ["Desktop", () => NX.showDesktop(), "display"]]);
      const m = $("#ctx"); if (m.getBoundingClientRect().bottom > innerHeight - 4) m.style.top = Math.max(6, y - m.offsetHeight) + "px";
    };
    NX.quickLinks = quickLinks;
    addEventListener("keydown", (e) => {
      const ch = e.key.length === 1 && e.key !== " " && !NX.ctrl(e) && !e.altKey && !NX.nxKey(e) ? e.key : "";
      if (!$("#lock").hidden && $("#lock").className === "locked") { if (ch) e.preventDefault(); reveal(ch); return; }
      if (early !== null && !$("#lock").hidden) { if (e.key.length === 1 && !NX.ctrl(e) && !e.altKey && !NX.nxKey(e)) { e.preventDefault(); early += e.key; } else if (e.key === "Backspace") { e.preventDefault(); early = early.slice(0, -1); } else if (e.key === "Enter") { e.preventDefault(); go = !!early; } return; }
      if (e.key === "Escape") { if (!$("#ctx").hidden && !$("#start").hidden) { $("#ctx").hidden = true; menuBack(); } else closeFlyouts(); } // (a menu over Start closes first)
      if (e.key === "Meta" || e.key === "OS") { winAlone = true; e.preventDefault(); return; }
      if (e.metaKey || e.getModifierState && e.getModifierState("OS")) winAlone = false;
      if (!NX.me) return;
      if (e.ctrlKey && !e.shiftKey && e.key === "Escape") { e.preventDefault(); toggleStart(true); }
      if (e.key === "PrintScreen" && e.altKey && e.shiftKey) { e.preventDefault(); winKeys("contrast"); }
      else if (e.key === "PrintScreen") { e.preventDefault(); winKeys("shot"); }
      else if (NX.meta(e) && e.shiftKey && !e.ctrlKey && /^v$/i.test(e.key)) { e.preventDefault(); winKeys("bell"); }
      else if (NX.meta(e) && e.shiftKey && /^s$/i.test(e.key)) { e.preventDefault(); winKeys(NX.snipArea ? "snip" : "shot"); }
      else if (NX.meta(e) && !e.ctrlKey && !e.shiftKey && /^[edlwvainuxrpkc]$/i.test(e.key)) { e.preventDefault(); const k = { e: "files", d: "desk", l: "lock", w: "widgets", v: "clip", a: "qs", i: "settings", n: "notif", u: "access", x: "xmenu", r: "run", p: "project", k: "cast", c: "ai" }[e.key.toLowerCase()]; if (k !== "xmenu" && k !== "qs" && k !== "notif" && k !== "cast") closeFlyouts(); winKeys(k); }
      else if (NX.meta(e) && e.key === "Pause") { e.preventDefault(); winKeys("about"); }
      else if (NX.meta(e) && e.ctrlKey && !e.shiftKey && /^c$/i.test(e.key)) { e.preventDefault(); winKeys("cfilter"); }
      else if (NX.meta(e) && e.key === "Tab") { e.preventDefault(); winKeys("tview"); }
      else if (NX.meta(e) && e.shiftKey && !e.ctrlKey && e.key === "ArrowUp") { e.preventDefault(); winKeys("tall"); }
      else if (NX.meta(e) && !e.ctrlKey && /^Arrow(Left|Right|Up|Down)$/.test(e.key)) { e.preventDefault(); winKeys("snap-" + { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "max", ArrowDown: "down" }[e.key]); }
      if (e.ctrlKey && e.shiftKey && e.key === "Escape") { e.preventDefault(); winKeys("tm"); }
      if (e.altKey && e.key === "Tab") {
        e.preventDefault(); swStep(e.shiftKey ? -1 : 1);
      }
      if (sw && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); swStep(e.key === "ArrowLeft" ? -1 : 1); }
      if (sw && e.key === "Escape") { e.preventDefault(); swEnd(true); }
    });
    addEventListener("keyup", (e) => { if (e.key === "Alt" && sw) swEnd(); });
    addEventListener("blur", () => { if (sw && !sw.key && document.activeElement && document.activeElement.tagName !== "IFRAME") swEnd(); });
    addEventListener("keyup", (e) => { if ((e.key === "Meta" || e.key === "OS") && winAlone && NX.me) { e.preventDefault(); toggleStart(true); } if (e.key === "Meta" || e.key === "OS") winAlone = false; });
    // shortcuts from the window manager on the real computer
    // the laptop keys for sound, light and music leave Quick Settings open, like Windows
    document.addEventListener("nx:key", (e) => { if (!NX.me) return; const k = e.detail; if (k === "start") toggleStart(true); else { if (k !== "shot" && k !== "clip" && k !== "alttab" && k !== "altback" && !/^(media-|vol-|mute$|bright-|mic-mute$)/.test(k || "")) closeFlyouts(); winKeys(k); } });
    // the same keys pressed while a website in a window has the keyboard
    addEventListener("message", (e) => { const d = e.data; if (!d || d.nx !== "key" || !NX.me || ![...document.querySelectorAll("iframe")].some((f) => f.contentWindow === e.source)) return;
      if (d.key === "start") toggleStart(true); else if (typeof d.key === "string") winKeys(d.key); });
    let ty = null; $("#lock").addEventListener("touchstart", (e) => (ty = e.touches[0].clientY), { passive: true });
    $("#lock").addEventListener("touchend", (e) => { if (ty != null && ty - e.changedTouches[0].clientY > 40) reveal(); ty = null; }, { passive: true });
    // the preview goes away with any click or key (and isn't left showing a copy of a window)
    addEventListener("pointerdown", (e) => { if (!e.target.closest || !e.target.closest("#tb-peek")) peekHide(); }, true);
    addEventListener("keydown", () => peekHide(), true);
    document.addEventListener("nx:winopen", () => peekHide());
    $("#tb-showdesk").onclick = () => { closeFlyouts(); NX.showDesktop(); };
    $("#lk-power").onclick = (e) => { e.stopPropagation(); const m = $("#lk-pmenu"); m.hidden = !m.hidden; };
    $("#lk-pmenu").addEventListener("click", (e) => { const b = e.target.closest("[data-pw]"); if (!b) return; $("#lk-pmenu").hidden = true; power(b.dataset.pw === "restart" ? "restart" : "off"); });
    $("#tb-start").onclick = (e) => { e.stopPropagation(); toggleStart(false); };
    $("#tb-start").oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); quickLinks(e.clientX, e.clientY - 8); };
    $("#tb-search").onclick = (e) => { e.stopPropagation(); toggleStart(true); };
    $("#tb-qs").onclick = (e) => { e.stopPropagation(); const q = $("#qs"); if (!q.hidden) { closeFlyouts(); return; } closeFlyouts("qs"); qsDraw(); q.hidden = false; qsHotCheck(); };
    $("#tb-clock").onclick = (e) => { e.stopPropagation(); const c = $("#cal"); if (!c.hidden) { closeFlyouts(); return; } closeFlyouts("cal"); calM = null; calDraw(); c.hidden = false; };
    for (const id of ["start", "qs", "cal", "ctx", "widgets", "snapfly", "clip"]) $("#" + id).addEventListener("pointerdown", (e) => e.stopPropagation());
    // (the capture phase, so a click on a window edge that stops the event still closes flyouts)
    document.addEventListener("pointerdown", (e) => { if (!$("#ctx").hidden && e.target.closest("#start")) $("#ctx").hidden = true; if (!e.target.closest("#taskbar,#start,#qs,#cal,#ctx,#widgets,#snapfly,.nx-ask")) closeFlyouts(); }, true);
    document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".dicon")) { document.querySelectorAll(".dicon.sel").forEach((x) => x.classList.remove("sel")); sel = null; } });
    $("#desktop").addEventListener("contextmenu", (e) => {
      if (e.target.closest(".win") || e.target.closest("#taskbar") || e.target.closest(".dicon") || e.target.closest("#start,#qs,#cal")) return;
      e.preventDefault(); NX.deskAt = { x: e.clientX, y: e.clientY, at: NX.tick() }; // (New and Paste put it where you clicked)
      // 4.8.6: laid out like Windows 11, with View, Sort by and New opening their own menus
      menu(e.clientX, e.clientY, [["View", [...[["large", "Large icons"], ["medium", "Medium icons"], ["small", "Small icons"]].map(([k, t]) => [t, () => { NX.setPref("iconSize", k); icons(); }, (NX.prefs().iconSize || "medium") === k ? "check" : "blank"]), ["", null], ...NX.deskView(), [NX.prefs().stacks ? "Stop using stacks" : "Use stacks", () => NX.setPref("stacks", !NX.prefs().stacks), "blank"], ["", null], ["Show desktop icons", () => { NX.setPref("deskIcons", NX.prefs().deskIcons === false); icons(); }, NX.prefs().deskIcons === false ? "blank" : "check"]], "grid"],
        ["Sort by", NX.deskSort(), "listv"],
        ["Refresh", () => { icons(); }],
        // 4.8.7: undo the last delete, move or rename (also Ctrl + Z on the desktop)
        ...(NX.fxUndo && NX.fxUndoRun ? [[NX.fxUndoName(), () => NX.fxUndoRun()]] : []),
        // 4.8.7: something cut or copied (in File Explorer or from a desktop file) pastes onto the desktop
        ...(NX.fsClip && NX.fsClip.paths && NX.fsClip.paths.length && NX.folder ? [["Paste", async () => { const c = NX.fsClip; try { const d = await NX.folder("Desktop"); const r = await NX.fs.copy(c.paths, d, c.move); if (c.move) NX.fsClip = null; if (r && r.paths) NX.deskHere(r.paths); NX.filesChanged && NX.filesChanged(); } catch (er) { NX.toast(er.message); } }, "paste"]] : []),
        ["", null],
        ["New", [["Folder", () => NX.desktopNew && NX.desktopNew(true), "folder"], ["", null], ["Text document", () => NX.desktopNew && NX.desktopNew(false), "file"], ...(NX.desktopNewDoc && NX.apps.write ? [["Document", () => NX.desktopNewDoc("doc"), "write"], ["Spreadsheet", () => NX.desktopNewDoc("sheet"), "sheets"], ["Presentation", () => NX.desktopNewDoc("slides"), "slides"]] : [])], "plus"],
        ["", null], ["Desktop widgets", () => NX.open("settings", { page: "personal" })], ["Next background", () => { const p = NX.prefs(), n = NX.wallpapers.length, cur = typeof p.wallpaper === "number" ? p.wallpaper : -1; NX.setPref("wallpaper", (cur + 1) % n); NX.toast(NX.wallpapers[(cur + 1) % n].name + "."); }], ["Display settings", () => NX.open("settings", { page: "system" })], ["Personalize", () => NX.open("settings", { page: "personal" })], ["Open in File Explorer", () => NX.open("files", { place: "Desktop" })]]);
    });
    // right-click an empty part of the taskbar: Task Manager and the taskbar's settings, like Windows
    $("#taskbar").addEventListener("contextmenu", (e) => {
      if (e.target.closest("button, a, input, [data-app]")) return;
      e.preventDefault(); e.stopPropagation();
      menu(e.clientX, e.clientY - 8, [["Task Manager", () => NX.open("taskmgr"), "taskmgr"], ["Taskbar settings", () => { NX.open("settings", { page: "personal" }); setTimeout(() => { const h = [...document.querySelectorAll(".win[data-app=settings] h3")].find((x) => x.textContent === "Taskbar"); if (h) h.scrollIntoView({ block: "start" }); }, 350); }, "taskbar"]]);
      const m = $("#ctx"); if (m.getBoundingClientRect().bottom > innerHeight - 4) m.style.top = Math.max(6, e.clientY - 8 - m.offsetHeight) + "px";
    });
    boot();
  }
  NX.menu = menu;
  const openWifi = () => { closeFlyouts("qs"); qsDraw(); $("#qs").hidden = false; qsMore("wifi"); };
  // Settings > Network & internet with the troubleshooter running
  function troubleshoot() {
    closeFlyouts(); NX.open("settings", { page: "network" });
    let n = 0; const t = setInterval(() => { const b = document.querySelector(".win[data-app=settings] #s-diag"); if (b) { clearInterval(t); b.scrollIntoView({ block: "center" }); b.click(); } else if (++n > 40) clearInterval(t); }, 100);
  }
  NX.shell = { heldBy: () => lockedBy, qsRedraw: () => { if (qsMain()) qsDraw(); }, sleep, troubleshoot, nightTick, nightHours: inHours, openWifi, closeFlyouts, toggleStart, icons, lockKeep, wakeLock, taskbar, refresh: () => { icons(); taskbar(); if (!$("#start").hidden) startDraw($(".sm-search input") ? $(".sm-search input").value : ""); }, recent: (id) => { if (!NX.me) return; NX.setPref("recent", [id, ...NX.prefs().recent.filter((x) => x !== id)].slice(0, 8)); } /* (5.0.9: 8, enough for More recommendations) */, signOut, power, lock };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
