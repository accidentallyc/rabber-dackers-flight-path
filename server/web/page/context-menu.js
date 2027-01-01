// PROTOTYPE: our own menu on right-click, to judge how it feels. Which items it has is a placeholder.
import { $, el } from './motion.js';

const menu = el('div', 'context-menu');

/** The items for the place that was right-clicked: { label, run }, or null for a line between them. Stub: Claude's pick. */
const itemsStub = target => [];

const open = (x, y, items) => { /* fill, show at the cursor, keep on screen */ };
const close = () => { /* hide, and give the focus back */ };

document.addEventListener('contextmenu', e => { /* open, except where the browser's own menu is needed */ });
