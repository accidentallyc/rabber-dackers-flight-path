// Checks for review sessions, on the repository from fixture.mjs. Nothing reaches GitHub: the answers of the server are made up here.
import { choose, load, press } from './helpers.mjs';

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

export default {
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
