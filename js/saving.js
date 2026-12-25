// Nebulux OS 5.1: a USB that doesn't save changes can start saving them, from inside Nebulux OS. Until now the only way
// was writing the USB again with Rufus. The offer: at the first setup, in Settings > System > Storage, and before the
// computer turns off with things on it that would be gone. The work: system/helper/saving.js.
"use strict";
(function () {
  const esc = NX.esc, gb = (b) => (b >= 9.95e9 ? Math.round(b / 1e9) : (b / 1e9).toFixed(1)) + " GB";
  const WHY = {
    boot: "Nebulux OS was started in a way that doesn't save, for example from the computer's memory. Restart and pick Nebulux OS in the start-up menu.",
    medium: "Nebulux OS started from a disc, a virtual computer or a USB with several systems on it. Write the .iso to its own USB drive with Rufus or balenaEtcher, then saving can be turned on here.",
    drive: "Nebulux OS didn't start from a USB drive, and saving is only turned on for the USB it started from.",
    readonly: "This USB is write-protected. If it has a small lock switch, slide it, then restart.",
    full: "There isn't enough empty room on this USB: saving needs at least 1 GB. A USB of 16 GB or more works best.",
    format: "This USB was written in a way that can't be changed from here. Write the .iso again with Rufus (its normal settings are fine), then turn on saving here.",
    errors: "This USB has errors, or it was pulled out without ejecting it. In Windows, right-click the USB, pick Properties, Tools, Check, and then try again here.",
    unused: "This USB has room for saving, but it couldn't be used at this start. Restart the computer. If it stays like this, copy your files from the USB and write it again.",
    old: "This version of Nebulux OS can't turn on saving by itself. Write the newest Nebulux OS to the USB, then turn it on here.",
  };
  NX.savingInfo = async () => { if (!NX.native) return { state: "on" }; try { return await NX.api("GET", "/saving"); } catch (e) { return { state: "no", why: "unknown" }; } };
  NX.savingWhy = (s) => WHY[s && s.why] || "To keep things, write the USB again with Rufus and set Persistent partition size to about 4 GB.";
  NX.savingRoom = gb;

  // the window that turns it on. o.first: during the first setup (there's nothing to keep yet)
  NX.turnOnSaving = async (o) => {
    o = o || {}; if (document.getElementById("nx-sv")) return; const s = await NX.savingInfo(); if (document.getElementById("nx-sv")) return;
    const d = document.createElement("div"); d.id = "nx-sv"; d.className = "nx-pop"; document.body.appendChild(d); let busy = false; const was = document.activeElement;
    const close = () => { d.remove(); document.removeEventListener("keydown", keys, true); if (was && was.isConnected) was.focus(); };
    const keys = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); if (!busy) close(); } else if (e.key === "Tab") { const F = [...d.querySelectorAll("button:not([disabled]),select")]; if (!F.length) { e.preventDefault(); return; } const i = F.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i < 0 || i === F.length - 1) { e.preventDefault(); F[e.shiftKey ? F.length - 1 : 0].focus(); } } };
    document.addEventListener("keydown", keys, true); d.addEventListener("pointerdown", (e) => { if (e.target === d && !busy) close(); });
    const card = (title, sub, body, foot) => { d.innerHTML = `<div class="nx-pcard sv-card" role="dialog" aria-label="${esc(title)}"><div class="nx-ph">${NX.icon("fusb", 40)}<div><b>${esc(title)}</b><small>${esc(sub)}</small></div></div>${body}${foot ? `<div class="nx-pbtns">${foot}</div>` : ""}</div>`; const f = d.querySelector("[data-sv].primary") || d.querySelector("[data-sv]"); if (f) NX.focusSoon(() => f.isConnected && f, 30); };
    const on = (k, f) => { const b = d.querySelector(`[data-sv=${k}]`); if (b) b.onclick = f; };
    const ready = (copied) => { busy = false; card("Saving is on", "It starts when the computer restarts.", `<p class="sv-p">${o.first ? "After the restart, set up your account. From then on this USB keeps your files, apps and settings." : copied ? "What you've done so far is kept, and so is what you do until you restart." : "What you did since you turned on the computer didn't fit on the USB, so it won't be there after the restart. Copy the files you need to another drive first."}</p>`, `<button class="btn" data-sv="no">Later</button><button class="btn primary" data-sv="go">Restart now</button>`); on("no", close); on("go", () => { close(); NX.shell.power("restart"); }); document.dispatchEvent(new CustomEvent("nx:saving")); };
    if (s.state === "restart") return ready(true);
    if (s.state !== "can") { card("Saving can't be turned on here", "This USB doesn't save changes.", `<p class="sv-p">${esc(NX.savingWhy(s))}</p>`, `<button class="btn primary" data-sv="no">OK</button>`); on("no", close); return; }
    // how much room: with files next to it on the USB, some of it can stay free for more files
    const sizes = s.how === "shrink" ? [4, 8, 16, 32, 64].filter((n) => n * 1.074e9 < s.bytes - 2e9) : [];
    card("Turn on saving on this USB", "Your account, files, apps and settings stay when the computer turns off.", `
      ${sizes.length ? `<label class="sv-row"><span><b>Room for your things</b><small>The rest stays free for files you copy from other computers.</small></span><select class="s-sel" data-svroom aria-label="Room for your things"><option value="all">All of it (${gb(s.bytes)})</option>${sizes.reverse().map((n) => `<option value="${n * 1024}">${n} GB</option>`).join("")}</select></label>` : `<div class="sv-row"><span><b>Room for your things</b><small>${s.how === "finish" ? "The room was made before, but it wasn't finished." : "The part of the USB that isn't used now."}</small></span><b>${gb(s.bytes)}</b></div>`}
      <ul class="sv-l"><li>Nothing that's on the USB is erased.</li><li>It takes about a minute. Keep the USB plugged in and the computer on.</li>${o.first ? "" : "<li>What you've done since you turned on the computer is kept too.</li>"}<li>If you have files of your own on this USB, copy them to another drive first, to be safe.</li></ul>`, `<button class="btn" data-sv="no">Not now</button><button class="btn primary" data-sv="yes">Turn on saving</button>`);
    on("no", close);
    on("yes", async () => {
      const room = d.querySelector("[data-svroom]"), mb = room ? room.value : "all", S = [["room", "Making room"], ["prepare", "Getting it ready"], ["copy", o.first ? "Copying the first things" : "Copying what you've done so far"], ["finish", "Finishing"]]; busy = true;
      card("Turning on saving", "Keep the USB plugged in and the computer on.", `<ol class="sv-steps" aria-live="polite">${S.map(([k, t]) => `<li data-k="${k}"><i></i>${esc(t)}</li>`).join("")}</ol>`, "");
      const mark = (k) => { const n = S.findIndex((x) => x[0] === k); d.querySelectorAll(".sv-steps li").forEach((li, i) => { li.className = i < n ? "ok" : i === n ? "on" : ""; if (i === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); }); }; mark("room");
      const fail = (m) => { busy = false; card("Saving isn't on", "It didn't work this time.", `<p class="sv-p">${esc(m)}</p>`, `<button class="btn primary" data-sv="no">Close</button>`); on("no", close); document.dispatchEvent(new CustomEvent("nx:saving")); };
      try { await NX.saveNow(5000); await NX.api("POST", "/saving/make", { mb }); } catch (e) { return fail(e.message); }
      let miss = 0; const look = async () => { let j; try { j = await NX.api("GET", "/saving/job"); miss = 0; } catch (e) { if (++miss > 20) return fail("Nebulux OS lost track of it. Restart the computer and look in Settings, System, Storage."); setTimeout(look, 1000); return; } if (!d.isConnected) return; if (!j.done) { mark(j.step); setTimeout(look, 400); return; } if (j.error) return fail(j.error); NX.savingMade = true; ready(j.copied); };
      setTimeout(look, 300);
    });
  };

  // before the computer turns off (or restarts): things that would be gone are named first. Answers true to go on.
  const DOCS = [["notebook", "notes"], ["sticky-notes", "sticky notes"], ["contacts", "contacts"], ["events", "calendar events"], ["todos", "reminders"], ["journal", "journal"], ["write-doc", "document in Nebulux Write"], ["sheet-doc", "sheet in Nebulux Sheets"], ["slides-doc", "slides"]];
  const filled = (k) => some(k, k) || (/^(write|sheet|slides)-doc$/.test(k) && [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].some((n) => some(k + "-" + n, k))); // (every window's document)
  const some = (key, k) => { const v = NX.data(key, null); if (v == null || v.none) return false; if (Array.isArray(v)) return v.length > 0; if (k === "notebook") return (v.notes || []).some((n) => String(n.html || "").replace(/<[^>]+>|&nbsp;|\s/g, "")); if (k === "write-doc") return !!String(v.html || "").replace(/<[^>]+>|&nbsp;|\s/g, ""); return Object.keys(v).length > 0 && JSON.stringify(v).length > 60; };
  NX.loseAll = async (kind) => {
    const s = await NX.savingInfo(); if (s.state === "on" || s.state === "restart") return true; let l; try { l = await NX.api("GET", "/saving/lose"); } catch (e) { return true; }
    const n = (x, a, b) => x + " " + (x === 1 ? a : b), list = (L) => (L.length > 1 ? L.slice(0, -1).join(", ") + " and " + L[L.length - 1] : L[0]), docs = NX.me && !NX.me.guest ? DOCS.filter(([k]) => filled(k)).map((x) => x[1]) : [];
    const what = [l.files ? n(l.files, "file", "files") + " (" + l.names.join(", ") + (l.files > l.names.length ? " and " + (l.files - l.names.length) + " more" : "") + ")" : "", l.apps ? n(l.apps, "app", "apps") + " you added" : "", docs.length ? "your " + list(docs.slice(0, 4)) : ""].filter(Boolean); if (!what.length) return true;
    const v = await NX.ask(document.body, { title: (kind === "restart" ? "Restart" : "Turn off") + " without saving?", text: "This USB doesn't save changes, so this will be gone: " + list(what) + "." + (s.state === "can" ? " You can turn on saving first. It takes about a minute." : " Copy what you need to another drive first."), cancel: "Go back", ok: s.state === "can" ? "Turn on saving" : kind === "restart" ? "Restart anyway" : "Turn off anyway", alt: s.state === "can" ? (kind === "restart" ? "Restart anyway" : "Turn off anyway") : "", danger: s.state !== "can" });
    if (v === true && s.state === "can") { NX.turnOnSaving(); return false; } return v === true || v === "alt";
  };
})();
