// What the server keeps of a review session, so that it is still there after a restart. See server/session.
// A saved item is { kind: 'pinned' or 'hidden', path }, { kind: 'commit', hash }, { kind: 'started' }, { kind: 'comment', at, comment }, or one of
// the kinds in reviewed.js.

const post = async change => {
  const response = await fetch('/api/session', { method: 'POST', body: JSON.stringify(change) });
  if (!response.ok) throw new Error((await response.text()).trim());
};

/** Loads what was saved for a branch. It fails when that doesn't work, because starting empty would look like everything is lost. */
export const openSaved = async branch => {
  const response = await fetch('/api/session?' + new URLSearchParams({ branch }));
  if (!response.ok) throw new Error((await response.text()).trim());
  let last = Promise.resolve();
  // One after another, so an older change never lands on top of a newer one.
  // Stub for issue 32: nothing tells you yet when saving fails. It is still there until the page closes.
  const save = (id, item) => { last = last.then(() => post({ branch, id, item })).catch(() => {}); };
  return {
    items: await response.json(),
    put: save,
    remove: id => save(id, null),
    /** Waits until everything up to now is saved. */
    settled: () => last,
  };
};
