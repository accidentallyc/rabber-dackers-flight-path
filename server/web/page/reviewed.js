// What has been reviewed, see features/reviewed-items.feature. Each review session has its own.
// A commit is { hash, files, carried } here. It goes by its hash, because its number can change when new commits come in.
//   files     the names of the files that it changed itself
//   carried   the pinned files that it didn't change, each as { commit, file } with the last commit that did. Their
//             tick is the one of that commit, and they count here too
//
// There are three layers, kept apart so that unmarking brings back what was there before:
//   ticks    one file, in one commit
//   marks    a whole commit, whatever its ticks are, with the carried files that it marked along
//   all      the commits that were there when ALL was marked. So a commit that comes in later is not reviewed

const ALL = 'reviewed-all';
const tickOf = ({ commit, file }) => `reviewed-file ${commit} ${file}`;
const markOf = hash => `reviewed-commit ${hash}`;

/** Starts with what was saved. */
export const createReviewed = saved => {
  const itemsOf = kind => saved.items.filter(item => item.kind === kind);
  const ticks = new Set(itemsOf('reviewed-file').map(tickOf));
  // Of each marked commit, the carried files by their tick.
  const byTick = (files = []) => new Map(files.map(file => [tickOf(file), file]));
  const marks = new Map(itemsOf('reviewed-commit').map(item => [item.commit, byTick(item.carried)]));
  const all = new Set(itemsOf(ALL).flatMap(item => item.commits));

  const tick = ({ commit, file }) => {
    const id = tickOf({ commit, file });
    if (ticks.has(id)) return;
    ticks.add(id);
    saved.put(id, { kind: 'reviewed-file', commit, file });
  };
  const mark = (hash, carried = new Map()) => {
    marks.set(hash, carried);
    saved.put(markOf(hash), { kind: 'reviewed-commit', commit: hash, carried: [...carried.values()] });
  };
  const unmark = hash => { if (marks.delete(hash)) saved.remove(markOf(hash)); };
  // One item, because a branch can have many commits.
  const saveAll = () => { if (all.size) saved.put(ALL, { kind: ALL, commits: [...all] }); else saved.remove(ALL); };

  const isMarkedByAll = hash => all.has(hash);
  const isMarked = hash => marks.has(hash) || isMarkedByAll(hash);
  const isFileReviewed = ref => isMarked(ref.commit) || ticks.has(tickOf(ref)) || [...marks.values()].some(carried => carried.has(tickOf(ref)));
  const refsOf = ({ hash, files }) => files.map(file => ({ commit: hash, file }));
  // A commit without changed files is only reviewed once you mark it, so nothing counts as reviewed that you never touched.
  const isCommitReviewed = commit => (commit.files.length > 0 || isMarked(commit.hash)) && [...refsOf(commit), ...commit.carried].every(isFileReviewed);
  const isBranchReviewed = commits => commits.length > 0 && commits.every(isCommitReviewed);

  /** Turns the mark of a commit into ticks. So the same files are reviewed, and each can change by itself. */
  const splitMark = commit => {
    if (!isMarked(commit.hash)) return;
    [...refsOf(commit), ...marks.get(commit.hash)?.values() ?? []].forEach(tick);
    unmark(commit.hash);
    if (all.delete(commit.hash)) saveAll();
  };
  // The file is not reviewed after this, and so neither are the commits that it counts for, nor ALL. The other files stay as they are.
  const untick = (commit, file) => {
    const id = tickOf({ commit: commit.hash, file });
    splitMark(commit);
    if (ticks.delete(id)) saved.remove(id);
    for (const [hash, carried] of marks) if (carried.delete(id)) mark(hash, carried);
  };
  const untickAll = commit => { for (const file of commit.files) untick(commit, file); };

  return {
    isMarkedByAll, isFileReviewed, isCommitReviewed, isBranchReviewed,
    /** `commit` is the one that changed the file. For a carried file that is not the one you are on. */
    toggleFile: (commit, file) => {
      const ref = { commit: commit.hash, file };
      if (isFileReviewed(ref)) untick(commit, file); else tick(ref);
    },
    toggleCommit: commit => {
      if (!isCommitReviewed(commit)) {
        splitMark(commit); // it can have a mark already, from before a carried file was unticked or pinned
        return mark(commit.hash, byTick(commit.carried));
      }
      unmark(commit.hash);
      if (all.delete(commit.hash)) saveAll();
      // All of its files were ticked one by one. Bringing those back would leave it reviewed, so it starts from zero.
      // A carried file keeps its tick, because that belongs to another commit.
      if (isCommitReviewed(commit)) untickAll(commit);
    },
    /**
     * The same as for a commit, one level up. `commits` are the ones on the timeline. Another target branch can show
     * others, and those stay as they are.
     */
    toggleBranch: commits => {
      if (!commits.length) return;
      if (!isBranchReviewed(commits)) {
        // ALL can be marked from before the newest commits came in. Those are marked by themselves from now on, so that
        // unmarking ALL brings them back.
        for (const { hash } of commits) if (all.has(hash) && !marks.has(hash)) mark(hash);
        for (const { hash } of commits) all.add(hash);
        return saveAll();
      }
      for (const { hash } of commits) all.delete(hash);
      saveAll();
      if (!isBranchReviewed(commits)) return;
      for (const { hash } of commits) unmark(hash);
      commits.forEach(untickAll);
    },
  };
};
