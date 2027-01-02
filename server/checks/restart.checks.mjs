// Checks for a review session that is kept when the server restarts. They start servers of their own.
import { go, load, panels, press, selected } from './helpers.mjs';
import { withRemote } from './own-server.mjs';

const staged = page => page.locator('#staged-list li').evaluateAll(all => all.map(li => [...li.children].map(c => c.textContent)));
const pinned = page => page.locator('[aria-label^="Pin "][aria-pressed=true]').evaluateAll(all => all.map(b => b.ariaLabel));
const openOn = async (open, address) => {
  const page = await open({ reducedMotion: 'reduce' });
  page.keepsSessions = true;
  await page.goto(address);
  return page;
};
const stage = async (page, name, text, button) => {
  await press(page, 'Comment on ' + name);
  await page.keyboard.type(text);
  await press(page, button);
};
const reading = async (page, path) => page.waitForResponse(r => r.url().includes(path));

export default {
  'a review session is still there after a restart': ({ open, equal, shot }) => withRemote(async ({ start, stop }) => {
    let page = await openOn(open, await start());
    await load(page, 'feature/one');
    await go(page, 1);
    const commit = await selected(page);
    await press(page, 'Pin hello.txt');
    await stage(page, 'hello.txt', 'typo', 'Start review');
    await stage(page, 'goodbye.txt', 'second', 'Add comment');
    const saved = reading(page, '/api/session');
    await press(page, 'Hide goodbye.txt');
    await saved;
    await page.goto('about:blank');
    await stop();

    page = await openOn(open, await start()); // on another port, so the browser itself remembers nothing
    await load(page, 'feature/one');
    await page.waitForFunction(() => document.querySelector('.panel'));
    equal(await selected(page), commit, 'selected');
    equal(await panels(page), ['hello.txt'], 'panels');
    equal(await pinned(page), ['Pin hello.txt'], 'pinned');
    await page.click('#staged-icon');
    equal(await staged(page), [['hello.txt', 'typo'], ['goodbye.txt', 'second']], 'staged');
    await press(page, 'Comment on hello.txt');
    equal(await page.locator('.buttons button').allTextContents(), ['Cancel', 'Add comment'], 'buttons');
    await shot(page, 'after-a-restart');
    // It still has everything that GitHub needs.
    let sent = null;
    await page.route('**/api/flight-review', route => { sent = route.request().postDataJSON(); return route.fulfill({ body: '{"type":"sent","index":0}\n{"type":"sent","index":1}\n{"type":"done"}\n' }); });
    await page.click('#send');
    await page.waitForFunction(() => !document.querySelector('#staged-list li'));
    const hash = await page.evaluate(() => onionDiff.history[1].hash);
    equal(sent.map(({ id, ...rest }) => [id.length, rest]), ['hello.txt', 'goodbye.txt'].map((file, i) => [36, {
      branch: 'refs/heads/feature/one', target: 'refs/heads/master', onAll: false, text: ['typo', 'second'][i], file, commit: hash, firstLine: 0, lastLine: 0,
    }]), 'sent');
    await page.click('#explorer-icon');
    await page.evaluate(() => { window.before = onionDiff; });
    await page.selectOption('#branch', { label: 'feature/two' });
    await page.waitForFunction(() => onionDiff !== before && onionDiff.complete);
    equal([await panels(page), await pinned(page)], [['goodbye.txt', 'hello.txt'], []], 'panels and pins of feature/two');
    await page.goto('about:blank');
  }),
  'what is reviewed is still there after a restart': ({ open, ok, equal }) => withRemote(async ({ start, stop, push }) => {
    const circles = (page, want) => page.waitForFunction(want => document.querySelectorAll('#timeline .reviewed').length === want, want, { timeout: 5000 }).then(() => ok(true), () => ok(false, `not ${want} reviewed circles`));
    const ticked = page => page.locator('[aria-label^="Mark "]').evaluateAll(all => all.map(b => b.ariaPressed));
    let page = await openOn(open, await start());
    await load(page, 'feature/one');
    await go(page, 1);
    await press(page, 'Mark hello.txt as reviewed');
    await go(page, 2);
    await go(page, 2); // marks ALL
    await page.waitForFunction(async () => { // both are on disk
      const items = await (await fetch('/api/session?branch=refs/heads/feature/one')).json();
      return items.map(item => item.kind).sort().join() === 'reviewed-all,reviewed-file';
    });
    await page.goto('about:blank');
    await stop();

    page = await openOn(open, await start());
    await load(page, 'feature/one');
    await circles(page, 2);
    push('feature/one', 'fff6', { 'hello.txt': 'newer\n' });
    await page.evaluate(() => { window.before = onionDiff; });
    await page.click('#refresh');
    await page.waitForFunction(() => onionDiff !== before && onionDiff.complete);
    await circles(page, 1); // not the new commit, and so not ALL
    await go(page, 3); // marks ALL again
    await go(page, 3); // unmarks it
    await circles(page, 1); // what was reviewed before the new commit came in
    await go(page, 1);
    await go(page, 1); // unmarks the commit
    equal(await ticked(page), ['false', 'true'], 'ticks of goodbye.txt and hello.txt');
    await page.goto('about:blank');
  }),
  'two pages on one branch do not undo what the other one saved': ({ open, equal }) => withRemote(async ({ start }) => {
    const address = await start(), pages = [await openOn(open, address), await openOn(open, address)];
    for (const page of pages) await load(page, 'feature/one');
    await stage(pages[0], 'hello.txt', 'typo', 'Start review');
    const saved = reading(pages[1], '/api/session');
    await press(pages[1], 'Pin goodbye.txt');
    await saved;
    const page = await openOn(open, address);
    await load(page, 'feature/one');
    equal(await pinned(page), ['Pin goodbye.txt'], 'pinned');
    await page.click('#staged-icon');
    equal(await staged(page), [['hello.txt', 'typo']], 'staged');
    for (const each of [...pages, page]) await each.goto('about:blank');
  }),
};
