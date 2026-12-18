// Event Viewer (4.10.0): what the computer wrote down about itself. Pick a log on the left, see errors and warnings
// first if you like, search, open one to read all of it, look at an earlier start-up, and save a log as a text file
// for someone who helps you.
"use strict";
(function () {
  const esc = (s) => NX.esc(s == null ? "" : String(s));
  const LOGS = [["system", "System", "Everything the computer did"], ["apps", "Apps", "Programs you ran"], ["security", "Security", "Sign-ins and permission"], ["hardware", "Hardware", "Drivers, USB, Wi-Fi chips"]];
  const LV = { critical: ["Critical", "#dc2626"], error: ["Error", "#ef4444"], warning: ["Warning", "#f59e0b"], info: ["Information", "#3b82f6"], verbose: ["Verbose", "#94a3b8"] };
  const ic = (lv) => lv === "info" || lv === "verbose" ? `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="${LV[lv][1]}"/><path d="M8 7v4.2M8 4.6v.1" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>`
    : lv === "warning" ? `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 1.5l7 12.5H1z" fill="${LV[lv][1]}" stroke="${LV[lv][1]}" stroke-linejoin="round"/><path d="M8 6v3.6M8 11.6v.1" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>`
    : `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="${LV[lv][1]}"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/></svg>`;
  const when = (t) => { const d = new Date(t); return d.toLocaleDateString([], { month: "short", day: "numeric" }) + " " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }); };
  NX.apps.eventvwr = { name: "Event Viewer", icon: "eventvwr", builtIn: true, category: "Utilities & tools", rating: "4.3", size: "1 MB", w: 980, h: 640, minW: 380, minH: 360,
    desc: "See what the computer wrote down about itself: errors, warnings, sign-ins and drivers. Save a log to send to someone who helps you.",
    open(body, win) {
      let log = "system", level = "all", q = "", boot = 0, list = [], sel = null, busy = false, gen = 0;
      body.innerHTML = `<div class="ev"><nav class="ev-nav" aria-label="Logs">${LOGS.map(([k, n, d]) => `<button data-log="${k}"${k === log ? ' class="on" aria-current="true"' : ""}><b>${n}</b><small>${d}</small></button>`).join("")}
          <label class="ev-boot"><span>Start-up</span><select aria-label="Which start-up"><option value="0">This start-up</option></select></label></nav>
        <section class="ev-main"><div class="ev-sum" aria-live="polite"></div>
          <div class="ev-bar"><div class="seg ev-lv" role="group" aria-label="Show">${[["all", "All"], ["error", "Errors"], ["warning", "Errors and warnings"]].map(([k, n]) => `<button data-lv="${k}"${k === level ? ' class="on"' : ""}>${n}</button>`).join("")}</div>
            <label class="ev-find">${NX.icon("search", 14)}<input type="search" placeholder="Search the log" aria-label="Search the log" maxlength="100"></label>
            <button class="btn" data-a="refresh" title="Refresh (F5)">${NX.icon("reload", 15)}<span>Refresh</span></button><button class="btn" data-a="save">${NX.icon("download", 15)}<span>Save as text</span></button></div>
          <div class="ev-tbl" role="grid" aria-label="Events" tabindex="0"><div class="ev-hd" role="row"><span role="columnheader">Level</span><span role="columnheader">Date and time</span><span role="columnheader">Source</span><span role="columnheader">Event</span></div><div class="ev-rows"></div></div>
          <div class="ev-det" hidden></div></section></div>`;
      const $ = (s) => body.querySelector(s), rows = $(".ev-rows"), det = $(".ev-det"), sum = $(".ev-sum");
      const drawSum = (c) => { sum.innerHTML = `<span class="ev-c"><i style="background:${LV.critical[1]}"></i>${c.critical + c.error} ${c.critical + c.error === 1 ? "error" : "errors"}</span><span class="ev-c"><i style="background:${LV.warning[1]}"></i>${c.warning} ${c.warning === 1 ? "warning" : "warnings"}</span><span class="ev-c"><i style="background:${LV.info[1]}"></i>${c.info} information</span><span class="ev-c ev-muted">${boot ? "An earlier start-up" : "Since this computer started"}</span>`; };
      const drawRows = () => {
        if (!list.length) { rows.innerHTML = `<p class="ev-empty">${busy ? "Reading the log..." : q ? "Nothing in this log matches that." : level === "all" ? "This log is empty." : "No errors or warnings here. All good."}</p>`; return; }
        rows.innerHTML = list.slice(0, 600).map((e, i) => `<div class="ev-row${sel === i ? " on" : ""}" role="row" data-i="${i}" aria-selected="${sel === i}"><span class="ev-lvl">${ic(e.level)}<span>${LV[e.level][0]}</span></span><span class="ev-t">${when(e.at)}</span><span class="ev-src">${esc(e.source)}</span><span class="ev-msg">${esc(e.msg.split("\n")[0])}</span></div>`).join("");
      };
      const drawDet = () => {
        const e = list[sel]; det.hidden = !e; if (!e) return;
        det.innerHTML = `<div class="ev-dh">${ic(e.level)}<b>${LV[e.level][0]}: ${esc(e.source)}</b><span class="ev-muted">${new Date(e.at).toLocaleString()}</span><button class="btn sm" data-a="copy">Copy</button><button class="ev-dx" data-a="unsel" aria-label="Close details">${NX.icon("close", 12)}</button></div>
          <pre class="ev-pre">${esc(e.msg)}</pre><dl class="ev-dl">${e.unit ? `<dt>Service</dt><dd>${esc(e.unit)}</dd>` : ""}${e.pid ? `<dt>Process</dt><dd>${e.pid}</dd>` : ""}${e.exe ? `<dt>Program</dt><dd>${esc(e.exe)}</dd>` : ""}<dt>Log</dt><dd>${esc(LOGS.find((x) => x[0] === log)[1])}</dd></dl>`;
      };
      async function load() {
        const my = ++gen; busy = true; sel = null; drawDet(); drawRows();
        let r; try { r = await NX.api("POST", "/eventlog", { log, level: level === "all" ? "all" : level, q, boot }); } catch (e) { if (my !== gen) return; busy = false; list = []; rows.innerHTML = `<p class="ev-empty">${esc(NX.native ? e.message : "Event Viewer reads the log of the real Nebulux OS (started from the USB).")}</p>`; sum.textContent = ""; return; }
        if (my !== gen || !body.isConnected) return; busy = false; list = r.events; drawSum(r.counts); drawRows();
      }
      body.querySelectorAll("[data-log]").forEach((b) => (b.onclick = () => { log = b.dataset.log; body.querySelectorAll("[data-log]").forEach((x) => { x.classList.toggle("on", x === b); x.toggleAttribute("aria-current", x === b); }); load(); }));
      body.querySelectorAll("[data-lv]").forEach((b) => (b.onclick = () => { level = b.dataset.lv; body.querySelectorAll("[data-lv]").forEach((x) => x.classList.toggle("on", x === b)); load(); }));
      let qt = 0; $(".ev-find input").oninput = (e) => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value.trim(); load(); }, 250); };
      $(".ev-boot select").onchange = (e) => { boot = +e.target.value; load(); };
      rows.onclick = (e) => { const r = e.target.closest("[data-i]"); if (!r) return; sel = +r.dataset.i; rows.querySelectorAll(".ev-row").forEach((x) => { x.classList.toggle("on", x === r); x.setAttribute("aria-selected", x === r); }); drawDet(); };
      $(".ev-tbl").onkeydown = (e) => {
        if (!list.length || !/^(ArrowDown|ArrowUp|Home|End)$/.test(e.key)) return; e.preventDefault();
        const n = Math.min(list.length, 600) - 1; sel = e.key === "Home" ? 0 : e.key === "End" ? n : sel == null ? 0 : Math.max(0, Math.min(n, sel + (e.key === "ArrowDown" ? 1 : -1)));
        drawRows(); drawDet(); const r = rows.querySelector(`[data-i="${sel}"]`); if (r) r.scrollIntoView({ block: "nearest" });
      };
      body.addEventListener("click", async (e) => {
        const a = e.target.closest("[data-a]"); if (!a) return;
        if (a.dataset.a === "refresh") load();
        if (a.dataset.a === "unsel") { sel = null; drawRows(); drawDet(); }
        if (a.dataset.a === "copy" && list[sel]) { const x = list[sel]; const t = `${new Date(x.at).toLocaleString()}  ${LV[x.level][0]}  ${x.source}${x.unit ? " (" + x.unit + ")" : ""}\n${x.msg}`; try { await navigator.clipboard.writeText(t); NX.toast("Copied."); } catch (er) { if (NX.clip) NX.clip(t); NX.toast("Copied."); } }
        if (a.dataset.a === "save") { a.disabled = true; try { const r = await NX.api("POST", "/eventlog/save", { log, level, q, boot }); NX.toast(`Saved ${r.count} events to Documents as "${r.name}".`); } catch (er) { NX.toast(er.message); } a.disabled = false; }
      });
      body.addEventListener("keydown", (e) => { if (e.key === "F5") { e.preventDefault(); load(); } });
      (async () => { try { const r = await NX.api("GET", "/eventlog/boots"); const s = $(".ev-boot select"); s.innerHTML = r.boots.map((b) => `<option value="${b.n}">${b.n === 0 ? "This start-up" : b.first ? new Date(b.first).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Start-up " + b.n}</option>`).join(""); } catch (e) { /* only this one */ } })();
      const ro = new ResizeObserver(() => $(".ev").classList.toggle("one", body.clientWidth < 720)); ro.observe(body);
      win.onclose = () => { gen++; ro.disconnect(); };
      load();
    } };
})();
