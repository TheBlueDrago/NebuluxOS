// System tools: System Information, Device Manager, Disk Cleanup and Character Map.
"use strict";
(function () {
  const gb = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : b > 0 ? Math.max(1, Math.round(b / 1e3)) + " KB" : "0 KB", E = (s) => NX.esc(String(s));
  const get = (u) => NX.native ? NX.api("GET", u).catch(() => null) : Promise.resolve(null);
  const real = `<p class="tls-note">You're trying Nebulux OS in a web browser, so it can only see a little. On the real Nebulux OS, started from the USB, everything about the computer shows here.</p>`;

  // ---------- System Information ----------
  NX.apps.sysinfo = { name: "System Information", icon: "sysinfo", builtIn: true, w: 820, h: 560, minW: 340, minH: 360, desc: "Everything about this computer in one place.",
    open(body) {
      body.classList.add("tls"); body.innerHTML = `<div class="tls-bar"><input class="tls-q" type="search" placeholder="Find in system information" aria-label="Find in system information"><button class="btn" data-a="copy">Copy</button><button class="btn" data-a="save">Save as a file</button></div><div class="tls-list" tabindex="0"><p class="tls-note">Looking at the computer...</p></div>`;
      const box = body.querySelector(".tls-list"), q = body.querySelector(".tls-q"); let S = [];
      const text = () => S.map(([h, L]) => h + "\n" + L.map(([a, b]) => "  " + a + ": " + b).join("\n")).join("\n\n") + "\n";
      const draw = () => { const f = q.value.trim().toLowerCase(), L = S.map(([h, R]) => [h, R.filter(([a, b]) => !f || (h + " " + a + " " + b).toLowerCase().includes(f))]).filter((x) => x[1].length);
        box.innerHTML = (NX.native ? "" : real) + (L.map(([h, R]) => `<h3>${E(h)}</h3><dl class="tls-card">${R.map(([a, b]) => `<div><dt>${E(a)}</dt><dd>${E(b)}</dd></div>`).join("")}</dl>`).join("") || `<p class="tls-note">Nothing matches "${E(q.value)}".</p>`); };
      q.oninput = draw;
      body.querySelector('[data-a="copy"]').onclick = () => { navigator.clipboard.writeText(text()).then(() => NX.toast("Copied."), () => NX.toast("That couldn't be copied.")); };
      body.querySelector('[data-a="save"]').onclick = async () => { try { const p = NX.fs.join(await NX.folder("Documents"), "System information.txt"); await NX.fs.write(p, text()); NX.toast("Saved System information.txt in Documents."); } catch (e) { NX.toast(e.message); } };
      (async () => {
        const [i, d, s] = await Promise.all([get("/info"), get("/devices"), get("/storage")]), f = (d && d.firmware) || {}, up = (n) => { const d = Math.floor(n / 86400), h = Math.floor(n / 3600) % 24, m = Math.floor(n / 60) % 60; return (d ? d + (d === 1 ? " day " : " days ") : "") + (h ? h + (h === 1 ? " hour " : " hours ") : "") + m + (m === 1 ? " minute" : " minutes"); };
        const yes = (v, a, b) => (v == null ? "" : v ? a : b), R = (L) => L.filter((x) => x[1] !== "" && x[1] != null);
        S = [["System", R([["System", "Nebulux OS " + (NX.version || "")], ["Computer name", NX.prefs().pcName || (i && i.host)], ["Made by", f.maker], ["Model", f.model], ["Start-up firmware", [f.bios, f.date && "from " + f.date].filter(Boolean).join(", ")], ["Start-up mode", yes(f.uefi, "UEFI", "Legacy BIOS")], ["Secure Boot", yes(f.secure, "On", "Off")], ["Core of the system", i ? "Linux " + i.kernel : ""], ["On for", i ? up(i.uptime) : ""]])],
          ["Processor and memory", R([["Processor", i ? i.cpu : ""], ["Cores", i ? (d ? d.cores + " cores, " : "") + i.threads + " threads" : (navigator.hardwareConcurrency || "?") + " threads"], ["Memory (RAM)", i ? i.memoryGB + " GB" : navigator.deviceMemory ? "About " + navigator.deviceMemory + " GB or more" : ""]])],
          ["Screen", R([["Size", Math.round(screen.width * devicePixelRatio) + " x " + Math.round(screen.height * devicePixelRatio)], ["Scale", Math.round(devicePixelRatio * 100) + "%"], ["Touch", navigator.maxTouchPoints ? "Yes, " + navigator.maxTouchPoints + (navigator.maxTouchPoints === 1 ? " finger" : " fingers") : "No"]])],
          ["Storage", R([...(d ? d.disks.map((x) => [x.name, gb(x.size) + ", " + x.kind.toLowerCase()]) : []), ["Room for your files and apps", s ? gb(s.free) + " free of " + gb(s.total) : ""], ["Changes are saved", s ? (s.persistent ? "Yes, on this USB" : "No, this USB doesn't save changes") : ""]])],
          ...(d ? [...new Set(d.devices.map((x) => x.kind))].filter((k) => !/System devices|Disk drives|USB controllers/.test(k)).map((k) => [k, d.devices.filter((x) => x.kind === k).map((x) => [x.name, x.missing ? "No driver, so it doesn't work yet" : [x.maker, x.driver && "driver " + x.driver].filter(Boolean).join(", ") || "Working"])]) : [])].filter((x) => x[1].length);
        if (body.isConnected) draw();
      })();
    } };

  // ---------- Device Manager ----------
  const DICON = { "Display adapters": "display", "Network adapters": "wifi", Sound: "vol", Cameras: "camera", Bluetooth: "bt", Batteries: "battery", "Disk drives": "usb", "USB drives": "usb" };
  NX.apps.devmgr = { name: "Device Manager", icon: "devmgr", builtIn: true, w: 620, h: 600, minW: 330, minH: 360, desc: "The parts of this computer, what's plugged in, and whether each one works.",
    open(body) {
      body.classList.add("tls"); body.innerHTML = `<div class="tls-bar"><button class="btn" data-a="again">Look for changes</button><label class="tls-ck"><input type="checkbox" data-a="sys"> Show system parts</label></div><div class="tls-list"></div>`;
      const box = body.querySelector(".tls-list"), shut = new Set(); let D = null;
      const draw = () => {
        if (!NX.native) { box.innerHTML = real; return; } if (!D) { box.innerHTML = `<p class="tls-note">The devices couldn't be read. Press Look for changes to try again.</p>`; return; }
        const sys = body.querySelector('[data-a="sys"]').checked, L = D.devices.filter((x) => sys || x.kind !== "System devices"), bad = D.devices.filter((x) => x.missing);
        box.innerHTML = `<div class="tls-sum ${bad.length ? "bad" : ""}">${NX.icon(bad.length ? "bell" : "check", 20)}<span><b>${bad.length ? (bad.length === 1 ? "1 device has" : bad.length + " devices have") + " no driver" : "Every device works"}</b><small>${bad.length ? E(bad.map((x) => x.name).join(", ")) + ". It can't be used until a newer Nebulux OS has a driver for it." : L.length + " devices found. Drivers come with Nebulux OS and its updates."}</small></span></div>` +
          [...new Set(L.map((x) => x.kind))].sort((a, b) => a.localeCompare(b)).map((k) => { const M = L.filter((x) => x.kind === k); return `<details class="tls-g" data-k="${E(k)}" ${shut.has(k) ? "" : "open"}><summary>${NX.icon(DICON[k] || "apps", 18)}<b>${E(k)}</b><small>${M.length}</small></summary>${M.map((x) => `<div class="tls-d"><span><b>${E(x.name)}</b><small>${E([x.maker, x.driver ? "driver " + x.driver : ""].filter(Boolean).join(" · ") || "Working")}</small></span>${x.missing ? `<em>No driver</em>` : ""}</div>`).join("")}</details>`; }).join("");
        box.querySelectorAll("details").forEach((d) => (d.ontoggle = () => { d.open ? shut.delete(d.dataset.k) : shut.add(d.dataset.k); }));
      };
      const load = async () => { const b = body.querySelector('[data-a="again"]'); b.disabled = true; D = await get("/devices"); b.disabled = false; if (body.isConnected) draw(); };
      body.querySelector('[data-a="again"]').onclick = load; body.querySelector('[data-a="sys"]').onchange = draw; box.innerHTML = `<p class="tls-note">Looking at the computer...</p>`; load();
    } };

  // ---------- Disk Cleanup ----------
  NX.apps.cleanup = { name: "Disk Cleanup", icon: "cleanup", builtIn: true, w: 560, h: 560, minW: 330, minH: 380, desc: "Make room by removing files you don't need.",
    open(body) {
      body.classList.add("tls"); let st = null, old = [], pick = { cache: true, trash: true, old: false }, busy = false;
      const DAYS = 60, load = async () => {
        st = await get("/storage"); old = [];
        try { const r = await NX.fs.list(await NX.folder("Downloads")); old = r.entries.filter((e) => !e.dir && e.mtime && Date.now() - e.mtime > DAYS * 86400000); } catch (e) { /* no Downloads folder yet */ }
        if (!st) { let t = 0; try { const r = await NX.fs.trash(); t = (r.entries || r || []).reduce((n, e) => n + (e.size || 0), 0); } catch (e) { /* nothing there */ } st = { trash: t, cache: 0 }; }
        if (body.isConnected) draw();
      };
      const draw = () => {
        const oldSize = old.reduce((n, e) => n + (e.size || 0), 0), rows = [["cache", "Temporary files", "What websites and apps keep to open faster. They come back by themselves. Sign-ins and settings stay.", st.cache || 0], ["trash", "Recycle Bin", "Files you deleted. After this they're gone for good.", st.trash || 0], ["old", "Old downloads", old.length ? `${old.length} ${old.length === 1 ? "file" : "files"} in Downloads from more than ${DAYS} days ago. They go to the Recycle Bin, so you can still get them back.` : `Nothing in Downloads is older than ${DAYS} days.`, oldSize]];
        const sum = rows.filter((r) => pick[r[0]] && r[3]).reduce((n, r) => n + r[3], 0);
        body.innerHTML = `<div class="tls-list"><div class="tls-big"><b>${gb(sum)}</b><span>can be cleaned up</span>${st.total ? `<small>${gb(st.free)} free of ${gb(st.total)}</small><span class="s-stbar"><i style="width:${Math.min(100, Math.round((st.used / st.total) * 100))}%"></i></span>` : ""}</div>${rows.map((r) => `<label class="tls-row ${r[3] ? "" : "off"}"><input type="checkbox" data-p="${r[0]}" ${pick[r[0]] && r[3] ? "checked" : ""} ${r[3] && !busy ? "" : "disabled"}><span><b>${r[1]}</b><small>${E(r[2])}</small></span><em>${gb(r[3])}</em></label>`).join("")}</div><div class="tls-foot"><button class="btn" data-a="store">See what uses the space</button><button class="btn primary" data-a="go" ${sum && !busy ? "" : "disabled"}>${busy ? "Cleaning up..." : "Clean up"}</button></div>`;
        body.querySelectorAll("[data-p]").forEach((c) => (c.onchange = () => { pick[c.dataset.p] = c.checked; draw(); }));
        body.querySelector('[data-a="store"]').onclick = () => NX.open("settings", { page: "system" });
        body.querySelector('[data-a="go"]').onclick = async () => {
          if (pick.trash && st.trash && !(await NX.ask(body, { title: "Empty the Recycle Bin?", text: "The files in it are deleted for good. You can't get them back.", ok: "Clean up", cancel: "Cancel" }))) return;
          busy = true; draw(); let err = "";
          try { if (pick.trash && st.trash) await NX.fs.emptyTrash(); } catch (e) { err = e.message; } // first, so the old downloads that go there next stay in it
          try { if (pick.cache && st.cache && NX.native) await NX.api("POST", "/storage/clean"); } catch (e) { err = e.message; }
          if (pick.old) try { await NX.fs.remove(old.map((f) => f.path)); } catch (e) { err = e.message; }
          busy = false; NX.toast(err || "Cleaned up " + gb(sum) + "."); document.dispatchEvent(new CustomEvent("nx:files")); await load();
        };
      };
      body.innerHTML = `<div class="tls-list"><p class="tls-note">Adding up the files...</p></div>`; load();
    } };

  // ---------- Character Map ----------
  const GROUPS = [["Accents", "ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿĀāĂăĄąĆćČčĎďĐđĒēĘęĚěĞğĪīİıŁłŃńŇňŌōŐőŒœŘřŚśŞşŠšŤťŪūŮůŰűŸŹźŻżŽž"], ["Punctuation", "¡¿«»‹›“”‘’„‚–—…·•†‡§¶©®™ªº°′″‰№℗"], ["Money", "$¢£¥€₩₪₫₱₹₺₽₿฿₴₦₡₲₵"], ["Math", "+−×÷=≠≈≡±∓<>≤≥≪≫∞√∛∜∑∏∫∂∆∇∈∉∋⊂⊃⊆⊇∩∪∧∨¬∀∃∅∴∵∝∠⊥∥⌊⌋⌈⌉½⅓⅔¼¾⅕⅛⅜⅝⅞¹²³⁴⁵⁶⁷⁸⁹⁰ⁿ₀₁₂₃₄₅₆₇₈₉"], ["Greek", "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρσςτυφχψω"], ["Arrows", "←↑→↓↔↕↖↗↘↙↩↪↺↻⇐⇑⇒⇓⇔⇕⇦⇧⇨⇩⟵⟶⟷"], ["Shapes", "■□▢▪▫▲△▶▷▼▽◀◁◆◇○●◎◐◑◯★☆✓✔✕✖✗✚✦✧❖❘"], ["Music and cards", "♩♪♫♬♭♮♯♠♡♢♣♤♥♦♧"], ["Letters", "АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя"], ["Boxes and lines", "─━│┃┌┐└┘├┤┬┴┼═║╔╗╚╝╠╣╦╩╬░▒▓█▀▄▌▐"]];
  const NAMES = { "©": "copyright", "®": "registered", "™": "trademark", "°": "degree", "•": "bullet dot", "…": "ellipsis three dots", "–": "en dash", "—": "em dash long", "§": "section", "¶": "paragraph pilcrow", "¢": "cent", "£": "pound", "¥": "yen yuan", "€": "euro", "₹": "rupee", "₿": "bitcoin", "₩": "won", "₽": "ruble", "₺": "lira", "₱": "peso", "×": "times multiply", "÷": "divide", "±": "plus minus", "≠": "not equal", "≈": "about approximately", "≤": "less than or equal", "≥": "greater than or equal", "∞": "infinity", "√": "square root", "∑": "sum", "∫": "integral", "∆": "delta change", "½": "half", "¼": "quarter", "¾": "three quarters", "⅓": "third", "²": "squared", "³": "cubed", "←": "left arrow", "→": "right arrow", "↑": "up arrow", "↓": "down arrow", "★": "star", "☆": "star outline", "✓": "check tick", "✔": "check tick heavy", "✕": "cross x", "♥": "heart", "♡": "heart outline", "♪": "note music", "♫": "notes music", "♯": "sharp", "♭": "flat", "π": "pi", "Ω": "omega ohm", "μ": "mu micro", "α": "alpha", "β": "beta", "γ": "gamma", "θ": "theta", "λ": "lambda", "ñ": "n tilde", "é": "e acute", "ü": "u umlaut", "ç": "c cedilla", "ß": "sharp s", "¿": "question upside down", "¡": "exclamation upside down" };
  NX.apps.charmap = { name: "Character Map", icon: "charmap", builtIn: true, w: 640, h: 560, minW: 330, minH: 400, desc: "Find and copy accents, symbols, arrows and math signs.",
    open(body) {
      body.classList.add("tls"); let g = 0, sel = "", line = "";
      body.innerHTML = `<div class="tls-bar"><input class="tls-q" type="search" placeholder="Find, like euro, arrow or é" aria-label="Find a character"><select class="tls-sel" aria-label="Group">${GROUPS.map((x, i) => `<option value="${i}">${x[0]}</option>`).join("")}</select></div><div class="tls-list tls-ch" role="listbox" aria-label="Characters" tabindex="-1"></div><div class="tls-foot tls-cf"><span class="tls-one" aria-live="polite"></span><input class="tls-out" aria-label="Characters to copy" placeholder="Press a character to add it here"><button class="btn" data-a="clear">Clear</button><button class="btn primary" data-a="copy">Copy</button></div>`;
      const box = body.querySelector(".tls-ch"), q = body.querySelector(".tls-q"), out = body.querySelector(".tls-out"), one = body.querySelector(".tls-one");
      const show = (c) => { sel = c; one.innerHTML = c ? `<b>${E(c)}</b><small>U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}</small>` : ""; box.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.textContent === c)); };
      const draw = () => { const f = q.value.trim().toLowerCase(), all = GROUPS.flatMap((x) => [...x[1]].map((c) => [c, (NAMES[c] || "") + " " + x[0].toLowerCase()])), plain = (c) => c.normalize("NFD")[0].toLowerCase();
        const L = !f ? [...GROUPS[g][1]] : all.filter(([c, n]) => c.toLowerCase() === f || n.includes(f) || (f.length === 1 && plain(c) === f) || ("u+" + c.codePointAt(0).toString(16).padStart(4, "0")) === f).map((x) => x[0]);
        box.innerHTML = L.length ? [...new Set(L)].map((c) => `<button type="button" role="option" title="${E(NAMES[c] || "U+" + c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0"))}">${E(c)}</button>`).join("") : `<p class="tls-note">No character is called that.</p>`; box.scrollTop = 0;
        box.querySelectorAll("button").forEach((b) => { b.onclick = () => { show(b.textContent); out.value += b.textContent; }; b.onfocus = () => show(b.textContent); }); };
      box.onkeydown = (e) => { const B = [...box.querySelectorAll("button")], i = B.indexOf(document.activeElement); if (i < 0) return; const per = Math.max(1, B.findIndex((b) => b.offsetTop > B[0].offsetTop)), to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + per, ArrowUp: i - per, Home: 0, End: B.length - 1 }[e.key]; if (to != null && B[to]) { e.preventDefault(); B[to].focus(); } };
      q.oninput = draw; body.querySelector("select").onchange = (e) => { g = +e.target.value; q.value = ""; draw(); };
      body.querySelector('[data-a="clear"]').onclick = () => { out.value = ""; out.focus(); };
      body.querySelector('[data-a="copy"]').onclick = () => { const t = out.value || sel; if (!t) return NX.toast("Press a character first."); navigator.clipboard.writeText(t).then(() => NX.toast("Copied."), () => { out.select(); document.execCommand("copy"); NX.toast("Copied."); }); };
      draw(); q.focus();
    } };
})();
