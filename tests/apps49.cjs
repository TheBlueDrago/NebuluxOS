// Nebulux OS 4.8.1 apps, end to end in a browser: Nebulux Translate (finding the language, translating, swap, recent,
// meanings), Nebulux Radio (genres, search, play, favorites) and Nebulux Journal (writing, moods, streak, search).
// The online services give made-up answers, so the test never uses the internet. node tests/apps49.cjs [W H] (port 9333, muted)
const puppeteer = require("C:/nebulux-orbit/node_modules/puppeteer-core"), path = require("path"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.join(__dirname, "shots"), W = +process.argv[2] || 1366, H = +process.argv[3] || 768; let failed = 0; const ok = (c, m) => { if (!c) { failed++; console.log("FAIL", m); } else console.log("ok  ", m); };
(async () => {
  const b = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", protocolTimeout: 120000 }); const c = await b.createBrowserContext(), p = await c.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push("console: " + m.text()); });
  await p.evaluateOnNewDocument(() => {
    // a silent made-up radio stream, and made-up answers from the translation, dictionary and radio services
    const tone = () => { const sr = 8000, n = sr * 60, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), s = (o, t) => [...t].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0))); s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true); return URL.createObjectURL(new Blob([buf], { type: "audio/wav" })); };
    window.__calls = [];
    const f0 = window.fetch; window.fetch = async (u, o) => { u = String(u); window.__calls.push(u);
      if (u.includes("api.mymemory.translated.net")) { const q = decodeURIComponent(u.match(/[?&]q=([^&]*)/)[1]), lp = decodeURIComponent(u.match(/langpair=([^&]*)/)[1]); const D = { "en|es": { "Good morning, how are you?": "Buenos d&iacute;as, &iquest;c&oacute;mo est&aacute;s?", "hello": "hola" }, "es|en": { "Buenos d\u00edas, \u00bfc\u00f3mo est\u00e1s?": "Good morning, how are you?" }, "fr|es": { "Bonjour, je suis content de vous voir.": "Hola, me alegro de verte." } }; const t = (D[lp] || {})[q];
        return new Response(JSON.stringify(t ? { responseData: { translatedText: t }, responseStatus: 200 } : { responseData: { translatedText: "[" + lp + "] " + q }, responseStatus: 200 })); }
      if (u.includes("api.dictionaryapi.dev")) { const w = decodeURIComponent(u.split("/").pop()); if (w !== "happy") return new Response(JSON.stringify({ title: "No Definitions Found" }), { status: 404 });
        return new Response(JSON.stringify([{ word: "happy", phonetic: "/\u02c8h\u00e6pi/", phonetics: [{ text: "/\u02c8h\u00e6pi/" }], meanings: [{ partOfSpeech: "adjective", definitions: [{ definition: "Feeling or showing pleasure.", example: "a happy smile", synonyms: ["glad"] }], synonyms: ["cheerful", "joyful"] }] }])); }
      if (u.includes("wikipedia.org/api/rest_v1/page/summary/")) { const t = decodeURIComponent(u.split("/summary/")[1]); if (t === "Mercury") return new Response(JSON.stringify({ type: "disambiguation", extract: "Mercury may mean" }), { status: 200 }); if (t === "Mercury_(element)") return new Response(JSON.stringify({ type: "standard", extract: "Mercury is a liquid metal.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Mercury_(element)" } } }), { status: 200 }); if (/\(element\)/.test(t)) return new Response("{}", { status: 404 }); return new Response(JSON.stringify({ type: "standard", extract: t + (/^(Kenya|France)$/.test(t) ? " is a country." : " is a chemical element."), thumbnail: { source: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" }, content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/" + t } } }), { status: 200 }); }
      if (u.includes("wikipedia.org/api/rest_v1/feed/featured")) { const pg = (n, d) => ({ title: n.replace(/ /g, "_"), titles: { normalized: n }, description: d, extract: d + " More words.", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/" + n.replace(/ /g, "_") } } });
        return new Response(JSON.stringify({ tfa: pg("Andromeda Galaxy", "A spiral galaxy near the Milky Way"), mostread: { articles: [Object.assign(pg("Saturn", "Sixth planet from the Sun"), { views: 123456 }), pg("Jupiter", "Largest planet")] }, image: { title: "File:Orion Nebula.jpg", thumbnail: { source: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" }, image: { source: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" }, description: { text: "The Orion Nebula seen from a telescope." }, artist: { text: "NASA" } },
          news: [{ story: "<b>Scientists</b> launch a new space telescope.", links: [pg("Space telescope", "An observatory in space")] }], onthisday: [{ text: "The first person walks on the Moon.", year: 1969, pages: [pg("Apollo 11", "Spaceflight")] }] })); }
      if (u.includes("api.radio-browser.info")) { const st = (n, tags, cc) => ({ stationuuid: "id-" + n.replace(/\W/g, ""), name: n, url_resolved: window.__tone || (window.__tone = tone()), favicon: "", country: cc, tags });
        let L = [st("Nebula FM", "pop,hits", "United States"), st("Star Jazz", "jazz", "France"), st("Comet Rock", "rock", "Germany"), st("Nebula FM", "pop", "United States")];
        if (/tag=jazz/.test(u)) L = [st("Star Jazz", "jazz", "France"), st("Blue Note Live", "jazz,blues", "United States")];
        if (/name=lofi/.test(u)) L = [st("Lofi Orbit", "lofi,chill", "Japan")];
        return new Response(JSON.stringify(L)); }
      if (u.includes("themealdb.com")) { const img = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", meal = (id, n, c) => { const m = { idMeal: id, strMeal: n, strCategory: c, strArea: "Italian", strMealThumb: img, strTags: "Pasta,Quick", strYoutube: "https://www.youtube.com/watch?v=abc", strSource: "", strInstructions: "STEP 1\r\nBoil the water and add salt.\r\n\r\nSTEP 2\r\nCook the spaghetti for 10 minutes.\r\n\r\nSTEP 3\r\nMix with the sauce and serve." }; [["200g", "Spaghetti"], ["2 cloves", "Garlic"], ["1 tbs", "Olive Oil"]].forEach(([a, b], i) => { m["strMeasure" + (i + 1)] = a; m["strIngredient" + (i + 1)] = b; }); m.strIngredient4 = ""; return m; };
        const L = (a) => new Response(JSON.stringify({ meals: a }));
        if (/filter\.php\?c=/.test(u)) return L([{ idMeal: "1", strMeal: "Spaghetti Aglio", strMealThumb: img }, { idMeal: "2", strMeal: "Chicken Pasta", strMealThumb: img }]);
        if (/search\.php\?s=pancake/.test(u)) return L([meal("3", "Pancakes", "Dessert")]);
        if (/search\.php\?s=/.test(u)) return L(null);
        if (/filter\.php\?i=rice/.test(u)) return L([{ idMeal: "4", strMeal: "Fried Rice", strMealThumb: img }]);
        if (/filter\.php\?i=/.test(u)) return L(null);
        if (/lookup\.php\?i=(\d+)/.test(u)) return L([meal(u.match(/i=(\d+)/)[1], "Spaghetti Aglio", "Pasta")]);
        if (/random\.php/.test(u)) return L([meal("5", "Surprise Stew", "Beef")]); }
      if (u.includes("itunes.apple.com")) { const img = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", J = (o) => new Response(JSON.stringify(o)), tn = window.__tone || (window.__tone = tone());
        if (/toppodcasts/.test(u) && window.__failTop) throw new TypeError("Failed to fetch");
        if (/toppodcasts/.test(u)) return J({ feed: { entry: [{ id: { attributes: { "im:id": "11" } }, "im:name": { label: "Star Talk Daily" }, "im:artist": { label: "Nebula Media" }, "im:image": [{ label: img }] }, { id: { attributes: { "im:id": "12" } }, "im:name": { label: "History Hour" }, "im:artist": { label: "Time Folks" }, "im:image": [{ label: img }] }] } });
        if (/search\?media=podcast/.test(u)) return J({ results: [{ collectionId: 13, collectionName: "Science Friday Fun", artistName: "Lab People", artworkUrl600: img }] });
        if (/lookup\?/.test(u)) return J({ results: [{ wrapperType: "track", kind: "podcast", collectionId: 11, collectionName: "Star Talk Daily", artistName: "Nebula Media", artworkUrl600: img, primaryGenreName: "Science" },
          { wrapperType: "podcastEpisode", trackId: 901, trackName: "Why stars twinkle", releaseDate: "2026-12-01T10:00:00Z", trackTimeMillis: 60000, episodeUrl: tn, description: "<p>All about <b>stars</b>.</p>" },
          { wrapperType: "podcastEpisode", trackId: 902, trackName: "Black holes for kids", releaseDate: "2026-11-24T10:00:00Z", trackTimeMillis: 1800000, episodeUrl: tn, description: "A simple look at black holes." }] }); }
      if (u.includes("ll.thespacedevs.com")) { const t = (h) => new Date(Date.now() + h * 3600e3).toISOString();
        return new Response(JSON.stringify({ results: [{ id: "L1", name: "Comet 9 | Star Mapper", mission: "Star Mapper", lsp_name: "Nebula Rockets", location: "Cape Test, FL, USA", net: t(2), status: { abbrev: "Go", name: "Go for Launch" }, net_precision: { abbrev: "MIN" }, image: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" }, { id: "L2", name: "Orbiter X | Moon Lander", lsp_name: "Moon Co", location: "Test Site", net: t(80), status: { abbrev: "TBD", name: "To Be Determined" }, net_precision: { abbrev: "MON" }, image: "" }] })); }
      if (u.includes("images-api.nasa.gov")) { const it = (id, n) => ({ data: [{ nasa_id: id, title: n, description: "A <b>bright</b> nebula far away.", date_created: "2019-05-01T00:00:00Z" }], links: [{ rel: "preview", href: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" }] });
        return new Response(JSON.stringify({ collection: { items: /q=galaxy/i.test(u) ? [it("G1", "Spiral Galaxy")] : [it("N1", "Crab Nebula"), it("N2", "Orion Nebula"), it("N3", "Eagle Nebula")] } })); }
      if (u.includes("opentdb.com")) { if (window.__tvFail) return new Response("{}", { status: 503 }); const e = encodeURIComponent; const q = (n) => ({ type: "multiple", difficulty: "easy", category: e("Science: Nature"), question: e("Question number " + n + " & more?"), correct_answer: e("Right " + n), incorrect_answers: [e("Wrong a"), e("Wrong b"), e("Wrong c")] });
        return new Response(JSON.stringify({ response_code: 0, results: [...Array(9)].map((_, i) => q(i + 1)).concat([{ type: "boolean", difficulty: "hard", category: e("History"), question: e("The Moon is made of cheese."), correct_answer: "False", incorrect_answers: ["True"] }]) })); }
      if (u.includes("date.nager.at")) { const d = (n) => { const x = new Date(Date.now() + n * 864e5); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
        return new Response(JSON.stringify([{ date: d(20), localName: "Star Day", name: "Star Day" }, { date: d(40), localName: "Fete du Ciel", name: "Sky Day" }, { date: d(40), localName: "Fete du Ciel", name: "Sky Day" }])); }
      return f0(u, o); };
  });
  await p.setViewport({ width: W, height: H }); await p.goto("file:///C:/NebuluxOS/index.html?fast"); await wait(500);
  await require("C:/NebuluxOS/tests/setup.cjs")(p, "Ada", "nebula1");
  const shot = async (n) => { await wait(500); await p.screenshot({ path: path.join(OUT, "apps49-" + n + "-" + W + ".png") }); };
  const T = ".win[data-app=translate] ";

  // ---------- Nebulux Translate ----------
  ok(await p.evaluate(() => ["en", "es", "fr", "de", "ru", "uk", "ja", "ko", "zh-CN", "ar", "hi", "el", "he"].every((l, i) => NX.langGuess(["Where is the library, and what time is it?", "\u00bfD\u00f3nde est\u00e1 la biblioteca y qu\u00e9 hora es?", "O\u00f9 est la biblioth\u00e8que et quelle heure est-il?", "Wo ist die Bibliothek und wie sp\u00e4t ist es?", "\u0413\u0434\u0435 \u0431\u0438\u0431\u043b\u0438\u043e\u0442\u0435\u043a\u0430?", "\u0414\u0435 \u0431\u0456\u0431\u043b\u0456\u043e\u0442\u0435\u043a\u0430? \u0407\u0457", "\u56f3\u66f8\u9928\u306f\u3069\u3053\u3067\u3059\u304b", "\ub3c4\uc11c\uad00\uc774 \uc5b4\ub514\uc5d0 \uc788\uc5b4\uc694", "\u56fe\u4e66\u9986\u5728\u54ea\u91cc", "\u0623\u064a\u0646 \u0627\u0644\u0645\u0643\u062a\u0628\u0629", "\u092a\u0941\u0938\u094d\u0924\u0915\u093e\u0932\u092f \u0915\u0939\u093e\u0901 \u0939\u0948", "\u03a0\u03bf\u03cd \u03b5\u03af\u03bd\u03b1\u03b9 \u03b7 \u03b2\u03b9\u03b2\u03bb\u03b9\u03bf\u03b8\u03ae\u03ba\u03b7", "\u05d0\u05d9\u05e4\u05d4 \u05d4\u05e1\u05e4\u05e8\u05d9\u05d9\u05d4"][i]) === l)), "Translate finds the language of 13 languages by itself");
  ok(await p.evaluate(() => { const t = (src, M) => NX.translatePick(src, { responseData: { translatedText: M[0][0] }, matches: M.map(([tr, q, m, c]) => ({ translation: tr, quality: q, match: m, "created-by": c || "MateCat" })) });
    return t("hello", [["testvalue", 74, 1], ["hello", 74, 0.99], ["Murciano", 74, 0.99], ["hola", 0, 0.99], ["hola", 74, 0.99], ["hello", 74, 0.99], ["hola", 74, 0.99], ["hola", 74, 0.99]]) === "hola"
      && t("Good morning, how are you?", [["Ahora que no estás, que no te puedo ver", 0, 1, "Public_Corpora"], ["Buenos días, ¿cómo está? ", 74, 0.99], ["Buenos días ¿cómo estás?", 74, 0.99], ["Buen día como estás", 74, 0.98], ["Buenos días como estas?", 74, 0.98], ["Buenos días como estas?", 74, 0.97]]) === "Buenos días ¿cómo estás?"; }), "Translate picks the answer most translations agree on, not a stray one (hello is hola)");
  await p.evaluate(() => { NX.closeAll(); NX.open("translate"); }); await wait(500);
  ok(await p.evaluate((T) => document.querySelector(T + ".tr-from").value === "auto" && document.querySelector(T + ".tr-to").options.length === 35, T), "Translate opens with Find the language and 35 languages to pick");
  await p.click(T + ".tr-in"); await p.keyboard.type("Good morning, how are you?"); await wait(500);
  ok(await p.evaluate((T) => document.querySelector(T + ".tr-out").textContent === "Buenos d\u00edas, \u00bfc\u00f3mo est\u00e1s?" && /English found/.test(document.querySelector(T + ".tr-det").textContent), T), "typing English shows Spanish (and says it found English)");
  ok(await p.evaluate((T) => { const h = NX.data("tr-hist", []); return h.length === 1 && h[0].from === "en" && /Good morning/.test(document.querySelector(T + ".tr-hl").textContent); }, T), "the translation goes in Recent");
  await p.evaluate((T) => document.querySelector(T + "[data-a=star]").click(), T); await wait(100);
  ok(await p.evaluate((T) => { const B = NX.data("tr-book", []); return B.length === 1 && B[0].text === "Good morning, how are you?" && document.querySelector(T + "[data-a=star]").classList.contains("on"); }, T), "the star keeps a translation in the Phrasebook");
  await p.evaluate((T) => document.querySelector(T + "[data-hv=book]").click(), T); await wait(100);
  ok(await p.evaluate((T) => document.querySelectorAll(T + "[data-bk]").length === 1 && /Buenos d/.test(document.querySelector(T + ".tr-hl").textContent), T), "and Phrasebook lists it");
  await p.evaluate((T) => document.querySelector(T + "[data-hv=recent]").click(), T);
  await shot("translate");
  await p.click(T + ".tr-swap"); await wait(400);
  ok(await p.evaluate((T) => document.querySelector(T + ".tr-from").value === "es" && document.querySelector(T + ".tr-to").value === "en" && document.querySelector(T + ".tr-out").textContent === "Good morning, how are you?", T), "Swap turns it around: Spanish back to English");
  ok(await p.evaluate(() => { const s = NX.data("tr-langs", {}); return s.from === "es" && s.to === "en"; }), "and Translate remembers the languages for next time");
  await p.evaluate((T) => { const f = document.querySelector(T + ".tr-from"); f.value = "auto"; f.dispatchEvent(new Event("change")); const t = document.querySelector(T + ".tr-to"); t.value = "es"; t.dispatchEvent(new Event("change")); const i = document.querySelector(T + ".tr-in"); i.value = "Bonjour, je suis content de vous voir."; i.dispatchEvent(new Event("input")); }, T); await wait(500);
  ok(await p.evaluate((T) => document.querySelector(T + ".tr-out").textContent === "Hola, me alegro de verte." && /French found/.test(document.querySelector(T + ".tr-det").textContent), T), "French typed in goes to Spanish by itself");
  const long = await p.evaluate(async () => { window.__calls = []; await NX.translate("One. ".repeat(200), "en", "de"); return window.__calls.filter((u) => u.includes("mymemory")).length; });
  ok(long >= 3, "long text is translated in pieces (" + long + " pieces for 1,000 letters)");
  await p.click(T + "[data-a=clear]"); await wait(200);
  ok(await p.evaluate((T) => document.querySelector(T + ".tr-in").value === "" && document.querySelector(T + ".tr-out").textContent === "", T), "Clear empties both sides");
  // Meanings
  await p.click(T + ".tr-tab[data-t=df]"); await wait(200); await p.keyboard.type("happy"); await p.keyboard.press("Enter"); await wait(400);
  ok(await p.evaluate((T) => { const r = document.querySelector(T + ".tr-dres"); return /adjective/.test(r.textContent) && /Feeling or showing pleasure/.test(r.textContent) && r.querySelectorAll(".tr-chip").length === 3; }, T), "Meanings shows what a word means, an example and words that mean the same");
  await shot("meanings");
  await p.evaluate((T) => document.querySelector(T + ".tr-chip[data-w=glad]").click(), T); await wait(400);
  ok(await p.evaluate((T) => /No meaning found for "glad"/.test(document.querySelector(T + ".tr-dres").textContent) && document.querySelector(T + ".tr-find input").value === "glad", T), "pressing a word looks it up (and says so when there's no meaning)");

  // ---------- Nebulux Radio ----------
  const R = ".win[data-app=radio] ";
  await p.evaluate(() => { NX.closeAll(); NX.open("radio"); }); await wait(600);
  ok(await p.evaluate((R) => { const L = document.querySelectorAll(R + ".rd-s"); return L.length === 3 && /Nebula FM/.test(L[0].textContent) && document.querySelector(R + ".tr-chip.on").textContent === "Top"; }, R), "Radio opens on the top stations (and shows each one once)");
  await p.evaluate((R) => document.querySelector(R + "[data-g='4']").click(), R); await wait(400);
  ok(await p.evaluate((R) => [...document.querySelectorAll(R + ".rd-s b")].map((x) => x.textContent).join() === "Star Jazz,Blue Note Live" && window.__calls.some((u) => /tag=jazz/.test(u)), R), "Jazz shows jazz stations");
  await p.click(R + ".rd-find input"); await p.keyboard.type("lofi"); await p.keyboard.press("Enter"); await wait(400);
  ok(await p.evaluate((R) => document.querySelectorAll(R + ".rd-s").length === 1 && /Lofi Orbit/.test(document.querySelector(R + ".rd-s").textContent) && !document.querySelector(R + ".tr-chip.on"), R), "searching finds a station by name");
  await p.click(R + ".rd-s"); await wait(900);
  ok(await p.evaluate((R) => { const w = NX.wins.get("radio").radio; return w.playing() && !document.querySelector(R + ".rd-player").hidden && /Lofi Orbit/.test(document.querySelector(R + ".rd-player b").textContent) && document.querySelector(R + ".rd-s").classList.contains("on"); }, R), "pressing a station plays it, with the player at the bottom");
  ok(await p.evaluate(() => { const n = NX.nowPlaying && NX.nowPlaying(); return !!n && n.app === "Nebulux Radio" && n.name === "Lofi Orbit" && n.playing; }), "Quick settings and the lock screen show the station under Now playing");
  await p.click(R + ".rd-player .rd-fav"); await wait(200);
  ok(await p.evaluate(() => NX.data("radio-fav", []).length === 1 && NX.data("radio-fav", [])[0].name === "Lofi Orbit"), "the star keeps a station in Favorites");
  await shot("radio");
  await p.click(R + ".rd-play"); await wait(300);
  ok(await p.evaluate(() => !NX.wins.get("radio").radio.playing()), "the big button stops it");
  await p.click(R + ".rd-play"); await wait(500);
  ok(await p.evaluate(() => { const w = NX.wins.get("radio"); const b = w.el.querySelector("[data-sleep]"); b.click(); const one = b.dataset.sleep === "15" && /15 min/.test(b.textContent); b.click(); b.click(); b.click(); return one && b.dataset.sleep === "0" && b.textContent === "Sleep"; }), "Radio has a sleep timer (15, 30, 60 minutes, then off)");
  ok(await p.evaluate(() => new Promise((ok) => { const w = NX.wins.get("radio"); w.sleepTimer.set(0.01); setTimeout(() => ok(!w.radio.playing()), 1200); })), "and when it runs out the music stops");
  await p.evaluate(() => NX.closeAll()); await p.evaluate(() => NX.open("radio")); await wait(500);
  ok(await p.evaluate((R) => document.querySelector(R + ".tr-chip.on").dataset.g === "fav" && /Lofi Orbit/.test(document.querySelector(R + ".rd-list").textContent), R), "Radio opens on your Favorites once you have some");
  await p.evaluate(() => NX.closeAll());
  ok(await p.evaluate(() => NX.radioNow() === null && !(NX.nowPlaying && NX.nowPlaying())), "closing Radio stops the music (and Now playing goes away)");

  // ---------- Nebulux Journal ----------
  const J = ".win[data-app=journal] ";
  await p.evaluate(() => { const k = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }; NX.setData("journal", { [k(1)]: { text: "Went to the park with my dog.", mood: 3, t: 1 }, [k(2)]: { text: "Rainy day, read a book.", mood: 2, t: 1 } }); NX.open("journal"); }); await wait(500);
  ok(await p.evaluate((J) => document.querySelector(J + ".jr-stats b").textContent === "2" && document.querySelectorAll(J + ".jr-e").length === 2 && document.querySelectorAll(J + ".jr-d.has").length >= (new Date().getDate() > 2 ? 2 : 0), J), "Journal shows past pages, colored days and a 2-day streak");
  ok(await p.evaluate((J) => { const h = document.querySelector(J + ".jr-head h2").textContent, d = new Date(); return h.includes(String(d.getDate())) && !document.querySelector(J + ".jr-prompt").hidden && document.querySelector(J + ".jr-prompt span").textContent.length > 5; }, J), "it opens on today, with a prompt to start");
  await p.click(J + ".jr-text"); await p.keyboard.type("Finished my science project and played chess."); await p.click(J + ".jr-mood[data-mood='4']"); await wait(800);
  ok(await p.evaluate((J) => { const E = NX.data("journal", {}), d = new Date(), k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); return E[k] && /science project/.test(E[k].text) && E[k].mood === 4 && document.querySelector(J + ".jr-mood.on").textContent === "Great" && /7 words/.test(document.querySelector(J + ".jr-wc").textContent); }, J), "writing saves today's page with how you felt and counts the words");
  ok(await p.evaluate((J) => /^3/.test(document.querySelector(J + ".jr-stats b").textContent) && NX.journalStreak() === 3, J), "and the streak goes up to 3 days");
  await shot("journal");
  await p.click(J + ".jr-q"); await p.keyboard.type("dog"); await wait(200);
  ok(await p.evaluate((J) => { const L = document.querySelectorAll(J + ".jr-e"); return L.length === 1 && /park/.test(L[0].textContent); }, J), "search finds the page with a word in it");
  await p.click(J + ".jr-e"); await wait(200);
  ok(await p.evaluate((J) => document.querySelector(J + ".jr-text").value === "Went to the park with my dog." && document.querySelector(J + ".jr-mood.on").textContent === "Good", J), "pressing a page opens it");
  ok(await p.evaluate(async () => { const path = await NX.journalExport(); if (!path) return false; const t = await NX.fs.read(path); return /^My journal/.test(t) && /park with my dog/.test(t) && / - Good/.test(t); }), "Save as file puts every journal page in My journal.txt in Documents");
  ok(await p.evaluate(() => { const b = NX.backupMake(); return !!b.data.journal && !!b.data["radio-fav"] && !!b.data["tr-hist"]; }), "Nebulux Backup keeps the journal, radio favorites and recent translations");
  // the daily reminder
  await p.evaluate((J) => { const s = document.querySelector(J + "[data-a=remh]"); s.value = "19"; s.dispatchEvent(new Event("change")); const c = document.querySelector(J + "[data-a=rem]"); c.checked = true; c.dispatchEvent(new Event("change")); }, J); await wait(100);
  ok(await p.evaluate(() => { const R = NX.data("journal-remind", {}); return R.on === true && R.h === 19; }), "Journal can remind you every day at the hour you pick");
  ok(await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); const at = (h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 5).getTime(); const early = NX.journalRemindCheck(at(18)), on = NX.journalRemindCheck(at(19)), twice = NX.journalRemindCheck(at(20)); return !early && on && !twice && NX.notes.some((n) => /Time to write in Nebulux Journal/.test(n.text)); }), "the reminder comes once, at that hour, on a day with an empty page");
  ok(await p.evaluate(() => !NX.journalRemindCheck(new Date().setHours(23, 0, 0, 0))), "and not on a day you already wrote");
  await p.evaluate(() => NX.closeAll());

  // ---------- Nebulux Study ----------
  const S = ".win[data-app=study] ";
  ok(await p.evaluate(() => NX.studyCheck("Adios", "adiós") && NX.studyCheck(" mexico city!", "Mexico City") && NX.studyCheck("brasilia", "Brasília") && NX.studyCheck("canbera", "Canberra") && !NX.studyCheck("cat", "car") && NX.studyCheck("dog", "dog / hound") && !NX.studyCheck("", "x")), "Study checks typed answers fairly: case, accents, spaces and one wrong letter in long words");
  ok(await p.evaluate(() => { const L = NX.studyParse("cat - gato\ndog\tperro\nbird = pájaro\n\nnothing here\nsun: sol"); return L.length === 4 && L[0][1] === "gato" && L[1][1] === "perro" && L[2][1] === "pájaro" && L[3][0] === "sun"; }), "pasting a list makes a card from each line (dash, tab, equals or colon)");
  ok(await p.evaluate(() => { const c = { box: 0, due: 0 }, now = new Date(2026, 0, 10, 15).getTime(); NX.studyGrade(c, "good", now); const a = c.box === 1 && new Date(c.due).getDate() === 11; NX.studyGrade(c, "easy", now); const b = c.box === 3 && new Date(c.due).getDate() === 17; NX.studyGrade(c, "again", now); return a && b && c.box === 0 && c.due === now; }), "a card you know waits longer each time, and a missed card comes back now");
  await p.evaluate(() => { NX.closeAll(); NX.open("study"); }); await wait(500);
  ok(await p.evaluate((S) => document.querySelectorAll(S + ".sd-deck").length === 2 && /Spanish basics/.test(document.querySelector(S + ".sd-decks").textContent) && /8 to study today/.test(document.querySelector(S + ".sd-deck").textContent), S), "Study starts with two sample decks, 8 cards to study in each");
  await shot("study");
  await p.click(S + "[data-s='0']"); await wait(300);
  ok(await p.evaluate((S) => /hello/.test(document.querySelector(S + ".sd-card").textContent) && document.querySelector(S + ".sd-grade").hidden, S), "Study shows the front of the first card");
  await p.keyboard.press("Space"); await wait(300);
  ok(await p.evaluate((S) => /hola/.test(document.querySelector(S + ".sd-card").textContent) && !document.querySelector(S + ".sd-grade").hidden, S), "Space flips it to the answer, with Again, Good and Easy");
  await shot("study-card");
  await p.click(S + "[data-g=again]"); await wait(250);
  ok(await p.evaluate(() => { const s = NX.wins.get("study").study.state(); return s.queue === 7 && s.done === 0; }), "Again puts the card back at the end to see once more");
  for (let i = 0; i < 8; i++) { await p.evaluate(() => NX.wins.get("study").study.flip()); await p.evaluate(() => NX.wins.get("study").study.grade("good")); }
  await wait(300);
  ok(await p.evaluate((S) => /Nice work/.test(document.querySelector(S + ".sd-done").textContent) && /8 cards/.test(document.querySelector(S + ".sd-done").textContent), S), "going through every card ends with how many you studied");
  await p.click(S + "[data-a=back2]"); await wait(250);
  ok(await p.evaluate((S) => /all done for today/.test(document.querySelector(S + ".sd-deck").textContent) && NX.data("study", {}).decks[0].cards.every((c) => c.box === 1 && c.due > Date.now()), S), "and the deck is done for today, coming back tomorrow");
  // Quiz
  await p.evaluate(() => { const D = NX.wins.get("study").study.data(); D.decks[1].cards = D.decks[1].cards.slice(0, 2); NX.studySave(D); NX.wins.get("study").study.quiz(1); }); await wait(300);
  const q1 = await p.evaluate((S) => document.querySelector(S + ".sd-face b").textContent, S), A = { France: "paris", Japan: "osaka" };
  await p.type(S + ".sd-ans input", A[q1]); await p.keyboard.press("Enter"); await wait(200);
  ok(await p.evaluate((S, q1) => { const r = document.querySelector(S + ".sd-res"); return q1 === "France" ? r.classList.contains("ok") && /Right/.test(r.textContent) : r.classList.contains("no") && /Tokyo/.test(r.textContent); }, S, q1), "Quiz checks the typed answer (and shows the right one when it's wrong)");
  await p.keyboard.press("Enter"); await wait(200);
  const q2 = await p.evaluate((S) => document.querySelector(S + ".sd-face b").textContent, S);
  await p.type(S + ".sd-ans input", A[q2]); await p.keyboard.press("Enter"); await wait(200); await p.keyboard.press("Enter"); await wait(300);
  ok(await p.evaluate((S) => /1 out of 2 right/.test(document.querySelector(S + ".sd-done").textContent), S), "and ends with the score (1 out of 2)");
  // a new deck from a pasted list
  await p.evaluate(() => NX.wins.get("study").study.home()); await wait(200);
  await p.click(S + "[data-a=new]"); await wait(200); await p.keyboard.type("Science words"); await p.keyboard.press("Enter"); await wait(300);
  await p.evaluate((S) => { document.querySelector(S + ".sd-paste").open = true; document.querySelector(S + "[data-f=list]").value = "photosynthesis - how plants make food from light\ngravity - the pull between masses\natom - the smallest bit of an element"; document.querySelector(S + "[data-a=paste]").click(); }, S); await wait(300);
  ok(await p.evaluate((S) => { const d = NX.data("study", {}).decks[0]; return d.name === "Science words" && d.cards.length === 3 && document.querySelectorAll(S + ".sd-c").length === 3; }, S), "New deck plus Paste a whole list makes a deck of 3 cards");
  await shot("study-edit");
  await p.evaluate(() => NX.closeAll());

  // ---------- Nebulux Typing ----------
  const Y = ".win[data-app=typing] ";
  ok(await p.evaluate(() => { const a = NX.typingScore("the cat", "the cat", 6000), b = NX.typingScore("thx", "the", 60000); return a.wpm === 14 && a.acc === 100 && b.acc === 67 && b.ok === 2; }), "words per minute and accuracy are counted right");
  await p.evaluate(() => { NX.closeAll(); NX.open("typing"); }); await wait(400);
  ok(await p.evaluate((Y) => document.querySelectorAll(Y + ".ty-l[data-l]").length === 9 && !!document.querySelector(Y + ".ty-l.own") && /Not tried yet/.test(document.querySelector(Y + ".ty-l").textContent), Y), "Typing lists 9 lessons, from the home row to a one-minute test, plus Your own words");
  await p.click(Y + "[data-l='1']"); await wait(300);
  const tgt = await p.evaluate(() => NX.wins.get("typing").typing.state().target);
  ok(await p.evaluate((Y, c) => document.querySelector(Y + ".ty-k.next").dataset.k === c && document.activeElement === document.querySelector(Y + ".ty-in"), Y, tgt[0]), "a lesson lights up the first key on the keyboard and is ready to type");
  await p.keyboard.type(tgt.slice(0, 5) + "x"); await wait(150);
  ok(await p.evaluate((Y) => { const s = document.querySelectorAll(Y + ".ty-text span"); return s[0].className === "ok" && s[5].className === "no" && s[6].className === "cur"; }, Y), "letters typed right turn bright, a wrong one turns red");
  await shot("typing");
  await p.keyboard.press("Backspace"); await wait(100);
  await p.keyboard.type(tgt.slice(5)); await wait(300);
  ok(await p.evaluate((Y) => { const s = NX.wins.get("typing").typing.state(); return s.over && /words per minute/.test(document.querySelector(Y + ".ty-end").textContent) && !!NX.data("typing-best", {}).homew; }, Y), "finishing the text shows words per minute and accuracy, and keeps your best");
  await p.click(Y + "[data-a=menu2]"); await wait(200);
  ok(await p.evaluate((Y) => /Best \d+ WPM/.test(document.querySelectorAll(Y + ".ty-l")[1].textContent), Y), "the lesson list shows your best score");
  ok(await p.evaluate(() => NX.typingClean("  \u201cHi\u201d\n\n  it\u2019s   me\u2014ok  ") === '"Hi" it\'s me-ok'), "pasted text gets plain quotes and single spaces");
  await p.click(Y + "[data-a=own]"); await wait(200);
  await p.evaluate((Y) => { document.querySelector(Y + ".ty-own textarea").value = "ab"; }, Y); await p.click(Y + "[data-a=ownGo]"); await wait(100);
  ok(await p.evaluate((Y) => /few more words/.test(document.querySelector(Y + ".ty-own .s-msg").textContent), Y), "too little text asks for more words");
  await p.evaluate((Y) => { document.querySelector(Y + ".ty-own textarea").value = "My spelling\n words: friend, because"; }, Y); await p.click(Y + "[data-a=ownGo]"); await wait(200);
  ok(await p.evaluate(() => { const s = NX.wins.get("typing").typing.state(); return s.lesson === "own" && s.target === "My spelling words: friend, because"; }), "Your own words practices the pasted text");
  { const t2 = await p.evaluate(() => NX.wins.get("typing").typing.state().target); await p.keyboard.type(t2); await wait(300); }
  ok(await p.evaluate(() => NX.wins.get("typing").typing.state().over && !!NX.data("typing-best", {}).own), "finishing your own words keeps a best score too");
  await p.click(Y + "[data-a=again2]"); await wait(200);
  ok(await p.evaluate(() => { const s = NX.wins.get("typing").typing.state(); return s.lesson === "own" && !s.over && s.typed === ""; }), "Again replays your own words");
  await p.evaluate(() => NX.closeAll());

  // Study: From Translate
  await p.evaluate(() => { NX.closeAll(); NX.open("study"); }); await wait(500);
  await p.evaluate(() => document.querySelector(".win[data-app=study] [data-a=fromtr]").click()); await wait(200);
  ok(await p.evaluate(() => { const d = NX.data("study", {}).decks.find((x) => x.name === "From Translate"); return d && d.cards.length >= 2 && d.cards.some((c) => c.q === "Good morning, how are you?" && /Buenos/.test(c.a)) && /From Translate/.test(document.querySelector(".win[data-app=study] .sd-decks").textContent); }), "Study can make a deck from your recent translations");
  ok(await p.evaluate(() => { const r = NX.studyFromTranslate(); return r.added === 0; }), "and doing it again doesn't add the same cards twice");
  await p.evaluate(() => { const D = NX.data("study", {}); D.decks = D.decks.filter((x) => x.name !== "From Translate"); NX.setData("study", D); NX.closeAll(); }); await wait(300);

  // ---------- Nebulux Today ----------
  const D2 = ".win[data-app=today] ";
  await p.evaluate(() => { NX.closeAll(); NX.setData("today-tab", "news"); NX.open("today"); }); await wait(600);
  ok(await p.evaluate((D2) => /Scientists launch a new space telescope/.test(document.querySelector(D2 + ".td-body").textContent) && document.querySelector(D2 + ".tr-chip.on").dataset.t === "news", D2), "Today opens on the news of the day");
  await shot("today");
  await p.evaluate((D2) => document.querySelector(D2 + "[data-t=read]").click(), D2); await wait(200);
  ok(await p.evaluate((D2) => { const c = document.querySelectorAll(D2 + ".td-card"); return c.length === 2 && /#1 · 123,456 views/.test(c[0].textContent) && /Saturn/.test(c[0].textContent); }, D2), "Most read lists the articles with their views");
  await p.evaluate((D2) => document.querySelector(D2 + "[data-t=otd]").click(), D2); await wait(200);
  ok(await p.evaluate((D2) => /1969/.test(document.querySelector(D2 + ".td-otd").textContent) && /walks on the Moon/.test(document.querySelector(D2 + ".td-otd").textContent), D2), "On this day shows what happened, by year");
  await p.evaluate((D2) => document.querySelector(D2 + "[data-t=pic]").click(), D2); await wait(200);
  ok(await p.evaluate((D2) => /Orion Nebula/.test(document.querySelector(D2 + ".td-pic figcaption").textContent) && /By NASA/.test(document.querySelector(D2 + ".td-pic").textContent), D2), "Picture of the day shows the picture, what it is and who made it");
  await p.evaluate((D2) => document.querySelector(D2 + "[data-t=feat]").click(), D2); await wait(200);
  ok(await p.evaluate((D2) => /Andromeda Galaxy/.test(document.querySelector(D2 + ".td-feat h2").textContent) && NX.data("today-tab", "") === "feat", D2), "Featured shows the article of the day, and Today remembers the tab");
  await p.evaluate((D2) => document.querySelector(D2 + ".td-feat [data-u]").click(), D2); await wait(500);
  ok(await p.evaluate(() => !!NX.wins.get("google") || !!document.querySelector(".win[data-app=google]")), "Read the whole article opens it in the browser");
  await p.evaluate(() => NX.closeAll());

  // ---------- Translate from Nebulux Write ----------
  await p.evaluate(() => { NX.closeAll(); NX.open("write"); }); await wait(600);
  ok(await p.evaluate(() => !!document.querySelector(".win[data-app=write] [data-trb]")), "Nebulux Write has a Translate button");
  await p.evaluate(() => { const pg = document.querySelector(".win[data-app=write] .wr-page"); pg.innerHTML = "<p>hello</p>"; const r = document.createRange(); r.selectNodeContents(pg.querySelector("p")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.querySelector(".win[data-app=write] [data-trb]").click(); }); await wait(600);
  ok(await p.evaluate((T) => { const w = document.querySelector(T); return !!w && w.querySelector(".tr-in").value === "hello"; }, T), "and it sends the picked words to Translate");
  await p.evaluate(() => NX.closeAll());

  // ---------- desktop widgets ----------
  await p.evaluate(() => { NX.setPref("deskWidgets", ["study", "journal"]); NX.deskWidgets(); }); await wait(200);
  ok(await p.evaluate(() => { const s = document.querySelector("#nx-dwidgets [data-dw=study]"), j = document.querySelector("#nx-dwidgets [data-dw=journal]"); return !!s && /to study today|All caught up/.test(s.textContent) && !!j && /Today's page is written/.test(j.textContent) && /3-day streak/.test(j.textContent); }), "Study and Journal widgets show cards to study and the writing streak on the desktop");
  await p.evaluate(() => document.querySelector("#nx-dwidgets [data-dw=journal]").click()); await wait(400);
  ok(await p.evaluate(() => !!NX.wins.get("journal")), "pressing the Journal widget opens Journal");
  await p.evaluate(() => { NX.closeAll(); NX.setPref("deskWidgets", []); NX.deskWidgets(); });

  // ---------- Start and Quick Search ----------
  ok(await p.evaluate(() => { const P = NX.parseQuick49; const a = P("translate thank you to French"), b = P("good night in japanese"), c = P("define happy"), d = P("what does curious mean?"), e = P("play jazz radio"), f = P("radio BBC");
    return a.kind === "translate" && a.text === "thank you" && a.to === "fr" && b.to === "ja" && b.text === "good night" && c.word === "happy" && d.word === "curious" && e.kind === "radio" && e.q === "jazz" && f.q === "BBC" && !P("files in documents") && !P("play music") && !P("weather"); }), "Start understands translate ... to French, ... in Japanese, define, what does ... mean and radio");
  await p.evaluate(() => NX.quick49(NX.parseQuick49("translate hello to Spanish"))); await wait(500);
  ok(await p.evaluate((T) => { const w = document.querySelector(T); return !!w && w.querySelector(".tr-in").value === "hello" && w.querySelector(".tr-to").value === "es" && w.querySelector(".tr-out").textContent === "hola"; }, T), "and translate hello to Spanish opens Translate with the answer");
  await p.evaluate(() => NX.quick49(NX.parseQuick49("define happy"))); await wait(500);
  ok(await p.evaluate((T) => !document.querySelector(T + "[data-p=df]").hidden && /Feeling or showing pleasure/.test(document.querySelector(T + ".tr-dres").textContent), T), "define happy shows its meaning");
  await p.evaluate(() => NX.closeAll());

  // ---------- Nebulux Habits ----------
  ok(await p.evaluate(() => { const k = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), t = new Date(2026, 5, 10, 12), b = (n) => { const x = new Date(t); x.setDate(x.getDate() - n); return k(x); };
    const h = { days: [], done: { [b(1)]: 1, [b(2)]: 1, [b(3)]: 1, [b(5)]: 1 } }, a = NX.habitStreak(h, t); h.done[b(0)] = 1; const c = NX.habitStreak(h, t);
    const wk = { days: [1, 3, 5], done: {} }; for (let i = 0; i < 14; i++) { const x = new Date(t); x.setDate(x.getDate() - i); if ([1, 3, 5].includes(x.getDay())) wk.done[k(x)] = 1; }
    return a === 3 && c === 4 && NX.habitStreak(wk, t) >= 6 && NX.habitRate({ days: [], done: { [b(0)]: 1 } }, 10, t) === 10; }), "Habits counts days in a row (today doesn't break it, and days a habit isn't for are skipped)");
  await p.evaluate(() => NX.open("habits")); await wait(500);
  const HB = ".win[data-app=habits] ";
  ok(await p.evaluate((HB) => document.querySelectorAll(HB + ".hb-empty [data-quick]").length === 6 && /Add a habit/.test(document.querySelector(HB + ".hb-sum").textContent), HB), "Habits starts with ideas to pick from");
  await p.evaluate((HB) => document.querySelector(HB + ".hb-empty [data-quick]").click(), HB); await wait(200);
  await p.evaluate((HB) => document.querySelector(HB + "[data-a=add]").click(), HB); await wait(200);
  await p.evaluate((HB) => { document.querySelector(HB + ".hb-name").value = "Practice piano"; document.querySelector(HB + "[data-d='0']").click(); document.querySelector(HB + "[data-d='6']").click(); document.querySelector(HB + "[data-a=ok]").click(); }, HB); await wait(300);
  ok(await p.evaluate((HB) => { const L = NX.data("habits", {}).list; return L.length === 2 && L[0].name === "Drink 8 glasses of water" && L[1].name === "Practice piano" && L[1].days.join() === "1,2,3,4,5" && document.querySelectorAll(HB + ".hb-row").length === 2; }, HB), "a habit can be just for some days (Practice piano, weekdays)");
  await p.evaluate((HB) => document.querySelector(HB + ".hb-row [data-a=chk]").click(), HB); await wait(200);
  ok(await p.evaluate((HB) => { const r = document.querySelector(HB + ".hb-row"); return r.querySelector(".hb-chk.on") && /1 day in a row/.test(r.textContent) && /1 of [12] done today/.test(document.querySelector(HB + ".hb-sum").textContent); }, HB), "checking it off counts today and starts the streak");
  await p.evaluate((HB) => { const s = document.querySelectorAll(HB + ".hb-row")[0].querySelectorAll(".hb-sd"); s[5].click(); }, HB); await wait(200);
  ok(await p.evaluate((HB) => /2 days in a row/.test(document.querySelector(HB + ".hb-row").textContent), HB), "pressing yesterday in the week strip fills it in, and the streak goes to 2");
  await p.evaluate((HB) => document.querySelector(HB + ".hb-row [data-a=open]").click(), HB); await wait(200);
  ok(await p.evaluate((HB) => { const s = document.querySelector(HB + ".hb-side"); return !s.hidden && s.querySelectorAll(".hb-heat i").length === 84 && s.querySelectorAll(".hb-heat i.on").length === 2 && /^2daysinarow2beststreak/.test(s.querySelector(".hb-stats").textContent.replace(/\s+/g, "")); }, HB), "pressing a habit shows its streak, best streak and the last 12 weeks");
  await p.evaluate((HB) => { const cb = document.querySelector(HB + "[data-a=rem]"); document.querySelector(HB + "[data-a=remh]").value = "19"; cb.checked = true; cb.dispatchEvent(new Event("change")); }, HB);
  ok(await p.evaluate(() => { const R = NX.data("habits-remind", {}); const d = new Date(); d.setDate(d.getDate() + 1); const at = (h) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, 5).getTime(); return R.on === true && R.h === 19 && !NX.habitsRemindCheck(at(18)) && NX.habitsRemindCheck(at(19)) && !NX.habitsRemindCheck(at(20)); }), "Habits can remind you in the evening when some aren't done (once a day)");
  await shot("habits");
  await p.evaluate(() => NX.closeAll());

  // ---------- Nebulux Money ----------
  ok(await p.evaluate(() => { const a = NX.moneyParse("spent 12.50 on lunch"), b = NX.moneyParse("got 20 for my birthday"), c = NX.moneyParse("8 bus ticket"), d = NX.moneyParse("lunch");
    return a.amt === 12.5 && a.kind === "out" && a.cat === "Food" && a.note === "lunch" && b.kind === "in" && b.cat === "Gift" && c.cat === "Transport" && d === null; }), "Money understands spent 12.50 on lunch, got 20 for my birthday and 8 bus ticket");
  await p.evaluate(() => NX.open("money")); await wait(500);
  const MN = ".win[data-app=money] ";
  const addTx = async (k, a, n) => { await p.evaluate((MN, k, a, n) => { document.querySelector(MN + "[data-k=" + k + "]").click(); const f = document.querySelector(MN + ".mn-add"); f.querySelector(".mn-amt").value = a; const nt = f.querySelector(".mn-note"); nt.value = n; nt.dispatchEvent(new Event("input")); f.requestSubmit(); }, MN, k, a, n); await wait(150); };
  await addTx("in", "100", "Allowance"); await addTx("out", "12.50", "lunch"); await addTx("out", "3", "bus");
  ok(await p.evaluate((MN) => { const v = (k) => document.querySelector(MN + "[data-v=" + k + "]").textContent; return v("in") === "$100.00" && v("out") === "$15.50" && v("left") === "$84.50" && NX.data("money", {}).tx.length === 3; }, MN), "adding money in and spending shows in, spent and what's left");
  ok(await p.evaluate((MN) => { const b = document.querySelectorAll(MN + ".mn-mb"); return b.length === 6 && b[5].classList.contains("on") && parseFloat(b[5].querySelector("i.in").style.height) === 100; }, MN), "Money shows the last six months side by side");
  await shot("money-chart");
  ok(await p.evaluate((MN) => { const c = [...document.querySelectorAll(MN + ".mn-c")].map((x) => x.dataset.cat); return c.join() === "Food,Transport"; }, MN), "typing lunch and bus picks Food and Transport by itself, biggest first");
  await p.evaluate((MN) => document.querySelector(MN + ".mn-c[data-cat=Transport]").click(), MN); await wait(150);
  ok(await p.evaluate((MN) => { const r = document.querySelectorAll(MN + ".mn-tx .mn-r"); return r.length === 1 && /bus/.test(r[0].textContent) && /Transport this month/.test(document.querySelector(MN + ".mn-only").textContent) && document.querySelector(MN + ".mn-c[data-cat=Transport]").classList.contains("on"); }, MN), "clicking a spending type shows only those entries");
  await p.evaluate((MN) => document.querySelector(MN + "[data-a=all]").click(), MN); await wait(150);
  ok(await p.evaluate((MN) => document.querySelectorAll(MN + ".mn-tx .mn-r").length === 3 && !document.querySelector(MN + ".mn-only"), MN), "Show all brings every entry back");
  await p.evaluate((MN) => document.querySelector(MN + "[data-a=budgets]").click(), MN); await wait(200);
  await p.evaluate((MN) => { document.querySelector(MN + "[data-b=Food]").value = "10"; document.querySelector(MN + ".mn-bud [data-a=ok]").click(); }, MN); await wait(200);
  ok(await p.evaluate((MN) => { const c = document.querySelector(MN + ".mn-c.over"); return NX.data("money", {}).budgets.Food === 10 && c && c.dataset.cat === "Food" && /Over budget by \$2\.50/.test(c.textContent); }, MN), "a budget warns when you go over it");
  await p.evaluate((MN) => document.querySelectorAll(MN + ".mn-r [data-del]")[0].click(), MN); await wait(150);
  ok(await p.evaluate(() => NX.data("money", {}).tx.length === 2), "the x deletes one");
  const csv = await p.evaluate(() => NX.wins.get("money").money.csv());
  ok(!!csv && await p.evaluate(async (path) => { const t = await NX.fs.read(path); return /"Day","Type","What for","In","Out"/.test(typeof t === "string" ? t : t.text || ""); }, csv), "Save as spreadsheet makes a .csv in Documents");
  await p.evaluate((MN) => document.querySelector(MN + "[data-a=prev]").click(), MN); await wait(150);
  ok(await p.evaluate((MN) => document.querySelector(MN + "[data-v=out]").textContent === "$0.00", MN), "last month starts empty");
  ok(await p.evaluate(() => { const D = { tx: [{ id: "a", rep: true, day: "2026-01-31", amt: 500, kind: "out", cat: "Bills", note: "Rent" }] }, n = NX.moneyRepeat(D, new Date(2026, 3, 10)); const days = D.tx.map((t) => t.day).join();
    const again = NX.moneyRepeat(D, new Date(2026, 3, 20)); D.stop = { a: 1 }; const stopped = NX.moneyRepeat(D, new Date(2026, 6, 1));
    return n === 3 && days === "2026-01-31,2026-02-28,2026-03-31,2026-04-30" && again === 0 && stopped === 0; }), "Every month adds it again on the same day each month (the 31st falls on the last day), and stops when deleted");
  await shot("money");
  await p.evaluate(() => NX.closeAll());
  ok(await p.evaluate(() => { const r = NX.parseQuick49("spent 4 on coffee"); if (!r || r.kind !== "money" || !/Write down spent \$4\.00 for coffee/.test(NX.quick49Label(r)[0])) return false; NX.quick49(r); const T = NX.data("money", {}).tx; return T.length === 3 && T[2].cat === "Food" && T[2].amt === 4; }), "typing spent 4 on coffee in Start writes it down in Money");
  await p.evaluate(() => { NX.setPref("deskWidgets", ["habits", "money"]); NX.deskWidgets(); }); await wait(300);
  ok(await p.evaluate(() => { const h = document.querySelector("#nx-dwidgets [data-dw=habits]"), m = document.querySelector("#nx-dwidgets [data-dw=money]"); return !!h && /done today|A day off/.test(h.textContent) && !!m && /left/.test(m.textContent) && /spent this month/.test(m.textContent); }), "Habits and Money widgets on the desktop");
  await p.evaluate(() => { NX.setPref("deskWidgets", []); NX.deskWidgets(); });

  // ---------- Nebulux Recipes ----------
  await p.evaluate(() => { NX.setData("recipes-chip", "Pasta"); NX.open("recipes"); }); await wait(600);
  const RC = ".win[data-app=recipes] ";
  ok(await p.evaluate((RC) => document.querySelectorAll(RC + ".rc-card").length === 2 && document.querySelector(RC + ".tr-chip.on").dataset.c === "Pasta" && /Pasta recipes/.test(document.querySelector(RC + ".rc-h").textContent), RC), "Recipes opens on the last kind you looked at (Pasta)");
  await p.evaluate((RC) => document.querySelector(RC + ".rc-card").click(), RC); await wait(400);
  ok(await p.evaluate((RC) => { const c = NX.wins.get("recipes").recipes.cur(); return c && c.steps.length === 3 && c.steps[0] === "Boil the water and add salt." && c.ing.length === 3 && document.querySelectorAll(RC + ".rc-ing li").length === 3 && document.querySelectorAll(RC + ".rc-steps li").length === 3 && /Italian/.test(document.querySelector(RC + ".rc-meta").textContent); }, RC), "a recipe shows its ingredients and numbered steps (STEP 1 lines are cleaned up)");
  await p.evaluate((RC) => { const c = document.querySelector(RC + "[data-i='0']"); c.checked = true; c.dispatchEvent(new Event("change")); }, RC);
  const r0 = await p.evaluate(() => NX.data("todos", []).length);
  await p.evaluate((RC) => document.querySelector(RC + "[data-a=shop]").click(), RC); await wait(200);
  ok(await p.evaluate((r0) => { const T = NX.data("todos", []); return T.length === r0 + 2 && T.some((t) => t.text === "Buy Garlic (2 cloves)") && !T.some((t) => /Spaghetti/.test(t.text)) && NX.data("recipes-have:1", []).join() === "0"; }, r0), "Add to Reminders adds only what you didn't check off");
  await p.evaluate((RC) => document.querySelector(RC + "[data-a=fav]").click(), RC); await wait(300);
  ok(await p.evaluate((RC) => NX.data("recipes-fav", []).length === 1 && document.querySelector(RC + "[data-a=fav]").getAttribute("aria-pressed") === "true", RC), "the star saves it to Favorites");
  await p.evaluate((RC) => document.querySelector(RC + "[data-a=cook]").click(), RC); await wait(200);
  ok(await p.evaluate((RC) => /Step 1 of 3/.test(document.querySelector(RC + ".rc-ch span").textContent) && /Boil the water/.test(document.querySelector(RC + ".rc-step").textContent), RC), "Start cooking shows one big step at a time");
  await p.keyboard.press("ArrowRight"); await wait(100);
  ok(await p.evaluate((RC) => /Step 2 of 3/.test(document.querySelector(RC + ".rc-ch span").textContent), RC), "the right arrow goes to the next step");
  await shot("recipes-cook");
  await p.evaluate((RC) => { document.querySelector(RC + "[data-a=next]").click(); }, RC); await wait(100);
  await p.evaluate((RC) => { document.querySelector(RC + "[data-a=next]").click(); }, RC); await wait(100);
  ok(await p.evaluate((RC) => !document.querySelector(RC + ".rc-cook"), RC), "Done on the last step closes cook mode");
  await p.evaluate((RC) => { document.querySelector(RC + ".rc-find input").value = "rice"; document.querySelector(RC + ".rc-find").requestSubmit(); }, RC); await wait(400);
  ok(await p.evaluate((RC) => /Fried Rice/.test(document.querySelector(RC + ".rc-grid").textContent) && window.__calls.some((u) => /filter\.php\?i=rice/.test(u)), RC), "searching an ingredient finds recipes with it");
  await p.evaluate((RC) => document.querySelector(RC + "[data-c=fav]").click(), RC); await wait(200);
  ok(await p.evaluate((RC) => document.querySelectorAll(RC + ".rc-card").length === 1 && /Spaghetti Aglio/.test(document.querySelector(RC + ".rc-card").textContent), RC), "Favorites lists the saved recipe");
  await shot("recipes");
  await p.evaluate((RC) => document.querySelector(RC + ".rc-card").click(), RC); await wait(400);
  await p.evaluate((RC) => { const s = document.querySelector(RC + ".rc-plan"); s.value = "Monday"; s.dispatchEvent(new Event("change")); }, RC); await wait(100);
  ok(await p.evaluate(() => { const P = NX.data("recipes-plan", {}); return P.Monday && P.Monday.name === "Spaghetti Aglio" && P.Monday.ing.length === 3; }), "Plan it puts a recipe on a day of the week");
  await p.evaluate((RC) => document.querySelector(RC + "[data-c=week]").click(), RC); await wait(200);
  ok(await p.evaluate((RC) => document.querySelectorAll(RC + ".rc-day").length === 7 && /Spaghetti Aglio/.test(document.querySelector(RC + ".rc-day").textContent) && !!document.querySelector(RC + "[data-a=wshop]"), RC), "This week shows the seven days with what's planned");
  const w0 = await p.evaluate(() => NX.data("todos", []).length);
  await p.evaluate((RC) => document.querySelector(RC + "[data-a=wshop]").click(), RC); await wait(150);
  ok(await p.evaluate((w0) => { const T = NX.data("todos", []); return T.length === w0 + 3 && T.some((t) => t.text === "Buy Olive Oil (1 tbs)"); }, w0), "Shopping list for the week puts every ingredient in Reminders once");
  await p.evaluate((RC) => document.querySelector(RC + "[data-dx=Monday]").click(), RC); await wait(100);
  ok(await p.evaluate(() => !NX.data("recipes-plan", {}).Monday), "the x takes a day's recipe off");
  await shot("recipes-week");
  await p.evaluate(() => NX.closeAll());
  ok(await p.evaluate(() => { const a = NX.parseQuick49("recipe for pancakes"), b = NX.parseQuick49("what can I cook with rice?"); return a.kind === "recipe" && a.q === "pancakes" && b.q === "rice" && NX.quick49Label(a)[2] === "recipes"; }), "Start understands recipe for pancakes and what can I cook with rice");
  await p.evaluate(() => NX.quick49(NX.parseQuick49("recipe for pancakes"))); await wait(600);
  ok(await p.evaluate((RC) => /Pancakes/.test((document.querySelector(RC + ".rc-grid") || {}).textContent || ""), RC), "and it opens Recipes with the answers");
  await p.evaluate(() => NX.closeAll());

  // ---------- Nebulux Podcasts ----------
  await p.evaluate(() => NX.open("podcasts")); await wait(600);
  const PC = ".win[data-app=podcasts] ";
  ok(await p.evaluate((PC) => document.querySelectorAll(PC + ".rc-card").length === 2 && /Top podcasts/.test(document.querySelector(PC + ".rc-h").textContent) && document.querySelector(PC + ".pc-player").hidden, PC), "Podcasts opens on the top shows");
  await p.evaluate((PC) => document.querySelector(PC + ".rc-card").click(), PC); await wait(400);
  ok(await p.evaluate((PC) => document.querySelectorAll(PC + ".pc-ep").length === 2 && /Star Talk Daily/.test(document.querySelector(PC + ".pc-show h2").textContent) && /All about stars\./.test(document.querySelector(PC + ".pc-ep p").textContent) && /1 min/.test(document.querySelector(PC + ".pc-ep .pc-len").textContent), PC), "a show lists its episodes, with dates, words and how long");
  await p.evaluate((PC) => document.querySelector(PC + "[data-a=sub]").click(), PC); await wait(200);
  ok(await p.evaluate((PC) => NX.data("pod-subs", []).length === 1 && document.querySelector(PC + "[data-a=sub]").textContent === "Following", PC), "Follow keeps the show");
  await p.evaluate((PC) => document.querySelector(PC + ".pc-ep .pc-epp").click(), PC); await wait(1200);
  ok(await p.evaluate((PC) => { const w = NX.wins.get("podcasts").podcasts, a = w.audio(), n = NX.nowPlaying && NX.nowPlaying(); return a && !a.paused && !document.querySelector(PC + ".pc-player").hidden && /Why stars twinkle/.test(document.querySelector(PC + ".pc-pi b").textContent) && n && n.app === "Nebulux Podcasts" && n.name === "Why stars twinkle"; }, PC), "pressing play plays the episode, in the player and under Now playing");
  ok(await p.evaluate((PC) => !!document.querySelector(PC + ".pc-ctl [data-sleep]"), PC), "Podcasts has the sleep timer too");
  ok(await p.evaluate((PC) => { const w = NX.wins.get("podcasts").podcasts, a = w.audio(); a.currentTime = 10; document.querySelector(PC + "[data-p=fwd]").click(); const f = a.currentTime; document.querySelector(PC + "[data-p=back]").click(); return f >= 39 && f < 42 && a.currentTime >= 24 && a.currentTime < 27; }, PC), "+30 and -15 skip ahead and back");
  await p.evaluate((PC) => document.querySelector(PC + "[data-p=speed]").click(), PC);
  ok(await p.evaluate((PC) => NX.wins.get("podcasts").podcasts.audio().playbackRate === 1.25 && document.querySelector(PC + "[data-p=speed]").textContent === "1.25x" && NX.data("pod-speed", 1) === 1.25, PC), "the speed button goes to 1.25x (and remembers it)");
  await p.evaluate((PC) => document.querySelector(PC + "[data-p=play]").click(), PC); await wait(200);
  ok(await p.evaluate(() => NX.wins.get("podcasts").podcasts.audio().paused && NX.data("pod-pos", {})["901"] >= 20), "pausing remembers where you stopped");
  await shot("podcasts");
  await p.evaluate(() => NX.close("podcasts")); await wait(500);
  ok(await p.evaluate(() => !(NX.nowPlaying && NX.nowPlaying())), "closing Podcasts stops it");
  await p.evaluate(() => NX.open("podcasts")); await wait(600);
  ok(await p.evaluate((PC) => document.querySelector(PC + ".tr-chip.on").dataset.g === "lib" && /Star Talk Daily/.test(document.querySelector(PC + ".rc-grid").textContent) && !document.querySelector(PC + ".pc-player").hidden && /Why stars twinkle/.test(document.querySelector(PC + ".pc-pi b").textContent) && /^0:2/.test(document.querySelector(PC + ".pc-t0").textContent), PC), "next time it opens on Following, with the episode waiting where you stopped");
  await p.evaluate((PC) => { document.querySelector(PC + ".pc-find input").value = "science"; document.querySelector(PC + ".pc-find").requestSubmit(); }, PC); await wait(400);
  ok(await p.evaluate((PC) => /Science Friday Fun/.test(document.querySelector(PC + ".rc-grid").textContent), PC), "search finds podcasts");
  await p.evaluate(() => NX.closeAll()); await wait(300);

  ok(await p.evaluate(async () => { window.__failTop = true; const L = await NX.podTop(1533); window.__failTop = false; return L.length === 1 && L[0].name === "Science Friday Fun" && window.__calls.some((u) => /genreId=1533/.test(u)); }), "when the top charts can't be reached, Podcasts searches that kind of show instead");
  ok(await p.evaluate(() => { const r = NX.parseQuick49("podcast about science"); return r && r.kind === "podcast" && r.q === "science" && NX.quick49Label(r)[1] === "Nebulux Podcasts"; }), "Start understands podcast about science");
  await p.evaluate(() => NX.quick49(NX.parseQuick49("podcast about science"))); await wait(700);
  ok(await p.evaluate((PC) => /Science Friday Fun/.test((document.querySelector(PC + ".rc-grid") || {}).textContent || ""), PC), "and opens Podcasts with the answers");
  await p.evaluate(() => NX.closeAll()); await wait(300);

  // ---------- Nebulux Space ----------
  ok(await p.evaluate(() => { const a = NX.moonPhase(new Date(Date.UTC(2024, 0, 11, 12))), b = NX.moonPhase(new Date(Date.UTC(2024, 0, 25, 18))), c = NX.moonPhase(new Date(Date.UTC(2024, 0, 18, 3)));
    return a.name === "New Moon" && a.lit < 0.02 && b.name === "Full Moon" && b.lit > 0.98 && c.name === "First Quarter" && Math.abs(c.lit - 0.5) < 0.08 && NX.spaceCount(3723000) === "T- 01:02:03" && NX.spaceCount(-90061000) === "T+ 1d 01:01:01"; }), "Space knows the moon (new moon Jan 11 2024, full moon Jan 25) and counts down launches");
  await p.evaluate(() => { NX.setData("space-tab", "launch"); NX.set("space-launches", null); NX.open("space"); }); await wait(700);
  const SP = ".win[data-app=space] ";
  ok(await p.evaluate((SP) => { const L = document.querySelectorAll(SP + ".sp-l"); return L.length === 2 && L[0].classList.contains("next") && /Star Mapper/.test(L[0].textContent) && /^T- 0[12]:/.test(L[0].querySelector(".sp-cd").textContent) && /Go for launch/.test(L[0].textContent) && /time not set yet/.test(L[1].textContent) && /Date not final/.test(L[1].textContent); }, SP), "Launches lists what's coming up with a live countdown and its status");
  await p.bringToFront(); const cd0 = await p.evaluate((SP) => document.querySelector(SP + ".sp-cd").textContent, SP); await wait(2200);
  ok(await p.evaluate((SP, cd0) => document.querySelector(SP + ".sp-cd").textContent !== cd0, SP, cd0), "the countdown ticks every second");
  const t0 = await p.evaluate(() => NX.data("todos", []).length);
  await p.evaluate((SP) => document.querySelector(SP + "[data-rem]").click(), SP); await wait(200);
  ok(await p.evaluate((t0) => { const T = NX.data("todos", []); return T.length === t0 + 1 && /Launch: Comet 9/.test(T[T.length - 1].text) && !!T[T.length - 1].due; }, t0), "Remind me puts the launch in Reminders");
  ok(await p.evaluate(() => { const n = window.__calls.filter((u) => /thespacedevs/.test(u)).length; return NX.spaceLaunches().then(() => window.__calls.filter((u) => /thespacedevs/.test(u)).length === n); }), "and the launch list is kept for a while instead of asking again");
  await shot("space");
  await p.evaluate((SP) => document.querySelector(SP + "[data-t=moon]").click(), SP); await wait(200);
  ok(await p.evaluate((SP) => /Moon|Crescent|Quarter|Gibbous/.test(document.querySelector(SP + ".sp-moonbox h2").textContent) && /% lit/.test(document.querySelector(SP + ".sp-lit").textContent) && document.querySelectorAll(SP + ".sp-wd").length === 8 && document.querySelectorAll(SP + ".sp-moon path").length === 9, SP), "Moon shows tonight's moon, how much is lit, the next full moon and the week ahead");
  await shot("space-moon");
  await p.evaluate((SP) => document.querySelector(SP + "[data-t=pics]").click(), SP); await wait(400);
  ok(await p.evaluate((SP) => document.querySelectorAll(SP + ".sp-pic").length === 3, SP), "NASA pictures shows pictures of nebulas to start");
  await p.evaluate((SP) => document.querySelector(SP + "[data-p=Galaxy]").click(), SP); await wait(400);
  ok(await p.evaluate((SP) => document.querySelectorAll(SP + ".sp-pic").length === 1 && document.querySelector(SP + ".tr-chip.on").dataset.p === "Galaxy", SP), "pressing Galaxy shows galaxies");
  await p.evaluate((SP) => document.querySelector(SP + ".sp-pic").click(), SP); await wait(200);
  ok(await p.evaluate((SP) => /Spiral Galaxy/.test(document.querySelector(SP + ".sp-view").textContent) && /A bright nebula far away\./.test(document.querySelector(SP + ".sp-view p").textContent), SP), "pressing a picture shows it big with what it is");
  await p.evaluate((SP) => document.querySelector(SP + ".sp-view [data-a=x]").click(), SP);
  await p.evaluate(() => NX.closeAll()); await wait(300);

  // ---------- Nebulux Piano ----------
  await p.evaluate(() => NX.open("piano")); await wait(500);
  const PN = ".win[data-app=piano] ";
  ok(await p.evaluate((PN) => document.querySelectorAll(PN + ".pn-k.w").length === 14 && document.querySelectorAll(PN + ".pn-k.b").length === 10 && Math.abs(NX.pianoFreq(9) - 440) < 0.01, PN), "Piano has two octaves (14 white and 10 black keys), with A at 440");
  await p.keyboard.down("a"); await wait(80);
  ok(await p.evaluate((PN) => document.querySelector(PN + "[data-n='0']").classList.contains("on"), PN), "the A key plays C and lights it up");
  await p.keyboard.up("a"); await wait(80);
  ok(await p.evaluate((PN) => !document.querySelector(PN + "[data-n='0']").classList.contains("on"), PN), "and letting go lets go of the key");
  await p.evaluate((PN) => document.querySelector(PN + "[data-s=organ]").click(), PN);
  ok(await p.evaluate((PN) => NX.data("piano-sound", "") === "organ" && document.querySelector(PN + "[data-s=organ]").classList.contains("on"), PN), "Organ changes the sound (and it remembers)");
  await p.evaluate((PN) => document.querySelector(PN + "[data-a=rec]").click(), PN);
  for (const k of ["a", "d", "g"]) { await p.keyboard.down(k); await wait(120); await p.keyboard.up(k); await wait(60); }
  await p.evaluate((PN) => document.querySelector(PN + "[data-a=rec]").click(), PN);
  ok(await p.evaluate((PN) => { const t = NX.wins.get("piano").piano.take(); return t && t.notes.map((x) => x[0]).join() === "0,4,7" && t.notes.every((x) => x[2] >= 60) && !document.querySelector(PN + "[data-a=play]").disabled && /Recorded 3 notes/.test(document.querySelector(PN + ".pn-msg").textContent); }, PN), "Record keeps what you play (C, E, G) and how long");
  await p.evaluate((PN) => document.querySelector(PN + "[data-a=play]").click(), PN); await wait(60);
  ok(await p.evaluate((PN) => document.querySelector(PN + "[data-n='0']").classList.contains("on") && document.querySelector(PN + "[data-a=play]").textContent === "Stop", PN), "Play back plays it again on the keys");
  await wait(900);
  await p.evaluate((PN) => { const s = document.querySelector(PN + ".pn-song"); s.value = "1"; s.dispatchEvent(new Event("change")); }, PN); await wait(100);
  ok(await p.evaluate((PN) => document.querySelector(PN + ".pn-k.next").dataset.n === "4" && /Mary Had a Little Lamb/.test(document.querySelector(PN + ".pn-msg").textContent), PN), "Learn a song lights up the first key of Mary Had a Little Lamb");
  await p.evaluate(() => { const w = NX.wins.get("piano").piano; w.down(0, "t"); w.up(0, "t"); }); await wait(50);
  ok(await p.evaluate((PN) => /try the glowing key/.test(document.querySelector(PN + ".pn-msg").textContent) && document.querySelector(PN + ".pn-k.next").dataset.n === "4", PN), "a wrong key says to try the glowing one");
  await p.evaluate(() => { const w = NX.wins.get("piano").piano; NX.pianoSongs[1][1].forEach((n) => { w.down(n, "t"); w.up(n, "t"); }); }); await wait(100);
  ok(await p.evaluate((PN) => /You played Mary Had a Little Lamb/.test(document.querySelector(PN + ".pn-msg").textContent) && /1 wrong key/.test(document.querySelector(PN + ".pn-msg").textContent) && NX.data("piano-learned", {})["Mary Had a Little Lamb"] === 1 && !document.querySelector(PN + ".pn-k.next"), PN), "playing the whole song says you did it (and how many keys were wrong)");
  await p.evaluate((PN) => { const b = document.querySelector(PN + ".pn-bpm"); b.value = "200"; b.dispatchEvent(new Event("change")); document.querySelector(PN + "[data-a=met]").click(); }, PN); await wait(800);
  ok(await p.evaluate((PN) => { const m = NX.wins.get("piano").piano.metronome(); return m.on && m.beat >= 2 && NX.data("piano-bpm", 0) === 200 && document.querySelector(PN + "[data-a=met]").textContent === "Stop"; }, PN), "the metronome clicks at the speed you pick (200 beats a minute)");
  await p.evaluate((PN) => document.querySelector(PN + "[data-a=met]").click(), PN);
  ok(await p.evaluate(() => !NX.wins.get("piano").piano.metronome().on), "and Stop stops it");
  await shot("piano");
  await p.evaluate(() => NX.closeAll()); await wait(300);

  // ---------- Nebulux Trivia ----------
  await p.evaluate(() => NX.open("trivia")); await wait(400);
  const TV = ".win[data-app=trivia] ";
  await p.evaluate((TV) => { document.querySelector(TV + "[data-c='17']").click(); }, TV); await wait(50);
  await p.evaluate((TV) => { document.querySelector(TV + "[data-d=easy]").click(); }, TV); await wait(50);
  ok(await p.evaluate((TV) => NX.data("trivia-cat", 0) === 17 && NX.data("trivia-diff", "") === "easy" && document.querySelector(TV + "[data-c='17']").classList.contains("on"), TV), "Trivia lets you pick a category and how hard");
  await p.evaluate((TV) => document.querySelector(TV + "[data-a=go]").click(), TV); await wait(400);
  ok(await p.evaluate((TV) => /Question number 1 & more\?/.test(document.querySelector(TV + ".tv-q").textContent) && document.querySelectorAll(TV + ".tv-o").length === 4 && window.__calls.some((u) => /category=17&difficulty=easy/.test(u)), TV), "Play asks ten questions from that category, with four answers each");
  await p.evaluate((TV) => { const w = NX.wins.get("trivia").trivia, q = w.state().q; w.pick(q.opts.indexOf(q.right)); }, TV); await wait(100);
  ok(await p.evaluate((TV) => { const s = NX.wins.get("trivia").trivia.state(); return s.right === 1 && s.score >= 150 && /Right! \+/.test(document.querySelector(TV + ".tv-after").textContent) && document.querySelector(TV + ".tv-o.right"); }, TV), "a right answer earns points, more for answering fast");
  await p.evaluate((TV) => document.querySelector(TV + "[data-a=next]").click(), TV); await wait(100);
  await p.evaluate((TV) => { const w = NX.wins.get("trivia").trivia, q = w.state().q; w.pick(q.opts.findIndex((o) => o !== q.right)); }, TV); await wait(100);
  ok(await p.evaluate((TV) => /Not quite\. It was Right 2\./.test(document.querySelector(TV + ".tv-after").textContent) && document.querySelector(TV + ".tv-o.wrong") && document.querySelector(TV + ".tv-o.right") && NX.wins.get("trivia").trivia.state().streak === 0, TV), "a wrong answer shows the right one and ends the streak");
  await p.evaluate((TV) => document.querySelector(TV + "[data-a=next]").click(), TV); await wait(100);
  await p.keyboard.press("1"); await wait(100);
  ok(await p.evaluate(() => { const s = NX.wins.get("trivia").trivia.state(); return document.querySelectorAll(".win[data-app=trivia] .tv-o:disabled").length === 4; }), "the number keys answer too");
  await p.evaluate(() => { const w = NX.wins.get("trivia").trivia; for (let k = 0; k < 7; k++) { w.next(); const q = w.state().q; w.pick(q.opts.indexOf(q.right)); } }); await wait(100);
  ok(await p.evaluate((TV) => { const s = NX.wins.get("trivia").trivia.state(); return s.i === 9 && document.querySelectorAll(TV + ".tv-o").length === 2 && /True/.test(document.querySelector(TV + ".tv-opts").textContent); }, TV), "true or false questions have two answers");
  await p.evaluate(() => NX.wins.get("trivia").trivia.next()); await wait(100);
  ok(await p.evaluate((TV) => /of 10 right/.test(document.querySelector(TV + ".tv-end").textContent) && /A new best score/.test(document.querySelector(TV + ".tv-end").textContent) && NX.data("trivia-best", {})["17:easy"] > 0 && NX.data("trivia-stats", {}).games === 1, TV), "the end shows the score, and a new best is kept");
  await shot("trivia");
  await p.evaluate(() => { window.__tvFail = true; }); await p.evaluate((TV) => document.querySelector(TV + "[data-a=again]").click(), TV); await wait(400);
  ok(await p.evaluate((TV) => NX.wins.get("trivia").trivia.state().own && NX.wins.get("trivia").trivia.questions().length === 10 && /Nebulux's own questions/.test(document.querySelector(TV + ".tv-cat").textContent), TV), "without the internet it plays Nebulux's own questions");
  await p.evaluate(() => { window.__tvFail = false; NX.closeAll(); }); await wait(300);

  // ---------- Nebulux Countdowns ----------
  ok(await p.evaluate(() => { const t = new Date(2026, 11, 5, 15); const a = NX.cdDays({ date: "2026-12-25" }, t), b = NX.cdDays({ date: "2010-03-10", yearly: true }, t), c = NX.cdDays({ date: "2026-12-01" }, t), d = NX.cdDays({ date: "2000-12-05", yearly: true }, t), e = NX.cdNext({ date: "2004-02-29", yearly: true }, new Date(2027, 0, 1));
    return a === 20 && b === 95 && c === -4 && d === 0 && e.getMonth() === 1 && e.getDate() === 28; }), "Countdowns counts days (a birthday comes back every year, Feb 29 falls on Feb 28)");
  await p.evaluate(() => { NX.setData("countdowns", []); NX.open("countdowns"); }); await wait(400);
  const CD = ".win[data-app=countdowns] ";
  ok(await p.evaluate((CD) => !!document.querySelector(CD + ".cdn-empty"), CD), "it starts empty with a hint");
  await p.evaluate((CD) => document.querySelector(CD + "[data-a=add]").click(), CD); await wait(150);
  await p.evaluate((CD) => { const x = new Date(Date.now() + 10 * 864e5); document.querySelector(CD + ".cdn-name").value = "Trip to the beach"; document.querySelector(CD + ".cdn-date").value = x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); document.querySelector(CD + "[data-a=ok]").click(); }, CD); await wait(150);
  ok(await p.evaluate((CD) => { const c = document.querySelector(CD + ".cdn-c.big"); return c && /Trip to the beach/.test(c.textContent) && c.querySelector(".cdn-n").textContent === "10" && /days to go/.test(c.textContent); }, CD), "a new countdown shows the days to go, biggest for the next one");
  await p.evaluate((CD) => document.querySelector(CD + "[data-a=hol]").click(), CD); await wait(400);
  ok(await p.evaluate((CD) => document.querySelectorAll(CD + ".cdn-h").length === 2 && /Sky Day/.test(document.querySelector(CD + ".cdn-hols").textContent), CD), "Holidays lists the next public holidays (once each)");
  await p.evaluate((CD) => document.querySelector(CD + "[data-h='0']").click(), CD); await wait(150);
  ok(await p.evaluate((CD) => NX.data("countdowns", []).length === 2 && document.querySelector(CD + "[data-h='0']").disabled && document.querySelectorAll(CD + ".cdn-c").length === 2, CD), "Add puts a holiday in your countdowns");
  ok(await p.evaluate(() => { const L = NX.data("countdowns", []); L.push({ id: "bd", name: "Mom's birthday", date: "1980-" + String(new Date().getMonth() + 1).padStart(2, "0") + "-" + String(new Date().getDate()).padStart(2, "0"), yearly: true, color: "#ec4899" }); NX.setData("countdowns", L); NX.setData("cdn-told", ""); return NX.cdTodayCheck() === true && NX.cdTodayCheck() === false; }), "on the day, it says so once");
  await p.evaluate(() => NX.wins.get("countdowns").countdowns.draw ? (NX.close("countdowns"), NX.open("countdowns")) : 0); await wait(400);
  ok(await p.evaluate((CD) => /Today!/.test(document.querySelector(CD + ".cdn-c.big").textContent) && /Mom's birthday/.test(document.querySelector(CD + ".cdn-c.big").textContent), CD), "today's birthday comes first, with Today!");
  await shot("countdowns");
  await p.evaluate(() => { NX.setPref("deskWidgets", ["countdowns"]); NX.deskWidgets(); NX.closeAll(); }); await wait(300);
  ok(await p.evaluate(() => { const w = document.querySelector("#nx-dwidgets [data-dw=countdowns]"); return w && /Mom's birthday/.test(w.textContent) && /Today!/.test(w.textContent) && /then Trip to the beach/.test(w.textContent); }), "the Countdowns widget shows what's next on the desktop");
  await p.evaluate(() => { NX.setPref("deskWidgets", []); NX.deskWidgets(); });

  // ---------- Start > All apps: New ----------
  await p.evaluate(() => { NX.closeAll(); NX.setData("seen-new", ["piano"]); NX.setPref("allView", "list"); });
  await p.click("#tb-start"); await wait(300); await p.evaluate(() => document.querySelector("#start [data-allapps]").click()); await wait(300);
  ok(await p.evaluate(() => { const r = (id) => document.querySelector("#start .sm-allist [data-app=" + id + "]"); return r("trivia") && r("trivia").querySelector(".sm-new") && r("piano") && !r("piano").querySelector(".sm-new") && !r("settings").querySelector(".sm-new"); }), "All apps tags the new apps with New until you open them");
  await p.keyboard.press("Escape"); await wait(200);
  await p.evaluate(() => { NX.open("trivia"); NX.closeAll(); }); await wait(300);
  ok(await p.evaluate(() => (NX.data("seen-new", []) || []).includes("trivia") && !NX.newBadge("trivia")), "opening one takes its New away");

  // ---------- the lock screen can show the picture of the day ----------
  await p.evaluate(() => { NX.closeAll(); NX.setPref("lockPic", "potd"); }); await wait(200);
  ok(await p.evaluate(async () => NX.get("lock-wall", 0) === "potd" && (await NX.lockPotdFetch(true)) === true && NX.get("lock-potd", {}).title === "Orion Nebula" && /^data:image/.test(NX.get("lock-potd", {}).url)), "Picture of the day for the lock screen saves today's picture on this computer");
  ok(await p.evaluate(async () => (await NX.lockPotdFetch()) === false), "and only fetches it once a day");
  await p.evaluate(() => NX.shell.signOut()); await wait(1300);
  ok(await p.evaluate(() => /data:image/.test(document.documentElement.style.getPropertyValue("--wall")) && /Orion Nebula/.test((document.querySelector("#lk-pic") || {}).textContent || "") && /Picture of the day/.test(document.querySelector("#lk-pic").textContent)), "the sign-in screen shows it, with its name in the corner");
  await p.mouse.click(W / 2, H / 2); await wait(400); await p.type("#lk-panel input[name=p]", "nebula1"); await p.keyboard.press("Enter"); await wait(1300);
  ok(await p.evaluate(() => { NX.open("settings"); return true; }), "signed back in");
  await wait(400);
  ok(await p.evaluate(() => { NX.setPref("lockPic", "match"); NX.closeAll(); return NX.get("lock-wall", 0) !== "potd"; }), "and going back to the background picture works");

  // ---------- Nebulux Elements ----------
  ok(await p.evaluate(() => { const E = NX.elements, f = (s) => E.find((e) => e.sym === s); return E.length === 118 && f("Fe").z === 26 && f("Hf").grp === 4 && f("Rn").grp === 18 && f("La").row === 9 && f("Lr").col === 17 && f("Br").state === "Liquid" && f("Ne").state === "Gas" && new Set(E.map((e) => e.row + "," + e.col)).size === 118; }), "Elements has all 118 elements, each in its own spot in the table");
  ok(await p.evaluate(() => NX.elementFind("aluminum").sym === "Al" && NX.elementFind("26").name === "Iron" && NX.elementFind("AU").name === "Gold" && NX.elementFind("zz") === null), "finding an element works by name, symbol or number");
  await p.evaluate(() => { NX.closeAll(); NX.open("elements"); }); await wait(500);
  const PT = ".win[data-app=elements] ";
  ok(await p.evaluate((PT) => document.querySelectorAll(PT + ".ptb-e").length === 118 && document.querySelectorAll(PT + ".ptb-keys [data-k]").length === 10, PT), "the table shows every element and a key for the ten kinds");
  await shot("elements");
  await p.evaluate((PT) => document.querySelector(PT + ".ptb-e[data-z='79']").click(), PT); await wait(400);
  ok(await p.evaluate((PT) => { const s = document.querySelector(PT + ".ptb-side"); return !s.hidden && /Gold/.test(s.querySelector("h2").textContent) && /196\.97/.test(s.textContent) && /Transition metal/.test(s.textContent) && /Gold is a chemical element/.test(s.querySelector(".ptb-wiki").textContent); }, PT), "pressing Gold shows its number, mass, kind and facts from Wikipedia");
  await shot("elements-gold");
  await p.evaluate(() => NX.wins.get("elements").elements.show(80)); await wait(400);
  ok(await p.evaluate((PT) => /liquid metal/.test(document.querySelector(PT + ".ptb-wiki").textContent), PT), "Mercury gets the element's page, not the planet's");
  await p.evaluate((PT) => { const i = document.querySelector(PT + ".ptb-find input"); i.value = "Fe"; document.querySelector(PT + ".ptb-find").requestSubmit(); }, PT); await wait(300);
  ok(await p.evaluate(() => NX.wins.get("elements").elements.state().sel === 26), "searching Fe opens Iron");
  await p.evaluate((PT) => document.querySelector(PT + ".ptb-keys [data-k=g]").click(), PT); await wait(150);
  ok(await p.evaluate((PT) => document.querySelectorAll(PT + ".ptb-e:not(.dim)").length === 7, PT), "pressing Noble gas in the key lights up just the 7 noble gases");
  await p.evaluate((PT) => document.querySelector(PT + "[data-a=quiz]").click(), PT); await wait(300);
  ok(await p.evaluate((PT) => document.querySelectorAll(PT + ".ptb-quiz .tv-o").length === 4, PT), "the quiz asks with four answers");
  await shot("elements-quiz");
  for (let k = 0; k < 10; k++) { await p.evaluate((PT) => { const st = NX.wins.get("elements").elements.state(); const n = st.q.opts.indexOf(st.q.right); document.querySelector(PT + ".ptb-quiz [data-o='" + n + "']").click(); document.querySelector(PT + ".ptb-quiz [data-a=qn]").click(); }, PT); await wait(60); }
  ok(await p.evaluate((PT) => /10/.test(document.querySelector(PT + ".ptb-qend .tv-big").textContent) && NX.data("elements-best", 0) === 10, PT), "ten right answers score 10 of 10 and keep your best");
  await p.evaluate((PT) => document.querySelector(PT + ".ptb-quiz [data-a=qx]").click(), PT);
  await p.evaluate(() => NX.closeAll());

  ok(await p.evaluate(() => { const a = NX.elementFormula("H2O"), b = NX.elementFormula("Ca(OH)2"), c = NX.elementFormula("CuSO4·5H2O"); return a.mass === 18.015 && b.mass === 74.092 && c.parts.find((x) => x.sym === "O").n === 9 && NX.elementFormula("Xy") === null && NX.elementFormula("H2O)") === null; }), "formula mass works out H2O, Ca(OH)2 and CuSO4·5H2O");
  await p.evaluate(() => { NX.closeAll(); NX.open("elements"); }); await wait(400);
  await p.evaluate(() => document.querySelector(".win[data-app=elements] [data-a=formula]").click()); await wait(200);
  await p.evaluate(() => { const i = document.querySelector(".win[data-app=elements] .ptb-fin"); i.value = "C6H12O6"; i.dispatchEvent(new Event("input")); }); await wait(150);
  ok(await p.evaluate(() => /180\.156/.test(document.querySelector(".win[data-app=elements] .ptb-fbig").textContent) && document.querySelectorAll(".win[data-app=elements] .ptb-ft tr").length === 3), "typing glucose shows 180.156 grams per mole and each element");
  await shot("elements-formula");
  await p.evaluate(() => NX.closeAll());
  // ---------- Nebulux Word Hunt ----------
  ok(await p.evaluate(() => { for (const sz of ["easy", "medium", "hard"]) { const P = NX.huntMake("TIGER LION ZEBRA HORSE RABBIT MONKEY PANDA KOALA EAGLE SHARK WHALE OTTER CAMEL GIRAFFE".split(" "), sz); const want = { easy: 6, medium: 9, hard: 12 }[sz];
    if (P.words.length !== want || P.grid.length !== P.n || P.grid.some((r) => r.some((c) => !/^[A-Z]$/.test(c)))) return false;
    if (!P.words.every((x) => [...x.w].every((ch, k) => P.grid[x.r0 + x.dr * k][x.c0 + x.dc * k] === ch))) return false;
    if (sz === "easy" && P.words.some((x) => x.dr < 0 || x.dc < 0 || (x.dr && x.dc))) return false; } return true; }), "Word Hunt hides every word in the grid; easy only goes across and down");
  ok(await p.evaluate(() => NX.huntLine([0, 0], [3, 3]).length === 4 && NX.huntLine([2, 5], [2, 1]).length === 5 && NX.huntLine([0, 0], [1, 3]) === null && NX.huntClean("cat, Dog;  fish  ox cat").join() === "CAT,DOG,FISH"), "lines go straight or diagonal, and your own words are cleaned up");
  await p.evaluate(() => { NX.closeAll(); NX.setData("hunt-theme", "Space"); NX.setData("hunt-size", "easy"); NX.open("wordhunt"); }); await wait(400);
  const WH = ".win[data-app=wordhunt] ";
  ok(await p.evaluate((WH) => document.querySelector(WH + ".tr-chip.on").dataset.t === "Space" && document.querySelectorAll(WH + "[data-t]").length === 15, WH), "Word Hunt opens on your last theme with fourteen themes plus your own words");
  await p.click(WH + "[data-a=go]"); await wait(300);
  ok(await p.evaluate((WH) => document.querySelectorAll(WH + ".wh-c").length === 64 && document.querySelectorAll(WH + ".wh-words span").length === 6 && /0 of 6 found/.test(document.querySelector(WH + ".wh-count").textContent), WH), "an easy puzzle is 8 by 8 with 6 words to find");
  await shot("wordhunt");
  { const x = await p.evaluate(() => NX.wins.get("wordhunt").wordhunt.puzzle().words[0]);
    const pt = async (r, c) => { const b = await p.$eval(WH + `.wh-c[data-r="${r}"][data-c="${c}"]`, (el) => { const q = el.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; }); return b; };
    const a = await pt(x.r0, x.c0), b = await pt(x.r0 + x.dr * (x.w.length - 1), x.c0 + x.dc * (x.w.length - 1));
    await p.mouse.move(a[0], a[1]); await p.mouse.down(); await p.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 3 }); await p.mouse.move(b[0], b[1], { steps: 3 }); await p.mouse.up(); await wait(200);
    ok(await p.evaluate((WH, w) => document.querySelector(WH + `.wh-words [data-w="${w}"]`).classList.contains("got") && /1 of 6 found/.test(document.querySelector(WH + ".wh-count").textContent), WH, x.w), "dragging across a word finds it");
    const y = await p.evaluate(() => NX.wins.get("wordhunt").wordhunt.puzzle().words[1]);
    const c = await pt(y.r0 + y.dr * (y.w.length - 1), y.c0 + y.dc * (y.w.length - 1)), d = await pt(y.r0, y.c0);
    await p.mouse.click(c[0], c[1]); await wait(100); await p.mouse.click(d[0], d[1]); await wait(200);
    ok(await p.evaluate(() => NX.wins.get("wordhunt").wordhunt.found().length === 2), "pressing the last letter and then the first finds a word too (either way round)");
    await p.mouse.click(a[0], a[1]); await wait(80); await p.mouse.click(b[0], b[1]); await wait(150);
    ok(await p.evaluate(() => NX.wins.get("wordhunt").wordhunt.found().length === 2), "a word you already found doesn't count twice"); }
  await p.evaluate(() => { const W = NX.wins.get("wordhunt").wordhunt; W.puzzle().words.forEach((x) => W.solve(x.w)); }); await wait(300);
  ok(await p.evaluate((WH) => !!document.querySelector(WH + ".wh-done") && /found them all/.test(document.querySelector(WH + ".wh-done").textContent) && NX.data("hunt-best", {})["Space:easy"] >= 1, WH), "finding every word shows your time and keeps your best");
  await shot("wordhunt-done");
  await p.click(WH + "[data-a=home2]"); await wait(200);
  await p.click(WH + "[data-t=own]"); await wait(200);
  await p.evaluate((WH) => { document.querySelector(WH + ".wh-own").value = "friend because people would"; }, WH); await p.click(WH + "[data-a=go]"); await wait(300);
  ok(await p.evaluate(() => { const P = NX.wins.get("wordhunt").wordhunt.puzzle(); return P.words.map((x) => x.w).sort().join() === "BECAUSE,FRIEND,PEOPLE,WOULD" && NX.data("hunt-own", "") === "friend because people would"; }), "Your own words makes a puzzle from your list");
  await p.evaluate(() => NX.closeAll());

  // ---------- Nebulux Atlas ----------
  ok(await p.evaluate(() => NX.countries.length === 196 && new Set(NX.countries.map((c) => c.code)).size === 196 && NX.countryFind("usa").name === "United States" && NX.countryFind("tokyo").name === "Japan" && NX.countryFind("ivory coast").code === "CI" && NX.countryFind("xyz") === null), "Atlas has 196 countries and finds them by name, nickname or capital");
  ok(await p.evaluate(() => { const Q = NX.countryQuiz("capital", "Eu"); return Q.length === 10 && Q.every((x) => x.c.cont === "Eu" && x.opts.length === 4 && x.opts.includes(x.c.capital) && new Set(x.opts).size === 4); }), "the capital quiz asks ten countries with four different answers");
  await p.evaluate(() => { NX.closeAll(); NX.setData("atlas-cont", "all"); NX.open("atlas"); }); await wait(500);
  const AT = ".win[data-app=atlas] ";
  ok(await p.evaluate((AT) => document.querySelectorAll(AT + ".atl-card").length === 196, AT), "the list shows every country");
  await p.click(AT + "[data-c=Oc]"); await wait(150);
  ok(await p.evaluate((AT) => document.querySelectorAll(AT + ".atl-card").length === 14 && NX.data("atlas-cont") === "Oc", AT), "Oceania shows its 14 countries and is remembered");
  await p.click(AT + "[data-c=all]"); await wait(100);
  await p.evaluate((AT) => { const i = document.querySelector(AT + ".atl-find input"); i.value = "keny"; i.dispatchEvent(new Event("input")); }, AT); await wait(150);
  ok(await p.evaluate((AT) => [...document.querySelectorAll(AT + ".atl-card b")].map((b) => b.textContent).join() === "Kenya", AT), "typing filters the list as you type");
  await p.evaluate((AT) => document.querySelector(AT + ".atl-card").click(), AT); await wait(400);
  ok(await p.evaluate((AT) => { const s = document.querySelector(AT + ".atl-side"); return !s.hidden && /Kenya/.test(s.querySelector("h2").textContent) && /Nairobi/.test(s.textContent) && /Africa/.test(s.textContent) && /Kenya is/.test(s.querySelector(".ptb-wiki").textContent); }, AT), "pressing a country shows its flag, capital, continent and facts");
  await shot("atlas");
  await p.click(AT + "[data-a=qcap]"); await wait(300);
  for (let k = 0; k < 10; k++) { await p.evaluate((AT) => { const st = NX.wins.get("atlas").atlas.state(); const n = st.q.opts.indexOf(st.q.right); document.querySelector(AT + ".ptb-quiz [data-o='" + n + "']").click(); document.querySelector(AT + ".ptb-quiz [data-a=qn]").click(); }, AT); await wait(50); }
  ok(await p.evaluate((AT) => /10/.test(document.querySelector(AT + ".ptb-qend .tv-big").textContent) && NX.data("atlas-best", {})["capital:all"] === 10, AT), "the capital quiz scores 10 of 10 and keeps your best");
  await p.evaluate((AT) => document.querySelector(AT + ".ptb-quiz [data-a=qx]").click(), AT);
  await p.click(AT + "[data-a=qflag]"); await wait(300);
  ok(await p.evaluate((AT) => !!document.querySelector(AT + ".atl-qflag img") && /this flag/.test(document.querySelector(AT + ".ptb-quiz h2").textContent), AT), "the flag quiz shows a flag");
  await shot("atlas-flagquiz");
  await p.evaluate(() => NX.closeAll());

  // ---------- Nebulux Pairs ----------
  ok(await p.evaluate(() => ["small", "medium", "big"].every((s) => { const D = NX.pairsDeal(s), n = D.cols * D.rows, c = {}; D.cards.forEach((x) => (c[x] = (c[x] || 0) + 1)); return D.cards.length === n && Object.values(c).every((v) => v === 2) && Object.keys(c).length === n / 2; })), "Pairs deals two of each picture: 6, 8 or 15 pairs");
  await p.evaluate(() => { NX.closeAll(); NX.setData("pairs-size", "small"); NX.setData("pairs-two", false); NX.open("pairs"); }); await wait(400);
  const PR = ".win[data-app=pairs] ";
  await p.click(PR + "[data-a=go]"); await wait(300);
  await p.evaluate(() => (NX.wins.get("pairs").pairsFast = true));
  ok(await p.evaluate((PR) => document.querySelectorAll(PR + ".prs-card").length === 12 && /0 of 6 pairs/.test(document.querySelector(PR + ".prs-info").textContent), PR), "a small game has 12 cards");
  await shot("pairs");
  { const D = await p.evaluate(() => NX.wins.get("pairs").pairs.deal().cards); const a = D.findIndex((x, i) => D.indexOf(x) === i && D.lastIndexOf(x) !== i && D[1] !== x), wrongB = D.findIndex((x) => x !== D[a]);
    await p.click(PR + `.prs-card[data-i="${a}"]`); await p.click(PR + `.prs-card[data-i="${wrongB}"]`); await wait(80);
    ok(await p.evaluate(() => { const s = NX.wins.get("pairs").pairs.state(); return s.moves === 1 && s.got === 0 && s.up.length === 0; }), "two different cards turn back over and count as a move");
    const pairsOf = {}; D.forEach((x, i) => (pairsOf[x] = (pairsOf[x] || []).concat(i)));
    const first = Object.values(pairsOf)[0]; await p.click(PR + `.prs-card[data-i="${first[0]}"]`); await p.click(PR + `.prs-card[data-i="${first[1]}"]`); await wait(80);
    ok(await p.evaluate((PR, i) => NX.wins.get("pairs").pairs.state().got === 2 && document.querySelector(PR + `.prs-card[data-i="${i}"]`).classList.contains("got"), PR, first[0]), "a matching pair stays face up");
    await p.click(PR + `.prs-card[data-i="${first[0]}"]`); await wait(50);
    ok(await p.evaluate(() => NX.wins.get("pairs").pairs.state().up.length === 0), "a found card can't be turned again");
    for (const [x, y] of Object.values(pairsOf).slice(1)) { await p.click(PR + `.prs-card[data-i="${x}"]`); await p.click(PR + `.prs-card[data-i="${y}"]`); await wait(30); } }
  await wait(200);
  ok(await p.evaluate((PR) => !!document.querySelector(PR + ".wh-done") && /7/.test(document.querySelector(PR + ".wh-done .tv-big").textContent) && NX.data("pairs-best", {}).small.moves === 7, PR), "finding every pair shows your moves and keeps your best");
  await shot("pairs-done");
  await p.click(PR + "[data-a=home2]"); await wait(150); await p.click(PR + "[data-p='2']"); await wait(100); await p.click(PR + "[data-a=go]"); await wait(300);
  await p.evaluate(() => (NX.wins.get("pairs").pairsFast = true));
  { const D = await p.evaluate(() => NX.wins.get("pairs").pairs.deal().cards); const pairsOf = {}; D.forEach((x, i) => (pairsOf[x] = (pairsOf[x] || []).concat(i))); const P = Object.values(pairsOf);
    await p.click(PR + `.prs-card[data-i="${P[0][0]}"]`); await p.click(PR + `.prs-card[data-i="${P[1][0]}"]`); await wait(100);
    ok(await p.evaluate((PR) => NX.wins.get("pairs").pairs.state().turn === 1 && /Player 2's turn/.test(document.querySelector(PR + ".prs-who").textContent), PR), "with two players, a miss passes the turn");
    for (const [x, y] of P) { await p.click(PR + `.prs-card[data-i="${x}"]`); await p.click(PR + `.prs-card[data-i="${y}"]`); await wait(30); } }
  await wait(200);
  ok(await p.evaluate((PR) => /Player 2 wins!/.test(document.querySelector(PR + ".wh-done h2").textContent) && /6 to 0|0 to 6/.test(document.querySelector(PR + ".wh-done .tv-big").textContent), PR), "the player who finds more pairs wins");
  await p.evaluate(() => { NX.closeAll(); NX.setData("pairs-ai", false); NX.open("pairs"); }); await wait(400);
  await p.click(PR + "[data-p=ai]"); await wait(100);
  ok(await p.evaluate((PR) => document.querySelectorAll(PR + "[data-l]").length === 3 && document.querySelectorAll(PR + "[data-p]").length === 3, PR), "Pairs can play the computer, with three memory levels");
  await p.click(PR + "[data-l=hard]"); await wait(100); await p.click(PR + "[data-a=go]"); await wait(300);
  await p.evaluate(() => (NX.wins.get("pairs").pairsFast = true));
  { const D = await p.evaluate(() => NX.wins.get("pairs").pairs.deal().cards); const pairsOf = {}; D.forEach((x, i) => (pairsOf[x] = (pairsOf[x] || []).concat(i))); const P = Object.values(pairsOf);
    ok(await p.evaluate((PR) => /Your turn/.test(document.querySelector(PR + ".prs-who").textContent) && /You: 0/.test(document.querySelector(PR + ".prs-info").textContent), PR), "against the computer it's your turn first");
    await p.click(PR + `.prs-card[data-i="${P[0][0]}"]`); await p.click(PR + `.prs-card[data-i="${P[1][0]}"]`); await wait(5);
    for (let k = 0; k < 200; k++) { const st = await p.evaluate(() => NX.wins.get("pairs").pairs.state()); if (st.over) break;
      if (st.turn === 0 && !st.up.length) { const left = await p.evaluate(() => [...document.querySelectorAll(".win[data-app=pairs] .prs-card:not(.got)")].map((b) => +b.dataset.i)); const miss = left.flatMap((x) => left.filter((y) => D[y] !== D[x]).map((y) => [x, y]))[0], pr = miss || P.find(([x, y]) => left.includes(x) && left.includes(y)); if (pr) { await p.evaluate((x, y) => { const w = NX.wins.get("pairs").pairs; w.flip(x); w.flip(y); }, pr[0], pr[1]); } }
      await wait(40); } }
  await wait(200);
  ok(await p.evaluate((PR) => { const s = NX.wins.get("pairs").pairs.state(); return s.over && s.ai && s.score[0] + s.score[1] === 6 && s.score[1] > 0 && document.querySelectorAll(PR + ".prs-card.p2").length === s.score[1] * 2 && /You win|Nebulux wins|tie/.test(document.querySelector(PR + ".wh-done h2").textContent); }, PR), "the computer takes turns, remembers the cards it saw and finds pairs, and the game ends with a winner");
  await shot("pairs-ai");
  await p.evaluate(() => { NX.setData("pairs-ai", false); });
  await p.evaluate(() => { NX.setData("pairs-two", false); NX.closeAll(); });

  // ---------- Nebulux Four in a Row ----------
  ok(await p.evaluate(() => { const B = [...Array(6)].map(() => Array(7).fill(0)); [0, 1, 2].forEach((c) => NX.fourDrop(B, c, 1)); const r = NX.fourDrop(B, 3, 1); const w = NX.fourWin(B, r, 3);
    const D = [...Array(6)].map(() => Array(7).fill(0)); [[0, 1], [1, 2], [1, 1], [2, 2], [2, 2], [2, 1], [3, 2], [3, 2], [3, 2], [3, 1]].forEach(([c, p]) => NX.fourDrop(D, c, p)); const dr = D.findIndex((row) => row[3] === 1);
    return w && w.length === 4 && NX.fourWin(D, dr, 3) && NX.fourWin(D, dr, 3).length === 4; }), "Four in a Row finds four across and four on a diagonal");
  ok(await p.evaluate(() => { const B = [...Array(6)].map(() => Array(7).fill(0)); [0, 1, 2].forEach((c) => NX.fourDrop(B, c, 1)); const block = NX.fourAI(B, 2, "medium");
    const W = [...Array(6)].map(() => Array(7).fill(0)); [4, 5, 6].forEach((c) => NX.fourDrop(W, c, 2)); [0, 0].forEach((c) => NX.fourDrop(W, c, 1)); const win = NX.fourAI(W, 2, "hard"); return block === 3 && win === 3; }), "the computer blocks your three in a row and takes its own win");
  await p.evaluate(() => { NX.closeAll(); NX.setData("four-mode", "ai"); NX.setData("four-level", "easy"); NX.open("four"); }); await wait(400);
  const F4 = ".win[data-app=four] ";
  await p.click(F4 + "[data-a=go]"); await wait(300); await p.evaluate(() => (NX.wins.get("four").fourFast = true));
  ok(await p.evaluate((F4) => document.querySelectorAll(F4 + ".f4-col").length === 7 && document.querySelectorAll(F4 + ".f4-col i").length === 42 && /Your turn/.test(document.querySelector(F4 + ".f4-who").textContent), F4), "the board has 7 columns of 6");
  await p.click(F4 + ".f4-col[data-c='3']"); await wait(200);
  ok(await p.evaluate((F4) => { const B = NX.wins.get("four").four.board(); return B[5][3] === 1 && B.flat().filter((x) => x === 2).length === 1 && document.querySelectorAll(F4 + "i.f4p1").length === 1 && document.querySelectorAll(F4 + "i.f4p2").length === 1; }, F4), "your disc drops to the bottom and the computer answers");
  await shot("four");
  ok(await p.evaluate((F4) => !document.querySelector(F4 + "[data-a=undo]").disabled, F4), "Undo is ready after a move");
  await p.click(F4 + "[data-a=undo]"); await wait(100);
  ok(await p.evaluate((F4) => { const s = NX.wins.get("four").four.state(); return NX.wins.get("four").four.board().flat().every((x) => !x) && s.turn === 1 && document.querySelector(F4 + "[data-a=undo]").disabled && !document.querySelector(F4 + "i.f4p1"); }, F4), "Undo takes back your move and the computer's answer");
  await p.click(F4 + ".f4-col[data-c='3']"); await wait(200);
  await p.click(F4 + "[data-a=home]"); await wait(150); await p.click(F4 + "[data-m=two]"); await wait(100); await p.click(F4 + "[data-a=go]"); await wait(200);
  for (const c of [0, 1, 0, 1, 0, 1, 0]) { await p.click(F4 + `.f4-col[data-c='${c}']`); await wait(40); }
  ok(await p.evaluate((F4) => NX.wins.get("four").four.state().over && /Player 1 wins!/.test(document.querySelector(F4 + ".f4-who").textContent) && document.querySelectorAll(F4 + "i.f4w").length === 4, F4), "with two players, four down wins and lights up the line");
  await shot("four-win");
  await p.evaluate(() => { NX.setData("four-mode", "ai"); NX.closeAll(); });

  // ---------- Nebulux Math ----------
  ok(await p.evaluate(() => { for (let k = 0; k < 300; k++) { const lv = ["easy", "medium", "hard"][k % 3], s = NX.mathQ("sub", lv), d = NX.mathQ("div", lv), m = NX.mathQ("mul", lv, 7), a = NX.mathQ("add", lv);
    if (s.ans < 0 || s.a - s.b !== s.ans || d.a / d.b !== d.ans || !Number.isInteger(d.ans) || (m.a !== 7 && m.b !== 7) || m.a * m.b !== m.ans || a.a + a.b !== a.ans) return false; } return true; }), "Math questions are right: taking away never goes below zero, dividing comes out even, and the 7 times table uses 7");
  await p.evaluate(() => { NX.closeAll(); NX.setData("math-op", "mul"); NX.setData("math-mode", "twenty"); NX.setData("math-table", 0); NX.open("math"); }); await wait(400);
  const MT = ".win[data-app=math] ";
  ok(await p.evaluate((MT) => document.querySelectorAll(MT + "[data-o]").length === 5 && document.querySelectorAll(MT + "[data-t]").length === 13, MT), "Math has five kinds and a times table picker");
  await p.click(MT + "[data-t='3']"); await wait(100); await p.click(MT + "[data-a=go]"); await wait(300);
  ok(await p.evaluate(() => { const q = NX.wins.get("math").math.q(); return q.sign === "×" && (q.a === 3 || q.b === 3); }), "picking the 3 times table asks the 3 times table");
  await shot("math");
  { const q = await p.evaluate(() => NX.wins.get("math").math.q().ans); for (const ch of String(q)) await p.click(MT + `.mth-pad [data-k='${ch}']`); await p.click(MT + ".mth-pad [data-k=ok]"); await wait(100); }
  ok(await p.evaluate((MT) => { const s = NX.wins.get("math").math.state(); return s.n === 1 && s.right === 1 && /Right/.test(document.querySelector(MT + ".mth-fb").textContent); }, MT), "the number pad types an answer and Check marks it right");
  await p.evaluate(() => NX.wins.get("math").math.answer(-1)); await wait(80);
  ok(await p.evaluate((MT) => { const s = NX.wins.get("math").math.state(); return s.n === 2 && s.right === 1 && s.streak === 0 && /=/.test(document.querySelector(MT + ".mth-fb").textContent); }, MT), "a wrong answer shows the right one and ends the streak");
  await p.evaluate(() => { const M = NX.wins.get("math").math; for (let k = 0; k < 18; k++) M.answer(M.q().ans); }); await wait(200);
  ok(await p.evaluate((MT) => !!document.querySelector(MT + ".wh-done") && /19/.test(document.querySelector(MT + ".wh-done .tv-big").textContent) && /Practice these/.test(document.querySelector(MT + ".wh-done").textContent) && NX.data("math-best", {})["mul:easy:twenty:3"].right === 19, MT), "after 20 questions it shows the score, what to practice, and keeps your best");
  await shot("math-done");
  { const missedQ = await p.evaluate(() => document.querySelector(".win[data-app=math] .mth-miss span").textContent);
    await p.click(MT + "[data-a=drill]"); await wait(200);
    ok(await p.evaluate((MT, mq) => { const M = NX.wins.get("math").math, q = M.q(); return q.text + " = " + q.ans === mq && M.state().drill === 0 && /Practice: 1 to go/.test(document.querySelector(MT + ".mth-count").textContent); }, MT, missedQ), "Practice these asks just the question you missed");
    await p.evaluate(() => { const M = NX.wins.get("math").math; M.answer(-1); }); await wait(80);
    ok(await p.evaluate(() => { const M = NX.wins.get("math").math; return !M.state().over && M.state().drill === 0 && M.q() && M.state().n === 1; }), "missing it again brings it back");
    await p.evaluate(() => { const M = NX.wins.get("math").math; M.answer(M.q().ans); }); await wait(150);
    ok(await p.evaluate((MT) => /All fixed/.test(document.querySelector(MT + ".wh-done").textContent) && /in 2 tries/.test(document.querySelector(MT + ".wh-done").textContent) && NX.data("math-best", {})["mul:easy:twenty:3"].right === 19, MT), "getting it right ends practice, without touching your best score"); }
  await p.click(MT + "[data-a=home2]"); await wait(150); await p.click(MT + "[data-o=add]"); await wait(100); await p.click(MT + "[data-m=minute]"); await wait(100); await p.click(MT + "[data-a=go]"); await wait(300);
  await p.evaluate(() => { const M = NX.wins.get("math").math; for (let k = 0; k < 5; k++) M.answer(M.q().ans); M.end(); }); await wait(200);
  ok(await p.evaluate((MT) => /right in one minute/.test(document.querySelector(MT + ".wh-done").textContent) && NX.data("math-best", {})["add:easy:minute"] === 5, MT), "the one-minute challenge counts how many you get right");
  await p.evaluate(() => { NX.setData("math-mode", "twenty"); NX.closeAll(); });

  // ---------- Nebulux Guess the Word ----------
  ok(await p.evaluate(() => { const T = NX.huntThemes; for (let k = 0; k < 50; k++) { const a = NX.guessPick("Animals"), b = NX.guessPick("Any"); if (a.theme !== "Animals" || !T.Animals.split(" ").includes(a.word) || !T[b.theme] || !T[b.theme].split(" ").includes(b.word)) return false; }
    return NX.guessShow("ICE CREAM", new Set(["C", "E"])) === "_CE C_E__" && NX.guessClean(" ice-cream 2 ") === "ICECREAM" && NX.guessClean("big  cat") === "BIG CAT"; }), "Guess the Word picks words from the theme, shows found letters, and cleans a typed word");
  await p.evaluate(() => { NX.closeAll(); NX.setData("guess-stats", { won: 0, lost: 0, streak: 0, best: 0 }); NX.open("guess"); }); await wait(400);
  const GW = ".win[data-app=guess] ";
  ok(await p.evaluate((GW) => document.querySelectorAll(GW + "[data-t]").length === 15 && !!document.querySelector(GW + "[data-a=two]"), GW), "Guess the Word has Any plus fourteen themes, and two players");
  await p.evaluate(() => NX.wins.get("guess").guess.play("PLANET", "Space")); await wait(200);
  ok(await p.evaluate((GW) => document.querySelectorAll(GW + ".gtw-word span").length === 6 && document.querySelectorAll(GW + ".gtw-keys [data-k]").length === 26 && document.querySelectorAll(GW + ".gtw-fuel i.on").length === 7, GW), "a word shows a blank per letter, 26 keys, and a full tank");
  await p.click(GW + ".gtw-keys [data-k=E]"); await p.click(GW + ".gtw-keys [data-k=Z]"); await wait(80);
  ok(await p.evaluate((GW) => { const s = NX.wins.get("guess").guess.state(); return s.show === "____E_" && s.fuel === 6 && document.querySelector(GW + "[data-k=E]").classList.contains("ok") && document.querySelector(GW + "[data-k=Z]").disabled && /Z/.test(document.querySelector(GW + ".gtw-wrong").textContent); }, GW), "a right letter shows in place, a wrong one costs fuel and is listed");
  await p.focus(GW + ".gtw"); await p.keyboard.press("p"); await p.keyboard.press("l"); await wait(80);
  ok(await p.evaluate(() => NX.wins.get("guess").guess.state().show === "PL__E_"), "letters can be typed on the keyboard too");
  await p.evaluate(() => NX.wins.get("guess").guess.hint()); await wait(80);
  ok(await p.evaluate(() => { const s = NX.wins.get("guess").guess.state(); return s.fuel === 5 && (s.show.match(/_/g) || []).length === 2; }), "a hint shows a letter for one fuel");
  await shot("guess");
  await p.evaluate(() => { const g = NX.wins.get("guess").guess; "PLANET".split("").forEach((c) => g.press(c)); }); await wait(200);
  ok(await p.evaluate((GW) => { const s = NX.wins.get("guess").guess.state(), S = NX.data("guess-stats"); return s.over && document.querySelector(GW + ".gtw-rocket.go") && /got it/.test(document.querySelector(GW + ".gtw-msg").textContent) && S.won === 1 && S.streak === 1 && !!document.querySelector(GW + "[data-a=again]"); }, GW), "finding the word launches the rocket and counts a win");
  await p.evaluate(() => { const g = NX.wins.get("guess").guess; g.play("OTTER", "Animals"); "QWZXJKVB".split("").forEach((c) => g.press(c)); }); await wait(200);
  ok(await p.evaluate((GW) => { const s = NX.wins.get("guess").guess.state(), S = NX.data("guess-stats"); return s.over && s.fuel === 0 && /OTTER/.test(document.querySelector(GW + ".gtw-msg").textContent) && document.querySelectorAll(GW + ".gtw-word .miss").length === 5 && S.lost === 1 && S.streak === 0 && S.best === 1; }, GW), "running out of fuel shows the word and ends the streak");
  await p.evaluate(() => NX.wins.get("guess").guess.pickTwo()); await wait(150);
  await p.type(GW + ".gtw-sw", "big cat"); await p.type(GW + ".gtw-sh", "An animal"); await p.click(GW + ".gtw-secret [type=submit]"); await wait(200);
  ok(await p.evaluate((GW) => { const s = NX.wins.get("guess").guess.state(); return s.two && s.word === "BIG CAT" && s.show === "___ ___" && /An animal/.test(document.querySelector(GW + ".gtw-th").textContent) && !document.querySelector(GW + "[data-a=hint]") && document.querySelectorAll(GW + ".gtw-word .gtw-gap").length === 1; }, GW), "two players: a friend's secret word and hint, with a gap between words");
  await p.evaluate(() => { const g = NX.wins.get("guess").guess; "BIGCAT".split("").forEach((c) => g.press(c)); }); await wait(150);
  ok(await p.evaluate(() => NX.data("guess-stats").won === 1 && NX.wins.get("guess").guess.state().over), "a two-player game does not change your own score");
  await shot("guess-two");
  ok(await p.evaluate(() => { const a = NX.guessDay(new Date(2026, 11, 6)), b = NX.guessDay(new Date(2026, 11, 6)), days = new Set([...Array(20)].map((_, i) => NX.guessDay(new Date(2026, 0, i + 1)).word));
    return a.word === b.word && a.theme === b.theme && NX.huntThemes[a.theme].split(" ").includes(a.word) && days.size >= 12; }), "Today's word is the same all day and changes from day to day");
  await p.evaluate(() => { NX.closeAll(); NX.setData("guess-daily", {}); NX.open("guess"); }); await wait(400);
  await p.click(GW + "[data-a=today]"); await wait(200);
  ok(await p.evaluate((GW) => { const s = NX.wins.get("guess").guess.state(), d = NX.guessDay(); return s.daily && s.word === d.word && /Today's word/.test(document.querySelector(GW + ".gtw-th").textContent); }, GW), "Today's word plays the word of the day");
  await p.evaluate(() => { const g = NX.wins.get("guess").guess; [...new Set(g.state().word.replace(/ /g, ""))].forEach((c) => g.press(c)); }); await wait(150);
  ok(await p.evaluate((GW) => { const T = NX.data("guess-daily"); return T.won && T.word === NX.guessDay().word && /Play more words/.test(document.querySelector(GW + "[data-a=again]").textContent); }, GW), "solving it is saved for today");
  await p.click(GW + "[data-a=home2]"); await wait(150);
  ok(await p.evaluate((GW) => { const b = document.querySelector(GW + "[data-a=today]"); return b.disabled && /Solved today/.test(b.textContent); }, GW), "and the home screen says it's done until tomorrow");
  await shot("guess-home");

  // ---------- Start answers ----------
  ok(await p.evaluate(() => { const a = NX.parseQuick49("what is the capital of japan?"), b = NX.parseQuick49("France's capital"), c = NX.parseQuick49("element fe"), d = NX.parseQuick49("gold element"), e = NX.parseQuick49("element 6"), f = NX.parseQuick49("flag of kenya");
    return a.kind === "capital" && a.c.capital === "Tokyo" && b.c.capital === "Paris" && c.e.name === "Iron" && d.e.sym === "Au" && e.e.name === "Carbon" && f.kind === "flag" && f.c.code === "KE" && /Tokyo/.test(NX.quick49Label(a)[0]) && NX.quick49Label(a)[3] === "Answer" && NX.parseQuick49("element of surprise") === null && NX.parseQuick49("define happy").kind === "define"; }), "Start answers the capital of a country, a flag, and an element by name, symbol or number");
  await p.evaluate(() => { NX.closeAll(); NX.quick49(NX.parseQuick49("capital of peru")); }); await wait(600);
  ok(await p.evaluate(() => NX.wins.get("atlas") && NX.wins.get("atlas").atlas.state().sel === "PE"), "pressing the answer opens Atlas on that country");
  await p.evaluate(() => { NX.closeAll(); NX.quick49(NX.parseQuick49("element 79")); }); await wait(600);
  ok(await p.evaluate(() => NX.wins.get("elements") && NX.wins.get("elements").elements.state().sel === 79), "and an element answer opens Elements on it");
  ok(await p.evaluate(() => { const a = NX.parseQuick49("7 times table"), b = NX.parseQuick49("practice the 12 times tables"), c = NX.parseQuick49("times tables 3"), d = NX.parseQuick49("guess the word animals");
    return a.kind === "table" && a.n === 7 && b.n === 12 && c.n === 3 && NX.parseQuick49("13 times table") === null && d.kind === "guessw" && d.t === "Animals" && /7 times table/.test(NX.quick49Label(a)[0]); }), "Start understands times tables and Guess the Word themes");
  await p.evaluate(() => { NX.closeAll(); NX.quick49(NX.parseQuick49("practice the 6 times table")); }); await wait(600);
  ok(await p.evaluate(() => { const w = NX.wins.get("math"), s = w && w.math.state(), q = w && w.math.q(); return s && s.op === "mul" && s.table === 6 && q && (q.a === 6 || q.b === 6) && !!document.querySelector(".win[data-app=math] .mth-play"); }), "a times table in Start opens Math and starts that table");
  await p.evaluate(() => { NX.closeAll(); NX.quick49(NX.parseQuick49("guess the word space")); }); await wait(600);
  ok(await p.evaluate(() => { const w = NX.wins.get("guess"), s = w && w.guess.state(); return s && s.theme === "Space" && NX.huntThemes.Space.split(" ").includes(s.word); }), "Guess the Word from Start starts a word in that theme");
  await p.evaluate(() => NX.closeAll());
  ok(await p.evaluate(() => NX.parseQuick49("today's word").kind === "guessday" && NX.parseQuick49("word of the day").kind === "guessday" && NX.parseQuick49("todays word").kind === "guessday" && /today's word/.test(NX.quick49Label(NX.parseQuick49("word of the day"))[0])), "Start understands today's word and word of the day");
  await p.evaluate(() => { NX.closeAll(); NX.setData("guess-daily", {}); NX.quick49(NX.parseQuick49("word of the day")); }); await wait(600);
  ok(await p.evaluate(() => { const s = NX.wins.get("guess").guess.state(); return s.daily && s.word === NX.guessDay().word; }), "and it opens straight on today's word");
  await p.evaluate(() => NX.closeAll());
  await p.evaluate(() => NX.closeAll());

  // ---------- they're in Start and the Store ----------
  ok(await p.evaluate(() => ["translate", "radio", "journal", "study", "typing", "today", "habits", "money", "recipes", "podcasts", "space", "piano", "trivia", "countdowns", "elements", "wordhunt", "atlas", "pairs", "four", "math", "guess"].every((a) => NX.apps[a] && NX.apps[a].builtIn && /<svg/.test(NX.icon(a, 20)))), "all the new apps are built in, each with its own icon");
  ok(await p.evaluate(() => NX.apps.gtranslate && NX.apps.gtranslate.webapp && NX.apps.gtranslate.name === "Google Translate" && !NX.apps.translate.webapp), "Google Translate is still in the Store next to Nebulux Translate");
  ok(await p.evaluate(() => NX.version === "5.0.7" && NX.whatsNew[0][0] === "Clocks for other time zones" && NX.whatsNew.length === 3 && NX.whatsNewBefore[0][0] === "Send later and Snooze in Mail"), "What's new shows this version, and the one before is under Earlier updates");
  ok(!errs.length, "no errors" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  console.log(failed ? failed + " FAILED" : "all passed"); await c.close(); b.disconnect(); process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
