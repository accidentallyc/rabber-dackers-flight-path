// Short bells, made in code. Papa approved both by ear.

// [pitch in Hz, start in seconds, ring in seconds]
export const GH_REVIEW_SENT = [[523.25, 0, 0.5], [659.25, 0.12, 0.6], [783.99, 0.24, 1.1]]; // C5, E5, G5
export const COMMENT_SENT = [[1046.5, 0, 0.7]]; // C6

let ctx = null;
/** Call this inside the click. Browsers block sound before one, and GitHub answers too late to count as part of it. */
export const allowSound = () => {
  ctx ??= new AudioContext();
  ctx.resume();
};
export const play = notes => {
  for (const [hz, start, ring] of notes) {
    const t = ctx.currentTime + 0.03 + start, osc = ctx.createOscillator(), vol = ctx.createGain();
    osc.frequency.value = hz; // an oscillator is a sine by default
    vol.gain.setValueAtTime(0, t);
    vol.gain.linearRampToValueAtTime(0.2, t + 0.008); // strike
    vol.gain.exponentialRampToValueAtTime(0.0001, t + ring); // fade like a bell
    osc.connect(vol).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + ring);
  }
};
