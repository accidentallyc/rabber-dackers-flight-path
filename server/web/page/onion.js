// The onion diff of a PR: the data that the review pane plays. It fills up while the server streams it.
// The shape of a patch is in features/onion-diff.feature.

// A whole-line edit starts at col 1 and ends with a line break. Its marker is sideways.
const wholeLines = e => e.start.col === 1 && (!e.remove || e.remove.endsWith('\n')) && (!e.add || e.add.endsWith('\n'));

export const createOnion = () => {
  // history[0] is commit-BASE, and commit-ALL comes after the last commit.
  const history = [{ hash: 'commit-BASE' }], names = [];
  const base = new Map(), patches = [new Map()], indexOf = new Map();
  let ALL = 1, complete = false;

  const add = event => {
    if (event.type === 'commits') {
      for (const commit of event.commits) {
        indexOf.set(commit.hash, history.length);
        history.push(commit);
        patches.push(new Map());
      }
      ALL = history.length;
      indexOf.set('commit-ALL', ALL);
      patches.push(new Map());
    } else if (event.type === 'text') {
      names.push(event.file);
      base.set(event.file, event);
    } else if (event.type === 'patch') {
      patches[indexOf.get(event.to)].set(event.file, event);
    } else if (event.type === 'done') complete = true;
  };

  const baseOf = i => i === ALL ? 0 : i - 1;
  const remember = make => {
    const known = new Map();
    return (name, i) => {
      const key = i + ' ' + name;
      if (!known.has(key)) known.set(key, make(name, i));
      return known.get(key);
    };
  };

  // The text of a file after commit i. The server only sends the text at commit-BASE, and the patches give the rest.
  const textAt = (name, i) => {
    i = lastChange(name, i);
    return i === 0 ? base.get(name).text : textAfter(name, i);
  };
  // The last commit up to i that changed the file, or 0 when that is none.
  const lastChange = (name, i) => {
    while (i > 0 && !patches[i].has(name)) i = baseOf(i);
    return i;
  };
  // A binary file has no edits. That counts for one commit only: the file can be text before it or after it.
  const noEdits = (name, i) => !!patches[i].get(name)?.noText;
  const hasNoText = (name, i) => {
    const last = lastChange(name, i);
    if (last === 0) return !!base.get(name).noText;
    return noEdits(name, last) && (last === i || patches[last].get(name).after === undefined);
  };
  const textAfter = remember((name, i) => {
    if (noEdits(name, i)) return patches[i].get(name).after ?? '';
    const before = textAt(name, baseOf(i)), parts = [];
    let old = 0;
    for (const { at, remove, add } of placed(name, i)) {
      parts.push(before.slice(old, at), add);
      old = at + remove.length;
    }
    return parts.join('') + before.slice(old);
  });

  // The edits of commit i, with their place in the old text counted from its start.
  const placed = remember((name, i) => {
    const edits = patches[i].get(name)?.edits || [];
    if (!edits.length) return edits;
    const text = textAt(name, baseOf(i)), lines = [0];
    for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) lines.push(at + 1);
    return edits.map(e => ({ ...e, at: lines[e.start.line - 1] + e.start.col - 1, whole: wholeLines(e) }));
  });

  // Move a place across commit i: from its old text to its new text, or back.
  const forward = (name, pos, i) => {
    let shift = 0;
    for (const { at, remove, add } of placed(name, i)) {
      if (pos <= at) break;
      if (pos < at + remove.length) return at + shift;
      shift += add.length - remove.length;
    }
    return pos + shift;
  };
  const back = (name, pos, i) => {
    let shift = 0;
    for (const { at, remove, add } of placed(name, i)) {
      if (pos <= at + shift) break;
      if (pos < at + shift + add.length) return at;
      shift += add.length - remove.length;
    }
    return pos - shift;
  };

  // Markers for the other commits, placed in the text of commit `now`. The nearest commit wins a spot.
  // Text that a past commit added is regular text, so only past deletions get a marker.
  const markersAt = (name, now) => {
    if (now === ALL) return []; // Everything is in this one commit.
    const spots = new Map();
    const put = (at, marker) => {
      const key = at + (marker.whole ? ' sideways' : '');
      if (!spots.has(key)) spots.set(key, { at, ...marker });
    };
    // Without edits there is no way to tell where a place ends up, so the markers stop at such a commit.
    for (let i = now + 1; i < history.length && !noEdits(name, i); i++) for (const e of placed(name, i)) {
      const move = pos => { for (let k = i - 1; k > now; k--) pos = back(name, pos, k); return pos; };
      if (e.remove) put(move(e.at), { sign: '-', commit: i, when: 'future', whole: e.whole });
      if (e.add) put(move(e.at + e.remove.length), { sign: '+', commit: i, when: 'future', whole: e.whole });
    }
    for (let i = now - 1; i > 0 && !noEdits(name, i + 1); i--) {
      let shift = 0;
      for (const e of placed(name, i)) {
        let pos = e.at + shift;
        shift += e.add.length - e.remove.length;
        for (let k = i + 1; k <= now; k++) pos = forward(name, pos, k);
        if (e.remove) put(pos, { sign: '-', commit: i, when: 'past', whole: e.whole, text: e.remove });
      }
    }
    return [...spots.values()].sort((a, b) => a.at - b.at);
  };

  return {
    add, history, names, textAt, placed, baseOf, markersAt,
    get ALL() { return ALL; },
    get complete() { return complete; },
    changed: (name, i) => patches[i].has(name),
    hasNoText,
  };
};
