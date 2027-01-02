// Comments on a diff panel: on the whole file, on a line, or on a few lines.
import { el, stroke } from './motion.js';
import { liveRows } from './file.js';
import { messageBox } from './message-box.js';
import { COMMENT_SENT, play } from './sound.js';

const BUBBLE = 'M4 5h16v11h-9l-5 4v-4H4Z';
const ON_FILE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${BUBBLE}M8 9h8M8 12h5" ${stroke.replace('2.6', '2')}/></svg>`;
const ON_LINE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${BUBBLE}" ${stroke.replace('none', 'currentColor')}/></svg>`;

// The comments of this review that have a box. A comment stays on its commit, so each commit of a file has its own list.
let review = null;
const written = new Map();
const listOf = ({ name, commit }) => {
  const key = commit + ' ' + name;
  if (!written.has(key)) written.set(key, []);
  return written.get(key);
};

/** Starts on another review: { onion, branch, target, session }, with the refs of both branches. */
export const open = next => {
  // A flight-review outlives the boxes, so they have to let go of it.
  for (const comment of [...written.values()].flat()) comment.box.detach();
  review = next;
  written.clear();
  unpoint();
};

// --- What is sent ---
const commentOn = ({ name, commit }, lines, text) => {
  const { onion, branch, target } = review, onAll = commit === onion.ALL;
  return {
    branch, target, onAll, text, file: name,
    commit: onion.history[onAll ? onion.ALL - 1 : commit].hash, // ALL is the file as it is after the newest commit
    firstLine: lines?.first ?? 0, lastLine: lines?.last ?? 0,
  };
};
/** Sends one comment to GitHub at once. */
export const submit = async comment => {
  const response = await fetch('/api/comment', { method: 'POST', body: JSON.stringify(comment) });
  if (!response.ok) throw new Error((await response.text()).trim());
};

// --- The icon beside a line number, and the line down to the last line of the comment ---
const lineIcon = (label, onclick) => {
  const icon = Object.assign(el('button', 'line-comment'), { type: 'button', innerHTML: ON_LINE, onclick });
  icon.setAttribute('aria-label', label);
  icon.onmousedown = e => e.preventDefault(); // keeps the selected text selected
  return icon;
};
const reachOf = (from, to) => {
  const parts = [];
  if (from !== to) for (let row = from; row; row = row === to ? null : row.nextElementSibling) {
    if (!row.num) continue; // a message box
    const part = el('i', 'reach' + (row === from ? ' first' : row === to ? ' last' : ''));
    row.num.append(part);
    parts.push(part);
  }
  return parts;
};

// --- Message boxes ---
const openBox = (panel, lines) => {
  const list = listOf(panel);
  const same = list.find(c => !c.done && c.lines?.first === lines?.first && c.lines?.last === lines?.last);
  if (same) return same.box.focus();
  const comment = { lines, done: false, marks: [] };
  const close = () => {
    list.splice(list.indexOf(comment), 1);
    for (const mark of comment.marks) mark.remove();
    comment.box.close();
  };
  const at = { name: panel.name, commit: panel.commit }; // the panel can move on to another commit
  const subject = !lines ? panel.name : lines.first === lines.last ? `line ${lines.first} of ${panel.name}` : `lines ${lines.first} to ${lines.last} of ${panel.name}`;
  comment.box = messageBox(subject, {
    flight: review.session.flight,
    room: () => panel.file.clientHeight,
    onCancel: close,
    onStage: text => {
      review.session.flight.stage(commentOn(at, lines, text));
      if (!lines) return close();
      comment.done = true;
      comment.box.finish('staged in review'); // it isn't decided what happens to this badge once the flight-review is sent
    },
    onSubmit: async text => {
      await submit(commentOn(at, lines, text));
      comment.done = true;
      if (lines) return comment.box.finish();
      play(COMMENT_SENT);
      close();
    },
  });
  list.push(comment);
  put(panel, comment, liveRows(panel.file));
  comment.box.focus(); // scrolls to it, so before it starts to grow
  comment.box.appear();
};
const put = (panel, comment, rows) => {
  const { lines, box } = comment;
  box.node.classList.toggle('inline', !!lines);
  if (!lines) {
    if (box.node.parentNode !== panel.node) panel.node.append(box.node); // moving it would take the focus away
    return;
  }
  const from = rows[lines.first - 1], to = rows[lines.last - 1];
  if (!from || !to) return; // the text could not be loaded. The box comes back together with it
  const icon = lineIcon(box.node.getAttribute('aria-label'), () => openBox(panel, lines));
  from.before(box.node);
  from.num.append(icon);
  comment.marks = [icon, ...reachOf(from, to)];
};
/** Shows the boxes of this commit on a panel, after its text was drawn again. */
export const showBoxes = panel => {
  if (pointed?.panel === panel) unpoint();
  const rows = liveRows(panel.file), list = listOf(panel);
  for (const node of panel.node.querySelectorAll(':scope > .comment')) if (!list.some(({ box }) => box.node === node)) node.remove();
  for (const comment of list) put(panel, comment, rows);
};

// --- Pointing at lines: with the cursor, or by selecting text ---
let pointed = null; // { panel, from, to, marks, selected }
const unpoint = () => {
  for (const mark of pointed?.marks || []) mark.remove();
  pointed = null;
};
const point = (panel, from, to, selected) => {
  if (pointed?.from === from && pointed.to === to && pointed.selected === selected) return;
  unpoint();
  const icon = lineIcon('Comment here', () => {
    const rows = liveRows(panel.file), lines = { first: rows.indexOf(from) + 1, last: rows.indexOf(to) + 1 };
    getSelection().removeAllRanges();
    unpoint();
    if (lines.first && lines.last) openBox(panel, lines); // not when it was just deleted
  });
  from.num.append(icon);
  pointed = { panel, from, to, selected, marks: [icon, ...reachOf(from, to)] };
};
// A deleted line that is still on screen can't get a comment. Nor can the empty text after the last line break.
const isLine = row => !row.going && row.num.firstChild.textContent !== '';

/** Adds the message icon to a new panel, and lets you point at its lines. */
export const attach = panel => {
  const icon = Object.assign(el('button', 'file-comment'), { type: 'button', innerHTML: ON_FILE, onclick: () => openBox(panel, null) });
  icon.setAttribute('aria-label', 'Comment on ' + panel.name);
  panel.node.append(icon);
  panel.file.addEventListener('mouseover', e => {
    if (pointed?.selected) return;
    const row = e.target.closest('.row');
    // A line with a box has its icon already.
    if (row && isLine(row) && ![...row.querySelectorAll('.line-comment')].some(icon => !pointed?.marks.includes(icon))) point(panel, row, row, false);
    else if (!row || row !== pointed?.from) unpoint();
  });
  panel.file.addEventListener('mouseleave', () => { if (!pointed?.selected) unpoint(); });
};

const rowAt = (node, offset) => {
  const at = node.classList?.contains('rows') ? node.children[Math.min(offset, node.children.length - 1)] : node;
  return (at.closest ? at : at.parentElement)?.closest('.row');
};
// The first and the last line of the selected text, or null when that is not in one file.
const selectedRows = () => {
  const selection = getSelection();
  if (selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  let from = rowAt(range.startContainer, range.startOffset), to = rowAt(range.endContainer, range.endOffset);
  if (!from || !to || from.parentNode !== to.parentNode) return null;
  const onLast = document.createRange();
  onLast.setStart(to.text, 0);
  onLast.setEnd(range.endContainer, range.endOffset);
  const isIn = row => row.num && isLine(row);
  // A selection that stops right before the first character of a line doesn't include that line.
  if (from !== to && !onLast.toString()) to = to.previousElementSibling;
  while (from !== to && !isIn(from)) from = from.nextElementSibling;
  while (from !== to && !isIn(to)) to = to.previousElementSibling;
  return isIn(from) ? { from, to } : null;
};
let planned = 0;
document.addEventListener('selectionchange', () => {
  cancelAnimationFrame(planned);
  planned = requestAnimationFrame(() => {
    const rows = selectedRows(), file = rows?.from.closest('.file');
    if (rows) point(file.panel, rows.from, rows.to, true);
    else if (pointed?.selected) unpoint();
  });
});
