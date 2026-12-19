// node tests/auth.cjs: Authenticator's sign-in codes (js/app-auth.js), checked with the RFC 6238 test numbers
"use strict";
const { b32, code, parse } = require("../js/app-auth.js");
let pass = 0, fail = 0; const ok = (c, m, x) => { if (c) pass++; else { fail++; console.log("FAIL " + m, x !== undefined ? JSON.stringify(x) : ""); } };
const enc = (buf) => { const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0, v = 0, out = ""; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += A[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += A[(v << (5 - bits)) & 31]; return out; };
(async () => {
  const K1 = enc(Buffer.from("12345678901234567890")), K256 = enc(Buffer.from("12345678901234567890123456789012")), K512 = enc(Buffer.from("1234567890123456789012345678901234567890123456789012345678901234"));
  const T = [[59, "94287082", "46119246", "90693936"], [1111111109, "07081804", "68084774", "25091201"], [1111111111, "14050471", "67062674", "99943326"], [1234567890, "89005924", "91819424", "93441116"], [2000000000, "69279037", "90698825", "38618901"], [20000000000, "65353130", "77737706", "47863826"]];
  for (const [t, s1, s256, s512] of T) {
    ok(await code({ secret: K1, digits: 8 }, t * 1000) === s1, "SHA-1 at " + t, await code({ secret: K1, digits: 8 }, t * 1000));
    ok(await code({ secret: K256, digits: 8, algo: "SHA256" }, t * 1000) === s256, "SHA-256 at " + t);
    ok(await code({ secret: K512, digits: 8, algo: "SHA512" }, t * 1000) === s512, "SHA-512 at " + t);
    ok(await code({ secret: K1 }, t * 1000) === s1.slice(2), "six digits at " + t);
  }
  ok(await code({ secret: K1 }, 59000) === await code({ secret: K1 }, 31000) && await code({ secret: K1 }, 60000) !== await code({ secret: K1 }, 59000), "a code lasts 30 seconds");
  ok(await code({ secret: K1, period: 60 }, 1000) === await code({ secret: K1, period: 60 }, 59000), "or 60, if the website says so");
  ok(b32("jbsw y3dp-ehpk 3pxp") && b32("JBSWY3DPEHPK3PXP").length === 10, "keys can have small letters, spaces and dashes");
  ok(b32("JBSWY3DPEHPK3PX1") === null && b32("") === null && b32("ABCD") === null, "a key with 0, 1, 8 or 9 in it, or too short, isn't one");
  const p = parse("otpauth://totp/Example%20Co:ada%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Example%20Co&digits=6&period=30");
  ok(p && p.issuer === "Example Co" && p.account === "ada@example.com" && p.secret === "JBSWY3DPEHPK3PXP" && p.digits === 6 && p.period === 30 && p.algo === "SHA1", "a QR code's address is read", p);
  const p2 = parse("otpauth://totp/ada?secret=jbswy3dpehpk3pxp&algorithm=SHA256&digits=8&period=60");
  ok(p2 && p2.issuer === "" && p2.account === "ada" && p2.algo === "SHA256" && p2.digits === 8 && p2.period === 60, "with no website name, and other settings", p2);
  ok(parse("otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP&counter=1") === null && parse("otpauth://totp/x?issuer=y") === null && parse("https://example.com") === null, "counter codes, no key, or a web address aren't added");
  ok(parse("otpauth://totp/x?secret=JBSWY3DPEHPK3PXP&digits=7&period=5&algorithm=MD5").digits === 6, "settings that aren't allowed go back to the usual ones");
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
