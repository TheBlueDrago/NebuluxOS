// Nebulux OS 5.0.5: Authenticator. The 6-digit sign-in codes websites ask for after the password (two-step sign-in).
// Add an account by pointing the Camera at its QR code, from a picture of the code, or by typing its setup key. The codes
// change every 30 seconds; click one to copy it. The keys stay in this account on this computer and are never shown.
// What's kept: "auth-codes" [{ id, issuer, account, secret (base32), digits, period, algo, at }]
"use strict";
(function (root) {
  // ---------- the codes (RFC 6238), also used by tests/auth.cjs in node ----------
  function b32(s) {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", t = String(s || "").toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, "");
    if (!t || /[^A-Z2-7]/.test(t)) return null;
    const out = []; let bits = 0, v = 0; for (const ch of t) { v = (v << 5) | A.indexOf(ch); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } }
    return out.length >= 10 ? new Uint8Array(out) : null; // (keys shorter than 80 bits aren't real ones)
  }
  const subtle = () => (typeof crypto !== "undefined" && crypto.subtle) || (typeof require === "function" ? require("crypto").webcrypto.subtle : null);
  async function code(e, now) {
    const key = b32(e.secret); if (!key) return null; const period = e.period || 30, dig = e.digits || 6;
    const ctr = Math.floor((now == null ? Date.now() : now) / 1000 / period), msg = new Uint8Array(8); let c = ctr; for (let i = 7; i >= 0; i--) { msg[i] = c & 255; c = Math.floor(c / 256); }
    const hash = { SHA1: "SHA-1", SHA256: "SHA-256", SHA512: "SHA-512" }[String(e.algo || "SHA1").toUpperCase()] || "SHA-1";
    const k = await subtle().importKey("raw", key, { name: "HMAC", hash }, false, ["sign"]), h = new Uint8Array(await subtle().sign("HMAC", k, msg));
    const o = h[h.length - 1] & 15, n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
    return String(n % 10 ** dig).padStart(dig, "0");
  }
  // an otpauth://totp/Issuer:account?secret=...&issuer=... address (what the QR codes hold); null if it isn't one
  function parse(uri) {
    const m = /^otpauth:\/\/totp\/([^?]*)\?(.*)$/i.exec(String(uri || "").trim()); if (!m) return null;
    const q = {}; m[2].split("&").forEach((kv) => { const i = kv.indexOf("="); if (i > 0) { try { q[kv.slice(0, i).toLowerCase()] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " ")); } catch (e) { /* bad */ } } });
    let label = ""; try { label = decodeURIComponent(m[1]); } catch (e) { label = m[1]; }
    const ci = label.indexOf(":"), issuer = (q.issuer || (ci > 0 ? label.slice(0, ci) : "")).trim(), account = (ci > 0 ? label.slice(ci + 1) : label).trim();
    const secret = String(q.secret || "").toUpperCase().replace(/\s/g, ""); if (!b32(secret)) return null;
    const digits = +q.digits === 8 ? 8 : 6, period = [15, 30, 60].includes(+q.period) ? +q.period : 30, algo = ["SHA1", "SHA256", "SHA512"].includes(String(q.algorithm || "").toUpperCase()) ? String(q.algorithm).toUpperCase() : "SHA1";
    return { issuer: issuer.slice(0, 60), account: account.slice(0, 100), secret, digits, period, algo };
  }
  const api = { b32, code, parse };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  const NX = root && root.NX; if (!NX) return;

  // ---------- the accounts ----------
  const list = () => (NX.data("auth-codes", []) || []).filter((e) => e && b32(e.secret));
  const save = (L) => { NX.setData("auth-codes", L); document.dispatchEvent(new CustomEvent("nx:auth")); };
  const nameOf = (e) => e.issuer || e.account || "Account";
  // adds one (from a QR code's text, or { issuer, account, secret }); resolves to a message for a toast
  async function add(x) {
    const e = typeof x === "string" ? parse(x) : x && b32(x.secret) ? { issuer: String(x.issuer || "").trim().slice(0, 60), account: String(x.account || "").trim().slice(0, 100), secret: String(x.secret).toUpperCase().replace(/[\s-]/g, "").replace(/=+$/, ""), digits: x.digits === 8 ? 8 : 6, period: x.period || 30, algo: x.algo || "SHA1" } : null;
    if (!e) throw new Error("That isn't a setup key for sign-in codes.");
    if (!NX.me) throw new Error("Sign in first.");
    const L = list(); if (L.some((o) => o.secret === e.secret)) return nameOf(e) + " is already in Authenticator.";
    if (L.length >= 200) throw new Error("Authenticator holds 200 accounts. Remove one first.");
    save([...L, { id: "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...e, at: Date.now() }]);
    return nameOf(e) + " is in Authenticator now.";
  }
  NX.auth = { list, add, code, parse, b32 };

  const COLS = ["#7c5cff", "#0284c7", "#0f9d6c", "#c2740a", "#dc3f3f", "#d63384", "#0d8f88", "#7a4fd0"];
  const colorOf = (e) => COLS[[...(nameOf(e) || "")].reduce((n, ch) => n + ch.charCodeAt(0), 0) % COLS.length];
  NX.apps.authenticator = { name: "Authenticator", icon: "authenticator", builtIn: true, category: "Utilities", size: "1 MB", w: 520, h: 640, minW: 340, minH: 420,
    desc: "The 6-digit sign-in codes websites ask for after your password. Add accounts with a QR code.",
    open(body, win) {
      body.classList.add("au");
      body.innerHTML = `<div class="au-top"><div class="au-sb"><span>${NX.icon("search", 14)}</span><input type="search" placeholder="Search" aria-label="Search accounts" spellcheck="false"></div><button class="btn primary sm au-add">${NX.icon("plus", 14)}<span>Add an account</span></button></div><div class="au-list" role="list"></div>`;
      const $ = (s) => body.querySelector(s), box = $(".au-list"), sb = $(".au-sb input"); let q = "", shown = [];
      function draw() {
        const L = list(), ql = q.toLowerCase(); shown = L.filter((e) => !ql || (nameOf(e) + " " + e.account).toLowerCase().includes(ql)); $(".au-sb").hidden = L.length < 6;
        box.innerHTML = !L.length ? `<div class="au-empty">${NX.icon("shield", 40)}<b>No accounts yet</b><p>When a website turns on two-step sign-in, it shows a QR code. Press Add an account and scan it with the camera, or type the setup key it gives you.</p></div>`
          : !shown.length ? `<p class="au-none">No account matches "${NX.esc(q)}".</p>`
          : shown.map((e) => `<div class="au-item" role="listitem" data-id="${NX.esc(e.id)}"><span class="au-av" style="background:${colorOf(e)}">${NX.esc(([...nameOf(e)][0] || "?").toUpperCase())}</span><div class="au-t"><b>${NX.esc(nameOf(e))}</b><small>${NX.esc(e.issuer ? e.account : "")}</small></div><button class="au-code" data-copy="${NX.esc(e.id)}" title="Copy the code" aria-label="Copy the code for ${NX.esc(nameOf(e))}"><span>------</span></button><span class="au-ring" aria-hidden="true"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"></circle><circle class="au-left" cx="18" cy="18" r="15"></circle></svg></span><button class="au-more" data-more="${NX.esc(e.id)}" aria-label="More for ${NX.esc(nameOf(e))}">${NX.icon("dots", 16)}</button></div>`).join("");
        tick(true);
      }
      // the codes and how long they last; new codes only when they change
      let lastStep = {};
      async function tick(all) {
        const now = Date.now();
        for (const e of shown) {
          const el = box.querySelector(`.au-item[data-id="${CSS.escape(e.id)}"]`); if (!el) continue; const per = e.period || 30, left = per - ((now / 1000) % per), step = Math.floor(now / 1000 / per);
          const ring = el.querySelector(".au-left"); ring.style.strokeDashoffset = String(94.25 * (1 - left / per)); el.classList.toggle("au-soon", left < 6);
          if (all || lastStep[e.id] !== step) { lastStep[e.id] = step; const c = await code(e, now).catch(() => null); const s = el.querySelector(".au-code span"); if (s) { s.textContent = c ? (c.length === 6 ? c.slice(0, 3) + " " + c.slice(3) : c.slice(0, 4) + " " + c.slice(4)) : "Bad key"; s.dataset.c = c || ""; } }
        }
      }
      const timer = setInterval(() => { if (!body.isConnected) return clearInterval(timer); tick(false); }, 500);
      sb.oninput = () => { q = sb.value.trim(); draw(); };
      box.onclick = async (ev) => {
        const cp = ev.target.closest("[data-copy]"), mo = ev.target.closest("[data-more]");
        if (cp) { const e = list().find((x) => x.id === cp.dataset.copy), c = await code(e).catch(() => null); if (!c) return; navigator.clipboard.writeText(c).catch(() => {}); NX.toast("Copied the code for " + nameOf(e) + "."); cp.classList.remove("au-did"); void cp.offsetWidth; cp.classList.add("au-did"); return; }
        if (mo) { const e = list().find((x) => x.id === mo.dataset.more), r = mo.getBoundingClientRect(); if (!e) return;
          NX.menu(r.left, r.bottom + 4, [["Rename", async () => { const n = await NX.ask(body, { title: "Rename", input: true, value: nameOf(e), ok: "Save" }); if (n && String(n).trim()) { save(list().map((x) => (x.id === e.id ? { ...x, issuer: String(n).trim().slice(0, 60) } : x))); draw(); } }, "rename"],
            ["Remove", async () => { if (await NX.ask(body, { title: "Remove " + nameOf(e) + "?", text: "Turn off two-step sign-in on the website first, or keep another way to get its codes, or you may not be able to sign in there.", ok: "Remove", danger: true })) { save(list().filter((x) => x.id !== e.id)); draw(); NX.toast(nameOf(e) + " was removed."); } }, "trash"]]); }
      };
      // adding: the camera, a picture of the QR code, or the key typed in
      $(".au-add").onclick = (ev) => { const r = ev.currentTarget.getBoundingClientRect();
        NX.menu(r.left, r.bottom + 4, [
          ...(NX.apps.camera ? [["Scan a QR code with the camera", () => { NX.open("camera", { mode: "qr" }); NX.toast("Point the camera at the QR code, then press Add to Authenticator."); }, "camera"]] : []),
          ["Read a QR code from a picture", async () => { const p = await NX.pick(body, { title: "Pick a picture of the QR code", rx: /\.(png|jpe?g|gif|webp|bmp)$/i, ok: "Read it" }); if (!p) return; const r2 = NX.qrFromPicture ? await NX.qrFromPicture(await NX.fs.url(p)) : null; if (!r2) return NX.toast("There's no QR code in that picture that can be read."); try { NX.toast(await add(r2.text)); draw(); } catch (er) { NX.toast(er.message); } }, "photos"],
          ["Type the setup key", () => typeKey(), "keyboard"]]); };
      async function typeKey() {
        const d = document.createElement("div"); d.className = "nx-ask au-key"; d.innerHTML = `<form class="nx-ask-card" role="dialog" aria-modal="true" aria-label="Type the setup key"><b>Type the setup key</b><p>The website shows a key under its QR code. It's a mix of letters and numbers.</p>
          <label class="au-f"><span>Website or app</span><input name="issuer" placeholder="For example, your email" autocomplete="off" required></label><label class="au-f"><span>Your account (if you like)</span><input name="account" placeholder="Your user name or email" autocomplete="off"></label><label class="au-f"><span>Setup key</span><input name="secret" autocomplete="off" spellcheck="false" required></label><p class="au-err" role="alert"></p>
          <div><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">Add</button></div></form>`;
        body.appendChild(d); const f = d.querySelector("form"), err = d.querySelector(".au-err"); setTimeout(() => f.issuer.focus(), 0);
        d.querySelector("[data-x]").onclick = () => d.remove(); d.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); d.remove(); } });
        f.onsubmit = async (e) => { e.preventDefault(); if (!b32(f.secret.value)) { err.textContent = "That key isn't right. Check it: it has only the letters A to Z and the numbers 2 to 7."; f.secret.focus(); return; }
          try { NX.toast(await add({ issuer: f.issuer.value, account: f.account.value, secret: f.secret.value })); d.remove(); draw(); } catch (er) { err.textContent = er.message; } };
      }
      const again = () => { if (body.isConnected) draw(); }; document.addEventListener("nx:auth", again); const ac = win.onclose; win.onclose = () => { ac && ac(); document.removeEventListener("nx:auth", again); };
      win.auth = { draw, add };
      draw();
    } };
})(typeof window !== "undefined" ? window : null);
