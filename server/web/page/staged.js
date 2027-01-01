// The staged review pane: the list of staged comments, and the button that sends them.
import { $, el } from './motion.js';
import { events } from './stream.js';
import { finish, flight, stagedComments, unstage } from './flight-review.js';
import { GH_REVIEW_SENT, allowSound, play } from './sound.js';

let sending = false;
const say = text => { $('send-problem').textContent = text; };

const rowOf = ({ file, text, problem }) => {
  const row = el('li');
  row.append(el('span', 'name', file), el('p', '', text));
  if (problem) row.append(el('p', 'problem', problem));
  return row;
};
const draw = () => {
  $('staged-list').replaceChildren(...stagedComments().map(rowOf));
  $('send').disabled = sending || !stagedComments().length;
};
flight.addEventListener('change', draw);

$('send').onclick = async () => {
  allowSound();
  const comments = [...stagedComments()];
  for (const comment of comments) delete comment.problem;
  let refused = 0, done = false;
  sending = true;
  say('');
  draw();
  try {
    for await (const event of events('/api/flight-review', { method: 'POST', body: JSON.stringify(comments) })) {
      // What GitHub refused stays in the list, so nothing that you wrote gets lost.
      if (event.type === 'sent') unstage(comments[event.index]);
      if (event.type === 'refused') { refused++; comments[event.index].problem = event.message; draw(); }
      if (event.type === 'done') done = true;
    }
    if (!done) throw new Error('The server stopped halfway. Look on GitHub which comments arrived.');
    if (!refused) play(GH_REVIEW_SENT);
  } catch (problem) {
    say(`Can't send: ${problem.message}`);
  }
  sending = false;
  finish();
  draw();
};
draw();
