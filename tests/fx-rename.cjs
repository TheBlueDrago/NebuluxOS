// File Explorer's Rename many (js/fx-rename.js planNames), in plain Node. node tests/fx-rename.cjs
"use strict";
const { planNames } = require("../js/fx-rename.js");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) { pass++; console.log("ok   " + m); } else { fail++; console.log("FAIL " + m + (x !== undefined ? " " + JSON.stringify(x) : "")); } };
const E = (names) => names.map((n) => ({ name: n, path: "/h/" + n, dir: !/\./.test(n) && n.startsWith("Folder") }));
const to = (p) => p.map((x) => x.to), bad = (p) => p.filter((x) => x.bad).map((x) => x.bad);
const pics = E(["IMG_2041.JPG", "IMG_2042.JPG", "IMG_2043.jpeg", "notes.txt"]);

let p = planNames(pics, { mode: "number", base: "Beach day" });
ok(to(p).join("|") === "Beach day (1).JPG|Beach day (2).JPG|Beach day (3).jpeg|Beach day (4).txt" && !bad(p).length, "Number them keeps each kind", to(p));
p = planNames(pics, { mode: "number", base: "Trip", style: "dash" }); ok(to(p)[0] === "Trip - 01.JPG" && to(p)[3] === "Trip - 04.txt", "Name - 01 pads the numbers", to(p));
p = planNames(E(Array.from({ length: 12 }, (_, i) => "a" + i + ".png")), { mode: "number", base: "Pic", style: "plain", start: 1 }); ok(to(p)[0] === "Pic 01.png" && to(p)[11] === "Pic 12.png", "Name 01 pads to two places when there are 12", [to(p)[0], to(p)[11]]);
p = planNames(pics, { mode: "number", base: "X", start: 7 }); ok(to(p)[0] === "X (7).JPG", "Start at 7");
p = planNames(pics, { mode: "replace", find: "img_", with: "Holiday " }); ok(to(p)[0] === "Holiday 2041.JPG" && to(p)[3] === "notes.txt", "Find and replace ignores capital letters by default", to(p));
p = planNames(pics, { mode: "replace", find: "img_", with: "", matchCase: true }); ok(to(p)[0] === "IMG_2041.JPG", "Match capital letters", to(p));
p = planNames(pics, { mode: "replace", find: ".", with: "-" }); ok(to(p)[0] === "IMG_2041.JPG" && to(p)[3] === "notes.txt", "a dot is just a dot (not a pattern), and the kind is left alone");
p = planNames(pics, { mode: "replace", find: "JPG", with: "png", withKind: true }); ok(to(p)[0] === "IMG_2041.png" && to(p)[2] === "IMG_2043.jpeg", "Change the kind too", to(p));
p = planNames(pics, { mode: "add", before: "2026 ", after: " (edited)" }); ok(to(p)[0] === "2026 IMG_2041 (edited).JPG", "Add text before and after", to(p));
p = planNames(E(["my FIRST trip-day.TXT", "the (best) day.md"]), { mode: "case", kase: "title" }); ok(to(p).join("|") === "My First Trip-Day.TXT|The (Best) Day.md", "Title Case", to(p));
p = planNames(E(["Hello World.TXT"]), { mode: "case", kase: "lower" }); ok(to(p)[0] === "hello world.txt", "small letters (the kind too)", to(p));
p = planNames(E(["Hello World.txt"]), { mode: "case", kase: "upper" }); ok(to(p)[0] === "HELLO WORLD.txt", "CAPITALS keeps the kind", to(p));
p = planNames(E(["X (2).txt", "X (1).txt"]), { mode: "number", base: "X" }, new Set(["x (1).txt", "x (2).txt", "other.txt"].filter((n) => !["x (2).txt", "x (1).txt"].includes(n)))); ok(bad(p).length === 0 && to(p).join("|") === "X (1).txt|X (2).txt", "swapping names inside the group is fine", to(p));
p = planNames(pics, { mode: "replace", find: "IMG_2041", with: "IMG_2042" }); ok(bad(p)[0] === "same as another", "giving one the name another keeps is shown", bad(p));
p = planNames(E(["a.txt", "b.txt"]), { mode: "replace", find: "b", with: "a" }); ok(bad(p)[0] === "same as another", "two that end up the same are shown", bad(p));
p = planNames(E(["a.txt"]), { mode: "add", before: "x" }, new Set(["xa.txt"])); ok(bad(p)[0] === "already in this folder", "a name already in the folder is shown", bad(p));
p = planNames(E(["a.txt"]), { mode: "add", before: "a/b" }); ok(/can't be in a name/.test(bad(p)[0]), "a slash can't be in a name", bad(p));
p = planNames(E(["abc.txt"]), { mode: "replace", find: "abc", with: "" }); ok(bad(p)[0] === "empty", "an empty name is shown", bad(p));
p = planNames(E(["Folder one", "Folder two"]), { mode: "case", kase: "upper" }); ok(to(p).join("|") === "FOLDER ONE|FOLDER TWO", "folders have no kind to keep", to(p));
p = planNames(E([".bashrc", "archive.tar.gz"]), { mode: "add", before: "old " }); ok(to(p).join("|") === "old .bashrc|old archive.tar.gz", "a name that starts with a dot keeps it whole; .tar.gz keeps .gz", to(p));
p = planNames(pics, { mode: "add", after: "   " }); ok(to(p)[0] === "IMG_2041.JPG", "spaces at the end are taken away");

console.log(pass + " passed, " + fail + " failed"); process.exitCode = fail ? 1 : 0;
