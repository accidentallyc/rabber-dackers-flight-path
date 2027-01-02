// Checks for review sessions, on the repository from fixture.mjs. Nothing reaches GitHub: the answers of the server are made up here.
import { choose, go, load, panels, plays, press, selected, textAt } from './helpers.mjs';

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

const entry = (page, name) => page.locator('#files .entry', { has: page.locator(`span:text-is("${name}")`) });
const shownIcons = toggle => toggle.locator('svg').evaluateAll(all => all.map(s => getComputedStyle(s).display !== 'none'));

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
  'going back to a branch puts me on the same commit': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    equal(await selected(page), 'ALL', 'selected the first time');
    await go(page, 2);
    const commit = await selected(page);
    await swap(page, 'feature/two');
    equal(await selected(page), 'ALL', 'selected on feature/two');
    await swap(page, 'feature/one');
    equal(await selected(page), commit, 'selected after going back');
    await page.waitForFunction(() => document.querySelectorAll('.panel').length === 2, null, { timeout: 5000 }).catch(() => {});
    equal(await panels(page), ['goodbye.txt', 'hello.txt'], 'panels after going back');
    await go(page, 6);
    await swap(page, 'feature/two');
    await swap(page, 'feature/one');
    equal(await selected(page), 'ALL', 'selected after leaving it on ALL');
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
    equal(await page.locator('.panel').first().locator('.bar button:visible').evaluateAll(all => all.map(b => b.ariaLabel)), ['Pin docs/list.txt', 'Hide docs/list.txt', 'Mark docs/list.txt as reviewed', 'Replay docs/list.txt'], 'tools');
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
    ok(await plays(page, 'hello.txt', await textAt(page, 'hello.txt', 5), 5000), 'hello.txt ends on the wrong text');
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
    await page.waitForFunction(() => document.querySelectorAll('.hidden-entry').length === 2);
    equal(await opacity('goodbye.txt'), await opacity('list.txt'), 'opacity');
    await press(page, 'Unhide docs/notes.txt in the changed files'); // between two others
    equal(await strip(page), 'docs/list.txt | docs/notes.txt | goodbye.txt', 'panels of ALL');
    await go(page, 1);
    await go(page, 2);
    equal((await panels(page)).includes('hello.txt'), false, 'hello.txt is still hidden');
  },
  'a file can be hidden from the changed files': async ({ open, equal, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    const toggle = entry(page, 'hello.txt').locator('button'), icons = () => shownIcons(toggle);
    await toggle.waitFor();
    equal(await icons(), [true, false], 'the file icon shows, and not the hide icon');
    await entry(page, 'hello.txt').locator('span').hover();
    equal(await icons(), [false, true], 'the hide icon shows, and not the file icon');
    await shot(page, 'hide-icon');
    await toggle.click();
    equal(await strip(page), 'docs/list.txt | docs/notes.txt | goodbye.txt', 'panels after hiding');
    await page.waitForFunction(() => document.querySelectorAll('.hidden-entry').length === 1);
    equal(await toggle.getAttribute('aria-label'), 'Unhide hello.txt in the changed files', 'the toggle after hiding');
  },
  'a folder can be hidden, apart from the files in it': async ({ open, ok, equal, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    const folder = entry(page, 'docs'), toggle = folder.locator('button'), file = name => entry(page, name).locator('button');
    const faded = () => page.locator('.hidden-entry').evaluateAll(all => all.map(row => row.title));
    const settle = count => page.waitForFunction(count => document.querySelectorAll('.hidden-entry').length === count, count);
    const look = () => toggle.evaluate(n => getComputedStyle(n).opacity);
    await toggle.waitFor();
    equal(await look(), '0', 'opacity of the toggle, without hovering');
    await folder.locator('span').hover();
    equal(await look(), '1', 'opacity of the toggle, while hovering');
    await shot(page, 'folder-hover');
    await file('list.txt').click();
    await settle(1);
    await folder.locator('span').hover();
    await toggle.click();
    await settle(3);
    equal(await strip(page), 'goodbye.txt | hello.txt', 'panels after hiding the folder');
    equal(await faded(), ['docs/', 'docs/list.txt', 'docs/notes.txt'], 'less opaque');
    ok(await entry(page, 'list.txt').isVisible(), 'pressing the toggle closed the folder');
    await shot(page, 'folder-hidden');
    await toggle.click();
    await settle(1);
    equal(await strip(page), 'docs/notes.txt | goodbye.txt | hello.txt', 'panels after unhiding the folder');
    await file('list.txt').click();
    await settle(0);
    equal(await strip(page), 'docs/list.txt | docs/notes.txt | goodbye.txt | hello.txt', 'panels after unhiding the file');
    await folder.locator('span').click();
    ok(!await entry(page, 'list.txt').isVisible(), 'the folder does not close any more');
    const turned = () => folder.locator('svg').evaluateAll(all => all.map(s => getComputedStyle(s).transform !== 'none'));
    equal(await turned(), [true, false], 'only the arrow turns when the folder is closed, and not the hide icon');
    await shot(page, 'closed-folder-hover');
    await toggle.click();
    await settle(3);
    equal(await turned(), [true, false], 'only the arrow turns, and not the unhide icon');
  },
  'a file that is added to a hidden folder later is hidden too': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await entry(page, 'docs').locator('span').hover();
    await entry(page, 'docs').locator('button').click();
    // The same branch again, with new files in it. "docs-b" only starts with the same letters.
    await page.route('**/api/review?*', async route => {
      const response = await route.fetch(), lines = (await response.text()).trim().split('\n'), done = lines.pop();
      for (const name of ['docs/new.txt', 'docs-b/new.txt']) for (const line of lines.slice(1, 3)) lines.push(JSON.stringify({ ...JSON.parse(line), file: name }));
      await route.fulfill({ response, body: [...lines, done, ''].join('\n') });
    });
    await page.evaluate(() => { window.before = onionDiff; });
    await page.click('#refresh');
    await page.waitForFunction(() => onionDiff !== before && onionDiff.complete);
    equal(await page.evaluate(() => onionDiff.names.includes('docs/new.txt')), true, 'the new file is part of the PR');
    equal(await strip(page), 'goodbye.txt | hello.txt | docs-b/new.txt', 'panels');
  },
  'a pinned file that the whole PR did not change comes back too': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/two');
    await go(page, 3);
    await pin(page, 'brief.txt');
    await go(page, 5); // ALL, because a refresh stays where I am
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
