// The review sessions: what you are doing on each branch. They only live as long as the page is open.

const sessions = new Map();

const createSession = () => ({ /* the flight-review, the pinned files, and the hidden files */ });

/** The review session of a branch. It starts the first time that the branch loads, whatever its target is. */
export const sessionOf = branch => {
  /* give back the session that this branch has, or start one */
};
