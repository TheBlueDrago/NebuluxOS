// Nebulux OS: Feedback. Tell the makers about a problem or an idea. It can open a ready-made report on the
// Nebulux OS GitHub page (you send it yourself, with your own account) or save it as a text file in Documents.
// Nothing is sent by itself, and the device details never include names, files or accounts.
"use strict";
(function () {
  const REPO = "https://github.com/TheBlueDrago/NebuluxOS/issues/new";
  const AREAS = ["Apps", "Internet and Wi-Fi", "Sound", "Display and graphics", "Files and USB drives", "Starting up and signing in", "Speed", "Something else"];
  // only what helps find the problem: no names, accounts, files or addresses
  const device = () => [
    "Nebulux OS " + NX.version + (NX.native ? " (from the USB)" : " (in a web browser)"),
    "Screen " + screen.width + " x " + screen.height + (devicePixelRatio !== 1 ? " at " + Math.round(devicePixelRatio * 100) + "%" : ""),
    "Processor threads " + (navigator.hardwareConcurrency || "unknown") + ", memory " + (navigator.deviceMemory ? navigator.deviceMemory + " GB or more" : "unknown"),
    "Language " + (navigator.language || "unknown"),
  ];
  const report = (r) => [r.what === "idea" ? "An idea" : "A problem", "Area: " + r.area, "", r.text.trim(), ...(r.dev ? ["", "Device:", ...device().map((x) => "- " + x)] : [])].join("\n");
  const stamp = (t) => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + " " + String(d.getHours()).padStart(2, "0") + "." + String(d.getMinutes()).padStart(2, "0"); };
  NX.feedbackReport = report;

  NX.apps.feedback = {
    name: "Feedback", icon: "feedback", builtIn: true, category: "Utilities", rating: "4.5", size: "1 MB", w: 760, h: 640, minW: 360, minH: 460,
    desc: "Tell the makers of Nebulux OS about a problem or an idea. You choose whether to send it or keep it as a file.",
    open(body, win, opts) {
      body.classList.add("fb");
      const mine = () => NX.data("feedback", []);
      function draw(msg) {
        const L = mine();
        body.innerHTML = `<div class="fb-in"><h1>${NX.icon("feedback", 30)}<span>Send feedback</span></h1>
          <p class="fb-sub">Found something that doesn't work, or have an idea? Tell us here. Nothing is sent until you choose to send it.</p>
          <form class="fb-form">
            <div class="seg fb-what" role="radiogroup" aria-label="What is it?"><button type="button" data-what="problem" class="on" role="radio" aria-checked="true">${NX.icon("info", 16)}A problem</button><button type="button" data-what="idea" role="radio" aria-checked="false">${NX.icon("star", 16)}An idea</button></div>
            <label>Where?<select name="area">${AREAS.map((a) => `<option>${NX.esc(a)}</option>`).join("")}</select></label>
            <label>Short title<input name="title" maxlength="90" placeholder="Like: The sound stops after sleep"></label>
            <label>Tell us more<textarea name="text" rows="6" maxlength="4000" placeholder="What happened, and what did you expect? If it's a problem, what were you doing just before?"></textarea></label>
            <label class="fb-chk"><input type="checkbox" name="dev" checked> Add device details (version, screen size and memory: no names, files or accounts)</label>
            <details class="fb-prev"><summary>See exactly what is added</summary><pre>${NX.esc(device().join("\n"))}</pre></details>
            <p class="fb-msg" role="status">${msg ? NX.esc(msg) : ""}</p>
            <div class="fb-btns"><button type="button" class="btn" data-save>${NX.icon("download", 16)}Save as a file</button><button type="submit" class="btn primary" data-send>${NX.icon("globe", 16)}Send on GitHub</button></div>
            <p class="fb-note">Send on GitHub opens the Nebulux OS page with your report ready. You need a free GitHub account to post it, and anyone can read it there, so don't put private things in it.</p>
          </form>
          ${L.length ? `<h2>Your feedback</h2><div class="fb-list">${L.slice().reverse().map((x) => `<div class="fb-item"><b>${NX.esc(x.title)}</b><small>${x.what === "idea" ? "Idea" : "Problem"} · ${NX.esc(x.area)} · ${NX.esc(stamp(x.t))} · ${x.how === "github" ? "Opened on GitHub" : "Saved as a file"}</small></div>`).join("")}</div>` : ""}</div>`;
        const f = body.querySelector(".fb-form"); let what = "problem";
        f.querySelectorAll("[data-what]").forEach((b) => b.onclick = () => { what = b.dataset.what; f.querySelectorAll("[data-what]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); }); f.elements.title.placeholder = what === "idea" ? "Like: A dark mode for Calendar" : "Like: The sound stops after sleep"; });
        if (opts && opts.area && AREAS.includes(opts.area)) f.elements.area.value = opts.area;
        f.elements.title.oninput = () => { const m = f.querySelector(".fb-msg"); if (/short title/.test(m.textContent)) m.textContent = ""; };
        if (!msg && opts && opts.title) { f.elements.title.value = String(opts.title).slice(0, 90); f.elements.text.value = String(opts.text || "").slice(0, 4000); }
        const read = () => { const title = f.elements.title.value.trim(); if (!title) { f.querySelector(".fb-msg").textContent = "Give it a short title first."; f.elements.title.focus(); return null; } return { what, area: f.elements.area.value, title, text: f.elements.text.value, dev: f.elements.dev.checked }; };
        const keep = (x, how) => { const L2 = mine(); L2.push({ title: x.title, what: x.what, area: x.area, t: Date.now(), how }); NX.setData("feedback", L2.slice(-30)); };
        f.onsubmit = (e) => {
          e.preventDefault(); const x = read(); if (!x) return;
          const url = REPO + "?title=" + encodeURIComponent((x.what === "idea" ? "Idea: " : "") + x.title) + "&body=" + encodeURIComponent(report(x).slice(0, 5000));
          if (!NX.online || NX.online()) { NX.openWeb(url); keep(x, "github"); draw("Your report is ready on GitHub. Press Submit new issue there to send it."); }
          else { f.querySelector(".fb-msg").textContent = "You're offline. Save it as a file now and send it later."; }
        };
        f.querySelector("[data-save]").onclick = async () => {
          const x = read(); if (!x) return;
          const name = "Feedback " + stamp(Date.now()) + ".txt";
          try { await NX.fs.write(NX.fs.join(await NX.folder("Documents"), name), x.title + "\n\n" + report(x) + "\n"); keep(x, "file"); draw("Saved in Documents as " + name + "."); }
          catch (er) { f.querySelector(".fb-msg").textContent = "It couldn't be saved: " + (er && er.message || er); }
        };
        if (!msg) setTimeout(() => f.elements.title.focus(), 60);
      }
      draw();
    },
  };
})();
