// Nebulux OS 4.10.0: Voice typing (Nebulux + H). Speech becomes text on this computer, with no internet: a small open
// speech engine (Vosk, Apache 2.0) and its English model come with the USB in /opt/nebulux-voice. The microphone is read
// with parec, a short Python program (plain ctypes, nothing else to install) turns it into words, and the page types them.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { spawn } = require("child_process");
const DIR = "/opt/nebulux-voice", LIB = DIR + "/libvosk.so", MODEL = DIR + "/model";
const PY = String.raw`
import ctypes, json, sys, wave, audioop
lib = ctypes.CDLL(sys.argv[1])
lib.vosk_set_log_level(-1)
lib.vosk_model_new.restype = ctypes.c_void_p; lib.vosk_model_new.argtypes = [ctypes.c_char_p]
lib.vosk_recognizer_new.restype = ctypes.c_void_p; lib.vosk_recognizer_new.argtypes = [ctypes.c_void_p, ctypes.c_float]
lib.vosk_recognizer_accept_waveform.restype = ctypes.c_int; lib.vosk_recognizer_accept_waveform.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
for f in ("vosk_recognizer_result", "vosk_recognizer_partial_result", "vosk_recognizer_final_result"):
    getattr(lib, f).restype = ctypes.c_char_p; getattr(lib, f).argtypes = [ctypes.c_void_p]
model = lib.vosk_model_new(sys.argv[2].encode())
if not model:
    print(json.dumps({"error": "model"}), flush=True); sys.exit(2)
rec = lib.vosk_recognizer_new(model, 16000.0)
def say(raw, key):
    t = json.loads(raw.decode("utf-8", "replace")).get(key, "")
    print(json.dumps({key: t}), flush=True)
print(json.dumps({"ready": True}), flush=True)
if len(sys.argv) > 3:
    w = wave.open(sys.argv[3], "rb"); data = w.readframes(w.getnframes())
    if w.getsampwidth() != 2: data = audioop.lin2lin(data, w.getsampwidth(), 2)
    if w.getnchannels() == 2: data = audioop.tomono(data, 2, .5, .5)
    if w.getframerate() != 16000: data = audioop.ratecv(data, 2, 1, w.getframerate(), 16000, None)[0]
    src = [data[i:i + 8000] for i in range(0, len(data), 8000)]
else:
    src = iter(lambda: sys.stdin.buffer.read(3200), b"")
last = ""
for chunk in src:
    if lib.vosk_recognizer_accept_waveform(rec, chunk, len(chunk)):
        say(lib.vosk_recognizer_result(rec), "text"); last = ""
    else:
        p = json.loads(lib.vosk_recognizer_partial_result(rec).decode("utf-8", "replace")).get("partial", "")
        if p != last: last = p; print(json.dumps({"partial": p}), flush=True)
say(lib.vosk_recognizer_final_result(rec), "text")
`;

// Live captions (4.10.1) use the same engine on the sound the computer plays (the speakers' "monitor"), not the microphone.
// Swear words are hidden as *** by default in both, like on other computers (kids use Nebulux OS too).
const BAD = /\b(f+u+c+k\w*|sh+i+t+\w*|bitch\w*|bastard\w*|asshole\w*|dick(head)?s?|cunt\w*|motherf\w*|bullshit|piss(ed)?|crap|damn\w*|slut\w*|whore\w*|wank\w*|twat\w*|prick\w*|nigg\w*|fag\w*|retard\w*)\b/gi;
const clean = (t) => t.replace(BAD, (w) => w.charAt(0) + "*".repeat(Math.max(2, w.length - 1)));

module.exports = function ({ api, run, FAKE, event }) {
  const has = () => FAKE || (fs.existsSync(LIB) && fs.existsSync(MODEL));
  const pyFile = () => { const f = path.join(os.tmpdir(), "nebulux-voicetype.py"); fs.writeFileSync(f, PY); return f; };
  const S = { vt: null, cap: null, va: null }; const NAME = { vt: "Voice typing", cap: "Live captions", va: "Voice access" }; let typing = Promise.resolve();
  const stop = (k) => { const c = S[k]; if (!c) return; S[k] = null; for (const p of [c.mic, c.py]) try { p.kill("SIGTERM"); } catch (e) { /* gone */ } clearTimeout(c.quiet); clearTimeout(c.fakeT); event({ [k]: { on: false } }); };
  // (tests) "start over" stops voice typing, Live captions and voice access, so a test run that stopped partway can't leave one listening
  if (FAKE) { const was = api["POST /fake/reset"]; api["POST /fake/reset"] = async (b) => { const r = was ? await was(b) : { ok: true }; for (const k of Object.keys(S)) stop(k); return r; }; }
  // turns the engine's lower-case words into a sentence: a capital at the start, and "period", "comma"... as marks
  const shape = (t, first, words, tidy) => {
    t = String(t || "").trim(); if (!t) return "";
    if (words) t = t.replace(/\b(full stop|period)\b/g, ".").replace(/\bcomma\b/g, ",").replace(/\bquestion mark\b/g, "?").replace(/\bexclamation (mark|point)\b/g, "!").replace(/\b(new line|next line)\b/g, "\n").replace(/\b(new paragraph)\b/g, "\n\n");
    t = t.replace(/\s+([.,?!])/g, "$1").replace(/\bi\b/g, "I").replace(/\bi'(m|ll|ve|d)\b/g, "I'$1");
    t = t.replace(/([.?!]\s+|\n\s*)([a-z])/g, (m, a, b) => a + b.toUpperCase());
    if (first) t = t.charAt(0).toUpperCase() + t.slice(1);
    return tidy === false ? t : clean(t);
  };
  // one listening session: k is "vt" (voice typing, the microphone) or "cap" (Live captions, what the computer plays)
  function start(k, tidy) {
    if (!has()) throw new Error(NAME[k] + " comes with the Nebulux OS 4.10.0 USB. Make a new USB to use it.");
    if (S[k]) return { on: true };
    if (FAKE && k === "va") { S[k] = { mic: { kill() {} }, py: { kill() {} } }; setTimeout(() => S[k] && event({ va: { on: true } }), 50); return { on: true }; } // (the tests say the words with /fake/va)
    if (FAKE) {
      // a pretend voice for the tests: sentences arrive word by word
      const said0 = k === "vt" ? "hello from voice typing period this is a test comma it works" : "welcome back to the show | today we talk about the moon | what the shit is that | it is made of rock and dust";
      const words = said0.split(" "); let i = 0, said = "", first = true;
      const c = S[k] = { mic: { kill() {} }, py: { kill() {} } };
      const step = () => { if (S[k] !== c) return; if (i < words.length) { const wd = words[i++]; if (wd !== "|") { said += (said ? " " : "") + wd; event({ [k]: { partial: k === "vt" ? said : shape(said, true, false, tidy) } }); }
        if (wd === "|" || (k === "vt" && /period|comma$/.test(wd)) || i === words.length) { event({ [k]: { text: k === "vt" ? shape(said, first, true, tidy) : shape(said, true, false, tidy), first } }); first = false; said = ""; } c.fakeT = setTimeout(step, k === "vt" ? 120 : 160); } };
      c.fakeT = setTimeout(() => { event({ [k]: { on: true } }); step(); }, 100);
      return { on: true };
    }
    const mic = spawn("parec", [...(k === "cap" ? ["-d", "@DEFAULT_MONITOR@"] : []), "--format=s16le", "--rate=16000", "--channels=1", "--raw", "--latency-msec=100"], { stdio: ["ignore", "pipe", "ignore"] });
    const py = spawn("python3", [pyFile(), LIB, MODEL], { stdio: ["pipe", "pipe", "ignore"] });
    mic.stdout.pipe(py.stdin); py.stdin.on("error", () => {}); mic.on("error", () => stop(k)); py.on("error", () => stop(k));
    const c = S[k] = { mic, py, first: true }; let buf = "";
    // voice typing: ten quiet seconds with nothing said turn it off, like the voice typing bar on other computers
    const quiet = () => { if (k !== "vt") return; clearTimeout(c.quiet); c.quiet = setTimeout(() => { if (S[k] === c) stop(k); }, 10000); }; quiet();
    py.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); let o; try { o = JSON.parse(line); } catch (e) { continue; } if (S[k] !== c) return;
      if (o.ready) event({ [k]: { on: true } });
      else if (o.error) { event({ [k]: { error: NAME[k] + " couldn't start its speech model." } }); stop(k); }
      else if (k === "va") { if (o.partial != null) event({ va: { partial: o.partial } }); else if (o.text) event({ va: { text: o.text } }); }
      else if (o.partial) { quiet(); event({ [k]: { partial: k === "vt" ? o.partial : shape(o.partial, true, false, tidy) } }); }
      else if (o.text) { quiet(); event({ [k]: { text: shape(o.text, k === "vt" ? c.first : true, k === "vt", tidy), first: c.first } }); c.first = false; } } });
    py.on("exit", () => { if (S[k] === c) stop(k); });
    return { on: true };
  }
  api["GET /voicetype"] = async () => ({ has: has(), on: !!S.vt, captions: !!S.cap, access: !!S.va });
  api["POST /voicetype/start"] = async (b) => start("vt", !(b && b.clean === false));
  api["POST /voicetype/stop"] = async () => { stop("vt"); return { on: false }; };
  api["POST /captions/start"] = async (b) => start("cap", !(b && b.clean === false));
  api["POST /captions/stop"] = async () => { stop("cap"); return { on: false }; };
  // Voice access (4.10.1): the computer is used by voice. The page understands the words; keys and the mouse for the app in
  // front (Nebulux OS's own apps too, as real keys) go through xdotool. Only key names (and + between them) are taken.
  let vaSeq = Promise.resolve(); const vaLog = []; const vaRun = (args) => { if (FAKE) { vaLog.push(args.join(" ")); return Promise.resolve({ ok: true }); } const r = vaSeq.then(() => run("xdotool", args, 6000)); vaSeq = r.catch(() => {}); return r; };
  api["POST /voiceaccess/start"] = async () => start("va");
  api["POST /voiceaccess/stop"] = async () => { stop("va"); return { on: false }; };
  api["POST /voiceaccess/keys"] = async (b) => {
    const keys = (Array.isArray(b.keys) ? b.keys : [b.keys]).map(String).filter((x) => /^[A-Za-z0-9_]+(\+[A-Za-z0-9_]+)*$/.test(x)).slice(0, 20); if (!keys.length) throw new Error("That key isn't known.");
    const times = Math.max(1, Math.min(20, Math.round(+b.times) || 1)); const L = []; for (let i = 0; i < times; i++) L.push(...keys);
    return { ok: (await vaRun(["key", "--delay", "40", ...L])).ok };
  };
  api["POST /voiceaccess/mouse"] = async (b) => {
    const a = String(b.act || ""), n = (v) => Math.max(-2000, Math.min(2000, Math.round(+v) || 0));
    if (a === "move") return { ok: (await vaRun(["mousemove_relative", "--", String(n(b.dx)), String(n(b.dy))])).ok };
    if (a === "click" || a === "double" || a === "right" || a === "middle") return { ok: (await vaRun(["click", ...(a === "double" ? ["--repeat", "2"] : []), a === "right" ? "3" : a === "middle" ? "2" : "1"])).ok };
    if (a === "min") return { ok: (await vaRun(["getactivewindow", "windowminimize"])).ok }; // (a program in front: Nebulux OS's own windows are minimized by the page)
    if (a === "up" || a === "down") return { ok: (await vaRun(["click", "--repeat", String(Math.max(1, Math.min(30, Math.round(+b.times) || 5))), a === "up" ? "4" : "5"])).ok };
    throw new Error("That mouse action isn't known.");
  };
  if (FAKE) { api["POST /fake/va"] = async (b) => { if (b.partial != null) event({ va: { partial: String(b.partial) } }); if (b.text != null) event({ va: { text: String(b.text) } }); return { ok: !!S.va }; }; api["GET /fake/va-log"] = async () => ({ log: vaLog.splice(0) }); }
  // the words go to the app in front (a web app or a Windows program); the OS's own apps get them in the page
  api["POST /voicetype/type"] = async (b) => {
    const text = String(b.text || "").slice(0, 2000); if (!text) return { ok: true };
    if (FAKE) return { ok: true, typed: text };
    const r = typing.then(() => run("env", ["LC_ALL=C.UTF-8", "xdotool", "type", "--delay", "6", "--", text], 15000)); typing = r.catch(() => {}); return { ok: (await r).ok };
  };
  // the boot test: the computer's own voice says a sentence into a file, and voice typing has to hear it
  api["POST /voicetype/selftest"] = async () => {
    if (!has()) return { result: "missing" };
    const wav = path.join(os.tmpdir(), "nebulux-vt-test.wav");
    const s = await run("espeak-ng", ["-v", "en-us", "-s", "130", "-w", wav, "one, two, three, four, five, six, seven, eight, nine, ten"], 20000); if (!s.ok) return { result: "no-voice" };
    const r = await run("python3", [pyFile(), LIB, MODEL, wav], 90000); let text = "";
    for (const l of (r.out || "").split("\n")) { try { const o = JSON.parse(l); if (o.text) text += " " + o.text; } catch (e) { /* not a line */ } }
    // (counting: the small offline model hears numbers best in the computer voice, which it misheard as other words in 4.10.0)
    const heard = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].filter((w) => new RegExp("\\b" + w + "\\b").test(text)).length;
    return { result: heard >= 4 ? "ok" : "heard-" + heard + " " + text.trim().slice(0, 60).replace(/\s+/g, "_"), text: text.trim() };
  };
};
