// The nav pane: large icons on the left, and the panel of the selected icon. The branch explorer is the only one for now.
import { $, el, stroke } from './motion.js';

const CHEVRON = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" ${stroke}/></svg>`;
const FILE = `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.5h4.5l2.5 2.5v6.5h-7z" ${stroke.replace('2.6', '1.6')}/></svg>`;
const TREE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M8 12h12M8 19h12M4 5v14h2M4 12h2" ${stroke.replace('2.6', '2.2')}/></svg>`;
const FLAT = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" ${stroke.replace('2.6', '2.2')}/></svg>`;

const branch = $('branch'), target = $('target');
let files = [], tree = true;
const closed = new Set(); // folders that I closed

// --- Panel ---
const setOpen = open => {
  $('side').classList.toggle('open', open);
  $('explorer').inert = !open;
};
$('explorer-icon').onclick = () => setOpen(true);
$('collapse').onclick = () => setOpen(false);

// --- Branches ---
const fill = (select, branches, hint) => {
  const none = new Option(hint, '', true, true);
  none.disabled = none.hidden = true;
  select.replaceChildren(none, ...branches.map(b => new Option(b.name, b.ref)));
};
/** Lists the branches, and calls onChange each time that both sides are chosen. */
export const showBranches = (branches, onChange) => {
  fill(branch, branches, 'Choose a branch');
  fill(target, branches, 'Choose a branch');
  // "To discuss later" in nav-pane.feature: the target is master by default.
  const master = branches.find(b => b.name === 'master');
  if (master) target.value = master.ref;
  branch.onchange = target.onchange = () => {
    if (branch.value && target.value) onChange({
      branch: { ref: branch.value, name: branch.selectedOptions[0].text },
      target: { ref: target.value, name: target.selectedOptions[0].text },
    });
  };
};

// --- Changed files, as a tree or a flat list. They stay the same for every commit ---
const fileRow = (name, title) => {
  const row = el('div', 'entry');
  row.innerHTML = FILE;
  row.append(el('span', '', name));
  row.title = title;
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
  const box = el('details'), row = el('summary', 'entry'), here = path + name;
  row.innerHTML = CHEVRON;
  row.append(el('span', '', name.slice(0, -1)));
  row.title = here;
  box.open = !closed.has(here);
  box.ontoggle = () => box.open ? closed.delete(here) : closed.add(here);
  box.append(row, ...rowsOf(inside, here));
  return box;
});
const drawFiles = () => {
  $('files').replaceChildren(...(tree ? rowsOf(treeOf(files)) : files.map(path => fileRow(path, path))));
  $('view').innerHTML = tree ? TREE : FLAT;
  $('view').setAttribute('aria-label', tree ? 'Show as a flat list' : 'Show as a tree');
};
$('view').onclick = () => { tree = !tree; drawFiles(); };

let planned = 0;
export const showFiles = names => {
  files = names;
  cancelAnimationFrame(planned);
  planned = requestAnimationFrame(drawFiles);
};
drawFiles();
for (const box of document.querySelectorAll('.select')) box.insertAdjacentHTML('beforeend', CHEVRON);
