// Everything that's put in front of the windows of Nebulux OS has to be known to js/wins.js, or it stays hidden behind real
// programs (5.1.0: the Game Bar and "Shut down without saving?" did). This reads the code and looks for any that were forgotten.
// No browser: node tests/panels.cjs
const fs = require("fs"), path = require("path"), J = path.join(__dirname, "..", "js"); let bad = 0; const ok = (c, m, x) => { if (c) return console.log("ok  ", m); bad++; console.log("FAIL", m, x === undefined ? "" : JSON.stringify(x)); };
const W = fs.readFileSync(path.join(J, "wins.js"), "utf8"), list = (n) => [...((new RegExp("\\b" + n + " = \\[([^\\]]*)\\]")).exec(W) || [, ""])[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]), text = (n) => ((new RegExp("\\b" + n + " = \"([^\"]*)\"")).exec(W) || [, ""])[1];
const FLY = list("FLY"), OVER = list("OVER"), sel = [text("BOX"), text("SEE"), text("ALL"), "body > .nx-sym, body > .rt-soon"].join(", "); ok(FLY.length > 5 && OVER.length > 10 && text("BOX") && text("SEE") && text("ALL"), "the lists in js/wins.js can be read", { FLY: FLY.length, OVER: OVER.length });
const ids = new Set([...FLY, ...OVER, ...[...sel.matchAll(/#([\w-]+)/g)].map((m) => m[1])]), cls = new Set([...sel.matchAll(/\.([\w-]+)/g)].map((m) => m[1]).filter((c) => !["show", "toast"].includes(c)));
// these don't need it, and why
const NOT = { "nx-trail": "the pointer's trail", "nx-find": "a ring around the pointer", "nx-findptr": "a ring around the pointer", "nx-flash": "a flash instead of a sound", "nx-lasso": "picking icons on the desktop", "nx-print": "a page for the printer", "nx-caretind": "the text cursor, inside a window", slfit: "measures a slide, never seen", "nx-screenoff": "only in a browser: the real screen turns off", "nx-launch": "its cards are listed", "fx-lasso": "picking files, inside the window", "va-num": "numbers on what can be clicked, inside windows and menus" };
// made without an id or a class here (file and name of the variable), and why that's fine
const NAMELESS = { "app-notepad.js l": "a download link, never seen", "caretind.js m": "measures text, never seen", "deskicons.js g": "a picture for dragging, never seen here", "deskicons.js t.g": "an icon that's being dragged on the desktop", "keys.js svg": "color filters, never seen", "keys.js f": "a page for the printer", "slide-show.js ov": "listed: .sl-show", "update.js d": "listed: .nx-pop" };
const found = [];
for (const f of fs.readdirSync(J).filter((x) => x.endsWith(".js"))) { const s = fs.readFileSync(path.join(J, f), "utf8"), r = /document\.body\.(?:appendChild|append|prepend)\(\s*([A-Za-z_$][\w$.]*)/g; let m;
  while ((m = r.exec(s))) { const v = m[1], at = f + ":" + s.slice(0, m.index).split("\n").length, near = s.slice(Math.max(0, m.index - 2600), m.index), q = v.replace(/[$.]/g, "\\$&"), last = (k) => { const L = [...near.matchAll(new RegExp("(?:^|[^\\w$.])" + q + "\\." + k + " = (?:`([^`]*)`|\"([^\"]*)\")", "g"))]; const x = L[L.length - 1]; return x ? x[1] || x[2] || "" : ""; };
    found.push({ at, v, id: last("id"), cls: last("className").replace(/\$\{[^}]*\}/g, " ").split(/\s+/).filter(Boolean) }); } }
ok(found.length > 40, "the code puts things on the page in " + found.length + " places");
const lost = found.filter((x) => (x.id || x.cls.length) && !(ids.has(x.id) || x.cls.some((c) => cls.has(c)) || NOT[x.id] || x.cls.some((c) => NOT[c]))); ok(!lost.length, "each one shows in front of programs, or there's a reason why not", lost);
const unknown = found.filter((x) => !x.id && !x.cls.length); const odd = unknown.filter((x) => !NAMELESS[x.at.split(":")[0] + " " + x.v]); ok(!odd.length, "the " + unknown.length + " without a name are known too", odd);
console.log(bad ? "FAIL " + bad : "all good"); process.exit(bad ? 1 : 0);
