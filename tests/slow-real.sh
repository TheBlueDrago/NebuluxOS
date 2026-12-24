#!/bin/bash
# A slow computer (5.1.0): Start, typing in it and web addresses, over and over like in the start-up test, with a web app and
# the web browser open, while everything together gets half a processor. The checks: slow-real.cjs
openssl req -x509 -newkey rsa:2048 -nodes -keyout /tmp/k.pem -out /tmp/c.pem -days 2 -subj /CN=localhost >/dev/null 2>&1
printf '#!/bin/bash\nexec /usr/bin/google-chrome --ignore-certificate-errors "$@"\n' | sudo tee /usr/bin/chromium >/dev/null; sudo chmod 755 /usr/bin/chromium
echo '127.0.0.1 nebuluxai.com www.nebuluxai.com youtube.com www.youtube.com google.com www.google.com' | sudo tee -a /etc/hosts >/dev/null # (nothing here asks the real websites)
cat > /tmp/web.cjs <<'X'
// a busy page: it works hard while it opens, and writes down the keys that reach it
const https = require("https"), fs = require("fs"); https.createServer({ key: fs.readFileSync("/tmp/k.pem"), cert: fs.readFileSync("/tmp/c.pem") }, (q, r) => { if (/^\/k\?/.test(q.url)) { fs.appendFileSync("/tmp/webkeys", q.headers.host + " " + decodeURIComponent(q.url.slice(3)) + "\n"); return r.end(); }
  r.setHeader("content-type", "text/html"); r.end(`<title>${q.headers.host}</title><style>body{background:#fff;margin:0}i{display:inline-block;width:9px;height:9px;background:#c33;margin:1px}</style><h1>${q.headers.host}</h1><div id=d></div><script>addEventListener("keydown",e=>fetch("/k?"+encodeURIComponent(e.key)));let n=0;const work=()=>{const t=performance.now();while(performance.now()-t<40)Math.sqrt(Math.random());for(let i=0;i<40;i++)d.appendChild(document.createElement("i"));if(++n<40)setTimeout(work,10);else setInterval(()=>{d.firstChild.style.width=9+Math.random()*4+"px"},60)};work()</script>`); }).listen(443);
X
: > /tmp/webkeys; chmod 666 /tmp/webkeys; sudo env "PATH=$PATH" node /tmp/web.cjs >/tmp/web.log 2>&1 & sleep 1
NX_TRACE=2 NX_CJS=tests/slow-real.cjs bash tests/windows-real.sh
