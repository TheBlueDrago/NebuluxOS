// Nebulux OS 4.10.1: keyboard languages. With more than one keyboard added (Settings > Time & language), a button on
// the taskbar shows which one is typing (ENG US, DEU DE...). Alt + Shift goes to the next one in every app, and the
// button lists them all.
"use strict";
(function () {
  const NX = window.NX; if (!NX) return;
  const CODE = { us: ["ENG", "US"], gb: ["ENG", "UK"], "us-intl": ["ENG", "INTL"], ca: ["FRA", "CA"], de: ["DEU", "DE"], fr: ["FRA", "FR"], es: ["ESP", "ES"], latam: ["ESP", "LA"], it: ["ITA", "IT"], pt: ["POR", "PT"], br: ["POR", "BR"], se: ["SWE", "SE"], no: ["NOR", "NO"], dk: ["DAN", "DK"], fi: ["FIN", "FI"], nl: ["NLD", "NL"], pl: ["POL", "PL"], tr: ["TUR", "TR"], ru: ["RUS", "RU"], ua: ["UKR", "UA"], jp: ["JPN", "JP"], kr: ["KOR", "KR"], in: ["HIN", "IN"], ara: ["ARA", "AR"] };
  const nameOf = (k) => { const f = (NX.keyboards || []).find((x) => x[0] === k); return f ? f[1] : k.toUpperCase(); };
  // the keyboards of the person signed in: the main one first
  const list = () => { const p = NX.prefs(), main = p.keyboard || "us", more = Array.isArray(p.keyboards) ? p.keyboards : []; return [...new Set([main, ...more])].filter((k) => CODE[k]).slice(0, 4); };
  // 5.0.5: what keys do, for the person signed in (Settings > Time & language)
  const opts = () => (Array.isArray(NX.prefs().keyOpts) ? NX.prefs().keyOpts : []).map(String).slice(0, 8);
  async function setOpts(L) { NX.setPref("keyOpts", L); if (!NX.native || !NX.me) return true; try { await NX.api("POST", "/keyboard/options", { options: L, layouts: list() }); return true; } catch (e) { NX.toast(e.message); return false; } }
  let group = 0, btn = null;
  function draw() {
    const L = NX.me ? list() : []; if (!btn) { const r = document.querySelector(".tb-right"), q = document.getElementById("tb-qs"); if (!r || !q) return;
      btn = document.createElement("button"); btn.id = "tb-kb"; btn.className = "tb-pill tb-kb"; btn.type = "button"; r.insertBefore(btn, q); btn.onclick = (e) => { e.stopPropagation(); menu(); }; }
    btn.hidden = L.length < 2; if (btn.hidden) return;
    const k = L[Math.min(group, L.length - 1)] || L[0], c = CODE[k];
    btn.innerHTML = `<b>${c[0]}</b><small>${c[1]}</small>`; btn.title = nameOf(k) + " keyboard. Alt + Shift changes it"; btn.setAttribute("aria-label", "Keyboard: " + nameOf(k) + ". Press to choose another");
  }
  function menu() {
    const L = list(), r = btn.getBoundingClientRect();
    NX.menu(r.left, r.top - 8, [...L.map((k, i) => [nameOf(k) + "  (" + CODE[k].join(" ") + ")", () => pick(i), i === group ? "check" : "blank"]), ["", null], ["Language and keyboard settings", () => NX.open("settings", { page: "time" }), "settings"]]);
    // (above the taskbar, its right side lined up with the button)
    const c = document.getElementById("ctx"); if (c && !c.hidden) { const h = c.offsetHeight, wd = c.offsetWidth; c.style.top = Math.max(8, r.top - 8 - h) + "px"; c.style.left = Math.max(8, Math.min(innerWidth - wd - 8, r.right - wd)) + "px"; }
  }
  async function pick(i) {
    if (NX.native) { // 5.0.3: if the computer has an older list of keyboards (changed on another computer, say), send ours and try once more
      try { await NX.api("POST", "/keyboard/group", { group: i }); } catch (e) { try { await NX.api("POST", "/keyboard", { layouts: list(), options: opts() }); await NX.api("POST", "/keyboard/group", { group: i }); } catch (e2) { NX.toast(e2.message); return; } } }
    group = i; draw();
  }
  // sends this person's keyboards to the computer (sign-in, and Settings)
  async function apply() {
    group = 0; draw(); if (!NX.native || !NX.me) return;
    try { await NX.api("POST", "/keyboard", { layouts: list(), options: opts() }); } catch (e) { NX.toast(e.message); }
  }
  NX.kbEvent = (d) => { if (typeof d.group === "number") { group = d.group; draw(); } };
  NX.kbLang = { list, opts, setOpts, apply, pick, draw, code: (k) => CODE[k], current: () => list()[group] || list()[0] };
  document.addEventListener("nx:signin", () => setTimeout(draw, 50));
  const L = document.getElementById("lock"); if (L) new MutationObserver(() => draw()).observe(L, { attributes: true, attributeFilter: ["hidden"] });
  addEventListener("load", () => setTimeout(draw, 300));
})();
