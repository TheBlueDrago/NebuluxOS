// Nebulux OS 4.8.1: Nebulux Maps (search, directions, saved places), Nebulux Backup (apps and settings in one file,
// every day by itself, and restore on another PC), and Read aloud in Nebulux Write and Notes.
"use strict";

// ---------- Nebulux Maps: a real map (OpenStreetMap data), place search and directions by car, on foot or by bike ----------
(function () {
  const T = 256, MINZ = 2, MAXZ = 19;
  const lon2x = (lon, z) => ((lon + 180) / 360) * T * 2 ** z;
  const lat2y = (lat, z) => { const s = Math.sin((Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * T * 2 ** z; };
  const x2lon = (x, z) => (x / (T * 2 ** z)) * 360 - 180;
  const y2lat = (y, z) => { const n = Math.PI - (2 * Math.PI * y) / (T * 2 ** z); return (180 / Math.PI) * Math.atan(Math.sinh(n)); };
  // OpenStreetMap's own map pictures (the dark map is the same pictures with a filter, so it costs nothing more)
  const tileURL = (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  const miles = () => !!(NX.wxInfo && NX.wxInfo.fahrenheit && NX.wxInfo.fahrenheit());
  const dist = (m) => (miles() ? (m / 1609.34 < 0.2 ? Math.round(m * 3.281 / 10) * 10 + " ft" : (m / 1609.34).toFixed(m < 16093 ? 1 : 0) + " mi") : (m < 1000 ? Math.round(m / 10) * 10 + " m" : (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km"));
  const dur = (s) => { const h = Math.floor(s / 3600), m = Math.max(1, Math.round((s % 3600) / 60)); return h ? h + " h " + m + " min" : m + " min"; };
  // what to say for each turn (from the route's maneuver type and direction)
  const stepText = (st) => {
    const mv = st.maneuver || {}, m = mv.modifier || "", road = st.name || st.ref || "", on = road ? " onto " + road : "";
    const turn = m === "uturn" ? "Make a U-turn" : m === "straight" ? "Go straight" : m ? "Turn " + m : "Continue";
    switch (mv.type) {
      case "depart": return "Head " + (["north", "south", "east", "west"].find((d) => (m || "").includes(d)) || "out") + (road ? " on " + road : "");
      case "arrive": return "You have arrived" + (m && m !== "straight" ? ", on the " + m.replace("slight ", "") : "");
      case "roundabout": case "rotary": return "At the roundabout, take exit " + (mv.exit || 1) + on;
      case "merge": return "Merge" + (m ? " " + m.replace("slight ", "") : "") + on;
      case "on ramp": return "Take the ramp" + (m ? " on the " + m.replace("slight ", "") : "") + on;
      case "off ramp": return "Take the exit" + (m ? " on the " + m.replace("slight ", "") : "") + on;
      case "fork": return "Keep " + (m.replace("slight ", "") || "straight") + " at the fork" + on;
      case "end of road": return turn + " at the end of the road" + on;
      case "new name": case "continue": return (m && m !== "straight" ? "Keep " + m.replace("slight ", "") : "Continue") + (road ? " on " + road : "");
      default: return turn + on;
    }
  };
  NX.mapsStepText = stepText;

  NX.apps.maps = { name: "Nebulux Maps", icon: "maps", builtIn: true, category: "Travel", size: "1 MB", w: 1040, h: 700, minW: 360, minH: 420,
    desc: "Maps of the whole world: search for places and addresses, get directions by car, on foot or by bike, and save the places you go to.",
    open(body, win, opts) {
      body.classList.add("mp");
      const home = NX.data("wx-place", null), last = NX.data("maps-view", null);
      let V = last && isFinite(last.lat) ? last : home && isFinite(home.lat) ? { lat: home.lat, lon: home.lon, z: 12 } : { lat: 39.5, lon: -98.35, z: 4 };
      let dark = NX.data("maps-dark", null); if (dark == null) dark = document.documentElement.classList.contains("dark") || NX.prefs().theme === "dark";
      let pin = null, route = null, steps = [], tiles = new Map(), saveT = 0;
      const favs = () => NX.data("maps-fav", []) || [];
      body.innerHTML = `<div class="mp-map" tabindex="0" aria-label="Map. Drag to move, use the wheel or plus and minus to zoom." role="application"><div class="mp-tiles"></div><svg class="mp-route" aria-hidden="true"><polyline class="mp-line-bg"/><polyline class="mp-line"/></svg><div class="mp-pins"></div></div>
        <div class="mp-panel"><form class="mp-find" role="search"><span class="mp-ic">${NX.icon("search", 16)}</span><input placeholder="Search Nebulux Maps" aria-label="Search for a place or address" maxlength="120" autocomplete="off"><button class="wv-b" type="button" data-a="dir" title="Directions" aria-label="Directions">${NX.icon("arrow", 16)}</button></form>
          <div class="mp-res" role="listbox" aria-label="Places"></div>
          <div class="mp-card" hidden></div>
          <div class="mp-dir" hidden><div class="mp-dh"><b>Directions</b><button class="wv-b" data-a="dirx" aria-label="Close directions">${NX.icon("close", 14)}</button></div>
            <div class="mp-modes" role="radiogroup" aria-label="How you go"><button class="mp-mode on" data-m="car" role="radio" aria-checked="true">Car</button><button class="mp-mode" data-m="foot" role="radio" aria-checked="false">Walk</button><button class="mp-mode" data-m="bike" role="radio" aria-checked="false">Bike</button></div>
            <label class="mp-in"><i class="mp-dot a"></i><input data-d="from" placeholder="Starting point (or: my location)" aria-label="From"></label>
            <label class="mp-in"><i class="mp-dot b"></i><input data-d="to" placeholder="Where to?" aria-label="To"></label>
            <div class="mp-drow"><button class="btn sm" data-a="swap">Swap</button><button class="btn primary sm" data-a="go">Get directions</button></div>
            <div class="mp-sum" aria-live="polite"></div><ol class="mp-steps"></ol></div>
          <div class="mp-favs"></div></div>
        <div class="mp-ctl"><button class="mp-b" data-z="1" title="Zoom in" aria-label="Zoom in">${NX.icon("zoomin", 18)}</button><button class="mp-b" data-z="-1" title="Zoom out" aria-label="Zoom out">${NX.icon("zoomout", 18)}</button><button class="mp-b" data-a="home" title="My location" aria-label="My location">${NX.icon("pin", 18)}</button><button class="mp-b" data-a="dark" title="Light or dark map" aria-label="Light or dark map">${NX.icon("moon", 18)}</button></div>
        <div class="mp-scale" aria-hidden="true"><i></i><span></span></div>
        <div class="mp-attr">&copy; OpenStreetMap contributors</div>
        <div class="mp-off" hidden>${NX.icon("wifioff", 40)}<b>Maps needs the internet</b><p></p></div>`;
      const $ = (s) => body.querySelector(s), map = $(".mp-map"), tl = $(".mp-tiles"), pins = $(".mp-pins"), svg = $(".mp-route"), res = $(".mp-res"), card = $(".mp-card"), dirBox = $(".mp-dir"), input = $(".mp-find input");
      let mode = "car";
      const size = () => ({ w: map.clientWidth || 800, h: map.clientHeight || 600 });
      const toPx = (lat, lon) => { const { w, h } = size(); return { x: lon2x(lon, V.z) - lon2x(V.lon, V.z) + w / 2, y: lat2y(lat, V.z) - lat2y(V.lat, V.z) + h / 2 }; };
      const fromPx = (x, y) => { const { w, h } = size(); return { lat: y2lat(lat2y(V.lat, V.z) + y - h / 2, V.z), lon: x2lon(lon2x(V.lon, V.z) + x - w / 2, V.z) }; };
      const keep = () => { clearTimeout(saveT); saveT = setTimeout(() => NX.setData("maps-view", { lat: +V.lat.toFixed(5), lon: +V.lon.toFixed(5), z: V.z }), 800); };
      function draw() {
        const { w, h } = size(), n = 2 ** V.z, cx = lon2x(V.lon, V.z), cy = lat2y(V.lat, V.z), x0 = cx - w / 2, y0 = cy - h / 2;
        const want = new Set();
        for (let ty = Math.floor(y0 / T); ty <= Math.floor((y0 + h) / T); ty++) {
          if (ty < 0 || ty >= n) continue;
          for (let tx = Math.floor(x0 / T); tx <= Math.floor((x0 + w) / T); tx++) {
            const wx = ((tx % n) + n) % n, key = V.z + "/" + tx + "/" + ty; want.add(key);
            let im = tiles.get(key); if (!im) { im = new Image(); im.alt = ""; im.draggable = false; im.className = "mp-tile"; im.onload = () => im.classList.add("in"); im.referrerPolicy = "strict-origin-when-cross-origin"; im.src = tileURL(V.z, wx, ty); tiles.set(key, im); tl.appendChild(im); }
            im.style.transform = `translate(${Math.round(tx * T - x0)}px,${Math.round(ty * T - y0)}px)`;
          }
        }
        for (const [k, im] of tiles) if (!want.has(k)) { im.remove(); tiles.delete(k); }
        // the route line and the pins follow the map
        const line = route ? route.map(([lo, la]) => { const p = toPx(la, lo); return p.x.toFixed(1) + "," + p.y.toFixed(1); }).join(" ") : "";
        svg.querySelector(".mp-line").setAttribute("points", line); svg.querySelector(".mp-line-bg").setAttribute("points", line);
        const P = []; if (pin) P.push(Object.assign({ cls: "main" }, pin));
        if (route && route.length) { P.push({ lat: route[0][1], lon: route[0][0], cls: "a", name: "Start" }); P.push({ lat: route[route.length - 1][1], lon: route[route.length - 1][0], cls: "b", name: "End" }); }
        favs().forEach((f, i) => P.push(Object.assign({ cls: "fav", fi: i }, f)));
        pins.innerHTML = P.map((p) => { const q = toPx(p.lat, p.lon); if (q.x < -40 || q.y < -40 || q.x > w + 40 || q.y > h + 40) return ""; return `<button class="mp-pin ${p.cls}" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px" title="${NX.esc(p.name || "")}" aria-label="${NX.esc(p.name || "Pin")}" ${p.fi != null ? `data-fav="${p.fi}"` : ""}></button>`; }).join("");
        pins.querySelectorAll("[data-fav]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const f = favs()[+b.dataset.fav]; if (f) show(f); }));
        // the scale bar: a round distance that fits in about 100 pixels
        const mpp = (156543.03392 * Math.cos((V.lat * Math.PI) / 180)) / n, unit = miles() ? 1609.34 : 1000, small = miles() ? 0.3048 : 1;
        const raw = mpp * 100; let best = small, cands = []; for (const b of [1, 2, 5]) for (let e = -1; e < 8; e++) cands.push(b * 10 ** e);
        for (const c of cands) { const m = c >= (miles() ? 1 : 1) && c * (raw >= unit ? unit : small) <= raw ? c * (raw >= unit ? unit : small) : 0; if (m > best) best = m; }
        $(".mp-scale i").style.width = Math.max(20, Math.round(best / mpp)) + "px"; $(".mp-scale span").textContent = dist(best).replace(/^(\d+)\.0 /, "$1 ");
        keep();
      }
      const go = (lat, lon, z) => { V = { lat: Math.max(-85, Math.min(85, lat)), lon: ((((lon + 180) % 360) + 360) % 360) - 180, z: Math.max(MINZ, Math.min(MAXZ, Math.round(z == null ? V.z : z))) }; draw(); };
      const zoomAt = (dz, x, y) => { const { w, h } = size(); if (x == null) { x = w / 2; y = h / 2; } const before = fromPx(x, y), nz = Math.max(MINZ, Math.min(MAXZ, V.z + dz)); if (nz === V.z) return; V.z = nz; const after = fromPx(x, y); go(V.lat + before.lat - after.lat, V.lon + before.lon - after.lon, nz); };
      const fit = (pts) => { if (!pts.length) return; let a = 90, b = -90, c = 180, d = -180; for (const [lo, la] of pts) { a = Math.min(a, la); b = Math.max(b, la); c = Math.min(c, lo); d = Math.max(d, lo); } const { w, h } = size(); let z = MAXZ; for (; z > MINZ; z--) if (lon2x(d, z) - lon2x(c, z) < w - 120 && lat2y(a, z) - lat2y(b, z) < h - 120) break; go((a + b) / 2, (c + d) / 2, Math.min(z, 17)); };
      // moving around: drag (mouse, pen or one finger), pinch with two fingers, the wheel, double-click, and the keyboard
      const pts = new Map(); let drag = null, pinch = 0;
      map.addEventListener("pointerdown", (e) => { if (e.target.closest(".mp-pin")) return; map.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY, cx: lon2x(V.lon, V.z), cy: lat2y(V.lat, V.z), moved: false }; if (pts.size === 2) { const [p, q] = [...pts.values()]; pinch = Math.hypot(p.x - q.x, p.y - q.y); } });
      map.addEventListener("pointermove", (e) => {
        if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 2 && pinch) { const [p, q] = [...pts.values()], d = Math.hypot(p.x - q.x, p.y - q.y); if (d / pinch > 1.6 || d / pinch < 0.62) { const r = map.getBoundingClientRect(); zoomAt(d > pinch ? 1 : -1, (p.x + q.x) / 2 - r.left, (p.y + q.y) / 2 - r.top); pinch = d; drag = null; } return; }
        if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
        V.lon = x2lon(drag.cx - dx, V.z); V.lat = Math.max(-85, Math.min(85, y2lat(drag.cy - dy, V.z))); draw(); map.classList.add("grab");
      });
      const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (!pts.size) { drag = null; map.classList.remove("grab"); } };
      map.addEventListener("pointerup", up); map.addEventListener("pointercancel", up);
      let wheelAt = 0; map.addEventListener("wheel", (e) => { e.preventDefault(); const now = Date.now(); if (now - wheelAt < 120) return; wheelAt = now; const r = map.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
      map.addEventListener("dblclick", (e) => { const r = map.getBoundingClientRect(); zoomAt(e.shiftKey ? -1 : 1, e.clientX - r.left, e.clientY - r.top); });
      map.addEventListener("keydown", (e) => { const s = 120, cx = lon2x(V.lon, V.z), cy = lat2y(V.lat, V.z), mv = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
        if (mv) { e.preventDefault(); go(y2lat(cy + mv[1], V.z), x2lon(cx + mv[0], V.z)); } else if (e.key === "+" || e.key === "=") zoomAt(1); else if (e.key === "-") zoomAt(-1); });
      // a long press or right-click drops a pin there (then: directions to it, or save it)
      map.addEventListener("contextmenu", (e) => { e.preventDefault(); const r = map.getBoundingClientRect(), p = fromPx(e.clientX - r.left, e.clientY - r.top); show({ name: "Dropped pin", sub: p.lat.toFixed(5) + ", " + p.lon.toFixed(5), lat: p.lat, lon: p.lon }, true); });
      body.querySelectorAll("[data-z]").forEach((b) => (b.onclick = () => zoomAt(+b.dataset.z)));
      $("[data-a=home]").onclick = () => { const h = NX.data("wx-place", null); if (h && isFinite(h.lat)) { show({ name: h.name || "Home", sub: "Your location (from Weather)", lat: h.lat, lon: h.lon }); } else NX.toast("Set your city in Weather first, and Maps will start there."); };
      $("[data-a=dark]").onclick = () => { dark = !dark; NX.setData("maps-dark", dark); map.classList.toggle("dk", dark); draw(); };
      map.classList.toggle("dk", dark);
      // search (Photon, from OpenStreetMap data), nearer places first
      const net = () => { if (NX.netOK && !NX.netOK()) { const o = $(".mp-off"); o.hidden = false; o.querySelector("p").textContent = NX.netWhy(); return false; } $(".mp-off").hidden = true; return true; };
      const label = (f) => { const p = f.properties || {}; const name = p.name || [p.housenumber, p.street].filter(Boolean).join(" ") || p.city || "Place"; const sub = [p.name && p.street ? [p.housenumber, p.street].filter(Boolean).join(" ") : "", p.city && p.city !== name ? p.city : "", p.state, p.country].filter(Boolean).join(", "); return { name, sub, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], kind: p.osm_value || p.type || "" }; };
      async function find(q, n) {
        const u = `https://photon.komoot.io/api/?limit=${n || 6}&lang=en&q=${encodeURIComponent(q)}&lat=${V.lat.toFixed(3)}&lon=${V.lon.toFixed(3)}`;
        const j = await (await fetch(u)).json(); return (j.features || []).filter((f) => f.geometry && f.geometry.coordinates).map(label);
      }
      const pos = (s) => { const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(s || ""); return m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180 ? { name: s.trim(), sub: "", lat: +m[1], lon: +m[2] } : null; };
      async function search(q) {
        q = (q || "").trim(); if (!q) return; card.hidden = true; const c = pos(q); if (c) { show(c); return; }
        if (!net()) return; res.innerHTML = `<p class="mp-note">Searching...</p>`;
        let L; try { L = await find(q); } catch (e) { res.innerHTML = `<p class="mp-note">Maps' search didn't answer. Try again in a moment.</p>`; return; }
        if (!L.length) { res.innerHTML = `<p class="mp-note">Nothing found for "${NX.esc(q)}". Try a city, an address or a place's name.</p>`; return; }
        res.innerHTML = L.map((x, i) => `<button class="mp-r" role="option" data-i="${i}">${NX.icon("pin", 16)}<span><b>${NX.esc(x.name)}</b><small>${NX.esc(x.sub)}</small></span></button>`).join("");
        res.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => show(L[+b.dataset.i])));
        if (L.length === 1) show(L[0]); else fit(L.map((x) => [x.lon, x.lat]));
        win.maps.last = L;
      }
      function show(p, keepZoom) {
        pin = p; res.innerHTML = ""; go(p.lat, p.lon, keepZoom ? V.z : Math.max(V.z, 15));
        const saved = favs().findIndex((f) => Math.abs(f.lat - p.lat) < 1e-5 && Math.abs(f.lon - p.lon) < 1e-5);
        card.hidden = false;
        card.innerHTML = `<div class="mp-ch"><b>${NX.esc(p.name)}</b><button class="wv-b" data-c="x" aria-label="Close">${NX.icon("close", 14)}</button></div><p>${NX.esc(p.sub || "")}</p><p class="mp-ll">${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</p>
          <div class="mp-drow"><button class="btn primary sm" data-c="to">Directions</button><button class="btn sm" data-c="fav">${saved >= 0 ? "Saved" : "Save"}</button><button class="btn sm" data-c="copy">Copy</button></div>`;
        card.querySelector("[data-c=x]").onclick = () => { card.hidden = true; pin = null; draw(); };
        card.querySelector("[data-c=to]").onclick = () => { openDir(); dirBox.querySelector("[data-d=to]").value = p.name + (p.sub ? ", " + p.sub : ""); dirBox._to = p; if (!dirBox.querySelector("[data-d=from]").value) dirBox.querySelector("[data-d=from]").value = "My location"; routeGo(); };
        card.querySelector("[data-c=fav]").onclick = (e) => { const L = favs(); const i = L.findIndex((f) => Math.abs(f.lat - p.lat) < 1e-5 && Math.abs(f.lon - p.lon) < 1e-5); if (i >= 0) { L.splice(i, 1); e.target.textContent = "Save"; } else { L.unshift({ name: p.name, sub: p.sub || "", lat: p.lat, lon: p.lon }); e.target.textContent = "Saved"; } NX.setData("maps-fav", L.slice(0, 50)); drawFavs(); draw(); };
        card.querySelector("[data-c=copy]").onclick = () => { const t = p.name + (p.sub ? ", " + p.sub : "") + " (" + p.lat.toFixed(5) + ", " + p.lon.toFixed(5) + ")"; (NX.clip && NX.clip.copy ? NX.clip.copy(t) : navigator.clipboard.writeText(t)); NX.toast("Copied the place."); };
      }
      function drawFavs() { const L = favs(), f = $(".mp-favs"); f.innerHTML = L.length ? `<h4>Saved places</h4>` + L.map((x, i) => `<div class="mp-fv"><button class="mp-r" data-fv="${i}">${NX.icon("star", 16)}<span><b>${NX.esc(x.name)}</b><small>${NX.esc(x.sub)}</small></span></button><button class="wv-b" data-fx="${i}" aria-label="Remove ${NX.esc(x.name)}">${NX.icon("close", 12)}</button></div>`).join("") : "";
        f.querySelectorAll("[data-fv]").forEach((b) => (b.onclick = () => show(favs()[+b.dataset.fv])));
        f.querySelectorAll("[data-fx]").forEach((b) => (b.onclick = () => { const L2 = favs(); L2.splice(+b.dataset.fx, 1); NX.setData("maps-fav", L2); drawFavs(); draw(); })); }
      input.closest("form").onsubmit = (e) => { e.preventDefault(); search(input.value); };
      // directions
      function openDir() { dirBox.hidden = false; res.innerHTML = ""; card.hidden = true; }
      $("[data-a=dir]").onclick = () => { openDir(); const f = dirBox.querySelector("[data-d=from]"); if (!f.value) f.value = "My location"; dirBox.querySelector("[data-d=to]").focus(); };
      $("[data-a=dirx]").onclick = () => { dirBox.hidden = true; route = null; steps = []; draw(); };
      dirBox.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { mode = b.dataset.m; dirBox.querySelectorAll("[data-m]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); }); if (route) routeGo(); }));
      dirBox.querySelector("[data-a=swap]").onclick = () => { const a = dirBox.querySelector("[data-d=from]"), b = dirBox.querySelector("[data-d=to]"); [a.value, b.value] = [b.value, a.value]; [dirBox._from, dirBox._to] = [dirBox._to, dirBox._from]; if (a.value && b.value) routeGo(); };
      dirBox.querySelectorAll("[data-d]").forEach((i) => { i.oninput = () => { dirBox["_" + i.dataset.d] = null; }; i.onkeydown = (e) => { if (e.key === "Enter") routeGo(); }; });
      dirBox.querySelector("[data-a=go]").onclick = () => routeGo();
      const where = async (text, known) => {
        if (known) return known; const t = (text || "").trim(); if (!t) return null;
        if (/^(my location|current location|here|home)$/i.test(t)) { const h = NX.data("wx-place", null); return h && isFinite(h.lat) ? { name: h.name || "My location", lat: h.lat, lon: h.lon } : { name: "Map center", lat: V.lat, lon: V.lon }; }
        return pos(t) || (await find(t, 1))[0] || null;
      };
      async function routeGo() {
        const sum = dirBox.querySelector(".mp-sum"), ol = dirBox.querySelector(".mp-steps"); ol.innerHTML = "";
        if (!net()) return; sum.textContent = "Finding the way...";
        let a, b; try { a = await where(dirBox.querySelector("[data-d=from]").value, dirBox._from); b = await where(dirBox.querySelector("[data-d=to]").value, dirBox._to); } catch (e) { sum.textContent = "Maps' search didn't answer. Try again in a moment."; return; }
        if (!a || !b) { sum.textContent = !a ? "The starting point wasn't found." : "Where you're going wasn't found."; return; }
        dirBox._from = a; dirBox._to = b;
        try {
          const u = `https://routing.openstreetmap.de/routed-${mode}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson&steps=true`;
          const j = await (await fetch(u)).json(), r = j.routes && j.routes[0]; if (!r) throw new Error(j.message || "no route");
          route = r.geometry.coordinates; steps = (r.legs || []).flatMap((l) => l.steps || []);
          sum.innerHTML = `<b>${dur(r.duration)}</b> <span>${dist(r.distance)}</span> <small>${mode === "car" ? "by car" : mode === "foot" ? "walking" : "by bike"}</small>`;
          ol.innerHTML = steps.map((st, i) => `<li data-s="${i}"><span>${NX.esc(stepText(st))}</span>${st.distance > 0 ? `<small>${dist(st.distance)}</small>` : ""}</li>`).join("");
          ol.querySelectorAll("[data-s]").forEach((li) => (li.onclick = () => { const st = steps[+li.dataset.s]; if (st && st.maneuver) go(st.maneuver.location[1], st.maneuver.location[0], 17); }));
          pin = null; fit(route); win.maps.summary = { duration: r.duration, distance: r.distance, steps: steps.length };
        } catch (e) { route = null; draw(); sum.textContent = "No way was found between those places" + (mode !== "car" ? " for that way of going." : "."); }
      }
      const ro = new ResizeObserver(() => draw()); ro.observe(map);
      win.onclose = () => { ro.disconnect(); NX.setData("maps-view", { lat: +V.lat.toFixed(5), lon: +V.lon.toFixed(5), z: V.z }); };
      win.onopts = (o) => { if (o && o.at) show({ name: o.name || "This place", sub: o.at.map((n) => n.toFixed(4)).join(", "), lat: o.at[0], lon: o.at[1] }); if (o && o.q) { input.value = o.q; search(o.q); } if (o && o.to) { openDir(); dirBox.querySelector("[data-d=to]").value = o.to; dirBox.querySelector("[data-d=from]").value = "My location"; routeGo(); } };
      win.maps = { view: () => Object.assign({}, V), go, zoom: zoomAt, search, show, route: (from, to, m) => { openDir(); if (m) dirBox.querySelector(`[data-m=${m}]`).click(); dirBox.querySelector("[data-d=from]").value = from; dirBox.querySelector("[data-d=to]").value = to; dirBox._from = dirBox._to = null; return routeGo(); }, tiles: () => tiles.size, toPx, fromPx, dark: () => dark };
      drawFavs(); net(); requestAnimationFrame(draw);
      if (opts) win.onopts(opts);
    } };
  // "Open in Maps" for addresses in Contacts, and Start's "directions to ..." and "map of ..."
  NX.openMap = (q) => NX.open("maps", { q });
})();

// ---------- Nebulux Backup: your apps' data and settings in one file, every day by itself, and restore it anywhere ----------
(function () {
  const VERSION = 1, EXT = ".nxbackup";
  const stamp = (t) => new Date(t).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
  // what goes in: every app's data and every setting of this account (Vault stays encrypted with its master password)
  // (files are not in it: they stay in their folders, and in a browser tab they live in "vfs", which a restore must not roll back)
  const SKIP = ["vfs", "backup-last", "backup-files"];
  NX.backupMake = () => { if (!NX.me) throw new Error("Sign in first."); const data = Object.assign({}, NX.get("data:" + NX.me.id, {})); SKIP.forEach((k) => delete data[k]); return { nebuluxBackup: VERSION, os: NX.version, made: Date.now(), user: NX.me.name || "", prefs: NX.get("prefs:" + NX.me.id, {}), data }; };
  NX.backupRead = (text) => { let j; try { j = JSON.parse(text); } catch (e) { throw new Error("That isn't a Nebulux backup file."); } if (!j || !j.nebuluxBackup || typeof j.data !== "object" || typeof j.prefs !== "object") throw new Error("That isn't a Nebulux backup file."); if (j.nebuluxBackup > VERSION) throw new Error("That backup is from a newer Nebulux OS. Update first."); return j; };
  NX.backupApply = (j, how) => {
    if (!NX.me) throw new Error("Sign in first.");
    const keepData = how === "merge" ? NX.get("data:" + NX.me.id, {}) : {}, keepPrefs = how === "merge" ? NX.get("prefs:" + NX.me.id, {}) : {};
    // (the backup's own record of when it ran is not brought back: this PC keeps its own)
    const data = Object.assign(keepData, j.data); for (const k of SKIP) { delete data[k]; const mine = NX.data(k, null); if (mine != null) data[k] = mine; }
    NX.set("data:" + NX.me.id, data); NX.set("prefs:" + NX.me.id, Object.assign(keepPrefs, j.prefs));
  };
  const name = (auto) => (auto ? "Nebulux backup (daily)" : "Nebulux backup " + ((d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"))(new Date())) + EXT;
  NX.backupNow = async (auto) => {
    const dir = await NX.folder("Documents"); let to = dir;
    try { const r = await NX.fs.list(dir); const b = r.entries.find((x) => x.dir && x.name === "Backups"); to = b ? b.path : (await NX.fs.create(dir, "Backups", true)).path; } catch (e) { to = dir; }
    // (the daily one takes the place of yesterday's. One you make yourself never takes the place of another, also not on the same day)
    const text = JSON.stringify(NX.backupMake()), path = auto ? (NX.fs.join ? NX.fs.join(to, name(auto)) : to.replace(/\/$/, "") + "/" + name(auto)) : (await NX.fs.create(to, name(auto), false)).path;
    await NX.fs.write(path, text);
    NX.setData("backup-last", { t: Date.now(), path, size: text.length }); NX.filesChanged && NX.filesChanged();
    return path;
  };
  // every day by itself (when it's on): a little after signing in, if the last one is a day old
  const daily = () => { if (!NX.me || NX.prefs().autoBackup === false) return; const L = NX.data("backup-last", null); if (L && Date.now() - L.t < 864e5) return; NX.backupNow(true).catch(() => {}); };
  document.addEventListener("nx:signin", () => setTimeout(daily, NX.fast ? 3000 : 60000));
  setInterval(daily, 3600e3);

  NX.apps.backup = { name: "Nebulux Backup", icon: "backup", builtIn: true, category: "Utilities", size: "1 MB", w: 720, h: 600, minW: 360, minH: 420,
    desc: "Back up your notes, contacts, calendar, documents' settings, passwords (still locked) and every setting into one file, every day by itself. Restore it on this PC or another one.",
    open(body, win) {
      body.classList.add("bk");
      const draw = async () => {
        const L = NX.data("backup-last", null), on = NX.prefs().autoBackup !== false;
        const files = await NX.docFiles(/\.nxbackup$/i).catch(() => []);
        let more = []; try { const d = await NX.folder("Documents"), r = await NX.fs.list(d), b = r.entries.find((x) => x.dir && x.name === "Backups"); if (b) more = (await NX.fs.list(b.path)).entries.filter((x) => !x.dir && /\.nxbackup$/i.test(x.name)).map((x) => Object.assign({ where: "Backups" }, x)); } catch (e) { /* none yet */ }
        const all = more.concat(files).sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
        const n = Object.keys(NX.backupMake().data).length;
        body.innerHTML = `<div class="bk-hero">${NX.icon("backup", 56)}<div><h2>Nebulux Backup</h2><p>${L ? "Last backed up " + NX.esc(stamp(L.t)) + "." : "Not backed up yet."} Everything your apps keep (${n} kind${n === 1 ? "" : "s"} of things) and all your settings go into one file in Documents &gt; Backups.</p></div></div>
          <div class="bk-row"><button class="btn primary" data-a="now">Back up now</button><label class="bk-sw"><input type="checkbox" data-a="auto" ${on ? "checked" : ""}> Back up every day by itself</label></div>
          <div class="bk-what"><h3>What's in a backup</h3><p>Notes, Contacts, Calendar, Reminders, Sticky Notes, saved places in Maps, your Start and taskbar, wallpapers, themes and every setting. Nebulux Vault goes in still locked with your master password. Your files (documents, pictures, music) aren't in it${NX.native ? `: copy those to a USB drive too.</p><button class="btn sm" data-a="files">Back up my files...</button>` : ".</p>"}</div>
          <h3>Restore</h3><p class="bk-note">Pick a backup to bring back on this PC. Copy a backup file into Documents, Desktop or Downloads to restore it from another PC.</p>
          <div class="bk-list">${all.length ? all.slice(0, 12).map((f, i) => `<div class="bk-f"><span>${NX.icon("backup", 24)}<b>${NX.esc(f.name)}</b><small>${NX.esc(f.where)}${f.mtime ? " &middot; " + NX.esc(stamp(f.mtime)) : ""}</small></span><button class="btn sm" data-r="${i}">Restore</button></div>`).join("") : `<p class="bk-note">No backups here yet.</p>`}</div>`;
        body.querySelector("[data-a=now]").onclick = async (e) => { e.target.disabled = true; e.target.textContent = "Backing up..."; try { const p = await NX.backupNow(false); NX.toast("Backed up to " + p.replace(/^.*\/(Documents\/)/, "$1") + "."); } catch (er) { NX.toast(er.message || "The backup couldn't be saved."); } draw(); };
        { const f = body.querySelector("[data-a=files]"); if (f) f.onclick = () => NX.open("settings", { page: "system", find: "Back up" }); }
        body.querySelector("[data-a=auto]").onchange = (e) => { NX.setPref("autoBackup", e.target.checked); if (e.target.checked) daily(); };
        body.querySelectorAll("[data-r]").forEach((b) => (b.onclick = async () => {
          const f = all[+b.dataset.r]; let j; try { j = NX.backupRead(await NX.fs.read(f.path)); } catch (er) { NX.toast(er.message); return; }
          const how = await NX.ask(body, { title: "Restore this backup?", text: `From ${stamp(j.made)}${j.user ? " (" + j.user + ")" : ""}. "Replace" puts this PC back exactly as the backup was; "Add" keeps what's here and brings back the rest.`, ok: "Replace", alt: "Add" });
          if (!how) return; NX.backupApply(j, how === "alt" ? "merge" : "replace"); NX.toast("Restored. Nebulux OS is starting again with it..."); setTimeout(() => location.reload(), NX.fast ? 300 : 1500);
        }));
      };
      win.backup = { draw }; draw();
    } };
})();

// ---------- Read aloud in Nebulux Write and Nebulux Notes (the selected words, or the whole page) ----------
(function () {
  NX.readAloud = (el, btn) => {
    const SS = window.speechSynthesis; if (!SS || typeof SpeechSynthesisUtterance === "undefined") { NX.toast("This computer can't read out loud."); return; }
    if (SS.speaking) { SS.cancel(); if (btn) btn.classList.remove("on"); return; }
    const sel = String(window.getSelection() || ""), text = (sel && el.contains(window.getSelection().anchorNode) ? sel : el.innerText || "").trim();
    if (!text) { NX.toast("There's nothing to read yet."); return; }
    const u = new SpeechSynthesisUtterance(text.slice(0, 30000)); u.rate = +NX.prefs().narratorRate || 1; u.onend = u.onerror = () => { if (btn) btn.classList.remove("on"); };
    if (btn) btn.classList.add("on"); SS.speak(u); NX.readAloud.last = text;
  };
  const add = (win, barSel, pageSel) => {
    const bar = win.el.querySelector(barSel), page = win.el.querySelector(pageSel); if (!bar || !page || bar.querySelector("[data-ra]")) return;
    const b = document.createElement("button"); b.className = "wr-b"; b.dataset.ra = "1"; b.title = "Read aloud"; b.setAttribute("aria-label", "Read aloud"); b.innerHTML = NX.icon("sound", 16);
    b.onclick = () => NX.readAloud(page, b); bar.appendChild(b);
    const was = win.onclose; win.onclose = () => { if (window.speechSynthesis && b.classList.contains("on")) speechSynthesis.cancel(); if (was) was(); };
  };
  document.addEventListener("nx:winopen", (e) => setTimeout(() => { const w = NX.wins.get(e.detail); if (!w) return; if (e.detail === "write") add(w, ".wr-tools", ".wr-page"); if (e.detail === "notebook") add(w, ".nb-bar", ".nb-page"); }, 0));
})();
