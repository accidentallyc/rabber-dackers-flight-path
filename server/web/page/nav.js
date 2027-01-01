// The icon bar of the nav pane. Each icon shows its own panel: the branch explorer, and below it the staged review pane.
import { $ } from './motion.js';

const drawers = { 'explorer-icon': $('explorer'), 'staged-icon': $('staged') };
let shown = $('explorer');

const setOpen = open => {
  $('side').classList.toggle('open', open);
  shown.inert = !open;
};
const show = drawer => {
  shown = drawer;
  for (const other of Object.values(drawers)) other.hidden = other !== drawer;
  setOpen(true);
};
for (const [icon, drawer] of Object.entries(drawers)) {
  $(icon).onclick = () => show(drawer);
  drawer.querySelector('.collapse').onclick = () => setOpen(false);
}
