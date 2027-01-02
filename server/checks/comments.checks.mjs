// Checks for commenting, on the repository from fixture.mjs. Nothing reaches GitHub: the answers of the server are made up here.
import { go, load, panelOf, plays, press, scrollTo, textAt } from './helpers.mjs';

const played = async (page, name, i) => plays(page, name, await textAt(page, name, i), 5000);
const row = (panel, line) => panel.locator('.row').nth(line - 1);
const buttons = page => page.locator('.comment .buttons button').allTextContents();

// Answers every POST with `answer(path, body)`, and remembers what was posted. It also writes down each note that is played.
const withServer = async (open, answer = () => ({ status: 204 }), options) => {
  const page = await open({ reducedMotion: 'reduce', ...options });
  page.setDefaultTimeout(5000);
  page.posted = [];
  await page.route('**/api/{comment,flight-review}', route => {
    const path = new URL(route.request().url()).pathname, body = route.request().postDataJSON();
    page.posted.push([path, body]);
    return route.fulfill(answer(path, body));
  });
  await page.evaluate(() => {
    window.notes = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { notes.push(Math.round(this.frequency.value)); return start.apply(this, args); };
  });
  return page;
};
const notes = page => page.evaluate(() => window.notes);
const lines = (...events) => ({ contentType: 'application/x-ndjson', body: events.map(e => JSON.stringify(e) + '\n').join('') });
const hashOf = (page, i) => page.evaluate(i => onionDiff.history[i].hash, i);

const openOnLine = async (page, panel, line) => {
  await row(panel, line).locator('.text').hover();
  await row(panel, line).locator('.line-comment').click();
};
const select = (panel, from, to) => panel.evaluate((panel, [from, to]) => {
  const rows = panel.querySelectorAll('.row'), range = document.createRange();
  range.setStart(rows[from - 1].text, 0);
  range.setEnd(rows[to - 1].text, rows[to - 1].text.childNodes.length);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
}, [from, to]);

export default {
  'commenting on a whole file goes straight to GitHub, dings and closes': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open);
    await load(page, 'feature/one');
    await go(page, 1);
    const panel = panelOf(page, 'hello.txt');
    await shot(page, 'message-icon');
    await press(page, 'Comment on hello.txt');
    equal(await buttons(page), ['Cancel', 'Start review', 'Submit comment'], 'buttons');
    const [box, file] = [await panel.locator('.comment').boundingBox(), await panel.locator('.file').boundingBox()];
    equal([box.x, box.width, box.y + box.height], [file.x, file.width, file.y + file.height], 'the box fits the bottom of the diff panel');
    await press(page, 'Submit comment');
    equal(page.posted.length, 0, 'empty comments posted');
    await page.keyboard.type('typo');
    await shot(page, 'message-box');
    await press(page, 'Submit comment');
    await page.waitForFunction(() => !document.querySelector('.comment'));
    equal(page.posted, [['/api/comment', { branch: 'refs/heads/feature/one', target: 'refs/heads/master', onAll: false, text: 'typo', file: 'hello.txt', commit: await hashOf(page, 1), firstLine: 0, lastLine: 0 }]], 'posted');
    equal(await notes(page), [1047], 'notes of the ding');
  },
  'what I wrote stays when a panel goes off screen, moves to another commit, or can not load': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open, undefined, { viewport: { width: 1100, height: 700 } });
    await load(page, 'feature/one');
    const FIRST = 'docs/list.txt', panel = panelOf(page, FIRST), texts = () => panel.locator('textarea').evaluateAll(all => all.map(t => t.value).sort());
    await played(page, FIRST, 6);
    await openOnLine(page, panel, 2);
    await page.keyboard.type('on a line');
    await press(page, 'Comment on ' + FIRST);
    await page.keyboard.type('on the file');
    await scrollTo(page, 'hello.txt');
    await page.waitForFunction(() => !document.querySelector('.panel .file').firstChild);
    await scrollTo(page, FIRST);
    await page.waitForFunction(() => document.querySelector('.panel .comment.inline'));
    equal(await texts(), ['on a line', 'on the file'], 'after coming back on screen');
    await go(page, 4);
    await page.waitForFunction(() => !document.querySelector('.panel .comment'));

    await page.evaluate(() => { const real = window.real = fetch; window.fetch = (url, ...rest) => url.startsWith('/api/content') ? Promise.reject(new Error('no answer')) : real(url, ...rest); });
    await go(page, 6);
    await page.waitForFunction(() => document.querySelector('.panel h2').textContent.includes("Can't load: no answer"));
    equal(await texts(), ['on the file'], 'when it can not load');
    await shot(page, 'can-not-load');
    await page.evaluate(() => { window.fetch = real; });
    await press(page, 'Replay ' + FIRST);
    await page.waitForFunction(() => document.querySelector('.panel .comment.inline'));
    equal(await texts(), ['on a line', 'on the file'], 'after loading it again');
    ok(!(await panel.locator('h2').textContent()).includes("Can't"), 'it still says that it can not load');
  },
  'a general comment goes to the PR, without a file': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open);
    ok(!await page.locator('#general-comment').isVisible(), 'the icon is there before a branch loads');
    await load(page, 'feature/one');
    const middle = async what => { const b = await page.locator(what).boundingBox(); return b.y + b.height / 2; };
    const icon = await page.locator('#general-comment').boundingBox(), strip = await page.locator('#strip').boundingBox();
    ok(Math.abs(await middle('#general-comment') - await middle('#refresh')) < 2, 'the icon is not in line with the timeline');
    await press(page, 'Comment on the whole PR');
    equal(await buttons(page), ['Cancel', 'Start review', 'Submit comment'], 'buttons');
    const box = await page.locator('.comment').boundingBox();
    equal([box.width, box.x + box.width], [420, icon.x + icon.width], 'width and right edge of the box');
    ok(box.y + box.height < icon.y, 'the box covers the icon');
    await page.keyboard.type('Nice work');
    await shot(page, 'general-comment');
    await go(page, 1);
    await press(page, 'Comment on the whole PR');
    equal(await page.locator('.comment textarea').inputValue(), 'Nice work', 'text after moving to a commit');
    await page.locator('.grip').focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowUp');
    ok((await page.locator('.comment').boundingBox()).y >= strip.y, 'it grew out of the page');
    await press(page, 'Submit comment');
    await page.waitForFunction(() => !document.querySelector('.comment'));
    equal(page.posted, [['/api/comment', { branch: 'refs/heads/feature/one', target: 'refs/heads/master', onPR: true, text: 'Nice work' }]], 'posted');
    equal(await notes(page), [1047], 'notes of the ding');
  },
  'a general comment fits on a phone, and can be held in a flight-review': async ({ open, ok, equal, shot, PHONE }) => {
    const page = await withServer(open, undefined, { viewport: PHONE });
    await load(page, 'feature/one');
    await page.click('#collapse');
    await press(page, 'Comment on the whole PR');
    await page.keyboard.type('Nice work');
    const box = await page.locator('.comment').boundingBox(), main = await page.locator('main').boundingBox();
    ok(box.x >= main.x && box.x + box.width <= main.x + main.width, 'the box is wider than the page');
    await shot(page, 'general-comment-phone');
    await press(page, 'Start review');
    await page.click('#staged-icon');
    equal(await page.locator('#staged-list li').evaluateAll(all => all.map(li => [...li.children].map(c => c.textContent))), [['Nice work']], 'staged');
    equal(page.posted, [], 'posted');
  },
  'the message box can be dragged up': async ({ open, ok }) => {
    const page = await withServer(open);
    await load(page, 'feature/one');
    await press(page, 'Comment on hello.txt');
    const grip = await page.locator('.grip').boundingBox(), before = await page.locator('.comment').boundingBox();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 10);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, grip.y - 70, { steps: 4 });
    await page.mouse.up();
    const after = await page.locator('.comment').boundingBox();
    ok(Math.abs(before.height + 80 - after.height) < 2, `it grew from ${before.height} to ${after.height}`);
    await page.locator('.grip').focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowUp');
    const most = await page.locator('.comment').boundingBox(), file = await panelOf(page, 'hello.txt').locator('.file').boundingBox();
    ok(most.y >= file.y - 1, 'it grew out of the panel');
  },
  'commenting on a line pushes it down, and the box stays without its buttons': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open);
    await load(page, 'feature/one');
    await go(page, 1);
    const panel = panelOf(page, 'hello.txt'), y = async line => (await row(panel, line).boundingBox()).y;
    await played(page, 'hello.txt', 1);
    await row(panel, 2).locator('.text').hover();
    equal(await panel.locator('.line-comment').count(), 1, 'icons');
    await shot(page, 'hovering-a-line');
    const before = [await y(1), await y(2)];
    await openOnLine(page, panel, 2);
    await page.keyboard.type('typo');
    const box = await panel.locator('.comment').boundingBox();
    equal(await y(1), before[0], 'top of line 1');
    ok(await y(2) >= box.y + box.height && box.y >= before[1], 'the box covers text');
    await shot(page, 'box-on-a-line');
    await press(page, 'Submit comment');
    await page.waitForFunction(() => !document.querySelector('.buttons'));
    equal(await panel.locator('textarea').inputValue(), 'typo', 'text in the box');
    equal(page.posted[0][1].firstLine + '-' + page.posted[0][1].lastLine, '2-2', 'lines');
    equal(await notes(page), [], 'notes');
    await shot(page, 'line-comment-submitted');
    await go(page, 2);
    await page.waitForFunction(() => !document.querySelector('.comment'));
    await go(page, 1);
    await page.waitForFunction(() => document.querySelector('.comment.inline')?.nextElementSibling.num.querySelector('.line-comment'));
    equal(await panel.locator('textarea').inputValue(), 'typo', 'text in the box, after coming back to its commit');
  },
  'a staged comment on a line keeps its box, with a badge': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open);
    await load(page, 'feature/one');
    await go(page, 1);
    const panel = panelOf(page, 'hello.txt'), boxes = panel.locator('.comment.inline');
    await played(page, 'hello.txt', 1);
    // The first one starts the flight-review, the second one is added to it.
    for (const [line, button] of [[4, 'Start review'], [2, 'Add comment']]) {
      await openOnLine(page, panel, line);
      await page.keyboard.type('typo on ' + line);
      await press(page, button);
    }
    equal(await boxes.locator('textarea').evaluateAll(all => all.map(t => [t.value, t.readOnly])), [['typo on 2', true], ['typo on 4', true]], 'text in the boxes');
    equal(await boxes.locator('.badge').allTextContents(), ['staged in review', 'staged in review'], 'badges');
    equal(await page.locator('.buttons').count(), 0, 'boxes with buttons');
    equal(await boxes.first().evaluate(box => box.nextElementSibling.num.firstChild.textContent), '2', 'the line below the first box');
    const box = await boxes.first().boundingBox(), badge = await boxes.first().locator('.badge').boundingBox();
    ok(box.x + box.width - badge.x - badge.width < 20 && box.y + box.height - badge.y - badge.height < 20, 'the badge is not on the bottom right');
    await shot(page, 'staged-on-a-line');
    await go(page, 2);
    await go(page, 1);
    await page.waitForFunction(() => document.querySelectorAll('.comment.inline .badge').length === 2);
    await page.click('#staged-icon');
    equal(await page.locator('#staged-list li').count(), 2, 'staged');
    equal(page.posted, [], 'posted');
  },
  'the message box on a line fits beside the scrollbar, also when the file scrolls right': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open, undefined, { viewport: { width: 1100, height: 500 } });
    await load(page, 'feature/one');
    const panel = panelOf(page, 'hello.txt'), file = panel.locator('.file');
    await scrollTo(page, 'hello.txt'); // it starts off screen, and while it plays the line can move away from the cursor
    await played(page, 'hello.txt', 5);
    await openOnLine(page, panel, 2);
    const gaps = () => file.evaluate(f => {
      const box = f.querySelector('.comment').getBoundingClientRect(), left = f.getBoundingClientRect().left;
      return [box.left - left, left + f.clientWidth - box.right].map(Math.round);
    });
    ok(await file.evaluate(f => f.offsetWidth > f.clientWidth && f.scrollWidth > f.clientWidth), 'the file has no scrollbar, or no long line');
    equal(await gaps(), [6, 6], 'space left and right of the box');
    await file.evaluate(f => { f.scrollLeft = f.scrollWidth; });
    equal(await gaps(), [6, 6], 'space left and right of the box, scrolled right');
    await shot(page, 'box-beside-the-scrollbar');
  },
  'commenting on a few lines': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open);
    await load(page, 'feature/one');
    await go(page, 1);
    const panel = panelOf(page, 'hello.txt');
    await played(page, 'hello.txt', 1);
    // Really drag, so the browser makes the selection.
    const a = await row(panel, 2).locator('.text').boundingBox(), b = await row(panel, 4).locator('.text').boundingBox();
    await page.mouse.move(a.x + 11, a.y + 11);
    await page.mouse.down();
    await page.mouse.move(b.x + 30, b.y + 11, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector('.reach.last'));
    equal(await panel.locator('.row').evaluateAll(all => all.flatMap((r, i) => r.querySelector('.reach') ? [i + 1] : [])), [2, 3, 4], 'lines with the line');
    equal(await panel.locator('.row').evaluateAll(all => all.flatMap((r, i) => r.querySelector('.line-comment') ? [i + 1] : [])), [2], 'lines with the icon');
    await shot(page, 'a-few-lines-selected');
    await panel.locator('.line-comment').click();
    await page.keyboard.type('typo');
    await shot(page, 'box-on-a-few-lines');
    await press(page, 'Submit comment');
    await page.waitForFunction(() => !document.querySelector('.buttons'));
    equal([page.posted[0][1].firstLine, page.posted[0][1].lastLine], [2, 4], 'lines');
  },
  'a line has its number of after the commit, even when not every edit has played': async ({ open, equal }) => {
    const page = await withServer(open, undefined, { reducedMotion: 'no-preference' });
    await load(page, 'feature/one');
    await go(page, 5); // adds a line above "new foo baz qux"
    const panel = panelOf(page, 'hello.txt'), line = panel.locator('.row', { hasText: 'new foo baz qux' });
    await line.locator('.text').hover();
    await line.locator('.line-comment').click();
    await page.keyboard.type('typo');
    await press(page, 'Submit comment');
    await page.waitForFunction(() => !document.querySelector('.buttons'));
    equal(page.posted[0][1].firstLine, 4, 'line');
  },
  'a selection that stops before a line leaves it out': async ({ open, equal }) => {
    const page = await withServer(open);
    await load(page, 'feature/one');
    await go(page, 1);
    const panel = panelOf(page, 'hello.txt');
    await played(page, 'hello.txt', 1);
    await select(panel, 2, 4);
    await page.evaluate(() => { const r = getSelection().getRangeAt(0), end = r.endContainer; getSelection().setBaseAndExtent(r.startContainer, 0, end, 0); });
    await panel.locator('.row').nth(2).locator('.reach.last').waitFor({ state: 'attached', timeout: 5000 }).catch(() => {}); // on line 3, because line 4 has one until the page catches up
    equal(await panel.locator('.row').evaluateAll(all => all.flatMap((r, i) => r.querySelector('.reach') ? [i + 1] : [])), [2, 3], 'lines');
  },
  'what GitHub refuses stays in the box': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open);
    // Not through the network, because the browser reports a failed request as an error of the page.
    await page.evaluate(() => { const real = fetch; window.fetch = (url, ...rest) => url === '/api/comment' ? Promise.resolve(new Response('line could not be resolved\n', { status: 502 })) : real(url, ...rest); });
    await load(page, 'feature/one');
    await press(page, 'Comment on hello.txt');
    await page.keyboard.type('typo');
    await press(page, 'Submit comment');
    await page.waitForFunction(() => document.querySelector('.comment .problem').textContent);
    equal(await page.locator('.comment .problem').textContent(), "Can't comment: line could not be resolved", 'problem');
    equal(await page.locator('.comment textarea').inputValue(), 'typo', 'text');
    ok(await page.locator('.comment .main').isEnabled(), 'it can not be tried again');
    equal(await notes(page), [], 'notes');
    await shot(page, 'refused');
  },
  'a flight-review holds the comments until it is sent, with a chime': async ({ open, ok, equal, shot }) => {
    const page = await withServer(open, () => lines({ type: 'sent', index: 1 }, { type: 'sent', index: 0 }, { type: 'done' }));
    await load(page, 'feature/one');
    await press(page, 'Comment on hello.txt');
    await page.keyboard.type('typo');
    await press(page, 'Start review');
    await page.waitForFunction(() => !document.querySelector('.comment'));
    await go(page, 4);
    await press(page, 'Comment on docs/list.txt');
    equal(await buttons(page), ['Cancel', 'Add comment'], 'buttons');
    await page.keyboard.type('Sort these by name');
    await press(page, 'Add comment');
    await page.click('#staged-icon');
    equal(await page.locator('#staged-list li').evaluateAll(all => all.map(li => [...li.children].map(c => c.textContent))), [['hello.txt', 'typo'], ['docs/list.txt', 'Sort these by name']], 'staged');
    ok(!await page.locator('#explorer').isVisible(), 'the branch explorer is still there');
    equal(page.posted, [], 'posted before sending');
    await shot(page, 'staged-review');
    await page.click('#send');
    await page.waitForFunction(() => !document.querySelector('#staged-list li'));
    equal(page.posted[0][1].map(c => [c.file, c.onAll, c.commit]), [['hello.txt', true, await hashOf(page, 5)], ['docs/list.txt', false, await hashOf(page, 4)]], 'posted');
    equal(await notes(page), [523, 659, 784], 'notes of the chime');
    await press(page, 'Comment on hello.txt');
    equal(await buttons(page), ['Cancel', 'Start review', 'Submit comment'], 'buttons after sending');
    await page.click('#explorer-icon');
    ok(await page.locator('#explorer').isVisible(), 'the branch explorer does not come back');
  },
  'a staged comment that GitHub refuses stays in the list': async ({ open, equal, shot }) => {
    const page = await withServer(open, () => lines({ type: 'sent', index: 0 }, { type: 'refused', index: 1, message: 'line could not be resolved' }, { type: 'done' }));
    await load(page, 'feature/one');
    for (const [name, button] of [['hello.txt', 'Start review'], ['docs/list.txt', 'Add comment']]) {
      await press(page, 'Comment on ' + name);
      await page.keyboard.type('typo');
      await press(page, button);
    }
    await page.click('#staged-icon');
    await page.click('#send');
    await page.waitForFunction(() => document.querySelectorAll('#staged-list li').length === 1);
    equal(await page.locator('#staged-list li').evaluateAll(all => all.map(li => [...li.children].map(c => c.textContent))), [['docs/list.txt', 'typo', 'line could not be resolved']], 'staged');
    equal(await notes(page), [], 'notes');
    await shot(page, 'staged-refused');
  },
};
