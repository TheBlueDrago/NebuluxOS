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

// ---------- Terminal: a command line for your files and apps (like Windows Terminal and the Mac's Terminal) ----------
(function () {
  const HELP = [
    ["help", "show these commands"], ["ls, dir", "list what's in this folder"], ["cd <folder>", "go into a folder (cd .. goes up, cd ~ goes home)"], ["pwd", "show the folder you're in"],
    ["cat, type <file>", "show a text file"], ["mkdir <name>", "make a folder"], ["touch <name>", "make an empty file"], ["echo <text> > <file>", "write text to a file (>> adds to the end)"],
    ["cp <from> <folder>", "copy into a folder"], ["mv <from> <folder>", "move into a folder"], ["ren <name> <new name>", "rename"], ["find <words>", "find text inside your files"],
    ["open <file, folder or app>", "open it (open . opens this folder)"], ["apps", "list your apps"], ["date", "the date and time"], ["whoami", "your account name"], ["ver, uname", "the Nebulux OS version"],
    ["history", "the commands you typed"], ["calc <sum>", "work out a sum, like calc 12*(3+4)"], ["clear, cls", "clear the screen"], ["exit", "close the Terminal"],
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
          const t = await entry(to); if (!t.dir) throw new Error(NX.fs.base(to) + " isn't a folder."); await NX.fs.copy(from, to, move); print((move ? "Moved " : "Copied ") + from.map(NX.fs.base).join(", ") + " to " + short(to), "ok"); },
        mv(a, raw) { return C.cp(a, raw, true); },
        async ren(a) { if (a.length < 2) throw new Error("Like: ren notes.txt ideas.txt"); const p = await resolve(a[0]); const r = await NX.fs.rename(p, a.slice(1).join(" ")); print("Renamed to " + NX.fs.base(r.path), "ok"); },
        async find(a) { if (!a[0]) throw new Error("What should I find? Like: find birthday"); const L = await NX.fs.searchText(a.join(" ")); if (!L.length) return print("Nothing found.", "dim"); L.forEach((h) => { print(short(h.path), "dir"); print("    " + h.snippet, "dim"); }); },
        async open(a) { const n = a.join(" "); if (!n) throw new Error("What should I open? Like: open notepad, or open .");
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
