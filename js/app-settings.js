// Settings: a left column (your account card, search, pages) and the page on the right, built from cards.
// Every control changes the OS right away and is saved for this account.
"use strict";
(function () {
  const ACCENTS = ["#7c5cff", "#ff4fa3", "#22c3ee", "#34d399", "#f5a524", "#ef4444", "#3b82f6", "#a855f7"];
  const PAGES = [
    { id: "home", name: "Home", icon: "home" },
    { id: "system", name: "System", icon: "display", keys: "volume feedback sound when the volume changes volume click energy saver battery saver level turn on battery saver at lower screen brightness dim the screen with battery saver display brightness night light scale screen tv sound volume chime notification restore point system restore go back undo settings storage clean up disk space defrag optimize drives back up backup usb battery power sleep clipboard focus screen time troubleshoot" },
    { id: "devices", name: "Bluetooth & devices", icon: "bt", keys: "autoplay auto play usb drive memory card plugged bluetooth mouse pointer speed pointer trails mouse trails printer printers print scanner test page devices touchpad scroll keyboard" },
    { id: "network", name: "Network & internet", icon: "wifi", keys: "wi-fi wifi internet hotspot airplane ethernet vpn" },
    { id: "personal", name: "Personalization", icon: "brush", keys: "fonts font typeface typefaces add fonts install fonts click to do nebulux key click words link picture copy search translate look up save picture virtual desktops every desktop all desktops alt tab taskbar windows from other desktops start folders next to the power button documents downloads music videos pictures personal folder file explorer background wallpaper themes theme dark light mode accent color colour corners glass transparency window buttons dots lock screen picture screen saver taskbar floating search widgets task view app names stage hot corners desktop widgets snap assist shake living stars daily start fit" },
    { id: "apps", name: "Apps", icon: "apps", keys: "apps startup default uninstall install" },
    { id: "accounts", name: "Accounts", icon: "user", keys: "account password picture sign-in sign in login pin users" },
    { id: "time", name: "Time & language", icon: "time", keys: "time date clock additional clocks world clock other time zones first day of week monday sunday 24-hour seconds time zone language region caps lock remap swap keys esc escape compose accents right alt number pad num lock keyboard layout input typing" },
    { id: "gaming", name: "Gaming", icon: "pad", keys: "gaming game bar game mode games playing a game captures capture screenshots screenshot recordings record recording screen recording frame rate frames a second fps best performance nebulux g shortcut controller" },
    { id: "access", name: "Accessibility", icon: "access", keys: "accessibility magnifier contrast text cursor caret indicator thickness pointer size color pointer colour animation large text filters grayscale scroll bars text size font size bigger text" },
    { id: "privacy", name: "Privacy & security", icon: "shield", keys: "privacy location recent files security" },
    { id: "update", name: "Nebulux Update", icon: "restart", keys: "update what's new version" },
    { id: "about", name: "About", icon: "info", under: "system" },
  ];
  NX.settingsPages = PAGES;
  // 4.8.7: how well a settings page matches a search, word by word, skipping words like "change", "how to" or "turn on" (lower is better, 9 is no match).
  // Start and Settings' own Find a setting both use it, so "dark mode", "change password" and "mouse speed" find their page in both
  const STOP = new Set(["change", "how", "to", "do", "i", "can", "my", "the", "a", "an", "set", "setting", "settings", "open", "adjust", "make", "turn", "on", "off", "up", "find", "where", "is", "edit", "manage", "show", "of", "in", "for"]);
  // 5.0.9: small typos are forgiven when nothing matches as typed (bluetoth, brigthness, wallpapr): a word of 4 letters
  // or more may have one letter wrong, missing, extra or two swapped (two for 8 letters or more)
  const near = (a, b) => { const m = a.length, n = b.length, k = m >= 8 ? 2 : 1; if (Math.abs(m - n) > k) return false; let p2 = null, p = [...Array(n + 1).keys()];
    for (let i = 1; i <= m; i++) { const c = [i]; let low = i; for (let j = 1; j <= n; j++) { let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c.push(v); if (v < low) low = v; } if (low > k) return false; p2 = p; p = c; }
    return p[n] <= k; };
  NX.nearWord = (w, txt) => w.length >= 4 && /^[a-z-]+$/.test(w) && String(txt).toLowerCase().split(/[^a-z-]+/).some((x) => x.length >= 3 && (near(w, x) || (x.length > w.length && near(w, x.slice(0, w.length)))));
  NX.settingsScore = (pg, q) => { const ql = String(q || "").trim().toLowerCase(); if (!ql) return 0; const main = (pg.name + " " + (pg.keys || "")).toLowerCase(), h = main + " " + ((NX.settingsWords || {})[pg.id] || "").toLowerCase();
    if (pg.name.toLowerCase().includes(ql)) return 0; if (h.includes(ql)) return 1; const qw = ql.split(/\s+/).filter((w) => w && !STOP.has(w));
    if (!qw.length) return 9; if (!qw.every((w) => h.includes(w))) return qw.every((w) => h.includes(w) || NX.nearWord(w, h)) ? 3 : 9; return qw.every((w) => main.includes(w)) ? 2 : 2.5; };
  // the pages that match, best first; when some page has the whole phrase, pages that only have the words apart are left out
  NX.settingsFind = (pages, q) => { const sc = pages.map((pg, i) => [pg, NX.settingsScore(pg, q), i]).filter((x) => x[1] < 9), best = Math.min(9, ...sc.map((x) => x[1]));
    return sc.filter((x) => (best > 1 || x[1] <= 1) && (best >= 3 || x[1] < 3)).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]); };
  // your account picture: a square from the middle of the picture, 192 pixels
  NX.setPicFile = (file) => new Promise((done, fail) => {
    if (!String(file.type || "").startsWith("image/")) { fail(new Error("Pick a picture (JPG, PNG, WebP or GIF).")); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(img.naturalWidth, img.naturalHeight), c = document.createElement("canvas"); c.width = c.height = 192;
      c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, 192, 192); URL.revokeObjectURL(url);
      NX.setUserPic(NX.me.id, c.toDataURL("image/jpeg", 0.85)); if (NX.shell && NX.shell.refresh) NX.shell.refresh(); NX.toast("Your picture is set."); done();
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("That picture couldn't be opened.")); };
    img.src = url;
  });
  // 5.0.6: a smaller copy of a picture for the lock screen (it is kept for before anyone signs in)
  NX.lockShrink = (src) => new Promise((done, fail) => { const img = new Image(); img.onload = () => { const k = Math.min(1, 1600 / img.naturalWidth, 1000 / img.naturalHeight), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL("image/jpeg", 0.78)); }; img.onerror = () => fail(new Error("no")); img.src = src; });
  let ownBusy = false;
  NX.lockOwnFrom = (data) => { const sig = data ? data.length + ":" + data.slice(-48) : ""; if (!sig || ownBusy || NX.get("lock-own-of", "") === sig) return; ownBusy = true;
    NX.lockShrink(data).then((u) => { NX.set("lock-own", u); NX.set("lock-own-of", sig); const p = NX.prefs(); if (p.lockPic == null || p.lockPic === "match") NX.set("lock-wall", "own"); }).catch(() => {}).finally(() => { ownBusy = false; }); };
  // 5.0.6: the background can change by itself: a slideshow of a folder of your pictures, or the picture of the day from Wikimedia Commons
  const wallData = async (blob) => { const bm = await createImageBitmap(blob), k = Math.min(1, 1920 / bm.width, 1200 / bm.height), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bm.width * k)); c.height = Math.max(1, Math.round(bm.height * k));
    c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height); let d = c.toDataURL("image/jpeg", 0.86); if (d.length > 1.6e6) d = c.toDataURL("image/jpeg", 0.7); return d; };
  const plain = (h) => { const t = document.createElement("div"); t.innerHTML = String(h || ""); return t.textContent.replace(/\s+/g, " ").trim(); };
  const PICS = /\.(jpe?g|png|webp|gif|bmp|avif)$/i; let autoBusy = false;
  NX.wallShowList = async (dir) => (await NX.fs.list(dir)).entries.filter((e) => !e.dir && PICS.test(e.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  NX.wallAutoTick = async (force) => { if (autoBusy || !NX.me) return false; const p = NX.prefs(), mode = p.wallAuto || "", st = NX.data("wall-auto", {}) || {}; if (mode !== "show" && mode !== "potd") return false; autoBusy = true;
    try {
      if (mode === "potd") { const day = new Date().toDateString(); if (!force && st.day === day && p.wallpaper === "custom") return false; if ((NX.netOK && !NX.netOK()) || !NX.todayFeed) return false;
        const feed = await NX.todayFeed(), im = feed && feed.image; if (!im) return false; const src = im.thumbnail ? im.thumbnail.source.replace(/\/\d+px-/, "/1920px-") : (im.image || {}).source;
        const d = await wallData(await (await fetch(src)).blob()); if ((NX.prefs().wallAuto || "") !== "potd") return false;
        NX.setData("wall-custom", d); NX.setData("wall-auto", { day, title: plain(im.title).replace(/^File:/, "").replace(/\.[a-z]{3,4}$/i, "").replace(/_/g, " "), by: plain(im.artist && (im.artist.text || im.artist.name)) }); NX.setPref("wallpaper", "custom"); return true; }
      const every = Math.max(1, +p.wallEvery || 30) * 60000; if (!force && st.at && NX.fresh(st.at, every) && p.wallpaper === "custom") return false;
      const dir = p.wallDir || (await NX.folder("Pictures")), L = await NX.wallShowList(dir); if (!L.length) return false;
      let i; if (p.wallShuffle) { i = Math.floor(Math.random() * L.length); if (L.length > 1 && L[i].name === st.name) i = (i + 1) % L.length; } else i = (L.findIndex((e) => e.name === st.name) + 1) % L.length;
      const d = await wallData(await (await fetch(await NX.fs.url(L[i].path))).blob()); if ((NX.prefs().wallAuto || "") !== "show") return false;
      NX.setData("wall-custom", d); NX.setData("wall-auto", { at: Date.now(), name: L[i].name }); NX.setPref("wallpaper", "custom"); return true;
    } catch (e) { return false; } finally { autoBusy = false; } };
  setInterval(() => NX.wallAutoTick().catch(() => {}), 60000); setTimeout(() => NX.wallAutoTick().catch(() => {}), 6000);
  NX.setWallpaperFile = (file) => new Promise((done, fail) => {
    if (!String(file.type || "").startsWith("image/")) { fail(new Error("Pick a picture (JPG, PNG, WebP or GIF).")); return; }
    if (file.size > 40 * 1048576) { fail(new Error("That picture is too big. Pick one under 40 MB.")); return; }
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1920 / img.naturalWidth, 1200 / img.naturalHeight), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let data = c.toDataURL("image/jpeg", 0.86); if (data.length > 1.6e6) data = c.toDataURL("image/jpeg", 0.7);
      try { NX.setData("wall-custom", data); if (NX.prefs().wallAuto) NX.setPref("wallAuto", ""); NX.setPref("wallpaper", "custom"); NX.toast("Your picture is your background now."); done(); } catch (e) { fail(new Error("There isn't room to keep that picture. Try a smaller one.")); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("That picture couldn't be opened.")); };
    img.src = url;
  });
  NX.timeZones = ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "America/Toronto", "America/Vancouver", "America/Mexico_City", "America/Bogota", "America/Lima", "America/Sao_Paulo", "America/Argentina/Buenos_Aires", "America/Santiago", "Europe/London", "Europe/Dublin", "Europe/Lisbon", "Europe/Paris", "Europe/Berlin", "Europe/Madrid", "Europe/Rome", "Europe/Amsterdam", "Europe/Stockholm", "Europe/Warsaw", "Europe/Athens", "Europe/Istanbul", "Europe/Moscow", "Africa/Cairo", "Africa/Lagos", "Africa/Nairobi", "Africa/Johannesburg", "Asia/Dubai", "Asia/Karachi", "Asia/Kolkata", "Asia/Dhaka", "Asia/Bangkok", "Asia/Jakarta", "Asia/Shanghai", "Asia/Hong_Kong", "Asia/Singapore", "Asia/Manila", "Asia/Seoul", "Asia/Tokyo", "Australia/Perth", "Australia/Sydney", "Pacific/Auckland", "UTC"];
  // Settings > System > Energy recommendations: each one can be applied by itself, or all at once
  NX.energyTips = () => { const p = NX.prefs(), scr = p.screenOffMin == null ? (NX.native ? 10 : 0) : +p.screenOffMin, livingOn = p.living === true || (p.living !== false && !NX.softGPU);
    return [
      ["screen", "Turn off my screen after 5 minutes", "The screen uses the most power", scr > 0 && scr <= 5, () => NX.setPref("screenOffMin", 5)],
      ["sleep", "Put my device to sleep after 15 minutes", "When nobody uses it", +p.sleepMin > 0 && +p.sleepMin <= 15, () => NX.setPref("sleepMin", 15)],
      ["dark", "Use dark mode", "Dark colors use less power on many screens", p.theme === "dark" && !p.themeAuto, () => { NX.setPref("themeAuto", false); NX.setPref("theme", "dark"); }],
      ["bright", "Set the screen brightness to 70%", "Bright screens use more power", +p.brightness <= 70, () => NX.setPref("brightness", 70)],
      ["saver", "Turn off the screen saver", "It keeps the screen on when it could turn off", !p.scrSaver || p.scrSaver === "off", () => NX.setPref("scrSaver", "off")],
      ["living", "Turn off the living background", "Twinkling stars keep the graphics chip busy", !livingOn, () => NX.setPref("living", false)],
      ["auto", "Turn on Battery saver by itself" + ((NX.saverAt ? NX.saverAt() : 20) === 100 ? "" : " at " + (NX.saverAt ? NX.saverAt() : 20) + "%"), "On a laptop", p.saverAuto !== false, () => NX.setPref("saverAuto", true)],
    ]; };
  NX.settingsWords = { system: "bring back lost deleted things yesterday earlier day copy of my data history undo recover contacts calendar notes reminders cleanup recommendations large files big files old downloads free up space battery usage by app which apps use the most battery power usage app history processor time microphone mic input volume test microphone too quiet energy recommendations save power battery life clean up downloads old files delete downloads recovery reset settings restore defaults factory go back earlier version resolution refresh rate hz hertz orientation portrait landscape rotate screen size lid close laptop graphics chip gpu hardware acceleration smoother disks and volumes disk management partitions format usb drive power mode best performance balanced best power efficiency faster fan rename this pc device name computer name turn off screen after sleep after idle power timeout volume mixer app volume per app screen time usage how long display brightness night light schedule screen tv hdmi sound volume speakers storage space disk usb full clean up cleanup temporary files cache clipboard history power battery saver", devices: "capitalize capital letters sentence auto capitalization double space period full stop smart quotes curly quotes dashes em dash typing autocorrect keyboard repeat delay repeat rate key repeat speed hold a key gestures swipe three fingers four fingers multi-finger touchpad gestures bluetooth mouse pointer speed primary mouse button left handed left-handed swap buttons headphones keyboard text replacements shortcuts autocorrect abbreviations", network: "wifi wi-fi internet airplane network troubleshoot fix driver hidden known forget share wifi password show wifi password security key qr code guests join password hotspot share qr code phone metered data usage limit dns server family safe filter adult block cloudflare google quad9", personal: "multitasking snap layouts maximize button hover top of the screen lock screen message if found message when locked contact info lost computer snap windows snapping drag to edge aero snap snap layouts turn off snap double-click title bar double click a title bar click wallpaper reveal desktop click background show desktop start layout more pins more recommendations recommended background slideshow slide show spotlight picture of the day daily photo wallpaper changes by itself shuffle layout mac menu bar dock windows taskbar stage focus windows cards auto-hide hide taskbar desktop widgets clock up next hot corners quick search magnify grow taskbar icons shake pointer background wallpaper every day daily dark light auto mode night color accent taskbar transparency theme", apps: "uninstall installed apps remove windows programs add or remove programs version size", accounts: "require sign in after sleep ask me to sign in again when the computer wakes up lock after sleep password pin sign-in options windows hello name account user", time: "announce the time say the time out loud speak the time chime on the hour sync now time server clock wrong set time automatically ntp clock 24-hour time zone language keyboards add a keyboard other keyboards input language type in another language switch keyboard alt shift", access: "do not disturb automatically when playing a game quiet while gaming duplicating your display presenting projector present presentation mode notifications from apps websites priority notifications allow during do not disturb important apps turn off notifications block site notifications do not disturb quiet hours text suggestions word suggestions predict words learn words forget words touch keyboard accessibility filter keys slow keys bounce keys shaking hands tremor repeated keys voice access voice control control by voice talk to the computer hands free speech commands mouse keys number pad numpad move pointer with keyboard live captions subtitles hard of hearing deaf swear words profanity voice typing dictation speech to text talk to type microphone easier reading dyslexia letter spacing line spacing caption style subtitles captions contrast themes aquatic desert dusk night sky high contrast hover text big words read small mono audio one ear left right notifications messages how long dismiss on-screen keyboard touch keyboard osk sticky keys one hand modifier narrator screen reader read aloud speak voice blind color blind colour blindness deuteranopia protanopia tritanopia red green blue yellow find my pointer locate mouse keyboard shortcuts keys toggle keys caps lock sound num lock filter keys bounce keys repeated keys tremor focus outline flash alerts hearing deaf zoom window text size font bigger words contrast high contrast magnifier zoom bigger screen animations scrollbars color filters grayscale invert large mouse pointer cursor bigger", privacy: "privacy weather location recent files", update: "pause updates resume active hours don't restart when updates install update version", about: "about pc kernel memory processor specifications" };
  // a row that goes to another page, with an arrow (like Windows 11)
  const link = (icon, title, sub, to) => `<button class="s-row s-link" data-p="${to}">${icon ? `<span class="s-ri" data-ri="${icon}">${NX.icon(icon, 18)}</span>` : ""}<span class="s-rt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</span><span class="s-rc">${NX.icon("chevron", 14)}</span></button>`;
  const row = (icon, title, sub, ctrl) => `<div class="s-row">${icon ? `<span class="s-ri" data-ri="${icon}">${NX.icon(icon, 18)}</span>` : ""}<div class="s-rt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</div><div class="s-rc">${ctrl || ""}</div></div>`;
  // the PC's name (Settings > System > Rename this PC), the same for everyone on this computer
  NX.pcName = () => { const n = NX.get("pc-name", ""); return typeof n === "string" && n.trim() ? n : "Nebulux PC"; };
  const toggle = (key, on) => `<label class="tg"><input type="checkbox" data-pref="${key}" ${on ? "checked" : ""}><i></i><span>${on ? "On" : "Off"}</span></label>`;
  const slider = (key, v, min, max) => `<input type="range" class="sl" data-pref="${key}" min="${min}" max="${max}" value="${v}">`;

  NX.apps.settings = { name: "Settings", icon: "settings", builtIn: true, w: 980, h: 640, minW: 420, minH: 360, desc: "Change how Nebulux OS looks and works.",
    open(body, win, opts) {
      let page = opts.page || "home", q = "", qRaw = ""; // qRaw keeps the spaces you type
      body.classList.add("settings");
      // Ctrl + F or Ctrl + E: straight to "Find a setting"
      body.addEventListener("keydown", (e) => { if ((NX.ctrl(e)) && !e.shiftKey && !e.altKey && /^[fe]$/i.test(e.key)) { const s = body.querySelector(".s-search input"); if (s) { e.preventDefault(); e.stopPropagation(); s.focus(); s.select(); } return; }
        // 5.1: just start typing: it goes into "Find a setting"
        if (e.key.length === 1 && e.key.trim() && !NX.ctrl(e) && !e.altKey && !NX.nxKey(e) && !e.target.closest("input,select,textarea,[contenteditable=true],.nx-ask")) { const s = body.querySelector(".s-search input"); if (s && s.getClientRects().length) { e.preventDefault(); s.focus(); s.setRangeText(e.key, s.value.length, s.value.length, "end"); s.dispatchEvent(new Event("input", { bubbles: true })); } } });
      // on phones and in small windows the pages are a strip: the one you're on stays in view
      const seeNav = () => { const n = body.querySelector(".s-side nav"), c = n && n.querySelector(".s-nav.on"); if (!c || n.scrollWidth <= n.clientWidth + 1) return; const a = n.getBoundingClientRect(), z = c.getBoundingClientRect(); n.scrollLeft += z.left - a.left - (a.width - z.width) / 2; };
      { let w0 = 0; new ResizeObserver(() => { const w = body.clientWidth; if (w !== w0) { w0 = w; seeNav(); } }).observe(body); }
      let drawnPage = null; // 5.0.0: redrawing the same page keeps its scroll place (Apply, Reset, Clear...)
      // 5.0.9: Back and Forward, like Settings on Windows and macOS: the arrow next to the page's name, Alt + Left and
      // Alt + Right, and the mouse's side buttons
      const hist = [], fwd = [];
      const go = (to) => { if (!to || to === page) return; hist.push(page); if (hist.length > 40) hist.shift(); fwd.length = 0; page = to; };
      const step = (back) => { const from = back ? hist : fwd, to = back ? fwd : hist; if (!from.length) return false; to.push(page); page = from.pop(); q = ""; qRaw = ""; draw(); const m = body.querySelector(".s-main"); if (m) m.scrollTop = 0; return true; };
      win.goBack = () => step(true); win.goForward = () => step(false); // Alt + Left / Right and the keyboard's Back key (keys.js)
      // 5.0.9: Recently changed on Home: the last settings you changed, to find one again (or put it back)
      const noteChange = (el) => {
        if (!NX.me || !el || page === "home") return; const r = el.closest && el.closest(".s-main .s-row"); if (!r || r.classList.contains("s-link")) return;
        const b = r.querySelector(".s-rt b"), t = b && b.textContent.trim(); if (!t || t.length > 80) return;
        const ri = r.querySelector(".s-ri"), L = (NX.data("set-recent", []) || []).filter((x) => x && !(x.t === t && x.p === page));
        L.unshift({ t, p: page, i: (ri && ri.dataset.ri) || "settings", at: Date.now() }); NX.setData("set-recent", L.slice(0, 6));
      };
      body.addEventListener("change", (e) => noteChange(e.target), true);
      body.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest(".s-main .s-row .seg button"); if (b) noteChange(b); }, true);
      // 5.0.9: Find a setting finds the settings themselves too, not only their pages: every setting on every page with
      // its name, what it says and the part of the page it's in (made the first time you search in this window)
      let rowIndex = null;
      const settingsIndex = () => {
        if (rowIndex) return rowIndex;
        const p = NX.prefs(), me = NX.me, out = [], tpl = document.createElement("template");
        for (const pg of PAGES) {
          if (pg.id === "home") continue;
          try { tpl.innerHTML = pageHTML(pg.id, p, me); } catch (e) { continue; }
          let sec = "";
          tpl.content.querySelectorAll("h3, .s-row:not(.s-link), .s-hwt, .s-card > .s-rt, .s-card > button.btn[id], #s-res, #s-shellgpu, #s-appgpu, #s-mic").forEach((el) => {
            if (el.tagName === "H3") { sec = el.textContent.trim(); return; }
            if (el.tagName === "BUTTON") { const title = el.textContent.trim().replace(/\s+/g, " "); if (title && title.length < 40 && !out.some((x) => x.page === pg.id && x.title === title)) out.push({ page: pg.id, title, sub: "", sec, icon: (PAGES.find((x) => x.id === pg.id) || {}).icon || "settings" }); return; }
            if (el.id) { for (const [title, sub] of LATE[el.id] || []) if (!out.some((x) => x.page === pg.id && x.title === title)) out.push({ page: pg.id, title, sub, sec, icon: el.id === "s-mic" ? "mic" : "display" }); return; }
            const t = el.querySelector(".s-rt b, b"), title = t ? t.textContent.trim().replace(/\s+/g, " ") : "";
            if (!title || title.length > 60 || out.some((x) => x.page === pg.id && x.title === title)) return;
            const sm = el.querySelector(".s-rt small"), ri = el.querySelector("[data-ri]");
            out.push({ page: pg.id, title, sub: sm ? sm.textContent.trim().replace(/\s+/g, " ") : "", sec, icon: ri ? ri.dataset.ri : (PAGES.find((x) => x.id === pg.id) || {}).icon || "settings" });
          });
        }
        tpl.innerHTML = "";
        return (rowIndex = out);
      };
      // settings that are filled in a moment after the page opens (they ask the computer first), so they can be found too
      const LATE = {
        "s-res": [["Display resolution", "How sharp things look. The recommended size fits this screen best"], ["Refresh rate", "How many times a second the picture changes. Higher is smoother"], ["Display orientation", "Turn the picture, for a screen standing on its side"]],
        "s-shellgpu": [["Use the graphics chip for Nebulux OS", "Smoother windows, menus and see-through effects"]],
        "s-appgpu": [["Use the graphics chip for apps", "Makes videos and games in apps smooth"]],
        "s-mic": [["Microphone", "Which microphone to use"], ["Input volume", "How loud the microphone is"], ["Mute the microphone", ""], ["Test your microphone", "Speak and watch the bar move"]],
      };
      // other words people use for the same thing (font size finds Text size, mouse speed finds Mouse pointer speed)
      const SYN = { font: "text", text: "font", fonts: "text", mouse: "pointer", pointer: "mouse cursor", cursor: "pointer", wallpaper: "background", wallpapers: "background", background: "wallpaper", gpu: "graphics", graphics: "gpu", wifi: "wi-fi", sound: "volume audio", volume: "sound", audio: "sound", screen: "display", display: "screen", monitor: "display screen", password: "pin", keyboard: "keys key", battery: "power", power: "battery", storage: "space disk", disk: "storage drive", colour: "color", colours: "color", alerts: "notifications", notifications: "alerts", mic: "microphone", microphone: "mic", bigger: "size", larger: "size", speed: "fast slow" };
      const wordAt = (txt, x) => new RegExp("(^|[^a-z])" + x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(txt); // a whole word (or the start of one), so pin doesn't find typing
      const has = (txt, w) => txt.includes(w) || (w.length > 3 && w.endsWith("s") && wordAt(txt, w.slice(0, -1))) || (SYN[w] || "").split(" ").some((x) => x && wordAt(txt, x));
      const findSettings = (qq) => {
        const ql = String(qq || "").trim().toLowerCase(), words = ql.split(/\s+/).filter((w) => w && !STOP.has(w));
        if (ql.length < 2 || !words.length) return [];
        return settingsIndex().map((r) => {
          const t = r.title.toLowerCase(), all = (r.title + " " + r.sub + " " + r.sec).toLowerCase();
          const s = t.startsWith(ql) ? 0 : t.includes(ql) ? 1 : words.every((w) => has(t, w)) ? 2 : all.includes(ql) ? 3 : words.every((w) => has(all, w)) ? 4 : words.every((w) => has(t, w) || NX.nearWord(w, t)) ? 5 : words.every((w) => has(all, w) || NX.nearWord(w, all)) ? 6 : 9;
          return [r, s, words.filter((w) => has(t, w)).length];
        }).filter((x) => x[1] < 9).sort((a, b) => a[1] - b[1] || b[2] - a[2]).filter((x, i, L) => x[1] < 5 || L[0][1] >= 5).map((x) => x[0]); // (typo matches only when nothing matches as typed)
      };
      let hits = [];
      const mark = (s, ql) => { const i = ql ? s.toLowerCase().indexOf(ql) : -1; return i < 0 ? NX.esc(s) : NX.esc(s.slice(0, i)) + "<mark>" + NX.esc(s.slice(i, i + ql.length)) + "</mark>" + NX.esc(s.slice(i + ql.length)); };
      const draw = () => {
        if (!PAGES.some((x) => x.id === page)) page = "home";
        const was = body.querySelector(".s-main"), keepY = was && drawnPage === page ? was.scrollTop : 0; // a page that doesn't exist (an old link, a typo) opens Home instead of failing
        const p = NX.prefs(), me = NX.me;
        hits = q ? findSettings(q).slice(0, 8) : [];
        const nav = (q ? NX.settingsFind(PAGES.filter((x) => !x.under), q) : PAGES.filter((x) => !x.under)).map((x) => `<button class="s-nav ${x.id === page || (PAGES.find((y) => y.id === page) || {}).under === x.id ? "on" : ""}" data-p="${x.id}"><span class="s-ri s-ni" data-ri="${x.icon}">${NX.icon(x.icon, 15)}</span><span>${x.name}</span></button>`).join("");
        body.innerHTML = `<aside class="s-side"><div class="s-me" data-p="accounts">${NX.avatar(me, "av")}<span><b>${NX.esc(me.name)}</b><small>Local account</small></span></div>
          <label class="s-search">${NX.icon("search", 16)}<input placeholder="Find a setting" value="${NX.esc(qRaw)}" aria-label="Find a setting"></label><nav>${nav || (hits.length ? "" : `<p class="s-none">No settings match.</p>`)}</nav>${hits.length ? `<div class="s-sugg" role="group" aria-label="Settings that match"><p class="s-sgh">Settings</p>${hits.map((r, i) => `<button class="s-sg" data-sg="${i}"><span class="s-ri s-ni" data-ri="${r.icon}">${NX.icon(r.icon, 15)}</span><span><b>${mark(r.title, q)}</b><small>${NX.esc((PAGES.find((x) => x.id === r.page) || {}).name || "")}${r.sec && r.sec !== r.title ? " \u203a " + NX.esc(r.sec) : ""}</small></span></button>`).join("")}</div>` : ""}</aside>
          <section class="s-main"><h1>${hist.length ? `<button class="s-back" data-back aria-label="Back" title="Back (Alt + Left)"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M13 8H3.6M7.6 3.4 3 8l4.6 4.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : ""}${(() => { const pg = PAGES.find((x) => x.id === page); return pg.under ? `<button class="s-crumb" data-p="${pg.under}">${PAGES.find((x) => x.id === pg.under).name}</button><span class="s-crumbsep">${NX.icon("chevron", 14)}</span>${pg.name}` : pg.name; })()}</h1>${pageHTML(page, p, me)}${related(page)}</section>`;
        if (keepY) body.querySelector(".s-main").scrollTop = keepY; drawnPage = page; wire(); parts();
        seeNav();
      };
      // 5.0.9: the parts of a long page (System has Display, Sound, Power, Storage...) are listed under its name in the
      // sidebar: click one to go straight there, and the one you're reading is marked as you scroll
      // 5.0.9: Related settings at the bottom of a page, like Windows: other pages (and the part of them) that go with this one
      const RELATED = {
        system: [["bell", "Notifications", "Do not disturb, and when it comes on by itself", "access", "Interaction"], ["brush", "Background and colors", "Wallpaper, dark or light, accent color", "personal", "Colors"], ["access", "Accessibility", "Text size, contrast and Narrator", "access", "Vision"], ["bt", "Bluetooth & devices", "Mouse, keyboard and printers", "devices"], ["info", "About", "Device specifications and the name of this PC", "about"]],
        devices: [["sound", "Sound", "Volume, and which speakers or headphones play", "system", "Sound"], ["keyboard", "Accessibility keyboard", "Sticky keys, Filter keys and more", "access", "Keyboard"], ["time", "What keys do", "Caps Lock and other keys", "time", "What keys do"]],
        network: [["bt", "Bluetooth", "Phones, headphones and other devices", "devices", "Bluetooth"], ["shield", "Privacy & security", "App permissions and security", "privacy"], ["restart", "Nebulux Update", "Updates come over the internet", "update"]],
        personal: [["sun", "Display", "Brightness, night light and scale", "system", "Display"], ["access", "Contrast and text size", "Make things easier to see", "access", "Vision"], ["apps", "Default apps", "Which app opens each kind of file", "apps", "Default apps"]],
        apps: [["display", "Storage", "Free up space", "system", "Storage"], ["shield", "App permissions", "Camera, microphone and location", "privacy", "App permissions"], ["restart", "Nebulux Update", "Updates for Nebulux OS and its apps", "update"]],
        accounts: [["shield", "Privacy & security", "App permissions and activity", "privacy"], ["backup", "Back up", "Copy your files to a USB drive", "system", "Back up"]],
        gaming: [["sun", "Power mode", "Best performance, balanced or power saving", "system", "Power"], ["bell", "Notifications", "Do not disturb and when it comes on by itself", "access", "Interaction"], ["sound", "Sound", "Volume, and which speakers or headphones play", "system", "Sound"]],
        time: [["keyboard", "Keyboard", "Typing and keyboard settings", "devices", "Keyboard"], ["access", "Voice typing", "Speak instead of typing", "access", "Voice typing"]],
        access: [["sun", "Display", "Brightness, night light and scale", "system", "Display"], ["mouse", "Mouse", "Pointer speed and buttons", "devices", "Mouse"], ["brush", "Colors", "Dark or light, accent color", "personal", "Colors"]],
        privacy: [["user", "Sign-in options", "Your password", "accounts", "Sign-in options"], ["apps", "Installed apps", "What is on this computer", "apps", "Installed apps"], ["restart", "Nebulux Update", "Security updates", "update"]],
        update: [["restart", "Recovery", "Reset settings and restore points", "system", "Recovery"], ["backup", "Back up", "Copy your files to a USB drive", "system", "Back up"], ["info", "About", "Which version this is", "about"]],
        about: [["restart", "Nebulux Update", "Check for updates", "update"], ["display", "Storage", "How much space is left", "system", "Storage"]],
      };
      const agoTxt = (t) => { const m = Math.round((Date.now() - t) / 60000), h = Math.round(m / 60), d = Math.round(m / 1440); return m < 1 ? "Just now" : m < 60 ? m + (m === 1 ? " minute ago" : " minutes ago") : h < 24 ? h + (h === 1 ? " hour ago" : " hours ago") : d === 1 ? "Yesterday" : d + " days ago"; };
      const recentHTML = () => { const L = (NX.data("set-recent", []) || []).filter((x) => x && x.t && PAGES.some((y) => y.id === x.p)).slice(0, 4); if (!L.length) return "";
        return `<h3>Recently changed</h3>${L.map((x) => `<button class="s-row s-link s-recent" data-p="${NX.esc(x.p)}" data-find="${NX.esc(x.t)}"><span class="s-ri" data-ri="${NX.esc(x.i)}">${NX.icon(x.i, 18)}</span><span class="s-rt"><b>${NX.esc(x.t)}</b><small>${NX.esc((PAGES.find((y) => y.id === x.p) || {}).name || "")} \u00b7 ${agoTxt(x.at)}</small></span><span class="s-rc">${NX.icon("chevron", 14)}</span></button>`).join("")}`; };
      const related = (pg) => { const L = RELATED[pg]; if (!L) return ""; return `<h3 class="s-relh">Related settings</h3><div class="s-rel">${L.map(([ic, t, s, to, f]) => `<button class="s-row s-link" data-p="${to}"${f ? ` data-find="${NX.esc(f)}"` : ""}><span class="s-ri" data-ri="${ic}">${NX.icon(ic, 18)}</span><span class="s-rt"><b>${NX.esc(t)}</b>${s ? `<small>${NX.esc(s)}</small>` : ""}</span><span class="s-rc">${NX.icon("chevron", 14)}</span></button>`).join("")}</div>`; };
      function parts() {
        const on = body.querySelector(".s-side .s-nav.on"), main = body.querySelector(".s-main"); if (!on || !main || q || page === "home") return; // (Home has its own cards, not parts)
        const seen = new Set(), hs = [...main.querySelectorAll("h3:not(.s-relh)")].filter((h) => { const t = h.textContent.trim(); if (!t || seen.has(t) || !h.offsetParent) return false; seen.add(t); return true; });
        if (hs.length < 3) return;
        on.insertAdjacentHTML("afterend", `<div class="s-pts" role="group" aria-label="On this page">${hs.map((h, i) => `<button class="s-pt" data-sec="${i}">${NX.esc(h.textContent.trim())}</button>`).join("")}</div>`);
        const subs = [...body.querySelectorAll(".s-side .s-pt")];
        subs.forEach((b) => (b.onclick = () => { const h = hs[+b.dataset.sec]; if (!h) return; toTop(h, main); spy(); hold(h, toTop); }));
        let raf = 0;
        const spy = () => { raf = 0; const top = main.getBoundingClientRect().top; let cur = 0; hs.forEach((h, i) => { if (h.getBoundingClientRect().top - top <= 96) cur = i; }); if (main.scrollTop + main.clientHeight >= main.scrollHeight - 4) cur = hs.length - 1; subs.forEach((b, i) => b.classList.toggle("on", i === cur)); };
        main.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(spy); }, { passive: true }); spy();
      }
      function pageHTML(pg, p, me) {
        if (pg === "home") {
          const net = NX.online(), bt = p.bt && !p.airplane;
          return `<div class="s-homegrid">
            <button class="s-hcard s-hme" data-p="accounts">${NX.avatar(me, "av big")}<span><b>${NX.esc(me.name)}</b><small>Local account</small><em>Manage your account ${NX.icon("chevron", 11)}</em></span></button>
            <button class="s-hcard s-hpc" data-p="about"><img src="${NX.wallpaperURL(p.wallpaper)}" alt=""><span><b>${NX.esc(NX.pcName())}</b><small>Nebulux OS ${NX.version}</small><em>About this PC ${NX.icon("chevron", 11)}</em></span></button>
            <button class="s-hcard" data-p="network"><span class="s-hic" data-on="${net ? 1 : ""}">${NX.icon(net ? "wifi" : "wifioff", 24)}</span><span><b>${net ? "Connected" : "Not connected"}</b><small>Network & internet</small></span></button>
            <button class="s-hcard" data-p="devices"><span class="s-hic" data-on="${bt ? 1 : ""}">${NX.icon("bt", 24)}</span><span><b>Bluetooth ${bt ? "on" : "off"}</b><small>Bluetooth & devices</small></span></button>
          </div>
          ${recentHTML()}<h3>Recommended settings</h3>${link("sun", "Display", "Brightness, night light, screens and TV", "system")}${link("volume", "Sound", "Volume, and where sound plays", "system")}${link("brush", "Background", "Wallpapers, colors and dark or light", "personal")}${link("mouse", "Mouse", "Pointer speed", "devices")}${link("access", "Accessibility", "Animations and how things look", "access")}
          <h3>Personalize your device</h3><div class="s-themes s-hthemes">${(NX.looks40 || []).map((t, i) => `<button class="s-theme ${NX.lookOn40(t) ? "on" : ""}" data-look="${i}" aria-label="${t.name}"><span class="s-th-pic" style="background-image:url(${NX.wallpaperURL(t.wall, 192, 108)})"><i class="s-th-win ${t.theme}" style="--c:${t.accent}"><b></b><b></b></i></span><span class="s-th-n"><i style="background:${t.accent}"></i>${t.name}</span></button>`).join("")}</div><div class="s-walls s-hwalls">${NX.wallpapers.map((w, i) => `<button class="s-wall ${i === p.wallpaper ? "on" : ""}" data-wall="${i}" title="${w.name}" aria-label="${w.name}"><img src="${NX.wallpaperURL(i)}" alt=""></button>`).join("")}</div>
          ${row("contrast", "Choose your mode", "Dark or light windows and menus, or Auto: light from 7 AM, dark from 7 PM", `<div class="seg"><button data-theme="dark" class="${!p.themeAuto && p.theme === "dark" ? "on" : ""}">Dark</button><button data-theme="light" class="${!p.themeAuto && p.theme === "light" ? "on" : ""}">Light</button><button data-theme="auto" class="${p.themeAuto ? "on" : ""}" title="Light during the day, dark at night">Auto</button></div>`)}`;
        }
        if (pg === "access") return `${NX.native ? `<h3>Voice typing</h3>${row("mic", "Voice typing", "Press Nebulux + H in any text box and speak. Say period, comma, question mark or new line for those. It all stays on this computer", `<button class="btn" data-vtstart>Try it in Notepad</button>`)}${row("cc", "Live captions", "Text for what is said in videos, calls and anything else the computer plays. Nebulux + Ctrl + L turns them on and off", toggle("_lc", !!(NX.liveCaptions && NX.liveCaptions.isOn())))}${row("cc", "Hide swear words", "In Live captions and voice typing", toggle("captionsClean", p.captionsClean !== false))}<h3>Voice access</h3>${row("mic", "Voice access", "Use the computer by talking: open apps, click, scroll, type and more. Say \"what can I say\" to hear how. Nebulux + Ctrl + S turns it on and off", toggle("_va", !!(NX.voiceAccess && NX.voiceAccess.isOn())))}${row("mic", "Start voice access when I sign in", "", toggle("vaAuto", !!p.vaAuto))}` : ""}<h3>Narrator</h3>${row("volume", "Narrator", "Reads out loud what the keyboard or mouse is on, windows that open and messages. Ctrl + Nebulux + Enter turns it off", toggle("narrator", !!p.narrator))}${row("time", "Narrator speed", "How fast Narrator talks", `<select class="s-sel" data-nrate aria-label="Narrator speed">${[[0.75, "Slow"], [1, "Normal"], [1.3, "Fast"], [1.7, "Very fast"]].map(([v, t]) => `<option value="${v}" ${(+p.narratorRate || 1) === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}<h3>Keyboard</h3>${NX.native ? `<div id="s-mkeys"></div>` : ""}${row("keyboard", "Keyboard shortcuts", "Every shortcut in one list. Press Ctrl + / any time", `<button class="btn" data-keys="1">See them</button>`)}${row("keyboard", "On-screen keyboard", "Type with the mouse or a finger. Ctrl + Nebulux + O shows or hides it", `<button class="btn" data-osk="1">Show it</button>`)}${row("keyboard", "Touch keyboard", "Show the on-screen keyboard when you tap a text box with your finger", toggle("oskTouch", NX.oskTouchOn ? NX.oskTouchOn() : !!p.oskTouch))}${row("keyboard", "Text suggestions", "The on-screen keyboard shows words to finish what you're typing, and learns the words you use. They stay on this computer.", toggle("textSug", p.textSug !== false))}${NX.words && NX.words.count() ? row("delete", "Forget the words I've typed", NX.words.count() + " learned word" + (NX.words.count() === 1 ? "" : "s"), `<button class="btn" id="s-forgetw">Forget them</button>`) : ""}${row("keyboard", "Sticky Keys", "Press Ctrl, Alt, Shift or Nebulux, then the next key, instead of holding them together. Pressing Shift five times offers this too", toggle("stickyKeys", !!p.stickyKeys))}${row("keyboard", "Toggle Keys", "A high sound when Caps Lock, Num Lock or Scroll Lock turns on, and a low one when it turns off", toggle("toggleKeys", !!p.toggleKeys))}${row("keyboard", "Filter Keys", "Ignore a key pressed again by accident: the same key twice within half a second counts once", toggle("filterKeys", !!p.filterKeys))}${row("eye", "Bold focus outline", "A thick, bright outline around whatever the keyboard is on", toggle("bigfocus", !!p.bigfocus))}${row("zoomin", "Zoom a window", "Ctrl + Plus and Ctrl + Minus, or Ctrl + the mouse wheel, make one window bigger or smaller", `<span class="s-note">Ctrl + 0 goes back</span>`)}<h3>Hearing</h3>${row("volume", "Mono audio", "Mix the left and right sound together, so you hear everything in either ear", toggle("monoAudio", !!p.monoAudio))}${row("fvideo", "Caption style", "How captions look in Media Player", `<select class="s-sel" data-capst aria-label="Caption style">${[["default", "Default"], ["large", "Large white on black"], ["yellow", "Yellow on black"], ["outline", "White with an outline"]].map(([v, t]) => `<option value="${v}" ${(p.captionStyle || "default") === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${row("bell", "Show messages for", "How long messages stay in the corner before they go (they stay while the pointer is on them)", `<select class="s-sel" data-tsecs aria-label="Show messages for">${[[3.2, "3 seconds"], [7, "7 seconds"], [15, "15 seconds"], [30, "30 seconds"], [60, "1 minute"]].map(([v, t]) => `<option value="${v}" ${(+p.toastSecs || 3.2) === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${row("bell", "Flash the screen for alerts", "The screen flashes when an alarm, timer or alert sound plays", toggle("flashAlerts", !!p.flashAlerts))}<h3>Vision</h3>${row("contrast", "Contrast themes", "Strong, solid colors that make text and buttons easier to see", `<select class="s-sel" data-ctheme aria-label="Contrast theme">${[["none", "None"], ["aquatic", "Aquatic"], ["desert", "Desert"], ["dusk", "Dusk"], ["night", "Night sky"]].map(([v, t]) => `<option value="${v}" ${(p.contrastTheme || "none") === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${row("ftext", "Easier reading", "More space between letters, words and lines in apps, which helps with dyslexia", toggle("readSpace", !!p.readSpace))}${row("zoomin", "Text size", "Bigger words and buttons in Nebulux apps", `<div class="seg">${[[100, "100%"], [110, "110%"], [125, "125%"], [150, "150%"]].map(([v, t]) => `<button data-tsz="${v}" class="${(+p.textSize || 100) === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}${row("contrast", "Transparency effects", "See-through, frosted windows and taskbar", toggle("transparency", NX.fx()))}${row("time", "Animation effects", "Windows, menus and pop-ups glide in and out", toggle("anim", p.anim !== false))}${row("eye", "Always show scrollbars", "Thicker scroll bars that are easier to grab", toggle("bigscroll", !!p.bigscroll))}${row("zoomin", "Magnifier", "Nebulux + Plus zooms in around the pointer, Nebulux + Minus zooms out, Nebulux + Esc stops", `<button class="btn" data-magon="1">Zoom in</button>`)}${row("contrast", "Increase contrast", "Stronger outlines and brighter text that are easier to read", toggle("contrast", !!p.contrast))}${row("mouse", "Large mouse pointer", "A bigger arrow and hand that are easier to see", toggle("bigcursor", !!p.bigcursor))}${row("mouse", "Pointer color", "White, black, or your accent color", `<div class="s-pcols">${[["white", "White", "#fff"], ["black", "Black", "#111"], ["accent", "Accent color", "var(--accent)"]].map(([v, t, c]) => `<button data-pcol="${v}" class="${(p.pointerColor || "white") === v ? "on" : ""}" title="${t}" aria-label="${t}"><svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path d="M6 3l0 36 9-9 6 14 6-3-6-13 13 0z" fill="${c}" stroke="${v === "black" ? "#fff" : "#000"}" stroke-width="2.5" stroke-linejoin="round"/></svg></button>`).join("")}</div>`)}${row("contrast", "Color filters", "Grayscale, inverted, or colors shifted so red-green or blue-yellow differences are easier to tell apart", `<select class="s-sel" data-cfsel aria-label="Color filter">${[["none", "Off"], ["gray", "Grayscale"], ["invert", "Inverted"], ["deutan", "Red-green (green weak, deuteranopia)"], ["protan", "Red-green (red weak, protanopia)"], ["tritan", "Blue-yellow (tritanopia)"]].map(([v, t]) => `<option value="${v}" ${(p.colorFilter || "none") === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${row("zoomin", "Hover Text", "Hold Alt to see the words under the pointer in big letters", toggle("hoverText", !!p.hoverText))}${row("mouse", "Find my pointer", "Press and let go of Ctrl to show where the mouse pointer is", toggle("findPointer", !!p.findPointer))}${row("ftext", "Text cursor indicator", "A colored mark above and below the text cursor, so it's easy to find when you type", toggle("caretInd", !!p.caretInd))}${row("ftext", "Text cursor indicator color", "Pick a color that stands out for you", `<div class="s-pcols s-ccols">${[["accent", "Accent color", "var(--accent)"], ["#b03cff", "Purple", "#b03cff"], ["#ff3d7f", "Pink", "#ff3d7f"], ["#2fd36a", "Green", "#2fd36a"], ["#ffb300", "Yellow", "#ffb300"], ["#1fb6ff", "Blue", "#1fb6ff"]].map(([v, t, c]) => `<button data-ccol="${v}" class="${(p.caretColor || "accent") === v ? "on" : ""}" title="${t}" aria-label="${t}"><i style="background:${c}"></i></button>`).join("")}</div>`)}${row("ftext", "Text cursor thickness", "How wide the text cursor is when you type", `<span class="s-slab">Thin</span>${slider("caretSize", +p.caretSize || 1, 1, 6)}<span class="s-slab">Thick</span>`)}
          <h3>Interaction</h3>${link("mouse", "Mouse", "Pointer speed", "devices")}${row("bell", "Do not disturb", "Notifications wait quietly in the notification center", toggle("dnd", !!p.dnd))}${row("time", "Do not disturb on a schedule", p.dndSched ? "On from " + NX.esc(p.dndFrom || "22:00") + " to " + NX.esc(p.dndTo || "07:00") : "Turns Do not disturb on and off by itself, like at night", toggle("dndSched", !!p.dndSched))}${row("play", "Do not disturb when something is full screen", "Videos, games and apps in full screen aren't interrupted; notifications wait in the notification center", toggle("dndFull", p.dndFull !== false))}${row("pad", "Do not disturb when playing a game", "While a game is the window in front, notifications and time announcements wait in the notification center", toggle("dndGame", p.dndGame !== false))}${row("cast", "Do not disturb when duplicating your display", "While the same picture shows on a TV or projector, like when you present, notifications wait quietly", toggle("dndDup", p.dndDup !== false))}${p.dndSched ? `<div class="s-row s-nsched"><span class="s-ri"></span><div class="s-rt"><b>Quiet hours</b><small>Do not disturb comes on and goes off at these times every day</small></div><div class="s-rc"><label>From <input type="time" data-time="dndFrom" value="${NX.esc(p.dndFrom || "22:00")}"></label><label>To <input type="time" data-time="dndTo" value="${NX.esc(p.dndTo || "07:00")}"></label></div></div>` : ""}${(p.notifySeen || []).length ? `<h3>Notifications from apps and websites</h3><div class="s-card" id="s-noff">${p.notifySeen.map((nm) => { const on = !(p.notifyOff || []).includes(nm), pr = on && (p.notifyPrio || []).includes(nm); return row(/\./.test(nm) ? "globe" : "apps", NX.esc(nm), !on ? "Off: its notifications don't show" : pr ? "Priority: shows messages even during Do not disturb" : "Shows messages, and keeps them in the notification center", `${on ? `<label class="s-prio" title="Show its messages even during Do not disturb"><input type="checkbox" data-nprio="${NX.esc(nm)}" ${pr ? "checked" : ""}><span>Priority</span></label>` : ""}<label class="tg"><input type="checkbox" data-noff="${NX.esc(nm)}" ${on ? "checked" : ""}><i></i><span>${on ? "On" : "Off"}</span></label>`); }).join("")}</div>` : ""}`;
        if (pg === "privacy") { const rf = NX.data("recent-files", []).length;
          return `<div class="s-card"><p class="s-note">Nebulux OS keeps your accounts, passwords, files and settings on this computer (and its USB). It doesn't send anything about you to Nebulux.</p></div>${NX.apps.security ? `<h3>Security</h3>${row("shield", "Nebulux Security", "Virus scans, the firewall and device security", `<button class="btn" id="s-security">Open</button>`)}` : ""}
          <h3>App permissions</h3>${row("globe", "Weather where you are", "Use my location in Widgets and Weather finds your area from your internet address (ipapi.co). Off: type your city instead. The city goes to the weather service (Open-Meteo)", toggle("location", p.location !== false))}
          <h3>Activity</h3>${row("apps", "Show recently added apps", "New apps from the Store show at the top of Recommended in Start", toggle("showadded", p.showadded !== false))}${row("files", "Show recently opened files", "In Start, Widgets and File Explorer", toggle("showrecent", p.showrecent !== false))}${row("tips", "Show suggestions", "Things to try show under Recommended in Start while there's room", toggle("startTips", p.startTips !== false))}${row("trash", "Clear recently opened files", rf ? rf + " files are listed" : "Nothing is listed", `<button class="btn" id="s-clearrecent" ${rf ? "" : "disabled"}>Clear</button>`)}${row("bell", "Tips", "Tips and shortcuts in Widgets", toggle("tips", p.tips !== false))}`; }
        if (pg === "update") return `<div class="s-upd s-upd40"><i class="upd-orb a"></i><i class="upd-orb b"></i><div class="upd-logo"><span class="upd-ring"></span>${NX.icon("logo", 52)}</div><div><b>You're on Nebulux OS ${NX.version}</b><small id="s-updnow">${NX.native ? "Checking for updates..." : "Updates come with the Nebulux OS USB."}</small></div><span class="s-updc" id="s-updc"></span></div>
          <div id="s-updopts"></div><div id="s-updbox"></div><div id="s-updback"></div>
          <h3>What's new in ${NX.version}</h3><div class="s-wn">${NX.whatsNew.map((w, k) => `<div class="wn-item" style="--c:${["#7c5cff", "#22d3ee", "#f472b6", "#34d399", "#f59e0b", "#60a5fa", "#a78bfa", "#fb7185"][k % 8]}"><i class="wn-ic">${NX.icon(["spark", "brush", "apps", "search", "time", "folder", "sun", "bell"][k % 8], 16)}</i><div><b>${NX.esc(w[0])}</b><span>${NX.esc(w[1])}</span></div></div>`).join("")}</div>${(NX.whatsNewBefore || []).length ? `<h3>Earlier updates</h3><div class="s-card">${NX.whatsNewBefore.map((w) => `<p class="s-note"><b>${NX.esc(w[0])}</b><br>${NX.esc(w[1])}</p>`).join("")}</div>` : ""}
          <h3>Update history</h3><div id="s-updhist"></div>
          <h3>Starting fresh</h3><div class="s-card"><p class="s-note">Nebulux OS updates itself. You only need a new .iso from Releases (written with Rufus) for a brand-new USB, or when an update says it needs one.</p></div>`;
        if (pg === "system") return `<div class="s-hero"><img src="${NX.wallpaperURL(p.wallpaper, 320, 180)}" alt=""><div><b>${NX.esc(NX.pcName())}</b><small>Nebulux OS ${NX.version}</small></div><button class="btn s-pcren" data-pcren>Rename this PC</button></div>
          <h3>Display</h3>${row("sun", "Brightness", "Make the screen brighter or dimmer", slider("brightness", p.brightness, 30, 100))}${NX.native ? row("display", "Scale", "Make text, apps and everything bigger or smaller" + (NX.scaleRight ? ". " + NX.scaleRight * 100 + "% is recommended for this screen" : ""), `<div class="seg s-scale">${[["1", "100%"], ["1.25", "125%"], ["1.5", "150%"], ["1.75", "175%"], ["2", "200%"]].map(([v, t]) => `<button data-scale="${v}" class="${String(NX.scale || "1") === v ? "on" : ""}">${t}</button>`).join("")}</div>`) : ""}${NX.native ? `<div id="s-res"></div><div id="s-shellgpu"></div><div id="s-appgpu"></div>` : ""}${row("moon", "Night light", "Warmer colors to help you sleep", toggle("night", p.night))}${row("moon", "Night light strength", "How warm the colors get", slider("nightStr", p.nightStr || 50, 10, 100))}${row("time", "Schedule night light", p.nightSched ? "On from " + NX.esc(p.nightFrom || "21:00") + " to " + NX.esc(p.nightTo || "07:00") : "Turns night light on and off by itself", toggle("nightSched", !!p.nightSched))}${p.nightSched ? `<div class="s-row s-nsched"><span class="s-ri"></span><div class="s-rt"><b>Hours</b><small>Night light comes on and goes off at these times every day</small></div><div class="s-rc"><label>Turn on <input type="time" data-time="nightFrom" value="${NX.esc(p.nightFrom || "21:00")}"></label><label>Turn off <input type="time" data-time="nightTo" value="${NX.esc(p.nightTo || "07:00")}"></label></div></div>` : ""}
          ${screensHTML()}
          <h3>Sound</h3>${row("sound", "Volume", NX.native ? "How loud this computer is" : "How loud the OS sounds are", slider("volume", p.volume, 0, 100))}${row("sound", "Sign-in sound", "A soft chime when you sign in", toggle("signinSound", p.signinSound !== false))}${row("volume", "Play a sound when the volume changes", "A soft click at the new volume, so you hear how loud it is", toggle("volFeedback", !!p.volFeedback))}${row("bell", "Notification sound", "A gentle sound when a notification pops up", toggle("noteSound", !!p.noteSound))}${row("clock", "Alarm sound", "What alarms and timers sound like", `<span class="s-svc"><select class="s-sel" data-atone aria-label="Alarm sound">${[["beep", "Beep"], ["chime", "Chime"], ["bells", "Bells"]].map(([v, t]) => `<option value="${v}" ${(p.alarmTone || "beep") === v ? "selected" : ""}>${t}</option>`).join("")}</select><button class="btn" data-atonepv>Play</button></span>`)}${NX.native ? `<div class="s-card s-mix"><div class="s-bth"><span class="s-hwt">${NX.icon("volume", 20)}<b>Volume mixer</b></span></div><div class="s-mixl"><p class="s-note">Looking for apps playing sound...</p></div></div>` : ""}${NX.native ? `<div class="s-card s-hw"><div class="s-bth"><span class="s-hwt">${NX.icon("volume", 20)}<b>Play sound on</b></span></div><div id="s-alist"><p class="s-note">Checking...</p></div></div><h3>Input</h3><div class="s-card s-hw" id="s-mic"><p class="s-note">Looking for microphones...</p></div>` : ""}
          ${NX.batt && NX.batt() ? `<h3>Power & battery</h3><div class="s-card s-battc">${NX.battIcon(44)}<div><b>${NX.batt().percent}%</b><small>${NX.batt().charging ? "Charging" : NX.saverOn() ? "Battery saver is on" : "On battery"}${NX.battLeft() ? " · " + NX.battLeft() : ""}</small></div></div>${NX.battChart ? NX.battChart() : ""}<div id="s-bapps"></div>${row("leaf", "Battery saver", "Turns off see-through effects and animations so the battery lasts longer. The battery icon turns yellow.", toggle("saver", NX.saverOn()))}${row("battery", "Turn on Battery saver by itself", "When the battery gets this low", `<span class="s-svc"><select class="s-sel" data-pref="saverAt" aria-label="Turn on Battery saver at" ${p.saverAuto === false ? "disabled" : ""}>${[[10, "10%"], [20, "20%"], [30, "30%"], [40, "40%"], [50, "50%"], [100, "Always"]].map(([v, t]) => `<option value="${v}" ${NX.saverAt() === v ? "selected" : ""}>${t}</option>`).join("")}</select>${toggle("saverAuto", p.saverAuto !== false)}</span>`)}${NX.hw && NX.hw.brightness ? row("sun", "Lower the screen brightness with Battery saver", "The screen is a third darker while Battery saver is on, and goes back afterwards", toggle("saverDim", p.saverDim !== false)) : ""}` : ""}
          ${NX.native ? `<h3>Power</h3>${row("leaf", "Power mode", "How fast the computer runs, and how long the battery lasts", `<div id="s-pmode-box"><small class="s-note">Checking...</small></div>`)}${row("power", "When I press the power button", "What the button on the computer does", `<div class="seg s-pkey">${[["sleep", "Sleep"], ["off", "Shut down"], ["nothing", "Nothing"]].map(([v, t]) => `<button data-pkey="${v}" class="${(p.powerKey || "sleep") === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}${row("display", "When I close the lid", "On a laptop. Do nothing keeps it running, for a second screen or music", `<div class="seg s-lid">${[["sleep", "Sleep"], ["off", "Shut down"], ["nothing", "Do nothing"]].map(([v, t]) => `<button data-lid="${v}" class="${(p.lidClose || "sleep") === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}` : ""}<h3>Screen and sleep</h3>${row("sun", "Turn off my screen after", "When nobody uses the keyboard or mouse. A video or music that is playing keeps it on", `<select class="s-sel" data-idle="screenOffMin" aria-label="Turn off my screen after">${[[0, "Never"], [1, "1 minute"], [2, "2 minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"]].map(([v, t]) => `<option value="${v}" ${(p.screenOffMin == null ? (NX.native ? 10 : 0) : +p.screenOffMin) === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${row("moon", "Put my device to sleep after", "It locks first, and wakes when you press a key", `<select class="s-sel" data-idle="sleepMin" aria-label="Put my device to sleep after">${[[0, "Never"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"], [120, "2 hours"]].map(([v, t]) => `<option value="${v}" ${(+p.sleepMin || 0) === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${NX.native ? row("clock", "Wake up for alarms", "An alarm or a timer in Clock wakes the computer from sleep, so it rings on time", toggle("wakeAlarm", p.wakeAlarm !== false)) : ""}${NX.awake ? row("sun", "Stay awake", NX.awake.on() ? "On" + (NX.awake.left() ? ", " + NX.awake.left() : " until you turn it off") + ". The screen stays on and the computer won't sleep" : "Keep the screen on and the computer from sleeping for a while, for a download or a long video call", `<select class="s-sel" id="s-awake" aria-label="Stay awake">${[[0, "Off"], [30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], [240, "4 hours"], [-1, "Until I turn it off"]].map(([v, t]) => `<option value="${v}" ${(NX.awake.until() === -1 ? -1 : NX.awake.on() ? null : 0) === v ? "selected" : ""}>${t}</option>`).join("")}${NX.awake.until() > 0 ? `<option value="keep" selected>${NX.awake.left()}</option>` : ""}</select>`) : ""}<h3>Energy recommendations</h3><div class="s-card s-energy" id="s-energy"></div>
          <h3>Screen time</h3><div class="s-card s-st" id="s-st"></div>
          ${NX.native ? `<h3>Storage</h3><div class="s-card s-hw" id="s-store"><p class="s-note">Checking...</p></div><h3>Back up</h3><div class="s-card s-hw" id="s-backup"><p class="s-note">Looking for USB drives...</p></div>` : ""}
          ${row("trash", "Storage Sense", "Empties things that have been in the Recycle Bin for more than 30 days", toggle("storageSense", !!p.storageSense))}${row("download", "Clean up Downloads", "With Storage Sense on, files in Downloads that haven't changed for this long go to the Recycle Bin", `<span class="s-svc"><select class="s-sel" data-dlclean aria-label="Clean up Downloads">${[["0", "Never"], ["14", "After 14 days"], ["30", "After 30 days"], ["60", "After 60 days"]].map(([v, t]) => `<option value="${v}" ${String(p.dlClean || 0) === v ? "selected" : ""}>${t}</option>`).join("")}</select></span>`)}
          <h3>Clipboard</h3>${row("files", "Clipboard history", "Keep the last 25 things you copy. Nebulux + V shows them.", toggle("cliphist", p.cliphist !== false))}${row("trash", "Clear clipboard history", (NX.data("clip-history", []).length || "Nothing") + (NX.data("clip-history", []).length === 1 ? " item" : NX.data("clip-history", []).length ? " items" : ""), `<button class="btn" id="s-clipclear" ${NX.data("clip-history", []).some((x) => !x.pin) ? "" : "disabled"}>Clear</button>`)}
          <h3>Recovery</h3>${row("reload", "Reset settings", "Every setting on this account goes back to how it came. Your files, apps, pinned apps and sign-ins stay.", `<button class="btn" id="s-resetp">Reset</button>`)}${row("restore", "Restore points", "Copies of your settings, made before updates and resets and once a day. Go back to one if something changed that you didn't want. Your files stay as they are.", `<button class="btn" id="s-rpnew">Create now</button>`)}<div class="s-rplist" id="s-rplist"></div>${NX.canTimeBack && NX.canTimeBack() ? row("backup", "Bring back lost things", "See what your calendar, contacts, notes, reminders and other apps had on an earlier day, and bring back what's missing", `<button class="btn" id="s-tback">Open</button>`) : ""}${NX.native ? link("restore", "Go back to an earlier version", "If something stopped working after an update", "update") : ""}
          <h3>More</h3>${link("info", "About", "Device specifications, kernel and version", "about")}`;
        if (pg === "network") return `<h3>Wi-Fi</h3>${NX.native ? nativeWifi(p) : `${row("wifi", "Wi-Fi", p.airplane ? "Airplane mode is on" : !p.wifi ? "Off: web searches and web apps won't open" : NX.online() ? "Connected to the internet (through this computer's connection)" : "Not connected: this computer is offline", toggle("wifi", p.wifi && !p.airplane))}`}
          <h3>More</h3>${row("plane", "Airplane mode", "Turns off Wi-Fi and Bluetooth", toggle("airplane", p.airplane))}
          ${NX.native ? `<h3>VPN</h3><div class="s-card s-hw" id="s-vpn"><p class="s-note">Checking...</p></div>` : ""}
          ${NX.native ? `<h3>This connection</h3><div class="s-card s-hw" id="s-conn"><p class="s-note">Checking...</p></div>` : ""}
          ${NX.native ? `<h3>Mobile hotspot</h3><div class="s-card s-hw" id="s-hot"><p class="s-note">Checking...</p></div>` : ""}
          ${NX.native ? `<h3>Known networks</h3><div class="s-card s-hw" id="s-known"><p class="s-note">Checking...</p></div>
          <div class="s-card s-hw"><div class="s-bth"><span class="s-hwt">${NX.icon("wifi", 20)}<b>Join a hidden network</b></span><span class="s-hwc"><button class="btn" id="s-hidgo">Join</button></span></div><form class="s-hidf" id="s-hidf" hidden><input name="ssid" maxlength="32" placeholder="Network name" aria-label="Network name" autocomplete="off"><input name="pw" type="password" maxlength="63" placeholder="Password (leave empty if it has none)" aria-label="Password" autocomplete="off"><button class="btn primary" type="submit">Connect</button><p class="s-msg" id="s-hidmsg"></p></form></div>` : ""}
          ${NX.native ? `<h3>Troubleshoot</h3><div class="s-card s-hw" id="s-trouble"><div class="s-bth"><span class="s-hwt">${NX.icon("wifi", 20)}<b>Network troubleshooter</b></span><span class="s-hwc"><button class="btn primary" id="s-diag">Run</button></span></div><p class="s-note">Checks the Wi-Fi chip, its driver, the Wi-Fi switch, the connection and the internet, and says what's wrong.</p><div id="s-diagout"></div></div>` : ""}`;
        if (pg === "devices") return (NX.native ? `<h3>Printers</h3><div class="s-card" id="s-plist"><p class="s-note">Looking for printers...</p></div>${NX.apps.scan ? `<h3>Scanners</h3><div class="s-card">${row("scan", "Scan a page", "Scanners and all-in-one printers on the same Wi-Fi, or plugged in by USB, show up in Scan by themselves.", `<button class="btn" id="s-scan">Open Scan</button>`)}</div>` : ""}` : "") + (NX.native ? `<h3>AutoPlay</h3><div class="s-card">${row("usb", "Removable drives", "What happens when you plug in a USB drive or a memory card", `<select class="s-sel" id="s-autoplay" aria-label="Removable drives">${[["ask", "Ask me every time"], ["open", "Open folder to view files"], ["photos", "Import photos and videos"], ["none", "Take no action"]].map(([v, n]) => `<option value="${v}"${NX.data("autoplay", "ask") === v ? " selected" : ""}>${n}</option>`).join("")}</select>`)}</div>` : "") + devicesMouse(p) + textRepl(p) + `<h3>Bluetooth</h3>${NX.native ? nativeBt(p) : `${row("bt", "Bluetooth", p.airplane ? "Airplane mode is on" : p.bt ? (navigator.bluetooth ? "On. Add a device to connect it." : "This browser can't reach Bluetooth devices. Try Edge or Chrome on a computer.") : "Off", toggle("bt", p.bt && !p.airplane))}
          ${p.bt && !p.airplane ? `<div class="s-card"><div class="s-bth"><b>Bluetooth devices</b><button class="btn primary" id="s-btadd" ${navigator.bluetooth ? "" : "disabled"}>Add device</button></div>${(NX.data("bt-devices", []).length ? NX.data("bt-devices", []).map((d, i) => `<div class="s-user">${NX.icon("bt", 20)}<b>${NX.esc(d.name)}</b><span class="s-tag">${d.at}</span><button class="btn" data-btrm="${i}">Remove</button></div>`).join("") : `<p class="s-note">No devices yet. Add device opens your browser's Bluetooth list, where you pick a device near you.</p>`)}<p class="s-msg" id="s-btmsg"></p></div>` : ""}`}`;
        if (pg === "personal") return `<div class="s-preview" style="background-image:url(${NX.wallpaperURL(p.wallpaper, 560, 315)})"><div class="s-pv-task"><i></i><i></i><i></i><i></i><i></i></div><div class="s-pv-win ${p.theme}"><div class="pv-bar"><span></span><span></span><span></span></div><div class="pv-body"><div class="pv-side"><i></i><i></i><i></i><i></i></div><div class="pv-main"><b></b><i></i><i></i><em></em></div></div></div></div>
          <h3>Themes</h3><div class="s-themes">${NX.looks40.map((t, i) => `<button class="s-theme ${NX.lookOn40(t) ? "on" : ""}" data-look="${i}" aria-label="${t.name}"><span class="s-th-pic" style="background-image:url(${NX.wallpaperURL(t.wall, 192, 108)})"><i class="s-th-win ${t.theme}" style="--c:${t.accent}"><b></b><b></b></i></span><span class="s-th-n"><i style="background:${t.accent}"></i>${t.name}</span></button>`).join("")}</div>
          ${NX.liveWallRow ? `<div class="s-card">${NX.liveWallRow(row)}</div>` : ""}
          <h3>Background</h3><div class="s-walls">${NX.wallpapers.map((w, i) => `<button class="s-wall ${i === p.wallpaper ? "on" : ""}" data-wall="${i}" title="${w.name}" aria-label="${w.name}"><img src="${NX.wallpaperURL(i, 192, 108)}" alt=""><span>${w.name}</span></button>`).join("")}${NX.data("wall-custom", null) ? `<button class="s-wall ${p.wallpaper === "custom" ? "on" : ""}" data-wallc="1" title="Your picture" aria-label="Your picture"><img src="${NX.data("wall-custom", null)}" alt=""><span>Your picture</span></button>` : ""}</div>
          <div class="s-card s-browse"><div class="s-rt"><b>Your own picture</b><small>Any picture from your computer as your background</small></div><label class="btn"><input type="file" accept="image/*" id="s-wallfile" hidden>Browse photos</label></div>
          ${p.wallpaper === "custom" ? row("brush", "Choose a fit", "How your picture fills the screen", `<div class="seg">${[["fill", "Fill"], ["fit", "Fit"], ["stretch", "Stretch"], ["center", "Center"]].map(([v, t]) => `<button data-wfit="${v}" class="${(p.wallFit || "fill") === v ? "on" : ""}">${t}</button>`).join("")}</div>`) : ""}
          ${row("spark", "Living background", "A few stars slowly twinkle and drift over your background. Starts off on computers without a graphics chip, to keep them fast", toggle("living", p.living === true || (p.living !== false && !NX.softGPU)))}${row("sun", "Background follows the day", "Morning, midday, sunset and night backgrounds that change by themselves", toggle("dynWall", !!p.dynWall))}
          ${row("calendar", "Lock screen details", "Show your next event and reminders that are due when the computer is locked", toggle("lockNext", p.lockNext !== false))}
          ${row("lock", "Lock screen picture", "What shows on the lock screen and sign-in screen of this computer", `<select class="s-sel" data-lockpic aria-label="Lock screen picture"><option value="match">Same as my background</option><option value="show" ${p.lockPic === "show" ? "selected" : ""}>Slideshow of all backgrounds</option><option value="potd" ${p.lockPic === "potd" ? "selected" : ""}>Picture of the day</option><option value="own" ${p.lockPic === "own" ? "selected" : ""}>My own picture...</option>${NX.wallpapers.map((w, i) => `<option value="${i}" ${String(p.lockPic) === String(i) ? "selected" : ""}>${w.name}</option>`).join("")}</select>`)}
          ${row("lock", "Message on the lock screen", "A few words for anyone who sees this computer locked, like who to call if it's found. Everyone on this computer sees it", `<input class="s-txt" data-lockmsg maxlength="120" placeholder="If found, please call..." aria-label="Message on the lock screen" autocomplete="off" value="${NX.esc(NX.get("lock-msg", "") || "")}">`)}
          ${row("moon", "Screen saver", "Shows after the computer sits still for a while. Any key or mouse move ends it.", `<div class="s-svc"><select class="s-sel" data-saver aria-label="Screen saver">${Object.entries(NX.saverKinds || { off: "None" }).map(([k, n]) => `<option value="${k}" ${(p.scrSaver || "off") === k ? "selected" : ""}>${n}</option>`).join("")}</select><select class="s-sel" data-saverwait aria-label="Wait" ${!p.scrSaver || p.scrSaver === "off" ? "disabled" : ""}>${[1, 3, 5, 10, 15, 30].map((m) => `<option value="${m}" ${(p.saverWait || 5) === m ? "selected" : ""}>${m} min</option>`).join("")}</select><button class="btn" data-saverpv ${!p.scrSaver || p.scrSaver === "off" ? "disabled" : ""}>Preview</button></div>`)}${p.scrSaver && p.scrSaver !== "off" ? row("lock", "Lock when the screen saver ends", "Asks for your password to come back", toggle("saverLock", !!p.saverLock)) : ""}
          ${row("time", "A new background every day", "Picks one of the Nebulux backgrounds each morning, to match dark or light mode", toggle("dailyWall", !!p.dailyWall))}
          ${row("photos", "Change it by itself", p.wallAuto === "potd" ? ((w) => (w.title ? "Today: " + NX.esc(w.title) + (w.by ? ", by " + NX.esc(w.by) : "") + ". From Wikimedia Commons" : "A new photo every day from Wikimedia Commons, free to use"))(NX.data("wall-auto", {}) || {}) : p.wallAuto === "show" ? "Your pictures, one after another" : "A slideshow of your pictures, or a new photo every day", `<select class="s-sel" id="s-wauto">${[["", "Off"], ["show", "Slideshow"], ["potd", "Picture of the day"]].map(([v, t]) => `<option value="${v}" ${(p.wallAuto || "") === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}
          ${p.wallAuto === "show" ? `<div class="s-card s-wshow">${row("folder", "Pictures from", NX.esc(p.wallDir ? NX.fs.base(p.wallDir) : "Pictures"), `<button class="btn" id="s-wdir">Browse</button>`)}${row("time", "Change picture every", "", `<select class="s-sel" id="s-wevery">${[[1, "1 minute"], [10, "10 minutes"], [30, "30 minutes"], [60, "1 hour"], [360, "6 hours"], [1440, "1 day"]].map(([v, t]) => `<option value="${v}" ${(+p.wallEvery || 30) === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${row("photos", "Shuffle the picture order", "", toggle("wallShuffle", !!p.wallShuffle))}<div class="s-row"><div class="s-rt"><small class="s-wcount"></small></div><div class="s-rc"><button class="btn" id="s-wnext">Next picture</button></div></div></div>` : ""}
          <h3>Desktop extras</h3>${NX.apps.fonts ? row("fonts", "Fonts", "See every font on this computer, try them with your own words, and add more", `<button class="btn" data-fontsopen>Open Fonts</button>`) : ""}${row("search", "Quick Search", "Nebulux + Space: apps, settings, files and sums in one box", `<button class="btn" data-qsopen="1">Try it</button>`)}${row("display", "Click the background to show the desktop", "Click an empty part of your background and every window moves out of the way. Click it again to bring them back", toggle("clickDesk", !!p.clickDesk))}${row("max", "Stage", "Only the window you're using stays out. Your other windows wait as cards on the left, one click away", toggle("stage", !!p.stage))}${row("taskbar", "Floating taskbar", "A rounded taskbar that floats just above the bottom of the screen", toggle("tbFloat", p.tbFloat === true))}${row("taskbar", "Hide the taskbar by itself", "It slides away and comes back when the pointer touches the bottom of the screen", toggle("tbAuto", !!p.tbAuto))}${row("battery", "Battery percentage", "Show how much battery is left next to its icon on the taskbar", toggle("battPct", !!p.battPct))}${row("apps", "Grow taskbar icons", "Icons get bigger under the pointer", toggle("magnify", !!p.magnify))}${row("mouse", "Shake to find the pointer", "Shake the mouse and the pointer grows for a moment", toggle("shakeFind", p.shakeFind !== false))}${row("mouse", "Click to Do", "Hold the Nebulux key and click words, a link or a picture to copy it, search Google, translate it, look up a word or save a picture", toggle("clickToDo", p.clickToDo !== false))}
          <h3>Multitasking</h3>${row("max", "Snap windows", "Drag a window to a side, a corner or the top of the screen to snap it there, and point at its maximize button for layouts. Nebulux + arrow keys snap it either way", toggle("snapOn", p.snapOn !== false))}${row("max", "Layouts on the maximize button", "Point at a window's maximize button to pick a layout for it (when Snap windows is on)", toggle("snapHover", p.snapHover !== false))}${row("max", "Layouts at the top of the screen", "Drag a window to the top of the screen and drop it on a layout (when Snap windows is on)", toggle("snapTop", p.snapTop !== false))}${row("max", "Snap Assist", "After you snap a window to one half, pick which window fills the other half", toggle("snapAssist", p.snapAssist !== false))}${row("max", "Shake a window", "Grab a window by its title bar and shake it to minimize the others. Shake again to bring them back.", toggle("shakeMin", p.shakeMin !== false))}${row("max", "Double-click a title bar to", "What happens when you double-click the top of a window", `<select class="s-sel" data-titledbl aria-label="Double-click a title bar to">${[["max", "Maximize"], ["min", "Minimize"], ["none", "Do nothing"]].map(([v, t]) => `<option value="${v}"${(p.titleDbl || "max") === v ? " selected" : ""}>${t}</option>`).join("")}</select>`)}
          <h3>Desktops</h3>${row("taskbar", "On the taskbar, show windows from every desktop", "Off: only the windows on the desktop you're using. Clicking one on another desktop takes you there", toggle("deskTaskbarAll", !!p.deskTaskbarAll))}${row("max", "Alt + Tab shows windows from every desktop", "Off: only the windows on the desktop you're using", toggle("deskAltTabAll", !!p.deskAltTabAll))}
          <div class="s-card s-corners"><div class="s-rt"><b>Desktop widgets</b><small>Show these right on your wallpaper</small></div><div class="s-dwk">${Object.entries(NX.deskWidgetKinds || {}).map(([k, n]) => `<label><input type="checkbox" data-dwk="${k}" ${(p.deskWidgets || []).includes(k) ? "checked" : ""}><span>${n}</span></label>`).join("")}</div></div>
          <div class="s-card s-corners"><div class="s-rt"><b>Hot corners</b><small>Push the pointer into a corner of the screen to do something</small></div><div class="s-cgrid">${[["tl", "Top left"], ["tr", "Top right"], ["bl", "Bottom left"], ["br", "Bottom right"]].map(([k, n]) => `<label><span>${n}</span><select data-corner="${k}">${Object.entries(NX.cornerActions || {}).map(([a, [t]]) => `<option value="${a}" ${((p.corners || {})[k] || "none") === a ? "selected" : ""}>${t}</option>`).join("")}</select></label>`).join("")}</div></div>
          <h3>Colors</h3>${row("contrast", "Choose your mode", "Dark or light windows and menus, or Auto: light from 7 AM, dark from 7 PM", `<div class="seg"><button data-theme="dark" class="${!p.themeAuto && p.theme === "dark" ? "on" : ""}">Dark</button><button data-theme="light" class="${!p.themeAuto && p.theme === "light" ? "on" : ""}">Light</button><button data-theme="auto" class="${p.themeAuto ? "on" : ""}" title="Light during the day, dark at night">Auto</button></div>`)}
          ${row("brush", "Accent color", "Used for buttons, switches and highlights", `<div class="s-acc"><button data-acc="auto" class="s-acc-auto ${p.accent === "auto" ? "on" : ""}" title="From your background" aria-label="Accent color from your background"></button>${ACCENTS.map((c) => `<button data-acc="${c}" class="${c === p.accent ? "on" : ""}" style="background:${c}" aria-label="Accent ${c}"></button>`).join("")}</div>`)}
          ${row("brush", "Accent color on title bars and the taskbar", "Tints the window you're using and the taskbar with your accent color", toggle("accentBars", !!p.accentBars))}
          ${row("contrast", "Transparency effects", NX.native ? "See-through, frosted windows and taskbar. Off makes Nebulux OS faster on this computer." : "See-through, frosted windows and taskbar", toggle("transparency", NX.fx()))}
          ${row("max", "Corners", "How round windows, menus and buttons are", `<div class="seg">${[["square", "Square"], ["round", "Round"], ["xround", "Extra round"]].map(([v, t]) => `<button data-corners="${v}" class="${(p.corners40 || "round") === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}
          ${row("max", "Window buttons", "Plain buttons, or three colored dots", `<div class="seg">${[["plain", "Plain"], ["dots", "Dots"]].map(([v, t]) => `<button data-wbtn="${v}" class="${(p.wbtn || "plain") === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}
          ${row("spark", "Glass", "How much of the background shows through", `<div class="seg">${[["clear", "Clear"], ["frosted", "Frosted"], ["solid", "Solid"]].map(([v, t]) => `<button data-glass="${v}" class="${(p.glass || "frosted") === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}
          <h3>Layout</h3>${row("taskbar", "Layout", "Taskbar: a taskbar along the bottom. Menu bar: a menu bar on top and a dock", `<div class="seg">${[["win", "Taskbar"], ["mac", "Menu bar"]].map(([v, t]) => `<button data-layout="${v}" class="${(p.layout === "mac" ? "mac" : "win") === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}<h3>Taskbar</h3>${row("search", "Search on the taskbar", "A search box, just the icon, or nothing", `<div class="seg">${[["box", "Search box"], ["icon", "Icon only"], ["hide", "Hide"]].map(([v, t]) => `<button data-tbsearch="${v}" class="${(p.tbSearch || "box") === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}${row("max", "Task view button", "The button that shows all your windows and desktops", toggle("tbTaskView", p.tbTaskView !== false))}${row("apps", "Widgets button", "The weather and Widgets on the left of the taskbar", toggle("tbWidgets", p.tbWidgets !== false))}${row("taskbar", "Show app names on the taskbar", "Each open app shows its name next to its icon", toggle("tbLabels", !!p.tbLabels))}${NX.native ? row("bell", "Light up apps that want your attention", "When a message comes or something is done, the app's button on the taskbar is lit until you open it", toggle("tbWants", p.tbWants !== false)) : ""}${row("taskbar", "Taskbar alignment", "Where the Start button and apps sit", `<div class="seg"><button data-align="center" class="${p.align === "center" ? "on" : ""}">Center</button><button data-align="left" class="${p.align === "left" ? "on" : ""}">Left</button></div>`)}
          <h3>Start</h3>${row("apps", "Start layout", "More pinned apps, or more of your recent files and apps under Recommended", `<div class="seg">${[["pins", "More pins"], ["default", "Default"], ["recs", "More recommendations"]].map(([v, t]) => `<button data-slayout="${v}" class="${(({ pins: 1, recs: 1 })[p.startLayout] ? p.startLayout : "default") === v ? "on" : ""}">${t}</button>`).join("")}</div>`)}
          <h3>Folders in Start</h3><p class="s-note">These show next to the power button in Start. Pick the ones you open the most.</p>${(NX.startPlaces || []).map(([n, ic]) => row(ic, n, "", `<label class="tg"><input type="checkbox" data-sfold="${n}" ${NX.startPlacesOn().includes(n) ? "checked" : ""}><i></i><span>${NX.startPlacesOn().includes(n) ? "On" : "Off"}</span></label>`)).join("")}`;
        if (pg === "apps") {
          const all = Object.entries(NX.apps).filter(([id, a]) => a.builtIn || p.installed.includes(id));
          const winsIn = (NX.wine && NX.wine.installed) || [], listed = all.filter(([, a]) => !(a.winprog && a.winun)); // (5.2: Windows programs the way their installers name them, with the version, who made them and the size)
          const su = p.startup || [], mine = (id) => p.installed.includes(id), startable = (NX.startable ? NX.startable() : all.filter(([id, a]) => !a.url && !a.browser && !a.webapp && id !== "settings")).sort((a, b) => (su.includes(b[0]) - su.includes(a[0])) || (mine(b[0]) - mine(a[0])) || a[1].name.localeCompare(b[1].name)); // every app can be picked
          return `<h3>Startup apps</h3>${row("restart", "Reopen my apps when I sign in", "The apps you had open come back after you sign out, restart or turn the computer off", toggle("reopenApps", !!p.reopenApps))}<p class="s-note">These open by themselves when you sign in. You can also change them in <button class="s-tmlink" data-tmstart>Task Manager</button>.</p><div class="s-card s-startup">${startable.map(([id, a]) => `<label class="s-su"><input type="checkbox" data-su="${id}" ${su.includes(id) ? "checked" : ""}>${NX.icon(a.icon || id, 22)}<span>${NX.esc(a.name)}</span></label>`).join("")}</div>
          ${NX.defaultAppsHTML ? NX.defaultAppsHTML(row) : ""}
          ${NX.wineSettings ? NX.wineSettings(row) : ""}
          <h3>Installed apps</h3><input class="s-appq" type="search" placeholder="Search your apps" aria-label="Search your apps"><p class="s-note">${listed.length + winsIn.length} apps. Get more in the Nebulux Store.</p>${winsIn.map((x) => row(null, `<span class="s-appname">${NX.icon(x.icon ? "img:" + x.icon : "fexe", 28)}${NX.esc(x.name)}</span>`, NX.esc(["Windows program", x.version && !x.name.includes(x.version) ? "Version " + x.version : "", x.publisher, NX.wineSize(x.size)].filter(Boolean).join(" · ")), `<button class="btn" data-wun="${NX.esc(x.key)}">Uninstall</button>`).replace("<div class=\"s-row", "<div data-appn=\"" + NX.esc(x.name.toLowerCase()) + "\" class=\"s-row")).join("")}${listed.map(([id, a]) => row(null, `<span class="s-appname">${NX.icon(a.icon || id, 28)}${NX.esc(a.name)}</span>`, a.winprog ? "Windows program" : a.builtIn ? "Part of Nebulux OS" : (a.size || "1 MB") + " · " + (NX.isNative && NX.isNative(id) ? "Real app on this PC" : a.url ? "Online app" : "Runs on this PC"),
            a.winprog ? `<button class="btn" data-wman2>Uninstall</button>` : a.builtIn ? `<span class="s-tag">System app</span>` : `<button class="btn" data-uninstall="${id}">Uninstall</button>`).replace("<div class=\"s-row","<div data-appn=\"" + NX.esc(a.name.toLowerCase()) + "\" class=\"s-row")).join("")}
            <div class="s-row s-link" data-openstore="1"><span class="s-ri">${NX.icon("store", 20)}</span><div class="s-rt"><b>Nebulux Store</b><small>Find new apps and games</small></div><div class="s-rc">${NX.icon("chevron", 16)}</div></div>`;
        }
        if (pg === "accounts") {
          const others = NX.users().filter((u) => u.id !== me.id);
          return `<div class="s-acct">${NX.avatar(me, "av big")}<div><b>${NX.esc(me.name)}</b><small>Local account on this PC</small></div><span class="s-picbtns"><label class="btn"><input type="file" accept="image/*" id="s-picfile" hidden>${me.pic ? "Change picture" : "Add a picture"}</label>${me.pic ? `<button class="btn" id="s-picrm">Remove</button>` : ""}</span></div>
            ${NX.native ? `<h3>Google</h3>${row("google", p.googleSignedIn ? "Signed in to Google" : "Google account", p.googleSignedIn ? "Gmail, YouTube and Drive use your Google account in the web browser" : "Sign in to use Gmail, YouTube, Drive and more", `<button class="btn" id="s-goog">${p.googleSignedIn ? "Open Gmail" : "Sign in"}</button>`)}` : ""}
            <h3>Your info</h3><div class="s-card"><label class="fld"><span>Your name</span><input id="s-name" maxlength="24" value="${NX.esc(me.name)}"></label><button class="btn primary" id="s-rename">Save name</button><p class="s-msg" id="s-namemsg"></p></div>
            <h3>Sign-in options</h3><div class="s-card"><label class="fld"><span>Current password</span><input id="s-old" type="password" maxlength="64" autocomplete="current-password"></label><label class="fld"><span>New password</span><input id="s-new" type="password" maxlength="64" autocomplete="new-password"></label><label class="fld"><span>New password again</span><input id="s-new2" type="password" maxlength="64" autocomplete="new-password"></label><button class="btn primary" id="s-pw">Change password</button><p class="s-msg" id="s-pwmsg"></p></div>
            <div class="s-card s-pin"><div class="s-pinh"><b>PIN</b><small>${NX.hasPin && NX.hasPin(me.id) ? "You can sign in with your PIN or your password." : "Sign in quicker with a PIN of 4 to 12 numbers. Your password still works."}</small></div>
              <label class="fld"><span>Your password</span><input id="s-pinpw" type="password" maxlength="64" autocomplete="current-password"></label>
              <label class="fld"><span>${NX.hasPin && NX.hasPin(me.id) ? "New PIN" : "PIN"}</span><input id="s-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="12" autocomplete="off"></label>
              <div class="s-pinb"><button class="btn primary" id="s-pinset">${NX.hasPin && NX.hasPin(me.id) ? "Change PIN" : "Set up a PIN"}</button>${NX.hasPin && NX.hasPin(me.id) ? `<button class="btn" id="s-pinrm">Remove PIN</button>` : ""}</div><p class="s-msg" id="s-pinmsg"></p></div>
            ${!me.guest ? row("lock", "Ask me to sign in again", "If you've been away and the computer went to sleep", `<select class="s-sel" data-wakesign aria-label="Ask me to sign in again"><option value="wake">When the computer wakes up</option><option value="never" ${p.wakeSignIn === "never" ? "selected" : ""}>Never</option></select>`) : ""}
            ${NX.family && !me.guest ? `<h3>Family</h3>${row("family", me.kid ? "Your computer time" : "Family", me.kid ? "A grown-up looks after this account: screen time, apps and websites" : "Children's accounts: screen time, apps, websites and what they did", `<button class="btn" id="s-family">${me.kid ? "See" : "Open"}</button>`)}` : ""}
            <h3>Other users</h3><div class="s-card">${others.length ? others.map((u) => `<div class="s-user">${NX.avatar(u, "av")}<b>${NX.esc(u.name)}</b>${u.kid ? `<small class="s-kid">Child</small>` : ""}${me.kid ? "" : `<button class="btn" data-rmuser="${u.id}">Remove</button>`}</div>`).join("") : `<p class="s-note">No other accounts on this PC.</p>`}
            <p class="s-note">To add someone, sign out and choose Add account on the sign-in screen.</p></div>`;
        }
        if (pg === "time") { const d = new Date(); return `<div class="s-big-time">${NX.fmtTime(d)}<small>${d.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</small></div>
          ${row("time", "24-hour clock", "Show 13:00 instead of 1:00 PM", toggle("clock24", p.clock24))}${row("sound", "Announce the time", "Your computer says the time out loud. Not while Do not disturb is on", `<select class="s-sel" data-pref="announceEvery" aria-label="Announce the time">${[[0, "Off"], [60, "On the hour"], [30, "On the half hour"], [15, "On the quarter hour"]].map(([v, t]) => `<option value="${v}" ${(+p.announceEvery || 0) === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${[0, 1].map((i) => row("globe", "Additional clock " + (i + 1), "Shows in the calendar and when you point at the clock", `<select class="s-sel" data-xclock="${i}" aria-label="Additional clock ${i + 1}"><option value="">Off</option>${NX.timeZones.map((z) => `<option value="${z}" ${(NX.extraClocks()[i] || "") === z ? "selected" : ""}>${z.split("/").pop().replace(/_/g, " ")} (${z.split("/")[0].replace("America", "Americas")})</option>`).join("")}</select>`)).join("")}${row("calendar", "Holidays in the calendar", "Show holidays like Thanksgiving in Calendar and the clock (United States)", toggle("holidays", p.holidays !== false))}${row("calendar", "Start the week on Monday", "Calendars show Monday first instead of Sunday", toggle("weekMon", !!p.weekMon))}${row("time", "Show seconds", "Show seconds in the taskbar clock", toggle("clockSec", !!p.clockSec))}${NX.native ? row("globe", "Set time zone automatically", "Finds it from your internet address after you sign in, together with the right time", toggle("tzAuto", p.tzAuto !== false)) + `<div id="s-tsync"></div>` + row("globe", "Time zone", "Now " + NX.esc(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"), `<select class="s-sel" id="s-tz" aria-label="Time zone" ${p.tzAuto !== false ? "disabled" : ""}>${NX.timeZones.map((z) => `<option value="${z}" ${(Intl.DateTimeFormat().resolvedOptions().timeZone || "") === z ? "selected" : ""}>${z.replace(/_/g, " ")}</option>`).join("")}</select>`) : row("globe", "Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone || "Set by your browser", "")}${row("globe", "Language", navigator.language || "English", "")}${NX.keyboards ? row("keyboard", "Keyboard layout", "Match the letters on your keys", `<select class="s-sel" id="s-kb" aria-label="Keyboard layout">${NX.keyboards.map(([v, t]) => `<option value="${v}" ${(p.keyboard || "us") === v ? "selected" : ""}>${NX.esc(t)}</option>`).join("")}</select>`) + `<div id="s-kbs"></div>` : ""}${NX.native && NX.kbLang ? `<h3>What keys do</h3>${row("keyboard", "Caps Lock key", "What Caps Lock does when you press it", `<select class="s-sel" id="s-caps" aria-label="Caps Lock key">${[["", "Caps Lock, as usual"], ["caps:escape", "Esc"], ["ctrl:nocaps", "Ctrl"], ["ctrl:swapcaps", "Ctrl, and left Ctrl is Caps Lock"], ["caps:backspace", "Backspace"], ["caps:none", "Nothing"]].map(([v, t]) => `<option value="${v}" ${(NX.kbLang.opts().find((o) => /^(caps|ctrl):/.test(o)) || "") === v ? "selected" : ""}>${t}</option>`).join("")}</select>`)}${[["altwin:swap_alt_win", "Swap Alt and the Nebulux key", "Handy on a keyboard made for Mac computers"], ["shift:both_capslock", "Both Shift keys turn on Caps Lock", "Press both Shift keys together to turn Caps Lock on or off"], ["compose:ralt", "Right Alt types accents", "Press Right Alt, then an accent and a letter: Right Alt, ' and e types é, and Right Alt, o and c types ©"], ["numpad:mac", "Number pad always types numbers", "Even when Num Lock is off"]].map(([o, t, s]) => row("keyboard", t, s, `<label class="tg"><input type="checkbox" data-kopt="${o}" ${NX.kbLang.opts().includes(o) ? "checked" : ""}><i></i><span>${NX.kbLang.opts().includes(o) ? "On" : "Off"}</span></label>`)).join("")}` : ""}`; }
        if (pg === "gaming") { const fps = +p.recFps === 30 ? 30 : 15; return `<h3>Game Bar</h3>
          ${row("pad", "Open Game Bar with Nebulux + G", "Game Bar shows screenshots and recording, sound, and how hard the computer is working, over any game or app", toggle("gbKey", p.gbKey !== false))}
          ${row("gamebar", "Game Bar", "Open it over what you're doing", `<button class="btn" data-gbopen>Open Game Bar</button>`)}
          <h3>Captures</h3>
          ${row("shot", "Screenshots", (NX.native ? "Saved in Pictures, in the Screenshots folder" : "Saved in Pictures") + ". Print Screen or Nebulux + Shift + S takes one", `<button class="btn" data-capdir="Pictures/Screenshots">Open folder</button>`)}
          ${row("fvids", "Screen recordings", "Saved in Videos. Nebulux + Shift + R starts and stops a recording", `<button class="btn" data-capdir="Videos">Open folder</button>`)}
          ${row("play", "Recording frame rate", "30 frames a second looks smoother. 15 makes smaller files and is easier on older computers", `<select class="s-sel" data-pref="recFps" aria-label="Recording frame rate">${[[15, "15 frames a second"], [30, "30 frames a second"]].map(([v, t]) => `<option value="${v}"${fps === v ? " selected" : ""}>${t}</option>`).join("")}</select>`)}
          <h3>Game Mode</h3>
          ${row("pad", "Game Mode", "While a game is the window in front, the computer runs at its best performance and updates wait until you're done. Best performance only while it's plugged in, so a laptop's battery lasts. Afterwards everything goes back the way it was", toggle("gameMode", p.gameMode !== false))}
          ${row("bell", "Do not disturb when playing a game", "While a game is the window in front, notifications and time announcements wait in the notification center", toggle("dndGame", p.dndGame !== false))}`; }
        if (pg === "about") return `<div class="s-about">${NX.icon("logo", 64)}<div><b>Nebulux OS</b><small>Version ${NX.version} · made by Nebulux</small></div></div>
          <div class="s-spech"><h3>Device specifications</h3><button class="btn sm" id="s-speccopy">${NX.icon("copy", 14)}Copy</button></div><div class="s-card s-spec"><div><span>Device name</span><b>${NX.esc(NX.pcName())}</b></div><div><span>Processor threads</span><b>${navigator.hardwareConcurrency || "Unknown"}</b></div><div><span>Memory</span><b>${navigator.deviceMemory ? navigator.deviceMemory + " GB or more" : "Unknown"}</b></div><div><span>Screen</span><b>${screen.width} x ${screen.height}</b></div><div><span>Runs in</span><b>${NX.native ? "This computer, from the Nebulux OS USB" : "Your web browser"}</b></div><div id="s-kernel" hidden></div></div>
          <h3>Safe by design</h3><div class="s-card"><p class="s-note">${NX.native ? "Nebulux OS runs from its USB. It never changes this computer's own drive or the system already on it: take the USB out and restart, and the computer starts the way it always did." : "Nebulux OS runs inside a browser tab. It can't change or harm your computer, and closing the tab closes it. Your accounts and settings are saved in this browser only."}</p></div>`;
        return "";
      }
      // Keyboard > Text replacements: short codes that become whole phrases as you type
      const textRepl = (p) => { const L = NX.textRepl ? NX.textRepl() : []; return `<h3>Keyboard</h3>${row("keyboard", "Capitalize the first letter of each sentence", "Where you write: documents, notes, mail and other boxes with more than one line", toggle("typeCaps", !!p.typeCaps))}${row("keyboard", "Add a period when I press Space twice", "Press Space twice quickly at the end of a sentence", toggle("typePeriod", !!p.typePeriod))}${row("keyboard", "Use smart quotes and dashes", "Straight quotes become curly ones, and two hyphens (--) become a long dash", toggle("typeSmart", !!p.typeSmart))}${row("keyboard", "Text replacements", "Type a short code, then a space, and it becomes the whole phrase (like omw for On my way!)", toggle("textRepl", p.textRepl !== false))}
        <div class="s-card s-repl" data-norepl>${L.map(([k, v], i) => `<div class="s-rr"><code>${NX.esc(k)}</code><span>${NX.esc(v)}</span><button class="btn sm" data-rdel="${i}" aria-label="Delete ${NX.esc(k)}">Delete</button></div>`).join("") || `<p class="s-note">No replacements yet.</p>`}
        <form class="s-radd"><input name="k" maxlength="24" placeholder="Code, like omw" aria-label="Code" spellcheck="false" autocomplete="off"><input name="v" maxlength="200" placeholder="Becomes, like On my way!" aria-label="Becomes"><button class="btn primary" type="submit">Add</button></form></div>`; };
      const devicesMouse = (p) => `<h3>Mouse</h3>${row("mouse", "Mouse pointer speed", NX.native ? "How fast the pointer moves when you move the mouse or touchpad" : "On the real Nebulux OS this sets how fast the pointer moves", `<span class="s-slab">Slower</span>${slider("mouse", p.mouse, 0, 10)}<span class="s-slab">Faster</span>`)}${row("mouse", "Pointer trails", "A short fading line of pointers follows the mouse, so it's easier to see", toggle("ptrTrails", !!p.ptrTrails))}${row("mouse", "Primary mouse button", "Pick Right if you use the mouse with your left hand", `<select class="s-sel" data-mbtn aria-label="Primary mouse button"><option value="left" ${p.mouseLeft ? "" : "selected"}>Left</option><option value="right" ${p.mouseLeft ? "selected" : ""}>Right</option></select>`)}${NX.native ? `<h3>Keyboard</h3>${row("keyboard", "Repeat delay", "How long you hold a key down before it starts repeating", `<span class="s-slab">Long</span>${slider("kbDelay", p.kbDelay != null ? p.kbDelay : 2, 0, 3)}<span class="s-slab">Short</span>`)}${row("keyboard", "Repeat rate", "How fast a held key repeats", `<span class="s-slab">Slow</span>${slider("kbRate", p.kbRate != null ? p.kbRate : 8, 0, 10)}<span class="s-slab">Fast</span>`)}${row("keyboard", "Try it", "Hold a key down in the box", `<input class="s-reptry" aria-label="Hold a key down here to try the repeat" placeholder="Hold a key here" spellcheck="false" autocomplete="off">`)}` : ""}
        <h3>Touchpad</h3>${row("mouse", "Tap to click", "Tap the touchpad once to click, with two fingers to right-click", toggle("tpTap", p.tpTap !== false))}${row("mouse", "Natural scrolling", "Two fingers down moves the page up, like a phone", toggle("tpNatural", p.tpNatural !== false))}${NX.native ? `<div id="s-gest"></div>` : ""}`;
      // ---------- screens: a TV or monitor on HDMI, and wireless displays ----------
      function screensHTML() {
        if (!NX.native) return `<h3>Screens and TV</h3><div class="s-card"><p class="s-note">On the real Nebulux OS (started from the USB), plug a TV or monitor into the computer's HDMI port to show Nebulux OS on it, or cast to a wireless TV.</p></div>`;
        return `<h3>Screens and TV</h3><div class="s-card s-hw"><div class="s-bth"><span class="s-hwt">${NX.icon("tv", 20)}<b>Screens</b></span><span class="s-hwc"><button class="btn" id="s-detect">Detect</button></span></div><div id="s-dlist"><p class="s-note">Checking screens...</p></div></div>
          <div class="s-card s-hw"><div class="s-bth"><span class="s-hwt">${NX.icon("cast", 20)}<b>Wireless display</b></span><span class="s-hwc" id="s-castc"></span></div><p class="s-note" id="s-castn">Checking...</p></div>`;
      }
      async function fillScreens(probe) {
        if (!q$("#s-dlist")) return; let d;
        try { d = await NX.api("POST", "/display/get", { probe: !!probe }); } catch (e) { const b0 = q$("#s-dlist"); if (b0) b0.innerHTML = `<p class="s-note">${NX.esc(e.message)}</p>`; return; }
        const b = q$("#s-dlist"); if (!b) return;
        const outs = d.outputs || [];
        b.innerHTML = outs.map((o) => `<div class="s-net"><span class="s-sig">${NX.icon(o.builtIn ? "display" : "tv", 20)}</span><span class="s-nn"><b>${NX.esc(o.label)}</b><small>${o.active ? (o.w ? o.w + " x " + o.h : "On") : "Off"}</small></span></div>`).join("") +
          (d.ext ? `<h4 class="s-sub">How to use the TV or monitor</h4><div class="seg s-dmode">${[["mirror", "Duplicate"], ["extend", "Extend"], ["external", "Second screen only"], ["internal", "This screen only"]].map(([k, l]) => `<button data-dm="${k}" class="${d.mode === k ? "on" : ""}">${l}</button>`).join("")}</div>${d.mode === "extend" ? `<h4 class="s-sub">Where the second screen is</h4><div class="seg s-dside">${[["left", "On the left"], ["right", "On the right"]].map(([k, l]) => `<button data-ds="${k}" class="${(d.side || "right") === k ? "on" : ""}">${l}</button>`).join("")}</div><p class="s-note">App windows (the web browser, Store apps and Windows programs) can be dragged to the second screen, or moved there with Nebulux + Shift + Left or Right. Windows of Nebulux OS's own apps stay on this screen.</p>` : ""}<p class="s-msg" id="s-dmsg"></p>`
            : `<p class="s-note">To show Nebulux OS on a TV, plug it into this computer's HDMI port (with an HDMI cable), turn the TV to that HDMI input, then press Detect.</p>`);
        b.querySelectorAll("[data-dm]").forEach((x) => (x.onclick = async () => {
          b.querySelectorAll("[data-dm]").forEach((y) => (y.disabled = true)); const m = q$("#s-dmsg"); if (m) m.textContent = "Changing the screens...";
          try { const dr = await NX.api("POST", "/display/set", { mode: x.dataset.dm, side: NX.data("tv-side", "right") }); NX.setData("tv-mode", x.dataset.dm); NX.dupNow = !!(dr && dr.ext) && dr.mode === "mirror"; NX.toast(x.dataset.dm === "extend" ? "The second screen gives you extra room." : x.dataset.dm === "mirror" ? "The TV shows the same picture." : x.dataset.dm === "external" ? "Nebulux OS shows on the TV only." : "Nebulux OS shows on this screen only."); }
          catch (e) { NX.toast(e.message); }
          fillScreens(); fillAudio();
        }));
        b.querySelectorAll("[data-ds]").forEach((x) => (x.onclick = async () => { b.querySelectorAll("button").forEach((y) => (y.disabled = true)); NX.setData("tv-side", x.dataset.ds); try { await NX.api("POST", "/display/set", { mode: "extend", side: x.dataset.ds }); } catch (e) { NX.toast(e.message); } fillScreens(); }));
      }
      // a QR code phones scan to join a Wi-Fi network (the standard WIFI: format; qrcode-generator, MIT, in js/vendor)
      const hotQR = (name, pw, kind) => {
        if (typeof qrcode !== "function") return "";
        const e = (s) => String(s).replace(/([\\;,:"])/g, "\\$1"), q = qrcode(0, "M"); q.addData(pw ? "WIFI:T:" + (kind || "WPA") + ";S:" + e(name) + ";P:" + e(pw) + ";;" : "WIFI:T:nopass;S:" + e(name) + ";;"); q.make();
        return '<span class="s-qr" role="img" aria-label="QR code to join ' + NX.esc(name) + '">' + q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }) + "</span>";
      };
      // Mobile hotspot: share this computer's internet over Wi-Fi (its name and password are kept for next time)
      // 4.10.1: this connection: Metered, DNS servers and data usage
      const mb = (n) => n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + " GB" : n >= 1e6 ? Math.round(n / 1e6) + " MB" : n > 0 ? Math.max(1, Math.round(n / 1e3)) + " KB" : "0 MB";
      let dnsOpen = false; // "My own..." is open and not saved yet: a refresh keeps it open
      async function fillConn() {
        const box = q$("#s-conn"); if (!box) return; let c;
        try { c = await NX.api("GET", "/netconn"); } catch (e) { box.innerHTML = "<p class=\"s-note\">" + NX.esc(e.message) + "</p>"; return; }
        if (!q$("#s-conn")) return;
        if (!c.connected) { box.innerHTML = "<p class=\"s-note\">Connect to Wi-Fi or plug in a network cable to change these.</p>"; return; }
        const opts = [["auto", "Automatic (from the network)"], ...c.presets.map((p) => [p.id, p.name + ", " + p.servers[0]]), ["custom", "My own..."]];
        const others = (c.usage.networks || []).filter((n) => n.name !== c.name);
        box.innerHTML = `<div class="s-bth"><span class="s-hwt">${NX.icon(c.kind === "wifi" ? "wifi" : "globe", 20)}<b>${NX.esc(c.name)}</b></span><span class="s-tag">${c.kind === "wifi" ? "Wi-Fi" : "Network cable"}</span></div>
          ${row("download", "Metered connection", "For phone hotspots and plans with a data limit: updates wait while you're on this network", toggle("_metered", c.metered))}
          ${row("globe", "DNS server", "Looks up website names. Family safe blocks adult and harmful sites on this network", `<select class="s-sel" id="s-dns" aria-label="DNS server">${opts.map(([v, l]) => `<option value="${v}" ${(dnsOpen ? "custom" : c.dns) === v ? "selected" : ""}>${NX.esc(l)}</option>`).join("")}</select>`)}
          <form class="s-dnsf" id="s-dnsf" ${c.dns === "custom" || dnsOpen ? "" : "hidden"}><input name="a" placeholder="Like 1.1.1.1" aria-label="First DNS server" value="${NX.esc(c.servers[0] || "")}" autocomplete="off" spellcheck="false"><input name="b" placeholder="Second (can be empty)" aria-label="Second DNS server" value="${NX.esc(c.servers[1] || "")}" autocomplete="off" spellcheck="false"><button class="btn primary">Save</button></form>
          ${row("taskmgr", "Data usage", "Last 30 days on this network (" + mb(c.usage.today) + " today)", `<b class="s-use">${mb(c.usage.month)}</b>`)}
          ${others.length ? `<div class="s-useo">${others.map((n) => `<div><span>${NX.esc(n.name)}</span><b>${mb(n.month)}</b></div>`).join("")}</div>` : ""}`;
        const set = async (body, ok) => { try { await NX.api("POST", "/netconn", body); if (ok) NX.toast(ok); } catch (e) { NX.toast(e.message); if (Array.isArray(body.dns)) dnsOpen = true; } fillConn(); };
        const mt = box.querySelector("[data-pref=_metered]"); if (mt) mt.onchange = (e) => { e.stopPropagation(); set({ metered: mt.checked }, mt.checked ? "Metered: updates wait while you're on " + c.name + "." : "Not metered any more."); };
        const sel = box.querySelector("#s-dns"), f = box.querySelector("#s-dnsf");
        sel.onchange = () => { if (sel.value === "custom") { dnsOpen = true; f.hidden = false; f.a.focus(); return; } dnsOpen = false; f.hidden = true; set({ dns: sel.value }, sel.value === "auto" ? "DNS is automatic again." : sel.value === "family" ? "Family safe DNS is on for " + c.name + "." : "DNS changed."); };
        f.onsubmit = (e) => { e.preventDefault(); dnsOpen = false; set({ dns: [f.a.value, f.b.value] }, "DNS changed."); };
      }
      async function fillHot() {
        const box = q$("#s-hot"); if (!box) return; let h;
        try { h = await NX.api("GET", "/hotspot"); } catch (e) { box.innerHTML = "<p class=\"s-note\">" + NX.esc(e.message) + "</p>"; return; }
        if (!q$("#s-hot")) return;
        let saved = NX.data("hotspot", null); if (!saved) { const abc = "abcdefghjkmnpqrstuvwxyz23456789", pick = (n) => Array.from({ length: n }, () => abc[Math.floor(Math.random() * abc.length)]).join(""); saved = { name: "Nebulux-" + pick(4).toUpperCase(), pw: pick(10) }; NX.setData("hotspot", saved); }
        box.innerHTML = h.on
          ? "<div class=\"s-bth\"><span class=\"s-hwt\"><b>Sharing as " + NX.esc(h.name) + "</b></span><span class=\"s-hwc\"><button class=\"btn\" id=\"s-hotoff\">Turn off</button></span></div><div class=\"s-hotqr\">" + hotQR(h.name, saved.pw) + "<p class=\"s-note\">Point your phone's camera at this code to join, no typing needed. Or pick <b>" + NX.esc(h.name) + "</b> and type the password <b>" + NX.esc(saved.pw) + "</b>.</p></div>"
          : "<p class=\"s-note\">Share this computer's internet with your phone or another computer over Wi-Fi. Works best when this computer is on a network cable: most Wi-Fi chips can't use Wi-Fi and share it at the same time.</p><form class=\"s-hidf\" id=\"s-hotf\"><input name=\"n\" maxlength=\"32\" aria-label=\"Hotspot name\" value=\"" + NX.esc(saved.name) + "\"><input name=\"p\" maxlength=\"63\" aria-label=\"Hotspot password\" value=\"" + NX.esc(saved.pw) + "\"><button class=\"btn primary\" type=\"submit\">Turn on</button><p class=\"s-msg\" id=\"s-hotmsg\"></p></form>";
        const off = q$("#s-hotoff"); if (off) off.onclick = async () => { off.disabled = true; try { await NX.api("POST", "/hotspot", { on: false }); NX.toast("Mobile hotspot is off."); } catch (e) { NX.toast(e.message); } fillHot(); fillWifi(); };
        const f = q$("#s-hotf"); if (f) f.onsubmit = async (e) => { e.preventDefault(); const name = f.n.value.trim(), pw = f.p.value, m = q$("#s-hotmsg"), b = f.querySelector("[type=submit]");
          b.disabled = true; m.textContent = "Turning on...";
          try { await NX.api("POST", "/hotspot", { on: true, name, password: pw }); NX.setData("hotspot", { name, pw }); NX.toast("Mobile hotspot is on: " + name + "."); fillHot(); }
          catch (er) { m.textContent = er.message; b.disabled = false; } };
      }
      // 5.0.2: share a saved network: its password and a QR code a phone's camera joins with. A child's account can't,
      // a guest can't, and everyone else types their own password first (someone walking past can't read it off the screen).
      // 5.0.2, like Windows: Cleanup recommendations. Temporary files and the Recycle Bin, then big files and downloads
      // nobody has changed for 30 days, each with a box to tick. Files go to the Recycle Bin, so they can come back.
      async function cleanRec(st, gb) {
        if (NX.family && NX.family.isKid && NX.family.isKid()) { NX.toast("Ask a parent to clean up the storage."); return; }
        const box = document.createElement("div"); box.className = "nx-ask s-crec"; body.appendChild(box);
        const end = () => box.remove(); box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); end(); } });
        box.innerHTML = `<div class="nx-ask-card" role="dialog" aria-label="Cleanup recommendations"><b>Cleanup recommendations</b><p class="s-note">Looking through your folders...</p></div>`;
        let r; try { r = await NX.api("GET", "/storage/suggest"); } catch (e) { box.querySelector("p").textContent = e.message; setTimeout(end, 2500); return; }
        if (!box.isConnected) return;
        const day = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
        const item = (k, i, name, sub, size, on) => `<label class="s-cri"><input type="checkbox" data-k="${k}" data-i="${i}" data-sz="${size}" ${on ? "checked" : ""}><span><b>${NX.esc(name)}</b><small>${NX.esc(sub)}</small></span><em>${gb(size)}</em></label>`;
        const sec = (title, note, rows) => rows ? `<h4>${title}</h4>${note ? `<p class="s-note">${note}</p>` : ""}${rows}` : "";
        const temp = (st.cache || 0) > 0 ? item("cache", 0, "Temporary files", "Website and app caches. They come back by themselves when needed.", st.cache, true) : "";
        const bin = st.trash > 0 ? item("bin", 0, "Recycle Bin", "Things you've already deleted. They can't come back after this.", st.trash, false) : "";
        const big = r.big.map((f, i) => item("f", "b" + i, f.name, f.folder + " · changed " + day(f.mtime), f.size, false)).join("");
        const old = r.old.map((f, i) => item("f", "o" + i, f.name, "Not changed since " + day(f.mtime), f.size, false)).join("");
        // duplicate files: each copy has a box, the newest copy is listed first, and one copy of each always stays
        const D = (r.dups && r.dups.groups) || [], dup = D.map((g, gi) => `<div class="s-crg" data-g="${gi}"><p class="s-crgh">${NX.esc(g.files[0].name)} <small>${g.files.length} copies, ${gb(g.size)} each</small></p>${g.files.map((f, j) => item("f", "d" + gi + "_" + j, f.folder, (j === 0 ? "Newest. " : "") + "Changed " + day(f.mtime), g.size, false).replace('data-k="f"', 'data-k="f" data-g="' + gi + '"')).join("")}</div>`).join("");
        const files = { ...Object.fromEntries(r.big.map((f, i) => ["b" + i, f.path])), ...Object.fromEntries(r.old.map((f, i) => ["o" + i, f.path])), ...Object.fromEntries(D.flatMap((g, gi) => g.files.map((f, j) => ["d" + gi + "_" + j, f.path]))) };
        const any = temp || bin || big || old || dup;
        box.innerHTML = `<form class="nx-ask-card" role="dialog" aria-label="Cleanup recommendations"><b>Cleanup recommendations</b>${any ? `<div class="s-crl">${sec("Temporary files", "", temp + bin)}${sec("Large files", "Over " + gb(r.bigOver) + ". Files you pick go to the Recycle Bin, so you can still get them back.", big)}${sec("Old downloads", "Files in Downloads nobody has changed for 30 days.", old)}${sec("Duplicate files", "The same file in more than one place. Tick the copies you don't need: one copy of each always stays.", dup)}${r.partial ? `<p class="s-note">There were too many files to look through them all.</p>` : ""}</div>` : `<p>Nothing to clean up right now. Nice and tidy.</p>`}<div><button type="button" class="btn" data-x>${any ? "Cancel" : "Close"}</button>${any ? `<button type="submit" class="btn primary">Clean up</button>` : ""}</div></form>`;
        const f = box.querySelector("form"), go = f.querySelector("[type=submit]");
        const total = () => { const t = [...f.querySelectorAll("input:checked")].reduce((a, c) => a + +c.dataset.sz, 0); if (go) { go.textContent = t ? "Clean up " + gb(t) : "Clean up"; go.disabled = !t; } };
        f.addEventListener("change", (e) => { const c = e.target, g = c.dataset && c.dataset.g; if (g != null && c.checked) { const all = [...f.querySelectorAll('input[data-g="' + g + '"]')]; if (all.every((x) => x.checked)) { c.checked = false; NX.toast("One copy always stays. Untick another copy first if you want to keep this one."); } } total(); }); total();
        box.querySelector("[data-x]").onclick = end; (go || box.querySelector("[data-x]")).focus();
        f.onsubmit = async (e) => { e.preventDefault(); const on = [...f.querySelectorAll("input:checked")]; if (!on.length) return; go.disabled = true; go.textContent = "Cleaning up...";
          const bad = []; let freed = 0; const has = (k) => on.some((c) => c.dataset.k === k);
          // the Recycle Bin first, so files picked here still land in it afterwards
          if (has("bin")) { try { await NX.fs.emptyTrash(); freed += st.trash; } catch (er) { bad.push(er.message); } }
          if (has("cache")) { try { const x = await NX.api("POST", "/storage/clean"); freed += x.freed || 0; } catch (er) { bad.push(er.message); } }
          const paths = on.filter((c) => c.dataset.k === "f").map((c) => files[c.dataset.i]).filter(Boolean);
          if (paths.length) { try { await NX.fs.remove(paths, false); } catch (er) { bad.push(er.message); } }
          end(); NX.toast(bad.length ? bad[0] : (paths.length ? paths.length + (paths.length === 1 ? " file went" : " files went") + " to the Recycle Bin" + (freed ? " and " + gb(freed) + " was freed." : ".") : "Cleaned up " + gb(freed) + "."));
          fillStorage(); };
      }
      async function shareWifi(name) {
        const me = NX.me; if (!me) return;
        if (NX.family && NX.family.isKid()) { NX.toast("Ask a parent to share the Wi-Fi password."); return; }
        if (me.guest) { NX.toast("Sign in to your own account to share Wi-Fi passwords."); return; }
        const box = document.createElement("div"); box.className = "nx-ask s-wshare"; body.appendChild(box);
        const end = () => box.remove();
        box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); end(); } });
        const show = (r) => {
          const qr = r.enterprise ? "" : hotQR(r.ssid, r.open ? "" : r.password, r.wep ? "WEP" : "WPA");
          box.innerHTML = `<div class="nx-ask-card" role="dialog" aria-label="Share ${NX.esc(name)}"><b>Share ${NX.esc(r.ssid)}</b>${r.enterprise ? `<p>This network has its own username and password for each person, so there's no single password to share.</p>` : `<div class="s-wsq">${qr}<div><p>${r.open ? "This network has no password. Anyone nearby can join it." : "Point a phone's camera at the code to join. Or type the password:"}</p>${r.open ? "" : `<div class="s-wsp"><code class="s-wspw">${NX.esc(r.password)}</code><button class="btn" data-copy>Copy</button></div>`}</div></div>`}<div><button class="btn primary" data-x>Done</button></div></div>`;
          box.querySelector("[data-x]").onclick = end; box.querySelector("[data-x]").focus();
          const c = box.querySelector("[data-copy]"); if (c) c.onclick = async () => { try { await navigator.clipboard.writeText(r.password); NX.toast("Password copied."); } catch (e) { NX.toast("It couldn't be copied. Select it and press Ctrl + C."); } };
        };
        box.innerHTML = `<form class="nx-ask-card" role="dialog" aria-label="Share ${NX.esc(name)}"><b>Share ${NX.esc(name)}</b><p>To show this network's password, type the password you sign in with${NX.hasPin && NX.hasPin(me.id) ? " (not your PIN)" : ""}.</p><input type="password" maxlength="128" aria-label="Your password" autocomplete="off"><p class="s-msg"></p><div><button type="button" class="btn" data-x>Cancel</button><button class="btn primary" type="submit">Show</button></div></form>`;
        const f = box.querySelector("form"), pi = f.querySelector("input"), msg = f.querySelector(".s-msg");
        box.querySelector("[data-x]").onclick = end; NX.focusSoon(() => pi, 30);
        f.onsubmit = async (e) => { e.preventDefault(); const sb = f.querySelector("[type=submit]"); sb.disabled = true;
          try { await NX.checkPassword(me.id, pi.value); } catch (er) { msg.textContent = er.message; pi.value = ""; pi.focus(); sb.disabled = false; return; }
          try { show(await NX.api("POST", "/wifi/secret", { name })); } catch (er) { msg.textContent = er.message; sb.disabled = false; } };
      }
      // networks this computer remembers (Forget one that keeps failing)
      async function fillKnown() {
        const box = q$("#s-known"); if (!box) return; let k;
        try { k = (await NX.api("GET", "/wifi/known")).known; } catch (e) { box.innerHTML = `<p class="s-note">${NX.esc(e.message)}</p>`; return; }
        if (!q$("#s-known")) return;
        box.innerHTML = k.length ? k.map((n, i) => `<div class="s-net"><span class="s-sig">${NX.icon("wifi", 20)}</span><span class="s-nn"><b>${NX.esc(n)}</b><small>Saved</small></span><button class="btn" data-share="${i}">Share</button><button class="btn" data-forget="${i}">Forget</button></div>`).join("") : `<p class="s-note">No saved networks yet. Networks you connect to are remembered here.</p>`;
        box.querySelectorAll("[data-share]").forEach((b) => (b.onclick = () => shareWifi(k[+b.dataset.share])));
        box.querySelectorAll("[data-forget]").forEach((b) => (b.onclick = async () => { const n = k[+b.dataset.forget]; b.disabled = true; try { await NX.api("POST", "/wifi/forget", { name: n }); NX.toast("Forgot " + n + ". Connect again to type its password."); } catch (e) { NX.toast(e.message); } fillKnown(); fillWifi(); }));
      }
      function wireHidden() {
        const go = q$("#s-hidgo"), f = q$("#s-hidf"); if (!go || !f) return;
        go.onclick = () => { f.hidden = !f.hidden; if (!f.hidden) f.querySelector("[name=ssid]").focus(); };
        f.onsubmit = async (e) => {
          e.preventDefault(); const msg = q$("#s-hidmsg"), ssid = f.ssid.value.trim(), password = f.pw.value, sub = f.querySelector("[type=submit]");
          if (!ssid) { msg.textContent = "Type the network's name."; return; }
          sub.disabled = true; msg.textContent = "Connecting...";
          try { await NX.api("POST", "/wifi/hidden", { ssid, password }); msg.textContent = ""; f.reset(); f.hidden = true; NX.toast("Connected to " + ssid + "."); fillWifi(); fillKnown(); }
          catch (er) { msg.textContent = er.message; }
          sub.disabled = false;
        };
      }
      // the network troubleshooter: run, try to fix, save a report to Documents
      function wireTrouble() {
        const go = q$("#s-diag"); if (!go) return;
        const draw = (d) => {
          const o = q$("#s-diagout"); if (!o) return;
          o.innerHTML = `<div class="s-diag ${d.ok ? "ok" : "bad"}"><b>${d.ok ? "Everything works" : NX.esc(d.summary)}</b></div>` +
            d.checks.map((c) => `<div class="s-dc ${c.ok ? "ok" : "bad"}"><span class="s-dci">${NX.icon(c.ok ? "check" : "close", 14)}</span><span><b>${NX.esc(c.title)}</b>${c.detail ? `<small>${NX.esc(c.detail)}</small>` : ""}</span></div>`).join("") +
            `<div class="s-dacts">${d.ok ? "" : `<button class="btn primary" id="s-dfix">Try to fix</button>`}<button class="btn" id="s-drep">Save a report to Documents</button></div>`;
          const fx = q$("#s-dfix"); if (fx) fx.onclick = () => run(true);
          q$("#s-drep").onclick = async () => { try { const r = await NX.api("POST", "/net/report"); NX.toast("Saved the report to " + r.path.split("/").filter(Boolean).join(" > ") + "."); } catch (e) { NX.toast(e.message); } };
        };
        const run = async (fix) => {
          const o = q$("#s-diagout"); if (o) o.innerHTML = `<p class="s-note">${fix ? "Trying to fix it..." : "Checking..."}</p>`; go.disabled = true;
          try { const d = await NX.api("POST", "/net/diagnose", { fix: !!fix }); draw(d); if (fix) { NX.toast(d.ok ? "Fixed. Everything works now." : "That didn't fix it: " + d.summary); fillWifi(); } }
          catch (e) { if (q$("#s-diagout")) q$("#s-diagout").innerHTML = `<p class="s-note">${NX.esc(e.message)}</p>`; }
          go.disabled = false;
        };
        go.onclick = () => run(false);
      }
      // how full the USB is, and what uses the space
      function fillScreenTime() {
        const box = q$("#s-st"); if (!box || !NX.screenTime) return;
        const t = Object.entries(NX.screenTime()).filter(([id]) => NX.apps[id]).sort((a, b) => b[1] - a[1]), total = t.reduce((n, x) => n + x[1], 0), max = Math.max(1, ...t.map((x) => x[1]));
        const hm = (s) => { const m = Math.round(s / 60); return m < 1 ? "under a minute" : m < 60 ? m + " min" : Math.floor(m / 60) + " h " + (m % 60) + " min"; };
        // the last 7 days as bars (today on the right)
        const days = Array.from({ length: 7 }, (_, k) => { const d = new Date(); d.setDate(d.getDate() - 6 + k); const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); return { d, s: Object.values(NX.screenTime(key)).reduce((n, x) => n + x, 0) }; }), wmax = Math.max(60, ...days.map((x) => x.s));
        const weekHTML = `<div class="s-stweek">${days.map((x, k) => `<div class="s-stday ${k === 6 ? "on" : ""}" title="${hm(x.s)}"><i style="height:${Math.max(2, Math.round((x.s / wmax) * 100))}%"></i><span>${k === 6 ? "Today" : x.d.toLocaleDateString(undefined, { weekday: "short" })}</span></div>`).join("")}</div>`;
        box.innerHTML = t.length ? `<div class="s-sth"><b>${hm(total)}</b><small>with apps open today</small></div>${weekHTML}<div class="s-stlist">${t.slice(0, 6).map(([id, s]) => `<div class="s-str"><span class="s-stn">${NX.icon(NX.apps[id].icon || id, 18)}${NX.esc(NX.apps[id].name)}</span><span class="s-strb"><i style="width:${Math.max(3, Math.round((s / max) * 100))}%"></i></span><b>${hm(s)}</b></div>`).join("")}</div><p class="s-note">Counted only on this computer, for the last 7 days.</p>` : `<p class="s-note">How long you use each app shows up here during the day. It's counted only on this computer.</p>`;
      }
      // 4.10.1: Mouse keys, in every app (system/helper/mousekeys.js); an older USB doesn't have them
      async function fillMouseKeys() {
        const box = q$("#s-mkeys"); if (!box) return; let m; try { m = await NX.api("GET", "/mousekeys"); } catch (e) { return; }
        if (!q$("#s-mkeys")) return;
        box.innerHTML = row("mouse", "Mouse keys", m.available ? "Move the pointer with the number pad: 8, 2, 4 and 6 move it, 5 clicks. If it doesn't move, press Num Lock" : "These come with the Nebulux OS 4.10.1 USB. Write the new Nebulux OS to your USB to get them", m.available ? toggle("mouseKeys", !!NX.prefs().mouseKeys) : "");
        const i = box.querySelector("[data-pref=mouseKeys]"); if (i) i.onchange = async () => { const s = i.parentElement.querySelector("span"); try { await NX.api("POST", "/mousekeys", { on: i.checked }); NX.setPref("mouseKeys", i.checked); if (s) s.textContent = i.checked ? "On" : "Off"; } catch (e) { NX.toast(e.message); i.checked = !i.checked; } };
        fillFilterKeys(m.available);
      }
      // 4.10.1: Filter keys: keys count only when held a moment, and a key pressed twice right away counts once
      function fillFilterKeys(available) {
        const box = q$("#s-mkeys"); if (!box || !available) return; const p = NX.prefs(), on = !!p.filterKeys, hold = p.filterHold != null ? +p.filterHold : 500, bounce = p.filterBounce !== false;
        const more = on ? row("time", "Hold a key this long before it counts", "Short taps by mistake are ignored", `<select class="s-sel" data-fkhold aria-label="Hold a key this long">${[[0, "No wait"], [300, "0.3 seconds"], [500, "0.5 seconds"], [1000, "1 second"], [1500, "1.5 seconds"]].map(([v, t]) => `<option value="${v}" ${hold === v ? "selected" : ""}>${t}</option>`).join("")}</select>`) + row("keyboard", "Ignore a key pressed twice quickly", "Only the first press counts for half a second", toggle("filterBounce", bounce)) : "";
        box.insertAdjacentHTML("beforeend", `<div id="s-fkeys">${row("keyboard", "Filter keys", "Ignore short or repeated key presses, for hands that shake or tap keys by mistake", toggle("filterKeys", on))}${more}</div>`);
        const send = async () => { const q = NX.prefs(); try { await NX.api("POST", "/filterkeys", { on: !!q.filterKeys, hold: q.filterHold != null ? +q.filterHold : 500, bounce: q.filterBounce !== false }); } catch (e) { NX.toast(e.message); } };
        const redraw = () => { const f = q$("#s-fkeys"); if (f) f.remove(); fillFilterKeys(true); };
        const t = box.querySelector("[data-pref=filterKeys]"); t.onchange = async () => { NX.setPref("filterKeys", t.checked); await send(); redraw(); };
        const s = box.querySelector("[data-fkhold]"); if (s) s.onchange = () => { NX.setPref("filterHold", +s.value); send(); };
        const bo = box.querySelector("[data-pref=filterBounce]"); if (bo) bo.onchange = () => { NX.setPref("filterBounce", bo.checked); const sp = bo.parentElement.querySelector("span"); if (sp) sp.textContent = bo.checked ? "On" : "Off"; send(); };
      }
      // 4.10.1: touchpad gestures (js/gestures.js); an older USB doesn't have the touchpad reader
      async function fillGest() {
        const box = q$("#s-gest"); if (!box) return; let g; try { g = await NX.api("GET", "/gestures"); } catch (e) { return; }
        if (!q$("#s-gest")) return;
        const on = NX.prefs().gestures !== false && g.available;
        box.innerHTML = row("mouse", "Three- and four-finger gestures", g.available ? "Three fingers up shows every window, down shows the desktop, left or right goes to the app used before. Four fingers left or right changes desktops" : "These come with the Nebulux OS 4.10.1 USB. Write the new Nebulux OS to your USB to get them", g.available ? toggle("gestures", on) : "");
        const i = box.querySelector("[data-pref=gestures]"); if (i) i.onchange = () => { NX.setPref("gestures", i.checked); const s = i.parentElement.querySelector("span"); if (s) s.textContent = i.checked ? "On" : "Off"; };
      }
      // 4.10.1: resolution, refresh rate and orientation, for each screen; a change asks "Keep these display settings?"
      async function fillRes() {
        const box = q$("#s-res"); if (!box) return; let d;
        try { d = await NX.api("POST", "/display/modes", {}); } catch (e) { return; }
        if (!q$("#s-res") || !d.screens || !d.screens.length) return;
        const hz = (r) => (Math.round(r * 100) / 100) + " Hz", ORI = [["normal", "Landscape"], ["left", "Portrait"], ["inverted", "Landscape (flipped)"], ["right", "Portrait (flipped)"]];
        box.innerHTML = d.screens.map((s, i) => {
          const size = s.sizes.find((z) => z.w === s.w && z.h === s.h) || s.sizes[0] || { rates: [] };
          return `${d.screens.length > 1 ? `<div class="s-sub">${NX.esc(s.label)}</div>` : ""}<div data-res="${i}">`
            + row("display", "Display resolution", "How sharp things look. The recommended size fits this screen best", `<select class="s-sel" data-r="size" aria-label="Display resolution">${s.sizes.map((z) => `<option value="${z.w}x${z.h}" ${z.w === s.w && z.h === s.h ? "selected" : ""}>${z.w} x ${z.h}${z.recommended ? " (Recommended)" : ""}</option>`).join("")}</select>`)
            + row("display", "Refresh rate", "How many times a second the picture changes. Higher is smoother", `<select class="s-sel" data-r="rate" aria-label="Refresh rate">${size.rates.map((r) => `<option value="${r}" ${Math.abs(r - s.rate) < .005 ? "selected" : ""}>${hz(r)}</option>`).join("")}</select>`)
            + row("display", "Display orientation", "Turn the picture, for a screen standing on its side", `<select class="s-sel" data-r="rotate" aria-label="Display orientation">${ORI.map(([v, t]) => `<option value="${v}" ${s.rotate === v ? "selected" : ""}>${t}</option>`).join("")}</select>`) + `</div>`;
        }).join("");
        box.querySelectorAll("[data-res]").forEach((g) => {
          const s = d.screens[+g.dataset.res], sel = (k) => g.querySelector(`[data-r=${k}]`);
          // a new size gets its own best rate
          sel("size").onchange = () => { const [w, h] = sel("size").value.split("x").map(Number), z = s.sizes.find((x) => x.w === w && x.h === h); sel("rate").innerHTML = z.rates.map((r, i) => `<option value="${r}" ${i === 0 ? "selected" : ""}>${hz(r)}</option>`).join(""); go(); };
          sel("rate").onchange = go; sel("rotate").onchange = go;
          async function go() {
            const [w, h] = sel("size").value.split("x").map(Number), want = { name: s.name, w, h, rate: +sel("rate").value, rotate: sel("rotate").value, trial: true };
            let r; try { r = await NX.api("POST", "/display/mode", want); } catch (e) { NX.toast(e.message); fillRes(); return; }
            const keep = await keepAsk();
            if (keep) await NX.api("POST", "/display/keep", { name: s.name }).catch(() => {});
            else await NX.api("POST", "/display/mode", { name: s.name, ...r.before }).catch((e) => NX.toast(e.message));
            fillRes();
          }
        });
      }
      // "Keep these display settings?": with no answer in 15 seconds the screen goes back, like on other computers
      function keepAsk() {
        return new Promise((done) => {
          const box = document.createElement("div"); box.className = "nx-ask res-keep"; box.style.cssText = "position:fixed;z-index:2147483000";
          let n = 15;
          box.innerHTML = `<form class="nx-ask-card" role="alertdialog" aria-label="Keep these display settings?"><b>Keep these display settings?</b><p>Going back to the old ones in <span class="rk-n">${n}</span> seconds.</p><div><button type="button" class="btn" data-x="1">Revert</button><button type="submit" class="btn primary">Keep changes</button></div></form>`;
          document.body.appendChild(box);
          const end = (v) => { clearInterval(t); box.remove(); done(v); }, f = box.querySelector("form");
          const t = setInterval(() => { n -= 1; box.querySelector(".rk-n").textContent = n; if (n <= 0) end(false); }, 1000);
          f.onsubmit = (e) => { e.preventDefault(); end(true); }; box.querySelector("[data-x]").onclick = () => end(false);
          NX.focusSoon(() => f.querySelector("[type=submit]"), 50);
        });
      }
      // 4.10.0: the graphics chip for Nebulux OS itself (a try first: the screen starts again and asks to keep it)
      async function fillShellGpu() {
        const box = q$("#s-shellgpu"); if (!box) return; let g;
        try { g = await NX.api("GET", "/shellgpu"); } catch (e) { return; }
        if (!q$("#s-shellgpu") || !g.chip || g.forced || !g.works) return;
        const on = g.state === "on" || g.state === "trying" || g.state === "trial";
        box.innerHTML = row("display", "Use the graphics chip for Nebulux OS", "Smoother windows, menus and see-through effects. The screen starts again to try it, and goes back by itself if it doesn't look right", `<label class="tg"><input type="checkbox" id="s-shellgpu-t" ${on ? "checked" : ""}><i></i><span>${on ? "On" : "Off"}</span></label>`);
        const t = q$("#s-shellgpu-t"); if (t) t.onchange = async () => {
          const want = t.checked; t.checked = !want;
          const ok = await NX.ask(body, { title: want ? "Try the graphics chip?" : "Stop using the graphics chip?", text: want ? "Save your work first: the screen goes dark for a moment and starts again. Then click Keep it if everything looks right; with no answer it goes back by itself." : "Save your work first: the screen goes dark for a moment and starts again with safe graphics.", ok: "Start again now" });
          if (!ok) return;
          try { await NX.saveNow(); const r = await NX.api("POST", "/shellgpu", { on: want }); t.checked = want; const lab = t.parentElement.querySelector("span"); if (lab) lab.textContent = want ? "On" : "Off"; if (!r.restart) NX.toast(want ? "The graphics chip is on." : "The graphics chip is off."); } catch (e) { NX.toast(e.message); }
        };
      }
      // 4.8.3: apps from the web (YouTube, Minecraft Classic...) can use the graphics chip, so they don't lag
      async function fillAppGpu() {
        const box = q$("#s-appgpu"); if (!box) return; let g;
        try { g = await NX.api("GET", "/webapp/gpu"); } catch (e) { return; }
        if (!q$("#s-appgpu") || !g.chip) return;
        box.innerHTML = row("display", "Use the graphics chip for apps", "Makes videos and games in apps like YouTube and Minecraft Classic smooth. Turn it off if an app opens as a blank window", `<label class="tg"><input type="checkbox" id="s-appgpu-t" ${g.on ? "checked" : ""}><i></i><span>${g.on ? "On" : "Off"}</span></label>`);
        const t = q$("#s-appgpu-t"); if (t) t.onchange = async () => { const lab = t.parentElement.querySelector("span"); if (lab) lab.textContent = t.checked ? "On" : "Off"; try { await NX.api("POST", "/webapp/gpu", { on: t.checked }); NX.toast(t.checked ? "Apps use the graphics chip the next time they open." : "Apps draw without the graphics chip the next time they open."); } catch (e) { NX.toast(e.message); t.checked = !t.checked; } };
      }
      async function fillStorage() {
        const box = q$("#s-store"); if (!box) return; let s;
        try { s = await NX.api("GET", "/storage"); } catch (e) { box.innerHTML = `<p class="s-note">${NX.esc(e.message)}</p>`; return; }
        if (!q$("#s-store")) return;
        const gb = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : b > 0 ? Math.max(1, Math.round(b / 1e3)) + " KB" : "0 KB";
        const pct = s.total ? Math.min(100, Math.round((s.used / s.total) * 100)) : 0;
        const rows = [...s.folders, ["Apps from the Nebulux Store", s.apps], ["Recycle Bin", s.trash], ["Temporary files (website and app caches)", s.cache || 0]].filter((r) => r[1] > 0).sort((a, b) => b[1] - a[1]);
        const max = Math.max(1, ...rows.map((r) => r[1]));
        const sv = NX.persistent === false || !s.persistent ? await NX.savingInfo() : { state: "on" }; if (q$("#s-store") !== box) return; // 5.1: turn on saving on this USB
        box.innerHTML = `${sv.state === "on" ? "" : `<div class="s-sv${sv.state === "restart" ? " ok" : ""}">${NX.icon("fusb", 32)}<span><b>${sv.state === "restart" ? "Saving is on" : "This USB doesn't save changes"}</b><small>${sv.state === "restart" ? "It starts when the computer restarts. What you've done so far is kept." : sv.state === "can" ? `Everything is gone when the computer turns off. Nebulux OS can use the empty room on it (${NX.savingRoom(sv.bytes)}) to keep your things.` : NX.esc(NX.savingWhy(sv))}</small></span>${sv.state === "can" ? `<button class="btn primary" id="s-svon">Turn on saving</button>` : sv.state === "restart" ? `<button class="btn primary" id="s-svgo">Restart now</button>` : ""}</div>`}<div class="s-sth"><b>${gb(s.free)} free</b><small>of ${gb(s.total)} ${s.persistent ? "on this USB" : "(in memory: this USB doesn't save changes)"}</small></div>
          <div class="s-stbar ${pct > 90 ? "full" : pct > 75 ? "high" : ""}"><i style="width:${pct}%"></i></div>
          ${rows.length ? `<div class="s-stlist">${rows.map((r) => { const go = s.folders.some((f) => f[0] === r[0]) ? "f:" + r[0] : r[0] === "Recycle Bin" ? "bin" : r[0] === "Apps from the Nebulux Store" ? "apps" : ""; return `<${go ? `button type="button" data-stgo="${NX.esc(go)}" title="Open ${NX.esc(r[0])}"` : "div"} class="s-str"><span>${NX.esc(r[0])}</span><span class="s-strb"><i style="width:${Math.max(2, Math.round((r[1] / max) * 100))}%"></i></span><b>${gb(r[1])}</b></${go ? "button" : "div"}>`; }).join("")}</div>` : ""}
          <div class="s-dacts"><button class="btn" id="s-strec" title="Big files, old downloads, temporary files and the Recycle Bin">Cleanup recommendations</button>${NX.apps.diskmgmt ? `<button class="btn" id="s-stdisks" title="Every disk and USB drive, and their parts">Disks and volumes</button>` : ""}${(s.cache || 0) > 0 ? `<button class="btn primary" id="s-stclean" title="Website and app caches. Your files, sign-ins and settings stay.">Clean up ${gb(s.cache)} of temporary files</button>` : ""}${s.trash > 0 ? `<button class="btn" id="s-stempty">Empty the Recycle Bin (${gb(s.trash)})</button>` : ""}</div>
          ${(s.slow || []).length ? `<p class="s-note">Not counted this time, because it took too long: ${NX.esc(s.slow.join(", "))}. Open this page again in a minute.</p>` : ""}
          ${pct > 90 ? `<p class="s-note">The USB is almost full. Delete files you don't need, empty the Recycle Bin, or uninstall apps.</p>` : ""}`;
        { const a = q$("#s-svon"), b = q$("#s-svgo"); if (a) a.onclick = () => NX.turnOnSaving(); if (b) b.onclick = () => NX.shell.power("restart"); }
        { const dk = q$("#s-stdisks"); if (dk) dk.onclick = () => NX.open("diskmgmt"); }
        { const rc = q$("#s-strec"); if (rc) rc.onclick = () => cleanRec(s, gb); }
        const em = q$("#s-stempty"); if (em) em.onclick = async () => { em.disabled = true; try { await NX.fs.emptyTrash(); NX.toast("The Recycle Bin is empty."); } catch (e) { NX.toast(e.message); } fillStorage(); };
        // 4.8.5: each folder opens in File Explorer, so you can see what takes up the room
        box.querySelectorAll("[data-stgo]").forEach((b) => (b.onclick = async () => { const g = b.dataset.stgo; if (g === "apps") { NX.open("settings", { page: "apps" }); return; } if (g === "bin") { NX.open("files", { path: "::trash" }); return; } try { NX.open("files", { path: await NX.folder(g.slice(2)) }); } catch (e) { NX.toast(e.message); } }));
        const cl = q$("#s-stclean"); if (cl) cl.onclick = async () => { cl.disabled = true; cl.textContent = "Cleaning up..."; try { const r = await NX.api("POST", "/storage/clean"); NX.toast(r.freed > 0 ? "Cleaned up " + gb(r.freed) + "." : "Cleaned up. There wasn't much to free."); } catch (e) { NX.toast(e.message); } fillStorage(); };
      }
      // 5.0.0: Input: which microphone, how loud it records, mute, and a meter to test it
      let micStream = null; const micStop = () => { if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; } };
      async function fillMic() {
        const box = q$("#s-mic"); if (!box) return; let m;
        try { m = await NX.api("GET", "/mic"); } catch (e) { box.innerHTML = `<p class="s-note">${NX.esc(e.message)}</p>`; return; }
        if (q$("#s-mic") !== box) return; // 5.0.9: the page was drawn again while waiting (typing in Find a setting): that drawing fills its own
        if (!m.inputs.length) { box.innerHTML = `<p class="s-note">No microphone found. Plug one in, or use a headset with a microphone.</p>`; return; }
        box.innerHTML = `${m.inputs.length > 1 ? `<div class="s-microw"><span>Microphone</span><select class="s-sel" id="s-micsel" aria-label="Microphone">${m.inputs.map((i) => `<option value="${NX.esc(i.id)}" ${i.active ? "selected" : ""}>${NX.esc(i.label)}</option>`).join("")}</select></div>` : `<div class="s-microw"><span>Microphone</span><b>${NX.esc(m.inputs[0].label)}</b></div>`}
          <div class="s-microw"><span>Input volume</span><input type="range" class="sl" id="s-micvol" min="0" max="150" step="5" value="${m.volume}" aria-label="Input volume"><b class="s-micv">${m.volume}%</b></div>
          <div class="s-microw"><span>Mute the microphone</span><label class="tg"><input type="checkbox" id="s-micmute" ${m.muted ? "checked" : ""}><i></i><span>${m.muted ? "On" : "Off"}</span></label></div>
          <div class="s-microw s-mictest"><button class="btn" id="s-mictest">Test your microphone</button><div class="s-micmeter" aria-hidden="true"><i></i></div><small class="s-micmsg" role="status">${m.muted ? "The microphone is muted." : "Speak and watch the bar move."}</small></div>`;
        const sel = q$("#s-micsel"); if (sel) sel.onchange = async () => { try { await NX.api("POST", "/mic", { id: sel.value }); NX.toast("Now using " + sel.options[sel.selectedIndex].text + "."); } catch (e) { NX.toast(e.message); } fillMic(); };
        const vol = q$("#s-micvol"), vt = box.querySelector(".s-micv"); let vT = 0;
        vol.oninput = (e) => { e.stopPropagation(); vt.textContent = vol.value + "%"; clearTimeout(vT); vT = setTimeout(() => NX.api("POST", "/mic", { volume: +vol.value }).catch((er) => NX.toast(er.message)), 150); };
        vol.onchange = (e) => e.stopPropagation();
        const mu = q$("#s-micmute"); mu.onchange = async (e) => { e.stopPropagation(); try { await NX.api("POST", "/mic", { muted: mu.checked }); NX.toast(mu.checked ? "The microphone is muted." : "The microphone is on."); } catch (er) { NX.toast(er.message); } fillMic(); };
        const tb = q$("#s-mictest"), bar = box.querySelector(".s-micmeter i"), msg = box.querySelector(".s-micmsg");
        tb.onclick = async () => {
          if (micStream) { micStop(); tb.textContent = "Test your microphone"; bar.style.width = "0"; return; }
          try { micStream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { msg.textContent = "The microphone couldn't be used: " + (e && e.name === "NotAllowedError" ? "it isn't allowed in Privacy & security." : e && e.name === "NotFoundError" ? "none was found." : (e && e.message) || e); return; }
          tb.textContent = "Stop"; msg.textContent = "Speak and watch the bar move."; const ac = NX.audio(); if (!ac) return;
          const an = ac.createAnalyser(); an.fftSize = 512; const src = ac.createMediaStreamSource(micStream); src.connect(an); const buf = new Uint8Array(an.fftSize); let peak = 0; const t0 = NX.tick(), mine = micStream;
          const tick = () => { if (micStream !== mine || !bar.isConnected) { src.disconnect(); if (micStream === mine) micStop(); return; }
            an.getByteTimeDomainData(buf); let s = 0; for (const x of buf) s += (x - 128) * (x - 128); const lvl = Math.min(1, Math.sqrt(s / buf.length) / 40); peak = Math.max(peak, lvl); bar.style.width = Math.round(lvl * 100) + "%";
            if (NX.tick() - t0 > 15000) { micStop(); src.disconnect(); tb.textContent = "Test your microphone"; bar.style.width = "0"; msg.textContent = peak > 0.15 ? "Your microphone works." : "Hardly anything was heard. Turn the input volume up, or check that the right microphone is picked."; return; }
            requestAnimationFrame(tick); };
          tick(); };
      }
      // 5.0.0: the clock: set from a time server, and Sync now
      async function fillTimeSync() {
        const box = q$("#s-tsync"); if (!box) return; let s;
        try { s = await NX.api("GET", "/timesync"); } catch (e) { return; }
        if (!q$("#s-tsync")) return;
        const when = s.last ? "Last synced at " + NX.fmtTime(new Date(s.last)) + ". " : "";
        box.innerHTML = row("time", "Set time automatically", s.synced ? when + "The clock is right: it is set from " + NX.esc(s.server || "a time server") + "." : "Not synced yet. Connect to the internet, or press Sync now.", `<button class="btn" id="s-tsnow">Sync now</button>`);
        const b = q$("#s-tsnow"); b.onclick = async () => { b.disabled = true; b.textContent = "Syncing..."; try { await NX.api("POST", "/timesync"); NX.toast("The clock is synced with the time server."); } catch (e) { NX.toast(e.message); } fillTimeSync(); };
      }
      async function fillAudio() {
        if (!q$("#s-alist")) return; let a;
        try { a = await NX.api("GET", "/audio"); } catch (e) { const b0 = q$("#s-alist"); if (b0) b0.innerHTML = `<p class="s-note">${NX.esc(e.message)}</p>`; return; }
        const b = q$("#s-alist"); if (!b) return;
        b.innerHTML = a.outputs.length ? a.outputs.map((o, i) => `<div class="s-net ${o.active ? "on" : ""}"><span class="s-sig">${NX.icon(/hdmi|tv/i.test(o.id + o.label) ? "tv" : "volume", 20)}</span><span class="s-nn"><b>${NX.esc(o.label)}</b><small>${o.active ? "Playing here" : ""}</small></span>${o.active ? "" : `<button class="btn" data-ao="${i}">Use this</button>`}</div>`).join("") : `<p class="s-note">No speakers were found.</p>`;
        b.querySelectorAll("[data-ao]").forEach((x) => (x.onclick = async () => { x.disabled = true; x.textContent = "Switching..."; try { await NX.api("POST", "/audio", { id: a.outputs[+x.dataset.ao].id }); NX.toast("Sound now plays on " + a.outputs[+x.dataset.ao].label + "."); } catch (e) { NX.toast(e.message); } fillAudio(); }));
      }
      async function fillCast() {
        const c = q$("#s-castc"), n = q$("#s-castn"); if (!c || !n) return; let s;
        try { s = await NX.api("GET", "/cast"); } catch (e) { n.textContent = e.message; return; }
        if (!s.available) { n.textContent = "Wireless display isn't available on this copy of Nebulux OS."; c.innerHTML = ""; return; }
        if (!s.running) { n.textContent = "Show Nebulux OS on a TV that supports Miracast (\"screen mirroring\" on many Samsung, LG and Roku TVs and Fire TV sticks). The computer's Wi-Fi needs to support it too."; c.innerHTML = `<button class="btn primary" data-cast="start">Connect</button>`; }
        else { n.textContent = "Pick your TV in the Network Displays window. Hide it when you're casting, and Stop to end."; c.innerHTML = `<button class="btn" data-cast="show">Show</button><button class="btn" data-cast="hide">Hide</button><button class="btn" data-cast="stop">Stop</button>`; }
        c.querySelectorAll("[data-cast]").forEach((x) => (x.onclick = async () => { x.disabled = true; try { await NX.api("POST", "/cast/" + x.dataset.cast); } catch (e) { NX.toast(e.message); } fillCast(); }));
      }

      // ---------- the real computer's Wi-Fi and Bluetooth (Nebulux OS from the USB) ----------
      function nativeWifi(p) { return nativeNet(p).split("<!--bt-->")[0]; }
      function nativeBt(p) { return nativeNet(p).split("<!--bt-->")[1]; }
      function nativeNet(p) {
        return `<div class="s-card s-hw"><div class="s-bth"><span class="s-hwt">${NX.icon("wifi", 20)}<b>Wi-Fi</b></span><span class="s-hwc"><button class="btn" id="s-wrefresh" ${p.wifi && !p.airplane ? "" : "hidden"}>Refresh</button>${toggle("wifi", p.wifi && !p.airplane)}</span></div><p class="s-note" id="s-netnow"></p><div id="s-wlist"><p class="s-note">Looking for networks...</p></div></div><!--bt-->
          <div class="s-card s-hw"><div class="s-bth"><span class="s-hwt">${NX.icon("bt", 20)}<b>Bluetooth</b></span><span class="s-hwc"><button class="btn primary" id="s-bscan" ${p.bt && !p.airplane ? "" : "hidden"}>Add device</button>${toggle("bt", p.bt && !p.airplane)}</span></div><div id="s-blist"><p class="s-note">Checking Bluetooth...</p></div></div>`;
      }
      const q$ = (s) => body.querySelector(s);
      let nets = [], wifiBusy = false;
      async function fillWifi() {
        if (wifiBusy || !q$("#s-wlist")) return;
        NX.api("GET", "/net").then((n) => { const e = q$("#s-netnow"); if (e) e.textContent = n.online ? (n.kind === "wifi" ? "Connected to " + n.name + "." : "Connected with a network cable.") : "Not connected to the internet."; }).catch(() => {});
        let w; try { w = await NX.api("GET", "/wifi"); } catch (e) { const b0 = q$("#s-wlist"); if (b0) b0.innerHTML = `<p class="s-note">${NX.esc(e.message)}</p>`; return; }
        const b = q$("#s-wlist"); if (!b || wifiBusy) return;
        if (!w.device) { b.innerHTML = `<p class="s-note">${NX.esc(w.error || "This computer has no Wi-Fi that Nebulux OS can use. A network cable works too.")}</p>`; return; }
        if (!w.on) { b.innerHTML = `<p class="s-note">${NX.esc(w.error || "Wi-Fi is off. Turn it on to see networks near you.")}</p>`; return; }
        nets = w.networks;
        b.innerHTML = nets.length ? nets.map((n, i) => `<div class="s-net ${n.active ? "on" : ""}"><span class="s-sig">${NX.icon("wifi", 20)}</span><span class="s-nn"><b>${NX.esc(n.ssid)}</b><small>${n.active ? "Connected" : n.enterprise ? "School or work network" : n.secure ? "Secured" : "Open"} · signal ${n.signal}%</small></span>${n.active ? `<button class="btn" data-wprop="1">Properties</button>` : ""}<button class="btn ${n.active ? "" : "primary"}" data-wc="${i}">${n.active ? "Disconnect" : "Connect"}</button></div>`).join("") : `<p class="s-note">No networks found yet. Press Refresh in a moment.</p>`;
        const wp = b.querySelector("[data-wprop]"); if (wp) wp.onclick = async () => {
          const row = wp.closest(".s-net"), old = row.nextElementSibling; if (old && old.classList.contains("s-wprops")) { old.remove(); return; }
          let d; try { d = await NX.api("GET", "/wifi/details"); } catch (e) { NX.toast(e.message); return; } if (!d.ssid) return;
          const it = [["Signal", d.signal ? d.signal + "%" : ""], ["Band", d.band + (d.channel ? " (channel " + d.channel + ")" : "")], ["Speed", d.rate], ["Security", d.security], ["IP address", d.ip], ["Router", d.gateway], ["DNS", (d.dns || []).join(", ")], ["Wi-Fi address", d.mac]].filter((x) => x[1]);
          row.insertAdjacentHTML("afterend", `<div class="s-wprops">${it.map(([k, v]) => `<div><span>${k}</span><b>${NX.esc(v)}</b></div>`).join("")}</div>`);
        };
        b.querySelectorAll("[data-wc]").forEach((btn) => (btn.onclick = () => {
          const n = nets[+btn.dataset.wc], row = btn.closest(".s-net");
          if (n.active) { btn.disabled = true; btn.textContent = "Disconnecting..."; NX.api("POST", "/wifi/disconnect").then(() => { NX.toast("Disconnected from " + n.ssid + "."); fillWifi(); }).catch((e) => { NX.toast(e.message); fillWifi(); }); return; }
          const connect = (password, done) => {
            wifiBusy = true;
            NX.api("POST", "/wifi/connect", { ssid: n.ssid, password }).then(() => { wifiBusy = false; NX.toast("Connected to " + n.ssid + "."); fillWifi(); }).catch((e) => { wifiBusy = false; done(e.message); });
          };
          if (!n.secure) { btn.disabled = true; btn.textContent = "Connecting..."; connect("", (m) => { btn.disabled = false; btn.textContent = "Connect"; NX.toast(m); }); return; }
          if (row.querySelector(".s-pwf")) { row.querySelector(".s-pwf input").focus(); return; }
          btn.hidden = true;
          const userBox = n.enterprise ? `<input class="s-pwu" maxlength="128" placeholder="Username" aria-label="Username for ${NX.esc(n.ssid)}" autocomplete="username">` : "";
          row.insertAdjacentHTML("beforeend", `<form class="s-pwf">${userBox}<input type="password" maxlength="${n.enterprise ? 128 : 63}" placeholder="${n.enterprise ? "Password" : "Network password"}" aria-label="Password for ${NX.esc(n.ssid)}" autocomplete="off"><button class="btn" type="button" data-show aria-label="Show password">Show</button><button class="btn primary" type="submit">Connect</button><button class="btn" type="button" data-cancel="1">Cancel</button><p class="s-msg"></p></form>`);
          const f = row.querySelector(".s-pwf"), pu = f.querySelector(".s-pwu"), pi = f.querySelector("input[type=password]"), sub = f.querySelector("[type=submit]"), cancel = f.querySelector("[data-cancel]"), msg = f.querySelector(".s-msg"); (pu || pi).focus();
          cancel.onclick = () => { f.remove(); btn.hidden = false; };
          const sh = f.querySelector("[data-show]"); if (sh) sh.onclick = () => { const v = pi.type === "password"; pi.type = v ? "text" : "password"; sh.textContent = v ? "Hide" : "Show"; pi.focus(); };
          f.onsubmit = (e) => {
            e.preventDefault();
            if (pu) { // a school or work network: a username and a password
              if (!pu.value.trim() || !pi.value) { msg.textContent = "Type your username and password."; return; }
              sub.disabled = true; sub.textContent = "Connecting..."; cancel.hidden = true; msg.textContent = ""; wifiBusy = true;
              NX.api("POST", "/wifi/connect", { ssid: n.ssid, username: pu.value.trim(), password: pi.value }).then(() => { wifiBusy = false; NX.toast("Connected to " + n.ssid + "."); fillWifi(); })
                .catch((er) => { wifiBusy = false; sub.disabled = false; sub.textContent = "Connect"; cancel.hidden = false; pi.value = ""; pi.focus(); msg.textContent = er.message; });
              return;
            }
            if (pi.value.length < 8) { msg.textContent = "Wi-Fi passwords are at least 8 characters."; return; }
            sub.disabled = true; sub.textContent = "Connecting..."; cancel.hidden = true; pi.disabled = true; msg.textContent = "";
            connect(pi.value, (m) => { sub.disabled = false; sub.textContent = "Connect"; cancel.hidden = false; pi.disabled = false; pi.value = ""; pi.focus(); msg.textContent = m; });
          };
        }));
      }
      // printers: they show up by themselves; pick the one to use, print a test page, stop a print
      let prT = 0;
      async function fillPrinters() {
        clearTimeout(prT); if (!q$("#s-plist")) return;
        let s; try { s = await NX.api("GET", "/printers"); } catch (e) { s = { available: true, printers: [], jobs: [], error: e.message }; }
        const b = q$("#s-plist"); if (!b) return;
        if (!s.available) { b.innerHTML = `<p class="s-note">Printing came with Nebulux OS 4.8.8 and needs parts that an update can't add. Download the newest Nebulux OS and write it to your USB again to use printers.</p>`; return; }
        b.innerHTML = (s.printers.length ? s.printers.map((x) => `<div class="s-net"><span class="s-sig">${NX.icon("printer", 20)}</span><span class="s-nn"><b>${NX.esc(x.label)}</b><small>${[x.def ? "Used when you print" : "", x.how].filter(Boolean).join(" · ") || "Ready"}</small></span>${x.def ? "" : `<button class="btn" data-pdef="${NX.esc(x.name)}">Use this one</button>`}<button class="btn" data-ptest="${NX.esc(x.name)}">Print a test page</button></div>`).join("")
          : `<p class="s-note">No printers found yet. Turn your printer on, and connect it to the same Wi-Fi as this computer or plug in its USB cable. It shows up here by itself. Printers made since about 2013 work without a driver.</p>`)
          + (s.jobs.length ? `<h4 class="s-sub">Printing now</h4>` + s.jobs.map((j) => `<div class="s-net"><span class="s-sig">${NX.icon("fpdf", 20)}</span><span class="s-nn"><b>${NX.esc(j.printer)}</b><small>${NX.esc(j.when)}</small></span><button class="btn" data-pcan="${NX.esc(j.id)}">Cancel</button></div>`).join("") : "");
        const on = (a, u, key, msg) => b.querySelectorAll("[" + a + "]").forEach((x) => (x.onclick = async () => { x.disabled = true; try { await NX.api("POST", u, { [key]: x.getAttribute(a) }); NX.toast(msg); } catch (e) { NX.toast(e.message); } fillPrinters(); }));
        on("data-pdef", "/printers/default", "name", "This printer is used when you print."); on("data-ptest", "/printers/test", "name", "A test page is on its way to the printer."); on("data-pcan", "/printers/cancel", "id", "That print is cancelled.");
        prT = setTimeout(fillPrinters, s.jobs.length ? 4000 : 10000); // new printers and finished prints show up while the page is open
      }
      async function fillBt(found) {
        if (!q$("#s-blist")) return;
        let s; try { s = await NX.api("GET", "/bt"); } catch (e) { const b0 = q$("#s-blist"); if (b0) b0.innerHTML = `<p class="s-note">${NX.esc(e.message)}</p>`; return; }
        const b = q$("#s-blist"); if (!b) return; const scan = q$("#s-bscan");
        if (!s.available) { b.innerHTML = `<p class="s-note">${NX.esc(s.error || "This computer has no Bluetooth that Nebulux OS can use.")}</p>`; if (scan) scan.hidden = true; return; }
        if (!s.on) { b.innerHTML = `<p class="s-note">Bluetooth is off. Turn it on to connect headphones, mice and more.</p>`; return; }
        const mine = s.devices, near = (found || []).filter((d) => !d.paired);
        const dev = (d, btn) => `<div class="s-net"><span class="s-sig">${NX.icon("bt", 20)}</span><span class="s-nn"><b>${NX.esc(d.name)}</b><small>${d.paired ? (d.connected ? "Connected" : "Paired") : "Ready to pair"}${d.battery != null ? " · battery " + d.battery + "%" : ""}</small></span>${btn}</div>`;
        b.innerHTML = (mine.length ? `<h4 class="s-sub">Your devices</h4>` + mine.map((d) => dev(d, `<button class="btn" data-brm="${NX.esc(d.mac)}">Remove</button>`)).join("") : `<p class="s-note">No devices yet. Press Add device, then put your device in pairing mode.</p>`) +
          (found ? `<h4 class="s-sub">Nearby</h4>` + (near.length ? near.map((d) => dev(d, `<button class="btn primary" data-bpair="${NX.esc(d.mac)}">Pair</button>`)).join("") : `<p class="s-note">No new devices found. Make sure yours is in pairing mode and press Add device again.</p>`) : "") + `<p class="s-msg" id="s-bmsg"></p>`;
        b.querySelectorAll("[data-brm]").forEach((x) => (x.onclick = () => { x.disabled = true; NX.api("POST", "/bt/remove", { mac: x.dataset.brm }).then(() => { NX.toast("Device removed."); fillBt(); }).catch((e) => { x.disabled = false; NX.toast(e.message); }); }));
        b.querySelectorAll("[data-bpair]").forEach((x) => (x.onclick = () => {
          b.querySelectorAll("[data-bpair]").forEach((y) => (y.disabled = true)); x.textContent = "Pairing...";
          const name = x.closest(".s-net").querySelector("b").textContent;
          NX.api("POST", "/bt/pair", { mac: x.dataset.bpair }).then(() => { NX.toast(name + " is connected."); fillBt(); })
            .catch((e) => { const m = q$("#s-bmsg"); if (m) m.textContent = e.message; b.querySelectorAll("[data-bpair]").forEach((y) => (y.disabled = false)); x.textContent = "Pair"; });
        }));
      }
      async function fillInfo() {
        let i; try { i = await NX.api("GET", "/info"); } catch (e) { return; }
        const spec = q$(".s-spec"); if (!spec) return;
        spec.innerHTML = [["Device name", NX.pcName()], ["Processor", i.cpu], ["Processor threads", i.threads], ["Installed memory", i.memoryGB + " GB"], ["Screen", screen.width + " x " + screen.height], ["Kernel", "Linux " + i.kernel + " (" + i.arch + ")"], ["Runs from", "The Nebulux OS USB"]]
          .map(([k, v]) => `<div><span>${k}</span><b>${NX.esc(String(v))}</b></div>`).join("");
      }
      function wireHW() {
        const r = q$("#s-wrefresh"); if (r) r.onclick = () => { const b = q$("#s-wlist"); if (b) b.innerHTML = `<p class="s-note">Looking for networks...</p>`; fillWifi(); };
        const sc = q$("#s-bscan"); if (sc) sc.onclick = async () => {
          sc.disabled = true; sc.textContent = "Looking..."; const b = q$("#s-blist"); if (b) b.insertAdjacentHTML("afterbegin", `<p class="s-note">Looking for devices near you. This takes about 10 seconds.</p>`);
          try { const r2 = await NX.api("POST", "/bt/scan"); await fillBt(r2.devices); } catch (e) { NX.toast(e.message); fillBt(); }
          const s2 = q$("#s-bscan"); if (s2) { s2.disabled = false; s2.textContent = "Add device"; }
        };
      }
      function wire() {
        if (NX.native) wireHW();
        const scb = body.querySelector("#s-security"); if (scb) scb.onclick = () => NX.open("security");
        const cr = body.querySelector("#s-clearrecent"); if (cr) cr.onclick = () => { NX.setData("recent-files", []); NX.toast("Recently opened files cleared."); draw(); };
        body.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { const to = b.dataset.p, f = b.dataset.find; go(to); draw(); body.querySelector(".s-main").scrollTop = 0; if (f) setTimeout(() => flashRow({ title: f, page: to }), 40); }));
        const si = body.querySelector(".s-search input"); si.oninput = () => { qRaw = si.value; q = si.value.trim().toLowerCase(); const pos = si.selectionStart; draw(); const n = body.querySelector(".s-search input"); n.focus(); n.setSelectionRange(pos, pos); };
        // Enter: go to the first page that matches, pointing at the setting
        si.onkeydown = (e) => {
          // the Down arrow goes into the list of matches
          if (e.key === "ArrowDown") { const f = body.querySelector(".s-side nav [data-p], .s-sg"); if (f) { e.preventDefault(); e.stopPropagation(); f.focus(); } return; } // (stopped here, so the OS-wide arrow keys do not move it again)
          if (e.key === "Escape" && q) { e.preventDefault(); e.stopPropagation(); q = ""; qRaw = ""; draw(); body.querySelector(".s-search input").focus(); return; }
          if (e.key !== "Enter" || !q) return; const b = body.querySelector(".s-side nav [data-p]"); if (!b) { const s0 = body.querySelector(".s-sg"); if (s0) { e.preventDefault(); s0.click(); } return; } e.preventDefault(); const found = q; go(b.dataset.p); q = ""; qRaw = ""; draw(); setTimeout(() => flashFind && flashFind(found), 40); };
        body.querySelectorAll(".s-sg").forEach((b) => (b.onclick = () => { const r = hits[+b.dataset.sg]; if (!r) return; go(r.page); q = ""; qRaw = ""; draw(); body.querySelector(".s-main").scrollTop = 0; setTimeout(() => flashRow(r), 40); }));
        { const bk = body.querySelector("[data-back]"); if (bk) bk.onclick = () => step(true); }
        // Up and Down move along the sidebar, like a list
        body.querySelector(".s-side").onkeydown = (e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return; const L = [...body.querySelectorAll(".s-side nav [data-p], .s-side .s-pt, .s-side .s-sg")], i = L.indexOf(e.target); if (i < 0) return; // (not the search box: it has its own Down)
          e.preventDefault(); e.stopPropagation(); if (e.key === "ArrowUp" && i === 0) { body.querySelector(".s-search input").focus(); return; } const n = L[i + (e.key === "ArrowDown" ? 1 : -1)]; if (n) n.focus();
        };
        // switches and lists say which setting they are (for the keyboard and Narrator)
        body.querySelectorAll(".s-row").forEach((r) => { const t = r.querySelector(".s-rt b"); if (!t) return; r.querySelectorAll(".s-rc input[type=checkbox], .s-rc select").forEach((c) => { if (!c.getAttribute("aria-label")) c.setAttribute("aria-label", t.textContent); if (c.type === "checkbox") c.setAttribute("role", "switch"); }); });
        body.querySelectorAll("[data-pref]").forEach((inp) => {
          const k = inp.dataset.pref;
          // 4.10.1: Live captions is a switch, not a setting; Hide swear words starts the captions again with it
          if (k === "_lc") { inp.onchange = () => { const s = inp.parentElement.querySelector("span"); if (s) s.textContent = inp.checked ? "On" : "Off"; if (NX.liveCaptions && inp.checked !== NX.liveCaptions.isOn()) NX.liveCaptions.toggle(); }; return; }
          if (k === "_va") { inp.onchange = () => { const s = inp.parentElement.querySelector("span"); if (s) s.textContent = inp.checked ? "On" : "Off"; if (NX.voiceAccess && inp.checked !== NX.voiceAccess.isOn()) NX.voiceAccess.toggle(); }; return; }
          if (k === "captionsClean") { inp.onchange = () => { NX.setPref(k, inp.checked); const s = inp.parentElement.querySelector("span"); if (s) s.textContent = inp.checked ? "On" : "Off"; if (NX.liveCaptions && NX.liveCaptions.isOn()) NX.liveCaptions.restart(); }; return; }
          if (inp.type === "checkbox") inp.onchange = () => { NX.setPref(k, inp.checked); if (inp.checked && k === "dynWall") NX.setPref("dailyWall", false); if (inp.checked && k === "dailyWall") NX.setPref("dynWall", false); if (inp.checked && (k === "dynWall" || k === "dailyWall") && NX.prefs().wallAuto) { NX.setPref("wallAuto", ""); setTimeout(draw, 0); } if (k === "airplane" && inp.checked) { NX.setPref("wifi", false); NX.setPref("bt", false); } if ((k === "wifi" || k === "bt") && inp.checked) NX.setPref("airplane", false); draw(); if (NX.native && ["wifi", "bt", "airplane"].includes(k)) setTimeout(() => { if (page === "network") fillWifi(); if (page === "devices") fillBt(); }, 1500); };
          else inp.oninput = () => NX.setPref(k, +inp.value);
        });
        { const an = body.querySelector("[data-pref=announceEvery]"); if (an) an.addEventListener("change", () => { if (+an.value && NX.sayTime) NX.sayTime(); }); } // (it says the time once, to hear the voice)
        body.querySelectorAll("[data-time]").forEach((inp) => (inp.onchange = () => { if (/^\d\d:\d\d$/.test(inp.value)) { NX.setPref(inp.dataset.time, inp.value); if (NX.shell && NX.shell.nightTick) NX.shell.nightTick(true); } }));
        body.querySelectorAll("[data-wall]").forEach((b) => (b.onclick = () => { NX.setPref("wallAuto", ""); NX.setPref("wallpaper", +b.dataset.wall); draw(); }));
        { const wa = body.querySelector("#s-wauto"); if (wa) wa.onchange = async () => { const v = wa.value; NX.setPref("wallAuto", v); if (v) { NX.setPref("dynWall", false); NX.setPref("dailyWall", false); NX.setData("wall-auto", {}); }
            draw(); if (v === "potd" && NX.netOK && !NX.netOK()) { NX.toast("The picture of the day comes once the internet is on."); return; } if (v && !(await NX.wallAutoTick(true)) && v === "show") NX.toast("There are no pictures in that folder yet."); draw(); };
          const wd = body.querySelector("#s-wdir"); if (wd) wd.onclick = async () => { const d = await NX.pick(body, { folder: true, title: "Pick a folder of pictures" }); if (!d) return; NX.setPref("wallDir", d); NX.setData("wall-auto", {}); if (!(await NX.wallAutoTick(true))) NX.toast("There are no pictures in that folder."); draw(); };
          const we = body.querySelector("#s-wevery"); if (we) we.onchange = () => NX.setPref("wallEvery", +we.value);
          const wn = body.querySelector("#s-wnext"); if (wn) wn.onclick = async () => { if (!(await NX.wallAutoTick(true))) NX.toast("There are no pictures in that folder."); };
          const wc = body.querySelector(".s-wcount"); if (wc) (async () => { try { const n = (await NX.wallShowList(NX.prefs().wallDir || (await NX.folder("Pictures")))).length; wc.textContent = n ? n + (n === 1 ? " picture" : " pictures") + " in the slideshow" : "No pictures in this folder yet"; } catch (e) { wc.textContent = "That folder can't be opened."; } })(); }
        const pf = body.querySelector("#s-picfile"); if (pf) pf.onchange = () => { const f = pf.files && pf.files[0]; if (f) NX.setPicFile(f).then(() => draw()).catch((e) => NX.toast(e.message)); };
        const pr = body.querySelector("#s-picrm"); if (pr) pr.onclick = () => { NX.setUserPic(NX.me.id, null); NX.shell && NX.shell.refresh && NX.shell.refresh(); draw(); };
        body.querySelectorAll("[data-wallc]").forEach((b) => (b.onclick = () => { NX.setPref("wallpaper", "custom"); draw(); }));
        const wf = body.querySelector("#s-wallfile"); if (wf) wf.onchange = () => { const f = wf.files && wf.files[0]; if (f) NX.setWallpaperFile(f).then(() => { NX.setPref("wallAuto", ""); draw(); }).catch((e) => NX.toast(e.message)); };
        body.querySelectorAll("[data-theme]").forEach((b) => (b.onclick = () => { if (b.dataset.theme === "auto") { NX.setPref("themeAuto", true); if (NX.autoTheme) NX.autoTheme(); } else { NX.setPref("themeAuto", false); NX.setPref("theme", b.dataset.theme); } draw(); }));
        body.querySelectorAll("[data-vtstart]").forEach((b) => (b.onclick = () => { NX.open("notepad"); setTimeout(() => { const ta = [...document.querySelectorAll(".win[data-app=notepad] textarea")].pop(); if (ta && NX.voiceType) { ta.focus(); NX.voiceType.start(); } }, 500); }));
        body.querySelectorAll("[data-lid]").forEach((b) => (b.onclick = async () => { try { await NX.api("POST", "/lid", { what: b.dataset.lid }); NX.setPref("lidClose", b.dataset.lid); draw(); } catch (e) { NX.toast(e.message); } }));
        body.querySelectorAll("[data-pkey]").forEach((b) => (b.onclick = async () => { try { await NX.api("POST", "/powerkey", { what: b.dataset.pkey }); NX.setPref("powerKey", b.dataset.pkey); draw(); } catch (e) { NX.toast(e.message); } }));
        { const t = body.querySelector("[data-tmstart]"); if (t) t.onclick = () => NX.open("taskmgr", { tab: "startup" }); }
        body.querySelectorAll("[data-su]").forEach((c) => (c.onchange = () => { const L = (NX.prefs().startup || []).filter((x) => x !== c.dataset.su); if (c.checked) L.push(c.dataset.su); NX.setPref("startup", L); }));
        body.querySelectorAll("select[data-xclock]").forEach((s) => (s.onchange = () => { const L = [0, 1].map((i) => body.querySelector(`select[data-xclock="${i}"]`).value).filter(Boolean); NX.setPref("extraClocks", [...new Set(L)]); }));
        const tz = body.querySelector("#s-tz"); if (tz) tz.onchange = async () => { try { await NX.api("POST", "/timezone", { zone: tz.value }); NX.toast("Time zone: " + tz.value.replace(/_/g, " ") + "."); setTimeout(draw, 800); } catch (e) { NX.toast(e.message); } };
        const kb = body.querySelector("#s-kb"); if (kb) kb.onchange = async () => { NX.setPref("keyboard", kb.value); if (NX.kbLang) { NX.setPref("keyboards", (NX.prefs().keyboards || []).filter((x) => x !== kb.value)); await NX.kbLang.apply(); fillKbs(); } else if (NX.native) { try { await NX.api("POST", "/keyboard", { layout: kb.value }); } catch (e) { NX.toast(e.message); return; } } NX.toast("Keyboard layout: " + kb.options[kb.selectedIndex].text + "."); };
        // 4.10.1: more keyboards, for typing in more than one language; Alt + Shift or the taskbar button changes them
        function fillKbs() {
          const box = q$("#s-kbs"); if (!box || !NX.kbLang) return; const L = NX.kbLang.list(), more = L.slice(1), nm = (k) => (NX.keyboards.find((x) => x[0] === k) || [k, k])[1];
          box.innerHTML = row("keyboard", "Other keyboards", more.length ? "Alt + Shift goes to the next keyboard, or choose one with the keyboard button on the taskbar" : "Add a keyboard to type in another language too", L.length < 4 ? `<select class="s-sel" data-kbadd aria-label="Add a keyboard"><option value="">Add a keyboard</option>${NX.keyboards.filter(([v]) => !L.includes(v)).map(([v, t]) => `<option value="${v}">${NX.esc(t)}</option>`).join("")}</select>` : "") +
            more.map((k) => `<div class="s-row s-kbrow"><span class="s-ri" data-ri="keyboard">${NX.icon("keyboard", 18)}</span><div class="s-rt"><b>${NX.esc(nm(k))}</b><small>${NX.kbLang.code(k).join(" ")}</small></div><div class="s-rc"><button class="btn" data-kbmain="${k}">Make it the main one</button><button class="btn" data-kbdel="${k}" aria-label="Remove ${NX.esc(nm(k))}">Remove</button></div></div>`).join("");
          const save = async (L2) => { NX.setPref("keyboard", L2[0]); NX.setPref("keyboards", L2.slice(1)); await NX.kbLang.apply(); const s = q$("#s-kb"); if (s) s.value = L2[0]; fillKbs(); };
          const add = box.querySelector("[data-kbadd]"); if (add) add.onchange = () => { if (add.value) { save([...L, add.value]); NX.toast(nm(add.value) + " keyboard added. Alt + Shift changes keyboards."); } };
          box.querySelectorAll("[data-kbdel]").forEach((x) => (x.onclick = () => save(L.filter((k) => k !== x.dataset.kbdel))));
          box.querySelectorAll("[data-kbmain]").forEach((x) => (x.onclick = () => save([x.dataset.kbmain, ...L.filter((k) => k !== x.dataset.kbmain)])));
        }
        fillKbs();
        // 5.0.5: what keys do
        { const ap = q$("#s-autoplay"); if (ap) ap.onchange = () => { NX.setData("autoplay", ap.value); NX.toast("AutoPlay: " + ap.options[ap.selectedIndex].text + "."); }; }
        { const cs = q$("#s-caps"); if (cs) cs.onchange = async () => { const L = NX.kbLang.opts().filter((o) => !/^(caps|ctrl):/.test(o)); if (cs.value) L.unshift(cs.value); if (await NX.kbLang.setOpts(L)) NX.toast(cs.value ? "Caps Lock now works as " + cs.options[cs.selectedIndex].text + "." : "Caps Lock works as usual again."); }; }
        body.querySelectorAll("[data-kopt]").forEach((c) => (c.onchange = async () => { const o = c.dataset.kopt, L = NX.kbLang.opts().filter((x) => x !== o); if (c.checked) L.push(o); c.nextElementSibling.nextElementSibling.textContent = c.checked ? "On" : "Off"; if (!(await NX.kbLang.setOpts(L))) { c.checked = !c.checked; c.nextElementSibling.nextElementSibling.textContent = c.checked ? "On" : "Off"; } }));
        { const sc = body.querySelector(".s-scale"); if (sc) NX.api("GET", "/scale").then((r) => { NX.scaleRight = r.right; const t = sc.closest(".s-row") && sc.closest(".s-row").querySelector("small"); if (t && r.right) t.textContent = "Make text, apps and everything bigger or smaller. " + r.right * 100 + "% is recommended for this screen"; }).catch(() => {}); }
        body.querySelectorAll("[data-scale]").forEach((b) => (b.onclick = async () => {
          if (b.classList.contains("on")) return;
          if (!(await NX.ask(body, { title: "Change the size?", text: "The screen starts again at " + b.textContent + ". Save your work first: open apps close.", ok: "Change it" }))) return;
          try { await NX.saveNow(); await NX.api("POST", "/scale", { scale: b.dataset.scale }); NX.scale = b.dataset.scale; NX.toast("Changing the size..."); draw(); } catch (e) { NX.toast(e.message); }
        }));
        { const mb = body.querySelector("[data-mbtn]"); if (mb) mb.onchange = () => { NX.setPref("mouseLeft", mb.value === "right"); NX.toast(mb.value === "right" ? "The right button clicks now, and the left one opens menus." : "The left button clicks again."); }; }
        { const nr = body.querySelector("[data-nrate]"); if (nr) nr.onchange = () => { NX.setPref("narratorRate", +nr.value); NX.narrator && NX.narrator.speak("This is how fast Narrator talks."); }; }
        body.querySelectorAll("[data-rdel]").forEach((b) => (b.onclick = () => { const L = NX.textRepl().slice(); L.splice(+b.dataset.rdel, 1); NX.setData("text-repl", L); draw(); }));
        { const fr = body.querySelector(".s-radd"); if (fr) fr.onsubmit = (e) => { e.preventDefault(); const k = fr.k.value.trim(), v = fr.v.value.trim(); if (!k || !v || k.includes(" ")) { NX.toast("The code is one word, and both boxes need something."); return; } const L = NX.textRepl().filter(([x]) => x !== k); L.push([k, v]); NX.setData("text-repl", L.slice(-100)); draw(); }; }
        { const ct = body.querySelector("[data-ctheme]"); if (ct) ct.onchange = () => { NX.setPref("contrastTheme", ct.value); if (ct.value && ct.value !== "none") NX.setPref("lastContrastTheme", ct.value); draw(); }; }
        // the volume mixer: each app playing sound, with its own volume and mute (on the USB)
        { const mx = body.querySelector(".s-mixl");
          if (mx) { const fill = async () => { let L = []; try { L = (await NX.api("GET", "/audio/apps")).apps || []; } catch (e) { /* none */ }
              if (!mx.isConnected) return;
              mx.innerHTML = L.length ? L.map((a) => `<div class="s-mixa"><b>${NX.esc(a.name)}</b><button class="btn sm" data-mxm="${a.id}" aria-pressed="${a.muted}" aria-label="${a.muted ? "Unmute" : "Mute"} ${NX.esc(a.name)}">${a.muted ? "Unmute" : "Mute"}</button><input type="range" min="0" max="100" value="${Math.min(100, a.vol)}" data-mxv="${a.id}" aria-label="${NX.esc(a.name)} volume"><span>${Math.min(100, a.vol)}</span></div>`).join("") : `<p class="s-note">No apps are playing sound right now.</p>`;
              mx.querySelectorAll("[data-mxv]").forEach((r) => { r.oninput = () => { r.nextElementSibling.textContent = r.value; clearTimeout(r.t); r.t = setTimeout(() => NX.api("POST", "/audio/app-volume", { id: +r.dataset.mxv, vol: +r.value }).catch((e) => NX.toast(e.message)), 120); }; });
              mx.querySelectorAll("[data-mxm]").forEach((b) => (b.onclick = async () => { const m = b.getAttribute("aria-pressed") !== "true", r = mx.querySelector(`[data-mxv="${b.dataset.mxm}"]`); try { await NX.api("POST", "/audio/app-volume", { id: +b.dataset.mxm, vol: r ? +r.value : 100, muted: m }); fill(); } catch (e) { NX.toast(e.message); } }));
            }; fill(); } }
        body.querySelectorAll("[data-idle]").forEach((sl) => (sl.onchange = () => NX.setPref(sl.dataset.idle, +sl.value)));
        { const aw = body.querySelector("#s-awake"); if (aw) aw.onchange = () => { if (aw.value === "keep") return; NX.awake.set(+aw.value); draw(); }; }
        { const pr = body.querySelector("[data-pcren]"); if (pr) pr.onclick = async () => { const n = await NX.ask(body, { title: "Rename this PC", text: "Letters, numbers, spaces and dashes, up to 30 of them.", input: true, value: NX.pcName(), ok: "Rename" }); if (n == null || n === false) return; const v = String(n).trim().replace(/[^A-Za-z0-9 _-]/g, "").slice(0, 30); if (!v) { NX.toast("Give the PC a name with letters or numbers."); return; } NX.set("pc-name", v); NX.toast("This PC is called " + v + " now."); draw(); }; }
        { const cs2 = body.querySelector("[data-capst]"); if (cs2) cs2.onchange = () => NX.setPref("captionStyle", cs2.value); }
        { const ts = body.querySelector("[data-tsecs]"); if (ts) ts.onchange = () => { NX.setPref("toastSecs", +ts.value); NX.toast("Messages now stay for " + ts.selectedOptions[0].text + "."); }; }
        { const ob = body.querySelector("[data-osk]"); if (ob) ob.onclick = () => NX.osk && NX.osk(true); }
        { const kb = body.querySelector("[data-keys]"); if (kb) kb.onclick = () => NX.shortcutsSheet && NX.shortcutsSheet(); }
        body.querySelectorAll("[data-tsz]").forEach((b) => (b.onclick = () => { NX.setPref("textSize", +b.dataset.tsz); draw(); }));
        { const cs = body.querySelector("[data-cfsel]"); if (cs) cs.onchange = () => { NX.setPref("colorFilter", cs.value); if (cs.value !== "none") NX.setPref("lastColorFilter", cs.value); draw(); }; }
        body.querySelectorAll("[data-cf]").forEach((b) => (b.onclick = () => { NX.setPref("colorFilter", b.dataset.cf); draw(); }));
        body.querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => { NX.setPref("accent", b.dataset.acc); draw(); }));
        body.querySelectorAll("[data-slayout]").forEach((x) => (x.onclick = () => { NX.setPref("startLayout", x.dataset.slayout); draw(); }));
        { const td = body.querySelector("[data-titledbl]"); if (td) td.onchange = () => NX.setPref("titleDbl", td.value === "max" ? undefined : td.value); }
        { const g = body.querySelector("[data-gbopen]"); if (g) g.onclick = () => NX.gameBar && NX.gameBar.open(); }
        // the folder opens in Files (made first if nothing was saved there yet)
        body.querySelectorAll("[data-capdir]").forEach((b) => (b.onclick = async () => { let at = null;
          try { const pl = await NX.fs.places(), parts = b.dataset.capdir.split("/").slice(0, NX.native ? 9 : 1); at = pl.home;
            for (const x of parts) { const next = at + (at.endsWith(pl.sep) ? "" : pl.sep) + x; try { await NX.fs.list(next); } catch (e) { await NX.fs.create(at, x, true); } at = next; }
          } catch (e) { /* Files opens at Home */ }
          NX.open("files", at ? { path: at } : undefined); }));
        { const lm = body.querySelector("[data-lockmsg]"); if (lm) { let tm = 0; const save = () => { clearTimeout(tm); NX.set("lock-msg", lm.value.replace(/\s+/g, " ").trim().slice(0, 120)); }; lm.oninput = () => { clearTimeout(tm); tm = setTimeout(save, 400); }; lm.onchange = save; } }
        body.querySelectorAll("[data-layout]").forEach((x) => (x.onclick = () => { NX.setPref("layout", x.dataset.layout); if (x.dataset.layout === "mac") NX.setPref("magnify", true); draw(); }));
        body.querySelectorAll("[data-align]").forEach((b) => (b.onclick = () => { NX.setPref("align", b.dataset.align); draw(); }));
        body.querySelectorAll("[data-uninstall]").forEach((b) => (b.onclick = async () => { if ((await NX.removeApp(b.dataset.uninstall, body)) && body.isConnected && page === "apps") draw(); }));
        body.querySelectorAll("[data-wun]").forEach((b) => (b.onclick = () => NX.wineRemove(b.dataset.wun, body)));
        body.querySelectorAll("[data-wman2]").forEach((b) => (b.onclick = () => NX.wineManage())); if (NX.wineSettingsWire && page === "apps") NX.wineSettingsWire(body, draw);
        body.querySelectorAll("[data-look]").forEach((b) => (b.onclick = () => { const t = NX.looks40[+b.dataset.look]; NX.setPref("wallpaper", t.wall); NX.setPref("theme", t.theme); NX.setPref("accent", t.accent); NX.setPref("corners40", t.corners); NX.setPref("glass", t.glass); draw(); }));
        const wks = body.querySelector("[data-wakesign]"); if (wks) wks.onchange = () => { NX.setPref("wakeSignIn", wks.value === "never" ? "never" : "wake"); NX.toast(wks.value === "never" ? "Waking up goes straight back to your desktop. Nebulux + L still locks it." : "You'll sign in again when the computer wakes up."); };
        const lps = body.querySelector("[data-lockpic]"); if (lps) lps.onchange = async () => {
          if (lps.value === "own") { const pl = NX.prefs().lockPic, was = pl == null ? "match" : String(pl), f = await NX.pick(body, { title: "Pick a picture for the lock screen", place: "Pictures", rx: /\.(png|jpe?g|webp|gif|bmp|avif)$/i, ok: "Use it" });
            if (!f) { lps.value = was; return; } try { NX.set("lock-own", await NX.lockShrink(await NX.fs.url(f))); NX.set("lock-own-of", ""); NX.setPref("lockPic", "own"); NX.toast("Your picture is on the lock screen now."); } catch (e) { lps.value = was; NX.toast("That picture couldn't be used."); } return; }
          NX.setPref("lockPic", lps.value === "match" || lps.value === "show" || lps.value === "potd" ? lps.value : +lps.value); };
        body.querySelectorAll("button[data-wbtn]").forEach((b) => (b.onclick = () => { NX.setPref("wbtn", b.dataset.wbtn); draw(); }));
        body.querySelectorAll("[data-pcol]").forEach((b) => (b.onclick = () => { NX.setPref("pointerColor", b.dataset.pcol); draw(); }));
        body.querySelectorAll("[data-ccol]").forEach((b) => (b.onclick = () => { NX.setPref("caretColor", b.dataset.ccol); draw(); }));
        const svs = body.querySelector("[data-saver]"); if (svs) svs.onchange = () => { NX.setPref("scrSaver", svs.value); draw(); };
        const svw = body.querySelector("[data-saverwait]"); if (svw) svw.onchange = () => NX.setPref("saverWait", +svw.value);
        const svp = body.querySelector("[data-saverpv]"); if (svp) svp.onclick = () => NX.saver && NX.saver.preview(NX.prefs().scrSaver);
        body.querySelectorAll("button[data-tbsearch]").forEach((b) => (b.onclick = () => { NX.setPref("tbSearch", b.dataset.tbsearch); draw(); }));
        body.querySelectorAll("input[data-sfold]").forEach((i) => (i.onchange = () => { const on = NX.startPlacesOn().filter((x) => x !== i.dataset.sfold); if (i.checked) on.push(i.dataset.sfold); NX.setPref("startPlaces", NX.startPlaces.map(([n]) => n).filter((n) => on.includes(n))); const s = i.parentElement.querySelector("span"); if (s) s.textContent = i.checked ? "On" : "Off"; }));
        body.querySelectorAll("button[data-wfit]").forEach((b) => (b.onclick = () => { NX.setPref("wallFit", b.dataset.wfit); draw(); }));
        const gg = body.querySelector("#s-goog"); if (gg) gg.onclick = () => { if (NX.prefs().googleSignedIn) NX.open("gmail"); else { NX.browserOpen ? NX.browserOpen("https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fmail.google.com%2F") : NX.open("google"); } };
        const sc = body.querySelector("#s-speccopy"); if (sc) sc.onclick = () => { const t = "Nebulux OS " + NX.version + String.fromCharCode(10) + [...body.querySelectorAll(".s-spec > div")].filter((d) => d.querySelector("span") && d.querySelector("b")).map((d) => d.querySelector("span").textContent + ": " + d.querySelector("b").textContent).join(String.fromCharCode(10)); if (NX.clip) NX.clip.add(t); if (navigator.clipboard) navigator.clipboard.writeText(t).catch(() => {}); if (NX.native) NX.api("POST", "/clip", { text: t }).catch(() => {}); NX.toast("Device details copied."); };
        const at = body.querySelector("[data-atone]"); if (at) at.onchange = () => { NX.setPref("alarmTone", at.value); NX.alarmTone && NX.alarmTone(); };
        const atp = body.querySelector("[data-atonepv]"); if (atp) atp.onclick = () => NX.alarmTone && NX.alarmTone();
        body.querySelectorAll("[data-corners]").forEach((b) => (b.onclick = () => { NX.setPref("corners40", b.dataset.corners); draw(); }));
        body.querySelectorAll("[data-glass]").forEach((b) => (b.onclick = () => { NX.setPref("glass", b.dataset.glass); draw(); }));
        body.querySelectorAll("[data-dwk]").forEach((c) => (c.onchange = () => { NX.setPref("deskWidgets", [...body.querySelectorAll("[data-dwk]:checked")].map((x) => x.dataset.dwk)); }));
        body.querySelectorAll("[data-corner]").forEach((s) => (s.onchange = () => { NX.setPref("corners", Object.assign({}, NX.prefs().corners || {}, { [s.dataset.corner]: s.value })); }));
        const mgo = body.querySelector("[data-magon]"); if (mgo) mgo.onclick = () => NX.magnifier && NX.magnifier.zoom(1);
        const qso = body.querySelector("[data-qsopen]"); if (qso) qso.onclick = () => NX.quickSearch && NX.quickSearch();
       const fno = body.querySelector("[data-fontsopen]"); if (fno) fno.onclick = () => NX.open("fonts");
        const aq = body.querySelector(".s-appq"); if (aq) aq.oninput = () => { const q = aq.value.trim().toLowerCase(); body.querySelectorAll("[data-appn]").forEach((r) => (r.hidden = !!q && !r.dataset.appn.includes(q))); };
        // Bluetooth: the browser's own device chooser (Web Bluetooth); the chosen device is remembered for this account
        const bt = body.querySelector("#s-btadd"); if (bt) bt.onclick = async () => {
          const m = body.querySelector("#s-btmsg"); m.textContent = "";
          try {
            const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true });
            const L = NX.data("bt-devices", []).filter((d) => d.id !== dev.id); L.push({ id: dev.id, name: dev.name || "Unnamed device", at: new Date().toLocaleDateString() });
            NX.setData("bt-devices", L); NX.toast((dev.name || "The device") + " was added."); draw();
          } catch (e) { m.textContent = e && e.name === "NotFoundError" ? "No device was picked." : e && e.name === "SecurityError" ? "The browser blocked Bluetooth here. Open Nebulux OS from a web address (https) to use it." : "Couldn't reach Bluetooth: " + (e && e.message || "unknown error"); }
        };
        body.querySelectorAll("[data-btrm]").forEach((b) => (b.onclick = () => { const L = NX.data("bt-devices", []); L.splice(+b.dataset.btrm, 1); NX.setData("bt-devices", L); draw(); }));
        if (NX.native && page === "network") { fillWifi(); wireTrouble(); fillKnown(); wireHidden(); fillHot(); fillConn(); if (NX.vpnFill) NX.vpnFill(body.querySelector("#s-vpn")); }
        if (NX.native && page === "devices") { fillBt(); fillPrinters(); fillGest(); }
        if (NX.native && page === "access") fillMouseKeys();
        { const sb = body.querySelector("#s-scan"); if (sb) sb.onclick = () => NX.open("scan"); }
        { const fb = body.querySelector("#s-family"); if (fb) fb.onclick = () => NX.open("family"); }
        if (page === "update" && NX.update) NX.update.fillSettings(q$);
        { const ba = q$("#s-bapps"); if (ba && NX.appUseFill) NX.appUseFill(ba); }
        const en = q$("#s-energy"); if (en) { const fillEn = () => { const T = NX.energyTips(), left = T.filter((x) => !x[3]);
            en.innerHTML = `<div class="s-en-top"><span class="s-ri" data-ri="leaf">${NX.icon("leaf", 18)}</span><span class="s-rt"><b>${left.length ? T.length - left.length + " of " + T.length + " applied" : "All " + T.length + " applied"}</b><small>Small changes that help the battery last longer and use less power</small></span>${left.length > 1 ? `<button class="btn" data-enall>Apply all</button>` : ""}</div>` + T.map(([id, t, why, done]) => `<div class="s-en"><span class="s-rt"><b>${NX.esc(t)}</b><small>${NX.esc(why)}</small></span>${done ? `<span class="s-en-ok">${NX.icon("check", 16)}Applied</span>` : `<button class="btn" data-en="${id}">Apply</button>`}</div>`).join("");
            en.querySelectorAll("[data-en]").forEach((b2) => (b2.onclick = () => { const x = NX.energyTips().find((y) => y[0] === b2.dataset.en); if (x) x[4](); fillEn(); }));
            const all = en.querySelector("[data-enall]"); if (all) all.onclick = () => { NX.energyTips().filter((x) => !x[3]).forEach((x) => x[4]()); NX.toast("Energy recommendations applied."); draw(); }; }; fillEn(); }
        const dlc = q$("[data-dlclean]"); if (dlc) dlc.onchange = async (e) => { e.stopPropagation(); NX.setPref("dlClean", +dlc.value); if (+dlc.value && !NX.prefs().storageSense) { NX.toast("Turn on Storage Sense too, and Downloads is cleaned up by itself."); return; } if (+dlc.value) { await NX.storageSense(); const n = NX.storageSense.moved || 0; NX.toast(n ? n + (n === 1 ? " old file" : " old files") + " moved from Downloads to the Recycle Bin." : "Downloads is cleaned up by itself from now on."); } };
        const rp = q$("#s-resetp"); if (rp) rp.onclick = async () => { const yes = await NX.ask(rp.closest(".win-body") || document.body, { title: "Reset settings?", text: "Theme, wallpaper, sounds, accessibility and every other setting on this account go back to how they came. Your files, apps, pinned apps and sign-ins stay.", ok: "Reset", danger: true }); if (!yes) return; NX.resetPrefs(); NX.toast("Your settings are back to how they came."); draw(); };
        { const tb = q$("#s-tback"); if (tb) tb.onclick = () => NX.timeBack(); }
        const rpl = q$("#s-rplist"); if (rpl) {
          const when = (t) => { const d = new Date(t), today = new Date().toDateString() === d.toDateString(); return (today ? "Today" : d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })) + ", " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
          const fill = () => { const L = NX.restorePoints(); rpl.innerHTML = L.length ? L.map((r) => `<div class="s-rp" data-rp="${r.id}"><span><b>${NX.esc(when(r.at))}</b><small>${NX.esc(r.why)}</small></span><button class="btn" data-rpgo="${r.id}">Go back</button><button class="btn s-rpx" data-rpx="${r.id}" aria-label="Remove this restore point" title="Remove">${NX.icon("trash", 15)}</button></div>`).join("") : `<p class="s-note">No restore points yet. One is made before your next update.</p>`; };
          fill();
          q$("#s-rpnew").onclick = () => { const had = NX.restorePoints()[0], rp = NX.makeRestorePoint("Made by you"); NX.toast(rp && rp !== had ? "Restore point made." : "Your settings haven't changed since the last restore point."); fill(); };
          rpl.onclick = async (e) => {
            const x = e.target.closest("[data-rpx]"); if (x) { NX.dropRestorePoint(x.dataset.rpx); fill(); return; }
            const g = e.target.closest("[data-rpgo]"); if (!g) return; const rp = NX.restorePoints().find((r) => r.id === g.dataset.rpgo); if (!rp) return;
            const yes = await NX.ask(rpl.closest(".win-body") || document.body, { title: "Go back to this restore point?", text: `Every setting goes back to how it was ${when(rp.at).replace(/^Today, /, "today at ").replace(/^(.*), (\d+:\d+.*)$/, "on $1 at $2")}: theme, wallpaper, pinned apps, accessibility and the rest. Your files and sign-ins stay as they are. A restore point of your settings right now is made first, so you can come back.`, ok: "Go back" });
            if (!yes) return; NX.goToRestorePoint(rp.id); NX.toast("Your settings are back to " + when(rp.at) + "."); draw();
          };
        }
        const cc = q$("#s-clipclear"); if (cc) cc.onclick = () => { NX.setData("clip-history", NX.data("clip-history", []).filter((x) => x.pin)); NX.toast("Clipboard history cleared. Pinned items stay."); draw(); };
        if (page === "system") fillScreenTime();
        if (page === "system" && NX.native && NX.powerFill) NX.powerFill(body.querySelector("#s-pmode-box"));
        if (NX.native && page === "system") { fillRes(); fillShellGpu(); fillAppGpu(); fillScreens(); fillAudio(); fillMic(); fillCast(); fillStorage(); if (NX.backupFill) NX.backupFill(q$("#s-backup")); const dt = q$("#s-detect"); if (dt) dt.onclick = () => { const b = q$("#s-dlist"); if (b) b.innerHTML = `<p class="s-note">Looking for screens...</p>`; fillScreens(true); }; }
        if (NX.native && page === "about") fillInfo();
        if (NX.native && page === "time") fillTimeSync();
        body.querySelectorAll("[data-nprio]").forEach((c) => (c.onchange = () => { const nm = c.dataset.nprio, L = (NX.prefs().notifyPrio || []).filter((x) => x !== nm); NX.setPref("notifyPrio", c.checked ? [...L, nm] : L); draw(); }));
        body.querySelectorAll("[data-noff]").forEach((c) => (c.onchange = () => { const nm = c.dataset.noff, off = (NX.prefs().notifyOff || []).filter((x) => x !== nm); NX.setPref("notifyOff", c.checked ? off : [...off, nm]); draw(); }));
        const fw = body.querySelector("#s-forgetw"); if (fw) fw.onclick = () => { NX.words.forget(); NX.toast("The on-screen keyboard forgot the words you typed."); draw(); };
        const os = body.querySelector("[data-openstore]"); if (os) os.onclick = () => NX.open("store");
        const rn = body.querySelector("#s-rename"); if (rn) rn.onclick = () => { const m = body.querySelector("#s-namemsg"); try { NX.renameUser(NX.me.id, body.querySelector("#s-name").value); NX.me = NX.users().find((u) => u.id === NX.me.id); NX.shell.refresh(); draw(); NX.toast("Your name is saved."); } catch (e) { m.textContent = e.message; } };
        const pw = body.querySelector("#s-pw"); if (pw) pw.onclick = async () => {
          const m = body.querySelector("#s-pwmsg"), n = body.querySelector("#s-new").value;
          if (n !== body.querySelector("#s-new2").value) { m.textContent = "The two new passwords don't match."; return; }
          pw.disabled = true; m.textContent = "Saving...";
          try { await NX.changePassword(NX.me.id, body.querySelector("#s-old").value, n); m.textContent = ""; NX.toast("Your password is changed."); draw(); } catch (e) { m.textContent = e.message; pw.disabled = false; }
        };
        { const ps = body.querySelector("#s-pinset"), pr = body.querySelector("#s-pinrm"), pm = body.querySelector("#s-pinmsg");
          if (ps) ps.onclick = async () => { ps.disabled = true; pm.textContent = "Saving..."; try { await NX.setPin(NX.me.id, body.querySelector("#s-pinpw").value, body.querySelector("#s-pin").value); NX.toast("Your PIN is ready. Use it on the sign-in screen."); draw(); } catch (e) { pm.textContent = e.message; ps.disabled = false; } };
          if (pr) pr.onclick = async () => { pr.disabled = true; try { await NX.removePin(NX.me.id, body.querySelector("#s-pinpw").value); NX.toast("Your PIN is removed."); draw(); } catch (e) { pm.textContent = e.message + " (type your password above to remove the PIN)"; pr.disabled = false; } }; }
        body.querySelectorAll("[data-rmuser]").forEach((b) => (b.onclick = () => { if (b.dataset.sure) { NX.removeUser(b.dataset.rmuser); draw(); NX.toast("Account removed."); } else { b.dataset.sure = 1; b.textContent = "Remove for good?"; b.classList.add("danger"); } }));
      }
      // 5.0.9: what you picked stays where you can see it while the page is still filling in (the screens and the sound devices come a
      // moment later, and pushed it out of view), until you scroll, click or type yourself. again: finds it when the page is drawn anew
      const toTop = (h, m) => { const d = h.getBoundingClientRect().top - m.getBoundingClientRect().top - 12; if (Math.abs(d) > 1) m.scrollTop += d; };
      const inView = (r, m) => { const a = r.getBoundingClientRect(), z = m.getBoundingClientRect(); if (a.top < z.top || a.bottom > z.bottom) r.scrollIntoView({ block: "center" }); };
      let letGo = null;
      const hold = (el, put, again) => {
        if (letGo) letGo(); const pg = page, t0 = NX.tick(), evs = ["wheel", "touchstart", "pointerdown", "keydown"]; let at = null; // (at: the page as it was a moment ago, its height and where it was scrolled to)
        const off = () => { clearInterval(iv); evs.forEach((x) => removeEventListener(x, off, true)); if (letGo === off) letGo = null; };
        const look = () => {
          const m = body.querySelector(".s-main"); if (!m || !body.isConnected || page !== pg || NX.tick() - t0 > 2600) return off();
          if (at && at.m === m && at.h === m.scrollHeight && Math.abs(at.y - m.scrollTop) > 1) return off(); // (something else scrolled it: leave it there)
          if (!m.contains(el)) el = (again && again(m)) || el; if (m.contains(el)) put(el, m); at = { m, h: m.scrollHeight, y: m.scrollTop };
        };
        const iv = setInterval(look, 100); evs.forEach((x) => addEventListener(x, off, { capture: true, passive: true })); letGo = off; look();
      };
      const glow = (r) => { r.scrollIntoView({ block: "center" }); r.classList.remove("s-found"); void r.offsetWidth; r.classList.add("s-found"); setTimeout(() => r.classList.remove("s-found"), 2600); };
      const light = (r, find) => {
        glow(r); const c = r.querySelector("input, select, button"); if (c) try { c.focus({ preventScroll: true }); } catch (e) { /* fine */ }
        hold(r, inView, (m) => { const n = find(m); if (n) glow(n); return n; });
      };
      // a search from Start or Quick Search: open the page and point at the setting that matched, like Windows
      const flashFind = (q0) => {
        const q1 = String(q0 || "").toLowerCase().trim(); if (!q1) return; const words = q1.split(/ +/), has = (r, w) => r.textContent.toLowerCase().includes(w);
        const find = () => { const rows = [...body.querySelectorAll(".s-main .s-row, .s-main .s-card")]; return rows.find((r) => has(r, q1)) || rows.find((r) => words.every((w) => has(r, w))) || rows.find((r) => words.some((w) => w.length > 3 && has(r, w))); };
        const hit = find(); if (hit) light(hit, find);
      };
      // a setting picked from the matches: that exact setting, by its name (or the part of the page with that name)
      const flashRow = (r, tries = 0) => {
        const same = (el) => el && el.textContent.trim().replace(/\s+/g, " ") === r.title;
        const find = (m) => [...m.querySelectorAll(".s-row")].find((x) => same(x.querySelector(".s-rt b"))) || [...m.querySelectorAll(".s-card > .s-rt")].map((x) => x.parentElement).find((x) => same(x.querySelector(".s-rt b")))
          || [...m.querySelectorAll(".s-hwt")].map((x) => x.closest(".s-card") || x).find((x) => same(x.querySelector(".s-hwt b"))) || [...m.querySelectorAll(".s-microw")].find((x) => same(x.querySelector("span")) || same(x.querySelector("button"))) || ((b) => b && b.closest(".s-card"))([...m.querySelectorAll(".s-card > button.btn")].find(same)) || [...m.querySelectorAll("h3")].find(same);
        const m = body.querySelector(".s-main"); if (!m) return; const hit = find(m);
        if (!hit) { if (tries < 12 && page === r.page) setTimeout(() => flashRow(r, tries + 1), 150); else flashFind(r.title); return; } // a setting that is still being filled in gets a moment
        if (hit.tagName === "H3") return hold(hit, toTop, find); // a part of the page: it goes to the top
        light(hit, find);
      };
      win.shows = () => ({ page }); win.onopts = (o) => { if (o.page) { go(o.page); draw(); } if (o.find) setTimeout(() => flashFind(o.find), 60); };
      if (opts.find) setTimeout(() => flashFind(opts.find), 120);
      const onDisp = () => { if (page === "system") { fillScreens(); fillAudio(); } }; document.addEventListener("nx:display", onDisp);
      const onPref = () => { if (document.activeElement && document.activeElement.type === "range" && body.contains(document.activeElement)) return; };
      document.addEventListener("nx:prefs", onPref); win.onclose = () => { document.removeEventListener("nx:prefs", onPref); document.removeEventListener("nx:display", onDisp); };
      draw();
    } };
})();
