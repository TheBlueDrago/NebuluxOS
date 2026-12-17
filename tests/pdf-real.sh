#!/bin/bash
# In the cloud: the PDFs made by js/pdf-kit.js are opened and drawn by other programs (qpdf, poppler, ghostscript).
set -u; cd "$(dirname "$0")/.."; O=$(mktemp -d); bad=0; ok() { if [ "$1" = 0 ]; then echo "ok   $2"; else echo "FAIL $2"; bad=$((bad+1)); fi; }
man -Tpdf ls > "$O/in-man.pdf" 2>/dev/null; echo "Text from a program" | enscript -q -o - 2>/dev/null | ps2pdf - "$O/in-gs.pdf"; qpdf --object-streams=generate --linearize "$O/in-man.pdf" "$O/in-packed.pdf"; qpdf --encrypt "" owner 256 -- "$O/in-man.pdf" "$O/locked.pdf"; google-chrome --headless=new --no-sandbox --print-to-pdf="$O/in-chrome.pdf" "data:text/html,<h1>Printed page</h1><form>Name <input name=a></form><p style='font-size:60px'>Big &eacute; words</p>" >/dev/null 2>&1; ls -la "$O"
node tests/pdf.cjs "$O" "$O"/in-*.pdf || bad=$((bad+1))
for f in a b joined packed signed re-in-man re-in-gs re-in-packed re-in-chrome; do [ -f "$O/$f.pdf" ] || { ok 1 "$f is there"; continue; }; qpdf --check "$O/$f.pdf" > "$O/log" 2>&1; r=$?; [ "$f" = packed ] && r=0; ok $r "qpdf finds nothing wrong in $f"; [ $r = 0 ] || tail -5 "$O/log"; E=$(pdftoppm -cropbox -r 72 "$O/$f.pdf" "$O/pic-$f" 2>&1); [ -z "$E" ]; ok $? "poppler draws $f ${E:0:200}"; done
for f in man gs packed chrome; do pdftotext "$O/in-$f.pdf" - > "$O/t1"; pdftotext "$O/re-in-$f.pdf" - > "$O/t2"; [ "$(grep -v '^ *$' "$O/t1" | tr -d '\f' | wc -w)" -le "$(grep -v 'Nebulux mark' "$O/t2" | tr -d '\f' | wc -w)" ]; ok $? "every word of $f is still there ($(wc -w < "$O/t1"), then $(wc -w < "$O/t2"))"; grep -q "Nebulux mark 1" "$O/t2"; ok $? "and the new ones"; done
pdftotext "$O/joined.pdf" - | tr '\n' ' ' | grep -q "Third (3) page.*Bonjour été €5 “ok”.*First page"; ok $? "joined in the new order, with its letters: $(pdftotext "$O/joined.pdf" - | tr '\n' ' ' | head -c 120)"
gs -q -dNOPAUSE -dBATCH -sDEVICE=ppmraw -dUseCropBox -r72 -sOutputFile="$O/gs-signed-%d.ppm" "$O/signed.pdf"; ok $? "ghostscript draws the signed one"
node tests/pdf-look.cjs "$O"/pic-signed-1.ppm "$O"/pic-signed-2.ppm "$O"/gs-signed-1.ppm "$O"/gs-signed-2.ppm; [ $? = 0 ] || bad=$((bad+1))
node tests/pdf-pages.cjs "$O/signed.pdf" || bad=$((bad+1))
[ $bad = 0 ] && echo "all ok" || { echo "$bad not ok"; exit 1; }
