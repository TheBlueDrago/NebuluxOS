// Windows programs (.exe and .msi), and windows that belong to no app the OS knows. On the real Nebulux OS, opening an
// .exe runs it with Wine (free, from Flathub, set up the first time it's needed). Installed Windows programs get their
// own place in Start, and every open window gets a place on the taskbar.
"use strict";
(function () {
  const isExe = (n) => /\.(exe|msi|lnk)$/i.test(n || "");
  NX.isExe = isExe;
  NX.wine = { ready: false, programs: [], installed: [] };
  NX.lnkIcon = (n) => { const a = /\.lnk$/i.test(n) && NX.apps["wp-" + slug(n.slice(0, -4))]; return a ? a.icon : ""; }; // a shortcut an installer put on the desktop looks like its program
  const host = () => { const t = NX.topWin && NX.topWin(); return (t && t.id === "files" && t.el && t.el.querySelector(".win-body")) || document.body; };
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

  // the installed Windows programs, as apps in Start, search and the taskbar
  const known = new Set();
  NX.wineRefresh = async () => {
    if (!NX.native) return NX.wine; let r; try { r = await NX.api("GET", "/wine"); } catch (e) { return NX.wine; }
    const list = (x) => (x.installed || []).map((y) => y.key + y.name + y.version).join("|"), now = new Set(); let changed = list(r) !== list(NX.wine); NX.wine = r;
    for (const g of r.programs || []) {
      const id = "wp-" + slug(g.name); now.add(id); if (known.has(id) && NX.apps[id]) { NX.apps[id].winun = g.un; continue; } changed = true; known.add(id);
      NX.apps[id] = { name: g.name, builtIn: true, winprog: g.file, winexe: g.exe, winun: g.un, category: "Windows programs", publisher: "Windows program", desc: "A Windows program on this computer.", icon: g.icon ? "img:" + g.icon : "fexe" };
    }
    for (const id of [...known]) if (!now.has(id)) { known.delete(id); delete NX.apps[id]; changed = true; }
    if (changed) { NX.shell && NX.me && NX.shell.refresh(); document.dispatchEvent(new CustomEvent("nx:wine")); }
    return r;
  };

  // setting up Wine: what it is, how big it is, and how it's going
  let setting = null;
  NX.wineSetup = async (after) => {
    if (!NX.native) { NX.toast("Windows programs open on the real Nebulux OS, started from the USB."); return false; }
    if (setting) { setting.show(); return setting.done; }
    const w = await NX.wineRefresh(); if (w.ready && w.prepared !== false) return true;
    // 5.1: Wine's own C: drive and settings are made before the first program opens, and again after an update of Wine. That's quick and asks nothing
    const quick = w.ready || !!(w.job && w.job.state === "installing");
    if (quick) { /* nothing to ask */ } else if (w.available === false) { NX.toast("This copy of Nebulux OS can't add apps, so Windows programs can't be set up."); return false; }
    if (!quick && !NX.online()) { NX.toast("Connect to the internet to set up Windows programs."); NX.shell.openWifi && NX.shell.openWifi(); return false; }
    if (!quick && w.free != null && w.free < 4e9) { await NX.ask(host(), { title: "Not enough space", text: "Setting up Windows programs needs about 4 GB of free space, and " + (w.free / 1e9).toFixed(1) + " GB is free. Make room in Settings > System > Storage, then try again.", ok: "OK" }); return false; }
    const yes = quick || await NX.ask(host(), { title: "Set up Windows programs?", text: "Nebulux OS opens Windows programs (.exe and .msi files) with Wine, a free app. It's a one-time download of about 1 GB and uses about 3 GB of space. Many programs work, but not all of them." + (NX.persistent === false ? " This USB doesn't save changes, so it will be gone after you turn the computer off." : ""), ok: "Set up", cancel: "Not now" });
    if (!yes) return false;
    const d = document.createElement("div"); d.className = "nx-pop wp-pop"; d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Setting up Windows programs");
    d.innerHTML = `<div class="nx-pcard"><div class="nx-ph">${NX.icon("fexe", 40)}<div><b>${w.ready ? "Getting Windows programs ready" : "Setting up Windows programs"}</b><small class="wp-msg">${w.ready ? "This takes about a minute, and happens only once." : "Getting ready..."}</small></div></div><span class="nl-bar wp-bar"><i></i></span><p class="nx-pfoot">You can keep using the computer. A message tells you when it's ready.</p><div class="nx-pbtns"><button class="btn" data-hide>Hide</button></div></div>`;
    const hide = () => { d.remove(); }, show = () => { if (!d.isConnected) document.body.appendChild(d); }; d.querySelector("[data-hide]").onclick = hide; d.onkeydown = (e) => { if (e.key === "Escape") hide(); };
    show(); d.querySelector("[data-hide]").focus(); const t0 = NX.tick();
    const done = new Promise((res) => {
      const end = (good, msg) => { clearInterval(t); setting = null; hide(); if (msg) NX.toast(msg); res(good); };
      NX.api("POST", "/wine/setup").catch((e) => end(false, e.message));
      const t = setInterval(async () => {
        let r; try { r = await NX.wineRefresh(); } catch (e) { return; } const j = r.job || {};
        if (r.ready && r.prepared !== false) return end(true, after ? "" : "Windows programs are ready. Double-click an .exe file to open it.");
        if (j.state === "failed") return end(false, j.msg || "Windows programs couldn't be set up.");
        const m = Math.floor((NX.tick() - t0) / 60000), el = d.querySelector(".wp-msg"); if (el && !w.ready) el.textContent = (/Getting ready|Almost done/.test(j.msg || "") ? j.msg : "Downloading and installing...") + (m ? " " + m + (m === 1 ? " minute so far" : " minutes so far") : "");
      }, 1500);
    });
    setting = { show, done }; return done;
  };

  // open an .exe or .msi file
  NX.openExe = async (p) => {
    const name = p.split(/[\\/]/).pop();
    if (!NX.native) { NX.toast("Windows programs open on the real Nebulux OS, started from the USB."); return; }
    if (/\.lnk$/i.test(name)) { const id = "wp-" + slug(name.slice(0, -4)); await NX.wineRefresh(); if (NX.apps[id]) return NX.openWinprog(id); } // a shortcut to a program that's installed
    // a damaged file, or one for another kind of computer, says so first: not after a question and a download of 1 GB (5.1)
    { let r = null; try { r = await NX.api("POST", "/wine/check", { path: p }); } catch (e) { /* the drive is gone: opening it says so */ } if (r && r.wrong) { await NX.ask(host(), { title: "This program can't be opened", text: r.wrong, ok: "OK" }); return; } }
    const okd = NX.data("exe-ok", []);
    if (!okd.includes(p)) {
      const y = await NX.ask(host(), { title: "Open this Windows program?", text: `${name} didn't come from the Nebulux Store, so nobody has checked it. It can read and change your Documents, Downloads, Desktop, Pictures, Music, Videos and USB drives. Only open programs you trust.`, ok: "Open", cancel: "Don't open", alt: NX.apps.security ? "Scan it first" : undefined });
      if (y === "alt") { NX.secScan([p]); return; }
      if (!y) return;
    }
    if (!(await NX.wineSetup(true))) return;
    NX.setData("exe-ok", [p, ...okd.filter((x) => x !== p)].slice(0, 60));
    try { const r = await NX.api("POST", "/wine/open", { path: p }); started(name.replace(/\.(exe|msi|lnk)$/i, ""), r.wm, () => NX.openExe(p)); } catch (e) { NX.toast(e.message); }
  };
  // 5.0.2: Linux app files. An AppImage opens (after the same question as a Windows program). .deb, .rpm, .snap and
  // .flatpakref files install apps on other kinds of Linux: the Store has the same apps, checked and kept up to date.
  const LX = /\.(appimage|deb|rpm|snap|flatpakref)$/i;
  NX.isLinuxApp = (n) => LX.test(n || "");
  NX.linuxAppName = (n) => { const s = String(n || "").split(/[\\/]/).pop().replace(LX, "").replace(/[ _.-]*(v?\d+([._-]\d+)*|amd64|x86[_-]64|x64|arm64|aarch64|linux|setup|installer|latest|stable)([ _.-].*)?$/i, "").replace(/[_-]+/g, " ").trim(), z = /^[a-z]+(\.[A-Za-z0-9_-]+){2,}$/.test(s) ? s.split(".").pop() : s; return z ? z[0].toUpperCase() + z.slice(1) : "This app"; };
  NX.openLinuxApp = async (p) => {
    const file = p.split(/[\\/]/).pop(), nm = NX.linuxAppName(file), store = () => NX.open("store", { q: nm });
    if (!/\.appimage$/i.test(file)) {
      const y = await NX.ask(host(), { title: "Get " + nm + " from the Nebulux Store", text: `${file} is made to install an app on another kind of Linux. Nebulux OS gets its apps from the Nebulux Store instead, where they're checked and update by themselves.`, ok: "Find it in the Store", cancel: "Cancel" });
      if (y === true) store(); return;
    }
    if (!NX.native) { NX.toast("Linux apps open on the real Nebulux OS, started from the USB."); return; }
    const okd = NX.data("appimage-ok", []);
    if (!okd.includes(p)) {
      const y = await NX.ask(host(), { title: "Open this Linux app?", text: `${file} didn't come from the Nebulux Store, so nobody has checked it. It can read and change all your files. Only open apps you trust. Apps from the Store are checked and update by themselves.`, ok: "Open", cancel: "Don't open", alt: NX.apps.security ? "Scan it first" : undefined });
      if (y === "alt") { NX.secScan([p]); return; }
      if (!y) return;
    }
    NX.setData("appimage-ok", [p, ...okd.filter((x) => x !== p)].slice(0, 60));
    NX.toast("Opening " + nm + "...");
    try { await NX.api("POST", "/appimage/open", { path: p }); } catch (e) { NX.toast(e.message, store); }
  };
  { const of0 = NX.openFile; if (of0) NX.openFile = (e, list) => (e && !e.dir && LX.test(e.name || "") ? NX.openLinuxApp(e.path) : of0(e, list)); }
  // the first one after turning the computer on takes a moment: the launch card shows until its window is there
  const started = (name, wm, again) => { NX.xwatch = true; const id = "xw-opening"; NX.apps[id] = { name, icon: "fexe", transient: true, again, native: { wm: wm || "xw-opening" } }; const close = NX.launchCard ? NX.launchCard(id, wm || "xw-opening") : null; const had = new Set(Object.keys(NX.apps).filter((k) => k.startsWith("xw-")));
    // an installer often opens its window under another name: any new window counts
    let n = 0; const t = setInterval(() => { if (++n > 60 || Object.keys(NX.apps).some((k) => k.startsWith("xw-") && !had.has(k)) || [...NX.nativeActive].some((k) => k.startsWith("xw-"))) { clearInterval(t); if (close) close(); NX.wineRefresh(); } }, 1000); };
  NX.openWinprog = async (id) => { const a = NX.apps[id]; if (!(await NX.wineSetup(true))) return; try { const r = await NX.api("POST", "/wine/program", { file: a.winprog }); started(a.name, r.wm || "", () => NX.openWinprog(id)); } catch (e) { NX.toast(e.message); } };
  // Uninstall a Windows program (5.2). Its own uninstaller opens, like on Windows. When it's done, the program leaves Start, the desktop and the taskbar
  const bye = new Set(); NX.wineSize = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + " GB" : n >= 1e6 ? Math.round(n / 1e6) + " MB" : n > 0 ? Math.max(1, Math.round(n / 1e3)) + " KB" : "");
  NX.wineRemove = async (key, at) => {
    const find = () => (NX.wine.installed || []).find((x) => x.key === key), P = find(); if (!P || bye.has(key)) return false;
    if ((await NX.ask(at || host(), { title: `Uninstall ${P.name}?`, text: "Its own uninstaller opens, and may ask you a few things. Close the program first if it's open.", ok: "Uninstall" })) !== true || bye.has(key)) return false; if (!(await NX.wineSetup(true))) return false;
    const was = Object.keys(NX.apps).filter((id) => NX.apps[id].winun === key); bye.add(key);
    try { await NX.api("POST", "/wine/uninstall", { key }); } catch (e) { bye.delete(key); NX.toast(`${P.name} couldn't be uninstalled. ${e.message}`, { ms: 8000 }); return false; }
    started(P.name + " uninstaller", "", () => NX.wineRemove(key)); let quiet = 0;
    const t = setInterval(async () => { // its settings can be written half a minute after its last window has closed
      await NX.wineRefresh(); const open = Object.keys(NX.apps).some((k) => k.startsWith("xw-")); quiet = open ? 0 : quiet + 1; if (find() && quiet < 30) return; clearInterval(t); bye.delete(key); if (find()) return;
      for (const k of ["pinned", "desktop", "recent"]) { const L = NX.prefs()[k] || [], M = L.filter((id) => !was.includes(id) || NX.apps[id]); if (M.length !== L.length) NX.setPref(k, M); }
      NX.shell && NX.shell.refresh(); NX.toast(P.name + " was uninstalled.");
    }, 1500); return true;
  };
  NX.wineManage = async () => { if (!(await NX.wineSetup(true))) return; try { await NX.api("POST", "/wine/manage"); started("Add or remove programs", "xw-uninstaller-exe", NX.wineManage); } catch (e) { NX.toast(e.message); } };

  // windows of no app the OS knows: a place on the taskbar while they're open (native.js asks which there are)
  NX.othersSeen = (L) => {
    const now = new Set((L || []).map((o) => o.key));
    for (const o of L || []) { const a = NX.apps[o.key], name = o.name || o.cls; if (a) { a.name = name; continue; } const pr = Object.keys(NX.apps).find((k) => NX.apps[k].winprog && (NX.apps[k].winexe === o.key || NX.apps[k].name.toLowerCase() === name.toLowerCase())); NX.apps[o.key] = { name, icon: pr ? NX.apps[pr].icon : o.exe ? "fexe" : "window", transient: true, native: { wm: o.key } }; }
    for (const id of Object.keys(NX.apps)) if (id.startsWith("xw-") && id !== "xw-opening" && !now.has(id)) { delete NX.apps[id]; if (o2.has(id)) { NX.wineRefresh(); clearTimeout(later); later = setTimeout(() => { NX.wineRefresh(); later = setTimeout(NX.wineRefresh, 30000); }, 6000); } } // (Wine writes down what was installed a few seconds after its last program closed, or half a minute later)
    o2.clear(); for (const o of L || []) if (o.exe) o2.add(o.key); // a Windows program closed: an installer may have added something to Start
    if (!now.size && NX.xwatch) { if (++quiet > 20) { NX.xwatch = false; quiet = 0; } } else quiet = 0;
  };
  const o2 = new Set(); let quiet = 0, later = 0;

  // Settings > Apps > Windows programs
  NX.wineSettings = (row) => NX.native ? `<h3>Windows programs</h3>` + (NX.wine.ready
    ? row("apps", "Windows programs are ready", "Double-click an .exe or .msi file to open it. Programs you install show up in Start", `<button class="btn" data-wman>Add or remove programs</button>`)
    : row("apps", "Open Windows programs", "Set up Wine (free, about 1 GB to download) to open .exe and .msi files. Many programs work, but not all of them", `<button class="btn primary" data-wset>Set up</button>`)) : "";
  NX.wineSettingsWire = (body, draw) => { const here = body.querySelector(".s-appq"), news = () => { document.removeEventListener("nx:wine", news); if (here.isConnected && !body.querySelector(".nx-ask")) draw(); }; if (here) document.addEventListener("nx:wine", news); // (something was installed or removed while this page is open)
     const m = body.querySelector("[data-wman]"), s = body.querySelector("[data-wset]"); if (m) m.onclick = NX.wineManage; if (s) s.onclick = async () => { if (await NX.wineSetup()) draw(); }; };

  if (NX.native) { const go = () => NX.wineRefresh(); setTimeout(go, 2500); document.addEventListener("nx:signin", go); }
})();
