// The branch explorer: the panel of the nav pane to choose branches, and to see the changed files.
import { $, el, stroke } from './motion.js';

const CHEVRON = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" ${stroke}/></svg>`;
const FILE = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.5h4.5l2.5 2.5v6.5h-7z" ${stroke.replace('2.6', '1.6')}/></svg>`;
const EYE = 'M.8 6S2.6 2.7 6 2.7 11.2 6 11.2 6 9.4 9.3 6 9.3.8 6 .8 6ZM7.3 6a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 0 1 2.6 0Z';
const UNHIDE = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${EYE}" ${stroke.replace('2.6', '1.4')}/></svg>`;
const HIDE = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${EYE}M1.8 1.8l8.4 8.4" ${stroke.replace('2.6', '1.4')}/></svg>`;
const TREE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M8 12h12M8 19h12M4 5v14h2M4 12h2" ${stroke.replace('2.6', '2.2')}/></svg>`;
const FLAT = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" ${stroke.replace('2.6', '2.2')}/></svg>`;

const branch = $('branch'), target = $('target');
let files = [], session = null, tree = true;
const closed = new Set(); // folders that I closed

// --- Branches ---
const fill = (select, branches, hint) => {
  const none = new Option(hint, '', true, true);
  none.disabled = none.hidden = true;
  const options = of => of.map(b => new Option(b.name, b.ref));
  const local = options(branches.filter(b => !b.remote)), remote = options(branches.filter(b => b.remote));
  const divider = local.length && remote.length ? [el('hr')] : [];
  select.replaceChildren(none, ...local, ...divider, ...remote);
};
/** Lists the branches, and calls onChange each time that both sides are chosen. */
export const showBranches = (branches, onChange) => {
  fill(branch, branches, 'Choose a branch');
  fill(target, branches, 'Choose a branch');
  // "To discuss later" in nav-pane.feature: the target is master by default.
  // Without a master of your own, it is the one that you fetched.
  const master = branches.find(b => b.name === 'master') || branches.find(b => b.name === 'origin/master');
  if (master) target.value = master.ref;
  branch.onchange = target.onchange = () => {
    if (branch.value && target.value) onChange({
      branch: { ref: branch.value, name: branch.selectedOptions[0].text },
      target: { ref: target.value, name: target.selectedOptions[0].text },
    });
  };
};

// --- Changed files, as a tree or a flat list. They stay the same for every commit ---
// The button that hides a file or a folder, or brings it back. It is about the path itself, whatever its folder is.
const toggleOf = (path, kind) => {
  const isHidden = session.isHiddenItself(path), toggle = el('button', 'toggle');
  toggle.type = 'button';
  toggle.title = isHidden ? `Show this ${kind} again` : `Hide this ${kind}`;
  toggle.setAttribute('aria-label', `${isHidden ? 'Unhide' : 'Hide'} ${path} in the changed files`);
  toggle.innerHTML = isHidden ? UNHIDE : HIDE;
  toggle.onclick = () => isHidden ? session.unhide(path) : session.hide(path);
  toggle.path = path;
  return toggle;
};
const entry = (tag, name, path) => {
  const row = el(tag, 'entry' + (session.isHidden(path) ? ' hidden-entry' : ''));
  row.title = path;
  row.append(el('span', '', name));
  return row;
};
const fileRow = (name, path) => {
  const row = entry('div', name, path), toggle = toggleOf(path, 'file');
  toggle.insertAdjacentHTML('afterbegin', FILE); // the style shows one of both icons
  row.prepend(toggle);
  return row;
};
const treeOf = paths => {
  const root = new Map();
  for (const path of paths) {
    const folders = path.split('/'), name = folders.pop();
    let at = root;
    for (const folder of folders) {
      // A slash can't be in a name, so a folder never mixes with a file of the same name.
      if (!at.has(folder + '/')) at.set(folder + '/', new Map());
      at = at.get(folder + '/');
    }
    at.set(name, path);
  }
  return root;
};
const rowsOf = (folder, path = '') => [...folder].map(([name, inside]) => {
  if (typeof inside === 'string') return fileRow(name, inside);
  const box = el('details'), here = path + name, row = entry('summary', name.slice(0, -1), here);
  row.prepend(toggleOf(here, 'folder'));
  row.insertAdjacentHTML('afterbegin', CHEVRON);
  box.open = !closed.has(here);
  box.ontoggle = () => box.open ? closed.delete(here) : closed.add(here);
  box.append(row, ...rowsOf(inside, here));
  return box;
});
const drawFiles = () => {
  const focused = document.activeElement?.path; // the toggle that was just pressed is drawn again, and keeps the focus
  $('files').replaceChildren(...(tree ? rowsOf(treeOf(files)) : files.map(path => fileRow(path, path))));
  if (focused) [...$('files').querySelectorAll('.toggle')].find(toggle => toggle.path === focused)?.focus({ preventScroll: true });
  $('view').innerHTML = tree ? TREE : FLAT;
  $('view').setAttribute('aria-label', tree ? 'Show as a flat list' : 'Show as a tree');
};
$('view').onclick = () => { tree = !tree; drawFiles(); };

let planned = 0;
const drawFilesSoon = () => {
  cancelAnimationFrame(planned);
  planned = requestAnimationFrame(drawFiles);
};
/** Lists the changed files of a review. Its session knows which of them are hidden. */
export const showFiles = (names, its) => {
  files = names;
  session?.removeEventListener('hidden', drawFilesSoon);
  session = its;
  session.addEventListener('hidden', drawFilesSoon);
  drawFilesSoon();
};
drawFiles();
for (const box of document.querySelectorAll('.select')) box.insertAdjacentHTML('beforeend', CHEVRON);
