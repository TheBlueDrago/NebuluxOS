// Nebulux OS helper: the microphone (Settings > System > Sound > Input, and the laptop's microphone key). Which microphone is used, how loud it
// records, and muting it. Uses PulseAudio/PipeWire through pactl, like the sound outputs.
"use strict";
module.exports = ({ api, run, FAKE }) => {
  const fake = { id: "src:mic", volume: 80, muted: false, usb: false };
  async function state() {
    if (FAKE) return { inputs: [{ id: "src:mic", label: "Microphone", active: fake.id === "src:mic" }].concat(fake.usb ? [{ id: "src:usb", label: "USB headset microphone", active: fake.id === "src:usb" }] : []), volume: fake.volume, muted: fake.muted };
    const L = await run("pactl", ["list", "sources"], 6000); if (L.lost) throw new Error("The sound didn't answer in time. Try again in a moment."); if (!L.ok) return { inputs: [], volume: 0, muted: false };
    const def = (await run("pactl", ["get-default-source"], 4000)).out.trim(), inputs = [];
    for (const blk of L.out.split(/\n(?=Source #)/)) {
      const n = (/\n\s*Name: (.+)/.exec(blk) || [])[1], d = (/\n\s*Description: (.+)/.exec(blk) || [])[1];
      if (!n || /\.monitor$/.test(n.trim()) || /Monitor of /i.test(d || "")) continue; // what the speakers play isn't a microphone
      inputs.push({ id: "src:" + n.trim(), label: (d || n).trim().replace(/^Built-in Audio /, ""), active: n.trim() === def });
    }
    const v = (await run("pactl", ["get-source-volume", "@DEFAULT_SOURCE@"], 4000)).out, m = (await run("pactl", ["get-source-mute", "@DEFAULT_SOURCE@"], 4000)).out;
    return { inputs: inputs.slice(0, 12), volume: +((/(\d+)%/.exec(v) || [])[1] || 0), muted: /yes/i.test(m) };
  }
  api["GET /mic"] = state;
  api["POST /mic"] = async (b) => {
    if (b.id != null) {
      const id = String(b.id); if (!(await state()).inputs.some((i) => i.id === id)) throw new Error("That microphone isn't there any more.");
      if (FAKE) fake.id = id; else { const r = await run("pactl", ["set-default-source", id.slice(4)], 4000); if (!r.ok) throw new Error("The microphone couldn't be switched."); }
    }
    if (b.volume != null) {
      const v = Math.round(+b.volume); if (!(v >= 0 && v <= 150)) throw new Error("The volume must be from 0 to 150.");
      if (FAKE) fake.volume = v; else { const r = await run("pactl", ["set-source-volume", "@DEFAULT_SOURCE@", v + "%"], 4000); if (!r.ok) throw new Error("The microphone volume couldn't be changed."); }
    }
    // (the laptop's microphone key sends { mute }, Settings sends { muted })
    const mute = b.muted != null ? !!b.muted : b.mute != null ? !!b.mute : null;
    if (mute != null) { if (FAKE) fake.muted = mute; else { const r = await run("pactl", ["set-source-mute", "@DEFAULT_SOURCE@", mute ? "1" : "0"], 4000); if (!r.ok) await run("amixer", ["-q", "sset", "Capture", mute ? "nocap" : "cap"], 4000); } }
    return Object.assign({ ok: true }, await state());
  };
  if (FAKE) api["POST /fake/mic"] = async (b) => { if ("usb" in b) fake.usb = !!b.usb; if (b.reset) Object.assign(fake, { id: "src:mic", volume: 80, muted: false, usb: false }); return state(); };
};
