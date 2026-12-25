// The checks of drives-real.sh: somebody formats and names a USB drive, and at the same time the desktop looks at it (every few seconds on a real
// computer, all the time here) and opens it, as it did in one of 14 starts of the .iso: "The drive couldn't be renamed."
const { api, wait, ok, bad } = require("./real-helper.cjs"), dev = process.argv[2], N = +process.env.TIMES || 24;
(async () => {
  let stop = false, looks = 0, gone = 0, opens = 0, no = {}; const L = async () => (await api["GET /drives"]()).drives.find((x) => x.dev === dev);
  // the desktop: a drive that's there and has no folder is opened
  const desk = (async () => { while (!stop) { const d = await L().catch(() => null); looks++; if (!d) gone++; else if (!d.mount) { opens++; await api["POST /drives/mount"]({ dev }).catch((e) => { no[e.message.slice(0, 90)] = (no[e.message.slice(0, 90)] || 0) + 1; }); } await wait(15); } })();
  let named = 0, made = 0, opened = 0, right = 0; const said = {};
  for (let i = 0; i < N; i++) { const fs = ["exfat", "fat32", "ntfs"][i % 3], a = "MADE " + i, b = "NAME " + i;
    const f = await api["POST /drives/format"]({ dev, fs, name: a }).catch((e) => ({ error: e.message })); if (f.ok && f.label === a && f.mount) made++; else said["format: " + (f.error || JSON.stringify(f))] = 1; await wait(20 * (i % 7));
    const r = await api["POST /drives/rename"]({ dev, name: b }).catch((e) => ({ error: e.message })); if (r.ok) named++; else said["name: " + r.error] = (said["name: " + r.error] || 0) + 1; if (r.mount) opened++; const d = (await L().catch(() => null)) || {}; if (d.label === b) right++; }
  stop = true; await desk; console.log("     looked " + looks + " times, opened it " + opens + " times by itself" + (Object.keys(no).length ? " " + JSON.stringify(no) : ""));
  ok(made === N, "formatted " + made + " of " + N + " times, and opened with its new name"); ok(named === N && right === N, "named " + named + " of " + N + " times, and it had the new name " + right + " times" + (Object.keys(said).length ? " " + JSON.stringify(said) : "")); ok(opened === N, "and opened again " + opened + " times"); ok(gone === 0, "the drive never seemed unplugged meanwhile (" + gone + " times)"); ok(!Object.keys(no).length, "opening it at that moment waits, and works");
  // two things at once: they wait for each other
  const [f, r, m] = await Promise.all([api["POST /drives/format"]({ dev, fs: "exfat", name: "ONE" }), api["POST /drives/rename"]({ dev, name: "TWO" }), api["POST /drives/mount"]({ dev })].map((p) => p.catch((e) => ({ error: e.message })))); ok(f.ok && r.ok && m.mount && ((await L()) || {}).label === "TWO", "formatting, naming and opening asked for at once: one after another " + JSON.stringify([f, r, m]));
  console.log(bad() ? "FAIL " + bad() + " failed" : "all good"); process.exit(bad() ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack || e.message); process.exit(1); });
