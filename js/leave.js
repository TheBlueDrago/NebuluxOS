// Nebulux OS 5.1: nothing you made is lost when the computer turns off, restarts or updates, or when you sign out.
//  - An app with work that isn't in its file yet asks first (Save, Don't save or Cancel), one app after another. Cancel stops it all.
//  - Something still running (copying files, making a video, installing an app) can finish first.
//  - When nobody can answer (the lock screen, or an update at night), a copy of the work is kept and said at the next sign-in.
// An app takes part with win.unsaved() (what isn't saved, or ""), win.mayClose() (asks), win.rescue() (keeps a copy without asking),
// win.flush() (puts what was just typed into the app's own storage now), and NX.job(id, text) for something that takes a while.
"use strict";
(function () {
  const jobs = new Map(), esc = (s) => NX.esc(s), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const SAY = { restart: ["Restart", "Then the computer restarts.", "The computer restarts"], off: ["Shut down", "Then the computer shuts down.", "The computer shuts down"], out: ["Sign out", "Then you're signed out.", "You're signed out"], update: ["Update", "Then Nebulux OS updates.", "Nebulux OS updates"] };
  NX.job = (id, text) => { if (text) jobs.set(id, String(text)); else jobs.delete(id); };
  NX.jobsDone = async (ms) => { const end = Date.now() + ms; while (jobs.size && Date.now() < end) await sleep(60); return !jobs.size; };
  // everything typed in the last moment goes into storage now (before locking, sleeping, turning off, or when the page goes away)
  NX.flushAll = () => { const P = []; for (const w of NX.wins.values()) try { if (w.flush) P.push(w.flush()); } catch (e) { console.error(e); } document.dispatchEvent(new CustomEvent("nx:flush")); return Promise.allSettled(P); };
  addEventListener("pagehide", () => { NX.flushAll(); }, true);

  const what = (w) => { try { return (!w.el.classList.contains("closing") && w.unsaved && w.unsaved()) || ""; } catch (e) { return ""; } }, work = () => [...NX.wins.values()].filter(what), appOf = (w) => (NX.apps[w.el.dataset.app] || w.app || {}).name || "an app";
  NX.unsavedWork = () => work().map((w) => ({ id: w.id, app: appOf(w), what: what(w) }));

  // ---------- copies, when nobody can answer ----------
  NX.rescueAll = async (uid) => {
    const out = [];
    for (const w of work()) if (w.rescue) try { const app = appOf(w), r = await w.rescue(); if (r && r.path) out.push({ name: r.name || NX.fs.base(r.path), path: r.path, app, at: Date.now() }); } catch (e) { console.error(e); }
    if (out.length && uid) { NX.keepFor(uid, "rescued", [...(NX.dataOf(uid, "rescued", null) || []), ...out].slice(-20)); if (NX.filesChanged) NX.filesChanged(); }
    return out;
  };
  document.addEventListener("nx:signin", () => {
    const L = NX.data("rescued", null) || []; if (!L.length) return;
    setTimeout(() => { if (!NX.me) return; const L2 = NX.data("rescued", null) || []; if (!L2.length) return; NX.setData("rescued", []); const a = L2[L2.length - 1], n = L2.length, go = () => NX.open("files", { path: NX.fs.parent(a.path), select: a.path });
      NX.toast(n === 1 ? `Your work in ${a.app} wasn't saved before the computer turned off, so a copy was kept: ${a.name}.` : `${n} things weren't saved before the computer turned off, so copies were kept. The newest is ${a.name}.`, { label: "Show it", go, ms: 15000 }); }, 2500);
  });

  // ---------- the power button, the lid or a program turns the computer off, or puts it to sleep ----------
  // Nobody can be asked any more: copies of what isn't saved are kept, everything goes to the drive, and then the computer
  // goes on (system/helper/lastcall.js waits for this, 15 seconds at most). Before sleep, the screen is locked first (3 seconds
  // at most), so your desktop isn't on the screen for a moment when the computer wakes up.
  let offBy = false;
  NX.lastCall = async (kind) => {
    const o = document.getElementById("off"), sh = NX.shell || {};
    if (kind === "back") { if (offBy) { offBy = false; o.hidden = true; o.innerHTML = ""; } return; } // (turning off was called off)
    const t0 = performance.now(), T = [], mark = (k) => T.push(k + " " + Math.round(performance.now() - t0)); // (how long each step took goes into the start-up log)
    if (kind === "nap") {
      const most = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), sleep(ms)]); // (saving and drawing at the same time)
      try { if (sh.wakeLock) sh.wakeLock(); mark("locked"); await sleep(0); await Promise.all([most(new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), 150).then(() => mark("drawn")), most(NX.tucked, 1000).then(() => mark("apps")), most(NX.flushAll().then(() => NX.saveNow(900)), 1000).then(() => mark("saved"))]); } catch (e) { console.error(e); mark("error"); }
      NX.api("POST", "/lastcall", { t: T.join(", ") }).catch(() => {}); return;
    }
    NX.api("POST", "/lastcall", { here: true }).catch(() => {});
    try {
      const who = (sh.heldBy && sh.heldBy()) || (NX.me && NX.me.id); if (o.hidden) { offBy = true; o.hidden = false; o.innerHTML = `<div class="off-msg">${NX.icon("logo", 56)}<span class="spin"></span><b>Shutting down</b><small>Keeping your work first.</small></div>`; }
      if (NX.screenRec && NX.screenRec.on()) await Promise.race([NX.screenRec.stop(), sleep(3000)]); mark("shown"); if (who) await Promise.race([NX.rescueAll(who), sleep(6000)]); mark("copies");
      await Promise.race([NX.flushAll(), sleep(2000)]); mark("apps"); await NX.saveNow(3000); mark("saved");
    } catch (e) { console.error(e); mark("error"); }
    NX.api("POST", "/lastcall", { t: T.join(", ") }).catch(() => {});
  };

  // ---------- asking before the computer turns off ----------
  let stop = null; NX.stopLeaving = () => { if (stop) stop(); }; // calls off what's being asked now
  function strip(text, btns) {
    let s = document.getElementById("nx-leave"); if (!s) { s = document.createElement("div"); s.id = "nx-leave"; s.setAttribute("role", "status"); document.body.appendChild(s); }
    s.innerHTML = `${NX.icon("power", 18)}<span>${esc(text)}</span>${btns.map((b, i) => `<button type="button" class="btn sm" data-i="${i}">${esc(b[0])}</button>`).join("")}`; s.onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) btns[+b.dataset.i][1](); };
  }
  const running = async (kind) => {
    const L = [...jobs.values()]; if (!NX.native || kind === "out") return L; // (signing out doesn't stop what the system does)
    try { const r = await Promise.race([NX.api("GET", "/busy"), sleep(1500)]); for (const x of (r && r.list) || []) { const a = x.app ? Object.values(NX.apps).find((y) => y.native && y.native.flatpak === x.app) : null, t = x.app ? "Installing " + (a ? a.name : "an app") : x.text; if (!L.includes(t)) L.push(t); } } catch (e) { /* the system part isn't answering */ }
    return L;
  };
  const one = (w, S) => new Promise((done) => {
    let over = false; const end = (v) => { if (over) return; over = true; clearInterval(t); w.asking = false; done(v); }; NX.focus(w.id); w.asking = true;
    stop = () => { w.el.querySelectorAll(".nx-ask [data-x]").forEach((b) => b.click()); end(false); }; strip(`Save your work in ${appOf(w)} first. ${S[1]}`, [["Cancel", stop]]);
    const t = setInterval(() => { if (NX.wins.get(w.id) !== w) end(true); }, 300); // (it was closed some other way)
    Promise.resolve().then(() => (w.mayClose ? w.mayClose() : true)).then((ok) => end(!!ok), () => end(false));
  });
  // still running: wait for it, go on anyway, or not at all
  const askJobs = (J, S, kind, host) => new Promise((done) => {
    let over = false; const end = (v) => { if (over) return; over = true; clearInterval(t); done(v); }, many = J.length > 1;
    NX.ask(host, { title: many ? J.length + " things aren't done yet" : J[0] + " isn't done yet", text: (many ? J.join(", ") + ". " : "") + (kind === "out" ? "Signing out now stops " : kind === "restart" ? "Restarting now stops " : kind === "update" ? "Updating now stops " : "Shutting down now stops ") + (many ? "them in the middle." : "it in the middle."), ok: S[0] + " when it's done", alt: S[0] + " now" }).then((a) => end(a === true ? "wait" : a === "alt" ? "now" : null));
    const box = host.lastElementChild; if (box && box.classList.contains("nx-ask")) box.classList.add("nx-leaveask"); stop = () => end(null);
    const t = setInterval(async () => { if (!over && !(await running(kind)).length) { end("wait"); if (box) box.remove(); } }, 700); // it finished while the question was open
  });
  const waitJobs = (S, kind) => new Promise((done) => {
    let over = false, left = 0; const t0 = Date.now(), end = (v) => { if (over) return; over = true; clearTimeout(t); done(v); }; let t = 0; stop = () => end(false);
    const look = async () => {
      if (over) return; const J = await running(kind); if (over) return;
      if (J.length) { left = 0; strip(`${J.length > 1 ? J.length + " things are still running" : J[0]}. ${S[2]} when it's done.`, [["Now", () => end("now")], ["Cancel", () => end(false)]]); t = setTimeout(look, 700); return; }
      if (Date.now() - t0 < 15000) return end(true); // a long wait ends with a moment to stop it
      if (!left) left = 11; left--; if (!left) return end(true); strip(`It's done. ${S[2]} in ${left} second${left === 1 ? "" : "s"}.`, [["Now", () => end(true)], ["Cancel", () => end(false)]]); t = setTimeout(look, 1000);
    }; look();
  });
  let going = false;
  // answers true when everything may close. who: the account behind the lock screen, when the computer is locked
  NX.leaving = async (kind, who) => {
    if (going) return false; going = true; const free = NX.frontHold ? NX.frontHold(() => { NX.stopLeaving(); if (kind === "out") NX.toast("You're still signed in."); }) : () => {}, S = SAY[kind] || SAY.off, done = new Set(), L = document.getElementById("lock"), locked = !!(L && !L.hidden);
    try {
      if (locked && who && work().length) await Promise.race([NX.rescueAll(who), sleep(8000)]);
      for (;;) {
        const w = locked ? null : work().find((x) => !done.has(x)); if (w) { if (!(await one(w, S))) return false; done.add(w); continue; }
        const J = await running(kind); if (!J.length) return true;
        const s = document.getElementById("nx-leave"); if (s) s.remove(); const a = await askJobs(J, S, kind, locked ? L : document.body); if (!a) return false; if (a === "now") return true;
        const b = await waitJobs(S, kind); if (!b) return false; if (b === "now") return true;
      }
    } finally { going = false; stop = null; const s = document.getElementById("nx-leave"); if (s) s.remove(); free(); }
  };
})();
