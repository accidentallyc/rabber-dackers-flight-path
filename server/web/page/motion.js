// Motion: the spring tokens of Material 3 Expressive, and small helpers to make and move elements.
// Source: androidx material3, ExpressiveMotionTokens.kt
const spring = (damping, stiffness) => {
  const w = Math.sqrt(stiffness), wd = w * Math.sqrt(1 - damping ** 2);
  const at = t => damping < 1
    ? 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + (damping * w / wd) * Math.sin(wd * t))
    : 1 - Math.exp(-w * t) * (1 + w * t);
  let end = 0.05;
  while (Math.exp(-damping * w * end) * (damping < 1 ? 1 : 1 + w * end) > 0.002) end += 0.01;
  const points = Array.from({ length: 41 }, (_, i) => i === 40 ? 1 : at(end * i / 40).toFixed(4));
  return { duration: end * 1000, easing: `linear(${points.join(',')})`, fill: 'both' };
};
export const spatialFast = spring(0.6, 800), spatial = spring(0.8, 380), effects = spring(1, 1600);
document.documentElement.style.setProperty('--spatial', `${spatial.duration}ms ${spatial.easing}`);
export const still = matchMedia('(prefers-reduced-motion: reduce)');
export const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || '', textContent: text || '' });
export const wait = ms => new Promise(done => setTimeout(done, still.matches ? 0 : ms));
export const move = (node, frames, motion) => still.matches || node.animate(frames, { ...motion, fill: 'none' });
export const GLIDE = 'translateY(-20px)';
export const stroke = 'fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
