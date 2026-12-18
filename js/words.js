// Text suggestions for the on-screen keyboard (4.10.2): common English words, most used first, plus the words you type
// yourself (kept on this computer for each account, never from password boxes). Settings > Time & language > Typing.
"use strict";
(function () {
  const COMMON = ("the of and to a in is you that it he was for on are as with his they i at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part over new sound take only little work know place year live me back give most very after thing our just name good sentence man think say great where help through much before line right too mean old any same tell boy follow came want show also around form three small set put end does another well large must big even such because turn here why ask went men read need land different home us move try kind hand picture again change off play spell air away animal house point page letter mother answer found study still learn should america world high every near add food between own below country plant last school father keep tree never start city earth eye light thought head under story saw left few while along might close something seem next hard open example begin life always those both paper together got group often run important until children side feet car mile night walk white sea began grow took river four carry state once book hear stop without second later miss idea enough eat face watch far really almost let above girl sometimes mountain cut young talk soon list song being leave family it's afternoon morning evening tonight today tomorrow yesterday please thank thanks hello hi hey okay sorry yes maybe sure love friend friends game games phone computer email message video music movie school class teacher homework question answer minute minutes hour hours week weekend month birthday party dinner lunch breakfast pizza happy sad funny cool awesome great nice best better beautiful favorite tired busy ready done finished meeting call text send sent check working problem help idea project document file folder picture photo website internet password account settings window update download upload screen keyboard mouse print printer team today's I'm don't can't won't didn't doesn't isn't wasn't aren't that's what's there's let's you're they're we're I'll I've I'd you'll would've could've should've").split(" ");
  const RANK = new Map(); COMMON.forEach((w, i) => { const k = w.toLowerCase(); if (!RANK.has(k)) RANK.set(k, i); });
  const on = () => !NX.me || NX.prefs().textSug !== false;
  const mine = () => (NX.me ? NX.data("typedWords") || {} : {});
  let saveT = 0, pend = null;
  // a word you finished typing: counted, so it comes up sooner next time (letters and ' only, 2 to 24 long)
  const learn = (w) => {
    if (!NX.me || !on()) return; w = String(w || "").replace(/^'+|'+$/g, ""); if (!/^[A-Za-z][A-Za-z']{1,23}$/.test(w)) return;
    pend = pend || mine(); const k = w.toLowerCase(), cur = pend[k]; pend[k] = { w: cur && cur.w === k ? k : w === k || !cur ? w : cur.w, n: (cur ? cur.n : 0) + 1, t: Date.now() };
    const keys = Object.keys(pend); if (keys.length > 1500) keys.sort((a, b) => pend[a].t - pend[b].t).slice(0, keys.length - 1500).forEach((x) => delete pend[x]);
    clearTimeout(saveT); saveT = setTimeout(() => { if (pend && NX.me) NX.setData("typedWords", pend); pend = null; }, 1500);
  };
  // up to 3 words that start with what you typed: yours first (most typed), then common ones; keeps a capital first letter
  const suggest = (part, n = 3) => {
    if (!on()) return []; part = String(part || ""); const p = part.toLowerCase(); if (!p || !/^[a-z']+$/i.test(part)) return [];
    const M = pend || mine(), out = [], seen = new Set();
    const add = (w) => { const k = w.toLowerCase(); if (seen.has(k) || k === p || !k.startsWith(p)) return; seen.add(k); out.push(/^[A-Z]/.test(part) && w[0] === w[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w); };
    Object.keys(M).filter((k) => k.startsWith(p) && k !== p).sort((a, b) => M[b].n - M[a].n || (RANK.get(a) ?? 1e9) - (RANK.get(b) ?? 1e9)).slice(0, n).forEach((k) => add(M[k].w));
    for (const w of COMMON) { if (out.length >= n) break; add(w); }
    // when nothing starts with it, the word as typed is still offered so a tap finishes it
    return out.slice(0, n);
  };
  const forget = () => { pend = null; clearTimeout(saveT); if (NX.me) NX.setData("typedWords", {}); };
  NX.words = { suggest, learn, forget, count: () => Object.keys(pend || mine()).length, on };
})();
