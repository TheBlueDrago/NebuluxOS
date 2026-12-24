// Nebulux OS 4.10.1: Voice access. Nebulux + Ctrl + S (or Settings > Accessibility > Speech) lets you use the computer by
// talking: "open Notepad", "scroll down", "click Save", "show numbers" then "click 4", "type hello", "press enter",
// "close window", "volume up". It listens with the same offline speech engine as voice typing, so nothing leaves this
// computer. "Voice access sleep" stops it acting on what it hears until "wake up". "What can I say" lists the commands.
"use strict";
(function () {
  const NX = window.NX; if (!NX) return;
  let bar = null, help = null, on = false, asleep = false, badges = [], lastSaid = "", errT = 0;
  const MIC = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21"/></svg>';
  const api = (p, b) => NX.api("POST", p, b);
  const keys = (k, times) => api("/voiceaccess/keys", { keys: [].concat(k), times }).catch(() => {});
  const mouse = (b) => api("/voiceaccess/mouse", b).catch(() => {});
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const flat = (s) => norm(s).replace(/ /g, "");

  // ---------- numbers, as the speech engine writes them ("twenty three", or "to" for 2) ----------
  const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const SOUND = { to: 2, too: 2, won: 1, for: 4, fore: 4, ate: 8, tree: 3, free: 3, sex: 6, nein: 9 };
  function num(s) {
    s = norm(s); if (/^\d+$/.test(s)) return +s; const w = s.split(" "); let n = 0, any = false;
    for (const x of w) { if (TENS[x] != null) { n += TENS[x]; any = true; } else if (ONES.includes(x)) { n += ONES.indexOf(x); any = true; } else if (SOUND[x] != null && w.length === 1) { n += SOUND[x]; any = true; } else if (x !== "and" && x !== "number") return null; }
    return any ? n : null;
  }

  // ---------- the bar at the top of the screen ----------
  function draw(msg) {
    if (!bar) {
      bar = document.createElement("div"); bar.id = "va-bar"; bar.setAttribute("role", "status"); bar.setAttribute("aria-live", "polite");
      bar.innerHTML = `<button type="button" class="va-mic" aria-label="Voice access: sleep or wake">${MIC}</button><span class="va-txt"></span><button type="button" class="va-q" aria-label="What can I say?">?</button><button type="button" class="va-x" aria-label="Turn off voice access">${NX.icon ? NX.icon("close", 14) : "x"}</button>`;
      bar.addEventListener("mousedown", (e) => e.preventDefault()); // (the app keeps the keyboard)
      bar.querySelector(".va-mic").onclick = () => (asleep ? wake() : sleep());
      bar.querySelector(".va-q").onclick = () => (help ? closeHelp() : showHelp());
      bar.querySelector(".va-x").onclick = () => off();
      document.body.appendChild(bar); requestAnimationFrame(() => bar && bar.classList.add("in"));
    }
    bar.dataset.state = !on ? "wait" : asleep ? "sleep" : "on";
    const t = bar.querySelector(".va-txt");
    if (msg != null) t.textContent = msg;
    else t.textContent = !on ? "Starting voice access..." : asleep ? "Voice access is sleeping. Say \"wake up\"." : "Listening. Say \"what can I say\" for help.";
    if (NX.xfront && NX.popBar) NX.popBar(bar, 6000, () => {});
  }
  const said = (msg) => { draw(msg); clearTimeout(errT); errT = setTimeout(() => bar && draw(), 4000); };

  const HELP = [
    ["Apps", ["open (app name)", "switch to (app name)", "close window", "minimize window", "maximize window", "restore window", "show desktop", "task view"]],
    ["Clicking", ["click (button name)", "show numbers, then click (number)", "hide numbers", "click", "double click", "right click", "move mouse up, down, left or right"]],
    ["Reading", ["scroll up or down", "scroll to top or bottom", "go back", "go forward", "refresh"]],
    ["Typing", ["type (words)", "press (key), like press enter or press control s", "copy that, cut that, paste that", "undo that, redo that, select all", "start dictation, to talk and type"]],
    ["The computer", ["volume up, volume down, mute", "brightness up or down", "take a screenshot", "search for (words)", "what time is it", "lock the computer"]],
    ["Voice access", ["voice access sleep", "wake up", "turn off voice access", "what can I say"]],
  ];
  function showHelp() {
    closeHelp(); help = document.createElement("div"); help.id = "va-help"; help.setAttribute("role", "dialog"); help.setAttribute("aria-label", "What you can say");
    help.innerHTML = `<div class="va-hh"><b>What you can say</b><button type="button" class="va-hx" aria-label="Close">${NX.icon ? NX.icon("close", 14) : "x"}</button></div><div class="va-hb">${HELP.map(([h, L]) => `<section><h4>${NX.esc(h)}</h4><ul>${L.map((x) => `<li>${NX.esc(x)}</li>`).join("")}</ul></section>`).join("")}</div>`;
    help.addEventListener("mousedown", (e) => { if (!e.target.closest("button")) e.preventDefault(); });
    help.querySelector(".va-hx").onclick = closeHelp; document.body.appendChild(help);
    if (NX.xfront && NX.popEl) NX.popEl(help, 30000, closeHelp);
  }
  function closeHelp() { if (help) { help.remove(); help = null; } }

  // ---------- numbers on what can be clicked ----------
  const SEL = 'button, a[href], [role=button], [role=tab], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=option], [role=link], [role=checkbox], [role=switch], [role=radio], [role=treeitem], input:not([type=hidden]), select, textarea, summary, label.tg';
  const mine = (el) => !!el.closest("#va-bar, #va-help, .va-num");
  function clickables() {
    const W = innerWidth, H = innerHeight, out = [], seen = [];
    for (const el of document.querySelectorAll(SEL)) {
      if (mine(el) || el.disabled) continue; const r = el.getBoundingClientRect(); if (r.width < 6 || r.height < 6 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H || r.width * r.height > W * H * 0.4) continue;
      const cx = Math.min(W - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(H - 1, Math.max(0, r.top + r.height / 2)), hit = document.elementFromPoint(cx, cy);
      if (!hit || !(hit === el || el.contains(hit) || (hit.contains(el) && el.tagName === "INPUT"))) continue;
      if (seen.some((s) => Math.abs(s.left - r.left) < 3 && Math.abs(s.top - r.top) < 3 && Math.abs(s.width - r.width) < 3)) continue; seen.push(r); out.push(el);
      if (out.length >= 99) break;
    }
    return out;
  }
  const nameOf = (el) => { const lb = el.getAttribute("aria-labelledby"), byId = lb && document.getElementById(lb); return norm(el.getAttribute("aria-label") || (byId && byId.textContent) || el.innerText || el.textContent || el.title || el.placeholder || (el.tagName === "INPUT" && /^(button|submit)$/i.test(el.type) ? el.value : "") || (el.querySelector("img[alt]") || {}).alt || ""); };
  function hideNumbers() { for (const b of badges) b.n.remove(); badges = []; }
  function showNumbers(list) {
    hideNumbers(); const L = list || clickables(); if (!L.length) { said("There's nothing to click here."); return false; }
    L.forEach((el, i) => { const r = el.getBoundingClientRect(), n = document.createElement("span"); n.className = "va-num"; n.textContent = i + 1; n.style.left = Math.max(0, r.left) + "px"; n.style.top = Math.max(0, r.top) + "px"; document.body.appendChild(n); badges.push({ el, n }); });
    said(list ? "Say \"click\" and a number." : "Say \"click\" and a number, or \"hide numbers\"."); return true;
  }
  function press(el) {
    hideNumbers(); if (!document.contains(el)) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(checkbox|radio|button|submit|reset|range|color|file)$/i.test(el.type || "")) { el.focus(); if (el.tagName === "SELECT" && el.showPicker) try { el.showPicker(); } catch (e) { /* not now */ } return; }
    el.scrollIntoView({ block: "nearest" }); el.focus({ preventScroll: true }); el.click();
  }
  function clickName(want) {
    if (NX.xfront) { said("In this program, say \"click\" to click where the pointer is, or \"move mouse\"."); return; }
    const w = norm(want), wf = flat(want), L = clickables().map((el) => [el, nameOf(el)]).filter(([, n]) => n);
    let hits = L.filter(([, n]) => n === w || flat(n) === wf);
    if (!hits.length) hits = L.filter(([, n]) => n.startsWith(w + " ") || n.split(" ").includes(w));
    if (!hits.length && w.length > 2) hits = L.filter(([, n]) => flat(n).includes(wf));
    if (!hits.length) { said("I couldn't find \"" + want + "\". Say \"show numbers\" to see what can be clicked."); return; }
    if (hits.length === 1) { press(hits[0][0]); said("Clicked " + want + "."); return; }
    showNumbers(hits.map(([el]) => el).slice(0, 99));
  }

  // ---------- apps ----------
  function findApp(name) {
    const w = flat(name).replace(/^nebulux/, ""); if (!w) return null; let best = null, score = 0;
    for (const [id, a] of Object.entries(NX.apps || {})) {
      if (!a || !a.name || a.hidden || a.transient) continue; const n = flat(a.name), s = n.replace(/^nebulux/, "");
      const sc = n === w || s === w ? 3 : s.startsWith(w) || n.startsWith(w) ? 2 : w.length > 3 && (s.includes(w) || w.includes(s)) ? 1 : 0;
      if (sc > score) { best = id; score = sc; }
    }
    return best;
  }
  function openApp(name) {
    const id = findApp(name); if (!id) { said("I couldn't find an app called \"" + name + "\"."); return; }
    const top = NX.topWin && NX.topWin(); if (top && top.id === id && !NX.xfront) { said(NX.apps[id].name + " is open."); return; }
    const open = [...NX.wins.values()].find((x) => x.id === id); if (open) NX.focus(open.id); else NX.open(id);
    said("Opened " + NX.apps[id].name + ".");
  }
  function switchTo(name) {
    const id = findApp(name); const w = id && [...NX.wins.values()].find((x) => x.id === id);
    if (w) { NX.focus(w.id); said("Switched to " + NX.apps[id].name + "."); return; }
    if (id && NX.nativeShow && NX.isNative && NX.isNative(id)) { NX.nativeShow(id); said("Switched to " + NX.apps[id].name + "."); return; }
    openApp(name);
  }
  const top = () => (NX.topWin ? NX.topWin() : null);
  function winAct(act) {
    if (NX.xfront) {
      if (act === "close") api("/windows/close", { id: NX.xfront }).catch(() => {});
      else if (act === "min") mouse({ act: "min" });
      else if (act === "max" || act === "restore") api("/windows/snap", { id: NX.xfront, zone: act === "max" ? "max" : "restore" }).catch(() => {});
      return true;
    }
    const w = top(); if (!w) { said("There's no window open."); return false; }
    if (act === "close") NX.close(w.id); else if (act === "min") NX.minimize(w.id); else if (act === "max" ? !w.max : w.max) NX.toggleMax(w.id);
    return true;
  }
  // scrolls the window in front (Nebulux OS's own apps), or turns the mouse wheel over a program
  function scroll(dir) {
    if (NX.xfront) { if (dir === "top" || dir === "bottom") keys(dir === "top" ? "ctrl+Home" : "ctrl+End"); else mouse({ act: dir, times: 5 }); return; }
    const w = top(); const body = w ? w.el.querySelector(".win-body") || w.el : document.body, r = body.getBoundingClientRect();
    let el = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 200));
    while (el && el !== document.body) { const cs = getComputedStyle(el); if ((el.scrollHeight > el.clientHeight + 4 && /(auto|scroll)/.test(cs.overflowY)) || (dir === "left" || dir === "right") && el.scrollWidth > el.clientWidth + 4 && /(auto|scroll)/.test(cs.overflowX)) break; el = el.parentElement; }
    if (!el || el === document.body) { const all = body.querySelectorAll("*"); el = [...all].find((x) => x.scrollHeight > x.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(x).overflowY)) || null; }
    if (!el) { said("There's nothing to scroll here."); return; }
    const h = el.clientHeight * 0.8, wd = el.clientWidth * 0.8;
    if (dir === "top") el.scrollTo({ top: 0, behavior: "smooth" }); else if (dir === "bottom") el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    else el.scrollBy({ top: dir === "up" ? -h : dir === "down" ? h : 0, left: dir === "left" ? -wd : dir === "right" ? wd : 0, behavior: "smooth" });
  }
  const editable = (el) => !!el && ((el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && /^(text|search|email|url|tel|password|number|)$/i.test(el.type || ""))) && !el.readOnly && !el.disabled || el.isContentEditable);
  function typeText(t) {
    if (!t) return; const a = document.activeElement;
    if (!NX.xfront && editable(a)) {
      if (a.isContentEditable) document.execCommand("insertText", false, t);
      else { const before = a.value.slice(0, a.selectionStart || 0), s = (before && !/\s$/.test(before) ? " " : "") + t; a.setRangeText(s, a.selectionStart, a.selectionEnd, "end"); a.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: s })); }
      return;
    }
    api("/voicetype/type", { text: t }).catch(() => {});
  }
  // "press control shift s" -> ctrl+shift+s
  const KEYN = { enter: "Return", return: "Return", tab: "Tab", escape: "Escape", space: "space", backspace: "BackSpace", "back space": "BackSpace", delete: "Delete", up: "Up", down: "Down", left: "Left", right: "Right", home: "Home", end: "End", "page up": "Page_Up", "page down": "Page_Down", insert: "Insert" };
  const MODS = { control: "ctrl", ctrl: "ctrl", alt: "alt", shift: "shift", windows: "super", nebulux: "super", super: "super" };
  function keyOf(words) {
    let w = norm(words).replace(/^the /, ""), times = 1; const m = /^(.*?) (\w+) times$/.exec(w); if (m && num(m[2])) { w = m[1]; times = num(m[2]); }
    const mods = []; let rest = w; for (;;) { const mm = /^(\w+) (.+)$/.exec(rest); if (mm && MODS[mm[1]]) { mods.push(MODS[mm[1]]); rest = mm[2]; } else break; }
    let k = KEYN[rest] || (/^f(\d{1,2})$/.test(rest) ? rest.toUpperCase() : null) || (/^[a-z0-9]$/.test(rest) ? rest : null);
    if (!k && rest.length > 1 && /^[a-z]+$/.test(rest) && mods.length) { const n = num(rest); if (n != null && n < 10) k = String(n); else k = rest[0]; } // ("control s", and the engine's "control ess")
    if (!k) { const n = num(rest); if (n != null && n < 10) k = String(n); }
    return k ? { key: [...mods, k].join("+"), times } : null;
  }

  // ---------- what was said ----------
  function run(text) {
    const t = norm(text); if (!t) return null; let m;
    if (asleep) { if (/^(voice access )?(wake up|start listening|listen)$/.test(t)) { wake(); return "wake"; } return null; }
    if (/^(voice access )?(sleep|go to sleep|stop listening)$/.test(t)) { sleep(); return "sleep"; }
    if (/^(turn off|stop|close|exit) voice access$/.test(t)) { off(); return "off"; }
    if (/^(what can i say|show (all )?commands|voice access help|help)$/.test(t)) { showHelp(); said("Here's what you can say."); return "help"; }
    if (/^(hide|close) (the )?(help|commands)$/.test(t)) { closeHelp(); return "hidehelp"; }
    if (/^(show|display) numbers$/.test(t)) { if (NX.xfront) { said("Numbers work in Nebulux OS apps. In this program, say \"click\" or \"move mouse\"."); return "numbers-x"; } showNumbers(); return "numbers"; }
    if (/^(hide|clear|remove) numbers$/.test(t)) { hideNumbers(); said(); return "hidenumbers"; }
    if ((m = /^(?:click|choose|press|tap|pick) (?:number )?(.+)$/.exec(t)) && badges.length && num(m[1]) != null) { const b = badges[num(m[1]) - 1]; if (b) { press(b.el); said("Clicked " + num(m[1]) + "."); return "number"; } }
    if (badges.length && num(t) != null && badges[num(t) - 1]) { press(badges[num(t) - 1].el); said("Clicked " + num(t) + "."); return "number"; }
    if (/^(click|left click)( that)?$/.test(t)) { mouse({ act: "click" }); return "click"; }
    if (/^double click( that)?$/.test(t)) { mouse({ act: "double" }); return "double"; }
    if (/^right click( that)?$/.test(t)) { mouse({ act: "right" }); return "right"; }
    if ((m = /^move (?:the )?(?:mouse|pointer|cursor) (up|down|left|right)(?: (?:a )?(little|lot|more))?$/.exec(t))) { const d = m[2] === "little" ? 25 : m[2] === "lot" ? 300 : 100; mouse({ act: "move", dx: m[1] === "left" ? -d : m[1] === "right" ? d : 0, dy: m[1] === "up" ? -d : m[1] === "down" ? d : 0 }); return "move"; }
    if ((m = /^(?:click|tap|select) (.+)$/.exec(t))) { clickName(m[1]); return "clickname"; }
    if ((m = /^(?:open|start|launch|run) (.+)$/.exec(t))) { openApp(m[1]); return "open"; }
    if ((m = /^(?:switch|go) to (.+)$/.exec(t)) && !/^(sleep|the top|top|the bottom|bottom)$/.test(m[1])) { switchTo(m[1]); return "switch"; }
    if (/^close (the )?(window|that|this|app)$/.test(t)) { if (winAct("close")) said("Closed the window."); return "close"; }
    if (/^minimi[sz]e (the )?(window|that|this|app)$/.test(t)) { if (winAct("min")) said("Minimized the window."); return "min"; }
    if (/^maximi[sz]e (the )?(window|that|this|app)$/.test(t)) { if (winAct("max")) said("Maximized the window."); return "max"; }
    if (/^restore (the )?(window|that|this|app)$/.test(t)) { if (winAct("restore")) said("Restored the window."); return "restore"; }
    if (/^(show (the )?desktop|minimi[sz]e (all|everything))$/.test(t)) { NX.showDesktop(); said("Showing the desktop."); return "desk"; }
    if (/^(show )?task view$/.test(t)) { if (NX.taskView) NX.taskView(); return "taskview"; }
    if (/^(open |show )?(the )?start( menu)?$/.test(t)) { if (NX.shell && NX.shell.toggleStart) NX.shell.toggleStart(true); return "start"; }
    if ((m = /^scroll (up|down|left|right)$/.exec(t))) { scroll(m[1]); return "scroll"; }
    if ((m = /^scroll to (?:the )?(top|bottom)$/.exec(t))) { scroll(m[1]); return "scroll"; }
    if (/^(go back|back)$/.test(t)) { keys("alt+Left"); return "back"; }
    if (/^(go forward|forward)$/.test(t)) { keys("alt+Right"); return "forward"; }
    if (/^(refresh|reload)( (the )?page)?$/.test(t)) { keys("F5"); return "refresh"; }
    if (/^(copy|copy that)$/.test(t)) { keys("ctrl+c"); said("Copied."); return "copy"; }
    if (/^(cut|cut that)$/.test(t)) { keys("ctrl+x"); return "cut"; }
    if (/^(paste|paste that|paste it)$/.test(t)) { keys("ctrl+v"); return "paste"; }
    if (/^(undo|undo that)$/.test(t)) { keys("ctrl+z"); return "undo"; }
    if (/^(redo|redo that)$/.test(t)) { keys("ctrl+y"); return "redo"; }
    if (/^select all$/.test(t)) { keys("ctrl+a"); return "selectall"; }
    if (/^(save|save that|save it)$/.test(t)) { keys("ctrl+s"); return "save"; }
    if ((m = /^press (.+)$/.exec(t))) { const k = keyOf(m[1]); if (!k) { said("I don't know the key \"" + m[1] + "\"."); return "nokey"; } keys(k.key, k.times); said("Pressed " + m[1] + "."); return "key"; }
    if ((m = /^(?:type|write) (.+)$/.exec(String(text).trim()))) { typeText(m[1]); return "type"; }
    if (/^(start dictation|start voice typing|dictate|voice typing)$/.test(t)) { if (NX.voiceType) NX.voiceType.start(); return "dictate"; }
    if (/^(stop dictation|stop voice typing)$/.test(t)) { if (NX.voiceType) NX.voiceType.close(); return "stopdictate"; }
    if ((m = /^(?:turn (?:the )?)?volume (up|down)$/.exec(t))) { NX.hwKey("vol-" + m[1]); return "vol"; }
    if (/^(mute|unmute)( (the )?(sound|volume|computer))?$/.test(t)) { NX.hwKey("mute"); return "mute"; }
    if ((m = /^(?:turn (?:the )?)?brightness (up|down)$/.exec(t))) { NX.hwKey("bright-" + m[1]); return "bright"; }
    if (/^take (a )?screenshot$/.test(t)) { if (NX.screenshot) NX.screenshot(); return "shot"; }
    if ((m = /^(?:search (?:the web |google |the internet )?for|google|look up) (.+)$/.exec(t))) { if (NX.searchWeb) NX.searchWeb(m[1]); said("Searching for " + m[1] + "."); return "search"; }
    if (/^what time is it$/.test(t)) { said("It's " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + "."); return "time"; }
    if (/^lock (the )?(computer|screen|pc)$/.test(t)) { if (NX.shell && NX.shell.lockKeep) NX.shell.lockKeep(); return "lock"; }
    said("\"" + text + "\" isn't a command. Say \"what can I say\" for help.");
    return null;
  }

  // ---------- turning it on and off ----------
  async function start() {
    if (bar && on) return; asleep = false; draw();
    try { await api("/voiceaccess/start"); } catch (e) { draw(e.message); return; }
    NX.setData("voice-access-on", true); document.dispatchEvent(new CustomEvent("nx:voiceaccess", { detail: true }));
  }
  function off() {
    api("/voiceaccess/stop").catch(() => {}); on = false; asleep = false; hideNumbers(); closeHelp(); clearTimeout(errT);
    if (bar) { bar.remove(); bar = null; } NX.setData("voice-access-on", false); document.dispatchEvent(new CustomEvent("nx:voiceaccess", { detail: false }));
  }
  function sleep() { asleep = true; hideNumbers(); draw(); }
  function wake() { asleep = false; draw(); }
  const toggle = () => (bar ? off() : start());
  NX.vaEvent = (d) => {
    if (!bar) return;
    if (d.error) { on = false; draw(d.error); return; }
    if (d.on === true) { on = true; draw(); return; }
    if (d.on === false) { on = false; draw("Voice access stopped. Press Nebulux + Ctrl + S to start it again."); return; }
    if (d.partial != null) { if (d.partial && !asleep) draw(d.partial); return; }
    if (d.text != null) {
      if (!d.text || (NX.voiceType && NX.voiceType.isOn() && !/stop (dictation|voice typing)/.test(norm(d.text)))) return; // (voice typing is writing these words)
      lastSaid = d.text; const before = bar.querySelector(".va-txt").textContent, r = run(d.text); if (r && bar && bar.querySelector(".va-txt").textContent === before) draw(); // (a command that says nothing back: the bar goes back to Listening)
    }
  };
  NX.voiceAccess = { start, off, toggle, run, isOn: () => !!bar, isAsleep: () => asleep, last: () => lastSaid, numbers: () => badges.length };
  addEventListener("keydown", (e) => { if (NX.meta(e) && e.ctrlKey && !e.altKey && !e.shiftKey && /^s$/i.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); if (NX.metaUsed) NX.metaUsed(); toggle(); } else if (badges.length && e.key === "Escape") hideNumbers(); }, true);
  document.addEventListener("nx:key", (e) => { if (e.detail === "voiceaccess") toggle(); });
  addEventListener("resize", () => { if (badges.length) hideNumbers(); });
  document.addEventListener("scroll", () => { if (badges.length) hideNumbers(); }, true);
  // it starts again after signing in if it was on (or "Start voice access when I sign in" is on)
  document.addEventListener("nx:signin", () => { if (NX.native && (NX.data("voice-access-on", false) || NX.prefs().vaAuto) && !bar) setTimeout(start, 1500); });
  const L = document.getElementById("lock"); if (L) new MutationObserver(() => { if (!NX.me && bar) { api("/voiceaccess/stop").catch(() => {}); on = false; hideNumbers(); closeHelp(); bar.remove(); bar = null; } }).observe(L, { attributes: true, attributeFilter: ["hidden"] });
})();
