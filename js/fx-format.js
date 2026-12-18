// Nebulux OS 4.10.0: Format a USB drive or memory card, from File Explorer (right-click a USB drive > Format).
// The window asks for the file system and a name, then asks once more before it erases anything.
(function () {
  const NX = window.NX;
  const size = (n) => (n >= 1e12 ? (n / 1e12).toFixed(1) + " TB" : n >= 1e9 ? (n / 1e9).toFixed(1) + " GB" : n >= 1e6 ? Math.round(n / 1e6) + " MB" : Math.round((n || 0) / 1e3) + " KB");
  const FS = [["exfat", "exFAT", "Works on Windows, Mac, Nebulux OS, phones and cameras. Big files are fine. The best pick for most drives."],
    ["fat32", "FAT32", "Works on almost anything, even old TVs, car radios and game consoles, but no file can be bigger than 4 GB."],
    ["ntfs", "NTFS", "The Windows file system. Good for a drive that only goes in Windows PCs."]];
  const fsName = (f) => ({ vfat: "FAT32", exfat: "exFAT", ntfs: "NTFS", ntfs3: "NTFS", ext4: "ext4" }[f] || (f || "").toUpperCase());
  const clean = (s, fsys) => String(s || "").replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, " ").trimStart().slice(0, fsys === "fat32" ? 11 : fsys === "exfat" ? 11 : 32);

  // d: { dev, label, size, fs, mount }; host: the window body the dialog sits on. Resolves { label, mount } once formatted, or null.
  NX.formatDrive = (host, d) => new Promise((done) => {
    const pick0 = d.size > 32e9 || d.fs === "exfat" ? "exfat" : d.fs === "ntfs" || d.fs === "ntfs3" ? "ntfs" : d.fs === "vfat" ? "fat32" : "exfat";
    const box = document.createElement("div"); box.className = "nx-ask fmt";
    box.innerHTML = `<form class="nx-ask-card fmt-card" role="dialog" aria-label="Format ${NX.esc(d.label)}">
      <div class="fmt-h">${NX.icon("fusb", 30)}<div><b>Format ${NX.esc(d.label)}</b><small>${size(d.size)} USB drive, now ${NX.esc(fsName(d.fs))}</small></div></div>
      <p class="fmt-warn" role="note"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3 2 21h20z" fill="currentColor"/><path d="M12 10v5M12 17.6v.1" stroke="#1a1a1a" stroke-width="2" stroke-linecap="round"/></svg><span>Formatting erases everything on this drive.</span></p>
      <fieldset class="fmt-fs"><legend>File system</legend>${FS.map(([k, n, h]) => `<label class="fmt-o"><input type="radio" name="fs" value="${k}"${k === pick0 ? " checked" : ""}><span><b>${n}</b><small>${h}</small></span></label>`).join("")}</fieldset>
      <label class="fmt-l"><span>Name</span><input name="label" maxlength="32" spellcheck="false" autocomplete="off" value="${NX.esc(clean(d.label === "USB drive" ? "USB Drive" : d.label, pick0))}"></label>
      <small class="fmt-hint"></small>
      <p class="s-msg" role="alert"></p>
      <div><button type="button" class="btn" data-x>Cancel</button><button type="submit" class="btn primary danger">Format</button></div></form>`;
    host.appendChild(box);
    const f = box.querySelector("form"), nm = f.querySelector("[name=label]"), hint = f.querySelector(".fmt-hint"), msg = f.querySelector(".s-msg"), go = f.querySelector("[type=submit]");
    const cur = () => f.querySelector("[name=fs]:checked").value;
    const lim = () => { const k = cur(), m = k === "fat32" ? 11 : k === "exfat" ? 11 : 32; nm.maxLength = m; if (nm.value.length > m) nm.value = nm.value.slice(0, m); hint.textContent = "Up to " + m + " letters and numbers" + (k === "fat32" ? ", in capitals." : "."); };
    lim(); f.querySelectorAll("[name=fs]").forEach((r) => (r.onchange = lim));
    nm.oninput = () => { const c = clean(nm.value, cur()); if (c !== nm.value) { const p = nm.selectionStart - (nm.value.length - c.length); nm.value = c; try { nm.setSelectionRange(p, p); } catch (e) { /* fine */ } } };
    let busy = false;
    const end = (v) => { if (busy) return; box.remove(); done(v); };
    f.querySelector("[data-x]").onclick = () => end(null);
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); end(null); } });
    box.addEventListener("pointerdown", (e) => { if (e.target === box) end(null); });
    f.onsubmit = async (e) => {
      e.preventDefault(); if (busy) return;
      const fsys = cur(), name = nm.value.trim() || "USB Drive";
      // one more question, the way Windows asks before it erases a drive
      const sure = await NX.ask(host, { title: "Erase " + d.label + "?", text: "Everything on " + d.label + " (" + size(d.size) + ") will be erased. This can't be undone.", ok: "Erase and format", danger: true });
      if (!sure) return;
      busy = true; go.disabled = true; f.querySelector("[data-x]").disabled = true; f.querySelectorAll("input").forEach((x) => (x.disabled = true));
      go.textContent = "Formatting..."; msg.textContent = ""; f.classList.add("busy");
      try {
        const r = await NX.api("POST", "/drives/format", { dev: d.dev, fs: fsys, name });
        busy = false; box.remove(); NX.toast(r.label + " is formatted as " + FS.find((x) => x[0] === fsys)[1] + " and ready to use."); done(r);
      } catch (er) {
        busy = false; go.disabled = false; f.querySelector("[data-x]").disabled = false; f.querySelectorAll("input").forEach((x) => (x.disabled = false));
        go.textContent = "Format"; f.classList.remove("busy"); msg.textContent = er && er.message || String(er);
      }
    };
    setTimeout(() => f.querySelector("[name=fs]:checked").focus(), 30);
  });
})();
