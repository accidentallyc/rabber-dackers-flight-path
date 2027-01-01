// PROTOTYPE: our own menu on right-click, to judge how it feels. Which items it has is a placeholder.
import { $, el } from './motion.js';

const EDGE = 8; // the least room between the menu and the edge of the window

const menu = el('div', 'context-menu');
menu.tabIndex = -1;
menu.hidden = true;
menu.setAttribute('role', 'menu');
document.body.append(menu);

// --- What is in it ---
const copy = async text => {
  try { await navigator.clipboard.writeText(text); } catch {
    // An embedded browser can refuse the clipboard. The old way still works there.
    const put = e => { e.clipboardData.setData('text/plain', text); e.preventDefault(); };
    document.addEventListener('copy', put, { once: true });
    document.execCommand('copy');
    document.removeEventListener('copy', put);
  }
};
// Presses a button that the page has already, so the menu adds no behaviour of its own.
const press = (label, button) => button && { label, run: () => button.click() };

/** The items for the place that was right-clicked: { label, run }, or null for a line between them. Stub: Claude's pick. */
const itemsStub = target => {
  const selected = getSelection().toString(), panel = target.closest('.panel');
  const name = panel?.querySelector('.file').panel.name ?? target.closest('#files .entry')?.title;
  const [pin, replay] = panel?.querySelectorAll('.bar button') ?? [];
  // The icon goes away when the cursor leaves the line, but pressing it still works after that.
  const line = target.closest('.file') && (panel.querySelector('.line-comment[aria-label="Comment here"]') ?? target.closest('.row')?.querySelector('.line-comment'));
  const groups = [
    [{ label: 'Copy', run: selected && (() => copy(selected)) }, name && { label: 'Copy file name', run: () => copy(name) }],
    [press('Comment here', line), press('Comment on the file', panel?.querySelector('.file-comment'))],
    [press(pin?.ariaPressed === 'true' ? 'Unpin' : 'Pin', pin), press('Replay', replay)],
    [!$('footer').hidden && press('Load the latest commits', $('refresh'))],
  ];
  return groups.map(group => group.filter(Boolean)).filter(group => group.length).flatMap((group, i) => i ? [null, ...group] : group);
};

// --- Opening and closing ---
let before = null; // what had the focus
const close = () => {
  if (menu.hidden) return;
  const hadFocus = menu.contains(document.activeElement);
  menu.hidden = true;
  if (hadFocus) before?.focus({ preventScroll: true, focusVisible: false });
};
const itemOf = item => {
  if (!item) return Object.assign(el('hr'), { role: 'separator' });
  const button = Object.assign(el('button', '', item.label), { type: 'button', role: 'menuitem', disabled: !item.run, tabIndex: -1 });
  button.onclick = () => { close(); item.run(); };
  button.onpointermove = () => button.focus({ preventScroll: true, focusVisible: false }); // one highlight for mouse and keys
  return button;
};
const open = (x, y, items) => {
  if (menu.hidden) before = document.activeElement;
  menu.replaceChildren(...items.map(itemOf));
  menu.hidden = false;
  const { offsetWidth: width, offsetHeight: height } = menu;
  // Like a native menu: it opens to the other side of the cursor when there is no room.
  menu.style.left = Math.max(EDGE, x + width + EDGE > innerWidth ? x - width : x) + 'px';
  menu.style.top = Math.max(EDGE, Math.min(y + height + EDGE > innerHeight ? y - height : y, innerHeight - height - EDGE)) + 'px';
  menu.focus({ preventScroll: true });
};

document.addEventListener('contextmenu', e => {
  if (menu.contains(e.target)) return e.preventDefault();
  // The browser's own menu stays for text boxes (paste, spelling), and with Shift as a way out.
  if (e.shiftKey || e.target.closest('textarea, input')) return close();
  e.preventDefault();
  open(e.clientX, e.clientY, itemsStub(e.target));
});

document.addEventListener('pointerdown', e => { if (!menu.contains(e.target)) close(); }, true);
document.addEventListener('wheel', close, { capture: true, passive: true });
addEventListener('resize', close);
addEventListener('blur', close);
menu.onkeydown = e => {
  const items = [...menu.querySelectorAll('button:enabled')], at = items.indexOf(document.activeElement);
  const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
  if (to !== undefined) items.at(to % items.length)?.focus();
  else if (e.key === 'Escape' || e.key === 'Tab') close();
  else return;
  e.preventDefault();
};
