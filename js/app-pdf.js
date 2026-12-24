// PDF Viewer (4.9.6): reads PDFs like before (search, forms, print), and now also writes on them: text, a signature,
// pens, highlighting, shapes, check marks, pictures and covering things up. The Pages view puts pages in order, turns them,
// takes them out, and adds pages from other PDFs, pictures or empty ones. js/pdf-kit.js makes the file.
"use strict";
(function () {
  const A = NX.apps, E = NX.esc, K = NX.pdfKit, uid = () => Math.random().toString(36).slice(2, 9), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), n1 = (v) => Math.round(v * 100) / 100, copyOf = (o) => JSON.parse(JSON.stringify(o));
  const ic = (d) => `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    sel: ic('<path d="M5 3l10 7-4.4.9L13 16l-2.2 1-2.3-5L5 15z"/>'), text: ic('<path d="M4 5V4h12v1M10 4v12M7.5 16h5"/>'), sign: ic('<path d="M2.5 13c2-6 4.5-9 5.5-8s-3 9-1.5 9.5S9 10 10.5 10s0 3.500 1.500 3.500 1.500-2 2.500-2 1 1.500 3 1.500M3 17h14"/>'),
    pen: ic('<path d="M3.5 16.5l1-4L13 4l3 3-8.5 8.5zM11.500 5.500l3 3"/>'), mark: ic('<path d="M7 13l-1.500-1.500L13 4l3 3-7.500 7.500zM5.500 11.500L4 16l4.500-1.500M3 18h9"/>'), hl: ic('<rect x="3" y="6" width="14" height="8" rx="1" fill="currentColor" opacity=".35" stroke="none"/><path d="M5 10h10"/>'),
    box: ic('<rect x="3.5" y="5" width="13" height="10" rx="1"/>'), oval: ic('<ellipse cx="10" cy="10" rx="7" ry="5"/>'), line: ic('<path d="M4 16L16 4"/>'), arrow: ic('<path d="M4 16L16 4M9.500 4H16v6.500"/>'), check: ic('<path d="M4 10.500l4 4 8-9"/>'), cross: ic('<path d="M5 5l10 10M15 5L5 15"/>'),
    date: ic('<rect x="3.5" y="4.5" width="13" height="12" rx="1.5"/><path d="M3.500 8.500h13M7 3v3M13 3v3"/>'), pic: ic('<rect x="3" y="4" width="14" height="12" rx="1.5"/><circle cx="7.5" cy="8" r="1.3"/><path d="M3.500 14l4-3.500 3 2.500 3-3 3 2.800"/>'), cover: ic('<path d="M3 4.500h14M3 15.500h14M3 10h1M16 10h1"/><rect x="5.5" y="7" width="9" height="6" rx="1"/>'), shapes: ic('<rect x="3" y="3.5" width="8" height="8" rx="1"/><circle cx="12.500" cy="12.500" r="4.500"/>'),
    undo: ic('<path d="M7.500 5L4 8.500 7.500 12M4.500 8.500H12a4 4 0 010 8H8.500"/>'), redo: ic('<path d="M12.500 5L16 8.500 12.500 12M15.500 8.500H8a4 4 0 000 8h3.500"/>'), back: ic('<path d="M8.500 4.500L3 10l5.500 5.500M3.500 10H17"/>'), fwd: ic('<path d="M11.500 4.500L17 10l-5.500 5.500M16.500 10H3"/>'),
    left: ic('<path d="M5 9a5.500 5.500 0 111 5.500M5 4.500V9h4.500"/>'), right: ic('<path d="M15 9a5.500 5.500 0 10-1 5.500M15 4.500V9h-4.500"/>'), bin: ic('<path d="M4 6h12M8 6V4h4v2M5.500 6l.8 10.500h7.400L14.500 6"/>'), copy: ic('<rect x="7" y="7" width="9" height="9" rx="1.5"/><path d="M13 7V4.500H4V13h3"/>'),
    plus: ic('<path d="M10 4v12M4 10h12"/>'), minus: ic('<path d="M4 10h12"/>'), pages: ic('<rect x="3" y="3.5" width="5.5" height="6"/><rect x="11.5" y="3.5" width="5.5" height="6"/><rect x="3" y="12" width="5.5" height="5"/><rect x="11.5" y="12" width="5.5" height="5"/>'), out: ic('<path d="M11 4H5v12h10v-5M12 3.500h4.500V8M16 4l-6.500 6.500"/>'),
  };
  const INKS = ["#111111", "#1d4ed8", "#dc2626", "#16a34a", "#ea580c", "#9333ea"], MARKS = ["#ffe14d", "#86efac", "#93c5fd", "#f9a8d4", "#fdba74"];
  const TOOLS = [["sel", "Move and change", "v"], ["text", "Text", "t"], ["sign", "Signature", "s"], ["pen", "Pen", "p"], ["mark", "Highlighter", "h"], ["hl", "Highlight a line", "l"], ["check", "Check mark", "c"], ["cross", "Cross", "x"], ["date", "Today's date", "d"], ["shapes", "Shapes", ""], ["cover", "White out", "w"], ["pic", "Picture", ""]];
  const SHAPES = [["box", "Box"], ["oval", "Circle"], ["line", "Line"], ["arrow", "Arrow"]], FF = { clean: "Helvetica,Arial,'Liberation Sans',sans-serif", book: "'Times New Roman',Times,'Liberation Serif',serif", type: "'Courier New',Courier,'Liberation Mono',monospace" };

  // ---------- pictures put on pages: id -> { url, w, h, jpeg or rgba } ----------
  const pics = new Map(), meas = document.createElement("canvas").getContext("2d");
  const image = (u) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error("That picture couldn't be opened.")); im.src = u; });
  async function keepPic(c) {
    const g = c.getContext("2d", { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height).data; let see = false; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { see = true; break; }
    const id = uid(), o = { w: c.width, h: c.height }, t = await new Promise((r) => c.toBlob(r, see ? "image/png" : "image/jpeg", 0.9)); o.url = URL.createObjectURL(t); if (see) o.rgba = new Uint8Array(d); else o.jpeg = new Uint8Array(await t.arrayBuffer()); pics.set(id, o); return id;
  }
  async function loadPic(blob) { const u = URL.createObjectURL(blob), im = await image(u).finally(() => setTimeout(() => URL.revokeObjectURL(u), 1000)), W = im.naturalWidth || 600, H = im.naturalHeight || 600, k = Math.min(1, 2400 / Math.max(W, H)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k)); c.getContext("2d", { willReadFrequently: true }).drawImage(im, 0, 0, c.width, c.height); return keepPic(c); }
  async function turnPic(id, cw) { const p = pics.get(id), im = await image(p.url), c = document.createElement("canvas"); c.width = p.h; c.height = p.w; const g = c.getContext("2d", { willReadFrequently: true }); g.translate(p.h / 2, p.w / 2); g.rotate((cw ? 1 : -1) * Math.PI / 2); g.drawImage(im, -p.w / 2, -p.h / 2, p.w, p.h); return keepPic(c); }
  const fileBlob = async (p) => { const r = await fetch(NX.native ? NX.rawURL(p) : await NX.fs.url(p)); if (!r.ok) throw new Error("That file couldn't be opened."); const b = await r.blob(); if (!b.size) throw new Error("That file is empty."); return b; };

  // ---------- marks: where they are, how they move, and how they look ----------
  const fontOf = (m, k) => `${m.bold ? "bold " : ""}${m.size * (k || 1)}px ${FF[m.font || "clean"]}`;
  const textSize = (m) => { meas.font = fontOf(m); const L = m.t.split("\n"); return [Math.max(6, ...L.map((l) => meas.measureText(l).width)), L.length * m.size * 1.25]; };
  const bounds = (m) => {
    if (m.k === "text") { const [w, h] = textSize(m); return [m.x, m.y, w, h]; }
    const P = m.pts || (m.x1 != null && [[m.x1, m.y1], [m.x2, m.y2]]); if (!P) return [m.x, m.y, m.w, m.h];
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of P) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c - a, d - b];
  };
  const shift = (m, dx, dy) => { if (m.pts) m.pts = m.pts.map((p) => [n1(p[0] + dx), n1(p[1] + dy)]); else if (m.x1 != null) { m.x1 += dx; m.x2 += dx; m.y1 += dy; m.y2 += dy; } else { m.x = n1(m.x + dx); m.y = n1(m.y + dy); } return m; };
  const stretch = (m, o, fx, fy) => {
    const [x, y] = bounds(o); if (m.k === "text") m.size = clamp(Math.round(o.size * Math.max(fx, fy) * 2) / 2, 5, 160);
    else if (m.pts) { if (m.straight) fx = fy = Math.max(fx, fy); m.pts = o.pts.map((p) => [n1(x + (p[0] - x) * fx), n1(y + (p[1] - y) * fy)]); }
    else if (m.x1 != null) { m.x1 = x + (o.x1 - x) * fx; m.x2 = x + (o.x2 - x) * fx; m.y1 = y + (o.y1 - y) * fy; m.y2 = y + (o.y2 - y) * fy; }
    else if (m.k === "img" || m.k === "sign") { const f = Math.max(fx, fy); m.w = n1(o.w * f); m.h = n1(o.h * f); } else { m.w = n1(Math.max(4, o.w * fx)); m.h = n1(Math.max(4, o.h * fy)); }
  };
  const curve = (P, straight) => {
    if (P.length < 2) P = [P[0], [P[0][0] + 0.1, P[0][1]]]; let s = `M${n1(P[0][0])} ${n1(P[0][1])}`; if (P.length === 2 || straight) return s + P.slice(1).map((p) => `L${n1(p[0])} ${n1(p[1])}`).join("");
    for (let i = 1; i < P.length - 1; i++) { const q = P[i], e = i === P.length - 2 ? P[i + 1] : [(q[0] + P[i + 1][0]) / 2, (q[1] + P[i + 1][1]) / 2]; s += `Q${n1(q[0])} ${n1(q[1])} ${n1(e[0])} ${n1(e[1])}`; } return s;
  };
  const signPts = (m, L) => L.map((p) => [m.x + p[0] * m.w, m.y + p[1] * m.h]), signW = (m) => n1(Math.max(0.8, m.w * 0.012));
  const svgOf = (m) => {
    const at = `data-m="${m.id}"`, pen = (c, w, x) => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x || ""}`, rect = `x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}"`, over = 'opacity=".4" style="mix-blend-mode:multiply"';
    switch (m.k) {
      case "text": return `<text ${at} font-family="${E(FF[m.font || "clean"])}" font-size="${m.size}" ${m.bold ? 'font-weight="700"' : ""} fill="${m.color}" xml:space="preserve">${m.t.split("\n").map((l, i) => `<tspan x="${n1(m.x)}" y="${n1(m.y + m.size * 0.95 + i * m.size * 1.25)}">${E(l) || " "}</tspan>`).join("")}</text>`;
      case "ink": return `<path ${at} d="${curve(m.pts, m.straight)}" ${pen(m.color, m.w)}/>`;
      case "mark": return `<path ${at} d="${curve(m.pts)}" ${pen(m.color, m.w, over)}/>`;
      case "hl": return `<rect ${at} ${rect} fill="${m.color}" ${over}/>`;
      case "cover": return `<rect ${at} ${rect} fill="${m.color || "#fff"}"/>`;
      case "box": return `<rect ${at} ${rect} ${pen(m.color, m.lw)}/>`;
      case "oval": return `<ellipse ${at} cx="${m.x + m.w / 2}" cy="${m.y + m.h / 2}" rx="${m.w / 2}" ry="${m.h / 2}" ${pen(m.color, m.lw)}/>`;
      case "line": case "arrow": { const an = Math.atan2(m.y2 - m.y1, m.x2 - m.x1), z = 6 + m.lw * 2.6, b = m.k === "arrow" ? z * 0.7 : 0, c = Math.cos, s = Math.sin; return `<g ${at}><path d="M${m.x1} ${m.y1}L${m.x2 - c(an) * b} ${m.y2 - s(an) * b}" ${pen(m.color, m.lw)}/>${b ? `<path d="M${m.x2} ${m.y2}L${m.x2 - c(an - 0.45) * z} ${m.y2 - s(an - 0.45) * z}L${m.x2 - c(an + 0.45) * z} ${m.y2 - s(an + 0.45) * z}z" fill="${m.color}"/>` : ""}</g>`; }
      case "img": return `<image ${at} href="${(pics.get(m.img) || {}).url || ""}" ${rect} preserveAspectRatio="none"/>`;
      case "sign": return `<g ${at}><rect ${rect} fill="transparent"/>${m.s.map((L) => `<path d="${curve(signPts(m, L))}" ${pen(m.color, signW(m))}/>`).join("")}</g>`;
      default: return "";
    }
  };
  // what the kit needs: signatures become pen lines, and letters its built-in fonts don't have become a sharp picture
  const flat = (marks) => marks.flatMap((m) => {
    if (m.k === "sign") return m.s.map((L) => ({ k: "ink", color: m.color, w: signW(m), pts: signPts(m, L) }));
    if (m.k === "img") { const g = pics.get(m.img); return g ? [{ k: "img", x: m.x, y: m.y, w: m.w, h: m.h, img: g }] : []; }
    if (m.k === "text" && !K.plain(m.t)) { const [w, h] = textSize(m), k = 4, c = document.createElement("canvas"); c.width = Math.ceil(w * k) + 8; c.height = Math.ceil(h * k) + 8; const g = c.getContext("2d"); g.scale(k, k); g.font = fontOf(m); g.fillStyle = m.color; m.t.split("\n").forEach((l, i) => g.fillText(l, 0, m.size * 0.95 + i * m.size * 1.25)); return [{ k: "img", x: m.x, y: m.y, w: c.width / k, h: c.height / k, img: { w: c.width, h: c.height, rgba: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data) } }]; }
    return [copyOf(m)];
  });
  const today = () => new Date().toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });

  A.pdf = { name: "PDF Viewer", icon: "pdfview", builtIn: true, category: "Productivity", size: "1 MB", w: 980, h: 740, minW: 360, minH: 320,
    desc: "Read PDF files, write on them and sign them, highlight, put pages in order, join files, and make a PDF from pictures.",
    open(body, win, opts) {
      body.classList.add("pdfv"); const can = !!NX.native && !!K, $ = (s) => body.querySelector(s);
      let url = null, file = null, P = null, undo = [], redo = [], tool = "sel", shape = "box", sel = null, z = 1, fit = true, color = INKS[0], mcolor = MARKS[0], size = 14, lw = 2, font = "clean", bold = false, dirty = false, pick = new Set(), last = -1, mode = "", gone = false, io = null, page = 0, stamp = 0, ta = null, sliding = 0;
      const title = (t) => { win.el.querySelector(".wt-name").textContent = (dirty ? "* " : "") + t + " - PDF Viewer"; };
      const say = (t) => { let b = $(".pdx-busy"); if (!t) { if (b) b.remove(); return; } if (!b) { b = document.createElement("div"); b.className = "pdx-busy"; b.setAttribute("role", "status"); body.appendChild(b); } b.innerHTML = `<span><i></i>${E(t)}</span>`; };
      const recent = () => NX.data("pdf-recent", []) || [], remember = (p) => NX.setData("pdf-recent", [p, ...recent().filter((x) => x !== p)].slice(0, 8));
      const off = () => { if (url) URL.revokeObjectURL(url); url = null; if (io) io.disconnect(); io = null; };
      const RX = { pdf: { title: "Open a PDF", rx: /\.pdf$/i, place: "Documents" }, pic: { title: "Choose a picture", rx: /\.(jpe?g|png|webp|gif|bmp)$/i, place: "Pictures" } };

      // ---------- the first page ----------
      const first = () => {
        off(); P = null; file = null; mode = ""; dirty = false; win.el.querySelector(".wt-name").textContent = "PDF Viewer"; const R = recent();
        body.innerHTML = `<div class="pdfv-empty pdx-first">${NX.icon("pdfview", 72)}<b>Open a PDF</b><p>Double-click a PDF file in File Explorer, or pick one here.</p><div class="pdx-go"><button class="btn primary" data-f="open">Open a PDF</button>${can ? '<button class="btn" data-f="join">Join PDFs</button><button class="btn" data-f="pics">PDF from pictures</button>' : ""}</div>${R.length ? `<h3>Recent</h3><div class="pdx-rec">${R.map((p) => `<button data-r="${E(p)}" title="${E(p)}">${NX.icon("fpdf", 28)}<span>${E(NX.fs.base(p))}</span></button>`).join("")}</div>` : ""}</div>`;
        $(".pdx-first").onclick = async (e) => {
          const b = e.target.closest("[data-f],[data-r]"); if (!b) return; if (b.dataset.r) return load(b.dataset.r, () => { NX.setData("pdf-recent", recent().filter((x) => x !== b.dataset.r)); first(); NX.toast("That file isn't there any more."); });
          const k = b.dataset.f, p = await NX.pick(body, k === "pics" ? RX.pic : { ...RX.pdf, title: k === "join" ? "Choose the first PDF" : "Open a PDF" }); if (!p || gone) return; if (k === "open") load(p); else if (k === "join") join([p]); else fromPics([p]);
        };
      };

      // ---------- reading ----------
      const load = async (p, missing) => {
        if (!p) return first(); off(); P = null; mode = "read"; dirty = false; undo = []; redo = []; sel = null; const name = NX.fs.base(p); title(name); body.innerHTML = `<div class="pdfv-load">Opening ${E(name)}...</div>`;
        try {
          const blob = await fileBlob(p); if (gone) return; url = URL.createObjectURL(new Blob([blob], { type: "application/pdf" })); file = { path: p, name, blob }; remember(p);
          body.innerHTML = `${can ? `<div class="pdx-bar"><button data-e="write">${I.sign}<span>Write and sign</span></button><button data-e="pages">${I.pages}<span>Pages</span></button><i></i>${NX.sendToPhone ? `<button data-e="phone" title="Send to my phone" aria-label="Send to my phone">${NX.icon("phoneshare", 18)}</button>` : ""}<button data-e="folder" title="Open its folder" aria-label="Open its folder">${NX.icon("folder", 18)}</button></div>` : ""}<iframe class="pdfv-frame" title="${E(name)}" src="${url}"></iframe>`;
          const bar = $(".pdx-bar"); if (bar) bar.onclick = (e) => { const b = e.target.closest("[data-e]"), k = b && b.dataset.e; if (k === "write" || k === "pages") edit(k); if (k === "phone") NX.sendToPhone([p]); if (k === "folder") NX.open("files", { path: NX.fs.parent(p) }); };
        } catch (e) { if (gone) return; if (missing) return missing(); body.innerHTML = `<div class="pdfv-empty">${NX.icon("pdfview", 56)}<b>That PDF couldn't be opened</b><p>It may have been moved, or it isn't a PDF file.</p><button class="btn" data-f="first">Back</button></div>`; $("[data-f=first]").onclick = first; }
      };

      // ---------- opening files for changes ----------
      const addDoc = async (p, blob) => { const doc = await K.open(new Uint8Array(await (blob || await fileBlob(p)).arrayBuffer())); P.docs.push({ path: p, doc }); const s = P.docs.length - 1; return doc.pages.map((_, i) => ({ id: uid(), s, i, turn: 0, marks: [] })); };
      const fresh = () => { P = { docs: [], pages: [] }; undo = []; redo = []; sel = null; pick = new Set(); last = -1; page = 0; stamp = Date.now(); };
      const edit = async (how) => { const f = file; say("Getting the pages ready..."); try { fresh(); const L = await addDoc(f.path, f.blob); if (gone || file !== f) return; P.pages = L; dirty = false; show(how); } catch (e) { P = null; say(); NX.toast(e.message || "This PDF can't be changed."); } };
      const gather = async (L, one, text) => { file = null; fresh(); say(text); const out = []; for (const p of L) try { out.push(...[].concat(await one(p))); } catch (e) { NX.toast(NX.fs.base(p) + ": " + e.message); } if (gone) return false; P.pages = out; if (!out.length) { say(); first(); return false; } return true; };
      const join = async (L) => { if (!(await gather(L, (p) => addDoc(p), "Putting them together..."))) return; file = { path: "", name: "Joined.pdf", dir: NX.fs.parent(L[0]) }; dirty = L.length > 1; show("pages"); if (L.length < 2) NX.toast("Now use Add to put in another PDF."); };
      const picPage = async (p) => { const id = await loadPic(await fileBlob(p)), g = pics.get(id), k = 792 / Math.max(g.w, g.h), w = n1(g.w * k), h = n1(g.h * k); return { id: uid(), w, h, turn: 0, marks: [{ id: uid(), k: "img", img: id, x: 0, y: 0, w, h, back: true }] }; };
      const fromPics = async (L) => { if (!(await gather(L, picPage, "Making the pages..."))) return; file = { path: "", name: L.length === 1 ? NX.fs.base(L[0]).replace(/\.[^.]+$/, "") + ".pdf" : "Pictures.pdf", dir: await NX.folder("Documents") }; dirty = true; show("pages"); };

      // ---------- shared by both views ----------
      const snap = () => JSON.stringify(P.pages), keep = (was) => { undo.push(was || snap()); if (undo.length > 80) undo.shift(); redo = []; }, changed = () => { dirty = true; title(file.name); stepButtons(); };
      const shapeOfPages = () => P.pages.map((g) => g.id + g.turn + (g.w || "")).join();
      const step = (from, to) => { endText(); if (!from.length) return; const was = shapeOfPages(); to.push(snap()); P.pages = JSON.parse(from.pop()); sel = null; pick = new Set([...pick].filter((id) => P.pages.some((x) => x.id === id))); dirty = true; title(file.name); if (mode === "pages") return grid(); if (was === shapeOfPages()) { P.pages.forEach((g) => redraw(g)); props(); stepButtons(); } else sheets(); };
      const stepButtons = () => { const u = $("[data-e=undo]"), r = $("[data-e=redo]"); if (u) u.disabled = !undo.length; if (r) r.disabled = !redo.length; };
      const sizeOf = (g) => { if (g.s == null) return [g.w, g.h]; const p = P.docs[g.s].doc.pages[g.i]; return g.turn % 180 ? [p.h, p.w] : [p.w, p.h]; };
      const dpiFor = (k) => { const d = 72 * k * (devicePixelRatio || 1); return [36, 54, 72, 100, 144, 200, 288].find((x) => x >= d * 0.95) || 288; };
      const picURL = (g, k) => { const D = P.docs[g.s], p = D.doc.pages[g.i]; return NX.rawURL(D.path) + `&page=${g.i + 1}&r=${dpiFor(k)}&w=${Math.round(p.w)}&h=${Math.round(p.h)}&v=${stamp}`; };
      const paper = (g, k, cls) => { const [w, h] = sizeOf(g); let im = ""; if (g.s != null) { const p = P.docs[g.s].doc.pages[g.i]; im = `<img class="pdx-pic" alt="" draggable="false" data-src="${E(picURL(g, k))}" style="width:${p.w * k}px;height:${p.h * k}px;margin:${-p.h * k / 2}px 0 0 ${-p.w * k / 2}px;transform:rotate(${g.turn}deg)">`; } return `<div class="${cls}" data-p="${g.id}" style="width:${w * k}px;height:${h * k}px">${im}<svg viewBox="0 0 ${w} ${h}" width="${w * k}" height="${h * k}">${g.marks.map(svgOf).join("")}</svg></div>`; };
      const lazy = (root) => { if (io) io.disconnect(); io = new IntersectionObserver((L, me) => L.forEach((x) => { if (!x.isIntersecting) return; const m = x.target; me.unobserve(m); m.onload = () => m.classList.add("on"); m.onerror = () => { m.classList.add("no"); m.parentNode.classList.add("nopic"); }; m.src = m.dataset.src; }), { root, rootMargin: "900px 0px" }); root.querySelectorAll("img[data-src]").forEach((m) => io.observe(m)); };
      const show = (how) => { off(); mode = how; say(); title(file.name); if (how === "pages") pagesView(); else writeView(); };
      const head = (mid) => `<div class="pdx-bar pdx-ed"><button data-e="done" title="Back to reading" aria-label="Back to reading">${I.back}</button><button data-e="undo" title="Undo (Ctrl + Z)" aria-label="Undo">${I.undo}</button><button data-e="redo" title="Redo (Ctrl + Y)" aria-label="Redo">${I.redo}</button><em></em>${mid}<i></i><button class="pdx-tab" data-e="${mode === "pages" ? "write" : "pages"}" title="${mode === "pages" ? "Write and sign" : "Put pages in order, turn them, take them out"}">${mode === "pages" ? I.sign : I.pages}<span>${mode === "pages" ? "Write and sign" : "Pages"}</span></button><button class="pdx-save" data-e="save">Save</button></div>`;
      const common = async (k, b) => {
        endText(); if (k === "done") { if (dirty && !(await ask())) return; return file.path ? load(file.path) : first(); } if (k === "undo") step(undo, redo); if (k === "redo") step(redo, undo); if (k === "write" || k === "pages") { sel = null; show(k); }
        if (k === "save") { if (!file.path) return save(false); const r = b.getBoundingClientRect(); NX.menu(Math.max(8, r.right - 230), r.bottom + 6, [["Save as a new file", () => save(false), "copy"], ["Save in the same file", () => save(true), "check"]]); }
      };
      const ask = async () => { const a = await NX.ask(body, { title: "Save your changes?", text: file.path ? "They're saved as a new file, so " + file.name + " stays as it is." : "", ok: "Save", alt: "Don't save" }); if (!a) return false; if (a === "alt") { dirty = false; return true; } return !!(await save(false, true)); };
      const make = (L) => K.build(L.map((g) => ({ ...(g.s != null ? { doc: P.docs[g.s].doc, i: g.i } : { w: g.w, h: g.h }), turn: g.turn, marks: flat(g.marks) })));
      const save = async (same, stay) => {
        endText(); say("Saving..."); try {
          const b = new Blob([await make(P.pages)], { type: "application/pdf" }), dir = file.path ? NX.fs.parent(file.path) : file.dir || await NX.folder("Documents"), stem = file.name.replace(/\.pdf$/i, "");
          const r = await NX.apiUpload(dir, same ? file.name : file.path && !/ \(changed\)$/.test(stem) ? stem + " (changed).pdf" : stem + ".pdf", b, same); dirty = false; win.lastSaved = r.path; if (NX.filesChanged) NX.filesChanged(); say(); NX.toast("Saved as " + r.name + ".", () => NX.open("files", { path: NX.fs.parent(r.path) })); if (!stay && !gone) load(r.path); return r;
        } catch (e) { say(); NX.toast(e.message || "It couldn't be saved."); return null; }
      };

      // ---------- writing on the pages ----------
      const writeView = () => {
        body.innerHTML = head(`<div class="pdx-tools" role="toolbar" aria-label="Tools">${TOOLS.map(([k, n, key]) => `<button data-t="${k}" title="${n}${key ? " (" + key.toUpperCase() + ")" : ""}" aria-label="${n}">${I[k]}</button>`).join("")}</div>`) + `<div class="pdx-props"></div><div class="pdx-main" tabindex="0" aria-label="Pages"></div><div class="pdx-zoom"><button data-z="-1" aria-label="Zoom out" title="Zoom out">${I.minus}</button><button data-z="0" title="Fit the window"></button><button data-z="1" aria-label="Zoom in" title="Zoom in">${I.plus}</button></div>`;
        const M = $(".pdx-main"); $(".pdx-ed").onclick = (e) => { const t = e.target.closest("[data-t]"), b = e.target.closest("[data-e]"); if (t) return setTool(t.dataset.t, t); if (b) common(b.dataset.e, b); };
        $(".pdx-zoom").onclick = (e) => { const b = e.target.closest("[data-z]"); if (!b) return; if (b.dataset.z === "0") { fit = true; endText(); return sheets(); } zoomTo(z * (b.dataset.z > 0 ? 1.25 : 0.8)); };
        M.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); zoomTo(z * (e.deltaY < 0 ? 1.12 : 0.89)); }, { passive: false }); M.onpointerdown = down; M.ondblclick = (e) => { const h = hitAt({ target: document.elementFromPoint(e.clientX, e.clientY) || M, clientX: e.clientX, clientY: e.clientY }); if (h && h.m.k === "text" && tool === "sel") writeText(h.g, h.m); };
        M.onscroll = () => { const r = M.getBoundingClientRect(); let i = 0; M.querySelectorAll(".pdx-page").forEach((x, k) => { if (x.getBoundingClientRect().top < r.top + r.height / 2) i = k; }); if (i !== page) { page = i; zoomText(); } };
        const pr = $(".pdx-props"); pr.onclick = propClick; pr.oninput = propInput; const at = page; sheets(); setTool(tool, null, true); if (at) { const x = M.querySelectorAll(".pdx-page")[at]; if (x) { x.scrollIntoView({ block: "start" }); page = at; zoomText(); } } M.focus({ preventScroll: true });
      };
      const zoomText = () => { const s = $("[data-z='0']"); if (s) s.textContent = Math.round(z * 100) + "%, page " + (page + 1) + " of " + P.pages.length; };
      const zoomTo = (v) => { const M = $(".pdx-main"); if (!M) return; const k = (M.scrollTop + M.clientHeight / 2) / Math.max(1, M.scrollHeight); fit = false; z = clamp(v, 0.25, 4); endText(); sheets(); M.scrollTop = k * M.scrollHeight - M.clientHeight / 2; };
      const sheets = () => { const M = $(".pdx-main"); if (!M || mode !== "write") return; const top = M.scrollTop; if (fit) { const w = Math.max(...P.pages.map((g) => sizeOf(g)[0])); z = clamp((M.clientWidth - 40) / w, 0.25, 1.4); } page = Math.min(page, P.pages.length - 1); M.innerHTML = P.pages.map((g, i) => `<div class="pdx-sheet">${paper(g, z, "pdx-page")}<small>${i + 1}</small></div>`).join(""); lazy(M); M.scrollTop = top; frame(); props(); stepButtons(); zoomText(); };
      const gOf = (id) => P.pages.find((x) => x.id === id), selM = () => { if (!sel) return null; const g = gOf(sel.g), m = g && g.marks.find((x) => x.id === sel.m); return m ? { g, m } : null; }, elOf = (g) => body.querySelector(`.pdx-page[data-p="${g.id}"]`);
      const redraw = (g) => { const el = elOf(g); if (el) el.querySelector("svg").innerHTML = g.marks.map(svgOf).join(""); frame(); };
      const frame = () => { body.querySelectorAll(".pdx-frame").forEach((x) => x.remove()); const s = selM(); if (!s || mode !== "write") return; const el = elOf(s.g); if (!el) return; const [x, y, w, h] = bounds(s.m), f = document.createElement("div"); f.className = "pdx-frame"; f.style.cssText = `left:${x * z - 5}px;top:${y * z - 5}px;width:${w * z + 10}px;height:${h * z + 10}px`; f.innerHTML = '<b data-h="1"></b>'; el.appendChild(f); };
      const spot = (e, g) => { const r = elOf(g).getBoundingClientRect(), [w] = sizeOf(g), k = r.width / w; return [n1((e.clientX - r.left) / k), n1((e.clientY - r.top) / k)]; };
      const hitAt = (e) => { const el = e.target.closest(".pdx-page"); if (!el) return null; const g = gOf(el.dataset.p), [x, y] = spot(e, g), pad = 5 / z, m = [...g.marks].reverse().find((q) => { if (q.back) return false; const [a, b, w, h] = bounds(q); return x >= a - pad && y >= b - pad && x <= a + w + pad && y <= b + h + pad; }); return m ? { g, m } : null; };
      const setTool = (k, at, quiet) => {
        endText(); if (k === "shapes" && at) { const r = at.getBoundingClientRect(); NX.menu(r.left, r.bottom + 6, SHAPES.map(([s, n]) => [n, () => { shape = s; setTool("shapes"); }])); return; } if (k === "sign" && !quiet) return signFly(at); if (k === "pic" && !quiet) return placePic();
        tool = k; if (k !== "sel") { sel = null; frame(); } body.querySelectorAll("[data-t]").forEach((b) => { b.classList.toggle("on", b.dataset.t === k); b.setAttribute("aria-pressed", b.dataset.t === k); }); const M = $(".pdx-main"); if (M) M.dataset.tool = k; props();
      };
      // the second row: color, size, letters
      const HELP = { sel: "Click something you added to move it or change it. Pick a tool to add something.", text: "Click on the page where the words go.", check: "Click where it goes.", cross: "Click where it goes.", date: "Click where it goes.", pen: "Draw on the page.", mark: "Draw over the words. Hold Shift for a straight line.", hl: "Drag over the line of words.", cover: "Drag over what should be covered." };
      const props = () => {
        const el = $(".pdx-props"); if (!el || mode !== "write") return; const s = selM(), k = s ? s.m.k : tool === "shapes" ? shape : tool, hi = k === "hl" || k === "mark", cur = s ? s.m.color : hi ? mcolor : color, H = [];
        if (!["sel", "img", "pic", "cover"].includes(k)) H.push(`<span class="pdx-col" role="group" aria-label="Color">${(hi ? MARKS : INKS).map((c) => `<button data-c="${c}" class="${c === cur ? "on" : ""}" style="--c:${c}" aria-label="Color ${c}"></button>`).join("")}</span>`);
        if (k === "text" || k === "date") { const m = s ? s.m : { size, font, bold }; H.push(`<label>Size<input type="range" data-r="size" min="7" max="72" step="1" value="${m.size}"><b>${Math.round(m.size)}</b></label><span class="pdx-ff">${[["clean", "Clean"], ["book", "Book"], ["type", "Typewriter"]].map(([f, n]) => `<button data-ff="${f}" class="${(m.font || "clean") === f ? "on" : ""}">${n}</button>`).join("")}<button data-ff="bold" class="${m.bold ? "on" : ""}" aria-label="Bold" title="Bold"><b>B</b></button></span>`); }
        if (["pen", "ink", "box", "oval", "line", "arrow", "check", "cross"].includes(k)) { const v = s ? (s.m.k === "ink" ? s.m.w : s.m.lw) : lw; H.push(`<label>Thickness<input type="range" data-r="lw" min="0.5" max="12" step="0.5" value="${v}"><b>${v}</b></label>`); }
        if (!s) H.push(`<p>${HELP[k] || "Drag over the page."}</p>`); else H.push(`<i></i>${s.m.k === "text" ? `<button data-x="edit" title="Change the words (Enter)" aria-label="Change the words">${I.pen}</button>` : ""}<button data-x="copy" title="Duplicate (Ctrl + D)" aria-label="Duplicate">${I.copy}</button><button data-x="del" title="Delete (Del)" aria-label="Delete">${I.bin}</button>`); el.innerHTML = H.join("");
      };
      const propClick = (e) => {
        const b = e.target.closest("button"); if (!b) return; const s = selM(), d = b.dataset; if (d.x === "edit") return s && writeText(s.g, s.m); if (d.x === "del") return delSel(); if (d.x === "copy") return dupSel();
        if (s) keep(); if (d.c) { if (s) s.m.color = d.c; if (MARKS.includes(d.c)) mcolor = d.c; else color = d.c; } if (d.ff) { if (d.ff === "bold") { bold = s ? !s.m.bold : !bold; if (s) s.m.bold = bold; } else { font = d.ff; if (s) s.m.font = font; } } if (s) { redraw(s.g); changed(); } props();
      };
      const propInput = (e) => { const r = e.target.dataset.r, v = +e.target.value, s = selM(); if (!r) return; e.target.parentNode.querySelector("b").textContent = v; if (s) { slide(); if (r === "size") s.m.size = v; else if (s.m.k === "ink") s.m.w = v; else s.m.lw = v; redraw(s.g); changed(); } if (r === "size") size = v; else lw = v; };
      const slide = () => { if (!sliding) keep(); clearTimeout(sliding); sliding = setTimeout(() => { sliding = 0; }, 700); };
      const put = (g, m, stay) => { keep(); m.id = uid(); g.marks.push(m); redraw(g); changed(); if (!stay) { setTool("sel"); sel = { g: g.id, m: m.id }; frame(); props(); } return m; };
      const delSel = () => { const s = selM(); if (!s) return; keep(); s.g.marks = s.g.marks.filter((x) => x !== s.m); sel = null; redraw(s.g); changed(); props(); }, dupSel = () => { const s = selM(); if (s) put(s.g, shift(copyOf(s.m), 12, 12)); };
      // typing right on the page
      const endText = () => { if (ta) { const t = ta; ta = null; t.end(); } };
      const writeText = (g, m, x, y) => {
        endText(); const el = elOf(g); if (!el) return; const old = !!m; if (!m) m = { k: "text", t: "", x: n1(x), y: n1(y), size, color, font, bold }; const a = document.createElement("textarea"); a.className = "pdx-ta"; a.setAttribute("data-norepl", ""); a.value = m.t; a.setAttribute("aria-label", "Text on the page"); a.placeholder = "Type here";
        const grow = () => { const [w, h] = textSize({ ...m, t: a.value || "Type here" }); a.style.cssText = `left:${m.x * z}px;top:${m.y * z}px;width:${w * z + 14}px;height:${h * z + 2}px;font:${m.bold ? "700 " : ""}${m.size * z}px/1.25 ${FF[m.font || "clean"]};color:${m.color}`; }; a.oninput = grow; grow(); if (old) { const t = el.querySelector(`[data-m="${m.id}"]`); if (t) t.style.visibility = "hidden"; sel = null; frame(); } el.appendChild(a); a.focus(); a.setSelectionRange(a.value.length, a.value.length);
        const end = () => { const v = a.value.replace(/\s+$/, ""); a.onblur = null; a.remove(); if (old) { if (v !== m.t) { keep(); if (v) m.t = v; else g.marks = g.marks.filter((q) => q !== m); changed(); } redraw(g); } else if (v) { m.t = v; put(g, m); } else setTool("sel"); };
        ta = { end }; a.onblur = () => setTimeout(() => { if (ta && ta.end === end) endText(); }, 0); a.onkeydown = (e) => { if (e.key === "Escape" || (e.key === "Enter" && e.ctrlKey)) { e.preventDefault(); e.stopPropagation(); endText(); $(".pdx-main").focus({ preventScroll: true }); } };
      };
      const down = (e) => {
        if (e.button || e.target.closest(".pdx-ta")) return; const M = $(".pdx-main"); if (ta) { e.preventDefault(); endText(); M.focus({ preventScroll: true }); return; } const el = e.target.closest(".pdx-page"); if (!el) { if (sel) { sel = null; frame(); props(); } return; } const touch = e.pointerType === "touch"; if (touch && tool === "sel" && !hitAt(e)) return; const g = gOf(el.dataset.p), p0 = spot(e, g); e.preventDefault(); M.focus({ preventScroll: true }); const svg = el.querySelector("svg");
        const drag = (move, up) => { try { M.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } M.onpointermove = (ev) => { if (ev.pointerId === e.pointerId) move(spot(ev, g), ev); }; M.onpointerup = M.onpointercancel = () => { M.onpointermove = M.onpointerup = M.onpointercancel = null; up(); }; };
        if (tool === "sel") {
          const s = selM(), before = snap(); let did = false; const fin = () => { if (did) { keep(before); changed(); props(); } };
          if (e.target.closest("[data-h]") && s) { const o = copyOf(s.m), [x, y, w, h] = bounds(o); return drag((p) => { did = true; stretch(s.m, o, clamp((p[0] - x) / Math.max(2, w), 0.1, 40), clamp((p[1] - y) / Math.max(2, h), 0.1, 40)); redraw(s.g); }, fin); }
          const t = hitAt(e); if (!t) { sel = null; frame(); props(); return; } sel = { g: t.g.id, m: t.m.id }; frame(); props(); const o = copyOf(t.m); return drag((p) => { const dx = p[0] - p0[0], dy = p[1] - p0[1]; if (!did && Math.hypot(dx, dy) * z < 3) return; did = true; Object.assign(t.m, shift(copyOf(o), dx, dy)); redraw(t.g); }, fin);
        }
        if (tool === "text") { const t = hitAt(e); return t && t.m.k === "text" ? writeText(t.g, t.m) : writeText(g, null, p0[0], p0[1] - size * 0.6); } if (tool === "date") return put(g, { k: "text", t: today(), x: p0[0], y: n1(p0[1] - size * 0.6), size, color, font, bold });
        const [X, Y] = p0, ink = (pts) => put(g, { k: "ink", straight: true, pts: pts.map((q) => [n1(X + q[0]), n1(Y + q[1])]), w: Math.max(lw, 1.8), color }, true); if (tool === "check") return ink([[-6, 0], [-1.5, 5], [7, -6]]); if (tool === "cross") return ink([[-5, -5], [5, 5], [0, 0], [5, -5], [-5, 5]]);
        const clear = () => { const t = svg.querySelector("[data-m=now]"); if (t) t.remove(); }, tmp = (m) => { clear(); svg.insertAdjacentHTML("beforeend", svgOf({ ...m, id: "now" })); };
        if (tool === "pen" || tool === "mark") { const m = tool === "pen" ? { k: "ink", pts: [p0], w: lw, color } : { k: "mark", pts: [p0], w: 12, color: mcolor }; tmp(m); return drag((p, ev) => { const L = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; for (const q of L.length ? L.map((c) => spot(c, g)) : [p]) { const b = m.pts[m.pts.length - 1]; if (Math.hypot(q[0] - b[0], q[1] - b[1]) * z < 1.5) continue; if (ev.shiftKey && tool === "mark") m.pts = [m.pts[0], [q[0], m.pts[0][1]]]; else m.pts.push(q); } tmp(m); }, () => { clear(); put(g, m, true); }); }
        const k = tool === "shapes" ? shape : tool; let m = null; return drag(([x, y], ev) => {
          if (k === "line" || k === "arrow") { if (ev.shiftKey) { if (Math.abs(x - X) > Math.abs(y - Y)) y = Y; else x = X; } m = { k, x1: X, y1: Y, x2: x, y2: y, color, lw }; }
          else { let w = Math.abs(x - X), h = Math.abs(y - Y); if (ev.shiftKey && k !== "hl" && k !== "cover") w = h = Math.max(w, h); m = { k, x: n1(x < X ? X - w : X), y: n1(y < Y ? Y - h : Y), w: n1(w), h: n1(h), color: k === "hl" ? mcolor : k === "cover" ? "#ffffff" : color, lw }; } tmp(m);
        }, () => { clear(); if (!m) return; const [, , w, h] = bounds(m); if (Math.max(w, h) * z > 4) put(g, m, k === "hl" || k === "cover"); });
      };
      const middle = () => { const M = $(".pdx-main"), g = P.pages[page] || P.pages[0], r = elOf(g).getBoundingClientRect(), q = M.getBoundingClientRect(), [w, h] = sizeOf(g), k = r.width / w; return { g, w, h, x: w / 2, y: clamp((q.top + q.height / 2 - r.top) / k, Math.min(40, h / 2), Math.max(h / 2, h - 40)) }; };
      const placePic = async () => { const p = await NX.pick(body, RX.pic); if (!p || gone) return; try { const id = await loadPic(await fileBlob(p)), g = pics.get(id), c = middle(), k = Math.min(c.w * 0.4 / g.w, c.h * 0.4 / g.h, 1); put(c.g, { k: "img", img: id, x: n1(c.x - g.w * k / 2), y: n1(Math.max(0, c.y - g.h * k / 2)), w: n1(g.w * k), h: n1(g.h * k) }); } catch (e) { NX.toast(e.message); } };
      // signatures: drawn once, kept on this computer only, and put on the page with a click
      const signs = () => NX.data("pdf-signs", []) || [], signSvg = (s) => `<svg viewBox="-3 -3 106 ${100 * s.r + 6}" aria-hidden="true">${s.s.map((L) => `<path d="${curve(L.map((p) => [p[0] * 100, p[1] * 100 * s.r]))}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg>`;
      const putSign = (s) => { const c = middle(), w = Math.min(160, c.w * 0.4); put(c.g, { k: "sign", s: s.s, x: n1(c.x - w / 2), y: n1(c.y - w * s.r / 2), w: n1(w), h: n1(w * s.r), color }); };
      const signFly = (at) => {
        if (!signs().length) return signDraw(); const f = NX.flyout(body, at || $("[data-t=sign]"), `<h4>Your signatures</h4><div class="pdx-signs">${signs().map((s, i) => `<span><button data-s="${i}" aria-label="Signature ${i + 1}">${signSvg(s)}</button><button data-d="${i}" aria-label="Delete this signature" title="Delete">${I.bin}</button></span>`).join("")}</div><button class="btn" data-n>${I.plus} Draw a new one</button><small>They stay on this computer.</small>`, "pdx-fly"); if (!f) return;
        f.onclick = (e) => { const a = e.target.closest("[data-s]"), d = e.target.closest("[data-d]"), n = e.target.closest("[data-n]"); if (!a && !d && !n) return; f.end(); if (d) { NX.setData("pdf-signs", signs().filter((_, i) => i !== +d.dataset.d)); if (signs().length) signFly(at); } else if (a) putSign(signs()[+a.dataset.s]); else signDraw(); };
      };
      const signDraw = () => {
        const o = document.createElement("div"); o.className = "pdx-over"; o.innerHTML = '<form class="pdx-card" role="dialog" aria-label="Draw your signature"><h3>Draw your signature</h3><p>Use the mouse, the touchpad, a pen or your finger.</p><div class="pdx-pad"><svg></svg><i></i></div><footer><button type="button" class="btn" data-k="clear">Clear</button><span></span><button type="button" class="btn" data-k="no">Cancel</button><button class="btn primary" disabled>Use it</button></footer></form>'; body.appendChild(o);
        const pad = o.querySelector(".pdx-pad"), sv = o.querySelector("svg"), yes = o.querySelector("footer .primary"); let S = []; const paint = () => { sv.innerHTML = S.map((L) => `<path d="${curve(L)}" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`).join(""); yes.disabled = !S.length; };
        pad.onpointerdown = (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } const r = pad.getBoundingClientRect(), k = r.width / pad.offsetWidth || 1, at = (q) => [n1((q.clientX - r.left) / k), n1((q.clientY - r.top) / k)], L = [at(e)]; S.push(L); pad.onpointermove = (v) => { const C = v.getCoalescedEvents ? v.getCoalescedEvents() : []; for (const q of C.length ? C : [v]) { const p = at(q), b = L[L.length - 1]; if (Math.hypot(p[0] - b[0], p[1] - b[1]) > 2) L.push(p); } paint(); }; pad.onpointerup = pad.onpointercancel = () => { pad.onpointermove = null; }; paint(); };
        o.onclick = (e) => { const k = e.target.closest("[data-k]"); if (!k) return; if (k.dataset.k === "clear") { S = []; paint(); } else o.remove(); }; o.onkeydown = (e) => { if (e.key === "Escape") { e.stopPropagation(); o.remove(); } };
        o.querySelector("form").onsubmit = (e) => { e.preventDefault(); if (!S.length) return; const X = S.flat().map((p) => p[0]), Y = S.flat().map((p) => p[1]), a = Math.min(...X), b = Math.min(...Y), w = Math.max(20, Math.max(...X) - a), h = Math.max(8, Math.max(...Y) - b), f = (v) => Math.round(v * 1e4) / 1e4, s = { r: f(h / w), s: S.map((L) => L.map((p) => [f((p[0] - a) / w), f((p[1] - b) / h)])) }; NX.setData("pdf-signs", [s, ...signs()].slice(0, 6)); o.remove(); putSign(s); }; o.querySelector("[data-k=no]").focus();
      };

      // ---------- the Pages view ----------
      const pagesView = () => {
        body.innerHTML = head(`<div class="pdx-tools" role="toolbar" aria-label="Pages">${[["left", "Turn left"], ["right", "Turn right"], ["back", "Move earlier"], ["fwd", "Move later"], ["out", "Take out as a new PDF"]].map(([k, n]) => `<button data-g="${k}" title="${n}" aria-label="${n}">${I[k]}</button>`).join("")}<button data-g="del" title="Delete (Del)" aria-label="Delete pages">${I.bin}</button><button data-g="add" class="pdx-add" title="Add pages">${I.plus}<span>Add</span></button></div>`) + '<div class="pdx-props"></div><div class="pdx-grid" tabindex="0" role="listbox" aria-multiselectable="true" aria-label="Pages"></div>';
        $(".pdx-ed").onclick = (e) => { const t = e.target.closest("[data-g]"), b = e.target.closest("[data-e]"); if (t) return pageDo(t.dataset.g, t); if (b) common(b.dataset.e, b); }; const G = $(".pdx-grid"), noMark = () => G.querySelectorAll(".to,.to2").forEach((x) => x.classList.remove("to", "to2"));
        G.onclick = (e) => { const c = e.target.closest(".pdx-cell"); if (!c) { pick.clear(); return marks(); } const i = [...G.children].indexOf(c), id = P.pages[i].id; if (e.shiftKey && last >= 0) for (let k = Math.min(i, last); k <= Math.max(i, last); k++) pick.add(P.pages[k].id); else if (e.ctrlKey || e.target.closest(".pdx-ck")) { if (!pick.delete(id)) pick.add(id); } else pick = new Set(pick.has(id) && pick.size === 1 ? [] : [id]); last = i; marks(); };
        G.ondblclick = (e) => { const c = e.target.closest(".pdx-cell"); if (c) { page = [...G.children].indexOf(c); show("write"); } };
        G.ondragstart = (e) => { const c = e.target.closest(".pdx-cell"); if (!c) return; if (!pick.has(c.dataset.id)) { pick = new Set([c.dataset.id]); marks(); } e.dataTransfer.setData("application/x-nx-pdfpage", "1"); e.dataTransfer.effectAllowed = "move"; G.classList.add("moving"); }; G.ondragend = () => { G.classList.remove("moving"); noMark(); };
        G.ondragover = (e) => { if (!G.classList.contains("moving")) return; e.preventDefault(); noMark(); const c = e.target.closest(".pdx-cell"); if (c) { const r = c.getBoundingClientRect(); c.classList.add(e.clientX < r.left + r.width / 2 ? "to" : "to2"); } }; G.ondrop = (e) => { const c = G.querySelector(".to,.to2"); if (!G.classList.contains("moving") || !c) return; e.preventDefault(); e.stopPropagation(); G.classList.remove("moving"); moveTo([...G.children].indexOf(c) + (c.classList.contains("to2") ? 1 : 0)); noMark(); }; grid(); G.focus({ preventScroll: true });
      };
      const grid = () => { const G = $(".pdx-grid"); if (!G || mode !== "pages") return; const top = G.scrollTop; G.innerHTML = P.pages.map((g, i) => { const [w, h] = sizeOf(g); return `<div class="pdx-cell" data-id="${g.id}" draggable="true" role="option" aria-label="Page ${i + 1}"><span class="pdx-hold">${paper(g, 150 / Math.max(w, h), "pdx-thumb")}</span><i class="pdx-ck">${I.check}</i><small>${i + 1}</small></div>`; }).join(""); lazy(G); G.scrollTop = top; marks(); stepButtons(); };
      const marks = () => { const G = $(".pdx-grid"); if (!G) return; [...G.children].forEach((c) => { const on = pick.has(c.dataset.id); c.classList.toggle("on", on); c.setAttribute("aria-selected", on); }); const n = pick.size, t = P.pages.length; $(".pdx-props").innerHTML = `<p>${n ? (n === 1 ? "1 page picked" : n + " pages picked") + ". Drag to move." : (t === 1 ? "1 page" : t + " pages") + ". Click one to pick it, drag to change the order, double-click to write on it."}</p>`; body.querySelectorAll("[data-g]").forEach((b) => { if (b.dataset.g !== "add") b.disabled = !n; }); };
      const moveTo = (at) => { const L = P.pages.filter((g) => pick.has(g.id)); if (!L.length) return; const N = [...P.pages.slice(0, at).filter((g) => !pick.has(g.id)), ...L, ...P.pages.slice(at).filter((g) => !pick.has(g.id))]; if (N.every((g, i) => g === P.pages[i])) return; keep(); P.pages = N; grid(); changed(); };
      // turning a page takes everything on it along: lines and boxes turn too, words and pictures stay the right way up at the same spot
      const turnPage = async (g, cw) => {
        const [w, h] = sizeOf(g), pt = (p) => (cw ? [n1(h - p[1]), n1(p[0])] : [n1(p[1]), n1(w - p[0])]);
        for (const m of g.marks) {
          if (m.back) { m.img = await turnPic(m.img, cw); [m.w, m.h] = [m.h, m.w]; } else if (m.pts && !m.straight) m.pts = m.pts.map(pt); else if (m.x1 != null) { [m.x1, m.y1] = pt([m.x1, m.y1]); [m.x2, m.y2] = pt([m.x2, m.y2]); }
          else if (["hl", "box", "oval", "cover"].includes(m.k)) { const a = pt([m.x, m.y]), b = pt([m.x + m.w, m.y + m.h]); m.x = Math.min(a[0], b[0]); m.y = Math.min(a[1], b[1]); [m.w, m.h] = [m.h, m.w]; } else { const [x, y, a, b] = bounds(m), c = pt([x + a / 2, y + b / 2]); shift(m, c[0] - x - a / 2, c[1] - y - b / 2); }
        }
        if (g.s == null) [g.w, g.h] = [h, w]; else g.turn = (g.turn + (cw ? 90 : 270)) % 360;
      };
      const pageDo = async (k, at) => {
        if (k === "add") { const r = at.getBoundingClientRect(); return NX.menu(r.left, r.bottom + 6, [["Pages from a PDF", () => addFrom("pdf"), "pdfview"], ["A picture", () => addFrom("pic"), "photos"], ["An empty page", addEmpty, "ftext"]]); } const L = P.pages.filter((g) => pick.has(g.id)); if (!L.length) return;
        if (k === "del") { if (L.length === P.pages.length) return NX.toast("A PDF needs at least one page."); keep(); P.pages = P.pages.filter((g) => !pick.has(g.id)); pick.clear(); last = -1; grid(); changed(); } if (k === "left" || k === "right") { keep(); for (const g of L) await turnPage(g, k === "right"); grid(); changed(); }
        if (k === "back") moveTo(Math.max(0, P.pages.indexOf(L[0]) - 1)); if (k === "fwd") moveTo(Math.min(P.pages.length, P.pages.indexOf(L[L.length - 1]) + 2));
        if (k === "out") { say("Saving..."); try { const dir = file.path ? NX.fs.parent(file.path) : file.dir, r = await NX.apiUpload(dir, file.name.replace(/\.pdf$/i, "") + (L.length === 1 ? " page " + (P.pages.indexOf(L[0]) + 1) : " pages") + ".pdf", new Blob([await make(L)], { type: "application/pdf" })); win.lastSaved = r.path; if (NX.filesChanged) NX.filesChanged(); NX.toast("Saved as " + r.name + ".", () => NX.open("files", { path: NX.fs.parent(r.path) })); } catch (e) { NX.toast(e.message); } say(); }
      };
      const spotFor = () => { let n = P.pages.length; P.pages.forEach((g, i) => { if (pick.has(g.id)) n = i + 1; }); return n; };
      const insert = (L) => { if (!L.length) return; keep(); P.pages.splice(spotFor(), 0, ...L); pick = new Set(L.map((g) => g.id)); grid(); changed(); const c = $(".pdx-cell.on"); if (c) c.scrollIntoView({ block: "nearest" }); }, addEmpty = () => { const [w, h] = sizeOf(P.pages[Math.max(0, spotFor() - 1)]); insert([{ id: uid(), w, h, turn: 0, marks: [] }]); };
      const addFrom = async (k) => { const p = await NX.pick(body, k === "pdf" ? { ...RX.pdf, title: "Add pages from a PDF" } : RX.pic); if (!p || gone) return; say("Adding..."); try { const L = k === "pdf" ? await addDoc(p) : [await picPage(p)]; say(); insert(L); } catch (e) { say(); NX.toast(e.message); } };

      // ---------- keys, closing ----------
      const onKey = (e) => {
        if (!P || !mode || mode === "read" || ta || !win.el.classList.contains("active") || $(".pdx-over,.nx-ask,.nx-fly") || (e.target.matches && (e.target.matches("input:not([type=range]),textarea,select") || (!body.contains(e.target) && e.target !== document.body && !win.el.contains(e.target))))) return;
        const k = e.key.toLowerCase(), c = e.ctrlKey && !NX.nxKey(e) && !e.altKey, eat = () => { e.preventDefault(); e.stopPropagation(); }; if (c && k === "z") { eat(); return e.shiftKey ? step(redo, undo) : step(undo, redo); } if (c && k === "y") { eat(); return step(redo, undo); } if (c && k === "s") { eat(); return save(false); } if (NX.ctrl(e) && !c || NX.nxKey(e) || e.altKey) return;
        if (mode === "pages") {
          if (c && k === "a") { eat(); pick = new Set(P.pages.map((g) => g.id)); return marks(); } if (c) return; if (k === "delete" || k === "backspace") { eat(); return pageDo("del"); } if (k === "escape" && pick.size) { eat(); pick.clear(); return marks(); }
          if (/^arrow/.test(k)) { eat(); const G = $(".pdx-grid"), y = G.children[0].offsetTop, per = [...G.children].filter((x) => x.offsetTop === y).length, d = { arrowleft: -1, arrowright: 1, arrowup: -per, arrowdown: per }[k], i = last < 0 ? 0 : clamp(last + d, 0, P.pages.length - 1); last = i; if (!e.shiftKey) pick.clear(); pick.add(P.pages[i].id); marks(); G.children[i].scrollIntoView({ block: "nearest" }); } return;
        }
        if (c) { if (k === "d") { eat(); dupSel(); } if (k === "=" || k === "+") { eat(); zoomTo(z * 1.25); } if (k === "-") { eat(); zoomTo(z * 0.8); } if (k === "0") { eat(); fit = true; sheets(); } return; } const s = selM();
        if (s && (k === "delete" || k === "backspace")) { eat(); return delSel(); } if (s && /^arrow/.test(k)) { eat(); slide(); const d = e.shiftKey ? 10 : 1; shift(s.m, k === "arrowleft" ? -d : k === "arrowright" ? d : 0, k === "arrowup" ? -d : k === "arrowdown" ? d : 0); redraw(s.g); return changed(); } if (s && k === "enter" && s.m.k === "text" && !e.target.closest("button")) { eat(); return writeText(s.g, s.m); }
        if (k === "escape") { if (sel || tool !== "sel") { eat(); sel = null; setTool("sel"); frame(); } return; } const t = TOOLS.find((x) => x[2] && x[2] === k); if (t) { eat(); setTool(t[0], $(`[data-t="${t[0]}"]`)); }
      };
      document.addEventListener("keydown", onKey, true); let rt = 0; const ro = new ResizeObserver(() => { if (mode !== "write" || !fit || !P || ta) return; clearTimeout(rt); rt = setTimeout(() => { if (!gone && mode === "write" && !ta) sheets(); }, 120); }); ro.observe(body);
      const go = async (o) => { o = o || {}; if (o.join && can) return join(o.join); if (o.pics && can) return fromPics(o.pics); await load(o.path); if (o.edit && file && can && mode === "read") await edit(o.edit === true ? "write" : o.edit); };
      win.unsaved = () => (P && dirty ? file.name : ""); win.rescue = async () => { endText(); return NX.apiUpload(file.path ? NX.fs.parent(file.path) : file.dir || await NX.folder("Documents"), file.name.replace(/\.pdf$/i, "") + " (not saved yet).pdf", new Blob([await make(P.pages)], { type: "application/pdf" })); };
      win.mayClose = async () => { endText(); return !P || !dirty ? true : ask(); }; win.onopts = async (o) => { if (!o || !(o.path || o.join || o.pics)) return; endText(); if (dirty && P && !(await ask())) return; go(o); };
      win.onclose = () => { gone = true; off(); clearTimeout(rt); ro.disconnect(); document.removeEventListener("keydown", onKey, true); };
      win.pv = { p: () => P, put, setTool, save, make, show, grid, sheets, insert, pageDo, addDoc, picPage, pick: (L) => { pick = new Set(L.map((i) => P.pages[i].id)); marks(); }, sel: () => sel, z: () => z, mode: () => mode, dirty: () => dirty, busy: () => !!$(".pdx-busy") };
      go(opts);
    } };
})();
