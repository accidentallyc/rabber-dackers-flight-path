// What has been reviewed, see features/reviewed-items.feature. Each review session has its own.
// A commit is { hash, files } here. It goes by its hash, because its number can change when new commits come in.

/** Starts with what was saved. */
export const createReviewed = saved => {
  const isFileReviewed = (hash, file) => false;
  const isCommitReviewed = commit => false;
  const isBranchReviewed = commits => false;
  return {
    isFileReviewed, isCommitReviewed, isBranchReviewed,
    toggleFile: (hash, file) => {},
    toggleCommit: commit => {},
    toggleBranch: commits => {},
  };
};
