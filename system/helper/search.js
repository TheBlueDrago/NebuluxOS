// Google is the search engine in every web window of Nebulux OS. The browser engine comes from Debian with another
// search engine chosen; a newly written USB has a rule for it (/etc/chromium/policies/managed/nebulux.json), but a USB that updated
// itself keeps its old system files, so the choice is also written into each browser profile before it opens.
"use strict";
const fs = require("fs"), path = require("path");
const GOOGLE = {
  short_name: "Google", keyword: "google.com", id: "2", prepopulate_id: 1, safe_for_autoreplace: true, is_active: 1, created_by_policy: 0,
  url: "{google:baseURL}search?q={searchTerms}&{google:RLZ}{google:originalQueryForSuggestion}{google:assistedQueryStats}{google:searchFieldtrialParameter}{google:language}{google:searchClient}{google:sourceId}ie={inputEncoding}",
  suggestions_url: "{google:baseSuggestURL}search?{google:searchFieldtrialParameter}client={google:suggestClient}&gs_ri={google:suggestRid}&xssi=t&q={searchTerms}&{google:inputType}{google:cursorPosition}{google:currentPageUrl}{google:pageClassification}{google:searchVersion}{google:sessionToken}{google:prefetchQuery}sugkey={google:suggestAPIKeyParameter}",
  favicon_url: "https://www.google.com/favicon.ico", input_encodings: ["UTF-8"], alternate_urls: [], new_tab_url: "{google:baseURL}_/chrome/newtab?{google:RLZ}ie={inputEncoding}",
};
// dir: the browser profile's folder (--user-data-dir). Call it only while no browser is using that profile.
// true: it was changed, false: it already says Google, null: the settings file couldn't be read (left alone).
function googleSearch(dir) {
  const f = path.join(dir, "Default", "Preferences"); let p = {};
  if (fs.existsSync(f)) { try { p = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } }
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const d = p.default_search_provider_data && p.default_search_provider_data.template_url_data;
  if (d && d.prepopulate_id === 1 && /google/i.test(String(d.keyword))) return false;
  p.default_search_provider_data = Object.assign({}, p.default_search_provider_data, { template_url_data: GOOGLE });
  p.default_search_provider = Object.assign({}, p.default_search_provider, { enabled: true });
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + ".nx", JSON.stringify(p), { mode: 0o600 }); fs.renameSync(f + ".nx", f); // swapped in whole, so a power cut can't leave half a file
  return true;
}
module.exports = { googleSearch };
