// A flight-review: the comments that are held here until you send them. Each review session has its own.

/** Starts without comments. It gets a "change" event each time that something in it changes. */
export const createFlightReview = () => {
  const flight = new EventTarget();
  const changed = () => flight.dispatchEvent(new Event('change'));
  let started = false, staged = [], sending = false, problem = '';

  return Object.assign(flight, {
    isStarted: () => started,
    stagedComments: () => staged,
    isSending: () => sending,
    /** Why it couldn't be sent, or ''. */
    sendProblem: () => problem,
    start: () => { started = true; changed(); },
    stage: comment => { staged.push(comment); changed(); },
    unstage: comment => { staged = staged.filter(other => other !== comment); changed(); },
    /** GitHub refused this comment. It stays staged, so nothing that you wrote gets lost. */
    refuse: (comment, why) => { comment.problem = why; changed(); },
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
      if (!staged.length) started = false;
      changed();
    },
  });
};
