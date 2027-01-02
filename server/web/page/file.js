// Draws one file, and plays its edits on the text.
import { $, GLIDE, effects, el, move, spatial, spatialFast, still, stroke, wait } from './motion.js';

// --- A box holds the words that an edit adds to or removes from one line ---
const boxOf = (text, cls) => {
  const box = el('span', 'box ' + cls), inner = el('span'), words = [];
  let col = 0;
  box.append(el('b'), inner);
  for (const part of text.match(/\s+|\S+/g) || []) {
    if (part.trim()) { const word = el('i', '', part); inner.append(word); words.push({ word, col }); }
    else inner.append(part);
    col += part.length;
  }
  return { box, words, length: text.length };
};
const setWidth = (node, chars) => {
  const width = getComputedStyle(node).width;
  node.style.width = chars + 'ch';
  move(node, [{ width }, { width: chars + 'ch' }], spatialFast);
};
// Walks over the characters of several boxes, one box after another. Long edits go faster.
const walk = (boxes, alive, step) => new Promise(done => {
  const total = boxes.reduce((n, b) => n + b.length, 0), pace = Math.min(45, 2200 / total), begin = performance.now();
  let shown = 0;
  const frame = now => {
    if (!alive()) return done();
    const until = still.matches ? total : Math.min(total, Math.floor(Math.max(0, now - begin) / pace) + 1);
    let first = 0;
    for (const box of boxes) {
      const from = Math.max(0, shown - first), to = Math.min(box.length, until - first);
      if (to > from) step(box, from, to);
      first += box.length;
    }
    shown = until;
    shown < total ? requestAnimationFrame(frame) : done();
  };
  requestAnimationFrame(frame);
});
// Words glide down one by one, and the green box grows with them.
const addStep = ({ box, words }, from, to) => {
  setWidth(box, to);
  for (const { word, col } of words) if (col >= from && col < to) {
    word.style.opacity = 1;
    move(word, [{ transform: GLIDE }, { transform: 'none' }], spatial);
    move(word, [{ opacity: 0 }, { opacity: 1 }], effects);
  }
};
// Words glide up one by one, and the red box shrinks with them.
const deleteStep = ({ box, words, length }, from, to) => {
  for (const { word, col } of words) if (col >= from && col < to) {
    word.style.opacity = 0;
    move(word, [{ transform: 'none' }, { transform: GLIDE }], spatial);
    move(word, [{ opacity: 1 }, { opacity: 0 }], effects);
  }
  setWidth(box, length - to);
};

// --- Markers ---
const icon = sign => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 6h9${sign === '+' ? 'M6 1.5v9' : ''}" ${stroke}/></svg>`;
const tip = $('tip');
export const hideTip = () => { tip.hidden = true; };
const showTip = (marker, text) => {
  tip.textContent = text.replace(/\n$/, '');
  tip.hidden = false;
  const m = marker.getBoundingClientRect(), t = tip.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, m.left)) + 'px';
  tip.style.top = (m.top - t.height - 3 > 0 ? m.top - t.height - 3 : m.bottom + 5) + 'px';
};
const markerOf = ({ sign, commit, when, text }, onion, go) => {
  const spot = el('span', 'spot'), marker = el('button', 'marker ' + when);
  marker.type = 'button';
  marker.innerHTML = icon(sign);
  marker.setAttribute('aria-label', when === 'now' ? `This commit deleted "${text}"`
    : `Commit ${onion.history[commit].short} ${sign === '+' ? 'adds' : 'deletes'} text here. Go to it.`);
  if (when !== 'now') marker.onclick = () => go(commit);
  if (text) {
    marker.onmouseenter = marker.onfocus = () => showTip(marker, text);
    marker.onmouseleave = marker.onblur = hideTip;
  }
  spot.append(marker);
  return { spot, marker };
};

// --- Rows: a line number, the text, and room for a marker row above ---
const rowOf = shut => {
  const row = el('div', 'row' + (shut ? ' shut' : '')), num = el('div', 'num'), text = el('div', 'text');
  num.append(el('b'));
  row.append(num, text);
  return Object.assign(row, { num, text });
};
// The rows without the message boxes between them.
const rowsIn = file => [...file.querySelectorAll(':scope > .row')];
/** The rows that are left once every edit has played. So row 0 is line 1 of the file after the current commit. */
export const liveRows = scroller => scroller.firstChild ? rowsIn(scroller.firstChild).filter(row => !row.going) : [];
const tidy = file => {
  const rows = rowsIn(file).filter(r => !r.classList.contains('shut'));
  rows.forEach((row, i) => {
    row.classList.toggle('marks', !!row.querySelector('.marker:not(.wait)'));
    // The empty text after the last line break is not a line.
    row.num.firstChild.textContent = i === rows.length - 1 && !row.text.textContent ? '' : i + 1;
  });
};

/**
 * Draws a file as it was before commit `now`, and returns its edits, ready to play. `go` moves to another commit.
 * The edits with their number in `played` have played before, so they are drawn the way that they end.
 */
export const drawFile = (scroller, { onion, content, now, played, alive, go }) => {
  const before = content.textAt(content.baseOf(now)), markers = content.markersAt(now), plays = [], finishes = [];
  const file = el('div', 'rows');
  // The old line that is being drawn, and the line where its text ends up once the edits so far have played.
  let row = rowOf(), landing = row, old = 0, at = 0;
  file.append(row);
  scroller.replaceChildren(file);
  const put = (m, target) => (m.whole ? target.num : target.text).append(markerOf(m, onion, go).spot);
  const markersHere = () => { while (markers.length && markers[0].at <= at) put(markers.shift(), row); };
  // Adds text that stays, in the longest runs without a line break or a marker in them.
  const keep = text => {
    for (let from = 0; from < text.length;) {
      markersHere();
      const line = text.indexOf('\n', from), marker = markers.length ? from + markers[0].at - at : Infinity;
      const to = Math.min(line < 0 ? text.length : line, marker);
      if (to > from) row.text.append(text.slice(from, to));
      else file.append(landing = row = rowOf());
      at += Math.max(1, to - from);
      from += Math.max(1, to - from);
    }
  };
  for (const [number, e] of content.placed(now).entries()) {
    keep(before.slice(old, e.at));
    markersHere();
    old = e.at + e.remove.length;
    const gone = e.remove ? e.remove.split('\n') : [], come = e.add ? e.add.split('\n') : [];
    if (e.whole) { gone.pop(); come.pop(); }
    const here = row, dels = [], adds = [], closing = [], opening = [], waiting = [];
    let pos = at;
    const addPiece = (text, target, last) => {
      const box = boxOf(text, 'ins'), end = pos + text.length;
      while (markers.length && (markers[0].at < end || (markers[0].at === end && !last))) {
        const m = markers.shift(), { spot, marker } = markerOf(m, onion, go);
        marker.classList.add('wait');
        waiting.push(marker);
        if (m.whole) target.num.append(spot); else { spot.style.left = m.at - pos + 'ch'; box.box.append(spot); }
      }
      pos = end + 1;
      target.text.append(box.box);
      adds.push(box);
    };
    const delPiece = (text, target) => {
      const box = boxOf(text, 'del');
      box.box.style.width = text.length + 'ch';
      target.text.append(box.box);
      dels.push(box);
    };
    let deleted = null, tail = null, tailTo = null;
    if (e.remove) {
      deleted = markerOf({ sign: '-', when: 'now', text: e.remove });
      deleted.marker.classList.add('wait');
      (e.whole ? here.num : here.text).append(deleted.spot);
    }
    if (e.whole) {
      for (const text of gone) { const r = rowOf(); here.before(r); delPiece(text, r); closing.push(r); }
      for (const text of come) { const r = rowOf(true); here.before(r); addPiece(text, r); opening.push(r); }
    } else {
      // Line by line: the first removed line gives way to the first added line, and so on.
      const rows = [here], count = Math.max(gone.length, come.length, 1);
      for (let i = 0; i < count; i++) {
        if (i) {
          const isNew = i >= Math.max(gone.length, 1), r = rowOf(isNew);
          file.append(r); // everything above it is drawn already, also the new lines of another edit on the same old line
          rows.push(r);
          if (isNew) opening.push(r); else if (i >= Math.max(come.length, 1)) closing.push(r);
        }
        if (i < gone.length) delPiece(gone[i], rows[i]);
        if (i < come.length) addPiece(come[i], rows[i], i === come.length - 1);
      }
      // The text after the edit starts on the last old line and ends up on the last new one.
      row = rows[Math.max(gone.length, 1) - 1];
      const last = rows[Math.max(come.length, 1) - 1];
      // Another edit on the same old line can have moved that line's text already, and then this text goes there too.
      tailTo = last === here ? landing : last;
      if (row !== last) { tail = el('span'); row.text.append(tail); }
      landing = tailTo;
    }
    at += e.add.length;
    const moveTail = () => { if (tail) { while (tail.nextSibling) tailTo.text.append(tail.nextSibling); tail.remove(); tail = null; } };
    const anchor = (dels[0] || adds[0]).box;
    for (const r of closing) r.going = true;
    if (played.has(number)) {
      finishes.push(() => {
        for (const { box } of dels) box.remove();
        moveTail();
        for (const r of closing) r.remove();
        for (const r of opening) r.classList.remove('shut');
        for (const { box, words, length } of adds) {
          box.style.width = length + 'ch';
          for (const { word } of words) word.style.opacity = 1;
        }
        for (const marker of [...deleted ? [deleted.marker] : [], ...waiting]) marker.classList.remove('wait');
      });
      continue;
    }
    // Each `yield` ends a part of the animation. A pause waits for the end of the part that is playing.
    plays.push({ number, anchor, play: async function* () {
      if (dels.length) {
        for (const { box, length } of dels) setWidth(box.firstChild, length);
        await wait(450);
        yield 'marked red';
        for (const { box } of dels) box.firstChild.style.width = '100%';
        deleted.marker.classList.remove('wait');
        move(deleted.marker, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], spatialFast);
        tidy(file);
        await wait(300);
        yield 'marker shown';
        await walk(dels, alive, deleteStep);
        await wait(150);
        for (const { box } of dels) box.remove();
        yield 'deleted';
      }
      moveTail();
      for (const r of closing) r.classList.add('shut');
      for (const r of opening) r.classList.remove('shut');
      tidy(file);
      if (closing.length) setTimeout(() => closing.forEach(r => r.remove()), still.matches ? 0 : 700);
      if (opening.length || closing.length) {
        await wait(220);
        yield 'lines opened and closed';
      }
      if (adds.length) await walk(adds, alive, addStep);
      for (const m of waiting) m.classList.remove('wait');
      if (alive()) tidy(file);
      await wait(200);
    } });
  }
  keep(before.slice(old));
  at = Infinity;
  markersHere();
  for (const finish of finishes) finish(); // at the end, because the text after an edit can move along with it
  // Room for the message icon left of a long line number.
  file.style.setProperty('--more', Math.max(0, String(file.children.length).length - 2) + 'ch');
  tidy(file);
  return plays;
};
