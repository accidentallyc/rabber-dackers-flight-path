// The review pane: the diff panels, and the timeline below them.
import { $, el, move, spatial, spatialFast, still, stroke } from './motion.js';
import { drawFile, hideTip } from './file.js';
import * as comments from './comments.js';

const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z"/></svg>';
const REPLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4v5h-5" ${stroke}/></svg>`;
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.1v13.8a1 1 0 0 0 1.5.9l11-6.9a1 1 0 0 0 0-1.8l-11-6.9A1 1 0 0 0 8 5.1z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7.5 5h2A1.5 1.5 0 0 1 11 6.5v11A1.5 1.5 0 0 1 9.5 19h-2A1.5 1.5 0 0 1 6 17.5v-11A1.5 1.5 0 0 1 7.5 5zM14.5 5h2A1.5 1.5 0 0 1 18 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 14.5 5z"/></svg>';
const HIDE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6ZM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM4 4l16 16" ${stroke.replace('2.6', '2')}/></svg>`;
const CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" ${stroke}/></svg>`;
const LEAST = 240; // the smallest width of a panel

const strip = $('strip'), timeline = $('timeline');
const panels = new Map(), widths = new Map();
let shown = []; // the panels, from left to right
let onion = null, session = null, current = 0, wanted = 0, dots = [];

// --- What the app does with the pane ---

/**
 * Starts on a new PR, at ALL. The panels appear while the patches arrive. `review` is its { branch, target, session }, with the refs of both branches.
 * With `stay` it starts on the commit that you are on now. Its panels appear once every change has arrived.
 */
export const open = (next, review, { stay = false } = {}) => {
  const hash = stay && onion?.history[wanted]?.hash; // nothing on ALL
  onion = next;
  session?.removeEventListener('hidden', updatePanels);
  session = review.session;
  session.addEventListener('hidden', updatePanels);
  comments.open({ onion, ...review });
  panels.forEach(stop);
  panels.clear();
  shown = [];
  widths.clear();
  strip.replaceChildren();
  strip.scrollLeft = 0;
  hideTip();
  drawTimeline();
  // Your commit can be gone, such as after a rebase. Then you are on ALL.
  const kept = hash ? onion.history.findIndex(commit => commit.hash === hash) : -1;
  wanted = kept > 0 ? kept : onion.ALL;
  current = wanted === onion.ALL ? wanted : 0; // 0 has no panels, so the ones of ALL don't flash by
  mark(wanted);
};

/** A file changed in the whole PR has arrived. */
export const showArrived = name => {
  if (current === onion.ALL && isWanted(name) && !panels.has(name)) addPanel(name);
};

/** Every change has arrived, so every commit can play now. */
export const allArrived = () => {
  showReviewed();
  if (wanted !== current) return go(wanted);
  updatePanels(); // adds the pinned files that the whole PR didn't change, such as one that a later commit deletes again
};

/** True while a commit is chosen that can't play yet, because its changes are still on their way. */
export const isWaiting = () => !!onion && wanted !== current;

// --- Diff panels: one for each file the commit changed, plus the pinned ones, without the hidden ones ---
// A pinned file that ALL didn't change waits until everything has arrived. Before that, its change can still be on its way.
const isWanted = name => !session.isHidden(name) && (onion.changed(name, current) || (session.isPinned(name) && onion.complete));
// Pinned panels are on the left. Next to that, the order is the one in which the server sends the files.
// Pinning a panel doesn't move it at once: it goes to the left when you move to a commit.
const byPlace = (a, b) => session.isPinned(b.name) - session.isPinned(a.name) || a.place - b.place;

const panelOf = name => {
  const node = el('section', 'panel'), bar = el('div', 'bar'), pin = el('button'), hide = el('button'), check = el('button'), player = el('button');
  const title = el('h2'), note = el('small'), file = el('div', 'file');
  const panel = { name, place: onion.names.indexOf(name), node, file, note, check, player, run: 0 }; // reset gives it the rest
  pin.type = hide.type = check.type = player.type = 'button';
  pin.innerHTML = PIN;
  hide.innerHTML = HIDE;
  check.innerHTML = CHECK;
  pin.setAttribute('aria-label', 'Pin ' + name);
  pin.setAttribute('aria-pressed', session.isPinned(name));
  hide.setAttribute('aria-label', 'Hide ' + name);
  check.setAttribute('aria-label', `Mark ${name} as reviewed`);
  showTool(panel, 'Play'); // it waits until its content is there
  pin.onclick = () => {
    session.togglePin(name);
    pin.setAttribute('aria-pressed', session.isPinned(name));
    showReviewed(); // a pinned file counts for more commits
    move(pin.firstChild, [{ transform: 'translateY(-6px) rotate(-14deg)' }, { transform: 'none' }], spatialFast);
  };
  hide.onclick = () => session.hide(name);
  check.onclick = () => {
    session.reviewed.toggleFile(commitAt(onion.lastChange(name, current)), name);
    showReviewed();
    move(check.firstChild, [{ transform: 'scale(.5)' }, { transform: 'none' }], spatialFast);
  };
  player.onclick = () => tools[panel.tool].press(panel);
  file.tabIndex = 0;
  file.setAttribute('aria-label', 'Diff of ' + name);
  file.addEventListener('scroll', pump);
  title.append(name, note);
  bar.append(pin, hide, check, player);
  node.append(bar, title, file);
  file.panel = panel;
  comments.attach(panel);
  return panel;
};

const addPanel = name => {
  const panel = panelOf(name), after = shown.findIndex(other => byPlace(panel, other) < 0), at = after < 0 ? shown.length : after;
  const left = shown[at - 1], right = shown[at];
  panels.set(name, panel);
  shown.splice(at, 0, panel);
  // Only what is next to it changes, so the other panels keep their place, their focus and what they are playing.
  if (left && right) right.node.previousSibling.remove();
  const nodes = [...left ? [dividerOf(left, panel)] : [], panel.node, ...right ? [dividerOf(panel, right)] : []];
  if (right) right.node.before(...nodes); else strip.append(...nodes);
  setWidth(panel); // at once, because a narrow panel would leave room for the ones after it, and load them too
  move(panel.node, [{ transform: 'translateX(60px)' }, { transform: 'none' }], spatial);
  reset(panel);
  sizeSoon();
};

const removePanel = panel => {
  const at = shown.indexOf(panel), left = shown[at - 1], right = shown[at + 1];
  stop(panel);
  panels.delete(panel.name);
  shown.splice(at, 1);
  if (left) panel.node.previousSibling.remove();
  if (right) panel.node.nextSibling.remove();
  if (left && right) right.node.before(dividerOf(left, right));
  panel.node.remove();
  hideTip();
  sizeSoon();
};
/** Adds and removes panels on the current commit. The ones that stay are left alone. */
const updatePanels = () => {
  for (const panel of [...shown]) if (session.isHidden(panel.name)) removePanel(panel);
  for (const name of onion.names) if (isWanted(name) && !panels.has(name)) addPanel(name);
};

// Stops what a panel is playing or loading.
const stop = panel => {
  panel.run++;
  panel.loading?.abort();
  panel.loading = null;
  panel.drawn = false;
  panel.plays = [];
  panel.readyAt = Infinity;
  panel.goOn = null; // set while a paused panel stands still halfway through an edit
  panel.busy = false; // true from the start of an edit until its end, also while it is paused
  panel.skipsQueue = false; // true once you press play or replay: then it doesn't wait for the other panels
};
// Back to before the current commit. What is on screen stays until the new text is there.
const reset = panel => {
  stop(panel);
  panel.paused = false;
  panel.played = new Set(); // the numbers of the edits that have played
  panel.scrolled = { left: 0, top: 0 };
  panel.problem = ''; // why it could not be loaded
  if (!panel.content?.covers(current)) panel.content = null;
  if (!panel.file.firstChild) panel.commit = current; // the commit of the text on screen, and so of the comments on it
  showNote(panel);
  showCheck(panel);
  hideTip();
  loadSoon();
};
const showNote = panel => {
  const note = el('small');
  note.textContent = panel.problem ? `Can't load: ${panel.problem}`
    : onion.hasNoText(panel.name, current) ? 'no text to show'
    : onion.changed(panel.name, current) ? '' : 'not changed in this commit';
  panel.note.replaceWith(note);
  panel.note = note;
};

// --- What has been reviewed ---
// Hidden files count too, so these are all the files that it changed.
const commitAt = i => ({
  hash: onion.history[i].hash,
  files: onion.filesOf(i),
  carried: onion.names.filter(name => session.isPinned(name) && isCarried(name, i)).map(file => ({ commit: onion.history[onion.lastChange(file, i)].hash, file })),
});
// A file that an earlier commit changed, and this one didn't.
const isCarried = (name, i) => !onion.changed(name, i) && onion.lastChange(name, i) > 0;
// Stub: it is not decided what the checkmark does on ALL, or on a pinned file that only a later commit changes. For now
// it is not there.
const showCheck = ({ name, check }) => {
  check.hidden = current === onion.ALL || !(onion.changed(name, current) || (session.isPinned(name) && isCarried(name, current)));
  if (check.hidden) return;
  const commit = onion.history[onion.lastChange(name, current)].hash; // a pinned file keeps the tick of the commit that changed it
  check.setAttribute('aria-pressed', session.reviewed.isFileReviewed({ commit, file: name }));
};
const commits = () => onion.history.slice(1).map((_, i) => commitAt(i + 1));
// Stub: it is not decided how a reviewed commit or branch looks. For now its circle gets a small checkmark.
const showReviewed = () => {
  shown.forEach(showCheck);
  if (!onion.complete) return; // a commit could look reviewed while more of its files are on their way
  const { reviewed } = session, all = commits();
  const states = [...all.map(reviewed.isCommitReviewed), reviewed.isBranchReviewed(all)];
  dots.forEach((dot, i) => {
    dot.classList.toggle('reviewed', states[i]);
    dot.setAttribute('aria-label', dot.label + (states[i] ? ', reviewed' : ''));
  });
};
// Marks everything on the timeline circle that you are on, or unmarks it.
const toggleReviewed = () => {
  if (!onion.complete || isWaiting()) return; // which files and commits there are is only known then
  const { reviewed } = session, all = commits();
  if (current === onion.ALL) reviewed.toggleBranch(all);
  // Stub: it is not decided how to unmark one commit while ALL is marked. For now only ALL does that.
  // Once a new commit has come in, ALL is not reviewed any more, and then the circle works again.
  else if (reviewed.isBranchReviewed(all) && reviewed.isMarkedByAll(commitAt(current).hash)) return;
  else reviewed.toggleCommit(commitAt(current));
  showReviewed();
  bounce(dots[current - 1]);
};

// --- The content of a panel is only loaded while the panel is on screen ---
// Every line in the browser costs time, also in the panels that you are not looking at.
const load = async panel => {
  const id = panel.run, loading = panel.loading = new AbortController();
  if (!panel.content && !onion.hasNoText(panel.name, current)) try {
    const content = await onion.load(panel.name, current, loading.signal);
    if (id !== panel.run) return;
    panel.content = content;
  } catch (problem) {
    if (id === panel.run) fail(panel, problem);
    return;
  }
  panel.loading = null;
  draw(panel);
};
// It loads again when you press replay, or when the panel comes back on screen.
const fail = (panel, { message }) => {
  stop(panel);
  panel.problem = message;
  panel.file.replaceChildren(); // the text of another commit would be misleading
  panel.commit = current;
  showNote(panel);
  comments.showBoxes(panel);
  showTool(panel, 'Replay');
  pump(); // the others don't have to wait for it
};
// Stub for PF1: it is not decided what a panel does when it comes back. For now it looks the way that you left it: what
// has played is not played again, it is scrolled to the same place, and a paused panel is still paused.
const unload = panel => {
  if (panel.drawn) panel.scrolled = { left: panel.file.scrollLeft, top: panel.file.scrollTop };
  stop(panel);
  panel.content = null;
  panel.file.replaceChildren();
  panel.commit = current;
  if (panel.problem) { panel.problem = ''; showNote(panel); }
};
const draw = panel => {
  const id = panel.run, { file, scrolled } = panel;
  const goBack = scrolled.left || scrolled.top;
  if (!goBack) file.scrollTop = 0; // before drawing, because the browser has to lay out the page for it
  panel.drawn = true;
  panel.commit = current;
  if (onion.hasNoText(panel.name, current)) file.replaceChildren();
  else panel.plays = drawFile(file, { onion, content: panel.content, now: current, played: panel.played, alive: () => id === panel.run, go });
  comments.showBoxes(panel);
  if (goBack) file.scrollTo(scrolled);
  panel.readyAt = performance.now() + (still.matches ? 0 : 700);
  setTimeout(pump, still.matches ? 0 : 720);
};
// Not with getBoundingClientRect, because a panel that is still sliding in is not in its place yet.
const isOnScreen = ({ node }) => {
  const left = node.offsetLeft - strip.offsetLeft - strip.scrollLeft;
  return left < strip.clientWidth && left + node.offsetWidth > 0;
};
const loadOnScreen = () => {
  const seen = new Set(shown.filter(isOnScreen)); // all of them first, so the browser lays out the page once
  for (const panel of shown) {
    if (!seen.has(panel)) { if (panel.drawn || panel.loading || panel.problem || panel.file.firstChild) unload(panel); }
    else if (!panel.drawn && !panel.loading && !panel.problem) load(panel);
  }
};
const onNextFrame = work => {
  let planned = false;
  return () => {
    if (planned) return;
    planned = true;
    requestAnimationFrame(() => { planned = false; work(); });
  };
};
const loadSoon = onNextFrame(loadOnScreen);

// A panel plays when more than 50% of it is on screen, and a patch in it when the patch itself is on screen.
const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const mostlyVisible = panel => {
  const p = panel.node.getBoundingClientRect(), s = strip.getBoundingClientRect();
  return overlap(p, s) / (p.width * p.height) > 0.5;
};
const onScreen = (panel, { anchor }) => {
  const row = anchor.closest('.row'), r = row.getBoundingClientRect(), f = panel.file.getBoundingClientRect();
  // The text sits at the bottom of its row. A new line is still shut, and opens down from there.
  const top = row.classList.contains('shut') ? r.bottom : r.bottom - 22;
  return top >= f.top - 1 && top <= f.bottom - 22;
};
// Patches on screen play one after another: left to right, then top to bottom.
// A panel that you play yourself doesn't wait for the others, and a paused one doesn't hold them up.
const isPlaying = panel => panel.busy && !panel.paused;
// You pressed play or replay, but its text is still on its way. The others leave it its turn.
const isStarting = panel => panel.skipsQueue && !panel.paused && panel.readyAt > performance.now();
function pump() {
  let isTaken = shown.some(panel => isPlaying(panel) || isStarting(panel));
  for (const panel of shown) {
    if (panel.readyAt > performance.now()) continue;
    const next = panel.busy ? null : panel.plays.find(p => onScreen(panel, p));
    if (next && !panel.paused && (panel.skipsQueue || (!isTaken && mostlyVisible(panel)))) {
      isTaken = true;
      play(panel, next);
    }
    // Patches further down play when you scroll to them, so they don't count as waiting.
    showTool(panel, isPlaying(panel) ? 'Pause' : panel.busy || next ? 'Play' : 'Replay');
  }
}
const play = async (panel, patch) => {
  const id = panel.run;
  panel.busy = true;
  panel.plays.splice(panel.plays.indexOf(patch), 1);
  for await (const part of patch.play()) {
    if (panel.paused) await new Promise(done => { panel.goOn = done; });
    if (id !== panel.run) return;
  }
  if (id !== panel.run) return;
  panel.busy = false;
  panel.played.add(patch.number);
  pump();
};

// --- The button that plays, pauses or replays a panel. It shows what pressing it does ---
// Playing one panel pauses the one that plays. Replaying counts as playing, that part is Claude's pick.
const pauseOthers = panel => {
  for (const other of shown) if (other !== panel && (isPlaying(other) || isStarting(other))) other.paused = true;
};
const tools = {
  Play: { icon: PLAY, press: panel => {
    pauseOthers(panel);
    panel.skipsQueue = true;
    panel.paused = false;
    panel.goOn?.();
    panel.goOn = null;
    pump();
  } },
  Pause: { icon: PAUSE, press: panel => {
    panel.paused = true;
    pump();
  } },
  Replay: { icon: REPLAY, press: panel => {
    move(panel.player.firstChild, [{ transform: 'rotate(-180deg)' }, { transform: 'none' }], spatial);
    pauseOthers(panel);
    reset(panel);
    panel.skipsQueue = true;
    pump();
  } },
};
const showTool = (panel, tool) => {
  if (panel.tool === tool) return;
  panel.tool = tool;
  panel.player.innerHTML = tools[tool].icon;
  panel.player.setAttribute('aria-label', `${tool} ${panel.name}`);
};

// Dividers trade width between the two panels beside them. Widths are shares of the strip.
const setWidth = ({ name, node }) => {
  node.style.width = shown.length === 1 ? '100%' : `max(${LEAST}px, calc(${(widths.get(name) || 0.5) * 100}% - 12px))`;
};
const size = () => {
  shown.forEach(setWidth);
  loadSoon(); // another panel can be on screen now
  pump();
};
const sizeSoon = onNextFrame(size);
const dividerOf = (left, right) => {
  const divider = el('div', 'divider');
  divider.tabIndex = 0;
  divider.setAttribute('role', 'separator');
  divider.setAttribute('aria-orientation', 'vertical');
  divider.setAttribute('aria-label', `Resize ${left.name} and ${right.name}`);
  const drag = by => {
    const l = left.node.offsetWidth, r = right.node.offsetWidth, room = strip.clientWidth - 6;
    by = Math.max(LEAST - l, Math.min(r - LEAST, by));
    widths.set(left.name, (l + by + 12) / room);
    widths.set(right.name, (r - by + 12) / room);
    size();
  };
  divider.onpointerdown = e => { divider.setPointerCapture(e.pointerId); divider.x = e.clientX; e.preventDefault(); divider.focus({ focusVisible: false }); };
  divider.onpointermove = e => {
    if (!divider.hasPointerCapture(e.pointerId)) return;
    const edge = left.node.getBoundingClientRect().right;
    drag(e.clientX - divider.x);
    divider.x += left.node.getBoundingClientRect().right - edge;
  };
  divider.onkeydown = e => { const by = { ArrowLeft: -32, ArrowRight: 32 }[e.key]; if (by) { e.preventDefault(); drag(by); } };
  return divider;
};
// For now: the wheel scrolls right through the panels, or up and down inside the focused one.
strip.addEventListener('wheel', e => {
  if (e.ctrlKey || e.shiftKey || strip.scrollWidth <= strip.clientWidth + 1) return;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  if (e.target.closest?.('.panel')?.contains(document.activeElement)) return;
  e.preventDefault();
  strip.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 22 : 1);
}, { passive: false });
strip.addEventListener('scroll', () => { loadSoon(); pump(); });
new ResizeObserver(() => { loadSoon(); pump(); }).observe(strip); // also when the nav pane opens or closes
addEventListener('scroll', hideTip, true);

// --- The timeline: one circle for each commit in the PR, then ALL ---
const drawTimeline = () => {
  const stops = [...onion.history.slice(1), { short: 'ALL', letter: 'A', message: 'Every commit squashed into one' }];
  dots = stops.map(({ short, letter, message }, i) => {
    const dot = el('button');
    dot.type = 'button';
    dot.label = `${short}: ${message}`;
    dot.setAttribute('aria-label', dot.label);
    dot.append(el('i', '', letter), el('span', '', short));
    dot.onclick = () => i + 1 === wanted ? toggleReviewed() : go(i + 1); // a marker always goes to its commit
    dot.message = message;
    return dot;
  });
  // The refresh button stays in place after ALL, so it keeps spinning and keeps the focus.
  const refresh = $('refresh');
  while (timeline.firstChild !== refresh) timeline.firstChild.remove();
  refresh.before(...dots);
  $('footer').hidden = false;
};
const bounce = dot => move(dot.firstChild, [{ transform: 'scale(.5)' }, { transform: 'scale(1)' }], spatialFast);
const mark = commit => {
  $('message').textContent = dots[commit - 1].message;
  dots.forEach((dot, i) => i + 1 === commit ? dot.setAttribute('aria-current', 'step') : dot.removeAttribute('aria-current'));
  const dot = dots[commit - 1];
  timeline.scrollLeft = dot.offsetLeft - (timeline.clientWidth - dot.offsetWidth) / 2;
  bounce(dot);
};

function go(commit) {
  wanted = commit;
  mark(commit);
  // Which files a commit changed is only known once everything has arrived. And the markers need every commit. ALL has no markers, so it never waits.
  if (commit !== onion.ALL && !onion.complete) return strip.dispatchEvent(new Event('waiting'));
  current = commit;
  const added = [];
  for (const name of onion.names) {
    const panel = panels.get(name);
    if (isWanted(name) && !panel) { panels.set(name, panelOf(name)); added.push(name); }
    if (!isWanted(name) && panel) { stop(panel); panels.delete(name); }
  }
  shown = [...panels.values()].sort(byPlace);
  strip.replaceChildren(...shown.flatMap((panel, i) => i ? [dividerOf(shown[i - 1], panel), panel.node] : [panel.node]));
  strip.scrollLeft = 0;
  shown.forEach(reset);
  size();
  for (const name of added) move(panels.get(name).node, [{ transform: 'translateX(60px)' }, { transform: 'none' }], spatial);
}
