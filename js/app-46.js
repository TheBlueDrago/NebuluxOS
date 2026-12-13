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
      body.innerHTML = `<div class="wb-bar">${[["select", "Select", "M8 4l12 30 4-12 12-4z"], ["pen", "Pen", "M8 36l4-12 18-18 8 8-18 18z"], ["note", "Sticky note", "M8 8h32v22l-10 10H8z"], ["rect", "Rectangle", "M8 12h32v24H8z"], ["ellipse", "Oval", "M24 12a16 12 0 1 0 0.01 0z"], ["text", "Text", "M12 10h24M24 10v28"]].map(([k, t, d]) => `<button class="wb-t ${k === tool ? "on" : ""}" data-tool="${k}" title="${t}" aria-label="${t}"><svg viewBox="0 0 48 48" width="20" height="20"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/></svg></button>`).join("")}<i class="wb-sep"></i>${INKS.map((c, i) => `<button class="wb-c ${i === 0 ? "on" : ""}" data-ink="${c}" style="--c:${c}" aria-label="Color ${i + 1}"></button>`).join("")}<span class="wb-sp"></span><button class="btn sm" data-a="undo" title="Undo (Ctrl + Z)">Undo</button><button class="btn sm" data-a="clear">Clear</button><button class="btn sm" data-a="png">Save as picture</button></div><div class="wb-stage" tabindex="0"><svg class="wb-svg" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="wbdots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="currentColor"/></pattern></defs><rect class="wb-grid" x="-50000" y="-50000" width="100000" height="100000" fill="url(#wbdots)"/><g class="wb-g"></g></svg><div class="wb-zoom"><button data-z="-1" aria-label="Zoom out">-</button><span></span><button data-z="1" aria-label="Zoom in">+</button></div><p class="wb-empty">Pick a tool above. Drag empty space to move around. Scroll, or pinch with two fingers, to zoom.</p></div>`;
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
      // phones and tablets: two fingers pinch to zoom and move the board together (a stroke the first finger began is dropped)
      const touches = new Map(); let pinch = null;
      const pinchView = () => { const [a, b] = [...touches.values()], r = svg.getBoundingClientRect(); return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top }; };
      stage.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "touch") return; touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) { if (draw) { items.splice(draw.i, 1); draw = null; } drag = null; const v = pinchView(); pinch = { d: v.d, z: view.z, wx: v.mx / view.z + view.x, wy: v.my / view.z + view.y }; e.stopImmediatePropagation(); paint(); }
        else if (touches.size > 2) e.stopImmediatePropagation();
      }, true);
      stage.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "touch" || !touches.has(e.pointerId)) return; touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (!pinch || touches.size < 2) return; e.stopImmediatePropagation(); const v = pinchView();
        view.z = Math.max(0.25, Math.min(4, pinch.z * v.d / pinch.d)); view.x = pinch.wx - v.mx / view.z; view.y = pinch.wy - v.my / view.z; paint();
      }, true);
      const lift = (e) => { if (e.pointerType !== "touch") return; touches.delete(e.pointerId); if (pinch && touches.size < 2) { pinch = null; e.stopImmediatePropagation(); save(); } };
      stage.addEventListener("pointerup", lift, true); stage.addEventListener("pointercancel", lift, true);
      stage.addEventListener("pointerdown", async (e) => {
        if (pinch) return;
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

// ---------- Terminal: a command line for your files and apps (like Windows Terminal and the Mac's Terminal) ----------
(function () {
  const HELP = [
    ["help", "show these commands"], ["ls, dir", "list what's in this folder"], ["cd <folder>", "go into a folder (cd .. goes up, cd ~ goes home)"], ["pwd", "show the folder you're in"],
    ["cat, type <file>", "show a text file"], ["mkdir <name>", "make a folder"], ["touch <name>", "make an empty file"], ["echo <text> > <file>", "write text to a file (>> adds to the end)"],
    ["cp <from> <folder>", "copy into a folder"], ["mv <from> <folder>", "move into a folder"], ["ren <name> <new name>", "rename"], ["find <words>", "find text inside your files"],
    ["open <file, folder or app>", "open it (open . opens this folder)"], ["apps", "list your apps"], ["date", "the date and time"], ["whoami", "your account name"], ["ver, uname", "the Nebulux OS version"],
    ["history", "the commands you typed"], ["calc <sum>", "work out a sum, like calc 12*(3+4)"], ["open <web address>", "open a website, like open nebuluxai.com"], ["clear, cls", "clear the screen"], ["exit", "close the Terminal"],
  ];
  NX.apps.terminal = { name: "Terminal", icon: "terminal", builtIn: true, category: "Utilities", rating: "4.7", size: "1 MB", w: 760, h: 480, minW: 360, minH: 260,
    desc: "A command line for your files and apps. List, open, make and move files by typing.",
    open(body, win, opts) {
      body.classList.add("trm");
      body.innerHTML = `<div class="trm-out" aria-live="polite"></div><label class="trm-line"><span class="trm-ps"></span><input class="trm-in" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Type a command"></label>`;
      const out = body.querySelector(".trm-out"), inp = body.querySelector(".trm-in"), ps = body.querySelector(".trm-ps");
      const hist = NX.data("term-history", []).slice(-100); let hi = hist.length, cwd = "/", home = "/";
      const sep = () => NX.fs.sep || "/";
      const short = (p) => (p === home ? "~" : home === sep() && p.startsWith(sep()) ? "~" + p : p.startsWith(home + sep()) ? "~" + p.slice(home.length) : p);
      const prompt = () => { ps.textContent = `${(NX.me && NX.me.name) || "user"}@nebulux ${short(cwd)} $`; };
      const print = (t, cls) => { const d = document.createElement("div"); d.className = "trm-l" + (cls ? " " + cls : ""); d.textContent = t; out.appendChild(d); while (out.children.length > 800) out.firstChild.remove(); out.scrollTop = out.scrollHeight; return d; };
      const err = (t) => print(t, "bad");
      // turn what was typed into a full path (~, .., . and names with spaces in quotes)
      async function resolve(a) {
        if (!a || a === ".") return cwd; if (a === "~") return home;
        let p = a.startsWith("~") ? home + a.slice(1) : /^([a-zA-Z]:[\\/]|\/)/.test(a) ? a : (cwd === sep() ? "" : cwd) + sep() + a;
        const parts = []; for (const x of p.split(/[\\/]+/)) { if (!x || x === ".") continue; if (x === "..") parts.pop(); else parts.push(x); }
        if (/^[a-zA-Z]:$/.test(parts[0] || "")) return parts.length > 1 ? parts.join(sep()) : parts[0] + sep();
        return sep() + parts.join(sep());
      }
      const split = (s) => { const L = []; s.replace(/"([^"]*)"|'([^']*)'|(\S+)/g, (_, a, b, c) => L.push(a != null ? a : b != null ? b : c)); return L; };
      async function entry(p) { const par = NX.fs.parent(p); if (par == null) return { dir: true, path: p, name: "Home" }; const r = await NX.fs.list(par); const e = r.entries.find((x) => x.path === p || x.name === NX.fs.base(p)); if (!e) throw new Error("Not found: " + NX.fs.base(p)); return e; }
      const size = (n) => n == null ? "" : n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB";
      const C = {
        help() { print("Commands:"); HELP.forEach(([a, b]) => print("  " + a.padEnd(29) + b, "dim")); },
        async ls(a) { const dir = await resolve(a[0]); const r = await NX.fs.list(dir); if (!r.entries.length) return print("(empty)", "dim");
          r.entries.forEach((e) => print((e.dir ? "<DIR>  " : "       ") + e.name + (e.dir ? "" : "   " + size(e.size)), e.dir ? "dir" : "")); },
        async cd(a) { if (!a[0]) { cwd = home; return; } const p = await resolve(a.join(" ")); const e = await entry(p); if (!e.dir) throw new Error(NX.fs.base(p) + " isn't a folder."); cwd = p; },
        pwd() { print(cwd); },
        async cat(a) { if (!a[0]) throw new Error("Which file? Like: cat notes.txt"); const t = await NX.fs.read(await resolve(a.join(" "))); (t || "").split("\n").forEach((l) => print(l)); },
        async mkdir(a) { if (!a[0]) throw new Error("Give the folder a name. Like: mkdir Projects"); const r = await NX.fs.create(cwd, a.join(" "), true); print("Made the folder " + r.name, "ok"); },
        async touch(a) { if (!a[0]) throw new Error("Give the file a name. Like: touch todo.txt"); const r = await NX.fs.create(cwd, a.join(" "), false); print("Made " + r.name, "ok"); },
        async echo(a, raw) { const m = raw.match(/^\s*echo\s+([\s\S]*?)\s*(>>?)\s*("[^"]+"|'[^']+'|\S+)\s*$/i);
          if (!m) return print(split(raw.replace(/^\s*echo\s*/i, "")).join(" "));
          const text = split(m[1]).join(" "), p = await resolve(split(m[3])[0]); let old = "";
          if (m[2] === ">>") { try { old = await NX.fs.read(p); } catch (e) { old = ""; } }
          await NX.fs.write(p, old ? old.replace(/\n?$/, "\n") + text : text); print((m[2] === ">>" ? "Added to " : "Wrote ") + NX.fs.base(p), "ok"); },
        async cp(a, raw, move) { if (a.length < 2) throw new Error("Like: " + (move ? "mv" : "cp") + " notes.txt Documents"); const to = await resolve(a[a.length - 1]), from = []; for (const x of a.slice(0, -1)) from.push(await resolve(x));
          const t = await entry(to); if (!t.dir) throw new Error(NX.fs.base(to) + " isn't a folder."); await NX.fs.copy(from, to, move, "both"); print((move ? "Moved " : "Copied ") + from.map(NX.fs.base).join(", ") + " to " + short(to), "ok"); },
        mv(a, raw) { return C.cp(a, raw, true); },
        async ren(a) { if (a.length < 2) throw new Error("Like: ren notes.txt ideas.txt"); const p = await resolve(a[0]); const r = await NX.fs.rename(p, a.slice(1).join(" ")); print("Renamed to " + NX.fs.base(r.path), "ok"); },
        async find(a) { if (!a[0]) throw new Error("What should I find? Like: find birthday"); const L = await NX.fs.searchText(a.join(" ")); if (!L.length) return print("Nothing found.", "dim"); L.forEach((h) => { print(short(h.path), "dir"); print("    " + h.snippet, "dim"); }); },
        async open(a) { const n = a.join(" "); if (!n) throw new Error("What should I open? Like: open notepad, or open .");
          // a web address (open nebuluxai.com) opens in Google
          if (/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(n) && !/\.(txt|md|png|jpe?g|gif|webp|mp3|mp4|webm|pdf|zip|vcf|csv|json|html?)$/i.test(n)) { const url = /^https?:/i.test(n) ? n : "https://" + n; NX.open("google", { url }); return print("Opened " + url, "ok"); }
          const id = Object.keys(NX.apps).find((k) => k === n.toLowerCase() || NX.apps[k].name.toLowerCase() === n.toLowerCase());
          let e = null; try { e = await entry(await resolve(n)); } catch (x) { e = null; }
          if (e) { NX.openFile(e); return print("Opened " + (e.name || n), "ok"); }
          if (id) { const P = NX.prefs(); if (!NX.apps[id].builtIn && !(P.installed || []).includes(id)) throw new Error(NX.apps[id].name + " isn't installed. Get it from the Nebulux Store."); NX.open(id); return print("Opened " + NX.apps[id].name, "ok"); }
          throw new Error("There's no file, folder or app called " + n + "."); },
        apps() { const P = NX.prefs(); Object.keys(NX.apps).filter((k) => NX.apps[k].builtIn || (P.installed || []).includes(k)).sort((x, y) => NX.apps[x].name.localeCompare(NX.apps[y].name)).forEach((k) => print("  " + k.padEnd(14) + NX.apps[k].name, "dim")); },
        date() { print(new Date().toLocaleString([], { dateStyle: "full", timeStyle: "medium" })); },
        whoami() { print((NX.me && NX.me.name) || "user"); },
        ver() { print("Nebulux OS " + (NX.version || "") + (NX.native ? " (installed)" : " (in the browser)")); },
        history() { hist.forEach((h, i) => print(String(i + 1).padStart(4) + "  " + h, "dim")); },
        calc(a) { const s = a.join(""); if (!/^[\d+\-*/().%\s^]+$/.test(s)) throw new Error("Only numbers and + - * / ( ) % ^ work here."); const v = Function('"use strict";return (' + s.replace(/\^/g, "**") + ")")(); if (!isFinite(v)) throw new Error("That sum has no answer."); print(String(+v.toFixed(10))); },
        clear() { out.innerHTML = ""; },
        exit() { NX.close("terminal"); },
      };
      Object.assign(C, { dir: C.ls, type: C.cat, md: C.mkdir, copy: C.cp, move: C.mv, rename: C.ren, cls: C.clear, uname: C.ver, start: C.open, "?": C.help });
      async function run(raw) {
        const line = raw.trim(); print(ps.textContent + " " + raw, "cmd"); if (!line) return;
        if (hist[hist.length - 1] !== line) { hist.push(line); NX.setData("term-history", hist.slice(-100)); } hi = hist.length;
        const a = split(line), name = a.shift().toLowerCase(), f = C[name];
        if (!f) return err(`"${name}" isn't a command. Type help to see them all.`);
        try { await f(a, line); } catch (e) { err(e.message || String(e)); }
        prompt();
      }
      inp.addEventListener("keydown", async (e) => {
        if (e.key === "Enter") { const v = inp.value; inp.value = ""; await run(v); }
        else if (e.key === "ArrowUp") { if (hi > 0) { hi--; inp.value = hist[hi]; } e.preventDefault(); }
        else if (e.key === "ArrowDown") { if (hi < hist.length) { hi++; inp.value = hist[hi] || ""; } e.preventDefault(); }
        else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); C.clear(); }
        else if (e.key === "Tab") { // finish a file or folder name
          e.preventDefault(); const v = inp.value, m = v.match(/^(.*?)("?)([^"\s]*)$/); if (!m) return; const part = m[3], i = Math.max(part.lastIndexOf("/"), part.lastIndexOf("\\")), dirPart = part.slice(0, i + 1), stem = part.slice(i + 1).toLowerCase();
          try { const r = await NX.fs.list(await resolve(dirPart || ".")), hits = r.entries.filter((x) => x.name.toLowerCase().startsWith(stem));
            if (hits.length === 1) { const n = dirPart + hits[0].name + (hits[0].dir ? "/" : ""); inp.value = m[1] + (/\s/.test(n) ? '"' + n + '"' : n); }
            else if (hits.length > 1) { print(ps.textContent + " " + v, "cmd"); print(hits.map((x) => x.name).join("    "), "dim"); } } catch (x) { /* nothing to finish */ }
        }
      });
      body.addEventListener("mouseup", () => { if (!String(getSelection())) inp.focus(); });
      win.term = { run, cwd: () => cwd, text: () => out.innerText };
      (async () => { try { home = (await NX.fs.places()).home || "/"; } catch (e) { home = "/"; } cwd = opts && opts.path ? opts.path : home; prompt();
        print("Nebulux OS " + (NX.version || "") + " Terminal. Type help to see the commands.", "dim"); inp.focus(); })();
    },
  };
})();

// ---------- Nova Chess: play the computer or a friend, with every rule (castling, en passant, promotion, check, mate) ----------
(function () {
  // the pieces are drawn shapes (not font symbols), so they look the same on every screen
  const BASE = '<path d="M11 39h23v-3.5c0-1.4-1.1-2.5-2.5-2.5h-18c-1.4 0-2.5 1.1-2.5 2.5z"/>';
  const GLYPH = {
    p: BASE + '<path d="M16 33c0-5 2.5-8.5 4.3-10a5.6 5.6 0 1 1 4.4 0c1.8 1.5 4.3 5 4.3 10z"/>',
    r: BASE + '<path d="M14 33l1.5-15h14L31 33z"/><path d="M12.5 18v-7h4v3h3v-3h6v3h3v-3h4v7z"/>',
    n: BASE + '<path d="M14 33c0-7 6-9 6.5-14-2.5 2.5-5 3-7.5 5.5-1.6-1-2.2-2.6-1.3-4.3C14 15 17 11 20 9.5l1-3.5 2.5 3c7 1 11 7.5 10.5 24z"/><circle cx="19.5" cy="14" r="1.3" class="eye"/>',
    b: BASE + '<path d="M15.5 33c1-4 3-6 3.5-7.5-3-2-4.3-5-3.3-8.5 1-3.5 4.3-6.5 6.8-8.3 2.5 1.8 5.8 4.8 6.8 8.3 1 3.5-.3 6.5-3.3 8.5.5 1.5 2.5 3.5 3.5 7.5z"/><circle cx="22.5" cy="6.5" r="2.4"/><path d="M24.5 13.5l-3.5 5" class="cut"/>',
    q: BASE + '<path d="M13 33l-3-17 6 9 2.5-12 4 11 4-11L29 25l6-9-3 17z"/><circle cx="10" cy="14.5" r="2.2"/><circle cx="18.5" cy="11" r="2.2"/><circle cx="22.5" cy="9.5" r="2.2"/><circle cx="26.5" cy="11" r="2.2"/><circle cx="35" cy="14.5" r="2.2"/>',
    k: BASE + '<path d="M13 33c-2-6-5-9-4-13 1.5-4 8-4 13.5 1.5C28 16 34.5 16 36 20c1 4-2 7-4 13z"/><path d="M21 7h3v3h3v3h-3v6h-3v-6h-3v-3h3z"/>',
  }, NAME ={ k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  // a little bonus for pieces in the middle and pawns that move up
  const CENTER = Array.from({ length: 64 }, (_, i) => { const x = i % 8, y = (i / 8) | 0; return 14 - (Math.abs(3.5 - x) + Math.abs(3.5 - y)) * 4; });
  const START = "rnbqkbnrpppppppp" + ".".repeat(32) + "PPPPPPPPRNBQKBNR";
  const white = (c) => c !== "." && c === c.toUpperCase();
  const side = (c) => (c === "." ? null : white(c) ? "w" : "b");
  const N8 = [-17, -15, -10, -6, 6, 10, 15, 17], KD = [-9, -8, -7, -1, 1, 7, 8, 9];
  const fileOf = (i) => i % 8;
  function fresh() { return { b: START.split(""), turn: "w", castle: { K: true, Q: true, k: true, q: true }, ep: -1, half: 0 }; }
  function attacked(S, sq, by) { // is square sq attacked by side `by`?
    const b = S.b, x = fileOf(sq);
    const pawnFrom = by === "w" ? [sq + 7, sq + 9] : [sq - 7, sq - 9];
    for (const f of pawnFrom) if (f >= 0 && f < 64 && Math.abs(fileOf(f) - x) === 1 && b[f] === (by === "w" ? "P" : "p")) return true;
    for (const d of N8) { const f = sq + d; if (f >= 0 && f < 64 && Math.abs(fileOf(f) - x) <= 2 && b[f] === (by === "w" ? "N" : "n")) return true; }
    for (const d of KD) { const f = sq + d; if (f >= 0 && f < 64 && Math.abs(fileOf(f) - x) <= 1 && b[f] === (by === "w" ? "K" : "k")) return true; }
    const rays = (dirs, kinds) => { for (const d of dirs) { let f = sq, px = x; for (;;) { f += d; if (f < 0 || f >= 64) break; const fx = fileOf(f); if (Math.abs(fx - px) > 1) break; px = fx; const c = b[f]; if (c === ".") continue; if (side(c) === by && kinds.includes(c.toLowerCase())) return true; break; } } return false; };
    return rays([-8, 8, -1, 1], "rq") || rays([-9, -7, 7, 9], "bq");
  }
  const kingAt = (S, s) => S.b.indexOf(s === "w" ? "K" : "k");
  const inCheck = (S, s) => attacked(S, kingAt(S, s), s === "w" ? "b" : "w");
  function pseudo(S) {
    const b = S.b, me = S.turn, L = [], add = (f, t, extra) => L.push(Object.assign({ f, t }, extra || {}));
    for (let i = 0; i < 64; i++) { const c = b[i]; if (side(c) !== me) continue; const k = c.toLowerCase(), x = fileOf(i);
      if (k === "p") { const dir = me === "w" ? -8 : 8, start = me === "w" ? 6 : 1, last = me === "w" ? 0 : 7, one = i + dir;
        const push = (t, ex) => { if (((t / 8) | 0) === last) ["q", "r", "b", "n"].forEach((p) => add(i, t, Object.assign({ promo: p }, ex))); else add(i, t, ex); };
        if (one >= 0 && one < 64 && b[one] === ".") { push(one); if (((i / 8) | 0) === start && b[one + dir] === ".") add(i, one + dir, { dbl: true }); }
        for (const dx of [-1, 1]) { const t = one + dx; if (t < 0 || t >= 64 || Math.abs(fileOf(t) - x) !== 1) continue; if (b[t] !== "." && side(b[t]) !== me) push(t); else if (t === S.ep) add(i, t, { epx: true }); }
      } else if (k === "n" || k === "k") { for (const d of k === "n" ? N8 : KD) { const t = i + d; if (t < 0 || t >= 64 || Math.abs(fileOf(t) - x) > (k === "n" ? 2 : 1)) continue; if (side(b[t]) !== me) add(i, t); }
        if (k === "k") { const r = me === "w" ? 56 : 0, opp = me === "w" ? "b" : "w", C = S.castle;
          if (i === r + 4 && !attacked(S, i, opp)) {
            if (C[me === "w" ? "K" : "k"] && b[r + 5] === "." && b[r + 6] === "." && b[r + 7] === (me === "w" ? "R" : "r") && !attacked(S, r + 5, opp) && !attacked(S, r + 6, opp)) add(i, r + 6, { cs: "k" });
            if (C[me === "w" ? "Q" : "q"] && b[r + 3] === "." && b[r + 2] === "." && b[r + 1] === "." && b[r] === (me === "w" ? "R" : "r") && !attacked(S, r + 3, opp) && !attacked(S, r + 2, opp)) add(i, r + 2, { cs: "q" });
          } }
      } else { const dirs = k === "r" ? [-8, 8, -1, 1] : k === "b" ? [-9, -7, 7, 9] : KD;
        for (const d of dirs) { let t = i, px = x; for (;;) { t += d; if (t < 0 || t >= 64) break; const tx = fileOf(t); if (Math.abs(tx - px) > 1) break; px = tx; if (b[t] === ".") { add(i, t); continue; } if (side(b[t]) !== me) add(i, t); break; } } }
    }
    return L;
  }
  function play(S, m) { // returns the new position
    const b = S.b.slice(), c = b[m.f], me = S.turn, N = { b, turn: me === "w" ? "b" : "w", castle: Object.assign({}, S.castle), ep: -1, half: S.half + 1 };
    const took = b[m.t] !== "." || m.epx; if (took || c.toLowerCase() === "p") N.half = 0;
    b[m.t] = m.promo ? (me === "w" ? m.promo.toUpperCase() : m.promo) : c; b[m.f] = ".";
    if (m.epx) b[m.t + (me === "w" ? 8 : -8)] = ".";
    if (m.dbl) N.ep = (m.f + m.t) / 2;
    if (m.cs) { const r = me === "w" ? 56 : 0; if (m.cs === "k") { b[r + 5] = b[r + 7]; b[r + 7] = "."; } else { b[r + 3] = b[r]; b[r] = "."; } }
    if (c === "K") N.castle.K = N.castle.Q = false; if (c === "k") N.castle.k = N.castle.q = false;
    for (const [sq, key] of [[63, "K"], [56, "Q"], [7, "k"], [0, "q"]]) if (m.f === sq || m.t === sq) N.castle[key] = false;
    return N;
  }
  const legal = (S) => pseudo(S).filter((m) => !inCheck(play(S, m), S.turn));
  function score(S) { let s = 0; for (let i = 0; i < 64; i++) { const c = S.b[i]; if (c === ".") continue; const k = c.toLowerCase(), w = white(c); let v = VAL[k] + (k === "k" ? 0 : k === "p" ? (w ? 6 - ((i / 8) | 0) : ((i / 8) | 0) - 1) * 6 + CENTER[i] * 0.5 : CENTER[i]); s += w ? v : -v; } return S.turn === "w" ? s : -s; }
  function search(S, depth, a, bt) {
    const L = legal(S); if (!L.length) return inCheck(S, S.turn) ? -100000 - depth : 0;
    if (depth === 0) return score(S);
    L.sort((x, y) => (S.b[y.t] !== "." ? VAL[S.b[y.t].toLowerCase()] : 0) - (S.b[x.t] !== "." ? VAL[S.b[x.t].toLowerCase()] : 0));
    for (const m of L) { const v = -search(play(S, m), depth - 1, -bt, -a); if (v >= bt) return v; if (v > a) a = v; }
    return a;
  }
  function best(S, depth) {
    const L = legal(S); let top = -Infinity, pick = [];
    for (const m of L) { const v = -search(play(S, m), depth - 1, -Infinity, -top + 1); if (v > top) { top = v; pick = [m]; } else if (v === top) pick.push(m); }
    return pick[(Math.random() * pick.length) | 0];
  }
  const sqName = (i) => "abcdefgh"[fileOf(i)] + (8 - ((i / 8) | 0));
  function onlyKings(S) { const L = S.b.filter((c) => c !== "."); return L.length <= 3 && L.every((c) => /[kKnNbB]/.test(c)) && L.filter((c) => /[nNbB]/.test(c)).length <= 1; }

  NX.apps.chess = { name: "Nova Chess", icon: "chess", category: "Games", rating: "4.8", size: "1 MB", w: 620, h: 720, minW: 340, minH: 460,
    desc: "Play chess against the computer at three levels, or with a friend on the same screen. Every rule is in: castling, en passant, promotion and checkmate.",
    open(body, win) {
      body.classList.add("chs");
      let S = fresh(), past = [], sel = -1, moves = [], mode = NX.data("chess-mode", "cpu1"), flip = false, last = null, thinking = false, over = "";
      body.innerHTML = `<div class="chs-top"><div class="seg chs-mode"><button data-m="cpu0">Easy</button><button data-m="cpu1">Normal</button><button data-m="cpu2">Hard</button><button data-m="two">2 players</button></div><span class="chs-sp"></span><button class="btn sm" data-a="undo">Undo</button><button class="btn sm" data-a="flip">Flip</button><button class="btn sm" data-a="new">New game</button></div>
        <div class="chs-wrap"><div class="chs-board" role="grid" aria-label="Chess board"></div></div><p class="chs-msg" aria-live="polite"></p>`;
      const board = body.querySelector(".chs-board"), msg = body.querySelector(".chs-msg");
      const cpu = () => mode !== "two", depth = () => ({ cpu0: 1, cpu1: 2, cpu2: 3 }[mode] || 2);
      function draw() {
        const L = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const i = flip ? 63 - (r * 8 + c) : r * 8 + c, p = S.b[i], dark = (((i / 8) | 0) + fileOf(i)) % 2 === 1, can = moves.some((m) => m.t === i), chk = p.toLowerCase() === "k" && side(p) === S.turn && inCheck(S, S.turn);
          L.push(`<button class="cq${dark ? " d" : ""}${i === sel ? " sel" : ""}${last && (last.f === i || last.t === i) ? " last" : ""}${can ? (p !== "." || moves.find((m) => m.t === i).epx ? " cap" : " dot") : ""}${chk ? " chk" : ""}" data-i="${i}" role="gridcell" aria-label="${sqName(i)}${p !== "." ? ", " + (white(p) ? "white " : "black ") + NAME[p.toLowerCase()] : ""}">${p !== "." ? `<svg class="pc ${white(p) ? "w" : "b"}" viewBox="0 0 45 45" aria-hidden="true">${GLYPH[p.toLowerCase()]}</svg>` : ""}${c === 0 ? `<i class="rk">${8 - ((i / 8) | 0)}</i>` : ""}${r === 7 ? `<i class="fl">${"abcdefgh"[fileOf(i)]}</i>` : ""}</button>`); }
        board.innerHTML = L.join("");
        body.querySelectorAll("[data-m]").forEach((b) => b.classList.toggle("on", b.dataset.m === mode));
        if (!over) msg.textContent = thinking ? "The computer is thinking..." : (S.turn === "w" ? "White" : "Black") + " to move" + (inCheck(S, S.turn) ? " - check!" : ".");
      }
      function finish() {
        const L = legal(S);
        if (!L.length) over = inCheck(S, S.turn) ? "Checkmate! " + (S.turn === "w" ? "Black" : "White") + " wins." : "Stalemate. It's a draw.";
        else if (S.half >= 100) over = "Fifty moves with no capture. It's a draw.";
        else if (onlyKings(S)) over = "Not enough pieces left to mate. It's a draw.";
        if (over) { msg.textContent = over; msg.className = "chs-msg end"; if (cpu() && /White wins/.test(over)) NX.setData("chess-wins", NX.data("chess-wins", 0) + 1); }
      }
      function doMove(m) { past.push({ S, last }); S = play(S, m); last = m; sel = -1; moves = []; finish(); draw(); if (!over && cpu() && S.turn === "b") think(); }
      function think() { thinking = true; draw(); setTimeout(() => { if (!thinking) return; const m = best(S, depth()); thinking = false; if (m) doMove(m); else draw(); }, 250); }
      board.addEventListener("click", (e) => {
        const b = e.target.closest(".cq"); if (!b || over || thinking) return; const i = +b.dataset.i;
        if (cpu() && S.turn === "b") return;
        const hit = moves.filter((m) => m.t === i);
        if (sel >= 0 && hit.length) { doMove(hit.find((m) => !m.promo || m.promo === "q")); return; } // pawns become queens
        if (side(S.b[i]) === S.turn) { sel = i === sel ? -1 : i; moves = sel < 0 ? [] : legal(S).filter((m) => m.f === sel); } else { sel = -1; moves = []; }
        draw();
      });
      body.querySelector(".chs-top").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.m) { mode = b.dataset.m; NX.setData("chess-mode", mode); S = fresh(); past = []; last = null; over = ""; thinking = false; msg.className = "chs-msg"; sel = -1; moves = []; flip = false; draw(); return; }
        const a = b.dataset.a;
        if (a === "new") { S = fresh(); past = []; last = null; over = ""; thinking = false; msg.className = "chs-msg"; }
        else if (a === "flip") flip = !flip;
        else if (a === "undo" && past.length) { thinking = false; let n = cpu() && S.turn === "w" && past.length >= 2 ? 2 : 1; while (n-- && past.length) ({ S, last } = past.pop()); over = ""; msg.className = "chs-msg"; }
        sel = -1; moves = []; draw(); });
      const fit = () => { const w = body.querySelector(".chs-wrap"); board.style.setProperty("--cs", Math.max(30, Math.floor(Math.min(w.clientWidth - 24, w.clientHeight - 24, 640) / 8)) + "px"); };
      new ResizeObserver(fit).observe(body.querySelector(".chs-wrap"));
      win.chess = { state: () => S, legal: () => legal(S), move: (f, t) => { const m = legal(S).find((x) => x.f === f && x.t === t && (!x.promo || x.promo === "q")); if (m) doMove(m); return !!m; }, sq: (n) => "abcdefgh".indexOf(n[0]) + (8 - +n[1]) * 8, over: () => over, thinking: () => thinking, best: (d) => best(S, d) };
      fit(); draw();
    },
  };
})();

// ---------- Star Solitaire: the classic card game (Klondike), drag or click cards, draw 1 or 3 ----------
(function () {
  const SUIT = [
    "M10 1C6 6 2 8.5 2 12a4 4 0 0 0 7 2.6L8 19h4l-1-4.4A4 4 0 0 0 18 12c0-3.5-4-6-8-11z",
    "M10 18C4 13 1 10 1 6.5A4.5 4.5 0 0 1 10 4a4.5 4.5 0 0 1 9 2.5C19 10 16 13 10 18z",
    "M10 1l7 9-7 9-7-9z",
    "M10 2a3.6 3.6 0 0 0-3.3 5A3.6 3.6 0 1 0 8.6 13.4L7.5 19h5l-1.1-5.6A3.6 3.6 0 1 0 13.3 7 3.6 3.6 0 0 0 10 2z",
  ];
  const SNAME = ["spades", "hearts", "diamonds", "clubs"], RN = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"], RNAME = ["", "ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "jack", "queen", "king"];
  const red = (c) => c.s === 1 || c.s === 2;
  const suit = (s, cls) => `<svg class="${cls}" viewBox="0 0 20 20" aria-hidden="true"><path d="${SUIT[s]}"/></svg>`;
  NX.apps.solitaire = { name: "Star Solitaire", icon: "solitaire", category: "Games", rating: "4.9", size: "1 MB", w: 820, h: 640, minW: 360, minH: 460,
    desc: "The classic card game. Build the four suits from ace to king. Drag cards or click them, draw one card or three, and undo any move.",
    open(body, win) {
      body.classList.add("sol");
      let draw3 = NX.data("sol-draw3", false), G, past, t0, tick = 0, moves = 0, done = false, cw = 80, ch = 112, gap = 10, ox = 0;
      body.innerHTML = `<div class="sol-top"><div class="seg sol-dr"><button data-d="1">Draw 1</button><button data-d="3">Draw 3</button></div><span class="sol-st"><b class="sol-mv">0</b> moves</span><span class="sol-st"><b class="sol-tm">0:00</b></span><span class="sol-sp"></span><button class="btn sm" data-a="undo">Undo</button><button class="btn sm" data-a="new">New game</button></div><div class="sol-table"></div><p class="sol-msg" aria-live="polite"></p>`;
      const table = body.querySelector(".sol-table"), msg = body.querySelector(".sol-msg");
      const clone = () => JSON.parse(JSON.stringify(G));
      function deal() {
        const deck = []; for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push({ s, r, up: false });
        for (let i = deck.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }
        G = { stock: [], waste: [], f: [[], [], [], []], t: [[], [], [], [], [], [], []] };
        for (let c = 0; c < 7; c++) for (let k = 0; k <= c; k++) { const card = deck.pop(); card.up = k === c; G.t[c].push(card); }
        G.stock = deck; past = []; moves = 0; done = false; clearInterval(tick); t0 = 0; msg.textContent = "Build each suit from ace to king. Drag a card, or click it to send it where it fits."; msg.className = "sol-msg";
        body.querySelectorAll("[data-d]").forEach((b) => b.classList.toggle("on", (b.dataset.d === "3") === draw3)); layout();
      }
      const time = () => { if (!t0) return "0:00"; const s = Math.round((Date.now() - t0) / 1000); return ((s / 60) | 0) + ":" + String(s % 60).padStart(2, "0"); };
      function started() { if (!t0) { t0 = Date.now(); tick = setInterval(() => (body.querySelector(".sol-tm").textContent = time()), 1000); } }
      function save() { past.push(clone()); if (past.length > 200) past.shift(); moves++; started(); }
      // where cards can go
      const fitsF = (card, f) => (!f.length ? card.r === 1 : f[f.length - 1].s === card.s && f[f.length - 1].r === card.r - 1);
      const fitsT = (card, t) => (!t.length ? card.r === 13 : t[t.length - 1].up && red(t[t.length - 1]) !== red(card) && t[t.length - 1].r === card.r + 1);
      const pileOf = (id) => { const [k, n] = id.split(":"); return k === "w" ? G.waste : k === "f" ? G.f[+n] : k === "t" ? G.t[+n] : G.stock; };
      function moveCards(from, idx, to) { const src = pileOf(from), dst = pileOf(to), L = src.splice(idx); dst.push(...L); if (from[0] === "t" && src.length && !src[src.length - 1].up) src[src.length - 1].up = true; }
      function tryMove(from, idx, to) {
        const src = pileOf(from), card = src[idx]; if (!card || !card.up || from === to) return false; const many = src.length - idx;
        if (to[0] === "f") { if (many !== 1 || !fitsF(card, pileOf(to))) return false; }
        else if (to[0] === "t") { if (!fitsT(card, pileOf(to))) return false; } else return false;
        save(); moveCards(from, idx, to); after(); return true;
      }
      // a click: up to a foundation if it fits, else the first column it fits
      function autoMove(from, idx) {
        const src = pileOf(from);
        if (idx === src.length - 1) for (let i = 0; i < 4; i++) if (fitsF(src[idx], G.f[i])) return tryMove(from, idx, "f:" + i);
        const order = [...Array(7).keys()].sort((a, b) => (G.t[b].length > 0) - (G.t[a].length > 0));
        for (const i of order) if ("t:" + i !== from && fitsT(src[idx], G.t[i]) && !(src[idx].r === 13 && idx === 0 && from[0] === "t")) return tryMove(from, idx, "t:" + i);
        return false;
      }
      function drawCard() {
        save();
        if (!G.stock.length) { G.stock = G.waste.reverse().map((c) => ((c.up = false), c)); G.waste = []; }
        else for (let k = 0; k < (draw3 ? 3 : 1) && G.stock.length; k++) { const c = G.stock.pop(); c.up = true; G.waste.push(c); }
        layout();
      }
      function after() {
        layout();
        if (G.f.every((f) => f.length === 13)) { done = true; clearInterval(tick); const s = Math.round((Date.now() - t0) / 1000), key = "sol-best" + (draw3 ? "3" : "1"), best = NX.data(key, 0), nb = !best || s < best; if (nb) NX.setData(key, s); NX.setData("sol-wins", NX.data("sol-wins", 0) + 1);
          msg.textContent = `You won in ${time()} with ${moves} moves!` + (nb ? " A new best time." : ""); msg.className = "sol-msg good"; table.classList.add("won"); return; }
        // every card is face up and the stock is empty: offer to finish it
        if (!G.stock.length && !G.waste.length && G.t.every((t) => t.every((c) => c.up))) { msg.innerHTML = `Every card is showing. <button class="btn sm primary" data-a="finish">Finish it</button>`; }
      }
      function finishAll() { let go = true; while (go) { go = false; for (let i = 0; i < 7; i++) { const t = G.t[i]; if (!t.length) continue; for (let k = 0; k < 4; k++) if (fitsF(t[t.length - 1], G.f[k])) { save(); moveCards("t:" + i, t.length - 1, "f:" + k); go = true; break; } } } after(); }
      // ---- drawing the table ----
      function size() { const W = table.clientWidth || 780, H = table.clientHeight || 520; gap = W < 500 ? 5 : 10; cw = Math.max(40, Math.min(100, Math.floor((W - gap * 8) / 7))); ch = Math.round(cw * 1.4); ox = Math.max(0, Math.floor((W - (cw * 7 + gap * 8)) / 2)); table.style.setProperty("--cw", cw + "px"); table.style.setProperty("--ch", ch + "px"); return { W, H }; }
      const xOf = (col) => ox + gap + col * (cw + gap);
      function face(c) { if (!c.up) return `<div class="sc-back"></div>`; const fc = c.r > 10;
        return `<span class="sc-r">${RN[c.r]}${suit(c.s, "sc-s")}</span>${fc ? `<b class="sc-face">${RN[c.r]}</b>${suit(c.s, "sc-fs")}` : suit(c.s, "sc-big")}<span class="sc-r sc-r2">${RN[c.r]}${suit(c.s, "sc-s")}</span>`; }
      function card(c, pile, idx, x, y, z) { return `<div class="sc${c.up ? "" : " down"}${red(c) ? " red" : ""}" data-p="${pile}" data-i="${idx}" style="transform:translate(${x}px,${y}px);z-index:${z}" role="button" tabindex="-1" aria-label="${c.up ? RNAME[c.r] + " of " + SNAME[c.s] : "face down card"}">${face(c)}</div>`; }
      function layout() {
        const { H } = size(), H2 = [], top = gap;
        H2.push(`<div class="sp stock" data-slot="s" style="transform:translate(${xOf(0)}px,${top}px)">${G.stock.length ? "" : `<i>${NX.icon("reload", 22)}</i>`}</div>`);
        for (let i = 0; i < 4; i++) H2.push(`<div class="sp" data-slot="f:${i}" style="transform:translate(${xOf(3 + i)}px,${top}px)">${suit(i, "sp-s")}</div>`);
        for (let i = 0; i < 7; i++) H2.push(`<div class="sp" data-slot="t:${i}" style="transform:translate(${xOf(i)}px,${top + ch + gap * 2}px)"></div>`);
        if (G.stock.length) H2.push(`<div class="sc down" data-p="s" data-i="${G.stock.length - 1}" style="transform:translate(${xOf(0)}px,${top}px);z-index:2" role="button" aria-label="Draw a card, ${G.stock.length} left"><div class="sc-back"></div><em class="sc-n">${G.stock.length}</em></div>`);
        const showW = G.waste.slice(draw3 ? -3 : -1), wstart = G.waste.length - showW.length;
        showW.forEach((c, k) => H2.push(card(c, "w", wstart + k, xOf(1) + k * Math.round(cw * 0.22), top, 3 + k)));
        G.f.forEach((f, i) => { if (f.length) H2.push(card(f[f.length - 1], "f:" + i, f.length - 1, xOf(3 + i), top, 3)); });
        const ty = top + ch + gap * 2, room = Math.max(ch, H - ty - gap);
        G.t.forEach((t, i) => { const ups = t.filter((c) => c.up).length, downs = t.length - ups; let du = Math.round(ch * 0.13), uu = Math.round(ch * 0.27); const need = downs * du + Math.max(0, ups - 1) * uu + ch; if (need > room && ups > 1) uu = Math.max(Math.round(ch * 0.14), Math.floor((room - ch - downs * du) / (ups - 1)));
          let y = ty; t.forEach((c, k) => { H2.push(card(c, "t:" + i, k, xOf(i), y, 10 + k)); y += c.up ? uu : du; }); });
        table.innerHTML = H2.join(""); body.querySelector(".sol-mv").textContent = moves; body.querySelector(".sol-tm").textContent = time();
        body.querySelector("[data-a=undo]").disabled = !past.length;
      }
      // ---- pointer: drag a card (and the cards on it) or click it ----
      let drag = null;
      table.addEventListener("pointerdown", (e) => {
        const el = e.target.closest(".sc"); if (done) return;
        if (!el) { if (e.target.closest(".sp.stock")) drawCard(); return; }
        const p = el.dataset.p, i = +el.dataset.i; if (p === "s") return drawCard();
        const src = pileOf(p); if (!src[i] || !src[i].up) return;
        if (p === "w" && i !== G.waste.length - 1) return;
        const els = p[0] === "t" ? [...table.querySelectorAll(`.sc[data-p="${p}"]`)].filter((x) => +x.dataset.i >= i) : [el];
        drag = { p, i, els, x: e.clientX, y: e.clientY, moved: false, base: els.map((x) => x.style.transform) }; el.setPointerCapture(e.pointerId); e.preventDefault();
      });
      table.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 5) return; drag.moved = true;
        drag.els.forEach((x, k) => { x.style.transform = drag.base[k] + ` translate(${dx}px,${dy}px)`; x.style.zIndex = 500 + k; x.classList.add("lift"); }); });
      const finishDrag = (e) => {
        if (!drag) return; const d = drag; drag = null;
        if (!d.moved) { if (!autoMove(d.p, d.i)) { d.els[0].classList.add("nope"); setTimeout(() => d.els[0] && d.els[0].classList.remove("nope"), 300); } return; }
        const r = d.els[0].getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let target = null, bestD = Infinity;
        for (const slot of table.querySelectorAll(".sp[data-slot]")) { const id = slot.dataset.slot; if (id === "s" || id === d.p) continue; const pile = pileOf(id);
          const last = pile.length && id[0] === "t" ? table.querySelector(`.sc[data-p="${id}"][data-i="${pile.length - 1}"]`) : slot, rr = (last || slot).getBoundingClientRect();
          const dist = Math.hypot(rr.left + rr.width / 2 - cx, rr.top + rr.height / 2 - cy); if (dist < bestD && Math.abs(rr.left + rr.width / 2 - cx) < cw * 0.9 && Math.abs(rr.top + rr.height / 2 - cy) < ch) { bestD = dist; target = id; } }
        if (!target || !tryMove(d.p, d.i, target)) layout();
      };
      table.addEventListener("pointerup", finishDrag); table.addEventListener("pointercancel", () => { if (drag) { drag = null; layout(); } });
      body.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.d) { draw3 = b.dataset.d === "3"; NX.setData("sol-draw3", draw3); table.classList.remove("won"); deal(); return; }
        if (b.dataset.a === "new") { table.classList.remove("won"); deal(); }
        else if (b.dataset.a === "undo" && past.length && !done) { G = past.pop(); moves++; msg.textContent = ""; layout(); }
        else if (b.dataset.a === "finish") finishAll(); });
      new ResizeObserver(() => G && !drag && layout()).observe(table);
      const cl = win.onclose; win.onclose = () => { clearInterval(tick); if (cl) cl(); };
      win.sol = { state: () => G, draw: drawCard, move: tryMove, auto: autoMove, finish: finishAll, done: () => done, set: (g) => { G = g; layout(); } };
      deal();
    },
  };
})();

// ---------- Nova Sudoku: fill the grid so every row, column and box has 1 to 9 ----------
(function () {
  const LV = { easy: [40, "Easy"], medium: [32, "Medium"], hard: [26, "Hard"] }; // how many numbers are given
  const rowOf = (i) => (i / 9) | 0, colOf = (i) => i % 9, boxOf = (i) => ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0);
  const PEERS = Array.from({ length: 81 }, (_, i) => { const S = new Set(); for (let j = 0; j < 81; j++) if (j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) S.add(j); return [...S]; });
  const can = (g, i, v) => PEERS[i].every((j) => g[j] !== v);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function fill(g) { const i = g.indexOf(0); if (i < 0) return true; for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) if (can(g, i, v)) { g[i] = v; if (fill(g)) return true; } g[i] = 0; return false; }
  // how many answers a puzzle has (stops counting at 2)
  function count(g, lim = 2) { let best = -1, bestN = 10; for (let i = 0; i < 81; i++) if (!g[i]) { let n = 0; for (let v = 1; v <= 9; v++) if (can(g, i, v)) n++; if (n < bestN) { bestN = n; best = i; if (n <= 1) break; } }
    if (best < 0) return 1; let c = 0; for (let v = 1; v <= 9 && c < lim; v++) if (can(g, best, v)) { g[best] = v; c += count(g, lim - c); } g[best] = 0; return c; }
  function make(clues) {
    const sol = Array(81).fill(0); fill(sol); const g = sol.slice();
    for (const i of shuffle([...Array(81).keys()])) { if (g.filter(Boolean).length <= clues) break; const keep = g[i]; g[i] = 0; if (count(g.slice()) !== 1) g[i] = keep; }
    return { puzzle: g, sol };
  }
  NX.apps.sudoku = { name: "Nova Sudoku", icon: "sudoku", category: "Games", rating: "4.8", size: "1 MB", w: 560, h: 700, minW: 340, minH: 480,
    desc: "Fill the grid so every row, column and box has the numbers 1 to 9. A new puzzle every game, with one answer, pencil notes and three levels.",
    open(body, win) {
      body.classList.add("sdk");
      let lv = NX.data("sudoku-lv", "easy"), P, grid, notes, sel = -1, pencil = false, t0 = 0, tick = 0, done = false, mistakes = 0, past = [];
      if (!LV[lv]) lv = "easy";
      body.innerHTML = `<div class="sdk-top"><div class="seg sdk-lv">${Object.entries(LV).map(([k, v]) => `<button data-lv="${k}">${v[1]}</button>`).join("")}</div><span class="sdk-st"><b class="sdk-tm">0:00</b></span><span class="sdk-st"><b class="sdk-mx">0</b> mistakes</span><span class="sdk-sp"></span><button class="btn sm" data-a="new">New game</button></div>
        <div class="sdk-wrap"><div class="sdk-grid" role="grid" aria-label="Sudoku"></div></div>
        <div class="sdk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-n="${n}">${n}<small></small></button>`).join("")}<button data-a="pencil" class="sdk-pen" aria-pressed="false">Notes</button><button data-a="erase">Erase</button><button data-a="undo">Undo</button><button data-a="hint">Hint</button></div><p class="sdk-msg" aria-live="polite"></p>`;
      const G = body.querySelector(".sdk-grid"), msg = body.querySelector(".sdk-msg");
      const time = () => { if (!t0) return "0:00"; const s = Math.round((Date.now() - t0) / 1000); return ((s / 60) | 0) + ":" + String(s % 60).padStart(2, "0"); };
      function fresh() {
        msg.textContent = "Making a puzzle..."; msg.className = "sdk-msg";
        setTimeout(() => { P = make(LV[lv][0]); grid = P.puzzle.slice(); notes = Array.from({ length: 81 }, () => new Set()); sel = grid.indexOf(0); done = false; mistakes = 0; past = []; clearInterval(tick); t0 = Date.now(); tick = setInterval(() => (body.querySelector(".sdk-tm").textContent = time()), 1000);
          msg.textContent = "Pick a square, then a number. Turn on Notes to pencil in ideas."; body.querySelectorAll("[data-lv]").forEach((b) => b.classList.toggle("on", b.dataset.lv === lv)); draw(); }, 20);
      }
      function draw() {
        const v = sel >= 0 ? grid[sel] : 0;
        G.innerHTML = grid.map((n, i) => { const given = P.puzzle[i] !== 0, wrong = n && n !== P.sol[i], peer = sel >= 0 && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel)), same = v && n === v;
          return `<button class="sq${given ? " giv" : ""}${wrong ? " bad" : ""}${i === sel ? " sel" : peer ? " peer" : ""}${same && i !== sel ? " same" : ""}${colOf(i) % 3 === 2 && colOf(i) < 8 ? " br" : ""}${rowOf(i) % 3 === 2 && rowOf(i) < 8 ? " bb" : ""}" data-i="${i}" role="gridcell" aria-label="Row ${rowOf(i) + 1}, column ${colOf(i) + 1}${n ? ", " + n : ", empty"}">${n ? n : notes[i].size ? `<span class="nt">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => `<i>${notes[i].has(k) ? k : ""}</i>`).join("")}</span>` : ""}</button>`; }).join("");
        body.querySelectorAll(".sdk-pad [data-n]").forEach((b) => { const k = +b.dataset.n, left = 9 - grid.filter((x, i) => x === k && x === P.sol[i]).length; b.querySelector("small").textContent = left || ""; b.disabled = !left || done; });
        body.querySelector(".sdk-pen").classList.toggle("on", pencil); body.querySelector(".sdk-pen").setAttribute("aria-pressed", pencil);
        body.querySelector(".sdk-mx").textContent = mistakes;
      }
      function put(n) {
        if (done || sel < 0 || P.puzzle[sel]) return; past.push({ i: sel, v: grid[sel], nt: [...notes[sel]] });
        if (pencil && n) { if (grid[sel]) return; notes[sel].has(n) ? notes[sel].delete(n) : notes[sel].add(n); return draw(); }
        grid[sel] = grid[sel] === n ? 0 : n; notes[sel].clear();
        if (n && grid[sel] === n) { if (n !== P.sol[sel]) { mistakes++; msg.textContent = "That number doesn't fit there."; msg.className = "sdk-msg bad"; } else { msg.textContent = ""; msg.className = "sdk-msg"; PEERS[sel].forEach((j) => notes[j].delete(n)); } }
        draw(); if (grid.every((x, i) => x === P.sol[i])) win_();
      }
      function win_() { done = true; clearInterval(tick); const s = Math.round((Date.now() - t0) / 1000), key = "sudoku-best-" + lv, best = NX.data(key, 0), nb = !best || s < best; if (nb) NX.setData(key, s);
        msg.textContent = `Solved in ${time()}` + (mistakes ? ` with ${mistakes} mistake${mistakes > 1 ? "s" : ""}.` : " with no mistakes!") + (nb ? " A new best time." : ""); msg.className = "sdk-msg good"; sel = -1; draw(); }
      G.addEventListener("click", (e) => { const b = e.target.closest(".sq"); if (!b) return; sel = +b.dataset.i; draw(); G.querySelector(`[data-i="${sel}"]`).focus(); });
      body.querySelector(".sdk-pad").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.n) put(+b.dataset.n);
        else if (b.dataset.a === "pencil") { pencil = !pencil; draw(); }
        else if (b.dataset.a === "erase") { if (sel >= 0 && !P.puzzle[sel] && !done) { past.push({ i: sel, v: grid[sel], nt: [...notes[sel]] }); grid[sel] = 0; notes[sel].clear(); draw(); } }
        else if (b.dataset.a === "undo") { const u = past.pop(); if (u && !done) { grid[u.i] = u.v; notes[u.i] = new Set(u.nt); sel = u.i; draw(); } }
        else if (b.dataset.a === "hint") { if (done) return; let i = sel >= 0 && grid[sel] !== P.sol[sel] ? sel : grid.findIndex((x, k) => x !== P.sol[k]); if (i < 0) return; sel = i; const keep = pencil; pencil = false; grid[i] = 0; put(P.sol[i]); pencil = keep; msg.textContent = "Here's one."; } });
      body.querySelector(".sdk-top").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.lv) { lv = b.dataset.lv; NX.setData("sudoku-lv", lv); } fresh(); });
      // keyboard: arrows move, 1-9 types, Backspace erases, N turns notes on and off
      body.addEventListener("keydown", (e) => { if (e.target.closest("input")) return; const k = e.key;
        if (/^[1-9]$/.test(k)) { put(+k); e.preventDefault(); } else if (k === "Backspace" || k === "Delete" || k === "0") { body.querySelector("[data-a=erase]").click(); e.preventDefault(); }
        else if (k === "n" || k === "N") { pencil = !pencil; draw(); }
        else if (k.startsWith("Arrow") && sel >= 0) { const r = rowOf(sel), c = colOf(sel); sel = k === "ArrowLeft" ? r * 9 + (c + 8) % 9 : k === "ArrowRight" ? r * 9 + (c + 1) % 9 : k === "ArrowUp" ? ((r + 8) % 9) * 9 + c : ((r + 1) % 9) * 9 + c; draw(); G.querySelector(`[data-i="${sel}"]`).focus(); e.preventDefault(); } });
      const fit = () => { const w = body.querySelector(".sdk-wrap"); G.style.setProperty("--qs", Math.max(28, Math.floor(Math.min(w.clientWidth - 24, w.clientHeight - 16, 540) / 9)) + "px"); };
      new ResizeObserver(fit).observe(body.querySelector(".sdk-wrap"));
      const cl = win.onclose; win.onclose = () => { clearInterval(tick); if (cl) cl(); };
      win.sudoku = { puzzle: () => P, grid: () => grid, put, pick: (i) => { sel = i; draw(); }, done: () => done, solutions: (g) => count(g.slice()) };
      fit(); fresh();
    },
  };
})();

// ---------- Contacts: people you know, with their birthdays in Calendar (like the Mac's Contacts and Windows' People) ----------
(function () {
  const COLS = ["#7c5cff", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#14b8a6", "#8b5cf6"];
  const FIELDS = [["phone", "Phone", "tel"], ["email", "Email", "email"], ["birthday", "Birthday", "date"], ["address", "Address", "text"], ["company", "Company", "text"], ["notes", "Notes", "area"]];
  const full = (c) => [c.first, c.last].filter(Boolean).join(" ") || c.company || "No name";
  const initials = (c) => (full(c).split(/\s+/).map((w) => w[0]).join("").slice(0, 2) || "?").toUpperCase();
  const colorOf = (c) => COLS[[...(c.id || "")].reduce((n, ch) => n + ch.charCodeAt(0), 0) % COLS.length];
  const list = () => NX.data("contacts", []);
  // birthdays show up in Calendar every year
  const calEv0 = NX.calEvents;
  if (calEv0) NX.calEvents = () => { const L = calEv0(), y = new Date().getFullYear(); if (!NX.me) return L;
    const B = []; for (const c of list()) { if (!/^\d{4}-\d\d-\d\d$/.test(c.birthday || "")) continue; for (const yy of [y - 1, y, y + 1]) B.push({ id: "bday-" + c.id + "-" + yy, date: yy + c.birthday.slice(4), time: "", title: full(c) + "'s birthday", color: "#ec4899", holiday: true, birthday: true }); }
    return [...L, ...B]; };
  NX.importVcf = (text) => {
    const lines = String(text).replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/), out = []; let c = null;
    const val = (l) => l.slice(l.indexOf(":") + 1).replace(/\\n/g, "\n").replace(/\\([,;\\])/g, "$1").trim();
    for (const l of lines) { const key = l.split(":")[0].split(";")[0].toUpperCase();
      if (key === "BEGIN") c = {}; else if (key === "END") { if (c && (c.first || c.last || c.company || c.phone || c.email)) out.push(c); c = null; }
      else if (c) { const v = val(l);
        if (key === "N") { const [last, first] = v.split(";"); c.last = c.last || last || ""; c.first = c.first || first || ""; }
        else if (key === "FN" && !c.first && !c.last) { const p = v.split(" "); c.first = p.shift() || ""; c.last = p.join(" "); }
        else if (key === "TEL" && !c.phone) c.phone = v; else if (key === "EMAIL" && !c.email) c.email = v; else if (key === "ORG" && !c.company) c.company = v.split(";")[0];
        else if (key === "NOTE") c.notes = v; else if (key === "ADR" && !c.address) c.address = v.split(";").filter(Boolean).join(", ");
        else if (key === "BDAY") { const m = /(\d{4})-?(\d{2})-?(\d{2})/.exec(v); if (m) c.birthday = m[1] + "-" + m[2] + "-" + m[3]; } } }
    const all = list(), sig = (x) => ((x.first || "") + " " + (x.last || "")).trim().toLowerCase() + "|" + String(x.phone || "").replace(/\D/g, "");
    const have = new Set(all.map(sig)); let n = 0;
    for (const x of out) { if (have.has(sig(x))) continue; have.add(sig(x)); all.push(Object.assign({ id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }, x)); n++; }
    NX.setData("contacts", all); return n;
  };
  NX.apps.contacts = { name: "Contacts", icon: "contacts", builtIn: true, category: "Productivity", rating: "4.7", size: "1 MB", w: 820, h: 560, minW: 360, minH: 380,
    desc: "Keep the people you know in one place: phone numbers, emails, addresses and birthdays, which show up in Calendar.",
    open(body, win) {
      body.classList.add("cts");
      let sel = null, q = "", editing = false;
      body.innerHTML = `<aside class="cts-side"><div class="cts-bar"><label class="cts-q">${NX.icon("search", 14)}<input placeholder="Search" aria-label="Search contacts"></label><button class="wv-b" data-a="new" title="New contact" aria-label="New contact">${NX.icon("plus", 16)}</button></div><div class="cts-list" role="listbox" aria-label="Contacts"></div><div class="cts-foot"><span class="cts-n"></span><button class="btn sm" data-a="import">Import</button><button class="btn sm" data-a="export">Export</button></div></aside><section class="cts-card"></section>`;
      const L = body.querySelector(".cts-list"), card = body.querySelector(".cts-card"), qi = body.querySelector(".cts-q input");
      const save = (all) => NX.setData("contacts", all);
      const sorted = () => list().slice().sort((a, b) => (a.last || a.first || a.company || "").localeCompare(b.last || b.first || b.company || "", undefined, { sensitivity: "base" }) || full(a).localeCompare(full(b)));
      function drawList() {
        const ql = q.toLowerCase(), all = sorted().filter((c) => !ql || [full(c), c.phone, c.email, c.company, c.notes].some((x) => (x || "").toLowerCase().includes(ql)));
        let lastL = "", H = "";
        for (const c of all) { const letter = ((c.last || c.first || c.company || "#")[0] || "#").toUpperCase(); if (letter !== lastL) { H += `<h6>${NX.esc(letter)}</h6>`; lastL = letter; }
          H += `<button class="cts-row${sel === c.id ? " on" : ""}" data-id="${c.id}" role="option" aria-selected="${sel === c.id}"><i style="background:${colorOf(c)}">${NX.esc(initials(c))}</i><span>${NX.esc(full(c))}</span></button>`; }
        L.innerHTML = H || `<p class="cts-empty">${q ? "No one matches." : "No contacts yet. Press + to add someone."}</p>`;
        body.querySelector(".cts-n").textContent = list().length + (list().length === 1 ? " contact" : " contacts");
      }
      const age = (d) => { if (!/^\d{4}-\d\d-\d\d$/.test(d || "")) return ""; const b = new Date(d + "T12:00"), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return a >= 0 && a < 130 ? a : ""; };
      function drawCard() {
        const c = list().find((x) => x.id === sel);
        if (!c) { card.innerHTML = `<div class="cts-none">${NX.icon("contacts", 56)}<p>Pick someone, or press + to add a contact.</p></div>`; return; }
        if (editing) {
          card.innerHTML = `<form class="cts-form"><div class="cts-av" style="background:${colorOf(c)}">${NX.esc(initials(c))}</div><div class="cts-names"><input name="first" placeholder="First name" value="${NX.esc(c.first || "")}" aria-label="First name"><input name="last" placeholder="Last name" value="${NX.esc(c.last || "")}" aria-label="Last name"></div>
            ${FIELDS.map(([k, t, ty]) => `<label class="cts-f"><span>${t}</span>${ty === "area" ? `<textarea name="${k}" rows="3">${NX.esc(c[k] || "")}</textarea>` : `<input name="${k}" type="${ty}" value="${NX.esc(c[k] || "")}">`}</label>`).join("")}
            <div class="cts-acts"><button type="button" class="btn sm danger" data-a="del">Delete contact</button><span class="cts-sp"></span><button type="button" class="btn sm" data-a="cancel">Cancel</button><button type="submit" class="btn sm primary">Done</button></div></form>`;
          const F = card.querySelector("form"); F.onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(F)); save(list().map((x) => (x.id === sel ? { ...x, ...Object.fromEntries(Object.entries(v).map(([k2, s]) => [k2, String(s).trim()])) } : x))); editing = false; drawList(); drawCard(); document.dispatchEvent(new CustomEvent("nx:events")); };
          setTimeout(() => F.querySelector("[name=first]").focus(), 0); return;
        }
        const a = age(c.birthday), bd = c.birthday ? new Date(c.birthday + "T12:00").toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }) : "";
        card.innerHTML = `<div class="cts-head"><div class="cts-av" style="background:${colorOf(c)}">${NX.esc(initials(c))}</div><div><h2>${NX.esc(full(c))}</h2>${c.company && (c.first || c.last) ? `<p>${NX.esc(c.company)}</p>` : ""}</div><span class="cts-sp"></span><button class="btn sm" data-a="edit">Edit</button></div>
          <div class="cts-info">${[["phone", "Phone"], ["email", "Email"]].filter(([k]) => c[k]).map(([k, t]) => `<div class="cts-i"><span>${t}</span><b>${NX.esc(c[k])}</b><button class="wv-b" data-copy="${k}" title="Copy" aria-label="Copy ${t.toLowerCase()}">${NX.icon("copy", 14)}</button>${k === "email" ? `<button class="wv-b" data-a="mail" title="Write an email" aria-label="Write an email">${NX.icon("google", 14)}</button>` : ""}</div>`).join("")}
          ${bd ? `<div class="cts-i"><span>Birthday</span><b>${NX.esc(bd)}${a !== "" ? ` <small>(${a})</small>` : ""}</b><button class="wv-b" data-a="cal" title="Show in Calendar" aria-label="Show in Calendar">${NX.icon("calendar", 14)}</button></div>` : ""}
          ${c.address ? `<div class="cts-i"><span>Address</span><b>${NX.esc(c.address)}</b><button class="wv-b" data-a="map" title="Show in Nebulux Maps" aria-label="Show in Nebulux Maps">${NX.icon(NX.apps.maps ? "maps" : "google", 14)}</button></div>` : ""}
          ${c.notes ? `<div class="cts-i wide"><span>Notes</span><p>${NX.esc(c.notes)}</p></div>` : ""}
          ${!c.phone && !c.email && !c.birthday && !c.address && !c.notes ? `<p class="cts-empty">Press Edit to add a phone number, email or birthday.</p>` : ""}</div>`;
      }
      L.addEventListener("click", (e) => { const b = e.target.closest(".cts-row"); if (!b) return; sel = b.dataset.id; editing = false; drawList(); drawCard(); });
      L.addEventListener("keydown", (e) => { if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return; const R = [...L.querySelectorAll(".cts-row")], i = R.findIndex((x) => x.dataset.id === sel), n = R[Math.max(0, Math.min(R.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]; if (n) { e.preventDefault(); sel = n.dataset.id; editing = false; drawList(); drawCard(); L.querySelector(`[data-id="${sel}"]`).focus(); } });
      qi.oninput = () => { q = qi.value.trim(); drawList(); };
      body.addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b) return; const c = list().find((x) => x.id === sel);
        if (b.dataset.copy && c) { try { await navigator.clipboard.writeText(c[b.dataset.copy]); } catch (x) { /* no clipboard */ } NX.toast("Copied."); return; }
        const a = b.dataset.a; if (!a) return;
        if (a === "new") { const id = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); save([...list(), { id, first: "", last: "" }]); sel = id; editing = true; q = ""; qi.value = ""; drawList(); drawCard(); }
        else if (a === "edit") { editing = true; drawCard(); }
        else if (a === "cancel") { editing = false; if (c && !full(c).trim() || (c && full(c) === "No name" && !c.phone && !c.email)) { save(list().filter((x) => x.id !== sel)); sel = null; } drawList(); drawCard(); }
        else if (a === "del" && c) { if (!(await NX.ask(body, { title: "Delete " + full(c) + "?", text: "This contact will be gone from Contacts, and their birthday from Calendar.", ok: "Delete", danger: true }))) return; save(list().filter((x) => x.id !== sel)); sel = null; editing = false; drawList(); drawCard(); document.dispatchEvent(new CustomEvent("nx:events")); }
        else if (a === "cal" && c) NX.open("calendar", { date: new Date().getFullYear() + c.birthday.slice(4) });
        else if (a === "mail" && c && c.email) NX.open("google", { url: "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(c.email) });
        else if (a === "map" && c) NX.apps.maps ? NX.openMap(c.address) : NX.searchWeb ? NX.searchWeb(c.address + " map") : NX.open("google");
        else if (a === "import") { // vCard files (.vcf) from a phone, Google or another computer
          const L = await NX.docFiles(/\.vcf$/i); if (!L.length) { NX.toast("Put a .vcf file in Documents, Desktop or Downloads first. Phones and Google Contacts can export one."); return; }
          const r = b.getBoundingClientRect(); NX.menu(r.left, r.top - 8, L.slice(0, 15).map((x) => [x.where !== "Documents" ? x.name + " (" + x.where + ")" : x.name, async () => { try { const n = NX.importVcf(await NX.fs.read(x.path)); drawList(); drawCard(); NX.toast(n ? "Added " + n + (n === 1 ? " contact." : " contacts.") : "Those contacts are already here."); } catch (er) { NX.toast(er.message || "That file couldn't be read."); } }, "contacts"])); }
        else if (a === "export") { // all your contacts as one vCard file in Documents
          const v = sorted().map((x) => ["BEGIN:VCARD", "VERSION:3.0", "N:" + (x.last || "") + ";" + (x.first || "") + ";;;", "FN:" + full(x), x.company && "ORG:" + x.company, x.phone && "TEL:" + x.phone, x.email && "EMAIL:" + x.email, x.birthday && "BDAY:" + x.birthday, x.address && "ADR:;;" + x.address.replace(/[,;]/g, " ") + ";;;;", x.notes && "NOTE:" + x.notes.replace(/\n/g, "\\n"), "END:VCARD"].filter(Boolean).join("\r\n")).join("\r\n");
          try { const dir = await NX.folder("Documents"), p = NX.fs.join(dir, "Contacts.vcf"); await NX.fs.write(p, v); NX.toast("Saved Contacts.vcf in Documents."); } catch (er) { NX.toast(er.message || "Couldn't save the file."); } }
      });
      win.contacts = { list, pick: (id) => { sel = id; editing = false; drawList(); drawCard(); } };
      drawList(); drawCard();
    },
  };
})();

// ---------- Star Spider: the two-deck solitaire; build king-to-ace runs of one suit to clear them ----------
(function () {
  const SUIT = [
    "M10 1C6 6 2 8.5 2 12a4 4 0 0 0 7 2.6L8 19h4l-1-4.4A4 4 0 0 0 18 12c0-3.5-4-6-8-11z",
    "M10 18C4 13 1 10 1 6.5A4.5 4.5 0 0 1 10 4a4.5 4.5 0 0 1 9 2.5C19 10 16 13 10 18z",
    "M10 1l7 9-7 9-7-9z",
    "M10 2a3.6 3.6 0 0 0-3.3 5A3.6 3.6 0 1 0 8.6 13.4L7.5 19h5l-1.1-5.6A3.6 3.6 0 1 0 13.3 7 3.6 3.6 0 0 0 10 2z",
  ];
  const RN = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"], SNAME = ["spades", "hearts", "diamonds", "clubs"], RNAME = ["", "ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "jack", "queen", "king"];
  const red = (c) => c.s === 1 || c.s === 2, suit = (s, cls) => `<svg class="${cls}" viewBox="0 0 20 20" aria-hidden="true"><path d="${SUIT[s]}"/></svg>`;
  NX.apps.spider = { name: "Star Spider", icon: "spider", category: "Games", rating: "4.8", size: "1 MB", w: 980, h: 680, minW: 420, minH: 460,
    desc: "The two-deck solitaire. Build runs from king down to ace in one suit to clear them. Play with one, two or four suits.",
    open(body, win) {
      body.classList.add("sol", "spd");
      let suits = NX.data("spider-suits", 1), G, past, t0 = 0, tick = 0, moves = 0, done = false, cw = 70, ch = 98, gap = 8, ox = 0;
      if (![1, 2, 4].includes(suits)) suits = 1;
      body.innerHTML = `<div class="sol-top"><div class="seg"><button data-n="1">1 suit</button><button data-n="2">2 suits</button><button data-n="4">4 suits</button></div><span class="sol-st"><b class="sol-mv">0</b> moves</span><span class="sol-st"><b class="spd-done">0</b> of 8 runs</span><span class="sol-sp"></span><button class="btn sm" data-a="hint">Hint</button><button class="btn sm" data-a="undo">Undo</button><button class="btn sm" data-a="new">New game</button></div><div class="sol-table"></div><p class="sol-msg" aria-live="polite"></p>`;
      const table = body.querySelector(".sol-table"), msg = body.querySelector(".sol-msg");
      const clone = () => JSON.parse(JSON.stringify(G));
      function deal() {
        const deck = []; for (let k = 0; k < 8; k++) for (let r = 1; r <= 13; r++) deck.push({ s: suits === 1 ? 0 : suits === 2 ? [0, 1][k % 2] : k % 4, r, up: false });
        for (let i = deck.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [deck[i], deck[j]] = [deck[j], deck[i]]; }
        G = { t: Array.from({ length: 10 }, () => []), stock: [], done: [] };
        for (let i = 0; i < 54; i++) G.t[i % 10].push(deck.pop()); G.t.forEach((t) => (t[t.length - 1].up = true)); G.stock = deck;
        past = []; moves = 0; done = false; clearInterval(tick); t0 = 0; msg.textContent = "Move a card onto one a rank higher. A run of one suit moves together. Click the stock to deal a new row."; msg.className = "sol-msg";
        body.querySelectorAll("[data-n]").forEach((b) => b.classList.toggle("on", +b.dataset.n === suits)); table.classList.remove("won"); layout();
      }
      const save = () => { past.push(clone()); if (past.length > 300) past.shift(); moves++; if (!t0) t0 = Date.now(); };
      // the cards from idx down are one suit, each one lower than the last
      const runFrom = (t, idx) => { if (!t[idx] || !t[idx].up) return false; for (let k = idx; k < t.length - 1; k++) if (t[k + 1].s !== t[k].s || t[k + 1].r !== t[k].r - 1) return false; return true; };
      const fits = (card, t) => !t.length || (t[t.length - 1].up && t[t.length - 1].r === card.r + 1);
      function clearRuns() { for (const t of G.t) { if (t.length >= 13) { const i = t.length - 13; if (t[i].r === 13 && runFrom(t, i)) { G.done.push(t.splice(i)[0].s); if (t.length && !t[t.length - 1].up) t[t.length - 1].up = true; } } } }
      function tryMove(from, idx, to) { const src = G.t[from], dst = G.t[to]; if (from === to || !runFrom(src, idx) || !fits(src[idx], dst)) return false;
        save(); dst.push(...src.splice(idx)); if (src.length && !src[src.length - 1].up) src[src.length - 1].up = true; clearRuns(); after(); return true; }
      function autoMove(from, idx) { const card = G.t[from][idx]; if (!runFrom(G.t[from], idx)) return false;
        const order = [...Array(10).keys()].filter((i) => i !== from && G.t[i].length && fits(card, G.t[i])).sort((a, b) => (G.t[b][G.t[b].length - 1].s === card.s) - (G.t[a][G.t[a].length - 1].s === card.s));
        const empty = [...Array(10).keys()].filter((i) => i !== from && !G.t[i].length);
        const to = order.length ? order[0] : idx > 0 && empty.length ? empty[0] : -1; return to >= 0 ? tryMove(from, idx, to) : false; }
      function dealRow() { if (!G.stock.length || done) return; if (G.t.some((t) => !t.length)) { msg.textContent = "Every column needs a card before you deal a new row."; msg.className = "sol-msg bad"; return; }
        save(); for (const t of G.t) { const c = G.stock.pop(); c.up = true; t.push(c); } clearRuns(); after(); }
      function after() { layout(); if (G.done.length === 8) { done = true; const s = Math.round((Date.now() - t0) / 1000), key = "spider-best" + suits, best = NX.data(key, 0), nb = !best || s < best; if (nb) NX.setData(key, s);
        msg.textContent = `You cleared every run in ${moves} moves!` + (nb ? " A new best time." : ""); msg.className = "sol-msg good"; table.classList.add("won"); } else if (!/bad/.test(msg.className)) { msg.textContent = ""; } msg.className = done ? "sol-msg good" : "sol-msg"; }
      function hint() { for (let f = 0; f < 10; f++) { const t = G.t[f]; for (let i = 0; i < t.length; i++) { if (!runFrom(t, i)) continue; for (let to = 0; to < 10; to++) if (to !== f && G.t[to].length && fits(t[i], G.t[to]) && (i === 0 || t[i - 1].r !== t[i].r + 1 || t[i - 1].s !== t[i].s || !t[i - 1].up)) { const el = table.querySelector(`.sc[data-p="${f}"][data-i="${i}"]`); if (el) { el.classList.add("hint"); setTimeout(() => el.classList.remove("hint"), 900); } msg.textContent = `Try the ${RNAME[t[i].r]} on the ${RNAME[G.t[to][G.t[to].length - 1].r]}.`; return; } break; } }
        msg.textContent = G.stock.length ? "No moves on the table. Deal a new row from the stock." : "No moves left. Undo, or start a new game."; }
      function size() { const W = table.clientWidth || 900, H = table.clientHeight || 560; gap = W < 600 ? 3 : 8; cw = Math.max(32, Math.min(92, Math.floor((W - gap * 11) / 10))); ch = Math.round(cw * 1.4); ox = Math.max(0, Math.floor((W - (cw * 10 + gap * 11)) / 2)); table.style.setProperty("--cw", cw + "px"); table.style.setProperty("--ch", ch + "px"); return { W, H }; }
      const xOf = (i) => ox + gap + i * (cw + gap);
      const face = (c) => !c.up ? `<div class="sc-back"></div>` : `<span class="sc-r">${RN[c.r]}${suit(c.s, "sc-s")}</span>${c.r > 10 ? `<b class="sc-face">${RN[c.r]}</b>${suit(c.s, "sc-fs")}` : suit(c.s, "sc-big")}`;
      function layout() {
        const { H } = size(), top = gap, L = [];
        G.t.forEach((t, i) => { L.push(`<div class="sp" data-slot="${i}" style="transform:translate(${xOf(i)}px,${top}px)"></div>`); const ups = t.filter((c) => c.up).length, downs = t.length - ups; let du = Math.round(ch * 0.1), uu = Math.round(ch * 0.24); const room = H - top - gap * 3 - ch * 0.75;
          if (downs * du + Math.max(0, ups - 1) * uu + ch > room && ups > 1) uu = Math.max(Math.round(ch * 0.12), Math.floor((room - ch - downs * du) / (ups - 1)));
          let y = top; t.forEach((c, k) => { L.push(`<div class="sc${c.up ? "" : " down"}${red(c) ? " red" : ""}" data-p="${i}" data-i="${k}" style="transform:translate(${xOf(i)}px,${y}px);z-index:${10 + k}" role="button" aria-label="${c.up ? RNAME[c.r] + " of " + SNAME[c.s] : "face down card"}">${face(c)}</div>`); y += c.up ? uu : du; }); });
        const sy = H - Math.round(ch * 0.75) - gap, rows = Math.ceil(G.stock.length / 10);
        for (let k = 0; k < rows; k++) L.push(`<div class="sc down spd-stock" data-stock="1" style="transform:translate(${ox + gap + (cw + gap) * 9 - k * 10}px,${sy}px);z-index:${5 + k}" role="button" aria-label="Deal a new row, ${rows} left"><div class="sc-back"></div></div>`);
        G.done.forEach((s, k) => L.push(`<div class="sc spd-run${s === 1 || s === 2 ? " red" : ""}" style="transform:translate(${xOf(0) + k * Math.round(cw * 0.3)}px,${sy}px);z-index:${5 + k}"><span class="sc-r">K${suit(s, "sc-s")}</span>${suit(s, "sc-big")}</div>`));
        table.innerHTML = L.join(""); body.querySelector(".sol-mv").textContent = moves; body.querySelector(".spd-done").textContent = G.done.length; body.querySelector("[data-a=undo]").disabled = !past.length;
      }
      let drag = null;
      table.addEventListener("pointerdown", (e) => { if (done) return; if (e.target.closest("[data-stock]")) return dealRow(); const el = e.target.closest(".sc[data-p]"); if (!el) return;
        const f = +el.dataset.p, i = +el.dataset.i; if (!runFrom(G.t[f], i)) return;
        const els = [...table.querySelectorAll(`.sc[data-p="${f}"]`)].filter((x) => +x.dataset.i >= i);
        drag = { f, i, els, x: e.clientX, y: e.clientY, moved: false, base: els.map((x) => x.style.transform) }; el.setPointerCapture(e.pointerId); e.preventDefault(); });
      table.addEventListener("pointermove", (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) < 5) return; drag.moved = true;
        drag.els.forEach((x, k) => { x.style.transform = drag.base[k] + ` translate(${dx}px,${dy}px)`; x.style.zIndex = 500 + k; x.classList.add("lift"); }); });
      table.addEventListener("pointerup", () => { if (!drag) return; const d = drag; drag = null;
        if (!d.moved) { if (!autoMove(d.f, d.i)) { d.els[0].classList.add("nope"); setTimeout(() => d.els[0].classList.remove("nope"), 300); } return; }
        const r = d.els[0].getBoundingClientRect(), cx = r.left + r.width / 2; let to = -1, bd = Infinity;
        table.querySelectorAll(".sp[data-slot]").forEach((s) => { const rr = s.getBoundingClientRect(), dist = Math.abs(rr.left + rr.width / 2 - cx); if (dist < bd && dist < cw * 0.8) { bd = dist; to = +s.dataset.slot; } });
        if (to < 0 || !tryMove(d.f, d.i, to)) layout(); });
      table.addEventListener("pointercancel", () => { if (drag) { drag = null; layout(); } });
      body.querySelector(".sol-top").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.n) { suits = +b.dataset.n; NX.setData("spider-suits", suits); deal(); }
        else if (b.dataset.a === "new") deal(); else if (b.dataset.a === "hint") hint();
        else if (b.dataset.a === "undo" && past.length && !done) { G = past.pop(); moves++; layout(); } });
      new ResizeObserver(() => G && !drag && layout()).observe(table);
      win.spider = { state: () => G, set: (g) => { G = g; layout(); }, move: tryMove, deal: dealRow, done: () => done };
      deal();
    },
  };
})();


// ---------- Templates for Nebulux Write, Sheets and Slides: start from a ready-made document ----------
(function () {
  const today = () => new Date().toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" });
  const T = {
    write: [
      ["letter", "Letter", "A friendly letter with the date, greeting and sign-off", () => `<p style="text-align:right">${today()}</p><p>Dear Name,</p><p>I hope you are doing well. I am writing to tell you about something that matters to me, and I wanted you to hear it from me first.</p><p>Write the main part of your letter here. Say what happened, why it matters, and what you would like to happen next.</p><p>Thank you for reading. I look forward to hearing from you.</p><p>Best wishes,<br>Your name</p>`],
      ["resume", "Resume", "Your experience, skills and schooling on one page", () => `<h1>Your Name</h1><p>City, State - you@example.com - (555) 010-0000</p><h2>About me</h2><p>A short line about who you are and the kind of work you are looking for.</p><h2>Experience</h2><h3>Job title - Company</h3><p>Month Year to Month Year</p><ul><li>Something you did and the result it had</li><li>A skill you used, and what changed because of it</li></ul><h2>Skills</h2><ul><li>Skill one</li><li>Skill two</li><li>Skill three</li></ul><h2>School</h2><p>School name - Year</p>`],
      ["report", "Report", "A title, summary, sections and a conclusion", () => `<h1>Report Title</h1><p><i>By Your Name - ${today()}</i></p><h2>Summary</h2><p>Two or three sentences about what this report covers and what you found.</p><h2>Background</h2><p>What led to this, and why it matters.</p><h2>What I found</h2><ul><li>First finding</li><li>Second finding</li><li>Third finding</li></ul><table class="wr-t"><tbody><tr><td><b>Item</b></td><td><b>Result</b></td></tr><tr><td>First</td><td><br></td></tr><tr><td>Second</td><td><br></td></tr></tbody></table><h2>Conclusion</h2><p>What it all means, and what should happen next.</p>`],
      ["meeting", "Meeting notes", "Who came, what was decided, and next steps", () => `<h1>Meeting notes</h1><p><b>Date:</b> ${today()}<br><b>People:</b> Names<br><b>Goal:</b> What this meeting is for</p><h2>Talked about</h2><ul><li>Topic one</li><li>Topic two</li></ul><h2>Decided</h2><ul><li>Decision</li></ul><h2>Next steps</h2><ol><li>Task - who - when</li><li>Task - who - when</li></ol>`],
      ["todo", "To-do list", "Today's tasks with room for notes", () => `<h1>To do</h1><p><i>${today()}</i></p><h2>Must do today</h2><ul><li>First task</li><li>Second task</li><li>Third task</li></ul><h2>If there is time</h2><ul><li>Something extra</li></ul><blockquote>Notes for later</blockquote>`],
    ],
    sheets: [
      ["budget", "Monthly budget", "Income, spending by type and what is left, worked out for you", () => ({ cells: { A1: "Monthly budget", A3: "Income", B3: "Amount", A4: "Pay", B4: "2400", A5: "Other", B5: "150", A6: "Total income", B6: "=SUM(B4:B5)", A8: "Spending", B8: "Amount", A9: "Rent", B9: "900", A10: "Food", B10: "350", A11: "Transport", B11: "120", A12: "Phone and internet", B12: "80", A13: "Fun", B13: "100", A14: "Savings", B14: "300", A15: "Total spending", B15: "=SUM(B9:B14)", A17: "Left over", B17: "=B6-B15", A18: "Saving rate", B18: "=B14/B6" }, fmt: { A1: { b: true }, A3: { b: true, bg: "#dcfce7" }, B3: { b: true, bg: "#dcfce7" }, A8: { b: true, bg: "#fee2e2" }, B8: { b: true, bg: "#fee2e2" }, B4: { nf: "money" }, B5: { nf: "money" }, B6: { nf: "money", b: true }, A6: { b: true }, B9: { nf: "money" }, B10: { nf: "money" }, B11: { nf: "money" }, B12: { nf: "money" }, B13: { nf: "money" }, B14: { nf: "money" }, A15: { b: true }, B15: { nf: "money", b: true }, A17: { b: true }, B17: { nf: "money", b: true, bg: "#fef9c3" }, B18: { nf: "pct" } } })],
      ["planner", "Weekly planner", "Seven days with morning, afternoon and evening", () => { const c = { A1: "Weekly planner", A3: "", B3: "Morning", C3: "Afternoon", D3: "Evening" }, f = { A1: { b: true }, B3: { b: true, bg: "#e0e7ff" }, C3: { b: true, bg: "#e0e7ff" }, D3: { b: true, bg: "#e0e7ff" } }; ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].forEach((d, k) => { c["A" + (4 + k)] = d; f["A" + (4 + k)] = { b: true }; }); return { cells: c, fmt: f }; }],
      ["grades", "Grade tracker", "Scores for each class with the average", () => ({ cells: { A1: "Grades", A3: "Class", B3: "Test 1", C3: "Test 2", D3: "Test 3", E3: "Average", A4: "Math", B4: "88", C4: "92", D4: "79", E4: "=AVERAGE(B4:D4)", A5: "Science", B5: "95", C5: "84", D5: "90", E5: "=AVERAGE(B5:D5)", A6: "English", B6: "78", C6: "85", D6: "91", E6: "=AVERAGE(B6:D6)", A8: "Overall", E8: "=AVERAGE(E4:E6)" }, fmt: { A1: { b: true }, A3: { b: true, bg: "#fae8ff" }, B3: { b: true, bg: "#fae8ff" }, C3: { b: true, bg: "#fae8ff" }, D3: { b: true, bg: "#fae8ff" }, E3: { b: true, bg: "#fae8ff" }, E4: { nf: "num" }, E5: { nf: "num" }, E6: { nf: "num" }, A8: { b: true }, E8: { nf: "num", b: true } } })],
      ["shopping", "Shopping list", "Items, how many and the price, with the total", () => ({ cells: { A1: "Shopping list", A3: "Item", B3: "How many", C3: "Price", D3: "Cost", A4: "Milk", B4: "2", C4: "3.49", D4: "=B4*C4", A5: "Bread", B5: "1", C5: "2.99", D5: "=B5*C5", A6: "Apples", B6: "6", C6: "0.5", D6: "=B6*C6", A8: "Total", D8: "=SUM(D4:D7)" }, fmt: { A1: { b: true }, A3: { b: true, bg: "#ffedd5" }, B3: { b: true, bg: "#ffedd5" }, C3: { b: true, bg: "#ffedd5" }, D3: { b: true, bg: "#ffedd5" }, C4: { nf: "money" }, C5: { nf: "money" }, C6: { nf: "money" }, D4: { nf: "money" }, D5: { nf: "money" }, D6: { nf: "money" }, A8: { b: true }, D8: { nf: "money", b: true } } })],
    ],
    slides: [
      ["project", "School project", "Title, question, what you found, and the end", () => ({ theme: "ocean", tr: "fade", slides: [{ layout: "title", title: "My Project", body: "Your name - Class", notes: "" }, { layout: "content", title: "The question", body: "What did you want to find out?\nWhy does it matter?", notes: "" }, { layout: "content", title: "What I did", body: "Step one\nStep two\nStep three", notes: "" }, { layout: "content", title: "What I found", body: "The main result\nSomething surprising\nWhat it means", notes: "" }, { layout: "section", title: "Thank you", body: "", notes: "Ask for questions." }] })],
      ["pitch", "Pitch", "The problem, your idea and why it wins", () => ({ theme: "nebula", tr: "zoom", slides: [{ layout: "title", title: "Your Idea", body: "One line that says what it is", notes: "" }, { layout: "content", title: "The problem", body: "Who has it\nWhy it hurts today", notes: "" }, { layout: "content", title: "Our answer", body: "What we make\nHow it works\nWhy it is better", notes: "" }, { layout: "content", title: "Why now", body: "What changed\nWho is already asking", notes: "" }, { layout: "section", title: "Let's build it", body: "", notes: "" }] })],
      ["story", "Photo story", "A cover and a page for each moment", () => ({ theme: "sunset", tr: "slide", slides: [{ layout: "title", title: "Our Trip", body: "Summer memories", notes: "" }, { layout: "blank", title: "The first day", body: "", notes: "Press Picture to add a photo." }, { layout: "blank", title: "The best part", body: "", notes: "" }, { layout: "section", title: "The end", body: "", notes: "" }] })],
    ],
  };
  // the gallery: Blank first, then each template as a card; picking one gives back what to load
  NX.templateGallery = (host, app, onPick) => {
    const old = host.querySelector(".tp-pop"); if (old) old.remove();
    const pop = document.createElement("div"); pop.className = "tp-pop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Templates");
    const L = T[app] || [];
    pop.innerHTML = `<div class="tp-box"><div class="tp-head"><b>Start something new</b><button class="wv-b" data-tp="x" aria-label="Close">${NX.icon("close", 14)}</button></div><div class="tp-grid"><button class="tp-card" data-tp="blank"><i class="tp-ic">${NX.icon(app, 40)}</i><b>Blank</b><small>An empty ${app === "write" ? "document" : app === "sheets" ? "sheet" : "presentation"}</small></button>${L.map(([id, n, d]) => `<button class="tp-card" data-tp="${id}"><i class="tp-ic">${NX.icon(app, 40)}</i><b>${NX.esc(n)}</b><small>${NX.esc(d)}</small></button>`).join("")}</div></div>`;
    pop.addEventListener("click", (e) => { if (e.target === pop) return pop.remove(); const b = e.target.closest("[data-tp]"); if (!b) return; const k = b.dataset.tp; pop.remove(); if (k === "x") return; if (k === "blank") return onPick(null); const t = L.find((x) => x[0] === k); if (t) onPick(t[3](), t[1]); });
    pop.addEventListener("keydown", (e) => { if (e.key === "Escape") pop.remove(); });
    host.appendChild(pop); const f = pop.querySelector(".tp-card"); if (f) f.focus();
    return pop;
  };
  NX.templates = T;
})();

// the documents an app can open: in Documents, Desktop and Downloads, newest first
NX.docFiles = async (rx) => { const out = []; for (const f of ["Documents", "Desktop", "Downloads"]) { try { const r = await NX.fs.list(await NX.folder(f)); r.entries.forEach((x) => { if (!x.dir && rx.test(x.name)) out.push(Object.assign({ where: f }, x)); }); } catch (e) { /* no such folder */ } } return out.sort((a, b) => (b.mtime || 0) - (a.mtime || 0)); };
// ---------- Nebulux Write: documents with formatting (bold, headings, lists, pictures, tables), saved as web pages or Word files ----------
(function () {
  const FONTS = [["Segoe UI, Noto Sans, Arial, sans-serif", "Clean"], ["Georgia, Noto Serif, Times New Roman, serif", "Book"], ["Consolas, DejaVu Sans Mono, monospace", "Typewriter"], ["Trebuchet MS, Verdana, sans-serif", "Friendly"]];
  const SIZES = [["2", "Small"], ["3", "Normal"], ["4", "Large"], ["5", "Larger"], ["6", "Huge"]];
  const ic = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    undo: ic('<path d="M9 6L5 10l4 4"/><path d="M5 10h9a5 5 0 010 10h-3"/>'), redo: ic('<path d="M15 6l4 4-4 4"/><path d="M19 10h-9a5 5 0 000 10h3"/>'),
    bold: ic('<path d="M7 5h6a3.5 3.5 0 010 7H7zM7 12h7a3.5 3.5 0 010 7H7z"/>'), italic: ic('<path d="M10 5h8M6 19h8M14 5l-4 14"/>'), underline: ic('<path d="M7 4v7a5 5 0 0010 0V4M5 20h14"/>'), strike: ic('<path d="M4 12h16M16 6.5A4 4 0 0012 5c-2.5 0-4 1.3-4 3M8 17.5A4 4 0 0012 19c2.5 0 4-1.3 4-3.2"/>'),
    ul: ic('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>'), ol: ic('<path d="M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M3.5 13.5a1.5 1.5 0 013 .5c0 1.2-3 2-3 3.5h3"/>'),
    left: ic('<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>'), center: ic('<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>'), right: ic('<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>'),
    link: ic('<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>'), image: ic('<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>'),
    table: ic('<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M3.5 10h17M3.5 14.5h17M9.5 5v14M15 5v14"/>'), clear: ic('<path d="M6 5h12M12 5l-3 14M15 13l5 5M20 13l-5 5"/>'),
  };
  NX.apps.write = { name: "Nebulux Write", icon: "write", builtIn: true, category: "Productivity", rating: "4.7", size: "1 MB", w: 1080, h: 680, minW: 380, minH: 380,
    desc: "Write documents with bold, headings, lists, pictures and tables. Saves by itself, and saves to Documents as a web page or a Word file.",
    open(body, win, opts) {
      body.classList.add("wr");
      const btn = (cmd, label, svg, val) => `<button class="wr-b" data-cmd="${cmd}"${val ? ` data-val="${val}"` : ""} title="${label}" aria-label="${label}">${svg}</button>`;
      body.innerHTML = `<div class="wr-file"><button class="btn sm" data-a="new">New</button><button class="btn sm" data-a="open">Open</button><button class="btn sm primary" data-a="save">Save to Documents</button><button class="btn sm" data-a="word">Save as Word</button><button class="btn sm" data-a="print">Print or PDF</button><span class="wr-sp"></span><span class="wr-saved" aria-live="polite"></span></div>
        <div class="wr-bar" role="toolbar" aria-label="Formatting">${btn("undo", "Undo (Ctrl + Z)", I.undo)}${btn("redo", "Redo (Ctrl + Y)", I.redo)}<i class="wr-sep"></i>
        <select class="wr-sel" data-sel="block" aria-label="Paragraph style"><option value="p">Normal text</option><option value="h1">Title</option><option value="h2">Heading</option><option value="h3">Subheading</option><option value="blockquote">Quote</option></select>
        <select class="wr-sel" data-sel="font" aria-label="Font">${FONTS.map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select>
        <select class="wr-sel" data-sel="size" aria-label="Text size">${SIZES.map(([v, n]) => `<option value="${v}"${v === "3" ? " selected" : ""}>${n}</option>`).join("")}</select><i class="wr-sep"></i>
        ${btn("bold", "Bold (Ctrl + B)", I.bold)}${btn("italic", "Italic (Ctrl + I)", I.italic)}${btn("underline", "Underline (Ctrl + U)", I.underline)}${btn("strikeThrough", "Strikethrough", I.strike)}
        <label class="wr-col" title="Text color"><span>A</span><input type="color" value="#7c5cff" data-color="foreColor" aria-label="Text color"></label><label class="wr-col wr-hl" title="Highlight"><span>A</span><input type="color" value="#fde68a" data-color="hiliteColor" aria-label="Highlight color"></label><i class="wr-sep"></i>
        ${btn("insertUnorderedList", "Bullets", I.ul)}${btn("insertOrderedList", "Numbers", I.ol)}${btn("justifyLeft", "Align left", I.left)}${btn("justifyCenter", "Center", I.center)}${btn("justifyRight", "Align right", I.right)}<i class="wr-sep"></i>
        ${btn("link", "Link", I.link)}${btn("image", "Picture", I.image)}${btn("table", "Table", I.table)}${btn("removeFormat", "Clear formatting", I.clear)}</div>
        <div class="wr-scroll"><article class="wr-page" contenteditable="true" spellcheck="true" aria-label="Document" data-ph="Start writing..."></article></div>
        <div class="wr-find" hidden><input class="wr-fq" placeholder="Find" aria-label="Find"><input class="wr-fr" placeholder="Replace with" aria-label="Replace with"><span class="wr-fn"></span><button class="btn sm" data-fa="next">Next</button><button class="btn sm" data-fa="rep">Replace</button><button class="btn sm" data-fa="all">Replace all</button><button class="wv-b" data-fa="x" aria-label="Close find">${NX.icon("close", 14)}</button></div>
        <div class="wr-status"><span class="wr-count"></span><span class="wr-name"></span><span class="wr-zoom"><button class="wv-b" data-z="-1" aria-label="Zoom out">-</button><b class="wr-zl">100%</b><button class="wv-b" data-z="1" aria-label="Zoom in">+</button></span></div><input type="file" accept="image/*" class="wr-img" hidden>`;
      const page = body.querySelector(".wr-page"), saved = body.querySelector(".wr-saved"), count = body.querySelector(".wr-count"), nameEl = body.querySelector(".wr-name");
      let file = null, t = 0;
      const clean = (html) => { const d = document.createElement("div"); d.innerHTML = html; d.querySelectorAll("script,style,iframe,object,embed,link,meta").forEach((x) => x.remove()); d.querySelectorAll("*").forEach((x) => [...x.attributes].forEach((a) => { if (/^on/i.test(a.name) || (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) x.removeAttribute(a.name); })); return d.innerHTML; };
      const words = () => { const s = page.innerText.trim(); const n = s ? s.split(/\s+/).length : 0; count.textContent = n + (n === 1 ? " word" : " words") + " - " + page.innerText.replace(/\s/g, "").length + " characters"; };
      const title = () => (page.querySelector("h1,h2,p,div") || page).innerText.trim().split("\n")[0].slice(0, 40) || "Document";
      const keep = () => { clearTimeout(t); saved.textContent = "Saving..."; t = setTimeout(() => { NX.setData("write-doc", { html: page.innerHTML, file }); saved.textContent = "Saved on this PC"; }, 500); words(); };
      const doc = NX.data("write-doc", null); page.innerHTML = clean((doc && doc.html) || ""); file = doc && doc.file; nameEl.textContent = file ? NX.fs.base(file) : ""; words();
      document.execCommand("styleWithCSS", false, true);
      const run = (cmd, val) => { page.focus(); document.execCommand(cmd, false, val); keep(); state(); };
      function state() { body.querySelectorAll("[data-cmd]").forEach((b) => { let on = false; try { on = ["bold", "italic", "underline", "strikeThrough", "insertUnorderedList", "insertOrderedList", "justifyCenter", "justifyRight"].includes(b.dataset.cmd) && document.queryCommandState(b.dataset.cmd); } catch (e) { on = false; } b.classList.toggle("on", !!on); b.setAttribute("aria-pressed", !!on); });
        try { const bl = String(document.queryCommandValue("formatBlock") || "p").toLowerCase(); body.querySelector("[data-sel=block]").value = ["h1", "h2", "h3", "blockquote"].includes(bl) ? bl : "p"; } catch (e) { /* fine */ } }
      page.addEventListener("input", keep); document.addEventListener("selectionchange", () => { if (document.activeElement === page) state(); });
      // keep the selection when a toolbar button is pressed
      body.querySelector(".wr-bar").addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
      body.querySelector(".wr-bar").addEventListener("click", async (e) => { const b = e.target.closest("[data-cmd]"); if (!b) return; const c = b.dataset.cmd;
        if (c === "link") { const sel = getSelection(), range = sel.rangeCount ? sel.getRangeAt(0) : null; const u = await NX.ask(body, { title: "Link to", input: true, value: "https://", ok: "Add link" }); if (!u || !/^(https?:\/\/|mailto:)/i.test(u)) return; if (range) { sel.removeAllRanges(); sel.addRange(range); } run(range && !range.collapsed ? "createLink" : "insertHTML", range && !range.collapsed ? u : `<a href="${NX.esc(u)}">${NX.esc(u)}</a>`); return; }
        if (c === "image") { body.querySelector(".wr-img").click(); return; }
        if (c === "table") { const row = `<tr>${"<td><br></td>".repeat(3)}</tr>`; run("insertHTML", `<table class="wr-t"><tbody>${row.repeat(3)}</tbody></table><p><br></p>`); return; }
        run(c); });
      body.querySelector(".wr-img").onchange = (e) => { const fl = e.target.files[0]; e.target.value = ""; if (!fl) return; if (fl.size > 4e6) { NX.toast("That picture is too big. Pick one under 4 MB."); return; } const r = new FileReader(); r.onload = () => run("insertHTML", `<img src="${r.result}" alt="">`); r.readAsDataURL(fl); };
      body.querySelectorAll(".wr-sel").forEach((s) => (s.onchange = () => { const k = s.dataset.sel; if (k === "block") run("formatBlock", s.value); if (k === "font") run("fontName", s.value); if (k === "size") run("fontSize", s.value); }));
      body.querySelectorAll("[data-color]").forEach((inp) => { inp.oninput = () => { inp.parentElement.style.setProperty("--c", inp.value); }; inp.onchange = () => run(inp.dataset.color, inp.value); });
      page.addEventListener("keydown", (e) => { if (e.key === "Tab") { e.preventDefault(); run(e.shiftKey ? "outdent" : "indent"); } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); body.querySelector("[data-a=save]").click(); } });
      page.addEventListener("click", (e) => { const a = e.target.closest("a[href]"); if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); NX.open("google", { url: a.href }); } });
      // the whole document as its own web page (opens in any browser, and in Word as a .doc)
      const pageHTML = (word) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${NX.esc(title())}</title><style>body{font-family:Segoe UI,Arial,sans-serif;max-width:760px;margin:40px auto;line-height:1.55;color:#1f2937}h1{font-size:2em}table{border-collapse:collapse}td,th{border:1px solid #cbd5e1;padding:6px 10px}img{max-width:100%}blockquote{border-left:4px solid #a78bfa;margin:0;padding:4px 14px;color:#475569}</style></head><body>${page.innerHTML}</body></html>`;
      body.querySelector(".wr-file").addEventListener("click", async (e) => { const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a;
        if (a === "new") { if (page.innerText.trim() && !(await NX.ask(body, { title: "Start a new document?", text: "What's here goes away unless you saved it to Documents.", ok: "New document" }))) return;
          NX.templateGallery(body, "write", (html) => { page.innerHTML = clean(html || ""); file = null; nameEl.textContent = ""; keep(); page.focus(); }); }
        else if (a === "save" && file && /.html?$/i.test(file) && !e.shiftKey) { try { await NX.fs.write(file, pageHTML(false)); keep(); NX.toast("Saved " + NX.fs.base(file) + "."); } catch (er) { NX.toast(er.message || "It couldn't be saved."); } }
        else if (a === "save" || a === "word") {
          let nm = await NX.ask(body, { title: a === "word" ? "Save as a Word file in Documents" : "Save in Documents", input: true, value: (file && a !== "word" ? NX.fs.base(file).replace(/\.[^.]+$/, "") : title()) + (a === "word" ? ".doc" : ".html"), ok: "Save" }); if (!nm) return;
          nm = String(nm).trim().replace(/[\\/:*?"<>|]/g, "").slice(0, 80) || "Document"; const ext = a === "word" ? ".doc" : ".html"; if (!nm.toLowerCase().endsWith(ext)) nm = nm.replace(/\.(html?|doc)$/i, "") + ext;
          try { const p = NX.fs.join(await NX.folder("Documents"), nm); await NX.fs.write(p, pageHTML(a === "word")); if (a !== "word") { file = p; nameEl.textContent = nm; keep(); } NX.toast("Saved in Documents as " + nm + "."); NX.filesChanged && NX.filesChanged(); } catch (er) { NX.toast(er.message || "It couldn't be saved."); } }
        else if (a === "open") {
          let L = []; try { L = await NX.docFiles(/\.(html?|docx?|txt|md)$/i); } catch (er) { L = []; }
          if (!L.length) { NX.toast("There are no documents in Documents, Desktop or Downloads yet."); return; }
          const r = b.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, L.slice(0, 15).map((x) => [x.where && x.where !== "Documents" ? x.name + " (" + x.where + ")" : x.name, () => openPath(x.path), "ftext"])); }
        else if (a === "print") { const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;width:0;height:0;border:0;left:-9999px"; document.body.appendChild(fr); fr.contentDocument.open(); fr.contentDocument.write(pageHTML()); fr.contentDocument.close(); setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (er) { NX.toast("Printing isn't available here."); } setTimeout(() => fr.remove(), 2000); }, 300); }
      });
      async function openPath(p) { try { if (/\.docx$/i.test(p)) { const by = new Uint8Array(await (await fetch(await NX.fs.url(p))).arrayBuffer()); page.innerHTML = clean(await NX.docxToHTML(by)); file = null; nameEl.textContent = NX.fs.base(p); keep(); return; } const s = await NX.fs.read(p); if (/\.doc$/i.test(p) && !/<(html|body|p|div|h[1-6])[\s>]/i.test(s)) { NX.toast("This is an older Word file (.doc). Save it as .docx in Word, then it opens here."); return; } const isHtml = /\.(html?|doc)$/i.test(p); let html = s; if (isHtml) { const m = s.match(/<body[^>]*>([\s\S]*)<\/body>/i); html = m ? m[1] : s; } else html = s.split(/\n/).map((l) => `<p>${NX.esc(l) || "<br>"}</p>`).join(""); page.innerHTML = clean(html); file = /\.html?$/i.test(p) ? p : null; nameEl.textContent = NX.fs.base(p); keep(); win.el.querySelector(".wt-name").textContent = NX.fs.base(p) + " - Nebulux Write"; } catch (er) { NX.toast(er.message || "That document couldn't be opened."); } }
      win.onopts = (o) => { if (o && o.file) openPath(o.file); }; if (opts && opts.file) openPath(opts.file);
      // find and replace (Ctrl + F, Ctrl + H): matches are found in the text, one after another
      const fbar = body.querySelector(".wr-find"), fq = body.querySelector(".wr-fq"), fr = body.querySelector(".wr-fr"), fn = body.querySelector(".wr-fn");
      const textNodes = () => { const w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w.nextNode())) out.push(n); return out; };
      const matches = () => { const q = fq.value; if (!q) return []; const ql = q.toLowerCase(), out = []; for (const n of textNodes()) { const t2 = n.nodeValue.toLowerCase(); let i = t2.indexOf(ql); while (i >= 0) { out.push([n, i, q.length]); i = t2.indexOf(ql, i + q.length); } } return out; };
      let fi = -1; const showN = (L) => { fn.textContent = fq.value ? (L.length ? Math.max(1, fi + 1) + " of " + L.length : "No matches") : ""; };
      function findNext() { const L = matches(); if (!L.length) { fi = -1; showN(L); return null; } fi = (fi + 1) % L.length; const [n, i, len] = L[fi], r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + len); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); (n.parentElement || page).scrollIntoView({ block: "center" }); showN(L); return r; }
      function replaceOne() { const sel = getSelection(); if (!sel.rangeCount || sel.toString().toLowerCase() !== fq.value.toLowerCase()) { findNext(); return; } const r = sel.getRangeAt(0); r.deleteContents(); r.insertNode(document.createTextNode(fr.value)); page.normalize(); fi--; keep(); findNext(); }
      function replaceAll() { const q = fq.value; if (!q) return 0; let n2 = 0; const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); for (const tn of textNodes()) { const v = tn.nodeValue.replace(re, () => { n2++; return fr.value; }); if (v !== tn.nodeValue) tn.nodeValue = v; } keep(); fi = -1; showN(matches()); NX.toast(n2 ? "Replaced " + n2 + (n2 === 1 ? " time." : " times.") : "Nothing to replace."); return n2; }
      const openFind = (rep) => { fbar.hidden = false; fr.hidden = !rep; fbar.querySelector("[data-fa=rep]").hidden = !rep; fbar.querySelector("[data-fa=all]").hidden = !rep; const st = String(getSelection()); if (st && st.length < 80 && page.contains(getSelection().anchorNode)) fq.value = st; fq.focus(); fq.select(); fi = -1; showN(matches()); };
      fq.oninput = () => { fi = -1; showN(matches()); };
      fq.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); findNext(); } if (e.key === "Escape") { fbar.hidden = true; page.focus(); } };
      fr.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); replaceOne(); } if (e.key === "Escape") { fbar.hidden = true; page.focus(); } };
      fbar.addEventListener("click", (e) => { const b = e.target.closest("[data-fa]"); if (!b) return; const a = b.dataset.fa; if (a === "next") findNext(); if (a === "rep") replaceOne(); if (a === "all") replaceAll(); if (a === "x") { fbar.hidden = true; page.focus(); } });
      body.addEventListener("keydown", (e) => { if (!(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase(); if (k === "f" || k === "h") { e.preventDefault(); openFind(k === "h"); }
        if (k === "=" || k === "+") { e.preventDefault(); zoom(1); } if (k === "-") { e.preventDefault(); zoom(-1); } if (k === "0") { e.preventDefault(); z = 1; zoom(0); } });
      // zoom: the page gets bigger or smaller (kept for next time)
      let z = NX.data("write-zoom", 1); const zl = body.querySelector(".wr-zl");
      function zoom(d) { z = Math.max(0.5, Math.min(2, Math.round((z + d * 0.1) * 10) / 10)); page.style.zoom = z; zl.textContent = Math.round(z * 100) + "%"; NX.setData("write-zoom", z); }
      body.querySelector(".wr-zoom").addEventListener("click", (e) => { const b = e.target.closest("[data-z]"); if (b) zoom(+b.dataset.z); }); zoom(0);
      win.write = { page, run, html: () => page.innerHTML, words: () => count.textContent, pageHTML, find: (q, r) => { openFind(r != null); fq.value = q; if (r != null) fr.value = r; fi = -1; showN(matches()); }, replaceAll, findNext, findCount: () => fn.textContent };
      setTimeout(() => page.focus(), 50);
    },
  };
})();

// documents open in Nebulux Write from File Explorer (Open with), and .html and .doc files open there by double-click
(function () {
  const ow0 = NX.openWith; if (ow0) NX.openWith = (e, list) => { const O = ow0(e, list); if (!e.dir && /\.(html?|doc|txt|md)$/i.test(e.name)) O.unshift(["Nebulux Write", () => NX.open("write", { file: e.path }), "write"]); return O; };
  const of0 = NX.openFile; if (of0) NX.openFile = (e, list) => { if (e && !e.dir && /\.(html?|doc)$/i.test(e.name || "")) return NX.open("write", { file: e.path }); return of0(e, list); };
})();

// ---------- Nebulux Sheets: a spreadsheet with formulas (=SUM(A1:A5), =B2*3, =IF(...)), formats and CSV files ----------
(function () {
  const COLS = 26, ROWS = 100, LET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const name = (c, r) => LET[c] + (r + 1);
  const parseRef = (s) => { const m = /^([A-Z])(\d{1,3})$/.exec(s.toUpperCase()); if (!m) return null; const c = LET.indexOf(m[1]), r = +m[2] - 1; return r >= 0 && r < ROWS ? [c, r] : null; };
  // a small formula reader: numbers, "text", cell names, ranges (A1:B3), + - * / ^ & comparisons, and the functions below
  const FN = {
    SUM: (a) => a.flat().filter((x) => typeof x === "number").reduce((s, x) => s + x, 0),
    AVERAGE: (a) => { const n = a.flat().filter((x) => typeof x === "number"); if (!n.length) throw new Error("#DIV/0!"); return n.reduce((s, x) => s + x, 0) / n.length; },
    MIN: (a) => Math.min(...a.flat().filter((x) => typeof x === "number")), MAX: (a) => Math.max(...a.flat().filter((x) => typeof x === "number")),
    COUNT: (a) => a.flat().filter((x) => typeof x === "number").length, COUNTA: (a) => a.flat().filter((x) => x !== "" && x != null).length,
    ROUND: (a) => { const k = Math.pow(10, a[1] || 0); return Math.round(a[0] * k) / k; }, ABS: (a) => Math.abs(a[0]), SQRT: (a) => Math.sqrt(a[0]),
    IF: (a) => (a[0] ? a[1] : a.length > 2 ? a[2] : false), AND: (a) => a.flat().every(Boolean), OR: (a) => a.flat().some(Boolean), NOT: (a) => !a[0],
    CONCAT: (a) => a.flat().join(""), LEN: (a) => String(a[0] == null ? "" : a[0]).length, UPPER: (a) => String(a[0]).toUpperCase(), LOWER: (a) => String(a[0]).toLowerCase(),
    MEDIAN: (a) => { const n = a.flat().filter((x) => typeof x === "number").sort((x, y) => x - y); if (!n.length) throw new Error("#NUM!"); const m = n.length >> 1; return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; },
    ROUNDUP: (a) => { const k = Math.pow(10, a[1] || 0); return Math.ceil(a[0] * k) / k; }, ROUNDDOWN: (a) => { const k = Math.pow(10, a[1] || 0); return Math.floor(a[0] * k) / k; },
    POWER: (a) => Math.pow(a[0], a[1]), MOD: (a) => { if (!a[1]) throw new Error("#DIV/0!"); return ((a[0] % a[1]) + a[1]) % a[1]; }, INT: (a) => Math.floor(a[0]),
    SUMIF: (a) => { const L = a[0], S = a[2] || a[0], m = crit(a[1]); return L.reduce((t2, x, k) => t2 + (m(x) && typeof S[k] === "number" ? S[k] : 0), 0); },
    COUNTIF: (a) => a[0].filter(crit(a[1])).length,
    AVERAGEIF: (a) => { const L = a[0], S = a[2] || a[0], m = crit(a[1]), v = L.map((x, k) => (m(x) ? S[k] : null)).filter((x) => typeof x === "number"); if (!v.length) throw new Error("#DIV/0!"); return v.reduce((t2, x) => t2 + x, 0) / v.length; },
    VLOOKUP: (a) => { const key = a[0], tb = a[1], col = Math.floor(a[2]), w = tb.w || 1, exact = a.length > 3 ? !a[3] : true; if (!(col >= 1 && col <= w)) throw new Error("#REF!"); const rows = tb.length / w;
      for (let r = 0; r < rows; r++) { const v = tb[r * w]; if (exact ? String(v).toLowerCase() === String(key).toLowerCase() : v === key) return tb[r * w + col - 1]; }
      if (!exact) { let best = -1; for (let r = 0; r < rows; r++) { const v = tb[r * w]; if (typeof v === "number" && v <= key) best = r; } if (best >= 0) return tb[best * w + col - 1]; } throw new Error("#N/A"); },
    IFERROR: (a) => a[0], LEFT: (a) => String(a[0]).slice(0, a.length > 1 ? a[1] : 1), RIGHT: (a) => { const t2 = String(a[0]), n = a.length > 1 ? a[1] : 1; return n ? t2.slice(-n) : ""; }, TRIM: (a) => String(a[0]).trim().replace(/\s+/g, " "),
    TODAY: () => new Date().toLocaleDateString(), NOW: () => new Date().toLocaleString(), PI: () => Math.PI,
  };
  // a criteria like ">10", "<=5", "<>done" or "apples" for SUMIF, COUNTIF and AVERAGEIF
  function crit(c) { const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c)), op = m[1] || "=", raw = m[2], n = Number(raw), num = raw !== "" && !isNaN(n);
    return (x) => { const a = num && typeof x === "number" ? x : String(x).toLowerCase(), b = num && typeof x === "number" ? n : raw.toLowerCase(); return op === "=" ? a === b || (num && Number(x) === n) : op === "<>" ? a !== b : op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b; }; }
  function evaluate(src, get, seen) {
    const toks = []; let i = 0; const s = src;
    while (i < s.length) { const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"') { let j = i + 1, v = ""; while (j < s.length && s[j] !== '"') v += s[j++]; toks.push({ t: "str", v }); i = j + 1; continue; }
      const num = /^\d+(\.\d+)?%?/.exec(s.slice(i)); if (num) { toks.push({ t: "num", v: parseFloat(num[0]) / (num[0].endsWith("%") ? 100 : 1) }); i += num[0].length; continue; }
      const rng = /^([A-Za-z]\d{1,3}):([A-Za-z]\d{1,3})/.exec(s.slice(i)); if (rng) { toks.push({ t: "rng", a: rng[1], b: rng[2] }); i += rng[0].length; continue; }
      const id = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i)); if (id) { toks.push({ t: "id", v: id[0].toUpperCase() }); i += id[0].length; continue; }
      const op = /^(<=|>=|<>|[-+*/^&(),=<>])/.exec(s.slice(i)); if (op) { toks.push({ t: "op", v: op[0] }); i += op[0].length; continue; }
      throw new Error("#ERROR!"); }
    let p = 0; const peek = () => toks[p], eat = (v) => { if (toks[p] && toks[p].v === v) { p++; return true; } return false; };
    const val = (c, r) => { const k = name(c, r); if (seen.has(k)) throw new Error("#LOOP!"); return get(c, r, seen); };
    const num = (x) => { if (typeof x === "number") return x; if (x === "" || x == null) return 0; if (typeof x === "boolean") return x ? 1 : 0; const n = parseFloat(x); if (isNaN(n)) throw new Error("#VALUE!"); return n; };
    function cmp() { let a = cat(); while (peek() && ["=", "<", ">", "<=", ">=", "<>"].includes(peek().v)) { const o = toks[p++].v, b = cat(); a = o === "=" ? a == b : o === "<>" ? a != b : o === "<" ? a < b : o === ">" ? a > b : o === "<=" ? a <= b : a >= b; } return a; }
    function cat() { let a = add(); while (eat("&")) a = String(a) + String(add()); return a; }
    function add() { let a = mul(); while (peek() && (peek().v === "+" || peek().v === "-")) { const o = toks[p++].v, b = mul(); a = o === "+" ? num(a) + num(b) : num(a) - num(b); } return a; }
    function mul() { let a = pow(); while (peek() && (peek().v === "*" || peek().v === "/")) { const o = toks[p++].v, b = pow(); if (o === "/" && num(b) === 0) throw new Error("#DIV/0!"); a = o === "*" ? num(a) * num(b) : num(a) / num(b); } return a; }
    function pow() { let a = unary(); while (eat("^")) a = Math.pow(num(a), num(unary())); return a; }
    function unary() { if (eat("-")) return -num(unary()); if (eat("+")) return num(unary()); return atom(); }
    function atom() { const t = toks[p++]; if (!t) throw new Error("#ERROR!");
      if (t.t === "num" || t.t === "str") return t.v;
      if (t.t === "rng") { const a = parseRef(t.a), b = parseRef(t.b); if (!a || !b) throw new Error("#REF!"); const out = []; for (let r = Math.min(a[1], b[1]); r <= Math.max(a[1], b[1]); r++) for (let c = Math.min(a[0], b[0]); c <= Math.max(a[0], b[0]); c++) out.push(val(c, r)); out.w = Math.abs(b[0] - a[0]) + 1; return out; }
      if (t.t === "op" && t.v === "(") { const v = cmp(); if (!eat(")")) throw new Error("#ERROR!"); return v; }
      if (t.t === "id") { if (t.v === "TRUE") return true; if (t.v === "FALSE") return false;
        if (t.v === "IFERROR" && peek() && peek().v === "(") { p++; const s0 = p; let v; try { v = cmp(); } catch (e) { let depth = 0; p = s0; while (p < toks.length) { const tk = toks[p]; if (tk.v === "(") depth++; if (tk.v === ")") depth--; if (depth === 0 && tk.v === ",") break; p++; } v = undefined; } if (!eat(",")) throw new Error("#ERROR!"); const alt = cmp(); if (!eat(")")) throw new Error("#ERROR!"); return v === undefined ? alt : v; }
        if (FN[t.v] && peek() && peek().v === "(") { p++; const args = []; if (!eat(")")) { do { args.push(cmp()); } while (eat(",")); if (!eat(")")) throw new Error("#ERROR!"); } return FN[t.v](args.map((x) => (Array.isArray(x) ? x : x))); }
        const ref = parseRef(t.v); if (ref) return val(ref[0], ref[1]); throw new Error("#NAME?"); }
      throw new Error("#ERROR!"); }
    const out = cmp(); if (p < toks.length) throw new Error("#ERROR!"); return out;
  }
  NX.sheetEval = evaluate;
  NX.apps.sheets = { name: "Nebulux Sheets", icon: "sheets", builtIn: true, category: "Productivity", rating: "4.7", size: "1 MB", w: 1040, h: 660, minW: 380, minH: 360,
    desc: "A spreadsheet with formulas like =SUM(A1:A10), number and money formats, bold and colors. Saves by itself and opens and saves CSV files.",
    open(body, win, opts) {
      body.classList.add("sh");
      const saved = NX.data("sheet-doc", null);
      let cells = (saved && saved.cells) || {}, fmt = (saved && saved.fmt) || {}, widths = (saved && saved.widths) || {}, sel = [0, 0], anchor = null, editing = false, file = (saved && saved.file) || null, t = 0;
      body.innerHTML = `<div class="sh-file"><button class="btn sm" data-a="new">New</button><button class="btn sm" data-a="open" title="Open a CSV file or an Excel workbook">Open</button><button class="btn sm primary" data-a="save">Save as CSV</button><span class="sh-sep"></span>
        <button class="sh-b" data-f="b" title="Bold" aria-label="Bold"><b>B</b></button><button class="sh-b" data-f="i" title="Italic" aria-label="Italic"><i>I</i></button>
        <select class="sh-sel" data-f="nf" aria-label="Number format"><option value="">General</option><option value="num">1,234.56</option><option value="money">$1,234.56</option><option value="pct">12%</option></select>
        <select class="sh-sel" data-f="al" aria-label="Align"><option value="">Auto align</option><option value="l">Left</option><option value="c">Center</option><option value="r">Right</option></select>
        <label class="sh-fill" title="Fill color"><span></span><input type="color" value="#fde68a" aria-label="Fill color"></label><button class="sh-b" data-f="nofill" title="No fill" aria-label="No fill">&#8856;</button><span class="sh-sep"></span><button class="btn sm" data-a="chart">Chart</button><button class="btn sm" data-a="hl">Highlight</button>
        <span class="sh-sp"></span><span class="sh-saved" aria-live="polite"></span></div>
        <div class="sh-fx"><span class="sh-ref">A1</span><span class="sh-fxl">fx</span><input class="sh-in" spellcheck="false" aria-label="Cell contents"></div>
        <div class="sh-grid" tabindex="0" role="grid" aria-label="Spreadsheet"><table><thead><tr><th class="sh-corner"></th>${LET.split("").map((l, c) => `<th data-hc="${c}">${l}</th>`).join("")}</tr></thead><tbody>${Array.from({ length: ROWS }, (_, r) => `<tr><th>${r + 1}</th>${Array.from({ length: COLS }, (_, c) => `<td data-c="${c}" data-r="${r}"></td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <div class="sh-tabs" role="tablist" aria-label="Sheets"></div><div class="sh-status"><span class="sh-sum"></span><span class="sh-name"></span></div>`;
      const grid = body.querySelector(".sh-grid"), inp = body.querySelector(".sh-in"), refEl = body.querySelector(".sh-ref"), sumEl = body.querySelector(".sh-sum"), savedEl = body.querySelector(".sh-saved");
      const td = (c, r) => grid.querySelector(`td[data-c="${c}"][data-r="${r}"]`);
      const cache = new Map();
      function get(c, r, seen) { const k = name(c, r); if (cache.has(k)) return cache.get(k); const raw = cells[k]; let v;
        if (raw == null || raw === "") v = "";
        else if (String(raw).startsWith("=")) { const s2 = new Set(seen || []); s2.add(k); try { v = evaluate(String(raw).slice(1), get, s2); } catch (e) { v = { err: /^#/.test(e.message) ? e.message : "#ERROR!" }; } }
        else { const n = Number(String(raw).replace(/[$,]/g, "")); v = String(raw).trim() !== "" && !isNaN(n) && /^[\s$\d.,-]+%?$/.test(raw) ? (String(raw).trim().endsWith("%") ? n / 100 : n) : raw; }
        if (v && typeof v === "object" && !Array.isArray(v) && v.err) { cache.set(k, v); if (seen) throw new Error(v.err); return v; }
        cache.set(k, v); return v; }
      const show = (v, f) => { if (v && typeof v === "object" && v.err) return v.err; if (Array.isArray(v)) return "#VALUE!"; if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
        if (typeof v === "number") { if (f === "money") return v.toLocaleString(undefined, { style: "currency", currency: "USD" }); if (f === "pct") return (v * 100).toLocaleString(undefined, { maximumFractionDigits: 2 }) + "%"; if (f === "num") return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return String(+v.toPrecision(12)); }
        return String(v); };
      // highlight rules (4.8): greater than, less than, text that contains, or a color scale over a range
      const inR = (rr, c, r) => c >= rr[0] && c <= rr[2] && r >= rr[1] && r <= rr[3];
      function ruleColor(c, r, v) { for (let k = rules.length - 1; k >= 0; k--) { const u = rules[k]; if (!inR(u.range, c, r) || v === "" || v == null) continue;
          if (u.type === "gt" && typeof v === "number" && v > u.v) return u.color; if (u.type === "lt" && typeof v === "number" && v < u.v) return u.color;
          if (u.type === "has" && String(v).toLowerCase().includes(String(u.v).toLowerCase())) return u.color;
          if (u.type === "scale" && typeof v === "number") { const nums = []; for (let rr = u.range[1]; rr <= u.range[3]; rr++) for (let cc = u.range[0]; cc <= u.range[2]; cc++) { const x = get(cc, rr); if (typeof x === "number") nums.push(x); } const lo = Math.min(...nums), hi = Math.max(...nums), q = hi > lo ? (v - lo) / (hi - lo) : 0.5; const h = Math.round(q * 120); return "hsl(" + h + " 75% 82%)"; } }
        return ""; }
      async function addRule(type) { const [c0, r0, c1, r1] = range(); let v = null, color = "#fde68a";
        if (type !== "scale") { const ans = await NX.ask(body, { title: type === "gt" ? "Highlight numbers greater than" : type === "lt" ? "Highlight numbers less than" : "Highlight text that contains", input: true, value: type === "has" ? "" : "0", ok: "Highlight" }); if (ans == null || ans === false) return; v = type === "has" ? String(ans) : Number(ans); if (type !== "has" && isNaN(v)) { NX.toast("Type a number."); return; } color = type === "lt" ? "#fecaca" : type === "gt" ? "#bbf7d0" : "#fde68a"; }
        rules.push({ range: [c0, r0, c1, r1], type, v, color }); paint(); keep(); NX.toast("Highlighting " + name(c0, r0) + (c1 !== c0 || r1 !== r0 ? ":" + name(c1, r1) : "") + "."); }
      function paint() { cache.clear();
        grid.querySelectorAll("td").forEach((el) => { const c = +el.dataset.c, r = +el.dataset.r, k = name(c, r), v = get(c, r), f = fmt[k] || {}; el.textContent = cells[k] == null || cells[k] === "" ? "" : show(v, f.nf);
          el.className = (typeof v === "number" ? "n" : "") + (v && v.err ? " err" : "") + (f.b ? " b" : "") + (f.i ? " it" : "") + (f.al ? " al-" + f.al : ""); el.style.background = f.bg || ruleColor(c, r, v) || ""; });
        Object.entries(widths).forEach(([c, w]) => { const th = grid.querySelector(`th[data-hc="${c}"]`); if (th) th.style.width = th.style.minWidth = w + "px"; });
        mark(); }
      const range = () => { const a = anchor || sel; return [Math.min(a[0], sel[0]), Math.min(a[1], sel[1]), Math.max(a[0], sel[0]), Math.max(a[1], sel[1])]; };
      function mark() { const [c0, r0, c1, r1] = range();
        grid.querySelectorAll("td.sel, td.in").forEach((x) => x.classList.remove("sel", "in")); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) td(c, r).classList.add("in"); const cur = td(sel[0], sel[1]); cur.classList.add("sel");
        refEl.textContent = c0 === c1 && r0 === r1 ? name(sel[0], sel[1]) : name(c0, r0) + ":" + name(c1, r1); if (!editing) inp.value = cells[name(sel[0], sel[1])] || "";
        const f = fmt[name(sel[0], sel[1])] || {}; body.querySelector("[data-f=b]").classList.toggle("on", !!f.b); body.querySelector("[data-f=i]").classList.toggle("on", !!f.i); body.querySelector("[data-f=nf]").value = f.nf || ""; body.querySelector("[data-f=al]").value = f.al || "";
        const nums = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const v = get(c, r); if (typeof v === "number") nums.push(v); }
        sumEl.textContent = nums.length > 1 ? `Sum ${+nums.reduce((a, b) => a + b, 0).toPrecision(12)}   Average ${+(nums.reduce((a, b) => a + b, 0) / nums.length).toPrecision(10)}   Count ${nums.length}` : "";
        cur.scrollIntoView({ block: "nearest", inline: "nearest" }); placeHandle(); }
      // the fill handle: the small square at the corner of the picked cells; drag it down or across to fill
      const handle = document.createElement("div"); handle.className = "sh-fh"; handle.title = "Drag to fill"; grid.appendChild(handle);
      function placeHandle() { const [, , c1, r1] = range(), el = td(c1, r1); if (!el) return; const gr = grid.getBoundingClientRect(), r = el.getBoundingClientRect(); handle.style.left = r.right - gr.left + grid.scrollLeft - 4 + "px"; handle.style.top = r.bottom - gr.top + grid.scrollTop - 4 + "px"; }
      // a formula moved by (dc, dr): its cell names move with it
      const moveFormula = (v, dc, dr) => "=" + v.slice(1).replace(/(^|[^A-Za-z0-9_"])([A-Za-z])(\d{1,3})(?![A-Za-z0-9_(])/g, (m, pre, L2, n) => { const c = LET.indexOf(L2.toUpperCase()) + dc, r = +n - 1 + dr; return c < 0 || r < 0 || c >= COLS || r >= ROWS ? pre + "#REF!" : pre + name(c, r); });
      function fillTo(c0, r0, c1, r1, tc, tr) { // the block c0..c1 x r0..r1 is copied out to tc, tr (down or right)
        const down = tr > r1, H = r1 - r0 + 1, W = c1 - c0 + 1;
        const line = (k) => { const vals = []; for (let j = 0; j < (down ? H : W); j++) vals.push(cells[down ? name(k, r0 + j) : name(c0 + j, k)]); return vals; };
        const series = (vals) => { const n = vals.map((v) => (v != null && v !== "" && !String(v).startsWith("=") && !isNaN(+v) ? +v : NaN)); if (n.length < 2 || n.some(isNaN)) return null; const st = n[1] - n[0]; return n.every((x, k) => !k || Math.abs(x - n[k - 1] - st) < 1e-9) ? { last: n[n.length - 1], st } : null; };
        if (down) { for (let c = c0; c <= c1; c++) { const vals = line(c), se = series(vals); for (let r = r1 + 1; r <= tr; r++) { const k = (r - r0) % H, src = vals[k], key = name(c, r); if (se) cells[key] = String(+(se.last + se.st * (r - r1)).toPrecision(12)); else if (src == null || src === "") delete cells[key]; else cells[key] = String(src).startsWith("=") ? moveFormula(String(src), 0, r - (r0 + k)) : src; const fk = name(c, r0 + k); if (fmt[fk]) fmt[key] = JSON.parse(JSON.stringify(fmt[fk])); } } }
        else { for (let r = r0; r <= r1; r++) { const vals = line(r), se = series(vals); for (let c = c1 + 1; c <= tc; c++) { const k = (c - c0) % W, src = vals[k], key = name(c, r); if (se) cells[key] = String(+(se.last + se.st * (c - c1)).toPrecision(12)); else if (src == null || src === "") delete cells[key]; else cells[key] = String(src).startsWith("=") ? moveFormula(String(src), c - (c0 + k), 0) : src; const fk = name(c0 + k, r); if (fmt[fk]) fmt[key] = JSON.parse(JSON.stringify(fmt[fk])); } } }
        anchor = [c0, r0]; sel = [down ? c1 : tc, down ? tr : r1]; paint(); keep(); }
      handle.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); commit(); const [c0, r0, c1, r1] = range(); let tc = c1, tr = r1; handle.setPointerCapture(e.pointerId);
        const mv = (ev) => { const el = document.elementFromPoint(ev.clientX, ev.clientY), cell = el && el.closest && el.closest("td"); if (!cell || !grid.contains(cell)) return; const c = +cell.dataset.c, r = +cell.dataset.r; if (r - r1 >= c - c1) { tr = Math.max(r1, r); tc = c1; } else { tc = Math.max(c1, c); tr = r1; }
          grid.querySelectorAll("td.fillp").forEach((x) => x.classList.remove("fillp")); for (let rr = r0; rr <= tr; rr++) for (let cc = c0; cc <= tc; cc++) if (rr > r1 || cc > c1) td(cc, rr).classList.add("fillp"); };
        const up = () => { handle.removeEventListener("pointermove", mv); handle.removeEventListener("pointerup", up); grid.querySelectorAll("td.fillp").forEach((x) => x.classList.remove("fillp")); if (tr > r1 || tc > c1) fillTo(c0, r0, c1, r1, tc, tr); };
        handle.addEventListener("pointermove", mv); handle.addEventListener("pointerup", up); });
      grid.addEventListener("scroll", placeHandle);
      // sheets (4.7.1): tabs along the bottom; each sheet keeps its own cells, formats and column widths
      let book = saved && Array.isArray(saved.sheets) && saved.sheets.length ? saved.sheets : [{ name: "Sheet1", cells, fmt, widths }], sheetI = Math.min((saved && saved.cur) || 0, book.length - 1);
      cells = book[sheetI].cells || {}; fmt = book[sheetI].fmt || {}; widths = book[sheetI].widths || {}; let rules = book[sheetI].rules || [];
      const syncBook = () => { book[sheetI] = { name: book[sheetI].name, cells, fmt, widths, rules }; };
      const resetBook = () => { rules = []; book = [{ name: "Sheet1", cells, fmt, widths, rules }]; sheetI = 0; drawTabs(); };
      function drawTabs() { const el = body.querySelector(".sh-tabs"); el.innerHTML = book.map((b2, k) => `<button class="sh-tab${k === sheetI ? " on" : ""}" data-sk="${k}" role="tab" aria-selected="${k === sheetI}">${NX.esc(b2.name)}</button>`).join("") + `<button class="sh-tadd" data-sadd="1" title="New sheet" aria-label="New sheet">${NX.icon("plus", 12)}</button>`; }
      function goSheet(k) { commit(); syncBook(); sheetI = Math.max(0, Math.min(book.length - 1, k)); cells = book[sheetI].cells || {}; fmt = book[sheetI].fmt || {}; widths = book[sheetI].widths || {}; rules = book[sheetI].rules || []; grid.querySelectorAll("th[data-hc]").forEach((th) => (th.style.width = th.style.minWidth = "")); sel = [0, 0]; anchor = null; paint(); drawTabs(); keep(); }
      body.querySelector(".sh-tabs").addEventListener("click", (e) => { const b2 = e.target.closest("[data-sk]"); if (b2) return goSheet(+b2.dataset.sk); if (e.target.closest("[data-sadd]")) { syncBook(); let n = book.length + 1; while (book.some((x) => x.name === "Sheet" + n)) n++; book.push({ name: "Sheet" + n, cells: {}, fmt: {}, widths: {} }); goSheet(book.length - 1); } });
      body.querySelector(".sh-tabs").addEventListener("dblclick", async (e) => { const b2 = e.target.closest("[data-sk]"); if (!b2) return; const k = +b2.dataset.sk, n = await NX.ask(body, { title: "Rename sheet", input: true, value: book[k].name, ok: "Rename" }); if (!n) return; book[k].name = String(n).trim().slice(0, 30) || book[k].name; drawTabs(); keep(); });
      body.querySelector(".sh-tabs").addEventListener("contextmenu", (e) => { const b2 = e.target.closest("[data-sk]"); if (!b2) return; e.preventDefault(); const k = +b2.dataset.sk;
        NX.menu(e.clientX, e.clientY, [["Rename", () => b2.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))], ["Copy sheet", () => { syncBook(); book.splice(k + 1, 0, JSON.parse(JSON.stringify({ ...book[k], name: book[k].name + " (2)" }))); goSheet(k + 1); }], ...(book.length > 1 ? [["Delete sheet", async () => { if (!(await NX.ask(body, { title: "Delete " + book[k].name + "?", text: "Everything on this sheet goes away.", ok: "Delete", danger: true }))) return; syncBook(); book.splice(k, 1); sheetI = Math.min(sheetI, book.length - 1); cells = book[sheetI].cells; fmt = book[sheetI].fmt; widths = book[sheetI].widths; paint(); drawTabs(); keep(); }]] : [])]); });
      const keep = () => { clearTimeout(t); savedEl.textContent = "Saving..."; syncBook(); t = setTimeout(() => { NX.setData("sheet-doc", { cells, fmt, widths, file, sheets: book, cur: sheetI }); savedEl.textContent = "Saved on this PC"; }, 500); };
      const setCell = (k, v) => { if (v === "" || v == null) delete cells[k]; else cells[k] = v; };
      const commit = () => { if (!editing) return; editing = false; setCell(name(sel[0], sel[1]), inp.value); const ed = grid.querySelector(".sh-edit"); if (ed) ed.remove(); paint(); keep(); };
      const go = (c, r, extend) => { commit(); if (extend) { if (!anchor) anchor = [...sel]; } else anchor = null; sel = [Math.max(0, Math.min(COLS - 1, c)), Math.max(0, Math.min(ROWS - 1, r))]; mark(); };
      function edit(start) { editing = true; const el = td(sel[0], sel[1]), rr = el.getBoundingClientRect(), gr = grid.getBoundingClientRect(); const box = document.createElement("input"); box.className = "sh-edit"; box.spellcheck = false;
        box.style.left = rr.left - gr.left + grid.scrollLeft + "px"; box.style.top = rr.top - gr.top + grid.scrollTop + "px"; box.style.width = Math.max(rr.width, 120) + "px"; box.style.height = rr.height + "px";
        box.value = start != null ? start : cells[name(sel[0], sel[1])] || ""; inp.value = box.value; grid.appendChild(box); box.focus(); box.setSelectionRange(box.value.length, box.value.length);
        box.oninput = () => (inp.value = box.value);
        box.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); inp.value = box.value; commit(); go(sel[0], sel[1] + (e.shiftKey ? -1 : 1)); grid.focus(); } else if (e.key === "Tab") { e.preventDefault(); inp.value = box.value; commit(); go(sel[0] + (e.shiftKey ? -1 : 1), sel[1]); grid.focus(); } else if (e.key === "Escape") { editing = false; box.remove(); mark(); grid.focus(); } e.stopPropagation(); };
        box.onblur = () => { if (editing) { inp.value = box.value; commit(); } }; }
      // a tap on the cell that is already picked starts typing in it (phones and tablets have no keys to start with)
      grid.addEventListener("pointerdown", (e) => { const el = e.target.closest("td"); if (e.pointerType === "touch" && el && !editing && +el.dataset.c === sel[0] && +el.dataset.r === sel[1] && !anchor) { e.preventDefault(); setTimeout(() => edit(), 0); } });
      grid.addEventListener("mousedown", (e) => { const el = e.target.closest("td"); if (!el || e.target.closest(".sh-edit")) return; e.preventDefault(); grid.focus(); go(+el.dataset.c, +el.dataset.r, e.shiftKey);
        const mv = (ev) => { const o = ev.target.closest && ev.target.closest("td"); if (o) { if (!anchor) anchor = [+el.dataset.c, +el.dataset.r]; sel = [+o.dataset.c, +o.dataset.r]; mark(); } }, up = () => { grid.removeEventListener("mouseover", mv); removeEventListener("mouseup", up); };
        grid.addEventListener("mouseover", mv); addEventListener("mouseup", up); });
      // rows and columns: insert, delete and sort from the right-click menu on a header (formulas that point at moved cells follow them)
      const shiftRefs = (fn) => { for (const k of Object.keys(cells)) { const v = cells[k]; if (typeof v === "string" && v.startsWith("=")) cells[k] = "=" + v.slice(1).replace(/(^|[^A-Za-z0-9_"])([A-Za-z])(\d{1,3})(?![A-Za-z0-9_(])/g, (m, pre, L2, n) => { const r = fn(LET.indexOf(L2.toUpperCase()), +n - 1); return r ? pre + name(r[0], r[1]) : pre + "#REF!"; }); } };
      const remap = (fn) => { const nc = {}, nf = {}; for (const k of Object.keys(cells)) { const p2 = parseRef(k), r = p2 && fn(p2[0], p2[1]); if (r && r[0] < COLS && r[1] < ROWS) nc[name(r[0], r[1])] = cells[k]; } for (const k of Object.keys(fmt)) { const p2 = parseRef(k), r = p2 && fn(p2[0], p2[1]); if (r && r[0] < COLS && r[1] < ROWS) nf[name(r[0], r[1])] = fmt[k]; } cells = nc; fmt = nf; shiftRefs(fn); paint(); keep(); };
      const rowsOp = (r0, n) => remap((c, r) => (n > 0 ? [c, r >= r0 ? r + n : r] : r >= r0 && r < r0 - n ? null : [c, r >= r0 - n ? r + n : r]));
      const colsOp = (c0, n) => remap((c, r) => (n > 0 ? [c >= c0 ? c + n : c, r] : c >= c0 && c < c0 - n ? null : [c >= c0 - n ? c + n : c, r]));
      function sortBy(col, down) { commit(); let last = -1; Object.keys(cells).forEach((k) => { const p2 = parseRef(k); if (p2) last = Math.max(last, p2[1]); }); if (last < 1) return;
        const head = Object.keys(fmt).some((k) => /^[A-Z]1$/.test(k) && fmt[k].b) || (typeof get(col, 0) === "string" && typeof get(col, 1) === "number"); const from = head ? 1 : 0;
        const rows = []; for (let r = from; r <= last; r++) { const row = {}, rf = {}; for (let c = 0; c < COLS; c++) { const k = name(c, r); if (k in cells) row[c] = cells[k]; if (k in fmt) rf[c] = fmt[k]; } rows.push({ row, rf, key: get(col, r) }); }
        rows.sort((a, b) => { const x = a.key, y = b.key, ex = x === "" || x == null, ey = y === "" || y == null; if (ex !== ey) return ex ? 1 : -1; const d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" }); return down ? -d : d; });
        rows.forEach((o, k) => { const r = from + k; for (let c = 0; c < COLS; c++) { const key = name(c, r); if (c in o.row) cells[key] = o.row[c]; else delete cells[key]; if (c in o.rf) fmt[key] = o.rf[c]; else delete fmt[key]; } }); paint(); keep(); NX.toast("Sorted by column " + LET[col] + (head ? ", under the header row." : ".")); }
      grid.addEventListener("contextmenu", (e) => { const th = e.target.closest("th"), cell = e.target.closest("td"); if (!th && !cell) return; e.preventDefault();
        const col = th && th.dataset.hc != null ? +th.dataset.hc : cell ? +cell.dataset.c : null, row = th && th.dataset.hc == null && !th.classList.contains("sh-corner") ? +th.textContent - 1 : cell ? +cell.dataset.r : null;
        const M = [];
        if (row != null && !isNaN(row)) M.push(["Insert a row above", () => rowsOp(row, 1)], ["Insert a row below", () => rowsOp(row + 1, 1)], ["Delete row " + (row + 1), () => rowsOp(row, -1)]);
        if (col != null) { if (M.length) M.push(["", null]); M.push(["Insert a column left", () => colsOp(col, 1)], ["Insert a column right", () => colsOp(col + 1, 1)], ["Delete column " + LET[col], () => colsOp(col, -1)], ["", null], ["Sort A to Z by " + LET[col], () => sortBy(col, false)], ["Sort Z to A by " + LET[col], () => sortBy(col, true)]); }
        NX.menu(e.clientX, e.clientY, M); });
      // drag the right edge of a column letter to make the column wider or narrower
      grid.addEventListener("pointerdown", (e) => { const th = e.target.closest("th[data-hc]"); if (!th) return; const r = th.getBoundingClientRect(); if (e.clientX < r.right - 6) return; e.preventDefault(); e.stopPropagation();
        const c = +th.dataset.hc, x0 = e.clientX, w0 = r.width; const mv = (ev) => { widths[c] = Math.max(40, Math.min(600, Math.round(w0 + ev.clientX - x0))); th.style.width = th.style.minWidth = widths[c] + "px"; }, up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); keep(); };
        addEventListener("pointermove", mv); addEventListener("pointerup", up); }, true);
      grid.addEventListener("dblclick", (e) => { if (e.target.closest("td")) edit(); });
      grid.addEventListener("keydown", (e) => { if (editing) return; const k = e.key, ctl = e.ctrlKey || e.metaKey;
        const mv = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k];
        if (mv) { e.preventDefault(); go(sel[0] + mv[0], sel[1] + mv[1], e.shiftKey); return; }
        if (k === "Enter") { e.preventDefault(); if (e.shiftKey) go(sel[0], sel[1] - 1); else edit(); return; } if (k === "Tab") { e.preventDefault(); go(sel[0] + (e.shiftKey ? -1 : 1), sel[1]); return; }
        if (k === "F2") { e.preventDefault(); edit(); return; }
        if (k === "Delete" || k === "Backspace") { e.preventDefault(); const [c0, r0, c1, r1] = range(); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) delete cells[name(c, r)]; paint(); keep(); return; }
        if (ctl && k.toLowerCase() === "b") { e.preventDefault(); body.querySelector("[data-f=b]").click(); return; }
        if (ctl && k.toLowerCase() === "i") { e.preventDefault(); body.querySelector("[data-f=i]").click(); return; }
        if (ctl && k.toLowerCase() === "c") { e.preventDefault(); const [c0, r0, c1, r1] = range(), rows = []; for (let r = r0; r <= r1; r++) { const row = []; for (let c = c0; c <= c1; c++) row.push(show(get(c, r), (fmt[name(c, r)] || {}).nf)); rows.push(row.join("\t")); } navigator.clipboard && navigator.clipboard.writeText(rows.join("\n")).catch(() => {}); NX.toast("Copied."); return; }
        if (ctl && k.toLowerCase() === "v") { e.preventDefault(); navigator.clipboard && navigator.clipboard.readText().then((s) => { s.replace(/\r/g, "").split("\n").filter((l, n, A) => l || n < A.length - 1).forEach((line, dr) => line.split("\t").forEach((v, dc) => { const c = sel[0] + dc, r = sel[1] + dr; if (c < COLS && r < ROWS) setCell(name(c, r), v); })); paint(); keep(); }).catch(() => NX.toast("Couldn't paste here.")); return; }
        if (ctl && k.toLowerCase() === "a") { e.preventDefault(); anchor = [0, 0]; sel = [COLS - 1, ROWS - 1]; mark(); return; }
        if (k.length === 1 && !ctl && !e.altKey) { e.preventDefault(); edit(k); } });
      inp.addEventListener("focus", () => { editing = true; });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit(); go(sel[0], sel[1] + 1); grid.focus(); } if (e.key === "Escape") { editing = false; mark(); grid.focus(); } });
      inp.addEventListener("blur", () => { if (editing && !grid.querySelector(".sh-edit")) commit(); });
      const eachSel = (fn) => { const [c0, r0, c1, r1] = range(); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const k = name(c, r); fmt[k] = fmt[k] || {}; fn(fmt[k]); if (!Object.values(fmt[k]).some(Boolean)) delete fmt[k]; } paint(); keep(); };
      body.querySelector(".sh-file").addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.f === "b") return eachSel((f) => (f.b = !(fmt[name(sel[0], sel[1])] || {}).b));
        if (b.dataset.f === "i") return eachSel((f) => (f.i = !(fmt[name(sel[0], sel[1])] || {}).i));
        if (b.dataset.f === "nofill") return eachSel((f) => delete f.bg);
        const a = b.dataset.a;
        if (a === "new") { if (Object.keys(cells).length && !(await NX.ask(body, { title: "Start a new sheet?", text: "What's here goes away unless you saved it as CSV.", ok: "New sheet" }))) return;
          NX.templateGallery(body, "sheets", (d) => { cells = d ? Object.assign({}, d.cells) : {}; fmt = d ? JSON.parse(JSON.stringify(d.fmt || {})) : {}; widths = d ? { 0: 150 } : {}; file = null; sel = [0, 0]; anchor = null; resetBook(); paint(); keep(); body.querySelector(".sh-name").textContent = ""; grid.focus(); }); }
        if (a === "save" && file && !e.shiftKey) { b.dataset.again = "1"; }
        if (a === "save") { let nm = b.dataset.again && file ? NX.fs.base(file) : await NX.ask(body, { title: "Save as CSV in Documents", input: true, value: file ? NX.fs.base(file) : "Sheet.csv", ok: "Save" }); if (!nm) return; nm = String(nm).trim().replace(/[\\/:*?"<>|]/g, "") || "Sheet.csv"; if (!/\.csv$/i.test(nm)) nm += ".csv";
          let mr = -1, mc = -1; Object.keys(cells).forEach((k) => { const p2 = parseRef(k); if (p2) { mc = Math.max(mc, p2[0]); mr = Math.max(mr, p2[1]); } });
          const q = (v) => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v); const lines = []; for (let r = 0; r <= mr; r++) { const row = []; for (let c = 0; c <= mc; c++) row.push(q(show(get(c, r)) === "" ? "" : String(cells[name(c, r)] || "").startsWith("=") ? show(get(c, r)) : String(cells[name(c, r)] || ""))); lines.push(row.join(",")); }
          try { const p2 = b.dataset.again && file ? file : NX.fs.join(await NX.folder("Documents"), nm); delete b.dataset.again; await NX.fs.write(p2, lines.join("\n")); file = p2; keep(); body.querySelector(".sh-name").textContent = nm; NX.toast(/[\\/]Documents[\\/][^\\/]+$/.test(p2) ? "Saved in Documents as " + nm + "." : "Saved " + nm + "."); } catch (er) { NX.toast(er.message || "It couldn't be saved."); } }
        if (a === "open") { let L = []; try { L = await NX.docFiles(/\.(csv|tsv|xlsx)$/i); } catch (er) { L = []; } if (!L.length) { NX.toast("There are no spreadsheets (CSV or Excel) in Documents, Desktop or Downloads yet."); return; } const r = b.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, L.slice(0, 15).map((x) => [x.where && x.where !== "Documents" ? x.name + " (" + x.where + ")" : x.name, () => openPath(x.path), "file"])); }
      });
      body.querySelector("[data-f=nf]").onchange = (e) => eachSel((f) => (f.nf = e.target.value || undefined));
      body.querySelector("[data-f=al]").onchange = (e) => eachSel((f) => (f.al = e.target.value || undefined));
      const fill = body.querySelector(".sh-fill input"); fill.oninput = () => body.querySelector(".sh-fill span").style.background = fill.value; fill.onchange = () => eachSel((f) => (f.bg = fill.value));
      function csvRows(s) { const rows = []; let row = [], v = "", q = false; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (q) { if (ch === '"' && s[i + 1] === '"') { v += '"'; i++; } else if (ch === '"') q = false; else v += ch; } else if (ch === '"') q = true; else if (ch === "," || ch === "\t") { row.push(v); v = ""; } else if (ch === "\n") { row.push(v); rows.push(row); row = []; v = ""; } else if (ch !== "\r") v += ch; } if (v || row.length) { row.push(v); rows.push(row); } return rows; }
      async function openPath(p2) { try { const xl = /\.xlsx$/i.test(p2); const R = xl ? await NX.xlsxRows(new Uint8Array(await (await fetch(await NX.fs.url(p2))).arrayBuffer())) : csvRows(await NX.fs.read(p2)); cells = {}; fmt = {}; widths = {}; resetBook(); R.forEach((row, r) => row.forEach((v, c) => { if (r < ROWS && c < COLS && v !== "") cells[name(c, r)] = v; })); file = xl ? null : p2; sel = [0, 0]; anchor = null; paint(); keep(); body.querySelector(".sh-name").textContent = NX.fs.base(p2); win.el.querySelector(".wt-name").textContent = NX.fs.base(p2) + " - Nebulux Sheets"; } catch (er) { NX.toast(er.message || "That file couldn't be opened."); } }
      win.onopts = (o) => { if (o && o.file) openPath(o.file); }; if (opts && opts.file) openPath(opts.file);
      // charts: the picked cells as bars, a line or a pie; words in the first column (or row) become the labels
      const PALETTE = ["#7c5cff", "#38bdf8", "#f472b6", "#34d399", "#fbbf24", "#fb7185", "#a78bfa", "#2dd4bf"];
      function chartData() { const [c0, r0, c1, r1] = range(); const labels = [], series = [];
        const isText = (c, r) => typeof get(c, r) === "string" && get(c, r) !== "";
        const labCol = isText(c0, r0 + (isText(c0 + 1, r0) ? 1 : 0)) && c1 > c0, headRow = isText(c1, r0) && r1 > r0;
        const fc = labCol ? c0 + 1 : c0, fr = headRow ? r0 + 1 : r0;
        for (let c = fc; c <= c1; c++) { const vals = []; for (let r = fr; r <= r1; r++) { const v = get(c, r); vals.push(typeof v === "number" ? v : 0); } series.push({ name: headRow ? show(get(c, r0)) : "Column " + LET[c], vals }); }
        for (let r = fr; r <= r1; r++) labels.push(labCol ? show(get(c0, r)) : String(r + 1));
        return { labels, series: series.filter((x) => x.vals.some((v) => v)) }; }
      function chartSVG(kind, d) { const W = 560, H = 300, P = { l: 48, r: 14, t: 16, b: 46 }, iw = W - P.l - P.r, ih = H - P.t - P.b;
        if (!d.series.length) return `<p class="sh-chnone">Pick some cells with numbers first.</p>`;
        if (kind === "pie") { const vals = d.series[0].vals.map((v) => Math.max(0, v)), tot = vals.reduce((a, b) => a + b, 0) || 1; let a0 = -Math.PI / 2, out = ""; const cx = 150, cy = H / 2, rr = 120;
          vals.forEach((v, k) => { const a1 = a0 + (v / tot) * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0; if (v > 0) out += vals.filter((x) => x > 0).length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="${PALETTE[k % 8]}"/>` : `<path d="M${cx} ${cy} L${cx + rr * Math.cos(a0)} ${cy + rr * Math.sin(a0)} A${rr} ${rr} 0 ${big} 1 ${cx + rr * Math.cos(a1)} ${cy + rr * Math.sin(a1)} Z" fill="${PALETTE[k % 8]}" stroke="#fff" stroke-width="2"/>`; a0 = a1; });
          const leg = d.labels.map((l, k) => `<g transform="translate(310 ${30 + k * 24})"><rect width="14" height="14" rx="3" fill="${PALETTE[k % 8]}"/><text x="22" y="12">${NX.esc(l)} (${Math.round((vals[k] / tot) * 100)}%)</text></g>`).slice(0, 10).join("");
          return `<svg viewBox="0 0 ${W} ${H}" class="sh-chsvg">${out}${leg}</svg>`; }
        const all = d.series.flatMap((x) => x.vals), max = Math.max(0, ...all), min = Math.min(0, ...all), span = max - min || 1, y = (v) => P.t + ih - ((v - min) / span) * ih, n = d.labels.length;
        const ticks = Array.from({ length: 5 }, (_, k) => min + (span * k) / 4); let g = ticks.map((t2) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(t2)}" y2="${y(t2)}" class="sh-grid-l"/><text x="${P.l - 6}" y="${y(t2) + 4}" text-anchor="end">${+t2.toPrecision(3)}</text>`).join("");
        const step = iw / Math.max(1, n); g += d.labels.map((l, k) => `<text x="${P.l + step * k + step / 2}" y="${H - P.b + 18}" text-anchor="middle">${NX.esc(String(l).slice(0, 10))}</text>`).join("");
        if (kind === "bar") { const bw = (step * 0.7) / d.series.length; d.series.forEach((sr, si) => sr.vals.forEach((v, k) => { const x = P.l + step * k + step * 0.15 + bw * si; g += `<rect x="${x}" y="${Math.min(y(v), y(0))}" width="${Math.max(1, bw - 2)}" height="${Math.abs(y(v) - y(0))}" rx="3" fill="${PALETTE[si % 8]}"/>`; })); }
        else d.series.forEach((sr, si) => { const pts = sr.vals.map((v, k) => `${P.l + step * k + step / 2},${y(v)}`).join(" "); g += `<polyline points="${pts}" fill="none" stroke="${PALETTE[si % 8]}" stroke-width="3" stroke-linejoin="round"/>` + sr.vals.map((v, k) => `<circle cx="${P.l + step * k + step / 2}" cy="${y(v)}" r="4" fill="${PALETTE[si % 8]}"/>`).join(""); });
        const leg = d.series.length > 1 ? d.series.map((sr, si) => `<tspan fill="${PALETTE[si % 8]}">${NX.esc(sr.name)}   </tspan>`).join("") : "";
        return `<svg viewBox="0 0 ${W} ${H}" class="sh-chsvg">${g}<text x="${P.l}" y="${H - 6}">${leg}</text></svg>`; }
      function openChart() { const old = body.querySelector(".sh-chart"); if (old) old.remove(); const d = chartData(); let kind = "bar";
        const box = document.createElement("div"); box.className = "sh-chart"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Chart");
        const drawC = () => { box.innerHTML = `<div class="sh-chhead"><div class="seg">${[["bar", "Bars"], ["line", "Line"], ["pie", "Pie"]].map(([k, n]) => `<button data-ck="${k}" class="${kind === k ? "on" : ""}">${n}</button>`).join("")}</div><span class="sh-sp"></span><button class="btn sm" data-ck="save">Save as picture</button><button class="wv-b" data-ck="x" aria-label="Close chart">${NX.icon("close", 14)}</button></div>${chartSVG(kind, d)}`; };
        box.addEventListener("click", async (e) => { const b = e.target.closest("[data-ck]"); if (!b) return; const k = b.dataset.ck; if (k === "x") return box.remove();
          if (k === "save") { const svg = box.querySelector("svg"); if (!svg) return; const xml = new XMLSerializer().serializeToString(svg).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg" style="background:#fff;font:12px Segoe UI,Arial,sans-serif"'), img = new Image(); img.onload = () => { const cv = document.createElement("canvas"); cv.width = 1120; cv.height = 600; const g2 = cv.getContext("2d"); g2.fillStyle = "#fff"; g2.fillRect(0, 0, cv.width, cv.height); g2.drawImage(img, 0, 0, cv.width, cv.height); cv.toBlob(async (blob) => { try { const r = await NX.fs.upload(await NX.folder("Pictures"), "Chart.png", blob); NX.toast("Saved in Pictures as " + r.name + "."); } catch (er) { NX.toast(er.message); } }, "image/png"); }; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml); return; }
          kind = k; drawC(); });
        drawC(); body.appendChild(box); win.chart = { kind: () => kind, data: () => d, svg: () => box.innerHTML }; }
      body.querySelector("[data-a=chart]").addEventListener("click", (e) => { e.stopPropagation(); openChart(); });
      body.querySelector("[data-a=hl]").addEventListener("click", (e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, [["Greater than...", () => addRule("gt")], ["Less than...", () => addRule("lt")], ["Text that contains...", () => addRule("has")], ["Color scale (low to high)", () => addRule("scale")], ["", null], ["Clear highlights here", () => { const [c0, r0, c1, r1] = range(); rules = rules.filter((u) => !(u.range[0] <= c1 && u.range[2] >= c0 && u.range[1] <= r1 && u.range[3] >= r0)); paint(); keep(); }], ["Clear all highlights", () => { rules = []; paint(); keep(); }]]); });
      win.sheets = { addRuleNow: (type, v) => { const [c0, r0, c1, r1] = range(); rules.push({ range: [c0, r0, c1, r1], type, v, color: type === "lt" ? "#fecaca" : "#bbf7d0" }); paint(); }, bg: (k) => { const p2 = parseRef(k); return td(p2[0], p2[1]).style.background; }, book: () => { syncBook(); return book; }, goSheet: (k) => goSheet(k), fill: (c0, r0, c1, r1, tc, tr) => fillTo(c0, r0, c1, r1, tc, tr), set: (k, v) => { setCell(k, v); paint(); }, value: (k) => { cache.clear(); const p2 = parseRef(k); return show(get(p2[0], p2[1]), (fmt[k] || {}).nf); }, cells: () => cells, select: (c, r, c2, r2) => { anchor = [c, r]; sel = [c2 == null ? c : c2, r2 == null ? r : r2]; mark(); }, status: () => sumEl.textContent };
      body.querySelector(".sh-name").textContent = file ? NX.fs.base(file) : "";
      drawTabs(); paint(); setTimeout(() => grid.focus(), 50);
    },
  };
  // .csv files open in Sheets from File Explorer
  const of0 = NX.openFile; if (of0) NX.openFile = (e, list) => (e && !e.dir && /\.(csv|tsv)$/i.test(e.name || "") ? NX.open("sheets", { file: e.path }) : of0(e, list));
  const ow0 = NX.openWith; if (ow0) NX.openWith = (e, list) => { const O = ow0(e, list); if (!e.dir && /\.(csv|tsv|txt)$/i.test(e.name)) O.unshift(["Nebulux Sheets", () => NX.open("sheets", { file: e.path }), "sheets"]); return O; };
})();

// ---------- Nebulux Slides: presentations with themes and layouts, shown full screen ----------
(function () {
  const THEMES = {
    nebula: { name: "Nebula", bg: "radial-gradient(120% 90% at 20% 10%,#4c1d95,#1e1b4b 55%,#0b0820)", fg: "#f5f3ff", ac: "#c4b5fd" },
    paper: { name: "Paper", bg: "#ffffff", fg: "#1f2937", ac: "#7c3aed" },
    ocean: { name: "Ocean", bg: "linear-gradient(160deg,#0ea5e9,#1e3a8a)", fg: "#f0f9ff", ac: "#bae6fd" },
    sunset: { name: "Sunset", bg: "linear-gradient(160deg,#f97316,#db2777 60%,#7c3aed)", fg: "#fff7ed", ac: "#fde68a" },
    forest: { name: "Forest", bg: "linear-gradient(160deg,#14532d,#052e16)", fg: "#ecfdf5", ac: "#86efac" },
    slate: { name: "Slate", bg: "#0f172a", fg: "#e2e8f0", ac: "#38bdf8" },
  };
  const LAYOUTS = { title: "Title", content: "Title and text", section: "Section", blank: "Just a title" };
  const blank = (layout) => ({ layout: layout || "content", title: "", body: "", notes: "" });
  const esc = (s) => NX.esc(s || "");
  // a slide as HTML (the same for the editor, the thumbnails and presenting)
  const slideHTML = (s, th, edit) => { const ce = edit ? ' contenteditable="true" spellcheck="true"' : "";
    const bodyHTML = (s.body || "").split("\n").filter((l) => l.trim()).map((l) => `<li>${esc(l.replace(/^\s*[-*]\s*/, ""))}</li>`).join("");
    const pic = /^data:image\/(png|jpe?g|gif|webp);base64,/.test(s.img || "") ? s.img : "";
    return `<div class="sl-slide sl-l-${s.layout}${pic ? " sl-haspic" : ""}" style="background:${th.bg};color:${th.fg};--ac:${th.ac}">${pic ? `<img class="sl-pic" src="${pic}" alt="">` : ""}
      <h1 class="sl-title" data-k="title"${ce} data-ph="${s.layout === "title" ? "Your title" : "Slide title"}">${esc(s.title)}</h1>
      ${s.layout === "title" ? `<p class="sl-sub" data-k="body"${ce} data-ph="A line about it">${esc(s.body)}</p>` : s.layout === "content" ? (edit ? `<div class="sl-body" data-k="body"${ce} data-ph="One point on each line">${esc(s.body).replace(/\n/g, "<br>")}</div>` : `<ul class="sl-body">${bodyHTML}</ul>`) : s.layout === "section" ? `<span class="sl-bar"></span>` : ""}</div>`; };
  NX.apps.slides = { name: "Nebulux Slides", icon: "slides", builtIn: true, category: "Productivity", rating: "4.7", size: "1 MB", w: 1080, h: 680, minW: 420, minH: 400,
    desc: "Make presentations with themes and layouts, then show them full screen. Saves by itself and saves to Documents.",
    open(body, win, opts) {
      body.classList.add("sld");
      const saved = NX.data("slides-doc", null);
      let deck = (saved && Array.isArray(saved.slides) && saved.slides.length ? saved : null) || { theme: "nebula", slides: [{ layout: "title", title: "", body: "", notes: "" }] }, cur = 0, t = 0;
      body.innerHTML = `<div class="sl-top"><button class="btn sm" data-a="newdeck">New</button><button class="btn sm" data-a="add">New slide</button><button class="btn sm" data-a="dup">Copy slide</button><button class="btn sm" data-a="del">Delete</button><button class="btn sm" data-a="pic">Picture</button><button class="btn sm" data-a="nopic" hidden>Take picture off</button><input type="file" accept="image/*" class="sl-file" hidden><span class="sl-sep"></span>
        <select class="sl-sel" data-s="layout" aria-label="Layout">${Object.entries(LAYOUTS).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select>
        <select class="sl-sel" data-s="tr" aria-label="Transition"><option value="fade">Fade</option><option value="slide">Slide in</option><option value="zoom">Zoom</option><option value="none">No transition</option></select>
        <select class="sl-sel" data-s="theme" aria-label="Theme">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select>
        <span class="sl-sp"></span><button class="btn sm" data-a="save">Save to Documents</button><button class="btn sm" data-a="open">Open</button><button class="btn sm" data-a="print">Print or PDF</button><button class="btn sm primary" data-a="play">Present</button></div>
        <div class="sl-main"><div class="sl-list" role="listbox" aria-label="Slides"></div><div class="sl-edit"><div class="sl-stage"></div><textarea class="sl-notes" placeholder="Notes for you (only you see them while presenting)" aria-label="Speaker notes"></textarea></div></div>`;
      const list = body.querySelector(".sl-list"), stage = body.querySelector(".sl-stage"), notes = body.querySelector(".sl-notes");
      const th = () => THEMES[deck.theme] || THEMES.nebula;
      const keep = () => { clearTimeout(t); t = setTimeout(() => NX.setData("slides-doc", deck), 400); };
      function thumbs() { list.innerHTML = deck.slides.map((s, k) => `<button class="sl-th${k === cur ? " on" : ""}" data-k="${k}" draggable="true" role="option" aria-selected="${k === cur}" aria-label="Slide ${k + 1}"><i>${k + 1}</i><span class="sl-mini">${slideHTML(s, th(), false)}</span></button>`).join(""); }
      function draw() { cur = Math.max(0, Math.min(deck.slides.length - 1, cur)); const s = deck.slides[cur]; stage.innerHTML = slideHTML(s, th(), true); notes.value = s.notes || "";
        body.querySelector("[data-s=layout]").value = s.layout; body.querySelector("[data-s=theme]").value = deck.theme; body.querySelector("[data-s=tr]").value = deck.tr || "fade"; body.querySelector("[data-a=del]").disabled = deck.slides.length < 2; body.querySelector("[data-a=nopic]").hidden = !s.img; thumbs(); fit(); }
      const fit = () => { const w = stage.clientWidth, h = stage.clientHeight; const k = Math.min(w / 960, h / 540); const sl = stage.querySelector(".sl-slide"); if (sl) sl.style.transform = `translate(-50%, -50%) scale(${k})`; stage.style.setProperty("--k", k); };
      new ResizeObserver(fit).observe(stage);
      stage.addEventListener("input", (e) => { const el = e.target.closest("[data-k]"); if (!el) return; const s = deck.slides[cur]; s[el.dataset.k] = el.dataset.k === "body" && s.layout === "content" ? el.innerText.replace(/\n{3,}/g, "\n\n") : el.innerText.replace(/\n/g, " "); keep(); clearTimeout(stage.tt); stage.tt = setTimeout(thumbs, 300); });
      stage.addEventListener("keydown", (e) => { const el = e.target.closest("[data-k=title]"); if (el && e.key === "Enter") { e.preventDefault(); const b = stage.querySelector("[data-k=body]"); if (b) b.focus(); } });
      stage.addEventListener("paste", (e) => { e.preventDefault(); document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain")); });
      notes.oninput = () => { deck.slides[cur].notes = notes.value; keep(); };
      list.addEventListener("click", (e) => { const b = e.target.closest(".sl-th"); if (!b) return; cur = +b.dataset.k; draw(); });
      // drag a slide in the list to move it
      let dragK = -1; list.addEventListener("dragstart", (e) => { const b = e.target.closest(".sl-th"); if (b) { dragK = +b.dataset.k; e.dataTransfer.effectAllowed = "move"; } });
      list.addEventListener("dragover", (e) => e.preventDefault()); list.addEventListener("drop", (e) => { e.preventDefault(); const b = e.target.closest(".sl-th"); if (!b || dragK < 0) return; const to = +b.dataset.k, [m] = deck.slides.splice(dragK, 1); deck.slides.splice(to, 0, m); cur = to; dragK = -1; keep(); draw(); });
      list.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); cur += e.key === "ArrowDown" ? 1 : -1; draw(); const b = list.querySelector(`[data-k="${Math.max(0, Math.min(deck.slides.length - 1, cur))}"]`); if (b) b.focus(); } if (e.key === "Delete" && deck.slides.length > 1) body.querySelector("[data-a=del]").click(); });
      body.querySelector("[data-s=layout]").onchange = (e) => { deck.slides[cur].layout = e.target.value; keep(); draw(); };
      body.querySelector("[data-s=theme]").onchange = (e) => { deck.theme = e.target.value; keep(); draw(); };
      body.querySelector("[data-s=tr]").onchange = (e) => { deck.tr = e.target.value; keep(); };
      body.querySelector(".sl-top").addEventListener("click", async (e) => { const b = e.target.closest("[data-a]"); if (!b || b.disabled) return; const a = b.dataset.a;
        if (a === "newdeck") { const used = deck.slides.length > 1 || deck.slides[0].title || deck.slides[0].body; if (used && !(await NX.ask(body, { title: "Start a new presentation?", text: "What's here goes away unless you saved it to Documents.", ok: "New presentation" }))) return;
          NX.templateGallery(body, "slides", (d) => { deck = d ? JSON.parse(JSON.stringify(d)) : { theme: "nebula", slides: [{ layout: "title", title: "", body: "", notes: "" }] }; cur = 0; keep(); draw(); }); return; }
        if (a === "add") { deck.slides.splice(cur + 1, 0, blank("content")); cur++; keep(); draw(); setTimeout(() => { const ti = stage.querySelector("[data-k=title]"); if (ti) ti.focus(); }, 30); }
        if (a === "dup") { deck.slides.splice(cur + 1, 0, JSON.parse(JSON.stringify(deck.slides[cur]))); cur++; keep(); draw(); }
        if (a === "del" && deck.slides.length > 1) { deck.slides.splice(cur, 1); keep(); draw(); }
        if (a === "play") present(cur);
        if (a === "print") { // every slide on its own page (landscape), for paper or a PDF
          const css = [...document.styleSheets].map((sh) => { try { return [...sh.cssRules].map((r) => r.cssText).filter((t) => /\.sl-/.test(t)).join("\n"); } catch (er) { return ""; } }).join("\n");
          const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;width:0;height:0;border:0;left:-9999px"; document.body.appendChild(fr);
          fr.contentDocument.open(); fr.contentDocument.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${NX.esc(deck.slides[0].title || "Presentation")}</title>${/.sl-slide/.test(css) ? "" : [...document.querySelectorAll("link[rel=stylesheet]")].map((l) => `<link rel="stylesheet" href="${NX.esc(l.href)}">`).join("")}<style>${css}@page{size:landscape;margin:0}body{margin:0}.pg{width:100vw;height:100vh;display:grid;place-items:center;page-break-after:always;overflow:hidden}.pg .sl-slide{transform:scale(1);-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${deck.slides.map((sl) => `<div class="pg">${slideHTML(sl, th(), false)}</div>`).join("")}</body></html>`); fr.contentDocument.close();
          setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (er) { NX.toast("Printing isn't available here."); } setTimeout(() => fr.remove(), 2000); }, 400); }
        if (a === "pic") body.querySelector(".sl-file").click();
        if (a === "nopic") { delete deck.slides[cur].img; keep(); draw(); }
        if (a === "save") { let nm = await NX.ask(body, { title: "Save in Documents", input: true, value: (deck.slides[0].title || "Presentation").slice(0, 40) + ".slides", ok: "Save" }); if (!nm) return; nm = String(nm).trim().replace(/[\\/:*?"<>|]/g, "") || "Presentation"; if (!/\.slides$/i.test(nm)) nm += ".slides";
          try { await NX.fs.write(NX.fs.join(await NX.folder("Documents"), nm), JSON.stringify(deck)); NX.toast("Saved in Documents as " + nm + "."); } catch (er) { NX.toast(er.message || "It couldn't be saved."); } }
        if (a === "open") { let L = []; try { L = await NX.docFiles(/\.(slides|pptx)$/i); } catch (er) { L = []; } if (!L.length) { NX.toast("There are no presentations in Documents, Desktop or Downloads yet."); return; } const r = b.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, L.slice(0, 15).map((x) => [x.where && x.where !== "Documents" ? x.name + " (" + x.where + ")" : x.name, () => openPath(x.path), "slides"])); }
      });
      body.querySelector(".sl-file").onchange = (e) => { const fl = e.target.files[0]; e.target.value = ""; if (!fl) return; if (fl.size > 3e6) { NX.toast("That picture is too big. Pick one under 3 MB."); return; } const r = new FileReader(); r.onload = () => { deck.slides[cur].img = r.result; keep(); draw(); }; r.readAsDataURL(fl); };
      async function openPath(p) { try { const d = /\.pptx$/i.test(p) ? { slides: await NX.pptxSlides(new Uint8Array(await (await fetch(await NX.fs.url(p))).arrayBuffer())) } : JSON.parse(await NX.fs.read(p)); if (!d || !Array.isArray(d.slides) || !d.slides.length) throw new Error("That isn't a presentation."); deck = { theme: THEMES[d.theme] ? d.theme : "nebula", tr: ["fade", "slide", "zoom", "none"].includes(d.tr) ? d.tr : "fade", slides: d.slides.map((s) => ({ layout: LAYOUTS[s.layout] ? s.layout : "content", title: String(s.title || ""), body: String(s.body || ""), notes: String(s.notes || ""), ...(/^data:image\//.test(s.img || "") ? { img: s.img } : {}) })) }; cur = 0; keep(); draw(); win.el.querySelector(".wt-name").textContent = NX.fs.base(p) + " - Nebulux Slides"; } catch (er) { NX.toast(er.message || "That presentation couldn't be opened."); } }
      // presenting: full screen, one slide at a time; arrows, Space and clicks move on, Escape stops
      function present(from) {
        const ov = document.createElement("div"); ov.className = "sl-show"; ov.tabIndex = 0; let k = from;
        const show = () => { const s = deck.slides[k]; ov.innerHTML = `<div class="sl-showstage">${slideHTML(s, th(), false)}</div><div class="sl-showbar"><span>${k + 1} / ${deck.slides.length}</span>${s.notes ? `<span class="sl-shownotes">${esc(s.notes)}</span>` : ""}<button class="btn sm" data-x>End show</button></div>`; const sl = ov.querySelector(".sl-slide"), kk = Math.min(innerWidth / 960, innerHeight / 540); sl.style.transform = `translate(-50%, -50%) scale(${kk})`; sl.style.setProperty("--kk", kk); const tr = deck.tr || "fade"; if (tr !== "none") sl.classList.add("sl-tr-" + tr); };
        const end = () => { removeEventListener("keydown", key, true); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); ov.remove(); cur = k; draw(); };
        const key = (e) => { if (!document.body.contains(ov)) return; if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); e.stopPropagation(); if (k < deck.slides.length - 1) { k++; show(); } else end(); }
          else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); e.stopPropagation(); if (k > 0) { k--; show(); } } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); } else if (e.key === "Home") { k = 0; show(); } else if (e.key === "End") { k = deck.slides.length - 1; show(); } };
        ov.addEventListener("click", (e) => { if (e.target.closest("[data-x]")) return end(); if (e.target.closest(".sl-showbar")) return; if (k < deck.slides.length - 1) { k++; show(); } else end(); });
        document.body.appendChild(ov); show(); addEventListener("keydown", key, true); ov.focus(); if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
        addEventListener("resize", () => document.body.contains(ov) && show());
        win.slideShow = { at: () => k, end, next: () => key({ key: "ArrowRight", preventDefault() {}, stopPropagation() {} }) };
      }
      win.onopts = (o) => { if (o && o.file) openPath(o.file); }; if (opts && opts.file) openPath(opts.file);
      win.slides = { deck: () => deck, cur: () => cur, pick: (k) => { cur = k; draw(); }, setPic: (d) => { deck.slides[cur].img = d; keep(); draw(); } };
      draw(); setTimeout(() => { const ti = stage.querySelector("[data-k=title]"); if (ti && !deck.slides[0].title) ti.focus(); }, 60);
    },
  };
  const of0 = NX.openFile; if (of0) NX.openFile = (e, list) => (e && !e.dir && /\.slides$/i.test(e.name || "") ? NX.open("slides", { file: e.path }) : of0(e, list));
})();

// ---------- Default apps (Settings > Apps): which app opens text files, web pages, Word files and CSV files ----------
(function () {
  const KINDS = [["txt", "Text files (.txt, .md)", /.(txt|md|log)$/i, [["notepad", "Notepad"], ["write", "Nebulux Write"]], "notepad"],
    ["html", "Web pages (.html)", /.html?$/i, [["write", "Nebulux Write"], ["notepad", "Notepad"]], "write"],
    ["doc", "Word files (.doc)", /.doc$/i, [["write", "Nebulux Write"], ["notepad", "Notepad"]], "write"],
    ["csv", "Spreadsheets (.csv)", /.(csv|tsv)$/i, [["sheets", "Nebulux Sheets"], ["notepad", "Notepad"]], "sheets"]];
  const pick = (k) => { const d = NX.data("default-apps", {}), K = KINDS.find((x) => x[0] === k); return d[k] && K[3].some((o) => o[0] === d[k]) ? d[k] : K[4]; };
  NX.defaultApp = (name) => { const K = KINDS.find((x) => x[2].test(name || "")); return K ? pick(K[0]) : null; };
  NX.defaultAppsHTML = (row) => `<h3>Default apps</h3><div class="s-card">${KINDS.map(([k, t, , opts]) => row("apps", t, "Opens with", `<select class="s-sel" data-defapp="${k}" aria-label="${t}">${opts.filter(([id]) => NX.apps[id]).map(([id, n]) => `<option value="${id}"${pick(k) === id ? " selected" : ""}>${n}</option>`).join("")}</select>`)).join("")}</div>`;
  document.addEventListener("change", (e) => { const sel = e.target.closest && e.target.closest("select[data-defapp]"); if (!sel) return; const d = Object.assign({}, NX.data("default-apps", {})); d[sel.dataset.defapp] = sel.value; NX.setData("default-apps", d); NX.toast("Saved. " + sel.options[sel.selectedIndex].text + " opens these files now."); });
  const remember = (e) => { const rf = NX.data("recent-files", []).filter((x) => x.path !== e.path); rf.unshift({ name: e.name, path: e.path, kind: e.kind || "text", at: Date.now() }); NX.setData("recent-files", rf.slice(0, 8)); };
  const of0 = NX.openFile; if (of0) NX.openFile = (e, list) => { if (e && !e.dir) { const app = NX.defaultApp(e.name); if (app && NX.apps[app]) { remember(e); if (app === "notepad") return NX.open("notepad", { file: e.path }); return NX.open(app, { file: e.path }); } } return of0(e, list); };
})();

// ---------- Nebulux Code: a code editor with colors, tabs, line numbers and Run (web pages and JavaScript) ----------
(function () {
  const LANG = (n) => (/\.html?$/i.test(n) ? "html" : /\.css$/i.test(n) ? "css" : /\.(js|mjs|cjs)$/i.test(n) ? "js" : /\.json$/i.test(n) ? "json" : /\.py$/i.test(n) ? "py" : /\.md$/i.test(n) ? "md" : "txt");
  const KW = { js: "await|async|break|case|catch|class|const|continue|default|delete|do|else|export|extends|finally|for|function|if|import|in|instanceof|let|new|of|return|super|switch|this|throw|try|typeof|var|void|while|yield|true|false|null|undefined",
    py: "and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|print|raise|return|True|try|while|with|yield" };
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // colors for code: one pass with a combined pattern, so strings and comments win over keywords inside them
  function color(src, lang) {
    if (lang === "html") return esc(src).replace(/(&lt;!--[\s\S]*?--&gt;)|(&lt;\/?)([a-zA-Z][\w-]*)([^&]*?)(\/?&gt;)/g, (m, com, open, tag, attrs, close) => com ? `<i class="c-com">${com}</i>` : `<i class="c-tag">${open}${tag}</i>${attrs.replace(/([\w-:]+)(=)("[^"]*"|'[^']*')/g, '<i class="c-attr">$1</i>$2<i class="c-str">$3</i>')}<i class="c-tag">${close}</i>`);
    if (lang === "css") return esc(src).replace(/(\/\*[\s\S]*?\*\/)|("[^"]*"|'[^']*')|(#[0-9a-fA-F]{3,8}\b)|([\w-]+)(\s*:)|(-?\d*\.?\d+)(px|em|rem|%|vh|vw|s|ms|deg)?/g, (m, com, str, hex, prop, colon, num, unit) => com ? `<i class="c-com">${com}</i>` : str ? `<i class="c-str">${str}</i>` : hex ? `<i class="c-num">${hex}</i>` : prop ? `<i class="c-attr">${prop}</i>${colon}` : num ? `<i class="c-num">${num}${unit || ""}</i>` : m);
    if (lang === "js" || lang === "json" || lang === "py") {
      const kw = KW[lang === "json" ? "js" : lang], cm = lang === "py" ? "#[^\\n]*" : "\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/";
      const re = new RegExp(`(${cm})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(${kw})\\b|\\b(\\d+(?:\\.\\d+)?)\\b|\\b([A-Za-z_$][\\w$]*)(?=\\s*\\()`, "g");
      let out = "", last = 0; src.replace(re, (m, com, str, k, num, fn, at) => { out += esc(src.slice(last, at)); out += com ? `<i class="c-com">${esc(com)}</i>` : str ? `<i class="c-str">${esc(str)}</i>` : k ? `<i class="c-kw">${k}</i>` : num ? `<i class="c-num">${num}</i>` : `<i class="c-fn">${esc(fn)}</i>`; last = at + m.length; return m; });
      return out + esc(src.slice(last)); }
    if (lang === "md") return esc(src).replace(/^(#{1,6} .*)$/gm, '<i class="c-kw">$1</i>').replace(/(\*\*[^*]+\*\*)/g, '<i class="c-fn">$1</i>').replace(/(`[^`]+`)/g, '<i class="c-str">$1</i>');
    return esc(src);
  }
  NX.codeColor = color;
  const STARTER = `<!DOCTYPE html>\n<html>\n<head>\n  <title>My page</title>\n  <style>\n    body { font-family: sans-serif; background: #0f172a; color: #e2e8f0; display: grid; place-items: center; height: 100vh; margin: 0; }\n    button { font-size: 18px; padding: 10px 18px; border-radius: 10px; border: 0; background: #7c5cff; color: white; }\n  </style>\n</head>\n<body>\n  <div>\n    <h1>Hello from Nebulux Code</h1>\n    <button id="b">Click me</button> <span id="n">0</span>\n  </div>\n  <script>\n    let count = 0;\n    document.getElementById("b").onclick = () => {\n      count++;\n      document.getElementById("n").textContent = count;\n      console.log("clicked", count);\n    };\n  </script>\n</body>\n</html>\n`;
  NX.apps.code = { name: "Nebulux Code", icon: "code", builtIn: true, category: "Developer tools", rating: "4.8", size: "1 MB", w: 1100, h: 700, minW: 420, minH: 380,
    desc: "Write web pages, JavaScript, Python and more with colors, tabs and line numbers. Run shows your page live, with its console.",
    open(body, win, opts) {
      body.classList.add("cd");
      const saved = NX.data("code-tabs", null);
      let tabs = (saved && Array.isArray(saved.tabs) && saved.tabs.length ? saved.tabs : [{ name: "index.html", path: null, text: STARTER, dirty: false }]), cur = Math.min((saved && saved.cur) || 0, tabs.length - 1), t = 0;
      body.innerHTML = `<div class="cd-top"><div class="cd-tabs" role="tablist"></div><button class="wv-b" data-a="newtab" title="New file" aria-label="New file">${NX.icon("plus", 14)}</button><span class="cd-sp"></span><button class="btn sm" data-a="open">Open</button><button class="btn sm" data-a="save">Save</button><button class="btn sm primary" data-a="run">Run</button></div>
        <div class="cd-main"><div class="cd-ed"><div class="cd-gut" aria-hidden="true"></div><div class="cd-wrap"><pre class="cd-hl" aria-hidden="true"></pre><textarea class="cd-ta" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Code"></textarea></div></div>
        <div class="cd-run" hidden><div class="cd-runbar"><b>Preview</b><span class="cd-sp"></span><button class="wv-b" data-a="rerun" title="Run again" aria-label="Run again">${NX.icon("reload", 14)}</button><button class="wv-b" data-a="closerun" aria-label="Close preview">${NX.icon("close", 14)}</button></div><iframe class="cd-frame" sandbox="allow-scripts allow-modals" title="Preview"></iframe><div class="cd-con" aria-live="polite"></div></div></div>
        <div class="cd-status"><span class="cd-pos">Ln 1, Col 1</span><span class="cd-lang"></span><span class="cd-saved"></span></div>`;
      const ta = body.querySelector(".cd-ta"), hl = body.querySelector(".cd-hl"), gut = body.querySelector(".cd-gut"), tabsEl = body.querySelector(".cd-tabs"), run = body.querySelector(".cd-run"), frame = body.querySelector(".cd-frame"), con = body.querySelector(".cd-con");
      const T = () => tabs[cur];
      const keep = () => { clearTimeout(t); t = setTimeout(() => NX.setData("code-tabs", { tabs: tabs.map((x) => ({ name: x.name, path: x.path, text: x.text.length < 400000 ? x.text : "", dirty: x.dirty })), cur }), 500); };
      function paint() { const tx = ta.value, lang = LANG(T().name); hl.innerHTML = color(tx, lang) + "\n"; const n = tx.split("\n").length; let g = ""; for (let k = 1; k <= n; k++) g += k + "\n"; gut.textContent = g; body.querySelector(".cd-lang").textContent = { html: "HTML", css: "CSS", js: "JavaScript", json: "JSON", py: "Python", md: "Markdown", txt: "Plain text" }[lang]; sync(); }
      const sync = () => { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; gut.scrollTop = ta.scrollTop; };
      const pos = () => { const before = ta.value.slice(0, ta.selectionStart).split("\n"); body.querySelector(".cd-pos").textContent = "Ln " + before.length + ", Col " + (before[before.length - 1].length + 1); };
      function drawTabs() { tabsEl.innerHTML = tabs.map((x, k) => `<button class="cd-tab${k === cur ? " on" : ""}" data-k="${k}" role="tab" aria-selected="${k === cur}">${NX.esc(x.name)}${x.dirty ? '<i class="cd-dot"></i>' : ""}<span class="cd-x" data-x="${k}" aria-label="Close ${NX.esc(x.name)}">${NX.icon("close", 10)}</span></button>`).join(""); body.querySelector(".cd-saved").textContent = T().path ? NX.fs.base(T().path) + (T().dirty ? " - not saved" : " - saved") : T().dirty ? "Not saved to a file yet" : ""; }
      function show() { ta.value = T().text; paint(); drawTabs(); pos(); }
      ta.addEventListener("input", () => { T().text = ta.value; if (!T().dirty) { T().dirty = true; drawTabs(); } paint(); keep(); pos(); });
      ta.addEventListener("scroll", sync); ta.addEventListener("click", pos); ta.addEventListener("keyup", pos);
      // keys like a code editor: Tab indents (Shift + Tab takes it back), Enter keeps the indent, brackets close themselves, Ctrl + S saves, Ctrl + Enter runs
      const PAIRS = { "(": ")", "[": "]", "{": "}", '"': '"', "'": "'", "`": "`" };
      ta.addEventListener("keydown", (e) => {
        const v = ta.value, a = ta.selectionStart, b = ta.selectionEnd, put = (txt, ca, cb) => { ta.setRangeText(txt, a, b, "end"); if (ca != null) ta.setSelectionRange(ca, cb == null ? ca : cb); ta.dispatchEvent(new Event("input")); };
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); body.querySelector("[data-a=save]").click(); return; }
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); doRun(); return; }
        if ((e.ctrlKey || e.metaKey) && e.key === "/") { e.preventDefault(); const ls = v.lastIndexOf("\n", a - 1) + 1, le = v.indexOf("\n", b), end = le < 0 ? v.length : le, lines = v.slice(ls, end).split("\n"), mark = LANG(T().name) === "py" ? "# " : LANG(T().name) === "html" ? null : "// "; if (!mark) return; const all = lines.every((l) => l.trim().startsWith(mark.trim())); const out = lines.map((l) => (all ? l.replace(mark.trim() + " ", "").replace(mark.trim(), "") : mark + l)).join("\n"); ta.setRangeText(out, ls, end, "select"); ta.dispatchEvent(new Event("input")); return; }
        if (e.key === "Tab") { e.preventDefault(); if (a === b && !e.shiftKey) return put("  ", a + 2); const ls = v.lastIndexOf("\n", a - 1) + 1, le = v.indexOf("\n", b), end = le < 0 ? v.length : le; const lines = v.slice(ls, end).split("\n").map((l) => (e.shiftKey ? l.replace(/^ {1,2}/, "") : "  " + l)).join("\n"); ta.setRangeText(lines, ls, end, "select"); ta.dispatchEvent(new Event("input")); return; }
        if (e.key === "Enter") { e.preventDefault(); const ls = v.lastIndexOf("\n", a - 1) + 1, ind = (v.slice(ls, a).match(/^\s*/) || [""])[0], prev = v[a - 1], next = v[a]; const more = /[{[(:]$/.test(v.slice(ls, a).trimEnd()) ? "  " : ""; if (more && PAIRS[prev] === next) return put("\n" + ind + more + "\n" + ind, a + 1 + ind.length + more.length); return put("\n" + ind + more, a + 1 + ind.length + more.length); }
        if (PAIRS[e.key] && !e.ctrlKey && !e.metaKey) { if ((e.key === '"' || e.key === "'" || e.key === "`") && v[a] === e.key && a === b) { e.preventDefault(); ta.setSelectionRange(a + 1, a + 1); return; } e.preventDefault(); const sel = v.slice(a, b); return put(e.key + sel + PAIRS[e.key], a + 1, a + 1 + sel.length); }
        if ([")", "]", "}"].includes(e.key) && v[a] === e.key && a === b) { e.preventDefault(); ta.setSelectionRange(a + 1, a + 1); }
      });
      // Run: web pages show live (their console shows underneath); JavaScript runs in a blank page and its console.log shows
      function doRun() {
        const lang = LANG(T().name); let html;
        const bridge = `<script>(function(){const send=(k,a)=>parent.postMessage({nxcode:1,k,t:[...a].map(x=>{try{return typeof x==="object"?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(" ")},"*");["log","info","warn","error"].forEach(k=>{const o=console[k];console[k]=function(){send(k,arguments);o.apply(console,arguments)}});addEventListener("error",e=>send("error",[e.message+" (line "+e.lineno+")"]));})();<\/script>`;
        if (lang === "html") html = /<head[^>]*>/i.test(ta.value) ? ta.value.replace(/<head[^>]*>/i, (m) => m + bridge) : bridge + ta.value;
        else if (lang === "js") html = `<!DOCTYPE html><html><body style="font-family:sans-serif;color:#94a3b8;background:#0b0f19">${bridge}<script>${ta.value.replace(/<\/script/gi, "<\\/script")}<\/script></body></html>`;
        else if (lang === "css") html = `<!DOCTYPE html><html><head>${bridge}<style>${ta.value}</style></head><body><h1>Heading</h1><p>A paragraph with a <a href="#">link</a>.</p><button>Button</button></body></html>`;
        else { NX.toast("Run works for web pages (.html), JavaScript (.js) and CSS."); return; }
        con.innerHTML = ""; run.hidden = false; frame.srcdoc = html; body.classList.add("cd-split");
      }
      const onMsg = (e) => { if (e.source !== frame.contentWindow || !e.data || !e.data.nxcode) return; const d = document.createElement("div"); d.className = "cd-ln " + e.data.k; d.textContent = e.data.t; con.appendChild(d); while (con.children.length > 300) con.firstChild.remove(); con.scrollTop = con.scrollHeight; };
      addEventListener("message", onMsg);
      const cl = win.onclose; win.onclose = () => { removeEventListener("message", onMsg); if (cl) cl(); };
      async function openPath(p) { try { const text = await NX.fs.read(p); const ex = tabs.findIndex((x) => x.path === p); if (ex >= 0) cur = ex; else { tabs.push({ name: NX.fs.base(p), path: p, text, dirty: false }); cur = tabs.length - 1; } keep(); show(); } catch (er) { NX.toast(er.message || "That file couldn't be opened."); } }
      body.querySelector(".cd-top").addEventListener("click", async (e) => {
        const x = e.target.closest("[data-x]"); if (x) { e.stopPropagation(); const k = +x.dataset.x; if (tabs[k].dirty && !(await NX.ask(body, { title: "Close " + tabs[k].name + "?", text: "It has changes that aren't saved.", ok: "Close it" }))) return; tabs.splice(k, 1); if (!tabs.length) tabs.push({ name: "untitled.js", path: null, text: "", dirty: false }); cur = Math.min(cur, tabs.length - 1); keep(); show(); return; }
        const tb = e.target.closest(".cd-tab"); if (tb) { cur = +tb.dataset.k; keep(); show(); ta.focus(); return; }
        const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a;
        if (a === "newtab") { const n = await NX.ask(body, { title: "New file", input: true, value: "script.js", ok: "Make it" }); if (!n) return; tabs.push({ name: String(n).trim() || "untitled.js", path: null, text: "", dirty: false }); cur = tabs.length - 1; keep(); show(); ta.focus(); }
        if (a === "run") doRun();
        if (a === "save") { let p = T().path; if (!p) { const n = await NX.ask(body, { title: "Save in Documents", input: true, value: T().name, ok: "Save" }); if (!n) return; p = NX.fs.join(await NX.folder("Documents"), String(n).trim().replace(/[\\/:*?"<>|]/g, "") || T().name); }
          try { await NX.fs.write(p, ta.value); T().path = p; T().name = NX.fs.base(p); T().dirty = false; keep(); drawTabs(); paint(); NX.toast("Saved " + T().name + "."); } catch (er) { NX.toast(er.message || "It couldn't be saved."); } }
        if (a === "open") { const L = await NX.docFiles(/\.(html?|css|js|mjs|json|py|md|txt)$/i); if (!L.length) { NX.toast("There are no code files in Documents, Desktop or Downloads yet."); return; } const r = b.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, L.slice(0, 20).map((x2) => [x2.where !== "Documents" ? x2.name + " (" + x2.where + ")" : x2.name, () => openPath(x2.path), "code"])); }
      });
      body.querySelector(".cd-runbar").addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (!b) return; if (b.dataset.a === "rerun") doRun(); if (b.dataset.a === "closerun") { run.hidden = true; body.classList.remove("cd-split"); frame.srcdoc = ""; } });
      win.onopts = (o) => { if (o && o.file) openPath(o.file); }; if (opts && opts.file) openPath(opts.file);
      win.code = { ta, run: doRun, tabs: () => tabs, cur: () => cur, hl: () => hl.innerHTML, console: () => con.innerText, type: (s2) => { ta.focus(); ta.setRangeText(s2, ta.selectionStart, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input")); } };
      show(); setTimeout(() => ta.focus(), 50);
    },
  };
  const ow0 = NX.openWith; if (ow0) NX.openWith = (e, list) => { const O = ow0(e, list); if (!e.dir && /\.(html?|css|js|mjs|cjs|json|py|md|txt)$/i.test(e.name)) O.push(["Nebulux Code", () => NX.open("code", { file: e.path }), "code"]); return O; };
  const of0 = NX.openFile; if (of0) NX.openFile = (e, list) => (e && !e.dir && /\.(css|js|mjs|cjs|json|py)$/i.test(e.name || "") ? NX.open("code", { file: e.path }) : of0(e, list));
})();

// ---------- Nebulux Clips: trim a video (start and end on a timeline), change its speed or sound, and save the clip ----------
(function () {
  const fmtT = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60), r = s - m * 60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1); };
  NX.apps.clips = { name: "Nebulux Clips", icon: "clips", builtIn: true, category: "Photo & video", rating: "4.6", size: "1 MB", w: 980, h: 660, minW: 380, minH: 420,
    desc: "Trim your videos: pick where the clip starts and ends, make it faster or slower, take the sound off, and save it to Videos.",
    open(body, win, opts) {
      body.classList.add("clp");
      body.innerHTML = `<div class="clp-top"><button class="btn sm" data-a="open">Open a video</button><span class="clp-name"></span><span class="clp-sp"></span><button class="btn sm primary" data-a="save" disabled>Save clip</button></div>
        <div class="clp-stage"><video class="clp-v" playsinline></video><div class="clp-empty">${NX.icon("clips", 64)}<b>Open a video to start</b><small>Videos from your Videos folder, Camera and screen recordings work.</small></div></div>
        <div class="clp-tl" hidden><div class="clp-bar"><div class="clp-sel"></div><div class="clp-play"></div><input type="range" class="clp-a" min="0" max="1000" value="0" aria-label="Clip starts at"><input type="range" class="clp-b" min="0" max="1000" value="1000" aria-label="Clip ends at"></div>
          <div class="clp-row"><button class="btn sm" data-a="play">Play the clip</button><button class="btn sm" data-a="frame" title="Save the picture you see as a photo">Save frame</button><span class="clp-times"></span><span class="clp-sp"></span><label>Speed <select class="clp-speed"><option value="0.5">Half</option><option value="1" selected>Normal</option><option value="1.5">1.5x</option><option value="2">2x</option></select></label><label class="clp-mute"><input type="checkbox"> No sound</label></div>
          <div class="clp-prog" hidden><i></i><span></span></div></div>`;
      const v = body.querySelector(".clp-v"), tl = body.querySelector(".clp-tl"), a = body.querySelector(".clp-a"), bR = body.querySelector(".clp-b"), selEl = body.querySelector(".clp-sel"), ph = body.querySelector(".clp-play"), times = body.querySelector(".clp-times"), speed = body.querySelector(".clp-speed"), mute = body.querySelector(".clp-mute input"), prog = body.querySelector(".clp-prog");
      let src = null, dur = 0, busy = false, url = null;
      const tA = () => (+a.value / 1000) * dur, tB = () => (+bR.value / 1000) * dur;
      function drawSel() { if (+a.value > +bR.value - 5) { if (document.activeElement === a) a.value = +bR.value - 5; else bR.value = +a.value + 5; } selEl.style.left = a.value / 10 + "%"; selEl.style.width = (bR.value - a.value) / 10 + "%"; const len = (tB() - tA()) / +speed.value; times.textContent = fmtT(tA()) + " to " + fmtT(tB()) + "  -  clip " + fmtT(len); }
      a.oninput = () => { drawSel(); if (dur) v.currentTime = tA(); }; bR.oninput = () => { drawSel(); if (dur) v.currentTime = tB(); }; speed.onchange = () => { v.playbackRate = +speed.value; drawSel(); };
      v.addEventListener("timeupdate", () => { if (dur) ph.style.left = (v.currentTime / dur) * 100 + "%"; if (!busy && !v.paused && v.currentTime >= tB()) { v.pause(); v.currentTime = tA(); } });
      async function load(path, name) {
        try { if (url) URL.revokeObjectURL(url); const s2 = NX.native ? NX.rawURL(path) : await NX.fs.url(path); url = null; src = { path, name }; v.src = s2; v.muted = false;
          await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error("This video can't be played here.")); });
          dur = isFinite(v.duration) ? v.duration : 0;
          if (!dur) { v.currentTime = 1e9; await new Promise((ok) => setTimeout(ok, 400)); dur = isFinite(v.duration) ? v.duration : 0; v.currentTime = 0; } // some recordings only know their length after a seek
          a.value = 0; bR.value = 1000; body.querySelector(".clp-empty").hidden = true; tl.hidden = false; body.querySelector("[data-a=save]").disabled = !dur; body.querySelector(".clp-name").textContent = name; win.el.querySelector(".wt-name").textContent = name + " - Nebulux Clips"; drawSel();
        } catch (e) { NX.toast(e.message || "That video couldn't be opened."); }
      }
      // saving: the picked part plays (out of sight) while it is recorded into a new .webm in Videos
      async function save() {
        if (!dur || busy) return; if (!v.captureStream && !v.mozCaptureStream) { NX.toast("Saving clips isn't available here."); return; }
        busy = true; prog.hidden = false; const bar = prog.querySelector("i"), lab = prog.querySelector("span"); body.querySelector("[data-a=save]").disabled = true;
        try {
          v.pause(); v.currentTime = tA(); await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 800); }); v.playbackRate = +speed.value; v.muted = false;
          const st = (v.captureStream || v.mozCaptureStream).call(v); if (mute.checked) st.getAudioTracks().forEach((t2) => st.removeTrack(t2));
          const type = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x)) || "";
          const rec = new MediaRecorder(st, type ? { mimeType: type } : undefined), parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
          const done = new Promise((ok) => (rec.onstop = ok)); const vol = v.volume; v.volume = mute.checked ? 0 : vol;
          rec.start(250); await v.play().catch(() => {});
          await new Promise((ok) => { const tick = () => { const p = Math.min(1, (v.currentTime - tA()) / Math.max(0.1, tB() - tA())); bar.style.width = p * 100 + "%"; lab.textContent = "Saving " + Math.round(p * 100) + "%"; if (v.currentTime >= tB() || v.ended || !busy) return ok(); requestAnimationFrame(tick); }; tick(); });
          v.pause(); rec.stop(); await done; v.volume = vol;
          const blob = new Blob(parts, { type: "video/webm" }), nm = "Clip of " + src.name.replace(/\.[^.]+$/, "") + ".webm", r = await NX.fs.upload(await NX.folder("Videos"), nm, blob);
          NX.toast("Saved in Videos as " + r.name + "."); NX.filesChanged && NX.filesChanged(); win.lastClip = { name: r.name, size: blob.size };
        } catch (e) { NX.toast(e.message || "The clip couldn't be saved."); }
        busy = false; prog.hidden = true; body.querySelector("[data-a=save]").disabled = false; v.playbackRate = +speed.value;
      }
      body.addEventListener("click", async (e) => { const b = e.target.closest("[data-a]"); if (!b) return; const k = b.dataset.a;
        if (k === "open") { let L = []; for (const f of ["Videos", "Pictures", "Downloads", "Desktop"]) { try { (await NX.fs.list(await NX.folder(f))).entries.forEach((x) => { if (!x.dir && (x.kind === "video" || /\.(webm|mp4|mov|mkv)$/i.test(x.name))) L.push(Object.assign({ where: f }, x)); }); } catch (er) { /* skip */ } }
          if (!L.length) { NX.toast("There are no videos yet. Record one with Camera, or put one in Videos."); return; } const r = b.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, L.slice(0, 20).map((x) => [x.where !== "Videos" ? x.name + " (" + x.where + ")" : x.name, () => load(x.path, x.name), "fvideo"])); }
        if (k === "play") { if (!dur) return; v.currentTime = tA(); v.playbackRate = +speed.value; v.muted = mute.checked; v.play().catch(() => {}); }
        if (k === "frame" && dur && v.videoWidth) { v.pause(); const cv = document.createElement("canvas"); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext("2d").drawImage(v, 0, 0); cv.toBlob(async (blob) => { try { const r = await NX.fs.upload(await NX.folder("Pictures"), src.name.replace(/.[^.]+$/, "") + " at " + fmtT(v.currentTime).replace(/[:.]/g, "-") + ".png", blob); NX.toast("Saved in Pictures as " + r.name + "."); win.lastFrame = r.name; } catch (er) { NX.toast(er.message); } }, "image/png"); }
        if (k === "save") save(); });
      const cl = win.onclose; win.onclose = () => { busy = false; v.pause(); v.removeAttribute("src"); v.load(); if (cl) cl(); };
      win.onopts = (o) => { if (o && o.path) load(o.path, NX.fs.base(o.path)); }; if (opts && opts.path) load(opts.path, NX.fs.base(opts.path));
      win.clips = { load, setRange: (x, y) => { a.value = x; bR.value = y; drawSel(); }, times: () => times.textContent, dur: () => dur, save };
    },
  };
  // videos can be trimmed from File Explorer (Open with) and from Media Player's right-click
  const ow0 = NX.openWith; if (ow0) NX.openWith = (e, list) => { const O = ow0(e, list); if (!e.dir && (e.kind === "video" || /\.(webm|mp4|mov)$/i.test(e.name))) O.push(["Nebulux Clips (trim)", () => NX.open("clips", { path: e.path }), "clips"]); return O; };
})();

// ---------- Nebulux Notes: folders, notes with checklists and formatting, pinned notes, search ----------
(function () {
  const when = (t) => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { month: "short", day: "numeric" }); };
  NX.apps.notebook = { name: "Nebulux Notes", icon: "notebook", builtIn: true, category: "Productivity", rating: "4.8", size: "1 MB", w: 1000, h: 640, minW: 380, minH: 400,
    desc: "Notes in folders, with checklists, headings and lists. Pin the important ones, and search them all. Saves as you type.",
    open(body, win) {
      body.classList.add("nb");
      let D = NX.data("notebook", null) || { folders: [{ id: "f0", name: "Notes" }], notes: [{ id: "n" + Date.now().toString(36), folder: "f0", html: "<h2>Welcome to Notes</h2><p>Write anything here. It saves by itself.</p><ul class=\"nb-check\"><li>Press the checklist button to make a list like this</li><li class=\"done\">Click the circle to tick a line off</li></ul>", pinned: true, t: Date.now() }] };
      let fsel = "all", cur = D.notes[0] ? D.notes[0].id : null, q = "", t = 0;
      body.innerHTML = `<aside class="nb-side"><div class="nb-sh"><b>Folders</b><button class="wv-b" data-a="newf" title="New folder" aria-label="New folder">${NX.icon("plus", 14)}</button></div><div class="nb-folders"></div></aside>
        <section class="nb-listp"><div class="nb-lh"><label class="nb-q">${NX.icon("search", 14)}<input placeholder="Search notes" aria-label="Search notes"></label><button class="wv-b" data-a="new" title="New note" aria-label="New note">${NX.icon("plus", 16)}</button></div><div class="nb-list" role="listbox" aria-label="Notes"></div></section>
        <section class="nb-ed"><div class="nb-bar"><button class="wr-b" data-c="formatBlock" data-v="h2" title="Heading" aria-label="Heading"><b>H</b></button><button class="wr-b" data-c="bold" title="Bold" aria-label="Bold"><b>B</b></button><button class="wr-b" data-c="italic" title="Italic" aria-label="Italic"><i>I</i></button><button class="wr-b" data-c="insertUnorderedList" title="Bullets" aria-label="Bullets">&#8226;</button><button class="wr-b nb-ck" data-c="check" title="Checklist" aria-label="Checklist"><span></span></button><span class="nb-sp"></span><button class="wv-b" data-a="pin" title="Pin" aria-label="Pin this note">${NX.icon("pin", 16)}</button><button class="wv-b" data-a="towrite" title="Open in Nebulux Write" aria-label="Open in Nebulux Write">${NX.icon("write", 16)}</button><button class="wv-b" data-a="move" title="Move to a folder" aria-label="Move to a folder">${NX.icon("folder", 16)}</button><button class="wv-b" data-a="del" title="Delete note" aria-label="Delete note">${NX.icon("trash", 16)}</button></div>
        <div class="nb-when"></div><article class="nb-page" contenteditable="true" spellcheck="true" aria-label="Note"></article></section>`;
      const list = body.querySelector(".nb-list"), page = body.querySelector(".nb-page"), folders = body.querySelector(".nb-folders");
      const save = () => { clearTimeout(t); t = setTimeout(() => NX.setData("notebook", D), 400); };
      const title = (n) => { const d = document.createElement("textarea"); d.innerHTML = n.html.replace(/<(br|\/p|\/h\d|\/li|\/div|\/blockquote)[^>]*>/gi, "\n").replace(/<[^>]+>/g, ""); const lines = d.value.split("\n").map((x) => x.trim()).filter(Boolean); return { t: lines[0] || "New note", s: lines.slice(1).join(" ").slice(0, 80) }; };
      const N = () => D.notes.find((n) => n.id === cur);
      function drawFolders() { const cnt = (id) => D.notes.filter((n) => id === "all" || n.folder === id).length;
        folders.innerHTML = [{ id: "all", name: "All notes" }, ...D.folders].map((f) => `<button class="nb-f${fsel === f.id ? " on" : ""}" data-f="${f.id}">${NX.icon(f.id === "all" ? "notebook" : "folder", 16)}<span>${NX.esc(f.name)}</span><small>${cnt(f.id)}</small></button>`).join(""); }
      function drawList() { const ql = q.toLowerCase(); const L = D.notes.filter((n) => (fsel === "all" || n.folder === fsel) && (!ql || n.html.replace(/<[^>]+>/g, " ").toLowerCase().includes(ql))).sort((a, b) => (b.pinned - a.pinned) || b.t - a.t);
        list.innerHTML = L.map((n) => { const x = title(n); return `<button class="nb-n${n.id === cur ? " on" : ""}" data-n="${n.id}" role="option" aria-selected="${n.id === cur}"><b>${n.pinned ? `<i class="nb-pinned">${NX.icon("pin", 12)}</i>` : ""}${NX.esc(x.t)}</b><small><span>${when(n.t)}</span> ${NX.esc(x.s)}</small></button>`; }).join("") || `<p class="nb-empty">${q ? "No notes match." : "No notes here yet. Press + to write one."}</p>`; }
      function drawNote() { const n = N(); body.querySelector(".nb-ed").classList.toggle("none", !n); if (!n) { page.innerHTML = ""; body.querySelector(".nb-when").textContent = ""; return; } page.innerHTML = n.html; body.querySelector(".nb-when").textContent = new Date(n.t).toLocaleString([], { dateStyle: "long", timeStyle: "short" }); body.querySelector("[data-a=pin]").classList.toggle("on", !!n.pinned); }
      const all = () => { drawFolders(); drawList(); drawNote(); };
      page.addEventListener("input", () => { const n = N(); if (!n) return; n.html = page.innerHTML; n.t = Date.now(); save(); clearTimeout(page.tt); page.tt = setTimeout(() => { drawList(); drawFolders(); }, 300); });
      // a click on the circle at the start of a checklist line ticks it off
      page.addEventListener("click", (e) => { const li = e.target.closest(".nb-check > li"); if (!li) return; const r = li.getBoundingClientRect(); if (e.clientX - r.left > 26) return; li.classList.toggle("done"); page.dispatchEvent(new Event("input")); });
      body.querySelector(".nb-bar").addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
      body.querySelector(".nb-bar").addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b) return; const n = N();
        if (b.dataset.c) { page.focus(); if (b.dataset.c === "check") { document.execCommand("insertUnorderedList"); const sel = getSelection(), ul = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement).closest("ul"); if (ul && page.contains(ul)) ul.classList.toggle("nb-check"); } else document.execCommand(b.dataset.c, false, b.dataset.v ? "<" + b.dataset.v + ">" : null); page.dispatchEvent(new Event("input")); return; }
        if (!n) return; const a = b.dataset.a;
        if (a === "pin") { n.pinned = !n.pinned; save(); all(); }
        if (a === "del") { if (!(await NX.ask(body, { title: "Delete this note?", text: "It can't be brought back.", ok: "Delete", danger: true }))) return; D.notes = D.notes.filter((x) => x.id !== n.id); cur = (D.notes.find((x) => fsel === "all" || x.folder === fsel) || {}).id || null; save(); all(); }
        if (a === "towrite") { const html = n.html.replace(/<ul class="nb-check">/g, "<ul>").replace(/<li class="done">/g, "<li><s>").replace(/<s>([^<]*)<\/li>/g, "<s>$1</s></li>"); NX.setData("write-doc", { html, file: null }); if (NX.wins.get("write")) NX.close("write"); setTimeout(() => NX.open("write"), 150); return; }
        if (a === "move") { const r = b.getBoundingClientRect(); NX.menu(r.left, r.bottom + 4, D.folders.map((f) => [f.name, () => { n.folder = f.id; save(); all(); NX.toast("Moved to " + f.name + "."); }, "folder"])); } });
      body.addEventListener("click", async (e) => { const f = e.target.closest("[data-f]"); if (f) { fsel = f.dataset.f; const first = D.notes.filter((n) => fsel === "all" || n.folder === fsel).sort((a, b) => (b.pinned - a.pinned) || b.t - a.t)[0]; cur = first ? first.id : null; all(); return; }
        const nn = e.target.closest("[data-n]"); if (nn) { cur = nn.dataset.n; drawList(); drawNote(); return; }
        const b = e.target.closest("[data-a]"); if (!b || b.closest(".nb-bar")) return;
        if (b.dataset.a === "new") { const n = { id: "n" + Date.now().toString(36), folder: fsel === "all" ? D.folders[0].id : fsel, html: "", pinned: false, t: Date.now() }; D.notes.push(n); cur = n.id; q = ""; body.querySelector(".nb-q input").value = ""; save(); all(); page.focus(); }
        if (b.dataset.a === "newf") { const nm = await NX.ask(body, { title: "New folder", input: true, value: "Folder", ok: "Make it" }); if (!nm) return; const f2 = { id: "f" + Date.now().toString(36), name: String(nm).trim() || "Folder" }; D.folders.push(f2); fsel = f2.id; cur = null; save(); all(); } });
      body.querySelector(".nb-q input").oninput = (e) => { q = e.target.value; drawList(); };
      win.notebook = { data: () => D, page, pick: (id) => { cur = id; all(); } };
      all();
    },
  };
})();

// ---------- Nebulux Vault: passwords kept locked with one master password (encrypted on this PC with AES-GCM) ----------
(function () {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8))), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function keyFrom(pass, salt) { const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]); return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 250000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
  async function seal(key, salt, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj))); return { v: 1, salt: b64(salt), iv: b64(iv), data: b64(ct) }; }
  async function unseal(pass, box) { const salt = unb64(box.salt), key = await keyFrom(pass, salt); const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.iv) }, key, unb64(box.data)); return { key, salt, items: JSON.parse(dec.decode(pt)) }; }
  // a strong password: letters, numbers and (if wanted) symbols, picked with the crypto random source
  function makePass(n, sym) { const A = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789" + (sym ? "!@#$%^&*-_=+?" : ""), r = crypto.getRandomValues(new Uint32Array(n)); let s = ""; for (let i = 0; i < n; i++) s += A[r[i] % A.length]; return s; }
  function strength(p) { let sc = 0; if (p.length >= 8) sc++; if (p.length >= 12) sc++; if (p.length >= 16) sc++; if (/[a-z]/.test(p) && /[A-Z]/.test(p)) sc++; if (/\d/.test(p)) sc++; if (/[^\w]/.test(p)) sc++; return Math.min(4, Math.floor(sc * 4 / 6)); }
  const SW = ["Very weak", "Weak", "Okay", "Strong", "Very strong"];
  NX.apps.vault = { name: "Nebulux Vault", icon: "vault", builtIn: true, category: "Utilities", rating: "4.8", size: "1 MB", w: 900, h: 600, minW: 380, minH: 420,
    desc: "Keep your passwords locked with one master password. Make strong passwords, copy them with a click, and it locks by itself.",
    open(body, win) {
      body.classList.add("vt");
      let S = null, sel = null, q = "", idle = 0;
      const box = () => NX.data("vault-box", null);
      const lock = () => { S = null; sel = null; clearTimeout(idle); drawLock(); };
      const poke = () => { clearTimeout(idle); idle = setTimeout(() => { if (S) { lock(); NX.toast("Nebulux Vault locked itself."); } }, 5 * 60000); };
      const store = async () => { NX.setData("vault-box", await seal(S.key, S.salt, S.items)); };
      function importCsv(text) { const rows = []; let row = [], v = "", q = false; for (let i = 0; i < text.length; i++) { const ch = text[i]; if (q) { if (ch === '"' && text[i + 1] === '"') { v += '"'; i++; } else if (ch === '"') q = false; else v += ch; } else if (ch === '"') q = true; else if (ch === ",") { row.push(v); v = ""; } else if (ch === "\n") { row.push(v); rows.push(row); row = []; v = ""; } else if (ch !== "\r") v += ch; } if (v || row.length) { row.push(v); rows.push(row); }
        const head = (rows.shift() || []).map((h) => h.trim().toLowerCase()), col = (...names) => head.findIndex((h) => names.includes(h));
        const ci = { site: col("name", "title"), url: col("url", "login_uri", "website"), user: col("username", "login_username", "user"), pass: col("password", "login_password"), note: col("note", "notes", "extra") };
        if (ci.pass < 0) throw new Error("That file doesn't have a password column."); let n = 0;
        for (const r of rows) { const pass = r[ci.pass] || ""; if (!pass) continue; let site = (ci.site >= 0 && r[ci.site]) || ""; const url = ci.url >= 0 ? r[ci.url] || "" : ""; if (!site && url) { try { site = new URL(url).hostname.replace(/^www\./, ""); } catch (e) { site = url; } }
          const user = ci.user >= 0 ? r[ci.user] || "" : ""; if (S.items.some((x) => x.site === site && x.user === user && x.pass === pass)) continue;
          S.items.push({ id: "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), site: site || "Imported", user, pass, notes: [url, ci.note >= 0 ? r[ci.note] : ""].filter(Boolean).join("\n"), t: Date.now() }); n++; }
        return n; }
      function drawLock() {
        const has = !!box();
        body.innerHTML = `<div class="vt-lock"><div class="vt-card">${NX.icon("vault", 64)}<h2>${has ? "Nebulux Vault is locked" : "Make your vault"}</h2><p>${has ? "Type your master password to open it." : "Pick a master password. It locks every password you keep here. Write it down somewhere safe: if it's forgotten, nobody can open the vault, not even us."}</p>
          <form class="vt-form"><input type="password" class="vt-p1" placeholder="Master password" autocomplete="off" aria-label="Master password">${has ? "" : `<input type="password" class="vt-p2" placeholder="Type it again" autocomplete="off" aria-label="Type the master password again"><div class="vt-meter"><i></i><span></span></div>`}<p class="vt-err" aria-live="polite"></p><button class="btn primary" type="submit">${has ? "Unlock" : "Make my vault"}</button></form></div></div>`;
        const f = body.querySelector(".vt-form"), p1 = body.querySelector(".vt-p1"), err = body.querySelector(".vt-err");
        if (!has) p1.oninput = () => { const k = strength(p1.value), m = body.querySelector(".vt-meter"); m.querySelector("i").style.width = (k + 1) * 20 + "%"; m.dataset.k = k; m.querySelector("span").textContent = p1.value ? SW[k] : ""; };
        f.onsubmit = async (e) => { e.preventDefault(); err.textContent = ""; const pass = p1.value;
          if (has) { try { S = await unseal(pass, box()); poke(); drawMain(); } catch (er) { err.textContent = "That isn't the master password."; p1.select(); } return; }
          if (pass.length < 8) { err.textContent = "Use at least 8 characters."; return; } if (body.querySelector(".vt-p2").value !== pass) { err.textContent = "The two don't match."; return; }
          const salt = crypto.getRandomValues(new Uint8Array(16)); S = { key: await keyFrom(pass, salt), salt, items: [] }; await store(); poke(); drawMain(); };
        setTimeout(() => p1.focus(), 30);
      }
      function drawMain() {
        body.innerHTML = `<aside class="vt-side"><div class="vt-sh"><label class="vt-q">${NX.icon("search", 14)}<input placeholder="Search" aria-label="Search passwords"></label><button class="wv-b" data-a="add" title="Add a password" aria-label="Add a password">${NX.icon("plus", 16)}</button></div><div class="vt-list" role="listbox" aria-label="Passwords"></div><div class="vt-foot"><button class="btn sm" data-a="gen">Make a password</button><button class="btn sm" data-a="import" title="Passwords exported from Chrome, Edge or Firefox (.csv)">Import</button><button class="btn sm" data-a="lock">${NX.icon("lock", 14)} Lock</button></div></aside><section class="vt-main"></section>`;
        body.querySelector(".vt-q input").oninput = (e) => { q = e.target.value; drawList(); };
        drawList(); drawItem();
      }
      function drawList() { const ql = q.toLowerCase(), L = S.items.filter((x) => !ql || (x.site + " " + x.user).toLowerCase().includes(ql)).sort((a, b) => a.site.localeCompare(b.site));
        body.querySelector(".vt-list").innerHTML = L.map((x) => `<button class="vt-row${x.id === sel ? " on" : ""}" data-id="${x.id}" role="option" aria-selected="${x.id === sel}"><i>${NX.esc((x.site || "?")[0].toUpperCase())}</i><span><b>${NX.esc(x.site)}</b><small>${NX.esc(x.user)}</small></span></button>`).join("") || `<p class="vt-empty">${q ? "Nothing matches." : "No passwords yet. Press + to add one."}</p>`; }
      function drawItem(edit) {
        const m = body.querySelector(".vt-main"), x = S.items.find((i) => i.id === sel);
        if (!x && !edit) { m.innerHTML = `<div class="vt-none">${NX.icon("vault", 56)}<p>${S.items.length} saved. Pick one, or press + to add a password.</p></div>`; return; }
        if (edit) { const it = x || { site: "", user: "", pass: makePass(16, true), notes: "" };
          m.innerHTML = `<form class="vt-edit"><h2>${x ? "Edit" : "Add a password"}</h2><label>Website or app<input name="site" value="${NX.esc(it.site)}" required></label><label>Username or email<input name="user" value="${NX.esc(it.user)}" autocomplete="off"></label><label>Password<span class="vt-pw"><input name="pass" type="text" value="${NX.esc(it.pass)}" autocomplete="off" spellcheck="false"><button type="button" class="btn sm" data-a="regen">New</button></span></label><div class="vt-meter"><i></i><span></span></div><label>Notes<textarea name="notes" rows="3">${NX.esc(it.notes)}</textarea></label><div class="vt-acts">${x ? `<button type="button" class="btn sm danger" data-a="del">Delete</button>` : ""}<span class="vt-sp"></span><button type="button" class="btn sm" data-a="cancel">Cancel</button><button class="btn sm primary" type="submit">Save</button></div></form>`;
          const F = m.querySelector("form"), pin = F.querySelector("[name=pass]"), meter = () => { const k = strength(pin.value), mt = m.querySelector(".vt-meter"); mt.querySelector("i").style.width = (k + 1) * 20 + "%"; mt.dataset.k = k; mt.querySelector("span").textContent = SW[k]; };
          pin.oninput = meter; meter();
          F.onsubmit = async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(F)); if (!String(v.site).trim()) return; if (x) Object.assign(x, v, { t: Date.now() }); else { const n = Object.assign({ id: "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: Date.now() }, v); S.items.push(n); sel = n.id; } await store(); drawList(); drawItem(); NX.toast("Saved in your vault."); };
          setTimeout(() => F.querySelector("[name=site]").focus(), 30); return; }
        const k = strength(x.pass);
        m.innerHTML = `<div class="vt-view"><div class="vt-vh"><i>${NX.esc((x.site || "?")[0].toUpperCase())}</i><h2>${NX.esc(x.site)}</h2><span class="vt-sp"></span><button class="btn sm" data-a="edit">Edit</button></div>
          <div class="vt-f"><span>Username</span><b>${NX.esc(x.user) || "-"}</b><button class="wv-b" data-copy="user" title="Copy" aria-label="Copy the username">${NX.icon("copy", 14)}</button></div>
          <div class="vt-f"><span>Password</span><b class="vt-secret" data-shown="0">${"&#8226;".repeat(Math.min(16, x.pass.length))}</b><button class="wv-b" data-a="show" title="Show" aria-label="Show the password">${NX.icon("eye", 14)}</button><button class="wv-b" data-copy="pass" title="Copy" aria-label="Copy the password">${NX.icon("copy", 14)}</button></div>
          <div class="vt-f"><span>Strength</span><div class="vt-meter" data-k="${k}"><i style="width:${(k + 1) * 20}%"></i><span>${SW[k]}</span></div></div>
          ${x.notes ? `<div class="vt-f wide"><span>Notes</span><p>${NX.esc(x.notes)}</p></div>` : ""}</div>`;
      }
      body.addEventListener("click", async (e) => { if (!S) return; poke(); const r = e.target.closest(".vt-row"); if (r) { sel = r.dataset.id; drawList(); drawItem(); return; }
        const c = e.target.closest("[data-copy]"); if (c) { const x = S.items.find((i) => i.id === sel); if (!x) return; try { await navigator.clipboard.writeText(x[c.dataset.copy]); } catch (er) { /* no clipboard */ } NX.toast(c.dataset.copy === "pass" ? "Password copied. It clears from the clipboard in 30 seconds." : "Username copied."); if (c.dataset.copy === "pass") setTimeout(() => navigator.clipboard && navigator.clipboard.readText().then((t2) => { if (t2 === x.pass) navigator.clipboard.writeText(""); }).catch(() => {}), 30000); return; }
        const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a, x = S.items.find((i) => i.id === sel);
        if (a === "add") { sel = null; drawList(); drawItem(true); }
        if (a === "edit") drawItem(true);
        if (a === "cancel") drawItem();
        if (a === "lock") lock();
        if (a === "regen") { const pin = body.querySelector("[name=pass]"); pin.value = makePass(16, true); pin.dispatchEvent(new Event("input")); }
        if (a === "show") { const s2 = body.querySelector(".vt-secret"); const on = s2.dataset.shown === "1"; s2.dataset.shown = on ? "0" : "1"; s2.textContent = on ? "•".repeat(Math.min(16, x.pass.length)) : x.pass; }
        if (a === "del" && x) { if (!(await NX.ask(body, { title: "Delete " + x.site + "?", text: "This password goes away for good.", ok: "Delete", danger: true }))) return; S.items = S.items.filter((i) => i !== x); sel = null; await store(); drawList(); drawItem(); }
        if (a === "import") { const L = await NX.docFiles(/\.csv$/i); if (!L.length) { NX.toast("Export your passwords from Chrome, Edge or Firefox as a .csv file into Downloads first."); return; } const r = b.getBoundingClientRect();
          NX.menu(r.left, r.top - 8, L.slice(0, 15).map((x2) => [x2.where !== "Documents" ? x2.name + " (" + x2.where + ")" : x2.name, async () => { try { const n = importCsv(await NX.fs.read(x2.path)); await store(); drawList(); drawItem(); NX.toast(n ? "Added " + n + (n === 1 ? " password." : " passwords.") + " You can delete the .csv file now." : "No new passwords in that file."); } catch (er) { NX.toast(er.message || "That file couldn't be read."); } }, "file"])); }
        if (a === "gen") { const p2 = makePass(20, true); try { await navigator.clipboard.writeText(p2); } catch (er) { /* no clipboard */ } NX.toast("A strong password was copied: " + p2.slice(0, 4) + "..."); } });
      body.addEventListener("keydown", poke);
      const cl = win.onclose; win.onclose = () => { clearTimeout(idle); S = null; if (cl) cl(); };
      win.vault = { importCsv: (t2) => importCsv(t2), refresh: async () => { await store(); drawList(); drawItem(); }, unlocked: () => !!S, items: () => (S ? S.items : null), lock, box, makePass, strength };
      drawLock();
    },
  };
})();

// ---------- Live wallpapers (4.8): stars, nebula clouds or an aurora moving over your background ----------
// Drawn at half size and 24 frames a second, and stopped while a window fills the screen, the screen is locked or the
// OS is in the background, so apps don't get slower.
(function () {
  const KINDS = [["off", "Off"], ["stars", "Drifting stars"], ["nebula", "Nebula clouds"], ["aurora", "Aurora"]];
  let cv = null, g = null, raf = 0, last = 0, kind = "off", W = 0, H = 0, stars = [], t0 = performance.now();
  const pick = () => (NX.me && NX.prefs().liveWall) || "off";
  function size() { if (!cv) return; const d = document.getElementById("desktop"); W = Math.max(200, Math.round((d ? d.clientWidth : innerWidth) / 2)); H = Math.max(150, Math.round((d ? d.clientHeight : innerHeight) / 2)); cv.width = W; cv.height = H;
    stars = Array.from({ length: Math.round(W * H / 900) }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() * 0.8 + 0.2, p: Math.random() * 6.28 })); }
  const covered = () => { const lk = document.getElementById("lock"); if (document.hidden || (lk && !lk.hidden)) return true; return !![...document.querySelectorAll(".win")].find((w) => w.classList.contains("max") && !w.classList.contains("min") && !w.hidden && getComputedStyle(w).display !== "none"); };
  function frame(now) {
    raf = requestAnimationFrame(frame); if (now - last < 41 || covered()) return; last = now; const t = (now - t0) / 1000;
    g.clearRect(0, 0, W, H);
    if (kind === "stars") { for (const s of stars) { s.x -= s.z * 0.35; if (s.x < -2) { s.x = W + 2; s.y = Math.random() * H; } const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2 * s.z + s.p)); g.fillStyle = `rgba(255,255,255,${(a * s.z).toFixed(3)})`; g.fillRect(s.x, s.y, s.z * 1.6, s.z * 1.6); } }
    else if (kind === "nebula") { g.globalCompositeOperation = "lighter"; const B = [["124,92,255", 0.35, 0.3, 0.13], ["56,189,248", 0.7, 0.4, 0.09], ["217,70,239", 0.5, 0.75, 0.11], ["52,211,153", 0.2, 0.7, 0.07]];
      B.forEach(([c, bx, by, sp], k) => { const x = W * (bx + 0.12 * Math.sin(t * sp + k)), y = H * (by + 0.1 * Math.cos(t * sp * 1.3 + k * 2)), r = Math.max(W, H) * (0.32 + 0.05 * Math.sin(t * 0.3 + k)); const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, `rgba(${c},0.22)`); rg.addColorStop(1, `rgba(${c},0)`); g.fillStyle = rg; g.fillRect(0, 0, W, H); });
      g.globalCompositeOperation = "source-over"; for (let k = 0; k < stars.length; k += 3) { const s = stars[k], a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.5 + s.p)); g.fillStyle = `rgba(255,255,255,${(a * 0.7).toFixed(3)})`; g.fillRect(s.x, s.y, 1, 1); } }
    else if (kind === "aurora") { g.globalCompositeOperation = "lighter"; for (let band = 0; band < 3; band++) { const hue = [150, 190, 280][band]; g.beginPath(); const base = H * (0.22 + band * 0.1); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) g.lineTo(x, base + Math.sin(x / W * 6 + t * (0.5 + band * 0.2) + band) * H * 0.07 + Math.sin(x / W * 13 - t * 0.7) * H * 0.025);
        g.lineTo(W, H); g.closePath(); const lg = g.createLinearGradient(0, base - H * 0.1, 0, base + H * 0.35); lg.addColorStop(0, `hsla(${hue},90%,65%,0)`); lg.addColorStop(0.25, `hsla(${hue},90%,60%,0.28)`); lg.addColorStop(1, `hsla(${hue},90%,50%,0)`); g.fillStyle = lg; g.fill(); }
      g.globalCompositeOperation = "source-over"; }
  }
  function apply() { kind = pick(); const d = document.getElementById("desktop"); cancelAnimationFrame(raf); raf = 0;
    if (kind === "off" || !d) { if (cv) { cv.remove(); cv = null; } return; }
    if (!cv) { cv = document.createElement("canvas"); cv.id = "nx-live"; cv.setAttribute("aria-hidden", "true"); d.prepend(cv); g = cv.getContext("2d"); size(); }
    raf = requestAnimationFrame(frame); }
  NX.liveWall = { apply, kinds: KINDS, running: () => !!raf && !!cv, kind: () => kind };
  addEventListener("resize", () => { if (cv) size(); });
  document.addEventListener("nx:prefs", (e) => { if (e.detail === "liveWall") apply(); });
  document.addEventListener("nx:signin", () => setTimeout(apply, 300));
  // the setting, in Settings > Personalization (under Themes)
  NX.liveWallRow = (row) => `${row("display", "Live wallpaper", "Moving stars or colors over your background. It stops while a window fills the screen.", `<select class="s-sel" data-livewall aria-label="Live wallpaper">${KINDS.map(([k, n]) => `<option value="${k}"${pick() === k ? " selected" : ""}>${n}</option>`).join("")}</select>`)}`;
  document.addEventListener("change", (e) => { const s = e.target.closest && e.target.closest("select[data-livewall]"); if (!s) return; NX.setPref("liveWall", s.value); });
  if (NX.me) setTimeout(apply, 300);
})();

// ---------- Calendar files (4.8): import an .ics (from Google Calendar, Outlook, a school or team) and export your events ----------
(function () {
  const z = (n) => String(n).padStart(2, "0");
  // the events in an .ics file: date, time, title and how often they repeat
  NX.importIcs = (text) => {
    const lines = String(text).replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/), out = []; let e = null;
    for (const l of lines) { const key = l.split(":")[0].split(";")[0].toUpperCase(), v = l.slice(l.indexOf(":") + 1).replace(/\\n/g, " ").replace(/\\([,;\\])/g, "$1").trim();
      if (l.startsWith("BEGIN:VEVENT")) e = {}; else if (l.startsWith("END:VEVENT")) { if (e && e.date && e.title) out.push(e); e = null; }
      else if (e) { if (key === "SUMMARY") e.title = v.slice(0, 80);
        else if (key === "DTSTART") { const m = /(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?(Z)?/.exec(v); if (m) { if (m[4] && m[6]) { const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])); e.date = d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()); e.time = z(d.getHours()) + ":" + z(d.getMinutes()); } else { e.date = m[1] + "-" + m[2] + "-" + m[3]; e.time = m[4] ? m[4] + ":" + m[5] : ""; } } }
        else if (key === "RRULE") { const fq = (/FREQ=(\w+)/.exec(v) || [])[1]; e.repeat = { WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[fq] || ""; } } }
    const all = NX.data("events", []), sig = (x) => x.date + "|" + (x.time || "") + "|" + x.title.toLowerCase(), have = new Set(all.map(sig)); let n = 0;
    for (const x of out) { if (have.has(sig(x))) continue; have.add(sig(x)); all.push({ id: "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: x.date, time: x.time || "", title: x.title, color: "#0ea5e9", ...(x.repeat ? { repeat: x.repeat } : {}) }); n++; }
    NX.setData("events", all); return n;
  };
  NX.exportIcs = () => { const esc = (t) => String(t).replace(/([,;\\])/g, "\\$1"), L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nebulux LLC//Nebulux OS Calendar//EN"];
    for (const e of NX.data("events", [])) { const d = e.date.replace(/-/g, ""); L.push("BEGIN:VEVENT", "UID:" + e.id + "@nebulux-os", e.time ? "DTSTART:" + d + "T" + e.time.replace(":", "") + "00" : "DTSTART;VALUE=DATE:" + d, "SUMMARY:" + esc(e.title)); if (e.repeat) L.push("RRULE:FREQ=" + { week: "WEEKLY", month: "MONTHLY", year: "YEARLY" }[e.repeat]); L.push("END:VEVENT"); }
    L.push("END:VCALENDAR"); return L.join("\r\n"); };
  document.addEventListener("click", async (ev) => { const b = ev.target.closest && ev.target.closest("[data-ics]"); if (!b) return; const r = b.getBoundingClientRect();
    NX.menu(r.left, r.bottom + 4, [["Import a calendar file (.ics)", async () => { const L = await NX.docFiles(/\.ics$/i); if (!L.length) { NX.toast("Put an .ics file in Documents, Desktop or Downloads first. Google Calendar and Outlook can export one."); return; }
        NX.menu(r.left, r.bottom + 4, L.slice(0, 15).map((x) => [x.where !== "Documents" ? x.name + " (" + x.where + ")" : x.name, async () => { try { const n = NX.importIcs(await NX.fs.read(x.path)); NX.toast(n ? "Added " + n + (n === 1 ? " event." : " events.") : "Those events are already in your calendar."); if (NX.wins.get("calendar")) { NX.close("calendar"); setTimeout(() => NX.open("calendar"), 200); } } catch (er) { NX.toast(er.message || "That file couldn't be read."); } }, "calendar"])); }, "calendar"],
      ["Export my events (.ics)", async () => { try { const p = NX.fs.join(await NX.folder("Documents"), "My calendar.ics"); await NX.fs.write(p, NX.exportIcs()); NX.toast("Saved My calendar.ics in Documents. Google Calendar and Outlook can import it."); } catch (er) { NX.toast(er.message || "It couldn't be saved."); } }, "download"]]); });
})();

// ---------- the Notes desktop widget (4.8): your pinned notes from Nebulux Notes, right on the wallpaper ----------
(function () {
  if (!NX.deskWidgetKinds || !NX.dwHTML) return;
  NX.deskWidgetKinds.notes = "Notes";
  const dw0 = NX.dwHTML;
  NX.dwHTML = (k) => {
    if (k !== "notes") return dw0(k);
    const D = NX.data("notebook", null), L = (D && D.notes ? D.notes : []).filter((n) => n.pinned).sort((a, b) => b.t - a.t).slice(0, 3);
    const txt = (h) => { const d = document.createElement("textarea"); d.innerHTML = String(h).replace(/<(br|\/p|\/h\d|\/li|\/div)[^>]*>/gi, "\n").replace(/<[^>]+>/g, ""); return d.value.split("\n").map((x) => x.trim()).filter(Boolean); };
    return `<section class="dw dw-ev dw-notes" data-dw="notes"><h4>Notes</h4>${L.length ? L.map((n) => { const t = txt(n.html); return `<div><i style="background:#f59e0b"></i><span><b>${NX.esc(t[0] || "Note")}</b>${t[1] ? `<small>${NX.esc(t.slice(1).join(" ").slice(0, 60))}</small>` : ""}</span></div>`; }).join("") : `<div><span><b>No pinned notes</b><small>Pin a note in Nebulux Notes to see it here.</small></span></div>`}</section>`;
  };
})();
