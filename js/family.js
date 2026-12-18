// Family, new in 4.9.9: accounts for children that a grown-up looks after.
// - Screen time: a daily limit for each day of the week, and the hours the computer can be used. When time is up the
//   computer locks, and the sign-in screen says so; a grown-up can type their password there to give more time.
// - Apps: a grown-up picks apps a child can't open (Terminal and Windows programs are off at first), and new apps from
//   the Store need a grown-up's OK.
// - Websites: SafeSearch on Google, Bing and DuckDuckGo, YouTube's Restricted Mode, grown-up sites blocked, plus sites a
//   grown-up picks; on the 4.9.9 USB the whole computer also uses a family-safe address book while a child is signed in.
// - Activity: how long the child used the computer and each app, for the last 7 days.
// Kept on this computer only: "family-rules" { kidId: rules }, "family-used" { kidId: { day, secs, until, warned } }
"use strict";
(function () {
  const esc = (s) => NX.esc(s == null ? "" : String(s));
  const dayKey = (d) => { d = d || new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const hm = (m) => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), r = m % 60; return h ? h + " hr" + (r ? " " + r + " min" : "") : r + " min"; };
  const toMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : 0; };
  const clock = (s) => { const m = toMin(s), d = new Date(); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
  const DEF = () => ({ limitOn: false, limit: [180, 120, 120, 120, 120, 120, 180], hoursOn: false, from: "07:00", to: "21:00", apps: ["terminal"], winprogs: false, store: true, web: true, yt: true, block: [] });
  const SITE = /^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:[\/:?#].*)?$/i;

  const users = () => NX.users();
  const F = NX.family = {
    kids: () => users().filter((u) => u.kid),
    grownups: () => users().filter((u) => !u.kid && !u.guest),
    isKid: (u) => !!(u || NX.me) && !!(u || NX.me).kid,
    rules: (id) => { const r = Object.assign(DEF(), (NX.get("family-rules", {}) || {})[id] || {}); if (!Array.isArray(r.limit) || r.limit.length !== 7) r.limit = DEF().limit; return r; },
    setRules(id, r) { const all = NX.get("family-rules", {}); all[id] = r; NX.set("family-rules", all); document.dispatchEvent(new CustomEvent("nx:family", { detail: { id } })); },
    rec(id) { const all = NX.get("family-used", {}), r = all[id] || {}; return r.day === dayKey() ? r : { day: dayKey(), secs: 0, until: r.until || 0, warned: [] }; },
    setRec(id, r) { const all = NX.get("family-used", {}); all[id] = r; NX.set("family-used", all); },
    usedMin: (id) => F.rec(id).secs / 60,
    limitMin: (id, d) => { const r = F.rules(id); return r.limitOn ? r.limit[(d || new Date()).getDay()] : Infinity; },
    leftMin: (id) => F.limitMin(id) - F.usedMin(id),
    inHours(r, d) { d = d || new Date(); const n = d.getHours() * 60 + d.getMinutes(), a = toMin(r.from), b = toMin(r.to); return a <= b ? n >= a && n < b : n >= a || n < b; },
    granted: (id) => F.rec(id).until > Date.now(),
    // why a child can't use the computer right now ("" when they can)
    why(id) { const r = F.rules(id); if (F.granted(id)) return ""; if (r.hoursOn && !F.inHours(r)) return "hours"; if (r.limitOn && F.leftMin(id) <= 0) return "time"; return ""; },
    // more time from a grown-up: minutes, or "day" for the rest of today
    give(id, mins) { const r = F.rec(id), end = new Date(); if (mins === "day") end.setHours(23, 59, 59, 999); else end.setTime(Date.now() + mins * 60e3); r.until = Math.max(r.until || 0, end.getTime()); r.warned = []; F.setRec(id, r); },
    appBlocked(id) {
      if (!NX.me || !NX.me.kid) return false; const r = F.rules(NX.me.id), a = NX.apps[id];
      if (id === "family" || id === "settings") return false;
      if (a && (a.winprog || id === "wine") && !r.winprogs) return true;
      return r.apps.includes(id);
    },
  };

  // ---------- a grown-up's OK: pick the grown-up, type their password (or PIN) ----------
  F.approve = (host, o) => new Promise((done) => {
    o = o || {}; const G = F.grownups(); if (!G.length) { NX.toast("There's no grown-up account on this computer."); return done(null); }
    const box = document.createElement("div"); box.className = "fam-ask";
    box.innerHTML = `<form class="fam-ask-card" role="dialog" aria-label="${esc(o.title || "Ask a grown-up")}"><b>${esc(o.title || "Ask a grown-up")}</b>${o.text ? `<p>${esc(o.text)}</p>` : ""}
      <div class="fam-who" role="radiogroup" aria-label="Grown-up">${G.map((u, i) => `<label class="fam-gu"><input type="radio" name="g" value="${u.id}"${i ? "" : " checked"}>${NX.avatar(u, "av")}<span>${esc(u.name)}</span></label>`).join("")}</div>
      <input type="password" name="p" maxlength="64" placeholder="Grown-up's password or PIN" aria-label="Grown-up's password or PIN" autocomplete="off">
      ${o.choose ? `<label class="fam-for"><span>How much more time</span><select name="m">${[[15, "15 minutes"], [30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], ["day", "The rest of today"]].map(([v, t]) => `<option value="${v}"${v === 30 ? " selected" : ""}>${t}</option>`).join("")}</select></label>` : ""}
      <p class="fam-err" aria-live="polite"></p><div class="fam-ab"><button type="button" class="btn" data-x>Cancel</button><button type="submit" class="btn primary">${esc(o.ok || "Allow")}</button></div></form>`;
    (host || document.body).appendChild(box); const f = box.querySelector("form"), er = box.querySelector(".fam-err");
    const end = (v) => { box.remove(); done(v); };
    box.querySelector("[data-x]").onclick = () => end(null);
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); end(null); } });
    f.onsubmit = async (e) => {
      e.preventDefault(); const id = (f.querySelector("[name=g]:checked") || {}).value, p = f.p.value; if (!p) { er.textContent = "Type the grown-up's password."; return; }
      const b = f.querySelector("[type=submit]"); b.disabled = true; er.textContent = "";
      try { let u; if (/^[0-9]{4,12}$/.test(p) && NX.hasPin && NX.hasPin(id)) { try { u = await NX.checkPin(id, p); } catch (x) { u = await NX.checkPassword(id, p); } } else u = await NX.checkPassword(id, p);
        end(o.choose ? { user: u, mins: f.m.value === "day" ? "day" : +f.m.value } : u); }
      catch (x) { er.textContent = x.message; f.p.value = ""; f.p.focus(); b.disabled = false; }
    };
    setTimeout(() => f.p.focus(), 40);
  });

  // ---------- the sign-in screen: a child whose time is up, or who is outside their hours ----------
  // shell.js asks this before it shows the password box; true means the family screen is showing instead
  F.gate = (u, box, redraw) => {
    if (!u || !u.kid) return false; const why = F.why(u.id); if (!why) return false;
    const r = F.rules(u.id), used = F.usedMin(u.id);
    const msg = why === "hours" ? `You can use the computer from ${clock(r.from)} to ${clock(r.to)}.` : `You used ${hm(used)} today, and your limit is ${hm(F.limitMin(u.id))}.`;
    box.innerHTML = `${NX.avatar(u, "lk-av", "div")}<h2>${esc(u.name)}</h2><div class="fam-up"><b>${why === "hours" ? "It's not computer time right now" : "Time's up for today"}</b><p>${esc(msg)}</p>
      <button class="btn primary wide" data-fam="ask">Ask a grown-up for more time</button></div>`;
    box.querySelector("[data-fam=ask]").onclick = async () => {
      const a = await F.approve(document.getElementById("lock") || document.body, { title: "More time for " + u.name, text: "A grown-up types their password to give more time.", choose: true, ok: "Give time" });
      if (!a) return; F.give(u.id, a.mins); NX.toast(u.name + " has " + (a.mins === "day" ? "the rest of today" : hm(a.mins) + " more") + "."); redraw();
      setTimeout(() => { const i = document.querySelector("#lock input"); if (i) i.focus(); }, 60);
    };
    return true;
  };

  // ---------- while a child is signed in: count the time, warn before it ends, lock when it does ----------
  const lockShown = () => { const L = document.getElementById("lock"); return L && !L.hidden; };
  const tick = (secs) => {
    const me = NX.me; if (!me || !me.kid || lockShown()) return;
    const r = F.rec(me.id); r.secs += secs; F.setRec(me.id, r); check();
  };
  const check = () => {
    const me = NX.me; if (!me || !me.kid || lockShown()) return;
    const why = F.why(me.id);
    if (why) { NX.toast(why === "hours" ? "It's past your computer time. A grown-up can give you more." : "Time's up for today. A grown-up can give you more."); if (NX.shell && NX.shell.lockKeep) NX.shell.lockKeep(); return; }
    const r = F.rules(me.id), rec = F.rec(me.id); let left = Infinity;
    if (rec.until > Date.now()) left = (rec.until - Date.now()) / 60e3;
    else { if (r.limitOn) left = F.leftMin(me.id); if (r.hoursOn) { const n = new Date(), end = toMin(r.to), now = n.getHours() * 60 + n.getMinutes(); left = Math.min(left, ((end - now) + 1440) % 1440); } }
    // a note 10, 5 and 1 minute before the end (once each)
    const due = [1, 5, 10].find((w) => left <= w), done = rec.warned || [];
    if (due && !done.includes(due)) { rec.warned = [...new Set([...done, ...[10, 5, 1].filter((w) => w >= due)])]; F.setRec(me.id, rec);
      NX.toast(due === 1 ? "1 minute of computer time left. Save what you're doing." : due + " minutes of computer time left today."); }
  };
  F.tick = tick; F.check = check;
  setInterval(() => tick(30), 30000);
  document.addEventListener("nx:signin", () => setTimeout(check, 400));

  // ---------- apps a child can't open ----------
  const blockedNote = async (id) => {
    const a = NX.apps[id] || {}, many = !!(a.winprog || id === "wine"), name = many ? "Windows programs" : a.name || "This app";
    const host = document.querySelector(".win.active .win-body") || document.body;
    const y = await NX.ask(host, { title: name + (many ? " are" : " is") + " turned off", text: "A grown-up turned off " + name + " for your account.", ok: "Ask a grown-up", cancel: "OK" });
    if (!y) return false;
    const g = await F.approve(document.body, { title: "Let " + NX.me.name + " use " + name + "?", text: "This turns it on for " + NX.me.name + " from now on. You can turn it off again in Family." });
    if (!g) return false; const r = F.rules(NX.me.id);
    if (many) r.winprogs = true; else r.apps = r.apps.filter((x) => x !== id);
    F.setRules(NX.me.id, r); NX.toast(name + " is on for " + NX.me.name + "."); return true;
  };
  const guard = (k, idOf) => { const f = NX[k]; if (typeof f !== "function") return; NX[k] = function (...a) { const id = idOf(...a); if (id && F.appBlocked(id)) { blockedNote(id).then((ok) => { if (ok) f.apply(this, a); }); return undefined; } return f.apply(this, a); }; };
  guard("open", (id) => id); guard("openWinprog", (id) => id); guard("openNative", (id) => id);
  guard("openExe", () => (NX.me && NX.me.kid && !F.rules(NX.me.id).winprogs ? "wine" : null));
  // a new app from the Store: a grown-up says OK before it downloads (the Store asks this when Get is pressed)
  F.storeAsk = async (id) => {
    if (!NX.me || !NX.me.kid || !F.rules(NX.me.id).store) return true;
    const a = NX.apps[id] || {}; return !!(await F.approve(document.body, { title: "Get " + (a.name || "this app") + "?", text: NX.me.name + " would like this app from the Store. A grown-up types their password to say yes.", ok: "Get it" }));
  };

  // ---------- websites: SafeSearch, YouTube's Restricted Mode, grown-up sites, sites a grown-up blocked ----------
  let webWas = null;
  const web = async () => {
    const me = NX.me, on = !!(me && me.kid && F.rules(me.id).web), r = me && me.kid ? F.rules(me.id) : null;
    const key = on ? JSON.stringify([r.yt, r.block]) : "off"; if (key === webWas) return; webWas = key;
    let rules = [];
    if (NX.native) { try { const x = await NX.api("POST", "/family/web", { on, yt: !!(r && r.yt), block: on ? r.block : [] }); rules = x.rules || []; } catch (e) { rules = []; } }
    // the web windows' add-on (in Nebulux OS's own browser) takes the same rules
    try { window.postMessage({ nx: "family", rules }, location.origin); } catch (e) { /* no add-on */ }
  };
  F.web = web;
  document.addEventListener("nx:signin", () => setTimeout(web, 200));
  document.addEventListener("nx:family", () => { if (NX.me && NX.me.kid) web(); });
  F.siteOf = (v) => { const m = SITE.exec(String(v || "").trim()); return m ? m[1].toLowerCase() : ""; };

  // ---------- adding a child, and a grown-up setting a child's password ----------
  const rnd = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); };
  F.addKid = async (name, pw) => { const u = await NX.addUser(name, pw); const L = users(), k = L.find((x) => x.id === u.id); k.kid = true; NX.set("users", L); F.setRules(u.id, DEF()); return k; };
  F.setKidPassword = async (id, pw) => { if (String(pw || "").length < 4) throw new Error("Use at least 4 characters for the password."); const L = users(), k = L.find((x) => x.id === id); if (!k || !k.kid) throw new Error("That account is gone."); k.salt = rnd(); k.hash = await NX.hash(pw, k.salt); delete k.pinHash; delete k.pinSalt; k.fails = 0; k.lock = 0; NX.set("users", L); };
  F.setKid = (id, on) => { const L = users(), k = L.find((x) => x.id === id); if (!k) return; if (on) k.kid = true; else delete k.kid; NX.set("users", L); if (NX.me && NX.me.id === id) NX.me = k; };
  F.remove = (id) => { NX.set("users", users().filter((u) => u.id !== id)); const r = NX.get("family-rules", {}); delete r[id]; NX.set("family-rules", r); const u = NX.get("family-used", {}); delete u[id]; NX.set("family-used", u); NX.set("data:" + id, null); };

  // what a child did: minutes on the computer, and in each app (the screen time Nebulux OS keeps for each account)
  F.activity = (id) => {
    const st = ((NX.get("data:" + id, {}) || {})["screen-time"]) || {}, out = [];
    if (NX.me && NX.me.id === id && NX.screenTime) st[dayKey()] = NX.screenTime();
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const k = dayKey(d), apps = st[k] || {}; const total = i === 0 ? F.usedMin(id) : Object.values(apps).reduce((a, b) => a + b, 0) / 60; out.push({ day: k, label: i === 0 ? "Today" : DAYS[d.getDay()].slice(0, 3), mins: total, apps }); }
    return out;
  };

  // ---------- the Family app ----------
  const IC = { time: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', apps: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.5-6.5 8-6.5s7 2 8 6.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>' };
  const ic = (k, s) => `<svg viewBox="0 0 24 24" width="${s || 18}" height="${s || 18}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
  const tog = (k, on, label) => `<button class="fam-tog" role="switch" aria-checked="${on}" aria-label="${esc(label)}" data-tog="${k}"><i></i></button>`;
  const LIMITS = [[30, "30 min"], [60, "1 hr"], [90, "1 hr 30 min"], [120, "2 hr"], [150, "2 hr 30 min"], [180, "3 hr"], [240, "4 hr"], [300, "5 hr"], [360, "6 hr"], [480, "8 hr"]];
  const TIMES = []; for (let h = 0; h < 24; h++) for (const m of [0, 30]) TIMES.push(String(h).padStart(2, "0") + ":" + (m ? "30" : "00"));

  NX.apps.family = { name: "Family", icon: "family", builtIn: true, category: "Utilities & tools", rating: "4.7", size: "1 MB", w: 1000, h: 700, minW: 360, minH: 460,
    desc: "Accounts for children: screen time limits, the hours they can use the computer, the apps and websites they can open, and what they did.",
    open(body, win) {
      let sel = null, tab = "home", alive = true;
      body.innerHTML = `<div class="famy"><aside class="famy-side" aria-label="Family members"></aside><main class="famy-main" tabindex="-1"></main></div>`;
      const root = body.querySelector(".famy"), side = body.querySelector(".famy-side"), main = body.querySelector(".famy-main");
      const kidView = () => {
        const me = NX.me, r = F.rules(me.id), left = F.leftMin(me.id), g = F.granted(me.id), rec = F.rec(me.id);
        side.hidden = true; root.classList.add("kid");
        main.innerHTML = `<div class="famy-hero">${NX.avatar(me, "av big")}<div><h1>Your computer time</h1><p>${esc(F.grownups().map((u) => u.name).join(", ") || "A grown-up")} looks after this account.</p></div></div>
          <section class="famy-box"><h2>${ic("time")} Today</h2>
            <div class="famy-big">${g ? "Extra time until " + new Date(rec.until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : r.limitOn ? hm(Math.max(0, left)) + " left" : "No daily limit"}</div>
            <p class="famy-sub">You used ${hm(F.usedMin(me.id))} today.${r.hoursOn ? " Computer time is " + clock(r.from) + " to " + clock(r.to) + "." : ""}</p>
            ${r.limitOn ? `<div class="famy-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${F.limitMin(me.id)}" aria-valuenow="${Math.round(F.usedMin(me.id))}"><i style="width:${Math.min(100, F.usedMin(me.id) / F.limitMin(me.id) * 100)}%"></i></div>` : ""}
            <button class="btn" data-do="more">Ask for more time</button></section>
          <section class="famy-box"><h2>${ic("apps")} Apps that are off</h2><p class="famy-sub">${(r.apps.length || !r.winprogs) ? esc([...r.apps.map((id) => (NX.apps[id] || {}).name).filter(Boolean), ...(r.winprogs ? [] : ["Windows programs"])].join(", ")) : "None."}</p>${r.store ? `<p class="famy-sub">New apps from the Store need a grown-up's OK.</p>` : ""}</section>
          <section class="famy-box"><h2>${ic("web")} Websites</h2><p class="famy-sub">${r.web ? "Grown-up websites are blocked, and searches are safe." : "Websites aren't filtered."}${r.block.length ? " Blocked by a grown-up: " + esc(r.block.join(", ")) + "." : ""}</p></section>`;
      };
      const drawSide = () => {
        const K = F.kids();
        side.innerHTML = `<h2>Family</h2>${K.map((k) => `<button class="famy-kid${sel === k.id ? " on" : ""}" data-kid="${k.id}">${NX.avatar(k, "av")}<span><b>${esc(k.name)}</b><small>${esc(status(k.id))}</small></span></button>`).join("")}
          <button class="famy-add" data-do="add">${ic("plus")}<span>Add a child</span></button>`;
      };
      const status = (id) => { const r = F.rules(id), w = F.why(id); if (w === "time") return "Time's up today"; if (w === "hours") return "Outside computer time"; if (F.granted(id)) return "Has extra time"; return r.limitOn ? hm(Math.max(0, F.leftMin(id))) + " left today" : "No daily limit"; };
      const TABS = [["home", "Overview", "chart"], ["time", "Screen time", "time"], ["apps", "Apps", "apps"], ["web", "Websites", "web"], ["acct", "Account", "user"]];
      const kidPage = () => {
        const k = users().find((u) => u.id === sel); if (!k) { sel = null; return draw(); }
        const r = F.rules(k.id), act = F.activity(k.id), max = Math.max(60, ...act.map((d) => d.mins), r.limitOn ? Math.max(...r.limit) : 0);
        const head = `<div class="famy-head">${NX.avatar(k, "av big")}<div><h1>${esc(k.name)}</h1><p>${esc(status(k.id))}</p></div></div><nav class="famy-tabs" role="tablist">${TABS.map(([id, n, i]) => `<button role="tab" aria-selected="${tab === id}" data-tab="${id}">${ic(i, 16)}<span>${n}</span></button>`).join("")}</nav>`;
        let html = "";
        if (tab === "home") {
          const today = act[6], top = Object.entries(today.apps).sort((a, b) => b[1] - a[1]).slice(0, 6);
          html = `<section class="famy-box"><h2>Screen time this week</h2><div class="famy-chart" role="img" aria-label="${esc(act.map((d) => d.label + " " + hm(d.mins)).join(", "))}">${act.map((d) => `<div class="famy-col"><span class="famy-v">${d.mins >= 1 ? hm(d.mins) : ""}</span><i style="height:${Math.max(2, d.mins / max * 100)}%"></i><span>${d.label}</span></div>`).join("")}</div></section>
            <section class="famy-box"><h2>Apps today</h2>${top.length ? top.map(([id, s]) => `<div class="famy-app">${NX.icon((NX.apps[id] || {}).icon || id, 22)}<b>${esc((NX.apps[id] || {}).name || id)}</b><span>${hm(s / 60)}</span></div>`).join("") : `<p class="famy-sub">Nothing yet today.</p>`}</section>
            <section class="famy-box"><h2>More time today</h2><p class="famy-sub">${F.granted(k.id) ? "Extra time until " + new Date(F.rec(k.id).until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + "." : "Give extra time now, without the limits."}</p><div class="famy-row">${[[15, "15 min"], [30, "30 min"], [60, "1 hr"], ["day", "Rest of today"]].map(([v, t]) => `<button class="btn" data-give="${v}">${t}</button>`).join("")}${F.granted(k.id) ? `<button class="btn" data-do="ungive">End extra time</button>` : ""}</div></section>`;
        } else if (tab === "time") {
          html = `<section class="famy-box"><div class="famy-line"><div><h2>Daily limit</h2><p class="famy-sub">How long ${esc(k.name)} can use the computer each day. Notes come 10, 5 and 1 minute before the end; then the computer locks.</p></div>${tog("limitOn", r.limitOn, "Daily limit")}</div>
              ${r.limitOn ? `<div class="famy-days">${DAYS.map((d, i) => `<label><span>${d}</span><select data-day="${i}" aria-label="${d}">${LIMITS.map(([v, t]) => `<option value="${v}"${r.limit[i] === v ? " selected" : ""}>${t}</option>`).join("")}${LIMITS.some(([v]) => v === r.limit[i]) ? "" : `<option value="${r.limit[i]}" selected>${hm(r.limit[i])}</option>`}</select></label>`).join("")}</div>
              <div class="famy-row"><span class="famy-sub">Every day:</span><select data-all aria-label="Every day">${`<option value="">Pick a limit</option>` + LIMITS.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></div>` : ""}</section>
            <section class="famy-box"><div class="famy-line"><div><h2>Computer time</h2><p class="famy-sub">The hours of the day ${esc(k.name)} can use the computer.</p></div>${tog("hoursOn", r.hoursOn, "Computer time")}</div>
              ${r.hoursOn ? `<div class="famy-row"><label class="famy-f"><span>From</span><select data-h="from">${TIMES.map((t) => `<option value="${t}"${r.from === t ? " selected" : ""}>${clock(t)}</option>`).join("")}</select></label><label class="famy-f"><span>To</span><select data-h="to">${TIMES.map((t) => `<option value="${t}"${r.to === t ? " selected" : ""}>${clock(t)}</option>`).join("")}</select></label></div>` : ""}</section>`;
        } else if (tab === "apps") {
          const kidApps = (NX.get("prefs:" + k.id, {}) || {}).installed || [];
          const list = Object.entries(NX.apps).filter(([id, a]) => a && a.name && !a.transient && !a.winprog && !a.webapp && id !== "family" && id !== "settings" && (a.builtIn || kidApps.includes(id))).sort((a, b) => a[1].name.localeCompare(b[1].name));
          html = `<section class="famy-box"><div class="famy-line"><div><h2>Windows programs</h2><p class="famy-sub">Programs made for Windows (.exe files). They can do a lot, so they start off.</p></div>${tog("winprogs", r.winprogs, "Windows programs")}</div>
              <div class="famy-line"><div><h2>Ask before getting apps</h2><p class="famy-sub">New apps from the Store need a grown-up's password.</p></div>${tog("store", r.store, "Ask before getting apps")}</div></section>
            <section class="famy-box"><h2>Apps</h2><p class="famy-sub">Turn off the apps ${esc(k.name)} can't open. Terminal starts off, because it can change the whole computer.</p><input class="famy-find" type="search" placeholder="Find an app" aria-label="Find an app">
              <div class="famy-apps">${list.map(([id, a]) => `<div class="famy-app" data-name="${esc(a.name.toLowerCase())}">${NX.icon(a.icon || id, 22)}<b>${esc(a.name)}</b><span class="famy-sp"></span>${tog("app:" + id, !r.apps.includes(id), a.name)}</div>`).join("")}</div></section>`;
        } else if (tab === "web") {
          html = `<section class="famy-box"><div class="famy-line"><div><h2>Block grown-up websites</h2><p class="famy-sub">Searches on Google, Bing and DuckDuckGo stay safe, and grown-up websites don't open. The Nebulux OS 4.9.9 USB also filters every app on the computer.</p></div>${tog("web", r.web, "Block grown-up websites")}</div>
              <div class="famy-line"><div><h2>YouTube Restricted Mode</h2><p class="famy-sub">Hides videos that may be for grown-ups.</p></div>${tog("yt", r.yt, "YouTube Restricted Mode")}</div></section>
            <section class="famy-box"><h2>Blocked websites</h2><p class="famy-sub">These never open for ${esc(k.name)}, in any app.</p>
              <form class="famy-row famy-addsite"><input name="s" placeholder="example.com" aria-label="Website to block" maxlength="120" spellcheck="false"><button class="btn primary" type="submit">Block</button></form>
              <div class="famy-sites">${r.block.length ? r.block.map((s) => `<div class="famy-site"><b>${esc(s)}</b><button class="btn sm" data-unblock="${esc(s)}">Allow</button></div>`).join("") : `<p class="famy-sub">None yet.</p>`}</div></section>`;
        } else {
          html = `<section class="famy-box"><h2>Password</h2><p class="famy-sub">Set a new password for ${esc(k.name)}. Use it if they forget theirs.</p>
              <form class="famy-row famy-pw"><input type="password" name="p" maxlength="64" placeholder="New password" aria-label="New password" autocomplete="new-password"><input type="password" name="p2" maxlength="64" placeholder="New password again" aria-label="New password again" autocomplete="new-password"><button class="btn primary" type="submit">Save password</button></form><p class="famy-msg" aria-live="polite"></p></section>
            <section class="famy-box"><div class="famy-line"><div><h2>Make a grown-up account</h2><p class="famy-sub">${esc(k.name)}'s account stops being looked after. The limits stay saved in case you change it back.</p></div><button class="btn" data-do="grow">Make grown-up</button></div>
              <div class="famy-line"><div><h2>Remove ${esc(k.name)}'s account</h2><p class="famy-sub">Their account, settings and screen time go away. Their files stay in the folders.</p></div><button class="btn danger" data-do="rm">Remove</button></div></section>`;
        }
        main.innerHTML = head + `<div class="famy-page" role="tabpanel">${html}</div>`;
      };
      const addPage = () => {
        main.innerHTML = `<div class="famy-head"><span class="famy-ph">${ic("plus", 26)}</span><div><h1>Add a child</h1><p>A child's account has the limits you pick. Only grown-ups can change them.</p></div></div>
          <form class="famy-box famy-new"><label class="famy-f"><span>Their name</span><input name="n" maxlength="24" autocomplete="off" required></label><label class="famy-f"><span>A password for them</span><input type="password" name="p" maxlength="64" autocomplete="new-password" required></label><label class="famy-f"><span>The password again</span><input type="password" name="p2" maxlength="64" autocomplete="new-password" required></label>
            <p class="famy-sub">At first: websites are filtered, Terminal and Windows programs are off, and new apps need your OK. There's no time limit until you set one.</p><p class="famy-msg" aria-live="polite"></p><div class="famy-row"><button class="btn primary" type="submit">Add child</button>${F.kids().length ? `<button class="btn" type="button" data-do="cancel">Cancel</button>` : ""}</div></form>`;
        setTimeout(() => { const i = main.querySelector("[name=n]"); if (i) i.focus(); }, 40);
      };
      const draw = () => {
        if (!alive) return; root.classList.remove("kid"); side.hidden = false;
        if (!NX.me || NX.me.guest) { side.hidden = true; main.innerHTML = `<div class="famy-empty">${NX.icon("family", 64)}<h2>Family is for grown-ups' accounts</h2><p>Sign in with your own account to add a child and set limits.</p></div>`; return; }
        if (NX.me.kid) return kidView();
        const K = F.kids();
        if (sel === "add" || !K.length) { sel = "add"; drawSide(); side.querySelector("[data-do=add]").classList.add("on"); return addPage(); }
        if (!sel || !K.some((k) => k.id === sel)) sel = K[0].id;
        drawSide(); kidPage();
      };
      const save = (fn) => { const r = F.rules(sel); fn(r); F.setRules(sel, r); const y = main.scrollTop; draw(); main.scrollTop = y; };

      body.addEventListener("click", async (e) => {
        const t = e.target.closest("[data-kid]"); if (t) { sel = t.dataset.kid; tab = "home"; return draw(); }
        const tb = e.target.closest("[data-tab]"); if (tb) { tab = tb.dataset.tab; draw(); const n = main.querySelector(`[data-tab="${tab}"]`); if (n) n.focus(); return; }
        const g = e.target.closest("[data-tog]"); if (g) { const k = g.dataset.tog, on = g.getAttribute("aria-checked") !== "true";
          if (k.startsWith("app:")) { const id = k.slice(4); return save((r) => { r.apps = on ? r.apps.filter((x) => x !== id) : [...new Set([...r.apps, id])]; }); }
          return save((r) => { r[k] = on; }); }
        const gv = e.target.closest("[data-give]"); if (gv) { const v = gv.dataset.give; F.give(sel, v === "day" ? "day" : +v); NX.toast("More time given."); return draw(); }
        const ub = e.target.closest("[data-unblock]"); if (ub) return save((r) => { r.block = r.block.filter((s) => s !== ub.dataset.unblock); });
        const d = e.target.closest("[data-do]"); if (!d) return; const a = d.dataset.do;
        if (a === "add") { sel = "add"; return draw(); }
        if (a === "cancel") { sel = (F.kids()[0] || {}).id || null; return draw(); }
        if (a === "ungive") { const r = F.rec(sel); r.until = 0; F.setRec(sel, r); return draw(); }
        if (a === "more") { const me = NX.me; const x = await F.approve(document.body, { title: "More time for " + me.name, text: "A grown-up types their password to give more time.", choose: true, ok: "Give time" }); if (x) { F.give(me.id, x.mins); NX.toast("You have " + (x.mins === "day" ? "the rest of today" : hm(x.mins) + " more") + "."); } return draw(); }
        if (a === "grow") { const k = users().find((u) => u.id === sel); if (!(await NX.ask(body, { title: "Make " + k.name + " a grown-up?", text: "They'll be able to change everyone's limits, and add and remove accounts.", ok: "Make grown-up" }))) return; F.setKid(sel, false); NX.toast(k.name + " has a grown-up account now."); sel = null; return draw(); }
        if (a === "rm") { const k = users().find((u) => u.id === sel); if (!(await NX.ask(body, { title: "Remove " + k.name + "'s account?", text: "Their account, settings and screen time go away for good. Files in the folders stay.", ok: "Remove", danger: true }))) return; F.remove(sel); NX.toast(k.name + "'s account is removed."); sel = null; return draw(); }
      });
      body.addEventListener("change", (e) => {
        const s = e.target; if (s.dataset.day != null) return save((r) => { r.limit[+s.dataset.day] = +s.value; });
        if (s.hasAttribute("data-all") && s.value) return save((r) => { r.limit = r.limit.map(() => +s.value); });
        if (s.dataset.h) return save((r) => { r[s.dataset.h] = s.value; });
      });
      body.addEventListener("input", (e) => { if (!e.target.classList.contains("famy-find")) return; const q = e.target.value.trim().toLowerCase(); body.querySelectorAll(".famy-apps .famy-app").forEach((x) => (x.hidden = !!q && !x.dataset.name.includes(q))); });
      body.addEventListener("submit", async (e) => {
        e.preventDefault(); const f = e.target, msg = f.querySelector(".famy-msg") || (f.nextElementSibling && f.nextElementSibling.classList.contains("famy-msg") ? f.nextElementSibling : null);
        if (f.classList.contains("famy-new")) {
          if (f.p.value !== f.p2.value) { msg.textContent = "The two passwords don't match."; return; }
          try { const k = await F.addKid(f.n.value, f.p.value); sel = k.id; tab = "time"; NX.toast(k.name + "'s account is ready. They can sign in now."); draw(); } catch (x) { msg.textContent = x.message; }
        } else if (f.classList.contains("famy-addsite")) {
          const s = F.siteOf(f.s.value); if (!s) { NX.toast("Type a website like example.com."); return; }
          save((r) => { if (!r.block.includes(s)) r.block = [...r.block, s].slice(0, 300); }); const i = main.querySelector(".famy-addsite [name=s]"); if (i) i.focus();
        } else if (f.classList.contains("famy-pw")) {
          if (f.p.value !== f.p2.value) { msg.textContent = "The two passwords don't match."; return; }
          try { await F.setKidPassword(sel, f.p.value); f.reset(); msg.textContent = "Saved. They sign in with the new password now."; } catch (x) { msg.textContent = x.message; }
        }
      });
      const ro = new ResizeObserver(() => root.classList.toggle("one", body.clientWidth < 640)); ro.observe(body);
      const onFam = () => { if (!main.contains(document.activeElement) || !/INPUT|SELECT/.test(document.activeElement.tagName)) draw(); };
      document.addEventListener("nx:family", onFam);
      const iv = setInterval(() => { if (tab === "home" && !main.contains(document.activeElement)) draw(); }, 60e3);
      win.onclose = () => { alive = false; ro.disconnect(); clearInterval(iv); document.removeEventListener("nx:family", onFam); };
      draw();
    } };
})();
