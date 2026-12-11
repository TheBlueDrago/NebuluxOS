// Nebulux OS 4.8.3: YouTube plays H.264 video. YouTube's usual formats (VP9 and AV1) take far more work to decode, and on a
// computer drawing without its graphics chip that work made videos stutter. H.264 plays smoothly almost everywhere.
(function () {
  "use strict";
  const heavy = /vp0?9|av01|av1/i;
  const MS = window.MediaSource;
  if (MS && MS.isTypeSupported) { const ok = MS.isTypeSupported.bind(MS); MS.isTypeSupported = (t) => !heavy.test(String(t)) && ok(t); }
  const MSM = window.ManagedMediaSource;
  if (MSM && MSM.isTypeSupported) { const ok2 = MSM.isTypeSupported.bind(MSM); MSM.isTypeSupported = (t) => !heavy.test(String(t)) && ok2(t); }
  const cp = HTMLMediaElement.prototype.canPlayType;
  HTMLMediaElement.prototype.canPlayType = function (t) { return heavy.test(String(t)) ? "" : cp.call(this, t); };
  if (navigator.mediaCapabilities && navigator.mediaCapabilities.decodingInfo) {
    const di = navigator.mediaCapabilities.decodingInfo.bind(navigator.mediaCapabilities);
    navigator.mediaCapabilities.decodingInfo = (c) => { const ct = c && c.video && c.video.contentType; return heavy.test(String(ct || "")) ? Promise.resolve({ supported: false, smooth: false, powerEfficient: false }) : di(c); };
  }
})();
