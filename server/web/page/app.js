// Connects the nav pane, the server and the review pane.
import { $, move, spatial } from './motion.js';
import { createOnion } from './onion.js';
import { events } from './stream.js';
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

let timer = 0, stream = new AbortController(), chosen = null;
const change = (choice, grace = GRACE) => {
  chosen = choice;
  setLoading(true);
  say(`Loading ${choice.branch.name}`, true);
  clearTimeout(timer);
  stream.abort(); // whatever is still loading is not wanted any more
  timer = setTimeout(() => load(choice), grace);
};
// Loads the same branch again, to pick up what was fetched since. Simple on purpose: it starts at ALL, like any load.
$('refresh').onclick = () => {
  move($('refresh').firstChild, [{ transform: 'none' }, { transform: 'rotate(1turn)' }], spatial);
  change(chosen, 0);
};

const load = async ({ branch, target }) => {
  const { signal } = stream = new AbortController();
  const onion = createOnion(), changed = [];
  let session = null;
  window.onionDiff = onion; // for the checks
  const query = new URLSearchParams({ target: target.ref, branch: branch.ref });
  const started = () => { setLoading(false); say(pane.isWaiting() ? `Loading ${branch.name}` : '', true); };
  try {
    for await (const event of events('/api/review?' + query, { signal })) {
      if (signal.aborted) return;
      if (event.type === 'error') throw new Error(event.message);
      onion.add(event);
      if (event.type === 'commits') {
        // The session swaps together with what is on screen. Until then you are still reviewing the branch before it.
        session = sessionOf(branch.ref);
        const review = { branch: branch.ref, target: target.ref, session };
        pane.open(onion, review);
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
