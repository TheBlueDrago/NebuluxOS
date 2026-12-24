// Mail, new in 4.9.7: email from Gmail, Yahoo, iCloud, AOL and other services in its own app. Folders, a list with
// previews, reading with pictures from the web held back until you say so, replies, forwarding, attachments, search,
// drafts kept as you type, flags, archive, moving by dragging, and new mail told in a notification. The system helper
// talks to the mail services (system/helper/mail.js); nothing goes through a Nebulux server.
// Kept here: "mail-set" { pics: "ask"|"all", trust: [emails], undo: seconds, dense, preview }, "mail-drafts" [ ... ], "mail-people" [{ name, email, n }]
"use strict";
(function () {
  const esc = (s) => NX.esc(s == null ? "" : String(s));
  const COLS = ["#7c5cff", "#0284c7", "#0f9d6c", "#c2740a", "#dc3f3f", "#d63384", "#0d8f88", "#7a4fd0"];
  const colorOf = (s) => COLS[[...String(s || "")].reduce((n, c) => n + c.charCodeAt(0), 0) % COLS.length];
  const ini = (a) => ((String((a && (a.name || a.email)) || "?").replace(/@.*/, "").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).map((w) => [...w][0] || "").join("").slice(0, 2)) || "?").toUpperCase();
  const who = (a) => (a ? a.name || a.email : "");
  const day0 = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
  const when = (t) => { if (!t) return ""; const d = new Date(t), n = new Date(), D = (day0(n) - day0(t)) / 864e5; if (D <= 0) return NX.fmtTime ? NX.fmtTime(d) : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (D < 7) return d.toLocaleDateString([], { weekday: "short" }) + " " + (NX.fmtTime ? NX.fmtTime(d) : ""); if (d.getFullYear() === n.getFullYear()) return d.toLocaleDateString([], { month: "short", day: "numeric" }); return d.toLocaleDateString(); };
  const longWhen = (t) => (t ? new Date(t).toLocaleString([], { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
  const groupOf = (t) => { const D = (day0(Date.now()) - day0(t)) / 864e5, d = new Date(t), n = new Date(); if (D <= 0) return "Today"; if (D === 1) return "Yesterday"; if (D < 7 && d.getDay() < n.getDay()) return "Earlier this week"; if (D < 14) return "Last week";
    if (d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear()) return "Earlier this month"; return d.toLocaleDateString([], { month: "long", year: d.getFullYear() === n.getFullYear() ? undefined : "numeric" }); };
  const size = (n) => (n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1) + " MB");
  const okMail = (s) => /^[^@\s<>",;]+@[^@\s<>",;]+\.[^@\s<>",;]{2,}$/.test(s);
  const set = () => Object.assign({ pics: "ask", trust: [], undo: 5, dense: false, preview: true }, NX.data("mail-set", {}) || {}), setSet = (p) => NX.setData("mail-set", Object.assign(set(), p));
  const drafts = () => NX.data("mail-drafts", []) || [], setDrafts = (L) => NX.setData("mail-drafts", L.slice(0, 200));
  const I = (d, s) => `<svg class="ico" viewBox="0 0 48 48" width="${s || 18}" height="${s || 18}" aria-hidden="true">${d}</svg>`, ST = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  const IC = {
    clock: `<circle cx="24" cy="24" r="16" ${ST}/><path d="M24 15v10l7 4" ${ST}/>`,
    inbox: `<path d="M8 27l5-15h22l5 15v10H8z M8 27h10l2 4h8l2-4h10" ${ST}/>`, sent: `<path d="M7 24L41 9l-9 31-8-12z M24 28l17-19" ${ST}/>`, drafts: `<path d="M11 39h26 M13 31l18-18 5 5-18 18-7 2z" ${ST}/>`,
    archive: `<path d="M8 11h32v8H8z M11 19v19h26V19 M20 26h8" ${ST}/>`, junk: `<circle cx="24" cy="24" r="15" ${ST}/><path d="M13 13l22 22" ${ST}/>`, trash: `<path d="M12 15h24M19 15v-3h10v3M15 15l2 22h14l2-22" ${ST}/>`,
    folder: `<path d="M7 14a3 3 0 013-3h9l4 4h15a3 3 0 013 3v17a3 3 0 01-3 3H10a3 3 0 01-3-3z" ${ST}/>`, reply: `<path d="M20 12L8 23l12 11 M8 23h18a14 14 0 0114 14" ${ST}/>`, replyall: `<path d="M24 12L12 23l12 11 M14 12L3 23l11 11 M12 23h16a13 13 0 0113 13" ${ST}/>`,
    forward: `<path d="M28 12l12 11-12 11 M40 23H22A14 14 0 008 37" ${ST}/>`, flag: `<path d="M12 42V8 M12 9h22l-5 8 5 8H12" ${ST}/>`, attach: `<path d="M32 15L18 29a4 4 0 006 6l15-15a8 8 0 00-11-11L13 24a12 12 0 0017 17l11-11" ${ST}/>`,
    mail: `<rect x="6" y="11" width="36" height="26" rx="4" ${ST}/><path d="M7 13l17 13 17-13" ${ST}/>`, open: `<path d="M6 20l18-12 18 12v17a3 3 0 01-3 3H9a3 3 0 01-3-3z M7 21l17 12 17-12" ${ST}/>`, pen: `<path d="M9 39l2-9 20-20 7 7-20 20z M27 14l7 7" ${ST}/>`,
    sync: `<path d="M38 18a15 15 0 00-27-3 M10 30a15 15 0 0027 3 M38 8v10H28 M10 40V30h10" ${ST}/>`, move: `<path d="M7 14a3 3 0 013-3h9l4 4h15a3 3 0 013 3v17a3 3 0 01-3 3H10a3 3 0 01-3-3z M20 26h10 M26 21l5 5-5 5" ${ST}/>`, filter: `<path d="M8 12h32 M14 24h20 M20 36h8" ${ST}/>`,
    menu: `<path d="M8 13h32M8 24h32M8 35h32" ${ST}/>`, close: `<path d="M13 13l22 22M35 13L13 35" ${ST}/>`, back: `<path d="M28 10L14 24l14 14" ${ST}/>`, more: `<circle cx="12" cy="24" r="2.5" fill="currentColor"/><circle cx="24" cy="24" r="2.5" fill="currentColor"/><circle cx="36" cy="24" r="2.5" fill="currentColor"/>`,
    pic: `<rect x="7" y="9" width="34" height="30" rx="4" ${ST}/><circle cx="17" cy="19" r="3.5" ${ST}/><path d="M8 34l10-10 8 8 5-5 10 10" ${ST}/>`, file: `<path d="M13 6h15l9 9v27H13z M28 6v9h9" ${ST}/>`, gear: `<circle cx="24" cy="24" r="6" ${ST}/><path d="M24 5v6M24 37v6M5 24h6M37 24h6M10.6 10.6l4.2 4.2M33.2 33.2l4.2 4.2M10.6 37.4l4.2-4.2M33.2 14.8l4.2-4.2" ${ST}/>`,
    plus: `<path d="M24 10v28M10 24h28" ${ST}/>`, search: `<circle cx="21" cy="21" r="12" ${ST}/><path d="M30 30l10 10" ${ST}/>`, b: `<path d="M15 10h11a7 7 0 010 14H15z M15 24h13a7 7 0 010 14H15z" ${ST}/>`, i: `<path d="M20 10h14 M14 38h14 M27 10l-6 28" ${ST}/>`, u: `<path d="M15 9v13a9 9 0 0018 0V9 M12 40h24" ${ST}/>`,
    ul: `<path d="M19 13h21M19 24h21M19 35h21" ${ST}/><circle cx="10" cy="13" r="2.5" fill="currentColor"/><circle cx="10" cy="24" r="2.5" fill="currentColor"/><circle cx="10" cy="35" r="2.5" fill="currentColor"/>`, ol: `<path d="M20 13h20M20 24h20M20 35h20 M8 9l3-2v10 M7 29h5l-5 7h5" ${ST}/>`,
    quote: `<path d="M10 34c0-8 3-14 9-17 M10 26h8v9h-8z M26 34c0-8 3-14 9-17 M26 26h8v9h-8z" ${ST}/>`, link: `<path d="M21 27a7 7 0 0010 0l6-6a7 7 0 00-10-10l-2 2 M27 21a7 7 0 00-10 0l-6 6a7 7 0 0010 10l2-2" ${ST}/>`, clear: `<path d="M12 10h22 M23 10l-6 28 M10 38l26-26" ${ST}/>`, s: `<path d="M33 14a9 6 0 00-18 0c0 9 18 4 18 13a9 6 0 01-18 0 M9 24h30" ${ST}/>`,
  };
  const ic = (k, s) => I(IC[k] || IC.folder, s);
  const FICON = { inbox: "inbox", sent: "sent", drafts: "drafts", archive: "archive", junk: "junk", trash: "trash" };
  const fileIcon = (f) => (/^image\//.test(f.type) ? "photos" : /pdf$/.test(f.type) || /\.pdf$/i.test(f.name) ? "pdf" : /\.(docx?|odt|rtf)$/i.test(f.name) ? "write" : /\.(xlsx?|csv|ods)$/i.test(f.name) ? "sheets" : /\.(pptx?|odp)$/i.test(f.name) ? "slides" : /^audio\//.test(f.type) ? "music" : /^video\//.test(f.type) ? "videos" : /zip/.test(f.type) ? "folder" : "notepad");
  const reSubj = (s, p) => (new RegExp("^(" + p + "|" + (p === "Re" ? "Re|AW|SV|Antw" : "Fw|Fwd|WG|TR") + "):", "i").test((s || "").trim()) ? s : p + ": " + (s || ""));
  // what an email shows: no scripts, no forms, no frames; pictures from the web only when allowed
  // emails can't run anything: the frame has no scripts and blocks everything from the web; this also takes out what shouldn't be there at all
  const clean = (h) => { const doc = new DOMParser().parseFromString(String(h || ""), "text/html");
    doc.querySelectorAll("script,noscript,template,iframe,object,embed,frame,frameset,applet,base,meta,link,portal").forEach((e) => e.remove());
    doc.querySelectorAll("*").forEach((e) => { for (const x of [...e.attributes]) { const n = x.name.toLowerCase(), v = x.value.replace(/[\s\u0000-\u001f]+/g, "").toLowerCase(); if (n.startsWith("on") || n === "srcdoc" || n === "formaction" || n === "ping" || (/^(href|src|action|xlink:href|background|poster|data)$/.test(n) && (v.startsWith("javascript:") || v.startsWith("vbscript:") || (v.startsWith("data:") && !v.startsWith("data:image/") || v.startsWith("data:image/svg"))))) e.removeAttribute(x.name); } });
    return [...doc.head.querySelectorAll("style")].map((s) => s.outerHTML).join("") + doc.body.innerHTML; };
  const textHtml = (t) => esc(t || "").replace(/(https?:\/\/[^\s<>"')]+[^\s<>"'.,;:!?)])/g, '<a href="$1">$1</a>').replace(/^(&gt;.*)$/gm, '<span class="q">$1</span>');
  // a small box to type into (a web address, a folder name)
  const askText = (host, title, text, value) => new Promise((done) => { const el = document.createElement("div"); el.className = "nx-ask";
    el.innerHTML = `<form class="nx-ask-card" role="dialog" aria-label="${esc(title)}"><b>${esc(title)}</b>${text ? `<p>${esc(text)}</p>` : ""}<input value="${esc(value)}" maxlength="500" aria-label="${esc(title)}" spellcheck="false"><div><button type="button" class="btn" data-x="1">Cancel</button><button type="submit" class="btn pri">OK</button></div></form>`;
    host.appendChild(el); const i = el.querySelector("input"), end = (v) => { el.remove(); done(v); }; el.querySelector("[data-x]").onclick = () => end(null); el.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); end(null); } });
    el.querySelector("form").onsubmit = (e) => { e.preventDefault(); end(i.value.trim()); }; setTimeout(() => { i.focus(); i.select(); }, 30); });
  const people = () => NX.data("mail-people", []) || [];
  const remember = (L) => { const P = people(); for (const a of L) { const x = P.find((p) => p.email.toLowerCase() === a.email.toLowerCase()); if (x) { x.n++; if (a.name) x.name = a.name; } else P.push({ name: a.name || "", email: a.email, n: 1 }); } NX.setData("mail-people", P.sort((a, b) => b.n - a.n).slice(0, 300)); };
  const suggest = (q) => { q = q.toLowerCase(); if (!q) return []; const L = [], seen = new Set();
    for (const c of NX.data("contacts", []) || []) { const name = [c.first, c.last].filter(Boolean).join(" "); for (const e of (c.emails && c.emails.length ? c.emails.map((x) => x.v) : [c.email]).filter(Boolean)) if ((name + " " + e).toLowerCase().includes(q) && !seen.has(e.toLowerCase())) { seen.add(e.toLowerCase()); L.push({ name, email: e }); } }
    for (const p of people()) if ((p.name + " " + p.email).toLowerCase().includes(q) && !seen.has(p.email.toLowerCase())) { seen.add(p.email.toLowerCase()); L.push(p); } return L.slice(0, 7); };
  const parseAddr = (s) => { s = s.trim().replace(/^[,;]+|[,;]+$/g, ""); const m = /^(.*?)\s*<([^>]+)>$/.exec(s); return m ? { name: m[1].replace(/^"|"$/g, "").trim(), email: m[2].trim() } : { name: "", email: s }; };

  // new mail while Mail is closed or in the back: a notification that opens it
  NX.mailEvent = (d) => { if (!NX.me || !d || !d.fresh || !d.fresh.length) return; const f = d.fresh[d.fresh.length - 1], n = d.fresh.length;
    document.dispatchEvent(new CustomEvent("nx:mail", { detail: d }));
    const w = NX.wins && NX.wins.get && NX.wins.get("mail"); if (w && w.el && w.el.classList.contains("active") && document.hasFocus()) return;
    NX.toast(n > 1 ? n + " new emails. The newest is from " + f.from + ": " + (f.subject || "(no subject)") : "New email from " + f.from + ": " + (f.subject || "(no subject)"), () => NX.open("mail", { show: { id: d.id, uid: f.uid } })); };

  // 5.0.6: Send later. A draft with sendAt goes out by itself at that time while Nebulux OS is on; if the computer was off then,
  // it goes out soon after the next start. One that can't be sent becomes a plain draft again, and you're told.
  const payloadOf = (d) => ({ id: d.acct, to: d.to, cc: d.cc, bcc: d.bcc, subject: d.subject, html: d.html, files: d.files, inReplyTo: d.inReplyTo, references: d.references, replyTo: d.replyTo, fwd: d.fwd && !d.fwd.none ? { folder: d.fwd.folder, uid: d.fwd.uid, files: d.fwd.files } : null });
  const sendWhen = (t) => new Date(t).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  let laterBusy = false;
  NX.mailLaterTick = async () => { if (laterBusy || !NX.me) return 0; const editing = NX.mailEditing ? NX.mailEditing() : null, due = drafts().filter((x) => x.sendAt && x.sendAt <= Date.now() && x.id !== editing); if (!due.length) return 0; laterBusy = true; let n = 0;
    try { for (const d of due) { try { await NX.api("POST", "/mail/send", payloadOf(d)); n++; setDrafts(drafts().filter((x) => x.id !== d.id)); remember([...(d.to || []), ...(d.cc || []), ...(d.bcc || [])]); NX.toast("Sent the email you scheduled: " + (d.subject || "(no subject)"), () => NX.open("mail")); }
      catch (e) { setDrafts(drafts().map((x) => (x.id === d.id ? Object.assign({}, x, { sendAt: 0 }) : x))); NX.toast("A scheduled email wasn't sent: " + e.message + " It's kept in Drafts.", () => NX.open("mail", { draft: d.id })); } }
      document.dispatchEvent(new CustomEvent("nx:mail-later")); } finally { laterBusy = false; } return n; };
  // 5.0.6: Snooze. A snoozed email hides from its folder until the time you pick, then comes back unread with a note.
  const snz = () => NX.data("mail-snooze", []) || [], setSnz = (L) => NX.setData("mail-snooze", L.slice(-300));
  NX.mailSnoozeTick = async () => { if (!NX.me) return 0; const due = snz().filter((x) => x.until <= Date.now()); if (!due.length) return 0; setSnz(snz().filter((x) => x.until > Date.now())); let n = 0;
    for (const x of due) { try { await NX.api("POST", "/mail/flag", { id: x.acct, folder: x.folder, uids: [x.uid], flag: "seen", on: false }); n++; NX.toast("Back from snooze: " + (x.from ? x.from + ": " : "") + (x.subject || "(no subject)"), () => NX.open("mail", { show: { id: x.acct, uid: x.uid, folder: x.folder } })); } catch (e) { /* the email is gone */ } }
    document.dispatchEvent(new CustomEvent("nx:mail-later", { detail: { snooze: due } })); return n; };
  const tick = () => { NX.mailLaterTick().catch(() => {}); NX.mailSnoozeTick().catch(() => {}); };
  setInterval(tick, 30000); setTimeout(tick, 8000);
  // a date and time that hasn't come yet
  const pickWhen = (host, title, text, okText) => new Promise((done) => { const el = document.createElement("div"); el.className = "nx-ask"; const t0 = new Date(Date.now() + 3600000), pad = (n) => String(n).padStart(2, "0"), v = (x) => x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate()) + "T" + pad(x.getHours()) + ":" + pad(x.getMinutes());
    el.innerHTML = `<form class="nx-ask-card ml-when" role="dialog" aria-label="${esc(title)}"><b>${esc(title)}</b><p>${esc(text)}</p><input type="datetime-local" required value="${v(t0)}" min="${v(new Date())}" aria-label="Date and time"><p class="ml-msg" role="alert"></p><div><button type="button" class="btn" data-x="1">Cancel</button><button type="submit" class="btn pri">${esc(okText)}</button></div></form>`;
    host.appendChild(el); const i = el.querySelector("input"), end = (x) => { el.remove(); done(x); }; el.querySelector("[data-x]").onclick = () => end(null); el.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); end(null); } });
    el.querySelector("form").onsubmit = (e) => { e.preventDefault(); const t = new Date(i.value).getTime(); if (!isFinite(t) || t < Date.now() + 30000) { el.querySelector(".ml-msg").textContent = "Pick a time that hasn't come yet."; return; } end(t); }; setTimeout(() => i.focus(), 30); });
  // when a snoozed email comes back: in a few hours, tomorrow, this weekend, next week
  const snoozeChoices = (now) => { now = now || new Date(); const at = (dd, h) => { const x = new Date(now); x.setDate(x.getDate() + dd); x.setHours(h, 0, 0, 0); return +x; }, L = [], h3 = new Date(now); h3.setHours(h3.getHours() + 3, 0, 0, 0);
    if (h3.getDate() === now.getDate()) L.push(["Later today", +h3]); L.push(["Tomorrow", at(1, 8)]); const wd = now.getDay(); if (wd >= 1 && wd <= 4) L.push(["This weekend", at(6 - wd, 8)]);
    L.push(["Next week", at(((8 - wd) % 7) || 7, 8)]); return L; };
  NX.mailSnoozeChoices = snoozeChoices;
  // the times to pick from, like Outlook: later today, tomorrow morning and afternoon, Monday morning
  const laterChoices = (now) => { now = now || new Date(); const at = (dd, h) => { const x = new Date(now); x.setDate(x.getDate() + dd); x.setHours(h, 0, 0, 0); return +x; }, L = [];
    if (now.getHours() < 17) L.push(["This evening", at(0, 18)]); L.push(["Tomorrow morning", at(1, 8)], ["Tomorrow afternoon", at(1, 13)]);
    const toMon = ((8 - now.getDay()) % 7) || 7; if (toMon > 1) L.push(["Monday morning", at(toMon, 8)]); return L; };
  NX.mailLaterChoices = laterChoices;

  NX.apps.mail = { name: "Mail", icon: "mail", builtIn: true, category: "Productivity", size: "2 MB", w: 1180, h: 720, minW: 360, minH: 420,
    desc: "Your email from Gmail, Yahoo, iCloud and more, in one app. Pictures from the web wait until you say so, and drafts are kept as you type.",
    open(body, win, o) {
      body.classList.add("ml");
      if (!NX.native) { body.innerHTML = `<div class="ml-none">${ic("mail", 54)}<h2>Mail works on a Nebulux OS computer</h2><p>Here in the browser, open your email on the web instead.</p><div class="ml-row"><button class="ml-btn pri" data-w="gmail">Gmail</button><button class="ml-btn" data-w="outlook">Outlook</button></div></div>`;
        body.onclick = (e) => { const b = e.target.closest("[data-w]"); if (b) NX.open(b.dataset.w); }; return; }
      let views = 0, accts = [], presets = {}, fold = {}, cur = null, list = [], more = false, page = 0, q = "", filter = "all", sel = new Set(), open = null, anchor = null, cmp = null, loading = 0, alive = true;
      const cache = new Map(), key = (id, f, u) => id + "|" + f + "|" + u;
      body.innerHTML = `<nav class="ml-nav" aria-label="Folders"><button class="ml-new" data-a="new">${ic("pen", 17)}<span>New mail</span></button><div class="ml-accs"></div><div class="ml-navb"><button data-a="add">${ic("plus", 16)}<span>Add account</span></button><button data-a="set">${ic("gear", 16)}<span>Settings</span></button></div></nav>
        <section class="ml-mid"><div class="ml-top"><button class="ml-ib ml-hb" data-a="nav" title="Folders" aria-label="Folders">${ic("menu")}</button><label class="ml-q">${ic("search", 15)}<input type="search" placeholder="Search mail" aria-label="Search mail" spellcheck="false"></label><button class="ml-ib" data-a="sync" title="Get new mail (F5)" aria-label="Get new mail">${ic("sync")}</button><button class="ml-ib" data-a="filter" title="Filter" aria-label="Filter">${ic("filter")}</button></div>
          <div class="ml-head"><b class="ml-ft"></b><span class="ml-cnt"></span></div><div class="ml-list" role="listbox" aria-label="Messages" tabindex="0" aria-multiselectable="true"></div></section>
        <section class="ml-read" aria-label="Reading pane"></section>`;
      const $ = (s) => body.querySelector(s), nav = $(".ml-accs"), box = $(".ml-list"), pane = $(".ml-read"), qi = $(".ml-q input");
      const ro = new ResizeObserver(() => { const w = body.clientWidth; body.classList.toggle("slim", w < 980); body.classList.toggle("one", w < 720); }); ro.observe(body);
      const err = (e) => NX.toast(e && e.message ? e.message : String(e));
      const acc = (id) => accts.find((a) => a.id === id);
      const fOf = (id, p) => (fold[id] || []).find((f) => f.path === p);

      /* ----- folders ----- */
      const drawNav = () => {
        if (!accts.length) { nav.innerHTML = ""; return; }
        nav.innerHTML = accts.map((a) => { const F = fold[a.id], dn = drafts().filter((d) => d.acct === a.id).length;
          return `<div class="ml-acc${a.closed ? " shut" : ""}" data-acc="${a.id}"><button class="ml-ah" data-tog="${a.id}" title="${esc(a.email)}"><i style="background:${esc(a.color || colorOf(a.email))}">${esc(ini(a))}</i><span><b>${esc(a.name)}</b><small>${esc(a.email)}</small></span></button>
            <div class="ml-fl" role="group">${F ? F.map((f) => `<button class="ml-f${cur && cur.id === a.id && cur.folder === f.path && !q ? " on" : ""}" data-id="${a.id}" data-f="${esc(f.path)}" style="--d:${Math.min(3, f.depth || 0)}">${ic(FICON[f.special] || "folder", 17)}<span>${esc(f.name)}</span>${f.special === "drafts" && dn ? `<b class="dr">${dn}</b>` : f.unread && f.special !== "sent" && f.special !== "trash" ? `<b>${f.unread}</b>` : ""}</button>`).join("") : `<div class="ml-wait">Loading folders...</div>`}
            ${F ? `<button class="ml-f ml-nf" data-nf="${a.id}">${ic("plus", 15)}<span>New folder</span></button>` : ""}</div></div>`; }).join("");
      };
      const moved = new Map(), hid = (id, folder, uid) => id + "|" + folder + "|" + uid, still = (id, folder, L) => L.filter((m) => !((moved.get(hid(id, folder, m.uid)) || 0) > Date.now())); // what was just moved or deleted here
      const loadFolders = async (id) => { try { fold[id] = (await NX.api("POST", "/mail/folders", { id })).folders; } catch (e) { fold[id] = fold[id] || [{ path: "INBOX", name: "Inbox", special: "inbox", depth: 0 }]; if (alive) noteErr(e); } drawNav(); };
      const noteErr = (e) => { const m = $(".ml-head .ml-cnt"); if (m) m.textContent = ""; NX.toast(e.message); };

      /* ----- the list ----- */
      const drawList = () => {
        const Z = cur ? snz().filter((x) => x.acct === cur.id && x.folder === cur.folder && x.until > Date.now()) : [], zz = new Set(Z.map((x) => x.uid));
        const L = list.filter((m) => !zz.has(m.uid) && (filter === "all" || (filter === "unread" ? !m.seen : m.flagged))), d = set(); let g = "", h = "";
        const F = cur && fOf(cur.id, cur.folder), sp = F ? F.special : "", local = sp === "drafts" ? drafts().filter((x) => x.acct === cur.id) : [];
        if (local.length && !q) { h += `<h6 class="ml-g">On this computer</h6>` + local.map((x) => `<div class="ml-m draft" role="option" data-draft="${x.id}" tabindex="-1"><i class="ml-av" style="background:${colorOf(x.to && x.to[0] ? x.to[0].email : "")}">${ic("drafts", 16)}</i><div class="ml-mt"><div class="ml-m1"><b>${esc((x.to || []).map(who).join(", ") || "(no one yet)")}</b><time>${esc(when(x.at))}</time></div><div class="ml-m2">${x.sendAt ? `<span class="dr later">Sends ${esc(sendWhen(x.sendAt))}</span>` : `<span class="dr">Draft</span>`} ${esc(x.subject || "(no subject)")}</div><div class="ml-m3">${esc(NX.fs && x.text ? x.text.slice(0, 120) : "")}</div></div></div>`).join(""); }
        for (const m of L) { const gg = groupOf(m.date); if (gg !== g && !q) { g = gg; h += `<h6 class="ml-g">${esc(g)}</h6>`; }
          const person = sp === "sent" || sp === "drafts" ? m.to[0] || m.from : m.from, ppl = sp === "sent" || sp === "drafts" ? m.to.map(who).join(", ") : who(m.from);
          h += `<div class="ml-m${m.seen ? "" : " new"}${sel.has(m.uid) ? " on" : ""}${m.flagged ? " flg" : ""}" role="option" aria-selected="${sel.has(m.uid)}" data-uid="${m.uid}" draggable="true" tabindex="-1">
            <i class="ml-av" style="background:${colorOf(person && person.email)}">${esc(ini(person))}</i><div class="ml-mt"><div class="ml-m1"><b>${esc(ppl || "(no sender)")}</b>${m.answered ? `<span class="ml-ans" title="Replied">${ic("reply", 13)}</span>` : ""}${m.files ? `<span title="Has attachments">${ic("attach", 13)}</span>` : ""}<time title="${esc(longWhen(m.date))}">${esc(when(m.date))}</time></div>
            <div class="ml-m2">${esc(m.subject || "(no subject)")}</div>${d.preview && m.preview ? `<div class="ml-m3">${esc(m.preview)}</div>` : ""}</div>
            <div class="ml-mq"><button data-q="del" title="Delete" aria-label="Delete">${ic("trash", 15)}</button><button data-q="flag" title="${m.flagged ? "Take the flag off" : "Flag"}" aria-label="Flag" class="${m.flagged ? "on" : ""}">${ic("flag", 15)}</button><button data-q="seen" title="${m.seen ? "Mark as unread" : "Mark as read"}" aria-label="${m.seen ? "Mark as unread" : "Mark as read"}">${ic(m.seen ? "mail" : "open", 15)}</button></div></div>`; }
        if (!L.length && !local.length) h = `<div class="ml-empty">${ic(q ? "search" : "inbox", 40)}<p>${loading ? "Loading..." : q ? "Nothing found for " + esc(q) + "." : filter !== "all" ? "Nothing " + (filter === "unread" ? "unread" : "flagged") + " here." : "Nothing here."}</p></div>`;
        if (more && !q && filter === "all") h += `<button class="ml-more" data-a="more">Show older mail</button>`;
        if (Z.length && !q) h += `<h6 class="ml-g">Snoozed</h6>` + Z.sort((a, b) => a.until - b.until).map((x) => `<div class="ml-zz" data-zz="${x.uid}">${ic("clock", 15)}<span><b>${esc(x.from || "")}</b> ${esc(x.subject || "(no subject)")}<small>Back ${esc(sendWhen(x.until))}</small></span><button class="ml-lnk" data-unsnooze="${x.uid}">Bring it back now</button></div>`).join("");
        box.innerHTML = h; body.classList.toggle("dense", !!d.dense);
        $(".ml-ft").textContent = q ? "Search results" : F ? F.name : cur ? "Inbox" : ""; $(".ml-cnt").textContent = filter !== "all" ? (filter === "unread" ? "Unread" : "Flagged") : F && F.unread && !q ? F.unread + " unread" : "";
      };
      const pickFolder = async (id, folder, keepOpen) => {
        cur = { id, folder }; q = ""; qi.value = ""; list = []; page = 0; more = false; sel.clear(); if (!keepOpen) { open = null; if (!cmp) showEmpty(); } body.classList.remove("navo"); drawNav();
        const k = "mail-cache-" + id; if (folder === "INBOX") { const c = NX.data(k, null); if (c && c.list) list = c.list; } loading++; drawList();
        try { const r = await NX.api("POST", "/mail/list", { id, folder, page: 0 }); if (!cur || cur.id !== id || cur.folder !== folder) return; list = still(id, folder, r.messages); more = r.more; if (folder === "INBOX") NX.setData(k, { at: Date.now(), list: list.slice(0, 50) }); }
        catch (e) { if (cur && cur.id === id) { box.innerHTML = `<div class="ml-empty">${ic("mail", 40)}<p>${esc(e.message)}</p><button class="ml-btn" data-a="sync">Try again</button></div>`; } loading--; return; }
        loading--; drawList();
      };
      const refresh = async () => { if (!cur) return; const id = cur.id, folder = cur.folder; $(".ml-top [data-a=sync]").classList.add("spin");
        try { const r = await NX.api("POST", "/mail/list", { id, folder, page: 0 }); if (cur && cur.id === id && cur.folder === folder && !q) { const keep = page > 0 ? list.filter((m) => !r.messages.some((x) => x.uid === m.uid) && m.uid < Math.min(...r.messages.map((x) => x.uid))) : []; list = still(id, folder, [...r.messages, ...keep]); if (!page) more = r.more; drawList(); if (folder === "INBOX") NX.setData("mail-cache-" + id, { at: Date.now(), list: list.slice(0, 50) }); } loadFolders(id); }
        catch (e) { err(e); } finally { const b = $(".ml-top [data-a=sync]"); if (b) b.classList.remove("spin"); } };
      const search = async (text) => { q = text.trim(); if (!q) return pickFolder(cur.id, cur.folder); loading++; list = []; drawList();
        try { const r = await NX.api("POST", "/mail/search", { id: cur.id, folder: cur.folder, q }); if (q === text.trim()) list = r.messages; } catch (e) { err(e); } loading--; drawList(); };

      /* ----- reading ----- */
      const showEmpty = () => { views++; pane.innerHTML = accts.length ? `<div class="ml-none">${ic("open", 54)}<p>Pick a message to read it</p></div>` : ""; body.classList.remove("reading"); };
      const msgOf = (uid) => list.find((m) => m.uid === uid);
      const read = async (uid) => {
        if (cmp && !(await leaveCompose())) return; open = uid; const id = cur.id, folder = cur.folder, m = msgOf(uid); body.classList.add("reading");
        pane.innerHTML = `<div class="ml-none"><p>Opening...</p></div>`; const v = ++views;
        let r = cache.get(key(id, folder, uid)); try { if (!r) { r = await NX.api("POST", "/mail/read", { id, folder, uid }); cache.set(key(id, folder, uid), r); } } catch (e) { if (open === uid && v === views) pane.innerHTML = `<div class="ml-none">${ic("mail", 40)}<p>${esc(e.message)}</p></div>`; return; }
        if (v !== views || open !== uid || !cur || cur.id !== id) return;
        if (m && !m.seen) { m.seen = true; const F = fOf(id, folder); if (F && F.unread) F.unread--; drawNav(); drawList(); }
        show(r, m || { uid });
      };
      const show = (r, m) => {
        const s = set(), trusted = s.pics === "all" || s.trust.includes((r.from.email || "").toLowerCase()), F = cur && fOf(cur.id, cur.folder), sp = F ? F.special : "";
        const ppl = (L) => L.map((a) => `<span title="${esc(a.email)}">${esc(a.name || a.email)}</span>`).join(", ");
        const unsub = /<(https:[^>]+)>/.exec(r.unsubscribe || "");
        pane.innerHTML = `<div class="ml-rt" role="toolbar" aria-label="Message"><button class="ml-ib ml-bk" data-r="back" title="Back" aria-label="Back">${ic("back")}</button>${sp === "drafts" ? `<button class="ml-tb pri" data-r="edit">${ic("pen", 16)}<span>Keep writing</span></button>` : `<button class="ml-tb" data-r="reply">${ic("reply", 16)}<span>Reply</span></button><button class="ml-tb" data-r="all">${ic("replyall", 16)}<span>Reply all</span></button><button class="ml-tb" data-r="fwd">${ic("forward", 16)}<span>Forward</span></button>`}<i class="ml-sep"></i>
          ${sp !== "archive" ? `<button class="ml-tb" data-r="archive" title="Archive">${ic("archive", 16)}<span>Archive</span></button>` : ""}<button class="ml-tb" data-r="del" title="Delete">${ic("trash", 16)}<span>Delete</span></button><button class="ml-tb" data-r="move" title="Move to a folder">${ic("move", 16)}<span>Move</span></button><button class="ml-tb" data-r="snooze" title="Snooze: hide it until later">${ic("clock", 16)}<span>Snooze</span></button><button class="ml-tb${m.flagged ? " on" : ""}" data-r="flag" title="${m.flagged ? "Take the flag off" : "Flag"}">${ic("flag", 16)}<span>${m.flagged ? "Flagged" : "Flag"}</span></button><button class="ml-tb" data-r="more" title="More" aria-label="More">${ic("more", 16)}</button></div>
          <div class="ml-rs"><h2 class="ml-subj">${esc(r.subject || "(no subject)")}</h2>
          <div class="ml-from"><i class="ml-av big" style="background:${colorOf(r.from.email)}">${esc(ini(r.from))}</i><div><div class="ml-fn"><b>${esc(r.from.name || r.from.email)}</b>${r.from.name ? `<span>&lt;${esc(r.from.email)}&gt;</span>` : ""}</div><div class="ml-to">To: ${ppl(r.to) || "(no one)"}${r.cc.length ? `<br>Cc: ${ppl(r.cc)}` : ""}</div></div><time>${esc(longWhen(r.date))}</time></div>
          ${unsub ? `<div class="ml-bar"><span>This is from a mailing list.</span><button class="ml-lnk" data-r="unsub">Unsubscribe</button></div>` : ""}
          <div class="ml-bar pics" hidden>${ic("pic", 16)}<span>Pictures from the web are hidden, so senders can't tell when you read this.</span><button class="ml-lnk" data-r="pics">Show pictures</button><button class="ml-lnk" data-r="trust">Always from ${esc(r.from.email)}</button></div>
          ${r.files.length ? `<div class="ml-files">${r.files.map((f) => `<div class="ml-file" data-part="${esc(f.part)}" title="${esc(f.name)}">${NX.icon(fileIcon(f), 26)}<span><b>${esc(f.name)}</b><small>${size(f.size || 0)}</small></span><button data-fa="open" title="Open" aria-label="Open ${esc(f.name)}">${ic("open", 15)}</button><button data-fa="save" title="Save to Downloads" aria-label="Save ${esc(f.name)}">${NX.icon("download", 15)}</button></div>`).join("")}${r.files.length > 1 ? `<button class="ml-lnk" data-fa="all">Save all ${r.files.length} to Downloads</button>` : ""}</div>` : ""}
          <div class="ml-paper${r.html ? "" : " txt"}"><iframe class="ml-body" sandbox="allow-same-origin" title="Message" referrerpolicy="no-referrer"></iframe></div></div>`;
        const fr = pane.querySelector(".ml-body"), pics = trusted, remote = r.html && /<img[^>]+src\s*=\s*["']?https?:|url\(\s*["']?https?:|background\s*=\s*["']?https?:/i.test(r.html);
        if (remote && !pics) pane.querySelector(".ml-bar.pics").hidden = false;
        const fill = (allow) => {
          const csp = `default-src 'none'; img-src data: ${allow ? "https: http:" : ""}; style-src 'unsafe-inline' ${allow ? "https:" : ""}; font-src data: ${allow ? "https:" : ""}; form-action 'none'`;
          const dark = !r.html && document.documentElement.dataset.theme !== "light";
          fr.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><style>html,body{margin:0}body{font:14.5px/1.55 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:${dark ? "#e6e6ea" : "#1b1b1f"};background:transparent;padding:2px 2px 14px;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}a{color:${dark ? "#8ab4ff" : "#2563eb"}}pre.t{white-space:pre-wrap;font:inherit;margin:0}.q{color:${dark ? "#a0a0b0" : "#6b6b78"}}blockquote{margin:0 0 0 4px;padding-left:12px;border-left:3px solid #c7c7d1;color:#555}</style></head><body>${r.html ? clean(r.html) : `<pre class="t">${textHtml(r.text)}</pre>`}</body></html>`;
        };
        fr.onload = () => { const d = fr.contentDocument; if (!d) return; const fit = () => { fr.style.height = Math.max(60, d.documentElement.scrollHeight + 4) + "px"; }; fit(); d.querySelectorAll("img").forEach((i) => i.addEventListener("load", fit)); setTimeout(fit, 400);
          d.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a[href]"); if (!a) return; e.preventDefault(); const u = a.getAttribute("href") || ""; if (/^mailto:/i.test(u)) return compose(mailto(u)); if (/^https?:\/\//i.test(u)) NX.open("google", { url: u }); });
          d.addEventListener("keydown", (e) => keys(e)); };
        fill(pics);
        pane.onclick = async (e) => { const b = e.target.closest("[data-r],[data-fa]"); if (!b) return; const k = b.dataset.r;
          if (k === "pics") { fill(true); b.closest(".ml-bar").hidden = true; } else if (k === "trust") { setSet({ trust: [...set().trust, (r.from.email || "").toLowerCase()] }); fill(true); b.closest(".ml-bar").hidden = true; NX.toast("Pictures from " + r.from.email + " will always show."); }
          else if (k === "unsub") NX.open("google", { url: unsub[1] });
          else if (k === "back") { open = null; body.classList.remove("reading"); }
          else if (k === "reply" || k === "all" || k === "fwd") compose(answer(r, m, k));
          else if (k === "edit") compose({ to: r.to, cc: r.cc, subject: r.subject, html: r.html ? clean(r.html) : textHtml(r.text) });
          else if (k === "archive") act("archive", [m.uid]); else if (k === "del") act("del", [m.uid]); else if (k === "flag") act("flag", [m.uid]);
          else if (k === "move") moveMenu([m.uid], b); else if (k === "snooze") snoozeMenu([m.uid], b); else if (k === "more") { const x = b.getBoundingClientRect(); NX.menu(x.left, x.bottom + 4, [[m.seen === false ? "Mark as read" : "Mark as unread", () => act("seen", [m.uid])], ["Move to Junk", () => act("junk", [m.uid])], ["Print", () => { try { fr.contentWindow.print(); } catch (er) { NX.toast("Can't print this one."); } }], ["Save the whole email", () => saveEml(m.uid)]]); }
          else if (b.dataset.fa) { const part = b.dataset.fa === "all" ? "all" : b.closest("[data-part]").dataset.part; try { const s = await NX.api("POST", "/mail/save", { id: cur.id, folder: cur.folder, uid: m.uid, part }); NX.filesChanged && NX.filesChanged();
            if (b.dataset.fa === "open") NX.openFile({ path: s.path, name: NX.fs.base(s.path) }); else NX.toast(s.paths.length > 1 ? "Saved " + s.paths.length + " files in Downloads." : "Saved " + NX.fs.base(s.path) + " in Downloads.", () => NX.open("files", { path: s.path.replace(/\/[^/]*$/, "") })); } catch (er) { err(er); } } };
      };
      const saveEml = async () => NX.toast("Open an attachment to save it, or use Print to keep a copy.");
      const mailto = (u) => { const [a, qs] = u.replace(/^mailto:/i, "").split("?"), p = new URLSearchParams(qs || ""); const L = (s) => decodeURIComponent(s || "").split(/[,;]/).map((x) => x.trim()).filter(Boolean).map(parseAddr);
        return { to: L(a), cc: L(p.get("cc")), subject: p.get("subject") || "", html: esc(p.get("body") || "").replace(/\n/g, "<br>") }; };
      const answer = (r, m, k) => { const a = acc(cur.id), me = a ? a.email.toLowerCase() : "";
        const head = `<br><br>${sig(a)}<hr><div class="ml-qh"><b>From:</b> ${esc(r.from.name ? r.from.name + " <" + r.from.email + ">" : r.from.email)}<br><b>Sent:</b> ${esc(longWhen(r.date))}<br><b>To:</b> ${esc(r.to.map((x) => x.name || x.email).join("; "))}${r.cc.length ? `<br><b>Cc:</b> ${esc(r.cc.map((x) => x.name || x.email).join("; "))}` : ""}<br><b>Subject:</b> ${esc(r.subject)}</div><br><blockquote>${r.html ? clean(r.html).replace(/<\/?(html|head|body)[^>]*>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "") : textHtml(r.text)}</blockquote>`;
        if (k === "fwd") return { to: [], subject: reSubj(r.subject, "Fw"), html: head, fwd: { folder: cur.folder, uid: m.uid, files: r.files.map((f) => f.name) } };
        const to = [r.replyTo || r.from], cc = k === "all" ? [...r.to, ...r.cc].filter((x) => x.email.toLowerCase() !== me && !to.some((t) => t.email.toLowerCase() === x.email.toLowerCase())) : [];
        return { to, cc, subject: reSubj(r.subject, "Re"), html: head, inReplyTo: r.messageId, references: r.references, replyTo: { folder: cur.folder, uid: m.uid } }; };
      const sig = (a) => (a && a.sig ? `<div class="ml-sig">${esc(a.sig).replace(/\n/g, "<br>")}</div>` : "");

      /* ----- acting on messages ----- */
      const act = async (k, uids) => { if (!cur || !uids.length) return; const id = cur.id, folder = cur.folder, M = uids.map(msgOf).filter(Boolean);
        try {
          if (k === "flag") { const on = !M.every((m) => m.flagged); M.forEach((m) => (m.flagged = on)); drawList(); if (open && uids.includes(open)) { const b = pane.querySelector("[data-r=flag]"); if (b) { b.classList.toggle("on", on); b.querySelector("span").textContent = on ? "Flagged" : "Flag"; } } await NX.api("POST", "/mail/flag", { id, folder, uids, flag: "flagged", on }); return; }
          if (k === "seen" || k === "read" || k === "unread") { const on = k === "read" ? true : k === "unread" ? false : !M.every((m) => m.seen); M.forEach((m) => (m.seen = on)); drawList(); await NX.api("POST", "/mail/flag", { id, folder, uids, flag: "seen", on }); loadFolders(id); return; }
          const gone = () => { const i = list.findIndex((m) => m.uid === uids[0]); for (const u of uids) moved.set(hid(id, folder, u), Date.now() + 60000); list = list.filter((m) => !uids.includes(m.uid)); sel.clear(); if (open && uids.includes(open)) { const nx = list[Math.min(i, list.length - 1)]; if (nx && !body.classList.contains("one")) { sel.add(nx.uid); read(nx.uid); } else { open = null; showEmpty(); } } drawList(); };
          if (k === "del") { gone(); const r = await NX.api("POST", "/mail/delete", { id, folder, uids }); NX.toast(r.gone ? (uids.length > 1 ? uids.length + " messages deleted for good." : "Deleted for good.") : (uids.length > 1 ? uids.length + " messages moved to Trash." : "Moved to Trash.")); }
          else { const to = k === "archive" ? "archive" : k === "junk" ? "junk" : k; gone(); const r = await NX.api("POST", "/mail/move", { id, folder, uids, to }); NX.toast((uids.length > 1 ? uids.length + " messages moved to " : "Moved to ") + (k === "archive" ? "Archive" : k === "junk" ? "Junk" : (fOf(id, r.to) || { name: r.to }).name) + "."); }
          loadFolders(id);
        } catch (e) { for (const u of uids) moved.delete(hid(id, folder, u)); err(e); refresh(); } };
      const snooze = (uids, t) => { if (!cur) return; const id = cur.id, folder = cur.folder, M = uids.map(msgOf).filter(Boolean); if (!M.length) return;
        setSnz([...snz().filter((x) => !(x.acct === id && x.folder === folder && uids.includes(x.uid))), ...M.map((m) => ({ acct: id, folder, uid: m.uid, until: t, subject: m.subject || "", from: who(m.from) }))]);
        sel.clear(); if (open && uids.includes(open)) { open = null; body.classList.remove("reading"); showEmpty(); } drawList(); NX.toast((M.length > 1 ? M.length + " emails snoozed" : "Snoozed") + " until " + sendWhen(t) + "."); };
      const snoozeMenu = (uids, anchorEl) => { const x = anchorEl.getBoundingClientRect(); NX.menu(x.left, x.bottom + 4, [...snoozeChoices().map(([n, t]) => [n + ", " + sendWhen(t), () => snooze(uids, t), "clock"]), ["", null], ["Pick a date and time...", async () => { const t = await pickWhen(body, "Snooze until", "It hides from this folder until then, and comes back unread.", "Snooze"); if (t) snooze(uids, t); }, "calendar"]]); };
      const moveMenu = (uids, anchorEl) => { const F = (fold[cur.id] || []).filter((f) => f.path !== cur.folder && f.special !== "drafts"), x = anchorEl.getBoundingClientRect(); NX.menu(x.left, x.bottom + 4, F.map((f) => [f.name, () => act(f.path, uids)])); };

      /* ----- writing ----- */
      const leaveCompose = async () => { if (!cmp) return true; cmp.saveNow(); cmp = null; return true; };
      const compose = async (p) => {
        if (!accts.length) return addAccount(); p = p || {}; if (cmp) cmp.saveNow();
        const d = p.draft || { id: "d" + Date.now().toString(36), acct: p.acct || (cur && cur.id) || accts[0].id, to: p.to || [], cc: p.cc || [], bcc: p.bcc || [], subject: p.subject || "", html: p.html != null ? p.html : "<br>" + sig(acc((cur && cur.id) || accts[0].id)), files: p.files || [], fwd: p.fwd || null, inReplyTo: p.inReplyTo || "", references: p.references || "", replyTo: p.replyTo || null };
        open = null; views++; body.classList.add("reading"); body.classList.remove("navo");
        pane.innerHTML = `<form class="ml-cmp" autocomplete="off"><div class="ml-rt"><button class="ml-ib ml-bk" type="button" data-c="close" title="Back" aria-label="Back">${ic("back")}</button><button class="ml-send" type="submit">${ic("sent", 16)}<span>Send</span></button><button class="ml-tb" type="button" data-c="sendat" title="Send later" aria-label="Send later">${ic("clock", 16)}<span>Send later</span></button><button class="ml-tb" type="button" data-c="attach">${ic("attach", 16)}<span>Attach</span></button><button class="ml-tb" type="button" data-c="discard">${ic("trash", 16)}<span>Discard</span></button><span class="ml-saved" aria-live="polite"></span></div>
          <div class="ml-later" ${d.sendAt ? "" : "hidden"}>${ic("clock", 16)}<span>Sends by itself ${d.sendAt ? esc(sendWhen(d.sendAt)) : ""}.</span><button type="button" class="ml-lnk" data-c="unlater">Don't send it later</button></div>
          <div class="ml-cs">${accts.length > 1 ? `<div class="ml-cf"><label>From</label><select data-k="acct" aria-label="From">${accts.map((a) => `<option value="${a.id}"${a.id === d.acct ? " selected" : ""}>${esc(a.name)} (${esc(a.email)})</option>`).join("")}</select></div>` : ""}
          ${["to", "cc", "bcc"].map((k) => `<div class="ml-cf" data-row="${k}"${k !== "to" && !d[k].length ? " hidden" : ""}><label for="ml-${k}-${d.id}">${k === "to" ? "To" : k === "cc" ? "Cc" : "Bcc"}</label><div class="ml-chips" data-k="${k}"><input id="ml-${k}-${d.id}" type="text" aria-label="${k === "to" ? "To" : k === "cc" ? "Cc" : "Bcc"}" spellcheck="false"></div>${k === "to" ? `<button type="button" class="ml-lnk" data-c="ccbcc">Cc and Bcc</button>` : ""}</div>`).join("")}
          <input class="ml-sj" type="text" placeholder="Add a subject" aria-label="Subject" maxlength="400" value="${esc(d.subject)}">
          <div class="ml-fmt" role="toolbar" aria-label="Formatting">${[["bold", "b", "Bold (Ctrl+B)"], ["italic", "i", "Italic (Ctrl+I)"], ["underline", "u", "Underline (Ctrl+U)"], ["strikeThrough", "s", "Strikethrough"], ["insertUnorderedList", "ul", "Bullets"], ["insertOrderedList", "ol", "Numbering"], ["quote", "quote", "Quote"], ["link", "link", "Link (Ctrl+K)"], ["removeFormat", "clear", "Clear formatting"]].map(([c, k, t]) => `<button type="button" data-x="${c}" title="${t}" aria-label="${t}">${ic(k, 16)}</button>`).join("")}<select data-x="size" aria-label="Text size"><option value="">Size</option><option value="2">Small</option><option value="3">Normal</option><option value="5">Large</option><option value="6">Huge</option></select><input type="color" data-x="color" value="#2563eb" title="Text color" aria-label="Text color"></div>
          <div class="ml-files ml-att"></div>
          <div class="ml-ed" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Message">${d.html}</div></div><div class="ml-sug" hidden role="listbox"></div></form>`;
        const f = pane.querySelector("form"), ed = f.querySelector(".ml-ed"), sj = f.querySelector(".ml-sj"), sug = f.querySelector(".ml-sug"), saved = f.querySelector(".ml-saved"); let timer = 0, gone = false;
        const chips = (k) => { const c = f.querySelector(`.ml-chips[data-k=${k}]`), inp = c.querySelector("input"); c.querySelectorAll(".ml-chip").forEach((x) => x.remove());
          d[k].forEach((a, i) => inp.insertAdjacentHTML("beforebegin", `<span class="ml-chip${okMail(a.email) ? "" : " bad"}" title="${esc(a.email)}" data-i="${i}">${esc(a.name || a.email)}<button type="button" data-rm="${k}.${i}" aria-label="Take off ${esc(a.name || a.email)}">${ic("close", 11)}</button></span>`)); };
        ["to", "cc", "bcc"].forEach(chips);
        const att = () => { const el = f.querySelector(".ml-att"); const fw = d.fwd ? d.fwd.files.map((n, i) => `<div class="ml-file fw">${NX.icon(fileIcon({ name: n, type: "" }), 22)}<span><b>${esc(n)}</b><small>From the email</small></span><button type="button" data-rf="${i}" aria-label="Take off ${esc(n)}">${ic("close", 12)}</button></div>`).join("") : "";
          el.innerHTML = d.files.map((p, i) => `<div class="ml-file">${NX.icon(fileIcon({ name: p, type: "" }), 22)}<span><b>${esc(NX.fs.base(p))}</b></span><button type="button" data-ra="${i}" aria-label="Take off ${esc(NX.fs.base(p))}">${ic("close", 12)}</button></div>`).join("") + fw; };
        att();
        const take = (k, text) => { const parts = text.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean); if (!parts.length) return; parts.forEach((x) => d[k].push(parseAddr(x))); chips(k); later(); };
        const later = () => { saved.textContent = ""; clearTimeout(timer); timer = setTimeout(saveNow, 900); };
        const saveNow = () => { if (gone) return; clearTimeout(timer); d.subject = sj.value; d.html = ed.innerHTML; d.text = ed.innerText.slice(0, 400); d.at = Date.now(); const empty = !d.to.length && !d.cc.length && !d.subject && !ed.innerText.trim() && !d.files.length;
          const L = drafts().filter((x) => x.id !== d.id); if (!empty) L.unshift(JSON.parse(JSON.stringify(d))); setDrafts(L); if (!empty) saved.textContent = "Draft kept " + (NX.fmtTime ? NX.fmtTime(new Date()) : ""); drawNav(); };
        cmp = { saveNow, d }; NX.mailEditing = () => (alive && cmp ? cmp.d.id : null);
        const close = () => { saveNow(); gone = true; cmp = null; open = null; showEmpty(); if (cur && fOf(cur.id, cur.folder) && fOf(cur.id, cur.folder).special === "drafts") drawList(); };
        const showSug = (k, inp) => { const L = suggest(inp.value.trim()); if (!L.length) { sug.hidden = true; return; } const r = inp.getBoundingClientRect(), fr = f.getBoundingClientRect();
          sug.innerHTML = L.map((a, i) => `<button type="button" role="option" data-s="${i}" class="${i === 0 ? "on" : ""}"><i class="ml-av" style="background:${colorOf(a.email)}">${esc(ini(a))}</i><span><b>${esc(a.name || a.email)}</b><small>${esc(a.email)}</small></span></button>`).join(""); sug.hidden = false;
          sug.style.left = Math.max(8, r.left - fr.left) + "px"; sug.style.top = r.bottom - fr.top + 4 + "px"; sug.onmousedown = (e) => { const b = e.target.closest("[data-s]"); if (!b) return; e.preventDefault(); d[k].push(L[+b.dataset.s]); inp.value = ""; sug.hidden = true; chips(k); later(); inp.focus(); }; sug.list = L; sug.k = k; };
        f.querySelectorAll(".ml-chips input").forEach((inp) => { const k = inp.parentElement.dataset.k;
          inp.oninput = () => { if (/[,;]$/.test(inp.value)) { take(k, inp.value); inp.value = ""; sug.hidden = true; return; } showSug(k, inp); };
          inp.onkeydown = (e) => { const on = sug.hidden ? null : sug.querySelector(".on");
            if ((e.key === "ArrowDown" || e.key === "ArrowUp") && on) { e.preventDefault(); const B = [...sug.querySelectorAll("button")], i = B.indexOf(on), n = B[(i + (e.key === "ArrowDown" ? 1 : -1) + B.length) % B.length]; on.classList.remove("on"); n.classList.add("on"); return; }
            if ((e.key === "Enter" || e.key === "Tab") && on && inp.value.trim()) { e.preventDefault(); d[k].push(sug.list[+on.dataset.s]); inp.value = ""; sug.hidden = true; chips(k); later(); return; }
            if ((e.key === "Enter" || (e.key === "Tab" && inp.value.trim())) && inp.value.trim()) { e.preventDefault(); take(k, inp.value); inp.value = ""; sug.hidden = true; return; }
            if (e.key === "Escape" && !sug.hidden) { e.stopPropagation(); sug.hidden = true; return; }
            if (e.key === "Backspace" && !inp.value && d[k].length) { d[k].pop(); chips(k); later(); } };
          inp.onblur = () => setTimeout(() => { if (inp.value.trim()) { take(k, inp.value); inp.value = ""; } sug.hidden = true; }, 120);
          inp.onpaste = (e) => { const t = (e.clipboardData || {}).getData ? e.clipboardData.getData("text") : ""; if (/[,;\n]/.test(t)) { e.preventDefault(); take(k, t); } }; });
        sj.oninput = later; ed.oninput = later;
        ed.addEventListener("paste", (e) => { const h = e.clipboardData && e.clipboardData.getData("text/html"); if (h) { e.preventDefault(); document.execCommand("insertHTML", false, clean(h).replace(/<\/?(html|head|body)[^>]*>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "")); } });
        const fmt = (c, v) => { ed.focus(); if (c === "quote") document.execCommand("formatBlock", false, "blockquote"); else if (c === "link") { const s = window.getSelection(), t = s && s.toString(); askText(body, "Add a link", t ? "The link for: " + t : "", "https://").then((u) => { if (!u || u === "https://") return; ed.focus(); u = /^(https?:|mailto:)/i.test(u) ? u : "https://" + u; if (t) document.execCommand("createLink", false, u); else document.execCommand("insertHTML", false, `<a href="${esc(u)}">${esc(u)}</a>`); later(); }); return; }
          else if (c === "size") document.execCommand("fontSize", false, v); else if (c === "color") document.execCommand("foreColor", false, v); else document.execCommand(c); later(); };
        f.querySelector(".ml-fmt").onmousedown = (e) => { if (e.target.closest("button")) e.preventDefault(); };
        f.querySelector(".ml-fmt").onclick = (e) => { const b = e.target.closest("button[data-x]"); if (b) fmt(b.dataset.x); };
        f.querySelector("[data-x=size]").onchange = (e) => { if (e.target.value) fmt("size", e.target.value); e.target.value = ""; };
        f.querySelector("[data-x=color]").onchange = (e) => fmt("color", e.target.value);
        ed.onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); fmt("link"); } if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); f.requestSubmit(); } };
        const sel0 = f.querySelector("select[data-k=acct]"); if (sel0) sel0.onchange = () => { d.acct = sel0.value; later(); };
        f.onclick = async (e) => { const rm = e.target.closest("[data-rm]"), ra = e.target.closest("[data-ra]"), rf = e.target.closest("[data-rf]"), c = e.target.closest("[data-c]");
          if (rm) { const [k, i] = rm.dataset.rm.split("."); d[k].splice(+i, 1); chips(k); later(); return; }
          if (ra) { d.files.splice(+ra.dataset.ra, 1); att(); later(); return; } if (rf) { d.fwd.files.splice(+rf.dataset.rf, 1); if (!d.fwd.files.length) d.fwd.none = true; att(); later(); return; }
          if (e.target.closest(".ml-chips") && !e.target.closest("button")) { e.target.closest(".ml-chips").querySelector("input").focus(); return; }
          if (!c) return; const k = c.dataset.c;
          if (k === "close") close();
          else if (k === "ccbcc") { f.querySelectorAll("[data-row=cc],[data-row=bcc]").forEach((r) => (r.hidden = false)); c.hidden = true; f.querySelector("[data-row=cc] input").focus(); }
          else if (k === "attach") { const p = await NX.pick(body, { title: "Attach a file" }); if (p) { d.files.push(p); att(); later(); } }
          else if (k === "discard") { const ask = !(!d.to.length && !sj.value && !ed.innerText.trim()) ? await NX.ask(body, { title: "Throw this draft away?", text: "", ok: "Discard" }) : true; if (!ask) return; gone = true; setDrafts(drafts().filter((x) => x.id !== d.id)); cmp = null; showEmpty(); drawNav(); if (cur) drawList(); } };
        // the checks before sending, now or later
        const ready = async () => { f.querySelectorAll(".ml-chips input").forEach((inp) => { if (inp.value.trim()) { take(inp.parentElement.dataset.k, inp.value); inp.value = ""; } });
          const all = [...d.to, ...d.cc, ...d.bcc]; if (!all.length) { NX.toast("Add someone to send it to."); f.querySelector("[data-row=to] input").focus(); return null; }
          const bad = all.find((a) => !okMail(a.email)); if (bad) { NX.toast(`"${bad.email}" isn't an email address.`); return null; }
          if (!sj.value.trim() && !(await NX.ask(body, { title: "Send it without a subject?", text: "", ok: "Send" }))) return null;
          if (/\b(attached|attachment|i've attached|see attached)\b/i.test(sj.value + " " + ed.innerText.split(/\n-{2,}|\nFrom: /)[0]) && !d.files.length && !(d.fwd && !d.fwd.none) && !(await NX.ask(body, { title: "Did you mean to attach a file?", text: "The email talks about an attachment, but nothing is attached.", ok: "Send anyway" }))) return null;
          return all; };
        const sendAt = (t) => { d.sendAt = t; saveNow(); gone = true; cmp = null; showEmpty(); drawNav(); if (cur && fOf(cur.id, cur.folder) && fOf(cur.id, cur.folder).special === "drafts") drawList();
          NX.toast("It'll be sent " + sendWhen(t) + ". Until then it waits in Drafts."); };
        f.addEventListener("click", async (e) => { const c = e.target.closest("[data-c=sendat],[data-c=unlater]"); if (!c) return; e.stopPropagation();
          if (c.dataset.c === "unlater") { d.sendAt = 0; f.querySelector(".ml-later").hidden = true; saveNow(); NX.toast("It won't be sent by itself. It stays in Drafts."); return; }
          if (!(await ready())) return; const r = c.getBoundingClientRect();
          NX.menu(r.left, r.bottom + 4, [...laterChoices().map(([n, t]) => [n + ", " + sendWhen(t), () => sendAt(t), "clock"]), ["", null], ["Pick a date and time...", async () => { const t = await pickWhen(body, "Pick a date and time", "It goes out by itself then. If this computer is off, it goes out soon after it starts.", "Schedule"); if (t) sendAt(t); }, "calendar"]]); }, true);
        f.onsubmit = async (e) => { e.preventDefault(); const all = await ready(); if (!all) return;
          saveNow(); gone = true; cmp = null; const payload = { id: d.acct, to: d.to, cc: d.cc, bcc: d.bcc, subject: sj.value, html: ed.innerHTML, files: d.files, inReplyTo: d.inReplyTo, references: d.references, replyTo: d.replyTo, fwd: d.fwd && !d.fwd.none ? { folder: d.fwd.folder, uid: d.fwd.uid, files: d.fwd.files } : null };
          showEmpty(); const wait = Math.max(0, +set().undo || 0); let undone = false;
          const go = async () => { if (undone) return; try { await NX.api("POST", "/mail/send", payload); setDrafts(drafts().filter((x) => x.id !== d.id)); remember(all); NX.toast("Sent."); if (alive) { drawNav(); if (cur) { const F = fOf(cur.id, cur.folder); if (F && /sent|drafts/.test(F.special)) refresh(); } } }
            catch (er) { NX.toast("Not sent: " + er.message + " It's kept in Drafts.", () => NX.open("mail", { draft: d.id })); if (alive) drawNav(); } };
          if (wait) { NX.toast("Sending in " + wait + " seconds. Click here to stop it.", () => { if (undone) return; undone = true; NX.open("mail", { draft: d.id }); }); setTimeout(go, wait * 1000); } else go(); };
        setTimeout(() => f.contains(document.activeElement) || (d.to.length ? (d.subject ? ed : sj) : f.querySelector("[data-row=to] input")).focus(), 30);
        if (p.fromList) return;
      };

      /* ----- accounts ----- */
      const addAccount = async (startWith) => { views++;
        cmp = null; open = null; body.classList.add("reading");
        const P = ["gmail", "yahoo", "icloud", "aol", "microsoft", ""], label = (k) => (k ? (presets[k] || {}).name || k : "Other email"); let step = startWith || null;
        const draw = () => {
          if (step === null) { pane.innerHTML = `<div class="ml-add"><h2>${accts.length ? "Add an email account" : "Welcome to Mail"}</h2><p>${accts.length ? "Pick the service your email is with." : "Pick the service your email is with, and your email shows up right here."}</p><div class="ml-prov">${P.map((k) => `<button type="button" data-p="${k}"><i class="ml-pl ${k || "other"}">${esc(label(k).slice(0, 1))}</i><span>${esc(label(k))}</span></button>`).join("")}</div>${accts.length ? `<button type="button" class="ml-lnk" data-p="cancel">Not now</button>` : ""}</div>`; return; }
          const pr = presets[step] || {};
          if (pr.none) { pane.innerHTML = `<div class="ml-add"><h2>${esc(pr.name)}</h2><p>${esc(pr.help)}</p><div class="ml-row"><button type="button" class="ml-btn pri" data-p="outlook">Open Outlook</button><button type="button" class="ml-btn" data-p="back">Back</button></div></div>`; return; }
          pane.innerHTML = `<form class="ml-add ml-af"><h2>${esc(label(step))}</h2><p class="ml-help">${esc(pr.help || "Type your email and its password. If the service uses two-step sign-in, make an app password for Mail.")}</p>${pr.link ? `<button type="button" class="ml-lnk" data-p="link">Make an app password</button>` : ""}
            <label>Your name<input name="name" autocomplete="name" maxlength="80" placeholder="The name people see" value="${esc(NX.me && NX.me.name ? NX.me.name : "")}"></label><label>Email address<input name="email" type="email" required spellcheck="false" placeholder="${step === "gmail" ? "you@gmail.com" : "you@example.com"}"></label>
            <label>${step && step !== "gmx" ? "App password" : "Password"}<input name="pass" type="password" required autocomplete="off" spellcheck="false"></label>
            <details class="ml-adv"${step ? "" : " open"}><summary>Server settings</summary><div class="ml-g2"><label>Incoming (IMAP) server<input name="ih" spellcheck="false" placeholder="imap.example.com"></label><label>Port<input name="ip" inputmode="numeric" value="993"></label><label>Outgoing (SMTP) server<input name="sh" spellcheck="false" placeholder="smtp.example.com"></label><label>Port<input name="sp" inputmode="numeric" value="465"></label><label>Outgoing security<select name="ss"><option value="ssl">SSL</option><option value="starttls">STARTTLS</option></select></label><label>User name (if it isn't the email)<input name="user" spellcheck="false"></label></div></details>
            <p class="ml-msg" role="alert"></p><div class="ml-row"><button class="ml-btn pri" type="submit">Sign in</button><button type="button" class="ml-btn" data-p="back">Back</button></div><p class="ml-small">Mail talks to your email service straight from this computer. Your password is kept only on this computer.</p></form>`;
          const f = pane.querySelector("form"), em = f.elements.email;
          let G = null; em.onchange = async () => { try { const g = await NX.api("POST", "/mail/guess", { email: em.value.trim() }); G = g; if (g.none) { f.querySelector(".ml-msg").textContent = g.help; return; } if (g.imap) { f.elements.ih.value = g.imap[0]; f.elements.ip.value = g.imap[1]; } if (g.smtp) { f.elements.sh.value = g.smtp[0]; f.elements.sp.value = g.smtp[1]; f.elements.ss.value = g.smtp[2] === "starttls" ? "starttls" : "ssl"; } } catch (e) { /* typed later */ } };
          f.onsubmit = async (e) => { e.preventDefault(); const b = f.querySelector("[type=submit]"), msg = f.querySelector(".ml-msg"); b.disabled = true; b.textContent = "Checking..."; msg.textContent = "";
            const E = f.elements, same = G && G.imap && G.smtp && E.ih.value.trim() === G.imap[0] && +E.ip.value === G.imap[1] && E.sh.value.trim() === G.smtp[0] && +E.sp.value === G.smtp[1], adv = !same && f.querySelector(".ml-adv").open && E.ih.value.trim();
            try { const r = await NX.api("POST", "/mail/add", { name: f.elements.name.value, email: em.value.trim(), pass: f.elements.pass.value, user: f.elements.user.value.trim() || undefined, imap: adv ? [f.elements.ih.value.trim(), +f.elements.ip.value, true] : undefined, smtp: adv ? [f.elements.sh.value.trim(), +f.elements.sp.value, f.elements.ss.value] : undefined });
              f.elements.pass.value = ""; accts.push(r.account); body.classList.remove("noacc"); NX.toast("Added " + r.account.email + "."); drawNav(); await loadFolders(r.account.id); pickFolder(r.account.id, "INBOX"); showEmpty(); }
            catch (er) { msg.textContent = er.message; b.disabled = false; b.textContent = "Sign in"; } };
          setTimeout(() => em.focus(), 30);
        };
        pane.onclick = (e) => { const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p;
          if (k === "cancel") { showEmpty(); body.classList.remove("reading"); } else if (k === "back") { step = null; draw(); } else if (k === "outlook") NX.open("outlook"); else if (k === "link") NX.open("google", { url: presets[step].link }); else { step = k; draw(); } };
        draw();
      };
      const settings = () => {
        const s = set(), host = body; const el = document.createElement("div"); el.className = "nx-ask"; const a0 = cur ? acc(cur.id) : accts[0];
        el.innerHTML = `<form class="ml-set" role="dialog" aria-label="Mail settings"><h3>Mail settings</h3>
          <label class="ml-sw"><span>Show pictures from the web<small>Hidden pictures can't tell a sender you opened their email.</small></span><select name="pics"><option value="ask">Ask first</option><option value="all">Always</option></select></label>
          <label class="ml-sw"><span>Wait before sending<small>Gives you time to stop an email.</small></span><select name="undo"><option value="0">Don't wait</option><option value="5">5 seconds</option><option value="10">10 seconds</option></select></label>
          <label class="ml-sw"><span>Show a preview line</span><input type="checkbox" name="preview"></label><label class="ml-sw"><span>Fit more messages</span><input type="checkbox" name="dense"></label>
          ${s.trust.length ? `<label class="ml-sw"><span>Pictures always show from ${s.trust.length} sender${s.trust.length > 1 ? "s" : ""}</span><button type="button" class="ml-btn" data-s="trust">Forget them</button></label>` : ""}
          ${a0 ? `<h4>${esc(a0.email)}</h4><label class="ml-st">Name people see<input name="aname" maxlength="80" value="${esc(a0.name)}"></label><label class="ml-st">Signature<textarea name="sig" rows="3" maxlength="4000" placeholder="Added to the end of new emails">${esc(a0.sig || "")}</textarea></label>
          <label class="ml-st">New app password<input name="apass" type="password" autocomplete="off" placeholder="Only if it changed"></label><button type="button" class="ml-btn bad" data-s="remove">Remove this account</button>` : ""}
          <p class="ml-msg" role="alert"></p><div class="ml-row end"><button class="ml-btn pri" type="submit">Save</button><button type="button" class="ml-btn" data-s="close">Cancel</button></div></form>`;
        host.appendChild(el); const f = el.querySelector("form"); f.elements.pics.value = s.pics; f.elements.undo.value = String(s.undo); f.elements.preview.checked = !!s.preview; f.elements.dense.checked = !!s.dense;
        const end = () => el.remove();
        el.onclick = async (e) => { if (e.target === el) return end(); const b = e.target.closest("[data-s]"); if (!b) return; const k = b.dataset.s;
          if (k === "close") end(); else if (k === "trust") { setSet({ trust: [] }); b.closest("label").remove(); }
          else if (k === "remove") { if (!(await NX.ask(body, { title: "Remove " + a0.email + "?", text: "Its email stays with your email service. It just won't show here.", ok: "Remove" }))) return; try { await NX.api("POST", "/mail/remove", { id: a0.id }); accts = accts.filter((x) => x.id !== a0.id); delete fold[a0.id]; NX.setData("mail-cache-" + a0.id, null); setDrafts(drafts().filter((d) => d.acct !== a0.id)); end(); start(); } catch (er) { err(er); } } };
        el.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); end(); } };
        f.onsubmit = async (e) => { e.preventDefault(); setSet({ pics: f.elements.pics.value, undo: +f.elements.undo.value, preview: f.elements.preview.checked, dense: f.elements.dense.checked });
          if (a0) { try { const r = await NX.api("POST", "/mail/edit", { id: a0.id, name: f.elements.aname.value, sig: f.elements.sig.value, pass: f.elements.apass.value || undefined }); Object.assign(a0, r.account); } catch (er) { f.querySelector(".ml-msg").textContent = er.message; return; } }
          end(); drawNav(); drawList(); NX.toast("Mail settings saved."); };
        setTimeout(() => f.elements.pics.focus(), 30);
      };

      /* ----- the list: clicks, keys, dragging ----- */
      const rowsUids = () => [...box.querySelectorAll(".ml-m[data-uid]")].map((r) => +r.dataset.uid);
      box.addEventListener("click", (e) => { const uz = e.target.closest("[data-unsnooze]"); if (uz) { e.stopPropagation(); const u = +uz.dataset.unsnooze; setSnz(snz().filter((x) => !(cur && x.acct === cur.id && x.folder === cur.folder && x.uid === u))); drawList(); NX.toast("It's back."); return; } }, true);
      box.addEventListener("click", (e) => { const qb = e.target.closest("[data-q]"), r = e.target.closest(".ml-m"), mo = e.target.closest("[data-a=more]");
        if (mo) { page++; loading++; NX.api("POST", "/mail/list", { id: cur.id, folder: cur.folder, page }).then((x) => { list = [...list, ...x.messages.filter((m) => !list.some((y) => y.uid === m.uid))]; more = x.more; }).catch(err).finally(() => { loading--; drawList(); }); return; }
        if (r && r.dataset.draft) { const d = drafts().find((x) => x.id === r.dataset.draft); if (d) compose({ draft: d }); return; }
        if (!r) return; const uid = +r.dataset.uid;
        if (qb) { e.stopPropagation(); act(qb.dataset.q === "del" ? "del" : qb.dataset.q, [uid]); return; }
        if (e.ctrlKey || e.metaKey) { sel.has(uid) ? sel.delete(uid) : sel.add(uid); anchor = uid; drawList(); multi(); return; }
        if (e.shiftKey && anchor != null) { const U = rowsUids(), a = U.indexOf(anchor), b = U.indexOf(uid); sel.clear(); U.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((u) => sel.add(u)); drawList(); multi(); return; }
        sel.clear(); sel.add(uid); anchor = uid; drawList(); box.focus({ preventScroll: true }); read(uid); });
      const multi = () => { if (sel.size < 2) return; open = null; pane.innerHTML = `<div class="ml-none"><p><b>${sel.size} messages picked</b></p><div class="ml-row"><button class="ml-btn" data-m="read">Mark as read</button><button class="ml-btn" data-m="flag">Flag</button><button class="ml-btn" data-m="archive">Archive</button><button class="ml-btn" data-m="del">Delete</button></div></div>`;
        pane.onclick = (e) => { const b = e.target.closest("[data-m]"); if (b) act(b.dataset.m, [...sel]); }; };
      box.addEventListener("contextmenu", (e) => { const r = e.target.closest(".ml-m[data-uid]"); if (!r) return; e.preventDefault(); e.stopPropagation(); const uid = +r.dataset.uid; if (!sel.has(uid)) { sel.clear(); sel.add(uid); drawList(); } const U = [...sel], m = msgOf(uid);
        NX.menu(e.clientX, e.clientY, [...(U.length === 1 ? [["Reply", async () => { await read(uid); const x = cache.get(key(cur.id, cur.folder, uid)); if (x) compose(answer(x, m, "reply")); }], ["Reply all", async () => { await read(uid); const x = cache.get(key(cur.id, cur.folder, uid)); if (x) compose(answer(x, m, "all")); }], ["Forward", async () => { await read(uid); const x = cache.get(key(cur.id, cur.folder, uid)); if (x) compose(answer(x, m, "fwd")); }]] : []),
          [m.seen ? "Mark as unread" : "Mark as read", () => act(m.seen ? "unread" : "read", U)], [m.flagged ? "Take the flag off" : "Flag", () => act("flag", U)], ["Archive", () => act("archive", U)], ["Move to", (fold[cur.id] || []).filter((f) => f.path !== cur.folder && f.special !== "drafts").map((f) => [f.name, () => act(f.path, U)])], ["Move to Junk", () => act("junk", U)], ["Delete", () => act("del", U)]]); });
      box.addEventListener("dragstart", (e) => { const r = e.target.closest(".ml-m[data-uid]"); if (!r) return; const uid = +r.dataset.uid; if (!sel.has(uid)) { sel.clear(); sel.add(uid); } e.dataTransfer.setData("text/x-nx-mail", JSON.stringify({ id: cur.id, uids: [...sel] })); e.dataTransfer.effectAllowed = "move"; });
      nav.addEventListener("dragover", (e) => { const t = e.target.closest(".ml-f[data-f]"); if (t && [...e.dataTransfer.types].includes("text/x-nx-mail")) { e.preventDefault(); nav.querySelectorAll(".drop").forEach((x) => x.classList.remove("drop")); t.classList.add("drop"); } });
      nav.addEventListener("dragleave", (e) => { const t = e.target.closest(".ml-f"); if (t) t.classList.remove("drop"); });
      nav.addEventListener("drop", (e) => { const t = e.target.closest(".ml-f[data-f]"); nav.querySelectorAll(".drop").forEach((x) => x.classList.remove("drop")); if (!t) return; e.preventDefault(); let d = null; try { d = JSON.parse(e.dataTransfer.getData("text/x-nx-mail")); } catch (er) { return; } if (d && d.id === t.dataset.id && t.dataset.f !== cur.folder) act(t.dataset.f, d.uids); });
      nav.addEventListener("click", async (e) => { const f = e.target.closest(".ml-f[data-f]"), t = e.target.closest("[data-tog]"), nf = e.target.closest("[data-nf]");
        if (f) { if (cmp) await leaveCompose(); pickFolder(f.dataset.id, f.dataset.f); return; }
        if (t) { const a = acc(t.dataset.tog); a.closed = !a.closed; drawNav(); return; }
        if (nf) { const n = await askText(body, "New folder", "", ""); if (!n) return; try { await NX.api("POST", "/mail/folder-new", { id: nf.dataset.nf, name: n }); await loadFolders(nf.dataset.nf); } catch (er) { err(er); } } });
      body.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (!b || e.target.closest(".ml-list [data-a=more]")) return; const k = b.dataset.a;
        if (k === "new") compose(); else if (k === "add") addAccount(); else if (k === "set") settings(); else if (k === "sync") { if (cur) (q ? search(q) : pickFolder(cur.id, cur.folder, true)); } else if (k === "nav") body.classList.toggle("navo");
        else if (k === "filter") { const x = b.getBoundingClientRect(); NX.menu(x.left, x.bottom + 4, [["All", () => { filter = "all"; drawList(); }, filter === "all" ? "check" : ""], ["Unread", () => { filter = "unread"; drawList(); }, filter === "unread" ? "check" : ""], ["Flagged", () => { filter = "flagged"; drawList(); }, filter === "flagged" ? "check" : ""]]); } });
      let qt = 0; qi.oninput = () => { clearTimeout(qt); qt = setTimeout(() => (qi.value.trim() ? search(qi.value) : cur && pickFolder(cur.id, cur.folder)), 400); };
      qi.onkeydown = (e) => { if (e.key === "Enter") { clearTimeout(qt); search(qi.value); } if (e.key === "Escape" && qi.value) { e.stopPropagation(); qi.value = ""; pickFolder(cur.id, cur.folder); } };
      const keys = (e) => { if (e.target.closest && e.target.closest("input,textarea,select,[contenteditable=true],.ml-cmp")) return; const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
        if (c && k === "n") { e.preventDefault(); compose(); return; } if (c && k === "e") { e.preventDefault(); qi.focus(); qi.select(); return; } if (e.key === "F5") { e.preventDefault(); if (cur) pickFolder(cur.id, cur.folder, true); return; }
        const U = rowsUids(); if (!U.length || !cur) return; const now = open || [...sel][0], i = U.indexOf(now), x = open ? cache.get(key(cur.id, cur.folder, open)) : null;
        if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "j" || e.key === "k") { e.preventDefault(); const n = U[Math.max(0, Math.min(U.length - 1, i < 0 ? 0 : i + (e.key === "ArrowDown" || e.key === "j" ? 1 : -1)))]; sel.clear(); sel.add(n); anchor = n; drawList(); box.focus({ preventScroll: true }); const r = box.querySelector(`[data-uid="${n}"]`); if (r) r.scrollIntoView({ block: "nearest" }); read(n); return; }
        if (e.key === "Delete") { e.preventDefault(); act("del", sel.size ? [...sel] : [now]); return; }
        if (c && k === "r" && x) { e.preventDefault(); compose(answer(x, msgOf(open), e.shiftKey ? "all" : "reply")); return; }
        if (c && k === "f" && x) { e.preventDefault(); compose(answer(x, msgOf(open), "fwd")); return; }
        if (c && k === "q") { e.preventDefault(); act("read", sel.size ? [...sel] : [now]); return; } if (c && k === "u") { e.preventDefault(); act("unread", sel.size ? [...sel] : [now]); return; }
        if (e.key === "Insert") { e.preventDefault(); act("flag", sel.size ? [...sel] : [now]); return; } if (e.key === "Backspace" && body.classList.contains("one") && open) { open = null; body.classList.remove("reading"); } };
      body.addEventListener("keydown", keys);
      const onMail = (e) => { const d = e.detail; if (cur && cur.id === d.id && cur.folder === "INBOX" && !q) refresh(); else if (fold[d.id]) loadFolders(d.id); };
      document.addEventListener("nx:mail", onMail); const onLater = (e) => { if (!alive) return; const zb = e && e.detail && e.detail.snooze; if (zb && cur && !cmp && zb.some((x) => x.acct === cur.id && x.folder === cur.folder)) { refresh(); loadFolders(cur.id); return; } drawNav(); if (cur && !cmp && fOf(cur.id, cur.folder) && fOf(cur.id, cur.folder).special === "drafts") drawList(); }; document.addEventListener("nx:mail-later", onLater);
      const opts = async (o2) => { o2 = o2 || {}; if (!accts.length && (o2.to || o2.files || o2.compose)) { NX.toast("Add an email account first."); return; }
        if (o2.draft) { const d = drafts().find((x) => x.id === o2.draft); if (d) return compose({ draft: d }); }
        if (o2.to || o2.files || o2.compose || o2.subject) return compose({ to: (o2.to ? (Array.isArray(o2.to) ? o2.to : [o2.to]) : []).map((x) => (typeof x === "string" ? parseAddr(x) : x)), subject: o2.subject || "", files: o2.files || [], html: o2.text ? esc(o2.text).replace(/\n/g, "<br>") + "<br>" + sig(acc((cur && cur.id) || accts[0].id)) : undefined });
        if (o2.show && acc(o2.show.id)) { if (!cur || cur.id !== o2.show.id || cur.folder !== (o2.show.folder || "INBOX")) await pickFolder(o2.show.id, o2.show.folder || "INBOX"); else await refresh(); sel.clear(); sel.add(o2.show.uid); drawList(); read(o2.show.uid); } };
      win.onopts = opts;
      win.flush = () => { if (cmp) cmp.saveNow(); }; win.onclose = () => { alive = false; ro.disconnect(); document.removeEventListener("nx:mail", onMail); document.removeEventListener("nx:mail-later", onLater); if (cmp) cmp.saveNow(); };
      const start = async () => {
        try { const r = await NX.api("GET", "/mail/accounts"); accts = r.accounts; presets = r.presets; } catch (e) { pane.innerHTML = `<div class="ml-none"><p>${esc(e.message)}</p></div>`; return; }
        body.classList.toggle("noacc", !accts.length); drawNav(); if (!accts.length) { box.innerHTML = ""; $(".ml-ft").textContent = ""; return addAccount(); }
        cur = null; await Promise.all(accts.map((a) => loadFolders(a.id))); if (!alive) return; await pickFolder(accts[0].id, "INBOX"); if (o && Object.keys(o).length) opts(o);
      };
      start();
    } };
})();
