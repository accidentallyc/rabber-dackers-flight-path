// The staged review pane: the list of staged comments, and the button that sends them.
import { $, el } from './motion.js';
import { events } from './stream.js';
import { GH_REVIEW_SENT, allowSound, play } from './sound.js';

let shown = null; // the flight-review on screen. There is none until a branch loads

const rowOf = ({ file, text, problem }) => {
  const row = el('li');
  if (file) row.append(el('span', 'name', file)); // a comment on the whole PR has none
  row.append(el('p', '', text));
  if (problem) row.append(el('p', 'problem', problem));
  return row;
};
const draw = () => {
  const comments = shown?.stagedComments() ?? [];
  $('staged-list').replaceChildren(...comments.map(rowOf));
  $('send').disabled = !comments.length || shown.isSending();
  $('send-problem').textContent = shown?.sendProblem() ?? '';
};

/** Shows the flight-review of another review session. */
export const showFlight = flight => {
  shown?.removeEventListener('change', draw);
  shown = flight;
  shown.addEventListener('change', draw);
  draw();
};

// You can swap branches while this is busy, so it keeps to the flight-review that it started with.
const send = async flight => {
  const comments = [...flight.stagedComments()];
  let refused = 0, done = false, problem = '';
  flight.beginSending();
  await flight.settled();
  try {
    for await (const event of events('/api/flight-review', { method: 'POST', body: JSON.stringify(comments) })) {
      if (event.type === 'sent') flight.unstage(comments[event.index]);
      if (event.type === 'refused') { refused++; flight.refuse(comments[event.index], event.message); }
      if (event.type === 'done') done = true;
    }
    if (!done) throw new Error('The server stopped halfway. Look on GitHub which comments arrived.');
    if (!refused) play(GH_REVIEW_SENT);
  } catch (error) {
    problem = `Can't send: ${error.message}`;
  }
  flight.endSending(problem);
};
$('send').onclick = () => {
  allowSound();
  send(shown);
};
draw();
