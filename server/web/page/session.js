// The review sessions: what you are doing on each branch. They only live as long as the page is open.
import { createFlightReview } from './flight-review.js';

const sessions = new Map();

// "a/b/c.txt" is in "a/" and "a/b/". The slash at the end keeps "a/" apart from a file "a", and from "ab/".
const foldersOf = path => [...path.matchAll(/\/(?=.)/g)].map(({ index }) => path.slice(0, index + 1));

// It gets a "hidden" event each time that a file or a folder is hidden or comes back.
// A path is a file, or a folder when it ends with a slash. They are hidden apart from each other: a file that was hidden
// before its folder stays hidden when the folder comes back. And a hidden folder also hides what is added to it later.
const createSession = () => {
  const pinned = new Set(), hidden = new Set(), session = new EventTarget();
  const tellHidden = () => session.dispatchEvent(new Event('hidden'));
  return Object.assign(session, {
    flight: createFlightReview(),
    isPinned: file => pinned.has(file),
    togglePin: file => { if (!pinned.delete(file)) pinned.add(file); },
    /** True when the path is hidden by itself, or by a folder that it is in. */
    isHidden: path => hidden.has(path) || foldersOf(path).some(folder => hidden.has(folder)),
    isHiddenItself: path => hidden.has(path),
    hide: path => { hidden.add(path); tellHidden(); },
    unhide: path => { hidden.delete(path); tellHidden(); },
  });
};

/** The review session of a branch. It starts the first time that the branch loads, whatever its target is. */
export const sessionOf = branch => {
  if (!sessions.has(branch)) sessions.set(branch, createSession());
  return sessions.get(branch);
};
