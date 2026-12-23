// Family (4.9.9): websites while a child's account is signed in.
// - The rules (SafeSearch on Google and Bing, YouTube's Restricted Mode, grown-up sites, sites a grown-up
//   blocked) go to the web windows' add-on in Nebulux OS's own browser, and to a small add-on that app windows and the
//   Google window load while it's on.
// - On the 4.9.9 USB the whole computer also looks up websites through a family-safe address book (Cloudflare for
//   Families: 1.1.1.3), so grown-up and harmful sites don't open in any app. Older USBs don't have that root script.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFile } = require("child_process");

const BLOCKED = "http://127.0.0.1:7777/blocked.html";
// words that only grown-up sites have in their names (kept short: "sex" alone would catch Essex and Sussex)
const ADULT = "porn|xxx|xvideo|xnxx|xhamster|hentai|redtube|youporn|onlyfans|chaturbate|brazzers|rule34|stripchat|livejasmin|spankbang|nsfw|camsoda|bongacams|nhentai|erome|motherless|fapello|sexcam|playboy";
const FRAMES = ["main_frame", "sub_frame"];
function rules({ yt, block }) {
  const R = []; let id = 900; const add = (priority, action, condition) => R.push({ id: id++, priority, action, condition });
  const redirect = (k, v) => ({ type: "redirect", redirect: { transform: { queryTransform: { addOrReplaceParams: [{ key: k, value: v }] } } } });
  // searches: a search that already has the safe setting is let through, any other gets it added
  // (the web windows' frame rule, number 1, has priority 100 so these allow rules never stop it letting sites show in windows)
  add(30, { type: "allow" }, { regexFilter: "^https?://(www\\.)?google\\.[a-z.]{2,8}/search\\?(.*&)?safe=active", resourceTypes: FRAMES });
  add(20, redirect("safe", "active"), { regexFilter: "^https?://(www\\.)?google\\.[a-z.]{2,8}/search\\?", resourceTypes: FRAMES });
  add(30, { type: "allow" }, { regexFilter: "^https?://(www\\.)?bing\\.com/(images/|videos/)?search\\?(.*&)?adlt=strict", resourceTypes: FRAMES });
  add(20, redirect("adlt", "strict"), { regexFilter: "^https?://(www\\.)?bing\\.com/(images/|videos/)?search\\?", resourceTypes: FRAMES });
  // Nebulux OS searches with Google, so the search site the browser engine came with doesn't open for a child at all
  // (owner 2026-12-23: no DuckDuckGo in Nebulux OS). Its subdomains are covered too.
  add(40, { type: "redirect", redirect: { url: BLOCKED } }, { requestDomains: ["duckduckgo.com"], resourceTypes: FRAMES });
  // grown-up sites
  // six words to a rule: the browser refuses a longer one (its 2 KB limit for a compiled pattern), and one refused rule
  // would stop the whole set going in. The word only counts in the site name, never in the rest of the address.
  const words = ADULT.split("|");
  for (let i = 0; i < words.length; i += 6) add(40, { type: "redirect", redirect: { url: BLOCKED } }, { regexFilter: "^https?://[^/?#]*(" + words.slice(i, i + 6).join("|") + ")", resourceTypes: FRAMES });
  // YouTube's Restricted Mode (YouTube reads this from every request)
  if (yt) add(10, { type: "modifyHeaders", requestHeaders: [{ header: "YouTube-Restrict", operation: "set", value: "Strict" }] }, { requestDomains: ["youtube.com", "youtubei.googleapis.com", "youtube.googleapis.com", "youtube-nocookie.com"], resourceTypes: ["main_frame", "sub_frame", "xmlhttprequest", "script", "media", "other"] });
  // the sites a grown-up blocked
  const B = (block || []).filter((s) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)).slice(0, 300);
  if (B.length) add(50, { type: "redirect", redirect: { url: BLOCKED } }, { requestDomains: B, resourceTypes: FRAMES });
  return R;
}

module.exports = function family({ api, FAKE }) {
  const SCRIPT = "/usr/local/sbin/nebulux-family", CONF = "/etc/NetworkManager/conf.d/90-nebulux-family.conf";
  const EXT = path.join(os.tmpdir(), "nebulux-family-ext");
  let fakeDns = false, on = false;
  const run = (arg) => new Promise((res, rej) => execFile("sudo", ["-n", SCRIPT, arg], { timeout: 30000 }, (e, out, err) => (e ? rej(new Error(String(err || e.message).trim().split("\n").pop() || "It didn't work.")) : res(String(out)))));
  const hasDns = () => FAKE || fs.existsSync(SCRIPT);
  const dnsOn = () => (FAKE ? fakeDns : fs.existsSync(CONF));
  const dns = async (want) => { if (!hasDns()) return false; if (FAKE) { fakeDns = want; return want; } if (dnsOn() !== want) await run(want ? "on" : "off"); return dnsOn(); };

  // the add-on app windows and the Google window load while a child is signed in
  const writeExt = (R) => {
    fs.rmSync(EXT, { recursive: true, force: true }); fs.mkdirSync(EXT, { recursive: true });
    fs.writeFileSync(path.join(EXT, "manifest.json"), JSON.stringify({ manifest_version: 3, name: "Nebulux OS Family", version: "1.0", description: "Safe searches and blocked websites for a child's account.", permissions: ["declarativeNetRequest"], host_permissions: ["<all_urls>"], declarative_net_request: { rule_resources: [{ id: "family", enabled: true, path: "rules.json" }] } }, null, 1));
    fs.writeFileSync(path.join(EXT, "rules.json"), JSON.stringify(R));
  };
  // more.js asks this when it opens an app window or the Google window
  api.familyExt = () => (on && fs.existsSync(path.join(EXT, "manifest.json")) ? EXT : null);

  // { on, yt, block } from the page when someone signs in
  api["POST /family/web"] = async (b) => {
    on = !!b.on; const R = on ? rules({ yt: b.yt !== false, block: Array.isArray(b.block) ? b.block.map(String) : [] }) : [];
    try { if (on) writeExt(R); else fs.rmSync(EXT, { recursive: true, force: true }); } catch (e) { /* app windows just go without it */ }
    let d = false, err = ""; try { d = await dns(on); } catch (e) { err = e.message; }
    return { on, rules: R, dns: d, dnsAvailable: hasDns(), error: err };
  };
  api["GET /family/web"] = async () => ({ on, dns: hasDns() && dnsOn(), dnsAvailable: hasDns() });
  // on a fresh start nobody is signed in yet: the computer-wide filter starts off
  if (!FAKE && fs.existsSync(CONF) && fs.existsSync(SCRIPT)) run("off").catch(() => {});

  // the boot test's virtual computer: the filter turns on and off, and the rules are well formed
  api["POST /family/selftest"] = async () => {
    const R = rules({ yt: true, block: ["example.com"] }); if (R.length !== 11 || new Set(R.map((r) => r.id)).size !== R.length || R.some((r) => (r.condition.regexFilter || "").length > 900)) return "rules-bad " + R.length; // 5.0.9: 11 since DuckDuckGo just does not open for a child (it had 2 SafeSearch rules, now 1 block rule); 4.9.9: the grown-up word list is 4 short rules (one long one was too big for the browser)
    if (!fs.existsSync(SCRIPT)) return "missing";
    try { await run("on"); const a = fs.existsSync(CONF) && /1\.1\.1\.3/.test(fs.readFileSync(CONF, "utf8")); await run("off"); return a && !fs.existsSync(CONF) ? "on-off" : "odd"; } catch (e) { return "error " + e.message.slice(0, 60); }
  };
};
module.exports.rules = rules;
