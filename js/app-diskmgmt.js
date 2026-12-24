// Nebulux OS 4.10.0: Disk Management. Every disk and its parts, the way Windows shows them.
// USB drives can be opened, renamed, formatted and ejected. The computer's own disk and the start-up USB are look-only.
(function () {
  const NX = window.NX;
  const size = (n) => (n == null ? "" : n >= 1e12 ? (n / 1e12).toFixed(2) + " TB" : n >= 1e9 ? (n / 1e9).toFixed(n >= 1e11 ? 0 : 1) + " GB" : n >= 1e6 ? Math.round(n / 1e6) + " MB" : Math.round(n / 1e3) + " KB");
  const FSN = { vfat: "FAT32", exfat: "exFAT", ntfs: "NTFS", ntfs3: "NTFS", ext4: "ext4", ext3: "ext3", ext2: "ext2", iso9660: "CDFS", btrfs: "Btrfs", swap: "Swap", crypto_LUKS: "Locked" };
  const fsName = (f) => (f ? FSN[f] || f.toUpperCase() : "");
  const KIND = { internal: "This computer's disk", startup: "Nebulux OS start-up USB", usb: "USB drive" };
  const partName = (p) => p.label || (/EFI/i.test(p.type) ? "EFI system part" : /reserved/i.test(p.type) ? "Reserved" : /recovery/i.test(p.type) ? "Recovery" : p.fs ? "No name" : "Unallocated");
  NX.apps.diskmgmt = { name: "Disk Management", icon: "diskmgmt", builtIn: true, category: "Utilities", w: 940, h: 600, minW: 360, minH: 360,
    desc: "See every disk and its parts. Rename, format or eject USB drives.",
    open(body, win) {
      body.classList.add("dm");
      body.innerHTML = `<div class="dm-bar"><button class="btn" data-a="open" disabled>${NX.icon("folder", 15)}<span>Open</span></button><button class="btn" data-a="rename" disabled>${NX.icon("rename", 15)}<span>Rename</span></button><button class="btn" data-a="format" disabled>${NX.icon("fusb", 15)}<span>Format</span></button><button class="btn" data-a="eject" disabled>${NX.icon("eject", 15)}<span>Eject</span></button><span class="dm-sp"></span><button class="btn" data-a="refresh" title="Refresh (F5)">${NX.icon("reload", 15)}<span>Refresh</span></button></div>
        <div class="dm-vols" role="grid" aria-label="Volumes" tabindex="0"></div>
        <div class="dm-disks" aria-label="Disks"></div><p class="dm-note" role="status"></p>`;
      const $ = (s) => body.querySelector(s); let disks = [], sel = null;
      const all = () => disks.flatMap((d) => d.parts.map((p) => Object.assign({ disk: d }, p)));
      const canChange = (p) => p && p.disk.kind === "usb" && p.usb !== false && !!p.fs && /^(vfat|exfat|ntfs|ntfs3|ext[234])$/.test(p.fs);
      function note() {
        const p = all().find((x) => x.dev === sel), n = $(".dm-note");
        n.textContent = !p ? "Pick a part of a disk to see what you can do with it." : p.disk.kind === "internal" ? "This is your computer's own disk. Nebulux OS only looks at it, so Windows and your files on it stay safe." : p.disk.kind === "startup" ? "Nebulux OS is running from this USB, so it can't be changed while it runs." : canChange(p) ? partName(p) + " (" + fsName(p.fs) + ", " + size(p.size) + ")" + (p.used != null ? ", " + size(p.size - p.used) + " free" : "") : "This part can't be changed here.";
        const c = canChange(p); body.querySelector('[data-a="rename"]').disabled = !c; body.querySelector('[data-a="format"]').disabled = !c;
        body.querySelector('[data-a="eject"]').disabled = !(p && p.disk.kind === "usb"); body.querySelector('[data-a="open"]').disabled = !(p && (p.mount || c));
        body.querySelectorAll("[data-p]").forEach((x) => { const on = x.dataset.p === sel; x.classList.toggle("on", on); x.setAttribute("aria-selected", on); });
      }
      function draw() {
        const P = all().filter((p) => p.fs || p.label);
        $(".dm-vols").innerHTML = `<div class="dm-vh" role="row"><span>Volume</span><span>Disk</span><span>File system</span><span>Size</span><span>Free</span><span>Status</span></div>` + P.map((p) => `<div class="dm-vr" role="row" data-p="${NX.esc(p.dev)}" tabindex="-1"><span class="dm-vn">${NX.icon(p.disk.kind === "internal" ? "display" : "fusb", 16)}${NX.esc(partName(p))}</span><span>${NX.esc(KIND[p.disk.kind])}</span><span>${NX.esc(fsName(p.fs))}</span><span>${size(p.size)}</span><span>${p.used != null ? size(Math.max(0, p.size - p.used)) : ""}</span><span>${p.mount ? "Open" : p.disk.kind === "internal" ? "Healthy" : "Healthy"}</span></div>`).join("");
        $(".dm-disks").innerHTML = disks.map((d, i) => { const tot = d.parts.reduce((s, p) => s + p.size, 0) || d.size;
          return `<div class="dm-disk dm-${d.kind}"><div class="dm-dl"><b>Disk ${i}</b><small>${NX.esc(KIND[d.kind])}</small><small>${size(d.size)}</small>${d.model ? `<small class="dm-model">${NX.esc(d.model)}</small>` : ""}</div><div class="dm-parts">${d.parts.map((p) => {
            const w = Math.max(9, Math.min(80, (p.size / tot) * 100)), use = p.used != null && p.size ? Math.min(100, (p.used / p.size) * 100) : null;
            return `<button class="dm-p${p.fs ? "" : " dm-free"}" data-p="${NX.esc(p.dev)}" style="flex:${w} 1 0" title="${NX.esc(partName(p) + ", " + size(p.size))}"><b>${NX.esc(partName(p))}</b><small>${size(p.size)}${p.fs ? " " + NX.esc(fsName(p.fs)) : ""}</small>${use != null ? `<i class="dm-use"><i style="width:${use.toFixed(1)}%"></i></i>` : ""}</button>`; }).join("")}</div></div>`; }).join("") || `<p class="dm-empty">No disks were found.</p>`;
        body.querySelectorAll("[data-p]").forEach((x) => { x.onclick = () => { sel = x.dataset.p; note(); }; x.ondblclick = () => act("open"); x.oncontextmenu = (e) => { e.preventDefault(); sel = x.dataset.p; note(); menu(e.clientX, e.clientY); }; });
        note();
      }
      function menu(x, y) {
        const p = all().find((q) => q.dev === sel); if (!p) return; const c = canChange(p);
        NX.menu(x, y, [["Open", () => act("open"), "folder"], ...(c ? [["Rename...", () => act("rename"), "rename"], ["Format...", () => act("format"), "fusb"]] : []), ...(p.disk.kind === "usb" ? [["", null], ["Eject", () => act("eject"), "eject"]] : [])]);
      }
      async function load() {
        try { disks = (await NX.api("GET", "/disks")).disks || []; } catch (e) { disks = []; $(".dm-note").textContent = e.message; }
        if (sel && !all().some((p) => p.dev === sel)) sel = null; draw();
      }
      async function act(a) {
        if (a === "refresh") return load();
        const p = all().find((q) => q.dev === sel); if (!p) return;
        const drive = { dev: p.dev, label: p.label || "USB drive", size: p.size, fs: p.fs, mount: p.mount };
        try {
          if (a === "open") { let m = p.mount; if (!m && canChange(p)) m = (await NX.api("POST", "/drives/mount", { dev: p.dev })).mount; if (m) NX.open("files", { path: m }); else NX.toast("This part can't be opened here."); await load(); }
          else if (a === "rename" && canChange(p)) { const v = await NX.ask(body, { title: "Rename " + drive.label, text: "Letters, numbers and spaces. Nothing on the drive is erased.", input: true, value: drive.label, ok: "Rename" }); if (v == null) return; const r = await NX.api("POST", "/drives/rename", { dev: p.dev, name: v }); NX.toast("The drive is now called " + r.label + "."); document.dispatchEvent(new CustomEvent("nx:drives")); await load(); }
          else if (a === "format" && canChange(p)) { const r = await NX.formatDrive(body, drive); if (r) { document.dispatchEvent(new CustomEvent("nx:drives")); await load(); } }
          else if (a === "eject" && p.disk.kind === "usb") { await NX.fs.eject(p.dev); NX.toast("It's safe to take out " + drive.label + " now."); document.dispatchEvent(new CustomEvent("nx:drives")); sel = null; await load(); }
        } catch (e) { NX.toast(e.message || String(e)); }
      }
      body.querySelectorAll(".dm-bar [data-a]").forEach((b) => (b.onclick = () => act(b.dataset.a)));
      body.addEventListener("keydown", (e) => {
        if (e.key === "F5") { e.preventDefault(); load(); return; }
        if (e.key === "F2") { e.preventDefault(); act("rename"); return; }
        if (e.key === "Enter" && sel) { e.preventDefault(); act("open"); return; }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { const L = [...body.querySelectorAll(".dm-vr")]; if (!L.length) return; e.preventDefault(); const i = L.findIndex((x) => x.dataset.p === sel); const n = L[Math.max(0, Math.min(L.length - 1, i < 0 ? 0 : i + (e.key === "ArrowDown" ? 1 : -1)))]; sel = n.dataset.p; note(); n.scrollIntoView({ block: "nearest" }); }
      });
      const fit = () => body.classList.toggle("one", body.clientWidth < 620); new ResizeObserver(fit).observe(body); fit();
      const onDrives = () => { if (body.isConnected) load(); }; document.addEventListener("nx:drives", onDrives);
      const oc = win.onclose; win.onclose = () => { oc && oc(); clearInterval(poll); document.removeEventListener("nx:drives", onDrives); };
      const poll = setInterval(() => { if (!document.hidden) NX.api("GET", "/disks").then((r) => { if (JSON.stringify(r.disks) !== JSON.stringify(disks)) { disks = r.disks; if (sel && !all().some((p) => p.dev === sel)) sel = null; draw(); } }).catch(() => {}); }, 4000);
      load();
    } };
})();
