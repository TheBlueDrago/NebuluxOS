// Every real app in the Store: installed with the system helper, opened like a click in Start, seen on screen under the
// window name the taskbar looks for, closed and removed. Cloud only (.github/workflows/store.yml).
//   node tests/store-apps.cjs PART PARTS [app,app...]
const { api, run, wait, until, ok, bad } = require("./real-helper.cjs");
global.NX = { apps: {} }; global.window = global; global.document = { addEventListener() {} }; require("../js/app-webapps.js");
const [part, parts, only] = [+process.argv[2] || 0, +process.argv[3] || 1, (process.argv[4] || "").split(",").filter(Boolean)];
// (5.1: the helper reads which apps there are, and how much room there is, without starting flatpak and df: the same as they say?)
const HOME = process.env.HOME, FP = HOME + "/.local/share/flatpak", nums = (s) => s.trim().split(/\s+/).map(Number);
const same = async (id, when) => { const a = (await api["GET /native"]()).installed.join(" "), b = (await run("flatpak", ["list", "--user", "--app", "--columns=application"], 60000)).out.split("\n").map((x) => x.trim()).filter(Boolean).sort().join(" "); ok(a === b, `${id}: ${when}, the list of apps is the same as Flatpak's` + (a === b ? "" : ` (${a} | ${b})`)); };
// (df before and after: other programs write on this disk too, so the page's numbers are somewhere between the two)
const room = async () => { const df = async () => nums((await run("df", ["-B1", "--output=size,used,avail", HOME])).out.split("\n")[1]), a = await df(), s = await api["GET /storage"](), d = await df(), u = nums((await run("du", ["-sb", FP], 120000)).out)[0], near = (x, y) => Math.abs(x - y) < 3e7, among = (x, i) => x > Math.min(a[i], d[i]) - 3e7 && x < Math.max(a[i], d[i]) + 3e7; ok(among(s.total, 0) && among(s.used, 1) && among(s.free, 2) && near(s.apps, u) && !s.slow.length, "the storage page says the same as df and du (" + Math.round(u / 1e6) + " MB of apps)" + JSON.stringify([s.total, s.used, s.free, s.apps, s.slow, d, u])); };
let counted = false;
(async () => {
  const L = Object.entries(NX.apps).filter(([id, a]) => a.native && (!only.length || only.includes(id))).filter((x, i) => i % parts === part);
  for (const [id, a] of L) {
    const t0 = Date.now(), app = a.native.flatpak, wm = a.native.wm; await api["POST /native/install"]({ app });
    const done = await until(async () => { const r = await api["GET /native"](); const j = (r.jobs || {})[app] || {}; return (r.installed || []).includes(app) ? { ok: 1 } : j.state === "failed" ? j : null; }, 900);
    if (!ok(done && done.ok, `${id}: installs (${Math.round((Date.now() - t0) / 1000)} s) ${(done && done.msg) || ""}`)) continue;
    await same(id, "installed"); if (!counted) { counted = true; await room(); }
    if (wm === "xw-none") { await api["POST /native/uninstall"]({ app }); await run("flatpak", ["uninstall", "--user", "--unused", "-y", "--noninteractive"], 300000); await same(id, "removed"); continue; } // (no window of its own: it opens Windows programs, and windows-programs.cjs checks that)
    const t1 = Date.now(); await api["POST /native/open"]({ app, wm });
    if (id === "signal") { await until(async () => /Warning/.test((await run("wmctrl", ["-l"])).out), 40); await wait(1500); await run("xdotool", ["key", "alt+y"]); } if (id === "steam") { await until(async () => /Missing/.test((await run("wmctrl", ["-l"])).out), 40); await wait(1000); await run("xdotool", ["key", "Return"]); } // each app's own first question
    if (id === "chrome") { await until(async () => /Terms of Service/.test((await run("wmctrl", ["-l"])).out), 40); await wait(2500); await run("scrot", ["-o", "out/chrome-terms.png"]); await run("xdotool", ["key", "Return"]); }
    const seen = await until(async () => { const r = await api["POST /native/running"]({ apps: { [id]: wm } }); return r.running.includes(id) ? r : null; }, id === "steam" ? 180 : 75);
    await wait(5000); const raw = (await run("wmctrl", ["-lx"])).out.trim(); await run("scrot", ["-o", "out/" + id + ".png"]);
    const r2 = await api["POST /native/running"]({ apps: { [id]: wm } });
    ok(seen, `${id}: opens and the taskbar knows it (${Math.round((Date.now() - t1) / 1000) - 5} s)` + (seen && !r2.others.length ? "" : "\n     windows: " + raw.replace(/\n/g, "\n              ") + "\n     others: " + JSON.stringify(r2.others)));
    if (!seen && !raw) { const p = await run("timeout", ["120", "flatpak", "run", app], 130000); console.log("     says: " + (p.err + p.out).trim().split("\n").slice(-25).join("\n           ")); }
    await run("flatpak", ["kill", app]); await wait(1500); for (const o of (await run("wmctrl", ["-l"])).out.trim().split("\n")) if (o) await run("wmctrl", ["-i", "-c", o.split(" ")[0]]);
    await api["POST /native/uninstall"]({ app }); await run("flatpak", ["uninstall", "--user", "--unused", "-y", "--noninteractive"], 300000); await same(id, "removed");
  }
  console.log((await run("df", ["-h", "/"])).out.trim().split("\n").pop()); process.exit(bad() ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack); process.exit(1); });
