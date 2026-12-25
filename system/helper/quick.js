// Nebulux OS system helper, 5.1: looking at the windows and changing them, over the direct link to the display (xlink.js).
// Four small programs did that before (wmctrl, xdotool, xprop and xwininfo), and each look started one or more of them: about 60 a
// minute while nothing happened, and 20 to open one website. That takes a hundredth of a second each on a fast computer, but whole
// seconds on a busy one. And when one of them didn't answer in time it looked as if no window was in front, so the desktop was put
// in front of a website that was just opening.
// It takes the same words and gives the same answers as those programs, so everything else stays the way it was.
// null: this can't be done here, so the program itself is started, as before.
"use strict";
const mono = require("./mono.js");
const FIXED = { WM_CLIENT_MACHINE: 36, WM_NAME: 39, WM_CLASS: 67, WM_TRANSIENT_FOR: 68 };
// what xprop calls the things that are asked for, and how it prints them
const KIND = { _NET_CLIENT_LIST_STACKING: "WINDOW", _NET_ACTIVE_WINDOW: "WINDOW", WM_TRANSIENT_FOR: "WINDOW", _NET_CURRENT_DESKTOP: "CARDINAL", _NET_FRAME_EXTENTS: "CARDINAL", _GTK_FRAME_EXTENTS: "CARDINAL", _NET_WM_USER_TIME: "CARDINAL", _NET_WM_STATE: "ATOM", WM_CLASS: "STRING" };
const STATES = ["HIDDEN", "MAXIMIZED_VERT", "MAXIMIZED_HORZ", "FULLSCREEN", "ABOVE", "BELOW", "SKIP_TASKBAR", "SKIP_PAGER", "STICKY", "SHADED", "MODAL", "DEMANDS_ATTENTION", "FOCUSED"].map((s) => "_NET_WM_STATE_" + s);
// the names this needs from the display (xlink.js asks for them when it starts)
const NAMES = ["_NET_WM_DESKTOP", "_NET_WM_NAME", "_NET_CURRENT_DESKTOP", "_NET_NUMBER_OF_DESKTOPS", "_NET_CLOSE_WINDOW", "_GTK_FRAME_EXTENTS", "WM_CHANGE_STATE", "CLIPBOARD", "COMPOUND_TEXT", ...STATES];

// the title of an old program (COMPOUND_TEXT): letters as they are, parts in UTF-8 too, and "?" for each sign of another old set
const compound = (b) => { let s = "", i = 0, g0 = 1, g1 = 1; while (i < b.length) { const c = b[i];
  if (c !== 27) { const n = c > 160 ? g1 : c > 32 && c < 127 ? g0 : 1; s += n > 1 ? "?" : String.fromCharCode(c); i += n; continue; }
  let j = i + 1; while (b[j] > 31 && b[j] < 48) j++; const how = b.toString("latin1", i + 1, j), end = j + 1;
  if (how === "%" && b[j] === 71) { let e = b.indexOf("\x1b%@", end, "latin1"); if (e < 0) e = b.length; s += b.toString("utf8", end, e); i = e + 3; }
  else if (how === "%/") { s += "?"; i = end + 2 + ((b[end] & 127) << 7) + (b[end + 1] & 127); }
  else { if (how[0] === "$") { if (/[)-]/.test(how)) g1 = 2; else g0 = 2; } else if (how === "(") g0 = 1; else if (how === ")" || how === "-") g1 = 1; i = end; } } return s; };

module.exports = (link) => {
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), said = (out) => ({ ok: true, out, err: "" }), GONE = { ok: false, out: "", err: "BadWindow" };
  const idOf = (s) => { const n = /^(0x[0-9a-f]+|\d+)$/i.test(String(s)) ? Number(s) : 0; return n > 0 && n < 4294967296 ? n : 0; }, whole = (L) => L.every((n) => Number.isFinite(n));
  const text = (p) => (!p || !p.b ? "" : p.t && p.t === link.atom("COMPOUND_TEXT") ? compound(p.b) : p.b.toString(p.t === 31 ? "latin1" : "utf8")), atom = (x, n) => FIXED[n] || x.A[n] || 0;
  // no answer in time: then nothing is known, and the program itself has to say it
  const sure = (v) => { if (v === false) throw new Error("no answer"); return v; };
  // the way wmctrl -lx says it: number, desktop, class, computer, title
  const windows = async (x) => {
    const L = sure(await x.get(x.root(), x.A._NET_CLIENT_LIST, 1024)), out = await Promise.all(((L && L.n) || []).map(async (id) => {
      const [cls, desk, name, old, host] = (await Promise.all([x.get(id, 67, 128), x.get(id, x.A._NET_WM_DESKTOP, 1), x.get(id, x.A._NET_WM_NAME, 512), x.get(id, 39, 512), x.get(id, 36, 64)])).map(sure);
      if (!cls && !desk && !name && !old) return ""; // (it's gone already)
      const d = desk && desk.n ? desk.n[0] | 0 : 0, one = (p) => text(p).replace(/\0+$/, "").replace(/[\r\n\0]+/g, " ") || "N/A";
      return "0x" + id.toString(16).padStart(8, "0") + " " + String(d).padStart(2) + " " + (cls ? text(cls).replace(/\0$/, "").replace("\0", ".") : "N/A") + "  " + one(host) + " " + one(name || old);
    }));
    return said(out.filter(Boolean).join("\n") + "\n");
  };
  // xdotool search: every window whose class or name fits, also the ones the window manager doesn't know
  const search = async (x, a) => {
    let seen = false, what = 0, re = null; for (let i = 0; i < a.length; i++) { if (a[i] === "--onlyvisible") seen = true; else if (!what && (a[i] === "--class" || a[i] === "--name") && i + 1 < a.length) { what = a[i] === "--class" ? 67 : 39; re = new RegExp(a[++i], "i"); } else return null; } if (!what) return null;
    const under = async (id) => {
      const L = sure(await x.kids(id)) || [], fits = await Promise.all(L.map(async (k) => { const p = sure(await x.get(k, what, 256)); return !!p && re.test(what === 67 ? text(p).split("\0")[1] || "" : text(p)) && (!seen || sure(await x.seen(k)) === 1); }));
      return L.filter((k, i) => fits[i]).concat(...(await Promise.all(L.map(under)))); };
    const all = await under(x.root()); return { ok: all.length > 0, out: all.map((id) => id + "\n").join(""), err: "" };
  };
  // to the desktop the window is on, when that's another one
  const toDesk = async (x, id) => { const [d, c] = await Promise.all([x.get(id, x.A._NET_WM_DESKTOP, 1), x.get(x.root(), x.A._NET_CURRENT_DESKTOP, 1)]); if (d && c && d.n && c.n && d.n[0] !== c.n[0] && d.n[0] < 64) x.tell(x.root(), x.A._NET_CURRENT_DESKTOP, [d.n[0], 0, 0, 0, 0]); };
  const front = async (x) => { const p = sure(await x.get(x.root(), x.A._NET_ACTIVE_WINDOW, 1)); return p && p.n ? p.n[0] : 0; };
  // done, as soon as the display did it (a window that's gone says so)
  const done = async (x, id) => (sure(await x.size(id)) ? said("") : GONE);

  const wmctrl = async (x, a) => {
    const A = x.A; if (a.length === 1 && a[0] === "-lx") return windows(x);
    if (a.length === 2 && (a[0] === "-s" || a[0] === "-n") && /^\d{1,2}$/.test(a[1])) { x.tell(x.root(), a[0] === "-s" ? A._NET_CURRENT_DESKTOP : A._NET_NUMBER_OF_DESKTOPS, [+a[1], 0, 0, 0, 0]); return done(x, x.root()); }
    const id = a[0] === "-i" ? idOf(a[2]) : 0; if (!id) return null;
    if (a[1] === "-a" && a.length === 3) { await toDesk(x, id); x.tell(id, A._NET_ACTIVE_WINDOW, [0, 0, 0, 0, 0]); x.raise(id); x.map(id); return done(x, id); }
    if (a[1] === "-c" && a.length === 3) { x.tell(id, A._NET_CLOSE_WINDOW, [0, 0, 0, 0, 0]); return done(x, id); }
    if (a[1] !== "-r" || a.length !== 5) return null;
    if (a[3] === "-b") { const m = /^(add|remove|toggle),([a-z_]+)(?:,([a-z_]+))?$/.exec(a[4]), one = m && A["_NET_WM_STATE_" + m[2].toUpperCase()], two = m && m[3] ? A["_NET_WM_STATE_" + m[3].toUpperCase()] : 0; if (!one || two === undefined) return null; x.tell(id, A._NET_WM_STATE, [{ remove: 0, add: 1, toggle: 2 }[m[1]], one, two, 0, 0]); return done(x, id); }
    if (a[3] === "-e") { const n = a[4].split(",").map((v) => Math.round(Number(v))); if (n.length !== 5 || !whole(n)) return null; x.tell(id, A._NET_MOVERESIZE_WINDOW, [n[0] | (n[1] !== -1 ? 256 : 0) | (n[2] !== -1 ? 512 : 0) | (n[3] !== -1 ? 1024 : 0) | (n[4] !== -1 ? 2048 : 0), n[1], n[2], n[3], n[4]]); return done(x, id); } // (-1: that one stays)
    return null;
  };
  const xdotool = async (x, a, ms) => {
    const A = x.A; if (a[0] === "getactivewindow" && a.length === 1) { const id = await front(x); return id ? said(id + "\n") : { ok: false, out: "", err: "" }; }
    if (a[0] === "search") return search(x, a.slice(1));
    if (a[0] === "windowactivate") { const sync = a[1] === "--sync", id = idOf(a[sync ? 2 : 1]); if (!id || a.length !== (sync ? 3 : 2)) return null;
      await toDesk(x, id); x.tell(id, A._NET_ACTIVE_WINDOW, [2, 0, 0, 0, 0]); const r = await done(x, id); if (!sync || !r.ok) return r;
      for (const end = mono() + (ms || 4000); mono() < end; await wait(12)) { if ((await front(x)) === id) return r; if (!sure(await x.size(id))) return GONE; } return { ok: false, out: "", err: "", lost: true }; }
    const id = idOf(a[1]); if (!id) return null;
    if (a[0] === "windowmove" && a.length === 4) { const n = [Number(a[2]), Number(a[3])]; if (!whole(n)) return null; x.move(id, n[0], n[1]); return done(x, id); }
    if (a.length !== 2) return null;
    if (a[0] === "windowraise") x.raise(id); else if (a[0] === "windowfocus") x.focus(id); else if (a[0] === "windowminimize") x.tell(id, A.WM_CHANGE_STATE, [3, 0, 0, 0, 0]); else return null; return done(x, id);
  };
  const xprop = async (x, a) => {
    const root = a[0] === "-root", id = root ? x.root() : a[0] === "-id" ? idOf(a[1]) : 0, names = a.slice(root ? 1 : 2); if (!id || !names.length) return null;
    if (names[0] === "-remove") { const p = names.length === 2 && atom(x, names[1]); if (!p) return null; x.drop(id, p); return done(x, id); }
    if (names.some((n) => !KIND[n] || !atom(x, n))) return null; const P = (await Promise.all(names.map((n) => x.get(id, atom(x, n), 1024)))).map(sure); if (!root && !P.some(Boolean) && !sure(await x.size(id))) return GONE;
    const state = (n) => STATES.find((s) => x.A[s] === n) || "atom" + n;
    return said(names.map((n, i) => { const p = P[i], k = KIND[n]; if (!p) return n + ":  not found."; if (k === "STRING") return n + "(STRING) = " + text(p).replace(/\0$/, "").split("\0").map((s) => '"' + s + '"').join(", "); if (!p.n) return n + ":  not found.";
      return k === "WINDOW" ? n + "(WINDOW): window id # " + p.n.map((v) => "0x" + v.toString(16)).join(", ") : n + "(" + k + ") = " + p.n.map((v) => (k === "ATOM" ? state(v) : v)).join(", "); }).join("\n") + "\n");
  };
  const xwininfo = async (x, a) => {
    const id = a.length === 2 && a[0] === "-id" ? idOf(a[1]) : 0; if (!id) return null; const [s, p] = (await Promise.all([x.size(id), x.at(id)])).map(sure); if (!s || !p) return GONE;
    return said("\n  Absolute upper-left X:  " + (p[0] - s[2]) + "\n  Absolute upper-left Y:  " + (p[1] - s[2]) + "\n  Width: " + s[0] + "\n  Height: " + s[1] + "\n");
  };
  const DO = { wmctrl, xdotool, xprop, xwininfo };
  return async (cmd, args, ms) => {
    const x = DO[cmd] && link && link.raw(); if (!x) return null;
    try { const r = await DO[cmd](x, (args || []).map(String), ms); if (r && !link.raw()) return null; /* (the link was cut meanwhile) */ if (r && process.env.NX_TRACE === "2") console.log(Date.now() % 1e6, "link", cmd, (args || []).join(" ").slice(0, 160)); return r; } catch (e) { return null; }
  };
};
module.exports.NAMES = NAMES; module.exports.compound = compound;
