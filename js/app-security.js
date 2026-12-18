// Nebulux Security, new in 4.9.8: keeps this computer safe in one place. Virus scans (quick, full, or a file or folder
// you pick) with quarantine, the firewall and what it lets through, how safe the computer's start-up is, and a history of
// everything it did. The system helper does the work (system/helper/security.js); nothing goes to a Nebulux server.
"use strict";
(function () {
  const esc = (s) => NX.esc(s == null ? "" : String(s));
  const svg = (d, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', virus: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><circle cx="12" cy="11.5" r="2.6"/><path d="M12 7.2v1.7M12 14.1v1.7M7.7 11.5h1.7M14.6 11.5h1.7"/>',
    fire: '<path d="M3 20h18M5 20V9l7-5 7 5v11"/><path d="M9 20v-5h6v5M5 13h14"/>', chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/><rect x="10" y="10" width="4" height="4"/>',
    hist: '<path d="M3 12a9 9 0 103-6.7"/><path d="M3 4v4h4M12 8v4l3 2"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
    app: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>', ok: '<circle cx="12" cy="12" r="9" fill="#0f9d6c" stroke="none"/><path d="M8 12.5l2.6 2.6L16 9.5" stroke="#fff" stroke-width="2.2"/>',
    warn: '<path d="M12 3l10 18H2z" fill="#d97706" stroke="none"/><path d="M12 10v4.5M12 17.5h.01" stroke="#fff" stroke-width="2.2"/>', bad: '<circle cx="12" cy="12" r="9" fill="#dc3f3f" stroke="none"/><path d="M9 9l6 6M15 9l-6 6" stroke="#fff" stroke-width="2.2"/>',
    info: '<circle cx="12" cy="12" r="9" fill="#2563eb" stroke="none"/><path d="M12 11v5M12 8h.01" stroke="#fff" stroke-width="2.2"/>', down: '<path d="M6 9l6 6 6-6"/>', box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  };
  const ic = (k, s) => svg(IC[k], s);
  const nf = (n) => (n || 0).toLocaleString() + (n === 1 ? " file" : " files");
  const when = (t) => { if (!t) return "never"; const d = Date.now() - t, day = 864e5; if (d < 6e4) return "just now"; if (d < 36e5) return Math.round(d / 6e4) + " min ago";
    const D = new Date(t), tod = D.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); if (d < day && new Date().getDate() === D.getDate()) return "today at " + tod; if (d < 2 * day) return "yesterday at " + tod;
    return D.toLocaleDateString([], { month: "short", day: "numeric", year: D.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) + " at " + tod; };
  const size = (n) => (n < 1024 ? n + " bytes" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB");
  const OLD = 7 * 864e5;
  const PAGES = [["home", "Home", "home"], ["virus", "Virus & threat protection", "virus"], ["fire", "Firewall & network", "fire"], ["apps", "App protection", "app"], ["device", "Device security", "chip"], ["history", "Protection history", "hist"]];

  // a scan or update that ends while Security is closed or behind other windows says so in a note
  NX.secEvent = (d) => { if (!d || !d.done) return; document.dispatchEvent(new CustomEvent("nx:sec", { detail: d }));
    const w = NX.wins && NX.wins.get && NX.wins.get("security"); if (w && w.el && w.el.classList.contains("active") && document.hasFocus()) return;
    if (d.kind === "scan" && !d.stopped) NX.toast(d.error ? "The scan didn't finish: " + d.error : d.threats ? d.threats + (d.threats === 1 ? " threat was" : " threats were") + " found. Open Nebulux Security to deal with " + (d.threats === 1 ? "it." : "them.") : "Scan done: " + nf(d.files) + ", no threats found.", () => NX.open("security", { page: "virus" }));
    else if (d.kind === "defs") NX.toast(d.error || "Virus definitions are up to date.", () => NX.open("security", { page: "virus" })); };
  // other apps (File Explorer, Windows programs) start a scan of what you picked
  NX.secScan = (paths) => NX.open("security", { scan: paths });

  NX.apps.security = { name: "Nebulux Security", icon: "security", builtIn: true, category: "Utilities & tools", rating: "4.8", size: "1 MB", w: 1040, h: 700, minW: 360, minH: 440,
    desc: "Virus scans, the firewall and how safe your computer is, in one place. Threats go in quarantine until you decide.",
    open(body, win, o) {
      body.innerHTML = `<div class="secu"><nav class="secu-nav" aria-label="Security">${PAGES.map(([id, n, i]) => `<button data-p="${id}">${ic(i)}<span>${n}</span></button>`).join("")}</nav><main class="secu-main" tabindex="-1"></main></div>`;
      const root = body.querySelector(".secu"), main = body.querySelector(".secu-main");
      let page = (o && o.page) || "home", st = null, jb = null, poll = 0, alive = true, picked = "quick", hopen = new Set();
      const call = (m, p, b) => NX.api(m, p, b);
      const load = async () => { if (!NX.native) { st = { off: true }; return; } try { st = await call("GET", "/sec/status"); } catch (e) { st = { error: e.message }; } };
      const job = async () => { try { jb = await call("GET", "/sec/job"); } catch (e) { jb = null; } if (jb && jb.none) jb = null; };
      const busy = () => jb && !jb.done;
      const watch = () => { clearTimeout(poll); if (!alive || !busy()) return; poll = setTimeout(async () => { await job(); if (!busy()) await load(); draw(); watch(); }, 600); };
      const go = (p) => { page = p; draw(); main.scrollTop = 0; main.focus({ preventScroll: true }); };
      const card = (icon, title, text, state, act) => `<div class="secu-card ${state}"><span class="secu-ci">${ic(icon, 30)}</span><div><h3>${title}</h3><p class="secu-st">${ic(state, 16)}<span>${text}</span></p>${act || ""}</div></div>`;

      // what each part says about itself: [state, words]
      const virusState = () => { const a = st.av || {}; if (!a.installed) return ["warn", "The virus scanner comes with the Nebulux OS 4.9.8 USB. Make a new USB from the newest download to get it."]; if (!a.at) return ["warn", "Get the virus definitions to start scanning."];
        const t = threatsNow(); if (t.length) return ["bad", t.length + (t.length === 1 ? " threat needs" : " threats need") + " your attention."];
        if (Date.now() - a.at > OLD) return ["warn", "Virus definitions are more than a week old."]; if (!st.lastScan) return ["warn", "No scan yet. Run a quick scan."]; return ["ok", "No current threats."]; };
      const fireState = () => { const f = st.firewall || {}; return !f.available ? ["warn", f.reason || "The firewall isn't on this computer."] : f.on ? ["ok", "The firewall is on."] : ["bad", "The firewall is off. Your computer is open to others on this network."]; };
      const devState = () => { const d = st.device || {}; return d.secureBoot === false || !d.tpm ? ["info", "See what protects your computer as it starts."] : ["ok", "Your computer starts safely."]; };
      const threatsNow = () => (jb && jb.done && !jb.stopped && jb.found ? jb.found : []);

      const homePage = () => { const v = virusState(), f = fireState(), d = devState(), all = [v, f, d].map((x) => x[0]), worst = all.includes("bad") ? "bad" : all.includes("warn") ? "warn" : "ok";
        return `<header class="secu-hero ${worst}"><span class="secu-big">${ic(worst === "ok" ? "ok" : worst, 54)}</span><div><h1>Security at a glance</h1><p>${worst === "ok" ? "Your computer is protected. Nothing needs you right now." : worst === "bad" ? "Something needs your attention now." : "A few things would make your computer safer."}</p></div></header>
        <div class="secu-grid">
          ${card("virus", "Virus & threat protection", v[1], v[0], `<button class="secu-a" data-go="virus">${v[0] === "bad" ? "See the threats" : st.av && st.av.at ? "Quick scan" : "Get definitions"}</button>`)}
          ${card("fire", "Firewall & network", f[1], f[0], f[0] === "bad" ? `<button class="secu-a" data-do="fw-on">Turn on</button>` : `<button class="secu-a ghost" data-go="fire">Open</button>`)}
          ${card("app", "App protection", "Windows programs from outside the Store ask before they open.", "ok", `<button class="secu-a ghost" data-go="apps">Open</button>`)}
          ${card("user", "Account protection", NX.me && !NX.me.guest ? "Your account has a password." : "Guest accounts have no password.", NX.me && !NX.me.guest ? "ok" : "info", `<button class="secu-a ghost" data-do="acct">Accounts</button>`)}
          ${card("chip", "Device security", d[1], d[0], `<button class="secu-a ghost" data-go="device">Open</button>`)}
          ${card("hist", "Protection history", st.history && st.history.length ? "Last: " + esc(st.history[0].text) : "Nothing yet.", "info", `<button class="secu-a ghost" data-go="history">Open</button>`)}
        </div>`; };

      const scanBox = () => { const j = jb, pct = j.total ? Math.min(100, Math.round(j.files / j.total * 100)) : 0;
        return `<section class="secu-box secu-run" aria-live="polite"><h2>${j.kind === "defs" ? "Getting virus definitions" : j.kind === "quick" ? "Quick scan running" : j.kind === "full" ? "Full scan running" : "Scan running"}</h2>
          ${j.kind === "defs" ? `<p>This can take a few minutes the first time (about 200 MB).</p><div class="secu-bar busy"><i></i></div>` : `<p>${j.files.toLocaleString()} of ${nf(j.total)} scanned · ${j.secs}s${j.found && j.found.length ? ` · <b class="secu-red">${j.found.length} found</b>` : ""}</p><div class="secu-bar"><i style="width:${pct}%"></i></div><p class="secu-cur">${esc(j.cur || "Loading the virus definitions...")}</p>`}
          ${j.kind !== "defs" ? `<button class="secu-a ghost" data-do="stop">Stop</button>` : ""}</section>`; };
      const threatRows = (L) => `<div class="secu-list">${L.map((t, i) => `<div class="secu-thr" data-i="${i}">${ic("bad", 20)}<div class="secu-tt"><b>${esc(t.threat)}</b><span title="${esc(t.path)}">${esc(t.path)}</span></div>
        <div class="secu-ta"><button class="secu-a" data-t="quarantine">Quarantine</button><button class="secu-a ghost" data-t="delete">Delete</button><button class="secu-a ghost" data-t="allow">Allow</button></div></div>`).join("")}</div>`;
      const virusPage = () => { const a = st.av || {}, ls = st.lastScan, t = threatsNow(), old = a.at && Date.now() - a.at > OLD;
        return `<h1>${ic("virus", 28)}Virus & threat protection</h1><p class="secu-lead">Scans look for viruses and other harmful files in your folders and USB drives.</p>
          ${busy() ? scanBox() : ""}
          <section class="secu-box"><h2>Current threats</h2>${t.length ? `<p>${t.length === 1 ? "This file looks harmful." : "These files look harmful."} Quarantine keeps a file locked away where it can't run, and you can bring it back later.</p>${threatRows(t)}${t.length > 1 ? `<button class="secu-a" data-do="qall">Quarantine all</button>` : ""}`
            : `<p class="secu-st">${ic(ls ? "ok" : "info", 16)}<span>${ls ? "No current threats." : "No scan yet."}</span></p><p class="secu-sub">${ls ? "Last scan: " + when(ls.at) + " (" + (ls.kind === "full" ? "full" : ls.kind === "custom" ? "picked files" : "quick") + " scan), " + nf(ls.files) + ", " + (ls.threats ? ls.threats + " found" : "nothing found") + "." : "A quick scan checks Downloads, the Desktop, Windows programs and what starts by itself."}</p>`}
            <div class="secu-opts" role="radiogroup" aria-label="Kind of scan">${[["quick", "Quick scan", "Downloads, the Desktop, Windows programs and what starts by itself. A few minutes at most."], ["full", "Full scan", "Every file in your folders and on your USB drives. Can take a long time."], ["custom", "Pick what to scan", "A file or a folder you choose."]].map(([k, n, d]) => `<label class="secu-opt"><input type="radio" name="sk" value="${k}"${picked === k ? " checked" : ""}${busy() ? " disabled" : ""}><span><b>${n}</b><small>${d}</small></span></label>`).join("")}</div>
            <button class="secu-a" data-do="scan"${busy() || !a.at ? " disabled" : ""}>Scan now</button>${!a.at && a.installed ? `<p class="secu-sub">Get the virus definitions first, below.</p>` : ""}</section>
          <section class="secu-box"><h2>Virus definitions</h2><p class="secu-st">${ic(!a.installed ? "warn" : !a.at ? "warn" : old ? "warn" : "ok", 16)}<span>${!a.installed ? "The virus scanner comes with the Nebulux OS 4.9.8 USB. Make a new USB from the newest download to get it." : !a.at ? "Not downloaded yet. They tell the scanner what harmful files look like (about 200 MB)." : "Last updated " + when(a.at) + (old ? ". Update them to catch the newest threats." : ".")}</span></p>
            <button class="secu-a${a.at && !old ? " ghost" : ""}" data-do="defs"${busy() || !a.installed ? " disabled" : ""}>${a.at ? "Check for updates" : "Get virus definitions"}</button><p class="secu-sub">Scanning needs about 1.1 GB of free memory${st.freeMB ? " (" + (st.freeMB / 1024).toFixed(1) + " GB is free now)" : ""}.</p></section>
          <section class="secu-box"><h2>Quarantine</h2>${st.quarantine.length ? `<div class="secu-list">${st.quarantine.map((q) => `<div class="secu-thr" data-q="${esc(q.id)}">${ic("box", 20)}<div class="secu-tt"><b>${esc(q.name)}</b><span>${esc(q.threat)} · ${size(q.size || 0)} · ${when(q.at)} · was in ${esc(NX.fs.parent ? NX.fs.base(NX.fs.parent(q.from)) : q.from)}</span></div><div class="secu-ta"><button class="secu-a ghost" data-qa="restore">Restore</button><button class="secu-a ghost" data-qa="delete">Delete</button></div></div>`).join("")}</div>` : `<p class="secu-sub">Nothing is in quarantine.</p>`}</section>
          ${st.allowed.length ? `<section class="secu-box"><h2>Allowed threats</h2><p class="secu-sub">Scans don't warn about these any more.</p><div class="secu-list">${st.allowed.map((x, i) => `<div class="secu-thr" data-al="${i}">${ic("warn", 20)}<div class="secu-tt"><b>${esc(x.threat)}</b><span>${esc(x.path)}</span></div><div class="secu-ta"><button class="secu-a ghost" data-do="unallow">Don't allow</button></div></div>`).join("")}</div></section>` : ""}`; };

      const tog = (k, on, dis, label) => `<button class="secu-tog${on ? " on" : ""}" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" data-tog="${k}"${dis ? " disabled" : ""}><i></i></button><span class="secu-tl">${on ? "On" : "Off"}</span>`;
      const firePage = () => { const f = st.firewall || {};
        return `<h1>${ic("fire", 28)}Firewall & network</h1><p class="secu-lead">The firewall stops other computers from reaching yours. Your apps can still use the internet.</p>
          ${!f.available ? `<section class="secu-box"><p class="secu-st">${ic("warn", 16)}<span>${esc(f.reason || "The firewall isn't on this computer.")}</span></p></section>` : `
          <section class="secu-box secu-row"><div><h2>Firewall</h2><p class="secu-sub">${f.on ? "On. Nothing from outside gets in unless you let it below." : "Off. Anyone on this network can try to reach your computer."}</p></div><div class="secu-tw">${tog("fw", f.on, false, "Firewall")}</div></section>
          <section class="secu-box"><h2>Let through the firewall</h2><p class="secu-sub">${f.on ? "Only these can be reached from other devices." : "These matter when the firewall is on."}</p>
            <div class="secu-row secu-in"><div><b>Phone Share</b><p class="secu-sub">Your phone sends files to this computer over Wi-Fi.</p></div><div class="secu-tw">${tog("phoneshare", f.phoneshare, !f.on, "Let Phone Share through")}</div></div>
            <div class="secu-row secu-in"><div><b>Printer and device finding</b><p class="secu-sub">Finds printers and other devices on your network.</p></div><div class="secu-tw">${tog("finder", f.finder, !f.on, "Let printer and device finding through")}</div></div></section>`}
          <section class="secu-box"><h2>Network</h2><p class="secu-sub">Wi-Fi, Bluetooth and the network troubleshooter are in Settings.</p><button class="secu-a ghost" data-do="net">Network settings</button></section>`; };

      const appsPage = () => `<h1>${ic("app", 28)}App protection</h1><p class="secu-lead">How Nebulux OS keeps apps and downloads in check.</p>
        <section class="secu-box"><p class="secu-st">${ic("ok", 16)}<span><b>Windows programs ask first.</b></span></p><p class="secu-sub">A Windows program (.exe) that didn't come from the Nebulux Store asks before it opens the first time, and you can scan it for viruses right there.</p></section>
        <section class="secu-box"><p class="secu-st">${ic("ok", 16)}<span><b>Apps can't change the system.</b></span></p><p class="secu-sub">Apps run as you. They can't change Nebulux OS itself, other people's files on this computer, or the start-up.</p></section>
        <section class="secu-box"><p class="secu-st">${ic("ok", 16)}<span><b>Websites ask for the camera, microphone and location.</b></span></p><p class="secu-sub">You decide each time, and Settings shows what has been allowed.</p><button class="secu-a ghost" data-do="privacy">Privacy settings</button></section>
        <section class="secu-box"><h2>Scan a download</h2><p class="secu-sub">In File Explorer, right-click any file or folder and pick Scan for viruses.</p><button class="secu-a ghost" data-do="pickscan">Pick a file to scan</button></section>`;

      const devicePage = () => { const d = st.device || {};
        const row = (state, title, text) => `<section class="secu-box"><p class="secu-st">${ic(state, 16)}<span><b>${title}</b></span></p><p class="secu-sub">${text}</p></section>`;
        return `<h1>${ic("chip", 28)}Device security</h1><p class="secu-lead">What protects your computer while it starts, before any app runs.</p>
          ${row(d.uefi ? "ok" : "info", d.uefi ? "Modern start-up (UEFI)" : "Older start-up (BIOS)", d.uefi ? "Your computer starts the modern way, which allows Secure Boot." : "Your computer started the older way. Secure Boot needs the modern way (UEFI), which can be picked in the computer's start-up settings.")}
          ${row(d.secureBoot ? "ok" : "info", d.secureBoot ? "Secure Boot is on" : d.secureBoot === false ? "Secure Boot is off" : "Secure Boot can't be checked", d.secureBoot ? "Only trusted start-up software can run." : "Secure Boot only lets trusted start-up software run. It is turned on or off in the computer's start-up settings (often by pressing F2, F10, F12 or Delete as it starts).")}
          ${row(d.tpm ? "ok" : "info", d.tpm ? "Security processor (TPM " + esc(d.tpmVersion || "") + ")" : "No security processor found", d.tpm ? "A chip on the computer keeps security keys safe." : "Some computers have a security chip (TPM) that is turned off in the start-up settings.")}`; };

      const histPage = () => { const H = st.history || [];
        return `<h1>${ic("hist", 28)}Protection history</h1><p class="secu-lead">Everything Nebulux Security did, newest first.</p>
          ${H.length ? `<div class="secu-hl">${H.map((h) => `<div class="secu-h${hopen.has(h.id) ? " open" : ""}" data-h="${esc(h.id)}"><button class="secu-hb" aria-expanded="${hopen.has(h.id)}">${ic(h.level === "bad" ? "bad" : h.level === "warn" ? "warn" : h.level === "info" ? "info" : "ok", 18)}<span class="secu-ht"><b>${esc(h.kind === "scan" ? "Scan" : h.kind === "threat" ? "Threat" : h.kind === "firewall" ? "Firewall" : "Definitions")}</b><span>${esc(h.text)}</span></span><span class="secu-hw">${when(h.at)}</span>${h.threats && h.threats.length ? ic("down", 16) : ""}</button>
            ${h.threats && h.threats.length && hopen.has(h.id) ? `<div class="secu-hd">${h.threats.map((x) => `<p><b>${esc(x.threat)}</b> ${esc(x.path)}</p>`).join("")}</div>` : ""}</div>`).join("")}</div><button class="secu-a ghost" data-do="clear">Clear history</button>` : `<section class="secu-box"><p class="secu-sub">Nothing yet. Scans, threats and firewall changes show here.</p></section>`}`; };

      const draw = () => {
        if (!alive) return; root.querySelectorAll(".secu-nav button").forEach((b) => { const on = b.dataset.p === page; b.classList.toggle("on", on); on ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"); });
        if (!st) { main.innerHTML = `<p class="secu-sub secu-wait">Checking your computer...</p>`; return; }
        if (st.off) { main.innerHTML = `<section class="secu-box"><h2>Nebulux Security works on Nebulux OS</h2><p class="secu-sub">Start your computer from the Nebulux OS USB to scan for viruses and use the firewall.</p></section>`; return; }
        if (st.error) { main.innerHTML = `<section class="secu-box"><p class="secu-st">${ic("warn", 16)}<span>${esc(st.error)}</span></p><button class="secu-a" data-do="again">Try again</button></section>`; return; }
        const y = main.scrollTop; main.innerHTML = page === "virus" ? virusPage() : page === "fire" ? firePage() : page === "apps" ? appsPage() : page === "device" ? devicePage() : page === "history" ? histPage() : homePage(); main.scrollTop = y;
      };
      const startScan = async (kind, paths) => { try { picked = kind; jb = { kind, done: false, files: 0, total: 0, secs: 0, found: [] }; page = "virus"; draw(); await call("POST", "/sec/scan", { kind, paths }); await job(); draw(); watch(); } catch (e) { jb = null; await load(); draw(); NX.toast(e.message); } };
      const act = async (fn, okText) => { try { await fn(); await load(); draw(); if (okText) NX.toast(okText); } catch (e) { NX.toast(e.message); await load(); draw(); } };

      body.addEventListener("click", async (e) => {
        const nav = e.target.closest("[data-p]"); if (nav) return go(nav.dataset.p);
        const g = e.target.closest("[data-go]"); if (g) { if (g.dataset.go === "virus" && st.av && st.av.at && !threatsNow().length && !busy()) return startScan("quick"); if (g.dataset.go === "virus" && st.av && st.av.installed && !st.av.at && !busy()) { go("virus"); return act(async () => { await call("POST", "/sec/defs"); await job(); watch(); }); } return go(g.dataset.go); }
        const tb = e.target.closest("[data-tog]"); if (tb && !tb.disabled) { const k = tb.dataset.tog, on = tb.getAttribute("aria-checked") !== "true"; tb.disabled = true;
          if (k === "fw" && !on && !(await NX.ask(body, { title: "Turn off the firewall?", text: "Other computers on this network could then try to reach yours. Leave it on unless something you need doesn't work.", ok: "Turn off", cancel: "Keep it on" }))) return draw();
          return act(() => (k === "fw" ? call("POST", "/sec/firewall", { on }) : call("POST", "/sec/allow", { what: k, on }))); }
        const th = e.target.closest("[data-t]"); if (th) { const r = th.closest("[data-i]"), t = threatsNow()[+r.dataset.i]; if (!t) return; const w = th.dataset.t;
          if (w === "allow" && !(await NX.ask(body, { title: "Allow this threat?", text: t.threat + " in " + t.name + " will stay on your computer, and scans won't warn about it again. Only allow it if you are sure the file is safe.", ok: "Allow", cancel: "Cancel" }))) return;
          if (w === "delete" && !(await NX.ask(body, { title: "Delete " + t.name + "?", text: "It is deleted for good, not moved to the Recycle Bin.", ok: "Delete", cancel: "Cancel" }))) return;
          return act(async () => { await call("POST", "/sec/act", { do: w, path: t.path, threat: t.threat }); await job(); }, w === "quarantine" ? t.name + " is in quarantine." : w === "delete" ? t.name + " was deleted." : ""); }
        const qa = e.target.closest("[data-qa]"); if (qa) { const id = qa.closest("[data-q]").dataset.q, q = st.quarantine.find((x) => x.id === id); if (!q) return;
          if (qa.dataset.qa === "restore" && !(await NX.ask(body, { title: "Restore " + q.name + "?", text: "It goes back where it was and scans stop warning about it. Only restore it if you are sure it is safe.", ok: "Restore", cancel: "Cancel" }))) return;
          if (qa.dataset.qa === "delete" && !(await NX.ask(body, { title: "Delete " + q.name + "?", text: "It is deleted for good.", ok: "Delete", cancel: "Cancel" }))) return;
          return act(() => call("POST", "/sec/quarantine", { id, do: qa.dataset.qa }), qa.dataset.qa === "restore" ? q.name + " was restored." : ""); }
        const hb = e.target.closest(".secu-hb"); if (hb) { const id = hb.closest("[data-h]").dataset.h; hopen.has(id) ? hopen.delete(id) : hopen.add(id); return draw(); }
        const d = e.target.closest("[data-do]"); if (!d || d.disabled) return; const k = d.dataset.do;
        if (k === "scan") { if (picked === "custom") { const p = await NX.pick(body, { title: "Pick a file or folder to scan", folder: true, place: "Downloads" }); if (p) startScan("custom", [p]); } else startScan(picked); }
        else if (k === "pickscan") { const p = await NX.pick(body, { title: "Pick a file to scan", place: "Downloads" }); if (p) startScan("custom", [p]); }
        else if (k === "stop") act(async () => { await call("POST", "/sec/stop"); await new Promise((r) => setTimeout(r, 300)); await job(); });
        else if (k === "defs") act(async () => { await call("POST", "/sec/defs"); await job(); watch(); });
        else if (k === "fw-on") act(() => call("POST", "/sec/firewall", { on: true }), "The firewall is on.");
        else if (k === "qall") act(async () => { for (const t of threatsNow().slice()) await call("POST", "/sec/act", { do: "quarantine", path: t.path, threat: t.threat }); await job(); }, "Everything found is in quarantine.");
        else if (k === "unallow") { const x = st.allowed[+d.closest("[data-al]").dataset.al]; if (x) act(() => call("POST", "/sec/unallow", x)); }
        else if (k === "clear") { if (await NX.ask(body, { title: "Clear the protection history?", text: "Quarantined files stay in quarantine.", ok: "Clear", cancel: "Cancel" })) act(() => call("POST", "/sec/clear")); }
        else if (k === "acct") NX.open("settings", { page: "accounts" }); else if (k === "privacy") NX.open("settings", { page: "privacy" }); else if (k === "net") NX.open("settings", { page: "network" });
        else if (k === "again") { st = null; draw(); await load(); draw(); }
      });
      body.addEventListener("change", (e) => { if (e.target.name === "sk") picked = e.target.value; });
      body.addEventListener("keydown", (e) => { const b = e.target.closest(".secu-nav button"); if (!b || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); const L = [...root.querySelectorAll(".secu-nav button")], i = L.indexOf(b), n = L[(i + (e.key === "ArrowDown" ? 1 : L.length - 1)) % L.length]; n.focus(); go(n.dataset.p); n.focus(); });
      const onEv = async () => { await job(); await load(); draw(); }; document.addEventListener("nx:sec", onEv);
      const ro = new ResizeObserver(() => { root.classList.toggle("slim", body.clientWidth < 760); root.classList.toggle("one", body.clientWidth < 560); }); ro.observe(body);
      win.onopts = (o2) => { if (!o2) return; if (o2.scan && o2.scan.length) { if (busy()) { go("virus"); NX.toast("Wait for the scan that is running to finish."); } else startScan("custom", o2.scan); } else if (o2.page) go(o2.page); };
      win.onclose = () => { alive = false; clearTimeout(poll); ro.disconnect(); document.removeEventListener("nx:sec", onEv); };
      draw(); (async () => { await Promise.all([load(), job()]); draw(); watch(); if (o && o.scan) win.onopts(o); })();
    } };
})();
