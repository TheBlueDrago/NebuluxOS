// Nebulux OS: a file no app opens by itself asks which one should (5.1), like Windows: just once, or always for that kind
// of file. The same list is under Open with > Choose another app, and Settings > Apps > Default apps shows what you chose.
"use strict";
(function () {
  const ext = (n) => ((/.\.([a-z0-9_-]{1,12})$/i.exec(n || "") || [])[1] || "").toLowerCase(), saved = () => NX.data("open-with", {}), ARC = /\.(zip|rar|7z|tar|tgz|tbz2?|txz|tar\.(gz|bz2|xz|zst)|cab)$/i;
  const apps = (e, list) => { const seen = new Set(), L = []; const add = (x) => { if (!seen.has(x[0])) { seen.add(x[0]); L.push(x); } }; (NX.openWith(e, list) || []).forEach(add); if (!/^(image|video|audio|pdf)$/.test(e.kind || "") && !(NX.isExe && NX.isExe(e.name))) { if (NX.apps.write) add(["Nebulux Write", () => NX.open("write", { file: e.path }), "write"]); if (NX.apps.code) add(["Nebulux Code", () => NX.open("code", { file: e.path }), "code"]); } return L; };
  const note = (e) => { const rf = NX.data("recent-files", []).filter((x) => x.path !== e.path); rf.unshift({ name: e.name, path: e.path, kind: e.kind || "text", at: Date.now() }); NX.setData("recent-files", rf.slice(0, 8)); };
  const over = () => { const h = document.createElement("div"); h.className = "nx-ask ow-ask"; document.body.appendChild(h); return h; };

  const of0 = NX.openFile;
  NX.openFile = (e, list) => {
    if (e && !e.dir) {
      const n = saved()[ext(e.name)], a = n && apps(e, list).find((x) => x[0] === n); if (a) { note(e); return a[1](); }
      if (ARC.test(e.name) && NX.fs && NX.fs.unzip && (NX.native || /\.zip$/i.test(e.name))) return unpack(e);
    }
    return of0(e, list);
  };
  // a ZIP opened from the desktop or a search: out into a new folder next to it, and that folder opens
  async function unpack(e) { const h = over(); h.className = ""; h.style.cssText = "position:fixed;inset:0;z-index:99990"; const y = await NX.ask(h, { title: "Extract all?", text: `The files in "${e.name}" go into a new folder next to it.`, ok: "Extract" }); h.remove(); if (!y) return; try { const r = await NX.fs.unzip(e.path); NX.filesChanged(); if (r && r.path) NX.open("files", { path: r.path }); } catch (er) { NX.toast(er.message); } }

  NX.pickApp = (e, list) => {
    const L = apps(e, list), x = ext(e.name); if (!L.length) { NX.toast("There's no app for this kind of file yet."); return; }
    const h = over(), was = document.activeElement; let at = Math.max(0, L.findIndex((a) => a[0] === saved()[x]));
    h.innerHTML = `<form class="nx-ask-card" role="dialog" aria-modal="true" aria-label="Choose an app"><b>How do you want to open this ${x ? "." + NX.esc(x) + " file" : "file"}?</b><p class="ow-n">${NX.esc(e.name)}</p><div class="ow-l" role="radiogroup" aria-label="Apps">${L.map((a, i) => `<button type="button" role="radio" data-i="${i}">${NX.icon(a[2] || "apps", 28)}<span>${NX.esc(a[0])}</span></button>`).join("")}</div><div><button type="button" class="btn" data-x="1">Cancel</button>${x ? `<button type="button" class="btn" data-always="1">Always</button>` : ""}<button class="btn primary" type="submit">${x ? "Just once" : "Open"}</button></div></form>`;
    const B = [...h.querySelectorAll("[data-i]")], paint = (foc) => B.forEach((b, i) => { b.setAttribute("aria-checked", i === at); b.tabIndex = i === at ? 0 : -1; if (foc && i === at) b.focus(); });
    const end = () => { h.remove(); if (was && was.isConnected) try { was.focus({ preventScroll: true }); } catch (er) { /* gone */ } }, go = (always) => { const a = L[at]; if (always) { NX.setData("open-with", { ...saved(), [x]: a[0] }); NX.toast(a[0] + " opens ." + x + " files from now on. Change it in Settings, Apps."); } h.remove(); note(e); a[1](); };
    B.forEach((b, i) => { b.onclick = () => { at = i; paint(true); }; b.ondblclick = () => { at = i; go(false); }; });
    h.querySelector("[data-x]").onclick = end; if (x) h.querySelector("[data-always]").onclick = () => go(true); h.querySelector("form").onsubmit = (ev) => { ev.preventDefault(); go(false); };
    h.onpointerdown = (ev) => { if (ev.target === h) end(); };
    h.addEventListener("keydown", (ev) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key]; if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); end(); } else if (d && ev.target.dataset.i !== undefined) { ev.preventDefault(); ev.stopPropagation(); at = (at + d + L.length) % L.length; paint(true); } else if (ev.key === "Enter" && ev.target.dataset.i !== undefined) { ev.preventDefault(); go(false); } });
    paint(true); setTimeout(() => { if (h.isConnected && !h.contains(document.activeElement)) paint(true); }, 40);
  };

  // Settings > Apps > Default apps: the kinds you chose an app for
  const h0 = NX.defaultAppsHTML; if (h0) NX.defaultAppsHTML = (row) => { const S = saved(), K = Object.keys(S).sort(); return h0(row) + (K.length ? `<div class="s-card">${K.map((x) => row("apps", "." + NX.esc(x) + " files", "Always open with " + NX.esc(S[x]), `<button class="btn sm" data-owx="${NX.esc(x)}">Ask again</button>`)).join("")}</div>` : ""); };
  document.addEventListener("click", (ev) => { const b = ev.target.closest && ev.target.closest("[data-owx]"); if (!b) return; const S = { ...saved() }, x = b.dataset.owx; delete S[x]; NX.setData("open-with", S); const r = b.closest(".s-row"), c = r && r.parentElement; if (r) r.remove(); if (c && !c.querySelector(".s-row")) c.remove(); NX.toast("The next ." + x + " file asks again."); });
})();
