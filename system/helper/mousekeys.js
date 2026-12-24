// Nebulux OS 4.10.1: Mouse keys. The number pad moves the pointer in every app (8 up, 2 down, 4 left, 6 right, the
// corners go slanted, 5 clicks), through the X keyboard's own AccessX control, set with xkbset.
"use strict";
module.exports = ({ api, run, FAKE }) => {
  let fake = false;
  // one change after another (5.1): on and off right after each other got mixed up, and the last one didn't always win
  let last = Promise.resolve(); const inTurn = (f) => (b) => (last = last.then(() => f(b), () => f(b)));
  api["GET /mousekeys"] = async () => {
    if (FAKE) return { available: true, on: fake };
    const r = await run("xkbset", ["q"], 4000); if (!r.ok) return { available: false, on: false };
    return { available: true, on: /Mouse-Keys = On/i.test(r.out) };
  };
  api["POST /mousekeys"] = inTurn(async (b) => {
    if (FAKE) { fake = !!b.on; return { ok: true, on: fake }; }
    const has = await run("xkbset", ["q"], 4000);
    if (!has.ok) throw new Error("Mouse keys come with the Nebulux OS 4.10.1 USB. Write the new Nebulux OS to your USB to get them.");
    // on: moving starts slow and speeds up while the key is held; "exp -m" keeps it on (it would turn off after a while)
    const r = b.on ? await run("xkbset", ["m"], 4000) : await run("xkbset", ["-m"], 4000);
    if (b.on) { await run("xkbset", ["exp", "-m"], 4000); await run("xkbset", ["ma", "60", "16", "40", "30", "0"], 4000); }
    if (!r.ok) throw new Error("Mouse keys couldn't be changed.");
    return { ok: true, on: !!b.on };
  });
  // Filter keys (4.10.1): a key counts only when held for a moment (slow keys), and a key pressed again right away is
  // ignored (bounce keys), for hands that shake or tap keys by mistake. Also AccessX, in every app.
  let fakeF = { on: false, hold: 500, bounce: true };
  api["GET /filterkeys"] = async () => {
    if (FAKE) return { available: true, ...fakeF };
    const r = await run("xkbset", ["q"], 4000); if (!r.ok) return { available: false, on: false };
    return { available: true, on: /Slow-Keys = On/i.test(r.out) || /Bounce-Keys = On/i.test(r.out) };
  };
  api["POST /filterkeys"] = inTurn(async (b) => {
    const on = !!b.on, hold = [0, 300, 500, 1000, 1500].includes(+b.hold) ? +b.hold : 500, bounce = b.bounce !== false;
    if (FAKE) { fakeF = { on, hold, bounce }; return { ok: true, ...fakeF }; }
    const has = await run("xkbset", ["q"], 4000);
    if (!has.ok) throw new Error("Filter keys come with the Nebulux OS 4.10.1 USB. Write the new Nebulux OS to your USB to get them.");
    let ok = true;
    if (on && hold) ok = (await run("xkbset", ["sl", String(hold)], 4000)).ok && ok; else ok = (await run("xkbset", ["-sl"], 4000)).ok && ok;
    if (on && bounce) ok = (await run("xkbset", ["bo", "500"], 4000)).ok && ok; else ok = (await run("xkbset", ["-bo"], 4000)).ok && ok;
    if (on) await run("xkbset", ["exp", "-sl", "-bo"], 4000); // (they would turn themselves off after a while)
    if (!ok) throw new Error("Filter keys couldn't be changed.");
    return { ok: true, on, hold, bounce };
  });
};
