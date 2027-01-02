// What has been reviewed, see features/reviewed-items.feature. Each review session has its own.
// A commit is { hash, files } here. It goes by its hash, because its number can change when new commits come in.
//
// There are three layers, kept apart so that unmarking brings back what was there before:
//   ticks    one file, in one commit
//   marks    a whole commit, whatever its ticks are
//   all      the commits that were there when ALL was marked. So a commit that comes in later is not reviewed

const ALL = 'reviewed-all';
const tickOf = (commit, file) => `reviewed-file ${commit} ${file}`;
const markOf = commit => `reviewed-commit ${commit}`;

/** Starts with what was saved. */
export const createReviewed = saved => {
  const itemsOf = kind => saved.items.filter(item => item.kind === kind);
  const ticks = new Set(itemsOf('reviewed-file').map(item => tickOf(item.commit, item.file)));
  const marks = new Set(itemsOf('reviewed-commit').map(item => markOf(item.commit)));
  let all = new Set(itemsOf(ALL).flatMap(item => item.commits));

  const put = (ids, id, item) => { ids.add(id); saved.put(id, item); };
  const remove = (ids, id) => { if (ids.delete(id)) saved.remove(id); };
  const clearTicks = ({ hash, files }) => { for (const file of files) remove(ticks, tickOf(hash, file)); };

  const isMarkedByAll = hash => all.has(hash);
  /** True when the whole commit was marked, by its own circle or by ALL. */
  const isMarked = hash => marks.has(markOf(hash)) || isMarkedByAll(hash);
  const isFileReviewed = (hash, file) => isMarked(hash) || ticks.has(tickOf(hash, file));
  // Stub: it is not decided what a commit without changed files is. For now it is only reviewed once you mark it, so
  // nothing counts as reviewed that you never touched.
  const isCommitReviewed = ({ hash, files }) => isMarked(hash) || (files.length > 0 && files.every(file => isFileReviewed(hash, file)));
  const isBranchReviewed = commits => commits.length > 0 && commits.every(isCommitReviewed);

  return {
    isMarked, isMarkedByAll, isFileReviewed, isCommitReviewed, isBranchReviewed,
    toggleFile: (hash, file) => {
      const id = tickOf(hash, file);
      if (ticks.has(id)) remove(ticks, id); else put(ticks, id, { kind: 'reviewed-file', commit: hash, file });
    },
    toggleCommit: commit => {
      const id = markOf(commit.hash);
      if (!isCommitReviewed(commit)) return put(marks, id, { kind: 'reviewed-commit', commit: commit.hash });
      remove(marks, id);
      // All of its files were ticked one by one. Bringing those back would leave it reviewed, so it starts from zero.
      if (isCommitReviewed(commit)) clearTicks(commit);
    },
    /** The same as for a commit, one level up. */
    toggleBranch: commits => {
      if (!isBranchReviewed(commits)) {
        all = new Set(commits.map(commit => commit.hash));
        return saved.put(ALL, { kind: ALL, commits: [...all] }); // one item, because a branch can have many commits
      }
      all = new Set();
      saved.remove(ALL);
      if (isBranchReviewed(commits)) for (const commit of commits) { remove(marks, markOf(commit.hash)); clearTicks(commit); }
    },
  };
};
