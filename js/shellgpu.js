// Nebulux OS 4.10.0: the graphics chip for Nebulux OS itself. After the screen starts again with it, ask
// "Keep these graphics?" (like Windows does after a display change). No answer in 20 seconds goes back.
(function () {
  const NX = window.NX;
  let asked = false;
  async function check() {
    if (!NX.native || asked) return; let g;
    try { g = await NX.api("GET", "/shellgpu"); } catch (e) { return; }
    if (g.state === "failed") { asked = true; const t = () => NX.toast("The graphics chip was turned off again, because the screen didn't start right with it."); if (NX.me) t(); else document.addEventListener("nx:signin", t, { once: true }); NX.api("POST", "/shellgpu/seen").catch(() => {}); return; }
    if (g.state !== "trying") return;
    asked = true;
    const box = document.createElement("div"); box.className = "nx-ask gpu-keep"; box.style.cssText = "position:fixed;z-index:2147483000";
    let n = 20;
    box.innerHTML = `<form class="nx-ask-card" role="alertdialog" aria-label="Keep these graphics?"><b>Keep these graphics?</b><p>Nebulux OS is using the graphics chip now. If everything looks right, keep it. Going back in <span class="gk-n">${n}</span> seconds.</p><div><button type="button" class="btn" data-x="1">Go back</button><button type="submit" class="btn primary">Keep it</button></div></form>`;
    document.body.appendChild(box);
    const f = box.querySelector("form"), num = box.querySelector(".gk-n");
    const end = async (keep) => { clearInterval(tick); box.remove(); try { await NX.api("POST", "/shellgpu/keep", { keep }); } catch (e) { /* the session decides */ } if (keep) NX.toast("Nebulux OS keeps using the graphics chip."); };
    const tick = setInterval(() => { n -= 1; num.textContent = n; if (n <= 0) end(false); }, 1000);
    f.onsubmit = (e) => { e.preventDefault(); end(true); };
    box.querySelector("[data-x]").onclick = () => end(false);
    setTimeout(() => f.querySelector("[type=submit]").focus(), 50);
  }
  NX.shellGpuCheck = () => { asked = false; return check(); };
  if (document.readyState === "complete") setTimeout(check, 1500); else window.addEventListener("load", () => setTimeout(check, 1500));
})();
