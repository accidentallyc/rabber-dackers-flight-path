// The message box. It is the same for every comment, however it was opened.
import { el, move, spatial } from './motion.js';
import { allowSound } from './sound.js';

const LEAST = 60; // the smallest height of the field

const buttonOf = (text, cls, onclick) => Object.assign(el('button', cls, text), { type: 'button', onclick });

// Drags the border up to give the box more space, up to `room` high.
const gripOf = (field, room) => {
  const grip = el('div', 'grip');
  grip.tabIndex = 0;
  grip.setAttribute('role', 'separator');
  grip.setAttribute('aria-orientation', 'horizontal');
  grip.setAttribute('aria-label', 'Resize the message box');
  const grow = by => {
    const most = room() - (grip.parentNode.offsetHeight - field.offsetHeight);
    field.style.height = Math.max(LEAST, Math.min(most, field.offsetHeight + by)) + 'px';
  };
  let from = 0;
  grip.onpointerdown = e => { grip.setPointerCapture(e.pointerId); from = e.clientY; e.preventDefault(); };
  grip.onpointermove = e => { if (grip.hasPointerCapture(e.pointerId)) { grow(from - e.clientY); from = e.clientY; } };
  grip.onkeydown = e => { const by = { ArrowUp: 32, ArrowDown: -32 }[e.key]; if (by) { e.preventDefault(); grow(by); } };
  return grip;
};

/**
 * Makes a message box about `subject`, such as "hello.txt". Its buttons follow `flight`, the flight-review that it can add to.
 * room() tells how high it can grow. onCancel closes it, onStage(text) holds the comment, and onSubmit(text) sends it and fails when that didn't work.
 */
export const messageBox = (subject, { flight, room, onCancel, onStage, onSubmit }) => {
  const node = el('section', 'comment'), field = el('textarea'), problem = el('p', 'problem'), buttons = el('div', 'buttons');
  node.setAttribute('aria-label', 'Comment on ' + subject);
  field.setAttribute('aria-label', 'Your comment on ' + subject);
  problem.setAttribute('role', 'alert');
  node.append(gripOf(field, room), field, problem, buttons);

  // An empty comment can't be sent, so then you get the field back.
  const withText = use => () => field.value.trim() ? use(field.value) : field.focus();
  let busy = false;
  const setBusy = on => {
    busy = field.readOnly = on;
    for (const button of buttons.children) button.disabled = on;
  };
  const submit = async text => {
    allowSound();
    problem.textContent = '';
    setBusy(true);
    try {
      await onSubmit(text);
    } catch (error) {
      problem.textContent = `Can't comment: ${error.message}`;
      setBusy(false);
    }
  };
  const box = {
    node,
    focus: () => field.focus(),
    showButtons: () => {
      buttons.replaceChildren(buttonOf('Cancel', '', onCancel), ...flight.isStarted()
        ? [buttonOf('Add comment', 'main', withText(onStage))]
        // What you wrote becomes the first staged comment.
        : [buttonOf('Start review', '', () => { flight.start(); if (field.value.trim()) onStage(field.value); }),
          buttonOf('Submit comment', 'main', withText(submit))]);
      setBusy(busy);
    },
    /** Stops following the flight-review. */
    detach: () => flight.removeEventListener('change', box.showButtons),
    /** The comment is on its way: the box stays, but there is nothing left to do with it. A badge can say where it is. */
    finish: badge => {
      box.detach();
      buttons.remove();
      field.readOnly = true;
      if (badge) node.append(el('span', 'badge', badge));
    },
    appear: () => move(node, [{ height: 0, overflow: 'clip' }, { height: node.offsetHeight + 'px', overflow: 'clip' }], spatial),
    close: () => {
      box.detach();
      node.inert = true;
      const closing = move(node, [{ height: node.offsetHeight + 'px', overflow: 'clip' }, { height: 0, overflow: 'clip' }], spatial);
      if (closing === true) node.remove(); else closing.onfinish = closing.oncancel = () => node.remove();
    },
  };
  flight.addEventListener('change', box.showButtons);
  box.showButtons();
  return box;
};
