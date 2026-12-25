// Nebulux Store: browse apps by category, open an app's page, install it (with a progress bar) and uninstall it from
// your Library. Installed apps appear in Start, on the desktop and in Settings > Apps.
"use strict";
(function () {
  const CATS = [["all", "Home"], ["Entertainment", "Entertainment"], ["Music", "Music"], ["Social", "Social"], ["Productivity", "Productivity"], ["Creativity", "Creativity"], ["AI", "AI"], ["Games", "Games"], ["Shopping", "Shopping"], ["Education", "Education"], ["Utilities", "Utilities"], ["Web", "Nebulux"]];
  const NAVICON = { all: "home", Entertainment: "tv", Music: "note", Social: "chat", Productivity: "apps", Creativity: "brush", AI: "star", Games: "pad", Shopping: "bag", Education: "book", Utilities: "tool", Web: "globe" };
  // the Home page: a featured banner, then a row for each kind of app (like the Microsoft Store)
  const NEWAPPS = ["chess", "solitaire", "spider", "sudoku", "mines", "snake", "tiles"]; // made for Nebulux OS, shown first on Home
  const FEATURED = [["chess", "New games", "Nova Chess, Star Solitaire, Nova Sudoku and Nova Mines, made for Nebulux OS.", ["chess", "solitaire", "sudoku", "mines", "spider", "snake"]], ["netflix", "Movies and shows", "Netflix, Disney+, Prime Video and more, in their own windows.", ["netflix", "disney", "disneyplus", "primevideo", "prime", "hulu", "twitch", "max", "youtube"]], ["spotify", "Your music", "Spotify, YouTube Music, SoundCloud and Apple Music.", ["spotify", "ytmusic", "youtubemusic", "soundcloud", "applemusic", "pandora", "deezer"]], ["onlyoffice", "Work without the internet", "ONLYOFFICE, LibreOffice, Thunderbird and Obsidian run on this PC, not on a website.", ["onlyoffice", "libreoffice", "thunderbird", "obsidian", "calibre", "todoist"]], ["kdenlive", "Make something", "Kdenlive, GIMP, Blender, Inkscape, Krita and OBS Studio: full creative apps, free.", ["kdenlive", "gimp", "blender", "inkscape", "krita", "obs"]], ["steam", "Games on this PC", "Steam, Minecraft, Heroic and Lutris play real games, many Windows games too.", ["steam", "minecraft", "heroic", "lutris", "roblox", "supertuxkart"]], ["xboxcloud", "Play in the cloud", "Xbox Cloud Gaming and GeForce NOW stream big games to this computer.", ["xboxcloud", "geforcenow", "geforce", "boosteroid", "roblox", "discord", "chess"]]];
  const ROWS = [["Entertainment", "Watch"], ["Music", "Listen"], ["Social", "Chat and share"], ["Productivity", "Work and school"], ["AI", "AI assistants"], ["Games", "Play"], ["Creativity", "Create"], ["Shopping", "Shop"], ["Education", "Learn"], ["Utilities", "Handy tools"], ["Web", "Made by Nebulux"]];
  // real apps (installed on this PC) first, then the ones that open a website
  const isReal = (a) => !!a.native || !a.url;
  const storeApps = () => { const L = Object.entries(NX.apps).filter(([, a]) => !a.builtIn && !a.transient); return [...L.filter(([, a]) => isReal(a)), ...L.filter(([, a]) => !isReal(a))]; };
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 2 ? "just now" : m < 60 ? m + " minutes ago" : m < 1440 ? Math.round(m / 60) + (m < 90 ? " hour ago" : " hours ago") : new Date(t).toLocaleDateString(); };
  const isIn = (id) => !!(NX.apps[id] && NX.apps[id].builtIn) || NX.prefs().installed.includes(id);
  NX.install = (id) => {
    const p = NX.prefs(); if (p.installed.includes(id)) return;
    NX.setPref("installed", [...p.installed, id]);
    NX.setData("app-added", Object.assign({}, NX.data("app-added", {}), { [id]: Date.now() })); // for Start's Recently added
    if (!p.desktop.includes(id)) NX.setPref("desktop", [...NX.prefs().desktop, id]);
    NX.shell && NX.shell.refresh();
  };
  NX.uninstall = (id) => {
    if (!NX.apps[id] || NX.apps[id].builtIn) return;
    NX.close(id, true); const p = NX.prefs();
    NX.setPref("installed", p.installed.filter((x) => x !== id)); NX.setPref("pinned", NX.prefs().pinned.filter((x) => x !== id));
    NX.setPref("desktop", NX.prefs().desktop.filter((x) => x !== id)); NX.setPref("recent", NX.prefs().recent.filter((x) => x !== id));
    NX.shell && NX.shell.refresh(); NX.toast(NX.apps[id].name + " was uninstalled.");
  };
  // Uninstall, from Start, the desktop, Settings and the Store (5.2): it asks first, an app that's open closes, its files go too, and when that
  // didn't work it says why and the app stays. (Until then a right-click in Start or on the desktop only took the icon of a real app away.)
  NX.canRemove = (id) => { const a = NX.apps[id]; return !!a && !a.transient && (a.winprog ? !!a.winun : !a.builtIn); };
  const removing = new Set();
  NX.removeApp = async (id, host) => {
    const a = NX.apps[id]; if (!NX.canRemove(id) || removing.has(id)) return false; if (a.winprog) return NX.wineRemove(a.winun, host);
    const real = !!(NX.isNative && NX.isNative(id)), open = () => (real ? NX.nativeRunning.has(id) : NX.winsOf(id).length > 0);
    const yes = await NX.ask(host || document.body, { title: `Uninstall ${a.name}?`, text: (open() ? "It's open, and closes first. " : "") + (id === "wine" ? "Your Windows programs won't open any more. They stay on this computer, in case you set this up again." : real ? "The app is removed from this computer. The files you made with it stay." : "You can get it again in the Nebulux Store."), ok: "Uninstall" });
    if (yes !== true || !NX.canRemove(id) || removing.has(id)) return false; removing.add(id);
    try {
      if (real) {
        NX.toast(`Uninstalling ${a.name}...`);
        if (open()) { await NX.nativeClose(id); for (let i = 0; i < 40 && open(); i++) { await new Promise((r) => setTimeout(r, 300)); if (i % 4 === 3) await NX.nativeCheck(); } if (open()) throw new Error("Close it first, then try again."); }
        await NX.uninstallNative(id);
      }
      NX.uninstall(id); if (id === "wine" && NX.wineRefresh) NX.wineRefresh(); return true;
    } catch (e) { NX.toast(`${a.name} couldn't be uninstalled. ${e.message}`, { ms: 8000 }); return false; } finally { removing.delete(id); }
  };
  NX.apps.store = { name: "Nebulux Store", icon: "store", builtIn: true, w: 1040, h: 680, minW: 420, minH: 380, desc: "Get apps and games for Nebulux OS.",
    open(body, win, opts) {
      body.classList.add("store");
      let view = opts.app ? "app:" + opts.app : "all", q = String((opts && opts.q) || "").trim().toLowerCase().slice(0, 60), busy = {}, upd = {}, updT = 0;
      // the real apps' updates: what the last one did, and whether one is going on now
      const updLoad = async () => { if (!NX.native) return; try { upd = await NX.api("GET", "/native/updates"); } catch (e) { return; } if (view === "library" && NX.wins.has("store")) draw(); clearTimeout(updT); if (upd.updating && NX.wins.has("store")) updT = setTimeout(updLoad, 2000); };
      const card = (id, a) => `<div class="st-card" data-app="${id}" tabindex="0" role="button" aria-label="${NX.esc(a.name)}">${NX.icon(a.icon || id, 52)}<b>${NX.esc(a.name)}</b><small>${a.category}${a.url && !a.native ? " · Online" : ""}</small>${btn(id)}</div>`;
      const btn = (id) => busy[id] != null ? `<span class="st-prog"><i style="width:${busy[id]}%"></i></span>` : isIn(id) ? `<button class="btn" data-launch="${id}">Open</button>` : `<button class="btn primary" data-get="${id}">${NX.apps[id].url ? "Get" : "Install"}</button>`;
      const draw = () => {
        const list = storeApps().filter(([, a]) => (view === "all" || view === "library" || a.category === view) && (!q || (a.name + " " + a.desc + " " + a.category).toLowerCase().includes(q)));
        let main;
        if (view.startsWith("app:")) {
          const id = view.slice(4), a = NX.apps[id];
          main = !a ? `<p>That app isn't here.</p>` : `<button class="st-back" data-view="all">${NX.icon("back", 16)} Back</button>
            <div class="st-detail"><div class="st-dh"${(() => { const m = String(a.icon || "").match(/^brand:([^:|]+)/); return m ? ` style="--tint:${m[1].split(",")[0]}"` : ""; })()}>${NX.icon(a.icon || id, 96)}<div><h2>${NX.esc(a.name)}</h2><p class="st-pub">${NX.esc(a.publisher || "Nebulux")} · ${a.category}</p>${btn(id)}${isIn(id) ? `<button class="btn ghost" data-remove="${id}">Uninstall</button>` : ""}</div></div>
            <h3>Description</h3><p>${NX.esc(a.desc)}</p><h3>Details</h3><div class="st-facts"><div><span>Size</span><b>${(NX.native && a.realSize) || a.size || "1 MB"}</b></div><div><span>Works</span><b>${a.native && NX.native ? "As a real app on this PC" : a.native && !a.url ? "On the real Nebulux OS (from the USB)" : a.url ? "Online: the website, in its own window (needs the internet)" : "On this PC, no internet needed"}</b></div><div><span>Price</span><b>Free</b></div></div>${(() => { const real = (a.native ? [] : (NX.realFor || {})[id] || []).filter((x) => NX.apps[x]); return real.length ? `<h3>Real apps that do this on your PC</h3><div class="st-grid st-like st-real">${real.map((x) => card(x, NX.apps[x])).join("")}</div>` : ""; })()}${(() => { const like = storeApps().filter(([x, b]) => x !== id && b.category === a.category).slice(0, 6); return like.length ? `<h3>More like this</h3><div class="st-grid st-like">${like.map(([x, b]) => card(x, b)).join("")}</div>` : ""; })()}</div>`;
        } else if (view === "library") {
          const mine = storeApps().filter(([id]) => isIn(id));
          main = `<h2>Library</h2>${NX.native && mine.some(([id]) => NX.isNative && NX.isNative(id)) ? `<div class="st-lrow st-upd">${NX.icon("restart", 30)}<b>App updates</b><small>${upd.updating ? "Updating your apps. You can keep using them." : upd.result && upd.result.error ? NX.esc(upd.result.error) : upd.last ? "Up to date, checked " + ago(upd.last) : "Checked by themselves once a day"}</small><button class="btn" data-upd ${upd.updating ? "disabled" : ""}>${upd.updating ? "Updating..." : "Update all"}</button></div>` : ""}${mine.length ? `<div class="st-lib">${mine.map(([id, a]) => `<div class="st-lrow">${NX.icon(a.icon || id, 36)}<b>${NX.esc(a.name)}</b><small>${a.category}</small><button class="btn" data-launch="${id}">Open</button><button class="btn ghost" data-remove="${id}">Uninstall</button></div>`).join("")}</div>` : `<div class="st-empty st-empty-card">${NX.icon("store", 64)}<b>Nothing installed yet</b><p>Apps and games you install from the Nebulux Store show up here.</p><button class="btn primary" data-view="all">Find something on Home</button></div>`}`;
        } else {
          if (view === "all" && !q) {
            const f = FEATURED[Math.floor(Date.now() / 86400000) % FEATURED.length], fa = NX.apps[f[0]];
            const rows = ROWS.map(([cat, title]) => { const apps = storeApps().filter(([, a]) => a.category === cat); return apps.length ? `<div class="st-rowh"><h3>${title}</h3><button class="st-see" data-view="${cat}">See all ${NX.icon("chevron", 11)}</button></div><div class="st-rowwrap"><button class="st-arrow l" aria-label="Back">${NX.icon("back", 16)}</button><div class="st-row">${apps.slice(0, 12).map(([id, a]) => card(id, a)).join("")}</div><button class="st-arrow r" aria-label="More">${NX.icon("fwd", 16)}</button></div>` : ""; }).join("");
            const fresh = NEWAPPS.filter((id) => NX.apps[id]).map((id) => [id, NX.apps[id]]);
            const newRow = fresh.length ? `<div class="st-rowh"><h3>New on Nebulux OS</h3></div><div class="st-rowwrap"><button class="st-arrow l" aria-label="Back">${NX.icon("back", 16)}</button><div class="st-row st-new">${fresh.map(([id, a]) => card(id, a)).join("")}</div><button class="st-arrow r" aria-label="More">${NX.icon("fwd", 16)}</button></div>` : "";
            main = `<div class="st-hero"><div><small>Featured</small><h2>${f[1]}</h2><p>${f[2]}</p><button class="btn primary" data-app-open="${f[0]}">See ${NX.esc(fa.name)}</button></div><div class="st-hero-tiles">${[...new Set(f[3])].filter((x) => NX.apps[x]).slice(0, 6).map((x) => NX.icon(NX.apps[x].icon, 64)).join("")}</div></div>${newRow}${rows}`;
          } else main =
            `<h2>${q ? "Results" : CATS.find((c) => c[0] === view)[1]}</h2>${list.length ? `<div class="st-grid">${list.map(([id, a]) => card(id, a)).join("")}</div>` : `<p class="st-empty">No apps match.</p>`}`;
        }
        body.innerHTML = `<aside class="st-side">${CATS.map(([k, n]) => `<button class="st-nav ${view === k ? "on" : ""}" data-view="${k}"><span class="st-ni" data-ri="${NAVICON[k] || "apps"}">${NX.icon(NAVICON[k] || "apps", 15)}</span><span>${n}</span></button>`).join("")}<button class="st-nav lib ${view === "library" ? "on" : ""}" data-view="library"><span class="st-ni" data-ri="library">${NX.icon("library", 15)}</span><span>Library</span></button></aside>
          <section class="st-main"><label class="st-search">${NX.icon("search", 16)}<input placeholder="Search apps and games" value="${NX.esc(q)}" aria-label="Search apps and games"></label>${main}</section>`;
        wire();
      };
      const install = async (id) => {
        if (busy[id] != null || isIn(id)) return;
        // 5.0.3: a real app on its way shows how far along it is under the Store icon on the taskbar (the slowest one when there are several)
        const tbp = () => { if (!NX.tbProgress) return; const L = Object.values(busy).filter((x) => typeof x === "number"); NX.tbProgress("store", L.length ? Math.min(...L) : null); };
        const a = NX.apps[id];
        if (NX.family && NX.family.storeAsk && !(await NX.family.storeAsk(id))) return;
        if (NX.native && a.native && NX.nativeOK) { // the real app, from Flathub
          if (!NX.online()) { NX.toast("Connect to the internet to get apps."); NX.shell.openWifi(); return; }
          busy[id] = 3; draw(); tbp(); if (NX.persistent === false) { const can = NX.saving && NX.saving.state === "can" && !NX.savingMade; if (!NX.savingMade) NX.toast("This USB doesn't save changes, so " + a.name + " will be gone after you turn the computer off." + (can ? " Click here to turn on saving." : ""), can ? () => NX.turnOnSaving() : undefined); }
          NX.installNative(id, (j) => { busy[id] = j.pct ? Math.max(3, j.pct) : Math.min(90, (busy[id] || 3) + 2); const bar = body.querySelector(`[data-app="${id}"] .st-prog i, .st-detail .st-prog i`); if (bar) bar.style.width = busy[id] + "%"; tbp(); })
            .then(() => { delete busy[id]; tbp(); NX.install(id); NX.toast(a.name + " is installed. Find it in Start."); if (NX.wins.has("store")) draw(); })
            .catch((e) => { delete busy[id]; tbp(); NX.toast(e.message); if (NX.wins.has("store")) draw(); });
          return;
        }
        if (!a.url && a.native) { NX.toast(a.name + " installs on the real Nebulux OS (started from the USB)."); return; }
        busy[id] = 0; draw();
        const t = setInterval(() => {
          if (!NX.wins.has("store")) { clearInterval(t); delete busy[id]; NX.install(id); return; }
          busy[id] = Math.min(100, busy[id] + 9 + Math.random() * 14);
          const bar = body.querySelector(`[data-app="${id}"] .st-prog i, .st-detail .st-prog i`); if (bar) bar.style.width = busy[id] + "%";
          if (busy[id] >= 100) { clearInterval(t); delete busy[id]; NX.install(id); NX.toast(NX.apps[id].name + " is installed. Find it in Start."); draw(); }
        }, 120);
      };
      function wire() {
        body.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { view = b.dataset.view; draw(); if (view === "library") updLoad(); }));
        const ub = body.querySelector("[data-upd]"); if (ub) ub.onclick = async () => { if (!NX.online()) { NX.toast("Connect to the internet to update your apps."); return; } ub.disabled = true; try { await NX.api("POST", "/native/update"); } catch (e) { NX.toast(e.message); } updLoad(); };
        body.querySelectorAll(".st-card").forEach((c) => { const go = (e) => { if (e.target.closest("button")) return; view = "app:" + c.dataset.app; draw(); }; c.onclick = go; c.onkeydown = (e) => { if (e.key === "Enter") go(e); }; });
        body.querySelectorAll("[data-get]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); install(b.dataset.get); }));
        body.querySelectorAll("[data-launch]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); NX.open(b.dataset.launch); }));
        body.querySelectorAll("[data-remove]").forEach((b) => (b.onclick = async (e) => { e.stopPropagation(); if ((await NX.removeApp(b.dataset.remove, body)) && body.isConnected) draw(); }));
        // the arrows on each row of apps
        const arrowRows = []; body.querySelectorAll(".st-rowwrap").forEach((w) => { const row = w.querySelector(".st-row"), step = () => Math.max(160, row.clientWidth * 0.8);
          w.querySelector(".st-arrow.l").onclick = () => row.scrollBy({ left: -step(), behavior: "smooth" }); w.querySelector(".st-arrow.r").onclick = () => row.scrollBy({ left: step(), behavior: "smooth" });
          const L = w.querySelector(".st-arrow.l"), R = w.querySelector(".st-arrow.r"), measure = () => [row.scrollLeft < 8, row.scrollLeft + row.clientWidth >= row.scrollWidth - 8], set = ([l, r]) => { L.hidden = l; R.hidden = r; };
          row.onscroll = () => set(measure()); arrowRows.push([measure, set]);
          // 4.8.6: rows below the window are not drawn until you scroll to them, so the arrows are checked again then
          w.addEventListener("contentvisibilityautostatechange", (e) => { if (!e.skipped) set(measure()); }); });
        // read every row first, then change the arrows, so the page is only laid out once (4.8.3: the Store opened with a stutter)
        arrowRows.map(([m, st]) => [m(), st]).forEach(([v, st]) => st(v)); arrowRows.length = 0;
        body.querySelectorAll("[data-app-open]").forEach((b) => (b.onclick = () => { view = "app:" + b.dataset.appOpen; draw(); }));
        const si = body.querySelector(".st-search input"); si.oninput = () => { q = si.value.trim().toLowerCase(); if (view.startsWith("app:") || view === "library") view = "all"; const pos = si.selectionStart; draw(); const n = body.querySelector(".st-search input"); n.focus(); n.setSelectionRange(pos, pos); };
      }
      win.onopts = (o) => { if (o.app) { view = "app:" + o.app; draw(); } else if (o.q) { q = String(o.q).trim().toLowerCase().slice(0, 60); view = "all"; draw(); } };
      const onPref = (e) => { if (e.detail === "installed") draw(); };
      document.addEventListener("nx:prefs", onPref); win.onclose = () => document.removeEventListener("nx:prefs", onPref);
      draw();
    } };
})();
