# The app tests, the same ones as on the developer's PC, on a Linux machine in the cloud: a hidden, muted Chrome on port
# 9333 and the pretend system on port 7777. bash tests/suites.sh "apps62" "apps62,390,844,light" ... ; logs go to out/
set -u; mkdir -p out tests/shots; H="$PWD"
sudo apt-get update -qq >/dev/null; sudo apt-get install -y -qq fonts-inter fonts-noto-core fonts-noto-color-emoji libarchive-tools >/dev/null 2>&1
npm i --silent --no-audit --no-fund --prefix /tmp/pp puppeteer-core@23.11.1 >/dev/null 2>&1; ls /tmp/pp/node_modules | head -3
CH="$(command -v google-chrome || command -v chromium || command -v chromium-browser)"; "$CH" --version
"$CH" --headless=new --mute-audio --disable-gpu --no-sandbox --remote-debugging-port=9333 --user-data-dir=/tmp/nx-prof --no-first-run --allow-file-access-from-files --disable-features=IsolateSandboxedIframes --window-size=1400,900 about:blank >/tmp/chrome.txt 2>&1 &
NX_FAKE=1 node -r ./tests/slowfs.cjs system/helper/nebulux-helper.js . > /tmp/helper.txt 2>&1 &
for i in $(seq 120); do curl -s -o /dev/null http://127.0.0.1:9333/json/version && curl -s -o /dev/null http://127.0.0.1:7777/ && break; sleep 0.5; done
for f in tests/*.cjs; do sed -i "s#C:/nebulux-orbit/node_modules/puppeteer-core#/tmp/pp/node_modules/puppeteer-core#g; s#file:///C:/NebuluxOS/#file://$H/#g; s#C:/NebuluxOS/tests/#$H/tests/#g" "$f"; done
# pages a stopped test left open would be taken for windows of the next one
cat > /tmp/closepages.cjs <<'JS'
(async () => { const L = await (await fetch("http://127.0.0.1:9333/json")).json(); await fetch("http://127.0.0.1:9333/json/new?about:blank", { method: "PUT" }); for (const p of L) if (p.type === "page") await fetch("http://127.0.0.1:9333/json/close/" + p.id).catch(() => {}); })().catch((e) => console.log(e.message));
JS
bad=0
for t in "$@"; do node /tmp/closepages.cjs; set -- ${t//,/ }; f=$1; shift; n=$(echo "$f $*" | tr ' ' '-'); s=$(date +%s)
  PORT=9333 timeout 1200 node tests/$f.cjs "$@" > "out/$n.txt" 2>&1; c=$?
  echo "== $n ok: $(grep -c '^ *ok' "out/$n.txt") exit $c ($(( $(date +%s) - s )) s) $(tail -1 "out/$n.txt" | cut -c1-140)"; grep '^ *FAIL\|Error:' "out/$n.txt" | head -25 | cut -c1-330; if grep -q '^ *FAIL\|Error:' "out/$n.txt" || [ $c != 0 ]; then bad=1; fi
done
cp /tmp/helper.txt out/ 2>/dev/null; exit $bad
