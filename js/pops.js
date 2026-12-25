// Messages, volume and brightness in front of apps (4.9): while an app covers Nebulux OS, they also show in a small
// window of their own (pop.html), in the same place. The system helper brings it in front and puts it away.
"use strict";
(function () {
  if (!NX.native || typeof BroadcastChannel !== "function") return;
  const ch = new BroadcastChannel("nx-pop"), acts = new Map(), api = (p, b) => NX.api("POST", p, b || {}).catch(() => ({})); let n = 0, on = "", off = 0, pin = null, pins = 0, keeps = [];
  const hide = () => { clearTimeout(off); if (!on) return; on = ""; if ((kept() || pin) && NX.me && NX.xfront) return still(); api("/pop", { on: false }); };
  function show(el, kind, ms, act) {
    if (!NX.me || !NX.xfront || !el) return; const r = el.getBoundingClientRect(), k = devicePixelRatio || 1, root = document.documentElement, id = ++n; acts.clear(); if (act) acts.set(id, act);
    const c = el.cloneNode(true); c.classList.remove("out"); c.hidden = false; ch.postMessage({ html: c.outerHTML, id, look: { theme: root.dataset.theme, ct: root.dataset.ct, cls: root.className, css: root.style.cssText.replace(/--wall:[^;]*;?/, "") } });
    const w = Math.ceil(((el.offsetWidth || r.width) + 1) * k), h = Math.ceil((el.offsetHeight || r.height) * k), box = document.getElementById("toasts").getBoundingClientRect(), mine = el.parentNode && el.parentNode.id === "toasts", at = kind === "msg" || kind === "bar" ? [Math.round(mine ? box.right * k - w : r.left * k), Math.round(mine ? box.bottom * k - h : r.top * k)] : undefined, key = kind + w + "x" + h + (at || ""); // (at: where it is on the desktop, in the screen's own pixels. One more pixel: a width with a fraction is told as a whole number, and then the text didn't fit any more)
    if (on !== key || (kind === "pin" && ++pins % 4 === 0)) { on = key; api("/pop", { on: true, kind, w, h, k, at }).then((r) => { if (r.seen && on === key) { on = ""; return still(); } /* (it's there to see on the desktop: the window is free for a card that waits, and the next message asks again) */ if (!r.ok && kind === "keep" && kept() === el && NX.inFront) { on = ""; NX.inFront(el); } }); } clearTimeout(off); if (ms) off = setTimeout(hide, ms);
  }
  // 5.1: the performance card pinned from the Game Bar, in the corner at the top, over programs and games too. There's one window
  // for this and for messages, so a message takes its place for a moment. (Its place is asked for again every few seconds: a
  // game that fills the screen has no title bar to keep free.)
  // A card that waits for an answer (an alarm, a routine that's about to turn the computer off) stays there until it has one, and the
  // program keeps the keyboard: before, it took it away while you were typing. A click there presses the same button of the card itself.
  // It goes away by itself once the card isn't in the page any more.
  const kept = () => { keeps = keeps.filter((e) => e.isConnected); return keeps[keeps.length - 1] || null; };
  const still = () => { const k = kept(); if ((k || pin) && NX.me && NX.xfront) { if (!on || /^(pin|keep)/.test(on)) { if (k) show(k, "keep", 0, (i) => { const b = i >= 0 ? k.querySelectorAll("button")[i] : k.querySelector(".al-txt"); if (b) b.click(); }); else show(pin, "pin", 0); } } else if (/^(pin|keep)/.test(on)) hide(); };
  NX.popPin = (el) => { pin = el; still(); };
  NX.popKeep = (el) => { if (el && el.isConnected && !keeps.includes(el)) keeps.push(el); still(); };
  document.addEventListener("nx:sys", (e) => { if (e.detail && e.detail.windows && (keeps.length || pin || /^(pin|keep)/.test(on))) setTimeout(still, 0); });
  const toast = NX.toast; NX.toast = (text, act, pic, rich) => { toast(text, act, pic, rich); if (!NX.me || (NX.prefs().dnd && !(rich && rich.prio)) || !NX.xfront || NX.autoQuiet()) return; const B = NX.toastBtn(act), go = B ? B.go : typeof act === "function" ? act : null, el = document.querySelector("#toasts .toast:last-child"), ms = Math.max(Math.max(3.2, +NX.prefs().toastSecs || 3.2) * 1000, (B && +B.ms) || 0);
    // over a full-screen video or game it waits in the notification center instead (5.0.1)
    if (NX.prefs().dndFull === false) { show(el, "msg", ms, go); return; } NX.api("GET", "/windows/fullfront").catch(() => ({})).then((r) => { if (!r.full && el && el.isConnected) show(el, "msg", ms, go); }); };
  NX.popEl = (el, ms, act) => show(el, "msg", ms, act);
  // 5.0.0: notifications from websites (Gmail, chats...) and Linux apps come in through the helper; clicking one opens
  // what it was about (the app that sent it is told)
  NX.extNotify = async (n) => { if (!n || !NX.me) return; const p = NX.prefs(), seen = (p.notifySeen || []).filter((x) => x !== n.app);
    if ((p.notifySeen || [])[0] !== n.app) NX.setPref("notifySeen", [n.app, ...seen].slice(0, 24)); // listed in Settings > Accessibility > Notifications from apps and websites
    if ((p.notifyOff || []).includes(n.app)) { NX.api("POST", "/notify/close", { id: n.id }).catch(() => {}); return; } // you turned that one off
    const head = n.app === "Website" ? "" : n.app + ": ", text = (head + n.title + (n.body ? " - " + n.body : "")).slice(0, 180), rich = { head: n.app === "Website" ? "Website" : n.app, title: n.title || n.app, body: n.body, prio: (p.notifyPrio || []).includes(n.app) }, go = n.click ? () => NX.api("POST", "/notify/act", { id: n.id }).catch(() => {}) : null;
    if (NX.xfront && NX.prefs().dndFull !== false && (await NX.api("GET", "/windows/fullfront").catch(() => ({}))).full) { NX.notes.unshift({ text, at: Date.now(), act: go, pic: n.pic || "", rich }); NX.notes.length = Math.min(NX.notes.length, 30); NX.unread = (NX.unread || 0) + 1; const c = document.getElementById("tb-badge"); if (c) { c.textContent = NX.unread > 9 ? "9+" : NX.unread; c.hidden = false; } return; } // full screen: it waits in the notification center
    NX.toast(text, go || undefined, n.pic, rich); };
  NX.onOsd = (el) => show(el, "bar", 1400);
  NX.popBar = (el, ms, act) => show(el, "bar", ms, act); // Live captions over an app (4.10.1)
  ch.onmessage = (e) => { const d = e.data || {}; if (!d.click) return; const f = acts.get(d.click); acts.clear(); if (on.startsWith("keep")) { if (f && NX.me) f(d.b); still(); return; } hide(); if (f && NX.me) { try { f(); } catch (x) { /* fine */ } } else if (NX.xfront) NX.realFocus(NX.xfront); };
  // the on-screen keyboard over an app: a window of its own (osk.html), and what it types goes to the app
  const kb = new BroadcastChannel("nx-osk"), osk = NX.osk; let kbOn = false; const look = () => { const r = document.documentElement; kb.postMessage({ look: { theme: r.dataset.theme, ct: r.dataset.ct, cls: r.className.replace(/\bnx-float\b/, ""), css: r.style.cssText.replace(/--wall:[^;]*;?/, "") } }); };
  const kbOff = () => { if (kbOn) { kbOn = false; api("/osk", { on: false }); } };
  if (osk) NX.osk = (want) => { if (kbOn) { if (want !== true) kbOff(); return; } if (NX.xfront && want !== false) { osk(false); kbOn = true; const k = devicePixelRatio || 1; NX.api("POST", "/osk", { on: true, w: Math.min(860, innerWidth) * k, h: 300 * k }).then(look).catch((e) => { kbOn = false; NX.toast(e.message); }); return; } osk(want); };
  let word = "", wordWin = null, q = Promise.resolve(); const send = (b) => (q = q.then(() => api("/osk/key", b)));
  const offer = () => kb.postMessage({ sug: NX.words && word ? NX.words.suggest(word) : [] });
  kb.onmessage = (e) => { const d = e.data || {}; if (d.hello) return look(); if (!kbOn || !NX.me) return; if (d.key === "close") return kbOff();
    if (NX.xfront !== wordWin) { word = ""; wordWin = NX.xfront; }
    if (d.pick) { const w = String(d.pick); if (!/^[A-Za-z']{1,30}$/.test(w)) return; for (let i = 0; i < word.length; i++) send({ key: "bs" }); send({ text: w + " ", word: true }); word = ""; offer(); return; }
    if (d.text) { word = /^[A-Za-z']$/.test(d.text) ? (word + d.text).slice(-30) : ""; send({ text: d.text }); }
    else if (d.key) { word = d.key === "bs" ? word.slice(0, -1) : ""; send({ key: d.key }); }
    offer(); };
  document.addEventListener("nx:signin", () => setTimeout(() => { if (NX.me) api("/pop/ready"); }, 500)); // (the window is made once, behind everything)
  const L = document.getElementById("lock"); if (L) new MutationObserver(() => { if (!NX.me) { hide(); kbOff(); } }).observe(L, { attributes: true, attributeFilter: ["hidden"] });
})();
