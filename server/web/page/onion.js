// The onion diff of a PR: which files each commit changed. It fills up while the server streams it.
// The content of a file is loaded apart from it, see onion-content.js.
import { createContent } from './onion-content.js';
import { events } from './stream.js';

export const createOnion = () => {
  // history[0] is commit-BASE, and commit-ALL comes after the last commit.
  const history = [{ hash: 'commit-BASE' }], names = [];
  const files = new Map(), changes = [new Map()], indexOf = new Map();
  let ALL = 1, base = '', complete = false;

  const add = event => {
    if (event.type === 'commits') {
      base = event.base;
      for (const commit of event.commits) {
        indexOf.set(commit.hash, history.length);
        history.push(commit);
        changes.push(new Map());
      }
      ALL = history.length;
      indexOf.set('commit-ALL', ALL);
      changes.push(new Map());
    } else if (event.type === 'file') {
      names.push(event.file);
      files.set(event.file, event);
    } else if (event.type === 'change') {
      changes[indexOf.get(event.to)].set(event.file, event);
    } else if (event.type === 'done') complete = true;
  };

  /** The last commit up to i that changed the file, or 0 when that is none. */
  const lastChange = (name, i) => {
    let last = i;
    while (last > 0 && !changes[last].has(name)) last = last === ALL ? 0 : last - 1;
    return last;
  };

  // A binary file has no edits. That counts for one commit only: the file can be text before it or after it.
  const hasNoText = (name, i) => {
    const last = lastChange(name, i);
    if (last === 0) return !!files.get(name).noText;
    const { noText, isTextAfter } = changes[last].get(name);
    return !!noText && (last === i || !isTextAfter);
  };

  /** Loads the content of a file, to show it on commit i. Nothing here holds on to it, so it is gone when the panel lets go. */
  const load = async (name, i, signal) => {
    const content = createContent({ ALL, indexOf, onAll: i === ALL });
    const query = new URLSearchParams({ base, tip: history.at(-1).hash, of: i === ALL ? 'all' : 'commits' });
    for await (const event of events(`/api/content?${query}&file=${files.get(name).query}`, { signal })) {
      if (event.type === 'error') throw new Error(event.message);
      content.add(event);
    }
    if (!content.complete) throw new Error('The server stopped halfway');
    // A change must never go missing without a word.
    if (changes.some((files, k) => content.covers(k) && files.has(name) && !content.has(k))) throw new Error('A change of this file is missing');
    return content;
  };

  return {
    add, history, names, lastChange, hasNoText, load,
    get ALL() { return ALL; },
    get complete() { return complete; },
    changed: (name, i) => changes[i].has(name),
    /** Every file that commit i changed. Only right once it is complete. */
    filesOf: i => [...changes[i].keys()],
  };
};
