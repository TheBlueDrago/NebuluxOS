// Nebulux Routines (4.9.2): the computer does things by itself, at a time or when something happens.
// "When" is a time (and days), signing in, a USB drive, the charger, a low battery or an app being opened; "do" is up to
// eight steps, run one after another. Everything stays in this account's own data and runs while someone is signed in.
"use strict";
(function () {
  const NX = window.NX, E = NX.esc, DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MAX = 40;
  const apps = () => Object.entries(NX.apps).filter(([id, a]) => !a.transient && !a.hidden && (a.builtIn || (NX.prefs().installed || []).includes(id))).map(([id, a]) => [id, a.name]).sort((a, b) => a[1].localeCompare(b[1]));
  const time12 = (t) => { const [h, m] = String(t || "8:00").split(":").map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }, nameOf = (id) => (NX.apps[id] || { name: "an app that's gone" }).name, num = (v, a, b, d) => { v = Math.round(+v); return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
  // ---------- when ----------
  const WHEN = {
    time: { name: "At a time", icon: "clock", say: (w) => `${time12(w.at)}${!w.days || !w.days.length || w.days.length === 7 ? " every day" : w.days.join() === "1,2,3,4,5" ? " on school and work days" : w.days.join() === "0,6" ? " on weekends" : " on " + w.days.map((d) => DAYS[d]).join(", ")}` },
    signin: { name: "When I sign in", icon: "user", say: () => "When you sign in" },
    usb: { name: "When a USB drive is plugged in", icon: "usb", say: () => "When a USB drive is plugged in" },
    charge: { name: "When the charger is plugged in", icon: "battery", say: () => "When the charger is plugged in" },
    uncharge: { name: "When the charger is taken out", icon: "battery", say: () => "When the charger is taken out" },
    low: { name: "When the battery is low", icon: "battery", say: (w) => `When the battery goes under ${num(w.pct, 5, 95, 20)}%` },
    app: { name: "When I open an app", icon: "apps", say: (w) => `When you open ${nameOf(w.app)}` },
    none: { name: "Only when I press Run", icon: "play", say: () => "When you press Run" },
  };
  // ---------- do ----------
  const opened = new Map(); // apps a routine opened itself (they don't set off another routine)
  const openApp = (id, o) => { opened.set(id, Date.now()); return NX.open(id, o); };
  const link = (u) => { u = String(u || "").trim(); if (!u) return ""; if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u; try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.includes(".") ? x.href : ""; } catch (e) { return ""; } };
  const DO = {
    app: { name: "Open an app", say: (d) => "open " + nameOf(d.app), run: (d) => { if (NX.apps[d.app]) openApp(d.app); } },
    web: { name: "Open a web page", say: (d) => "open " + (d.url || "a web page").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "").slice(0, 40), run: (d) => { const u = link(d.url); if (u) openApp("browser" in NX.apps ? "browser" : "google", { url: u }); } },
    file: { name: "Open a file", say: (d) => "open " + (d.path ? NX.fs.base(d.path) : "a file"), run: (d) => { if (d.path) NX.openFile({ name: NX.fs.base(d.path), path: d.path }); } },
    say: { name: "Show a message", say: (d) => `say "${String(d.text || "").slice(0, 40)}"`, run: (d) => NX.toast(String(d.text || "It's time.").slice(0, 300), { ms: 12000 }) },
    beep: { name: "Play a sound", say: () => "play a sound", run: () => NX.beep && NX.beep() },
    volume: { name: "Set the volume", say: (d) => `volume to ${num(d.n, 0, 100, 40)}%`, run: (d) => NX.setPref("volume", num(d.n, 0, 100, 40)) },
    bright: { name: "Set the brightness", say: (d) => `brightness to ${num(d.n, 30, 100, 80)}%`, run: (d) => NX.setPref("brightness", num(d.n, 30, 100, 80)) },
    theme: { name: "Light or dark mode", opts: [["light", "Light"], ["dark", "Dark"]], say: (d) => (d.v === "light" ? "light mode" : "dark mode"), run: (d) => { NX.setPref("themeAuto", false); NX.setPref("theme", d.v === "light" ? "light" : "dark"); } },
    night: { name: "Night light", opts: [["on", "On"], ["off", "Off"]], say: (d) => "night light " + (d.v === "off" ? "off" : "on"), run: (d) => NX.setPref("night", d.v !== "off") },
    dnd: { name: "Do not disturb", opts: [["on", "On"], ["off", "Off"]], say: (d) => "do not disturb " + (d.v === "off" ? "off" : "on"), run: (d) => NX.setPref("dnd", d.v !== "off") },
    focus: { name: "Start a focus session", say: (d) => `focus for ${num(d.n, 5, 180, 25)} minutes`, run: (d) => NX.focusSession && NX.focusSession.start(num(d.n, 5, 180, 25)) },
    wait: { name: "Wait", say: (d) => `wait ${num(d.n, 1, 600, 5)} seconds`, run: (d) => new Promise((r) => setTimeout(r, num(d.n, 1, 600, 5) * 1000)) },
    tidy: { name: "Minimize all windows", say: () => "minimize all windows", run: () => NX.minAll() },
    lock: { name: "Lock the computer", say: () => "lock", run: () => NX.shell.lockKeep() },
    sleep: { name: "Sleep", say: () => "sleep", run: async (d, r) => { if (await soon("Going to sleep", r)) NX.shell.sleep(); } },
    off: { name: "Shut down", say: () => "shut down", run: async (d, r) => { if (await soon("Shutting down", r)) NX.shell.power("off"); } },
  };
  // a minute to stop it (nothing is lost because someone is in the middle of something)
  function soon(what, r) {
    return new Promise((done) => {
      const el = document.createElement("div"); el.className = "rt-soon"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-label", what); let n = 60;
      el.innerHTML = `<b></b><p>${E(r.name)} does this. Save your work, or press Not now.</p><div><button class="btn primary" data-k="no">Not now</button><button class="btn" data-k="yes">Do it now</button></div>`;
      const b = el.querySelector("b"), draw = () => { b.textContent = `${what} in ${n} second${n === 1 ? "" : "s"}`; if (el.isConnected && NX.popKeep) NX.popKeep(el); }, end = (v) => { clearInterval(t); el.remove(); if (NX.popKeep) NX.popKeep(el); done(v); }, t = setInterval(() => { if (!NX.me) return end(false); if (--n <= 0) return end(true); draw(); }, 1000);
      draw(); el.onclick = (e) => { const k = e.target.closest("[data-k]"); if (k) end(k.dataset.k === "yes"); }; document.body.appendChild(el); draw(); if (!NX.xfront) el.querySelector("button").focus(); // (5.1: in a program, what you type stays there)
    });
  }
  // ---------- running ----------
  const list = () => NX.data("routines", []), save = (L) => { NX.setData("routines", L.slice(0, MAX)); document.dispatchEvent(new CustomEvent("nx:routines")); }, going = new Set();
  async function run(r, quiet) {
    if (going.has(r.id) || !NX.me) return; going.add(r.id); const me = NX.me.id;
    try { if (!quiet) NX.toast("Routine: " + r.name); for (const d of (r.do || []).slice(0, 8)) { if (!NX.me || NX.me.id !== me) break; const k = DO[d.k]; if (k) try { await k.run(d, r); } catch (e) { console.warn(e); } await new Promise((ok) => setTimeout(ok, 350)); } }
    finally { going.delete(r.id); const L = list(), x = L.find((q) => q.id === r.id); if (x && NX.me && NX.me.id === me) { x.ran = Date.now(); save(L); } }
  }
  const fire = (k, f) => { if (!NX.me || NX.me.guest) return; for (const r of list()) if (r.on && r.when && r.when.k === k && (!f || f(r.when))) run(r); };
  let lastMin = ""; const firedAt = new Map(); let power = null, low = new Set(), drives = null;
  const tick = (now) => {
    if (!NX.me) { power = null; return; } const d = now || new Date(), hm = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"), min = d.toDateString() + hm;
    // each routine remembers the minute it last ran for, so it never runs twice for the same time
    if (min !== lastMin) { lastMin = min; if (NX.me.guest) return; for (const r of list()) { const w = r.when; if (r.on && w && w.k === "time" && w.at === hm && (!w.days || !w.days.length || w.days.includes(d.getDay())) && firedAt.get(r.id) !== min) { firedAt.set(r.id, min); run(r); } } }
  };
  setInterval(() => tick(), 5000);
  document.addEventListener("nx:signin", (e) => { if (e.detail && e.detail.back) return; drives = null; power = null; low.clear(); setTimeout(() => fire("signin"), 2500); });
  document.addEventListener("nx:drives", () => setTimeout(async () => { if (!NX.me || !NX.fs || !NX.fs.drives) return; try { const D = await NX.fs.drives(), L = (Array.isArray(D) ? D : D.drives || []).filter((x) => x.usb !== false && !x.system), n = L.length; if (n > (drives == null ? 0 : drives)) fire("usb"); drives = n; } catch (er) { /* the next one */ } }, 900));
  document.addEventListener("nx:prefs", (e) => { if (e.detail !== "battery") return; const b = NX.battery; if (!b || !b.present) return; if (power !== null && power !== !!b.charging) fire(b.charging ? "charge" : "uncharge"); power = !!b.charging; if (b.charging) low.clear(); else fire("low", (w) => { const p = num(w.pct, 5, 95, 20); if (b.percent >= p || low.has(p)) return false; low.add(p); return true; }); });
  const open0 = NX.open; NX.open = (id, o) => { const had = NX.wins.has(id), r = open0(id, o); if (!had && NX.me && Date.now() - (opened.get(id) || 0) > 1500) setTimeout(() => fire("app", (w) => w.app === id), 400); return r; };
  // ---------- the app ----------
  const IDEAS = [
    { name: "Morning", when: { k: "time", at: "07:30", days: [1, 2, 3, 4, 5] }, do: [{ k: "theme", v: "light" }, { k: "app", app: "weather" }, { k: "app", app: "calendar" }, { k: "say", text: "Good morning. Here's your day." }] },
    { name: "Homework time", when: { k: "time", at: "16:00", days: [1, 2, 3, 4] }, do: [{ k: "tidy" }, { k: "dnd", v: "on" }, { k: "app", app: "write" }, { k: "focus", n: 25 }] },
    { name: "Wind down", when: { k: "time", at: "21:00", days: [] }, do: [{ k: "night", v: "on" }, { k: "theme", v: "dark" }, { k: "volume", n: 25 }, { k: "say", text: "It's getting late. Time to wrap up." }] },
    { name: "Save the battery", when: { k: "low", pct: 20 }, do: [{ k: "bright", n: 50 }, { k: "say", text: "The battery is low. Plug in the charger soon." }] },
    { name: "USB drive", when: { k: "usb" }, do: [{ k: "app", app: "files" }] },
    { name: "Movie time", when: { k: "none" }, do: [{ k: "dnd", v: "on" }, { k: "volume", n: 70 }, { k: "app", app: "media" }] },
  ];
  NX.routines = { list, save, run, tick, fire, WHEN, DO, IDEAS };
  NX.apps.routines = { name: "Nebulux Routines", icon: "routines", builtIn: true, category: "Productivity", w: 860, h: 620, minW: 340, minH: 420, desc: "Let the computer do things by itself: at a time, when you sign in, when the battery is low and more.",
    open(body, win) {
      body.classList.add("rt"); let ed = null; // the routine being changed (a copy)
      const steps = (r) => (r.do || []).map((d) => (DO[d.k] ? DO[d.k].say(d) : "")).filter(Boolean).join(", then "), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
      const home = () => { ed = null; const L = list();
        body.innerHTML = `<div class="rt-top"><div><h2>Routines</h2><small>They run while you're signed in.</small></div><button class="btn primary" data-a="new">New routine</button></div><div class="rt-list">${L.length ? L.map((r) => `<div class="rt-r${r.on ? "" : " off"}" data-id="${r.id}"><span class="rt-i">${NX.icon((WHEN[r.when.k] || WHEN.none).icon, 20)}</span><button class="rt-t" data-a="edit"><b>${E(r.name)}</b><span>${E((WHEN[r.when.k] || WHEN.none).say(r.when))}</span><small>${E(cap(steps(r)) || "Nothing yet")}${r.ran ? ". Last ran " + new Date(r.ran).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }) : ""}</small></button><button class="btn sm" data-a="run">Run</button>${r.when.k === "none" ? "" : `<label class="tg"><input type="checkbox" data-on ${r.on ? "checked" : ""} aria-label="${E(r.name)} is on"><i></i></label>`}</div>`).join("") : `<div class="rt-none">${NX.icon("routines", 64)}<b>No routines yet</b><p>Pick an idea below and change it the way you like, or start from nothing.</p></div>`}</div><h3>Ideas</h3><div class="rt-ideas">${IDEAS.map((r, i) => `<button data-idea="${i}"><b>${E(r.name)}</b><span>${E(WHEN[r.when.k].say(r.when))}</span><small>${E(cap(steps(r)))}</small></button>`).join("")}</div>`; };
      const sel = (a, v, L, label) => `<select data-f="${a}" aria-label="${label}">${L.map(([k, n]) => `<option value="${E(k)}"${k === v ? " selected" : ""}>${E(n)}</option>`).join("")}</select>`;
      const stepUI = (d, i) => { const k = DO[d.k]; return `<div class="rt-s" data-i="${i}"><span class="rt-n">${i + 1}</span>${sel("k", d.k, Object.entries(DO).map(([a, b]) => [a, b.name]), "What to do")}${d.k === "app" ? sel("app", d.app, apps(), "App") : d.k === "web" ? `<input data-f="url" placeholder="Like wikipedia.org" value="${E(d.url || "")}" aria-label="Web page" maxlength="500">` : d.k === "say" ? `<input data-f="text" placeholder="What to say" value="${E(d.text || "")}" aria-label="Message" maxlength="200">` : d.k === "file" ? `<button class="btn sm rt-file" data-a="file">${E(d.path ? NX.fs.base(d.path) : "Pick a file")}</button>` : k && k.opts ? sel("v", d.v || k.opts[0][0], k.opts, k.name) : /^(volume|bright|focus|wait)$/.test(d.k) ? `<label class="rt-num"><input data-f="n" type="number" min="${{ volume: 0, bright: 30, focus: 5, wait: 1 }[d.k]}" max="${{ volume: 100, bright: 100, focus: 180, wait: 600 }[d.k]}" value="${num(d.n, 0, 600, { volume: 40, bright: 80, focus: 25, wait: 5 }[d.k])}" aria-label="${E(k.name)}">${{ volume: "%", bright: "%", focus: "minutes", wait: "seconds" }[d.k]}</label>` : `<span class="rt-sp"></span>`}<span class="rt-mv"><button class="wv-b" data-a="up" title="Earlier" aria-label="Move step ${i + 1} up"${i ? "" : " disabled"}>${NX.icon("up", 14)}</button><button class="wv-b" data-a="del" title="Take it out" aria-label="Take step ${i + 1} out">${NX.icon("close", 12)}</button></span></div>`; };
      const edit = () => { const w = ed.when;
        body.innerHTML = `<div class="rt-top"><button class="btn" data-a="back">Back</button><input class="rt-name" data-name value="${E(ed.name)}" maxlength="50" aria-label="Name" placeholder="Name it"><button class="btn primary" data-a="save">Save</button></div><div class="rt-ed"><h3>When</h3><div class="rt-box">${sel("when", w.k, Object.entries(WHEN).map(([k, v]) => [k, v.name]), "When")}${w.k === "time" ? `<input type="time" data-f="at" value="${E(w.at || "08:00")}" aria-label="Time"><div class="rt-days" role="group" aria-label="Days">${DAYS.map((d, i) => `<button data-day="${i}" class="${(w.days || []).includes(i) ? "on" : ""}" aria-pressed="${(w.days || []).includes(i)}">${d}</button>`).join("")}</div><small>${(w.days || []).length ? "" : "No day picked means every day."}</small>` : w.k === "low" ? `<label class="rt-num">Under<input type="number" min="5" max="95" data-f="pct" value="${num(w.pct, 5, 95, 20)}" aria-label="Percent">%</label>` : w.k === "app" ? sel("wapp", w.app, apps(), "App") : ""}</div><h3>Do this</h3><div class="rt-steps">${ed.do.map(stepUI).join("")}</div>${ed.do.length < 8 ? `<button class="btn" data-a="add">Add a step</button>` : ""}<p class="rt-msg" role="alert"></p>${list().some((r) => r.id === ed.id) ? `<button class="btn rt-rm" data-a="rm">Delete this routine</button>` : ""}</div>`; };
      const start = (r) => { ed = JSON.parse(JSON.stringify(r)); ed.id = ed.id || NX.uid(); if (ed.on == null) ed.on = true; edit(); body.scrollTop = 0; };
      const keep = () => { if (!ed.name.trim()) ed.name = WHEN[ed.when.k].name; const bad = !ed.do.length ? "Add at least one step." : ed.do.some((d) => d.k === "web" && !link(d.url)) ? "Type the web page's address, like wikipedia.org." : ed.do.some((d) => d.k === "file" && !d.path) ? "Pick the file to open." : ""; if (bad) { body.querySelector(".rt-msg").textContent = bad; return false; } const L = list(), i = L.findIndex((r) => r.id === ed.id); if (i < 0 && L.length >= MAX) { body.querySelector(".rt-msg").textContent = "You can have up to " + MAX + " routines."; return false; } const r = { id: ed.id, name: ed.name.trim().slice(0, 50), on: ed.on, when: ed.when, do: ed.do, ran: ed.ran }; if (i < 0) L.push(r); else L[i] = r; save(L); home(); return true; };
      body.addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b || b.closest(".nx-ask")) return; const a = b.dataset.a, row = b.closest("[data-id]"), st = b.closest("[data-i]"), r = row && list().find((x) => x.id === row.dataset.id);
        if (b.dataset.idea) return start(IDEAS[+b.dataset.idea]); if (b.dataset.day) { const d = +b.dataset.day, D = new Set(ed.when.days || []); D.has(d) ? D.delete(d) : D.add(d); ed.when.days = [...D].sort(); return edit(); }
        if (a === "new") start({ name: "", when: { k: "time", at: "08:00", days: [] }, do: [{ k: "app", app: "files" }] }); else if (a === "edit" && r) start(r); else if (a === "run" && r) run(r); else if (a === "back") home(); else if (a === "save") keep(); else if (a === "add") { ed.do.push({ k: "app", app: "files" }); edit(); } else if (a === "del") { ed.do.splice(+st.dataset.i, 1); edit(); } else if (a === "up") { const i = +st.dataset.i; ed.do.splice(i - 1, 0, ed.do.splice(i, 1)[0]); edit(); }
        else if (a === "file") { const i = +st.dataset.i, p = await NX.pick(body, { title: "Pick a file to open", ok: "Pick" }); if (p && ed && ed.do[i]) { ed.do[i].path = p; edit(); } } else if (a === "rm" && (await NX.ask(body, { title: "Delete " + (ed.name || "this routine") + "?", ok: "Delete", danger: true }))) { save(list().filter((x) => x.id !== ed.id)); home(); } });
      body.addEventListener("input", (e) => { const t = e.target; if (!ed) return; if ("name" in t.dataset) { ed.name = t.value; return; } const f = t.dataset.f, st = t.closest("[data-i]"); if (!f || t.tagName === "SELECT") return; const o = st ? ed.do[+st.dataset.i] : ed.when; o[f] = t.type === "number" ? +t.value : t.value; });
      body.addEventListener("change", (e) => { const t = e.target; if (t.matches("[data-on]")) { const L = list(), r = L.find((x) => x.id === t.closest("[data-id]").dataset.id); if (r) { r.on = t.checked; save(L); t.closest(".rt-r").classList.toggle("off", !r.on); } return; }
        if (!ed || t.tagName !== "SELECT") return; const f = t.dataset.f, st = t.closest("[data-i]"); if (f === "when") { ed.when = { k: t.value, ...(t.value === "time" ? { at: "08:00", days: [] } : t.value === "low" ? { pct: 20 } : t.value === "app" ? { app: "files" } : {}) }; return edit(); } if (f === "wapp") { ed.when.app = t.value; return; } const d = ed.do[+st.dataset.i]; if (f === "k") { ed.do[+st.dataset.i] = { k: t.value, ...(t.value === "app" ? { app: "files" } : DO[t.value].opts ? { v: DO[t.value].opts[0][0] } : {}) }; return edit(); } d[f] = t.value; });
      const again = () => { if (!ed) home(); }; document.addEventListener("nx:routines", again); win.onclose = () => document.removeEventListener("nx:routines", again); win.save = () => ed && keep(); home();
    } };
})();
