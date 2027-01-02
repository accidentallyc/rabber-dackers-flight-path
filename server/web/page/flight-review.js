// A flight-review: the comments that are held here until you send them. Each review session has its own.

const STARTED = 'started';

/** Starts with the comments that were saved. It gets a "change" event each time that something in it changes. */
export const createFlightReview = saved => {
  const flight = new EventTarget();
  const changed = () => flight.dispatchEvent(new Event('change'));
  let staged = saved.items.filter(item => item.kind === 'comment').sort((a, b) => a.at - b.at).map(item => item.comment);
  let started = staged.length > 0 || saved.items.some(item => item.kind === 'started'), sending = false, problem = '';

  return Object.assign(flight, {
    isStarted: () => started,
    stagedComments: () => staged,
    isSending: () => sending,
    /** Why it couldn't be sent, or ''. */
    sendProblem: () => problem,
    start: () => { started = true; saved.put(STARTED, { kind: 'started' }); changed(); },
    stage: comment => {
      comment.id = crypto.randomUUID();
      staged.push(comment);
      saved.put(comment.id, { kind: 'comment', at: Date.now(), comment });
      changed();
    },
    /** It is on GitHub. The server has forgotten it already. */
    unstage: comment => { staged = staged.filter(other => other !== comment); changed(); },
    /** GitHub refused this comment. It stays staged, so nothing that you wrote gets lost. */
    refuse: (comment, why) => { comment.problem = why; changed(); },
    /** Waits until every staged comment is saved. Otherwise one could still be saved after it was sent. */
    settled: saved.settled,
    beginSending: () => {
      for (const comment of staged) delete comment.problem;
      sending = true;
      problem = '';
      changed();
    },
    /** Ends it once everything is sent, so the next comment can go on its own again. */
    endSending: (why = '') => {
      sending = false;
      problem = why;
      if (!staged.length) { started = false; saved.remove(STARTED); }
      changed();
    },
  });
};
