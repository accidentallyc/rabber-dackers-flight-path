// Checks for the page of the server, on the repository from fixture.mjs. How to run them is in ../readme.md.
const choose = (page, name, side = 'branch') => page.selectOption('#' + side, { label: name });
const load = async (page, name) => {
  await page.waitForFunction(() => document.querySelectorAll('#branch option').length > 1);
  await choose(page, name);
  await page.waitForFunction(() => window.onionDiff?.complete, null, { timeout: 15000 });
};
const go = (page, i) => page.locator('#timeline button').nth(i - 1).click();
const panels = page => page.locator('.panel h2').evaluateAll(all => all.map(h => h.firstChild.data));
const entries = page => page.locator('#files .entry:visible').allTextContents();
const selected = page => page.locator('#timeline [aria-current] span').textContent();
// The text that is really on screen, with the edits as far as they have played.
const text = (page, name) => page.evaluate(name => {
  const panel = [...document.querySelectorAll('.panel')].find(p => p.querySelector('h2').firstChild.data === name);
  const part = c => c.nodeType === 3 ? c.data : c.matches('.box') && parseFloat(c.style.width) > 0 ? c.querySelector(':scope > span:not(.spot)').textContent : '';
  return panel && [...panel.querySelectorAll('.row:not(.shut)')].map(r => [...r.text.childNodes].map(part).join('')).join('\n');
}, name);
const plays = async (page, name, want, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100)) if (await text(page, name) === want) return true;
  return false;
};
const scrollTo = (page, name) => page.locator('.panel', { has: page.locator(`h2:text("${name}")`) }).evaluate(p => p.scrollIntoView());
const FAST = { reducedMotion: 'reduce' };

export default {
  'the app opens empty, with master as the target': async ({ open, ok, equal }) => {
    const page = await open();
    await page.waitForFunction(() => document.querySelectorAll('#branch option').length > 1);
    equal(await page.locator('.panel').count(), 0, 'panels');
    ok(!await page.locator('#timeline').isVisible(), 'the timeline is visible');
    equal(await page.locator('#target').evaluate(s => s.selectedOptions[0].text), 'master', 'target');
    equal(await page.locator('#branch option:not([hidden])').allTextContents(), ['feature/empty', 'feature/hide', 'feature/line-break', 'feature/one', 'feature/two', 'master'], 'branches');
  },
  'a branch loads after 2 seconds, at ALL': async ({ open, ok, equal, shot }) => {
    const page = await open();
    const asked = [];
    page.on('request', r => r.url().includes('/api/review') && asked.push([Date.now(), decodeURIComponent(r.url())]));
    await page.waitForFunction(() => document.querySelectorAll('#branch option').length > 1);
    await choose(page, 'feature/two');
    ok(await page.locator('#status').isVisible(), 'it does not show that it is loading');
    await page.waitForTimeout(1000);
    const last = Date.now();
    await choose(page, 'feature/one');
    await page.waitForFunction(() => window.onionDiff?.complete, null, { timeout: 15000 });
    equal(asked.length, 1, 'reviews asked for');
    ok(asked[0]?.[1].endsWith('feature/one'), 'the wrong branch loaded');
    ok(asked[0]?.[0] - last >= 1950, `it only waited ${asked[0]?.[0] - last} ms`);
    equal(await selected(page), 'ALL', 'selected');
    equal(await panels(page), ['docs/list.txt', 'docs/notes.txt', 'goodbye.txt', 'hello.txt'], 'panels');
    equal(await page.locator('.marker.past, .marker.future').count(), 0, 'markers for other commits');
    ok(!await page.locator('#status').isVisible(), 'it still shows that it is loading');
    ok(await plays(page, 'docs/list.txt', 'milk\neggs\ngreen grapes\nfive figs\nbread\nbutter\n'), 'docs/list.txt ends on the wrong text');
    await shot(page, 'all');
  },
  'one commit shows its own files, and markers for the others': async ({ open, ok, equal, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await go(page, 3);
    equal(await panels(page), ['goodbye.txt', 'hello.txt'], 'panels');
    const want = await page.evaluate(() => onionDiff.textAt('hello.txt', 3));
    ok(want.startsWith('Never gonna to\n 3\nnew foo baz qux\n1 3 5\n'), 'the text of commit 3 is wrong');
    ok(await plays(page, 'hello.txt', want), 'hello.txt ends on the wrong text');
    ok(await page.locator('.marker.past').count() && await page.locator('.marker.future').count(), 'no markers');
    await shot(page, 'commit-3');
    const hash = await page.evaluate(() => onionDiff.history[4].hash);
    await page.locator(`.marker[aria-label*="${hash}"]`).first().click();
    equal(await selected(page), hash, 'selected after pressing a future marker');
  },
  'new, deleted, empty and binary files': async ({ open, ok, equal, shot }) => {
    const page = await open({ ...FAST, viewport: { width: 2600, height: 800 } });
    await load(page, 'feature/two');
    equal(await panels(page), ['a b.txt', 'docs/list.txt', 'empty.txt', 'new.txt', 'picture.png'], 'panels of ALL');
    await go(page, 1);
    await scrollTo(page, 'new.txt');
    ok(await plays(page, 'new.txt', 'brand new\nwith two lines\n', 5000), 'a new file');
    await go(page, 2);
    ok(await plays(page, 'new.txt', 'brand new 😀\nwith three lines\nlike this\n', 5000), 'an emoji');
    ok(await plays(page, 'docs/list.txt', '', 5000), 'a deleted file');
    await go(page, 3);
    equal(await panels(page), ['picture.png', 'brief.txt'], 'panels of commit 3');
    ok((await page.locator('.panel h2').first().textContent()).includes('no text to show'), 'the picture has no note');
    ok(await plays(page, 'brief.txt', 'only here for a moment\n', 5000), 'a file that goes away again');
    await shot(page, 'commit-with-picture');
  },
  'a file that is binary for one commit still shows in ALL': async ({ open, ok }) => {
    const page = await open(FAST);
    await load(page, 'feature/hide');
    ok(await plays(page, 'hello.txt', 'hidden twice\n', 5000), 'ALL, when it opens');
    await go(page, 1);
    ok((await page.locator('.panel h2').textContent()).includes('no text to show'), 'the binary commit has no note');
    await go(page, 4);
    ok(await plays(page, 'hello.txt', 'hidden twice\n', 5000), 'ALL, after coming back');
    await go(page, 3);
    ok(await plays(page, 'hello.txt', 'hidden twice\n', 5000), 'the commit after it became text again');
  },
  'a line break in a file name does not stop the review': async ({ open, ok, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/line-break');
    ok(await plays(page, 'two\nlines.txt', 'odd name\n', 5000), 'the odd file');
    ok(await plays(page, 'z.txt', 'the next file\n', 5000), 'the file after it');
    await shot(page, 'line-break');
  },
  'the changed files, as a tree and flat, stay for every commit': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    const tree = ['docs', 'list.txt', 'notes.txt', 'goodbye.txt', 'hello.txt'];
    await page.waitForFunction(() => document.querySelectorAll('#files .entry').length === 5);
    equal(await entries(page), tree, 'tree');
    await go(page, 1);
    equal(await entries(page), tree, 'tree on commit 1');
    await page.click('#files summary');
    equal(await entries(page), ['docs', 'goodbye.txt', 'hello.txt'], 'closed folder');
    await page.click('#view');
    equal(await entries(page), ['docs/list.txt', 'docs/notes.txt', 'goodbye.txt', 'hello.txt'], 'flat');
  },
  'another target branch': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await choose(page, 'feature/one', 'target');
    await choose(page, 'master');
    await page.waitForFunction(() => onionDiff.names.includes('later.txt'), null, { timeout: 15000 });
    equal(await panels(page), ['later.txt'], 'panels');
  },
  'a branch without commits says so': async ({ open, ok, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/empty');
    ok((await page.locator('#status').textContent()).includes("no commits that master doesn't have"), 'it says nothing');
    equal(await panels(page), [], 'panels');
  },
  'collapsing the panel moves everything left': async ({ open, ok, equal }) => {
    const page = await open();
    await load(page, 'feature/one');
    await page.waitForTimeout(900); // the panels slide in first
    const left = () => page.evaluate(() => [document.querySelector('.panel').getBoundingClientRect().left, document.querySelector('#timeline button').getBoundingClientRect().left]);
    const before = await left();
    await page.click('#collapse');
    await page.waitForTimeout(900);
    const after = await left();
    ok(after[0] < before[0] - 200 && after[1] < before[1] - 100, `from ${before} to ${after}`);
    ok(!await page.locator('#branch').isVisible(), 'the panel is still there');
    await page.click('#explorer-icon');
    await page.waitForTimeout(900);
    equal(await left(), before, 'after opening it again');
  },
  'refresh loads the same branch again, without the 2 seconds': async ({ open, ok, equal, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await shot(page, 'refresh');
    await page.evaluate(() => { window.before = onionDiff; });
    const pressed = Date.now();
    await page.click('#refresh');
    await page.waitForFunction(() => onionDiff !== before && onionDiff.complete);
    ok(Date.now() - pressed < 1500, 'it waited');
    equal(await page.locator('#branch').evaluate(s => s.selectedOptions[0].text), 'feature/one', 'branch');
    equal(await page.locator('#timeline button').count(), 7, '5 commits, ALL and refresh');
    equal(await selected(page), 'ALL', 'selected');
  },
  'markers go under the line numbers when a file scrolls right': async ({ open, ok, equal, shot }) => {
    const page = await open({ ...FAST, viewport: { width: 700, height: 800 } });
    await load(page, 'feature/one');
    await go(page, 3);
    await page.waitForFunction(() => document.querySelector('.text .marker.future'));
    await scrollTo(page, 'hello.txt');
    // Scrolls until a marker of the text is in the middle of the line numbers, and asks what is on top there.
    const top = await page.evaluate(() => {
      const panel = [...document.querySelectorAll('.panel')].find(p => p.querySelector('h2').firstChild.data === 'hello.txt');
      const file = panel.querySelector('.file'), marker = file.querySelector('.text .marker.future');
      const middle = node => { const r = node.getBoundingClientRect(); return r.left + r.width / 2; };
      const num = marker.closest('.row').num;
      file.scrollLeft = middle(marker) - middle(num);
      const r = marker.getBoundingClientRect(), x = middle(marker);
      return { off: Math.abs(x - middle(num)), num: num.contains(document.elementFromPoint(x, r.top + r.height / 2)) };
    });
    ok(top.off < 30, `the marker is ${top.off}px away from the line numbers`);
    equal(top.num, true, 'the line numbers are on top');
    await shot(page, 'scrolled-right');
  },
  'the line numbers stay in one column when a file scrolls right': async ({ open, ok, equal, shot }) => {
    const page = await open({ ...FAST, viewport: { width: 700, height: 800 } });
    await load(page, 'feature/one');
    await scrollTo(page, 'hello.txt');
    ok(await plays(page, 'hello.txt', await page.evaluate(() => onionDiff.textAt('hello.txt', 5)), 5000), 'hello.txt ends on the wrong text');
    const seen = await page.evaluate(() => {
      const panel = [...document.querySelectorAll('.panel')].find(p => p.querySelector('h2').firstChild.data === 'hello.txt');
      const file = panel.querySelector('.file'), edge = file.getBoundingClientRect().left;
      file.scrollLeft = file.scrollWidth;
      return { scrolled: file.scrollLeft, lefts: [...new Set([...file.querySelectorAll('.row:not(.shut) .num')].map(n => Math.round(n.getBoundingClientRect().left - edge)))] };
    });
    ok(seen.scrolled > 100, `it only scrolled ${seen.scrolled}px`);
    equal(seen.lefts, [0], 'distances of the line numbers from the left edge');
    await shot(page, 'numbers-in-one-column');
  },
  'pinned panels stay': async ({ open, equal }) => {
    const page = await open(FAST);
    await load(page, 'feature/one');
    await page.locator('[aria-label="Pin docs/list.txt"]').click();
    await go(page, 1);
    equal(await panels(page), ['docs/list.txt', 'hello.txt'], 'panels on the first commit');
  },
};
