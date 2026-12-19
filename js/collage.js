// Nebulux OS 5.0.5: Make a collage. Pick 2 to 9 pictures in Photos and they're laid out in one picture: a grid, one big
// with the rest beside it, side by side, or one above the other. Space between them, round corners and the background
// color can be changed, and the shape (square, wide or tall). It's saved in Pictures.
"use strict";
(function (root) {
  // where each picture goes: n boxes that fill W x H with gap px between them and around the edge
  function layout(n, W, H, mode, gap) {
    n = Math.max(1, Math.min(9, n | 0)); gap = Math.max(0, gap || 0);
    const box = (x, y, w, h) => ({ x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) });
    // k boxes in a line across x0..x0+w (or down, if down)
    const line = (k, x0, y0, w, h, down) => { const out = []; const len = ((down ? h : w) - gap * (k - 1)) / k; for (let i = 0; i < k; i++) out.push(down ? box(x0, y0 + i * (len + gap), w, len) : box(x0 + i * (len + gap), y0, len, h)); return out; };
    const X = gap, Y = gap, IW = W - gap * 2, IH = H - gap * 2;
    if (n === 1) return [box(X, Y, IW, IH)];
    if (mode === "row") return line(n, X, Y, IW, IH, false);
    if (mode === "col") return line(n, X, Y, IW, IH, true);
    if (mode === "big") {
      // the first picture takes two thirds, the rest share the other third (beside it on a wide shape, under it on a tall one)
      const tall = H > W * 1.05, k = n - 1;
      if (tall) { const bh = (IH - gap) * 2 / 3; return [box(X, Y, IW, bh), ...line(k, X, Y + bh + gap, IW, IH - bh - gap, false)]; }
      const bw = (IW - gap) * 2 / 3; return [box(X, Y, bw, IH), ...line(k, X + bw + gap, Y, IW - bw - gap, IH, true)];
    }
    // grid: rows of nearly the same count; the boxes in each row share its width, so there are no empty cells
    const tall = H > W * 1.05, rows = tall ? Math.ceil(Math.sqrt(n)) : Math.round(Math.sqrt(n)), out = [];
    const per = []; for (let r = 0; r < rows; r++) per.push(Math.floor(n / rows) + (r < n % rows ? 1 : 0));
    const rh = (IH - gap * (rows - 1)) / rows;
    per.forEach((k, r) => out.push(...line(k, X, Y + r * (rh + gap), IW, rh, false)));
    return out;
  }
  // the part of a w x h picture that fills a box: centered across, a bit above the middle up and down (faces are usually there)
  function cover(w, h, bw, bh) {
    const s = Math.max(bw / w, bh / h), cw = bw / s, ch = bh / s;
    return { sx: (w - cw) / 2, sy: Math.max(0, Math.min(h - ch, (h - ch) * 0.4)), sw: cw, sh: ch };
  }
  const SIZES = { square: [2048, 2048], wide: [2400, 1350], tall: [1350, 2400] };
  function draw(ctx, pics, o, scale) {
    const [W0, H0] = SIZES[o.shape] || SIZES.square, W = Math.round(W0 * scale), H = Math.round(H0 * scale), gap = Math.round(o.gap * scale), rad = Math.round(o.round * scale);
    ctx.canvas.width = W; ctx.canvas.height = H; ctx.fillStyle = o.bg; ctx.fillRect(0, 0, W, H);
    const R = layout(pics.length, W, H, o.mode, gap);
    pics.forEach((bm, i) => {
      const r = R[i], c = cover(bm.width, bm.height, r.w, r.h); ctx.save(); ctx.beginPath();
      if (rad > 0 && ctx.roundRect) ctx.roundRect(r.x, r.y, r.w, r.h, Math.min(rad, r.w / 2, r.h / 2)); else ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip(); ctx.imageSmoothingQuality = "high"; ctx.drawImage(bm, c.sx, c.sy, c.sw, c.sh, r.x, r.y, r.w, r.h); ctx.restore();
    });
    return R;
  }
  const PIC = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;
  // the window: a preview and the choices; resolves to the saved path, or null
  function open(host, paths) {
    const NX = root.NX; paths = (paths || []).filter((p) => PIC.test(p)).slice(0, 9);
    if (paths.length < 2) { NX.toast("Pick 2 to 9 pictures to make a collage."); return Promise.resolve(null); }
    return new Promise((resolve) => {
      const o = { mode: "grid", shape: "square", gap: 16, round: 0, bg: "#ffffff" };
      const d = document.createElement("div"); d.className = "nx-ask col-wrap";
      const seg = (k, L) => `<div class="col-seg" role="radiogroup">${L.map(([v, t]) => `<button type="button" role="radio" data-c${k}="${v}" aria-checked="${o[k === "l" ? "mode" : "shape"] === v}" class="${o[k === "l" ? "mode" : "shape"] === v ? "on" : ""}">${t}</button>`).join("")}</div>`;
      d.innerHTML = `<div class="nx-ask-card col" role="dialog" aria-modal="true" aria-label="Make a collage"><b>Make a collage</b>
        <div class="col-main"><div class="col-pv"><canvas aria-label="How the collage looks"></canvas><p class="col-wait">Getting the pictures ready...</p></div>
        <div class="col-opts">
          <span class="col-lab">Layout</span>${seg("l", [["grid", "Grid"], ["big", "One big"], ["row", "Side by side"], ["col", "Stacked"]])}
          <span class="col-lab">Shape</span>${seg("s", [["square", "Square"], ["wide", "Wide"], ["tall", "Tall"]])}
          <label class="col-lab">Space between <input type="range" min="0" max="60" step="2" value="${o.gap}" data-co="gap" aria-label="Space between"></label>
          <label class="col-lab">Round corners <input type="range" min="0" max="80" step="4" value="${o.round}" data-co="round" aria-label="Round corners"></label>
          <span class="col-lab">Background</span><div class="col-bgs">${["#ffffff", "#111111", "#f4ecdf", "#e8e3ff", "#ffe1e8", "#dff3ea"].map((c) => `<button type="button" data-cb="${c}" style="--c:${c}" aria-label="Background ${c}" class="${o.bg === c ? "on" : ""}"></button>`).join("")}</div>
          <small class="col-n">${paths.length} pictures, in the order you picked them.</small>
        </div></div>
        <div class="col-btns"><button class="btn" data-cx="cancel">Cancel</button><button class="btn primary" data-cx="save" disabled>Save to Pictures</button></div></div>`;
      host.appendChild(d);
      const $ = (s) => d.querySelector(s), cv = $("canvas"), g = cv.getContext("2d"), save = $('[data-cx="save"]');
      let pics = [], gone = false;
      const pv = () => { if (pics.length) draw(g, pics, o, 0.25); };
      const close = (v) => { if (gone) return; gone = true; d.remove(); pics.forEach((b) => b.close && b.close()); resolve(v); };
      d.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) { if (e.target === d) close(null); return; }
        if (b.dataset.cl) { o.mode = b.dataset.cl; d.querySelectorAll("[data-cl]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); }); pv(); }
        if (b.dataset.cs) { o.shape = b.dataset.cs; d.querySelectorAll("[data-cs]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); }); pv(); }
        if (b.dataset.cb) { o.bg = b.dataset.cb; d.querySelectorAll("[data-cb]").forEach((x) => x.classList.toggle("on", x === b)); pv(); }
        if (b.dataset.cx === "cancel") close(null);
        if (b.dataset.cx === "save" && !save.disabled) {
          save.disabled = true; save.textContent = "Saving...";
          try {
            const c = document.createElement("canvas"); draw(c.getContext("2d"), pics, o, 1);
            const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.92)); if (!blob) throw new Error("The collage couldn't be made.");
            const dir = await NX.folder("Pictures"), have = new Set(((await NX.fs.list(dir)).entries || []).map((x) => x.name.toLowerCase()));
            const stem = "Collage " + new Date().toLocaleDateString("en-CA"); let name = stem + ".jpg"; for (let i = 2; have.has(name.toLowerCase()); i++) name = stem + " (" + i + ").jpg";
            const r = await NX.fs.upload(dir, name, blob); if (NX.filesChanged) NX.filesChanged(); NX.toast("Saved " + name + " in Pictures."); close(r && r.path ? r.path : dir + "/" + name);
          } catch (er) { NX.toast(er.message || "The collage couldn't be saved."); save.disabled = false; save.textContent = "Save to Pictures"; }
        }
      });
      d.addEventListener("input", (e) => { const k = e.target.dataset.co; if (k) { o[k] = +e.target.value; pv(); } });
      d.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(null); } });
      // the pictures, made smaller for speed (the longest side at most 2400)
      (async () => {
        const L = [];
        for (const p of paths) {
          try { const bl = await (await fetch(await NX.fs.url(p))).blob(), bm0 = await createImageBitmap(bl), s = Math.min(1, 2400 / Math.max(bm0.width, bm0.height));
            if (s < 1) { const bm = await createImageBitmap(bm0, { resizeWidth: Math.round(bm0.width * s), resizeHeight: Math.round(bm0.height * s), resizeQuality: "high" }); bm0.close(); L.push(bm); } else L.push(bm0);
          } catch (e) { /* a picture that can't be read is left out */ }
          if (gone) { L.forEach((b) => b.close()); return; }
        }
        if (L.length < 2) { NX.toast("These pictures couldn't be read. Try other ones."); close(null); return; }
        pics = L; const w = $(".col-wait"); if (w) w.remove(); if (L.length < paths.length) d.querySelector(".col-n").textContent = L.length + " pictures. " + (paths.length - L.length) + " couldn't be read and were left out.";
        save.disabled = false; pv(); save.focus();
      })();
    });
  }
  const api = { layout, cover, SIZES };
  if (root && root.NX) { root.NX.collageLayout = layout; root.NX.collage = open; }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : null);
