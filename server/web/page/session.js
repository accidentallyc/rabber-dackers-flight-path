// The review sessions: what you are doing on each branch. They only live as long as the page is open.
import { createFlightReview } from './flight-review.js';

const sessions = new Map();

const createSession = () => {
  const pinned = new Set();
  return {
    flight: createFlightReview(),
    isPinned: file => pinned.has(file),
    togglePin: file => { if (!pinned.delete(file)) pinned.add(file); },
  };
};

/** The review session of a branch. It starts the first time that the branch loads, whatever its target is. */
export const sessionOf = branch => {
  if (!sessions.has(branch)) sessions.set(branch, createSession());
  return sessions.get(branch);
};
