// Nebulux OS system helper: Phone Share (4.9.1). Sends files between this computer and a phone on the same network.
// A tiny web page is served on the home network, only while the app is open, behind a random key that is in the QR code.
//   POST /share/start      opens it -> { on, url, name }
//   POST /share/files      { paths: [...] } the files the phone can take
//   GET  /share            what came in, and who is connected (the app asks every two seconds; after a minute without that it closes)
//   POST /share/stop       closes it
//   POST /share/phone      { allow: true | false } lets a phone be the touchpad and keyboard (phone.js), { drop: true } ends that
//   POST /share/slide      { slide: { n, of, notes, next } | null } what the phone shows while slides are on
"use strict";
const mono = require("./mono.js");
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http"), crypto = require("crypto");

module.exports = function share({ api, FAKE, HOME, safe, act, event }) {
  const pad = require("./phone.js")({ act, event }); let srv = null, key = "", port = 0, give = [], got = [], texts = [], seen = 0, phone = 0, going = 0, timer = null, want = ""; const wrong = new Map(); // how often each device guessed the key wrong (20 and it's shut out)
  const MAX = 8e9, DIR = () => path.join(HOME, "Downloads");
  // the address other devices on the network can reach (cable and Wi-Fi first, never virtual ones)
  const address = () => { if (FAKE) return "127.0.0.1"; const L = []; for (const [n, A] of Object.entries(os.networkInterfaces())) for (const a of A || []) if (a.family === "IPv4" && !a.internal && !/^169\.254\./.test(a.address) && !/^(docker|veth|br-|virbr|tun|tap|wg|tailscale)/.test(n)) L.push([/^(wl|en|eth)/.test(n) ? 0 : 1, a.address]); L.sort((a, b) => a[0] - b[0]); return L.length ? L[0][1] : ""; };
  const E = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const size = (n) => (n < 1000 ? n + " B" : n < 1e6 ? Math.round(n / 1e3) + " KB" : n < 1e9 ? (n / 1e6).toFixed(1) + " MB" : (n / 1e9).toFixed(2) + " GB");
  const clean = (n) => { n = path.basename(String(n || "").replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f<>:"|?*/\\]/g, " ").replace(/^\.+/, "").replace(/\s+/g, " ").trim(); if (!n) n = "From phone"; if (Buffer.byteLength(n) > 200) { const e = path.extname(n).slice(0, 12); n = n.slice(0, 90) + e; } return n; };
  const busy = new Set(); // (names of files that are arriving right now: two phones may send the same one at the same moment)
  const free = (name) => { const e = path.extname(name), b = name.slice(0, name.length - e.length); let p = path.join(DIR(), name), i = 2; while (busy.has(p) || fs.existsSync(p) || fs.existsSync(p + ".part")) p = path.join(DIR(), `${b} (${i++})${e}`); return p; };
  const CSS = "*{box-sizing:border-box}body{margin:0;font:17px system-ui,-apple-system,sans-serif;background:#120c24;color:#f5f3ff;min-height:100vh;padding:22px 18px 40px;background-image:radial-gradient(90% 50% at 50% 0,#4c1d95,#120c24)}main{max-width:520px;margin:auto}h1{font-size:24px;margin:6px 0 4px}p{color:#c4b5fd;margin:0 0 18px;line-height:1.45}h2{font-size:17px;margin:26px 0 10px}.b{display:block;width:100%;min-height:56px;border:0;border-radius:16px;background:#7c5cff;color:#fff;font:600 18px system-ui,sans-serif;text-align:center;padding:16px;text-decoration:none;cursor:pointer}.b.q{background:#ffffff1c}[hidden]{display:none!important}#tp{margin-top:12px}textarea{width:100%;min-height:84px;border-radius:14px;border:1px solid #ffffff2e;background:#ffffff12;color:#fff;font:17px system-ui,sans-serif;padding:12px;margin-bottom:10px}ul{list-style:none;margin:0;padding:0}li{background:#ffffff12;border-radius:14px;margin-bottom:8px;overflow:hidden}li a,li span{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:15px 16px;color:#fff;text-decoration:none;min-height:52px;word-break:break-word}small{color:#c4b5fd;flex:none}progress{width:100%;height:6px;accent-color:#a78bfa}";
  const page = () => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Phone Share</title><style>${CSS}</style></head><body><main><h1>Connected to your computer</h1><p>What you send goes to the Downloads folder on the computer, straight over your own network.</p><label class="b">Send photos or files<input id="f" type="file" multiple hidden></label><ul id="up" style="margin-top:12px"></ul><a class="b q" id="tp" hidden>Touchpad and keyboard</a><h2>Send words or a link</h2><textarea id="t" placeholder="Type or paste here"></textarea><button class="b q" id="s">Send the words</button><h2>From the computer</h2><ul id="g"></ul></main><script>
const K=location.pathname.replace(/\\/$/,""),$=i=>document.getElementById(i);if(/^#[0-9a-f]{32}$/.test(location.hash)){$("tp").hidden=false;$("tp").href=K+"/pad"+location.hash}const row=(a,b)=>{const l=document.createElement("li"),s=document.createElement("span"),m=document.createElement("small");s.textContent=a;m.textContent=b;s.appendChild(m);l.appendChild(s);$("up").prepend(l);return{l,m}};
let Q=Promise.resolve();$("f").onchange=e=>{for(const f of e.target.files){const r=row(f.name,"Waiting");Q=Q.then(()=>new Promise(d=>{const x=new XMLHttpRequest(),p=document.createElement("progress");p.max=1;p.value=0;r.l.appendChild(p);x.open("POST",K+"/up?name="+encodeURIComponent(f.name));x.upload.onprogress=v=>{if(v.total){p.value=v.loaded/v.total;r.m.textContent=Math.round(v.loaded/v.total*100)+"%"}};x.onload=()=>{p.remove();r.m.textContent=x.status===200?"Sent":(x.responseText||"It didn't work")};x.onerror=()=>{p.remove();r.m.textContent="It didn't go through"};x.onloadend=d;x.send(f)}))}e.target.value=""};
$("s").onclick=async()=>{const v=$("t").value;if(!v.trim())return;try{const r=await fetch(K+"/text",{method:"POST",body:v});if(!r.ok)throw 0;$("t").value="";row(v.slice(0,60),"Sent")}catch(e){row("The words","They didn't go through")}};
let last="";const look=async()=>{try{const L=await(await fetch(K+"/list")).json(),j=JSON.stringify(L);if(j!==last){last=j;$("g").innerHTML="";if(!L.length){const l=document.createElement("li"),s=document.createElement("span");s.textContent="Nothing yet. Pick files on the computer and they show up here.";l.appendChild(s);$("g").appendChild(l)}for(const f of L){const l=document.createElement("li"),a=document.createElement("a"),m=document.createElement("small");a.href=K+"/get/"+f.i+"/"+encodeURIComponent(f.name);a.download=f.name;a.textContent=f.name;m.textContent=f.size;a.appendChild(m);l.appendChild(a);$("g").appendChild(l)}}}catch(e){}};look();setInterval(look,3000);
</script></body></html>`;
  const HEAD = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store", "X-Frame-Options": "DENY" };
  const say = (res, code, text, type) => { res.writeHead(code, { ...HEAD, "Content-Type": type || "text/plain; charset=utf-8" }); res.end(text); };
  // is the right key in the address? (a device that keeps guessing is shut out)
  const right = (req, parts) => { const who = req.socket.remoteAddress || "", bad = wrong.get(who) || 0, a = Buffer.from(String(parts[0] || "").toLowerCase()), b = Buffer.from(key); if (key && bad < 20 && a.length === b.length && crypto.timingSafeEqual(a, b)) return true; if (parts.length && parts[0] !== "favicon.ico") wrong.set(who, bad + 1); return false; };
  function take(req, res) {
    let u, parts; try { u = new URL(req.url, "http://x"); parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch (e) { return say(res, 400, ""); }
    if (!right(req, parts)) return say(res, 404, "This link has ended. Open Phone Share on the computer and scan the new code.");
    phone = mono(); const what = parts[1] || "";
    if (req.method === "GET" && !what) return say(res, 200, page(), "text/html; charset=utf-8");
    if (req.method === "GET" && what === "pad") return say(res, 200, pad.page(), "text/html; charset=utf-8");
    if (req.method === "GET" && what === "list") return say(res, 200, JSON.stringify(give.map((g, i) => ({ i: g.id, name: g.name, size: size(g.size) }))), "application/json");
    if (req.method === "GET" && what === "get") {
      const g = give.find((x) => x.id === parts[2]); let st; try { st = g && fs.statSync(g.path); } catch (e) { st = null; } if (!st || !st.isFile()) return say(res, 404, "That file isn't there any more.");
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ""); let from = 0, to = st.size - 1; if (m && +m[1] < st.size) { from = +m[1]; if (m[2]) to = Math.min(to, +m[2]); }
      res.writeHead(m ? 206 : 200, { ...HEAD, "Content-Type": "application/octet-stream", "Accept-Ranges": "bytes", "Content-Length": Math.max(0, to - from + 1), ...(m ? { "Content-Range": `bytes ${from}-${to}/${st.size}` } : {}), "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(g.name) });
      if (!st.size) return res.end(); const s = fs.createReadStream(g.path, { start: from, end: to }); s.on("error", () => res.destroy()); s.on("end", () => { g.taken = Date.now(); }); res.on("close", () => s.destroy()); return s.pipe(res);
    }
    if (req.method === "POST" && what === "text") { const B = []; let n = 0; req.on("data", (d) => { n += d.length; if (n <= 2e5) B.push(d); }); return req.on("end", () => { if (n > 2e5) return say(res, 413, "That's too long."); const t = Buffer.concat(B).toString("utf8").trim(); if (t) texts.unshift({ id: crypto.randomBytes(4).toString("hex"), text: t, at: Date.now() }); texts = texts.slice(0, 50); say(res, 200, "ok"); }); }
    if (req.method === "POST" && what === "up") {
      const len = +req.headers["content-length"] || 0; if (len > MAX) return say(res, 413, "That file is too big."); try { fs.mkdirSync(DIR(), { recursive: true }); const s = fs.statfsSync(DIR()); if (len + 2e8 > s.bavail * s.bsize) return say(res, 507, "The computer's drive is full."); } catch (e) { /* can't tell */ }
      if (going >= 4) return say(res, 503, "Too many at once."); const to = free(clean(u.searchParams.get("name"))), w = fs.createWriteStream(to + ".part", { flags: "wx" }); let n = 0, over = false; going++; busy.add(to); w.on("close", () => busy.delete(to));
      const fail = (code, t) => { if (over) return; over = true; going--; w.destroy(); fs.unlink(to + ".part", () => {}); if (!res.headersSent) say(res, code, t); };
      w.on("error", () => fail(500, "It couldn't be saved.")); req.on("aborted", () => fail(400, "")); req.on("error", () => fail(400, "")); req.on("data", (d) => { n += d.length; phone = mono(); if (n > MAX) { req.destroy(); fail(413, "That file is too big."); } });
      w.on("finish", () => { if (over) return; if (len && n !== len) return fail(400, "It didn't all arrive."); over = true; going--; fs.rename(to + ".part", to, (er) => { if (er) return say(res, 500, "It couldn't be saved."); got.unshift({ name: path.basename(to), path: to, size: n, at: Date.now() }); got = got.slice(0, 200); say(res, 200, "ok"); }); });
      return req.pipe(w);
    }
    say(res, 404, "");
  }
  // the touchpad's connection
  const join = (req, sock) => { sock.on("error", () => {}); let parts = []; try { parts = new URL(req.url, "http://x").pathname.split("/").filter(Boolean); } catch (e) { return sock.destroy(); } if (!right(req, parts) || parts[1] !== "ws") return sock.destroy(); phone = mono(); pad.upgrade(req, sock); };
  const stop = () => { pad.stop(); if (timer) clearInterval(timer); timer = null; key = ""; give = []; if (srv) { const s = srv; srv = null; s.close(); if (s.closeAllConnections) setTimeout(() => s.closeAllConnections(), 300); } };
  const state = () => ({ on: !!srv, url: srv && address() ? `http://${address()}:${port}/${key}` : "", name: os.hostname(), secret: srv ? pad.secret() : "", ...pad.state(), phone: (!!phone && mono() - phone < 9000) || pad.state().pads.length > 0, busy: going, files: give.map((g) => ({ id: g.id, name: g.name, size: g.size, path: g.path, taken: !!g.taken })), got, texts });
  api["POST /share/start"] = async () => {
    seen = mono(); if (srv) return state(); if (!address()) throw new Error("This computer isn't on a network yet. Join your Wi-Fi first."); key = Array.from({ length: 8 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[crypto.randomInt(31)]).join(""); wrong.clear(); got = []; texts = []; phone = 0; want = key; pad.start();
    const s = http.createServer(take); s.on("upgrade", join); s.headersTimeout = 15000; s.requestTimeout = 0; s.maxConnections = 40; s.on("clientError", (e, so) => so.destroy());
    await new Promise((ok, no) => { const go = (p) => { s.once("error", (e) => (p ? go(0) : no(e))); s.listen(p, FAKE ? "127.0.0.1" : "0.0.0.0", () => { port = s.address().port; ok(); }); }; go(8420); }); srv = s; if (want !== key) { stop(); throw new Error("Closed."); }
    timer = setInterval(() => { if (mono() - seen > 60000 && !going) stop(); }, 5000); if (timer.unref) timer.unref(); return state();
  };
  api["GET /share"] = async () => { seen = mono(); return state(); };
  api["POST /share/files"] = async (b) => { const L = []; for (const p of (Array.isArray(b.paths) ? b.paths : []).slice(0, 100)) { const q = safe(p), st = fs.statSync(q); if (!st.isFile()) continue; const was = give.find((g) => g.path === q); L.push(was || { id: crypto.randomBytes(5).toString("hex"), name: path.basename(q), path: q, size: st.size }); } give = L; return state(); };
  api["POST /share/phone"] = async (b) => { if (b.drop) pad.drop(); else pad.allow(b.allow === true); return state(); };
  api["POST /share/slide"] = async (b) => { const s = b.slide, t = (v, n) => String(v || "").slice(0, n); pad.slide(s && +s.n > 0 ? { n: Math.round(+s.n), of: Math.round(+s.of) || 1, notes: t(s.notes, 4000), next: t(s.next, 120) } : null); return { ok: true }; };
  api["POST /share/stop"] = async () => { want = ""; stop(); return { on: false }; };
  return { stop };
};
