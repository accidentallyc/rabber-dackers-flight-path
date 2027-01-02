// What the checks of the page share.
// A review session is saved, so without this one check would find what another one did. Only a page with `keepsSessions`
// uses the real ones.
const forgetSessions = async page => {
  if (page.keepsSessions) return;
  page.keepsSessions = true; // once is enough
  await page.route('**/api/session*', route => route.fulfill(route.request().method() === 'GET' ? { json: [] } : { status: 204 }));
};
export const choose = async (page, name, side = 'branch') => {
  await forgetSessions(page);
  await page.selectOption('#' + side, { label: name });
};
export const load = async (page, name) => {
  await page.waitForFunction(() => document.querySelectorAll('#branch option').length > 1);
  await choose(page, name);
  await page.waitForFunction(() => window.onionDiff?.complete, null, { timeout: 15000 });
};
export const go = (page, i) => page.locator('#timeline button').nth(i - 1).click();
export const panels = page => page.locator('.panel h2').evaluateAll(all => all.map(h => h.firstChild.data));
export const entries = page => page.locator('#files .entry:visible').allTextContents();
export const selected = page => page.locator('#timeline [aria-current] span').textContent();
// The text that is really on screen, with the edits as far as they have played.
export const text = (page, name) => page.evaluate(name => {
  const panel = [...document.querySelectorAll('.panel')].find(p => p.querySelector('h2').firstChild.data === name);
  const part = c => c.nodeType === 3 ? c.data : c.matches('.box') && parseFloat(c.style.width) > 0 ? c.querySelector(':scope > span:not(.spot)').textContent : '';
  return panel && [...panel.querySelectorAll('.row:not(.shut)')].map(r => [...r.text.childNodes].map(part).join('')).join('\n');
}, name);
export const plays = async (page, name, want, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) if (await text(page, name) === want) return true;
  return false;
};
export const scrollTo = (page, name) => page.locator('.panel', { has: page.locator(`h2:text("${name}")`) }).evaluate(p => p.scrollIntoView());
export const panelOf = (page, name) => page.locator('.panel', { has: page.locator(`h2:text-is("${name}")`) });
export const press = (page, name) => page.getByRole('button', { name, exact: true }).click();
// The text of a file after commit i. It is loaded again just for the check, because the page lets go of it off screen.
export const textAt = (page, name, i) => page.evaluate(async ([name, i]) => (await onionDiff.load(name, i)).textAt(i), [name, i]);
