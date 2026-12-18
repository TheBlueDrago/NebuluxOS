// Remote Desktop Connection (4.10.0): use another computer (a Windows PC with Remote Desktop on) from this one.
// The computers you used are kept (name, user name and options, never the password). The other computer's screen opens in
// its own window, or full screen.
"use strict";
(function () {
  const esc = (s) => NX.esc(s == null ? "" : String(s));
  const recent = () => NX.data("rdp-recent", []) || [];
  const keep = (c) => { const L = recent().filter((x) => x.host.toLowerCase() !== c.host.toLowerCase()); L.unshift(c); NX.setData("rdp-recent", L.slice(0, 12)); };
  let onEvent = null;
  NX.rdpEvent = (e) => {
    if (onEvent) onEvent(e);
    if (e.error) NX.toast(e.host + ": " + e.error); else if (e.done && !onEvent) NX.toast("Remote Desktop to " + e.host + " ended.");
  };
  NX.apps.rdp = { name: "Remote Desktop Connection", icon: "rdp", builtIn: true, category: "Utilities & tools", rating: "4.5", size: "3 MB", w: 560, h: 620, minW: 340, minH: 420,
    desc: "Use another computer from this one: a Windows PC with Remote Desktop turned on, or a Linux computer with xrdp.",
    open(body, win) {
      let open = new Set(), more = !!NX.data("rdp-more", false), avail = true;
      const last = recent()[0] || {};
      body.innerHTML = `<div class="rdc"><div class="rdc-head">${NX.icon("rdp", 44)}<div><h1>Remote Desktop Connection</h1><p>Use another computer from here.</p></div></div>
        <form class="rdc-form" autocomplete="off">
          <label class="fld"><span>Computer</span><input name="host" maxlength="120" placeholder="Like OFFICE-PC or 192.168.1.20" value="${esc(last.host || "")}" spellcheck="false" list="rdc-hosts"></label>
          <datalist id="rdc-hosts">${recent().map((c) => `<option value="${esc(c.host)}">`).join("")}</datalist>
          <label class="fld"><span>User name</span><input name="user" maxlength="120" value="${esc(last.user || "")}" spellcheck="false" placeholder="The name you use on that computer"></label>
          <label class="fld"><span>Password</span><input name="pw" type="password" maxlength="256" autocomplete="off"></label>
          <button type="button" class="rdc-more" aria-expanded="${more}">${more ? "Hide options" : "Show options"}</button>
          <div class="rdc-opts"${more ? "" : " hidden"}>
            <label class="fld"><span>Domain (if the computer is at work)</span><input name="domain" maxlength="120" value="${esc(last.domain || "")}" spellcheck="false"></label>
            <label class="fld"><span>Display</span><select name="full"><option value="0">In a window</option><option value="1"${last.full ? " selected" : ""}>Full screen</option></select></label>
            <label class="rdc-chk"><input type="checkbox" name="clip"${last.clip === false ? "" : " checked"}><span>Share the clipboard (copy here, paste there)</span></label>
            <label class="rdc-chk"><input type="checkbox" name="sound"${last.sound === false ? "" : " checked"}><span>Play its sound here, and use this microphone</span></label>
            <label class="rdc-chk"><input type="checkbox" name="share"${last.share ? " checked" : ""}><span>Share my Downloads folder with it</span></label>
          </div>
          <p class="s-msg rdc-msg" aria-live="polite"></p>
          <div class="rdc-btns"><button class="btn primary" type="submit">Connect</button></div>
        </form>
        <section class="rdc-recent"></section>
        <details class="rdc-help"><summary>How do I turn on Remote Desktop on a Windows PC?</summary><p>On the Windows PC, open Settings, then System, then Remote Desktop, and turn it on. Remote Desktop works with the Pro, Business and Enterprise kinds of Windows. Use the PC's name shown there, and the user name and password you sign in to it with.</p></details></div>`;
      const f = body.querySelector(".rdc-form"), msg = body.querySelector(".rdc-msg"), rec = body.querySelector(".rdc-recent"), go = f.querySelector("[type=submit]");
      const drawRecent = () => {
        const L = recent();
        rec.innerHTML = L.length ? `<h2>Recent</h2>${L.map((c, i) => `<div class="rdc-pc" data-i="${i}"><span class="rdc-dot${open.has(c.host) ? " on" : ""}"></span><button type="button" class="rdc-pick" data-pick="${i}"><b>${esc(c.host)}</b><small>${esc(c.user)}${open.has(c.host) ? " · Connected" : ""}</small></button>${open.has(c.host) ? `<button type="button" class="btn sm" data-end="${i}">Disconnect</button>` : ""}<button type="button" class="btn sm" data-forget="${i}" aria-label="Forget ${esc(c.host)}">Forget</button></div>`).join("")}` : "";
      };
      const fill = (c) => { f.host.value = c.host; f.user.value = c.user; f.domain.value = c.domain || ""; f.full.value = c.full ? "1" : "0"; f.clip.checked = c.clip !== false; f.sound.checked = c.sound !== false; f.share.checked = !!c.share; f.pw.value = ""; f.pw.focus(); };
      body.querySelector(".rdc-more").onclick = (e) => { more = !more; NX.setData("rdp-more", more); body.querySelector(".rdc-opts").hidden = !more; e.target.textContent = more ? "Hide options" : "Show options"; e.target.setAttribute("aria-expanded", more); };
      rec.onclick = async (e) => {
        const p = e.target.closest("[data-pick]"), fg = e.target.closest("[data-forget]"), en = e.target.closest("[data-end]");
        if (p) fill(recent()[+p.dataset.pick]);
        if (fg) { const L = recent(); L.splice(+fg.dataset.forget, 1); NX.setData("rdp-recent", L); drawRecent(); }
        if (en) { const c = recent()[+en.dataset.end]; try { await NX.api("POST", "/rdp/close", { host: c.host }); } catch (x) { NX.toast(x.message); } }
      };
      f.onsubmit = async (e) => {
        e.preventDefault(); if (!avail) return;
        const c = { host: f.host.value.trim(), user: f.user.value.trim(), domain: f.domain.value.trim(), full: f.full.value === "1", clip: f.clip.checked, sound: f.sound.checked, share: f.share.checked };
        if (!c.host) { msg.textContent = "Type the other computer's name or address."; f.host.focus(); return; }
        if (!c.user) { msg.textContent = "Type the user name for that computer."; f.user.focus(); return; }
        go.disabled = true; msg.textContent = "Connecting to " + c.host + "...";
        try { await NX.api("POST", "/rdp/connect", Object.assign({ password: f.pw.value }, c)); keep(c); f.pw.value = ""; drawRecent(); }
        catch (x) { msg.textContent = x.message; go.disabled = false; }
      };
      onEvent = (ev) => {
        if (!body.isConnected) return;
        if (ev.on) { open.add(ev.host); msg.textContent = "Connected to " + ev.host + ". It's in its own window."; go.disabled = false; }
        if (ev.error || ev.done) { open.delete(ev.host); msg.textContent = ev.error ? ev.error : "Remote Desktop to " + ev.host + " ended."; go.disabled = false; }
        drawRecent();
      };
      (async () => { try { const s = await NX.api("GET", "/rdp"); avail = s.available; (s.open || []).forEach((h) => open.add(h)); if (!avail) { msg.textContent = "Remote Desktop comes with the Nebulux OS 4.10.0 USB. Make a new USB from the newest download to get it."; go.disabled = true; } drawRecent(); } catch (x) { if (!NX.native) { avail = false; go.disabled = true; msg.textContent = "Remote Desktop works on the real Nebulux OS (started from the USB)."; } } })();
      drawRecent();
      const ro = new ResizeObserver(() => body.querySelector(".rdc").classList.toggle("one", body.clientWidth < 460)); ro.observe(body);
      win.onclose = () => { onEvent = null; ro.disconnect(); };
      setTimeout(() => (f.host.value ? (f.user.value ? f.pw : f.user) : f.host).focus(), 60);
    } };
})();
