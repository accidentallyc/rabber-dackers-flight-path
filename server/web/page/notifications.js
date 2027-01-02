// The notifications on the top right. What they do is in features/notifications.feature.
// Only what a scenario calls a notification is one. Other messages stay where they are.
import { $, el, stroke } from './motion.js';

const STAYS = 5000;
const CLOSE = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 2.5 7 7M9.5 2.5l-7 7" ${stroke.replace('2.6', '1.8')}/></svg>`;

/** Shows a notification. It disappears by itself, and waits with that while you hover over it. */
export const notify = text => {
  const node = el('div', 'notification'), shade = el('i'), close = el('button');
  close.type = 'button';
  close.innerHTML = CLOSE;
  close.setAttribute('aria-label', 'Close the notification');
  node.append(shade, el('p', '', text), close);
  $('notifications').append(node);
  // The shade is the timer, so it also grows when you asked for less motion.
  const timer = shade.animate([{ width: '0%' }, { width: '100%' }], { duration: STAYS, fill: 'forwards' });
  node.onmouseenter = () => timer.pause();
  node.onmouseleave = () => timer.play();
  timer.onfinish = close.onclick = () => node.remove();
};

/**
 * Shows that something went wrong.
 * Stub: what an error looks like next to another notification is not decided yet, so for now they look the same.
 */
export const notifyErrorStub = notify;
