// A time in milliseconds that never jumps, for everything that asks "how long ago?" or "how much longer?". The computer's clock is set
// right while Nebulux OS runs (by hours, when the computer's own clock keeps local time like Windows does), and what measured with it
// was over at once then, or stopped working for as long: the keyboard wasn't given back, and the Nebulux key didn't open Start.
"use strict";
module.exports = () => performance.timeOrigin + performance.now();
