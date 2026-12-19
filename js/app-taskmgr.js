// Task Manager (Ctrl + Shift + Esc), made new in 4.9.5: Processes (apps, then what runs behind them, with how much of the processor,
// memory and drive each one uses), Performance (live graphs of every part of the computer), Startup apps, Details and Services.
// On the real Nebulux OS the numbers come from the computer itself (system/helper/tasks.js).
"use strict";
(function () {
  const NX = window.NX, esc = NX.esc, ic = (d) => `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const TABS = [["procs", "Processes", '<rect x="4" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1.500"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1.500"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1.500"/>'],
    ["perf", "Performance", '<rect x="3.500" y="4.500" width="17" height="15" rx="2.500"/><path d="M6.500 13h2.500l2-4.500 2.500 7 1.700-2.500h2.300"/>'],
    ["hist", "App history", '<path d="M4 12a8 8 0 1 0 2.400-5.700"/><path d="M4 4.500V9h4.500"/><path d="M12 8v4.500l3 1.800"/>'],
    ["startup", "Startup apps", '<path d="M12 3.500a8.500 8.500 0 1 0 8.500 8.500"/><path d="M12 7.500V12l3 2"/><path d="M16 3.500h4.500V8M20.500 3.500l-5 5"/>'],
    ["details", "Details", '<path d="M8.500 6.500H20M8.500 12H20M8.500 17.500H20"/><path d="M4.300 6.500h.01M4.300 12h.01M4.300 17.500h.01" stroke-width="2.600"/>'],
    ["services", "Services", '<circle cx="12" cy="12" r="3"/><path d="M12 3.500v2.300M12 18.200v2.300M3.500 12h2.300M18.200 12h2.300M6 6l1.600 1.600M16.400 16.400L18 18M18 6l-1.600 1.600M7.600 16.400L6 18"/>']];
  const COL = { cpu: "#22b8e6", mem: "#a274f5", disk: "#34b36b", net: "#e98b3a", gpu: "#ec5fa1", bat: "#7fb82e" };
  const size = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(1) + " GB" : Math.max(0, b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB"), drive = (b) => (b >= 1e12 ? (b / 1e12).toFixed(1) + " TB" : Math.round(b / 1e9) + " GB");
  const speed = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB/s" : b >= 1024 ? Math.round(b / 1024) + " KB/s" : Math.round(b) + " B/s"), bits = (b) => { const k = (b * 8) / 1000; return k >= 1000 ? (k / 1000).toFixed(1) + " Mbps" : Math.round(k) + " Kbps"; };
  const upTime = (s) => (s >= 86400 ? Math.floor(s / 86400) + " d " : "") + new Date((s % 86400) * 1000).toISOString().slice(11, 19);
  const avg = (p) => (p && p.threads && p.threads[0] != null ? Math.round(p.threads.reduce((a, b) => a + b, 0) / p.threads.length) : null);
  const plain = (s) => String(s || "").toLowerCase().replace(/[-.]?bin$/, "").replace(/[^a-z0-9]/g, ""), KNOWN = { soffice: "libreoffice", oosplash: "libreoffice", telegramdesktop: "telegram", thunderbirdesr: "thunderbird", steamwebhelper: "steam", code: "vscode", gimp210: "gimp", gimp30: "gimp" };
  // which app in Nebulux OS a running program is
  const appOf = (n) => { const k = plain(n); if (!k) return null; const id = KNOWN[k] || Object.keys(NX.apps).find((i) => NX.apps[i].native && (i === k || plain(NX.apps[i].name) === k)); return id && NX.apps[id] ? id : null; };
  NX.taskAppOf = appOf;
  // what can open by itself when you sign in: the built-in apps that open here, and every app you added (5.0.2: web apps and Linux apps too)
  NX.startable = () => { const p = NX.prefs(); return Object.entries(NX.apps).filter(([id, a]) => id !== "settings" && id !== "taskmgr" && !a.hidden && (p.installed.includes(id) ? true : a.builtIn && !a.url && !a.browser && !a.webapp)); };

  NX.apps.taskmgr = { name: "Task Manager", icon: "taskmgr", builtIn: true, w: 900, h: 620, minW: 360, minH: 380, desc: "See open apps, end one that's stuck, and watch how busy the computer is.",
    open(body, win, opts) {
      body.classList.add("tm"); body.tabIndex = -1;
      let tab = "procs", sort = NX.data("tm-sort", "cpu"), desc = true, sel = null, q = "", every = NX.data("tm-speed", 2), timer = 0, busy = false, procs = null, total = 0, err = "", services = null, look = "cpu", each = NX.data("tm-each", false), perf = null, before = null, bat = null, batAt = 0, space = null, spaceAt = 0;
      const shut = new Set(NX.data("tm-shut", ["s"])), hist = {}, rates = {}, push = (k, v) => { (hist[k] = hist[k] || []).push(Math.max(0, v || 0)); if (hist[k].length > 61) hist[k].shift(); };
      body.innerHTML = `<nav class="tm-nav tm-tabs" role="tablist" aria-label="Task Manager">${TABS.map(([k, n, d]) => `<button data-tab="${k}" role="tab" title="${n}">${ic(d)}<span>${n}</span></button>`).join("")}<i></i><button class="tm-set" data-a="more" title="Settings" aria-label="Task Manager settings">${NX.icon("settings", 18)}<span>Settings</span></button></nav>
        <section class="tm-main"><header class="tm-top"><h2></h2><span class="tm-cnt" aria-live="polite"></span><input class="tm-q" type="search" placeholder="Search a name or ID" aria-label="Search"><button class="tm-cmd" data-a="run">${NX.icon("plus", 15)}<span>Run new task</span></button><button class="tm-cmd" data-a="end" disabled>${NX.icon("close", 15)}<span>End task</span></button></header><div class="tm-body" tabindex="0"></div></section>`;
      const $ = (s) => body.querySelector(s), box = $(".tm-body"), cnt = $(".tm-cnt"), qi = $(".tm-q"), endB = $("[data-a=end]");
      // rows keep their place on the page and only what changed is drawn again, so nothing flickers or loses the mouse
      let have = new Map();
      function rows(host, list) {
        const now = new Set(list.map((r) => r.k)); for (const [k, e] of have) if (!now.has(k)) { e.remove(); have.delete(k); }
        let at = host.firstElementChild;
        for (const r of list) { let e = have.get(r.k); if (!e) { e = document.createElement("div"); have.set(r.k, e); e.dataset.k = r.k; } if (e.className !== r.c) e.className = r.c; if (e._h !== r.h) { e.innerHTML = r.h; e._h = r.h; } if (e._t !== (r.t || "")) { e.title = r.t || ""; e._t = r.t || ""; } if (at === e) at = at.nextElementSibling; else host.insertBefore(e, at); }
      }
      const heat = (v, top) => `--h:${Math.round(Math.min(1, Math.sqrt(Math.max(0, v) / top)) * 60)}%`;

      // ---------- what's running ----------
      let items = new Map();
      function gather() {
        const G = new Map(), seen = new Set(), put = (k, o) => { const g = G.get(k) || { k, cpu: 0, mem: 0, io: 0, pids: [], ...o }; G.set(k, g); return g; };
        for (const w of NX.wins.values()) put("w:" + w.id, { part: "a", name: w.app.name, icon: w.app.icon || w.id, st: w.min ? "Minimized" : "", win: w.id });
        for (const p of procs || []) {
          const app = !p.core && p.mine ? appOf(p.name) : null, part = p.mine && !p.core ? (app ? "a" : "b") : p.core ? "n" : "s", kern = /^\[?kworker|^\[/.test(p.cmd || p.name);
          const g = app ? put("n:" + app, { part: "a", name: NX.apps[app].name, icon: NX.apps[app].icon || app, app }) : put(part + ":" + (kern ? "kernel" : p.name), { part, name: kern ? "Linux kernel" : p.name, cmd: p.cmd });
          g.cpu += p.cpu; g.mem += p.mem; g.io += p.io || 0; g.pids.push(p.pid); g.measured = true; if (app) seen.add(app);
        }
        // real apps with a window of their own whose program goes by another name
        for (const id of NX.nativeRunning || []) if (NX.apps[id] && !NX.wins.has(id) && !seen.has(id)) put("n:" + id, { part: "a", name: NX.apps[id].name, icon: NX.apps[id].icon || id, app: id });
        items = G; return [...G.values()];
      }
      const heads = (C) => `<div class="tm-hd">${C.map(([k, t, v]) => `<button class="tm-sort${sort === k ? " on" : ""}${k === "name" ? " l" : ""}" data-sort="${k}" aria-pressed="${sort === k}">${v != null ? `<b>${v}</b>` : ""}<span>${t}${sort === k ? (desc === (k !== "name") ? " ↓" : " ↑") : ""}</span></button>`).join("")}</div>`;
      const by = (a, b) => { const n = sort === "name" ? a.name.localeCompare(b.name) : sort === "pid" ? a.pid - b.pid : (b[sort] || 0) - (a[sort] || 0) || a.name.localeCompare(b.name); return desc ? n : -n; };
      let headHTML = "";
      function frame(h, cls) {
        if (box.dataset.v !== tab || !$(".tm-rows")) { have = new Map(); headHTML = ""; box.dataset.v = tab; box.innerHTML = `<div class="tm-hh"></div><div class="tm-rows" role="listbox" aria-label="${TABS.find((t) => t[0] === tab)[1]}"></div><p class="tm-none" hidden></p>`; }
        box.className = "tm-body " + (cls || ""); if (headHTML !== h) { headHTML = h; $(".tm-hh").innerHTML = h; } return $(".tm-rows");
      }
      const none = (t) => { const e = $(".tm-none"); if (!e) return; e.hidden = !t; if (t) e.textContent = t; }, only = (t) => { box.dataset.v = ""; box.className = "tm-body"; box.innerHTML = `<p class="tm-none">${esc(t)}</p>`; };
      const found = (p) => !q || p.name.toLowerCase().includes(q) || (p.pids || [p.pid]).some((x) => String(x) === q || (q.length > 1 && String(x).includes(q))) || (p.cmd || "").toLowerCase().includes(q);
      function drawProcs() {
        const A = gather(), L = A.filter(found), s = (k) => A.reduce((n, g) => n + g[k], 0), live = !!NX.native, c = avg(perf);
        const host = frame(heads(live ? [["name", "Name"], ["cpu", "CPU", (c == null ? Math.min(100, Math.round(s("cpu"))) : c) + "%"], ["mem", "Memory", perf && perf.mem ? Math.round((perf.mem.used / perf.mem.total) * 100) + "%" : size(s("mem"))], ["io", "Disk", speed(s("io"))]] : [["name", "Name"]]), live ? "" : "bare"), out = [];
        cnt.textContent = q ? L.length + " found" : "";
        for (const [k, t] of [["a", "Apps"], ["b", "Background"], ["n", "Nebulux OS"], ["s", "System"]]) {
          const P = L.filter((g) => g.part === k).sort(by); if (!P.length) continue;
          const closed = !q && shut.has(k);
          out.push({ k: "g" + k, c: "tm-part" + (closed ? " shut" : ""), h: `<button data-part="${k}" aria-expanded="${!closed}">${NX.icon("chevron", 12)}<b>${t}</b><span>${P.length}</span></button>` });
          if (closed) continue;
          for (const g of P) {
            const num = (v, top, txt) => `<span class="tm-h"${g.measured ? ` style="${heat(v, top)}"` : g.win ? ` title="Runs inside Nebulux OS, which is counted below"` : ""}>${g.measured ? txt : "-"}</span>`;
            out.push({ k: g.k, c: "tm-row tm-pr" + (g.k === sel ? " on" : ""), t: g.cmd, h: `<span class="tm-app">${g.icon ? NX.icon(g.icon, 22) : `<i class="tm-g">${NX.icon(k === "n" ? "logo" : k === "b" ? "apps" : "settings", 14)}</i>`}<b>${esc(g.name)}</b>${g.pids.length > 1 ? `<small>${g.pids.length}</small>` : ""}${g.st ? `<em>${g.st}</em>` : ""}</span>${live ? num(g.cpu, 100, g.cpu.toFixed(1) + "%") + num(g.mem, 2.5e9, size(g.mem)) + num(g.io, 3e7, g.io ? speed(g.io) : "0 KB/s") : ""}` });
          }
        }
        rows(host, out); none(out.length ? "" : q ? `Nothing running matches "${q}".` : "Nothing is open."); ends();
      }
      const canEnd = (g) => !!g && (g.win ? g.win !== "taskmgr" : g.part === "a" || g.part === "b"), picked = () => (tab === "details" ? (procs || []).find((p) => "p" + p.pid === sel) : items.get(sel)), mayEnd = (g) => (tab === "details" ? !!(g && g.mine && !g.core) : canEnd(g));
      function ends() { const g = picked(); endB.disabled = !mayEnd(g); endB.title = !g ? "Pick something first" : endB.disabled ? (g.win ? "This is Task Manager" : "Nebulux OS needs this to run") : "End " + g.name; }
      async function endPids(ids, name) { let n = 0, why = ""; for (const pid of ids) try { await NX.api("POST", "/processes/end", { pid }); n++; } catch (e) { why = e.message; } if (n) { NX.toast(name + " ended."); procs = (procs || []).filter((p) => !ids.includes(p.pid)); } else if (why) NX.toast(why); }
      async function eff(ps, on, name) { let n = 0, why = ""; for (const p of ps) try { await NX.api("POST", "/processes/efficiency", { pid: p.pid, on }); p.eff = on; n++; } catch (e) { why = e.message; }
        if (n) NX.toast(on ? name + " is in Efficiency mode. It gives way to your other apps, so the computer stays quick." : name + " runs at normal speed again."); else if (why) NX.toast(why); if (NX.wins.get("taskmgr") === win) draw(); }
      async function end(k) {
        if (tab === "details") { const p = (procs || []).find((x) => "p" + x.pid === k); if (!p) return; sel = null; await endPids([p.pid], p.name); draw(); return; }
        const g = items.get(k); if (!canEnd(g)) return; sel = null; endB.disabled = true;
        if (g.win) NX.close(g.win); else { if (g.app && NX.nativeRunning && NX.nativeRunning.has(g.app) && (NX.nativeEnd || NX.nativeClose)) { if (NX.nativeEnd) await NX.nativeEnd(g.app); else NX.nativeClose(g.app); } if (g.pids.length) await endPids(g.pids, g.name); }
        draw(); setTimeout(() => { if (NX.wins.get("taskmgr") === win) draw(); }, 350);
      }
      const goTo = (g) => { if (!g) return; if (g.win) NX.focus(g.win); else if (g.app) NX.open(g.app); };
      function drawDetails() {
        if (!NX.native) return only("Every process shows here on the real Nebulux OS."); if (!procs) return only(err || "Looking at what's running...");
        const L = procs.filter(found).sort(by), host = frame(heads([["name", "Name"], ["pid", "ID"], ["cpu", "CPU"], ["mem", "Memory"]]), "det"); cnt.textContent = q ? L.length + " found" : (total || procs.length) + " running";
        rows(host, L.map((p) => ({ k: "p" + p.pid, c: "tm-row tm-pr" + ("p" + p.pid === sel ? " on" : ""), t: p.cmd, h: `<span class="tm-app"><b>${esc(p.name)}${p.eff ? `<i class="tm-eff" title="Efficiency mode" aria-label="Efficiency mode">${NX.icon("leaf", 12)}</i>` : ""}</b><em class="l">${esc(p.cmd || "")}</em></span><span class="tm-n">${p.pid}</span><span class="tm-n">${p.cpu.toFixed(1)}%</span><span class="tm-n">${size(p.mem)}</span>` }))); none(L.length ? "" : `Nothing running matches "${q}".`); ends();
      }
      // ---------- App history (5.0.2): how long each app kept the processor busy in the last 7 days, in all and on battery ----------
      let usage = null, usageAt = 0, usageBusy = false;
      async function drawHist() {
        endB.disabled = true; if (!NX.native) return only("App history shows here on the real Nebulux OS.");
        if (!usage || Date.now() - usageAt > 30000) {
          if (usageBusy) return; usageBusy = true; if (!usage) only("Looking...");
          try { usage = await NX.appUse(7); usageAt = Date.now(); } catch (e) { usageBusy = false; if (tab === "hist") only(e.message); return; }
          usageBusy = false; if (tab !== "hist") return;
        }
        const u = usage, L = u.rows.filter((g) => g.sec >= 0.5 && (!q || g.name.toLowerCase().includes(q))).map((g) => ({ ...g, cpu: g.sec })).sort(by);
        const host = frame(`<div class="tm-hist"><span>Since ${esc(NX.appUseSince(u.since))}, how long each app kept the processor busy</span><button class="tm-cmd" data-a="clearhist">${NX.icon("trash", 15)}<span>Delete usage history</span></button></div>` + heads([["name", "Name"], ["cpu", "CPU time"], ["bat", "On battery"]]), "hist");
        cnt.textContent = q ? L.length + " found" : "";
        rows(host, L.map((g) => ({ k: "h" + g.k, c: "tm-row", t: g.sub || "", h: `<span class="tm-app">${NX.icon(g.icon, 22)}<b>${esc(g.name)}</b></span><span class="tm-n tm-h" style="${heat(g.sec, u.rows[0] ? u.rows[0].sec : 1)}">${NX.cpuTime(g.sec)}</span><span class="tm-n">${g.bat >= 0.5 ? NX.cpuTime(g.bat) : "-"}</span>` })));
        none(L.length ? "" : q ? `No app matches "${q}".` : "Nothing has been counted yet. Apps show here after Nebulux OS has been on for a few minutes.");
      }
      async function clearHist() {
        const yes = await NX.ask(body, { title: "Delete usage history?", text: "App history and Battery usage by app start counting again from now.", ok: "Delete", danger: true }); if (!yes) return;
        try { await NX.api("POST", "/appuse/clear", {}); usage = null; NX.toast("Usage history deleted."); } catch (e) { NX.toast(e.message); } if (tab === "hist") draw();
      }
      async function drawServices() {
        endB.disabled = true; if (!NX.native) return only("Services show here on the real Nebulux OS.");
        if (!services) { only("Looking..."); try { services = (await NX.api("GET", "/services")).services; } catch (e) { if (tab === "services") only(e.message); return; } if (tab !== "services") return; }
        const L = services.filter((s) => !q || (s.id + " " + s.about).toLowerCase().includes(q)).sort((a, b) => b.bad - a.bad || b.on - a.on || a.about.localeCompare(b.about)), host = frame(`<div class="tm-hd"><span class="l">Name</span><span class="l">Status</span></div>`, "two"); cnt.textContent = q ? L.length + " found" : services.filter((s) => s.on).length + " running";
        rows(host, L.map((s) => ({ k: "s" + s.id, c: "tm-row", h: `<span class="tm-app"><b>${esc(s.about || s.id)}</b><em class="l">${esc(s.id)}</em></span><span class="tm-pill ${s.bad ? "bad" : s.on ? "good" : ""}">${s.bad ? "Didn't start" : s.state === "running" ? "Running" : s.on ? "Done" : "Stopped"}</span>` }))); none(L.length ? "" : `No service matches "${q}".`);
      }
      // ---------- Startup: the same list as Settings > Apps > Startup apps ----------
      const suCount = () => { const n = (NX.prefs().startup || []).filter((id) => NX.apps[id]).length; cnt.textContent = n ? n + (n === 1 ? " app is on" : " apps are on") : "None are on"; };
      function drawStartup() {
        const p = NX.prefs(), su = p.startup || [], mine = (id) => p.installed.includes(id), L = NX.startable().filter(([id, a]) => !q || a.name.toLowerCase().includes(q)).sort((a, b) => (su.includes(b[0]) - su.includes(a[0])) || (mine(b[0]) - mine(a[0])) || a[1].name.localeCompare(b[1].name));
        const host = frame(`<div class="tm-hd"><span class="l">Name</span><span class="l">When you sign in</span></div>`, "two"); suCount(); endB.disabled = true;
        rows(host, L.map(([id, a]) => ({ k: "u" + id, c: "tm-row", h: `<span class="tm-app">${NX.icon(a.icon || id, 22)}<b>${esc(a.name)}</b></span><label class="tg"><input type="checkbox" data-su="${id}" ${su.includes(id) ? "checked" : ""} aria-label="Open ${esc(a.name)} when you sign in"><i></i><span>${su.includes(id) ? "Opens" : "Off"}</span></label>` }))); none(L.length ? "" : `No app matches "${q}".`);
      }
      box.addEventListener("change", (e) => { const c = e.target.closest("[data-su]"); if (!c) return; const S = (NX.prefs().startup || []).filter((x) => x !== c.dataset.su); if (c.checked) S.push(c.dataset.su); NX.setPref("startup", S); suCount(); c.parentElement.querySelector("span").textContent = c.checked ? "Opens" : "Off"; c.closest(".tm-row")._h = ""; NX.toast(NX.apps[c.dataset.su].name + (c.checked ? " opens when you sign in." : " doesn't open by itself any more.")); });

      // ---------- Performance ----------
      const K = Math.min(2, window.devicePixelRatio || 1);
      function fit(c) { const r = c.getBoundingClientRect(), W = Math.round(r.width * K), H = Math.round(r.height * K); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } return W && H ? [W, H, r.height < 60] : null; }
      function line(c, key, color, top) {
        const z = c && fit(c); if (!z) return; const [W, H, small] = z, x = c.getContext("2d"), L = hist[key] || []; x.clearRect(0, 0, W, H);
        if (!small) { x.strokeStyle = color; x.globalAlpha = 0.14; x.lineWidth = 1; x.beginPath(); for (let i = 1; i < 10; i++) { const y = Math.round((H / 10) * i) + 0.5; x.moveTo(0, y); x.lineTo(W, y); } for (let i = 1; i < 12; i++) { const a = Math.round((W / 12) * i) + 0.5; x.moveTo(a, 0); x.lineTo(a, H); } x.stroke(); x.globalAlpha = 1; }
        if (!L.length) return; const m = top || 100, px = (i) => W - ((L.length - 1 - i) / 60) * W, py = (v) => H - Math.min(1, v / m) * (H - 2 * K) - K;
        x.beginPath(); x.moveTo(px(0), H); L.forEach((v, i) => x.lineTo(px(i), py(v))); x.lineTo(W, H); x.closePath(); const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, color + "66"); g.addColorStop(1, color + "14"); x.fillStyle = g; x.fill();
        x.beginPath(); L.forEach((v, i) => (i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v)))); x.strokeStyle = color; x.lineWidth = (small ? 1.2 : 1.6) * K; x.lineJoin = "round"; x.stroke();
      }
      // a second, dashed line on the same graph (sent, written)
      function over(c, key, color, top) { const L = hist[key] || []; if (!c || !c.width || !L.length) return; const x = c.getContext("2d"), W = c.width, H = c.height; x.save(); x.setLineDash([4 * K, 3 * K]); x.strokeStyle = color; x.lineWidth = 1.4 * K; x.beginPath(); L.forEach((v, i) => { const a = W - ((L.length - 1 - i) / 60) * W, b = H - Math.min(1, v / top) * (H - 2 * K) - K; i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); x.restore(); }
      const peak = (...k) => { const m = Math.max(...k.flatMap((x) => hist[x] || [0]), 1); for (const s of [12500, 62500, 125000, 625000, 1.25e6, 2.5e6, 6.25e6, 1.25e7, 2.5e7, 6.25e7, 1.25e8, 5e8, 2e9]) if (m <= s) return s; return m; };
      function parts() {
        const p = perf; if (!p) return []; const L = [], c = avg(p);
        L.push({ k: "cpu", t: "CPU", col: COL.cpu, s: c == null ? (NX.native ? "Measuring..." : "On the real Nebulux OS") : c + "%" + (p.ghz ? "  " + p.ghz.toFixed(2) + " GHz" : "") });
        if (p.mem) L.push({ k: "mem", t: "Memory", col: COL.mem, s: (p.mem.used / 1073741824).toFixed(1) + "/" + (p.mem.total / 1073741824).toFixed(1) + " GB (" + Math.round((p.mem.used / p.mem.total) * 100) + "%)" });
        for (const d of p.disks || []) L.push({ k: "d:" + d.id, t: d.kind === "USB" ? "USB drive" : "Disk", col: COL.disk, s: (d.kind && d.kind !== "USB" ? d.kind + "  " : "") + Math.round((rates["d:" + d.id] || {}).busy || 0) + "%", o: d });
        for (const n of (p.nets || []).filter((x, i, A) => x.up || A.length === 1)) { const r = rates["n:" + n.id] || {}; L.push({ k: "n:" + n.id, t: n.wifi ? "Wi-Fi" : "Ethernet", col: COL.net, top: () => peak("n:" + n.id, "t:" + n.id), s: "S: " + bits(r.tx || 0) + "  R: " + bits(r.rx || 0), o: n }); }
        if (p.gpu) L.push({ k: "gpu", t: "GPU", col: COL.gpu, s: p.gpu.busy != null ? Math.round(p.gpu.busy) + "%" : Math.round(p.gpu.mhz) + " MHz", o: p.gpu });
        if (bat && bat.present) L.push({ k: "bat", t: "Battery", col: COL.bat, s: bat.percent + "%" + (bat.charging ? ", charging" : "") });
        return L;
      }
      const facts = (L) => L.filter((x) => x && x[1] != null && x[1] !== "" && x[1] !== false).map(([t, v, c]) => `<div${c ? ` class="k${c}"` : ""}><span>${t}</span><b>${v}</b></div>`).join("");
      function drawPerf() {
        cnt.textContent = ""; endB.disabled = true; const L = parts(); if (!L.length) return only("Measuring...");
        const on = L.find((x) => x.k === look) || L[0], key = L.map((x) => x.k).join() + "|" + on.k + "|" + each, p = perf, o = on.o;
        if (box.dataset.v !== "perf" || box.dataset.p !== key) {
          const T = $(".tm-tiles"), keep = T ? [T.scrollTop, T.scrollLeft] : [0, 0]; box.dataset.v = "perf"; box.dataset.p = key; box.className = "tm-body perf";
          box.innerHTML = `<div class="tm-tiles" role="listbox" aria-label="Parts of the computer">${L.map((x) => `<button data-look="${esc(x.k)}" class="${x.k === on.k ? "on" : ""}" style="--tc:${x.col}" role="option" aria-selected="${x.k === on.k}"><canvas></canvas><span><b>${x.t}</b><small></small></span></button>`).join("")}</div><div class="tm-big" style="--tc:${on.col}"><header><h3>${on.t}</h3><span class="tm-sub"></span></header><div class="tm-cap"><span class="tm-c1"></span><span class="tm-c2"></span></div><div class="tm-gr"></div><div class="tm-cap"><span>${every ? every + (every === 1 ? " minute" : " minutes") : "Paused"}</span><span>0</span></div><div class="tm-extra"></div><div class="tm-facts2"></div></div>`;
          $(".tm-gr").innerHTML = on.k === "cpu" && each && p.threads.length > 1 ? `<div class="tm-th" style="--n:${Math.ceil(Math.sqrt(p.threads.length * 1.6))}">${p.threads.map((x, i) => `<canvas data-th="${i}"></canvas>`).join("")}</div>` : `<canvas class="tm-graph"></canvas>`; $(".tm-tiles").scrollTop = keep[0]; $(".tm-tiles").scrollLeft = keep[1];
        }
        const B = box.querySelectorAll(".tm-tiles button"); L.forEach((x, i) => { B[i].querySelector("small").textContent = x.s; line(B[i].querySelector("canvas"), x.k, x.col, x.top && x.top()); });
        const set = (s, t) => { const e = $(s); if (e && e._h !== t) { e._h = t; e.innerHTML = t; } }, cap = (a, b) => { set(".tm-c1", a); set(".tm-c2", b); }; let F = "", X = "", sub = "", top = 100;
        if (on.k === "cpu") {
          sub = esc(p.model || ""); cap(each ? "How busy each thread is" : "How busy it is", "100%"); const c = avg(p);
          F = facts([["Busy", c == null ? "-" : c + "%"], ["Speed", p.ghz && p.ghz.toFixed(2) + " GHz"], ["Temperature", p.temp && p.temp + " °C"], ["Processes", p.tasks || total], ["Threads", p.run], ["Up time", p.uptime && upTime(p.uptime)], ["Fastest speed", p.maxGhz && p.maxGhz.toFixed(2) + " GHz"], ["Cores", p.cores], ["Logical processors", NX.native && p.threads && p.threads.length]]);
          X = !NX.native ? `<p class="tm-note">The processor is measured on the real Nebulux OS.</p>` : p.threads && p.threads.length > 1 ? `<button class="btn sm" data-a="each">${each ? "Show one graph" : "Show every thread"}</button>` : "";
        } else if (on.k === "mem") {
          const m = p.mem, w = (b) => Math.max(0, Math.min(100, (b / m.total) * 100)); sub = size(m.total); cap("Memory in use", size(m.total));
          X = m.cached ? `<div class="tm-comp" role="img" aria-label="In use ${size(m.used)}, kept ready ${size(m.cached)}, free ${size(m.free)}"><i style="width:${w(m.used)}%"></i><i class="c" style="width:${Math.max(0, 100 - w(m.used) - w(m.free))}%"></i></div><div class="tm-cap"><span>In use, then kept ready for apps, then free</span></div>` : "";
          F = facts([["In use", size(m.used)], ["Available", size(m.total - m.used)], ["Kept ready", m.cached && size(m.cached)], ["Free", m.free && size(m.free)], ["Extra memory used", m.swapTotal && size(m.swapUsed) + " of " + size(m.swapTotal)]]);
        } else if (on.k[0] === "d") {
          const r = rates[on.k] || {}; sub = esc(o.name || ""); cap("How much of the time it's busy", "100%");
          F = facts([["Busy", Math.round(r.busy || 0) + "%"], ["Read", speed(r.read || 0), 1], ["Write", speed(r.write || 0), 2], ["Size", o.size && drive(o.size)], ["Kind", o.kind], ["Free for your files", space && drive(space.free) + " of " + drive(space.total)]]);
          if (!$(".tm-g2")) $(".tm-extra").innerHTML = `<div class="tm-cap"><span>Reading and writing</span><span class="tm-c3"></span></div><canvas class="tm-g2"></canvas>`;
          const t2 = peak("r:" + o.id, "w:" + o.id); $(".tm-c3").textContent = speed(t2); line($(".tm-g2"), "r:" + o.id, on.col, t2); over($(".tm-g2"), "w:" + o.id, on.col, t2);
        } else if (on.k[0] === "n") {
          const r = rates[on.k] || {}; top = on.top(); sub = esc(o.id); cap("Sent and received", bits(top));
          F = facts([["Receive", bits(r.rx || 0), 1], ["Send", bits(r.tx || 0), 2], ["Received so far", size(o.rx)], ["Sent so far", size(o.tx)], ["Link speed", o.mbps && o.mbps + " Mbps"]]);
        } else if (on.k === "gpu") {
          sub = esc(o.name || ""); cap(o.busy != null ? "How busy it is" : "How fast it's running", o.busy != null ? "100%" : Math.round(o.maxMhz || 0) + " MHz");
          F = facts([["Busy", o.busy != null && Math.round(o.busy) + "%"], ["Speed", o.mhz && Math.round(o.mhz) + " MHz"], ["Fastest speed", o.maxMhz && Math.round(o.maxMhz) + " MHz"], ["Graphics memory", o.total && size(o.used || 0) + " of " + size(o.total)]]);
        } else if (on.k === "bat") {
          const h = bat.minutes ? (bat.minutes >= 60 ? Math.floor(bat.minutes / 60) + " h " : "") + (bat.minutes % 60) + " min" : ""; cap("Charge", "100%");
          F = facts([["Charge", bat.percent + "%"], [bat.charging ? "Full in about" : "Time left", h], ["Power", bat.charging ? "Plugged in" : "On battery"], ["Health", bat.health && bat.health + "%"]]);
        }
        set(".tm-sub", sub); if (on.k[0] !== "d") set(".tm-extra", X); set(".tm-facts2", F);
        if ($(".tm-th")) box.querySelectorAll("[data-th]").forEach((c) => line(c, "c" + c.dataset.th, COL.cpu)); else { line($(".tm-graph"), on.k, on.col, top); if (on.k[0] === "n") over($(".tm-graph"), "t:" + o.id, on.col, top); }
      }

      // ---------- measuring ----------
      const old = (s) => ({ at: Date.now(), threads: [s.cpu], model: s.model, uptime: s.uptime, cores: s.cores, mem: { total: s.memTotal, used: s.memUsed, cached: 0, free: 0, swapTotal: 0 }, disks: [], nets: [{ id: "net", up: true, wifi: true, rx: s.rx, tx: s.tx, mbps: 0 }] });
      async function tick() {
        if (busy || document.hidden || win.min) return; busy = true;
        try {
          if (NX.native) {
            try { perf = await NX.api("GET", "/perf"); } catch (e) { perf = old(await NX.api("GET", "/stats")); }
            if (tab === "procs" || tab === "details" || !total) { try { const r = await NX.api("GET", "/processes"); procs = r.processes || []; total = r.total || procs.length; err = ""; } catch (e) { err = e.message; } }
            if (Date.now() - batAt > 10000) { batAt = Date.now(); try { bat = await NX.api("GET", "/battery"); } catch (e) { /* no battery */ } }
            if (tab === "perf" && Date.now() - spaceAt > 20000) { spaceAt = Date.now(); try { space = (await NX.api("GET", "/stats")).disk; } catch (e) { /* not known */ } }
          } else { const m = performance.memory; perf = { at: Date.now(), threads: [null], cores: navigator.hardwareConcurrency, uptime: Math.round(performance.now() / 1000), mem: m ? { total: m.jsHeapSizeLimit, used: m.usedJSHeapSize, cached: 0, free: 0, swapTotal: 0 } : null }; }
          const p = perf; if (avg(p) != null) { push("cpu", avg(p)); p.threads.forEach((v, i) => push("c" + i, v)); } if (p.mem) push("mem", (p.mem.used / p.mem.total) * 100); if (p.gpu) push("gpu", p.gpu.busy != null ? p.gpu.busy : p.gpu.maxMhz ? (p.gpu.mhz / p.gpu.maxMhz) * 100 : 0); if (bat && bat.present) push("bat", bat.percent);
          if (before) {
            const sec = Math.max(0.2, (p.at - before.at) / 1000), was = (L, id) => (L || []).find((x) => x.id === id), d = (a, b) => Math.max(0, (a - b) / sec);
            for (const x of p.disks || []) { const o = was(before.disks, x.id); if (!o) continue; const r = { read: d(x.read, o.read), write: d(x.write, o.write), busy: Math.min(100, d(x.busy, o.busy) / 10) }; rates["d:" + x.id] = r; push("d:" + x.id, r.busy); push("r:" + x.id, r.read); push("w:" + x.id, r.write); }
            for (const x of p.nets || []) { const o = was(before.nets, x.id); if (!o) continue; const r = { rx: d(x.rx, o.rx), tx: d(x.tx, o.tx) }; rates["n:" + x.id] = r; push("n:" + x.id, r.rx); push("t:" + x.id, r.tx); }
          }
          before = p;
        } catch (e) { /* try again next time */ } finally { busy = false; }
        if (NX.wins.get("taskmgr") === win && tab !== "startup" && tab !== "services") draw();
      }
      const draw = () => ({ procs: drawProcs, perf: drawPerf, hist: drawHist, startup: drawStartup, details: drawDetails, services: drawServices })[tab]();
      function setTab(t) {
        if (!TABS.some((x) => x[0] === t)) t = "procs"; if (t !== tab) { q = ""; qi.value = ""; sel = null; services = null; } tab = t; body.dataset.at = t; if ((sort === "pid" && t === "procs") || (sort === "io" && t === "details") || (sort === "bat" && t !== "hist") || (t === "hist" && !["name", "cpu", "bat"].includes(sort))) sort = "cpu";
        body.querySelectorAll("[data-tab]").forEach((b) => { const on = b.dataset.tab === t; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
        $(".tm-top h2").textContent = TABS.find((x) => x[0] === t)[1]; cnt.textContent = ""; draw(); if ((t === "details" || t === "procs") && NX.native) tick();
      }
      const clock = () => { clearInterval(timer); if (every) timer = setInterval(tick, every * 1000); };
      const pick = (k) => { sel = k; for (const [x, e] of have) e.classList.toggle("on", x === k); ends(); };
      function rowMenu(e, k) {
        pick(k); const d = tab === "details", g = picked(); if (!g) return; const M = [];
        if (!d && (g.win || g.app)) M.push(["Switch to", () => goTo(g), "apps"]); if (mayEnd(g)) M.push(["End task", () => end(k), "close"]);
        // 5.0.6: Efficiency mode, for your own programs (never Nebulux OS's parts)
        { const ps = (procs || []).filter((p) => (d ? p.pid === g.pid : (g.pids || []).includes(p.pid)) && p.mine && !p.core); if (NX.native && ps.length && mayEnd(g)) { const on = ps.every((p) => p.eff); M.push([(on ? "\u2713 " : "") + "Efficiency mode", () => eff(ps, !on, g.name), "leaf"]); } }
        if (!d && g.pids.length) M.push(["Go to details", () => { const id = "p" + g.pids[0]; setTab("details"); pick(id); const r = have.get(id); if (r) r.scrollIntoView({ block: "center" }); }, "list"]);
        M.push(["Copy name", () => { navigator.clipboard.writeText(g.name).catch(() => {}); NX.toast("Copied."); }, "copy"]); if (NX.searchWeb && !g.win) M.push(["Search Google", () => NX.searchWeb(g.name + " process"), "search"]); NX.menu(e.clientX, e.clientY, M);
      }
      function settings(b) { const r = b.getBoundingClientRect(), sp = (v, n) => [(every === v ? "✓ " : "") + n, () => { every = v; NX.setData("tm-speed", v); clock(); box.dataset.p = ""; if (v) tick(); else draw(); }]; NX.menu(r.right + 4, r.bottom - 8, [["Update speed", [sp(1, "Fast"), sp(2, "Normal"), sp(5, "Slow"), sp(0, "Paused")]], [(win.onTop ? "✓ " : "") + "Always on top", () => { win.onTop = !win.onTop; win.el.classList.toggle("ontop", win.onTop); NX.focus("taskmgr"); }, "up"], ["Startup settings", () => NX.open("settings", { page: "apps" }), "settings"]]); }
      body.addEventListener("click", (e) => {
        const t = e.target.closest("[data-tab]"); if (t) return setTab(t.dataset.tab);
        const s = e.target.closest("[data-sort]"); if (s) { if (sort === s.dataset.sort) desc = !desc; else { sort = s.dataset.sort; desc = true; } NX.setData("tm-sort", sort === "pid" ? "cpu" : sort); return draw(); }
        const g = e.target.closest("[data-part]"); if (g) { const k = g.dataset.part; if (shut.has(k)) shut.delete(k); else shut.add(k); NX.setData("tm-shut", [...shut]); return draw(); }
        const l = e.target.closest("[data-look]"); if (l) { look = l.dataset.look; return drawPerf(); }
        const a = e.target.closest("[data-a]"), k = a && a.dataset.a; if (k === "run") return NX.runBox && NX.runBox(); if (k === "end") return end(sel); if (k === "each") { each = !each; NX.setData("tm-each", each); return drawPerf(); } if (k === "more") return settings(a); if (k === "clearhist") return clearHist();
        const r = e.target.closest(".tm-pr"); if (r) { pick(r.dataset.k); box.focus({ preventScroll: true }); }
      });
      box.addEventListener("dblclick", (e) => { const r = e.target.closest(".tm-pr"); if (r && tab === "procs") goTo(items.get(r.dataset.k)); });
      box.addEventListener("contextmenu", (e) => { const r = e.target.closest(".tm-pr"); if (!r) return; e.preventDefault(); e.stopPropagation(); rowMenu(e, r.dataset.k); });
      box.addEventListener("keydown", (e) => {
        if (tab !== "procs" && tab !== "details") return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { const R = [...box.querySelectorAll(".tm-pr")], i = R.findIndex((x) => x.dataset.k === sel), n = R[Math.max(0, Math.min(R.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]; if (n) { e.preventDefault(); pick(n.dataset.k); n.scrollIntoView({ block: "nearest" }); } }
        else if (e.key === "Delete" && sel && !endB.disabled) { e.preventDefault(); end(sel); } else if (e.key === "Enter" && sel && tab === "procs" && e.target === box) { e.preventDefault(); goTo(items.get(sel)); }
      });
      body.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); e.stopPropagation(); qi.focus(); } });
      qi.oninput = () => { const v = qi.value; if (tab === "perf") { setTab("procs"); qi.value = v; qi.focus(); } q = v.trim().toLowerCase(); draw(); };
      // the arrow keys move between the pages, like other tab lists
      $(".tm-nav").addEventListener("keydown", (e) => { const f = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!f) return; const i = TABS.findIndex((x) => x[0] === tab), n = TABS[(i + f + TABS.length) % TABS.length][0]; e.preventDefault(); e.stopPropagation(); setTab(n); $(`[data-tab="${n}"]`).focus(); });
      const ro = new ResizeObserver(() => { const w = body.clientWidth; body.classList.toggle("slim", w < 760); body.classList.toggle("tiny", w < 540); if (tab === "perf") drawPerf(); }); ro.observe(body);
      const redraw = () => { if (tab === "procs") drawProcs(); }; document.addEventListener("nx:winopen", redraw);
      win.onopts = (o) => { if (o && o.tab) setTab(o.tab); };
      win.onclose = () => { clearInterval(timer); ro.disconnect(); document.removeEventListener("nx:winopen", redraw); };
      setTab((opts && opts.tab) || "procs"); clock(); tick(); if (NX.native) setTimeout(() => { if (NX.wins.get("taskmgr") === win) tick(); }, 700);
    } };
})();
