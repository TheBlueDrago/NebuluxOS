// Nebulux OS 4.10.1: Get Help. Ask a question in your own words ("my wifi doesn't work", "no sound") and get short steps,
// with buttons that open the right setting or run the fix-it checks. It all works with no internet.
"use strict";
(function () {
  const NX = window.NX; if (!NX || !NX.apps) return;
  // [id, topic, title, words people might use, steps, buttons [label, action]]
  const A = [
    ["wifi", "Internet", "Wi-Fi doesn't connect", "wifi wi-fi internet network connect online offline no internet slow router password hotspot", ["Open Quick Settings (the Wi-Fi, sound and battery icons on the taskbar) and check that Wi-Fi and not Airplane mode is on.", "Pick your network and type its password. Passwords care about capital letters.", "Still nothing? Run the network check below: it finds the problem and tries to fix it.", "Restart your router by unplugging it for 30 seconds, then try again."], [["Run the network check", "fix:network"], ["Wi-Fi in Quick Settings", "qs:wifi"], ["Network settings", "settings:network"]]],
    ["slownet", "Internet", "The internet is slow", "slow internet lag buffering loading speed web pages slow download", ["Move closer to the router, or away from walls and microwaves.", "Close downloads and videos you aren't watching. Task Manager shows which apps use the network.", "Run the network check to see if anything is wrong."], [["Run the network check", "fix:network"], ["Open Task Manager", "app:taskmgr"]]],
    ["vpn", "Internet", "Use a VPN", "vpn wireguard openvpn private network work school", ["Get a VPN file (.conf or .ovpn) from your VPN, school or work.", "Open Settings > Network & internet > VPN and choose Add a VPN, then pick the file.", "Turn it on in Settings or in Quick Settings."], [["VPN settings", "settings:network"]]],
    ["metered", "Internet", "Use less data on a hotspot or a limited plan", "data usage metered hotspot limit plan cap mobile phone tethering use less data how much data", ["Open Settings > Network & internet. Under This connection, turn on Metered connection: updates wait while you're on that network.", "Data usage there shows how much each network used in the last 30 days."], [["Network settings", "settings:network"]]],
    ["blocksites", "Safety", "Block adult websites", "block adult websites sites filter family safe dns kids children inappropriate", ["Open Settings > Network & internet. Under This connection, pick Family safe as the DNS server: it blocks adult and harmful sites on that network, for everyone.", "For a child's own account, Family also chooses which websites and apps they can use."], [["Network settings", "settings:network"], ["Open Family", "app:family"]]],
    ["sound", "Sound", "There's no sound", "sound audio no sound speakers headphones volume mute quiet silent can't hear", ["Check the volume in Quick Settings, and that it isn't muted. The volume keys on your keyboard work too.", "If headphones or a TV are plugged in, the sound may be going there. Settings > System > Sound picks where it plays.", "Some apps have their own volume: the volume mixer in Quick Settings shows them."], [["Sound settings", "settings:system"], ["Open Quick Settings", "qs"]]],
    ["mic", "Sound", "The microphone doesn't work", "microphone mic voice call record can't hear me camera", ["Check that the microphone isn't turned off with the microphone key on your keyboard.", "Settings > Privacy & security shows which apps may use the microphone.", "In Settings > System > Sound, choose the right microphone."], [["Privacy settings", "settings:privacy"], ["Sound settings", "settings:system"]]],
    ["display", "Display", "Change the screen size or resolution", "display screen resolution size big small blurry text size scale refresh rate hz rotate monitor", ["Open Settings > System > Display.", "Pick a resolution and refresh rate. You have 15 seconds to keep it, or it goes back by itself.", "To make everything bigger, change the scale, or the text size in Accessibility."], [["Display settings", "settings:system"]]],
    ["monitor", "Display", "Use a second screen or a TV", "second monitor screen tv projector hdmi extend duplicate mirror", ["Plug in the screen. Nebulux OS finds it by itself.", "Press Nebulux + P to choose: this screen only, the same on both, or one big screen across both."], [["Display settings", "settings:system"]]],
    ["dark", "Display", "Dark mode, colors and the background", "dark mode light mode theme colors background wallpaper accent", ["Open Settings > Personalization.", "Choose light or dark, a color, and a background picture or color."], [["Personalization", "settings:personal"]]],
    ["printer", "Devices", "Print something", "print printer printing paper won't print printer offline add printer", ["Turn the printer on and connect it to the same Wi-Fi, or plug in its USB cable.", "Most printers are found by themselves. Settings > Bluetooth & devices > Printers shows them.", "Press Ctrl + P in an app to print. If a print is stuck, cancel it in the printer's list and try again."], [["Printer settings", "settings:devices"]]],
    ["bluetooth", "Devices", "Connect Bluetooth headphones or a mouse", "bluetooth headphones earbuds speaker mouse keyboard pair connect controller", ["Put the device in pairing mode (see its instructions; often you hold its button until a light blinks).", "Open Settings > Bluetooth & devices and choose Add a device.", "Pick it from the list."], [["Bluetooth settings", "settings:devices"]]],
    ["usb", "Files", "Open a USB stick or phone", "usb stick drive flash memory card sd phone files external disk", ["Plug it in. It shows in File Explorer on the left.", "Before you unplug it, choose Eject in File Explorer so nothing is lost.", "To erase it, right-click it in File Explorer and choose Format."], [["Open File Explorer", "app:files"]]],
    ["lostfile", "Files", "Find a file I lost", "find file lost missing document deleted recycle bin search where is", ["Press the Nebulux key and type part of the file's name.", "Look in the Recycle Bin: deleted files wait there until it's emptied.", "Notepad, Write and other apps keep earlier versions too: look for Versions."], [["Open File Explorer", "app:files"], ["Search", "search"]]],
    ["backup", "Files", "Back up my files", "backup back up copy save files safe restore", ["Nebulux Backup copies your folders to a USB drive and keeps them up to date.", "Plug in a USB drive, open Nebulux Backup and choose what to keep safe."], [["Open Nebulux Backup", "app:backup"]]],
    ["zip", "Files", "Open a .zip or .rar file", "zip rar 7z extract unzip compressed archive", ["Double-click it in File Explorer to look inside.", "Choose Extract all to copy everything out of it."], [["Open File Explorer", "app:files"]]],
    ["install", "Apps", "Get apps and games", "install app apps download games store program spotify discord steam", ["Open the Nebulux Store. Real apps like Spotify, Discord, Steam and VLC are there, and many web apps.", "Choose Get. The app shows in Start when it's ready."], [["Open the Nebulux Store", "app:store"]]],
    ["frozen", "Apps", "An app froze or won't close", "frozen stuck not responding crash freeze hang close app kill", ["Press Ctrl + Shift + Esc to open Task Manager.", "Pick the app and choose End task.", "If the whole screen is stuck, wait a minute, then press Ctrl + Alt + Delete."], [["Open Task Manager", "app:taskmgr"]]],
    ["slow", "Apps", "The computer is slow", "slow lag laggy fast speed performance memory cpu hot fan", ["Task Manager shows what is using the computer. End what you don't need.", "Restart the computer if it has been on for days.", "Disk Cleanup frees space if the drive is almost full.", "Settings > System > Power mode: Best performance makes it faster when it's plugged in."], [["Open Task Manager", "app:taskmgr"], ["Open Disk Cleanup", "app:cleanup"]]],
    ["default", "Apps", "Choose which app opens a file", "default app open with browser pdf music video photos", ["Right-click the file in File Explorer and choose Open with.", "Settings > Apps > Default apps chooses for every file of that kind."], [["Apps settings", "settings:apps"]]],
    ["password", "Accounts", "I forgot my password or PIN", "password forgot pin sign in log in locked out can't sign in", ["On the sign-in screen, choose I forgot my password if it's there.", "Another grown-up account on this computer can change it in Settings > Accounts.", "After you sign in, Settings > Accounts can set a PIN, which is quicker to type."], [["Account settings", "settings:accounts"]]],
    ["family", "Accounts", "Set limits for a child", "family child kid parental controls screen time limits safe websites", ["Open Family. Add a child's account, then set screen time and which websites and apps they can use.", "A grown-up says yes when a child asks for more time or a new app."], [["Open Family", "app:family"]]],
    ["users", "Accounts", "Add another person", "add user account another person guest new account", ["Sign out, then choose Add account on the sign-in screen.", "Each person gets their own files, apps and settings."], [["Account settings", "settings:accounts"]]],
    ["battery", "Power", "The battery runs out fast", "battery drain charging power saver battery life low battery", ["Turn on Battery saver in Quick Settings.", "Lower the screen brightness.", "Settings > System > Power & battery shows what used the battery."], [["Power settings", "settings:system"], ["Open Quick Settings", "qs"]]],
    ["sleep", "Power", "Sleep, shut down and the lid", "sleep shut down turn off restart lid close hibernate wake", ["Start > the power button has Sleep, Shut down and Restart.", "Settings > System > Power & battery chooses what closing the lid does."], [["Power settings", "settings:system"]]],
    ["update", "Updates", "Update Nebulux OS", "update upgrade new version latest what's new go back", ["Nebulux OS updates itself. Settings > Nebulux Update shows the version and anything ready to install.", "If something stopped working after an update, Go back there returns to the version before."], [["Nebulux Update", "settings:update"]]],
    ["virus", "Safety", "Keep the computer safe", "virus malware security safe scan firewall hacked phishing scam", ["Nebulux Security has a firewall that is on from the start.", "Scan a file before you open it: right-click it and choose Scan with Nebulux Security.", "Never type your password on a page you reached from a strange message."], [["Open Nebulux Security", "app:security"]]],
    ["shot", "Using it", "Take a screenshot or record the screen", "screenshot screen shot capture print screen snip record screen video", ["Press Print Screen for the whole screen, or Nebulux + Shift + S to pick part of it.", "Press Nebulux + Shift + R to record the screen as a video.", "Screenshots go to Pictures > Screenshots."], [["Open Snipping Tool", "app:snip"]]],
    ["copy", "Using it", "Copy and paste", "copy paste cut clipboard history", ["Select something, press Ctrl + C to copy, then Ctrl + V to paste.", "Nebulux + V shows things you copied before."], []],
    ["windows", "Using it", "Put windows side by side", "snap windows side by side split screen two windows desktops task view", ["Drag a window to the left or right edge, or press Nebulux + Left or Right.", "Point at a window's maximize button for more layouts.", "Nebulux + Tab shows every window, and more desktops."], []],
    ["voice", "Accessibility", "Use the computer by voice", "voice access voice control talk speak dictation voice typing commands hands free", ["Press Nebulux + Ctrl + S for voice access, then say things like open Notepad, scroll down or click Save.", "Press Nebulux + H in a text box to type by talking.", "Say what can I say to see all the commands."], [["Turn on voice access", "va"], ["Accessibility settings", "settings:access"]]],
    ["see", "Accessibility", "Make things easier to see or hear", "bigger text magnifier zoom narrator screen reader read aloud captions contrast colorblind hard to see", ["Settings > Accessibility has bigger text, Magnifier, high contrast and color filters.", "Narrator reads the screen out loud: Ctrl + Nebulux + Enter.", "Live captions show words for what is said: Nebulux + Ctrl + L."], [["Accessibility settings", "settings:access"]]],
    ["typing", "Accessibility", "Type in another language", "language keyboard layout another language accent letters german french spanish russian hindi alt shift", ["Settings > Time & language > Other keyboards adds a keyboard.", "Alt + Shift, or the keyboard button on the taskbar, changes keyboards."], [["Time & language", "settings:time"]]],
    ["camera","Devices","The camera doesn't work","camera webcam video call no picture black screen camera blocked",["Check that the camera isn't covered, and that no other app is using it.","Settings > Privacy & security shows which apps may use the camera.","Open Camera to try it on its own."],[["Open Camera","app:camera"],["Privacy settings","settings:privacy"]]],
    ["email","Apps","Set up email","email mail gmail outlook yahoo inbox send email account set up",["Open Mail and choose Add account.","Type your email address and password. For Gmail and Outlook you may need an app password from your account's security page."],[["Open Mail","app:mail"]]],
    ["pdf","Files","Fill in or sign a PDF","pdf sign fill form signature edit pdf merge join pages",["Double-click the PDF to open it in PDF Viewer.","Choose Text to type on it, or Sign to draw your signature.","Save keeps a new copy; the original stays as it was."],[["Open File Explorer","app:files"]]],
    ["rdp","Apps","Use another computer from here","remote desktop rdp control another computer work pc windows pc",["Open Remote Desktop Connection.","Type the other computer's name or address, then your user name and password for it."],[["Open Remote Desktop Connection","app:rdp"]]],
    ["game","Apps","Record a game or see the frame rate","game bar record game clip fps frames per second performance gaming",["Press Nebulux + G over a game.","It has a capture button, the volume, and how hard the computer is working. Pin the numbers to the corner while you play."],[["Open Game Bar","app:gamebar"]]],
    ["captions","Accessibility","Show words for what is said","captions subtitles live captions deaf hard of hearing words video",["Press Nebulux + Ctrl + L for live captions.","They work with no internet, for anything the computer plays."],[["Accessibility settings","settings:access"]]],
    ["eyes","Display","Easier on the eyes at night","night light blue light eyes tired dark warm screen at night",["Turn on Night light in Quick Settings: the screen gets warmer colors.","Settings > System > Display can turn it on by itself in the evening."],[["Display settings","settings:system"],["Open Quick Settings","qs"]]],
    ["clock","Display","The time or time zone is wrong","time wrong clock time zone date wrong",["Open Settings > Time & language.","Turn on Set time zone automatically, or pick your time zone."],[["Time & language","settings:time"]]],
    ["scan","Devices","Scan a page","scan scanner scanning document photo all in one",["Put the page on the scanner and open Scan.","Pick the scanner and press Scan. Save it as a PDF or a picture."],[["Open Scan","app:scan"]]],
    ["keys","Using it","See every keyboard shortcut","keyboard shortcuts keys hotkeys shortcut list",["Press Ctrl + / to see every shortcut.","Get Started has them too, with what's new."],[["Open Get Started","app:tips"]]],
    ["phone", "Devices", "Send files to and from my phone", "phone share send files photos iphone android transfer", ["Open Phone Share and scan its code with your phone's camera.", "Files you send show up in Downloads."], [["Open Phone Share", "app:phoneshare"]]],
  ];
  const TOPICS = [["Internet", "wifi"], ["Sound", "volume"], ["Display", "display"], ["Devices", "bt"], ["Files", "folder"], ["Apps", "apps"], ["Accounts", "user"], ["Power", "battery"], ["Updates", "reload"], ["Safety", "shield"], ["Using it", "window"], ["Accessibility", "access"]];
  const norm = (s) => String(s || "").toLowerCase().replace(/['’]/g, "").replace(/wi-fi/g, "wifi").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const STOP = new Set("a an the my i is it its to of on in and or how do does can cant can't wont won't not dont don't doesnt doesn't isnt isn't with for me what why where when this that there is are be get work works working worked help please so very really just keep keeps".split(" "));
  // the articles that fit what was asked, best first
  function find(q) {
    const W = norm(q).split(" ").filter((w) => w && !STOP.has(w)); if (!W.length) return [];
    const S = A.map((a) => { const t = norm(a[2]), k = norm(a[3]), s = norm(a[4].join(" ")); let sc = 0;
      for (const w of W) { const st = w.length > 4 ? w.slice(0, w.length - 1) : w; if (t.split(" ").some((x) => x.startsWith(st))) sc += 3; if (k.split(" ").some((x) => x.startsWith(st))) sc += 2; else if (s.includes(st)) sc += 0.5; }
      return [a, sc]; }).filter((x) => x[1] >= 2).sort((x, y) => y[1] - x[1]);
    const best = S.length ? S[0][1] : 0; return S.filter((x) => x[1] >= best * 0.5).map((x) => x[0]).slice(0, 8);
  }
  function act(a) {
    const [k, v] = a.split(":");
    if (k === "settings") NX.open("settings", { page: v });
    else if (k === "app") { if (NX.apps[v]) NX.open(v); else NX.toast("That app isn't on this computer."); }
    else if (k === "fix") { if (NX.shell && NX.shell.troubleshoot) NX.shell.troubleshoot(); else NX.open("settings", { page: "network" }); }
    else if (k === "qs") { if (v === "wifi" && NX.shell && NX.shell.openWifi) NX.shell.openWifi(); else { const b = document.getElementById("tb-qs"); if (b) b.click(); } }
    else if (k === "search") { if (NX.shell && NX.shell.toggleStart) NX.shell.toggleStart(true); }
    else if (k === "va") { if (NX.voiceAccess && !NX.voiceAccess.isOn()) NX.voiceAccess.start(); }
  }
  NX.apps.help = {
    name: "Get Help", icon: "help", builtIn: true, category: "Utilities", rating: "4.6", size: "1 MB", w: 900, h: 640, minW: 360, minH: 420,
    desc: "Ask a question in your own words and get short steps to fix it, with buttons that open the right place.",
    open(body, win, opts) {
      body.classList.add("gh");
      body.innerHTML = `<div class="gh-top"><h1>${NX.icon("help", 28)}<span>How can we help?</span></h1><div class="gh-box">${NX.icon("search", 18)}<input type="search" class="gh-q" placeholder="Ask a question, like: my wifi doesn't work" aria-label="Ask a question"></div></div><div class="gh-main" role="region" aria-live="polite"></div>`;
      const main = body.querySelector(".gh-main"), q = body.querySelector(".gh-q");
      const btns = (a) => a[5].map(([l, x]) => `<button class="btn${x.startsWith("fix") ? " primary" : ""}" data-act="${x}">${NX.esc(l)}</button>`).join("");
      const item = (a) => `<button class="gh-item" data-id="${a[0]}"><b>${NX.esc(a[2])}</b><small>${NX.esc(a[1])}</small></button>`;
      function home() {
        main.innerHTML = `<h2>Topics</h2><div class="gh-topics">${TOPICS.map(([t, ic]) => `<button class="gh-topic" data-topic="${t}">${NX.icon(ic, 22)}<span>${NX.esc(t)}</span></button>`).join("")}</div>
          <h2>People often ask</h2><div class="gh-list">${["wifi", "sound", "printer", "frozen", "password", "slow"].map((id) => item(A.find((a) => a[0] === id))).join("")}</div>
          <h2>Fix it for me</h2><div class="gh-fix"><div>${NX.icon("wifi", 22)}<span><b>Internet problems</b><small>Checks Wi-Fi, the router and the internet, and tries to fix what it finds</small></span><button class="btn primary" data-act="fix:network">Run</button></div><div>${NX.icon("apps", 22)}<span><b>An app is stuck</b><small>Task Manager ends apps that stopped answering</small></span><button class="btn" data-act="app:taskmgr">Open</button></div></div>`;
      }
      function topic(t) { main.innerHTML = `<button class="gh-back">${NX.icon("back", 16)} All topics</button><h2>${NX.esc(t)}</h2><div class="gh-list">${A.filter((a) => a[1] === t).map(item).join("")}</div>`; }
      function show(id) {
        const a = A.find((x) => x[0] === id); if (!a) return home();
        main.innerHTML = `<button class="gh-back">${NX.icon("back", 16)} Back</button><article class="gh-art"><small>${NX.esc(a[1])}</small><h2>${NX.esc(a[2])}</h2><ol>${a[4].map((s) => `<li>${NX.esc(s)}</li>`).join("")}</ol>${a[5].length ? `<div class="gh-acts">${btns(a)}</div>` : ""}<div class="gh-ok"><span>Did this help?</span><button class="btn sm" data-yes>Yes</button><button class="btn sm" data-no>No</button></div></article>`;
        main.scrollTop = 0;
      }
      function results(s) {
        const L = find(s);
        main.innerHTML = L.length ? `<h2>Answers for "${NX.esc(s)}"</h2><div class="gh-list">${L.map(item).join("")}</div>` : `<h2>Nothing found for "${NX.esc(s)}"</h2><p class="gh-none">Try other words, like "printer", "no sound" or "slow". Or pick a topic.</p><div class="gh-topics">${TOPICS.map(([t, ic]) => `<button class="gh-topic" data-topic="${t}">${NX.icon(ic, 22)}<span>${NX.esc(t)}</span></button>`).join("")}</div>`;
      }
      let back = "home", backArg = null;
      main.onclick = (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.act) return act(b.dataset.act);
        if (b.dataset.topic) { back = "topic"; backArg = b.dataset.topic; return topic(b.dataset.topic); }
        if (b.dataset.id) { if (!q.value.trim() && back !== "topic") { back = "home"; } return show(b.dataset.id); }
        if (b.classList.contains("gh-back")) { if (main.querySelector(".gh-art") && back === "topic") return topic(backArg); if (main.querySelector(".gh-art") && q.value.trim()) return results(q.value.trim()); back = "home"; return home(); }
        if (b.hasAttribute("data-yes")) { b.parentElement.innerHTML = "<span>Glad it helped.</span>"; return; }
        if (b.hasAttribute("data-no")) { b.parentElement.innerHTML = `<span>Sorry about that. Try asking in other words above, or pick a topic.</span>`; q.focus(); }
      };
      let t = 0; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { const s = q.value.trim(); back = s ? "search" : "home"; if (s) results(s); else home(); }, 150); };
      q.onkeydown = (e) => { if (e.key === "Enter") { const f = main.querySelector(".gh-item"); if (f) f.click(); } };
      if (opts && opts.q) { q.value = opts.q; results(opts.q); } else if (opts && opts.id) show(opts.id); else home();
      setTimeout(() => q.focus(), 60);
    },
  };
  NX.help = { find: (q) => find(q).map((a) => ({ id: a[0], title: a[2], topic: a[1] })), articles: () => A.map((a) => a[0]) };
})();
