// Offline test (no browser): the Nebulux OS Terms, Privacy Policy, README and release notes say what the code does.
//   - every online service the code calls is named in the Privacy Policy (a new one fails here until it's added there)
//   - the Privacy switch for weather location really stops the location lookup
//   - the Store shows no star ratings (none come from real people), and nothing in the code makes them up
//   - the source-code offer for the open-source parts, and the Microsoft trademark notice, are in the Terms, README and
//     release notes; the Terms describe updates the way the OS installs them
// Run: node tests/legal.cjs
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
let failed = 0;
const ok = (c, m) => { if (c) console.log("ok   " + m); else { failed++; console.log("FAIL " + m); } };
const plain = (h) => h.replace(/<[^>]+>/g, " ").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const privacy = plain(read("site/pages/privacy.html")), terms = plain(read("site/pages/terms.html"));
const readme = read("README.md"), notes = read("system/iso/release-notes.md");

// ---- every online service the code calls ----
// what the Privacy Policy has to say for each one (null: not a service that gets anything)
const SERVICES = {
  "ipapi.co": ["ipapi.co"], "get.geojs.io": ["geojs.io"],
  "api.open-meteo.com": ["Open-Meteo"], "geocoding-api.open-meteo.com": ["Open-Meteo"], "air-quality-api.open-meteo.com": ["Open-Meteo", "air quality"],
  "all.api.radio-browser.info": ["Radio Browser"], "api.dictionaryapi.dev": ["dictionaryapi.dev"],
  "api.frankfurter.dev": ["Frankfurter"], "open.er-api.com": ["ExchangeRate-API"],
  "api.mymemory.translated.net": ["MyMemory"], "date.nager.at": ["Nager.Date"], "dl.flathub.org": ["Flathub"],
  "en.wikipedia.org": ["Wikipedia"], "flagcdn.com": ["flagcdn.com"], "github.com": ["GitHub"],
  "images-api.nasa.gov": ["NASA"], "itunes.apple.com": ["Apple's podcast search"], "ll.thespacedevs.com": ["The Space Devs"],
  "opentdb.com": ["Open Trivia Database"], "photon.komoot.io": ["Photon"], "routing.openstreetmap.de": ["OpenStreetMap routing"],
  "tile.openstreetmap.org": ["OpenStreetMap's map servers"], "www.google.com": ["google.com/generate_204", "Google is the search engine"],
  "www.themealdb.com": ["TheMealDB"],
  "127.0.0.1:7777": null, "schemas.openxmlformats.org": null, // the helper on this computer; an XML name, not fetched
};
const files = [
  ...fs.readdirSync(path.join(ROOT, "js")).filter((n) => n.endsWith(".js")).map((n) => "js/" + n),
  ...fs.readdirSync(path.join(ROOT, "system/helper")).filter((n) => n.endsWith(".js")).map((n) => "system/helper/" + n),
];
// a web address that's fetched, kept in a constant, or built by a little function (not the links people open)
const FETCHED = [/fetch\(\s*[`"']https?:\/\/([^/`"'$?]+)/g, /(?:const|let|var)\s+\w+\s*=\s*[`"']https?:\/\/([^/`"'$?]+)/g, /=>\s*[`"']https?:\/\/([^/`"'$?]+)/g, /\bget\(\s*"https?:\/\/([^/"]+)/g];
const used = new Map();
for (const f of files) {
  const t = read(f);
  for (const re of FETCHED) { re.lastIndex = 0; let m; while ((m = re.exec(t))) { if (!used.has(m[1])) used.set(m[1], new Set()); used.get(m[1]).add(path.basename(f)); } }
}
ok(used.has("get.geojs.io") && !/worldtimeapi/.test(privacy + files.map(read).join("")
  .replace(/^\s*\/\/.*$/gm, "")), "the time zone services are the ones in the Privacy Policy");
ok(used.size >= 15, `found the online services in the code (${used.size})`);
for (const [d, where] of [...used].sort()) {
  if (!(d in SERVICES)) { ok(false, `${d} (${[...where].join(", ")}) is called by the code: name it in site/pages/privacy.html, then add it to SERVICES here`); continue; }
  if (!SERVICES[d]) continue;
  ok(SERVICES[d].every((w) => privacy.includes(w)), `Privacy names ${d}: ${SERVICES[d].join(" + ")}`);
}
ok(/doesn't send anything about you to Nebulux/.test(privacy) && !files.some((f) => /fetch\(\s*[`"']https?:\/\/(www\.)?nebuluxai\.com/.test(read(f))), "nothing is sent to Nebulux, as the Privacy Policy says");
const voice = read("system/helper/voicetype.js").split("\n").filter((l) => !/^\s*(\/\/|#)/.test(l)).join("\n");
ok(/Vosk/.test(read("system/helper/voicetype.js")) && !/https?:\/\/|fetch\(|require\("https?"\)|\burllib\b|\brequests\./.test(voice) && /Voice typing and live captions turn speech into text on your computer/.test(privacy), "voice typing and captions stay on the computer, as the Privacy Policy says");

// ---- the weather location switch works ----
const win11 = read("js/win11.js"), weather = read("js/app-weather.js"), settings = read("js/app-settings.js");
const guarded = (src) => { const i = src.indexOf('fetch("https://ipapi.co/json/")'); const before = src.slice(Math.max(0, i - 600), i); return i > 0 && /NX\.prefs\(\)\.location === false/.test(before); };
ok(guarded(win11), "Widgets: Use my location doesn't ask ipapi.co when Weather where you are is off");
ok(guarded(weather), "Weather app: Use where you are doesn't ask ipapi.co when it's off");
ok(/toggle\("location", p\.location !== false\)/.test(settings) && /ipapi\.co/.test(settings.slice(settings.indexOf('"Weather where you are"'), settings.indexOf('toggle("location"'))), "the switch says what it does (ipapi.co)");
ok(/Turn off Settings > Privacy & security > Weather where you are, and Use my location stops/.test(privacy), "the Privacy Policy describes the switch");

// ---- no made-up ratings ----
const js = files.filter((f) => f.startsWith("js/")).map(read).join("\n");
ok(!/\brating:\s*"\d/.test(js), "no app has a star rating written into it");
ok(!/a\.rating|average<\/p>|st-rate"?>\$\{NX\.icon\("star"/.test(read("js/app-store.js")), "the Store shows no star ratings");

// ---- open-source licenses, source code, trademarks ----
ok(/Source code: Nebulux OS is built from Debian 12/.test(terms) && /sources\.debian\.org/.test(terms) && /snapshot\.debian\.org/.test(terms) && /three years after each release/.test(terms), "Terms: where the source code is, and the three-year offer");
ok(/Windows and Windows 11 are trademarks of Microsoft Corporation\. Nebulux OS is made by Nebulux LLC and isn't affiliated with or endorsed by Microsoft/.test(terms), "Terms: the Microsoft trademark notice");
ok(/## Open-source software, source code and trademarks/.test(readme) && /three years after each release/.test(readme) && /isn't affiliated with or endorsed by Microsoft/.test(readme), "README: the same");
ok(/Open-source software: Nebulux OS is built from Debian 12/.test(notes) && /three years after this release/.test(notes) && /isn't affiliated with or endorsed by Microsoft/.test(notes), "release notes: the same, on every new release page");
// other companies' logos (img/logos, shortcut icons): the notice covers logos, and the ISO carries it with the source offer
{
  const re = /names and logos shown in Nebulux OS belong to their owners/;
  ok(re.test(terms) && re.test(readme) && re.test(notes), "Terms, README and release notes: other companies' names and logos belong to them");
  const notice = read("system/iso/root/usr/share/doc/nebulux-os/NOTICE");
  ok(/three years after each release/.test(notice) && /sources\.debian\.org/.test(notice) && /names and logos shown in Nebulux OS/.test(notice) && /isn't affiliated with or endorsed by Microsoft/.test(notice), "the ISO has the notices too (/usr/share/doc/nebulux-os/NOTICE)");
  ok(/cp -a "\$REPO\/system\/iso\/root\/\." config\/includes\.chroot\//.test(read("system/iso/build.sh")), "build.sh copies system/iso/root into the ISO");
}
ok(!/The repo is private/.test(readme) && !/SanDisk Cruzer/.test(readme), "README: no stale private-repo note or the owner's own USB");

// ---- updates, as the OS does them ----
const upd = read("js/update.js");
ok(/async function atStart\(\)/.test(upd) && /function night\(\)/.test(upd) && /Unless you picked Never or paused updates, an update installs by itself when the computer isn't being used: the next time it starts, before anyone signs in, or overnight/.test(terms), "Terms: an update installs by itself unless skipped or paused");
ok(/Pause updates for 1 to 5 weeks/.test(upd) && /pause updates for 1 to 5 weeks/.test(terms), "Terms: pausing is 1 to 5 weeks");
ok(/if \(await metered\(\)\) return;\s+installing/.test(upd) && /metered, updates don't install by themselves/.test(terms), "Terms: a metered connection is the other thing that stops it");
// "Remind me later" closes the question for 30 minutes and nothing more (Vidish 2026-12-23), so nothing says it waits longer
{
  const REMIND = /REMIND = 30 \* 60000/.test(upd), body = upd.slice(upd.indexOf("async function atStart()"), upd.indexOf("async function consider()"));
  ok(REMIND && !/upd-remind/.test(body) && !/upd-remind/.test(upd.slice(upd.indexOf("function night()"), upd.indexOf("async function atStart()"))), "the code: Remind me later doesn't stop an update from installing by itself");
  ok(/Remind me later only closes the question, and asks again in 30 minutes\. It doesn't put the update off\./.test(terms), "Terms: they say so");
  ok(/Remind me later only asks again in 30 minutes: the update still installs by itself the next time the computer starts, or overnight if it's left on\. To wait longer, pause updates in Settings > Nebulux Update\. Never skips this update\./.test(upd) && /The update can still install by itself overnight or at the next start/.test(upd), "the update window and its message say so");
  const pages = [read("site/pages/features.html"), read("js/app-tips.js")].map(plain);
  ok(pages.every((t) => /Unless you pick Never or pause updates, an update installs by itself/.test(t)), "the website and Tips say an update still installs by itself");
}

// ---- dates ----
for (const [name, t] of [["Privacy", privacy], ["Terms", terms]]) {
  const m = /Last updated (January|February|March|April|May|June|July|August|September|October|November|December) (\d{1,2}), (20\d\d)/.exec(t);
  ok(!!m && !isNaN(new Date(`${m[1]} ${m[2]}, ${m[3]}`)), `${name}: has a real Last updated date${m ? " (" + m[0].slice(13) + ")" : ""}`);
}

// ---- no note in the middle of a line switches off the code after it (5.1: Sheets didn't ask about its changes because of one) ----
const off = [];
for (const d of ["js", "system/helper"]) for (const f of fs.readdirSync(path.join(ROOT, d)).filter((x) => x.endsWith(".js"))) read(d + "/" + f).split("\n").forEach((l, i) => { const m = /[;{})\],] \/\/ /.exec(l); if (m && /[;)}] (?:(?:win|w|NX|api|document)(?:\.[\w$]+|\["[^"]*"\]) = |(?:const|let) [\w$]+ = )/.test(l.slice(m.index + 4))) off.push(d + "/" + f + ":" + (i + 1)); });
ok(!off.length, "no code is switched off by a note in front of it" + (off.length ? ": " + off.join(", ") : ""));

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
