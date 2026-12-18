// App history and Battery usage by app (5.0.2): how long each app kept the processor busy over the last 24 hours or 7 days,
// in all and on battery. The helper counts it (system/helper/appuse.js); Task Manager's App history and
// Settings > System > Power & battery show it. It never leaves this computer.
"use strict";
(function () {
  const NX = window.NX, esc = NX.esc;
  // the parts of Nebulux OS that aren't apps (sound, the display, the window manager...) show together as System
  const SYS = /^p:(xorg|openbox|picom|pipewire|pipewire-pulse|wireplumber|dbus-daemon|dbus-broker|dbus-launch|at-spi.*|speech-dispatch.*|sd-pam|systemd|gvfs.*|dconf-service|xdotool|wmctrl|xbindkeys|unclutter|ibus.*|bash|sh|dash|sleep|timeout|ps|xinit|startx|xrandr|xset|xprop|nm-applet|polkit.*|obexd|xdg-.*|node|nebulux-.*|espeak.*|sd_.*|mpris-proxy|ssh-agent|gpg-agent|udisksctl|notify-send)$/i;
  NX.cpuTime = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h + ":" + String(m).padStart(2, "0") + ":" + String(x).padStart(2, "0"); };
  function who(k) {
    if (k === "shell") return { k, name: "Nebulux OS", icon: "logo", sub: "The desktop and the apps that open inside it" };
    if (k === "google") return { k, name: "Google", icon: "google", id: "google" };
    if (k.startsWith("w:")) { const id = k.slice(2), a = NX.apps[id]; return { k, name: a ? a.name : id, icon: a ? a.icon || id : "globe", id: a ? id : null }; }
    if (SYS.test(k)) return { k: "sys", name: "System", icon: "settings", sub: "Sound, the display and other parts of Nebulux OS" };
    const id = NX.taskAppOf ? NX.taskAppOf(k.slice(2)) : null; if (id) return { k: "n:" + id, name: NX.apps[id].name, icon: NX.apps[id].icon || id, id };
    return { k, name: k.slice(2), icon: "apps" };
  }
  // everything from the last `days` days, added up by app: sec (all), bat (on battery)
  NX.appUse = async (days) => {
    const r = await NX.api("GET", "/appuse"), cut = r.now - (days || 1) * 86400000, G = new Map(); let total = 0, btotal = 0, batMin = 0, since = 0;
    for (const H of r.hours || []) {
      if (H.h + 3600000 <= cut) continue; if (!since || H.h < since) since = H.h; batMin += H.bm || 0;
      for (const [k, v] of Object.entries(H.a || {})) { const w = who(k), g = G.get(w.k) || { ...w, sec: 0, bat: 0 }; g.sec += v; total += v; G.set(w.k, g); }
      for (const [k, v] of Object.entries(H.b || {})) { const w = who(k), g = G.get(w.k) || { ...w, sec: 0, bat: 0 }; g.bat += v; btotal += v; G.set(w.k, g); }
    }
    return { rows: [...G.values()].sort((a, b) => b.sec - a.sec), total, btotal, batMin, since: Math.max(since, cut) };
  };
  NX.appUseSince = (t) => new Date(t).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  // Settings > System > Power & battery: Battery usage by app
  let days = 1;
  NX.appUseFill = async (box) => {
    if (!box) return;
    box.innerHTML = `<div class="s-card s-bapps"><div class="s-bah"><span><b>Battery usage by app</b><small>How long each app kept the processor busy while on battery</small></span><select class="s-sel s-bad" aria-label="Show battery usage for"><option value="1"${days === 1 ? " selected" : ""}>Last 24 hours</option><option value="7"${days === 7 ? " selected" : ""}>Last 7 days</option></select></div><div class="s-bal" aria-live="polite"><p class="s-note">Looking...</p></div></div>`;
    box.querySelector(".s-bad").onchange = (e) => { days = +e.target.value; NX.appUseFill(box); };
    const L = box.querySelector(".s-bal");
    let u; try { u = await NX.appUse(days); } catch (e) { L.innerHTML = `<p class="s-note">${esc(NX.native ? e.message : "Battery usage shows here on the real Nebulux OS.")}</p>`; return; }
    const R = u.rows.filter((g) => g.bat >= 0.5).sort((a, b) => b.bat - a.bat), when = days === 1 ? "the last 24 hours" : "the last 7 days";
    if (!R.length) { L.innerHTML = `<p class="s-note">Nothing has run on battery in ${when}. Apps show here after the computer has been unplugged for a while.</p>`; return; }
    const top = R.slice(0, 10), rest = R.slice(10).reduce((n, g) => n + g.bat, 0), pct = (s) => { const p = (s / u.btotal) * 100; return p < 1 ? "Less than 1%" : Math.round(p) + "%"; };
    L.innerHTML = `<p class="s-note s-bam">${u.batMin >= 60 ? Math.floor(u.batMin / 60) + " h " : ""}${u.batMin % 60} min on battery in ${when}</p>` + top.map((g) => `<div class="s-bar" data-bapp="${esc(g.k)}"><span class="s-bai">${NX.icon(g.icon, 22)}</span><span class="s-bat"><b>${esc(g.name)}</b><small>${g.sub ? esc(g.sub) + " · " : ""}${NX.cpuTime(g.bat)} of processor time</small><i style="--w:${Math.max(2, Math.round((g.bat / R[0].bat) * 100))}%"></i></span><span class="s-bap">${pct(g.bat)}</span></div>`).join("") + (rest >= 0.5 ? `<div class="s-bar"><span class="s-bai">${NX.icon("apps", 22)}</span><span class="s-bat"><b>Other apps</b><small>${R.length - 10} more</small></span><span class="s-bap">${pct(rest)}</span></div>` : "");
  };
})();
