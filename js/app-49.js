// Nebulux OS 4.8.1: Nebulux Translate (35 languages, finds the language by itself, word meanings), Nebulux Radio
// (thousands of real stations from around the world) and Nebulux Journal (a page a day, how you felt, and prompts).
"use strict";

// ---------- Nebulux Translate ----------
(function () {
  const LANGS = [["en", "English"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["it", "Italian"], ["pt", "Portuguese"], ["nl", "Dutch"], ["pl", "Polish"], ["ru", "Russian"], ["uk", "Ukrainian"], ["tr", "Turkish"], ["ar", "Arabic"], ["he", "Hebrew"], ["fa", "Persian"], ["hi", "Hindi"], ["bn", "Bengali"], ["ur", "Urdu"], ["zh-CN", "Chinese (Simplified)"], ["zh-TW", "Chinese (Traditional)"], ["ja", "Japanese"], ["ko", "Korean"], ["vi", "Vietnamese"], ["th", "Thai"], ["id", "Indonesian"], ["ms", "Malay"], ["tl", "Filipino"], ["sw", "Swahili"], ["sv", "Swedish"], ["no", "Norwegian"], ["da", "Danish"], ["fi", "Finnish"], ["el", "Greek"], ["cs", "Czech"], ["ro", "Romanian"], ["hu", "Hungarian"]];
  const NAME = Object.fromEntries(LANGS);
  // finding the language by itself: the alphabet first, then the most common little words
  const WORDS = {
    en: "the and is are you to of in it that this what was for with have not i my we",
    es: "el la los las que de y es en un una por para con no muy pero como yo esta",
    fr: "le la les des et est que un une pour pas je vous nous dans avec sur ce qui",
    de: "der die das und ist nicht ein eine ich du wir mit auf fur zu den sie es",
    it: "il lo la gli che di e un una per non sono come con questo ciao io mi",
    pt: "o a os as que de e um uma para com nao voce eu muito obrigado esta isso",
    nl: "de het een en is niet ik je van dat op te zijn met hoe wat",
    pl: "i w nie na sie jest to ze co jak tak ale do czy dzien",
    tr: "ve bir bu da de ne icin ben sen cok var degil nasil merhaba",
    id: "dan yang di ini itu saya tidak ada dengan untuk apa kamu terima kasih",
    sv: "och att det som en ar jag du inte pa med hur vad",
    vi: "la va cua co khong toi ban mot cho nay duoc",
  };
  const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  NX.langGuess = (text) => {
    const s = String(text || "");
    const by = [[/[぀-ヿ]/, "ja"], [/[가-힯]/, "ko"], [/[一-鿿]/, "zh-CN"], [/[฀-๿]/, "th"], [/[֐-׿]/, "he"], [/[؀-ۿ]/, /[پچژگی]/.test(s) ? "fa" : "ar"], [/[ऀ-ॿ]/, "hi"], [/[ঀ-৿]/, "bn"], [/[Ͱ-Ͽ]/, "el"], [/[Ѐ-ӿ]/, /[іїєґ]/.test(s) ? "uk" : "ru"]];
    for (const [re, l] of by) if (re.test(s)) return l;
    if (/[ăơưđẠ-ỹ]/.test(s)) return "vi";
    const w = fold(s).match(/[a-z]+/g) || []; if (!w.length) return null;
    let best = null, top = 0;
    for (const [l, list] of Object.entries(WORDS)) { const set = new Set(list.split(" ")); const n = w.filter((x) => set.has(x)).length; if (n > top) { top = n; best = l; } }
    if (!best) { if (/[ñ¿¡]/.test(s)) return "es"; if (/[çàèê]/.test(s)) return "fr"; if (/[ßäöü]/.test(s)) return "de"; if (/[ãõ]/.test(s)) return "pt"; return "en"; }
    return best;
  };
  // long text goes in pieces (the free service takes about 500 letters at a time), split at sentences
  const pieces = (t) => { const out = []; let cur = ""; for (const s of t.split(/(?<=[.!?\n])\s*/)) { if ((cur + " " + s).length > 450) { if (cur) out.push(cur); cur = s; while (cur.length > 450) { out.push(cur.slice(0, 450)); cur = cur.slice(450); } } else cur = cur ? cur + " " + s : s; } if (cur) out.push(cur); return out; };
  const unesc = (s) => { const d = document.createElement("textarea"); d.innerHTML = s; return d.value; };
  // the free service answers with up to 10 translations people and machines made; the one most of them agree on wins
  // (its own first answer can be a stray one, like "testvalue" for "hello")
  const nrm = (t) => fold(unesc(String(t || ""))).replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  const sim = (a, b) => { if (a === b) return 1; const A = new Set(a.split(" ")), B = new Set(b.split(" ")); let n = 0; A.forEach((x) => B.has(x) && n++); return n / (A.size + B.size - n || 1); };
  NX.translatePick = (src, j) => {
    const first = unesc((j.responseData && j.responseData.translatedText) || ""), ns = nrm(src);
    let C = (j.matches || []).filter((m) => m && m.translation && (+m.match >= 0.9 || m["created-by"] === "MT!")).map((m) => ({ t: unesc(m.translation).trim(), n: nrm(m.translation), q: +m.quality || 0, mt: m["created-by"] === "MT!" }));
    const notSame = C.filter((c) => c.n && c.n !== ns); if (notSame.length) C = notSame;
    if (C.length < 2) return C.length ? C[0].t : first;
    let best = null;
    for (const c of C) { c.s = C.reduce((a, o) => a + (o === c ? 0 : sim(c.n, o.n)), 0) + (c.q > 0 ? 0.2 : 0) + (c.mt ? 0.3 : 0); if (!best || c.s > best.s) best = c; }
    // the same words can come with better spelling: keep the one that starts and ends like the original
    const same = C.filter((c) => c.n === best.n), up = /^\p{Lu}/u.test(src.trim()), end = (src.trim().match(/[.?!]$/) || [""])[0];
    const cap = (t) => /^[\p{Lu}¿¡]/u.test(t) === up, ends = (t) => t.trim().endsWith(end), marks = (t) => (t.match(/[^\x00-\x7f]/g) || []).length;
    same.sort((a, b) => (cap(b.t) - cap(a.t)) || (ends(b.t) - ends(a.t)) || (marks(b.t) - marks(a.t)) || (b.q - a.q));
    return same[0].t.replace(/^[-\s]+/, "");
  };
  NX.translate = async (text, from, to) => {
    const out = [];
    for (const part of pieces(text)) {
      const u = "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(part) + "&langpair=" + encodeURIComponent(from + "|" + to) + "&mt=1&numres=10";
      const j = await (await fetch(u)).json();
      if (!j || !j.responseData || (j.responseStatus && +j.responseStatus !== 200)) throw new Error((j && j.responseDetails) || "The translation service didn't answer.");
      out.push(NX.translatePick(part, j));
    }
    return out.join(" ");
  };
  NX.define = async (word) => {
    const r = await fetch("https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(word.trim().toLowerCase()));
    if (r.status === 404) return null; const j = await r.json(); return Array.isArray(j) && j.length ? j : null;
  };
  const speak = (text, lang) => { const SS = window.speechSynthesis; if (!SS || !text) return false; SS.cancel(); const u = new SpeechSynthesisUtterance(text.slice(0, 3000)); u.lang = lang; const v = SS.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase())); if (v) u.voice = v; SS.speak(u); return true; };

  NX.apps.translate = { name: "Nebulux Translate", icon: "translate", builtIn: true, category: "Utilities", rating: "4.7", size: "1 MB", w: 940, h: 620, minW: 360, minH: 440,
    desc: "Translate words, sentences and whole pages between 35 languages. It finds the language you typed by itself, reads both sides out loud, keeps your recent translations, and looks up what English words mean.",
    open(body, win, opts) {
      body.classList.add("tr");
      const st = Object.assign({ from: "auto", to: "es" }, NX.data("tr-langs", {}));
      const opt = (sel, auto) => (auto ? `<option value="auto"${sel === "auto" ? " selected" : ""}>Find the language</option>` : "") + LANGS.map(([c, n]) => `<option value="${c}"${c === sel ? " selected" : ""}>${n}</option>`).join("");
      body.innerHTML = `<div class="tr-tabs"><button class="tr-tab on" data-t="tr">${NX.icon("translate", 18)} Translate</button><button class="tr-tab" data-t="df">${NX.icon("notebook", 18)} Meanings</button></div>
        <section class="tr-main" data-p="tr">
          <div class="tr-bar"><select class="tr-from" aria-label="Translate from">${opt(st.from, true)}</select><button class="wv-b tr-swap" title="Swap languages" aria-label="Swap languages">${NX.icon("reload", 18)}</button><select class="tr-to" aria-label="Translate to">${opt(st.to)}</select></div>
          <div class="tr-panes"><div class="tr-pane"><textarea class="tr-in" placeholder="Type or paste words to translate" spellcheck="false" maxlength="5000"></textarea><div class="tr-foot"><span class="tr-det"></span><span class="tr-n">0 / 5000</span><button class="wv-b" data-a="say-in" title="Read out loud" aria-label="Read out loud">${NX.icon("sound", 16)}</button><button class="wv-b" data-a="clear" title="Clear" aria-label="Clear">${NX.icon("close", 16)}</button></div></div>
            <div class="tr-pane out"><div class="tr-out" aria-live="polite"></div><div class="tr-foot"><span class="tr-state"></span><button class="wv-b" data-a="star" title="Keep in your Phrasebook" aria-label="Keep in your Phrasebook">${NX.icon("starline", 16)}</button><button class="wv-b" data-a="say-out" title="Read out loud" aria-label="Read out loud">${NX.icon("sound", 16)}</button><button class="wv-b" data-a="copy" title="Copy" aria-label="Copy">${NX.icon("copy", 16)}</button></div></div></div>
          <div class="tr-hist"><div class="tr-hv"><button class="on" data-hv="recent">Recent</button><button data-hv="book">Phrasebook</button></div><div class="tr-hl"></div></div>
        </section>
        <section class="tr-def" data-p="df" hidden><form class="tr-find"><input placeholder="Look up an English word" aria-label="Word to look up" spellcheck="false"><button class="btn primary">Look up</button></form><div class="tr-dres"></div></section>`;
      const $ = (s) => body.querySelector(s), inp = $(".tr-in"), out = $(".tr-out"), from = $(".tr-from"), to = $(".tr-to");
      let timer = 0, seq = 0, lastFrom = "en";
      const keep = () => NX.setData("tr-langs", { from: from.value, to: to.value });
      const hist = () => NX.data("tr-hist", []) || [];
      // the Phrasebook keeps the translations you star, for good
      let hv = "recent"; const book = () => NX.data("tr-book", []) || [];
      const curItem = () => { const text = inp.value.trim(), o = out.textContent.trim(); return text && o && !out.querySelector(".tr-off") ? { text, out: o, from: from.value === "auto" ? lastFrom : from.value, to: to.value } : null; };
      const starred = () => { const c = curItem(); return !!c && book().some((b) => b.text === c.text && b.to === c.to); };
      const drawStar = () => { const s = $("[data-a=star]"); if (!s) return; const on = starred(); s.innerHTML = NX.icon(on ? "star" : "starline", 16); s.classList.toggle("on", on); s.setAttribute("aria-pressed", on); };
      body.querySelectorAll("[data-hv]").forEach((b) => (b.onclick = () => { hv = b.dataset.hv; body.querySelectorAll("[data-hv]").forEach((x) => x.classList.toggle("on", x === b)); drawHist(); }));
      const drawHist = () => { if (hv === "book") { const B = book(); $(".tr-hl").innerHTML = B.length ? B.map((h, i) => `<button class="tr-h" data-bk="${i}"><small>${NX.esc(NAME[h.from] || h.from)} to ${NX.esc(NAME[h.to] || h.to)}</small><b>${NX.esc(h.text.slice(0, 80))}</b><span>${NX.esc(h.out.slice(0, 80))}</span></button>`).join("") : `<p class="tr-none">Press the star on a translation to keep it here.</p>`;
          body.querySelectorAll("[data-bk]").forEach((b) => (b.onclick = () => { const h = book()[+b.dataset.bk]; from.value = h.from; to.value = h.to; inp.value = h.text; out.textContent = h.out; lastFrom = h.from; count(); drawStar(); })); drawStar(); return; }
        const L = hist(); $(".tr-hl").innerHTML = L.length ? L.slice(0, 12).map((h, i) => `<button class="tr-h" data-h="${i}"><small>${NX.esc(NAME[h.from] || h.from)} to ${NX.esc(NAME[h.to] || h.to)}</small><b>${NX.esc(h.text.slice(0, 80))}</b><span>${NX.esc(h.out.slice(0, 80))}</span></button>`).join("") : `<p class="tr-none">Your translations show here.</p>`;
        body.querySelectorAll("[data-h]").forEach((b) => (b.onclick = () => { const h = hist()[+b.dataset.h]; from.value = h.from; to.value = h.to; inp.value = h.text; out.textContent = h.out; lastFrom = h.from; count(); })); };
      const count = () => { $(".tr-n").textContent = inp.value.length + " / 5000"; };
      const run = async () => {
        const text = inp.value.trim(), my = ++seq; count();
        if (!text) { out.textContent = ""; $(".tr-det").textContent = ""; $(".tr-state").textContent = ""; return; }
        let f = from.value; if (f === "auto") { f = NX.langGuess(text) || "en"; $(".tr-det").textContent = (NAME[f] || f) + " found"; } else $(".tr-det").textContent = "";
        lastFrom = f; const t = to.value;
        if (f.slice(0, 2) === t.slice(0, 2)) { out.textContent = text; $(".tr-state").textContent = "Same language"; return; }
        if (NX.netOK && !NX.netOK()) { $(".tr-state").textContent = ""; out.innerHTML = `<p class="tr-off">${NX.esc(NX.netWhy())}</p>`; return; }
        $(".tr-state").textContent = "Translating..."; out.classList.add("busy");
        try {
          const r = await NX.translate(text, f, t); if (my !== seq) return;
          out.textContent = r; $(".tr-state").textContent = "";
          // a half-typed sentence from a moment ago is replaced by the finished one, so Recent keeps whole translations
          const L = hist().filter((h) => !(h.to === t && (h.text === text || (Date.now() - (h.at || 0) < 15000 && (text.startsWith(h.text) || h.text.startsWith(text)))))); L.unshift({ text, out: r, from: f, to: t, at: Date.now() }); NX.setData("tr-hist", L.slice(0, 30)); drawHist();
        } catch (e) { if (my === seq) { out.innerHTML = `<p class="tr-off">That didn't translate. ${NX.esc(e.message || "")} Try again in a moment.</p>`; $(".tr-state").textContent = ""; } }
        out.classList.remove("busy"); drawStar();
      };
      inp.oninput = () => { count(); clearTimeout(timer); timer = setTimeout(run, NX.fast ? 50 : 700); };
      from.onchange = to.onchange = () => { keep(); run(); };
      $(".tr-swap").onclick = () => { const f = from.value === "auto" ? lastFrom : from.value, o = out.textContent; from.value = to.value; to.value = f; if (o && !out.querySelector(".tr-off")) inp.value = o; keep(); run(); };
      body.querySelector("[data-a=clear]").onclick = () => { inp.value = ""; run(); inp.focus(); };
      body.querySelector("[data-a=star]").onclick = () => { const c = curItem(); if (!c) { NX.toast("Translate something first."); return; } let B = book(); if (starred()) B = B.filter((b) => !(b.text === c.text && b.to === c.to)); else { B.unshift(c); NX.toast("Kept in your Phrasebook."); } NX.setData("tr-book", B.slice(0, 200)); drawStar(); if (hv === "book") drawHist(); };
      inp.addEventListener("input", () => setTimeout(drawStar, 0));
      body.querySelector("[data-a=copy]").onclick = () => { const t = out.textContent; if (!t) return; (NX.copyText ? NX.copyText(t) : navigator.clipboard.writeText(t)); NX.toast("Copied."); };
      body.querySelector("[data-a=say-in]").onclick = () => { if (!speak(inp.value, from.value === "auto" ? lastFrom : from.value)) NX.toast("This computer can't read out loud."); };
      body.querySelector("[data-a=say-out]").onclick = () => { if (!speak(out.textContent, to.value)) NX.toast("This computer can't read out loud."); };
      // Meanings
      const tab = (t) => { body.querySelectorAll(".tr-tab").forEach((b) => b.classList.toggle("on", b.dataset.t === t)); body.querySelectorAll("[data-p]").forEach((p) => (p.hidden = p.dataset.p !== t)); if (t === "df") $(".tr-find input").focus(); };
      body.querySelectorAll(".tr-tab").forEach((b) => (b.onclick = () => tab(b.dataset.t)));
      const define = async (word) => {
        const box = $(".tr-dres"); word = (word || "").trim(); if (!word) return;
        if (NX.netOK && !NX.netOK()) { box.innerHTML = `<p class="tr-off">${NX.esc(NX.netWhy())}</p>`; return; }
        box.innerHTML = `<p class="tr-none">Looking up "${NX.esc(word)}"...</p>`;
        try {
          const j = await NX.define(word);
          if (!j) { box.innerHTML = `<p class="tr-none">No meaning found for "${NX.esc(word)}". Check the spelling, or try the word without -s or -ing.</p>`; return; }
          const e = j[0], ph = (e.phonetics || []).find((p) => p.audio) || {}, txt = e.phonetic || (e.phonetics || []).map((p) => p.text).find(Boolean) || "";
          const syn = new Set(); j.forEach((x) => (x.meanings || []).forEach((m) => { (m.synonyms || []).forEach((s) => syn.add(s)); (m.definitions || []).forEach((d) => (d.synonyms || []).forEach((s) => syn.add(s))); }));
          box.innerHTML = `<div class="tr-word"><h2>${NX.esc(e.word)}</h2>${txt ? `<span>${NX.esc(txt)}</span>` : ""}<button class="wv-b" data-a="hear" title="Hear it" aria-label="Hear it">${NX.icon("sound", 18)}</button></div>` +
            j.flatMap((x) => x.meanings || []).slice(0, 6).map((m) => `<div class="tr-m"><h3>${NX.esc(m.partOfSpeech || "")}</h3><ol>${(m.definitions || []).slice(0, 4).map((d) => `<li>${NX.esc(d.definition)}${d.example ? `<i>"${NX.esc(d.example)}"</i>` : ""}</li>`).join("")}</ol></div>`).join("") +
            (syn.size ? `<div class="tr-syn"><h3>Words that mean the same</h3>${[...syn].slice(0, 14).map((s) => `<button class="tr-chip" data-w="${NX.esc(s)}">${NX.esc(s)}</button>`).join("")}</div>` : "");
          box.querySelector("[data-a=hear]").onclick = () => { if (ph.audio) { const a = new Audio(ph.audio); a.play().catch(() => speak(e.word, "en")); } else speak(e.word, "en"); };
          box.querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { $(".tr-find input").value = b.dataset.w; define(b.dataset.w); }));
        } catch (er) { box.innerHTML = `<p class="tr-off">The dictionary didn't answer. Try again in a moment.</p>`; }
      };
      $(".tr-find").onsubmit = (e) => { e.preventDefault(); define($(".tr-find input").value); };
      drawHist(); count();
      win.translate = { run, define, tab, guess: NX.langGuess };
      win.onclose = () => { if (window.speechSynthesis) speechSynthesis.cancel(); };
      if (opts && opts.text) { inp.value = opts.text; run(); } else setTimeout(() => inp.focus(), 50);
    } };
  NX.openTranslate = (text) => NX.open("translate", { text });
})();

// ---------- Nebulux Radio: real stations from around the world (the free Radio Browser directory) ----------
(function () {
  const API = "https://all.api.radio-browser.info/json/";
  const GENRES = [["Top", ""], ["Pop", "pop"], ["Rock", "rock"], ["Hip hop", "hip hop"], ["Jazz", "jazz"], ["Classical", "classical"], ["Lo-fi", "lofi"], ["Country", "country"], ["Dance", "dance"], ["News", "news"], ["Talk", "talk"], ["Kids", "kids"]];
  const clean = (L) => (L || []).filter((s) => s && s.url_resolved && s.name && !/^\s*$/.test(s.name)).filter((s, i, A) => A.findIndex((x) => x.name.trim().toLowerCase() === s.name.trim().toLowerCase()) === i);
  NX.radioFind = async ({ q, tag, top } = {}) => {
    const p = "hidebroken=true&limit=40&order=clickcount&reverse=true";
    const u = top ? API + "stations/topclick/60?hidebroken=true" : API + "stations/search?" + p + (q ? "&name=" + encodeURIComponent(q) : "") + (tag ? "&tag=" + encodeURIComponent(tag) + (/s/.test(tag) ? "" : "&tagExact=true") : "");
    return clean(await (await fetch(u)).json()).slice(0, 40);
  };
  let audio = null, now = null; // one station plays at a time, for the whole OS
  NX.radioNow = () => now;
  NX.apps.radio = { name: "Nebulux Radio", icon: "radio", builtIn: true, category: "Music", rating: "4.8", size: "1 MB", w: 900, h: 640, minW: 360, minH: 460,
    desc: "Listen to thousands of real radio stations from around the world: music of every kind, news and talk. Search by name, pick a kind of music, and keep your favorites.",
    open(body, win) {
      body.classList.add("rd");
      body.innerHTML = `<div class="rd-top"><form class="rd-find"><input placeholder="Search stations, like BBC or Jazz FM" aria-label="Search stations" spellcheck="false"></form></div>
        <div class="rd-chips">${GENRES.map(([n, t], i) => `<button class="tr-chip${i ? "" : " on"}" data-g="${i}">${n}</button>`).join("")}<button class="tr-chip" data-g="fav">${NX.icon("star", 14)} Favorites</button></div>
        <div class="rd-list" role="list"></div>
        <div class="rd-player" hidden><div class="rd-art"></div><div class="rd-meta"><b></b><small></small></div><button class="rd-play" aria-label="Pause">${NX.icon("pause", 22)}</button><button class="wv-b rd-fav" title="Favorite" aria-label="Favorite">${NX.icon("star", 18)}</button><input class="rd-vol" type="range" min="0" max="100" aria-label="Volume"></div>`;
      const $ = (s) => body.querySelector(s), list = $(".rd-list");
      const favs = () => NX.data("radio-fav", []) || [];
      const isFav = (s) => favs().some((f) => f.stationuuid === s.stationuuid);
      let shown = [];
      const art = (s) => { const letter = NX.esc((s.name.trim()[0] || "R").toUpperCase()); return s.favicon && /^https:/.test(s.favicon) ? `<img src="${NX.esc(s.favicon)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${letter}'}))">` : `<span>${letter}</span>`; };
      const draw = (L, empty) => { shown = L;
        list.innerHTML = L.length ? L.map((s, i) => `<div class="rd-s${now && now.stationuuid === s.stationuuid ? " on" : ""}" role="listitem" data-i="${i}" tabindex="0"><div class="rd-art">${art(s)}</div><div class="rd-meta"><b>${NX.esc(s.name.trim())}</b><small>${NX.esc([s.country, (s.tags || "").split(",").slice(0, 3).join(", ")].filter(Boolean).join(" · "))}</small></div><button class="wv-b" data-f="${i}" title="Favorite" aria-label="Favorite">${NX.icon(isFav(s) ? "star" : "starline", 18)}</button></div>`).join("") : `<p class="tr-none">${empty || "No stations found."}</p>`;
        list.querySelectorAll(".rd-s").forEach((r) => { r.onclick = (e) => { if (e.target.closest("[data-f]")) return; play(shown[+r.dataset.i]); }; r.onkeydown = (e) => { if (e.key === "Enter") play(shown[+r.dataset.i]); }; });
        list.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => toggleFav(shown[+b.dataset.f]))); };
      const toggleFav = (s) => { const L = favs(), i = L.findIndex((f) => f.stationuuid === s.stationuuid); if (i >= 0) L.splice(i, 1); else L.unshift({ stationuuid: s.stationuuid, name: s.name, url_resolved: s.url_resolved, favicon: s.favicon, country: s.country, tags: s.tags }); NX.setData("radio-fav", L.slice(0, 100)); draw(cur === "fav" ? favs() : shown); bar(); };
      let cur = 0, ask = 0;
      const load = async (g, q) => {
        cur = g; body.querySelectorAll("[data-g]").forEach((b) => b.classList.toggle("on", q ? false : String(b.dataset.g) === String(g)));
        if (g === "fav") return draw(favs(), "Press the star on a station to keep it here.");
        if (NX.netOK && !NX.netOK()) return (list.innerHTML = `<p class="tr-off">${NX.esc(NX.netWhy())}</p>`);
        const my = ++ask; list.innerHTML = `<p class="tr-none">Finding stations...</p>`;
        try { const L = q ? await NX.radioFind({ q }) : g === 0 ? await NX.radioFind({ top: true }) : await NX.radioFind({ tag: GENRES[g][1] }); if (my === ask) draw(L); }
        catch (e) { if (my === ask) list.innerHTML = `<p class="tr-off">The station list didn't load. Check the internet and try again.</p>`; }
      };
      const bar = () => { const p = $(".rd-player"); p.hidden = !now; if (!now) return; p.querySelector(".rd-art").innerHTML = art(now); p.querySelector("b").textContent = now.name.trim(); p.querySelector("small").textContent = audio && audio.dataset.state === "wait" ? "Connecting..." : audio && audio.paused ? "Paused" : "Live"; p.querySelector(".rd-play").innerHTML = NX.icon(audio && !audio.paused ? "pause" : "play", 22); p.querySelector(".rd-play").setAttribute("aria-label", audio && !audio.paused ? "Pause" : "Play"); p.querySelector(".rd-fav").innerHTML = NX.icon(isFav(now) ? "star" : "starline", 18);
        list.querySelectorAll(".rd-s").forEach((r) => r.classList.toggle("on", shown[+r.dataset.i] && shown[+r.dataset.i].stationuuid === now.stationuuid)); };
      const play = (s) => {
        if (!s) return; if (!audio) { audio = new Audio(); audio.preload = "none"; }
        now = s; audio.dataset.state = "wait"; audio.src = s.url_resolved; audio.volume = (NX.data("radio-vol", 80) || 0) / 100;
        audio.onplaying = () => { audio.dataset.state = "live"; bar(); }; audio.onpause = bar;
        audio.onerror = () => { if (now === s) { NX.toast(s.name.trim() + " isn't playing right now. Try another station."); audio.dataset.state = "err"; bar(); } };
        audio.play().catch(() => {}); bar();
        if ("mediaSession" in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: s.name.trim(), artist: "Nebulux Radio" }); navigator.mediaSession.setActionHandler("pause", () => audio.pause()); navigator.mediaSession.setActionHandler("play", () => audio.play()); } catch (e) { /* older browser */ } }
        if (!NX.nowPlaying || !NX.nowPlaying.radio) { const prev = NX.nowPlaying; const np = () => (now && audio && audio.dataset.state !== "err" ? { name: now.name.trim(), app: "Nebulux Radio", icon: "radio", playing: !audio.paused, toggle: () => body.querySelector(".rd-play").click(), next: () => { const i = shown.findIndex((x) => x.stationuuid === now.stationuuid); if (shown.length) play(shown[(i + 1) % shown.length]); } } : prev ? prev() : null); np.radio = true; np.prev = prev; NX.nowPlaying = np; }
        NX.setData("radio-last", { stationuuid: s.stationuuid, name: s.name, url_resolved: s.url_resolved, favicon: s.favicon, country: s.country, tags: s.tags });
      };
      $(".rd-play").onclick = () => { if (!audio) return; if (audio.paused) { audio.dataset.state = "wait"; audio.src = now.url_resolved; audio.play().catch(() => {}); } else { audio.pause(); audio.removeAttribute("src"); audio.load(); } bar(); };
      $(".rd-fav").onclick = () => now && toggleFav(now);
      const vol = $(".rd-vol"); vol.value = NX.data("radio-vol", 80); vol.oninput = () => { if (audio) audio.volume = vol.value / 100; }; vol.onchange = () => NX.setData("radio-vol", +vol.value);
      body.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => load(b.dataset.g === "fav" ? "fav" : +b.dataset.g)));
      $(".rd-find").onsubmit = (e) => { e.preventDefault(); const q = $(".rd-find input").value.trim(); q ? load(-1, q) : load(0); };
      load(favs().length ? "fav" : 0); bar();
      win.radio = { play: (i) => play(shown[i]), load, shown: () => shown, playing: () => !!(audio && !audio.paused) };
      win.onclose = () => { if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); } now = null; if (NX.nowPlaying && NX.nowPlaying.radio) NX.nowPlaying = NX.nowPlaying.prev; };
    } };
})();

// ---------- Nebulux Journal: a page for each day, how you felt, prompts when you don't know what to write ----------
(function () {
  const MOODS = [["Awful", "#ef4444"], ["Bad", "#f97316"], ["Okay", "#eab308"], ["Good", "#22c55e"], ["Great", "#3b82f6"]];
  const PROMPTS = ["What made you smile today?", "What's one thing you learned today?", "What are you looking forward to this week?", "Who helped you lately, and how?", "What was hard today, and how did you handle it?", "Write about a place you'd love to visit.", "What are three things you're thankful for?", "What would make tomorrow a great day?", "What's something you're proud of?", "Describe today in five words.", "What's on your mind right now?", "What did you do today that you'll remember?"];
  const key = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const all = () => NX.data("journal", {}) || {};
  // every page, oldest first, in one text file in Documents ("My journal.txt")
  NX.journalText = (E) => { E = E || all(); return Object.keys(E).sort().filter((k) => (E[k].text || "").trim() || E[k].mood != null).map((k) => fromKey(k).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" }) + (E[k].mood != null && MOODS[E[k].mood] ? " - " + MOODS[E[k].mood][0] : "") + "\r\n" + String(E[k].text || "").trim().replace(/\r?\n/g, "\r\n")).join("\r\n\r\n") ; };
  NX.journalExport = async () => { const t = NX.journalText(); if (!t) return null; try { const dir = await NX.folder("Documents"), path = NX.fs.join ? NX.fs.join(dir, "My journal.txt") : dir.replace(/\/$/, "") + "/My journal.txt"; await NX.fs.write(path, "My journal\r\n\r\n" + t + "\r\n"); NX.filesChanged && NX.filesChanged(); return path; } catch (e) { return null; } };
  NX.journalStreak = (E, today) => { E = E || all(); let d = today ? new Date(today) : new Date(), n = 0; if (!(E[key(d)] && E[key(d)].text)) d.setDate(d.getDate() - 1); while (E[key(d)] && (E[key(d)].text || "").trim()) { n++; d.setDate(d.getDate() - 1); } return n; };
  // the daily reminder (when it's on): once a day at the hour picked, only if today's page is still empty
  NX.journalRemindCheck = (now) => { if (!NX.me) return false; const R = NX.data("journal-remind", null); now = now ? new Date(now) : new Date(); if (!R || !R.on || now.getHours() < (R.h || 20)) return false; const k = key(now); if (R.last === k || (all()[k] && (all()[k].text || "").trim())) return false; R.last = k; NX.setData("journal-remind", R); NX.toast("Time to write in Nebulux Journal: how was your day?"); return true; };
  setInterval(() => NX.journalRemindCheck(), 60000);
  NX.apps.journal = { name: "Nebulux Journal", icon: "journal", builtIn: true, category: "Productivity", rating: "4.8", size: "1 MB", w: 980, h: 660, minW: 360, minH: 460,
    desc: "Write a page for each day and pick how you felt. A calendar shows your days in color, prompts help when you don't know what to write, and it keeps your writing streak. Everything stays on this PC.",
    open(body, win) {
      body.classList.add("jr");
      let day = key(new Date()), month = new Date(), saveT = 0, q = "";
      body.innerHTML = `<aside class="jr-side"><div class="jr-cal"><div class="jr-mh"><button class="wv-b" data-m="-1" aria-label="Last month">${NX.icon("back", 16)}</button><b></b><button class="wv-b" data-m="1" aria-label="Next month">${NX.icon("fwd", 16)}</button></div><div class="jr-grid"></div></div>
          <div class="jr-stats"></div><label class="jr-rem"><input type="checkbox" data-a="rem"> Remind me at <select data-a="remh" aria-label="Reminder time">${[17, 18, 19, 20, 21, 22].map((h) => `<option value="${h}">${h - 12} PM</option>`).join("")}</select></label><input class="jr-q" placeholder="Search your journal" aria-label="Search your journal"><div class="jr-list"></div></aside>
        <main class="jr-page"><div class="jr-head"><div><h2></h2><small class="jr-wc"></small></div><button class="btn sm" data-a="export" title="Save every page as a text file in Documents">Save as file</button><button class="btn sm" data-a="today">Today</button></div>
          <div class="jr-moods" role="radiogroup" aria-label="How did you feel?"><span>How did you feel?</span>${MOODS.map(([n, c], i) => `<button class="jr-mood" role="radio" data-mood="${i}" style="--c:${c}"><i></i>${n}</button>`).join("")}</div>
          <div class="jr-prompt"><span></span><button class="wv-b" data-a="prompt" title="Another prompt" aria-label="Another prompt">${NX.icon("reload", 16)}</button></div>
          <textarea class="jr-text" placeholder="Start writing..." aria-label="Journal page"></textarea></main>`;
      const $ = (s) => body.querySelector(s), ta = $(".jr-text");
      $("[data-a=export]").onclick = async () => { clearTimeout(saveT); save(); const p = await NX.journalExport(); NX.toast(p ? "Saved " + p.split("/").pop() + " in Documents." : "There are no pages to save yet."); };
      const nice = (k, long) => fromKey(k).toLocaleDateString([], long ? { weekday: "long", month: "long", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
      const save = () => { const E = all(), e = E[day] || {}; e.text = ta.value; e.t = Date.now(); if (!e.text.trim() && e.mood == null) delete E[day]; else E[day] = e; NX.setData("journal", E); side(); };
      const words = (t) => (t.trim().match(/\S+/g) || []).length;
      const pickPrompt = (n) => { const i = ((n == null ? Math.floor(Math.random() * PROMPTS.length) : n) + PROMPTS.length) % PROMPTS.length; $(".jr-prompt span").textContent = PROMPTS[i]; $(".jr-prompt").dataset.i = i; };
      const show = (k) => {
        if (saveT) { clearTimeout(saveT); saveT = 0; save(); }
        day = k; const e = all()[k] || {};
        $(".jr-head h2").textContent = nice(k, true); ta.value = e.text || ""; $(".jr-wc").textContent = words(ta.value) + " words";
        body.querySelectorAll(".jr-mood").forEach((b) => { const on = +b.dataset.mood === e.mood; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
        $(".jr-prompt").hidden = !!(e.text || "").trim(); pickPrompt(fromKey(k).getDate()); side();
      };
      const side = () => {
        const E = all(), y = month.getFullYear(), m = month.getMonth(), first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), today = key(new Date());
        $(".jr-mh b").textContent = first.toLocaleDateString([], { month: "long", year: "numeric" });
        let h = ["M", "T", "W", "T", "F", "S", "S"].map((d) => `<span class="jr-dn">${d}</span>`).join("") + "<span></span>".repeat(lead);
        for (let d = 1; d <= days; d++) { const k = key(new Date(y, m, d)), e = E[k]; h += `<button class="jr-d${k === day ? " sel" : ""}${k === today ? " today" : ""}${e ? " has" : ""}" data-k="${k}"${e && e.mood != null ? ` style="--c:${MOODS[e.mood][1]}"` : ""}${k > today ? " disabled" : ""} aria-label="${nice(k, true)}">${d}</button>`; }
        $(".jr-grid").innerHTML = h; body.querySelectorAll(".jr-d").forEach((b) => (b.onclick = () => show(b.dataset.k)));
        const keys = Object.keys(E).filter((k) => (E[k].text || "").trim()).sort().reverse(), streak = NX.journalStreak(E), total = keys.reduce((n, k) => n + words(E[k].text), 0);
        $(".jr-stats").innerHTML = `<div><b>${streak}</b><small>day streak</small></div><div><b>${keys.length}</b><small>pages</small></div><div><b>${total.toLocaleString()}</b><small>words</small></div>`;
        const ql = q.toLowerCase(), L = keys.filter((k) => !ql || E[k].text.toLowerCase().includes(ql)).slice(0, 40);
        $(".jr-list").innerHTML = L.length ? L.map((k) => `<button class="jr-e${k === day ? " sel" : ""}" data-k="${k}"><i${E[k].mood != null ? ` style="background:${MOODS[E[k].mood][1]}"` : ""}></i><b>${nice(k)}</b><span>${NX.esc(E[k].text.trim().slice(0, 70))}</span></button>`).join("") : `<p class="tr-none">${q ? "Nothing found." : "Your pages show here."}</p>`;
        body.querySelectorAll(".jr-e").forEach((b) => (b.onclick = () => { month = fromKey(b.dataset.k); show(b.dataset.k); }));
      };
      ta.oninput = () => { $(".jr-wc").textContent = words(ta.value) + " words"; clearTimeout(saveT); saveT = setTimeout(() => { saveT = 0; save(); }, 600); };
      body.querySelectorAll(".jr-mood").forEach((b) => (b.onclick = () => { const E = all(), e = E[day] || { text: "" }, v = +b.dataset.mood; e.mood = e.mood === v ? null : v; e.t = Date.now(); if (!(e.text || "").trim() && e.mood == null) delete E[day]; else E[day] = e; NX.setData("journal", E); show(day); }));
      body.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { month = new Date(month.getFullYear(), month.getMonth() + +b.dataset.m, 1); side(); }));
      body.querySelector("[data-a=today]").onclick = () => { month = new Date(); show(key(new Date())); ta.focus(); };
      body.querySelector("[data-a=prompt]").onclick = () => pickPrompt(+$(".jr-prompt").dataset.i + 1);
      $(".jr-prompt span").onclick = () => { if (!ta.value.trim()) { ta.value = $(".jr-prompt span").textContent + "\n\n"; ta.focus(); ta.oninput(); } };
      $(".jr-q").oninput = (e) => { q = e.target.value.trim(); side(); };
      { const R = NX.data("journal-remind", { on: false, h: 20 }) || { on: false, h: 20 }, cb = $("[data-a=rem]"), hs = $("[data-a=remh]"); cb.checked = !!R.on; hs.value = R.h || 20;
        const keepR = () => NX.setData("journal-remind", { on: cb.checked, h: +hs.value, last: (NX.data("journal-remind", {}) || {}).last }); cb.onchange = () => { keepR(); if (cb.checked) NX.toast("Nebulux Journal will remind you at " + (hs.value - 12) + " PM on days you haven't written."); }; hs.onchange = keepR; }
      win.onclose = () => { if (saveT) { clearTimeout(saveT); save(); } };
      win.journal = { show, day: () => day, save };
      show(day); setTimeout(() => ta.focus(), 50);
    } };
})();

// ---------- Start and Quick Search: "translate good night to french", "hello in spanish", "define happy", "radio jazz" ----------
(function () {
  NX.parseQuick49 = (q) => {
    q = String(q || "").trim(); if (!q) return null;
    const langs = { english: "en", spanish: "es", french: "fr", german: "de", italian: "it", portuguese: "pt", dutch: "nl", polish: "pl", russian: "ru", ukrainian: "uk", turkish: "tr", arabic: "ar", hebrew: "he", persian: "fa", hindi: "hi", bengali: "bn", urdu: "ur", chinese: "zh-CN", japanese: "ja", korean: "ko", vietnamese: "vi", thai: "th", indonesian: "id", malay: "ms", filipino: "tl", tagalog: "tl", swahili: "sw", swedish: "sv", norwegian: "no", danish: "da", finnish: "fi", greek: "el", czech: "cs", romanian: "ro", hungarian: "hu" };
    let m = /^translate\s+(.+?)\s+(?:to|into)\s+([a-z]+)$/i.exec(q) || /^(?:how do you say\s+)?(.+?)\s+in\s+([a-z]+)\??$/i.exec(q);
    if (m && langs[m[2].toLowerCase()]) return { kind: "translate", text: m[1].replace(/^["']|["']$/g, ""), to: langs[m[2].toLowerCase()], toName: m[2][0].toUpperCase() + m[2].slice(1).toLowerCase() };
    m = /^translate\s+(.+)$/i.exec(q); if (m) return { kind: "translate", text: m[1] };
    m = /^(?:define|meaning of|definition of)\s+([a-z'-]+)$/i.exec(q) || /^what does\s+([a-z'-]+)\s+mean\??$/i.exec(q); if (m) return { kind: "define", word: m[1] };
    m = /^(?:radio|play)\s+(.+?)(?:\s+radio)?$/i.exec(q); if (m && /^radio\b|\bradio$/i.test(q)) return { kind: "radio", q: m[1].replace(/\s*radio$/i, "") };
    return null;
  };
  NX.quick49 = (r) => {
    if (r.kind === "translate") { NX.setData("tr-langs", Object.assign({ from: "auto", to: "es" }, NX.data("tr-langs", {}), r.to ? { to: r.to } : {})); const w = NX.wins.get("translate"); if (w) { NX.focus ? NX.focus("translate") : 0; const i = w.el.querySelector(".tr-in"), t = w.el.querySelector(".tr-to"); if (r.to) t.value = r.to; i.value = r.text; w.translate.run(); } else NX.open("translate", { text: r.text }); }
    else if (r.kind === "define") { const go = () => { const w = NX.wins.get("translate"); if (!w) return; w.translate.tab("df"); w.el.querySelector(".tr-find input").value = r.word; w.translate.define(r.word); }; if (!NX.wins.get("translate")) NX.open("translate"); setTimeout(go, 60); }
    else if (r.kind === "radio") { if (!NX.wins.get("radio")) NX.open("radio"); setTimeout(() => { const w = NX.wins.get("radio"); if (!w) return; w.el.querySelector(".rd-find input").value = r.q; w.radio.load(-1, r.q); }, 60); }
  };
  NX.quick49Label = (r) => r.kind === "translate" ? ["Translate \"" + r.text + "\"" + (r.toName ? " to " + r.toName : ""), "Nebulux Translate", "translate"] : r.kind === "define" ? ["What \"" + r.word + "\" means", "Nebulux Translate", "translate"] : ["Find " + r.q + " stations", "Nebulux Radio", "radio"];
})();

// ---------- Nebulux Study: flashcards for school. Cards you miss come back sooner; a quiz checks typed answers ----------
(function () {
  const DAYS = [0, 1, 3, 7, 16, 35]; // box 0 (new or missed) is today; each box after waits longer
  const DAY = 864e5, uid = () => Math.random().toString(36).slice(2, 9);
  const SAMPLE = [{ name: "Spanish basics", cards: [["hello", "hola"], ["thank you", "gracias"], ["please", "por favor"], ["goodbye", "adi\u00f3s"], ["friend", "amigo"], ["water", "agua"], ["book", "libro"], ["school", "escuela"]] },
    { name: "World capitals", cards: [["France", "Paris"], ["Japan", "Tokyo"], ["Canada", "Ottawa"], ["Australia", "Canberra"], ["Brazil", "Bras\u00edlia"], ["Egypt", "Cairo"], ["India", "New Delhi"], ["Mexico", "Mexico City"]] }];
  const mk = (q, a) => ({ id: uid(), q, a, box: 0, due: 0 });
  NX.studyLoad = () => { let D = NX.data("study", null); if (!D) { D = { decks: SAMPLE.map((d) => ({ id: uid(), name: d.name, cards: d.cards.map(([q, a]) => mk(q, a)) })) }; NX.setData("study", D); } return D; };
  NX.studySave = (D) => NX.setData("study", D);
  NX.studyParse = (text) => String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.split(/\t| - | = |: |;|,(?=\s)/); return m.length >= 2 ? [m[0].trim(), m.slice(1).join(" ").trim()] : null; }).filter((x) => x && x[0] && x[1]);
  // a typed answer counts if it's the same once case, accents, spaces and punctuation are put aside (or off by one letter for longer words)
  const norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\u0400-\u04ff\u0370-\u03ff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af ]/g, "").replace(/\s+/g, " ").trim();
  const near = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return e + (a.length - i) + (b.length - j) <= 1; };
  NX.studyCheck = (typed, answer) => { const t = norm(typed), alts = String(answer).split(/\s*\/\s*|\s*,\s*|\s+or\s+/).map(norm).concat(norm(answer)); return alts.some((a) => a && (t === a || (a.length >= 5 && near(t, a)))); };
  NX.studyGrade = (card, how, now) => { now = now || Date.now(); card.box = how === "again" ? 0 : Math.min(DAYS.length - 1, card.box + (how === "easy" ? 2 : 1)); card.due = how === "again" ? now : new Date(new Date(now).setHours(4, 0, 0, 0)).getTime() + DAYS[card.box] * DAY; card.seen = (card.seen || 0) + 1; return card; };
  const dueOf = (d, now) => d.cards.filter((c) => (c.due || 0) <= (now || Date.now()));
  // your recent short translations become a deck to learn ("From Translate"); running it again adds only the new ones
  NX.studyFromTranslate = () => {
    const H = (NX.data("tr-hist", []) || []).filter((h) => h && h.text && h.out && h.text.length <= 80 && h.out.length <= 80);
    if (!H.length) return null;
    const D = NX.studyLoad(); let d = D.decks.find((x) => x.name === "From Translate");
    if (!d) { d = { id: uid(), name: "From Translate", cards: [] }; D.decks.unshift(d); }
    const has = new Set(d.cards.map((c) => c.q.toLowerCase())); let n = 0;
    H.slice().reverse().forEach((h) => { if (has.has(h.text.toLowerCase())) return; d.cards.push(mk(h.text, h.out)); has.add(h.text.toLowerCase()); n++; });
    NX.studySave(D); return { deck: d, added: n };
  };
  NX.apps.study = { name: "Nebulux Study", icon: "study", builtIn: true, category: "Education", rating: "4.8", size: "1 MB", w: 900, h: 640, minW: 360, minH: 480,
    desc: "Flashcards for school. Make decks, or paste a whole list at once. Study shows the cards you need today and brings back the ones you miss sooner; Quiz checks the answers you type. It tracks how many cards you know.",
    open(body, win) {
      body.classList.add("sd");
      let D = NX.studyLoad(), deck = null, mode = "home", queue = [], cur = null, flipped = false, right = 0, done = 0;
      const save = () => NX.studySave(D), $ = (s) => body.querySelector(s);
      const known = (d) => d.cards.filter((c) => c.box >= 3).length;
      const home = () => { mode = "home"; deck = null;
        body.innerHTML = `<div class="sd-top"><h2>Your decks</h2>${(NX.data("tr-hist", []) || []).length ? `<button class="btn" data-a="fromtr" title="Make cards from your recent translations">${NX.icon("translate", 16)} From Translate</button>` : ""}<button class="btn primary" data-a="new">${NX.icon("plus", 16)} New deck</button></div><div class="sd-decks">${D.decks.map((d, i) => { const due = dueOf(d).length, k = known(d), n = d.cards.length;
          return `<div class="sd-deck" data-d="${i}"><div class="sd-dh"><b>${NX.esc(d.name)}</b><small>${n} card${n === 1 ? "" : "s"}</small></div><div class="sd-bar"><i style="width:${n ? Math.round((k / n) * 100) : 0}%"></i></div><small class="sd-k">${k} known &middot; ${due ? `<b>${due} to study today</b>` : "all done for today"}</small><div class="sd-acts"><button class="btn sm primary" data-s="${i}"${n ? "" : " disabled"}>Study</button><button class="btn sm" data-q="${i}"${n ? "" : " disabled"}>Quiz</button><button class="btn sm" data-e="${i}">Edit</button></div></div>`; }).join("") || `<p class="tr-none">Make a deck to start.</p>`}</div>`;
        $("[data-a=new]").onclick = async () => { const n = await NX.ask(body, { title: "New deck", text: "Give it a name, like Science words or Chapter 3.", input: true, value: "", ok: "Make it" }); if (!n || typeof n !== "string" || !n.trim()) return; D.decks.unshift({ id: uid(), name: n.trim().slice(0, 60), cards: [] }); save(); edit(0); };
        const ft = $("[data-a=fromtr]"); if (ft) ft.onclick = () => { const r = NX.studyFromTranslate(); if (!r) { NX.toast("Translate some words first."); return; } D = NX.studyLoad(); NX.toast(r.added ? r.added + " new card" + (r.added === 1 ? "" : "s") + " from your translations." : "Your translations are already in the deck."); home(); };
        body.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => study(+b.dataset.s)));
        body.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => quiz(+b.dataset.q)));
        body.querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => edit(+b.dataset.e)));
      };
      const head = (title) => `<div class="sd-top"><button class="wv-b" data-a="back" aria-label="Back to decks">${NX.icon("back", 18)}</button><h2>${NX.esc(title)}</h2></div>`;
      const wireBack = () => ($("[data-a=back]").onclick = home);
      const edit = (i) => { mode = "edit"; deck = D.decks[i];
        body.innerHTML = head(deck.name) + `<div class="sd-add"><input data-f="q" placeholder="Front (the question)" aria-label="Front"><input data-f="a" placeholder="Back (the answer)" aria-label="Back"><button class="btn primary" data-a="add">Add</button></div>
          <details class="sd-paste"><summary>Paste a whole list</summary><p class="tr-none">One card a line: front, then a dash, tab, equals sign or colon, then the back. Like: <i>cat - gato</i></p><textarea data-f="list" rows="5" placeholder="cat - gato&#10;dog - perro"></textarea><button class="btn" data-a="paste">Add these cards</button></details>
          <div class="sd-cards">${deck.cards.map((c, j) => `<div class="sd-c"><b>${NX.esc(c.q)}</b><span>${NX.esc(c.a)}</span><small>${c.box >= 3 ? "Known" : c.seen ? "Learning" : "New"}</small><button class="wv-b" data-x="${j}" title="Delete card" aria-label="Delete card">${NX.icon("trash", 16)}</button></div>`).join("") || `<p class="tr-none">No cards yet.</p>`}</div>
          <div class="sd-foot"><button class="btn sm" data-a="ren">Rename deck</button><button class="btn sm danger" data-a="del">Delete deck</button></div>`;
        wireBack();
        const add = () => { const q = $("[data-f=q]").value.trim(), a = $("[data-f=a]").value.trim(); if (!q || !a) { NX.toast("Type the front and the back."); return; } deck.cards.push(mk(q, a)); save(); edit(D.decks.indexOf(deck)); $("[data-f=q]").focus(); };
        $("[data-a=add]").onclick = add; $("[data-f=a]").onkeydown = (e) => { if (e.key === "Enter") add(); }; $("[data-f=q]").onkeydown = (e) => { if (e.key === "Enter") $("[data-f=a]").focus(); };
        $("[data-a=paste]").onclick = () => { const L = NX.studyParse($("[data-f=list]").value); if (!L.length) { NX.toast("No cards found. Put a dash between the front and the back."); return; } L.forEach(([q, a]) => deck.cards.push(mk(q, a))); save(); NX.toast("Added " + L.length + " card" + (L.length === 1 ? "" : "s") + "."); edit(D.decks.indexOf(deck)); };
        body.querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => { deck.cards.splice(+b.dataset.x, 1); save(); edit(D.decks.indexOf(deck)); }));
        $("[data-a=ren]").onclick = async () => { const n = await NX.ask(body, { title: "Rename deck", input: true, value: deck.name, ok: "Rename" }); if (n && typeof n === "string" && n.trim()) { deck.name = n.trim().slice(0, 60); save(); edit(D.decks.indexOf(deck)); } };
        $("[data-a=del]").onclick = async () => { if (!(await NX.ask(body, { title: "Delete " + deck.name + "?", text: "Its " + deck.cards.length + " cards will be gone.", ok: "Delete", danger: true }))) return; D.decks.splice(D.decks.indexOf(deck), 1); save(); home(); };
      };
      const finish = (title, line) => { body.innerHTML = head(deck.name) + `<div class="sd-done">${NX.icon("study", 64)}<h2>${NX.esc(title)}</h2><p>${NX.esc(line)}</p><div class="sd-acts"><button class="btn primary" data-a="back2">Back to decks</button></div></div>`; wireBack(); $("[data-a=back2]").onclick = home; };
      const study = (i) => { mode = "study"; deck = D.decks[i]; queue = dueOf(deck).sort((a, b) => a.box - b.box || (a.due || 0) - (b.due || 0)); done = 0;
        if (!queue.length) return finish("All done for today", "Every card in " + deck.name + " is studied. Come back tomorrow, or press Quiz to test yourself."); next(); };
      const next = () => {
        cur = queue.shift(); flipped = false;
        if (!cur) return finish("Nice work!", "You studied " + done + " card" + (done === 1 ? "" : "s") + ". You know " + known(deck) + " of " + deck.cards.length + " in " + deck.name + ".");
        body.innerHTML = head(deck.name) + `<div class="sd-prog"><span>${done} done &middot; ${queue.length + 1} left</span></div><button class="sd-card" aria-label="Flip the card"><div class="sd-face"><small>Front</small><b>${NX.esc(cur.q)}</b></div></button><p class="sd-hint">Press the card or Space to see the answer</p><div class="sd-grade" hidden><button class="btn sd-again" data-g="again">Again<small>Missed it</small></button><button class="btn" data-g="good">Good<small>Got it</small></button><button class="btn sd-easy" data-g="easy">Easy<small>Too easy</small></button></div>`;
        wireBack(); $(".sd-card").onclick = flip; body.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => grade(b.dataset.g))); body.focus({ preventScroll: true });
      };
      const flip = () => { if (mode !== "study" || !cur) return; flipped = !flipped; body.focus({ preventScroll: true }); const c = $(".sd-card"); c.classList.toggle("back", flipped); c.querySelector(".sd-face").innerHTML = flipped ? `<small>Back</small><b>${NX.esc(cur.a)}</b><i>${NX.esc(cur.q)}</i>` : `<small>Front</small><b>${NX.esc(cur.q)}</b>`; $(".sd-grade").hidden = !flipped; $(".sd-hint").hidden = flipped; };
      const grade = (how) => { if (!cur) return; NX.studyGrade(cur, how); if (how === "again") queue.push(cur); else done++; save(); next(); };
      const quiz = (i) => { mode = "quiz"; deck = D.decks[i]; queue = deck.cards.slice().sort(() => Math.random() - 0.5).slice(0, 10); right = 0; done = 0; ask(); };
      const ask = () => {
        cur = queue.shift();
        if (!cur) return finish(right + " out of " + done + " right", right === done ? "Perfect score!" : "The ones you missed will come back sooner in Study.");
        body.innerHTML = head(deck.name + " quiz") + `<div class="sd-prog"><span>Question ${done + 1} of ${done + queue.length + 1} &middot; ${right} right</span></div><div class="sd-card quiz"><div class="sd-face"><small>What's the answer?</small><b>${NX.esc(cur.q)}</b></div></div><form class="sd-ans"><input placeholder="Type your answer" aria-label="Your answer" autocomplete="off" spellcheck="false"><button class="btn primary">Check</button></form><p class="sd-res" aria-live="polite"></p>`;
        wireBack(); const inp = $(".sd-ans input"); setTimeout(() => inp.focus(), 30);
        $(".sd-ans").onsubmit = (e) => { e.preventDefault(); if ($(".sd-ans").dataset.done) { ask(); return; } const good = NX.studyCheck(inp.value, cur.a); done++; if (good) right++; NX.studyGrade(cur, good ? "good" : "again"); save();
          const r = $(".sd-res"); r.className = "sd-res " + (good ? "ok" : "no"); r.textContent = good ? "Right! " + (norm(inp.value) === norm(cur.a) ? "" : "The answer is " + cur.a + ".") : "Not quite. The answer is " + cur.a + ".";
          $(".sd-ans").dataset.done = "1"; $(".sd-ans button").textContent = queue.length ? "Next" : "See score"; inp.readOnly = true; $(".sd-ans button").focus(); };
      };
      body.tabIndex = -1; body.onkeydown = (e) => { if (mode !== "study" || e.target.tagName === "INPUT") return; if (e.key === " ") { e.preventDefault(); flip(); } else if (flipped && e.key === "1") grade("again"); else if (flipped && e.key === "2") grade("good"); else if (flipped && e.key === "3") grade("easy"); };
      win.study = { home, study, quiz, edit, flip, grade, state: () => ({ mode, cur, queue: queue.length, right, done }), data: () => D };
      home();
    } };
})();

// ---------- Nebulux Typing: lessons from the home row up, a one-minute test, words per minute and accuracy ----------
(function () {
  const COMMON = "the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us".split(" ");
  const pick = (L, n, seed) => { let s = seed || Date.now() % 9973; const out = []; for (let i = 0; i < n; i++) { s = (s * 9301 + 49297) % 233280; out.push(L[Math.floor((s / 233280) * L.length)]); } return out.join(" "); };
  const drill = (keys, n, seed) => { const W = []; let s = seed || 7; for (let i = 0; i < n; i++) { let w = ""; s = (s * 9301 + 49297) % 233280; const len = 2 + (s % 4); for (let j = 0; j < len; j++) { s = (s * 9301 + 49297) % 233280; w += keys[s % keys.length]; } W.push(w); } return W.join(" "); };
  NX.typingLessons = [
    { id: "home", name: "Home row", sub: "a s d f j k l ;", text: () => drill("asdfjkl;", 14, 3) },
    { id: "homew", name: "Home row words", sub: "add, flask, salad", text: () => "a sad lad asks dad; all fall; a flask; a salad; lads ask; add a dash; sad dad" },
    { id: "top", name: "Top row", sub: "q w e r t y u i o p", text: () => drill("qwertyuiopasdfjkl", 14, 5) },
    { id: "topw", name: "Top row words", sub: "type, quiet, power", text: () => "we type quite well; your power is pure; try out the quiet road; it is our true goal" },
    { id: "bot", name: "Bottom row", sub: "z x c v b n m , .", text: () => drill("zxcvbnmasdfjkl", 14, 9) },
    { id: "num", name: "Numbers", sub: "1 2 3 4 5 6 7 8 9 0", text: () => "12 34 56 78 90 2026 365 100 48 7 19 250 13 64 808" },
    { id: "caps", name: "Capitals and periods", sub: "Shift and full stops", text: () => "Sam and Ada went to Paris. They saw the Eiffel Tower. It was a great day. Next, Rome." },
    { id: "words", name: "Common words", sub: "the 100 most used words", text: () => pick(COMMON, 30, 11) },
    { id: "test", name: "One-minute test", sub: "type as much as you can", test: true, text: () => pick(COMMON, 140) },
  ];
  // finger for each key (for the colors on the keyboard)
  const ROWS = ["1234567890", "qwertyuiop", "asdfghjkl;", "zxcvbnm,."];
  const COLF = [0, 1, 2, 3, 3, 4, 4, 5, 6, 7], FINGER = (k) => { k = k.toLowerCase(); if (k === " ") return 8; for (const r of ROWS) { const i = r.indexOf(k); if (i >= 0) return COLF[i]; } return -1; };
  NX.typingScore = (typed, target, ms) => { let ok = 0; for (let i = 0; i < typed.length; i++) if (typed[i] === target[i]) ok++; const min = Math.max(ms, 1000) / 60000; return { wpm: Math.round(ok / 5 / min), acc: typed.length ? Math.round((ok / typed.length) * 100) : 100, ok }; };
  // pasted text made typeable: curly quotes and dashes become plain ones, spaces and lines become single spaces
  NX.typingClean = (t) => String(t || "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").replace(/[^\x20-\x7e\s]/g, "").replace(/\s+/g, " ").trim().slice(0, 600);
  NX.apps.typing = { name: "Nebulux Typing", icon: "typing", builtIn: true, category: "Education", rating: "4.7", size: "1 MB", w: 980, h: 660, minW: 360, minH: 480,
    desc: "Learn to type with all ten fingers: lessons from the home row to capitals and numbers, a one-minute test, and a keyboard that lights up the next key. It shows your words per minute and accuracy, and keeps your best scores.",
    open(body, win) {
      body.classList.add("ty");
      let L = null, target = "", typed = "", t0 = 0, errors = 0, timer = 0, over = false;
      const best = () => NX.data("typing-best", {}) || {};
      const $ = (s) => body.querySelector(s);
      const menu = () => { L = null; clearInterval(timer); const B = best();
        body.innerHTML = `<div class="sd-top"><h2>Typing lessons</h2></div><div class="ty-lessons">${NX.typingLessons.map((l, i) => `<button class="ty-l${l.test ? " test" : ""}" data-l="${i}"><b>${NX.esc(l.name)}</b><small>${NX.esc(l.sub)}</small>${B[l.id] ? `<span>Best ${B[l.id].wpm} WPM &middot; ${B[l.id].acc}%</span>` : `<span class="new">Not tried yet</span>`}</button>`).join("")}<button class="ty-l own" data-a="own"><b>Your own words</b><small>Paste any text, like your spelling words or a page from a book, and practice typing it.</small>${B.own ? `<span>Best ${B.own.wpm} WPM &middot; ${B.own.acc}%</span>` : `<span class="new">Not tried yet</span>`}</button></div>`;
        body.querySelectorAll("[data-l]").forEach((b) => (b.onclick = () => start(+b.dataset.l)));
        $("[data-a=own]").onclick = own; };
      const own = () => {
        body.innerHTML = `<div class="sd-top"><h2>Your own words</h2></div><div class="ty-own"><p>Paste or type what you want to practice, like your spelling words or a page from a book. Up to 600 letters.</p><textarea class="s-in" maxlength="2000" spellcheck="false" aria-label="Your own words">${NX.esc(NX.data("typing-own", ""))}</textarea><p class="s-msg"></p><div class="ty-endb"><button class="btn primary" data-a="ownGo">Start</button><button class="btn" data-a="ownBack">Back</button></div></div>`;
        const ta = $(".ty-own textarea"); ta.focus();
        $("[data-a=ownBack]").onclick = menu;
        $("[data-a=ownGo]").onclick = () => { const clean = NX.typingClean(ta.value); if (clean.length < 5) { $(".ty-own .s-msg").textContent = "Type a few more words first."; return; } NX.setData("typing-own", clean); start({ id: "own", name: "Your own words", sub: "", text: () => clean }); };
      };
      const kb = () => `<div class="ty-kb" aria-hidden="true">${ROWS.map((r, ri) => `<div class="ty-row r${ri}">${[...r].map((k) => `<span class="ty-k f${FINGER(k)}" data-k="${NX.esc(k)}">${NX.esc(k.toUpperCase())}</span>`).join("")}</div>`).join("")}<div class="ty-row"><span class="ty-k f8 space" data-k=" ">space</span></div></div>`;
      const start = (i) => {
        L = typeof i === "object" ? i : NX.typingLessons[i]; target = L.text(); typed = ""; t0 = 0; errors = 0; over = false; clearInterval(timer);
        body.innerHTML = `<div class="sd-top"><button class="wv-b" data-a="back" aria-label="Back to lessons">${NX.icon("back", 18)}</button><h2>${NX.esc(L.name)}</h2><button class="btn sm" data-a="again">Start over</button></div>
          <div class="ty-stats"><div><b class="ty-wpm">0</b><small>WPM</small></div><div><b class="ty-acc">100%</b><small>accuracy</small></div><div><b class="ty-time">${L.test ? "1:00" : "0:00"}</b><small>${L.test ? "left" : "time"}</small></div></div>
          <div class="ty-text" tabindex="0" aria-label="Type this text">${[...target].map((c) => `<span>${c === " " ? " " : NX.esc(c)}</span>`).join("")}</div><p class="ty-hint">Start typing. Keep your fingers on the home row: A S D F and J K L ;</p>${kb()}<input class="ty-in" aria-label="Typing" autocomplete="off" autocapitalize="off" spellcheck="false">`;
        $("[data-a=back]").onclick = menu; $("[data-a=again]").onclick = () => start(i);
        const inp = $(".ty-in"); const focus = () => inp.focus({ preventScroll: true }); $(".ty-text").onclick = focus; focus();
        inp.onkeydown = (e) => { if (over) return; if (e.key === "Backspace") { e.preventDefault(); typed = typed.slice(0, -1); paint(); } else if (e.key === "Tab") { e.preventDefault(); } };
        inp.oninput = () => { const v = inp.value; inp.value = ""; if (over || !v) return; for (const ch of v) key(ch); };
        paint();
      };
      const key = (ch) => {
        if (!t0) { t0 = Date.now(); timer = setInterval(tick, 250); }
        if (ch !== target[typed.length]) { errors++; const k = body.querySelector(`.ty-k[data-k="${CSS.escape(ch.toLowerCase())}"]`); if (k) { k.classList.remove("miss"); void k.offsetWidth; k.classList.add("miss"); } }
        typed += ch; paint(); if (typed.length >= target.length) end();
      };
      const tick = () => { if (!L || over) return; const ms = Date.now() - t0; if (L.test && ms >= 60000) return end(); const s = L.test ? Math.max(0, 60 - Math.floor(ms / 1000)) : Math.floor(ms / 1000); $(".ty-time").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); stats(); };
      const stats = () => { const sc = NX.typingScore(typed, target, t0 ? Date.now() - t0 : 0), acc = typed.length ? Math.round(((typed.length - Math.min(errors, typed.length)) / typed.length) * 100) : 100; $(".ty-wpm").textContent = t0 ? sc.wpm : 0; $(".ty-acc").textContent = acc + "%"; return { wpm: sc.wpm, acc }; };
      const paint = () => {
        const S = body.querySelectorAll(".ty-text span");
        S.forEach((s, i) => { s.className = i < typed.length ? (typed[i] === target[i] ? "ok" : "no") : i === typed.length ? "cur" : ""; });
        const cur = S[typed.length]; if (cur) { const box = $(".ty-text"), top = cur.offsetTop - box.offsetTop; if (top > box.scrollTop + box.clientHeight - 40 || top < box.scrollTop) box.scrollTop = Math.max(0, top - 30); }
        body.querySelectorAll(".ty-k.next").forEach((k) => k.classList.remove("next")); const nx = target[typed.length];
        if (nx) { const k = body.querySelector(`.ty-k[data-k="${CSS.escape(nx.toLowerCase())}"]`); if (k) k.classList.add("next"); }
        if (t0) stats();
      };
      const end = () => {
        if (over) return; over = true; clearInterval(timer); const ms = Date.now() - t0, sc = stats(), B = best(), was = B[L.id];
        const better = !was || sc.wpm > was.wpm || (sc.wpm === was.wpm && sc.acc > was.acc); if (better) { B[L.id] = { wpm: sc.wpm, acc: sc.acc, at: Date.now() }; NX.setData("typing-best", B); }
        const msg = sc.acc < 90 ? "Slow down a little: accuracy first, speed comes by itself." : sc.wpm >= 40 ? "That's fast. Try the next lesson." : "Good. Practice a few minutes every day.";
        $(".ty-hint").outerHTML = `<div class="ty-end"><b>${sc.wpm} words per minute, ${sc.acc}% accuracy${better && was ? " - a new best!" : ""}</b><span>${NX.esc(msg)} (${Math.round(ms / 1000)} seconds)</span><div class="sd-acts"><button class="btn primary" data-a="again2">Try again</button><button class="btn" data-a="menu2">All lessons</button></div></div>`;
        const i = NX.typingLessons.indexOf(L), cur = L; $("[data-a=again2]").onclick = () => start(i >= 0 ? i : cur); $("[data-a=menu2]").onclick = menu;
      };
      win.typing = { start, menu, key, state: () => ({ lesson: L && L.id, typed, target, over, errors }), end };
      win.onclose = () => clearInterval(timer);
      menu();
    } };
})();

// ---------- desktop widgets (Settings > Personalization > Desktop widgets): Study and Journal ----------
(function () {
  if (!NX.deskWidgetKinds || !NX.dwHTML) return;
  NX.deskWidgetKinds.study = "Study"; NX.deskWidgetKinds.journal = "Journal";
  const dw0 = NX.dwHTML;
  NX.dwHTML = (k) => {
    if (k === "study") { const D = NX.data("study", null), now = Date.now(), L = D && D.decks ? D.decks.map((d) => ({ name: d.name, due: d.cards.filter((c) => (c.due || 0) <= now).length, n: d.cards.length })).filter((d) => d.n) : [];
      const due = L.reduce((a, d) => a + d.due, 0);
      return `<section class="dw dw-ev dw-study" data-dw="study"><h4>Study</h4>${L.length ? `<div><span><b>${due ? due + " card" + (due === 1 ? "" : "s") + " to study today" : "All caught up"}</b><small>${NX.esc(L.filter((d) => d.due).slice(0, 2).map((d) => d.name + " (" + d.due + ")").join(", ") || "Come back tomorrow")}</small></span></div>` : `<div><span><b>No decks yet</b><small>Make flashcards in Nebulux Study.</small></span></div>`}</section>`; }
    if (k === "journal") { const s = NX.journalStreak ? NX.journalStreak() : 0, E = NX.data("journal", {}) || {}, d = new Date(), key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), done = !!(E[key] && (E[key].text || "").trim());
      return `<section class="dw dw-ev dw-journal" data-dw="journal"><h4>Journal</h4><div><i style="background:${done ? "#22c55e" : "#db2777"}"></i><span><b>${done ? "Today's page is written" : "Write today's page"}</b><small>${s ? s + "-day streak" : "Start a streak today"}</small></span></div></section>`; }
    return dw0(k);
  };
  document.addEventListener("click", (e) => { const w = e.target.closest && e.target.closest("#nx-dwidgets [data-dw=study], #nx-dwidgets [data-dw=journal]"); if (w) NX.open(w.dataset.dw); });
})();

// ---------- a Translate button in Nebulux Write and Notes (next to Read aloud): the picked words, or the whole page ----------
(function () {
  const add = (win, barSel, pageSel) => {
    const bar = win.el.querySelector(barSel), page = win.el.querySelector(pageSel); if (!bar || !page || bar.querySelector("[data-trb]")) return;
    const b = document.createElement("button"); b.className = "wr-b"; b.dataset.trb = "1"; b.title = "Translate"; b.setAttribute("aria-label", "Translate"); b.innerHTML = NX.icon("translate", 16);
    b.onmousedown = (e) => e.preventDefault(); // keep the words picked
    b.onclick = () => { const sel = window.getSelection(), s = String(sel || ""), text = (s && page.contains(sel.anchorNode) ? s : page.innerText || "").trim().slice(0, 5000); if (!text) { NX.toast("There's nothing to translate yet."); return; } NX.quick49({ kind: "translate", text }); };
    bar.appendChild(b);
  };
  document.addEventListener("nx:winopen", (e) => setTimeout(() => { const w = NX.wins.get(e.detail); if (!w) return; if (e.detail === "write") add(w, ".wr-tools", ".wr-page"); if (e.detail === "notebook") add(w, ".nb-bar", ".nb-page"); }, 10));
})();

// ---------- Nebulux Today: what's happening, from Wikipedia's free daily feed (news, most read, on this day, picture of the day) ----------
(function () {
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "/" + pad(d.getMonth() + 1) + "/" + pad(d.getDate());
  NX.todayFeed = async (d) => {
    d = d ? new Date(d) : new Date();
    for (let i = 0; i < 2; i++) { const r = await fetch("https://en.wikipedia.org/api/rest_v1/feed/featured/" + ymd(d)); if (r.ok) return await r.json(); d.setDate(d.getDate() - 1); }
    throw new Error("Today's page didn't load.");
  };
  const strip = (h) => { const t = document.createElement("div"); t.innerHTML = String(h || ""); return t.textContent.replace(/\s+/g, " ").trim(); };
  const thumb = (p) => (p && p.thumbnail && /^https:/.test(p.thumbnail.source) ? p.thumbnail.source : "");
  const link = (p) => (p && p.content_urls && p.content_urls.desktop && p.content_urls.desktop.page) || (p && p.title ? "https://en.wikipedia.org/wiki/" + encodeURIComponent(p.title) : "");
  NX.apps.today = { name: "Nebulux Today", icon: "today", builtIn: true, category: "Education", rating: "4.7", size: "1 MB", w: 1000, h: 680, minW: 360, minH: 460,
    desc: "What's happening today: news from around the world, the articles everyone is reading, what happened on this day in history, the picture of the day and a featured article. From Wikipedia, free and with no ads.",
    open(body, win) {
      body.classList.add("td");
      const TABS = [["news", "In the news"], ["read", "Most read"], ["otd", "On this day"], ["pic", "Picture of the day"], ["feat", "Featured"]];
      let tab = NX.data("today-tab", "news"), feed = null;
      body.innerHTML = `<div class="td-top"><div><h2>${new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</h2><small>From Wikipedia, the free encyclopedia</small></div><button class="wv-b" data-a="reload" title="Refresh" aria-label="Refresh">${NX.icon("reload", 18)}</button></div>
        <div class="rd-chips td-tabs">${TABS.map(([k, n]) => `<button class="tr-chip" data-t="${k}">${n}</button>`).join("")}</div><div class="td-body"></div>`;
      const $ = (s) => body.querySelector(s), box = $(".td-body");
      const open = (url) => { if (url) NX.open("google", { url }); };
      const card = (p, extra) => { const im = thumb(p); return `<button class="td-card" data-u="${NX.esc(link(p))}">${im ? `<img src="${NX.esc(im)}" alt="" loading="lazy">` : `<span class="td-noimg">${NX.icon("today", 28)}</span>`}<span><b>${NX.esc(p.titles ? p.titles.normalized : p.title || "")}</b>${extra ? `<i>${NX.esc(extra)}</i>` : ""}<small>${NX.esc(p.description || strip(p.extract).slice(0, 120))}</small></span></button>`; };
      const draw = () => {
        body.querySelectorAll("[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
        if (!feed) return;
        let h = "";
        if (tab === "news") h = (feed.news || []).map((n) => { const p = (n.links || [])[0] || {}; const im = (n.links || []).map(thumb).find(Boolean); return `<div class="td-news">${im ? `<img src="${NX.esc(im)}" alt="" loading="lazy">` : ""}<div><p>${NX.esc(strip(n.story))}</p><span class="td-links">${(n.links || []).slice(0, 3).map((l) => `<button class="tr-chip" data-u="${NX.esc(link(l))}">${NX.esc(l.titles ? l.titles.normalized : l.title)}</button>`).join("")}</span></div></div>`; }).join("") || `<p class="tr-none">No news today yet.</p>`;
        if (tab === "read") h = `<div class="td-grid">${((feed.mostread && feed.mostread.articles) || []).slice(0, 20).map((p, i) => card(p, "#" + (i + 1) + (p.views ? " \u00b7 " + p.views.toLocaleString() + " views" : ""))).join("")}</div>`;
        if (tab === "otd") h = (feed.onthisday || []).slice(0, 15).map((e) => `<div class="td-otd"><b>${e.year}</b><div><p>${NX.esc(strip(e.text))}</p><span class="td-links">${(e.pages || []).slice(0, 2).map((l) => `<button class="tr-chip" data-u="${NX.esc(link(l))}">${NX.esc(l.titles ? l.titles.normalized : l.title)}</button>`).join("")}</span></div></div>`).join("") || `<p class="tr-none">Nothing for this day.</p>`;
        if (tab === "pic") { const im = feed.image; h = im ? `<figure class="td-pic"><img src="${NX.esc((im.image || im.thumbnail || {}).source || "")}" alt="${NX.esc(strip(im.description && im.description.text))}"><figcaption><b>${NX.esc(strip(im.title).replace(/^File:/, "").replace(/\.[a-z]{3,4}$/i, ""))}</b><span>${NX.esc(strip(im.description && im.description.text))}</span>${im.artist ? `<small>By ${NX.esc(strip(im.artist.text || im.artist.name))}</small>` : ""}<button class="btn sm" data-a="wall">Make it my background</button></figcaption></figure>` : `<p class="tr-none">No picture today.</p>`; }
        if (tab === "feat") { const t = feed.tfa; h = t ? `<article class="td-feat">${thumb(t) ? `<img src="${NX.esc((t.originalimage || t.thumbnail).source)}" alt="">` : ""}<h2>${NX.esc(t.titles ? t.titles.normalized : t.title)}</h2><p>${NX.esc(strip(t.extract))}</p><button class="btn primary" data-u="${NX.esc(link(t))}">Read the whole article</button></article>` : `<p class="tr-none">No featured article today.</p>`; }
        box.innerHTML = h;
        box.querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => open(b.dataset.u)));
        const wb = box.querySelector("[data-a=wall]"); if (wb) wb.onclick = async () => { try { const src = (feed.image.image || feed.image.thumbnail).source; const blob = await (await fetch(feed.image.thumbnail ? feed.image.thumbnail.source.replace(/\/\d+px-/, "/1920px-") : src)).blob(); const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); NX.setData("wall-custom", url); if (NX.prefs().wallAuto) NX.setPref("wallAuto", ""); NX.setPref("wallpaper", "custom"); NX.toast("The picture of the day is your background."); } catch (e) { NX.toast("That picture couldn't be set as the background."); } };
      };
      const load = async () => {
        if (NX.netOK && !NX.netOK()) { box.innerHTML = `<p class="tr-off">${NX.esc(NX.netWhy())}</p>`; return; }
        box.innerHTML = `<p class="tr-none">Loading today's page...</p>`;
        try { feed = await NX.todayFeed(); draw(); } catch (e) { box.innerHTML = `<p class="tr-off">Today's page didn't load. Check the internet and press Refresh.</p>`; }
      };
      body.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { tab = b.dataset.t; NX.setData("today-tab", tab); draw(); box.scrollTop = 0; }));
      $("[data-a=reload]").onclick = load;
      win.today = { load, tab: (t) => { tab = t; draw(); }, feed: () => feed };
      draw(); load();
    } };
})();

// ---------- Lock screen: Picture of the day (Settings > Personalization > Lock screen picture), a new photo every day ----------
(function () {
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  const strip = (h) => { const t = document.createElement("div"); t.innerHTML = String(h || ""); return t.textContent.replace(/\s+/g, " ").trim(); };
  let busy = false;
  // fetches today's picture once a day and keeps a smaller copy on this computer, so it shows even before the internet is up
  NX.lockPotdFetch = async (force) => {
    if (busy || NX.get("lock-wall", 0) !== "potd") return false;
    const old = NX.get("lock-potd", null);
    if (!force && old && old.day === today()) return false;
    if (NX.netOK && !NX.netOK()) return false;
    busy = true;
    try {
      const feed = await NX.todayFeed(), im = feed && feed.image; if (!im) return false;
      const src = im.thumbnail ? im.thumbnail.source.replace(/\/\d+px-/, "/1920px-") : (im.image || {}).source;
      const blob = await (await fetch(src)).blob();
      let url;
      try {
        const bm = await createImageBitmap(blob), k = Math.min(1, 1600 / bm.width), c = document.createElement("canvas");
        c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
        url = c.toDataURL("image/jpeg", 0.82);
      } catch (e) { url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); }
      NX.set("lock-potd", { url, day: today(), title: strip(im.title).replace(/^File:/, "").replace(/\.[a-z]{3,4}$/i, "").replace(/_/g, " "), by: strip(im.artist && (im.artist.text || im.artist.name)) });
      document.dispatchEvent(new CustomEvent("nx:prefs", { detail: "lockPic" }));
      return true;
    } catch (e) { return false; } finally { busy = false; }
  };
  setTimeout(() => NX.lockPotdFetch(), 4000);
  setInterval(() => NX.lockPotdFetch(), 30 * 60 * 1000);
})();

// ---------- Nebulux Habits: the small things you want to do every day, with streaks ----------
(function () {
  const pad = (n) => String(n).padStart(2, "0");
  const key = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const back = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - n); return x; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const COLORS = ["#6366f1", "#22c55e", "#f59e0b", "#ef4444", "#06b6d4", "#d946ef", "#64748b"];
  const DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const IDEAS = ["Drink 8 glasses of water", "Read 20 minutes", "Go for a walk", "Practice an instrument", "Stretch", "In bed by 10", "Make my bed", "No phone at dinner"];
  NX.habitsLoad = () => { const D = NX.data("habits", null); return D && Array.isArray(D.list) ? D : { list: [] }; };
  NX.habitsSave = (D) => NX.setData("habits", D);
  const on = (h, d) => !h.days || !h.days.length || h.days.includes(d.getDay());
  // days in a row, counting only the days the habit is for; today doesn't break it until it's over
  NX.habitStreak = (h, today) => {
    today = today ? new Date(today) : new Date(); let n = 0, d = today;
    if (on(h, d) && !(h.done || {})[key(d)]) d = back(d, 1);
    for (let i = 0; i < 1000; i++, d = back(d, 1)) { if (!on(h, d)) continue; if ((h.done || {})[key(d)]) n++; else break; }
    return n;
  };
  NX.habitBest = (h) => {
    const ks = Object.keys(h.done || {}).filter((k) => h.done[k]).sort(); if (!ks.length) return 0;
    const [y, m, dd] = ks[0].split("-").map(Number); let d = new Date(y, m - 1, dd), best = 0, run = 0; const end = new Date();
    for (let i = 0; i < 2000 && d <= end; i++, d.setDate(d.getDate() + 1)) { if (!on(h, d)) continue; if (h.done[key(d)]) { run++; best = Math.max(best, run); } else if (key(d) !== key(end)) run = 0; }
    return best;
  };
  NX.habitRate = (h, days, today) => { today = today ? new Date(today) : new Date(); let a = 0, b = 0; for (let i = 0; i < days; i++) { const d = back(today, i); if (!on(h, d)) continue; b++; if ((h.done || {})[key(d)]) a++; } return b ? Math.round((a / b) * 100) : 0; };
  NX.habitsToday = () => { const D = NX.habitsLoad(), t = new Date(), L = D.list.filter((h) => on(h, t)); return { due: L.length, done: L.filter((h) => (h.done || {})[key(t)]).length }; };

  // an evening nudge when some of today's habits aren't done yet (Habits > Remind me)
  NX.habitsRemindCheck = (now) => {
    if (!NX.me) return false; const R = NX.data("habits-remind", null); now = now ? new Date(now) : new Date();
    if (!R || !R.on || now.getHours() < (R.h || 20)) return false; const k = key(now); if (R.last === k) return false;
    const D = NX.habitsLoad(), left = D.list.filter((h) => on(h, now) && !(h.done || {})[k]); if (!left.length) return false;
    R.last = k; NX.setData("habits-remind", R);
    NX.toast(left.length === 1 ? "One habit left for today: " + left[0].name + "." : left.length + " habits left for today, like " + left[0].name + ". Keep your streaks going.");
    return true;
  };
  setInterval(() => NX.habitsRemindCheck(), 60000);
  NX.apps.habits = { name: "Nebulux Habits", icon: "habits", builtIn: true, category: "Productivity", rating: "4.8", size: "1 MB", w: 820, h: 620, minW: 340, minH: 440,
    desc: "Build good habits one day at a time: check off what you did today, see your streaks and the last weeks at a glance, and pick which days each habit is for.",
    open(body, win) {
      body.classList.add("hb");
      let D = NX.habitsLoad(), sel = null, editing = null;
      const save = () => { NX.habitsSave(D); NX.deskWidgets && NX.deskWidgets(); };
      const today = () => new Date();
      body.innerHTML = `<div class="hb-main"><div class="hb-top"><div><h2></h2><small class="hb-sum"></small></div><div class="hb-ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" fill="none" stroke="var(--line)" stroke-width="4"/><circle class="hb-arc" cx="18" cy="18" r="15" fill="none" stroke="#22c55e" stroke-width="4" stroke-linecap="round" stroke-dasharray="0 100" transform="rotate(-90 18 18)"/></svg><b></b></div></div>
        <div class="hb-list"></div><div class="hb-foot"><button class="btn primary hb-addb" data-a="add">New habit</button><label class="jr-rem hb-rem"><input type="checkbox" data-a="rem"> Remind me at <select data-a="remh" aria-label="Reminder time">${[17, 18, 19, 20, 21, 22].map((h) => `<option value="${h}">${h - 12} PM</option>`).join("")}</select> if some aren't done</label></div></div><div class="hb-side" hidden></div>`;
      const $ = (s) => body.querySelector(s), list = $(".hb-list"), side = $(".hb-side");
      const toggle = (id, k) => { const h = D.list.find((x) => x.id === id); if (!h) return; h.done = h.done || {}; if (h.done[k]) delete h.done[k]; else h.done[k] = 1; save(); draw(); };
      const form = (h) => {
        editing = h || { id: null, name: "", color: COLORS[D.list.length % COLORS.length], days: [] };
        const days = editing.days && editing.days.length ? editing.days : [0, 1, 2, 3, 4, 5, 6];
        side.hidden = false;
        side.innerHTML = `<h3>${h ? "Change habit" : "New habit"}</h3><label class="hb-l">Name<input class="s-in hb-name" maxlength="60" placeholder="Read 20 minutes" value="${NX.esc(editing.name)}"></label>
          ${h ? "" : `<div class="hb-ideas">${IDEAS.filter((i) => !D.list.some((x) => x.name === i)).slice(0, 6).map((i) => `<button class="tr-chip" data-idea="${NX.esc(i)}">${NX.esc(i)}</button>`).join("")}</div>`}
          <div class="hb-l">Color<div class="hb-cols">${COLORS.map((c) => `<button class="hb-col${c === editing.color ? " on" : ""}" data-c="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join("")}</div></div>
          <div class="hb-l">Days<div class="hb-days">${DN.map((n, i) => `<button class="hb-dy${days.includes(i) ? " on" : ""}" data-d="${i}">${n}</button>`).join("")}</div></div>
          <div class="hb-fb">${h ? `<button class="btn danger" data-a="del">Delete</button>` : ""}<span></span><button class="btn" data-a="cancel">Cancel</button><button class="btn primary" data-a="ok">${h ? "Save" : "Add"}</button></div>`;
        const nm = side.querySelector(".hb-name"); setTimeout(() => nm.focus(), 30);
        side.querySelectorAll("[data-idea]").forEach((b) => (b.onclick = () => { nm.value = b.dataset.idea; nm.focus(); }));
        side.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { side.querySelectorAll("[data-c]").forEach((x) => x.classList.toggle("on", x === b)); }));
        side.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { b.classList.toggle("on"); if (!side.querySelector(".hb-dy.on")) b.classList.add("on"); }));
        side.querySelector("[data-a=cancel]").onclick = () => { editing = null; side.hidden = true; draw(); };
        const ok = () => {
          const name = nm.value.trim(); if (!name) { nm.focus(); return; }
          const color = (side.querySelector(".hb-col.on") || {}).dataset ? side.querySelector(".hb-col.on").dataset.c : COLORS[0];
          let ds = [...side.querySelectorAll(".hb-dy.on")].map((b) => +b.dataset.d); if (ds.length === 7) ds = [];
          if (h) Object.assign(h, { name, color, days: ds }); else { const n = { id: uid(), name, color, days: ds, done: {}, made: Date.now() }; D.list.push(n); sel = n.id; }
          save(); editing = null; side.hidden = true; draw();
        };
        side.querySelector("[data-a=ok]").onclick = ok; nm.onkeydown = (e) => { if (e.key === "Enter") ok(); };
        const del = side.querySelector("[data-a=del]");
        if (del) del.onclick = async () => { if (!(await NX.ask(body, { title: "Delete " + h.name + "?", text: "Its streak and history go too.", ok: "Delete", danger: true }))) return; D.list = D.list.filter((x) => x !== h); sel = null; save(); editing = null; side.hidden = true; draw(); };
      };
      const detail = (h) => {
        side.hidden = false; const t = today(), start = back(t, 7 * 12 - 1 - (6 - t.getDay())); let cells = "";
        for (let i = 0; i < 7 * 12; i++) { const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), k = key(d), fut = d > t; cells += `<i class="${(h.done || {})[k] ? "on" : ""}${fut ? " fut" : ""}${on(h, d) ? "" : " off"}" title="${d.toLocaleDateString([], { month: "short", day: "numeric" })}" style="${(h.done || {})[k] ? "background:" + h.color : ""}"></i>`; }
        side.innerHTML = `<div class="hb-dh"><h3>${NX.esc(h.name)}</h3><button class="btn sm" data-a="edit">Change</button></div>
          <div class="hb-stats"><div><b>${NX.habitStreak(h)}</b><small>days in a row</small></div><div><b>${NX.habitBest(h)}</b><small>best streak</small></div><div><b>${NX.habitRate(h, 30)}%</b><small>last 30 days</small></div></div>
          <div class="hb-l">The last 12 weeks</div><div class="hb-heat">${cells}</div>
          <small class="hb-for">${h.days && h.days.length ? "For " + h.days.slice().sort().map((i) => DN[i]).join(", ") : "Every day"}</small>`;
        side.querySelector("[data-a=edit]").onclick = () => form(h);
      };
      const draw = () => {
        const t = today(), tk = key(t), due = D.list.filter((h) => on(h, t)), done = due.filter((h) => (h.done || {})[tk]).length;
        $("h2").textContent = t.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
        $(".hb-sum").textContent = D.list.length ? (due.length ? done + " of " + due.length + " done today" : "Nothing for today, enjoy the day off") : "Add a habit to start";
        const pc = due.length ? Math.round((done / due.length) * 100) : 0; $(".hb-arc").setAttribute("stroke-dasharray", (pc * 0.9425).toFixed(1) + " 100"); $(".hb-ring b").textContent = pc + "%";
        if (!D.list.length) { list.innerHTML = `<div class="hb-empty"><p>Pick one to start, or press New habit.</p><div class="hb-ideas">${IDEAS.slice(0, 6).map((i) => `<button class="tr-chip" data-quick="${NX.esc(i)}">${NX.esc(i)}</button>`).join("")}</div></div>`;
          list.querySelectorAll("[data-quick]").forEach((b) => (b.onclick = () => { const n = { id: uid(), name: b.dataset.quick, color: COLORS[D.list.length % COLORS.length], days: [], done: {}, made: Date.now() }; D.list.push(n); save(); draw(); }));
        } else list.innerHTML = D.list.map((h) => {
          const s = NX.habitStreak(h), td = !!(h.done || {})[tk], strip = [6, 5, 4, 3, 2, 1, 0].map((n) => { const d = back(t, n), k = key(d), o = on(h, d); return `<button class="hb-sd${(h.done || {})[k] ? " on" : ""}${o ? "" : " off"}" data-day="${k}" title="${d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}" aria-label="${DN[d.getDay()]} ${(h.done || {})[k] ? "done" : "not done"}" style="${(h.done || {})[k] ? "background:" + h.color + ";border-color:" + h.color : ""}"><span>${DN[d.getDay()][0]}</span></button>`; }).join("");
          return `<div class="hb-row${sel === h.id ? " sel" : ""}${on(h, t) ? "" : " rest"}" data-id="${h.id}"><button class="hb-chk${td ? " on" : ""}" data-a="chk" aria-label="${td ? "Done today" : "Mark done today"}" style="--c:${h.color}">${td ? NX.icon("check", 18) : ""}</button>
            <button class="hb-nm" data-a="open"><b>${NX.esc(h.name)}</b><small>${on(h, t) ? (s ? s + (s === 1 ? " day" : " days") + " in a row" : "Start your streak today") : "Not for today"}</small></button><div class="hb-strip">${strip}</div></div>`;
        }).join("");
        list.querySelectorAll(".hb-row").forEach((r) => {
          const id = r.dataset.id;
          r.querySelector("[data-a=chk]").onclick = () => toggle(id, tk);
          r.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => toggle(id, b.dataset.day)));
          r.querySelector("[data-a=open]").onclick = () => { sel = id; draw(); };
        });
        if (!editing) { const h = D.list.find((x) => x.id === sel); if (h) detail(h); else side.hidden = true; }
      };
      $("[data-a=add]").onclick = () => form(null);
      { const R = NX.data("habits-remind", null) || { on: false, h: 20 }, cb = $("[data-a=rem]"), hs = $("[data-a=remh]"); cb.checked = !!R.on; hs.value = R.h || 20;
        const keep = () => NX.setData("habits-remind", { on: cb.checked, h: +hs.value, last: (NX.data("habits-remind", null) || {}).last }); cb.onchange = () => { keep(); if (cb.checked) NX.toast("Nebulux Habits will remind you at " + (hs.value - 12) + " PM if some habits aren't done."); }; hs.onchange = keep; }
      win.habits = { draw, add: (name, days) => { const n = { id: uid(), name, color: COLORS[D.list.length % COLORS.length], days: days || [], done: {}, made: Date.now() }; D.list.push(n); save(); draw(); return n.id; }, toggle: (id, k) => toggle(id, k || key(today())), data: () => D, form, open: (id) => { sel = id; draw(); } };
      draw();
      // a new day starts while the window is open
      let day = key(today()); const tick = setInterval(() => { if (!body.isConnected) return clearInterval(tick); if (key(today()) !== day) { day = key(today()); draw(); } }, 30000);
    } };
})();

// ---------- Nebulux Money: what comes in, what goes out, and how much is left this month ----------
(function () {
  const pad = (n) => String(n).padStart(2, "0");
  const key = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  NX.moneyCats = { out: ["Food", "Shopping", "Transport", "Bills", "Fun", "Health", "School", "Other"], in: ["Pay", "Gift", "Sold", "Other"] };
  const CC = { Food: "#f59e0b", Shopping: "#d946ef", Transport: "#06b6d4", Bills: "#ef4444", Fun: "#6366f1", Health: "#22c55e", School: "#0ea5e9", Other: "#64748b" };
  const CURS = ["$", "€", "£", "₹", "¥", "₩", "R$", "C$", "A$"];
  NX.moneyLoad = () => { const D = NX.data("money", null); return D && Array.isArray(D.tx) ? Object.assign({ budgets: {}, cur: "$" }, D) : { tx: [], budgets: {}, cur: "$" }; };
  NX.moneySave = (D) => NX.setData("money", D);
  NX.moneyFmt = (n, cur) => (n < 0 ? "-" : "") + (cur || "$") + Math.abs(n).toLocaleString([], { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  NX.moneyMonth = (D, ym) => {
    const tx = D.tx.filter((t) => t.day.slice(0, 7) === ym), cats = {}; let a = 0, b = 0;
    tx.forEach((t) => { if (t.kind === "in") a += t.amt; else { b += t.amt; cats[t.cat] = (cats[t.cat] || 0) + t.amt; } });
    const r = (x) => Math.round(x * 100) / 100;
    return { in: r(a), out: r(b), left: r(a - b), cats, tx };
  };
  // "12.50 lunch", "spent 8 on bus", "got 20 for a gift": an amount, and maybe what it was for
  NX.moneyParse = (s) => {
    s = String(s || "").trim(); const m = s.match(/(\d+(?:[.,]\d{1,2})?)/); if (!m) return null;
    const amt = +m[1].replace(",", "."); if (!(amt > 0)) return null;
    const kind = /^(got|earned|received|paid me|income|sold)\b/i.test(s) || /\b(pay ?check|salary|allowance)\b/i.test(s) ? "in" : "out";
    const note = s.replace(m[0], "").replace(/^(spent|paid|got|earned|received|bought|sold)\s*/i, "").replace(/^\s*(on|for|at)\s+/i, "").replace(/[$€£₹¥]/g, "").trim();
    const W = { Food: /lunch|dinner|breakfast|food|pizza|coffee|snack|grocer|restaurant|burger|taco|candy|drink/i, Transport: /bus|train|taxi|uber|gas|fuel|subway|metro|parking|ticket/i, Bills: /rent|bill|phone|internet|electric|water|insurance/i, Fun: /movie|game|concert|netflix|music|toy|party/i, Shopping: /shirt|shoes|clothes|book|store|amazon|gift card|shop/i, Health: /medicine|doctor|gym|pharmacy|dentist/i, School: /school|class|course|tuition|notebook|pencil/i };
    let cat = "Other"; if (kind === "in") cat = /gift|birthday/i.test(note) ? "Gift" : /sold/i.test(s) ? "Sold" : /pay|salary|allowance|work|job/i.test(s) ? "Pay" : "Other"; else for (const k in W) if (W[k].test(note)) { cat = k; break; }
    return { amt, kind, cat, note: note.slice(0, 80) };
  };
  // "Every month" (rent, pay, a phone bill): each month gets its own copy, on the same day, up to this month
  NX.moneyRepeat = (D, now) => {
    now = now ? new Date(now) : new Date(); const cur = now.getFullYear() * 12 + now.getMonth(); let n = 0; D.stop = D.stop || {};
    const last = {}; D.tx.forEach((t) => { if (!t.rep) return; const sid = t.of || t.id; if (!last[sid] || t.day > last[sid].day) last[sid] = t; });
    for (const sid in last) {
      if (D.stop[sid]) continue; let t = last[sid];
      for (let i = 0; i < 36; i++) {
        const [y, m, d] = t.day.split("-").map(Number); if (y * 12 + m - 1 >= cur) break;
        const nm = new Date(y, m, 1), dim = new Date(nm.getFullYear(), nm.getMonth() + 1, 0).getDate(), day = Math.min(t.dom || d, dim);
        const c = Object.assign({}, t, { id: uid(), of: sid, dom: t.dom || d, day: nm.getFullYear() + "-" + pad(nm.getMonth() + 1) + "-" + pad(day) }); D.tx.push(c); t = c; n++;
      }
    }
    return n;
  };
  NX.moneyAdd = (t) => { const D = NX.moneyLoad(), n = Object.assign({ id: uid(), day: key(new Date()), cat: "Other", note: "", kind: "out" }, t); n.amt = Math.round(Math.abs(+n.amt) * 100) / 100; D.tx.push(n); NX.moneySave(D); document.dispatchEvent(new CustomEvent("nx:money")); return n; };

  NX.apps.money = { name: "Nebulux Money", icon: "money", builtIn: true, category: "Productivity", rating: "4.7", size: "1 MB", w: 960, h: 660, minW: 360, minH: 480,
    desc: "Keep track of your money: write down what you spend and get, see how much is left this month, spending by type, and budgets that warn you before you go over. Save it as a spreadsheet file any time.",
    open(body, win) {
      body.classList.add("mn");
      let D = NX.moneyLoad(), now = new Date(), ym = now.getFullYear() + "-" + pad(now.getMonth() + 1), kind = "out", view = "month", only = null;
      const save = () => NX.moneySave(D), f = (n) => NX.moneyFmt(n, D.cur);
      body.innerHTML = `<div class="mn-top"><div class="mn-mon"><button class="wv-b" data-a="prev" aria-label="Last month">${NX.icon("back", 16)}</button><h2></h2><button class="wv-b" data-a="next" aria-label="Next month">${NX.icon("fwd", 16)}</button></div>
          <div class="mn-tb"><select class="s-sel mn-cur" aria-label="Money sign">${CURS.map((c) => `<option ${c === D.cur ? "selected" : ""}>${c}</option>`).join("")}</select><button class="btn sm" data-a="budgets">Budgets</button><button class="btn sm" data-a="csv">Save as spreadsheet</button></div></div>
        <div class="mn-tiles"><div class="mn-t in"><small>Money in</small><b data-v="in"></b></div><div class="mn-t out"><small>Spent</small><b data-v="out"></b></div><div class="mn-t left"><small>Left</small><b data-v="left"></b></div></div>
        <form class="mn-add" autocomplete="off"><div class="mn-kind"><button type="button" data-k="out" class="on">Spent</button><button type="button" data-k="in">Got</button></div>
          <input class="s-in mn-amt" inputmode="decimal" placeholder="0.00" aria-label="Amount"><select class="s-sel mn-cat" aria-label="Type"></select><input class="s-in mn-note" maxlength="80" placeholder="What for (lunch, bus, pay)" aria-label="What for"><input type="date" class="s-in mn-day" aria-label="Day"><label class="mn-rep" title="Adds it again on the same day every month"><input type="checkbox" class="mn-repc"> Every month</label><button class="btn primary" type="submit">Add</button></form>
        <div class="mn-body"><div><div class="mn-chart"></div><div class="mn-cats"></div></div><div class="mn-tx"></div></div>`;
      const $ = (s) => body.querySelector(s), cat = $(".mn-cat"), amt = $(".mn-amt"), note = $(".mn-note"), day = $(".mn-day");
      day.value = key(new Date());
      const cats = () => { cat.innerHTML = NX.moneyCats[kind].map((c) => `<option>${c}</option>`).join(""); };
      const setKind = (k) => { kind = k; body.querySelectorAll("[data-k]").forEach((b) => b.classList.toggle("on", b.dataset.k === k)); cats(); };
      // typing "lunch" or "bus" picks the type for you (until you pick one yourself)
      let picked = false; cat.onchange = () => (picked = true);
      note.oninput = () => { if (picked) return; const p = NX.moneyParse("1 " + note.value); if (p && kind === "out" && p.cat !== "Other") cat.value = p.cat; };
      const draw = () => {
        const [y, m] = ym.split("-").map(Number), M = NX.moneyMonth(D, ym);
        $("h2").textContent = new Date(y, m - 1, 1).toLocaleDateString([], { month: "long", year: "numeric" });
        $("[data-v=in]").textContent = f(M.in); $("[data-v=out]").textContent = f(M.out); $("[data-v=left]").textContent = f(M.left); $(".mn-t.left").classList.toggle("neg", M.left < 0);
        // the last six months side by side: money in and spent
        const six = [...Array(6)].map((_, k) => { const d = new Date(y, m - 1 - (5 - k), 1), s = d.getFullYear() + "-" + pad(d.getMonth() + 1), x = NX.moneyMonth(D, s); return { s, name: d.toLocaleDateString([], { month: "short" }), in: x.in, out: x.out }; }), top = Math.max(1, ...six.map((x) => Math.max(x.in, x.out)));
        $(".mn-chart").innerHTML = six.some((x) => x.in || x.out) ? `<h3>The last six months</h3><div class="mn-bars">${six.map((x) => `<button class="mn-mb${x.s === ym ? " on" : ""}" data-ym="${x.s}" title="${x.name}: in ${f(x.in)}, spent ${f(x.out)}"><span class="mn-bb"><i class="in" style="height:${((x.in / top) * 100).toFixed(1)}%"></i><i class="out" style="height:${((x.out / top) * 100).toFixed(1)}%"></i></span><small>${x.name}</small></button>`).join("")}</div>` : "";
        $(".mn-chart").querySelectorAll("[data-ym]").forEach((b) => (b.onclick = () => { ym = b.dataset.ym; draw(); }));
        const names = [...new Set([...Object.keys(M.cats), ...Object.keys(D.budgets).filter((k) => D.budgets[k] > 0)])].sort((a, b) => (M.cats[b] || 0) - (M.cats[a] || 0));
        $(".mn-cats").innerHTML = `<h3>Spending by type</h3>` + (names.length ? names.map((c) => { const s = M.cats[c] || 0, lim = D.budgets[c] || 0, max = lim || M.out || 1, pc = Math.min(100, (s / max) * 100), over = lim && s > lim, near = lim && !over && s >= lim * 0.8;
          return `<div class="mn-c${over ? " over" : near ? " near" : ""}" data-cat="${c}"><div><b>${c}</b><span>${f(s)}${lim ? " of " + f(lim) : ""}</span></div><i><u style="width:${pc.toFixed(1)}%;background:${over ? "#ef4444" : CC[c] || "#64748b"}"></u></i>${over ? `<small>Over budget by ${f(s - lim)}</small>` : near ? `<small>${f(lim - s)} left in this budget</small>` : ""}</div>`; }).join("") : `<p class="mn-none">Nothing spent this month yet.</p>`);
        if (only && !M.cats[only]) only = null; const list = only ? M.tx.filter((t) => t.kind === "out" && t.cat === only) : M.tx, byDay = {}; list.slice().sort((a, b) => (b.day + b.id).localeCompare(a.day + a.id)).forEach((t) => (byDay[t.day] = byDay[t.day] || []).push(t));
        $(".mn-tx").innerHTML = (only ? `<h3 class="mn-only">${only} this month<button class="btn sm" data-a="all">Show all</button></h3>` : `<h3>This month</h3>`) + (list.length ? Object.keys(byDay).map((k) => { const [yy, mm, dd] = k.split("-").map(Number); return `<div class="mn-day"><small>${new Date(yy, mm - 1, dd).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</small>${byDay[k].map((t) => `<div class="mn-r ${t.kind}" data-id="${t.id}"><i style="background:${t.kind === "in" ? "#22c55e" : CC[t.cat] || "#64748b"}"></i><span><b>${NX.esc(t.note || t.cat)}</b><small>${t.cat}${t.rep ? " · every month" : ""}</small></span><em>${t.kind === "in" ? "+" : "-"}${f(t.amt)}</em><button class="wv-b" data-del aria-label="Delete">${NX.icon("close", 14)}</button></div>`).join("")}</div>`; }).join("") : `<p class="mn-none">Write down what you spend or get above. It stays on this computer.</p>`);
        body.querySelectorAll(".mn-c[data-cat]").forEach((c) => { c.classList.toggle("on", c.dataset.cat === only); c.title = "Show only " + c.dataset.cat; c.onclick = () => { only = only === c.dataset.cat ? null : c.dataset.cat; draw(); }; });
        if ($("[data-a=all]")) $("[data-a=all]").onclick = () => { only = null; draw(); };
        body.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { const id = b.closest("[data-id]").dataset.id, x = D.tx.find((t) => t.id === id); D.tx = D.tx.filter((t) => t.id !== id); if (x && x.rep) { D.stop = D.stop || {}; D.stop[x.of || x.id] = 1; NX.toast("Deleted. " + (x.note || x.cat) + " won't repeat anymore."); } save(); draw(); }));
      };
      setKind("out");
      body.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { setKind(b.dataset.k); picked = false; }));
      const add = () => {
        let a = +String(amt.value).replace(/[^\d.,]/g, "").replace(",", ".");
        if (!(a > 0)) { const p = NX.moneyParse(amt.value); if (p) { a = p.amt; if (!note.value && p.note) note.value = p.note; } }
        if (!(a > 0)) { amt.focus(); NX.toast("Type how much, like 12.50"); return; }
        const t = { id: uid(), amt: Math.round(a * 100) / 100, kind, cat: cat.value, note: note.value.trim(), day: day.value || key(new Date()) }; if ($(".mn-repc").checked) { t.rep = true; $(".mn-repc").checked = false; }
        D.tx.push(t); NX.moneyRepeat(D); save(); ym = t.day.slice(0, 7); amt.value = ""; note.value = ""; picked = false; cats(); draw(); amt.focus();
        const B = D.budgets[t.cat], M = NX.moneyMonth(D, ym);
        if (t.kind === "out" && B && (M.cats[t.cat] || 0) > B && (M.cats[t.cat] || 0) - t.amt <= B) NX.toast("You just went over your " + t.cat + " budget.");
      };
      $(".mn-add").onsubmit = (e) => { e.preventDefault(); add(); };
      const step = (n) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + n, 1); ym = d.getFullYear() + "-" + pad(d.getMonth() + 1); draw(); };
      $("[data-a=prev]").onclick = () => step(-1); $("[data-a=next]").onclick = () => step(1);
      $(".mn-cur").onchange = () => { D.cur = $(".mn-cur").value; save(); draw(); };
      const budgets = () => {
        const host = document.createElement("div"); host.className = "mn-bud";
        host.innerHTML = `<div class="mn-bc"><h3>Monthly budgets</h3><p>How much you want to spend on each type in a month. Leave it empty for no budget.</p>${NX.moneyCats.out.map((c) => `<label><span><i style="background:${CC[c]}"></i>${c}</span><input class="s-in" inputmode="decimal" data-b="${c}" placeholder="No budget" value="${D.budgets[c] || ""}"></label>`).join("")}<div class="hb-fb"><span></span><button class="btn" data-a="x">Cancel</button><button class="btn primary" data-a="ok">Save</button></div></div>`;
        body.appendChild(host);
        host.querySelector("[data-a=x]").onclick = () => host.remove();
        host.querySelector("[data-a=ok]").onclick = () => { const b = {}; host.querySelectorAll("[data-b]").forEach((i) => { const v = +String(i.value).replace(/[^\d.]/g, ""); if (v > 0) b[i.dataset.b] = Math.round(v * 100) / 100; }); D.budgets = b; save(); host.remove(); draw(); };
        host.onclick = (e) => { if (e.target === host) host.remove(); };
        const first = host.querySelector("input"); if (first) setTimeout(() => first.focus(), 30);
      };
      $("[data-a=budgets]").onclick = budgets;
      const csv = async () => {
        const M = NX.moneyMonth(D, ym), q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
        const rows = [["Day", "Type", "What for", "In", "Out"]].concat(M.tx.slice().sort((a, b) => a.day.localeCompare(b.day)).map((t) => [t.day, t.cat, t.note, t.kind === "in" ? t.amt.toFixed(2) : "", t.kind === "out" ? t.amt.toFixed(2) : ""]));
        rows.push([], ["Total", "", "", M.in.toFixed(2), M.out.toFixed(2)], ["Left", "", "", M.left.toFixed(2), ""]);
        const text = rows.map((r) => r.map(q).join(",")).join("\r\n");
        try { const dir = await NX.folder("Documents"), path = NX.fs.join ? NX.fs.join(dir, "Money " + ym + ".csv") : dir.replace(/\/$/, "") + "/Money " + ym + ".csv"; await NX.fs.write(path, text); NX.filesChanged && NX.filesChanged(); NX.toast("Saved Money " + ym + ".csv in Documents. Open it in Nebulux Sheets."); return path; }
        catch (e) { NX.toast("The file couldn't be saved."); return null; }
      };
      $("[data-a=csv]").onclick = csv;
      const onMoney = () => { if (!body.isConnected) return document.removeEventListener("nx:money", onMoney); D = NX.moneyLoad(); draw(); };
      document.addEventListener("nx:money", onMoney);
      win.money = { draw, add: (t) => { D.tx.push(Object.assign({ id: uid(), day: key(new Date()), cat: "Other", note: "", kind: "out" }, t)); save(); draw(); }, month: (s) => { ym = s; draw(); }, data: () => D, csv, budgets };
      if (NX.moneyRepeat(D)) save();
      draw(); setTimeout(() => amt.focus(), 50);
    } };
})();

// ---------- Habits and Money on the desktop (Settings > Personalization > Desktop widgets) and from Start ----------
(function () {
  if (NX.deskWidgetKinds && NX.dwHTML) {
    NX.deskWidgetKinds.habits = "Habits"; NX.deskWidgetKinds.money = "Money";
    const dw0 = NX.dwHTML;
    NX.dwHTML = (k) => {
      if (k === "habits") { const t = NX.habitsToday(), all = NX.habitsLoad().list.length;
        return `<section class="dw dw-ev dw-habits" data-dw="habits"><h4>Habits</h4><div><i style="background:${t.due && t.done === t.due ? "#22c55e" : "#6366f1"}"></i><span><b>${!all ? "No habits yet" : t.due ? t.done + " of " + t.due + " done today" : "A day off"}</b><small>${!all ? "Start one in Nebulux Habits." : t.due && t.done === t.due ? "All done. Nice work." : "Keep your streaks going"}</small></span></div></section>`; }
      if (k === "money") { const D = NX.moneyLoad(), d = new Date(), M = NX.moneyMonth(D, d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"));
        return `<section class="dw dw-ev dw-money" data-dw="money"><h4>Money</h4><div><i style="background:${M.left < 0 ? "#ef4444" : "#22c55e"}"></i><span><b>${NX.moneyFmt(M.left, D.cur)} left</b><small>${NX.moneyFmt(M.out, D.cur)} spent this month</small></span></div></section>`; }
      return dw0(k);
    };
    document.addEventListener("click", (e) => { const w = e.target.closest && e.target.closest("#nx-dwidgets [data-dw=habits], #nx-dwidgets [data-dw=money]"); if (w) NX.open(w.dataset.dw); });
    document.addEventListener("nx:money", () => NX.deskWidgets && NX.deskWidgets());
  }
  // Start: "spent 12 on lunch" writes it down in Nebulux Money (without opening it)
  if (NX.parseQuick49) {
    const p0 = NX.parseQuick49, q0 = NX.quick49, l0 = NX.quick49Label;
    NX.parseQuick49 = (q) => { const s = String(q || "").trim(); if (/^(spent|paid|got paid|earned)\s+[$€£₹¥]?\d/i.test(s)) { const m = NX.moneyParse(s.replace(/^got paid/i, "got")); if (m) return Object.assign({ kind: "money" }, { m }); } return p0(q); };
    NX.quick49 = (r) => { if (r && r.kind === "money") { const t = NX.moneyAdd({ amt: r.m.amt, kind: r.m.kind, cat: r.m.cat, note: r.m.note }); NX.toast((t.kind === "in" ? "Got " : "Spent ") + NX.moneyFmt(t.amt, NX.moneyLoad().cur) + (t.note ? " (" + t.note + ")" : "") + " is in Nebulux Money."); return t; } return q0(r); };
    NX.quick49Label = (r) => (r && r.kind === "money" ? ["Write down " + (r.m.kind === "in" ? "got " : "spent ") + NX.moneyFmt(r.m.amt, NX.moneyLoad().cur) + (r.m.note ? " for " + r.m.note : ""), "Nebulux Money, " + r.m.cat, "money"] : l0(r));
  }
})();

// ---------- Nebulux Recipes: thousands of free recipes from TheMealDB, with a step-by-step cook mode ----------
(function () {
  const API = "https://www.themealdb.com/api/json/v1/1/";
  const get = async (q) => { const r = await fetch(API + q); if (!r.ok) throw new Error("Recipes didn't load."); return (await r.json()).meals || []; };
  // one recipe in a simple shape: ingredients as [amount, name], steps as a list
  NX.recipeShape = (m) => {
    const ing = []; for (let i = 1; i <= 20; i++) { const n = (m["strIngredient" + i] || "").trim(); if (n) ing.push([(m["strMeasure" + i] || "").trim(), n]); }
    let text = String(m.strInstructions || "").replace(/\r/g, "");
    let steps = text.split(/\n+/).map((s) => s.replace(/^\s*(step\s*\d+[:.)]?|\d+[.)])\s*/i, "").trim()).filter((s) => s && !/^step\s*\d+$/i.test(s) && s.length > 2);
    if (steps.length < 2) steps = text.split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
    return { id: m.idMeal, name: m.strMeal, cat: m.strCategory || "", area: m.strArea || "", img: m.strMealThumb || "", video: m.strYoutube || "", source: m.strSource || "", tags: (m.strTags || "").split(",").map((t) => t.trim()).filter(Boolean), ing, steps };
  };
  NX.recipeSearch = async (q) => { q = String(q || "").trim(); if (!q) return []; let L = await get("search.php?s=" + encodeURIComponent(q)); if (!L.length) L = await get("filter.php?i=" + encodeURIComponent(q.replace(/\s+/g, "_"))); return L; };
  const CATS = ["Chicken", "Beef", "Pasta", "Seafood", "Vegetarian", "Dessert", "Breakfast", "Side", "Starter", "Vegan", "Pork", "Lamb", "Miscellaneous", "Goat"];
  const DAYS7 = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  NX.apps.recipes = { name: "Nebulux Recipes", icon: "recipes", builtIn: true, category: "Lifestyle", rating: "4.8", size: "1 MB", w: 1000, h: 700, minW: 360, minH: 480,
    desc: "Find something to cook: search thousands of recipes by name or by what's in your kitchen, check off ingredients, follow a big step-by-step cook mode, keep your favorites and send what you need to buy to Reminders. Free, from TheMealDB.",
    open(body, win, opts) {
      body.classList.add("rc");
      let list = [], head = "", chip = NX.data("recipes-chip", "Chicken"), cur = null, step = 0;
      body.innerHTML = `<div class="rc-top"><form class="rc-find"><span>${NX.icon("search", 16)}</span><input placeholder="Search recipes, or an ingredient like chicken or rice" aria-label="Search recipes"></form><button class="btn sm" data-a="random">Surprise me</button></div>
        <div class="rd-chips rc-chips"><button class="tr-chip" data-c="week">This week</button><button class="tr-chip" data-c="fav">Favorites</button>${CATS.map((c) => `<button class="tr-chip" data-c="${c}">${c}</button>`).join("")}</div>
        <div class="rc-body"></div>`;
      const $ = (s) => body.querySelector(s), box = $(".rc-body"), inp = $(".rc-find input");
      const favs = () => NX.data("recipes-fav", []);
      const isFav = (id) => favs().some((f) => f.id === id);
      const off = () => (NX.netOK && !NX.netOK() ? NX.netWhy() : "");
      const grid = () => {
        body.querySelectorAll("[data-c]").forEach((b) => b.classList.toggle("on", b.dataset.c === chip));
        box.innerHTML = `<h3 class="rc-h">${NX.esc(head)}</h3>` + (list.length ? `<div class="rc-grid">${list.map((m) => `<button class="rc-card" data-id="${m.idMeal || m.id}"><img src="${NX.esc((m.strMealThumb || m.img || "") + ((m.strMealThumb || m.img) && !/^data:/.test(m.strMealThumb || m.img) ? "/preview" : ""))}" alt="" loading="lazy"><b>${NX.esc(m.strMeal || m.name)}</b></button>`).join("")}</div>`
          : `<p class="tr-none">${chip === "fav" ? "No favorites yet. Press the star on a recipe to keep it here." : "No recipes found. Try another word, like soup, rice or cake."}</p>`);
        box.querySelectorAll(".rc-card").forEach((b) => (b.onclick = () => show(b.dataset.id)));
        box.scrollTop = 0;
      };
      const load = async (what, label, fn) => {
        const w = off(); if (w && what !== "fav") { box.innerHTML = `<p class="tr-off">${NX.esc(w)}</p>`; return; }
        box.innerHTML = `<p class="tr-none">Finding recipes...</p>`;
        try { list = await fn(); head = label; grid(); } catch (e) { box.innerHTML = `<p class="tr-off">Recipes didn't load. Check the internet and try again.</p>`; }
      };
      // This week: a recipe for each day, and one shopping list for all of them
      const plan = () => NX.data("recipes-plan", {}) || {};
      const week = () => {
        chip = "week"; NX.setData("recipes-chip", "week"); body.querySelectorAll("[data-c]").forEach((b) => b.classList.toggle("on", b.dataset.c === "week")); const P = plan(), n = DAYS7.filter((d) => P[d]).length;
        box.innerHTML = `<div class="rc-wh"><h3 class="rc-h">This week</h3>${n ? `<button class="btn sm" data-a="wshop">Shopping list for the week</button><button class="btn sm" data-a="wclear">Clear the week</button>` : ""}</div>
          <div class="rc-week">${DAYS7.map((d) => `<div class="rc-day"><b>${d}</b>${P[d] ? `<button class="rc-dm" data-id="${NX.esc(P[d].id)}"><img src="${NX.esc(P[d].img)}" alt=""><span>${NX.esc(P[d].name)}</span></button><button class="wv-b rc-dx" data-dx="${d}" aria-label="Take ${NX.esc(P[d].name)} off ${d}">${NX.icon("close", 12)}</button>` : `<small>Nothing planned. Open a recipe and pick Plan it for ${d}.</small>`}</div>`).join("")}</div>`;
        box.querySelectorAll(".rc-dm").forEach((b) => (b.onclick = () => show(b.dataset.id)));
        box.querySelectorAll("[data-dx]").forEach((b) => (b.onclick = () => { const Q = plan(); delete Q[b.dataset.dx]; NX.setData("recipes-plan", Q); week(); }));
        const ws = box.querySelector("[data-a=wshop]"); if (ws) ws.onclick = () => { const all = new Map(); DAYS7.forEach((d) => (plan()[d] ? plan()[d].ing : []).forEach(([a, nm]) => { const k = nm.toLowerCase(); const e = all.get(k); if (e) { if (a && !e.a.includes(a)) e.a.push(a); } else all.set(k, { n: nm, a: a ? [a] : [] }); })); if (!NX.addReminder) return; all.forEach((e) => NX.addReminder("Buy " + e.n + (e.a.length ? " (" + e.a.join(" + ") + ")" : ""))); NX.toast(all.size + " things to buy for the week are in Reminders."); };
        const wc = box.querySelector("[data-a=wclear]"); if (wc) wc.onclick = () => { NX.setData("recipes-plan", {}); week(); };
      };
      const category = (c) => { if (c === "week") return week(); chip = c; NX.setData("recipes-chip", c); if (c === "fav") { list = favs(); head = "Your favorites"; grid(); return; } load(c, c + " recipes", () => get("filter.php?c=" + encodeURIComponent(c))); };
      const search = (q) => { chip = null; load("s", 'Recipes for "' + q + '"', () => NX.recipeSearch(q)); };
      const show = async (id, meal) => {
        const w = off(); if (w && !meal) { NX.toast(w); return; }
        let m; try { m = meal || (await get("lookup.php?i=" + encodeURIComponent(id)))[0]; if (!m) throw 0; cur = NX.recipeShape(m); }
        catch (e) { NX.toast("That recipe didn't load."); return; }
        const R = NX.data("recipes-recent", []).filter((x) => x.id !== cur.id); R.unshift({ id: cur.id, name: cur.name, img: cur.img }); NX.setData("recipes-recent", R.slice(0, 12));
        const have = NX.data("recipes-have:" + cur.id, []);
        box.innerHTML = `<article class="rc-rec"><button class="btn sm rc-back" data-a="back">${NX.icon("back", 14)} Back</button>
          <div class="rc-hero"><img src="${NX.esc(cur.img)}" alt=""><div><h2>${NX.esc(cur.name)}</h2><p class="rc-meta">${[cur.cat, cur.area].filter(Boolean).map(NX.esc).join(" · ")}${cur.tags.length ? " · " + cur.tags.slice(0, 3).map(NX.esc).join(", ") : ""}</p>
            <div class="rc-acts"><button class="btn primary" data-a="cook">Start cooking</button><button class="btn" data-a="fav" aria-pressed="${isFav(cur.id)}">${NX.icon(isFav(cur.id) ? "star" : "starline", 16)} ${isFav(cur.id) ? "Saved" : "Save"}</button><button class="btn" data-a="shop">Add to Reminders</button><select class="s-sel rc-plan" aria-label="Plan it for a day"><option value="">Plan it for...</option>${DAYS7.map((d) => `<option value="${d}">${d}</option>`).join("")}</select>${cur.video ? `<button class="btn" data-a="video">Watch how</button>` : ""}</div></div></div>
          <div class="rc-cols"><section><h3>Ingredients <small>${cur.ing.length}</small></h3><ul class="rc-ing">${cur.ing.map(([a, n], i) => `<li><label><input type="checkbox" data-i="${i}" ${have.includes(i) ? "checked" : ""}><span><b>${NX.esc(n)}</b>${a ? ` <small>${NX.esc(a)}</small>` : ""}</span></label></li>`).join("")}</ul></section>
          <section><h3>Steps <small>${cur.steps.length}</small></h3><ol class="rc-steps">${cur.steps.map((s) => `<li>${NX.esc(s)}</li>`).join("")}</ol>${cur.source ? `<button class="btn sm" data-a="src">Where it's from</button>` : ""}</section></div></article>`;
        box.scrollTop = 0;
        box.querySelector("[data-a=back]").onclick = () => (chip === "week" ? week() : grid());
        box.querySelectorAll("[data-i]").forEach((c) => (c.onchange = () => NX.setData("recipes-have:" + cur.id, [...box.querySelectorAll("[data-i]:checked")].map((x) => +x.dataset.i))));
        box.querySelector("[data-a=fav]").onclick = () => { let F = favs(); if (isFav(cur.id)) F = F.filter((f) => f.id !== cur.id); else F.unshift({ id: cur.id, name: cur.name, img: cur.img }); NX.setData("recipes-fav", F); if (chip === "fav") list = F; show(cur.id, m0()); };
        box.querySelector("[data-a=shop]").onclick = () => { const need = cur.ing.filter((x, i) => !box.querySelector(`[data-i="${i}"]`).checked); if (!need.length) { NX.toast("You have everything already."); return; } if (!NX.addReminder) return; need.forEach(([a, n]) => NX.addReminder("Buy " + n + (a ? " (" + a + ")" : ""))); NX.toast(need.length + " thing" + (need.length === 1 ? "" : "s") + " to buy " + (need.length === 1 ? "is" : "are") + " in Reminders. Check off what you have first to skip them."); };
        const vb = box.querySelector("[data-a=video]"); if (vb) vb.onclick = () => NX.open("google", { url: cur.video });
        const sb = box.querySelector("[data-a=src]"); if (sb) sb.onclick = () => NX.open("google", { url: cur.source });
        box.querySelector("[data-a=cook]").onclick = () => cook(0);
        const pl = box.querySelector(".rc-plan"); pl.onchange = () => { if (!pl.value) return; const P = plan(); P[pl.value] = { id: cur.id, name: cur.name, img: cur.img, ing: cur.ing }; NX.setData("recipes-plan", P); NX.toast(cur.name + " is planned for " + pl.value + "."); pl.value = ""; };
        last = m;
      };
      let last = null; const m0 = () => last;
      // cook mode: one big step at a time, with the arrow keys, and it can read each step out loud
      const cook = (i) => {
        step = Math.max(0, Math.min(cur.steps.length - 1, i));
        let cm = body.querySelector(".rc-cook"); if (!cm) { cm = document.createElement("div"); cm.className = "rc-cook"; cm.tabIndex = -1; body.appendChild(cm); }
        cm.innerHTML = `<div class="rc-ch"><b>${NX.esc(cur.name)}</b><span>Step ${step + 1} of ${cur.steps.length}</span><button class="wv-b" data-a="say" title="Read this step out loud" aria-label="Read out loud">${NX.icon("volume", 18)}</button><button class="wv-b" data-a="x" title="Close cook mode" aria-label="Close">${NX.icon("close", 16)}</button></div>
          <div class="rc-bar"><i style="width:${(((step + 1) / cur.steps.length) * 100).toFixed(1)}%"></i></div><p class="rc-step">${NX.esc(cur.steps[step])}</p>
          <div class="rc-nav"><button class="btn" data-a="prev" ${step ? "" : "disabled"}>Back</button><button class="btn primary" data-a="next">${step === cur.steps.length - 1 ? "Done" : "Next step"}</button></div>`;
        const close = () => { try { speechSynthesis.cancel(); } catch (e) {} cm.remove(); };
        cm.querySelector("[data-a=x]").onclick = close;
        cm.querySelector("[data-a=prev]").onclick = () => cook(step - 1);
        cm.querySelector("[data-a=next]").onclick = () => { if (step === cur.steps.length - 1) { close(); NX.toast("Enjoy your " + cur.name + "!"); } else cook(step + 1); };
        cm.querySelector("[data-a=say]").onclick = (e) => NX.readAloud && NX.readAloud(cm.querySelector(".rc-step"), e.currentTarget);
        cm.onkeydown = (e) => { if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); if (step < cur.steps.length - 1) cook(step + 1); } else if (e.key === "ArrowLeft") { e.preventDefault(); cook(step - 1); } else if (e.key === "Escape") close(); };
        cm.focus({ preventScroll: true });
      };
      $(".rc-find").onsubmit = (e) => { e.preventDefault(); const q = inp.value.trim(); if (q) search(q); };
      body.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => category(b.dataset.c)));
      $("[data-a=random]").onclick = async () => { const w = off(); if (w) { NX.toast(w); return; } try { const m = (await get("random.php"))[0]; if (m) show(m.idMeal, m); } catch (e) { NX.toast("Recipes didn't load."); } };
      win.recipes = { search, category, show, cook, cur: () => cur, step: () => step, list: () => list };
      if (opts && opts.q) { inp.value = opts.q; search(opts.q); } else if (chip === "fav" && favs().length) category("fav"); else category(chip && chip !== "fav" ? chip : "Chicken");
    } };
  NX.openRecipes = (q) => { const w = NX.wins.get("recipes"); if (w && w.recipes) { NX.focus && NX.focus("recipes"); if (q) { const i = w.el.querySelector(".rc-find input"); if (i) i.value = q; w.recipes.search(q); } return; } NX.open("recipes", q ? { q } : undefined); };
  // Start: "recipe for pancakes", "recipes with chicken", "what can I cook with rice"
  if (NX.parseQuick49) {
    const p0 = NX.parseQuick49, q0 = NX.quick49, l0 = NX.quick49Label;
    NX.parseQuick49 = (q) => { const m = String(q || "").trim().match(/^(?:recipes?|how to (?:make|cook)|what can i (?:make|cook) with)\s+(?:for|with|of)?\s*(.{2,40}?)\??$/i); if (m && m[1].trim()) return { kind: "recipe", q: m[1].trim() }; return p0(q); };
    NX.quick49 = (r) => (r && r.kind === "recipe" ? NX.openRecipes(r.q) : q0(r));
    NX.quick49Label = (r) => (r && r.kind === "recipe" ? ['Find recipes for "' + r.q + '"', "Nebulux Recipes", "recipes"] : l0(r));
  }
})();

// ---------- Nebulux Podcasts: search and follow free podcasts (Apple's free podcast directory), with a player that remembers where you stopped ----------
(function () {
  const IT = "https://itunes.apple.com/";
  const GENRES = [["top", "Top", 0], ["news", "News", 1489], ["comedy", "Comedy", 1303], ["science", "Science", 1533], ["edu", "Education", 1304], ["kids", "Kids and Family", 1305], ["tech", "Technology", 1318], ["history", "History", 1487], ["sports", "Sports", 1545], ["music", "Music", 1310], ["business", "Business", 1321], ["health", "Health", 1512]];
  const j = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error("Podcasts didn't load."); return r.json(); };
  const big = (u) => String(u || "").replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, "/300x300bb.$2");
  // the top charts first; some browsers aren't let in there, so then a search of that kind of show
  NX.podTop = async (genre) => {
    try { return await top0(genre); } catch (e) {
      const G = GENRES.find((g) => g[2] === genre), d = await j(IT + "search?media=podcast&entity=podcast&limit=30&term=" + encodeURIComponent(G && genre ? G[1].replace(" and ", " ") : "podcast") + (genre ? "&genreId=" + genre : ""));
      return (d.results || []).map((r) => ({ id: r.collectionId, name: r.collectionName, by: r.artistName || "", img: r.artworkUrl600 || r.artworkUrl100 || "" }));
    }
  };
  const top0 = async (genre) => { const d = await j(IT + "us/rss/toppodcasts/limit=30" + (genre ? "/genre=" + genre : "") + "/json"); return ((d.feed && d.feed.entry) || []).map((e) => ({ id: +e.id.attributes["im:id"], name: e["im:name"].label, by: (e["im:artist"] || {}).label || "", img: big(((e["im:image"] || []).slice(-1)[0] || {}).label) })); };
  NX.podSearch = async (q) => { const d = await j(IT + "search?media=podcast&entity=podcast&limit=30&term=" + encodeURIComponent(q)); return (d.results || []).map((r) => ({ id: r.collectionId, name: r.collectionName, by: r.artistName || "", img: r.artworkUrl600 || r.artworkUrl100 || "" })); };
  NX.podEpisodes = async (id) => {
    const d = await j(IT + "lookup?media=podcast&entity=podcastEpisode&limit=60&id=" + encodeURIComponent(id)), R = d.results || [], show = R.find((r) => r.wrapperType === "track" || r.kind === "podcast") || {};
    return { show: { id: show.collectionId || +id, name: show.collectionName || "", by: show.artistName || "", img: show.artworkUrl600 || show.artworkUrl100 || "", genre: show.primaryGenreName || "" },
      eps: R.filter((r) => r.wrapperType === "podcastEpisode" && r.episodeUrl).map((r) => ({ id: String(r.trackId), title: r.trackName || "", date: r.releaseDate || "", ms: r.trackTimeMillis || 0, url: r.episodeUrl, desc: String(r.description || r.shortDescription || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim().slice(0, 600) })) };
  };
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
  const len = (ms) => { const m = Math.round(ms / 60000); return m >= 60 ? Math.floor(m / 60) + " hr " + (m % 60 ? (m % 60) + " min" : "") : m + " min"; };

  NX.apps.podcasts = { name: "Nebulux Podcasts", icon: "podcasts", builtIn: true, category: "Music", rating: "4.7", size: "1 MB", w: 1000, h: 680, minW: 360, minH: 480,
    desc: "Listen to free podcasts: the top shows, news, comedy, science and more. Follow the ones you like, and the player remembers where you stopped, with skip back 15, skip ahead 30 and faster speeds.",
    open(body, win) {
      body.classList.add("pod");
      let tab = NX.data("pod-subs", []).length ? "lib" : "top", list = [], show = null, eps = [], now = null, audio = null;
      body.innerHTML = `<div class="pc-top"><form class="rc-find pc-find"><span>${NX.icon("search", 16)}</span><input placeholder="Search podcasts" aria-label="Search podcasts"></form></div>
        <div class="rd-chips rc-chips pc-chips"><button class="tr-chip" data-g="lib">Following</button>${GENRES.map(([k, n]) => `<button class="tr-chip" data-g="${k}">${n}</button>`).join("")}</div>
        <div class="pc-body"></div>
        <div class="pc-player" hidden><img alt=""><div class="pc-pi"><b></b><small></small><div class="pc-seek"><span class="pc-t0">0:00</span><input type="range" min="0" max="1000" value="0" aria-label="Where in the episode"><span class="pc-t1">0:00</span></div></div>
          <div class="pc-ctl"><button class="wv-b" data-p="back" title="Back 15 seconds" aria-label="Back 15 seconds">-15</button><button class="pc-play" data-p="play" aria-label="Play">${NX.icon("play", 22)}</button><button class="wv-b" data-p="fwd" title="Ahead 30 seconds" aria-label="Ahead 30 seconds">+30</button><button class="wv-b pc-sp" data-p="speed" title="Speed" aria-label="Speed">1x</button></div></div>`;
      const $ = (s) => body.querySelector(s), box = $(".pc-body"), inp = $(".pc-find input"), bar = $(".pc-player"), seek = $(".pc-seek input");
      const subs = () => NX.data("pod-subs", []), isSub = (id) => subs().some((s) => s.id === +id);
      const pos = () => NX.data("pod-pos", {}), played = () => NX.data("pod-done", {});
      const off = () => (NX.netOK && !NX.netOK() ? NX.netWhy() : "");
      const grid = (head) => {
        body.querySelectorAll("[data-g]").forEach((b) => b.classList.toggle("on", b.dataset.g === tab));
        box.innerHTML = `<h3 class="rc-h">${NX.esc(head)}</h3>` + (list.length ? `<div class="rc-grid pc-grid">${list.map((s) => `<button class="rc-card" data-id="${s.id}"><img src="${NX.esc(s.img)}" alt="" loading="lazy"><b>${NX.esc(s.name)}</b><small>${NX.esc(s.by)}</small></button>`).join("")}</div>`
          : `<p class="tr-none">${tab === "lib" ? "You aren't following any podcasts yet. Find one you like and press Follow." : "No podcasts found. Try another word."}</p>`);
        box.querySelectorAll(".rc-card").forEach((b) => (b.onclick = () => openShow(b.dataset.id)));
        box.scrollTop = 0;
      };
      const load = async (head, fn) => { const w = off(); if (w) { box.innerHTML = `<p class="tr-off">${NX.esc(w)}</p>`; return; } box.innerHTML = `<p class="tr-none">Finding podcasts...</p>`; try { list = await fn(); grid(head); } catch (e) { box.innerHTML = `<p class="tr-off">Podcasts didn't load. Check the internet and try again.</p>`; } };
      const genre = (k) => { tab = k; NX.setData("pod-tab", k); if (k === "lib") { list = subs(); grid("Following"); return; } const g = GENRES.find((x) => x[0] === k) || GENRES[0]; load(g[0] === "top" ? "Top podcasts" : "Top in " + g[1], () => NX.podTop(g[2])); };
      const search = (q) => { tab = null; load('Podcasts for "' + q + '"', () => NX.podSearch(q)); };
      const epRow = (e) => { const p = pos()[e.id], d = played()[e.id], left = p && e.ms ? Math.max(0, e.ms / 1000 - p) : 0;
        return `<div class="pc-ep${now && now.id === e.id ? " on" : ""}${d ? " done" : ""}" data-e="${e.id}"><button class="pc-epp" aria-label="Play ${NX.esc(e.title)}">${NX.icon(now && now.id === e.id && audio && !audio.paused ? "pause" : "play", 18)}</button><div><small>${e.date ? new Date(e.date).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) : ""}</small><b>${NX.esc(e.title)}</b><p>${NX.esc(e.desc)}</p><small class="pc-len">${d ? "Played" : left ? fmt(left) + " left" : e.ms ? len(e.ms) : ""}</small></div></div>`; };
      const drawShow = () => {
        box.innerHTML = `<button class="btn sm rc-back" data-a="back">${NX.icon("back", 14)} Back</button><div class="pc-show"><img src="${NX.esc(show.img)}" alt=""><div><h2>${NX.esc(show.name)}</h2><p class="rc-meta">${NX.esc([show.by, show.genre].filter(Boolean).join(" · "))}</p><button class="btn ${isSub(show.id) ? "" : "primary"}" data-a="sub">${isSub(show.id) ? "Following" : "Follow"}</button></div></div>
          <div class="pc-eps">${eps.length ? eps.map(epRow).join("") : `<p class="tr-none">No episodes to play.</p>`}</div>`;
        box.querySelector("[data-a=back]").onclick = () => (tab === "lib" ? genre("lib") : grid(box.dataset.head || "Podcasts"));
        box.querySelector("[data-a=sub]").onclick = () => { let S = subs(); if (isSub(show.id)) S = S.filter((s) => s.id !== +show.id); else S.unshift({ id: +show.id, name: show.name, by: show.by, img: show.img }); NX.setData("pod-subs", S); drawShow(); };
        box.querySelectorAll("[data-e]").forEach((r) => (r.querySelector(".pc-epp").onclick = () => { const e = eps.find((x) => x.id === r.dataset.e); if (now && now.id === e.id) toggle(); else play(e); }));
      };
      const openShow = async (id) => {
        const w = off(); if (w) { NX.toast(w); return; }
        box.dataset.head = (box.querySelector(".rc-h") || {}).textContent || "";
        box.innerHTML = `<p class="tr-none">Loading episodes...</p>`;
        try { const r = await NX.podEpisodes(id); show = r.show; if (!show.img) { const l = list.find((s) => s.id === +id); if (l) Object.assign(show, { name: show.name || l.name, img: l.img, by: show.by || l.by }); } eps = r.eps; drawShow(); box.scrollTop = 0; }
        catch (e) { box.innerHTML = `<p class="tr-off">That podcast didn't load. Check the internet and try again.</p>`; }
      };
      // the player
      let saveT = 0;
      const keepPos = () => { if (!now || !audio) return; const P = pos(); P[now.id] = Math.floor(audio.currentTime); const k = Object.keys(P); if (k.length > 200) delete P[k[0]]; NX.setData("pod-pos", P); };
      const drawBar = () => {
        if (!now) { bar.hidden = true; return; } bar.hidden = false;
        bar.querySelector("img").src = now.img || ""; bar.querySelector("b").textContent = now.title; bar.querySelector("small").textContent = now.show;
        $(".pc-play").innerHTML = NX.icon(audio && !audio.paused ? "pause" : "play", 22); $(".pc-play").setAttribute("aria-label", audio && !audio.paused ? "Pause" : "Play");
        box.querySelectorAll("[data-e]").forEach((r) => { const on = r.dataset.e === now.id; r.classList.toggle("on", on); r.querySelector(".pc-epp").innerHTML = NX.icon(on && audio && !audio.paused ? "pause" : "play", 18); });
      };
      const tick = () => { if (!audio || !now) return; const d = audio.duration || now.ms / 1000 || 0; $(".pc-t0").textContent = fmt(audio.currentTime); $(".pc-t1").textContent = d ? "-" + fmt(d - audio.currentTime) : ""; if (d && !seek.matches(":active")) seek.value = Math.round((audio.currentTime / d) * 1000); if (Date.now() - saveT > 5000) { saveT = Date.now(); keepPos(); } };
      const play = (e, sh) => {
        sh = sh || show; $("[data-p=play]").onclick = toggle;
        keepPos();
        if (!audio) { audio = new Audio(); audio.preload = "auto"; audio.ontimeupdate = tick; audio.onplay = audio.onpause = () => { drawBar(); if (audio.paused) keepPos(); };
          audio.onended = () => { const D = played(); D[now.id] = 1; NX.setData("pod-done", D); const P = pos(); delete P[now.id]; NX.setData("pod-pos", P); drawBar(); if (show) drawShow(); };
          audio.onerror = () => { if (now) NX.toast("That episode can't play right now."); }; }
        now = { id: e.id, title: e.title, show: sh ? sh.name : "", img: sh ? sh.img : "", ms: e.ms };
        audio.src = e.url; audio.playbackRate = +NX.data("pod-speed", 1) || 1;
        const at = pos()[e.id]; if (at) audio.addEventListener("loadedmetadata", () => { try { audio.currentTime = at; } catch (x) {} }, { once: true });
        audio.play().catch(() => {}); NX.setData("pod-last", { e, show: sh ? { id: sh.id, name: sh.name, img: sh.img, by: sh.by } : null });
        if ("mediaSession" in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: now.title, artist: now.show, artwork: now.img ? [{ src: now.img, sizes: "300x300" }] : [] }); navigator.mediaSession.setActionHandler("pause", () => audio.pause()); navigator.mediaSession.setActionHandler("play", () => audio.play()); navigator.mediaSession.setActionHandler("seekbackward", () => skip(-15)); navigator.mediaSession.setActionHandler("seekforward", () => skip(30)); } catch (x) { /* older browser */ } }
        if (!NX.nowPlaying || !NX.nowPlaying.pod) { const prev = NX.nowPlaying; const np = () => (now && audio ? { name: now.title, app: "Nebulux Podcasts", icon: "podcasts", playing: !audio.paused, toggle: () => toggle(), next: () => skip(30) } : prev ? prev() : null); np.pod = true; np.prev = prev; NX.nowPlaying = np; }
        drawBar();
      };
      const toggle = () => { if (!audio || !now) return; if (audio.paused) audio.play().catch(() => {}); else audio.pause(); };
      const skip = (s) => { if (!audio) return; audio.currentTime = Math.max(0, Math.min((audio.duration || 1e9) - 1, audio.currentTime + s)); tick(); };
      $("[data-p=play]").onclick = toggle; $("[data-p=back]").onclick = () => skip(-15); $("[data-p=fwd]").onclick = () => skip(30);
      const SP = [1, 1.25, 1.5, 1.75, 2, 0.75], sb = $("[data-p=speed]"); sb.textContent = (+NX.data("pod-speed", 1) || 1) + "x";
      sb.onclick = () => { const c = +NX.data("pod-speed", 1) || 1, n = SP[(SP.indexOf(c) + 1) % SP.length]; NX.setData("pod-speed", n); sb.textContent = n + "x"; if (audio) audio.playbackRate = n; };
      seek.oninput = () => { if (!audio) return; const d = audio.duration || 0; if (d) { audio.currentTime = (seek.value / 1000) * d; tick(); } };
      body.addEventListener("keydown", (e) => { if (e.target.closest("input,textarea")) return; if (e.key === " " && now) { e.preventDefault(); toggle(); } else if (e.key === "ArrowLeft" && now) skip(-15); else if (e.key === "ArrowRight" && now) skip(30); });
      $(".pc-find").onsubmit = (e) => { e.preventDefault(); const q = inp.value.trim(); if (q) search(q); };
      body.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => genre(b.dataset.g)));
      win.onclose = () => { keepPos(); if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); } now = null; if (NX.nowPlaying && NX.nowPlaying.pod) NX.nowPlaying = NX.nowPlaying.prev; };
      win.podcasts = { search, genre, openShow, play: (i) => play(eps[i || 0]), toggle, skip, audio: () => audio, now: () => now, eps: () => eps, show: () => show, keepPos };
      // what you were listening to last time waits in the player (press play to go on)
      const L = NX.data("pod-last", null); if (L && L.e && L.show) { now = { id: L.e.id, title: L.e.title, show: L.show.name, img: L.show.img, ms: L.e.ms }; const st = () => { now = null; play(L.e, L.show); }; drawBar(); $("[data-p=play]").onclick = () => { $("[data-p=play]").onclick = toggle; st(); }; const P = pos()[L.e.id]; if (P) { $(".pc-t0").textContent = fmt(P); if (L.e.ms) { $(".pc-t1").textContent = "-" + fmt(L.e.ms / 1000 - P); seek.value = Math.round((P / (L.e.ms / 1000)) * 1000); } } }
      genre(tab === "lib" ? "lib" : NX.data("pod-tab", "top") === "lib" ? "top" : NX.data("pod-tab", "top"));
    } };
})();

// ---------- Start: "podcast about space", "podcasts history" opens Nebulux Podcasts with the answers ----------
(function () {
  if (!NX.parseQuick49) return;
  const p0 = NX.parseQuick49, q0 = NX.quick49, l0 = NX.quick49Label;
  NX.parseQuick49 = (q) => { const m = String(q || "").trim().match(/^podcasts?\s+(?:about|on|for)?\s*(.{2,40})$/i); if (m && m[1].trim()) return { kind: "podcast", q: m[1].trim() }; return p0(q); };
  NX.quick49 = (r) => {
    if (!r || r.kind !== "podcast") return q0(r);
    const w = NX.wins.get("podcasts");
    if (w && w.podcasts) { NX.focus && NX.focus("podcasts"); const i = w.el.querySelector(".pc-find input"); if (i) i.value = r.q; w.podcasts.search(r.q); return; }
    NX.open("podcasts"); setTimeout(() => { const v = NX.wins.get("podcasts"); if (v && v.podcasts) { const i = v.el.querySelector(".pc-find input"); if (i) i.value = r.q; v.podcasts.search(r.q); } }, 60);
  };
  NX.quick49Label = (r) => (r && r.kind === "podcast" ? ['Find podcasts about "' + r.q + '"', "Nebulux Podcasts", "podcasts"] : l0(r));
})();

// ---------- Nebulux Space: rocket launches with live countdowns, the moon tonight, and NASA's pictures ----------
(function () {
  const SYN = 29.530588853, NEW0 = Date.UTC(2000, 0, 6, 18, 14) / 864e5;
  // the moon worked out on this computer (no internet): how old this moon is, how much is lit, and its name
  NX.moonPhase = (d) => {
    const days = (d ? new Date(d) : new Date()).getTime() / 864e5, age = (((days - NEW0) % SYN) + SYN) % SYN, f = age / SYN, lit = (1 - Math.cos(2 * Math.PI * f)) / 2;
    const N = [[1.85, "New Moon"], [5.54, "Waxing Crescent"], [9.23, "First Quarter"], [12.92, "Waxing Gibbous"], [16.61, "Full Moon"], [20.3, "Waning Gibbous"], [23.99, "Last Quarter"], [27.68, "Waning Crescent"], [99, "New Moon"]];
    return { age, f, lit, name: N.find(([a]) => age < a)[1], toFull: (((SYN / 2 - age) % SYN) + SYN) % SYN, toNew: SYN - age };
  };
  NX.moonSVG = (f, size) => {
    const r = 45, c = 50, k = Math.cos(2 * Math.PI * f), rx = Math.abs(k) * r, cres = k > 0, wax = f < 0.5;
    const d = wax ? `M${c} ${c - r}A${r} ${r} 0 0 1 ${c} ${c + r}A${rx.toFixed(2)} ${r} 0 0 ${cres ? 0 : 1} ${c} ${c - r}Z` : `M${c} ${c - r}A${r} ${r} 0 0 0 ${c} ${c + r}A${rx.toFixed(2)} ${r} 0 0 ${cres ? 1 : 0} ${c} ${c - r}Z`;
    return `<svg class="sp-moon" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><defs><radialGradient id="spm" cx="40%" cy="38%"><stop offset="0" stop-color="#fdfcf5"/><stop offset="1" stop-color="#cfcab8"/></radialGradient></defs><circle cx="50" cy="50" r="45" fill="#2a2838"/><path d="${d}" fill="url(#spm)"/><g fill="#000" opacity=".08"><circle cx="38" cy="36" r="7"/><circle cx="60" cy="58" r="9"/><circle cx="44" cy="66" r="5"/><circle cx="66" cy="34" r="4"/></g></svg>`;
  };
  const LL = "https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=20&mode=list";
  // the launch list is free but only a few times an hour, so it's kept for 30 minutes
  NX.spaceLaunches = async (force) => {
    const C = NX.get("space-launches", null); if (!force && C && Date.now() - C.t < 30 * 60e3 && C.list.length) return C.list;
    try { const r = await fetch(LL); if (!r.ok) throw 0; const j = await r.json(); const list = (j.results || []).map((x) => ({ id: x.id, name: x.name, mission: x.mission || "", who: x.lsp_name || "", where: x.location || "", pad: x.pad || "", net: x.net, status: (x.status && x.status.abbrev) || "", statusName: (x.status && x.status.name) || "", img: x.image || "", exact: !!(x.net_precision && /MIN|SEC/.test(x.net_precision.abbrev || "")) })); NX.set("space-launches", { t: Date.now(), list }); return list; }
    catch (e) { if (C && C.list) return C.list; throw e; }
  };
  NX.spaceCount = (ms) => { const past = ms < 0; ms = Math.abs(ms); const s = Math.floor(ms / 1000), dd = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, p = (n) => String(n).padStart(2, "0"); return (past ? "T+ " : "T- ") + (dd ? dd + "d " : "") + p(h) + ":" + p(m) + ":" + p(x); };
  const PICS = ["Nebula", "Galaxy", "Saturn", "Mars", "Earth", "Moon", "Jupiter", "Astronaut", "Aurora", "Hubble"];

  NX.apps.space = { name: "Nebulux Space", icon: "space", builtIn: true, category: "Education", rating: "4.9", size: "1 MB", w: 1000, h: 680, minW: 360, minH: 480,
    desc: "Space, live: upcoming rocket launches from around the world with countdowns to the second, the moon tonight and its next full moon, and thousands of pictures from NASA you can make your background.",
    open(body, win) {
      body.classList.add("spc");
      let tab = NX.data("space-tab", "launch"), launches = [], pics = [], picQ = "Nebula";
      body.innerHTML = `<div class="sp-tabs"><button data-t="launch">Launches</button><button data-t="moon">Moon</button><button data-t="pics">NASA pictures</button></div><div class="sp-body"></div>`;
      const $ = (s) => body.querySelector(s), box = $(".sp-body");
      const off = () => (NX.netOK && !NX.netOK() ? NX.netWhy() : "");
      const fmtDay = (d) => d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
      const drawLaunches = () => {
        if (!launches.length) return;
        const now = Date.now();
        box.innerHTML = `<div class="sp-head"><h2>Upcoming launches</h2><button class="wv-b" data-a="reload" title="Refresh" aria-label="Refresh">${NX.icon("reload", 18)}</button></div><div class="sp-list">${launches.filter((l) => new Date(l.net).getTime() > now - 3 * 3600e3).map((l, i) => { const t = new Date(l.net);
          return `<div class="sp-l${i === 0 ? " next" : ""}" data-l="${NX.esc(l.id)}">${l.img ? `<img src="${NX.esc(l.img)}" alt="" loading="lazy">` : `<span class="sp-noimg">${NX.icon("space", 34)}</span>`}<div class="sp-li"><b>${NX.esc(l.name)}</b><small>${NX.esc([l.who, l.where].filter(Boolean).join(" · "))}</small><small>${fmtDay(t)}, ${l.exact ? NX.fmtTime ? NX.fmtTime(t) : t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "time not set yet"}</small></div>
            <div class="sp-lr"><span class="sp-cd" data-net="${t.getTime()}">${NX.spaceCount(t.getTime() - now)}</span><em class="sp-st s-${NX.esc(l.status.toLowerCase())}" title="${NX.esc(l.statusName)}">${NX.esc(l.status === "Go" ? "Go for launch" : l.status === "TBD" ? "Date not final" : l.status === "TBC" ? "To be confirmed" : l.statusName || l.status)}</em>${l.exact && t.getTime() > now + 20 * 60e3 ? `<button class="btn sm" data-rem="${NX.esc(l.id)}">Remind me</button>` : ""}</div></div>`; }).join("") || `<p class="tr-none">No launches coming up.</p>`}</div><p class="sp-src">Launch times from The Space Devs, updated every 30 minutes.</p>`;
        box.querySelector("[data-a=reload]").onclick = () => loadLaunches(true);
        box.querySelectorAll("[data-rem]").forEach((b) => (b.onclick = () => { const l = launches.find((x) => x.id === b.dataset.rem); if (!l || !NX.addReminder) return; const at = new Date(new Date(l.net).getTime() - 15 * 60e3); NX.addReminder("Launch: " + l.name, at); b.disabled = true; b.textContent = "Reminder set"; NX.toast("Reminders will tell you 15 minutes before " + l.name + "."); }));
      };
      const loadLaunches = async (force) => {
        const w = off(); if (w && !NX.get("space-launches", null)) { box.innerHTML = `<p class="tr-off">${NX.esc(w)}</p>`; return; }
        if (!launches.length) box.innerHTML = `<p class="tr-none">Finding launches...</p>`;
        try { launches = await NX.spaceLaunches(force); if (tab === "launch") drawLaunches(); } catch (e) { if (tab === "launch") box.innerHTML = `<p class="tr-off">Launches didn't load. Check the internet and try again in a few minutes.</p>`; }
      };
      const drawMoon = () => {
        const M = NX.moonPhase(), now = new Date(), add = (n) => new Date(now.getTime() + n * 864e5);
        const week = [...Array(8)].map((_, i) => { const d = add(i), m = NX.moonPhase(d); return `<div class="sp-wd"><small>${i ? d.toLocaleDateString([], { weekday: "short" }) : "Today"}</small>${NX.moonSVG(m.f, 40)}<small>${Math.round(m.lit * 100)}%</small></div>`; }).join("");
        box.innerHTML = `<div class="sp-moonbox">${NX.moonSVG(M.f, 220)}<div><h2>${M.name}</h2><p class="sp-lit">${Math.round(M.lit * 100)}% lit</p>
          <div class="sp-facts"><div><small>Next full moon</small><b>${M.toFull < 0.6 ? "Tonight" : fmtDay(add(M.toFull))}</b></div><div><small>Next new moon</small><b>${M.toNew < 0.6 ? "Tonight" : fmtDay(add(M.toNew))}</b></div><div><small>This moon is</small><b>${Math.floor(M.age)} days old</b></div></div></div></div>
          <h3>The next week</h3><div class="sp-week">${week}</div><p class="sp-src">Worked out on this computer, so it works without the internet.</p>`;
      };
      const drawPics = () => {
        box.innerHTML = `<div class="sp-head"><form class="rc-find sp-find"><span>${NX.icon("search", 16)}</span><input placeholder="Search NASA's pictures" aria-label="Search NASA's pictures" value="${NX.esc(picQ)}"></form></div><div class="rd-chips rc-chips">${PICS.map((p) => `<button class="tr-chip${p === picQ ? " on" : ""}" data-p="${p}">${p}</button>`).join("")}</div><div class="sp-pics"><p class="tr-none">Finding pictures...</p></div>`;
        const grid = box.querySelector(".sp-pics");
        box.querySelector(".sp-find").onsubmit = (e) => { e.preventDefault(); const q = box.querySelector(".sp-find input").value.trim(); if (q) { picQ = q; drawPics(); } };
        box.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { picQ = b.dataset.p; drawPics(); }));
        const w = off(); if (w) { grid.innerHTML = `<p class="tr-off">${NX.esc(w)}</p>`; return; }
        fetch("https://images-api.nasa.gov/search?media_type=image&page_size=40&q=" + encodeURIComponent(picQ)).then((r) => r.json()).then((j) => {
          pics = ((j.collection && j.collection.items) || []).map((it) => { const d = (it.data || [])[0] || {}, l = (it.links || []).find((x) => x.rel === "preview") || (it.links || [])[0] || {}; return { id: d.nasa_id, title: d.title || "", desc: String(d.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), date: d.date_created || "", thumb: l.href || "" }; }).filter((p) => p.thumb);
          grid.innerHTML = pics.length ? `<div class="sp-grid">${pics.map((p, i) => `<button class="sp-pic" data-i="${i}" title="${NX.esc(p.title)}"><img src="${NX.esc(p.thumb)}" alt="${NX.esc(p.title)}" loading="lazy"></button>`).join("")}</div>` : `<p class="tr-none">No pictures found. Try galaxy, Mars or astronaut.</p>`;
          grid.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => big(+b.dataset.i)));
        }).catch(() => { grid.innerHTML = `<p class="tr-off">NASA's pictures didn't load. Check the internet and try again.</p>`; });
      };
      const big = (i) => {
        const p = pics[i]; if (!p) return; const src = p.thumb.replace(/~thumb\.jpg$/, "~medium.jpg");
        const v = document.createElement("div"); v.className = "sp-view";
        v.innerHTML = `<div class="sp-vc"><img src="${NX.esc(src)}" alt="${NX.esc(p.title)}"><div class="sp-vt"><b>${NX.esc(p.title)}</b><small>${p.date ? new Date(p.date).getFullYear() + " · " : ""}NASA</small><p>${NX.esc(p.desc.slice(0, 700))}</p><div class="hb-fb"><button class="btn" data-a="wall">Make it my background</button><span></span><button class="btn" data-a="x">Close</button></div></div></div>`;
        body.appendChild(v);
        const close = () => v.remove(); v.querySelector("[data-a=x]").onclick = close; v.onclick = (e) => { if (e.target === v) close(); };
        v.querySelector("[data-a=wall]").onclick = async () => { try { const blob = await (await fetch(p.thumb.replace(/~thumb\.jpg$/, "~large.jpg"))).blob(); const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); NX.setData("wall-custom", url); NX.setPref("wallpaper", "custom"); NX.toast("That NASA picture is your background."); close(); } catch (e) { NX.toast("That picture couldn't be set as the background."); } };
      };
      const show = (t) => { tab = t; NX.setData("space-tab", t); body.querySelectorAll("[data-t]").forEach((b) => b.classList.toggle("on", b.dataset.t === t)); box.scrollTop = 0; if (t === "launch") { if (launches.length) drawLaunches(); else loadLaunches(); } if (t === "moon") drawMoon(); if (t === "pics") drawPics(); };
      body.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => show(b.dataset.t)));
      // the countdowns tick every second
      const tk = setInterval(() => { if (!body.isConnected) return clearInterval(tk); const now = Date.now(); box.querySelectorAll(".sp-cd").forEach((el) => (el.textContent = NX.spaceCount(+el.dataset.net - now))); }, 1000);
      win.space = { show, launches: () => launches, pics: () => pics, big, loadLaunches };
      show(tab);
    } };
})();

// ---------- Nebulux Piano: play with the mouse, a finger or the keyboard; four sounds, record and play back, and learn songs one key at a time ----------
(function () {
  // two octaves from C4; the computer keys follow the usual piano-app layout
  const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const KEYS = "awsedftgyhujkolp;']".split(""); // C4 .. F#5
  const keyName = (i) => NOTES[i % 12] + (4 + Math.floor(i / 12));
  NX.pianoFreq = (i) => 261.6256 * Math.pow(2, i / 12); // i = half steps above middle C
  const SOUNDS = { piano: "Piano", organ: "Organ", synth: "Synth", bells: "Bells" };
  // songs everyone knows, all old enough to be free for anyone: [name, notes as half steps above middle C]
  NX.pianoSongs = [
    ["Twinkle, Twinkle, Little Star", [0, 0, 7, 7, 9, 9, 7, 5, 5, 4, 4, 2, 2, 0, 7, 7, 5, 5, 4, 4, 2, 7, 7, 5, 5, 4, 4, 2, 0, 0, 7, 7, 9, 9, 7, 5, 5, 4, 4, 2, 2, 0]],
    ["Mary Had a Little Lamb", [4, 2, 0, 2, 4, 4, 4, 2, 2, 2, 4, 7, 7, 4, 2, 0, 2, 4, 4, 4, 4, 2, 2, 4, 2, 0]],
    ["Ode to Joy", [4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 4, 2, 2, 4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 2, 0, 0]],
    ["Jingle Bells", [4, 4, 4, 4, 4, 4, 4, 7, 0, 2, 4, 5, 5, 5, 5, 5, 4, 4, 4, 4, 2, 2, 4, 2, 7]],
    ["Happy Birthday", [0, 0, 2, 0, 5, 4, 0, 0, 2, 0, 7, 5, 0, 0, 12, 9, 5, 4, 2, 10, 10, 9, 5, 7, 5]],
    ["Row, Row, Row Your Boat", [0, 0, 0, 2, 4, 4, 2, 4, 5, 7, 12, 12, 12, 7, 7, 7, 4, 4, 4, 0, 0, 0, 7, 5, 4, 2, 0]]
  ];
  let ctx = null, master = null;
  const ac = () => { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); } if (ctx.state === "suspended") ctx.resume(); return ctx; };
  // one note: a few oscillators and a volume shape for each sound
  NX.pianoNote = (i, sound, vol) => {
    const C = ac(); if (!C) return null; const t = C.currentTime, f = NX.pianoFreq(i), g = C.createGain(), out = C.createGain(); out.gain.value = vol == null ? 1 : vol; g.connect(out); out.connect(master);
    const osc = (type, mul, amp) => { const o = C.createOscillator(), a = C.createGain(); o.type = type; o.frequency.value = f * mul; a.gain.value = amp; o.connect(a); a.connect(g); o.start(t); return o; };
    let O = [], len = 1.6;
    if (sound === "organ") { O = [osc("sine", 1, 0.5), osc("sine", 2, 0.3), osc("sine", 3, 0.15), osc("sine", 4, 0.08)]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.02); len = 99; }
    else if (sound === "synth") { O = [osc("sawtooth", 1, 0.25), osc("square", 0.5, 0.12)]; const lp = C.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = f * 6; g.disconnect(); g.connect(lp); lp.connect(out); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.01); g.gain.setTargetAtTime(0.25, t + 0.05, 0.2); len = 99; }
    else if (sound === "bells") { O = [osc("sine", 1, 0.5), osc("sine", 2.76, 0.25), osc("sine", 5.4, 0.12)]; g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.4); len = 2.4; }
    else { O = [osc("triangle", 1, 0.55), osc("sine", 2, 0.18), osc("sine", 3, 0.06)]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6, t + 0.008); g.gain.exponentialRampToValueAtTime(0.18, t + 0.4); g.gain.exponentialRampToValueAtTime(0.001, t + len); }
    const stop = () => { const n = C.currentTime; try { g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), n); g.gain.exponentialRampToValueAtTime(0.0001, n + (sound === "bells" ? 0.8 : 0.25)); O.forEach((o) => o.stop(n + 0.9)); } catch (e) { /* already stopped */ } };
    if (len < 99) O.forEach((o) => o.stop(t + len + 0.1));
    return { stop };
  };

  NX.apps.piano = { name: "Nebulux Piano", icon: "piano", builtIn: true, category: "Music", rating: "4.8", size: "1 MB", w: 940, h: 520, minW: 360, minH: 360,
    desc: "Play the piano with the mouse, a finger or the keyboard (A to K are the white keys). Pick piano, organ, synth or bells, record what you play and play it back, or learn a song with the next key lighting up. It works without the internet.",
    open(body, win) {
      body.classList.add("pn");
      let sound = NX.data("piano-sound", "piano"), labels = NX.data("piano-labels", true), rec = null, take = NX.data("piano-take", null), learn = null, playing = [];
      const held = new Map();
      body.innerHTML = `<div class="pn-top"><div class="pn-sounds">${Object.entries(SOUNDS).map(([k, n]) => `<button class="tr-chip" data-s="${k}">${n}</button>`).join("")}</div>
          <div class="pn-acts"><button class="btn sm pn-rec" data-a="rec">Record</button><button class="btn sm" data-a="play" disabled>Play back</button><select class="s-sel pn-song" aria-label="Learn a song"><option value="">Learn a song...</option>${NX.pianoSongs.map((s, i) => `<option value="${i}">${NX.esc(s[0])}</option>`).join("")}</select><label class="pn-lab"><input type="checkbox" data-a="labels"> Key names</label><span class="pn-met"><button class="btn sm" data-a="met" title="Metronome">Metronome</button><input type="number" class="pn-bpm" min="40" max="220" step="1" aria-label="Beats per minute"><small>bpm</small></span></div></div>
        <div class="pn-msg"></div><div class="pn-wrap"><div class="pn-keys"></div></div>`;
      const $ = (s) => body.querySelector(s), keys = $(".pn-keys"), msg = $(".pn-msg");
      // 24 keys from C4; white keys in a row, black keys sit on top
      const N = 24; let wi = 0, h = "";
      for (let i = 0; i < N; i++) { const black = NOTES[i % 12].includes("#"); if (!black) wi++; h += `<button class="pn-k ${black ? "b" : "w"}" data-n="${i}" style="${black ? `left:calc(var(--ww) * ${wi} - var(--bw) / 2)` : ""}" aria-label="${keyName(i)}"><span class="pn-kn">${NOTES[i % 12].replace("#", "♯")}</span><span class="pn-kk">${(KEYS[i] || "").toUpperCase()}</span></button>`; }
      keys.innerHTML = h; keys.style.setProperty("--whites", wi);
      const el = (i) => keys.querySelector(`[data-n="${i}"]`);
      const down = (i, from) => {
        if (i < 0 || i >= N || held.has(i + ":" + from)) return; const n = NX.pianoNote(i, sound); held.set(i + ":" + from, n);
        const k = el(i); if (k) k.classList.add("on");
        if (rec) rec.notes.push([i, performance.now() - rec.t0, 0]);
        if (learn) step(i);
      };
      const up = (i, from) => {
        const n = held.get(i + ":" + from); if (!n && !held.has(i + ":" + from)) return; held.delete(i + ":" + from); if (n) n.stop();
        if (![...held.keys()].some((k) => k.startsWith(i + ":"))) { const k = el(i); if (k) k.classList.remove("on"); }
        if (rec) { const r = rec.notes.slice().reverse().find((x) => x[0] === i && !x[2]); if (r) r[2] = Math.max(60, performance.now() - rec.t0 - r[1]); }
      };
      // mouse and touch: sliding across the keys plays each one (glissando)
      let ptr = null;
      keys.addEventListener("pointerdown", (e) => { const k = e.target.closest(".pn-k"); if (!k) return; e.preventDefault(); ptr = +k.dataset.n; keys.setPointerCapture && keys.setPointerCapture(e.pointerId); down(ptr, "p"); });
      keys.addEventListener("pointermove", (e) => { if (ptr == null) return; const t = document.elementFromPoint(e.clientX, e.clientY), k = t && t.closest && t.closest(".pn-k"); if (k && +k.dataset.n !== ptr) { up(ptr, "p"); ptr = +k.dataset.n; down(ptr, "p"); } });
      const pend = () => { if (ptr != null) { up(ptr, "p"); ptr = null; } };
      keys.addEventListener("pointerup", pend); keys.addEventListener("pointercancel", pend); keys.addEventListener("lostpointercapture", pend);
      body.tabIndex = -1;
      const keyIdx = (e) => { if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("select,input")) return -1; return KEYS.indexOf(e.key.toLowerCase()); };
      body.addEventListener("keydown", (e) => { const i = keyIdx(e); if (i < 0) return; e.preventDefault(); if (!e.repeat) down(i, "k"); });
      body.addEventListener("keyup", (e) => { const i = keyIdx(e); if (i >= 0) up(i, "k"); });
      win.onblur = () => { [...held.keys()].forEach((k) => { const [i, f] = k.split(":"); up(+i, f); }); };
      // sounds and key names
      const drawSound = () => body.querySelectorAll("[data-s]").forEach((b) => b.classList.toggle("on", b.dataset.s === sound));
      body.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { sound = b.dataset.s; NX.setData("piano-sound", sound); drawSound(); body.focus({ preventScroll: true }); }));
      const lb = $("[data-a=labels]"); lb.checked = labels; body.classList.toggle("nolab", !labels); lb.onchange = () => { labels = lb.checked; NX.setData("piano-labels", labels); body.classList.toggle("nolab", !labels); };
      // record and play back
      const pb = $("[data-a=play]"), rb = $("[data-a=rec]");
      const setTake = () => { pb.disabled = !(take && take.notes && take.notes.length); };
      rb.onclick = () => {
        if (rec) { rec.notes.forEach((x) => { if (!x[2]) x[2] = 300; }); take = { notes: rec.notes, len: performance.now() - rec.t0 }; rec = null; NX.setData("piano-take", take); rb.classList.remove("on"); rb.textContent = "Record"; msg.textContent = take.notes.length ? "Recorded " + take.notes.length + " notes. Press Play back to hear it." : "Nothing was played."; setTake(); }
        else { stopPlay(); rec = { t0: performance.now(), notes: [] }; rb.classList.add("on"); rb.textContent = "Stop recording"; msg.textContent = "Recording. Play something, then press Stop recording."; }
        body.focus({ preventScroll: true });
      };
      const stopPlay = () => { playing.forEach(clearTimeout); playing = []; pb.textContent = "Play back"; keys.querySelectorAll(".pn-k.on").forEach((k) => { if (![...held.keys()].some((x) => x.startsWith(k.dataset.n + ":"))) k.classList.remove("on"); }); };
      pb.onclick = () => {
        if (playing.length) { stopPlay(); return; } if (!take) return; pb.textContent = "Stop";
        take.notes.forEach(([i, at, dur]) => { playing.push(setTimeout(() => down(i, "r"), at)); playing.push(setTimeout(() => up(i, "r"), at + dur)); });
        playing.push(setTimeout(() => { playing = []; pb.textContent = "Play back"; }, (take.len || 0) + 400));
        body.focus({ preventScroll: true });
      };
      setTake();
      // learn a song: the next key lights up; play it to go on
      const hint = () => { keys.querySelectorAll(".pn-k.next").forEach((k) => k.classList.remove("next")); if (!learn) return; const n = NX.pianoSongs[learn.s][1][learn.i]; const k = el(n); if (k) k.classList.add("next"); msg.innerHTML = `<b>${NX.esc(NX.pianoSongs[learn.s][0])}</b> · note ${learn.i + 1} of ${NX.pianoSongs[learn.s][1].length}${learn.miss ? ` · <span class="pn-miss">try the glowing key</span>` : ""}`; };
      const step = (i) => {
        const song = NX.pianoSongs[learn.s][1]; if (i !== song[learn.i]) { learn.miss = (learn.miss || 0) + 1; learn.wrong = (learn.wrong || 0) + 1; hint(); return; }
        learn.i++; learn.miss = 0;
        if (learn.i >= song.length) { const w = learn.wrong || 0; msg.innerHTML = `<b>You played ${NX.esc(NX.pianoSongs[learn.s][0])}!</b> ${w ? w + " wrong key" + (w === 1 ? "" : "s") + "." : "Every key right."} Pick it again to play once more.`; keys.querySelectorAll(".pn-k.next").forEach((k) => k.classList.remove("next")); const B = NX.data("piano-learned", {}); B[NX.pianoSongs[learn.s][0]] = Math.min(B[NX.pianoSongs[learn.s][0]] == null ? 1e9 : B[NX.pianoSongs[learn.s][0]], w); NX.setData("piano-learned", B); learn = null; $(".pn-song").value = ""; return; }
        hint();
      };
      $(".pn-song").onchange = () => { const v = $(".pn-song").value; learn = v === "" ? null : { s: +v, i: 0, wrong: 0 }; if (!learn) msg.textContent = ""; hint(); body.focus({ preventScroll: true }); };
      // the metronome: a click on every beat, a higher one on the first of each four
      let met = 0, beat = 0; const mb = $("[data-a=met]"), bpmIn = $(".pn-bpm"); bpmIn.value = NX.data("piano-bpm", 100);
      const click = (hi) => { const C = ac(); if (!C) return; const t = C.currentTime, o = C.createOscillator(), g = C.createGain(); o.frequency.value = hi ? 1600 : 1000; g.gain.setValueAtTime(0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.07); mb.classList.toggle("tick", beat % 2 === 0); };
      const metStop = () => { clearInterval(met); met = 0; mb.classList.remove("on", "tick"); mb.textContent = "Metronome"; };
      const metStart = () => { metStop(); const b = Math.max(40, Math.min(220, Math.round(+bpmIn.value || 100))); bpmIn.value = b; NX.setData("piano-bpm", b); beat = 0; const go = () => { click(beat % 4 === 0); beat++; }; go(); met = setInterval(go, 60000 / b); mb.classList.add("on"); mb.textContent = "Stop"; };
      mb.onclick = () => { if (met) metStop(); else metStart(); body.focus({ preventScroll: true }); };
      bpmIn.onchange = () => { if (met) metStart(); else { const b = Math.max(40, Math.min(220, Math.round(+bpmIn.value || 100))); bpmIn.value = b; NX.setData("piano-bpm", b); } };
      win.onclose = () => { stopPlay(); metStop(); [...held.values()].forEach((n) => n && n.stop()); held.clear(); };
      win.piano = { down, up, take: () => take, rec: () => rec, learn: () => learn, sound: () => sound, record: () => rb.click(), playBack: () => pb.click(), metronome: () => ({ on: !!met, beat }) };
      drawSound(); msg.textContent = "Play with the mouse, a finger or the keys A to K."; setTimeout(() => body.focus({ preventScroll: true }), 50);
    } };
})();

// ---------- Nebulux Trivia: ten questions, a timer, points and streaks (questions from the free Open Trivia Database) ----------
(function () {
  const CATS = [[0, "Anything"], [9, "General"], [17, "Science"], [22, "Geography"], [23, "History"], [27, "Animals"], [21, "Sports"], [11, "Movies"], [12, "Music"], [15, "Video games"], [18, "Computers"], [20, "Myths"], [25, "Art"]];
  const TIME = 20;
  // a few questions of our own, for when there's no internet
  const OWN = [["What planet is known as the Red Planet?", "Mars", ["Venus", "Jupiter", "Mercury"]], ["How many legs does a spider have?", "8", ["6", "10", "12"]], ["What is the largest ocean on Earth?", "Pacific", ["Atlantic", "Indian", "Arctic"]],
    ["What gas do plants take in from the air?", "Carbon dioxide", ["Oxygen", "Nitrogen", "Helium"]], ["How many continents are there?", "7", ["5", "6", "8"]], ["What is frozen water called?", "Ice", ["Steam", "Fog", "Dew"]],
    ["Which is the longest river in Africa?", "Nile", ["Congo", "Niger", "Zambezi"]], ["What is 9 times 7?", "63", ["56", "72", "64"]], ["Which animal is the fastest on land?", "Cheetah", ["Lion", "Horse", "Gazelle"]],
    ["What star is at the center of our solar system?", "The Sun", ["Polaris", "Sirius", "Vega"]], ["How many sides does a hexagon have?", "6", ["5", "7", "8"]], ["What do bees make?", "Honey", ["Milk", "Silk", "Wax paper"]],
    ["Which is the smallest planet in our solar system?", "Mercury", ["Mars", "Pluto", "Venus"]], ["What is the capital of Japan?", "Tokyo", ["Kyoto", "Osaka", "Seoul"]], ["How many minutes are in an hour?", "60", ["100", "30", "90"]]];
  const dec = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  NX.triviaFetch = async (cat, diff) => {
    const r = await fetch("https://opentdb.com/api.php?amount=10&encode=url3986" + (cat ? "&category=" + cat : "") + (diff && diff !== "any" ? "&difficulty=" + diff : ""));
    if (!r.ok) throw new Error("no"); const j = await r.json(); if (j.response_code !== 0 || !j.results || !j.results.length) throw new Error("no");
    return j.results.map((q) => { const right = dec(q.correct_answer), opts = q.type === "boolean" ? ["True", "False"] : shuffle([right, ...q.incorrect_answers.map(dec)]); return { q: dec(q.question), right, opts, cat: dec(q.category), diff: q.difficulty }; });
  };
  NX.triviaOwn = () => shuffle(OWN).slice(0, 10).map(([q, right, wrong]) => ({ q, right, opts: shuffle([right, ...wrong]), cat: "Nebulux questions", diff: "easy" }));
  NX.triviaPoints = (left, streak) => 100 + Math.round(Math.max(0, left) * 5) + Math.min(streak, 5) * 20; // faster answers and streaks earn more

  NX.apps.trivia = { name: "Nebulux Trivia", icon: "trivia", builtIn: true, category: "Games", rating: "4.7", size: "1 MB", w: 760, h: 620, minW: 360, minH: 480,
    desc: "Ten trivia questions at a time about science, history, animals, movies, sports and more. Answer fast for more points, keep a streak going and beat your best score. Easy, medium or hard.",
    open(body, win) {
      body.classList.add("tv");
      let cat = NX.data("trivia-cat", 0), diff = NX.data("trivia-diff", "any"), Q = [], i = 0, score = 0, right = 0, streak = 0, bestStreak = 0, left = TIME, timer = 0, answered = false, own = false;
      const $ = (s) => body.querySelector(s);
      const bestKey = () => cat + ":" + diff;
      const home = () => {
        clearInterval(timer); const B = NX.data("trivia-best", {});
        body.innerHTML = `<div class="tv-home"><div class="tv-logo">${NX.icon("trivia", 64)}</div><h2>Nebulux Trivia</h2><p>Ten questions. Answer fast for more points.</p>
          <div class="tv-l">Category</div><div class="rd-chips tv-cats">${CATS.map(([id, n]) => `<button class="tr-chip${id === cat ? " on" : ""}" data-c="${id}">${n}</button>`).join("")}</div>
          <div class="tv-l">How hard</div><div class="tv-diff">${[["any", "Any"], ["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]].map(([k, n]) => `<button class="${k === diff ? "on" : ""}" data-d="${k}">${n}</button>`).join("")}</div>
          <button class="btn primary tv-go" data-a="go">Play</button><small class="tv-best">${B[bestKey()] ? "Your best here: " + B[bestKey()].toLocaleString() + " points" : "No best score here yet"}</small></div>`;
        body.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { cat = +b.dataset.c; NX.setData("trivia-cat", cat); home(); }));
        body.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { diff = b.dataset.d; NX.setData("trivia-diff", diff); home(); }));
        $("[data-a=go]").onclick = start;
      };
      const start = async () => {
        body.innerHTML = `<div class="tv-home"><p class="tr-none">Getting questions...</p></div>`;
        own = false;
        if (NX.netOK && !NX.netOK()) { Q = NX.triviaOwn(); own = true; }
        else { try { Q = await NX.triviaFetch(cat, diff); } catch (e) { Q = NX.triviaOwn(); own = true; } }
        i = 0; score = 0; right = 0; streak = 0; bestStreak = 0; ask();
      };
      const ask = () => {
        const q = Q[i]; answered = false; left = TIME;
        body.innerHTML = `<div class="tv-play"><div class="tv-bar"><span>Question ${i + 1} of ${Q.length}</span><span class="tv-sc">${score.toLocaleString()} points</span>${streak >= 2 ? `<span class="tv-st">${streak} in a row</span>` : ""}</div>
          <div class="tv-time"><i></i></div><small class="tv-cat">${NX.esc(q.cat)}${q.diff ? " · " + q.diff : ""}${own && i === 0 ? " · no internet, so these are Nebulux's own questions" : ""}</small><h2 class="tv-q">${NX.esc(q.q)}</h2>
          <div class="tv-opts${q.opts.length === 2 ? " two" : ""}">${q.opts.map((o, k) => `<button class="tv-o" data-o="${k}"><span>${k + 1}</span>${NX.esc(o)}</button>`).join("")}</div><div class="tv-after"></div></div>`;
        body.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => pick(+b.dataset.o)));
        const bar = $(".tv-time i"); bar.style.width = "100%";
        clearInterval(timer); const t0 = Date.now();
        timer = setInterval(() => { if (!body.isConnected) return clearInterval(timer); left = TIME - (Date.now() - t0) / 1000; bar.style.width = Math.max(0, (left / TIME) * 100) + "%"; bar.classList.toggle("low", left < 5); if (left <= 0) pick(-1); }, 100);
        body.focus({ preventScroll: true });
      };
      const pick = (k) => {
        if (answered) return; answered = true; clearInterval(timer);
        const q = Q[i], ok = k >= 0 && q.opts[k] === q.right;
        body.querySelectorAll("[data-o]").forEach((b, n) => { b.disabled = true; if (q.opts[n] === q.right) b.classList.add("right"); else if (n === k) b.classList.add("wrong"); });
        let pts = 0; if (ok) { streak++; bestStreak = Math.max(bestStreak, streak); right++; pts = NX.triviaPoints(left, streak - 1); score += pts; } else streak = 0;
        $(".tv-sc").textContent = score.toLocaleString() + " points";
        $(".tv-after").innerHTML = `<p class="${ok ? "tv-good" : "tv-bad"}">${ok ? "Right! +" + pts + " points" : k < 0 ? "Time's up. It was " + NX.esc(q.right) + "." : "Not quite. It was " + NX.esc(q.right) + "."}</p><button class="btn primary" data-a="next">${i === Q.length - 1 ? "See your score" : "Next question"}</button>`;
        $("[data-a=next]").onclick = next; $("[data-a=next]").focus({ preventScroll: true });
      };
      const next = () => { if (i < Q.length - 1) { i++; ask(); } else end(); };
      const end = () => {
        clearInterval(timer); const B = NX.data("trivia-best", {}), old = B[bestKey()] || 0, isBest = !own && score > old; if (isBest) { B[bestKey()] = score; NX.setData("trivia-best", B); }
        const S = NX.data("trivia-stats", { games: 0, right: 0, asked: 0 }); S.games++; S.right += right; S.asked += Q.length; NX.setData("trivia-stats", S);
        body.innerHTML = `<div class="tv-home tv-end"><h2>${right >= 9 ? "Amazing!" : right >= 7 ? "Great job!" : right >= 4 ? "Nice try!" : "Keep practicing!"}</h2><div class="tv-big">${score.toLocaleString()}<small>points</small></div>
          <p>${right} of ${Q.length} right${bestStreak >= 2 ? " · best streak " + bestStreak : ""}</p>${isBest ? `<p class="tv-good">A new best score!</p>` : old ? `<p class="tv-best">Your best here: ${old.toLocaleString()}</p>` : ""}
          <div class="tv-endb"><button class="btn primary" data-a="again">Play again</button><button class="btn" data-a="home">Change category</button></div><small class="tv-best">${S.games} game${S.games === 1 ? "" : "s"} played, ${Math.round((S.right / Math.max(1, S.asked)) * 100)}% right overall</small></div>`;
        $("[data-a=again]").onclick = start; $("[data-a=home]").onclick = home;
      };
      body.tabIndex = -1;
      body.addEventListener("keydown", (e) => { if (!Q.length || !body.querySelector(".tv-opts")) return; const n = +e.key; if (!answered && n >= 1 && n <= Q[i].opts.length) { e.preventDefault(); pick(n - 1); } else if (answered && (e.key === "Enter" || e.key === " ") && !e.target.closest("button")) { e.preventDefault(); next(); } });
      win.onclose = () => clearInterval(timer);
      win.trivia = { start, pick, next, home, state: () => ({ i, score, right, streak, n: Q.length, own, q: Q[i] }), questions: () => Q };
      home();
    } };
})();

// ---------- Nebulux Countdowns: how many days until birthdays, trips, holidays and the last day of school ----------
(function () {
  const pad = (n) => String(n).padStart(2, "0");
  const key = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const parse = (s) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const COLORS = ["#6366f1", "#ec4899", "#f59e0b", "#22c55e", "#06b6d4", "#ef4444", "#8b5cf6"];
  // the next time it happens (a birthday comes back every year; Feb 29 falls on Feb 28 in other years)
  NX.cdNext = (ev, today) => {
    const t = day0(today ? new Date(today) : new Date()), d = parse(ev.date);
    if (!ev.yearly) return d;
    for (let y = t.getFullYear(); y <= t.getFullYear() + 1; y++) { const dim = new Date(y, d.getMonth() + 1, 0).getDate(), n = new Date(y, d.getMonth(), Math.min(d.getDate(), dim)); if (n >= t) return n; }
    return d;
  };
  NX.cdDays = (ev, today) => Math.round((NX.cdNext(ev, today) - day0(today ? new Date(today) : new Date())) / 864e5);
  NX.cdLoad = () => NX.data("countdowns", []) || [];
  const words = (n) => (n === 0 ? "Today!" : n === 1 ? "Tomorrow" : n > 0 ? n.toLocaleString() + " days" : -n === 1 ? "Yesterday" : (-n).toLocaleString() + " days ago");
  const sorted = (L, t) => L.slice().sort((a, b) => NX.cdDays(a, t) - NX.cdDays(b, t));
  // on the day, once: "Today: Mom's birthday"
  NX.cdTodayCheck = (now) => {
    if (!NX.me) return false; now = now ? new Date(now) : new Date(); const k = key(now); if (NX.data("cdn-told", "") === k) return false;
    const L = NX.cdLoad().filter((e) => NX.cdDays(e, now) === 0); if (!L.length) return false;
    NX.setData("cdn-told", k); NX.toast("Today: " + L.map((e) => e.name).join(", ") + "."); return true;
  };
  document.addEventListener("nx:signin", () => setTimeout(() => NX.cdTodayCheck(), NX.fast ? 1500 : 8000));
  setInterval(() => NX.cdTodayCheck(), 10 * 60e3);
  NX.cdHolidays = async (cc) => { const r = await fetch("https://date.nager.at/api/v3/NextPublicHolidays/" + encodeURIComponent(cc)); if (!r.ok) throw new Error("no"); const j = await r.json(); const seen = new Set(); return (j || []).filter((h) => !seen.has(h.date + h.localName) && seen.add(h.date + h.localName)).map((h) => ({ name: h.localName || h.name, en: h.name, date: h.date })); };
  const COUNTRIES = [["US", "United States"], ["CA", "Canada"], ["GB", "United Kingdom"], ["AU", "Australia"], ["IN", "India"], ["DE", "Germany"], ["FR", "France"], ["ES", "Spain"], ["IT", "Italy"], ["MX", "Mexico"], ["BR", "Brazil"], ["JP", "Japan"], ["KR", "South Korea"], ["NL", "Netherlands"], ["SE", "Sweden"], ["NZ", "New Zealand"], ["ZA", "South Africa"], ["IE", "Ireland"], ["PL", "Poland"], ["PH", "Philippines"]];

  NX.apps.countdowns = { name: "Nebulux Countdowns", icon: "countdowns", builtIn: true, category: "Productivity", rating: "4.8", size: "1 MB", w: 900, h: 640, minW: 360, minH: 460,
    desc: "Count the days to birthdays, trips, holidays and the last day of school. Birthdays come back every year, public holidays can be added with one press, and the day itself gets a note.",
    open(body, win) {
      body.classList.add("cdn");
      let L = NX.cdLoad(), editing = null, cc = NX.data("cdn-country", (String(navigator.language || "en-US").split("-")[1] || "US").toUpperCase());
      if (!COUNTRIES.some((c) => c[0] === cc)) cc = "US";
      const save = () => { NX.setData("countdowns", L); NX.deskWidgets && NX.deskWidgets(); };
      body.innerHTML = `<div class="cdn-main"><div class="cdn-top"><h2>Countdowns</h2><button class="btn" data-a="hol">Holidays</button><button class="btn primary" data-a="add">${NX.icon("plus", 16)} New countdown</button></div><div class="cdn-list"></div></div><div class="cdn-side" hidden></div>`;
      const $ = (s) => body.querySelector(s), list = $(".cdn-list"), side = $(".cdn-side");
      const draw = () => {
        const t = new Date(), S = sorted(L, t), up = S.filter((e) => NX.cdDays(e, t) >= 0), past = S.filter((e) => NX.cdDays(e, t) < 0).reverse();
        if (!L.length) { list.innerHTML = `<div class="cdn-empty">${NX.icon("countdowns", 72)}<b>Nothing to count down to yet</b><p>Add a birthday, a trip or the last day of school, or press Holidays.</p></div>`; return; }
        const card = (e, big) => { const n = NX.cdDays(e, t), d = NX.cdNext(e, t);
          return `<button class="cdn-c${big ? " big" : ""}${n === 0 ? " now" : ""}" data-id="${e.id}" style="--c:${e.color}"><span class="cdn-n">${n === 0 ? "Today!" : n < 0 ? Math.abs(n).toLocaleString() : n.toLocaleString()}</span><small class="cdn-u">${n === 0 ? "" : n === 1 ? "day to go" : n === -1 ? "day ago" : n < 0 ? "days ago" : "days to go"}</small><b>${NX.esc(e.name)}</b><small>${d.toLocaleDateString([], { weekday: "short", month: "long", day: "numeric", year: d.getFullYear() !== t.getFullYear() ? "numeric" : undefined })}${e.yearly ? " · every year" : ""}</small></button>`; };
        list.innerHTML = (up.length ? card(up[0], true) + `<div class="cdn-grid">${up.slice(1).map((e) => card(e)).join("")}</div>` : "") + (past.length ? `<h3>Already happened</h3><div class="cdn-grid past">${past.map((e) => card(e)).join("")}</div>` : "");
        list.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => form(L.find((e) => e.id === b.dataset.id))));
      };
      const form = (ev) => {
        editing = ev || null; const e = ev || { name: "", date: key(new Date(Date.now() + 7 * 864e5)), yearly: false, color: COLORS[L.length % COLORS.length] };
        side.hidden = false;
        side.innerHTML = `<h3>${ev ? "Change countdown" : "New countdown"}</h3><label class="hb-l">What is it?<input class="s-in cdn-name" maxlength="60" placeholder="Grandma's birthday" value="${NX.esc(e.name)}"></label>
          <label class="hb-l">Day<input type="date" class="s-in cdn-date" value="${NX.esc(e.date)}"></label><label class="cdn-yr"><input type="checkbox" class="cdn-yearly" ${e.yearly ? "checked" : ""}> Every year (birthdays, anniversaries)</label>
          <div class="hb-l">Color<div class="hb-cols">${COLORS.map((c) => `<button class="hb-col${c === e.color ? " on" : ""}" data-c="${c}" style="background:${c}" aria-label="Color"></button>`).join("")}</div></div>
          <div class="hb-fb">${ev ? `<button class="btn danger" data-a="del">Delete</button>` : ""}<span></span><button class="btn" data-a="x">Cancel</button><button class="btn primary" data-a="ok">${ev ? "Save" : "Add"}</button></div>`;
        const nm = side.querySelector(".cdn-name"); setTimeout(() => nm.focus(), 30);
        side.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => side.querySelectorAll("[data-c]").forEach((x) => x.classList.toggle("on", x === b))));
        side.querySelector("[data-a=x]").onclick = () => { side.hidden = true; editing = null; };
        const ok = () => { const name = nm.value.trim(), date = side.querySelector(".cdn-date").value; if (!name) { nm.focus(); return; } if (!date) { side.querySelector(".cdn-date").focus(); return; }
          const v = { name, date, yearly: side.querySelector(".cdn-yearly").checked, color: side.querySelector(".hb-col.on") ? side.querySelector(".hb-col.on").dataset.c : COLORS[0] };
          if (ev) Object.assign(ev, v); else L.push(Object.assign({ id: uid() }, v)); save(); side.hidden = true; editing = null; draw(); };
        side.querySelector("[data-a=ok]").onclick = ok; nm.onkeydown = (x) => { if (x.key === "Enter") ok(); };
        const del = side.querySelector("[data-a=del]"); if (del) del.onclick = () => { L = L.filter((x) => x !== ev); save(); side.hidden = true; editing = null; draw(); };
      };
      const holidays = async () => {
        side.hidden = false; editing = null;
        side.innerHTML = `<h3>Holidays</h3><select class="s-sel cdn-cc" aria-label="Country">${COUNTRIES.map(([k, n]) => `<option value="${k}" ${k === cc ? "selected" : ""}>${n}</option>`).join("")}</select><div class="cdn-hols"><p class="tr-none">Finding holidays...</p></div><div class="hb-fb"><span></span><button class="btn" data-a="x">Done</button></div>`;
        side.querySelector("[data-a=x]").onclick = () => (side.hidden = true);
        side.querySelector(".cdn-cc").onchange = () => { cc = side.querySelector(".cdn-cc").value; NX.setData("cdn-country", cc); holidays(); };
        const box = side.querySelector(".cdn-hols");
        if (NX.netOK && !NX.netOK()) { box.innerHTML = `<p class="tr-off">${NX.esc(NX.netWhy())}</p>`; return; }
        try { const H = (await NX.cdHolidays(cc)).slice(0, 15);
          box.innerHTML = H.map((h, i) => { const have = L.some((e) => e.name === h.name && e.date === h.date); return `<div class="cdn-h"><span><b>${NX.esc(h.name)}</b><small>${parse(h.date).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}${h.en && h.en !== h.name ? " · " + NX.esc(h.en) : ""}</small></span><button class="btn sm" data-h="${i}" ${have ? "disabled" : ""}>${have ? "Added" : "Add"}</button></div>`; }).join("") || `<p class="tr-none">No holidays found.</p>`;
          box.querySelectorAll("[data-h]").forEach((b) => (b.onclick = () => { const h = H[+b.dataset.h]; L.push({ id: uid(), name: h.name, date: h.date, yearly: false, color: COLORS[L.length % COLORS.length] }); save(); draw(); b.disabled = true; b.textContent = "Added"; }));
        } catch (e) { box.innerHTML = `<p class="tr-off">Holidays didn't load. Check the internet and try again.</p>`; }
      };
      $("[data-a=add]").onclick = () => form(null); $("[data-a=hol]").onclick = holidays;
      // a new day starts while it's open
      let dk = key(new Date()); const tk = setInterval(() => { if (!body.isConnected) return clearInterval(tk); if (key(new Date()) !== dk) { dk = key(new Date()); draw(); } }, 30000);
      win.countdowns = { draw, form, holidays, data: () => L, add: (e) => { L.push(Object.assign({ id: uid(), yearly: false, color: COLORS[L.length % COLORS.length] }, e)); save(); draw(); } };
      draw();
    } };
  // the next one on the desktop (Settings > Personalization > Desktop widgets)
  if (NX.deskWidgetKinds && NX.dwHTML) {
    NX.deskWidgetKinds.countdowns = "Countdowns"; const dw0 = NX.dwHTML;
    NX.dwHTML = (k) => { if (k !== "countdowns") return dw0(k); const t = new Date(), up = sorted(NX.cdLoad(), t).filter((e) => NX.cdDays(e, t) >= 0), e = up[0];
      return `<section class="dw dw-ev dw-cd" data-dw="countdowns"><h4>Countdowns</h4><div><i style="background:${e ? e.color : "#6366f1"}"></i><span><b>${e ? NX.esc(e.name) : "Nothing coming up"}</b><small>${e ? words(NX.cdDays(e, t)) : "Add one in Nebulux Countdowns."}${up[1] ? " · then " + NX.esc(up[1].name) : ""}</small></span></div></section>`; };
    document.addEventListener("click", (e) => { const w = e.target.closest && e.target.closest("#nx-dwidgets [data-dw=countdowns]"); if (w) NX.open("countdowns"); });
  }
})();

// ---------- Nebulux Elements: the periodic table, works without internet; facts from Wikipedia when online, and a quiz ----------
(function () {
  // symbol, name, atomic mass, kind (a alkali metal, e alkaline earth metal, t transition metal, p post-transition metal, m metalloid, n nonmetal, h halogen, g noble gas, l lanthanide, c actinide)
  const RAW = "H,Hydrogen,1.008,n;He,Helium,4.003,g;Li,Lithium,6.94,a;Be,Beryllium,9.012,e;B,Boron,10.81,m;C,Carbon,12.011,n;N,Nitrogen,14.007,n;O,Oxygen,15.999,n;F,Fluorine,18.998,h;Ne,Neon,20.180,g;" +
    "Na,Sodium,22.990,a;Mg,Magnesium,24.305,e;Al,Aluminium,26.982,p;Si,Silicon,28.085,m;P,Phosphorus,30.974,n;S,Sulfur,32.06,n;Cl,Chlorine,35.45,h;Ar,Argon,39.95,g;" +
    "K,Potassium,39.098,a;Ca,Calcium,40.078,e;Sc,Scandium,44.956,t;Ti,Titanium,47.867,t;V,Vanadium,50.942,t;Cr,Chromium,51.996,t;Mn,Manganese,54.938,t;Fe,Iron,55.845,t;Co,Cobalt,58.933,t;Ni,Nickel,58.693,t;Cu,Copper,63.546,t;Zn,Zinc,65.38,t;Ga,Gallium,69.723,p;Ge,Germanium,72.630,m;As,Arsenic,74.922,m;Se,Selenium,78.971,n;Br,Bromine,79.904,h;Kr,Krypton,83.798,g;" +
    "Rb,Rubidium,85.468,a;Sr,Strontium,87.62,e;Y,Yttrium,88.906,t;Zr,Zirconium,91.224,t;Nb,Niobium,92.906,t;Mo,Molybdenum,95.95,t;Tc,Technetium,98,t;Ru,Ruthenium,101.07,t;Rh,Rhodium,102.91,t;Pd,Palladium,106.42,t;Ag,Silver,107.87,t;Cd,Cadmium,112.41,t;In,Indium,114.82,p;Sn,Tin,118.71,p;Sb,Antimony,121.76,m;Te,Tellurium,127.60,m;I,Iodine,126.90,h;Xe,Xenon,131.29,g;" +
    "Cs,Caesium,132.91,a;Ba,Barium,137.33,e;La,Lanthanum,138.91,l;Ce,Cerium,140.12,l;Pr,Praseodymium,140.91,l;Nd,Neodymium,144.24,l;Pm,Promethium,145,l;Sm,Samarium,150.36,l;Eu,Europium,151.96,l;Gd,Gadolinium,157.25,l;Tb,Terbium,158.93,l;Dy,Dysprosium,162.50,l;Ho,Holmium,164.93,l;Er,Erbium,167.26,l;Tm,Thulium,168.93,l;Yb,Ytterbium,173.05,l;Lu,Lutetium,174.97,l;" +
    "Hf,Hafnium,178.49,t;Ta,Tantalum,180.95,t;W,Tungsten,183.84,t;Re,Rhenium,186.21,t;Os,Osmium,190.23,t;Ir,Iridium,192.22,t;Pt,Platinum,195.08,t;Au,Gold,196.97,t;Hg,Mercury,200.59,t;Tl,Thallium,204.38,p;Pb,Lead,207.2,p;Bi,Bismuth,208.98,p;Po,Polonium,209,p;At,Astatine,210,h;Rn,Radon,222,g;" +
    "Fr,Francium,223,a;Ra,Radium,226,e;Ac,Actinium,227,c;Th,Thorium,232.04,c;Pa,Protactinium,231.04,c;U,Uranium,238.03,c;Np,Neptunium,237,c;Pu,Plutonium,244,c;Am,Americium,243,c;Cm,Curium,247,c;Bk,Berkelium,247,c;Cf,Californium,251,c;Es,Einsteinium,252,c;Fm,Fermium,257,c;Md,Mendelevium,258,c;No,Nobelium,259,c;Lr,Lawrencium,266,c;" +
    "Rf,Rutherfordium,267,t;Db,Dubnium,268,t;Sg,Seaborgium,269,t;Bh,Bohrium,270,t;Hs,Hassium,269,t;Mt,Meitnerium,278,t;Ds,Darmstadtium,281,t;Rg,Roentgenium,282,t;Cn,Copernicium,285,t;Nh,Nihonium,286,p;Fl,Flerovium,289,p;Mc,Moscovium,290,p;Lv,Livermorium,293,p;Ts,Tennessine,294,h;Og,Oganesson,294,g";
  const KINDS = { a: ["Alkali metal", "#f87171"], e: ["Alkaline earth metal", "#fb923c"], t: ["Transition metal", "#facc15"], p: ["Post-transition metal", "#4ade80"], m: ["Metalloid", "#2dd4bf"], n: ["Nonmetal", "#60a5fa"], h: ["Halogen", "#a78bfa"], g: ["Noble gas", "#f472b6"], l: ["Lanthanide", "#fcd34d"], c: ["Actinide", "#fdba74"] };
  const GAS = ["H", "He", "N", "O", "F", "Ne", "Cl", "Ar", "Kr", "Xe", "Rn"], LIQ = ["Br", "Hg"];
  const START = [1, 3, 11, 19, 37, 55, 87, 119];
  // where each element sits: period (row) and group (column); lanthanides and actinides go in two rows under the table
  const place = (z) => {
    const per = START.findIndex((s, k) => z >= s && z < START[k + 1]) + 1, i = z - START[per - 1];
    if (per === 1) return { per, grp: z === 1 ? 1 : 18, row: 1, col: z === 1 ? 1 : 18 };
    if (per <= 3) { const g = i < 2 ? i + 1 : i + 11; return { per, grp: g, row: per, col: g }; }
    if (per <= 5) return { per, grp: i + 1, row: per, col: i + 1 };
    if (i < 2) return { per, grp: i + 1, row: per, col: i + 1 };
    if (i <= 16) return { per, grp: 3, row: per + 3, col: i + 1, f: true }; // La-Lu and Ac-Lr
    return { per, grp: i - 13, row: per, col: i - 13 };
  };
  NX.elements = RAW.split(";").map((s, k) => { const [sym, name, mass, kind] = s.split(","), z = k + 1; return Object.assign({ z, sym, name, mass: +mass, kind, state: z > 103 ? "Not known" : GAS.includes(sym) ? "Gas" : LIQ.includes(sym) ? "Liquid" : "Solid" }, place(z)); });
  NX.elementKinds = KINDS;
  NX.elementFind = (q) => { q = String(q || "").trim().toLowerCase(); if (!q) return null; const E = NX.elements; return E.find((e) => String(e.z) === q || e.sym.toLowerCase() === q) || E.find((e) => e.name.toLowerCase() === q || (q === "aluminum" && e.sym === "Al") || (q === "cesium" && e.sym === "Cs")) || E.find((e) => e.name.toLowerCase().startsWith(q)) || null; };
  NX.elementWiki = async (e) => {
    const get = async (t) => { const r = await fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(t)); if (!r.ok) throw new Error("no"); return r.json(); };
    let j = await get(e.name.replace(/ /g, "_") + "_(element)").catch(() => null);
    if (!j || j.type === "disambiguation") j = await get(e.name);
    if (j.type === "disambiguation") throw new Error("no");
    return { text: j.extract || "", img: j.thumbnail && j.thumbnail.source, url: j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page };
  };
  // the mass of a chemical formula like H2O, Ca(OH)2 or CuSO4·5H2O: each element's count and the total, in grams per mole
  NX.elementFormula = (f) => {
    const src = String(f || "").replace(/\s+/g, "").replace(/[₀-₉]/g, (d) => String(d.charCodeAt(0) - 0x2080));
    if (!src || src.length > 60) return null;
    const bySym = {}; NX.elements.forEach((e) => (bySym[e.sym] = e));
    const parse = (str) => { const stack = [{}]; let i = 0;
      const num = () => { let n = ""; while (i < str.length && /\d/.test(str[i])) n += str[i++]; return n ? +n : 1; };
      const add = (into, from, k) => { for (const x in from) into[x] = (into[x] || 0) + from[x] * k; };
      while (i < str.length) { const ch = str[i];
        if (ch === "(" || ch === "[") { stack.push({}); i++; }
        else if (ch === ")" || ch === "]") { i++; const k = num(), top = stack.pop(); if (!stack.length) return null; add(stack[stack.length - 1], top, k); }
        else if (/[A-Z]/.test(ch)) { let sym = ch; i++; if (i < str.length && /[a-z]/.test(str[i])) sym += str[i++]; if (!bySym[sym]) return null; const k = num(); stack[stack.length - 1][sym] = (stack[stack.length - 1][sym] || 0) + k; }
        else return null; }
      return stack.length === 1 ? stack[0] : null; };
    const total = {}; for (const part of src.split(/[·.*]/)) { if (!part) return null; const m = part.match(/^(\d*)(.*)$/), k = m[1] ? +m[1] : 1, c = parse(m[2]); if (!c || !Object.keys(c).length) return null; for (const x in c) total[x] = (total[x] || 0) + c[x] * k; }
    const parts = Object.keys(total).map((sym) => ({ sym, name: bySym[sym].name, n: total[sym], mass: Math.round(total[sym] * bySym[sym].mass * 1000) / 1000 }));
    return { parts, mass: Math.round(parts.reduce((a, p) => a + p.n * bySym[p.sym].mass, 0) * 1000) / 1000 };
  };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // quiz questions use the first 54 elements (the ones school asks about), in three kinds
  NX.elementQuiz = (n) => shuffle(NX.elements.slice(0, 54)).slice(0, n || 10).map((e, k) => {
    const others = shuffle(NX.elements.slice(0, 54).filter((x) => x !== e)).slice(0, 3), t = k % 3;
    if (t === 0) return { q: "Which element has the symbol " + e.sym + "?", right: e.name, opts: shuffle([e, ...others].map((x) => x.name)), e };
    if (t === 1) return { q: "What is the symbol for " + e.name + "?", right: e.sym, opts: shuffle([e, ...others].map((x) => x.sym)), e };
    return { q: "Which element is number " + e.z + "?", right: e.name, opts: shuffle([e, ...others].map((x) => x.name)), e };
  });

  NX.apps.elements = { name: "Nebulux Elements", icon: "elements", builtIn: true, category: "Education", rating: "4.8", size: "1 MB", w: 1080, h: 680, minW: 360, minH: 460,
    desc: "The periodic table of the elements. Press any element to see its number, mass, what kind it is and whether it's a solid, liquid or gas, with facts from Wikipedia. Search by name or symbol, and test yourself with a quiz.",
    open(body, win, opts) {
      body.classList.add("ptb");
      let sel = null, hi = null, Q = [], qi = 0, qright = 0, answered = false;
      const $ = (s) => body.querySelector(s);
      body.innerHTML = `<div class="ptb-top"><form class="rc-find ptb-find"><span>${NX.icon("search", 16)}</span><input placeholder="Find an element, like Gold, Fe or 26" aria-label="Find an element" spellcheck="false"></form><button class="btn sm" data-a="formula">Formula mass</button><button class="btn sm" data-a="quiz">Quiz</button></div>
        <div class="ptb-main"><div class="ptb-wrap"><div class="ptb-grid" role="grid" aria-label="Periodic table"></div><div class="ptb-keys"></div></div><aside class="ptb-side" hidden></aside></div>`;
      const grid = $(".ptb-grid"), side = $(".ptb-side");
      grid.innerHTML = NX.elements.map((e) => `<button class="ptb-e k-${e.kind}" data-z="${e.z}" style="grid-row:${e.row};grid-column:${e.col};--k:${KINDS[e.kind][1]}" title="${e.name}" aria-label="${e.z} ${e.name}"><small>${e.z}</small><b>${e.sym}</b><span>${e.name}</span></button>`).join("") +
        `<div class="ptb-gap" style="grid-row:6;grid-column:3">57-71</div><div class="ptb-gap" style="grid-row:7;grid-column:3">89-103</div><div class="ptb-sp" style="grid-row:8;grid-column:1"></div>`;
      $(".ptb-keys").innerHTML = Object.entries(KINDS).map(([k, [n, c]]) => `<button data-k="${k}" style="--k:${c}"><i></i>${n}</button>`).join("");
      const mark = () => {
        grid.querySelectorAll(".ptb-e").forEach((b) => { const e = NX.elements[b.dataset.z - 1]; b.classList.toggle("on", sel === e); b.classList.toggle("dim", !!hi && e.kind !== hi); });
        body.querySelectorAll(".ptb-keys [data-k]").forEach((b) => b.classList.toggle("on", b.dataset.k === hi));
      };
      const show = (e) => {
        sel = e; mark(); side.hidden = false; const K = KINDS[e.kind];
        side.innerHTML = `<button class="wv-b ptb-x" data-a="x" aria-label="Close">${NX.icon("close", 14)}</button><div class="ptb-big" style="--k:${K[1]}"><small>${e.z}</small><b>${e.sym}</b><span>${e.mass}</span></div><h2>${e.name}</h2>
          <dl class="ptb-dl"><dt>Number</dt><dd>${e.z}</dd><dt>Symbol</dt><dd>${e.sym}</dd><dt>Atomic mass</dt><dd>${e.mass}</dd><dt>Kind</dt><dd><i style="background:${K[1]}"></i>${K[0]}</dd><dt>At room temperature</dt><dd>${e.state}</dd><dt>Group</dt><dd>${e.grp}</dd><dt>Period</dt><dd>${e.per}</dd></dl>
          <div class="ptb-wiki"><p class="tr-none">${NX.netOK && !NX.netOK() ? "Connect to the internet for facts from Wikipedia." : "Getting facts from Wikipedia..."}</p></div>
          <div class="ptb-nav"><button class="btn sm" data-a="prevE" ${e.z === 1 ? "disabled" : ""}>Back</button><button class="btn sm" data-a="nextE" ${e.z === 118 ? "disabled" : ""}>Next</button></div>`;
        side.querySelector("[data-a=x]").onclick = () => { sel = null; side.hidden = true; mark(); };
        side.querySelector("[data-a=prevE]").onclick = () => show(NX.elements[e.z - 2]); side.querySelector("[data-a=nextE]").onclick = () => show(NX.elements[e.z]);
        if (NX.netOK && !NX.netOK()) return;
        NX.elementWiki(e).then((w) => { if (sel !== e || !side.isConnected) return; side.querySelector(".ptb-wiki").innerHTML = `${w.img ? `<img src="${NX.esc(w.img)}" alt="" loading="lazy">` : ""}<p>${NX.esc(w.text)}</p>${w.url ? `<a href="#" data-a="wk">Read more on Wikipedia</a>` : ""}`;
          const a = side.querySelector("[data-a=wk]"); if (a) a.onclick = (ev) => { ev.preventDefault(); NX.openWeb(w.url); }; })
          .catch(() => { if (sel === e && side.isConnected) side.querySelector(".ptb-wiki").innerHTML = `<p class="tr-none">Couldn't get facts right now.</p>`; });
      };
      grid.onclick = (ev) => { const b = ev.target.closest("[data-z]"); if (b) show(NX.elements[b.dataset.z - 1]); };
      body.querySelectorAll(".ptb-keys [data-k]").forEach((b) => (b.onclick = () => { hi = hi === b.dataset.k ? null : b.dataset.k; mark(); }));
      $(".ptb-find").onsubmit = (ev) => { ev.preventDefault(); const e = NX.elementFind($(".ptb-find input").value); if (!e) { NX.toast("No element by that name."); return; } show(e); const b = grid.querySelector(`[data-z="${e.z}"]`); if (b) b.scrollIntoView({ block: "nearest", inline: "center" }); };
      // ---- quiz ----
      const quiz = () => {
        Q = NX.elementQuiz(10); qi = 0; qright = 0;
        const host = document.createElement("div"); host.className = "ptb-quiz"; body.appendChild(host); ask();
      };
      const ask = () => {
        const host = $(".ptb-quiz"), q = Q[qi]; answered = false;
        host.innerHTML = `<div class="ptb-qc"><div class="ptb-qt"><span>Question ${qi + 1} of ${Q.length}</span><span>${qright} right</span><button class="wv-b" data-a="qx" aria-label="Close">${NX.icon("close", 14)}</button></div><h2>${NX.esc(q.q)}</h2>
          <div class="ptb-qo">${q.opts.map((o, k) => `<button class="tv-o" data-o="${k}"><span>${k + 1}</span>${NX.esc(o)}</button>`).join("")}</div><div class="ptb-qa"></div></div>`;
        host.querySelector("[data-a=qx]").onclick = () => host.remove();
        host.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => pick(+b.dataset.o)));
      };
      const pick = (k) => {
        const host = $(".ptb-quiz"); if (!host || answered) return; answered = true; const q = Q[qi], ok = q.opts[k] === q.right; if (ok) qright++;
        host.querySelectorAll("[data-o]").forEach((b, n) => { b.disabled = true; if (q.opts[n] === q.right) b.classList.add("right"); else if (n === k) b.classList.add("wrong"); });
        host.querySelector(".ptb-qa").innerHTML = `<p class="${ok ? "tv-good" : "tv-bad"}">${ok ? "Right!" : "Not quite."} ${q.e.name} is ${q.e.sym}, number ${q.e.z}.</p><button class="btn primary" data-a="qn">${qi === Q.length - 1 ? "See your score" : "Next question"}</button>`;
        host.querySelector("[data-a=qn]").onclick = () => { if (qi < Q.length - 1) { qi++; ask(); } else done(); };
      };
      const done = () => {
        const host = $(".ptb-quiz"), best = NX.data("elements-best", 0), isBest = qright > best; if (isBest) NX.setData("elements-best", qright);
        host.innerHTML = `<div class="ptb-qc ptb-qend"><h2>${qright >= 9 ? "Amazing!" : qright >= 6 ? "Great job!" : "Keep practicing!"}</h2><div class="tv-big">${qright}<small>of ${Q.length} right</small></div>${isBest ? `<p class="tv-good">A new best!</p>` : best ? `<p class="tv-best">Your best: ${best} of 10</p>` : ""}
          <div class="tv-endb"><button class="btn primary" data-a="qagain">Play again</button><button class="btn" data-a="qx">Back to the table</button></div></div>`;
        host.querySelector("[data-a=qagain]").onclick = () => { host.remove(); quiz(); }; host.querySelector("[data-a=qx]").onclick = () => host.remove();
      };
      $("[data-a=quiz]").onclick = quiz;
      // formula mass: type a formula, see what's in it and how much a mole of it weighs
      const formula = (val) => {
        sel = null; mark(); side.hidden = false;
        side.innerHTML = `<button class="wv-b ptb-x" data-a="x" aria-label="Close">${NX.icon("close", 14)}</button><h2>Formula mass</h2><p class="ptb-fh">Type a chemical formula, like H2O, NaCl, C6H12O6 or Ca(OH)2.</p>
          <input class="s-in ptb-fin" spellcheck="false" placeholder="H2O" aria-label="Chemical formula" value="${NX.esc(val || NX.data("elements-formula", "H2O"))}"><div class="ptb-fout"></div>`;
        const inp = side.querySelector(".ptb-fin"), out = side.querySelector(".ptb-fout");
        const calc = () => { const v = inp.value.trim(), r = NX.elementFormula(v); NX.setData("elements-formula", v);
          out.innerHTML = !v ? "" : !r ? `<p class="tr-none">That doesn't look like a formula. Use symbols with capital letters, like NaCl.</p>` : `<div class="ptb-fbig">${r.mass}<small>grams per mole</small></div><table class="ptb-ft">${r.parts.map((p) => `<tr><td><b>${p.sym}</b> ${p.name}</td><td>${p.n} x</td><td>${p.mass}</td></tr>`).join("")}</table>`; };
        inp.oninput = calc; calc(); inp.focus();
        side.querySelector("[data-a=x]").onclick = () => { side.hidden = true; };
      };
      $("[data-a=formula]").onclick = () => formula();
      body.addEventListener("keydown", (ev) => { const host = $(".ptb-quiz"); if (!host || answered) return; const n = +ev.key; if (n >= 1 && n <= 4 && Q[qi]) { ev.preventDefault(); pick(n - 1); } });
      if (opts && opts.z) show(NX.elements[opts.z - 1]);
      win.elements = { formula, show: (z) => show(NX.elements[z - 1]), highlight: (k) => { hi = k; mark(); }, quiz, pick, state: () => ({ sel: sel && sel.z, hi, qi, qright, q: Q[qi] }) };
    } };
})();

// ---------- Nebulux Word Hunt: find the hidden words in a grid of letters; themes, three sizes, best times, and your own word lists ----------
(function () {
  const THEMES = {
    Animals: "TIGER LION ZEBRA HORSE RABBIT MONKEY PANDA KOALA EAGLE SHARK WHALE OTTER CAMEL GIRAFFE PARROT TURTLE DOLPHIN SNAKE",
    Space: "PLANET COMET ORBIT ROCKET GALAXY NEBULA METEOR SATURN MARS VENUS MOON STAR JUPITER ASTEROID GRAVITY ECLIPSE",
    Food: "PIZZA PASTA APPLE BANANA BREAD CHEESE SALAD TACO MANGO HONEY COOKIE GRAPE LEMON CARROT NOODLE BURGER",
    Sports: "SOCCER TENNIS HOCKEY GOLF RUGBY BOXING SKIING SURFING CRICKET BASEBALL CYCLING ROWING KARATE DIVING",
    Colors: "RED BLUE GREEN YELLOW PURPLE ORANGE PINK BROWN BLACK WHITE GRAY SILVER GOLD VIOLET CORAL TEAL",
    School: "PENCIL ERASER RULER BOOK DESK TEACHER LUNCH RECESS SCIENCE MATH HISTORY MUSIC LIBRARY HOMEWORK PAPER",
    Weather: "RAIN SNOW CLOUD STORM THUNDER WIND SUNNY FOGGY RAINBOW FROST HAIL BREEZE TORNADO DRIZZLE",
    Ocean: "WAVE CORAL REEF SHELL SQUID CRAB TIDE ANCHOR ISLAND SEAWEED PEARL OCTOPUS JELLYFISH LOBSTER",
    Countries: "FRANCE JAPAN CANADA BRAZIL EGYPT INDIA MEXICO KENYA PERU CHILE SPAIN ITALY GREECE NORWAY CHINA GHANA",
    Elements: "HYDROGEN OXYGEN CARBON NITROGEN IRON GOLD SILVER COPPER HELIUM NEON SODIUM ZINC CALCIUM SULFUR",
    Fruits: "APPLE BANANA CHERRY GRAPE LEMON MANGO ORANGE PEACH PEAR PLUM KIWI MELON PAPAYA APRICOT COCONUT",
    Vehicles: "TRUCK TRAIN PLANE BOAT BICYCLE SCOOTER TRACTOR SUBMARINE HELICOPTER TAXI WAGON FERRY ROCKET VAN",
    Instruments: "PIANO GUITAR VIOLIN DRUMS FLUTE TRUMPET CELLO HARP BANJO TUBA CLARINET UKULELE OBOE BAGPIPES",
    Jobs: "DOCTOR NURSE TEACHER PILOT CHEF FARMER BAKER DENTIST ARTIST PLUMBER FIREFIGHTER ENGINEER SCIENTIST JUDGE"
  };
  NX.huntThemes = THEMES;
  const SIZES = { easy: { n: 8, words: 6, dirs: [[0, 1], [1, 0]] }, medium: { n: 11, words: 9, dirs: [[0, 1], [1, 0], [1, 1], [-1, 1]] }, hard: { n: 14, words: 12, dirs: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]] } };
  const LETTERS = "ABCDEFGHIJKLMNOPRSTUWY";
  const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  NX.huntClean = (t) => [...new Set(String(t || "").toUpperCase().split(/[^A-Z]+/).filter((w) => w.length >= 3 && w.length <= 12))];
  // build a puzzle: place each word in a random free direction, fill the rest with random letters
  NX.huntMake = (words, size, rnd) => {
    const S = SIZES[size] || SIZES.easy, n = S.n, r = rnd || Math.random, G = [...Array(n)].map(() => Array(n).fill("")), placed = [];
    const list = shuffle(words.filter((w) => w.length <= n), r);
    for (const w of list) {
      if (placed.length >= S.words) break;
      let ok = false;
      for (let t = 0; t < 200 && !ok; t++) {
        const [dr, dc] = S.dirs[Math.floor(r() * S.dirs.length)], r0 = Math.floor(r() * n), c0 = Math.floor(r() * n), r1 = r0 + dr * (w.length - 1), c1 = c0 + dc * (w.length - 1);
        if (r1 < 0 || r1 >= n || c1 < 0 || c1 >= n) continue;
        if ([...w].every((ch, k) => { const x = G[r0 + dr * k][c0 + dc * k]; return !x || x === ch; })) { [...w].forEach((ch, k) => (G[r0 + dr * k][c0 + dc * k] = ch)); placed.push({ w, r0, c0, dr, dc }); ok = true; }
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!G[i][j]) G[i][j] = LETTERS[Math.floor(r() * LETTERS.length)];
    return { n, grid: G, words: placed.sort((a, b) => a.w.localeCompare(b.w)) };
  };
  // the cells from one cell to another, if they make a straight line (across, down or diagonal)
  NX.huntLine = (a, b) => { const dr = Math.sign(b[0] - a[0]), dc = Math.sign(b[1] - a[1]), lr = Math.abs(b[0] - a[0]), lc = Math.abs(b[1] - a[1]); if (lr && lc && lr !== lc) return null; const len = Math.max(lr, lc) + 1; return [...Array(len)].map((_, k) => [a[0] + dr * k, a[1] + dc * k]); };
  const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

  NX.apps.wordhunt = { name: "Nebulux Word Hunt", icon: "wordhunt", builtIn: true, category: "Games", rating: "4.7", size: "1 MB", w: 900, h: 660, minW: 360, minH: 500,
    desc: "Find the hidden words in a grid of letters. Pick a theme like Animals, Space or Food, or type your own words, like this week's spelling list. Easy, medium or hard, with words that go across, down, diagonal and backwards.",
    open(body, win) {
      body.classList.add("wh");
      let theme = NX.data("hunt-theme", "Animals"), size = NX.data("hunt-size", "easy"), P = null, found = new Set(), start = null, t0 = 0, timer = 0, secs = 0, over = false, own = null;
      const $ = (s) => body.querySelector(s);
      const home = () => {
        clearInterval(timer); const B = NX.data("hunt-best", {});
        body.innerHTML = `<div class="tv-home wh-home"><div class="tv-logo">${NX.icon("wordhunt", 64)}</div><h2>Nebulux Word Hunt</h2><p>Find every hidden word as fast as you can.</p>
          <div class="tv-l">Theme</div><div class="rd-chips">${Object.keys(THEMES).map((k) => `<button class="tr-chip${k === theme ? " on" : ""}" data-t="${k}">${k}</button>`).join("")}<button class="tr-chip${theme === "own" ? " on" : ""}" data-t="own">Your own words</button></div>
          ${theme === "own" ? `<textarea class="s-in wh-own" maxlength="600" spellcheck="false" placeholder="Type or paste your words, like your spelling list" aria-label="Your own words">${NX.esc(NX.data("hunt-own", ""))}</textarea>` : ""}
          <div class="tv-l">How hard</div><div class="tv-diff">${[["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]].map(([k, n]) => `<button class="${k === size ? "on" : ""}" data-s="${k}">${n}</button>`).join("")}</div>
          <button class="btn primary tv-go" data-a="go">Play</button><small class="tv-best">${B[theme + ":" + size] ? "Your best time here: " + fmt(B[theme + ":" + size]) : "No best time here yet"}</small></div>`;
        const keepOwn = () => { const ta = $(".wh-own"); if (ta) NX.setData("hunt-own", ta.value); };
        body.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { keepOwn(); theme = b.dataset.t; NX.setData("hunt-theme", theme); home(); if (theme === "own") $(".wh-own").focus(); }));
        body.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { keepOwn(); size = b.dataset.s; NX.setData("hunt-size", size); home(); }));
        $("[data-a=go]").onclick = () => { keepOwn(); play(); };
      };
      const play = () => {
        let words = theme === "own" ? NX.huntClean(NX.data("hunt-own", "")) : THEMES[theme].split(" ");
        if (theme === "own" && words.length < 3) { NX.toast("Type at least 3 words, each 3 letters or more."); return; }
        P = NX.huntMake(words, size); found = new Set(); over = false; start = null; secs = 0; t0 = Date.now();
        body.innerHTML = `<div class="wh-play"><div class="wh-bar"><button class="wv-b" data-a="home" aria-label="Back">${NX.icon("back", 16)}</button><b>${theme === "own" ? "Your own words" : theme}</b><span class="wh-count"></span><span class="wh-time">0:00</span></div>
          <div class="wh-main"><div class="wh-grid" style="--n:${P.n}" role="grid" aria-label="Letters">${P.grid.map((row, i) => row.map((ch, j) => `<span class="wh-c" data-r="${i}" data-c="${j}">${ch}</span>`).join("")).join("")}</div>
          <div class="wh-words">${P.words.map((x) => `<span data-w="${x.w}">${x.w}</span>`).join("")}</div></div><p class="wh-tip">Drag across a word, or press its first and last letter.</p></div>`;
        count(); clearInterval(timer);
        timer = setInterval(() => { if (!body.isConnected) return clearInterval(timer); if (over) return; secs = Math.floor((Date.now() - t0) / 1000); const t = $(".wh-time"); if (t) t.textContent = fmt(secs); }, 500);
        $("[data-a=home]").onclick = home;
        const grid = $(".wh-grid"); let drag = null, moved = false;
        const cellAt = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); const c = el && el.closest && el.closest(".wh-c"); return c && grid.contains(c) ? [+c.dataset.r, +c.dataset.c] : null; };
        grid.onpointerdown = (e) => { const c = cellAt(e); if (!c || over) return; e.preventDefault(); drag = c; moved = false; paint(start ? NX.huntLine(start, c) : [c]); };
        grid.onpointermove = (e) => { if (!drag) return; const c = cellAt(e); if (!c) return; if (c[0] !== drag[0] || c[1] !== drag[1]) moved = true; const L = NX.huntLine(drag, c); paint(L || [drag]); };
        const up = (e) => { if (!drag) return; const c = cellAt(e) || drag, a = drag; drag = null;
          if (moved) { start = null; tryLine(NX.huntLine(a, c)); return; }
          // pressing: first press marks the start, second press marks the end
          if (!start) { start = a; paint([a]); } else { const L = NX.huntLine(start, a); start = null; if (!tryLine(L)) paint([]); } };
        grid.onpointerup = up; grid.onpointerleave = (e) => { if (drag && moved) up(e); };
      };
      const paint = (cells) => { body.querySelectorAll(".wh-c.sel").forEach((c) => c.classList.remove("sel")); (cells || []).forEach(([r, c]) => { const el = body.querySelector(`.wh-c[data-r="${r}"][data-c="${c}"]`); if (el) el.classList.add("sel"); }); };
      const count = () => { $(".wh-count").textContent = found.size + " of " + P.words.length + " found"; };
      // a line counts if it spells a word that's still hidden, either way round
      const tryLine = (L) => {
        if (!L || L.length < 2) { paint([]); return false; }
        const s = L.map(([r, c]) => P.grid[r][c]).join(""), rev = [...s].reverse().join(""), x = P.words.find((w) => !found.has(w.w) && (w.w === s || w.w === rev) && L.length === w.w.length);
        paint([]); if (!x) return false;
        mark(x); return true;
      };
      const mark = (x) => {
        found.add(x.w); const hue = (found.size * 47) % 360;
        for (let k = 0; k < x.w.length; k++) { const el = body.querySelector(`.wh-c[data-r="${x.r0 + x.dr * k}"][data-c="${x.c0 + x.dc * k}"]`); el.classList.add("got"); el.style.setProperty("--h", hue); }
        body.querySelector(`.wh-words [data-w="${x.w}"]`).classList.add("got"); count();
        if (found.size === P.words.length) win_();
      };
      const win_ = () => {
        over = true; clearInterval(timer); secs = Math.max(1, Math.round((Date.now() - t0) / 1000)); const B = NX.data("hunt-best", {}), k = theme + ":" + size, old = B[k], isBest = !old || secs < old; if (isBest) { B[k] = secs; NX.setData("hunt-best", B); }
        const box = document.createElement("div"); box.className = "wh-done";
        box.innerHTML = `<div class="ptb-qc ptb-qend"><h2>You found them all!</h2><div class="tv-big">${fmt(secs)}<small>your time</small></div>${isBest ? `<p class="tv-good">${old ? "A new best time!" : "Your first time here."}</p>` : `<p class="tv-best">Your best: ${fmt(old)}</p>`}<div class="tv-endb"><button class="btn primary" data-a="again">New puzzle</button><button class="btn" data-a="home2">Change theme</button></div></div>`;
        body.appendChild(box); box.querySelector("[data-a=again]").onclick = play; box.querySelector("[data-a=home2]").onclick = home;
      };
      win.onclose = () => clearInterval(timer);
      win.wordhunt = { play, home, puzzle: () => P, found: () => [...found], solve: (w) => { const x = P.words.find((y) => y.w === w); if (x && !found.has(w)) mark(x); }, tryLine, state: () => ({ theme, size, over, secs, found: found.size, n: P && P.words.length }) };
      home();
    } };
})();

// ---------- Nebulux Atlas: every country with its flag, capital and continent; facts from Wikipedia, a map link, and flag and capital quizzes ----------
(function () {
  // code (for the flag), name, capital, continent (Af Africa, As Asia, Eu Europe, NA North America, SA South America, Oc Oceania)
  const RAW = "AF,Afghanistan,Kabul,As;AL,Albania,Tirana,Eu;DZ,Algeria,Algiers,Af;AD,Andorra,Andorra la Vella,Eu;AO,Angola,Luanda,Af;AG,Antigua and Barbuda,Saint John's,NA;AR,Argentina,Buenos Aires,SA;AM,Armenia,Yerevan,As;AU,Australia,Canberra,Oc;AT,Austria,Vienna,Eu;AZ,Azerbaijan,Baku,As;" +
    "BS,Bahamas,Nassau,NA;BH,Bahrain,Manama,As;BD,Bangladesh,Dhaka,As;BB,Barbados,Bridgetown,NA;BY,Belarus,Minsk,Eu;BE,Belgium,Brussels,Eu;BZ,Belize,Belmopan,NA;BJ,Benin,Porto-Novo,Af;BT,Bhutan,Thimphu,As;BO,Bolivia,Sucre,SA;BA,Bosnia and Herzegovina,Sarajevo,Eu;BW,Botswana,Gaborone,Af;BR,Brazil,Brasilia,SA;BN,Brunei,Bandar Seri Begawan,As;BG,Bulgaria,Sofia,Eu;BF,Burkina Faso,Ouagadougou,Af;BI,Burundi,Gitega,Af;" +
    "CV,Cabo Verde,Praia,Af;KH,Cambodia,Phnom Penh,As;CM,Cameroon,Yaounde,Af;CA,Canada,Ottawa,NA;CF,Central African Republic,Bangui,Af;TD,Chad,N'Djamena,Af;CL,Chile,Santiago,SA;CN,China,Beijing,As;CO,Colombia,Bogota,SA;KM,Comoros,Moroni,Af;CG,Congo,Brazzaville,Af;CD,DR Congo,Kinshasa,Af;CR,Costa Rica,San Jose,NA;CI,Cote d'Ivoire,Yamoussoukro,Af;HR,Croatia,Zagreb,Eu;CU,Cuba,Havana,NA;CY,Cyprus,Nicosia,Eu;CZ,Czechia,Prague,Eu;" +
    "DK,Denmark,Copenhagen,Eu;DJ,Djibouti,Djibouti,Af;DM,Dominica,Roseau,NA;DO,Dominican Republic,Santo Domingo,NA;EC,Ecuador,Quito,SA;EG,Egypt,Cairo,Af;SV,El Salvador,San Salvador,NA;GQ,Equatorial Guinea,Malabo,Af;ER,Eritrea,Asmara,Af;EE,Estonia,Tallinn,Eu;SZ,Eswatini,Mbabane,Af;ET,Ethiopia,Addis Ababa,Af;" +
    "FJ,Fiji,Suva,Oc;FI,Finland,Helsinki,Eu;FR,France,Paris,Eu;GA,Gabon,Libreville,Af;GM,Gambia,Banjul,Af;GE,Georgia,Tbilisi,As;DE,Germany,Berlin,Eu;GH,Ghana,Accra,Af;GR,Greece,Athens,Eu;GD,Grenada,Saint George's,NA;GT,Guatemala,Guatemala City,NA;GN,Guinea,Conakry,Af;GW,Guinea-Bissau,Bissau,Af;GY,Guyana,Georgetown,SA;" +
    "HT,Haiti,Port-au-Prince,NA;HN,Honduras,Tegucigalpa,NA;HU,Hungary,Budapest,Eu;IS,Iceland,Reykjavik,Eu;IN,India,New Delhi,As;ID,Indonesia,Jakarta,As;IR,Iran,Tehran,As;IQ,Iraq,Baghdad,As;IE,Ireland,Dublin,Eu;IL,Israel,Jerusalem,As;IT,Italy,Rome,Eu;JM,Jamaica,Kingston,NA;JP,Japan,Tokyo,As;JO,Jordan,Amman,As;" +
    "KZ,Kazakhstan,Astana,As;KE,Kenya,Nairobi,Af;KI,Kiribati,Tarawa,Oc;KW,Kuwait,Kuwait City,As;KG,Kyrgyzstan,Bishkek,As;LA,Laos,Vientiane,As;LV,Latvia,Riga,Eu;LB,Lebanon,Beirut,As;LS,Lesotho,Maseru,Af;LR,Liberia,Monrovia,Af;LY,Libya,Tripoli,Af;LI,Liechtenstein,Vaduz,Eu;LT,Lithuania,Vilnius,Eu;LU,Luxembourg,Luxembourg,Eu;" +
    "MG,Madagascar,Antananarivo,Af;MW,Malawi,Lilongwe,Af;MY,Malaysia,Kuala Lumpur,As;MV,Maldives,Male,As;ML,Mali,Bamako,Af;MT,Malta,Valletta,Eu;MH,Marshall Islands,Majuro,Oc;MR,Mauritania,Nouakchott,Af;MU,Mauritius,Port Louis,Af;MX,Mexico,Mexico City,NA;FM,Micronesia,Palikir,Oc;MD,Moldova,Chisinau,Eu;MC,Monaco,Monaco,Eu;MN,Mongolia,Ulaanbaatar,As;ME,Montenegro,Podgorica,Eu;MA,Morocco,Rabat,Af;MZ,Mozambique,Maputo,Af;MM,Myanmar,Naypyidaw,As;" +
    "NA,Namibia,Windhoek,Af;NR,Nauru,Yaren,Oc;NP,Nepal,Kathmandu,As;NL,Netherlands,Amsterdam,Eu;NZ,New Zealand,Wellington,Oc;NI,Nicaragua,Managua,NA;NE,Niger,Niamey,Af;NG,Nigeria,Abuja,Af;KP,North Korea,Pyongyang,As;MK,North Macedonia,Skopje,Eu;NO,Norway,Oslo,Eu;OM,Oman,Muscat,As;" +
    "PK,Pakistan,Islamabad,As;PW,Palau,Ngerulmud,Oc;PS,Palestine,Ramallah,As;PA,Panama,Panama City,NA;PG,Papua New Guinea,Port Moresby,Oc;PY,Paraguay,Asuncion,SA;PE,Peru,Lima,SA;PH,Philippines,Manila,As;PL,Poland,Warsaw,Eu;PT,Portugal,Lisbon,Eu;QA,Qatar,Doha,As;RO,Romania,Bucharest,Eu;RU,Russia,Moscow,Eu;RW,Rwanda,Kigali,Af;" +
    "KN,Saint Kitts and Nevis,Basseterre,NA;LC,Saint Lucia,Castries,NA;VC,Saint Vincent and the Grenadines,Kingstown,NA;WS,Samoa,Apia,Oc;SM,San Marino,San Marino,Eu;ST,Sao Tome and Principe,Sao Tome,Af;SA,Saudi Arabia,Riyadh,As;SN,Senegal,Dakar,Af;RS,Serbia,Belgrade,Eu;SC,Seychelles,Victoria,Af;SL,Sierra Leone,Freetown,Af;SG,Singapore,Singapore,As;SK,Slovakia,Bratislava,Eu;SI,Slovenia,Ljubljana,Eu;SB,Solomon Islands,Honiara,Oc;SO,Somalia,Mogadishu,Af;ZA,South Africa,Pretoria,Af;KR,South Korea,Seoul,As;SS,South Sudan,Juba,Af;ES,Spain,Madrid,Eu;LK,Sri Lanka,Sri Jayawardenepura Kotte,As;SD,Sudan,Khartoum,Af;SR,Suriname,Paramaribo,SA;SE,Sweden,Stockholm,Eu;CH,Switzerland,Bern,Eu;SY,Syria,Damascus,As;" +
    "TW,Taiwan,Taipei,As;TJ,Tajikistan,Dushanbe,As;TZ,Tanzania,Dodoma,Af;TH,Thailand,Bangkok,As;TL,Timor-Leste,Dili,As;TG,Togo,Lome,Af;TO,Tonga,Nuku'alofa,Oc;TT,Trinidad and Tobago,Port of Spain,NA;TN,Tunisia,Tunis,Af;TR,Turkey,Ankara,As;TM,Turkmenistan,Ashgabat,As;TV,Tuvalu,Funafuti,Oc;" +
    "UG,Uganda,Kampala,Af;UA,Ukraine,Kyiv,Eu;AE,United Arab Emirates,Abu Dhabi,As;GB,United Kingdom,London,Eu;US,United States,Washington D.C.,NA;UY,Uruguay,Montevideo,SA;UZ,Uzbekistan,Tashkent,As;VU,Vanuatu,Port Vila,Oc;VA,Vatican City,Vatican City,Eu;VE,Venezuela,Caracas,SA;VN,Vietnam,Hanoi,As;YE,Yemen,Sanaa,As;ZM,Zambia,Lusaka,Af;ZW,Zimbabwe,Harare,Af";
  const CONT = { Af: "Africa", As: "Asia", Eu: "Europe", NA: "North America", SA: "South America", Oc: "Oceania" };
  // the Wikipedia page for names that mean more than one thing
  const WIKI = { Georgia: "Georgia (country)", Congo: "Republic of the Congo", "DR Congo": "Democratic Republic of the Congo", Micronesia: "Federated States of Micronesia", Gambia: "The Gambia", Bahamas: "The Bahamas", Palestine: "State of Palestine", Ireland: "Republic of Ireland" };
  NX.countries = RAW.split(";").map((s) => { const [code, name, capital, c] = s.split(","); return { code, name, capital, cont: c, contName: CONT[c] }; });
  NX.countryContinents = CONT;
  NX.flagURL = (code, w) => "https://flagcdn.com/w" + (w || 160) + "/" + code.toLowerCase() + ".png";
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");
  NX.countryFind = (q) => { const n = norm(q); if (!n) return null; const C = NX.countries, A = { usa: "US", us: "US", america: "US", uk: "GB", britain: "GB", england: "GB", greatbritain: "GB", holland: "NL", ivorycoast: "CI", czechrepublic: "CZ", burma: "MM", swaziland: "SZ", capeverde: "CV", eastimor: "TL", turkiye: "TR", uae: "AE" };
    return (A[n] && C.find((c) => c.code === A[n])) || C.find((c) => norm(c.name) === n || c.code.toLowerCase() === n) || C.find((c) => norm(c.capital) === n) || C.find((c) => norm(c.name).startsWith(n)) || null; };
  NX.countryWiki = async (c) => { const r = await fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent((WIKI[c.name] || c.name).replace(/ /g, "_"))); if (!r.ok) throw new Error("no"); const j = await r.json(); if (j.type === "disambiguation") throw new Error("no"); return { text: j.extract || "", url: j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page }; };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // quiz: "flag" shows a flag and asks the country, "capital" asks a country's capital; the wrong answers come from the same continent so it's not too easy
  NX.countryQuiz = (kind, cont, n) => { const pool = NX.countries.filter((c) => !cont || cont === "all" || c.cont === cont); return shuffle(pool).slice(0, n || 10).map((c) => {
    const near = shuffle(NX.countries.filter((x) => x !== c && x.cont === c.cont && x.capital !== c.capital)).slice(0, 3), ans = (x) => (kind === "capital" ? x.capital : x.name);
    return { c, q: kind === "capital" ? "What is the capital of " + c.name + "?" : "Which country has this flag?", right: ans(c), opts: shuffle([c, ...near].map(ans)) }; }); };

  NX.apps.atlas = { name: "Nebulux Atlas", icon: "atlas", builtIn: true, category: "Education", rating: "4.8", size: "1 MB", w: 1000, h: 680, minW: 360, minH: 480,
    desc: "Every country in the world with its flag, capital and continent. Read about each one from Wikipedia, see it on the map, and test yourself with flag and capital quizzes.",
    open(body, win, opts) {
      body.classList.add("atl");
      let cont = NX.data("atlas-cont", "all"), q = "", sel = null, Q = [], qi = 0, qright = 0, answered = false, qkind = "flag";
      const $ = (s) => body.querySelector(s), off = () => NX.netOK && !NX.netOK();
      const flag = (c, w) => off() ? `<span class="atl-nof">${c.code}</span>` : `<img src="${NX.flagURL(c.code, w)}" alt="Flag of ${NX.esc(c.name)}" loading="lazy" onerror="this.outerHTML='<span class=atl-nof>${c.code}</span>'">`;
      body.innerHTML = `<div class="atl-top"><form class="rc-find atl-find"><span>${NX.icon("search", 16)}</span><input placeholder="Find a country or capital" aria-label="Find a country or capital" spellcheck="false"></form><button class="btn sm" data-a="qflag">Flag quiz</button><button class="btn sm" data-a="qcap">Capital quiz</button></div>
        <div class="rd-chips atl-conts">${[["all", "All"], ...Object.entries(CONT)].map(([k, n]) => `<button class="tr-chip" data-c="${k}">${n}</button>`).join("")}</div>
        <div class="atl-main"><div class="atl-list"></div><aside class="atl-side" hidden></aside></div>`;
      const list = $(".atl-list"), side = $(".atl-side");
      const draw = () => {
        body.querySelectorAll("[data-c]").forEach((b) => b.classList.toggle("on", b.dataset.c === cont));
        const n = norm(q), L = NX.countries.filter((c) => (cont === "all" || c.cont === cont) && (!n || norm(c.name).includes(n) || norm(c.capital).includes(n)));
        list.innerHTML = L.length ? L.map((c) => `<button class="atl-card${sel === c ? " on" : ""}" data-k="${c.code}">${flag(c, 80)}<b>${NX.esc(c.name)}</b><small>${NX.esc(c.capital)}</small></button>`).join("") : `<p class="tr-none">No country matches.</p>`;
      };
      const show = (c) => {
        sel = c; draw(); side.hidden = false;
        side.innerHTML = `<button class="wv-b ptb-x" data-a="x" aria-label="Close">${NX.icon("close", 14)}</button><div class="atl-flag">${flag(c, 320)}</div><h2>${NX.esc(c.name)}</h2>
          <dl class="ptb-dl"><dt>Capital</dt><dd>${NX.esc(c.capital)}</dd><dt>Continent</dt><dd>${c.contName}</dd></dl><div class="atl-acts"><button class="btn sm" data-a="map">See it on the map</button></div>
          <div class="ptb-wiki"><p class="tr-none">${off() ? "Connect to the internet to read about " + NX.esc(c.name) + "." : "Getting facts from Wikipedia..."}</p></div>`;
        side.querySelector("[data-a=x]").onclick = () => { sel = null; side.hidden = true; draw(); };
        side.querySelector("[data-a=map]").onclick = () => { if (NX.openMap) NX.openMap(c.name); else NX.openWeb("https://www.openstreetmap.org/search?query=" + encodeURIComponent(c.name)); };
        if (off()) return;
        NX.countryWiki(c).then((w) => { if (sel !== c || !side.isConnected) return; side.querySelector(".ptb-wiki").innerHTML = `<p>${NX.esc(w.text)}</p>${w.url ? `<a href="#" data-a="wk">Read more on Wikipedia</a>` : ""}`; const a = side.querySelector("[data-a=wk]"); if (a) a.onclick = (e) => { e.preventDefault(); NX.openWeb(w.url); }; })
          .catch(() => { if (sel === c && side.isConnected) side.querySelector(".ptb-wiki").innerHTML = `<p class="tr-none">Couldn't get facts right now.</p>`; });
      };
      list.onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) show(NX.countries.find((c) => c.code === b.dataset.k)); };
      body.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { cont = b.dataset.c; NX.setData("atlas-cont", cont); draw(); }));
      const inp = $(".atl-find input"); inp.oninput = () => { q = inp.value; draw(); };
      $(".atl-find").onsubmit = (e) => { e.preventDefault(); const c = NX.countryFind(inp.value); if (c) { q = ""; inp.value = ""; if (cont !== "all" && c.cont !== cont) cont = "all"; show(c); const b = list.querySelector(`[data-k="${c.code}"]`); if (b) b.scrollIntoView({ block: "nearest" }); } else NX.toast("No country by that name."); };
      // ---- quizzes ----
      const quiz = (kind) => {
        if (kind === "flag" && off()) { NX.toast("The flag quiz needs the internet for the flags. Try the capital quiz."); return; }
        qkind = kind; Q = NX.countryQuiz(kind, cont); qi = 0; qright = 0;
        const host = document.createElement("div"); host.className = "ptb-quiz"; body.appendChild(host); ask();
      };
      const ask = () => {
        const host = $(".ptb-quiz"), x = Q[qi]; answered = false;
        host.innerHTML = `<div class="ptb-qc"><div class="ptb-qt"><span>Question ${qi + 1} of ${Q.length}</span><span>${qright} right</span><button class="wv-b" data-a="qx" aria-label="Close">${NX.icon("close", 14)}</button></div>${qkind === "flag" ? `<div class="atl-qflag">${flag(x.c, 320)}</div>` : ""}<h2>${NX.esc(x.q)}</h2>
          <div class="ptb-qo">${x.opts.map((o, k) => `<button class="tv-o" data-o="${k}"><span>${k + 1}</span>${NX.esc(o)}</button>`).join("")}</div><div class="ptb-qa"></div></div>`;
        host.querySelector("[data-a=qx]").onclick = () => host.remove();
        host.querySelectorAll("[data-o]").forEach((b) => (b.onclick = () => pick(+b.dataset.o)));
      };
      const pick = (k) => {
        const host = $(".ptb-quiz"); if (!host || answered) return; answered = true; const x = Q[qi], ok = x.opts[k] === x.right; if (ok) qright++;
        host.querySelectorAll("[data-o]").forEach((b, n) => { b.disabled = true; if (x.opts[n] === x.right) b.classList.add("right"); else if (n === k) b.classList.add("wrong"); });
        host.querySelector(".ptb-qa").innerHTML = `<p class="${ok ? "tv-good" : "tv-bad"}">${ok ? "Right!" : "Not quite."} ${qkind === "flag" ? "That's the flag of " + NX.esc(x.c.name) + "." : "The capital of " + NX.esc(x.c.name) + " is " + NX.esc(x.c.capital) + "."}</p><button class="btn primary" data-a="qn">${qi === Q.length - 1 ? "See your score" : "Next question"}</button>`;
        host.querySelector("[data-a=qn]").onclick = () => { if (qi < Q.length - 1) { qi++; ask(); } else done(); };
      };
      const done = () => {
        const host = $(".ptb-quiz"), B = NX.data("atlas-best", {}), key = qkind + ":" + cont, best = B[key] || 0, isBest = qright > best; if (isBest) { B[key] = qright; NX.setData("atlas-best", B); }
        host.innerHTML = `<div class="ptb-qc ptb-qend"><h2>${qright >= 9 ? "Amazing!" : qright >= 6 ? "Great job!" : "Keep practicing!"}</h2><div class="tv-big">${qright}<small>of ${Q.length} right</small></div>${isBest ? `<p class="tv-good">A new best!</p>` : best ? `<p class="tv-best">Your best: ${best} of 10</p>` : ""}
          <div class="tv-endb"><button class="btn primary" data-a="qagain">Play again</button><button class="btn" data-a="qx">Back to the countries</button></div></div>`;
        host.querySelector("[data-a=qagain]").onclick = () => { host.remove(); quiz(qkind); }; host.querySelector("[data-a=qx]").onclick = () => host.remove();
      };
      $("[data-a=qflag]").onclick = () => quiz("flag"); $("[data-a=qcap]").onclick = () => quiz("capital");
      body.addEventListener("keydown", (e) => { if (!$(".ptb-quiz") || answered || e.target.closest("input")) return; const n = +e.key; if (n >= 1 && n <= 4 && Q[qi]) { e.preventDefault(); pick(n - 1); } });
      win.atlas = { show: (code) => show(NX.countries.find((c) => c.code === code)), quiz, pick, state: () => ({ sel: sel && sel.code, cont, qi, qright, q: Q[qi], n: list.querySelectorAll("[data-k]").length }) };
      draw(); if (opts && opts.code) { const c = NX.countries.find((x) => x.code === opts.code); if (c) show(c); }
    } };
})();

// ---------- Nebulux Pairs: turn over two cards at a time and find the matching pairs; three sizes, best scores, and two players taking turns ----------
(function () {
  const PICS = ["mines", "chess", "snake", "paint", "clock", "weather", "radio", "piano", "space", "money", "recipes", "trivia", "atlas", "elements", "sudoku", "maps", "tiles", "calculator", "translate", "journal", "habits", "countdowns", "podcasts", "study", "math", "guess", "wordhunt", "four"];
  const SIZES = { small: { cols: 4, rows: 3 }, medium: { cols: 4, rows: 4 }, big: { cols: 6, rows: 5 } };
  NX.pairsDeal = (size, rnd) => { const S = SIZES[size] || SIZES.small, n = (S.cols * S.rows) / 2, r = rnd || Math.random, sh = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const pics = sh(PICS).slice(0, n); return { cols: S.cols, rows: S.rows, cards: sh([...pics, ...pics]) }; };
  const fmt = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

  NX.apps.pairs = { name: "Nebulux Pairs", icon: "pairs", builtIn: true, category: "Games", rating: "4.6", size: "1 MB", w: 820, h: 680, minW: 360, minH: 500,
    desc: "A memory game. Turn over two cards at a time and find all the matching pairs in as few moves as you can. Small, medium or big, on your own, against the computer, or with two players taking turns.",
    open(body, win) {
      body.classList.add("prs");
      let size = NX.data("pairs-size", "small"), ai = NX.data("pairs-ai", false), two = ai || NX.data("pairs-two", false), level = NX.data("pairs-level", "medium"), seen = new Map(), gid = 0, D = null, up = [], got = new Set(), moves = 0, turn = 0, score = [0, 0], t0 = 0, timer = 0, busy = false, over = false;
      const $ = (s) => body.querySelector(s), names = () => (ai ? ["You", "Nebulux"] : ["Player 1", "Player 2"]), wait = () => (win.pairsFast ? 5 : 650);
      const home = () => {
        clearInterval(timer); gid++; const B = NX.data("pairs-best", {});
        body.innerHTML = `<div class="tv-home"><div class="tv-logo">${NX.icon("pairs", 64)}</div><h2>Nebulux Pairs</h2><p>Find every matching pair.</p>
          <div class="tv-l">Size</div><div class="tv-diff">${[["small", "Small, 6 pairs"], ["medium", "Medium, 8 pairs"], ["big", "Big, 15 pairs"]].map(([k, n]) => `<button class="${k === size ? "on" : ""}" data-s="${k}">${n}</button>`).join("")}</div>
          <div class="tv-l">Players</div><div class="tv-diff"><button class="${two ? "" : "on"}" data-p="1">Just me</button><button class="${ai ? "on" : ""}" data-p="ai">The computer</button><button class="${two && !ai ? "on" : ""}" data-p="2">Two players</button></div>
          ${ai ? `<div class="tv-l">How good is its memory</div><div class="tv-diff">${[["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]].map(([k, n]) => `<button class="${k === level ? "on" : ""}" data-l="${k}">${n}</button>`).join("")}</div>` : ""}
          <button class="btn primary tv-go" data-a="go">Play</button><small class="tv-best">${!two && B[size] ? "Your best here: " + B[size].moves + " moves in " + fmt(B[size].secs) : ai ? "Take turns with Nebulux. Find a pair and you go again." : two ? "Take turns. Find a pair and you go again." : "No best score here yet"}</small></div>`;
        body.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { size = b.dataset.s; NX.setData("pairs-size", size); home(); }));
        body.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { ai = b.dataset.p === "ai"; two = ai || b.dataset.p === "2"; NX.setData("pairs-ai", ai); NX.setData("pairs-two", two && !ai); home(); }));
        body.querySelectorAll("[data-l]").forEach((b) => (b.onclick = () => { level = b.dataset.l; NX.setData("pairs-level", level); home(); }));
        $("[data-a=go]").onclick = play;
      };
      const play = () => {
        D = NX.pairsDeal(size); up = []; got = new Set(); seen = new Map(); gid++; moves = 0; turn = 0; score = [0, 0]; busy = false; over = false; t0 = Date.now();
        body.innerHTML = `<div class="prs-play"><div class="wh-bar"><button class="wv-b" data-a="home" aria-label="Back">${NX.icon("back", 16)}</button><b class="prs-who"></b><span class="wh-count prs-info"></span><span class="wh-time">0:00</span></div>
          <div class="prs-grid" style="--c:${D.cols};--r:${D.rows}">${D.cards.map((p, i) => `<button class="prs-card" data-i="${i}" aria-label="Card ${i + 1}"><span class="prs-back">${NX.icon("pairs", 28)}</span><span class="prs-face">${NX.icon(p, 56)}</span></button>`).join("")}</div></div>`;
        $("[data-a=home]").onclick = home; bar();
        clearInterval(timer); timer = setInterval(() => { if (!body.isConnected) return clearInterval(timer); if (!over) { const t = $(".wh-time"); if (t) t.textContent = fmt(Math.floor((Date.now() - t0) / 1000)); } }, 500);
        $(".prs-grid").onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) flip(+b.dataset.i); };
      };
      const bar = () => {
        $(".prs-who").textContent = ai ? (turn ? "Nebulux is looking..." : "Your turn") : two ? "Player " + (turn + 1) + "'s turn" : "Moves: " + moves;
        $(".prs-who").className = "prs-who" + (two ? " p" + (turn + 1) : "");
        $(".prs-info").textContent = two ? names()[0] + ": " + score[0] + "   " + names()[1] + ": " + score[1] : got.size / 2 + " of " + D.cards.length / 2 + " pairs";
      };
      const card = (i) => body.querySelector(`.prs-card[data-i="${i}"]`);
      const flip = (i, byAI) => {
        if (busy || over || !card(i) || got.has(i) || up.includes(i) || (ai && turn === 1 && !byAI)) return;
        up.push(i); card(i).classList.add("up");
        if (ai && Math.random() < ({ easy: .35, medium: .7, hard: 1 })[level]) seen.set(i, D.cards[i]); // Nebulux may remember this card
        if (up.length < 2) return;
        moves++; const [a, b] = up;
        if (D.cards[a] === D.cards[b]) {
          got.add(a); got.add(b); seen.delete(a); seen.delete(b); up = []; score[turn]++;
          [a, b].forEach((k) => { card(k).classList.add("got"); if (two) card(k).classList.add("p" + (turn + 1)); });
          bar(); if (got.size === D.cards.length) end(); else if (ai && turn === 1) setTimeout(aiMove, wait());
        } else {
          busy = true; bar();
          setTimeout(() => { if (!body.isConnected) return; [a, b].forEach((k) => card(k) && card(k).classList.remove("up")); up = []; busy = false; if (two) turn = 1 - turn; bar(); if (ai && turn === 1) setTimeout(aiMove, wait()); }, win.pairsFast ? 10 : 900);
        }
      };
      // the computer: a pair it remembers, or a new card and then its match if it remembers one
      const aiMove = () => {
        if (over || !body.isConnected || turn !== 1 || !ai || !$(".prs-grid")) return;
        const g = gid, later = (fn) => setTimeout(() => { if (g === gid && !over) fn(); }, wait());
        const open = D.cards.map((_, i) => i).filter((i) => !got.has(i)), rnd = (L) => L[Math.floor(Math.random() * L.length)], by = {};
        for (const [i, p] of seen) if (!got.has(i)) (by[p] = by[p] || []).push(i);
        const known = Object.values(by).find((L) => L.length >= 2);
        if (known) { flip(known[0], true); return later(() => flip(known[1], true)); }
        const fresh = open.filter((i) => !seen.has(i)), a = rnd(fresh.length ? fresh : open), pa = D.cards[a]; flip(a, true);
        later(() => { const m = [...seen].find(([i, p]) => i !== a && p === pa && !got.has(i)); if (m) return flip(m[0], true);
          const rest = open.filter((i) => i !== a && !seen.has(i)); flip(rnd(rest.length ? rest : open.filter((i) => i !== a)), true); });
      };
      const end = () => {
        over = true; clearInterval(timer); const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
        let title, big, note = "";
        if (two) { title = score[0] === score[1] ? "It's a tie!" : ai ? (score[0] > score[1] ? "You win!" : "Nebulux wins this time.") : "Player " + (score[0] > score[1] ? 1 : 2) + " wins!"; big = score[0] + " to " + score[1] + "<small>pairs</small>"; }
        else { const B = NX.data("pairs-best", {}), old = B[size], isBest = !old || moves < old.moves || (moves === old.moves && secs < old.secs); if (isBest) { B[size] = { moves, secs }; NX.setData("pairs-best", B); }
          title = moves <= D.cards.length / 2 + 2 ? "Amazing memory!" : "You found them all!"; big = moves + "<small>moves in " + fmt(secs) + "</small>"; note = isBest ? `<p class="tv-good">${old ? "A new best!" : "Your first score here."}</p>` : `<p class="tv-best">Your best: ${old.moves} moves</p>`; }
        $(".prs-who").textContent = title;
        const box = document.createElement("div"); box.className = "wh-done";
        box.innerHTML = `<div class="ptb-qc ptb-qend"><h2>${title}</h2><div class="tv-big">${big}</div>${note}<div class="tv-endb"><button class="btn primary" data-a="again">Play again</button><button class="btn" data-a="home2">Change size</button></div></div>`;
        body.appendChild(box); box.querySelector("[data-a=again]").onclick = play; box.querySelector("[data-a=home2]").onclick = home;
      };
      win.onclose = () => clearInterval(timer);
      win.pairs = { play, home, flip, deal: () => D, state: () => ({ moves, turn, score: score.slice(), got: got.size, over, up: up.slice(), two, ai, level, size, seen: seen.size }) };
      home();
    } };
})();

// ---------- Nebulux Four in a Row: drop discs, get four in a line; play the computer (easy, medium, hard) or a friend ----------
(function () {
  const C = 7, Rr = 6;
  const empty = () => [...Array(Rr)].map(() => Array(C).fill(0));
  NX.fourDrop = (B, col, p) => { for (let r = Rr - 1; r >= 0; r--) if (!B[r][col]) { B[r][col] = p; return r; } return -1; };
  // the four cells in a line through (r, c) for player p, or null
  NX.fourWin = (B, r, c) => { const p = B[r][c]; if (!p) return null; for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { const L = [[r, c]];
    for (const s of [1, -1]) { let i = r + dr * s, j = c + dc * s; while (i >= 0 && i < Rr && j >= 0 && j < C && B[i][j] === p) { L.push([i, j]); i += dr * s; j += dc * s; } }
    if (L.length >= 4) return L; } return null; };
  const full = (B) => B[0].every((x) => x);
  // how good a board is for p: lines of four that p could still make, more for more discs in them
  const score = (B, p) => { const o = 3 - p; let s = 0; for (let r = 0; r < Rr; r++) for (let c = 0; c < C; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const er = r + dr * 3, ec = c + dc * 3; if (er < 0 || er >= Rr || ec < 0 || ec >= C) continue; let m = 0, t = 0; for (let k = 0; k < 4; k++) { const v = B[r + dr * k][c + dc * k]; if (v === p) m++; else if (v === o) t++; }
    if (!t) s += [0, 1, 4, 16, 1000][m]; if (!m) s -= [0, 1, 5, 20, 1000][t]; }
    for (let r = 0; r < Rr; r++) { if (B[r][3] === p) s += 3; else if (B[r][3] === o) s -= 3; } return s; };
  const ORDER = [3, 2, 4, 1, 5, 0, 6];
  const minimax = (B, depth, a, b, me, turn) => {
    if (depth === 0 || full(B)) return [score(B, me), -1];
    let best = turn === me ? -Infinity : Infinity, bc = -1;
    for (const c of ORDER) { if (B[0][c]) continue; const r = NX.fourDrop(B, c, turn);
      let v; if (NX.fourWin(B, r, c)) v = (turn === me ? 1 : -1) * (100000 + depth); else v = minimax(B, depth - 1, a, b, me, 3 - turn)[0];
      B[r][c] = 0;
      if (turn === me) { if (v > best) { best = v; bc = c; } a = Math.max(a, v); } else { if (v < best) { best = v; bc = c; } b = Math.min(b, v); }
      if (b <= a) break; }
    return [best, bc]; };
  // the computer's move: easy is mostly random, medium looks 2 moves ahead, hard looks 6 ahead
  NX.fourAI = (B, me, level) => { const open = ORDER.filter((c) => !B[0][c]); if (!open.length) return -1; const W = B.map((r) => r.slice());
    if (level === "easy" && Math.random() < .6) { for (const c of open) { const r = NX.fourDrop(W, c, me); const w = NX.fourWin(W, r, c); W[r][c] = 0; if (w) return c; } return open[Math.floor(Math.random() * open.length)]; }
    const m = minimax(W, level === "hard" ? 6 : level === "medium" ? 3 : 2, -Infinity, Infinity, me, me)[1]; return m >= 0 ? m : open[0]; };

  NX.apps.four = { name: "Nebulux Four in a Row", icon: "four", builtIn: true, category: "Games", rating: "4.6", size: "1 MB", w: 760, h: 700, minW: 360, minH: 520,
    desc: "Drop your discs and get four in a row: across, down or diagonal. Play the computer on easy, medium or hard, or a friend on the same PC.",
    open(body, win) {
      body.classList.add("fiar");
      let mode = NX.data("four-mode", "ai"), level = NX.data("four-level", "medium"), B = empty(), turn = 1, over = false, busy = false, last = null, hist = [], gid = 0;
      const $ = (s) => body.querySelector(s), names = () => (mode === "ai" ? ["You", "Nebulux"] : ["Player 1", "Player 2"]);
      const home = () => {
        const S = NX.data("four-stats", {}); const st = S[level] || { w: 0, l: 0, d: 0 };
        body.innerHTML = `<div class="tv-home"><div class="tv-logo">${NX.icon("four", 64)}</div><h2>Four in a Row</h2><p>Get four of your discs in a line before the other player does.</p>
          <div class="tv-l">Play</div><div class="tv-diff"><button class="${mode === "ai" ? "on" : ""}" data-m="ai">Against the computer</button><button class="${mode === "two" ? "on" : ""}" data-m="two">Two players</button></div>
          ${mode === "ai" ? `<div class="tv-l">How hard</div><div class="tv-diff">${[["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]].map(([k, n]) => `<button class="${k === level ? "on" : ""}" data-l="${k}">${n}</button>`).join("")}</div>` : ""}
          <button class="btn primary tv-go" data-a="go">Play</button><small class="tv-best">${mode === "ai" ? `Against ${level}: ${st.w} won, ${st.l} lost, ${st.d} tied` : "Take turns on the same computer."}</small></div>`;
        body.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { mode = b.dataset.m; NX.setData("four-mode", mode); home(); }));
        body.querySelectorAll("[data-l]").forEach((b) => (b.onclick = () => { level = b.dataset.l; NX.setData("four-level", level); home(); }));
        $("[data-a=go]").onclick = play;
      };
      const play = () => {
        B = empty(); turn = 1; over = false; busy = false; last = null; hist = []; gid++;
        body.innerHTML = `<div class="f4-play"><div class="wh-bar"><button class="wv-b" data-a="home" aria-label="Back">${NX.icon("back", 16)}</button><b class="f4-who"></b><button class="btn f4-undo" data-a="undo" title="Take back the last move">Undo</button></div>
          <div class="f4-board" role="grid" aria-label="Board">${[...Array(C)].map((_, c) => `<button class="f4-col" data-c="${c}" aria-label="Column ${c + 1}">${[...Array(Rr)].map((_, r) => `<i data-r="${r}"></i>`).join("")}</button>`).join("")}</div>
          <p class="wh-tip">Press a column to drop a disc, or use the keys 1 to 7.</p></div>`;
        $("[data-a=home]").onclick = () => { gid++; home(); }; $("[data-a=undo]").onclick = undo; body.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => human(+b.dataset.c))); draw();
      };
      const draw = () => {
        body.querySelectorAll(".f4-col").forEach((col, c) => col.querySelectorAll("i").forEach((cell, r) => { cell.className = B[r][c] ? "f4p" + B[r][c] : ""; if (last && last[0] === r && last[1] === c) cell.classList.add("f4d"); }));
        const n = names(); if (!over) { $(".f4-who").textContent = (mode === "ai" && turn === 2 ? "Nebulux is thinking..." : n[turn - 1] + (n[turn - 1] === "You" ? "r turn" : "'s turn")); $(".f4-who").className = "f4-who t" + turn; }
        const u = $("[data-a=undo]"); if (u) u.disabled = over || busy || hist.length < (mode === "ai" ? 2 : 1);
      };
      const move = (c) => { if (over || B[0][c]) return false; const r = NX.fourDrop(B, c, turn); last = [r, c]; hist.push([r, c]); const w = NX.fourWin(B, r, c); draw();
        if (w) { end(turn, w); return true; } if (full(B)) { end(0); return true; } turn = 3 - turn; draw(); return true; };
      const human = (c) => { if (busy || over || (mode === "ai" && turn === 2)) return; if (!move(c)) return;
        if (mode === "ai" && !over) { busy = true; draw(); const g = gid; setTimeout(() => { if (!body.isConnected || g !== gid) return; busy = false; move(NX.fourAI(B, 2, level)); }, win.fourFast ? 5 : 450); } };
      // take back the last move (against the computer, your move and its answer)
      const undo = () => { if (busy || over) return; const k = mode === "ai" ? 2 : 1; if (hist.length < k) return;
        for (let i = 0; i < k; i++) { const [r, c] = hist.pop(); B[r][c] = 0; turn = 3 - turn; } last = hist[hist.length - 1] || null; draw(); };
      const end = (p, line) => {
        over = true; const n = names();
        if (line) line.forEach(([r, c]) => body.querySelector(`.f4-col[data-c="${c}"] i[data-r="${r}"]`).classList.add("f4w"));
        if (mode === "ai") { const S = NX.data("four-stats", {}), st = S[level] || { w: 0, l: 0, d: 0 }; if (p === 1) st.w++; else if (p === 2) st.l++; else st.d++; S[level] = st; NX.setData("four-stats", S); }
        const msg = !p ? "It's a tie!" : mode === "ai" ? (p === 1 ? "You win!" : "Nebulux wins this time.") : n[p - 1] + " wins!";
        $(".f4-who").textContent = msg; $(".f4-who").className = "f4-who t" + p; const u = $("[data-a=undo]"); if (u) u.disabled = true;
        const tip = $(".wh-tip"); tip.innerHTML = `<span class="tv-endb" style="justify-content:center"><button class="btn primary" data-a="again">Play again</button><button class="btn" data-a="home2">Change</button></span>`;
        tip.querySelector("[data-a=again]").onclick = play; tip.querySelector("[data-a=home2]").onclick = home;
      };
      body.tabIndex = -1;
      body.addEventListener("keydown", (e) => { const n = +e.key; if ($(".f4-board") && n >= 1 && n <= 7) { e.preventDefault(); human(n - 1); } });
      win.four = { play, home, human, undo, board: () => B.map((r) => r.slice()), state: () => ({ turn, over, mode, level }) };
      home();
    } };
})();

// ---------- Start answers: "capital of Japan", "what is the capital of peru", "flag of Kenya", "element Fe", "gold element", "what is element 26" ----------
(function () {
  if (!NX.parseQuick49) return;
  const p0 = NX.parseQuick49, q0 = NX.quick49, l0 = NX.quick49Label;
  NX.parseQuick49 = (q) => {
    const s = String(q || "").trim().replace(/\?+$/, "");
    let m = s.match(/^(?:what(?:'s| is)\s+)?(?:the\s+)?capital(?:\s+city)?\s+of\s+(.{2,40})$/i) || s.match(/^(.{2,40}?)(?:'s|s')?\s+capital$/i);
    if (m && NX.countryFind) { const c = NX.countryFind(m[1].replace(/^the\s+/i, "")); if (c) return { kind: "capital", c }; }
    m = s.match(/^(?:show (?:me )?)?(?:the\s+)?flag\s+of\s+(.{2,40})$/i);
    if (m && NX.countryFind) { const c = NX.countryFind(m[1].replace(/^the\s+/i, "")); if (c) return { kind: "flag", c }; }
    m = s.match(/^(?:what(?:'s| is)\s+)?(?:the\s+)?(?:chemical\s+)?element\s+(?:number\s+)?([a-z]{1,20}|\d{1,3})$/i) || s.match(/^(?:what(?:'s| is)\s+)?(?:the\s+)?(?:symbol|atomic number)\s+(?:of|for)\s+([a-z]{2,20})$/i) || s.match(/^([a-z]{3,20})\s+element$/i);
    if (m && NX.elementFind) { const e = NX.elementFind(m[1]); if (e && (/\d/.test(m[1]) || e.sym.toLowerCase() === m[1].toLowerCase() || e.name.toLowerCase().startsWith(m[1].toLowerCase()))) return { kind: "element", e }; }
    return p0(q);
  };
  NX.quick49 = (r) => r && r.kind === "element" ? NX.open("elements", { z: r.e.z }) : r && (r.kind === "capital" || r.kind === "flag") ? NX.open("atlas", { code: r.c.code }) : q0(r);
  NX.quick49Label = (r) => r && r.kind === "capital" ? ["The capital of " + r.c.name + " is " + r.c.capital, "Nebulux Atlas, " + r.c.contName, "atlas", "Answer"]
    : r && r.kind === "flag" ? ["The flag of " + r.c.name, "Open it in Nebulux Atlas", "atlas", "Answer"]
    : r && r.kind === "element" ? [r.e.name + " (" + r.e.sym + ") is element " + r.e.z, NX.elementKinds[r.e.kind][0] + ", atomic mass " + r.e.mass + ". Opens Nebulux Elements", "elements", "Answer"] : l0(r);
})();

// ---------- Nebulux Math: practice adding, taking away, times tables and dividing; 20 questions or a one-minute challenge ----------
(function () {
  const OPS = [["add", "Adding", "+"], ["sub", "Taking away", "−"], ["mul", "Times tables", "×"], ["div", "Dividing", "÷"], ["mix", "Mixed", "?"]];
  const LV = { easy: [1, 10], medium: [2, 20], hard: [5, 100] };
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  // one question: the two numbers, the sign and the answer (taking away never goes below zero, dividing always comes out even)
  NX.mathQ = (op, level, table) => {
    if (op === "mix") op = ["add", "sub", "mul", "div"][rnd(0, 3)];
    const [lo, hi] = LV[level] || LV.easy, tmax = level === "easy" ? 5 : level === "medium" ? 10 : 12;
    let a, b, ans, sign;
    if (op === "add") { a = rnd(lo, hi); b = rnd(lo, hi); ans = a + b; sign = "+"; }
    else if (op === "sub") { a = rnd(lo, hi); b = rnd(lo, hi); if (b > a) [a, b] = [b, a]; ans = a - b; sign = "−"; }
    else if (op === "mul") { a = table || rnd(1, tmax); b = rnd(1, level === "hard" ? 12 : 10); if (!table && Math.random() < .5) [a, b] = [b, a]; ans = a * b; sign = "×"; }
    else { b = table || rnd(1, tmax); ans = rnd(1, level === "hard" ? 12 : 10); a = b * ans; sign = "÷"; }
    return { a, b, sign, ans, text: a + " " + sign + " " + b };
  };
  NX.apps.math = { name: "Nebulux Math", icon: "math", builtIn: true, category: "Education", rating: "4.7", size: "1 MB", w: 720, h: 640, minW: 360, minH: 500,
    desc: "Practice math for school: adding, taking away, times tables and dividing. Easy, medium or hard, 20 questions or a one-minute challenge, with streaks and your best scores.",
    open(body, win, opts) {
      body.classList.add("mth");
      let op = NX.data("math-op", "add"), level = NX.data("math-level", "easy"), mode = NX.data("math-mode", "twenty"), table = NX.data("math-table", 0);
      let Q = null, n = 0, right = 0, streak = 0, best = 0, t0 = 0, timer = 0, over = false, missed = [], drill = null;
      const $ = (s) => body.querySelector(s), key = () => op + ":" + level + ":" + mode + (op === "mul" || op === "div" ? ":" + table : "");
      const home = () => {
        clearInterval(timer); const B = NX.data("math-best", {}), b = B[key()];
        body.innerHTML = `<div class="tv-home"><div class="tv-logo">${NX.icon("math", 64)}</div><h2>Nebulux Math</h2><p>Practice makes it fast.</p>
          <div class="tv-l">What to practice</div><div class="rd-chips">${OPS.map(([k, n2, s]) => `<button class="tr-chip${k === op ? " on" : ""}" data-o="${k}"><b class="mth-s">${s}</b> ${n2}</button>`).join("")}</div>
          ${op === "mul" || op === "div" ? `<div class="tv-l">Which table</div><div class="rd-chips mth-tables"><button class="tr-chip${!table ? " on" : ""}" data-t="0">All</button>${[...Array(12)].map((_, i) => `<button class="tr-chip${table === i + 1 ? " on" : ""}" data-t="${i + 1}">${i + 1}</button>`).join("")}</div>` : ""}
          <div class="tv-l">How hard</div><div class="tv-diff">${[["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]].map(([k, n2]) => `<button class="${k === level ? "on" : ""}" data-l="${k}">${n2}</button>`).join("")}</div>
          <div class="tv-l">How</div><div class="tv-diff"><button class="${mode === "twenty" ? "on" : ""}" data-m="twenty">20 questions</button><button class="${mode === "minute" ? "on" : ""}" data-m="minute">One minute</button></div>
          <button class="btn primary tv-go" data-a="go">Start</button><small class="tv-best">${b ? (mode === "minute" ? "Your best here: " + b + " right in a minute" : "Your best here: " + b.right + " of 20 in " + b.secs + " seconds") : "No best score here yet"}</small></div>`;
        body.querySelectorAll("[data-o]").forEach((x) => (x.onclick = () => { op = x.dataset.o; NX.setData("math-op", op); home(); }));
        body.querySelectorAll("[data-t]").forEach((x) => (x.onclick = () => { table = +x.dataset.t; NX.setData("math-table", table); home(); }));
        body.querySelectorAll("[data-l]").forEach((x) => (x.onclick = () => { level = x.dataset.l; NX.setData("math-level", level); home(); }));
        body.querySelectorAll("[data-m]").forEach((x) => (x.onclick = () => { mode = x.dataset.m; NX.setData("math-mode", mode); home(); }));
        $("[data-a=go]").onclick = start;
      };
      // start a round; with a list, it is a practice round of just those questions, and a miss comes back at the end until it is right
      const start = (list) => {
        drill = Array.isArray(list) && list.length ? list.slice() : null;
        n = 0; right = 0; streak = 0; best = 0; over = false; missed = []; t0 = Date.now();
        body.innerHTML = `<div class="mth-play"><div class="wh-bar"><button class="wv-b" data-a="home" aria-label="Back">${NX.icon("back", 16)}</button><b class="mth-count"></b><span class="wh-count mth-streak"></span><span class="wh-time mth-time"></span></div>
          <div class="mth-card"><div class="mth-q"></div><form class="mth-f" autocomplete="off"><input class="mth-in" inputmode="numeric" aria-label="Your answer" maxlength="6"><button class="btn primary" type="submit">Check</button></form><p class="mth-fb"></p></div>
          <div class="mth-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "del", 0, "ok"].map((k) => `<button data-k="${k}">${k === "del" ? NX.icon("back", 18) : k === "ok" ? "Check" : k}</button>`).join("")}</div></div>`;
        $("[data-a=home]").onclick = home;
        $(".mth-f").onsubmit = (e) => { e.preventDefault(); check(); };
        body.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { const k = b.dataset.k, i = $(".mth-in"); if (k === "del") i.value = i.value.slice(0, -1); else if (k === "ok") check(); else if (i.value.length < 6) i.value += k; i.focus({ preventScroll: true }); }));
        clearInterval(timer); timer = setInterval(tick, 200); next(); tick();
      };
      const tick = () => { if (!body.isConnected) return clearInterval(timer); if (over) return; const s = (Date.now() - t0) / 1000, el = $(".mth-time"); if (!el) return;
        if (mode === "minute" && !drill) { const left = Math.max(0, 60 - s); el.textContent = Math.ceil(left) + "s"; el.classList.toggle("low", left < 10); if (left <= 0) end(); } else el.textContent = Math.floor(s) + "s"; };
      const next = () => { Q = drill ? drill.shift() : NX.mathQ(op, level, table); $(".mth-q").textContent = Q.text + " = ?"; const i = $(".mth-in"); i.value = ""; i.focus({ preventScroll: true });
        $(".mth-count").textContent = drill ? "Practice: " + (drill.length + 1) + " to go" : mode === "minute" ? right + " right" : "Question " + (n + 1) + " of 20"; $(".mth-streak").textContent = streak >= 3 ? streak + " in a row" : ""; };
      const check = () => {
        if (over || !Q) return; const i = $(".mth-in"), v = i.value.trim(); if (!v) return; const ok = +v === Q.ans, fb = $(".mth-fb");
        n++; if (ok) { right++; streak++; best = Math.max(best, streak); fb.textContent = streak >= 5 && streak % 5 === 0 ? streak + " in a row!" : "Right!"; fb.className = "mth-fb tv-good"; }
        else { streak = 0; if (!missed.some((x) => x.text === Q.text)) missed.push(Q); if (drill) drill.push(Q); fb.textContent = Q.text + " = " + Q.ans; fb.className = "mth-fb tv-bad"; }
        $(".mth-card").classList.remove("good", "bad"); void $(".mth-card").offsetWidth; $(".mth-card").classList.add(ok ? "good" : "bad");
        if (drill) { if (!drill.length) return endDrill(); } else if (mode === "twenty" && n >= 20) return end();
        next();
      };
      const end = () => {
        over = true; clearInterval(timer); const secs = Math.round((Date.now() - t0) / 1000), B = NX.data("math-best", {}), k = key(), old = B[k];
        let isBest; if (mode === "minute") { isBest = !old || right > old; if (isBest && right) B[k] = right; } else { isBest = !old || right > old.right || (right === old.right && secs < old.secs); if (isBest) B[k] = { right, secs }; }
        if (isBest) NX.setData("math-best", B);
        const box = document.createElement("div"); box.className = "wh-done";
        box.innerHTML = `<div class="ptb-qc ptb-qend"><h2>${mode === "minute" ? (right >= 25 ? "Lightning fast!" : right >= 12 ? "Great job!" : "Nice work!") : right >= 19 ? "Amazing!" : right >= 15 ? "Great job!" : "Keep practicing!"}</h2>
          <div class="tv-big">${right}<small>${mode === "minute" ? "right in one minute" : "of 20 right in " + secs + " seconds"}</small></div>${best >= 3 ? `<p class="tv-best">Best streak: ${best} in a row</p>` : ""}${isBest && right ? `<p class="tv-good">${old ? "A new best!" : "Your first score here."}</p>` : ""}
          ${missed.length ? `<div class="mth-miss"><b>Practice these:</b> ${missed.slice(0, 8).map((x) => `<span>${x.text} = ${x.ans}</span>`).join("")}</div>` : ""}<div class="tv-endb">${missed.length ? `<button class="btn primary" data-a="drill">Practice these</button>` : ""}<button class="btn${missed.length ? "" : " primary"}" data-a="again">Go again</button><button class="btn" data-a="home2">Change</button></div></div>`;
        body.appendChild(box); box.querySelector("[data-a=again]").onclick = () => { box.remove(); start(); }; box.querySelector("[data-a=home2]").onclick = home;
        const d = box.querySelector("[data-a=drill]"); if (d) { const list = missed.slice(); d.onclick = () => { box.remove(); start(list); }; }
      };
      const endDrill = () => {
        over = true; clearInterval(timer); const box = document.createElement("div"); box.className = "wh-done";
        box.innerHTML = `<div class="ptb-qc ptb-qend"><h2>All fixed!</h2><div class="tv-big">${right}<small>${right === 1 ? "question" : "questions"} right, in ${n} ${n === 1 ? "try" : "tries"}</small></div><p class="tv-best">${n === right ? "Every one right the first time." : "The misses came back until you got them."}</p><div class="tv-endb"><button class="btn primary" data-a="again">Go again</button><button class="btn" data-a="home2">Change</button></div></div>`;
        body.appendChild(box); box.querySelector("[data-a=again]").onclick = () => { box.remove(); start(); }; box.querySelector("[data-a=home2]").onclick = home;
      };
      body.addEventListener("keydown", (e) => { if (e.key === "Escape" && $(".mth-play") && !over) home(); });
      win.onclose = () => clearInterval(timer);
      if (opts && opts.op) { op = opts.op; table = opts.table || 0; NX.setData("math-op", op); NX.setData("math-table", table); }
      win.math = { start, home, check, end, q: () => Q, answer: (v) => { $(".mth-in").value = String(v); check(); }, state: () => ({ n, right, streak, best, over, op, level, mode, table, drill: drill ? drill.length : -1, missed: missed.length }) };
      if (opts && opts.op) start(); else home();
    } };
})();

// ---------- Nebulux Guess the Word: guess the hidden word one letter at a time before the rocket runs out of fuel; themes, hints, streaks, and two players ----------
(function () {
  const FUEL = 7, KEYS = "QWERTYUIOP ASDFGHJKL ZXCVBNM";
  // pick a word: from one theme, or any theme
  NX.guessPick = (theme, rnd) => { const T = NX.huntThemes || {}, r = rnd || Math.random, names = Object.keys(T), th = T[theme] ? theme : names[Math.floor(r() * names.length)], L = T[th].split(" ");
    return { word: L[Math.floor(r() * L.length)], theme: th }; };
  // what the player sees: letters they found, and _ for the rest
  NX.guessShow = (word, got) => [...word].map((c) => (/[A-Z]/.test(c) && !got.has(c) ? "_" : c)).join("");
  // today's word: the same for everyone on the same day
  NX.guessDay = (d) => { d = d || new Date(); let t = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    const r = () => { t = (t + 0x6d2b79f5) | 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    r(); r(); return NX.guessPick("Any", r); };
  const dayKey = (d) => { d = d || new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  NX.guessClean = (t) => String(t || "").toUpperCase().replace(/[^A-Z ]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);

  NX.apps.guess = { name: "Nebulux Guess the Word", icon: "guess", builtIn: true, category: "Games", rating: "4.6", size: "1 MB", w: 780, h: 660, minW: 360, minH: 520,
    desc: "Guess the hidden word one letter at a time before the rocket runs out of fuel. Ten themes, a hint when you are stuck, win streaks, and a two-player mode where a friend picks the word.",
    open(body, win, opts) {
      body.classList.add("gtw"); body.tabIndex = -1;
      let theme = NX.data("guess-theme", "Any"), word = "", wTheme = "", got = new Set(), bad = new Set(), fuel = FUEL, over = false, two = false, hints = 0, daily = false;
      const $ = (s) => body.querySelector(s);
      const stats = () => NX.data("guess-stats", { won: 0, lost: 0, streak: 0, best: 0 });
      const home = () => {
        const S = stats(), T = NX.data("guess-daily", {}), done = T.day === dayKey();
        body.innerHTML = `<div class="tv-home"><div class="tv-logo">${NX.icon("guess", 64)}</div><h2>Guess the Word</h2><p>Find the word before the rocket runs out of fuel.</p>
          <button class="gtw-today${done ? " done" : ""}" data-a="today"${done ? " disabled" : ""}><b>Today's word</b><span>${done ? (T.won ? "Solved today: " + T.word + ". Come back tomorrow for a new one." : "Today's word was " + T.word + ". Come back tomorrow.") : "One word a day, the same for everyone."}</span></button>
          <div class="tv-l">Theme</div><div class="rd-chips">${["Any", ...Object.keys(NX.huntThemes || {})].map((k) => `<button class="tr-chip${k === theme ? " on" : ""}" data-t="${k}">${k}</button>`).join("")}</div>
          <button class="btn primary tv-go" data-a="go">Play</button><button class="btn gtw-twob" data-a="two">Two players: a friend picks the word</button>
          <small class="tv-best">${S.won + S.lost ? `${S.won} won, ${S.lost} lost. Win streak: ${S.streak}, best ${S.best}` : "No games yet"}</small></div>`;
        body.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { theme = b.dataset.t; NX.setData("guess-theme", theme); home(); }));
        $("[data-a=go]").onclick = () => { const p = NX.guessPick(theme); play(p.word, p.theme, false); };
        $("[data-a=two]").onclick = pickTwo;
        if (!done) $("[data-a=today]").onclick = () => { const p = NX.guessDay(); play(p.word, p.theme, false, true); };
      };
      const pickTwo = () => {
        body.innerHTML = `<div class="tv-home"><div class="tv-logo">${NX.icon("guess", 64)}</div><h2>Pick a secret word</h2><p>Player 1 types a word while Player 2 looks away.</p>
          <form class="gtw-secret" autocomplete="off"><input type="password" class="gtw-sw" maxlength="20" placeholder="Secret word" aria-label="Secret word"><input class="gtw-sh" maxlength="30" placeholder="A hint, like Animal (you can leave it empty)" aria-label="Hint">
          <p class="gtw-err tv-bad"></p><div class="tv-endb"><button class="btn primary" type="submit">Start</button><button class="btn" type="button" data-a="back">Back</button></div></form></div>`;
        $("[data-a=back]").onclick = home; $(".gtw-sw").focus();
        $(".gtw-secret").onsubmit = (e) => { e.preventDefault(); const w = NX.guessClean($(".gtw-sw").value); if (w.replace(/ /g, "").length < 2) { $(".gtw-err").textContent = "Type a word with at least 2 letters."; return; } play(w, $(".gtw-sh").value.trim() || "A friend's word", true); };
      };
      const play = (w, th, isTwo, isDaily) => {
        word = w; wTheme = th; two = !!isTwo; daily = !!isDaily; got = new Set(); bad = new Set(); fuel = FUEL; over = false; hints = 0;
        body.innerHTML = `<div class="gtw-play"><div class="wh-bar"><button class="wv-b" data-a="home" aria-label="Back">${NX.icon("back", 16)}</button><b class="gtw-th"></b><span class="wh-count gtw-left"></span>${two ? "" : `<button class="btn gtw-hint" data-a="hint">Hint</button>`}</div>
          <div class="gtw-main"><div class="gtw-rocket" aria-hidden="true"><svg viewBox="0 0 60 120" width="60" height="120"><path d="M30 6c12 12 16 30 14 58H16C14 36 18 18 30 6z" fill="#e5e7eb"/><circle cx="30" cy="40" r="7" fill="#60a5fa" stroke="#1e3a8a" stroke-width="2"/><path d="M16 64l-9 14 10-2zM44 64l9 14-10-2z" fill="#f43f5e"/><rect x="22" y="64" width="16" height="8" rx="2" fill="#94a3b8"/><path class="gtw-flame" d="M24 74c0 10 6 18 6 18s6-8 6-18z" fill="#f59e0b"/></svg>
          <div class="gtw-fuel">${[...Array(FUEL)].map(() => "<i></i>").join("")}</div></div>
          <div class="gtw-side"><div class="gtw-word" aria-live="polite"></div><p class="gtw-msg"></p><div class="gtw-wrong"></div></div></div>
          <div class="gtw-keys">${KEYS.split(" ").map((row) => `<div>${[...row].map((k) => `<button data-k="${k}">${k}</button>`).join("")}</div>`).join("")}</div></div>`;
        $("[data-a=home]").onclick = home; if (!two) $("[data-a=hint]").onclick = hint;
        $(".gtw-keys").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) press(b.dataset.k); };
        draw(); body.focus({ preventScroll: true });
      };
      const draw = () => {
        $(".gtw-th").textContent = two ? "Hint: " + wTheme : daily ? "Today's word: " + wTheme : wTheme;
        $(".gtw-word").innerHTML = [...word].map((c) => (c === " " ? `<span class="gtw-gap"></span>` : `<span class="${got.has(c) || over ? "on" : ""}${over && !got.has(c) ? " miss" : ""}">${got.has(c) || over ? c : ""}</span>`)).join("");
        $(".gtw-left").textContent = fuel + " fuel left";
        body.querySelectorAll(".gtw-fuel i").forEach((x, i) => (x.className = i < fuel ? (fuel <= 2 ? "low" : "on") : ""));
        $(".gtw-wrong").textContent = bad.size ? "Not in the word: " + [...bad].join(" ") : "";
        body.querySelectorAll(".gtw-keys [data-k]").forEach((b) => { const k = b.dataset.k; b.className = got.has(k) ? "ok" : bad.has(k) ? "no" : ""; b.disabled = over || got.has(k) || bad.has(k); });
        const h = $("[data-a=hint]"); if (h) h.disabled = over || fuel <= 1;
      };
      const solved = () => [...word].every((c) => c === " " || got.has(c));
      const press = (k) => {
        k = String(k).toUpperCase(); if (over || !/^[A-Z]$/.test(k) || got.has(k) || bad.has(k)) return;
        if (word.includes(k)) { got.add(k); $(".gtw-msg").textContent = ""; } else { bad.add(k); fuel--; $(".gtw-msg").textContent = ""; }
        if (solved()) return end(true); if (fuel <= 0) return end(false); draw();
      };
      // a hint shows one letter, and costs one fuel
      const hint = () => { if (over || fuel <= 1) return; const left = [...new Set([...word].filter((c) => c !== " " && !got.has(c)))]; if (!left.length) return;
        got.add(left[Math.floor(Math.random() * left.length)]); fuel--; hints++; $(".gtw-msg").textContent = "A letter for one fuel."; if (solved()) return end(true); draw(); };
      const end = (won) => {
        over = true; draw(); const S = stats();
        if (daily) NX.setData("guess-daily", { day: dayKey(), won, word });
        if (!two) { if (won) { S.won++; S.streak++; S.best = Math.max(S.best, S.streak); } else { S.lost++; S.streak = 0; } NX.setData("guess-stats", S); }
        $(".gtw-rocket").classList.add(won ? "go" : "out");
        $(".gtw-msg").innerHTML = (won ? `<b class="tv-good">${bad.size === 0 && !hints ? "Perfect, no misses!" : "You got it! Liftoff!"}</b>` : `<b class="tv-bad">Out of fuel. The word was ${word}.</b>`) + (!two && won && S.streak >= 2 ? ` <span class="tv-best">Win streak: ${S.streak}</span>` : "");
        const k = $(".gtw-keys"); k.innerHTML = `<div class="tv-endb" style="justify-content:center"><button class="btn primary" data-a="again">${two ? "New secret word" : daily ? "Play more words" : "Next word"}</button><button class="btn" data-a="home2">Change</button></div>`;
        k.onclick = null; k.querySelector("[data-a=again]").onclick = () => { if (two) pickTwo(); else { const p = NX.guessPick(theme); play(p.word, p.theme, false); } }; k.querySelector("[data-a=home2]").onclick = home;
      };
      body.addEventListener("keydown", (e) => { if (!$(".gtw-play") || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input")) return; if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); press(e.key); } else if (e.key === "Enter" && over) { e.preventDefault(); $("[data-a=again]").click(); } });
      win.guess = { home, play, press, hint, pickTwo, state: () => ({ word, theme: wTheme, fuel, over, two, daily, got: [...got], bad: [...bad], show: NX.guessShow(word, got) }) };
      if (opts && opts.daily) { if ((NX.data("guess-daily", {}) || {}).day === dayKey()) home(); else { const p = NX.guessDay(); play(p.word, p.theme, false, true); } }
      else if (opts && opts.theme && (NX.huntThemes[opts.theme] || opts.theme === "Any")) { theme = opts.theme; NX.setData("guess-theme", theme); const p = NX.guessPick(theme); play(p.word, p.theme, false); } else home();
    } };
})();

// ---------- Start: "7 times table", "practice the 12 times tables", "times tables 3" open Nebulux Math on it; "guess the word animals" starts a word ----------
(function () {
  if (!NX.parseQuick49) return;
  const p0 = NX.parseQuick49, q0 = NX.quick49, l0 = NX.quick49Label;
  NX.parseQuick49 = (q) => {
    const s = String(q || "").trim();
    let m = s.match(/^(?:practi[cs]e\s+)?(?:the\s+|my\s+)?(\d{1,2})\s*(?:x|times)\s+tables?$/i) || s.match(/^(?:practi[cs]e\s+)?(?:the\s+)?times\s+tables?\s+(?:for\s+|of\s+)?(\d{1,2})$/i);
    if (m && +m[1] >= 1 && +m[1] <= 12) return { kind: "table", n: +m[1] };
    m = s.match(/^(?:play\s+)?guess\s+the\s+word(?:\s+(?:with\s+)?([a-z]+))?$/i);
    if (m && m[1]) { const t = Object.keys(NX.huntThemes || {}).find((k) => k.toLowerCase() === m[1].toLowerCase()); if (t) return { kind: "guessw", t }; }
    if (/^(?:play\s+)?(?:today'?s\s+word|(?:the\s+)?word\s+of\s+the\s+day)$/i.test(s)) return { kind: "guessday" };
    return p0(q);
  };
  NX.quick49 = (r) => r && r.kind === "table" ? NX.open("math", { op: "mul", table: r.n }) : r && r.kind === "guessw" ? NX.open("guess", { theme: r.t }) : r && r.kind === "guessday" ? NX.open("guess", { daily: true }) : q0(r);
  NX.quick49Label = (r) => r && r.kind === "table" ? ["Practice the " + r.n + " times table", "Nebulux Math, 20 questions", "math"] : r && r.kind === "guessw" ? ["Guess the word: " + r.t, "Nebulux Guess the Word", "guess"] : r && r.kind === "guessday" ? ["Play today's word", "Nebulux Guess the Word, one word a day", "guess"] : l0(r);
})();

// ---------- Start > All apps tags the apps that are new in this version with "New" until you open them ----------
(function () {
  NX.newApps = ["translate", "radio", "journal", "study", "typing", "today", "habits", "money", "recipes", "podcasts", "space", "piano", "trivia", "countdowns", "elements", "wordhunt", "atlas", "pairs", "four", "math", "guess"];
  NX.newBadge = (id) => NX.me && NX.newApps.includes(id) && !(NX.data("seen-new", []) || []).includes(id);
  document.addEventListener("nx:winopen", (e) => { const id = e.detail; if (!NX.me || !NX.newApps.includes(id)) return; const S = NX.data("seen-new", []) || []; if (!S.includes(id)) { S.push(id); NX.setData("seen-new", S); } });
})();

// ---------- Sleep timer in Radio and Podcasts: stops the sound after 15, 30 or 60 minutes ----------
(function () {
  const STEPS = [0, 15, 30, 60];
  NX.sleepTimerAdd = (win, host, stop) => {
    if (!host || host.querySelector("[data-sleep]")) return;
    const b = document.createElement("button"); b.className = "wv-b nx-sleep"; b.dataset.sleep = "0"; b.title = "Sleep timer"; b.setAttribute("aria-label", "Sleep timer: off"); b.textContent = "Sleep";
    let t = 0, end = 0, tick = 0;
    const show = () => { const m = end ? Math.max(0, Math.ceil((end - Date.now()) / 60000)) : 0; b.textContent = end ? m + " min" : "Sleep"; b.classList.toggle("on", !!end); b.setAttribute("aria-label", end ? "Sleep timer: stops in " + m + " minutes" : "Sleep timer: off"); };
    const set = (mins) => { clearTimeout(t); clearInterval(tick); end = 0; b.dataset.sleep = String(mins);
      if (mins) { end = Date.now() + mins * 60000; t = setTimeout(() => { end = 0; b.dataset.sleep = "0"; clearInterval(tick); show(); stop(); NX.toast("The sleep timer stopped the sound."); }, mins * 60000); tick = setInterval(show, 15000); NX.toast("It will stop in " + mins + " minutes."); }
      show(); };
    b.onclick = () => set(STEPS[(STEPS.indexOf(+b.dataset.sleep) + 1) % STEPS.length]);
    host.appendChild(b);
    const c0 = win.onclose; win.onclose = () => { clearTimeout(t); clearInterval(tick); if (c0) c0(); };
    win.sleepTimer = { set, left: () => (end ? end - Date.now() : 0) };
  };
  document.addEventListener("nx:winopen", (e) => setTimeout(() => {
    const w = NX.wins.get(e.detail); if (!w) return;
    if (e.detail === "radio" && w.radio) NX.sleepTimerAdd(w, w.el.querySelector(".rd-player"), () => { if (w.radio.playing()) w.el.querySelector(".rd-play").click(); });
    if (e.detail === "podcasts" && w.podcasts) NX.sleepTimerAdd(w, w.el.querySelector(".pc-ctl"), () => { const a = w.podcasts.audio(); if (a && !a.paused) w.podcasts.toggle(); });
  }, 20));
})();
