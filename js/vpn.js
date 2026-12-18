// VPN (4.10.0), in Settings > Network & internet: add the WireGuard (.conf) or OpenVPN (.ovpn) file a VPN service gives
// you, then connect and disconnect. One VPN is on at a time. Children's accounts can't add or change them (a VPN would
// get around Family's website filter).
"use strict";
(function () {
  const esc = (s) => NX.esc(s == null ? "" : String(s));
  const SHIELD = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7.5 3v5.5c0 4.6-3.1 8.3-7.5 9.5-4.4-1.2-7.5-4.9-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10" stroke-linecap="round"/></svg>';
  let busy = "";
  // Quick Settings shows a VPN button once there is a VPN: one VPN turns on and off right there, more open Settings
  NX.vpnHas = false; NX.vpnOn = false;
  const note = (L) => { NX.vpnHas = L.length > 0; NX.vpnOn = L.some((x) => x.on); NX.vpnList = L; };
  const check = async () => { if (!NX.native || !NX.me || NX.me.kid) { note([]); return; } try { note((await NX.api("GET", "/vpn")).list || []); } catch (e) { note([]); } };
  document.addEventListener("nx:signin", () => setTimeout(check, 1500));
  NX.vpnQuick = async () => {
    const L = NX.vpnList || []; if (L.length !== 1) { NX.shell.closeFlyouts(); NX.open("settings", { page: "network" }); return; }
    const v = L[0], on = !v.on; NX.toast(on ? "Connecting to " + v.name + "..." : "Disconnecting from " + v.name + "...");
    try { await NX.api("POST", "/vpn/turn", { id: v.id, on }); NX.toast(on ? "Connected to " + v.name + "." : "Disconnected from " + v.name + "."); } catch (e) { NX.toast(e.message); }
    await check(); if (NX.shell.qsRedraw) NX.shell.qsRedraw();
  };
  NX.vpnFill = async function fill(box) {
    if (!box) return; const me = NX.me || {};
    if (me.kid) { box.innerHTML = `<p class="s-note">A grown-up looks after VPNs on this computer.</p>`; return; }
    let v; try { v = await NX.api("GET", "/vpn"); } catch (e) { box.innerHTML = `<p class="s-note">${esc(e.message)}</p>`; return; }
    if (!box.isConnected) return;
    const L = v.list || []; note(L);
    box.innerHTML = `${L.length ? L.map((x) => `<div class="s-bth vpn-row" data-vpn="${esc(x.id)}"><span class="vpn-ic${x.on ? " on" : ""}">${SHIELD}</span><span class="s-hwt"><b>${esc(x.name)}</b><small>${esc(x.kind)} · ${busy === x.id ? (x.on ? "Disconnecting..." : "Connecting...") : x.on ? "Connected" : "Not connected"}</small></span>
        <span class="s-hwc"><button class="btn${x.on ? "" : " primary"}" data-vturn="${x.on ? "off" : "on"}"${busy ? " disabled" : ""}>${x.on ? "Disconnect" : "Connect"}</button><button class="btn" data-vrm${busy ? " disabled" : ""}>Remove</button></span></div>`).join("")
      : `<p class="s-note">Get to the internet through a VPN service. Add the file your VPN service gives you: a WireGuard file (.conf) or an OpenVPN file (.ovpn).</p>`}
      <form class="vpn-add" hidden><label class="fld"><span>VPN file</span><input type="file" name="f" accept=".conf,.ovpn,text/plain"></label>
        <label class="fld"><span>Name</span><input name="n" maxlength="40" autocomplete="off"></label>
        <div class="vpn-cred" hidden><label class="fld"><span>User name</span><input name="u" maxlength="120" autocomplete="off"></label><label class="fld"><span>Password</span><input name="p" type="password" maxlength="200" autocomplete="off"></label></div>
        <p class="s-msg" aria-live="polite"></p><div class="vpn-btns"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-vcancel>Cancel</button></div></form>
      <div class="vpn-foot"><button class="btn" data-vadd>Add a VPN</button>${v.openvpn ? "" : `<small class="s-note">This USB can add WireGuard files. OpenVPN comes with the 4.10.0 USB.</small>`}</div>`;
    const f = box.querySelector(".vpn-add"), msg = f.querySelector(".s-msg"), cred = f.querySelector(".vpn-cred"); let text = "";
    box.querySelector("[data-vadd]").onclick = () => { f.hidden = false; box.querySelector(".vpn-foot").hidden = true; f.f.focus(); };
    f.querySelector("[data-vcancel]").onclick = () => fill(box);
    f.f.onchange = async () => {
      const file = f.f.files[0]; msg.textContent = ""; text = ""; if (!file) return;
      if (file.size > 65536) { msg.textContent = "That file is too big for a VPN file."; return; }
      text = await file.text(); if (!f.n.value) f.n.value = file.name.replace(/\.(conf|ovpn)$/i, "").replace(/[_-]+/g, " ").slice(0, 40);
      cred.hidden = !/^\s*auth-user-pass\b/m.test(text);
    };
    f.onsubmit = async (e) => {
      e.preventDefault(); if (!text) { msg.textContent = "Pick the VPN file first."; return; }
      if (!cred.hidden && (!f.u.value.trim() || !f.p.value)) { msg.textContent = "This VPN needs a user name and password. Type the ones your VPN service gave you."; (f.u.value.trim() ? f.p : f.u).focus(); return; }
      const b = f.querySelector("[type=submit]"); b.disabled = true; msg.textContent = "Adding...";
      try { await NX.api("POST", "/vpn/add", { name: f.n.value.trim(), text, user: cred.hidden ? "" : f.u.value.trim(), password: cred.hidden ? "" : f.p.value }); text = ""; NX.toast(f.n.value.trim() + " is added. Connect to it when you want."); fill(box); }
      catch (er) { msg.textContent = er.message; b.disabled = false; }
    };
    box.querySelectorAll("[data-vturn]").forEach((btn) => (btn.onclick = async () => {
      const id = btn.closest("[data-vpn]").dataset.vpn, on = btn.dataset.vturn === "on", name = (L.find((x) => x.id === id) || {}).name;
      busy = id; fill(box);
      try { await NX.api("POST", "/vpn/turn", { id, on }); NX.toast(on ? "Connected to " + name + "." : "Disconnected from " + name + "."); } catch (er) { NX.toast(er.message); }
      busy = ""; fill(box);
    }));
    box.querySelectorAll("[data-vrm]").forEach((btn) => (btn.onclick = async () => {
      const id = btn.closest("[data-vpn]").dataset.vpn, name = (L.find((x) => x.id === id) || {}).name;
      if (!(await NX.ask(document.querySelector(".win[data-app=settings] .win-body") || document.body, { title: "Remove " + name + "?", text: "You can add it again from its file.", ok: "Remove", danger: true }))) return;
      try { await NX.api("POST", "/vpn/remove", { id }); NX.toast(name + " is removed."); } catch (er) { NX.toast(er.message); } fill(box);
    }));
  };
})();
