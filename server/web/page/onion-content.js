// The content of one file in an onion diff: its text at commit-BASE, and its patches. The review pane plays these.
// The shape of a patch is in features/onion-diff.feature.

// A whole-line edit starts at col 1 and ends with a line break. Its marker is sideways.
const wholeLines = e => e.start.col === 1 && (!e.remove || e.remove.endsWith('\n')) && (!e.add || e.add.endsWith('\n'));

/**
 * It either has the one patch of ALL, when `onAll` is true, or the patch of every commit.
 * `ALL` is the number of commit-ALL, and `indexOf` gives the number of a commit by its hash.
 */
export const createContent = ({ ALL, indexOf, onAll }) => {
  const patches = new Map(); // by the number of their commit
  let text = '', complete = false;

  const add = event => {
    if (event.type === 'text') text = event.text;
    else if (event.type === 'patch') patches.set(indexOf.get(event.to), event);
    else if (event.type === 'done') complete = true;
  };

  const baseOf = i => i === ALL ? 0 : i - 1;
  const remember = make => {
    const known = new Map();
    return i => {
      if (!known.has(i)) known.set(i, make(i));
      return known.get(i);
    };
  };

  // The text of a file after commit i. The server only sends the text at commit-BASE, and the patches give the rest.
  const textAt = i => {
    i = lastChange(i);
    return i === 0 ? text : textAfter(i);
  };
  // The last commit up to i that changed the file, or 0 when that is none.
  const lastChange = i => {
    while (i > 0 && !patches.has(i)) i = baseOf(i);
    return i;
  };
  // A binary file has no edits. That counts for one commit only: the file can be text before it or after it.
  const noEdits = i => !!patches.get(i)?.noText;
  const textAfter = remember(i => {
    if (noEdits(i)) return patches.get(i).after ?? '';
    const before = textAt(baseOf(i)), parts = [];
    let old = 0;
    for (const { at, remove, add } of placed(i)) {
      parts.push(before.slice(old, at), add);
      old = at + remove.length;
    }
    return parts.join('') + before.slice(old);
  });

  // The edits of commit i, with their place in the old text counted from its start.
  const placed = remember(i => {
    const edits = patches.get(i)?.edits || [];
    if (!edits.length) return edits;
    const before = textAt(baseOf(i)), lines = [0];
    for (let at = before.indexOf('\n'); at >= 0; at = before.indexOf('\n', at + 1)) lines.push(at + 1);
    return edits.map(e => ({ ...e, at: lines[e.start.line - 1] + e.start.col - 1, whole: wholeLines(e) }));
  });

  // Move a place across commit i: from its old text to its new text, or back.
  const forward = (pos, i) => {
    let shift = 0;
    for (const { at, remove, add } of placed(i)) {
      if (pos <= at) break;
      if (pos < at + remove.length) return at + shift;
      shift += add.length - remove.length;
    }
    return pos + shift;
  };
  const back = (pos, i) => {
    let shift = 0;
    for (const { at, remove, add } of placed(i)) {
      if (pos <= at + shift) break;
      if (pos < at + shift + add.length) return at;
      shift += add.length - remove.length;
    }
    return pos - shift;
  };

  // Markers for the other commits, placed in the text of commit `now`. The nearest commit wins a spot.
  // Text that a past commit added is regular text, so only past deletions get a marker.
  const markersAt = now => {
    if (now === ALL) return []; // Everything is in this one commit.
    const spots = new Map();
    const put = (at, marker) => {
      const key = at + (marker.whole ? ' sideways' : '');
      if (!spots.has(key)) spots.set(key, { at, ...marker });
    };
    // Without edits there is no way to tell where a place ends up, so the markers stop at such a commit.
    for (let i = now + 1; i < ALL && !noEdits(i); i++) for (const e of placed(i)) {
      const move = pos => { for (let k = i - 1; k > now; k--) pos = back(pos, k); return pos; };
      if (e.remove) put(move(e.at), { sign: '-', commit: i, when: 'future', whole: e.whole });
      if (e.add) put(move(e.at + e.remove.length), { sign: '+', commit: i, when: 'future', whole: e.whole });
    }
    for (let i = now - 1; i > 0 && !noEdits(i + 1); i--) {
      let shift = 0;
      for (const e of placed(i)) {
        let pos = e.at + shift;
        shift += e.add.length - e.remove.length;
        for (let k = i + 1; k <= now; k++) pos = forward(pos, k);
        if (e.remove) put(pos, { sign: '-', commit: i, when: 'past', whole: e.whole, text: e.remove });
      }
    }
    return [...spots.values()].sort((a, b) => a.at - b.at);
  };

  return {
    add, textAt, placed, baseOf, markersAt,
    get complete() { return complete; },
    /** Says if the patch of commit i is here. */
    has: i => patches.has(i),
    /** Says if this is enough to show commit i. */
    covers: i => onAll === (i === ALL),
  };
};
