// Checks for the page of the server, on the repository from fixture.mjs. How to run them is in ../readme.md.
import { choose, entries, go, load, panelOf, panels, plays, press, scrollTo, selected, text, textAt } from './helpers.mjs';

const FAST = { reducedMotion: 'reduce' };

// Plays ALL of feature/one from the start. Not by pressing ALL twice, because that marks it as reviewed.
const replayAll = async page => { await go(page, 1); await go(page, 6); };

export default {
  'the app opens empty, with master as the target': async ({ open, ok, equal }) => {
    const page = await open();
    await page.waitForFunction(() => document.querySelectorAll('#branch option').length > 1);
    equal(await page.locator('.panel').count(), 0, 'panels');
    ok(!await page.locator('#timeline').isVisible(), 'the timeline is visible');
    equal(await page.locator('#target').evaluate(s => s.selectedOptions[0].text), 'master', 'target');
    equal(await page.locator('#branch option:not([hidden])').allTextContents(), ['feature/empty', 'feature/hide', 'feature/line-break', 'feature/line-order', 'feature/odd-name', 'feature/one', 'feature/two', 'master'], 'branches');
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
    const want = await textAt(page, 'hello.txt', 3);
    ok(want.startsWith('Never gonna to\n 3\nnew foo baz qux\n1 3 5\n'), 'the text of commit 3 is wrong');
    ok(await plays(page, 'hello.txt', want), 'hello.txt ends on the wrong text');
    ok(await page.locator('.marker.past').count() && await page.locator('.marker.future').count(), 'no markers');
    await shot(page, 'commit-3');
    const hash = await page.evaluate(() => onionDiff.history[4].short);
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
  'a file name that is not UTF-8 shows its code, and a missing change is never silent': async ({ open, ok, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/odd-name');
    ok(await plays(page, 'caf\\xe9.txt', 'odd name\n', 5000), 'the code does not show');
    await page.route('**/api/content?*', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).split('\n').filter(line => !line.includes('"patch"')).join('\n') });
    });
    await go(page, 1);
    await page.waitForFunction(() => document.querySelector('.panel h2').textContent.includes('A change of this file is missing'), null, { timeout: 5000 }).catch(() => ok(false, 'it says nothing'));
    await shot(page, 'missing-change');
  },
  'new lines of two edits on one old line are drawn in the right order': async ({ open, ok, equal, shot }) => {
    const page = await open(FAST);
    await load(page, 'feature/line-order');
    await go(page, 2);
    const want = await textAt(page, 'step.txt', 2);
    ok(await plays(page, 'step.txt', want, 5000), `drawn as ${JSON.stringify(await text(page, 'step.txt'))}`);
    // A comment gets the number of its line from the same rows.
    equal(await page.evaluate(async () => {
      const { liveRows } = await import('/file.js');
      return liveRows(document.querySelector('.file')).findIndex(row => row.text.textContent.startsWith('feature/one')) + 1;
    }), 3, 'line of feature/one');
    await shot(page, 'line-order');
    await go(page, 4);
    ok(await plays(page, 'join.txt', await textAt(page, 'join.txt', 4), 5000), `drawn as ${JSON.stringify(await text(page, 'join.txt'))}`);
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
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes("no commits that master doesn't have"), null, { timeout: 3000 }).catch(() => ok(false, 'it says nothing'));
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
    const asked = page.waitForRequest('**/api/refresh'), pressed = Date.now();
    await page.click('#refresh');
    await asked;
    ok(Date.now() - pressed < 1500, 'it waited');
    await page.waitForFunction(() => onionDiff !== before && onionDiff.complete);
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
    ok(await plays(page, 'hello.txt', await textAt(page, 'hello.txt', 5), 5000), 'hello.txt ends on the wrong text');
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
  'a panel has one button, to play, pause or replay it': async ({ open, ok, equal, shot }) => {
    const FIRST = 'docs/list.txt', SECOND = 'docs/notes.txt';
    const page = await open();
    const shows = (tool, name) => page.getByRole('button', { name: `${tool} ${name}`, exact: true }).waitFor({ timeout: 8000 }).then(() => ok(true), () => ok(false, `no ${tool} button on ${name}`));
    // Everything that moves: the boxes, and how far each animation is.
    const look = name => panelOf(page, name).locator('.file').evaluate(f => f.innerHTML + f.getAnimations({ subtree: true }).map(a => a.currentTime));
    const end = name => textAt(page, name, 6);
    await load(page, 'feature/one');
    await replayAll(page);
    await shows('Pause', FIRST);
    await shows('Play', SECOND);
    await shot(page, 'play-pause');

    await press(page, 'Play ' + SECOND);
    await shows('Pause', SECOND);
    await shows('Play', FIRST); // it pauses

    await page.waitForTimeout(1500); // the part that it is in finishes first
    const before = await look(FIRST);
    ok(await plays(page, SECOND, await end(SECOND).then(t => t.replace('this one waits until you scroll down to it\n', ''))), SECOND + ' does not play while the other is paused');
    await shows('Replay', SECOND);
    equal(await look(FIRST), before, 'the paused panel');
    ok(await text(page, FIRST) !== await end(FIRST), 'it was paused too late to tell anything');

    await press(page, 'Play ' + FIRST);
    ok(await plays(page, FIRST, await end(FIRST), 8000), FIRST + ' does not go on');
    await shows('Replay', FIRST);
    await press(page, 'Replay ' + FIRST);
    await shows('Pause', FIRST);
    ok((await text(page, FIRST)).includes('red apples'), 'it does not start over');
    ok(await plays(page, FIRST, await end(FIRST), 12000), FIRST + ' ends on the wrong text after a replay');
  },
  'playing a paused panel, or replaying one, pauses the one that plays': async ({ open, ok }) => {
    const FIRST = 'docs/list.txt', SECOND = 'docs/notes.txt';
    const page = await open();
    const shows = (tool, name) => page.getByRole('button', { name: `${tool} ${name}`, exact: true }).waitFor({ timeout: 8000 }).catch(() => ok(false, `no ${tool} button on ${name}`));
    await load(page, 'feature/one');
    await replayAll(page);
    await shows('Pause', FIRST);
    await press(page, 'Play ' + SECOND);
    await shows('Pause', SECOND);
    await press(page, 'Play ' + FIRST);
    await shows('Pause', FIRST);
    await shows('Play', SECOND);
    await shows('Replay', FIRST);
    await press(page, 'Play ' + SECOND);
    await shows('Pause', SECOND);
    await press(page, 'Replay ' + FIRST);
    await shows('Play', SECOND);
    await shows('Pause', FIRST);
    await shows('Play', SECOND); // it waits for me, also when the other one starts
  },
  'the content of a panel is only loaded while it is on screen': async ({ open, ok, equal }) => {
    const page = await open({ ...FAST, viewport: { width: 1000, height: 500 } }), LAST = 'hello.txt', asked = [];
    page.on('request', r => r.url().includes('/api/content') && asked.push(new URL(r.url()).searchParams.get('file')));
    const has = name => panelOf(page, name).locator('.file').evaluate(f => [f.childElementCount > 0, !!f.panel.content]);
    const until = (name, loaded) => page.waitForFunction(([name, loaded]) => [...document.querySelectorAll('.file')].some(f => f.panel.name === name && !!f.firstChild === loaded && !!f.panel.content === loaded), [name, loaded]);
    await load(page, 'feature/one');
    await until('docs/list.txt', true);
    await page.waitForTimeout(300); // nothing else should load
    equal(asked.includes(LAST) || asked.includes('goodbye.txt'), false, 'asked for a file that is off screen');
    equal(await has(LAST), [false, false], LAST + ' is loaded before it is on screen');
    await scrollTo(page, LAST);
    await until(LAST, true);
    ok(await plays(page, LAST, await textAt(page, LAST, 5), 5000), LAST + ' ends on the wrong text');
    await scrollTo(page, 'docs/list.txt');
    await until(LAST, false);
    await until('docs/list.txt', true);
    await go(page, 2); // while it is off screen on ALL, and it has only the content of ALL
    await page.waitForFunction(() => document.querySelector('.panel h2').firstChild.data === 'goodbye.txt');
    await scrollTo(page, LAST);
    ok(await plays(page, LAST, await textAt(page, LAST, 2), 5000), LAST + ' ends on the wrong text on commit 2');
  },
  'a panel looks the same when it comes back on screen (stub for PF1)': async ({ open, ok, equal, shot }) => {
    const page = await open({ ...FAST, viewport: { width: 1100, height: 420 } });
    await load(page, 'feature/one');
    const look = name => panelOf(page, name).locator('.file').evaluate(f => [f.scrollTop, [...f.querySelectorAll('.row')].map(r => r.className + r.num.textContent + '|' + r.offsetTop + '|' + [...r.querySelectorAll('.box, .marker')].map(n => n.className + n.offsetWidth + n.offsetLeft))]);
    const isEmpty = name => page.waitForFunction(name => ![...document.querySelectorAll('.file')].find(f => f.panel.name === name).firstChild, name);
    const settled = name => page.waitForFunction(name => { const p = [...document.querySelectorAll('.file')].find(f => f.panel.name === name).panel; return p.drawn && !p.busy; }, name);
    for (const commit of [6, 4]) {
      await go(page, commit);
      for (const [name, other] of [['docs/notes.txt', 'hello.txt'], ['goodbye.txt', 'docs/list.txt'], ['hello.txt', 'docs/list.txt']]) {
        await scrollTo(page, name);
        await settled(name);
        await page.waitForTimeout(500);
        await panelOf(page, name).locator('.file').evaluate(f => { f.scrollTop = 130; });
        await page.waitForTimeout(500);
        const before = await look(name);
        ok(before[0] > 50, name + ' does not scroll');
        await scrollTo(page, other);
        await isEmpty(name);
        await scrollTo(page, name);
        await settled(name);
        equal(await look(name), before, `${name} on commit ${commit}`);
      }
    }
    await shot(page, 'back-on-screen');
  },
  'a paused panel is still paused when it comes back on screen': async ({ open, ok }) => {
    const page = await open({ viewport: { width: 1000, height: 700 } }), FIRST = 'docs/list.txt';
    await load(page, 'feature/one');
    await press(page, 'Pause ' + FIRST);
    await scrollTo(page, 'hello.txt');
    await page.waitForFunction(() => !document.querySelector('.file').firstChild);
    await scrollTo(page, FIRST);
    await page.waitForFunction(() => document.querySelector('.file').firstChild);
    await page.waitForTimeout(1500);
    ok((await text(page, FIRST)).includes('red apples'), 'it plays');
    await press(page, 'Play ' + FIRST);
    ok(await plays(page, FIRST, await textAt(page, FIRST, 6), 8000), 'it does not go on');
  },
  'the next panel gets its turn when one is paused': async ({ open, ok }) => {
    const page = await open();
    await load(page, 'feature/one');
    await replayAll(page);
    await press(page, 'Pause docs/list.txt');
    await page.getByRole('button', { name: 'Pause docs/notes.txt', exact: true }).waitFor({ timeout: 2000 }).catch(() => ok(false, 'docs/notes.txt does not start'));
  },
};
