// Media controls (5.0.1), like Windows 11: what is playing, in Nebulux OS's own players (Media Player, Radio,
// Podcasts) or in web windows and Linux apps (YouTube, Spotify, VLC...; the helper finds those on the session bus),
// with Play/Pause, Next and Previous in Quick Settings and on the keyboard's media keys.
"use strict";
(function () {
  const NX = window.NX;
  NX.outPlayers = [];
  NX.mediaEvent = (list) => { NX.outPlayers = Array.isArray(list) ? list : []; document.dispatchEvent(new CustomEvent("nx:media")); };
  const appName = (p) => { const a = p.app && NX.apps && NX.apps[p.app]; return a ? a.name : p.app === "google" ? "Google" : p.name || "Media"; };
  const appIcon = (p) => { const a = p.app && NX.apps && NX.apps[p.app]; return a ? a.icon || p.app : p.app === "google" ? "google" : "faudio"; };
  // the one to show and to control: something playing (the OS's own first), else the last one that played
  NX.mediaNow = () => {
    const own = NX.nowPlaying && NX.nowPlaying(), o = NX.outPlayers[0];
    const mine = own ? { own: true, key: "own", title: own.name || "Playing", sub: own.app || "Media Player", app: own.app || "Media Player", icon: own.icon || (own.video ? "fvideo" : "faudio"), art: own.art || "", playing: !!own.playing, canNext: typeof own.next === "function", canPrev: typeof own.prev === "function", src: own } : null;
    const out = o ? { own: false, key: o.id, id: o.id, title: o.title || appName(o), sub: o.artist || appName(o), app: appName(o), icon: appIcon(o), art: o.art || "", playing: o.status === "Playing", canNext: !!o.canNext, canPrev: !!o.canPrev } : null;
    if (mine && mine.playing) return mine; if (out && out.playing) return out; return mine || out;
  };
  // what = toggle | next | prev | pause
  NX.mediaAct = async (n, what) => {
    if (!n) return;
    if (n.own) { const s = n.src; if (what === "toggle") s.toggle(); else if (what === "pause") { if (s.playing) s.toggle(); } else if (what === "next" && s.next) s.next(); else if (what === "prev" && s.prev) s.prev(); return; }
    if (!NX.native) return;
    const r = await NX.api("POST", "/media", { id: n.id, act: what }).catch((e) => ({ error: e.message }));
    if (r && r.error) NX.toast(r.error);
  };
  // the keyboard's media keys (the window manager catches them over every app)
  document.addEventListener("nx:key", (e) => {
    const k = e.detail || ""; if (!/^media-(play|next|prev|stop)$/.test(k) || !NX.me) return;
    const n = NX.mediaNow(), what = { "media-play": "toggle", "media-next": "next", "media-prev": "prev", "media-stop": "pause" }[k];
    const say = (icon, t) => (NX.osdText ? NX.osdText(icon, t) : NX.toast(t));
    if (!n) { say("media", "Nothing is playing"); return; }
    NX.mediaAct(n, what);
    if (what === "toggle") say(n.playing ? "pause" : "play", (n.playing ? "Paused: " : "Playing: ") + n.title);
    else if (what === "pause") say("pause", "Stopped: " + n.title);
    else say("media", what === "next" ? "Next" : "Previous");
  });
  // the card in Quick Settings (and wherever else it's wanted)
  const SVG = {
    play: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 5.5l9 6.5-9 6.5zM16 5.5h2.5v13H16z" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M18 5.5L9 12l9 6.5zM5.5 5.5H8v13H5.5z" fill="currentColor"/></svg>',
  };
  NX.mediaCard = () => {
    const n = NX.mediaNow(); if (!n) return "";
    const pic = n.art ? `<img class="qs-npa" src="${NX.esc(n.art)}" alt="" referrerpolicy="no-referrer">` : `<span class="qs-npi">${NX.icon(n.icon, 26)}</span>`;
    return `<div class="qs-np${n.art ? " has-art" : ""}" data-npk="${NX.esc(n.key)}">${pic}<span class="qs-npt"><b>${NX.esc(n.title)}</b><small>${NX.esc(n.sub === n.title ? n.app : n.sub)}${!n.own && n.sub !== n.app ? `<i class="qs-npapp"> - ${NX.esc(n.app)}</i>` : ""}</small></span>` +
      `${n.canPrev ? `<button data-np="prev" aria-label="Previous" title="Previous">${SVG.prev}</button>` : ""}<button data-np="play" aria-label="${n.playing ? "Pause" : "Play"}" title="${n.playing ? "Pause" : "Play"}">${n.playing ? SVG.pause : SVG.play}</button>${n.canNext || n.own ? `<button data-np="next" aria-label="Next" title="Next">${SVG.next}</button>` : ""}</div>`;
  };
  NX.mediaWire = (root, redraw) => root.querySelectorAll("[data-np]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const n = NX.mediaNow(); if (!n) return; NX.mediaAct(n, b.dataset.np === "play" ? "toggle" : b.dataset.np); if (redraw) setTimeout(redraw, 160); }));
  // what is already playing when you sign in
  document.addEventListener("nx:signin", () => { if (NX.native) NX.api("GET", "/media").then((r) => NX.mediaEvent(r.players || [])).catch(() => {}); });
})();
