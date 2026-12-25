// Nebulux OS 5.1: bring back lost things (Settings > System > Recovery). The drive keeps a copy of how each account's
// things were at the start of every day it was used (system/helper/state.js). Here you pick a day, see what's different
// from now, and bring back what you need: only what's missing, or exactly how it was. How things are right before that is
// kept too, so bringing things back can be undone the same way.
"use strict";
(function () {
  const esc = NX.esc, cut = (s, n = 34) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 3).trim() + "..." : s; };
  const words = (html) => { const d = new DOMParser().parseFromString(String(html || "").replace(/<(br|\/p|\/div|\/h\d|\/li|\/tr)[^>]*>/gi, "$&\n"), "text/html"); return (d.body.textContent || "").split("\n").map((x) => x.trim()).find(Boolean) || ""; };
  const day = (k) => { const d = new Date(k + "T12:00"); return isNaN(d) ? k : d.toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }); };
  // what can come back: key, name, icon, app (its window closes first, it keeps its things in memory), one, many, and
  // where the list is (at), what one of them is called (n), a journal-like list by day (map), or one whole thing (whole)
  const K = [
    { k: "contacts", t: "Contacts", i: "contacts", app: "contacts", w: ["person", "people"], n: (c) => [c.first, c.last].filter(Boolean).join(" ") || c.company || c.email || c.phone, bin: "contacts-gone", also: ["contact-groups"], ev: ["nx:contacts", "nx:events"] },
    { k: "events", t: "Calendar", i: "calendar", app: "calendar", w: ["event", "events"], n: (e) => e.title, ev: ["nx:events"] },
    { k: "todos", t: "Reminders", i: "reminders", app: "reminders", w: ["reminder", "reminders"], n: (e) => e.text, also: ["todo-lists"], ev: ["nx:todos"] },
    { k: "notebook", t: "Nebulux Notes", i: "notebook", app: "notebook", w: ["note", "notes"], at: "notes", in: "gone", homes: ["folders", "folder"], n: (e) => words(e.html) },
    { k: "sticky-notes", t: "Sticky Notes", i: "sticky", app: "notes", w: ["note", "notes"], n: (e) => e.t, bin: "sticky-gone", ev: [] },
    { k: "journal", t: "Nebulux Journal", i: "journal", app: "journal", w: ["day", "days"], map: true, n: (e, k) => day(k) },
    { k: "habits", t: "Nebulux Habits", i: "habits", app: "habits", w: ["habit", "habits"], at: "list", n: (e) => e.name },
    { k: "money", t: "Nebulux Money", i: "money", app: "money", w: ["entry", "entries"], at: "tx", n: (e) => e.note || e.cat || e.name },
    { k: "study", t: "Nebulux Study", i: "study", app: "study", w: ["deck", "decks"], at: "decks", n: (e) => e.name },
    { k: "countdowns", t: "Countdowns", i: "countdowns", app: "countdowns", w: ["countdown", "countdowns"], n: (e) => e.name },
    { k: "alarms", t: "Alarms", i: "clock", app: "clock", w: ["alarm", "alarms"], n: (e) => [e.time, e.name || e.label].filter(Boolean).join(" "), ev: ["nx:alarms"] },
    { k: "routines", t: "Nebulux Routines", i: "routines", app: "routines", w: ["routine", "routines"], n: (e) => e.name },
    { k: "auth-codes", t: "Authenticator", i: "authenticator", app: "authenticator", w: ["code", "codes"], n: (e) => e.issuer || e.account, ev: ["nx:auth"] },
    { k: "vault-box", t: "Nebulux Vault", i: "vault", app: "vault", whole: true, many: true, say: "Your saved passwords" },
    { k: "mail-drafts", t: "Mail drafts", i: "mail", app: "mail", w: ["draft", "drafts"], n: (e) => e.subject || e.to },
    { k: "write-doc", t: "Nebulux Write", i: "write", app: "write", whole: true, doc: "html", say: "The document you had open", say2: "Another document you had open" },
    { k: "sheet-doc", t: "Nebulux Sheets", i: "sheets", app: "sheets", whole: true, doc: "sheets", say: "The sheet you had open", say2: "Another sheet you had open" },
    { k: "slides-doc", t: "Nebulux Slides", i: "slides", app: "slides", whole: true, doc: "slides", many: true, say: "The slides you had open", say2: "Other slides you had open" },
    { k: "wb-board", t: "Whiteboard", i: "whiteboard", app: "whiteboard", whole: true, say: "What was on your board" },
    { k: "text-repl", t: "Text shortcuts", i: "settings", w: ["shortcut", "shortcuts"], n: (e) => e[0] },
    { k: "maps-fav", t: "Saved places", i: "maps", app: "maps", w: ["place", "places"], n: (e) => e.name },
    { k: "recipes-fav", t: "Saved recipes", i: "recipes", app: "recipes", w: ["recipe", "recipes"], n: (e) => e.name },
    { k: "photo-albums", t: "Photo albums", i: "photos", app: "photos", w: ["album", "albums"], n: (e) => e.name },
    { k: "mp-playlists", t: "Playlists", i: "media", app: "media", w: ["playlist", "playlists"], n: (e) => e.name },
  ];
  // documents (5.2): there can be twelve of each, "write-doc" to "write-doc-12". One of that day is compared with all that are here now, and it comes
  // back in a window of its own: nothing you have now goes away for it
  const NTH = Array.from({ length: 12 }, (x, i) => (i ? "-" + (i + 1) : "")), docs = (c) => NTH.map((e) => NX.data(c.k0 + e, null)), inDoc = (c, v) => (v && v[c.doc] ? JSON.stringify(v[c.doc]) : "");
  const noDoc = (c, v) => v == null || !!v.none || (!v.file && !v.big && (c.doc === "html" ? !words(v.html) && !/<img/i.test(v.html || "") : c.doc === "sheets" ? !(v.sheets || []).some((s) => Object.keys(s.cells || {}).length) : false)); // (nothing in it)
  const kinds = (was) => K.flatMap((c) => (c.doc ? NTH.filter((e) => !e || was["d:" + c.k + e] != null).map((e) => ({ ...c, k0: c.k, k: c.k + e, say: e ? c.say2 : c.say })) : [c]));
  async function docBack(c, v) {
    const n = NTH.findIndex((e, i) => { const id = c.app + e, d = NX.data(c.k0 + e, null); return !NX.wins.has(id) && (i ? d == null : NX.docKept(d) || noDoc(c, d)); }); if (n < 0) throw new Error("Close one of the " + c.t + " windows first."); const end = NTH[n], pics = NX.apps[c.app].docPics;
    if (pics && n && NX.bigData) try { const P = await NX.bigData.get(pics); if (P) await NX.bigData.set(pics + end, P); } catch (e) { /* without its pictures */ }
    NX.setData(c.k0 + end, { ...v, file: null, dirty: true, dropped: undefined, none: undefined }); return [c.app, c.app + end];
  }
  const idOf = (x) => (x && typeof x === "object" && !Array.isArray(x) && x.id != null ? "i:" + x.id : "j:" + JSON.stringify(x));
  const listOf = (c, v) => (v == null ? [] : c.map ? Object.entries(v).map(([k, x]) => ({ id: k, x, n: c.n(x, k) })) : ((c.at ? v[c.at] : v) || []).filter((x) => x != null).map((x) => ({ id: idOf(x), x, n: c.n(x) })));
  const empty = (c, v) => v == null || (c.k === "write-doc" ? !words(v.html) && !v.file : JSON.stringify(v).length < 24);
  // what happened to one kind of thing since that day
  function compare(c, was, now) {
    if (JSON.stringify(was) === JSON.stringify(now)) return null;
    if (c.doc) { if (noDoc(c, was) || was.big) return null; const L = docs(c), t = inDoc(c, was); if (!t || L.some((x) => inDoc(c, x) === t)) return null; const some = L.some((x) => !noDoc(c, x)); return { gone: some ? 0 : 1, changed: some ? 1 : 0, added: 0, names: [] }; }
    if (c.whole) { if (empty(c, was) || was.big) return null; return { gone: empty(c, now) ? 1 : 0, changed: empty(c, now) ? 0 : 1, added: 0, names: [] }; }
    const A = new Map(listOf(c, was).map((x) => [x.id, x])), B = new Map(listOf(c, now).map((x) => [x.id, x])), gone = [...A.values()].filter((x) => !B.has(x.id));
    const changed = [...A.values()].filter((x) => B.has(x.id) && JSON.stringify(B.get(x.id).x) !== JSON.stringify(x.x)).length, added = [...B.keys()].filter((k) => !A.has(k)).length;
    return gone.length || changed || added ? { gone: gone.length, changed, added, names: gone.map((x) => cut(x.n)).filter(Boolean) } : null;
  }
  // what it becomes: "missing" adds what was deleted since then to what there is now, "exact" is how it was that day
  function mix(c, mode, was, now) {
    if (mode === "exact" || now == null) return was; const have = new Set(listOf(c, now).map((x) => x.id)), back = listOf(c, was).filter((x) => !have.has(x.id));
    if (c.map) { const o = { ...now }; for (const x of back) o[x.id] = x.x; return o; }
    if (!c.at) return [...now, ...back.map((x) => x.x)];
    const o = { ...now, [c.at]: [...(now[c.at] || []), ...back.map((x) => x.x)] };
    if (c.in && o[c.in]) { const ids = new Set(back.map((x) => x.x.id)); o[c.in] = o[c.in].filter((x) => !ids.has(x.id)); } // (it leaves Recently deleted)
    if (c.homes) { const [F, f] = c.homes, h = new Set((o[F] || []).map((x) => x.id)); for (const x of back) { const w = (was[F] || []).find((y) => y.id === x.x[f]); if (w && !h.has(w.id)) { h.add(w.id); o[F] = [...(o[F] || []), w]; } } } // (and its folder comes back too)
    return o;
  }
  const say = (c, d) => { if (c.whole) return c.say + (d.gone ? (c.many ? " are" : " is") + " gone since then." : (c.many ? " have" : " has") + " changed since then."); const w = (n) => n + " " + c.w[n === 1 ? 0 : 1], L = [];
    if (d.gone) L.push(w(d.gone) + " deleted since then" + (d.names.length ? ": " + d.names.slice(0, 3).join(", ") + (d.gone > 3 ? " and " + (d.gone - 3) + " more" : "") : "")); if (d.changed) L.push(d.changed + " changed"); if (d.added) L.push(d.added + " new since then"); return L.join(". ") + "."; };
  const when = (id) => { const t = new Date(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8), +id.slice(9, 11), +id.slice(11, 13)), d0 = new Date(); d0.setHours(0, 0, 0, 0); const n = Math.round((d0 - new Date(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8))) / 864e5);
    const d = n <= 0 ? "Today" : n === 1 ? "Yesterday" : t.toLocaleDateString([], n < 7 ? { weekday: "long" } : { weekday: "short", month: "short", day: "numeric" }); return id.endsWith("-now") ? [d + ", " + NX.fmtTime(t), "Kept by you or before bringing things back"] : [n <= 0 ? "Start of today" : n === 1 ? "Start of yesterday" : d, t.toLocaleDateString([], { month: "short", day: "numeric" }) + ", " + NX.fmtTime(t)]; };
  const parse = (t) => { try { return t == null ? null : JSON.parse(t); } catch (e) { return null; } };

  NX.canTimeBack = () => !!(NX.native && window.NX_NATIVE.store);
  NX.timeBack = async () => {
    if (!NX.me || !NX.canTimeBack() || document.getElementById("nx-tb")) return; const me = NX.me.id, o = document.createElement("div"); o.id = "nx-tb"; o.className = "nx-pop";
    o.innerHTML = `<div class="nx-pcard nx-pwide tb-card" role="dialog" aria-label="Bring back lost things"><div class="nx-ph">${NX.icon("backup", 40)}<div><b>Bring back lost things</b><small>A copy of what your apps have is kept from the start of each day.</small></div></div><div class="tb-days" role="listbox" aria-label="Day"></div><div class="tb-list" aria-live="polite"><p class="s-note">Looking...</p></div><div class="nx-pbtns"><button class="btn tb-keep" data-tb="keep">Make a copy now</button><button class="btn" data-tb="no">Close</button><button class="btn primary" data-tb="go" disabled>Bring back</button></div></div>`;
    document.body.appendChild(o); const $ = (s) => o.querySelector(s), esc1 = (e) => { if (e.key === "Escape" && !busy) { e.stopPropagation(); e.preventDefault(); close(); } }, close = () => { o.remove(); document.removeEventListener("keydown", esc1, true); }, days = $(".tb-days"), list = $(".tb-list"), go = $("[data-tb=go]"); let cur = "", was = null, busy = false, C = K;
    document.addEventListener("keydown", esc1, true); o.addEventListener("pointerdown", (e) => { if (e.target === o && !busy) close(); });
    const ready = () => { go.disabled = busy || ![...list.querySelectorAll("select")].some((s) => s.value); };
    async function show(id) {
      cur = id; days.querySelectorAll("button").forEach((b) => { const on = b.dataset.day === id; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); }); list.innerHTML = `<p class="s-note">Looking...</p>`; go.disabled = true; let j;
      try { await NX.saveNow(); j = await NX.api("POST", "/store/copy", { u: me, id }); } catch (e) { if (cur === id) list.innerHTML = `<p class="s-note">${esc(e.message || "That copy can't be read.")}</p>`; return; } if (cur !== id || !o.isConnected) return; was = j.keys; C = kinds(was);
      const rows = C.map((c) => { const a = parse(was["d:" + c.k]); if (a == null) return ""; const d = compare(c, a, NX.data(c.k, null)); if (!d) return "";
        return `<div class="tb-row" data-k="${c.k}"><span class="tb-ic">${NX.icon((c.app && NX.apps[c.app] && NX.apps[c.app].icon) || c.i, 28)}</span><span class="tb-t"><b>${esc(c.t)}</b><small>${esc(say(c, d))}</small></span><select class="s-sel" aria-label="${esc(c.t)}"><option value="">Leave as it is</option>${d.gone && !c.whole ? `<option value="missing" selected>Bring back what's missing</option>` : ""}<option value="exact"${c.whole && d.gone ? " selected" : ""}>${c.whole ? "Bring it back" : "Put back exactly as it was"}</option></select></div>`; }).filter(Boolean);
      list.innerHTML = rows.length ? rows.join("") : `<p class="tb-same">${NX.icon("check", 20)}Everything is the same as it was then.</p>`; list.scrollTop = 0; ready();
    }
    async function fill(pick) {
      let L = []; try { L = (await NX.api("POST", "/store/copies", { u: me })).copies; } catch (e) { list.innerHTML = `<p class="s-note">${esc(e.message)}</p>`; return; } if (!o.isConnected) return;
      days.innerHTML = L.map((x) => { const [a, b] = when(x.id); return `<button role="option" data-day="${esc(x.id)}"><b>${esc(a)}</b><small>${esc(b)}</small></button>`; }).join("");
      if (!L.length) { list.innerHTML = `<p class="s-note">There are no copies yet. The first one is made the next time something changes on a new day.</p>`; return; } show(pick && L.some((x) => x.id === pick) ? pick : L[0].id);
    }
    days.onclick = (e) => { const b = e.target.closest("[data-day]"); if (b && !busy) show(b.dataset.day); }; list.onchange = ready;
    $("[data-tb=no]").onclick = close;
    $("[data-tb=keep]").onclick = async (e) => { const b = e.currentTarget; b.disabled = true; try { await NX.saveNow(); await NX.api("POST", "/store/keep", { u: me }); NX.toast("A copy of how things are now is kept."); await fill(cur); } catch (er) { NX.toast(er.message); } b.disabled = false; };
    go.onclick = async () => {
      const todo = [...list.querySelectorAll(".tb-row")].map((r) => [C.find((c) => c.k === r.dataset.k), r.querySelector("select").value]).filter((x) => x[1]); if (!todo.length || !was) return; busy = true; ready(); go.textContent = "Bringing back...";
      try {
        // their windows close first: open apps keep their things in memory and would save over what came back
        const open = [...NX.wins.values()].filter((w) => todo.some(([c]) => c.app && !c.doc && c.app === (w.base || w.id))).map((w) => w.id); for (const id of open) NX.close(id, true);
        await new Promise((r) => setTimeout(r, 420)); await NX.saveNow(); await NX.api("POST", "/store/keep", { u: me }); if (!NX.me || NX.me.id !== me) return;
        const said = [], evs = new Set(), shown = [];
        for (const [c, mode] of todo) {
          const a = parse(was["d:" + c.k]), now = NX.data(c.k, null), d = compare(c, a, now); if (!d) continue; if (c.doc) { shown.push(await docBack(c, a)); said.push(c.t); continue; } const v = mix(c, mode, a, now); NX.setData(c.k, v);
          if (c.bin) { const ids = new Set(listOf(c, v).map((x) => x.x && x.x.id)), G = NX.data(c.bin, null); if (Array.isArray(G)) NX.setData(c.bin, G.filter((x) => !ids.has(x.id))); } // (what came back leaves Recently deleted)
          for (const n of c.also || []) { const x = parse(was["d:" + n]), y = NX.data(n, null) || []; if (Array.isArray(x)) NX.setData(n, mode === "exact" ? x : [...y, ...x.filter((g) => !y.some((h) => h.id === g.id))]); }
          (c.ev || []).forEach((e) => evs.add(e)); said.push(mode === "missing" ? d.gone + " " + c.w[d.gone === 1 ? 0 : 1] : c.t);
        }
        evs.forEach((e) => document.dispatchEvent(new CustomEvent(e))); if (NX.deskNotes) NX.deskNotes(); if (NX.deskWidgets) NX.deskWidgets(); await NX.saveNow(); close(); open.forEach((id) => NX.open(id));
        for (const [app, id] of shown) { if (!NX.winsOf(app).length) NX.open(app); if (!NX.wins.has(id)) NX.openNew(app, null, id); NX.focus(id); }
        NX.toast("Back again: " + (said.length > 3 ? said.slice(0, 3).join(", ") + " and " + (said.length - 3) + " more" : said.join(", ")) + ". How things were just before is kept too.");
      } catch (e) { busy = false; go.textContent = "Bring back"; ready(); NX.toast(e.message || "That didn't work. Nothing was changed."); }
    };
    fill(); NX.focusSoon(() => $("[data-tb=no]"), 30);
  };
})();
