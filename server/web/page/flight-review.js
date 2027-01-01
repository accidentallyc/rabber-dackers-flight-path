// The flight-review: the comments that are held here until you send them. They only live as long as the page is open.

/** Gets a "change" event each time that something below changes. */
export const flight = new EventTarget();
let started = false, staged = [];
const changed = () => flight.dispatchEvent(new Event('change'));

export const isStarted = () => started;
export const stagedComments = () => staged;
export const start = () => { started = true; changed(); };
export const stage = comment => { staged.push(comment); changed(); };
export const unstage = comment => { staged = staged.filter(other => other !== comment); changed(); };
/** Ends it once everything is sent, so the next comment can go on its own again. */
export const finish = () => { if (!staged.length) { started = false; changed(); } };
