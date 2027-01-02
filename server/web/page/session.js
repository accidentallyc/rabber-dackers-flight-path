// The review sessions: what you are doing on each branch. The server keeps them, so they are still there after a restart.
import { createFlightReview } from './flight-review.js';
import { createReviewed } from './reviewed.js';
import { openSaved } from './saved.js';

const sessions = new Map();

// "a/b/c.txt" is in "a/" and "a/b/". The slash at the end keeps "a/" apart from a file "a", and from "ab/".
const foldersOf = path => [...path.matchAll(/\/(?=.)/g)].map(({ index }) => path.slice(0, index + 1));

// It gets a "hidden" event each time that a file or a folder is hidden or comes back.
// A path is a file, or a folder when it ends with a slash. They are hidden apart from each other: a file that was hidden
// before its folder stays hidden when the folder comes back. And a hidden folder also hides what is added to it later.
const createSession = saved => {
  const pathsOf = kind => new Set(saved.items.filter(item => item.kind === kind).map(item => item.path));
  const pinned = pathsOf('pinned'), hidden = pathsOf('hidden'), session = new EventTarget();
  let commit = saved.items.find(item => item.kind === 'commit')?.hash ?? null;
  const set = (kind, paths, path, on) => {
    const id = `${kind} ${path}`;
    if (on) { paths.add(path); saved.put(id, { kind, path }); } else { paths.delete(path); saved.remove(id); }
  };
  const setHidden = (path, on) => {
    set('hidden', hidden, path, on);
    session.dispatchEvent(new Event('hidden'));
  };
  return Object.assign(session, {
    flight: createFlightReview(saved),
    reviewed: createReviewed(saved),
    /** The hash of the commit you were on, or null for ALL. */
    commit: () => commit,
    goTo: hash => {
      if (hash === commit) return;
      commit = hash;
      if (hash) saved.put('commit', { kind: 'commit', hash }); else saved.remove('commit');
    },
    isPinned: file => pinned.has(file),
    togglePin: file => set('pinned', pinned, file, !pinned.has(file)),
    /** True when the path is hidden by itself, or by a folder that it is in. */
    isHidden: path => hidden.has(path) || foldersOf(path).some(folder => hidden.has(folder)),
    isHiddenItself: path => hidden.has(path),
    hide: path => setHidden(path, true),
    unhide: path => setHidden(path, false),
  });
};

/** Gives the review session of a branch, whatever its target is. It starts the first time that the branch loads. */
export const sessionOf = branch => {
  if (!sessions.has(branch)) {
    const opening = openSaved(branch).then(createSession);
    sessions.set(branch, opening);
    opening.catch(() => sessions.delete(branch)); // so the next time tries again
  }
  return sessions.get(branch);
};
