#!/usr/bin/env python3
"""What the made-up computer's own clock says, in seconds since 1970 as if it kept UTC: rtc.py QMP-SOCKET (boot-test.sh, plain-test.sh)."""
import calendar, json, socket, sys

s = socket.socket(socket.AF_UNIX)
s.settimeout(8)
s.connect(sys.argv[1])
f = s.makefile("rw")
f.readline()  # (its greeting)
for cmd in ({"execute": "qmp_capabilities"}, {"execute": "qom-get", "arguments": {"path": "/machine", "property": "rtc-time"}}):
    f.write(json.dumps(cmd) + "\n")
    f.flush()
    while True:
        a = json.loads(f.readline())
        if "return" in a or "error" in a:
            break
t = a["return"]
print(calendar.timegm((t["tm_year"] + 1900, t["tm_mon"] + 1, t["tm_mday"], t["tm_hour"], t["tm_min"], t["tm_sec"])))
