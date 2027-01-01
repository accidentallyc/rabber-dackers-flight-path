// The review sessions: what you are doing on each branch. They only live as long as the page is open.
import { createFlightReview } from './flight-review.js';

const sessions = new Map();

const createSession = () => ({ flight: createFlightReview() });

/** The review session of a branch. It starts the first time that the branch loads, whatever its target is. */
export const sessionOf = branch => {
  if (!sessions.has(branch)) sessions.set(branch, createSession());
  return sessions.get(branch);
};
