// Two apps that came with 4.9.1. Phone Share: files between this computer and a phone on the same Wi-Fi, with a code the
// phone's camera scans (system/helper/share.js). Fonts: every font on the computer, adding your own (system/helper/fonts.js).
"use strict";
(function () {
  const NX = window.NX, E = NX.esc, size = (n) => (n < 1000 ? n + " B" : n < 1e6 ? Math.round(n / 1e3) + " KB" : n < 1e9 ? (n / 1e6).toFixed(1) + " MB" : (n / 1e9).toFixed(2) + " GB"), ago = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  // ---------- Phone Share ----------
  let waiting = []; // files picked in File Explorer before the app was open
  NX.sendToPhone = (paths) => { const w = NX.wins.get("phoneshare"); if (w && w.share) { w.share.add(paths); NX.open("phoneshare"); } else { waiting = [...paths]; NX.open("phoneshare"); } };
  NX.apps.phoneshare = { name: "Phone Share", icon: "phoneshare", builtIn: true, category: "Utilities", w: 820, h: 600, minW: 340, minH: 420, desc: "Send photos and files between your phone and this computer by scanning a code.",
    open(body, win) {
      body.classList.add("psh"); let S = null, timer = null, dead = false, drawn = "", known = null, paths = [...waiting]; waiting = [];
      body.innerHTML = `<div class="psh-l"><div class="psh-qr" aria-live="polite"></div><b class="psh-h"></b><p class="psh-p"></p><div class="psh-u"></div></div><div class="psh-r"><section><header><h3>For the phone</h3><button class="btn sm" data-a="pick">${NX.ti.plus || "+"} Add a file</button></header><div class="psh-give"></div></section><section><header><h3>From the phone</h3><button class="btn sm" data-a="dir">Open Downloads</button></header><div class="psh-got"></div></section></div>`;
      const $ = (s) => body.querySelector(s), kind = (n) => (/\.(jpe?g|png|gif|webp|heic|bmp|svg)$/i.test(n) ? "photos" : /\.(mp4|mov|webm|mkv|mp3|m4a|wav|ogg)$/i.test(n) ? "media" : /\.pdf$/i.test(n) ? "pdf" : /\.(docx?|rtf|html?)$/i.test(n) ? "write" : /\.(xlsx|csv)$/i.test(n) ? "sheets" : /\.pptx$/i.test(n) ? "slides" : "ftext");
      const code = (u) => { if (!window.qrcode) return ""; const q = window.qrcode(0, "M"); q.addData(u); q.make(); return q.createSvgTag({ cellSize: 6, margin: 3, scalable: true }); };
      const draw = () => {
        if (!S) return; const key = JSON.stringify([S.on, S.url, S.phone, S.busy, S.files, S.got, S.texts]); if (key === drawn) return; const first = !drawn; drawn = key;
        if ($(".psh-qr").dataset.u !== (S.url || "off")) { $(".psh-qr").dataset.u = S.url || "off"; $(".psh-qr").innerHTML = S.url ? code(S.url) : NX.icon("phoneshare", 96); }
        $(".psh-h").textContent = !S.on ? "Phone Share is closed" : S.phone ? "Your phone is connected" : "Scan this with your phone's camera"; $(".psh-h").classList.toggle("ok", !!S.phone);
        $(".psh-p").textContent = !S.on ? "It closes by itself when nothing is using it." : S.phone ? (S.busy ? "Getting a file..." : "Send things from the phone, or add files here for it to take.") : "The phone and this computer have to be on the same Wi-Fi. Nothing to install on the phone.";
        $(".psh-u").innerHTML = S.on ? `<small>Or type this on the phone:</small><code>${E(S.url)}</code>` : `<button class="btn primary" data-a="start">Open it again</button>`;
        $(".psh-give").innerHTML = S.files.length ? S.files.map((f) => `<div class="psh-f">${NX.icon(kind(f.name), 26)}<span><b>${E(f.name)}</b><small>${size(f.size)}${f.taken ? ", on the phone" : ""}</small></span><button class="wv-b" data-x="${E(f.id)}" title="Take it off the list" aria-label="Take ${E(f.name)} off the list">${NX.icon("close", 12)}</button></div>`).join("") : `<p class="psh-none">Add files here, or right-click one in File Explorer and pick Send to my phone.</p>`;
        const G = [...S.texts.map((t) => ({ at: t.at, t })), ...S.got.map((f) => ({ at: f.at, f }))].sort((a, b) => b.at - a.at);
        $(".psh-got").innerHTML = G.length ? G.map(({ f, t }) => (f ? `<div class="psh-f">${NX.icon(kind(f.name), 26)}<span><b>${E(f.name)}</b><small>${size(f.size)}, ${ago(f.at)}</small></span><button class="btn sm" data-open="${E(f.path)}">Open</button></div>` : `<div class="psh-f">${NX.icon("ftext", 26)}<span><b class="psh-t">${E(t.text.slice(0, 300))}</b><small>Words, ${ago(t.at)}</small></span>${/^https?:\/\/\S+$/i.test(t.text) ? `<button class="btn sm" data-go="${E(t.id)}">Open</button>` : ""}<button class="btn sm" data-cp="${E(t.id)}">Copy</button></div>`)).join("") : `<p class="psh-none">Photos, files and words you send from the phone show up here.</p>`;
        if (!first && known != null && S.got.length > known) { const f = S.got[0]; NX.toast((S.got.length - known > 1 ? S.got.length - known + " files" : f.name) + " came in from your phone."); if (NX.filesChanged) NX.filesChanged(); } known = S.got.length;
      };
      const fail = (e) => { $(".psh-qr").innerHTML = NX.icon("phoneshare", 96); $(".psh-qr").dataset.u = "err"; $(".psh-h").textContent = "Not connected yet"; $(".psh-p").textContent = e.message || "It couldn't be opened."; $(".psh-u").innerHTML = `<button class="btn primary" data-a="start">Try again</button>${NX.native ? `<button class="btn" data-a="wifi">Wi-Fi settings</button>` : ""}`; drawn = ""; };
      const give = async (L) => { paths = [...new Set(L)]; if (S && S.on) try { S = await NX.api("POST", "/share/files", { paths }); draw(); } catch (e) { NX.toast(e.message); } };
      async function start() { if (!NX.native) return fail(new Error("Phone Share works on the real Nebulux OS, not in the web page.")); try { S = await NX.api("POST", "/share/start"); if (dead) return; draw(); if (paths.length) await give(paths); tick(); } catch (e) { if (!dead) fail(e); } }
      const tick = () => { clearTimeout(timer); timer = setTimeout(async () => { if (dead) return; try { S = await NX.api("GET", "/share"); draw(); } catch (e) { /* the next one */ } if (!dead && S && S.on) tick(); }, 1500); };
      body.addEventListener("click", async (e) => {
        const b = e.target.closest("button"); if (!b) return; const d = b.dataset, a = d.a;
        if (a === "start") return start(); if (a === "wifi") return NX.open("settings", { page: "wifi" }); if (a === "dir") return NX.open("files", { path: await NX.folder("Downloads") });
        if (a === "pick") { const p = await NX.pick(body, { title: "Pick a file for the phone", ok: "Add", place: "Pictures" }); if (p) give([...paths, p]); return; }
        if (d.x) return give(S.files.filter((f) => f.id !== d.x).map((f) => f.path)); if (d.open) return NX.openFile({ name: NX.fs.base(d.open), path: d.open });
        const t = S && S.texts.find((x) => x.id === (d.cp || d.go)); if (t && d.go) return NX.open("browser", { url: t.text }); if (t) navigator.clipboard.writeText(t.text).then(() => NX.toast("Copied."), () => NX.toast("It couldn't be copied."));
      });
      const old = win.onclose; win.onclose = (...a) => { dead = true; clearTimeout(timer); if (NX.native) NX.api("POST", "/share/stop").catch(() => {}); return old && old.apply(win, a); };
      win.share = { add: (L) => give([...paths, ...L]), state: () => S, start }; start();
    } };

  // ---------- Fonts ----------
  const FRX = /\.(ttf|otf|ttc)$/i, WORDS = "The quick brown fox jumps over the lazy dog";
  // fonts the person added are drawn by the desktop at once, without starting it again
  NX.loadFonts = async () => { if (!NX.native) return; try { const r = await NX.api("GET", "/fonts"); let st = document.getElementById("nx-fonts"); if (!st) { st = document.createElement("style"); st.id = "nx-fonts"; document.head.appendChild(st); } const base = NX.rawURL("").split("&path=")[0]; st.textContent = (r.own || []).map((f) => `@font-face{font-family:${JSON.stringify(f.name)};src:url("${base}&font=${encodeURIComponent(f.file)}");font-weight:${/bold/i.test(f.style) ? 700 : 400};font-style:${/ital|obli/i.test(f.style) ? "italic" : "normal"};font-display:swap}`).join("\n"); if (NX.fontsChanged) NX.fontsChanged(); return r; } catch (e) { return null; } };
  NX.installFonts = async (paths) => { try { const r = await NX.api("POST", "/fonts/add", { paths }); await NX.loadFonts(); NX.toast(r.added.length === 1 ? r.added[0].name + " is installed." : r.added.length + " fonts are installed."); document.dispatchEvent(new CustomEvent("nx:fonts")); return r; } catch (e) { NX.toast(e.message); return null; } };
  NX.apps.fonts = { name: "Fonts", icon: "fonts", builtIn: true, category: "Utilities", w: 900, h: 640, minW: 340, minH: 420, desc: "See every font on this computer, try them with your own words, and add more.",
    open(body, win, opts) {
      body.classList.add("fnt"); let R = { fonts: [], own: [] }, px = 30, only = false, words = "", dead = false, seenL = [];
      body.innerHTML = `<div class="fnt-bar"><input type="search" class="fnt-q" placeholder="Find a font" aria-label="Find a font"><input class="fnt-w" placeholder="Try your own words" aria-label="Words to show" maxlength="120"><label class="fnt-s">Size<input type="range" min="14" max="72" value="30" aria-label="Size"></label><button class="btn sm" data-a="own" aria-pressed="false">Added by me</button><button class="btn sm primary" data-a="add">Add a font</button></div><div class="fnt-list" tabindex="0" aria-label="Fonts"></div><div class="fnt-foot"></div>`;
      const $ = (s) => body.querySelector(s), list = $(".fnt-list"), q = $(".fnt-q");
      const draw = () => { const f = q.value.trim().toLowerCase(), mine = new Map(); R.own.forEach((o) => { if (!mine.has(o.name)) mine.set(o.name, []); mine.get(o.name).push(o); }); seenL = R.fonts.filter((n) => (!f || n.toLowerCase().includes(f)) && (!only || mine.has(n)));
        list.innerHTML = seenL.map((n) => { const o = mine.get(n), odd = /emoji|symbol|dingbat/i.test(n); return `<div class="fnt-f"><header><b>${E(n)}</b>${o ? `<small>${o.map((x) => E(x.style)).join(", ")}${o[0].by ? " by " + E(o[0].by.slice(0, 60)) : ""}</small><button class="btn sm" data-rm="${E(n)}">Remove</button>` : ""}<button class="btn sm" data-use="${E(n)}">Copy name</button></header><p style='font-family:${NX.fontCSS(n)};font-size:${px}px'>${E(words || (odd && /emoji/i.test(n) ? "\u{1F600} \u{1F680} \u{2B50} \u{1F431} \u{1F355}" : WORDS))}</p></div>`; }).join("") || `<p class="psh-none">${only && !f ? "You haven't added any fonts yet. Press Add a font, or right-click a font file in File Explorer and pick Install." : "No font is called that."}</p>`;
        $(".fnt-foot").textContent = seenL.length + (seenL.length === 1 ? " font" : " fonts") + (R.own.length ? ", " + mine.size + " added by you" : ""); };
      const load = async () => { const r = NX.native ? await NX.loadFonts() : null; if (dead) return; R = r || { fonts: await NX.fontList(), own: [] }; draw(); };
      q.oninput = draw; $(".fnt-w").oninput = (e) => { words = e.target.value; draw(); }; $(".fnt-s input").oninput = (e) => { px = +e.target.value; list.querySelectorAll("p").forEach((p) => (p.style.fontSize = px + "px")); };
      body.addEventListener("click", async (e) => { const b = e.target.closest("button"); if (!b || b.closest(".nx-ask")) return; const d = b.dataset;
        if (d.a === "own") { only = !only; b.classList.toggle("on", only); b.setAttribute("aria-pressed", only); return draw(); }
        if (d.a === "add") { if (!NX.native) return NX.toast("Fonts can be added on the real Nebulux OS."); const p = await NX.pick(body, { title: "Pick a font file (.ttf, .otf)", rx: FRX, ok: "Install", place: "Downloads" }); if (p) { await NX.installFonts([p]); load(); } return; }
        if (d.use) return navigator.clipboard.writeText(d.use).then(() => NX.toast("Copied."), () => {});
        if (d.rm && (await NX.ask(body, { title: "Remove " + d.rm + "?", text: "Documents that use it will show another font. You can add it again later.", ok: "Remove", danger: true }))) { try { await NX.api("POST", "/fonts/remove", { files: R.own.filter((o) => o.name === d.rm).map((o) => o.file) }); await load(); } catch (er) { NX.toast(er.message); } } });
      const again = () => load(); document.addEventListener("nx:fonts", again); const old = win.onclose; win.onclose = (...a) => { dead = true; document.removeEventListener("nx:fonts", again); return old && old.apply(win, a); };
      // a font file, opened from File Explorer: what it looks like in each size, and Install
      const view = async (path) => { let n; try { n = await NX.api("POST", "/fonts/look", { path }); } catch (er) { return NX.toast(er.message); } const fam = "nxv" + Math.random().toString(36).slice(2), f = new FontFace(fam, `url("${NX.rawURL(path)}")`); try { await f.load(); document.fonts.add(f); } catch (er) { /* the names still show */ }
        const old2 = body.querySelector(".fnt-v"); if (old2) old2.remove(); const v = document.createElement("div"); v.className = "fnt-v"; v.innerHTML = `<header><button class="btn sm" data-v="back">All fonts</button><span><b>${E(n.family)}</b><small>${E([n.style, n.version, n.by && "by " + n.by, n.glyphs && n.glyphs + " characters"].filter(Boolean).join(", ").slice(0, 200))}</small></span><button class="btn primary" data-v="in"${n.installed ? " disabled" : ""}>${n.installed ? "Installed" : "Install"}</button></header><div class="fnt-vs" style="font-family:${fam}"><p style="font-size:30px">ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>abcdefghijklmnopqrstuvwxyz<br>0123456789 .,:;!? &amp; $ % @ #</p>${[12, 18, 24, 36, 48, 72].map((s) => `<div><small>${s}</small><p style="font-size:${s}px">${WORDS}</p></div>`).join("")}</div>`;
        body.appendChild(v); v.onclick = async (e) => { const k = e.target.closest("[data-v]"); if (!k) return; if (k.dataset.v === "back") { document.fonts.delete(f); return v.remove(); } k.disabled = true; const r = await NX.installFonts([path]); k.textContent = r ? "Installed" : "Install"; k.disabled = !!r; }; };
      win.fonts = { view, list: () => seenL, load }; load(); if (opts && opts.file) view(opts.file); else q.focus(); win.onopts = (o) => { if (o && o.file) view(o.file); };
    } };

  const of0 = NX.openFile; NX.openFile = (e, list) => { if (e && !e.dir && FRX.test(e.name || "") && NX.native) { const w = NX.wins.get("fonts"); if (w && w.fonts) { NX.open("fonts"); return w.fonts.view(e.path); } return NX.open("fonts", { file: e.path }); } return of0(e, list); };
  NX.FONTRX = FRX;
  setTimeout(() => { const go = () => (NX.me ? NX.loadFonts() : setTimeout(go, 5000)); go(); }, 6000);
})();
