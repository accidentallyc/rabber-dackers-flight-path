// The review sessions: what you are doing on each branch. They only live as long as the page is open.
import { createFlightReview } from './flight-review.js';

const sessions = new Map();

// It gets a "hidden" event each time that a file is hidden or comes back.
const createSession = () => {
  const pinned = new Set(), hidden = new Set(), session = new EventTarget();
  const tellHidden = () => session.dispatchEvent(new Event('hidden'));
  return Object.assign(session, {
    flight: createFlightReview(),
    isPinned: file => pinned.has(file),
    togglePin: file => { if (!pinned.delete(file)) pinned.add(file); },
    isHidden: file => hidden.has(file),
    hide: file => { hidden.add(file); tellHidden(); },
    unhide: file => { hidden.delete(file); tellHidden(); },
  });
};

/** The review session of a branch. It starts the first time that the branch loads, whatever its target is. */
export const sessionOf = branch => {
  if (!sessions.has(branch)) sessions.set(branch, createSession());
  return sessions.get(branch);
};
