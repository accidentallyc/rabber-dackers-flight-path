// Checks for features/reviewed-items.feature, on the repository from fixture.mjs.
// On feature/one, commit 1 changes hello.txt, and commit 2 changes goodbye.txt and hello.txt. 6 is ALL.
import { choose, go, load, panels, press, selected } from './helpers.mjs';

const FAST = { reducedMotion: 'reduce' };
const ALL = 6;
const tick = (page, name) => press(page, `Mark ${name} as reviewed`);
/** The checkmark of each panel: on, off, or none when it isn't there. */
const ticks = page => page.locator('.panel').evaluateAll(all => Object.fromEntries(all.map(p => {
  const check = p.querySelector('[aria-label^="Mark "]');
  return [p.querySelector('h2').firstChild.data, check.checkVisibility() ? check.ariaPressed === 'true' ? 'on' : 'off' : 'none'];
})));
/** The numbers of the circles that are reviewed. */
const reviewed = page => page.locator('#timeline button:not(#refresh)').evaluateAll(all => all.flatMap((dot, i) => dot.ariaLabel.endsWith(', reviewed') ? [i + 1] : []));
const open2 = async open => {
  const page = await open(FAST);
  await load(page, 'feature/one');
  await go(page, 2);
  return page;
};

export default {
  'the checkmark ticks one file in one commit': async ({ open, equal, shot }) => {
    const page = await open2(open);
    equal(await page.locator('.panel').first().locator('.bar button:visible').evaluateAll(all => all.slice(0, 3).map(b => b.ariaLabel)), ['Pin goodbye.txt', 'Hide goodbye.txt', 'Mark goodbye.txt as reviewed'], 'tools');
    await tick(page, 'hello.txt');
    equal(await ticks(page), { 'goodbye.txt': 'off', 'hello.txt': 'on' }, 'commit 2');
    equal(await reviewed(page), [], 'reviewed circles');
    await shot(page, 'one-file');
    await go(page, 3);
    equal(await ticks(page), { 'goodbye.txt': 'off', 'hello.txt': 'off' }, 'commit 3');
    await go(page, 2);
    await tick(page, 'goodbye.txt');
    equal(await reviewed(page), [2], 'reviewed circles with both files');
    await tick(page, 'hello.txt');
    equal(await ticks(page), { 'goodbye.txt': 'on', 'hello.txt': 'off' }, 'commit 2 after unticking');
    equal(await reviewed(page), [], 'reviewed circles after unticking');
  },
  'the checkmark on ALL ticks the file in every commit': async ({ open, equal, shot }) => {
    const page = await open2(open);
    await go(page, ALL);
    const none = { 'docs/list.txt': 'off', 'docs/notes.txt': 'off', 'goodbye.txt': 'off', 'hello.txt': 'off' };
    equal(await ticks(page), none, 'ALL');
    await tick(page, 'hello.txt');
    equal(await ticks(page), { ...none, 'hello.txt': 'on' }, 'ALL after ticking');
    equal(await reviewed(page), [1, 5], 'reviewed circles: the commits that only change hello.txt');
    await shot(page, 'tick-on-all');
    await go(page, 2);
    equal(await ticks(page), { 'goodbye.txt': 'off', 'hello.txt': 'on' }, 'commit 2');
    await tick(page, 'hello.txt');
    await go(page, ALL);
    equal(await ticks(page), none, 'ALL, with one commit unticked');
    await tick(page, 'hello.txt');
    await tick(page, 'hello.txt');
    equal(await ticks(page), none, 'ALL after unticking');
    equal(await reviewed(page), [], 'reviewed circles after unticking');
  },
  'the circle that I am on marks the commit, and brings back the ticks': async ({ open, equal, shot }) => {
    const page = await open2(open);
    equal(await reviewed(page), [], 'going to a commit marked it');
    await tick(page, 'hello.txt');
    await go(page, 2);
    equal(await ticks(page), { 'goodbye.txt': 'on', 'hello.txt': 'on' }, 'marked');
    equal(await reviewed(page), [2], 'reviewed circles');
    await shot(page, 'one-commit');
    await go(page, 2);
    equal(await ticks(page), { 'goodbye.txt': 'off', 'hello.txt': 'on' }, 'unmarked');
    equal(await reviewed(page), [], 'reviewed circles after unmarking');
  },
  'unmarking a commit starts from zero when I ticked all of its files': async ({ open, equal }) => {
    const page = await open2(open);
    await tick(page, 'hello.txt');
    await tick(page, 'goodbye.txt');
    await go(page, 2);
    equal(await ticks(page), { 'goodbye.txt': 'off', 'hello.txt': 'off' }, 'ticks');
    equal(await reviewed(page), [], 'reviewed circles');
  },
  'ALL marks every commit, and brings back the ones from before': async ({ open, equal, shot }) => {
    const page = await open2(open);
    await go(page, 2);
    await go(page, 3);
    await tick(page, 'hello.txt');
    await go(page, ALL);
    equal(await reviewed(page), [2], 'going to ALL marked it');
    await go(page, ALL);
    equal(await reviewed(page), [1, 2, 3, 4, 5, ALL], 'marked');
    await shot(page, 'all');
    await go(page, ALL);
    equal(await reviewed(page), [2], 'unmarked');
    await go(page, 3);
    equal(await ticks(page), { 'goodbye.txt': 'off', 'hello.txt': 'on' }, 'commit 3 after unmarking');
  },
  'the circle of one commit unmarks that commit while ALL is marked': async ({ open, equal }) => {
    const page = await open2(open);
    await tick(page, 'hello.txt');
    await go(page, ALL);
    await go(page, ALL);
    await go(page, 2);
    await go(page, 2);
    equal(await reviewed(page), [1, 3, 4, 5], 'reviewed circles');
    equal(await ticks(page), { 'goodbye.txt': 'off', 'hello.txt': 'on' }, 'commit 2 has its ticks from before');
    await go(page, 2);
    equal(await reviewed(page), [1, 2, 3, 4, 5, ALL], 'marked again');
  },
  'unmarking ALL starts from zero when I marked all of its commits': async ({ open, equal }) => {
    const page = await open2(open);
    await tick(page, 'hello.txt'); // commit 2 by its files, and the others by their circle
    await tick(page, 'goodbye.txt');
    for (const i of [1, 3, 4, 5]) { await go(page, i); await go(page, i); }
    equal(await reviewed(page), [1, 2, 3, 4, 5, ALL], 'marked one by one');
    await go(page, ALL);
    await go(page, ALL);
    equal(await reviewed(page), [], 'unmarked');
  },
  'ALL only changes the commits on the timeline': async ({ open, equal }) => {
    const page = await open2(open);
    const swap = async (side, name) => {
      await page.evaluate(() => { window.before = onionDiff; });
      await choose(page, name, side);
      await page.waitForFunction(() => onionDiff !== before && onionDiff.complete && !document.body.classList.contains('loading'));
    };
    await go(page, ALL);
    await go(page, ALL);
    await swap('target', 'feature/one'); // no commits to show, only ALL
    await go(page, 1);
    await swap('target', 'master');
    await page.waitForFunction(() => document.querySelectorAll('#timeline .reviewed').length, null, { timeout: 3000 }).catch(() => {});
    equal(await reviewed(page), [1, 2, 3, 4, 5, ALL], 'reviewed circles');
  },
  'unticking a file of a marked commit unmarks the commit and ALL': async ({ open, equal, shot }) => {
    const page = await open2(open);
    await go(page, 2);
    await tick(page, 'goodbye.txt');
    equal(await ticks(page), { 'goodbye.txt': 'off', 'hello.txt': 'on' }, 'commit 2');
    equal(await reviewed(page), [], 'reviewed circles');
    await go(page, ALL);
    await go(page, ALL);
    await go(page, 2);
    await tick(page, 'hello.txt');
    equal(await ticks(page), { 'goodbye.txt': 'on', 'hello.txt': 'off' }, 'commit 2 after ALL');
    equal(await reviewed(page), [1, 3, 4, 5], 'reviewed circles after ALL');
    await shot(page, 'unticked-after-all');
  },
  'the tick of a pinned file carries over, and counts for the commit': async ({ open, equal, shot }) => {
    const page = await open2(open);
    await go(page, 4); // the last one that changes goodbye.txt. Commit 5 only changes hello.txt
    await press(page, 'Pin goodbye.txt');
    await tick(page, 'goodbye.txt');
    await go(page, 5);
    equal(await ticks(page), { 'goodbye.txt': 'on', 'hello.txt': 'off' }, 'commit 5');
    await tick(page, 'hello.txt');
    equal(await reviewed(page), [5], 'reviewed circles');
    await shot(page, 'carried-tick');
    await tick(page, 'goodbye.txt');
    equal(await reviewed(page), [], 'reviewed circles, with the pinned file unticked');
    await press(page, 'Pin goodbye.txt'); // unpins it
    equal(await ticks(page), { 'goodbye.txt': 'none', 'hello.txt': 'on' }, 'commit 5 without the pin');
    equal(await reviewed(page), [5], 'reviewed circles without the pin');
    await go(page, 4);
    equal((await ticks(page))['goodbye.txt'], 'off', 'goodbye.txt on commit 4');
  },
  'a pinned file that only a later commit changes has no checkmark, and a marker still goes to its commit': async ({ open, equal }) => {
    const page = await open2(open);
    await press(page, 'Pin goodbye.txt');
    await go(page, 1);
    equal(await ticks(page), { 'goodbye.txt': 'none', 'hello.txt': 'off' }, 'commit 1');
    const marker = page.locator('.marker:not(.now):not(.wait)').first();
    await marker.click();
    equal(await selected(page) !== await page.locator('#timeline span').first().textContent(), true, 'the marker went to another commit');
    equal(await reviewed(page), [], 'reviewed circles');
  },
  'nothing is marked while the branch is still loading': async ({ open, ok, equal }) => {
    const page = await open(FAST);
    await page.waitForFunction(() => document.querySelectorAll('#branch option').length > 1);
    // Everything arrives except for the last line, until `finish`.
    await page.evaluate(() => {
      const real = fetch;
      window.fetch = async (url, ...rest) => {
        const response = await real(url, ...rest);
        if (!String(url).startsWith('/api/review?')) return response;
        const text = await response.text(), cut = text.trimEnd().lastIndexOf('\n') + 1, encode = part => new TextEncoder().encode(part);
        return new Response(new ReadableStream({ start: to => {
          to.enqueue(encode(text.slice(0, cut)));
          window.finish = () => { to.enqueue(encode(text.slice(cut))); to.close(); };
        } }));
      };
    });
    await choose(page, 'feature/one');
    await page.locator('.panel').first().waitFor({ timeout: 8000 });
    await go(page, ALL);
    await go(page, 2);
    await go(page, 2);
    ok(!await page.evaluate(() => onionDiff.complete), 'it has loaded already');
    await page.evaluate(() => finish());
    await page.waitForFunction(() => onionDiff.complete && document.querySelectorAll('.panel').length === 2);
    equal(await panels(page), ['goodbye.txt', 'hello.txt'], 'panels');
    equal(await reviewed(page), [], 'reviewed circles');
  },
};
