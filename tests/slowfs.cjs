// For the tests: a made-up drive that's slow, like a USB stick that's failing. Anything under a folder called "SLOW-1500" takes 1.5
// seconds the first time it's looked up; after that it's in the computer's memory. Writing always takes that long. A call that waits
// for its answer (the ones that end in Sync) stops the whole helper meanwhile, just as on a real computer.
//   NX_FAKE=1 node -r ./tests/slowfs.cjs system/helper/nebulux-helper.js .
"use strict";
const fs = require("fs"), path = require("path"), done = new Map(), sleeper = new Int32Array(new SharedArrayBuffer(4));
const there = fs.existsSync, left = (kind, p) => { const m = /SLOW-(\d+)/.exec(String(p)); if (!m) return 0; if (kind === "write") return +m[1]; const q = path.resolve(String(p)), k = kind === "look" && !there(q) ? "missing:" + path.dirname(q) : kind + ":" + q, now = Date.now(); /* (looking for something that isn't there reads the folder, once) */ if (!done.has(k)) { done.set(k, now + +m[1]); for (let d = path.dirname(q); /SLOW-\d/.test(d) && !done.has("look:" + d); d = path.dirname(d)) done.set("look:" + d, now + +m[1]); /* (on the way there the computer reads every folder above it) */ } return Math.max(0, done.get(k) - now); };
const KIND = { realpath: "look", stat: "look", lstat: "look", exists: "look", access: "look", chmod: "look", statfs: "free", readdir: "list", readFile: "data", open: "data", writeFile: "write", mkdir: "write", rename: "write", rm: "write", copyFile: "write", cp: "write", unlink: "write", utimes: "write" };
for (const [n, kind] of Object.entries(KIND)) {
  const s = n + "Sync", was = fs[s]; if (typeof was === "function") { fs[s] = function (p, ...a) { const ms = left(kind, p); if (ms) { console.log("SLOWFS the whole helper waits " + ms + " ms for fs." + s + " " + p + "\n" + new Error().stack.split("\n").slice(2, 5).join("\n")); Atomics.wait(sleeper, 0, 0, ms); } return was.call(this, p, ...a); }; Object.assign(fs[s], was); }
  const soon = fs.promises[n]; if (typeof soon === "function") fs.promises[n] = async function (p, ...a) { const ms = left(kind, p); if (ms) await new Promise((r) => setTimeout(r, ms)); return soon.call(this, p, ...a); };
}
