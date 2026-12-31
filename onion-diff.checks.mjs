// Checks for onion-diff.html. Run them with the pr-browser-check skill.
import { readFileSync } from 'node:fs';

const LAST = 5, ALL = 6; // circles in the timeline: 1 to 5 are commits, 6 is ALL
const go = (page, i) => page.locator('nav button').nth(i - 1).click();
const panels = page => page.locator('.panel h2').evaluateAll(all => all.map(h => h.firstChild.data));
const want = (page, name, i) => page.evaluate(([name, i]) => onionDiff.textAt(name, i), [name, Math.min(i, LAST)]);
// The text that is really on screen, with the edits as far as they have played.
const text = (page, name) => page.evaluate(name => {
  const panel = [...document.querySelectorAll('.panel')].find(p => p.querySelector('h2').firstChild.data === name);
  const part = c => c.nodeType === 3 ? c.data : c.matches('.box') && parseFloat(c.style.width) > 0 ? c.querySelector(':scope > span:not(.spot)').textContent : '';
  return panel && [...panel.querySelectorAll('.row:not(.shut)')].map(r => [...r.text.childNodes].map(part).join('')).join('\n');
}, name);
const played = async (page, name, i) => await text(page, name) === await want(page, name, i);
const waitPlayed = async (page, name, i, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(200)) if (await played(page, name, i)) return true;
  return false;
};

export default {
  'patches match onion-diff.feature': async ({ open, ok, equal }) => {
    const page = await open();
    const rule = readFileSync(new URL('./features/onion-diff.feature', import.meta.url), 'utf8').split('Rule: An onion diff can span')[0];
    const scenarios = rule.split('Scenario:').slice(1);
    ok(scenarios.length >= 7, `only ${scenarios.length} scenarios found`);
    for (const s of scenarios) {
      const [a, b, patch] = [...s.matchAll(/"""\n([\s\S]*?)\n\s*"""/g)].map(m => m[1].replace(/^ {12}/gm, ''));
      const got = await page.evaluate(([a, b]) => onionDiff.patchOf({ hash: 'aaa1', text: a }, { hash: 'bbb2', text: b }, 'hello.txt'), [a, b]);
      equal(got, JSON.parse(patch), s.split('\n')[0].trim());
    }
  },
  'opens on ALL, with every changed file': async ({ open, ok, equal }) => {
    const page = await open();
    equal(await page.locator('nav [aria-current] span').textContent(), 'ALL', 'selected');
    equal(await panels(page), ['hello.txt', 'goodbye.txt', 'list.txt', 'notes.txt'], 'panels');
    ok(await waitPlayed(page, 'hello.txt', ALL) && await waitPlayed(page, 'goodbye.txt', ALL), 'the visible panels end on the wrong text');
    equal(await page.locator('.marker.past, .marker.future').count(), 0, 'markers for other commits');
  },
  'every commit ends on the right text': async ({ open, ok }) => {
    const page = await open({ reducedMotion: 'reduce' });
    for (let i = 1; i <= LAST; i++) {
      await go(page, i);
      for (const name of (await panels(page)).slice(0, 2)) ok(await waitPlayed(page, name, i, 5000), `commit ${i}, ${name}`);
    }
  },
  'unpinned panels go, pinned panels stay': async ({ open, equal }) => {
    const page = await open();
    await page.locator('[aria-label="Pin list.txt"]').click();
    await go(page, 1);
    equal(await panels(page), ['hello.txt', 'list.txt'], 'panels on the first commit');
  },
  'a panel plays only when more than 50% is visible': async ({ open, ok }) => {
    const page = await open();
    await go(page, 4);
    const show = part => page.evaluate(part => {
      const strip = document.getElementById('strip'), panel = document.querySelectorAll('.panel')[2].getBoundingClientRect();
      strip.scrollLeft += panel.left + panel.width * part - strip.getBoundingClientRect().right;
    }, part);
    await show(0.45);
    ok(await waitPlayed(page, 'goodbye.txt', 4), 'goodbye.txt never played');
    await page.waitForTimeout(1500);
    ok(!await played(page, 'list.txt', 4), 'list.txt played at 45%');
    await show(0.55);
    ok(await waitPlayed(page, 'list.txt', 4), 'list.txt did not play at 55%');
  },
  'a future marker goes to its commit': async ({ open, equal }) => {
    const page = await open({ reducedMotion: 'reduce' });
    await go(page, 1);
    await page.locator('.marker[aria-label*="eee5"]').first().click();
    equal(await page.locator('nav [aria-current] span').textContent(), 'eee5', 'selected');
  },
  'hovering a deletion shows the deleted text': async ({ open, ok }) => {
    const page = await open({ reducedMotion: 'reduce' });
    await go(page, 3);
    await page.locator('.marker.now:not(.wait)').first().hover();
    ok(await page.locator('#tip').isVisible(), 'no tooltip');
  },
  'dragging the divider resizes both panels': async ({ open, equal }) => {
    const page = await open();
    await page.waitForTimeout(1000); // the panels slide in first
    const widths = () => page.locator('.panel').evaluateAll(all => all.slice(0, 2).map(p => p.offsetWidth));
    const before = await widths(), d = await page.locator('.divider').first().boundingBox();
    await page.mouse.move(d.x + 12, d.y + 300);
    await page.mouse.down();
    await page.mouse.move(d.x + 112, d.y + 300, { steps: 5 });
    await page.mouse.up();
    equal(await widths(), [before[0] + 100, before[1] - 100], 'widths');
  },
  'switching quickly still ends right': async ({ open, ok }) => {
    const page = await open();
    for (const i of [1, 2, 3, 4, 5, 4, 3]) { await go(page, i); await page.waitForTimeout(400); }
    ok(await waitPlayed(page, 'hello.txt', 3) && await waitPlayed(page, 'goodbye.txt', 3), 'wrong text');
  },
};
