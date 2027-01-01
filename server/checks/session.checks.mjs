// Checks for review sessions, on the repository from fixture.mjs. Nothing reaches GitHub: the answers of the server are made up here.
import { choose, go, load, panels, plays, press } from './helpers.mjs';

const FAST = { reducedMotion: 'reduce' };
// Both of these branches show docs/list.txt at ALL.
const swap = async (page, name) => {
  await page.evaluate(() => { window.before = onionDiff; });
  await choose(page, name);
  await page.waitForFunction(() => onionDiff !== before && onionDiff.complete, null, { timeout: 15000 });
};
const stage = async (page, name, text, button) => {
  await press(page, 'Comment on ' + name);
  await page.keyboard.type(text);
  await press(page, button);
};
const staged = page => page.locator('#staged-list li').evaluateAll(all => all.map(li => [...li.children].map(c => c.textContent)));
const buttons = page => page.locator('.comment .buttons button').allTextContents();

const pin = (page, name) => page.getByRole('button', { name: 'Pin ' + name, exact: true }).click();
const pinned = page => page.locator('.panel', { has: page.locator('[aria-label^="Pin "][aria-pressed=true]') }).locator('h2').evaluateAll(all => all.map(h => h.firstChild.data));
// Every panel has one divider between it and the next one.
const strip = page => page.locator('#strip > *').evaluateAll(all => all.map(n => n.className === 'divider' ? '|' : n.querySelector('h2').firstChild.data).join(' '));

export default {
  'pinned files stay with their branch': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await pin(page, 'docs/list.txt');
    await pin(page, 'hello.txt');
    await swap(page, 'feature/two');
    equal(await pinned(page), [], 'pinned on feature/two');
    await swap(page, 'feature/one');
    equal(await pinned(page), ['docs/list.txt', 'hello.txt'], 'pinned after going back');
    equal(await strip(page), 'docs/list.txt | hello.txt | docs/notes.txt | goodbye.txt', 'panels after going back');
    await go(page, 2);
    equal(await panels(page), ['docs/list.txt', 'hello.txt', 'goodbye.txt'], 'panels of commit 2');
  },
  'pinned panels are on the left on every commit': async ({ open, equal, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await go(page, 1);
    await pin(page, 'hello.txt');
    await go(page, 2);
    equal(await strip(page), 'hello.txt | goodbye.txt', 'panels of commit 2');
    await go(page, 6);
    equal(await strip(page), 'hello.txt | docs/list.txt | docs/notes.txt | goodbye.txt', 'panels of ALL');
    await shot(page, 'pinned-on-the-left');
    await pin(page, 'hello.txt');
    await go(page, 2);
    equal(await strip(page), 'goodbye.txt | hello.txt', 'panels of commit 2, after unpinning');
  },
  'a hidden file has no panel on any commit': async ({ open, equal, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await page.getByRole('button', { name: 'Replay docs/list.txt', exact: true }).waitFor(); // it has played
    equal(await page.locator('.panel').first().locator('.bar button').evaluateAll(all => all.map(b => b.ariaLabel)), ['Pin docs/list.txt', 'Hide docs/list.txt', 'Replay docs/list.txt'], 'tools');
    await shot(page, 'hide-button');
    await press(page, 'Hide docs/notes.txt'); // between two others
    equal(await strip(page), 'docs/list.txt | goodbye.txt | hello.txt', 'panels of ALL');
    await press(page, 'Hide goodbye.txt');
    await press(page, 'Hide docs/list.txt'); // the left-most
    equal(await strip(page), 'hello.txt', 'panels of ALL');
    await go(page, 2);
    equal(await strip(page), 'hello.txt', 'panels of commit 2, which changed goodbye.txt');
    await press(page, 'Hide hello.txt');
    equal(await strip(page), '', 'panels when all are hidden');
  },
  'the next panel plays when one is hidden': async ({ open, ok, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    for (const name of ['docs/list.txt', 'docs/notes.txt', 'goodbye.txt']) await press(page, 'Hide ' + name);
    ok(await plays(page, 'hello.txt', await page.evaluate(() => onionDiff.textAt('hello.txt', 5)), 5000), 'hello.txt ends on the wrong text');
  },
  'hidden files stay with their branch': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await press(page, 'Hide docs/list.txt');
    await swap(page, 'feature/two');
    equal((await panels(page)).includes('docs/list.txt'), true, 'feature/two shows docs/list.txt');
    await swap(page, 'feature/one');
    equal(await strip(page), 'docs/notes.txt | goodbye.txt | hello.txt', 'panels after going back');
  },
  'a hidden file is less opaque in the changed files, and comes back from there': async ({ open, ok, equal, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await press(page, 'Hide docs/notes.txt');
    await press(page, 'Hide goodbye.txt');
    await press(page, 'Hide hello.txt');
    const row = name => page.locator('#files .entry', { hasText: name });
    const opacity = name => row(name).locator('span').evaluate(n => Number(getComputedStyle(n).opacity));
    const unhide = row('goodbye.txt').locator('button');
    await unhide.waitFor();
    ok(await opacity('goodbye.txt') < await opacity('list.txt'), 'goodbye.txt is as opaque as list.txt');
    const icons = () => unhide.locator('svg').evaluateAll(all => all.map(s => getComputedStyle(s).display !== 'none'));
    const x = async name => (await row(name).locator('span').boundingBox()).x;
    equal(await icons(), [true, false], 'the file icon shows, and not the unhide icon');
    const before = await x('goodbye.txt');
    await row('goodbye.txt').locator('span').hover();
    equal(await icons(), [false, true], 'the unhide icon shows, and not the file icon');
    equal(await x('goodbye.txt'), before, 'place of the name');
    await shot(page, 'unhide-icon');
    await row('goodbye.txt').locator('span').click();
    equal(await strip(page), 'docs/list.txt', 'panels after pressing the name');
    await unhide.click();
    equal(await strip(page), 'docs/list.txt | goodbye.txt', 'panels of ALL');
    await page.waitForFunction(() => document.querySelectorAll('.unhide').length === 2);
    equal(await opacity('goodbye.txt'), await opacity('list.txt'), 'opacity');
    await press(page, 'Unhide docs/notes.txt'); // between two others
    equal(await strip(page), 'docs/list.txt | docs/notes.txt | goodbye.txt', 'panels of ALL');
    await go(page, 1);
    await go(page, 2);
    equal((await panels(page)).includes('hello.txt'), false, 'hello.txt is still hidden');
  },
  'a pinned file that the whole PR did not change comes back too': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/two');
    await go(page, 3);
    await pin(page, 'brief.txt');
    await page.evaluate(() => { window.before = onionDiff; });
    await page.click('#refresh');
    await page.waitForFunction(() => onionDiff !== before && onionDiff.complete);
    await page.waitForFunction(() => document.querySelector('.panel h2').firstChild.data === 'brief.txt');
    equal(await strip(page), 'brief.txt | a b.txt | docs/list.txt | empty.txt | new.txt | picture.png', 'panels of ALL');
  },
  'a flight-review stays with its branch': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await stage(page, 'docs/list.txt', 'typo', 'Start review');
    await page.click('#staged-icon');
    equal(await staged(page), [['docs/list.txt', 'typo']], 'staged on feature/one');
    await page.click('#explorer-icon');
    await swap(page, 'feature/two');
    await page.click('#staged-icon');
    equal(await staged(page), [], 'staged on feature/two');
    await press(page, 'Comment on docs/list.txt');
    equal(await buttons(page), ['Cancel', 'Start review', 'Submit comment'], 'buttons on feature/two');
    await page.click('#explorer-icon');
    await swap(page, 'feature/one');
    await page.click('#staged-icon');
    equal(await staged(page), [['docs/list.txt', 'typo']], 'staged after going back');
    await press(page, 'Comment on docs/list.txt');
    equal(await buttons(page), ['Cancel', 'Add comment'], 'buttons after going back');
  },
  'sending goes on for its own branch when I swap': async ({ open, ok, equal }) => {
    const page = await open(FAST);
    let answer;
    const asked = new Promise(ready => page.route('**/api/flight-review', route => {
      answer = (...events) => route.fulfill({ contentType: 'application/x-ndjson', body: events.map(e => JSON.stringify(e) + '\n').join('') });
      ready();
    }));
    await load(page, 'feature/one');
    await stage(page, 'docs/list.txt', 'typo', 'Start review');
    await stage(page, 'hello.txt', 'refused one', 'Add comment');
    await page.click('#staged-icon');
    await page.click('#send');
    await asked;
    await page.click('#explorer-icon');
    await swap(page, 'feature/two');
    await stage(page, 'docs/list.txt', 'mine', 'Start review');
    await page.click('#staged-icon');
    ok(await page.locator('#send').isEnabled(), 'feature/two has to wait for feature/one');
    await answer({ type: 'sent', index: 0 }, { type: 'refused', index: 1, message: 'no such line' });
    await page.waitForTimeout(200); // nothing on screen should change
    equal(await staged(page), [['docs/list.txt', 'mine']], 'staged on feature/two');
    equal(await page.locator('#send-problem').textContent(), '', 'problem on feature/two');
    await page.click('#explorer-icon');
    await swap(page, 'feature/one');
    await page.click('#staged-icon');
    equal(await staged(page), [['hello.txt', 'refused one', 'no such line']], 'staged on feature/one');
    ok((await page.locator('#send-problem').textContent()).includes('stopped halfway'), 'feature/one does not say what went wrong');
    ok(await page.locator('#send').isEnabled(), 'feature/one can not be sent again');
  },
};
