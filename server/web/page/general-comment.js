// The comment on the whole PR. Its message box floats above the message icon that is in line with the timeline.
import { $ } from './motion.js';
import { submit } from './comments.js';
import { messageBox } from './message-box.js';
import { COMMENT_SENT, play } from './sound.js';

let review = null, box = null; // there is one box at most

/** Starts on another review: { branch, target, session }, with the refs of both branches. */
export const open = next => {
  box?.detach();
  box?.node.remove();
  box = null;
  review = next;
};

$('general-comment').onclick = () => {
  if (box) return box.focus();
  const { branch, target, session: { flight } } = review;
  const write = text => ({ branch, target, onPR: true, text });
  const mine = box = messageBox('the whole PR', {
    flight,
    room: () => $('strip').clientHeight,
    onCancel: () => close(),
    onStage: text => { flight.stage(write(text)); close(); },
    onSubmit: async text => {
      await submit(write(text));
      play(COMMENT_SENT);
      close();
    },
  });
  // The answer of GitHub can come after another branch has loaded. That one can have a box of its own by then.
  const close = () => {
    if (box === mine) box = null;
    mine.close();
  };
  $('strip').after(mine.node);
  mine.focus();
  mine.appear();
};
