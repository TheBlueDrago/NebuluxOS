// Nebulux OS File Explorer: rename many files at once, with a live preview.
// Ways: Number them (Name (1), Name (2) ...), Find and replace, Add text before or after, Change case.
// The file kind (.jpg, .pdf) stays unless "Change the kind too" is on. Names that would clash are shown in red and nothing is renamed.
// NX.fxPlanNames(entries, opts, taken) -> [{ e, to, bad }]   (plain, so it can be tested in Node)
// NX.fxRenameAll(pairs [[path, newName]]) -> [[newPath, oldName]]  (renames in two steps when names swap inside the group)
// NX.fxRenameMany(host, entries, folderNames) -> Promise<[[newPath, oldName]] | null>
"use strict";
(function (root) {
  const BAD = /[\\/:*?"<>|\u0000-\u001f]/;
  const split = (e, all) => { if (e.dir || all) return [e.name, ""]; const m = /^(.+?)(\.[^.]+)$/.exec(e.name); return m ? [m[1], m[2]] : [e.name, ""]; };
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-_(\[])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  function planNames(entries, o, taken) {
    o = o || {}; const mode = o.mode || "number", out = [], seen = new Map(); let n = +o.start || 1;
    const pad = Math.max(String((+o.start || 1) + entries.length - 1).length, o.style === "dash" || o.style === "plain" ? 2 : 1);
    for (const e of entries) {
      let [stem, ext] = split(e, !!o.withKind), to = stem;
      if (mode === "number") { const b = String(o.base == null ? stem : o.base).trim() || stem; to = o.style === "dash" ? b + " - " + String(n).padStart(pad, "0") : o.style === "plain" ? b + " " + String(n).padStart(pad, "0") : b + " (" + n + ")"; n++; }
      else if (mode === "replace") { const f = o.find || ""; if (f) { const re = new RegExp(esc(f), o.matchCase ? "g" : "gi"); to = stem.replace(re, () => o.with || ""); } }
      else if (mode === "add") { to = (o.before || "") + stem + (o.after || ""); }
      else if (mode === "case") { to = o.kase === "upper" ? stem.toUpperCase() : o.kase === "lower" ? stem.toLowerCase() : titleCase(stem); if (o.kase === "lower" && ext) ext = ext.toLowerCase(); }
      to = to.replace(/\s+/g, " ").trim(); let name = to + ext, bad = "";
      if (!to) bad = "empty"; else if (BAD.test(name)) bad = "has a letter that can't be in a name"; else if (name === "." || name === "..") bad = "empty";
      const k = name.toLowerCase(); if (!bad && seen.has(k)) bad = "same as another"; seen.set(k, true);
      if (!bad && taken && name !== e.name && taken.has(k)) bad = "already in this folder";
      out.push({ e, to: name, bad });
    }
    return out;
  }
  async function renameAll(pairs) {
    const NX = root.NX, done = [], olds = new Set(pairs.map(([p]) => NX.fs.base(p).toLowerCase())), swap = pairs.some(([p, to]) => to !== NX.fs.base(p) && olds.has(to.toLowerCase()));
    let mid = pairs;
    if (swap) { mid = []; let i = 0; for (const [p, to] of pairs) { const tmp = ".nx-rename-" + Date.now().toString(36) + "-" + i++; try { const r = await NX.fs.rename(p, tmp); mid.push([r.path, to, NX.fs.base(p)]); } catch (er) { NX.toast(er.message); } } }
    for (const [p, to, was] of mid) { const old = was || NX.fs.base(p); if (to === old && !swap) continue; try { const r = await NX.fs.rename(p, to); done.push([r.path, old]); } catch (er) { NX.toast(er.message); if (swap) { try { await NX.fs.rename(p, old); } catch (e2) { /* left with its short name */ } } } }
    return done;
  }
  function renameMany(host, entries, folderNames) {
    const NX = root.NX; return new Promise((resolve) => {
      const taken = new Set((folderNames || []).map((s) => s.toLowerCase())); entries.forEach((e) => taken.delete(e.name.toLowerCase()));
      const stem0 = split(entries[0], false)[0], o = { mode: "number", base: stem0, style: "paren", start: 1, find: "", with: "", before: "", after: "", kase: "title", matchCase: false, withKind: false };
      const d = document.createElement("div"); d.className = "nx-ask fx-ren-wrap"; const E = NX.esc;
      d.innerHTML = `<div class="nx-ask-card fx-ren" role="dialog" aria-modal="true" aria-label="Rename ${entries.length} items"><b>Rename ${entries.length} items</b>
        <div class="fx-ren-modes" role="tablist">${[["number", "Number them"], ["replace", "Find and replace"], ["add", "Add text"], ["case", "Change case"]].map(([k, t]) => `<button role="tab" data-rm="${k}" aria-selected="${k === "number"}" class="${k === "number" ? "on" : ""}">${t}</button>`).join("")}</div>
        <div class="fx-ren-opts"></div>
        <div class="fx-ren-list" aria-label="How they'll be named"></div>
        <p class="fx-ren-msg" role="status"></p>
        <div class="fx-ren-btns"><button class="btn" data-rb="cancel">Cancel</button><button class="btn primary" data-rb="ok">Rename</button></div></div>`;
      host.appendChild(d); const $ = (s) => d.querySelector(s), opts = $(".fx-ren-opts"), list = $(".fx-ren-list"), msg = $(".fx-ren-msg"), okB = $('[data-rb="ok"]');
      let plan = [];
      const field = (k, label, ph) => `<label><span>${label}</span><input data-ro="${k}" value="${E(o[k] == null ? "" : String(o[k]))}" placeholder="${E(ph || "")}" spellcheck="false" autocomplete="off"></label>`;
      const check = (k, label) => `<label class="fx-ren-ck"><input type="checkbox" data-ro="${k}" ${o[k] ? "checked" : ""}>${label}</label>`;
      function drawOpts() {
        opts.innerHTML = o.mode === "number" ? `${field("base", "Name")}<label><span>Like</span><select data-ro="style"><option value="paren">Name (1)</option><option value="dash">Name - 01</option><option value="plain">Name 01</option></select></label>${field("start", "Start at")}`
          : o.mode === "replace" ? `${field("find", "Find", "Words to look for")}${field("with", "Replace with", "Leave empty to take them out")}${check("matchCase", "Match capital letters")}`
          : o.mode === "add" ? `${field("before", "Before the name")}${field("after", "After the name")}`
          : `<div class="fx-ren-seg">${[["title", "Title Case"], ["upper", "CAPITALS"], ["lower", "small letters"]].map(([k, t]) => `<button data-rk="${k}" class="${o.kase === k ? "on" : ""}">${t}</button>`).join("")}</div>`;
        const st = opts.querySelector('[data-ro="style"]'); if (st) st.value = o.style;
        if (o.mode !== "number") opts.insertAdjacentHTML("beforeend", check("withKind", "Change the kind too (.jpg, .pdf)"));
        const f = opts.querySelector("input:not([type=checkbox])"); if (f) setTimeout(() => { f.focus(); f.select(); }, 0);
      }
      function draw() {
        plan = planNames(entries, o, taken); const bad = plan.filter((x) => x.bad), same = plan.filter((x) => !x.bad && x.to === x.e.name).length;
        list.innerHTML = plan.slice(0, 300).map((x) => `<div class="fx-ren-row${x.bad ? " bad" : x.to === x.e.name ? " same" : ""}"><span title="${E(x.e.name)}">${E(x.e.name)}</span><i aria-hidden="true">${NX.icon("arrow", 12)}</i><b title="${E(x.bad ? x.to + ": " + x.bad : x.to)}">${E(x.to)}</b></div>`).join("") + (plan.length > 300 ? `<div class="fx-ren-more">and ${plan.length - 300} more</div>` : "");
        msg.textContent = bad.length ? bad.length + (bad.length === 1 ? " name doesn't work: " : " names don't work: ") + bad[0].bad + "." : same === plan.length ? "Nothing changes yet." : ""; msg.classList.toggle("bad", !!bad.length);
        okB.disabled = !!bad.length || same === plan.length;
      }
      d.addEventListener("input", (ev) => { const k = ev.target.dataset.ro; if (!k) return; o[k] = ev.target.type === "checkbox" ? ev.target.checked : ev.target.value; draw(); });
      d.addEventListener("change", (ev) => { const k = ev.target.dataset.ro; if (!k) return; o[k] = ev.target.type === "checkbox" ? ev.target.checked : ev.target.value; draw(); });
      const end = (v) => { d.remove(); resolve(v); };
      d.addEventListener("click", async (ev) => {
        const m = ev.target.closest("[data-rm]"); if (m) { o.mode = m.dataset.rm; d.querySelectorAll("[data-rm]").forEach((b) => { b.classList.toggle("on", b === m); b.setAttribute("aria-selected", b === m); }); drawOpts(); draw(); return; }
        const kk = ev.target.closest("[data-rk]"); if (kk) { o.kase = kk.dataset.rk; d.querySelectorAll("[data-rk]").forEach((b) => b.classList.toggle("on", b === kk)); draw(); return; }
        const b = ev.target.closest("[data-rb]"); if (!b) { if (ev.target === d) end(null); return; }
        if (b.dataset.rb === "cancel") return end(null);
        if (okB.disabled) return; okB.disabled = true; okB.textContent = "Renaming...";
        const pairs = plan.filter((x) => x.to !== x.e.name).map((x) => [x.e.path, x.to]); end(await renameAll(pairs));
      });
      d.addEventListener("keydown", (ev) => { if (ev.key === "Escape") { ev.stopPropagation(); end(null); } else if (ev.key === "Enter" && ev.target.tagName === "INPUT" && !okB.disabled) { ev.preventDefault(); okB.click(); } });
      drawOpts(); draw();
    });
  }
  const api = { planNames, renameAll, renameMany };
  if (root && root.NX) { root.NX.fxPlanNames = planNames; root.NX.fxRenameAll = renameAll; root.NX.fxRenameMany = renameMany; }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : null);
