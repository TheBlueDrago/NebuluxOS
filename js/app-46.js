// Nebulux OS 4.6 apps.
"use strict";

// ---------- Whiteboard: an endless board for sticky notes, drawing, shapes and text (like Freeform and Windows Whiteboard) ----------
(function () {
  const A = NX.apps;
  const COLORS = ["#fde68a", "#fbcfe8", "#bfdbfe", "#bbf7d0", "#ddd6fe", "#fed7aa"];
  const INKS = ["#f8fafc", "#f472b6", "#38bdf8", "#34d399", "#facc15", "#a78bfa"];
  A.whiteboard = { name: "Whiteboard", icon: "whiteboard", builtIn: true, category: "Productivity", rating: "4.7", size: "1 MB", w: 980, h: 640, minW: 420, minH: 360,
    desc: "An endless board for sticky notes, drawing, shapes and text. Plan, brainstorm and sketch.",
    open(body, win) {
      body.classList.add("wbd");
      const saved = NX.data("wb-board", null);
      let items = Array.isArray(saved && saved.items) ? saved.items : [], view = (saved && saved.view) || { x: 0, y: 0, z: 1 };
      let tool = "select", ink = INKS[0], noteC = 0, sel = null, drag = null, draw = null, undo = [];
      body.innerHTML = `<div class="wb-bar">${[["select", "Select", "M8 4l12 30 4-12 12-4z"], ["pen", "Pen", "M8 36l4-12 18-18 8 8-18 18z"], ["note", "Sticky note", "M8 8h32v22l-10 10H8z"], ["rect", "Rectangle", "M8 12h32v24H8z"], ["ellipse", "Oval", "M24 12a16 12 0 1 0 0.01 0z"], ["text", "Text", "M12 10h24M24 10v28"]].map(([k, t, d]) => `<button class="wb-t ${k === tool ? "on" : ""}" data-tool="${k}" title="${t}" aria-label="${t}"><svg viewBox="0 0 48 48" width="20" height="20"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/></svg></button>`).join("")}<i class="wb-sep"></i>${INKS.map((c, i) => `<button class="wb-c ${i === 0 ? "on" : ""}" data-ink="${c}" style="--c:${c}" aria-label="Color ${i + 1}"></button>`).join("")}<span class="wb-sp"></span><button class="btn sm" data-a="undo" title="Undo (Ctrl + Z)">Undo</button><button class="btn sm" data-a="clear">Clear</button><button class="btn sm" data-a="png">Save as picture</button></div><div class="wb-stage" tabindex="0"><svg class="wb-svg" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="wbdots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="currentColor"/></pattern></defs><rect class="wb-grid" x="-50000" y="-50000" width="100000" height="100000" fill="url(#wbdots)"/><g class="wb-g"></g></svg><div class="wb-zoom"><button data-z="-1" aria-label="Zoom out">-</button><span></span><button data-z="1" aria-label="Zoom in">+</button></div><p class="wb-empty">Pick a tool above. Drag empty space to move around, scroll to zoom.</p></div>`;
      const stage = body.querySelector(".wb-stage"), svg = body.querySelector(".wb-svg"), G = body.querySelector(".wb-g"), zl = body.querySelector(".wb-zoom span"), empty = body.querySelector(".wb-empty");
      const save = () => { clearTimeout(save.t); save.t = setTimeout(() => NX.setData("wb-board", { items, view }), 400); };
      const snap = () => { undo.push(JSON.stringify(items)); if (undo.length > 50) undo.shift(); };
      const pt = (e) => { const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / view.z + view.x, y: (e.clientY - r.top) / view.z + view.y }; };
      const esc = (t) => NX.esc(String(t || ""));
      function paint() {
        G.setAttribute("transform", `scale(${view.z}) translate(${-view.x} ${-view.y})`); svg.querySelector(".wb-grid").setAttribute("transform", G.getAttribute("transform"));
        zl.textContent = Math.round(view.z * 100) + "%"; empty.hidden = items.length > 0;
        G.innerHTML = items.map((it, i) => {
          const on = sel === i ? ' class="wb-sel"' : "";
          if (it.t === "pen") return `<path data-i="${i}"${on} d="${it.d}" fill="none" stroke="${it.c}" stroke-width="${it.w || 4}" stroke-linecap="round" stroke-linejoin="round"/>`;
          if (it.t === "rect") return `<rect data-i="${i}"${on} x="${Math.min(it.x, it.x + it.w)}" y="${Math.min(it.y, it.y + it.h)}" width="${Math.abs(it.w)}" height="${Math.abs(it.h)}" rx="10" fill="none" stroke="${it.c}" stroke-width="4"/>`;
          if (it.t === "ellipse") return `<ellipse data-i="${i}"${on} cx="${it.x + it.w / 2}" cy="${it.y + it.h / 2}" rx="${Math.abs(it.w / 2)}" ry="${Math.abs(it.h / 2)}" fill="none" stroke="${it.c}" stroke-width="4"/>`;
          if (it.t === "text") return `<text data-i="${i}"${on} x="${it.x}" y="${it.y}" fill="${it.c}" font-size="28" font-weight="700" font-family="Segoe UI, sans-serif">${esc(it.s)}</text>`;
          if (it.t === "note") { const lines = String(it.s || "").split("\n").slice(0, 7); return `<g data-i="${i}"${on}><rect x="${it.x}" y="${it.y}" width="190" height="170" rx="6" fill="${it.c}" class="wb-note"/>${lines.map((l, k) => `<text x="${it.x + 14}" y="${it.y + 32 + k * 22}" font-size="17" fill="#1f2937" font-family="Segoe UI, sans-serif">${esc(l.slice(0, 22))}</text>`).join("")}</g>`; }
          return "";
        }).join("");
      }
      const hit = (e) => { const el = e.target.closest && e.target.closest("[data-i]"); return el ? +el.dataset.i : null; };
      const askText = async (title, value) => { const v = await NX.ask(body, { title, input: true, value: value || "", ok: "OK" }); return v == null || v === false ? null : String(v); };
      const move = (it, dx, dy) => { if (it.t === "pen") it.d = it.d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (m, a, b) => (+a + dx).toFixed(1) + " " + (+b + dy).toFixed(1)); else { it.x += dx; it.y += dy; } };
      stage.addEventListener("pointerdown", async (e) => {
        if (e.button !== 0 || e.target.closest(".wb-zoom")) return; stage.focus(); const p = pt(e), i = hit(e);
        if (tool === "select") { if (i != null) { sel = i; snap(); drag = { kind: "move", p }; } else { sel = null; drag = { kind: "pan", sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; } paint(); stage.setPointerCapture(e.pointerId); return; }
        if (tool === "note") { const s = await askText("Sticky note"); if (s == null) return; snap(); items.push({ t: "note", x: p.x - 95, y: p.y - 85, c: COLORS[noteC++ % COLORS.length], s }); sel = items.length - 1; tool = "select"; tools(); paint(); save(); return; }
        if (tool === "text") { const s = await askText("Text"); if (!s) return; snap(); items.push({ t: "text", x: p.x, y: p.y, c: ink, s }); sel = items.length - 1; tool = "select"; tools(); paint(); save(); return; }
        snap(); stage.setPointerCapture(e.pointerId);
        if (tool === "pen") { items.push({ t: "pen", c: ink, w: 4, d: `M${p.x.toFixed(1)} ${p.y.toFixed(1)}` }); draw = { i: items.length - 1 }; }
        else { items.push({ t: tool, x: p.x, y: p.y, w: 1, h: 1, c: ink }); draw = { i: items.length - 1, p }; }
        paint();
      });
      stage.addEventListener("pointermove", (e) => {
        if (draw) { const it = items[draw.i], p = pt(e); if (it.t === "pen") it.d += ` L${p.x.toFixed(1)} ${p.y.toFixed(1)}`; else { it.w = p.x - draw.p.x; it.h = p.y - draw.p.y; } paint(); return; }
        if (!drag) return;
        if (drag.kind === "pan") { view.x = drag.vx - (e.clientX - drag.sx) / view.z; view.y = drag.vy - (e.clientY - drag.sy) / view.z; paint(); return; }
        const p = pt(e); move(items[sel], p.x - drag.p.x, p.y - drag.p.y); drag.p = p; paint();
      });
      const end = () => { if (draw) { const it = items[draw.i]; if (it.t !== "pen" && Math.abs(it.w) < 4 && Math.abs(it.h) < 4) items.splice(draw.i, 1); draw = null; paint(); save(); } if (drag) { drag = null; save(); } };
      stage.addEventListener("pointerup", end); stage.addEventListener("pointercancel", end);
      // double-click a note or text to change its words
      stage.addEventListener("dblclick", async (e) => { const i = hit(e); if (i == null) return; const it = items[i]; if (it.t !== "note" && it.t !== "text") return; const s = await askText(it.t === "note" ? "Sticky note" : "Text", it.s); if (s == null) return; snap(); it.s = s; paint(); save(); });
      stage.addEventListener("wheel", (e) => { e.preventDefault(); const r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, wx = mx / view.z + view.x, wy = my / view.z + view.y; view.z = Math.max(0.25, Math.min(4, view.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); view.x = wx - mx / view.z; view.y = wy - my / view.z; paint(); save(); }, { passive: false });
      stage.addEventListener("keydown", (e) => {
        if ((e.key === "Delete" || e.key === "Backspace") && sel != null) { e.preventDefault(); snap(); items.splice(sel, 1); sel = null; paint(); save(); }
        else if ((e.ctrlKey || e.metaKey) && /^z$/i.test(e.key)) { e.preventDefault(); doUndo(); }
        else if (e.key === "Escape") { sel = null; paint(); }
      });
      const doUndo = () => { if (!undo.length) return; items = JSON.parse(undo.pop()); sel = null; paint(); save(); };
      function tools() { body.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("on", b.dataset.tool === tool)); stage.dataset.tool = tool; }
      body.querySelector(".wb-bar").onclick = async (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.tool) { tool = b.dataset.tool; sel = null; tools(); paint(); return; }
        if (b.dataset.ink) { ink = b.dataset.ink; body.querySelectorAll("[data-ink]").forEach((x) => x.classList.toggle("on", x === b)); if (sel != null && items[sel].t !== "note") { snap(); items[sel].c = ink; paint(); save(); } return; }
        const a = b.dataset.a;
        if (a === "undo") doUndo();
        if (a === "clear" && items.length) { const ok = await NX.ask(body, { title: "Clear the board?", text: "Everything on it goes away. Undo can bring it back.", ok: "Clear", danger: true }); if (ok) { snap(); items = []; sel = null; paint(); save(); } }
        if (a === "png") savePng();
      };
      body.querySelector(".wb-zoom").onclick = (e) => { const b = e.target.closest("[data-z]"); if (!b) return; view.z = Math.max(0.25, Math.min(4, view.z * (+b.dataset.z > 0 ? 1.25 : 0.8))); paint(); save(); };
      async function savePng() {
        if (!items.length) { NX.toast("The board is empty."); return; }
        const r = svg.getBoundingClientRect(), c = document.createElement("canvas"); c.width = Math.round(r.width * 2); c.height = Math.round(r.height * 2);
        const clone = svg.cloneNode(true); clone.setAttribute("width", r.width); clone.setAttribute("height", r.height); clone.style.color = "#3b3363";
        const img = new Image(), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
        await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; }); const g = c.getContext("2d"); g.fillStyle = "#1b1533"; g.fillRect(0, 0, c.width, c.height); g.scale(2, 2); g.drawImage(img, 0, 0); URL.revokeObjectURL(url);
        const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
        try { const name = "Whiteboard " + new Date().toISOString().slice(0, 16).replace("T", " ").replace(":", "-") + ".png"; await NX.fs.upload(await NX.folder("Pictures"), name, blob); NX.toast("Saved " + name + " in Pictures."); NX.filesChanged && NX.filesChanged(); } catch (er) { NX.toast(er.message); }
      }
      win.save = savePng; tools(); paint();
      win.wb = { items: () => items, tool: () => tool };
    },
  };
})();

// ---------- Nova Mines: open every safe square, flag the hidden mines (the classic puzzle, with a space look) ----------
(function () {
  const LV = { easy: [9, 9, 10, "Easy"], medium: [16, 16, 40, "Medium"], hard: [30, 16, 99, "Hard"] };
  NX.apps.mines = { name: "Nova Mines", icon: "mines", category: "Games", rating: "4.8", size: "1 MB", w: 560, h: 640, minW: 340, minH: 420,
    desc: "Open every safe square and flag the hidden mines. Numbers tell you how many mines touch a square. Three sizes, best times kept.",
    open(body, win) {
      body.classList.add("mns");
      let lv = NX.data("mines-lv", "easy"), W, H, N, cells, opened, flags, started, over, t0, tick = 0;
      if (!LV[lv]) lv = "easy";
      body.innerHTML = `<div class="mns-top"><div class="seg mns-lv">${Object.entries(LV).map(([k, v]) => `<button data-lv="${k}">${v[3]}</button>`).join("")}</div><span class="mns-st"><b class="mns-left">0</b> mines</span><span class="mns-st"><b class="mns-time">0</b> s</span><button class="btn sm" data-new>New game</button></div><div class="mns-wrap"><div class="mns-grid" role="grid" aria-label="Mines"></div></div><p class="mns-msg" aria-live="polite"></p>`;
      const grid = body.querySelector(".mns-grid"), msg = body.querySelector(".mns-msg"), left = body.querySelector(".mns-left"), tm = body.querySelector(".mns-time");
      const at = (x, y) => y * W + x;
      const around = (i) => { const x = i % W, y = (i / W) | 0, L = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < W && b < H) L.push(at(a, b)); } return L; };
      const count = () => (left.textContent = String(N - flags));
      function size() { const wrap = body.querySelector(".mns-wrap"), aw = (wrap.clientWidth || 520) - 40, ah = (wrap.clientHeight || 480) - 40; grid.style.setProperty("--ms", Math.max(20, Math.min(36, Math.floor(Math.min(aw / W, ah / H)) - 3)) + "px"); }
      function fresh() {
        [W, H, N] = LV[lv]; cells = Array.from({ length: W * H }, () => ({ m: false, n: 0, o: false, f: false })); opened = 0; flags = 0; started = false; over = false; clearInterval(tick); tm.textContent = "0"; msg.textContent = "Left-click opens a square. Right-click (or press and hold) puts a flag."; msg.className = "mns-msg";
        body.querySelectorAll("[data-lv]").forEach((b) => b.classList.toggle("on", b.dataset.lv === lv));
        grid.style.gridTemplateColumns = `repeat(${W}, var(--ms))`; size();
        grid.innerHTML = cells.map((_, i) => `<button class="mc" data-i="${i}" role="gridcell" aria-label="Square ${(i % W) + 1}, ${((i / W) | 0) + 1}"></button>`).join(""); count();
      }
      // the mines go in after the first click, never on it or next to it
      function plant(safe) { const no = new Set([safe, ...around(safe)]); let k = 0; while (k < N) { const i = (Math.random() * W * H) | 0; if (no.has(i) || cells[i].m) continue; cells[i].m = true; k++; } cells.forEach((c, i) => (c.n = around(i).filter((j) => cells[j].m).length)); }
      function show(i) { const c = cells[i], b = grid.children[i]; b.className = "mc" + (c.o ? " o n" + c.n : "") + (c.f ? " f" : "") + (c.o && c.m ? " boom" : ""); b.innerHTML = c.f && !c.o ? "<s></s>" : c.o && c.m ? "<i></i>" : c.o && c.n ? String(c.n) : ""; }
      function openAt(i) {
        const c = cells[i]; if (c.o || c.f) return; c.o = true; opened++; show(i);
        if (c.m) return lose();
        if (!c.n) { const st = [i]; while (st.length) { const k = st.pop(); for (const j of around(k)) { const d = cells[j]; if (d.o || d.f || d.m) continue; d.o = true; opened++; show(j); if (!d.n) st.push(j); } } }
        if (opened === W * H - N) won();
      }
      function lose() { over = true; clearInterval(tick); cells.forEach((c, i) => { if (c.m && !c.o) { c.o = true; show(i); } }); msg.textContent = "A mine! Press New game to try again."; msg.className = "mns-msg bad"; }
      function won() { over = true; clearInterval(tick); const s = Math.max(1, Math.round((Date.now() - t0) / 1000)), key = "mines-best-" + lv, best = NX.data(key, 0), nb = !best || s < best; if (nb) NX.setData(key, s); msg.textContent = `You cleared it in ${s} seconds!` + (nb ? " A new best time." : ` Your best is ${best} seconds.`); msg.className = "mns-msg good"; cells.forEach((c, i) => { if (c.m && !c.f) { c.f = true; show(i); } }); flags = N; count(); }
      function flag(i) { const c = cells[i]; if (c.o || over) return; c.f = !c.f; flags += c.f ? 1 : -1; show(i); count(); }
      // a number with all its flags set: a click on it opens the rest around it
      function chord(i) { const c = cells[i]; if (!c.o || !c.n) return; const A = around(i); if (A.filter((j) => cells[j].f).length !== c.n) return; A.forEach((j) => { if (!over) openAt(j); }); }
      function press(i) {
        if (over) return;
        if (!started) { started = true; plant(i); t0 = Date.now(); tick = setInterval(() => (tm.textContent = String(Math.round((Date.now() - t0) / 1000))), 500); }
        if (cells[i].o) chord(i); else openAt(i);
      }
      let held = false;
      grid.addEventListener("click", (e) => { const b = e.target.closest(".mc"); if (!b) return; if (held) { held = false; return; } press(+b.dataset.i); });
      grid.addEventListener("contextmenu", (e) => { const b = e.target.closest(".mc"); if (!b) return; e.preventDefault(); e.stopPropagation(); if (!held) flag(+b.dataset.i); });
      // phones: press and hold to flag
      let hold = 0;
      grid.addEventListener("pointerdown", (e) => { if (e.pointerType !== "touch") return; const b = e.target.closest(".mc"); if (!b) return; held = false; hold = setTimeout(() => { held = true; flag(+b.dataset.i); }, 420); });
      ["pointerup", "pointercancel", "pointerleave"].forEach((t) => grid.addEventListener(t, () => clearTimeout(hold)));
      // keyboard: arrows move, Enter or Space opens, F flags
      grid.addEventListener("keydown", (e) => { const b = e.target.closest(".mc"); if (!b) return; const i = +b.dataset.i, x = i % W, y = (i / W) | 0; let j = -1;
        if (e.key === "ArrowLeft" && x > 0) j = i - 1; else if (e.key === "ArrowRight" && x < W - 1) j = i + 1; else if (e.key === "ArrowUp" && y > 0) j = i - W; else if (e.key === "ArrowDown" && y < H - 1) j = i + W;
        else if (e.key === "f" || e.key === "F") { flag(i); e.preventDefault(); return; } else return;
        if (j >= 0) grid.children[j].focus(); e.preventDefault(); });
      body.querySelector(".mns-top").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.lv) { lv = b.dataset.lv; NX.setData("mines-lv", lv); } fresh(); });
      new ResizeObserver(() => size()).observe(body.querySelector(".mns-wrap"));
      const cl = win.onclose; win.onclose = () => { clearInterval(tick); if (cl) cl(); };
      win.mines = { cells: () => cells, size: () => [W, H, N], over: () => over, press, flag };
      fresh();
    },
  };
})();
