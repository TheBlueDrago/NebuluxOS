// For the tests with real programs. They measure with a clock that never jumps; and with NX_JUMP=1 the computer's clock jumps back and forward
// by six hours all the time while the checks run: nothing in Nebulux OS may depend on it.
const fs = require("fs"), { execFileSync, spawn } = require("child_process"), T0 = Date.now() - performance.now();
Date.now = () => Math.round(T0 + performance.now());
if (process.env.NX_JUMP) {
  const j = spawn("sudo", ["bash", "-c", "timedatectl set-ntp false; systemctl stop chrony chronyd systemd-timesyncd; while sleep 7; do date -s '-6 hours'; echo back >> /tmp/jumps; sleep 5; date -s '+6 hours'; echo forward >> /tmp/jumps; done"], { stdio: "ignore" });
  process.on("exit", () => { try { execFileSync("sudo", ["pkill", "-f", "echo back >> /tmp/jumps"]); } catch (e) { /* gone */ } try { execFileSync("sudo", ["date", "-s", "@" + Math.round(Date.now() / 1000)], { stdio: "ignore" }); console.log("     (the clock jumped " + fs.readFileSync("/tmp/jumps", "utf8").trim().split("\n").length + " times)"); } catch (e) { console.log("     (the clock: " + e.message + ")"); } }); j.unref();
}
