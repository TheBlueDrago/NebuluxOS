// Task Manager (Ctrl + Shift + Esc): the open apps with End task, what's running, how busy the computer is, and the
// apps that open when you sign in. On the real Nebulux OS it shows the processor, memory, network and USB storage of
// the computer itself.
"use strict";
(function () {
  const gb = (b) => (b / 1073741824).toFixed(1) + " GB";
  NX.apps.taskmgr = { name: "Task Manager", icon: "taskmgr", builtIn: true, w: 760, h: 540, minW: 360, minH: 360, desc: "See open apps and how busy the computer is.",
    open(body, win, opts) {
      body.classList.add("tm");
      let tab = "apps", cpuHist = [], memHist = [], netHist = [], last = null, prev = null, rate = null, timer = 0, procs = null, procTotal = 0, procErr = "", sort = "cpu", shutP = new Set(["s"]), q = "", bat = null, batAt = 0;
      const mb = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(1) + " GB" : Math.max(0.1, b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB");
      const speed = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB/s" : b >= 1024 ? Math.round(b / 1024) + " KB/s" : Math.round(b) + " B/s");
      body.innerHTML = `<div class="tm-tabs" role="tablist"><button data-tab="apps" class="on" role="tab">Apps</button><button data-tab="procs" role="tab">Processes</button><button data-tab="perf" role="tab">Performance</button><button data-tab="startup" role="tab">Startup</button></div><div class="tm-body"><div class="tm-tools"></div><div class="tm-list"></div></div>`;
      const tools = body.querySelector(".tm-tools"), box = body.querySelector(".tm-list");
      // a graph with faint grid lines, a fill that fades to the bottom, and a soft glow on the line
      const graph = (hist, color) => { const id = "tg" + color.slice(1), pts = hist.map((v, i) => `${(i / 59) * 300},${100 - Math.max(0, Math.min(100, v))}`).join(" "), grid = [20, 40, 60, 80].map((y) => `<line x1="0" x2="300" y1="${y}" y2="${y}" class="tm-gl"/>`).join("") + [50, 100, 150, 200, 250].map((x) => `<line y1="0" y2="100" x1="${x}" x2="${x}" class="tm-gl"/>`).join(""); return `<svg viewBox="0 0 300 100" preserveAspectRatio="none" class="tm-graph"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${grid}${hist.length ? `<polyline points="0,100 ${pts} ${((hist.length - 1) / 59) * 300},100" fill="url(#${id})" stroke="none"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" style="filter:drop-shadow(0 0 4px ${color})"/>` : ""}</svg>`; };
      // the parts above the list (search, sort) are only made when the tab changes, so typing in them isn't interrupted
      function setTab(t) {
        tab = t; body.querySelectorAll("[data-tab]").forEach((b) => { b.classList.toggle("on", b.dataset.tab === tab); b.setAttribute("aria-selected", b.dataset.tab === tab); });
        tools.innerHTML = tab === "procs" && NX.native ? `<input class="tm-q" type="search" placeholder="Search processes" aria-label="Search processes" value="${NX.esc(q)}"><span class="tm-cnt"></span>` : tab === "startup" ? `<p class="tm-note">These apps open by themselves when you sign in.</p><span class="tm-cnt tm-sucnt"></span>` : "";
        tools.hidden = !tools.innerHTML;
        const qi = tools.querySelector(".tm-q"); if (qi) qi.oninput = () => { q = qi.value.trim().toLowerCase(); draw(); };
        if (tab === "procs" && NX.native && !procs) tick(); else draw();
      }
      function draw() {
        if (tab === "apps") {
          const list = [...NX.wins.values()].map((w) => ({ id: w.id, name: w.app.name, icon: w.app.icon || w.id, st: w.min ? "Minimized" : "Running", end: () => NX.close(w.id), go: () => NX.focus(w.id) }));
          // apps that run in their own window on the real Nebulux OS (web apps, Flatpak apps)
          for (const id of NX.nativeRunning || []) if (NX.apps[id] && !NX.wins.has(id) && NX.nativeClose) list.push({ id, name: NX.apps[id].name, icon: NX.apps[id].icon || id, st: "Running", end: () => NX.nativeClose(id), go: () => NX.open(id) });
          box.innerHTML = `<div class="tm-head"><span>Name</span><span>Status</span><span></span></div>` + list.map((a) => `<div class="tm-row">${a.id === "taskmgr" ? `<span class="tm-app">` : `<button class="tm-app tm-go" data-go="${a.id}" title="Switch to ${NX.esc(a.name)}">`}${NX.icon(a.icon, 22)}<b>${NX.esc(a.name)}</b>${a.id === "taskmgr" ? "</span>" : "</button>"}<span class="tm-st">${a.st}</span><span><button class="btn sm" data-end="${a.id}" ${a.id === "taskmgr" ? "disabled" : ""}>End task</button></span></div>`).join("");
          // clicking an app brings its window to the front
          box.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => { const a = list.find((x) => x.id === b.dataset.go); if (a) a.go(); }));
          box.querySelectorAll("[data-end]").forEach((b) => (b.onclick = () => { const a = list.find((x) => x.id === b.dataset.end); if (a) a.end(); setTimeout(draw, 300); }));
          return;
        }
        // Processes: every program on the computer, busiest first (on the USB); click a heading to sort by it
        if (tab === "procs") {
          if (!NX.native) { box.innerHTML = `<p class="tm-none">Processes show on the real Nebulux OS, from the USB.</p>`; return; }
          if (!procs) { box.innerHTML = `<p class="tm-none">${procErr || "Looking at what's running..."}</p>`; return; }
          const by = { cpu: (a, b) => b.cpu - a.cpu, mem: (a, b) => b.mem - a.mem, name: (a, b) => a.name.localeCompare(b.name) }[sort];
          // the same program counts once (with how many of it run); apps first, then Nebulux OS, then the quiet system parts, closed
          const G = new Map(); for (const p of procs) { if (q && !(p.name.toLowerCase().includes(q) || String(p.pid).includes(q) || (p.cmd || "").toLowerCase().includes(q))) continue; const part = p.mine && !p.core ? "a" : p.core ? "n" : "s", k = part + (/^\[?kworker|^\[/.test(p.cmd || p.name) && !q ? "Kernel" : p.name), g = G.get(k) || { part, name: k.slice(1) === "Kernel" ? "Linux kernel" : p.name, cmd: p.cmd, cpu: 0, mem: 0, pids: [] }; g.cpu += p.cpu; g.mem += p.mem; g.pids.push(p.pid); G.set(k, g); }
          const all = [...G.values()].sort(by), cnt = tools.querySelector(".tm-cnt"); if (cnt) cnt.textContent = q ? `${all.length} found` : `${procTotal || procs.length} running`;
          const hd = (k, t) => `<button class="tm-sort ${sort === k ? "on" : ""}" data-sort="${k}" aria-pressed="${sort === k}">${t}${sort === k ? (k === "name" ? " ↑" : " ↓") : ""}</button>`, icon = (g) => { const n = g.name.toLowerCase(), hit = Object.entries(NX.apps).find(([id, x]) => !x.transient && (x.name.toLowerCase() === n || id === n)); return hit ? NX.icon(hit[1].icon || hit[0], 22) : `<i class="tm-g">${NX.icon(g.part === "a" ? "apps" : g.part === "n" ? "logo" : "settings", 14)}</i>`; };
          const heat = (v, top) => `style="--h:${Math.round(Math.min(1, Math.sqrt(Math.max(0, v) / top)) * 62)}%"`, row = (g) => `<div class="tm-row tm-pr" title="${NX.esc(g.cmd)}"><span class="tm-app">${icon(g)}<span><b>${NX.esc(g.name)}</b><small>${g.pids.length > 1 ? g.pids.length + " parts" : "ID " + g.pids[0]}</small></span></span><span class="tm-st tm-h" ${heat(g.cpu, 100)}>${g.cpu.toFixed(1)}%</span><span class="tm-st tm-h" ${heat(g.mem, 2.5e9)}>${mb(g.mem)}</span><span>${g.part === "a" ? `<button class="btn sm" data-pend="${g.pids.join()}">End task</button>` : `<small class="tm-why" title="${g.part === "n" ? "Nebulux OS needs this to run, so it can't be ended here" : "This belongs to the system, so it keeps running"}">${g.part === "n" ? "Nebulux OS" : "System"}</small>`}</span></div>`;
          const part = (k, t) => { const P = all.filter((g) => g.part === k); if (!P.length) return ""; const shut = !q && shutP.has(k), sum = P.reduce((n, g) => [n[0] + g.cpu, n[1] + g.mem], [0, 0]); return `<button class="tm-part${shut ? " shut" : ""}" data-part="${k}" aria-expanded="${!shut}">${NX.icon("chevron", 12)}<b>${t}</b><span>${P.length}</span><em>${sum[0].toFixed(1)}%</em><em>${mb(sum[1])}</em></button>${shut ? "" : P.map(row).join("")}`; };
          box.innerHTML = `<div class="tm-head tm-ph">${hd("name", "Name")}${hd("cpu", "CPU")}${hd("mem", "Memory")}<span></span></div>` + (all.length ? part("a", "Apps") + part("n", "Nebulux OS") + part("s", "System") : `<p class="tm-none">Nothing running matches "${NX.esc(q)}".</p>`);
          box.querySelectorAll("[data-sort]").forEach((b) => (b.onclick = () => { sort = b.dataset.sort; draw(); })); box.querySelectorAll("[data-part]").forEach((b) => (b.onclick = () => { const k = b.dataset.part; shutP.has(k) ? shutP.delete(k) : shutP.add(k); draw(); }));
          box.querySelectorAll("[data-pend]").forEach((b) => (b.onclick = async () => { b.disabled = true; let n = 0, why = ""; const ids = b.dataset.pend.split(",").map(Number); for (const pid of ids) try { await NX.api("POST", "/processes/end", { pid }); n++; } catch (e) { why = e.message; } if (n) { NX.toast("Ended."); procs = procs.filter((x) => !ids.includes(x.pid)); draw(); } else { NX.toast(why); b.disabled = false; } }));
          return;
        }
        // Startup: the same list as Settings > Apps > Startup apps
        if (tab === "startup") {
          const p = NX.prefs(), su = p.startup || [];
          const L = Object.entries(NX.apps).filter(([id, a]) => (a.builtIn || p.installed.includes(id)) && !a.url && !a.browser && !a.webapp && id !== "settings" && id !== "taskmgr").sort((a, b) => (su.includes(b[0]) - su.includes(a[0])) || a[1].name.localeCompare(b[1].name));
          suCount();
          box.innerHTML = `<div class="tm-head tm-sh"><span>Name</span><span>When you sign in</span></div>` + L.map(([id, a]) => `<div class="tm-row tm-sr"><span class="tm-app">${NX.icon(a.icon || id, 22)}<b>${NX.esc(a.name)}</b></span><label class="tg"><input type="checkbox" data-su="${id}" ${su.includes(id) ? "checked" : ""} aria-label="Open ${NX.esc(a.name)} when you sign in"><i></i><span>${su.includes(id) ? "Opens" : "Off"}</span></label></div>`).join("");
          box.querySelectorAll("[data-su]").forEach((c) => (c.onchange = () => { const S = (NX.prefs().startup || []).filter((x) => x !== c.dataset.su); if (c.checked) S.push(c.dataset.su); NX.setPref("startup", S); suCount(); c.parentElement.querySelector("span").textContent = c.checked ? "Opens" : "Off"; NX.toast(NX.apps[c.dataset.su].name + (c.checked ? " opens when you sign in." : " doesn't open by itself any more.")); }));
          return;
        }
        const s = last, d = s && s.disk;
        const netMax = Math.max(1, ...netHist);
        box.innerHTML = `<div class="tm-perf"><div class="tm-card"><div class="tm-ch"><b>Processor</b><span>${s && s.cpu != null ? s.cpu + "%" : NX.native ? "Measuring..." : "Only on the real Nebulux OS"}</span></div>${graph(cpuHist, "#22d3ee")}<small>${s ? NX.esc([s.model, s.cores ? s.cores + " threads" : ""].filter(Boolean).join(" · ")) : ""}</small></div>
          <div class="tm-card"><div class="tm-ch"><b>Memory</b><span>${s && s.memTotal ? gb(s.memUsed) + " of " + gb(s.memTotal) : "Unknown"}</span></div>${graph(memHist, "#a78bfa")}<small>${s && s.memTotal ? Math.round((s.memUsed / s.memTotal) * 100) + "% in use" : ""}</small></div>
          ${NX.native ? `<div class="tm-card tm-net"><div class="tm-ch"><b>Network</b><span>${rate ? "Down " + speed(rate.rx) + " · Up " + speed(rate.tx) : "Measuring..."}</span></div>${graph(netHist.map((v) => (v / netMax) * 90), "#34d399")}<small>${s && s.rx != null ? mb(s.rx) + " received, " + mb(s.tx) + " sent since it started" : ""}</small></div>
          <div class="tm-card tm-disk"><div class="tm-ch"><b>Storage</b><span>${d ? (d.free / 1e9).toFixed(1) + " GB free of " + (d.total / 1e9).toFixed(1) + " GB" : "Measuring..."}</span></div><div class="tm-bar" role="meter" aria-label="Storage used" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${d ? Math.round((1 - d.free / d.total) * 100) : 0}"><i style="width:${d ? Math.round((1 - d.free / d.total) * 100) : 0}%"></i></div><small>${d ? Math.round((1 - d.free / d.total) * 100) + "% used, where your files and apps are kept" : ""}</small></div>` : ""}
          ${bat && bat.present ? `<div class="tm-card tm-bat"><div class="tm-ch"><b>Battery</b><span>${bat.percent}%${bat.charging ? ", charging" : ""}</span></div><div class="tm-bar tm-batbar ${bat.percent <= 20 && !bat.charging ? "low" : ""}" role="meter" aria-label="Battery" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${bat.percent}"><i style="width:${bat.percent}%"></i></div><small>${bat.minutes ? (bat.charging ? "Full in about " : "About ") + (bat.minutes >= 60 ? Math.floor(bat.minutes / 60) + " h " : "") + (bat.minutes % 60) + " min" + (bat.charging ? "" : " left") : bat.charging ? "Plugged in" : "On battery"}</small></div>` : ""}
          <div class="tm-card tm-facts"><div><span>Open apps</span><b>${NX.wins.size + [...(NX.nativeRunning || [])].filter((id) => !NX.wins.has(id)).length}</b></div><div><span>Up time</span><b>${s && s.uptime ? upTime(s.uptime) : "-"}</b></div>${procTotal ? `<div><span>Processes</span><b>${procTotal}</b></div>` : ""}</div></div>`;
      }
      // how many apps open at sign-in
      const suCount = () => { const e = tools.querySelector(".tm-sucnt"), n = (NX.prefs().startup || []).filter((id) => NX.apps[id]).length; if (e) e.textContent = n ? n + (n === 1 ? " app is on" : " apps are on") : "None are on"; };
      // up time past a day reads "2 d 03:04:05" (it used to start over at 24 hours)
      const upTime = (sec) => (sec >= 86400 ? Math.floor(sec / 86400) + " d " : "") + new Date((sec % 86400) * 1000).toISOString().slice(11, 19);
      async function tick() {
        try {
          if (NX.native) last = await NX.api("GET", "/stats");
          else { const m = performance.memory; last = { cpu: null, cores: navigator.hardwareConcurrency, model: "", memTotal: m ? m.jsHeapSizeLimit : 0, memUsed: m ? m.usedJSHeapSize : 0, uptime: Math.round(performance.now() / 1000) }; }
          if (NX.native && (tab === "procs" || !procTotal)) { try { const r = await NX.api("GET", "/processes"); procs = r.processes || []; procTotal = r.total || procs.length; procErr = ""; } catch (e) { procErr = e.message; } }
          if (last.cpu != null) cpuHist.push(last.cpu); if (last.memTotal) memHist.push((last.memUsed / last.memTotal) * 100);
          if (last.rx != null) { const now = performance.now(); if (prev) { const sec = Math.max(0.2, (now - prev.t) / 1000); rate = { rx: Math.max(0, (last.rx - prev.rx) / sec), tx: Math.max(0, (last.tx - prev.tx) / sec) }; netHist.push(rate.rx + rate.tx); } prev = { t: now, rx: last.rx, tx: last.tx }; }
          // the battery, every 10 seconds (laptops only)
          if (NX.native && Date.now() - batAt > 10000) { batAt = Date.now(); try { bat = await NX.api("GET", "/battery"); } catch (e) { /* no battery info */ } }
          cpuHist = cpuHist.slice(-60); memHist = memHist.slice(-60); netHist = netHist.slice(-60);
        } catch (e) { /* try again next second */ }
        // the Startup list and a search being typed don't need redrawing every second
        if (NX.wins.get("taskmgr") === win && tab !== "startup") draw();
      }
      body.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
      // Left and Right move between the tabs, like other tab lists
      body.querySelector(".tm-tabs").addEventListener("keydown", (e) => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; const T = [...body.querySelectorAll("[data-tab]")], i = T.findIndex((b) => b.dataset.tab === tab), n = T[(i + (e.key === "ArrowRight" ? 1 : T.length - 1)) % T.length]; e.preventDefault(); e.stopPropagation(); setTab(n.dataset.tab); n.focus(); });
      timer = setInterval(tick, 1000); setTab(["apps", "procs", "perf", "startup"].includes(opts && opts.tab) ? opts.tab : "apps"); tick();
      win.onopts = (o) => { if (o && ["apps", "procs", "perf", "startup"].includes(o.tab)) setTab(o.tab); };
      win.onclose = () => clearInterval(timer);
    } };
})();
