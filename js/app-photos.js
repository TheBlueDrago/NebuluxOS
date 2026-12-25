// Photos (made new in 4.9.2), and the small pictures File Explorer and Photos show.
// A small picture is made once from the big one (or from a moment of a video), a few at a time, only for what's on the
// screen, and kept, so a folder with hundreds of phone photos opens right away.
"use strict";
(function () {
  const NX = window.NX, E = NX.esc, A = NX.apps;

  // ---------- small pictures ----------
  const made = new Map(), wait = []; let busy = 0, dbp = null, puts = 0;
  const db = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open("nx-small-pics", 1); r.onupgradeneeded = () => r.result.createObjectStore("p"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const dbGet = async (k) => { try { const d = await db(); return await new Promise((ok) => { const r = d.transaction("p").objectStore("p").get(k); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch (e) { return null; } };
  const dbPut = async (k, b) => { if (!NX.me || NX.me.guest) return; try { const s = (await db()).transaction("p", "readwrite").objectStore("p"); s.put(b, k); if (++puts % 40 === 0) { const c = s.count(); c.onsuccess = () => { if (c.result > 2000) s.clear(); }; } } catch (e) { /* made again next time */ } };
  const once = (el, name, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error("too slow")), ms); el.addEventListener(name, () => { clearTimeout(t); ok(); }, { once: true }); el.addEventListener("error", () => { clearTimeout(t); no(new Error("can't be shown")); }, { once: true }); });
  const toBlob = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("can't be shown"))), "image/webp", .8));
  async function small(e, px) {
    const url = await NX.fs.url(e.path);
    if (e.kind === "video") {
      const v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.src = url;
      try {
        await once(v, "loadeddata", 9000); if (!v.videoWidth) throw new Error("only sound"); v.currentTime = Math.min(1.5, (isFinite(v.duration) ? v.duration : 3) / 3); await once(v, "seeked", 7000);
        const k = Math.min(1, px / Math.min(v.videoWidth, v.videoHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k)); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); return await toBlob(c);
      } finally { v.removeAttribute("src"); v.load(); }
    }
    const full = await (await fetch(url)).blob(), bm = await createImageBitmap(full, { resizeWidth: px, resizeQuality: "medium" }), c = document.createElement("canvas");
    // (a wide picture keeps enough height to fill its square)
    if (bm.height < px * .62) { const b2 = await createImageBitmap(full, { resizeHeight: Math.round(px * .75), resizeQuality: "medium" }); c.width = Math.min(b2.width, px * 3); c.height = b2.height; c.getContext("2d").drawImage(b2, (c.width - b2.width) / 2, 0); b2.close(); } else { c.width = bm.width; c.height = bm.height; c.getContext("2d").drawImage(bm, 0, 0); }
    bm.close(); return toBlob(c);
  }
  const pump = () => { while (busy < 3 && wait.length) { const j = wait.pop(); if (j.el && !j.el.isConnected) { j.no(new Error("gone")); continue; } busy++; j.go().then(j.ok, j.no).finally(() => { busy--; pump(); }); } };
  const queue = (go, el) => new Promise((ok, no) => { wait.push({ go, el, ok, no }); pump(); });
  // the address of a small picture of this file (e: an entry from NX.fs.list); small files and drawings are used as they are
  NX.smallPic = (e, px = 320, el) => {
    if (e.kind !== "video" && ((e.size != null && e.size < 40000) || /\.(svg|ico)$/i.test(e.name || e.path))) return NX.fs.url(e.path);
    const k = [px, e.path, e.mtime || 0, e.size || 0].join("|"); if (made.has(k)) return made.get(k);
    const p = queue(async () => { let b = await dbGet(k); if (!b) { b = await small(e, px); dbPut(k, b); } return URL.createObjectURL(b); }, el);
    made.set(k, p); p.catch(() => made.delete(k)); if (made.size > 1500) { const [k0, p0] = made.entries().next().value; made.delete(k0); p0.then((u) => URL.revokeObjectURL(u), () => {}); }
    return p;
  };
  // small pictures for a list of places, made as they scroll onto the screen; put(place, address)
  NX.showSmall = (scroller, els, entry, px, put) => { const io = new IntersectionObserver((L) => { for (const x of L) if (x.isIntersecting) { io.unobserve(x.target); const e = entry(x.target); if (e) NX.smallPic(e, px, x.target).then((u) => x.target.isConnected && put(x.target, u, e)).catch(() => {}); } }, { root: scroller, rootMargin: "300px" }); els.forEach((t) => io.observe(t)); return io; };

  // ---------- what the camera wrote in a photo (the day, the camera, the place) ----------
  NX.photoFacts = async (path) => {
    const r = await fetch(await NX.fs.url(path), { headers: { Range: "bytes=0-196607" } }), v = new DataView((await r.arrayBuffer()).slice(0, 196608)); if (v.byteLength < 20 || v.getUint16(0) !== 0xffd8) return {};
    let p = 2, hit = false;
    while (p + 10 < v.byteLength) { const m = v.getUint16(p), n = v.getUint16(p + 2); if (m === 0xffe1 && v.getUint32(p + 4) === 0x45786966) { p += 10; hit = true; break; } if ((m & 0xff00) !== 0xff00 || m === 0xffda) return {}; p += 2 + n; }
    if (!hit || p + 8 > v.byteLength) return {};
    const t0 = p, le = v.getUint16(t0) === 0x4949, u16 = (o) => v.getUint16(o, le), u32 = (o) => v.getUint32(o, le), SZ = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8], out = {};
    const num = (ty, at, k) => (ty === 3 ? u16(at + k * 2) : ty === 4 ? u32(at + k * 4) : ty === 5 ? u32(at + k * 8) / (u32(at + k * 8 + 4) || 1) : ty === 10 ? v.getInt32(at + k * 8, le) / (v.getInt32(at + k * 8 + 4, le) || 1) : v.getUint8(at + k));
    const dir = (o) => {
      const R = {};
      try {
        for (let i = 0, n = u16(o); i < n && i < 200; i++) {
          const q = o + 2 + i * 12, ty = u16(q + 2), c = u32(q + 4), at = (SZ[ty] || 1) * c > 4 ? t0 + u32(q + 8) : q + 8; if (c > 5000) continue;
          if (ty === 2) { let s = ""; for (let k = 0; k < c; k++) { const ch = v.getUint8(at + k); if (ch) s += String.fromCharCode(ch); } R[u16(q)] = s.trim(); } else R[u16(q)] = c === 1 ? num(ty, at, 0) : Array.from({ length: Math.min(c, 8) }, (x, k) => num(ty, at, k));
        }
      } catch (e) { /* the part that could be read */ }
      return R;
    };
    const a = dir(t0 + u32(t0 + 4)), x = a[0x8769] ? dir(t0 + a[0x8769]) : {}, g = a[0x8825] ? dir(t0 + a[0x8825]) : {}, when = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(x[0x9003] || a[0x132] || "");
    if (when && +when[1] > 1900) out.taken = new Date(+when[1], when[2] - 1, +when[3], +when[4], +when[5], +when[6]).getTime();
    const mk = a[0x10f] || "", md = a[0x110] || ""; if (md || mk) out.camera = (md.toLowerCase().startsWith(mk.toLowerCase().split(" ")[0]) ? md : mk + " " + md).trim().slice(0, 60);
    const bits = [], iso = [].concat(x[0x8827] || [])[0]; if (x[0x829d]) bits.push("f/" + +x[0x829d].toFixed(1)); if (x[0x829a]) bits.push(x[0x829a] < 1 ? "1/" + Math.round(1 / x[0x829a]) + " s" : x[0x829a] + " s"); if (iso) bits.push("ISO " + iso); if (x[0x920a]) bits.push(+x[0x920a].toFixed(1) + " mm"); if (bits.length) out.shot = bits.join(", ");
    const deg = (d, ref) => (Array.isArray(d) && d.length > 2 ? (d[0] + d[1] / 60 + d[2] / 3600) * (/[SW]/i.test(ref || "") ? -1 : 1) : null), la = deg(g[2], g[1]), lo = deg(g[4], g[3]); if (la != null && lo != null && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && (la || lo)) out.place = [la, lo];
    return out;
  };

  // ---------- Photos ----------
  const HEART = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5c-2.2 4.6-9.2 9-9.2 9z" fill="currentColor"/></svg>`;
  const CHECK = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const DAY = 864e5, mid = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayName = (t) => { if (!t) return "Some time ago"; const x = new Date(t), n = Math.round((mid(Date.now()) - mid(t)) / DAY); return n <= 0 ? "Today" : n === 1 ? "Yesterday" : n < 8 ? x.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) : x.toLocaleDateString([], { month: "long", year: "numeric" }); };
  const mb = (n) => (n == null ? "" : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1048576).toFixed(1) + " MB");
  const LOOKS = { none: ["Original", ""], warm: ["Warm", "sepia(.25) saturate(1.2) hue-rotate(-8deg)"], cool: ["Cool", "saturate(1.05) hue-rotate(12deg) brightness(1.02)"], bw: ["Black and white", "grayscale(1)"], vintage: ["Vintage", "sepia(.55) contrast(.92) brightness(1.05)"], vivid: ["Vivid", "saturate(1.6) contrast(1.08)"], soft: ["Soft", "contrast(.88) brightness(1.08) saturate(.9)"], noir: ["Noir", "grayscale(1) contrast(1.35) brightness(.92)"] };
  // how much bigger a tilted picture must be so no corner is empty
  const grow = (w, h, a) => { const r = Math.abs(a) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return Math.max(c + (h / w) * s, c + (w / h) * s); };
  // how light, how flat and how gray a picture is says what it needs
  const better = (img) => {
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), lim = (x, lo, hi) => Math.round(Math.max(lo, Math.min(hi, x))); c.width = c.height = 64; g.drawImage(img, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data; let n = 0, m = 0, m2 = 0, st = 0;
    for (let p = 0; p < d.length; p += 4) { if (d[p + 3] < 9) continue; const y = (.3 * d[p] + .59 * d[p + 1] + .11 * d[p + 2]) / 255; n++; m += y; m2 += y * y; st += (Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2])) / 255; }
    if (!n) return { b: 100, c: 100, s: 100 }; m /= n; st /= n; const sd = Math.sqrt(Math.max(0, m2 / n - m * m));
    return { b: lim(100 * Math.pow(.48 / Math.max(.05, m), .55), 85, 145), c: lim(100 * Math.pow(.23 / Math.max(.04, sd), .4), 96, 130), s: st < .03 ? 100 : lim(100 + (.28 - st) * 120, 102, 130) };
  };

  A.photos = { name: "Photos", icon: "photos", builtIn: true, w: 1060, h: 680, minW: 360, minH: 300, desc: "See your pictures and screenshots.",
    open(body, win, opts) {
      body.classList.add("ph");
      const b1 = (k, name, ic, cls = "") => `<button class="wv-b ${cls}" data-p="${k}" aria-label="${name}" title="${name}">${NX.icon(ic, 16)}</button>`;
      body.innerHTML = `<div class="ph-bar"><span class="ph-sb">${NX.icon("search", 14)}<input type="search" placeholder="Search your pictures" aria-label="Search your pictures"></span><button class="wv-b ph-back" data-p="all" aria-label="All pictures" title="All pictures">${NX.icon("back", 16)}</button><span class="ph-name"></span>
        <span class="ph-gg"><button class="btn sm" data-p="pick" aria-pressed="false">${CHECK}<span>Select</span></button><button class="btn sm ph-slide" data-p="slide" title="Slideshow">${NX.icon("media", 14)}<span>Slideshow</span></button><button class="btn sm" data-p="import" title="Copy pictures from a USB drive, a camera or your phone">${NX.icon("download", 14)}<span>Import</span></button><span class="ph-zs" role="group" aria-label="Size of the pictures">${[["s", "Small"], ["m", "Medium"], ["l", "Big"]].map(([z, n]) => `<button data-z="${z}" title="${n}" aria-label="${n} pictures"><i></i></button>`).join("")}</span></span>
        <span class="ph-vv">${b1("out", "Zoom out", "zoomout")}${b1("in", "Zoom in", "zoomin")}${b1("turn", "Rotate", "rotate")}<button class="wv-b ph-fav" data-p="fav" aria-label="Favorite" title="Favorite" aria-pressed="false">${HEART}</button>${b1("info", "File information", "info", "ph-infob")}${NX.native ? b1("ocr", "Copy the text in this picture", "copy") : ""}${b1("del", "Delete (to the Recycle Bin)", "trash", "ph-del")}<button class="btn sm ph-edit-b" data-p="edit" title="Light, colors, crop and filters">${NX.icon("brush", 14)}<span>Edit</span></button>${b1("more", "More", "dots", "ph-more")}<button class="ph-wall" data-p="wall" hidden>Set as background</button><button class="ph-addalb" data-p="addalb" hidden>Add to album</button></span></div>
        <div class="ph-mid"><nav class="ph-side" aria-label="Pictures"></nav><div class="ph-view"></div></div><div class="ph-film" hidden></div><div class="ph-sel" hidden></div>`;
      const $ = (s) => body.querySelector(s), v = $(".ph-view"), nm = $(".ph-name"), side = $(".ph-side"), film = $(".ph-film"), selBar = $(".ph-sel"), sb = $(".ph-sb input");
      let all = [], shown = [], list = [], i = 0, zoom = 1, turn = 0, pan = [0, 0], where = { k: "all" }, q = "", io = null, picking = false, stamp = 0, kids = [], ed = null, slideT = 0, memList = [], lastK = -1;
      const sel = new Set(), favs = () => NX.data("photo-favs", []), ALB = () => NX.data("photo-albums", []), setALB = (x) => NX.setData("photo-albums", x), title = (t) => (win.el.querySelector(".wt-name").textContent = t);
      const mode = (g) => { body.classList.toggle("ph-g", g); body.classList.toggle("ph-v", !g); if (g) { film.hidden = true; film.innerHTML = ""; editClose(); const p = $(".ph-info"); if (p) p.remove(); } else selEnd(true); };

      // every picture and video under a folder (a few folders deep), the newest first
      async function gather(dir, deep, want) {
        const out = []; let top = [];
        const go = async (d, n) => { let r; try { r = await NX.fs.list(d); } catch (e) { if (n === deep) throw e; return; } if (n === deep) top = r.entries.filter((x) => x.dir && !x.name.startsWith(".")); for (const x of r.entries) if (want.includes(x.kind)) out.push(x); if (n > 0) for (const x of r.entries) if (x.dir && out.length < 6000 && !x.name.startsWith(".")) await go(x.path, n - 1); };
        await go(dir, deep); return [out.sort((a, b) => (b.mtime || 0) - (a.mtime || 0)), top];
      }
      const matches = (e) => { const d = new Date(e.mtime || 0), hay = (e.name + " " + NX.fs.base(NX.fs.parent(e.path)) + " " + d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" }) + " " + dayName(e.mtime) + (e.kind === "video" ? " video" : " picture photo")).toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w)); };
      const sideItem = (k, id, name, ic, n) => { const on = where.k === k && (where.id || "") === (id || ""); return `<button data-w="${k}"${id ? ` data-id="${E(id)}"` : ""}${k === "fav" ? ` data-p="favs"` : ""} class="${on ? "on" : ""}" aria-current="${on}">${ic}<span>${E(name)}</span>${n ? `<small>${n}</small>` : ""}</button>`; };
      function sideDraw() {
        const g = (n) => NX.icon(n, 18), F = new Set(favs());
        side.innerHTML = sideItem("all", "", "All pictures", g("photos"), all.length) + sideItem("fav", "", "Favorites", `<i class="ph-hrt">${HEART}</i>`, all.filter((x) => F.has(x.path)).length) + sideItem("vid", "", "Videos", g("fvideo")) + `<h4>Albums</h4>` + ALB().map((a) => sideItem("alb", a.id, a.name, g("library"), a.paths.length)).join("") + `<button data-w="new" class="ph-new">${NX.icon("plus", 14)}<span>New album</span></button>` + `<h4>Folders</h4>` + kids.map((f) => sideItem("dir", f.path, f.name, g("folder"))).join("") + sideItem("dl", "", "Downloads", g("folder"));
      }

      // ---------- the gallery ----------
      async function gallery(keep) {
        mode(true); title("Photos"); list = []; const my = ++stamp, top = keep ? v.scrollTop : 0; let r;
        try {
          if (where.k === "dl") [r] = await gather(await NX.folder("Downloads"), 1, ["image", "video"]);
          else { [r, kids] = await gather(opts.dir || await NX.folder("Pictures"), 3, ["image", "video"]); all = r; if (where.k === "vid") { const [V] = await gather(await NX.folder("Videos"), 2, ["video"]); r = [...V, ...all.filter((x) => x.kind === "video")].sort((a, b) => (b.mtime || 0) - (a.mtime || 0)); } }
        } catch (e) { if (my === stamp) v.innerHTML = `<p class="ph-msg">${E(e.message)}</p>`; return; }
        if (my !== stamp || !body.isConnected) return;
        const F = new Set(favs()), alb = where.k === "alb" && ALB().find((x) => x.id === where.id); if (where.k === "alb" && !alb) { where = { k: "all" }; return gallery(); }
        if (where.k === "fav") r = r.filter((x) => F.has(x.path)); if (alb) { const ps = new Set(alb.paths); r = r.filter((x) => ps.has(x.path)); } if (where.k === "dir") r = r.filter((x) => x.path.startsWith(where.id)); if (q) r = r.filter(matches);
        const name = { all: "Pictures", fav: "Favorites", vid: "Videos", dl: "Downloads" }[where.k] || (alb ? alb.name : NX.fs.base(where.id || "")); nm.textContent = q ? r.length + (r.length === 1 ? " result" : " results") : name; sideDraw();
        shown = r; for (const p of [...sel]) if (!r.some((x) => x.path === p)) sel.delete(p);
        if (!r.length) {
          v.innerHTML = q ? `<p class="ph-msg">Nothing matches "${E(q)}". Try a name, a folder, a month or a year.</p>` : alb ? `<p class="ph-msg">${E(alb.name)} is empty. Open a picture and press Add to album, or choose some with Select.</p>` : where.k === "fav" ? `<p class="ph-msg">No favorites yet. Open a picture and press the heart.</p>` : where.k !== "all" ? `<p class="ph-msg">No ${where.k === "vid" ? "videos" : "pictures"} here yet.</p>`
            : `<div class="ph-empty">${NX.icon("photos", 88)}<b>No pictures yet</b><p class="ph-msg">Screenshots, camera photos and pictures you save go in Pictures.</p><div class="ph-eb"><button class="btn primary" data-phe="camera">Open Camera</button><button class="btn" data-phe="shot">Take a screenshot</button><button class="btn" data-phe="import">Import pictures</button></div></div>`;
          selDraw(); return;
        }
        const parts = []; r.forEach((e, k) => { const d = dayName(e.mtime); if (!parts.length || parts[parts.length - 1][0] !== d) parts.push([d, []]); parts[parts.length - 1][1].push([e, k]); });
        const tile = ([e, k]) => `<button class="ph-tile${sel.has(e.path) ? " sel" : ""}" data-i="${k}" title="${E(e.name)}" draggable="false"><img alt="${E(e.name)}" draggable="false">${e.kind === "video" ? `<i class="ph-play">${NX.icon("play", 16)}</i>` : ""}${F.has(e.path) ? `<i class="ph-heart">${HEART}</i>` : ""}<i class="ph-ck" data-ck title="Select">${CHECK}</i></button>`;
        v.innerHTML = memory(r) + parts.map(([d, L]) => `<section class="ph-sec"><h3>${E(d)}<button data-day title="Select these">${L.length}</button></h3><div class="ph-grid">${L.map(tile).join("")}</div></section>`).join("");
        if (io) io.disconnect(); io = NX.showSmall(v, v.querySelectorAll(".ph-tile"), (t) => shown[+t.dataset.i], 320, (t, u) => { const im = t.querySelector("img"); im.onload = () => t.classList.add("in"); im.src = u; });
        v.querySelectorAll(".ph-mem img").forEach((im) => NX.smallPic(shown[+im.dataset.m], 480).then((u) => (im.src = u)).catch(() => {}));
        v.scrollTop = top; selDraw();
      }
      // a look back: pictures from this week in an earlier year, or else a month that's full of them
      function memory(r) {
        memList = []; if (where.k !== "all" || q || opts.dir) return ""; const now = new Date(), P = r.filter((x) => x.kind === "image" && x.mtime && !/screenshot/i.test(x.path)), by = new Map(); let name = "", note = "";
        const same = P.filter((x) => { const d = new Date(x.mtime); return d.getFullYear() < now.getFullYear() && d.getMonth() === now.getMonth() && Math.abs(d.getDate() - now.getDate()) < 4; });
        if (same.length > 2) { const y = new Date(same[0].mtime).getFullYear(); memList = same.filter((x) => new Date(x.mtime).getFullYear() === y); name = now.getFullYear() - y === 1 ? "A year ago" : now.getFullYear() - y + " years ago"; note = "This week in " + y; }
        if (memList.length < 3) {
          for (const x of P) { const d = new Date(x.mtime), k = d.getFullYear() * 12 + d.getMonth(); if (k === now.getFullYear() * 12 + now.getMonth()) continue; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
          const best = [...by.values()].filter((L) => L.length > 5); memList = []; if (!best.length) return ""; memList = best[Math.floor(Date.now() / DAY) % best.length]; name = "A look back"; note = new Date(memList[0].mtime).toLocaleDateString([], { month: "long", year: "numeric" });
        }
        const gap = Math.max(1, Math.floor(memList.length / 4)), four = [0, 1, 2, 3].map((k) => memList[k * gap]).filter(Boolean);
        return `<button class="ph-mem" data-mem><span class="ph-mp">${four.map((e) => `<img alt="" data-m="${r.indexOf(e)}" draggable="false">`).join("")}</span><span class="ph-mt"><b>${name}</b><small>${E(note)}, ${memList.length} pictures</small><em>${NX.icon("play", 12)}Play</em></span></button>`;
      }
      const goTo = (w) => { where = w; sel.clear(); gallery(); };

      // ---------- choosing more than one ----------
      const picked = () => shown.filter((x) => sel.has(x.path)), flip = (e, on) => { if (on == null ? sel.has(e.path) : !on) sel.delete(e.path); else sel.add(e.path); };
      const pickMark = (on) => { body.classList.toggle("ph-pk", on); const b = $("[data-p=pick]"); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); };
      function selEnd(quiet) { picking = false; sel.clear(); selBar.hidden = true; pickMark(false); if (!quiet) v.querySelectorAll(".ph-tile.sel").forEach((t) => t.classList.remove("sel")); }
      function selDraw() {
        const n = sel.size, on = picking || n > 0; pickMark(on); v.querySelectorAll(".ph-tile").forEach((t) => t.classList.toggle("sel", sel.has((shown[+t.dataset.i] || {}).path))); selBar.hidden = !on; if (!on) return;
        selBar.innerHTML = `<b>${n ? n + " selected" : "Pick some pictures"}</b><button class="btn sm" data-s="every">${n === shown.length && n ? "Select none" : "Select all"}</button><span class="fx-sp"></span>${n ? `<button class="btn sm" data-s="fav">${HEART}<span>Favorite</span></button><button class="btn sm" data-s="alb">${NX.icon("library", 14)}<span>Add to album</span></button><button class="btn sm" data-s="copy">${NX.icon("copy", 14)}<span>Copy to...</span></button>${NX.native && NX.pdfKit && picked().some((x) => /\.(jpe?g|png|webp|gif|bmp)$/i.test(x.path)) ? `<button class="btn sm" data-s="pdf" title="Put the pictures in a PDF, one on each page">${NX.icon("file", 14)}<span>Make a PDF</span></button>` : ""}${NX.collage && picked().filter((x) => /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(x.path)).length >= 2 ? `<button class="btn sm" data-s="collage" title="Put 2 to 9 pictures together in one picture">${NX.icon("apps", 14)}<span>Make a collage</span></button>` : ""}${NX.sendToPhone ? `<button class="btn sm" data-s="phone">${NX.icon("phoneshare", 14)}<span>Send to my phone</span></button>` : ""}<button class="btn sm" data-s="del">${NX.icon("trash", 14)}<span>Delete</span></button>` : ""}<button class="btn sm" data-s="end">Done</button>`;
      }
      async function trash(L) {
        if (L.length > 1 && !(await NX.ask(body, { title: "Delete " + L.length + " pictures?", text: "They go to the Recycle Bin.", ok: "Delete", danger: true }))) return false;
        try { const before = NX.fxTrashIds ? await NX.fxTrashIds() : null; const r = await NX.fs.remove(L.map((x) => x.path)); if (before && NX.fxNoteDelete) await NX.fxNoteDelete(before); NX.filesChanged(); NX.toast(r && r.gone ? NX.fxBinned(r, L.length > 1 ? L.length + " pictures" : L[0].name, L.length) : L.length > 1 ? L.length + " pictures are in the Recycle Bin." : L[0].name + " is in the Recycle Bin."); return true; } catch (er) { NX.toast(er.message); return false; }
      }
      async function newAlbum(paths) { const n = await NX.ask(body, { title: "New album", input: true, value: "My album", ok: "Make it" }); if (!n) return null; const a = { id: "a" + Date.now().toString(36), name: String(n).trim() || "My album", paths }; setALB([...ALB(), a]); sideDraw(); return a; }
      function albumPick(L, x, y) {
        const one = L.length === 1 && L[0], set = (a, take) => { setALB(ALB().map((z) => (z.id === a.id ? { ...z, paths: take ? z.paths.filter((p) => !L.some((e) => e.path === p)) : [...new Set([...z.paths, ...L.map((e) => e.path)])] } : z))); NX.toast((take ? "Taken out of " : "Added to ") + a.name + "."); sideDraw(); };
        NX.menu(x, y, [...ALB().map((a) => { const has = !!one && a.paths.includes(one.path); return [(has ? "Take out of " : "Add to ") + a.name, () => set(a, has), "library"]; }), ...(ALB().length ? [["", null]] : []), ["New album", async () => { const a = await newAlbum(L.map((e) => e.path)); if (a) NX.toast("Added to " + a.name + "."); }, "plus"]]);
      }
      const favSet = (L) => { const F = favs(), P = L.map((e) => e.path); NX.setData("photo-favs", P.every((p) => F.includes(p)) ? F.filter((p) => !P.includes(p)) : [...P.filter((p) => !F.includes(p)), ...F].slice(0, 2000)); };
      async function wallpaper(it) { try { const blob = await (await fetch(await NX.fs.url(it.path))).blob(), ext = (it.name.split(".").pop() || "").toLowerCase(); await NX.setWallpaperFile(new File([blob], it.name, { type: blob.type && blob.type.startsWith("image/") ? blob.type : "image/" + (ext === "jpg" ? "jpeg" : ext || "jpeg") })); } catch (er) { NX.toast(er.message || "That picture couldn't be used."); } }
      // a QR code in a picture: read it and offer what to do with it
      async function readQr(it) {
        const r = await NX.qrFromPicture(await NX.fs.url(it.path));
        if (!r) return NX.toast("There's no QR code in this picture that can be read.");
        await NX.qrShowCard(body, r.text);
      }
      // 5.0.6: Resize image, like Windows Photos: a smaller copy for email or the web (S, M, L or your own size, and the
      // picture quality for JPEG). The copy goes next to the picture as "name (resized)"; the picture itself stays as it was.
      async function resizePic(it) {
        let bm; try { bm = await createImageBitmap(await (await fetch(await NX.fs.url(it.path))).blob()); } catch (e) { NX.toast("That picture couldn't be opened."); return; }
        const W0 = bm.width, H0 = bm.height, png = /\.png$/i.test(it.name), fit = (n) => { const s = Math.min(1, n / Math.max(W0, H0)); return [Math.max(1, Math.round(W0 * s)), Math.max(1, Math.round(H0 * s))]; };
        const P = [["s", "Small", 640], ["m", "Medium", 1280], ["l", "Large", 1920]];
        const box = document.createElement("div"); box.className = "nx-ask";
        box.innerHTML = `<form class="nx-ask-card ph-rs" role="dialog" aria-label="Resize image"><b>Resize image</b><p>Now ${W0} x ${H0} pixels. A resized copy is saved next to it.</p>
          <div class="ph-rs-opts" role="radiogroup" aria-label="Size">${P.map(([k, n, px]) => { const [w, h] = fit(px); return `<label><input type="radio" name="rs" value="${k}"${k === "m" ? " checked" : ""}><span><b>${n}</b><small>${w} x ${h}</small></span></label>`; }).join("")}<label><input type="radio" name="rs" value="c"><span><b>Your own size</b><small>Width and height in pixels</small></span></label></div>
          <div class="ph-rs-own" hidden><input type="number" class="ph-rs-w" min="1" max="10000" value="${W0}" aria-label="Width"><span>x</span><input type="number" class="ph-rs-h" min="1" max="10000" value="${H0}" aria-label="Height"><label class="ph-rs-keep"><input type="checkbox" checked> Keep its shape</label></div>
          ${png ? "" : `<label class="ph-rs-q"><span>Quality</span><select class="s-sel"><option value="0.95">Best</option><option value="0.85" selected>Good</option><option value="0.7">Smaller file</option></select></label>`}
          <p class="s-msg"></p><div class="ph-rs-acts"><button type="button" class="btn" data-x="1">Cancel</button><button type="submit" class="btn primary">Save a copy</button></div></form>`;
        body.appendChild(box); const f = box.querySelector("form"), q = (s) => box.querySelector(s), wI = q(".ph-rs-w"), hI = q(".ph-rs-h"), keep = q(".ph-rs-keep input");
        const end = () => { box.remove(); try { bm.close(); } catch (e) { /* fine */ } };
        f.onchange = (e) => { if (e.target.name === "rs") q(".ph-rs-own").hidden = e.target.value !== "c"; };
        wI.oninput = () => { if (keep.checked && +wI.value > 0) hI.value = Math.max(1, Math.round(+wI.value * H0 / W0)); };
        hI.oninput = () => { if (keep.checked && +hI.value > 0) wI.value = Math.max(1, Math.round(+hI.value * W0 / H0)); };
        q("[data-x]").onclick = end; box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); end(); } });
        f.onsubmit = async (e) => {
          e.preventDefault(); const k = (f.querySelector("[name=rs]:checked") || {}).value || "m"; let w, h;
          if (k === "c") { w = Math.round(+wI.value); h = Math.round(+hI.value); if (!(w >= 1 && h >= 1 && w <= 10000 && h <= 10000)) { q(".s-msg").textContent = "Width and height go from 1 to 10,000 pixels."; return; } if (w * h > 60e6) { q(".s-msg").textContent = "That's too big. Keep it under 60 million pixels."; return; } }
          else [w, h] = fit(P.find((x) => x[0] === k)[2]);
          // big steps down are done in halves, so the smaller picture stays sharp
          let src = bm, sw = W0, sh = H0; while (sw / 2 >= w && sh / 2 >= h) { const c2 = document.createElement("canvas"); c2.width = Math.round(sw / 2); c2.height = Math.round(sh / 2); const g2 = c2.getContext("2d"); g2.imageSmoothingQuality = "high"; g2.drawImage(src, 0, 0, c2.width, c2.height); src = c2; sw = c2.width; sh = c2.height; }
          const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; if (!png) { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); } g.drawImage(src, 0, 0, w, h);
          const blob = await new Promise((ok) => c.toBlob(ok, png ? "image/png" : "image/jpeg", png ? undefined : +(q(".ph-rs-q select") || { value: .85 }).value));
          try { const out = await NX.fs.upload(NX.fs.parent(it.path), it.name.replace(/( \(resized\))?\.[^.]+$/, "") + " (resized)." + (png ? "png" : "jpg"), blob); end(); NX.filesChanged(); NX.toast("Saved " + out.name + ", " + w + " x " + h + " pixels.");
            const at = list.indexOf(it); if (at >= 0) list.splice(at + 1, 0, { name: out.name, path: out.path, kind: "image", size: blob.size, mtime: Date.now() }); }
          catch (er) { q(".s-msg").textContent = er.message || "The copy couldn't be saved."; }
        };
        setTimeout(() => { const r = f.querySelector("[name=rs]:checked"); if (r) r.focus(); }, 30);
      }
      async function copyPic(it) { try { const bm = await createImageBitmap(await (await fetch(await NX.fs.url(it.path))).blob()), c = document.createElement("canvas"); c.width = bm.width; c.height = bm.height; c.getContext("2d").drawImage(bm, 0, 0); const b = await new Promise((ok) => c.toBlob(ok, "image/png")); await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]); NX.toast("Copied. Paste it anywhere."); } catch (e) { NX.toast("That picture couldn't be copied."); } }
      selBar.onclick = async (e) => {
        const b = e.target.closest("[data-s]"); if (!b) return; const k = b.dataset.s, L = picked(), r = b.getBoundingClientRect();
        if (k === "end") return selEnd(); if (k === "every") { const on = sel.size !== shown.length; sel.clear(); if (on) shown.forEach((x) => sel.add(x.path)); picking = true; return selDraw(); }
        if (k === "fav") { favSet(L); selEnd(true); return gallery(true); } if (k === "alb") return albumPick(L, r.left, r.top - 8); if (k === "phone") return NX.sendToPhone(L.map((x) => x.path));
        // the pictures, in the order they show, one on each page; PDF Viewer asks where to save it
        // 5.0.5: 2 to 9 pictures in one, saved in Pictures
        if (k === "collage") { const P = L.filter((x) => /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(x.path)).map((x) => x.path); if (P.length > 9) return NX.toast("Pick 9 pictures or fewer for one collage."); const out = await NX.collage(body, P); if (out) { selEnd(); gallery(true); } return; }
        if (k === "pdf") { const P = L.filter((x) => /\.(jpe?g|png|webp|gif|bmp)$/i.test(x.path)).map((x) => x.path); if (!P.length) return; if (P.length > 60) return NX.toast("Pick 60 pictures or fewer for one PDF."); selEnd(); NX.open("pdf", { pics: P }); return; } if (k === "del") { if (await trash(L)) { selEnd(true); gallery(true); } return; }
        if (k === "copy") { const to = await NX.pick(body, { title: "Copy to", folder: true, ok: "Copy here" }); if (to) try { await NX.fs.copy(L.map((x) => x.path), to); NX.filesChanged(); NX.toast("Copied " + L.length + (L.length === 1 ? " picture." : " pictures.")); selEnd(); } catch (er) { NX.toast(er.message); } }
      };

      // ---------- import ----------
      async function importFrom(d) {
        NX.toast("Looking for pictures on " + d.name + "..."); let L; try { [L] = await gather(d.path, 4, ["image", "video"]); } catch (e) { NX.toast(e.message); return; }
        if (!L.length) { NX.toast("No pictures were found on " + d.name + "."); return; }
        if (!(await NX.ask(body, { title: "Import " + L.length + (L.length === 1 ? " picture?" : " pictures and videos?"), text: "They're copied into Pictures, in a folder named with today's date. Nothing is taken off " + d.name + ".", ok: "Import" }))) return;
        try { const P = await NX.folder("Pictures"), n = "Imported " + new Date().toLocaleDateString("en-CA"), to = (await NX.fs.list(P)).entries.find((x) => x.dir && x.name === n) || (await NX.fs.create(P, n, true)); await NX.fs.copy(L.map((x) => x.path), to.path, false, "both"); NX.filesChanged(); NX.toast("Imported " + L.length + "."); goTo({ k: "all" }); } catch (e) { NX.toast(e.message); }
      }
      async function importMenu(b) {
        const r = b.getBoundingClientRect(); let D = []; try { D = (await NX.fs.drives()) || []; } catch (e) { /* none */ }
        const from = async (d) => { const name = d.label || d.name || "the USB drive"; try { const path = d.mount || (await NX.fs.mount(d.dev)).mount; importFrom({ name, path }); } catch (e) { NX.toast(e.message); } };
        NX.menu(r.left, r.bottom + 4, [...D.map((d) => ["From " + (d.label || d.name || "the USB drive"), () => from(d), "usb"]), ...(D.length ? [["", null]] : []), ...(A.phoneshare ? [["From my phone", () => NX.open("phoneshare"), "phoneshare"]] : []), ["A file on this computer", async () => { const p = await NX.pick(body, { title: "Pick a picture", rx: /\.(png|jpe?g|gif|webp|bmp|avif|heic|heif|mp4|webm|mov|mkv)$/i, ok: "Import" }); if (p) try { await NX.fs.copy([p], await NX.folder("Pictures"), false, "both"); NX.filesChanged(); gallery(); } catch (er) { NX.toast(er.message); } }, "folder"], ...(D.length ? [] : [["", null], ["A USB drive or camera shows here when it's plugged in", null]])]);
      }

      // ---------- one picture ----------
      const tf = () => { const img = v.querySelector("img"); if (img) img.style.transform = `${pan[0] || pan[1] ? `translate(${pan[0]}px, ${pan[1]}px) ` : ""}scale(${zoom}) rotate(${turn}deg)`; v.classList.toggle("ph-zoomed", zoom > 1); };
      const zoomTo = (z) => { zoom = Math.max(.2, Math.min(8, z)); if (zoom <= 1) pan = [0, 0]; tf(); };
      function filmDraw() {
        if (list.length < 2 || body.clientHeight < 420 || slideT) { film.hidden = true; return; } film.hidden = false; const a = Math.max(0, i - 25), L = list.slice(a, i + 26);
        film.innerHTML = L.map((e, k) => `<button data-f="${a + k}" class="${a + k === i ? "on" : ""}" aria-label="${E(e.name)}"><img alt="" draggable="false"></button>`).join(""); NX.showSmall(film, film.querySelectorAll("button"), (t) => list[+t.dataset.f], 320, (t, u) => (t.firstChild.src = u)); const on = film.querySelector(".on"); if (on) film.scrollLeft = on.offsetLeft - film.clientWidth / 2 + on.clientWidth / 2;
      }
      const favMark = () => { const e = list[i], on = !!e && favs().includes(e.path), b = $(".ph-fav"); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); };
      async function show() {
        const e = list[i]; if (!e) return gallery(); mode(false); stamp++;
        nm.textContent = e.name + (list.length > 1 ? `  (${i + 1} of ${list.length})` : ""); title(e.name + " - Photos"); zoom = 1; turn = 0; pan = [0, 0]; editClose(); v.classList.remove("ph-zoomed"); v.innerHTML = `<img alt="${E(e.name)}" draggable="false">`; const img = v.querySelector("img"); favMark(); filmDraw();
        img.addEventListener("load", () => infoDraw()); infoDraw(); img.onerror = () => { if (img.isConnected) v.innerHTML = `<p class="ph-msg">This picture couldn't be shown.</p>`; };
        try { const u = await NX.fs.url(e.path); if (!img.isConnected) return; img.src = u; } catch (er) { if (!img.isConnected) return; v.innerHTML = `<p class="ph-msg">${E(er.message)}</p>`; } // (you may be at another picture by now)
        win.print = () => NX.printDoc(e.name, `<img src="${img.src}" alt="">`); // Ctrl + P
        if (list.length > 1) for (const d of [1, -1]) { const n = list[(i + d + list.length) % list.length]; NX.fs.url(n.path).then((u) => { new Image().src = u; }).catch(() => {}); } // the next one is ready before it's asked for
      }
      const step = (d) => { if (list.length) { i = (i + d + list.length) % list.length; show(); } }, facts = new Map();
      function infoDraw() {
        let pane = $(".ph-info"); const on = NX.data("ph-info", false), e = list[i], img = v.querySelector("img"), b = $(".ph-infob"); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
        if (!on || !e) { if (pane) pane.remove(); return; } if (!pane) { pane = document.createElement("aside"); pane.className = "ph-info"; pane.setAttribute("aria-label", "File information"); $(".ph-mid").appendChild(pane); }
        const f = facts.get(e.path); if (!f && /\.jpe?g$/i.test(e.name)) { facts.set(e.path, {}); NX.photoFacts(e.path).then((x) => { facts.set(e.path, x); if (list[i] === e) infoDraw(); }).catch(() => {}); }
        const X = f || {}, d = (t) => new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }), nw = img && img.naturalWidth;
        pane.innerHTML = `<h4>File information</h4><dl>${[["Name", e.name], [X.taken ? "Taken" : "Taken or saved", X.taken ? d(X.taken) : e.mtime ? d(e.mtime) : ""], ["Size", mb(e.size)], ["Dimensions", nw ? nw + " x " + img.naturalHeight + " pixels" : ""], ["", nw ? (nw * img.naturalHeight / 1e6).toFixed(1) + " megapixels" : ""], ["Camera", X.camera], ["Settings", X.shot], ["Place", X.place ? X.place.map((n) => n.toFixed(4)).join(", ") : ""], ["Folder", NX.fs.parent(e.path)]].filter(([, t]) => t).map(([k, t]) => `<dt>${k}</dt><dd>${E(t)}</dd>`).join("")}</dl><button class="btn sm" data-pfolder>Open the folder</button>${X.place ? `<button class="btn sm" data-pmap>Show on the map</button>` : ""}`;
        pane.querySelector("[data-pfolder]").onclick = () => NX.open("files", { path: NX.fs.parent(e.path) }); const m = pane.querySelector("[data-pmap]"); if (m) m.onclick = () => NX.open("maps", { at: X.place, name: e.name });
      }
      win.phInfo = infoDraw;

      // the slideshow: every picture, one after another, the whole window; Esc or a click stops it
      const slideStop = () => { if (!slideT) return; clearInterval(slideT); slideT = 0; body.classList.remove("ph-show"); if (list[i] && body.classList.contains("ph-v")) filmDraw(); };
      const slideGo = async (L) => {
        if (L) { list = L; i = 0; } else if (!list.length) { if (!shown.length) await gallery(); list = shown.filter((x) => x.kind === "image"); i = 0; }
        if (!list.length) { NX.toast("There are no pictures to show yet."); return; } clearInterval(slideT); slideT = setInterval(() => { i = (i + 1) % list.length; show(); }, 4000); body.classList.add("ph-show"); await show(); body.focus();
      };

      // ---------- Edit: light, color, a few looks, straighten, rotate, flip and crop; saved as a copy next to it ----------
      // 5.0.5: Highlights, Shadows and Warmth are a tone curve in an SVG filter of this window (the picture on screen and the
      // saved copy both use it); Vignette darkens the edges. Sliders that start in the middle are 0, the rest 100.
      const Z0 = (k) => (["t", "w", "hl", "sh", "vg"].includes(k) ? 0 : 100), TID = "ph-tone-" + Math.random().toString(36).slice(2, 8);
      const svgF = document.createElement("div"); svgF.className = "ph-svgf"; svgF.setAttribute("aria-hidden", "true");
      svgF.innerHTML = `<svg width="0" height="0" style="position:absolute;width:0;height:0"><filter id="${TID}" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="table"/><feFuncG type="table"/><feFuncB type="table"/></feComponentTransfer></filter></svg>`; body.appendChild(svgF);
      const toneOn = () => ed && (ed.w || ed.hl || ed.sh);
      const toneSet = () => { if (!toneOn()) return; const s = ed.sh / 100, h = ed.hl / 100, w = ed.w, P = [];
        for (let k = 0; k <= 16; k++) { const x = k / 16; P.push(Math.max(0, Math.min(1, x + s * x * (1 - x) * (1 - x) * 2.6 + h * x * x * (1 - x) * 2.6))); }
        const T = (m) => P.map((y) => Math.max(0, Math.min(1, y * m)).toFixed(4)).join(" ");
        svgF.querySelector("feFuncR").setAttribute("tableValues", T(1 + w / 250)); svgF.querySelector("feFuncG").setAttribute("tableValues", T(1 + w / 1000)); svgF.querySelector("feFuncB").setAttribute("tableValues", T(1 - w / 250)); };
      const edFilter = () => (ed ? `${toneOn() ? `url(#${TID}) ` : ""}brightness(${ed.b / 100}) contrast(${ed.c / 100}) saturate(${ed.s / 100}) ${LOOKS[ed.look][1]}`.trim() : "");
      // the vignette on screen: a dark edge over the picture
      const vigBox = () => { let o = v.querySelector(".ph-vig"); const img = v.querySelector(":scope > img"); if (!ed || !ed.vg || !img) { if (o) o.remove(); return; } if (!o) { o = document.createElement("div"); o.className = "ph-vig"; v.appendChild(o); }
        const r = img.getBoundingClientRect(), vr = v.getBoundingClientRect(); Object.assign(o.style, { left: r.left - vr.left + v.scrollLeft + "px", top: r.top - vr.top + v.scrollTop + "px", width: r.width + "px", height: r.height + "px", background: `radial-gradient(ellipse farthest-corner at center, rgba(0,0,0,0) 45%, rgba(0,0,0,${(ed.vg / 100 * .75).toFixed(3)}) 100%)` }); };
      const edTf = () => { const img = v.querySelector("img"); if (!img) return; img.style.clipPath = ""; if (!ed || (!ed.t && !ed.f)) return tf(); const W = img.offsetWidth, H = img.offsetHeight, z = grow(W, H, ed.t), an = (turn + ed.t) * Math.PI / 180, flat = turn % 180 !== 0, cw = (flat ? H : W) / 2, ch = (flat ? W : H) / 2;
        // (only the part that is kept shows, not the tilted corners)
        if (ed.t) img.style.clipPath = "polygon(" + [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = a * cw / z, y = b * ch / z, lx = x * Math.cos(an) + y * Math.sin(an), ly = -x * Math.sin(an) + y * Math.cos(an); return ((ed.f ? -lx : lx) + W / 2).toFixed(1) + "px " + (ly + H / 2).toFixed(1) + "px"; }).join(", ") + ")";
        img.style.transform = `scale(${z.toFixed(4)}) rotate(${turn + ed.t}deg)${ed.f ? " scaleX(-1)" : ""}`; };
      function cropBox() {
        let bx = v.querySelector(".ph-cbox"); const img = v.querySelector("img"), k = ed && ed.crop; if (!k || !img) { if (bx) bx.remove(); return; } if (!bx) { bx = document.createElement("div"); bx.className = "ph-cbox"; v.appendChild(bx); }
        const r = img.getBoundingClientRect(), vr = v.getBoundingClientRect(); Object.assign(bx.style, { left: r.left - vr.left + v.scrollLeft + k.x * r.width + "px", top: r.top - vr.top + v.scrollTop + k.y * r.height + "px", width: k.w * r.width + "px", height: k.h * r.height + "px" });
      }
      let spotDo = null; const spotCv = () => { let c = v.querySelector(".ph-spotcv"); if (!c) { c = document.createElement("canvas"); c.className = "ph-spotcv"; v.appendChild(c); } Object.assign(c.style, { left: v.scrollLeft + "px", top: v.scrollTop + "px" }); if (c.width !== v.clientWidth || c.height !== v.clientHeight) { c.width = v.clientWidth; c.height = v.clientHeight; } return c; };
      function editClose() { const p = $(".ph-ed"); if (p) p.remove(); if (!ed) return; ed = null; spotDo = null; const sc = v.querySelector(".ph-spotcv"); if (sc) sc.remove(); v.classList.remove("ph-spotting"); cropBox(); v.classList.remove("ph-cropping"); body.classList.remove("ph-editing"); { const vg = v.querySelector(".ph-vig"); if (vg) vg.remove(); } const img = v.querySelector("img"); if (img) { img.style.filter = ""; img.style.clipPath = ""; if (img.dataset.orig) { const made = img.src !== img.dataset.orig && img.src.startsWith("blob:") ? img.src : ""; if (img.src !== img.dataset.orig) img.src = img.dataset.orig; delete img.dataset.orig; if (made) setTimeout(() => URL.revokeObjectURL(made), 1000); } delete img.dataset.base; } }
      function editOpen() {
        const img = v.querySelector("img"); if (!img || !list[i]) return; editClose(); zoom = 1; pan = [0, 0]; tf(); const fresh = () => ({ b: 100, c: 100, s: 100, t: 0, w: 0, hl: 0, sh: 0, vg: 0, ratio: 0, f: false, look: "none", crop: null, bg: "none" }); ed = fresh(); body.classList.add("ph-editing"); film.hidden = true;
        const pane = document.createElement("div"); pane.className = "ph-ed"; const sl = (k, label, a, b, at) => `<label><span>${label}<output>0</output></span><input type="range" min="${a}" max="${b}" value="${at}" data-ed="${k}" aria-label="${label}"></label>`;
        pane.innerHTML = `<button class="btn ph-auto" data-ed2="auto">${NX.icon("brush", 14)}Make it better</button>${sl("b", "Brightness", 40, 160, 100)}${sl("c", "Contrast", 40, 160, 100)}${sl("hl", "Highlights", -50, 50, 0)}${sl("sh", "Shadows", -50, 50, 0)}${sl("s", "Color", 0, 200, 100)}${sl("w", "Warmth", -50, 50, 0)}${sl("vg", "Vignette", 0, 100, 0)}${sl("t", "Straighten", -15, 15, 0)}<div class="ph-looks">${Object.entries(LOOKS).map(([k, [n, f]]) => `<button class="${k === "none" ? "on" : ""}" data-look="${k}"><i style="filter:${f || "none"}"></i>${n}</button>`).join("")}</div>${NX.bgCut ? `<div class="ph-bgfx"><span>Background</span><div class="ph-bgseg" role="radiogroup" aria-label="Background">${[["none", "As it is"], ["blur", "Blur"], ["out", "Take out"], ["white", "White"]].map(([k, n]) => `<button data-bg="${k}" role="radio" aria-checked="${k === "none"}" class="${k === "none" ? "on" : ""}">${n}</button>`).join("")}</div></div>` : ""}<div class="ph-edacts"><button class="btn sm" data-ed2="rot">${NX.icon("rotate", 14)}Rotate</button><button class="btn sm" data-ed2="flip">Flip</button><button class="btn sm" data-ed2="crop">${NX.icon("cut", 14)}Crop</button>${NX.inpaint ? `<button class="btn sm" data-ed2="spot" aria-pressed="false">${NX.icon("brush", 14)}Spot fix</button>` : ""}<button class="btn sm" data-ed2="reset">Reset</button></div><div class="ph-ratios" hidden role="radiogroup" aria-label="Crop shape">${[[0, "Free"], [1, "Square"], [4 / 3, "4:3"], [3 / 2, "3:2"], [16 / 9, "16:9"]].map(([r, n]) => `<button data-ratio="${r}" role="radio" aria-checked="${!r}" class="${r ? "" : "on"}">${n}</button>`).join("")}</div><div class="ph-spotrow" hidden><label><span>Brush size</span><input type="range" min="6" max="60" value="18" data-spot="size" aria-label="Brush size"></label><button class="btn sm" data-ed2="spotundo" disabled>Undo</button></div><div class="ph-edacts ph-edend"><button class="btn" data-ed2="cancel">Cancel</button><button class="btn primary" data-ed2="save">Save a copy</button></div>`;
        $(".ph-mid").appendChild(pane); NX.smallPic(list[i], 320).then((u) => pane.querySelectorAll(".ph-looks i").forEach((x) => (x.style.backgroundImage = `url("${u}")`))).catch(() => {});
        const apply = () => { toneSet(); img.style.filter = edFilter(); edTf(); vigBox(); pane.querySelectorAll("[data-ratio]").forEach((x) => { const on = +x.dataset.ratio === (ed.ratio || 0); x.classList.toggle("on", on); x.setAttribute("aria-checked", on); }); pane.querySelectorAll("[data-ed]").forEach((x) => { const k = x.dataset.ed, n = ed[k] - Z0(k); x.value = ed[k]; x.previousElementSibling.querySelector("output").textContent = (n > 0 ? "+" : "") + n + (k === "t" && n ? " degrees" : ""); }); pane.querySelectorAll("[data-look]").forEach((x) => x.classList.toggle("on", x.dataset.look === ed.look)); pane.querySelectorAll("[data-bg]").forEach((x) => { x.classList.toggle("on", x.dataset.bg === ed.bg); x.setAttribute("aria-checked", x.dataset.bg === ed.bg); }); };
        // Background: the thing in the picture is found (js/bgcut.js) and the rest is blurred, taken out or made white.
        // The picture on screen becomes the new one, so light, looks, straighten and crop still go on top, and Save keeps it.
        let bgMask = null, bgBusy = false;
        const bgSet = async (k) => {
          const im = v.querySelector("img"); if (!im || bgBusy || !ed) return; if (!im.dataset.orig) im.dataset.orig = im.src; const base = im.dataset.base || im.dataset.orig;
          if (k === "none") { ed.bg = "none"; if (im.src !== base) { im.src = base; await im.decode().catch(() => {}); } apply(); return; }
          bgBusy = true; pane.classList.add("ph-busy"); const was = ed.bg; ed.bg = k; apply();
          try {
            const bm = await createImageBitmap(await (await fetch(base)).blob()), W = bm.width, H = bm.height, cv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
            const s = cv(W, H), sg = s.getContext("2d", { willReadFrequently: true }); sg.drawImage(bm, 0, 0); const id = sg.getImageData(0, 0, W, H);
            if (!bgMask) { await new Promise((ok) => setTimeout(ok, 30)); bgMask = NX.bgCut(id) || false; }
            if (!bgMask) { NX.toast("Photos couldn't find a clear background in this picture. It works best when the background is plain, faded or blurry."); ed.bg = was; return; }
            for (let q = 0; q < bgMask.length; q++) id.data[q * 4 + 3] = id.data[q * 4 + 3] * bgMask[q] / 255; sg.putImageData(id, 0, 0);
            const o = cv(W, H), og = o.getContext("2d");
            if (k === "blur") {
              // the person or thing is first filled in from around it (on a small copy, as it is blurred anyway), so its color doesn't smear into the blur
              const r = Math.max(4, Math.round(Math.max(W, H) / 90)); let under = bm;
              if (NX.inpaint) { const sc = Math.min(1, 700 / Math.max(W, H)), w2 = Math.max(1, Math.round(W * sc)), h2 = Math.max(1, Math.round(H * sc)), c2 = cv(w2, h2), g2 = c2.getContext("2d", { willReadFrequently: true }); g2.drawImage(bm, 0, 0, w2, h2);
                const id2 = g2.getImageData(0, 0, w2, h2), M = new Uint8Array(w2 * h2), grow = 3; for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) if (bgMask[Math.min(H - 1, Math.floor(y / sc)) * W + Math.min(W - 1, Math.floor(x / sc))] > 40) for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < h2 && xx >= 0 && xx < w2) M[yy * w2 + xx] = 1; }
                NX.inpaint(id2, M); g2.putImageData(id2, 0, 0); under = c2; }
              og.filter = "blur(" + r + "px)"; og.drawImage(under, -r * 2, -r * 2, W + r * 4, H + r * 4); og.filter = "none"; }
            else if (k === "white") { og.fillStyle = "#fff"; og.fillRect(0, 0, W, H); }
            og.drawImage(s, 0, 0);
            const blob = await new Promise((ok) => o.toBlob(ok, "image/png")); if (!ed || ed.bg !== k) return; im.src = URL.createObjectURL(blob); await im.decode().catch(() => {});
          } catch (er) { NX.toast("That didn't work on this picture."); ed.bg = was; }
          finally { bgBusy = false; pane.classList.remove("ph-busy"); if (ed) apply(); }
        };
        win.photoBg = bgSet;
        // Spot fix: brush over a speck, a spot or a small thing, and it is filled in from around it (js/inpaint.js).
        // Each brush stroke can be undone. It works on the picture itself, so the rest of the edits go on top.
        const spotUndo = []; let spotBusy = false; const spotBtn = () => { const u = pane.querySelector('[data-ed2="spotundo"]'); if (u) u.disabled = !spotUndo.length; };
        spotDo = async (P, r) => {
          const im = v.querySelector(":scope > img"); if (!im || !ed || spotBusy || !P.length) return; spotBusy = true; pane.classList.add("ph-busy");
          try {
            if (!im.dataset.orig) im.dataset.orig = im.src; const src = im.dataset.base || im.dataset.orig, bm = await createImageBitmap(await (await fetch(src)).blob()), W = bm.width, H = bm.height;
            const m = new DOMMatrix(getComputedStyle(im).transform === "none" ? undefined : getComputedStyle(im).transform), inv = new DOMMatrix([m.a, m.b, m.c, m.d, 0, 0]).inverse(), rc = im.getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2, k = W / im.offsetWidth;
            const at = ([x, y]) => { const q = inv.transformPoint(new DOMPoint(x - cx, y - cy)); return [(q.x + im.offsetWidth / 2) * k, (q.y + im.offsetHeight / 2) * k]; }, rn = Math.max(2, r * k / Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || r * k);
            const mc = document.createElement("canvas"); mc.width = W; mc.height = H; const mg = mc.getContext("2d", { willReadFrequently: true }); mg.strokeStyle = mg.fillStyle = "#000"; mg.lineWidth = rn * 2; mg.lineCap = mg.lineJoin = "round";
            const Q = P.map(at); mg.beginPath(); Q.forEach((p, n) => (n ? mg.lineTo(p[0], p[1]) : mg.moveTo(p[0], p[1]))); if (Q.length === 1) mg.lineTo(Q[0][0] + 0.1, Q[0][1]); mg.stroke();
            const a = mg.getImageData(0, 0, W, H).data, M = new Uint8Array(W * H); let n = 0; for (let q = 0; q < M.length; q++) if (a[q * 4 + 3] > 40) { M[q] = 1; n++; }
            if (!n) return; if (n > W * H * 0.5) { NX.toast("That's most of the picture. Brush over only the small thing to take away."); return; }
            const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bm, 0, 0); const id = g.getImageData(0, 0, W, H); NX.inpaint(id, M); g.putImageData(id, 0, 0);
            const blob = await new Promise((ok) => c.toBlob(ok, "image/png")); if (!ed) return; spotUndo.push(src); im.dataset.base = URL.createObjectURL(blob); spotBtn();
            if (ed.bg !== "none") { spotBusy = false; await bgSet(ed.bg); } else { im.src = im.dataset.base; await im.decode().catch(() => {}); }
          } catch (er) { NX.toast("Spot fix didn't work on this picture."); }
          finally { spotBusy = false; pane.classList.remove("ph-busy"); }
        };
        const spotBack = async () => { const im = v.querySelector(":scope > img"); if (!im || !spotUndo.length || spotBusy) return; const was = spotUndo.pop(); if (was === im.dataset.orig) delete im.dataset.base; else im.dataset.base = was; spotBtn(); if (ed.bg !== "none") await bgSet(ed.bg); else { im.src = was; await im.decode().catch(() => {}); } };
        const spotMode = (on) => { v.classList.toggle("ph-spotting", on); const b = pane.querySelector('[data-ed2="spot"]'); if (b) { b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); } const row = pane.querySelector(".ph-spotrow"); if (row) row.hidden = !on; if (on) { v.classList.remove("ph-cropping"); const cb = pane.querySelector('[data-ed2="crop"]'); if (cb) cb.classList.remove("on"); NX.toast("Brush over a speck or a small thing to take it away."); } };
        win.photoSpotSize = () => +pane.querySelector('[data-spot="size"]').value;
        pane.oninput = (e) => { const r = e.target.closest("[data-ed]"); if (!r) return; ed[r.dataset.ed] = +r.value; if (r.dataset.ed === "t") { ed.crop = null; cropBox(); } apply(); };
        pane.ondblclick = (e) => { const r = e.target.closest("[data-ed]"); if (r) { ed[r.dataset.ed] = Z0(r.dataset.ed); apply(); } };
        pane.onclick = async (e) => {
          const lk = e.target.closest("[data-look]"); if (lk) { ed.look = lk.dataset.look; apply(); return; } const ra = e.target.closest("[data-ratio]"); if (ra) { ed.ratio = +ra.dataset.ratio; ed.crop = null; cropBox(); apply(); return; } const bb = e.target.closest("[data-bg]"); if (bb) { bgSet(bb.dataset.bg); return; } const a = e.target.closest("[data-ed2]"); if (!a) return; const k = a.dataset.ed2;
          if (k === "auto") { Object.assign(ed, better(img)); apply(); return; }
          if (k === "rot") { turn = (turn + 90) % 360; ed.crop = null; cropBox(); apply(); } if (k === "flip") { ed.f = !ed.f; ed.crop = null; cropBox(); apply(); }
          if (k === "spot") { spotMode(!v.classList.contains("ph-spotting")); return; } if (k === "spotundo") { spotBack(); return; }
          if (k === "crop") { spotMode(false); const on = !v.classList.contains("ph-cropping"); v.classList.toggle("ph-cropping", on); a.classList.toggle("on", on); pane.querySelector(".ph-ratios").hidden = !on; if (on) NX.toast("Drag over the part you want to keep."); return; }
          if (k === "reset") { cropBox(); ed = fresh(); cropBox(); turn = 0; const im0 = v.querySelector(":scope > img"); if (im0) delete im0.dataset.base; spotUndo.length = 0; spotBtn(); bgSet("none"); apply(); } if (k === "cancel") { turn = 0; editClose(); tf(); filmDraw(); }
          if (k === "save") {
            const it = list[i], W0 = img.naturalWidth, H0 = img.naturalHeight, flat = turn % 180 !== 0, c = document.createElement("canvas"); c.width = flat ? H0 : W0; c.height = flat ? W0 : H0; const g = c.getContext("2d"), z = ed.t ? grow(W0, H0, ed.t) : 1;
            g.filter = edFilter() || "none"; g.translate(c.width / 2, c.height / 2); g.scale(z, z); g.rotate((turn + ed.t) * Math.PI / 180); if (ed.f) g.scale(-1, 1); g.drawImage(img, -W0 / 2, -H0 / 2);
            if (ed.vg) { g.setTransform(1, 0, 0, 1, 0, 0); g.filter = "none"; const cx = c.width / 2, cy = c.height / 2; g.translate(cx, cy); g.scale(1, cy / cx); const R = cx * Math.SQRT2, gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(.45, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0," + (ed.vg / 100 * .75).toFixed(3) + ")"); g.fillStyle = gr; g.fillRect(-cx, -cx, c.width, c.width); g.setTransform(1, 0, 0, 1, 0, 0); }
            let o = c; if (ed.crop) { const q2 = ed.crop, cc = document.createElement("canvas"); cc.width = Math.max(1, Math.round(q2.w * c.width)); cc.height = Math.max(1, Math.round(q2.h * c.height)); cc.getContext("2d").drawImage(c, Math.round(q2.x * c.width), Math.round(q2.y * c.height), cc.width, cc.height, 0, 0, cc.width, cc.height); o = cc; }
            const png = /\.png$/i.test(it.name) || ed.bg === "out", blob = await new Promise((ok) => o.toBlob(ok, png ? "image/png" : "image/jpeg", .92));
            try { const out = await NX.fs.upload(NX.fs.parent(it.path), it.name.replace(/( \(edited\))?\.[^.]+$/, "") + " (edited)." + (png ? "png" : "jpg"), blob); NX.filesChanged(); NX.toast("Saved as " + out.name + "."); list.splice(i + 1, 0, { name: out.name, path: out.path, kind: "image", size: blob.size, mtime: Date.now() }); i++; show(); } catch (er) { NX.toast(er.message || "The picture couldn't be saved."); }
          }
        };
        apply();
      }
      // the mouse or a finger on a picture: crop, move it around when it's big, pinch, or swipe to the next one
      let dg = null; const pts = new Map(), C = (n) => Math.max(0, Math.min(1, n)), far = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
      v.addEventListener("pointerdown", (ev) => {
        const img = v.querySelector(":scope > img"); if (!img || ev.button > 0 || body.classList.contains("ph-g")) return; pts.set(ev.pointerId, [ev.clientX, ev.clientY]); const r = img.getBoundingClientRect();
        if (v.classList.contains("ph-spotting") && ed && spotDo) { ev.preventDefault(); const sc = spotCv(), vr = v.getBoundingClientRect(), x = sc.getContext("2d"), rr = win.photoSpotSize ? win.photoSpotSize() : 18; x.clearRect(0, 0, sc.width, sc.height); x.strokeStyle = "rgba(255, 70, 90, .55)"; x.lineWidth = rr * 2; x.lineCap = x.lineJoin = "round"; x.beginPath(); x.moveTo(ev.clientX - vr.left, ev.clientY - vr.top); x.lineTo(ev.clientX - vr.left + 0.1, ev.clientY - vr.top); x.stroke(); dg = { k: "spot", P: [[ev.clientX, ev.clientY]], r: rr, vr, x }; }
        else if (v.classList.contains("ph-cropping")) { ev.preventDefault(); dg = { k: "crop", a: [C((ev.clientX - r.left) / r.width), C((ev.clientY - r.top) / r.height)], img }; } else if (pts.size === 2) dg = { k: "pinch", d: far(), z: zoom }; else if (!ed) dg = { k: "move", x: ev.clientX, y: ev.clientY, p: [...pan], t: ev.pointerType };
        if (dg) try { v.setPointerCapture(ev.pointerId); } catch (e) { /* fine */ }
      });
      v.addEventListener("pointermove", (ev) => {
        if (pts.has(ev.pointerId)) pts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (!dg) return;
        if (dg.k === "spot") { const x = dg.x, vr = dg.vr, l = dg.P[dg.P.length - 1]; dg.P.push([ev.clientX, ev.clientY]); x.beginPath(); x.moveTo(l[0] - vr.left, l[1] - vr.top); x.lineTo(ev.clientX - vr.left, ev.clientY - vr.top); x.stroke(); return; }
        if (dg.k === "crop" && ed) { const r = dg.img.getBoundingClientRect(), a = dg.a; let b = [C((ev.clientX - r.left) / r.width), C((ev.clientY - r.top) / r.height)];
          if (ed.ratio) { const dx = b[0] - a[0], dy = b[1] - a[1], pw = Math.abs(dx) * r.width, ph = Math.abs(dy) * r.height, q = pw >= ph ? ed.ratio : 1 / ed.ratio; let w = pw, h = ph; if (w / Math.max(1, h) > q) w = h * q; else h = w / q;
            const roomX = (dx < 0 ? a[0] : 1 - a[0]) * r.width, roomY = (dy < 0 ? a[1] : 1 - a[1]) * r.height, s = Math.min(1, roomX / Math.max(1, w), roomY / Math.max(1, h)); w *= s; h *= s; b = [a[0] + Math.sign(dx || 1) * w / r.width, a[1] + Math.sign(dy || 1) * h / r.height]; }
          ed.crop = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }; cropBox(); } else if (dg.k === "pinch" && pts.size === 2) zoomTo(dg.z * far() / Math.max(1, dg.d)); else if (dg.k === "move" && zoom > 1) { pan = [dg.p[0] + ev.clientX - dg.x, dg.p[1] + ev.clientY - dg.y]; tf(); }
      });
      const up = (ev) => { pts.delete(ev.pointerId); const d = dg; dg = null; if (!d) return; if (d.k === "spot") { const sc = v.querySelector(".ph-spotcv"); if (spotDo) spotDo(d.P, d.r).finally(() => { if (sc) sc.getContext("2d").clearRect(0, 0, sc.width, sc.height); }); return; } if (d.k === "crop" && ed && ed.crop && (ed.crop.w < .02 || ed.crop.h < .02)) { ed.crop = null; cropBox(); } if (d.k === "move" && zoom <= 1 && !slideT && d.t !== "mouse") { const dx = ev.clientX - d.x, dy = ev.clientY - d.y; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1); } };
      v.addEventListener("pointerup", up); v.addEventListener("pointercancel", up);
      v.addEventListener("wheel", (e) => { if (body.classList.contains("ph-g") || ed) return; e.preventDefault(); zoomTo(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
      v.addEventListener("dblclick", (e) => { if (body.classList.contains("ph-g") || ed || slideT) return; zoomTo(zoom > 1 ? 1 : 2.5); });

      // ---------- presses ----------
      const openTile = (k) => { const e = shown[k]; if (!e) return; if (e.kind === "video") return NX.openFile({ name: e.name, path: e.path, kind: "video" }); list = shown.filter((x) => x.kind === "image"); i = list.indexOf(e); show(); };
      v.addEventListener("click", (e) => {
        if (slideT) return slideStop(); if (!body.classList.contains("ph-g")) return;
        const em = e.target.closest("[data-phe]"); if (em) { const k = em.dataset.phe; if (k === "camera") NX.open("camera"); else if (k === "shot") { if (NX.snipArea) NX.snipArea(); } else importMenu(em); return; }
        if (e.target.closest("[data-mem]")) return slideGo(memList);
        const dy = e.target.closest("[data-day]"); if (dy) { const T = [...dy.closest(".ph-sec").querySelectorAll(".ph-tile")].map((t) => shown[+t.dataset.i]), on = !T.every((x) => sel.has(x.path)); T.forEach((x) => flip(x, on)); picking = true; return selDraw(); }
        const t = e.target.closest(".ph-tile"); if (!t) return; const k = +t.dataset.i;
        if (picking || sel.size || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest("[data-ck]")) { if (e.shiftKey && lastK >= 0) for (let n = Math.min(k, lastK); n <= Math.max(k, lastK); n++) flip(shown[n], true); else flip(shown[k]); lastK = k; return selDraw(); }
        openTile(k);
      });
      v.addEventListener("contextmenu", (e) => {
        const t = e.target.closest(".ph-tile"), it = t ? shown[+t.dataset.i] : body.classList.contains("ph-v") && !ed ? list[i] : null; if (!it) return; e.preventDefault(); e.stopPropagation(); const L = t && sel.has(it.path) ? picked() : [it], pic = it.kind === "image", one = L.length === 1, x = e.clientX, y = e.clientY;
        NX.menu(x, y, [...(t && one ? [["Open", () => openTile(+t.dataset.i), "photos"], ["Select", () => { flip(it, true); selDraw(); }, "check"]] : []), [favs().includes(it.path) ? "Take out of favorites" : "Add to favorites", () => { favSet(L); if (t) gallery(true); else favMark(); }, "star"], ["Add to album...", () => setTimeout(() => albumPick(L, x, y), 60), "library"], ["", null],
          ...(pic && one ? [["Set as background", () => wallpaper(it), "display"], ["Copy picture", () => copyPic(it), "copy"], ["Resize image", () => resizePic(it), "max"], ...(NX.apps.paint ? [["Edit in Paint", () => NX.open("paint", { path: it.path }), "paint"]] : []), ...(NX.qrScan ? [["Read QR code", () => readQr(it), "qr"]] : [])] : []), ...(NX.apps.clips && (!one || it.kind === "video") ? [[one ? "Edit in Nebulux Clips" : "Make a video from these " + L.length, () => NX.open("clips", { paths: L.map((z) => z.path) }), "clips"]] : []), ...(NX.native && NX.pdfKit && L.every((z) => /\.(jpe?g|png|webp|gif|bmp)$/i.test(z.path)) ? [[one ? "Make a PDF" : "Make a PDF from these " + L.length, () => NX.open("pdf", { pics: L.map((z) => z.path) }), "pdfview"]] : []), ...(NX.sendToPhone ? [["Send to my phone", () => NX.sendToPhone(L.map((z) => z.path)), "phoneshare"]] : []), ...(NX.native && A.mail && L.length <= 20 ? [["Send by email", () => NX.open("mail", { files: L.map((z) => z.path) }), "mail"]] : []), ...(one ? [["Open the folder", () => NX.open("files", { path: NX.fs.parent(it.path) }), "folder"]] : []), ["", null],
          [one ? "Delete" : "Delete " + L.length, async () => { if (!(await trash(L))) return; if (t) return gallery(true); list.splice(i, 1); if (!list.length) return gallery(); i %= list.length; show(); }, "trash"]]);
      });
      side.onclick = async (e) => { const b = e.target.closest("[data-w]"); if (!b) return; const k = b.dataset.w; if (k === "new") { const a = await newAlbum([]); if (a) goTo({ k: "alb", id: a.id }); return; } goTo({ k, id: b.dataset.id || "" }); };
      side.oncontextmenu = (e) => {
        const b = e.target.closest("[data-w=alb]"), a = b && ALB().find((z) => z.id === b.dataset.id); if (!a) return; e.preventDefault(); e.stopPropagation();
        NX.menu(e.clientX, e.clientY, [["Play a slideshow", async () => { where = { k: "alb", id: a.id }; await gallery(); slideGo(); }, "media"], ["Rename", async () => { const n = await NX.ask(body, { title: "Rename the album", input: true, value: a.name, ok: "Rename" }); if (n) { setALB(ALB().map((z) => (z.id === a.id ? { ...z, name: String(n).trim() || z.name } : z))); gallery(true); } }, "brush"], ["Delete this album", async () => { if (await NX.ask(body, { title: "Delete " + a.name + "?", text: "The album goes away. Its pictures stay in Pictures.", ok: "Delete", danger: true })) { setALB(ALB().filter((z) => z.id !== a.id)); goTo({ k: "all" }); } }, "trash"]]);
      };
      film.onclick = (e) => { const b = e.target.closest("[data-f]"); if (b) { i = +b.dataset.f; show(); } };
      const size = () => { const z = NX.data("ph-size", "m"); body.dataset.z = z; body.querySelectorAll(".ph-zs button").forEach((b) => b.classList.toggle("on", b.dataset.z === z)); }; size();
      $(".ph-bar").onclick = (e) => {
        const z = e.target.closest(".ph-zs button"); if (z) { NX.setData("ph-size", z.dataset.z); return size(); } const b = e.target.closest("[data-p]"); if (!b) return; const k = b.dataset.p, it = list[i], r = b.getBoundingClientRect();
        if (k === "all") { slideStop(); gallery(true); return; } if (k === "slide") { if (slideT) slideStop(); else slideGo(); return; } if (k === "pick") { if (picking || sel.size) selEnd(); else { picking = true; selDraw(); } return; } if (k === "import") return importMenu(b); if (!it) return;
        if (k === "in") zoomTo(zoom * 1.25); if (k === "out") zoomTo(zoom / 1.25); if (k === "turn") { turn = (turn + 90) % 360; tf(); } if (k === "edit") { if (ed) { turn = 0; editClose(); tf(); filmDraw(); } else editOpen(); }
        if (k === "info") { NX.setData("ph-info", !NX.data("ph-info", false)); infoDraw(); } if (k === "fav") { favSet([it]); favMark(); } if (k === "wall") wallpaper(it); if (k === "addalb") albumPick([it], r.left, r.bottom + 4);
        if (k === "del") trash([it]).then((ok) => { if (!ok) return; list.splice(i, 1); if (!list.length) gallery(); else { i %= list.length; show(); } });
        if (k === "ocr") { NX.toast("Reading the text..."); NX.api("POST", "/ocr", { path: it.path }).then((x) => { const t = x.text || ""; if (!t) { NX.toast("No text was found in this picture."); return; } navigator.clipboard && navigator.clipboard.writeText(t).catch(() => {}); if (NX.clip) NX.clip.add(t); NX.api("POST", "/clip", { text: t }).catch(() => {}); NX.toast("Copied the text: " + (t.length > 60 ? t.slice(0, 60) + "..." : t)); }).catch((er) => NX.toast(er.message)); }
        if (k === "more") NX.menu(r.right - 220, r.bottom + 4, [["Slideshow", () => slideGo(), "media"], ["Set as background", () => wallpaper(it), "display"], ["Add to album...", () => setTimeout(() => albumPick([it], r.right - 220, r.bottom + 4), 60), "library"], ["Copy picture", () => copyPic(it), "copy"], ...(it.kind !== "video" ? [["Resize image", () => resizePic(it), "max"]] : []), ...(NX.apps.paint && it.kind === "image" ? [["Edit in Paint", () => NX.open("paint", { path: it.path }), "paint"]] : []), ...(NX.qrScan && it.kind === "image" ? [["Read QR code", () => readQr(it), "qr"]] : []), ["Print", () => win.print && win.print(), "printer"], ...(NX.sendToPhone ? [["Send to my phone", () => NX.sendToPhone([it.path]), "phoneshare"]] : []), ...(NX.native && A.mail ? [["Send by email", () => NX.open("mail", { files: [it.path] }), "mail"]] : []), ["Open the folder", () => NX.open("files", { path: NX.fs.parent(it.path) }), "folder"]]);
      };
      let qt = 0; sb.oninput = () => { clearTimeout(qt); qt = setTimeout(() => { q = sb.value.trim(); gallery(); }, 180); };
      // pictures dropped on the window are added to Pictures
      body.addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); e.stopPropagation(); } });
      body.addEventListener("drop", async (e) => { const F = [...((e.dataTransfer && e.dataTransfer.files) || [])].filter((f) => /^(image|video)\//.test(f.type)); if (!F.length) return; e.preventDefault(); e.stopPropagation(); const P = await NX.folder("Pictures"); for (const f of F) try { await NX.fs.upload(P, f.name, f); } catch (er) { NX.toast(er.message); } NX.filesChanged(); NX.toast(F.length + (F.length === 1 ? " picture" : " pictures") + " added."); goTo({ k: "all" }); });
      body.tabIndex = 0;
      body.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && slideT) { e.stopPropagation(); slideStop(); return; } const slider = e.target.type === "range"; if (/input|textarea/i.test(e.target.tagName) && !slider) return;
        if (NX.nxKey(e)) return; const G = body.classList.contains("ph-g"), k = e.key, c = NX.ctrl(e), go = (f) => { e.preventDefault(); e.stopPropagation(); f(); }, press = (n) => go(() => $("[data-p=" + n + "]").click());
        if (k === "F5") return press("slide");
        if (G) {
          if (c && /^a$/i.test(k)) return go(() => { shown.forEach((x) => sel.add(x.path)); picking = true; selDraw(); }); if (k === "Escape" && (picking || sel.size)) return go(() => selEnd()); if (k === "Delete" && sel.size) return go(async () => { if (await trash(picked())) { selEnd(true); gallery(true); } }); if (c && /^f$/i.test(k)) return go(() => sb.focus());
          const T = [...v.querySelectorAll(".ph-tile")], at = T.indexOf(document.activeElement); if (/^Arrow/.test(k) && T.length) go(() => { const cols = Math.max(1, Math.floor((v.querySelector(".ph-grid").clientWidth + 8) / (T[0].offsetWidth + 6))), n = at < 0 ? 0 : Math.max(0, Math.min(T.length - 1, at + { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[k])); T[n].focus(); }); return;
        }
        // + and - zoom, Ctrl + R turns the picture, Delete moves it to the Recycle Bin, F5 starts a slideshow, Alt + Enter shows its information
        if (k === "ArrowLeft" && !e.altKey && !slider) go(() => step(-1)); else if (k === "ArrowRight" && !e.altKey && !slider) go(() => step(1)); else if (k === "+" || k === "=") press("in"); else if (k === "-" || k === "_") press("out"); else if (c && /^r$/i.test(k)) press("turn"); else if (c && /^e$/i.test(k)) press("edit"); else if (c && /^c$/i.test(k)) go(() => copyPic(list[i]));
        else if (k === "Delete" && !c) press("del"); else if (e.altKey && k === "Enter") press("info"); else if (k === "Escape") go(() => { if (ed) $("[data-ed2=cancel]").click(); else gallery(true); });
      });
      win.albums = { list: ALB, open: (id) => goTo(id ? { k: "alb", id } : { k: "all" }), current: () => (where.k === "alb" ? where.id : null) };
      let at = 0; const again = () => { clearTimeout(at); at = setTimeout(() => { if (body.isConnected && body.classList.contains("ph-g") && !sel.size && !picking) gallery(true); }, 400); }; document.addEventListener("nx:files", again);
      const start = (o) => {
        if (o.importFrom && o.importFrom.path) { gallery(); setTimeout(() => importFrom(o.importFrom), 300); return; } // AutoPlay (5.0.6)
        if (!o.path) { gallery(); return; } list = o.list && o.list.length ? o.list : [{ name: NX.fs.base(o.path), path: o.path, kind: "image" }]; i = Math.max(0, list.findIndex((x) => x.path === o.path)); show();
        // opened on its own (the desktop, a message, Recent): the other pictures in its folder are a press of the arrows away too
        if (!(o.list && o.list.length) && NX.fs.parent(o.path)) NX.fs.list(NX.fs.parent(o.path)).then((r) => { const P = r.entries.filter((x) => x.kind === "image"), k = P.findIndex((x) => x.path === o.path); if (k < 0 || list.length !== 1 || list[0].path !== o.path) return; list = P; i = k; show(); }).catch(() => {});
      };
      win.onopts = start; start(opts);
      const oldClose = win.onclose; win.onclose = () => { slideStop(); if (io) io.disconnect(); document.removeEventListener("nx:files", again); if (oldClose) oldClose(); };
      win.slideshow = { on: () => !!slideT, start: () => slideGo(), stop: slideStop, at: () => i };
    } };
})();
