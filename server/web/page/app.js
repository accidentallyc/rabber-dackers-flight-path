// Connects the nav pane, the server and the review pane.
import { $, move, spatial } from './motion.js';
import { createOnion } from './onion.js';
import { events } from './stream.js';
import { notifyErrorStub } from './notifications.js';
import * as explorer from './explorer.js';
import * as general from './general-comment.js';
import * as pane from './pane.js';
import { sessionOf } from './session.js';
import { showFlight } from './staged.js';
import './nav.js';

// In case I am just looking through the branches. The feedback is instant, but the heavy work waits.
const GRACE = 2000;

// --- What the UI says while there is nothing to review yet ---
const say = (text, busy) => {
  $('status-text').textContent = text;
  $('status').hidden = !text;
  $('status').classList.toggle('busy', !!busy);
};
const setLoading = on => document.body.classList.toggle('loading', on);

let timer = 0, stream = new AbortController(), chosen = null, opened = null; // the choice that is on screen
/** Loads another choice. `prepare` runs right before that, as a part of the loading. */
const change = (choice, { grace = GRACE, prepare } = {}) => {
  chosen = choice;
  setLoading(true);
  say(`Loading ${choice.branch.name}`, true);
  clearTimeout(timer);
  stream.abort(); // whatever is still loading is not wanted any more
  timer = setTimeout(() => load(choice, prepare), grace);
};
// Gets the newest commits of the branch. The target branch stays as it is.
const getLatest = async ({ branch }, signal) => {
  const response = await fetch('/api/refresh', { method: 'POST', body: JSON.stringify({ branch: branch.ref }), signal });
  if (!response.ok) throw new Error((await response.text()).trim());
  // The branch still loads then, because you can have new commits of your own.
  const { pullError } = await response.json();
  if (pullError) notifyErrorStub(pullError);
};
// Loads the same branch again, with its newest commits. You stay on the commit that you were on.
$('refresh').onclick = () => {
  move($('refresh').firstChild, [{ transform: 'none' }, { transform: 'rotate(1turn)' }], spatial);
  change(chosen, { grace: 0, prepare: getLatest });
};

const load = async (choice, prepare) => {
  const { branch, target } = choice;
  const { signal } = stream = new AbortController();
  const onion = createOnion(), changed = [];
  window.onionDiff = onion; // for the checks
  const query = new URLSearchParams({ target: target.ref, branch: branch.ref });
  const started = () => { setLoading(false); say(pane.isWaiting() ? `Loading ${branch.name}` : '', true); };
  try {
    await prepare?.(choice, signal);
    if (signal.aborted) return;
    // The session swaps together with what is on screen. Until then you are still reviewing the branch before it.
    const session = await sessionOf(branch.ref);
    if (signal.aborted) return;
    for await (const event of events('/api/review?' + query, { signal })) {
      if (signal.aborted) return;
      if (event.type === 'error') throw new Error(event.message);
      onion.add(event);
      if (event.type === 'commits') {
        const review = { branch: branch.ref, target: target.ref, session };
        pane.open(onion, review, { stay: choice === opened }); // only a refresh loads the same choice again
        opened = choice;
        general.open(review);
        showFlight(session.flight);
        explorer.showFiles(changed, session);
      }
      if (event.type === 'change' && event.to === 'commit-ALL') {
        changed.push(event.file);
        explorer.showFiles(changed, session);
        pane.showArrived(event.file);
        started();
      }
    }
    if (!onion.complete) throw new Error('The server stopped halfway');
    pane.allArrived();
    started();
    if (onion.history.length === 1) say(`${branch.name} has no commits that ${target.name} doesn't have`);
  } catch (problem) {
    if (signal.aborted) return;
    setLoading(false);
    say(`Can't load ${branch.name}: ${problem.message}`);
  }
};
$('strip').addEventListener('waiting', () => say('Loading the commits', true));

try {
  const response = await fetch('/api/branches');
  if (!response.ok) throw new Error((await response.text()).trim());
  explorer.showBranches(await response.json(), change);
} catch (problem) {
  say(`Can't list the branches: ${problem.message}`);
}
