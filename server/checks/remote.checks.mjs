// Checks for local and remote branches, and for refreshing them. They start servers of their own, on a real remote.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { go, load, panels, selected } from './helpers.mjs';
import { withRemote } from './own-server.mjs';

const FAST = { reducedMotion: 'reduce' };
const options = (page, side) => page.locator(`#${side} > :not([hidden])`).evaluateAll(all => all.map(o => o.tagName === 'HR' ? '---' : o.text));
const commits = page => page.evaluate(() => onionDiff.history.slice(1).map(c => c.message));
const refresh = async page => {
  await page.evaluate(() => { window.before = onionDiff; });
  await page.click('#refresh');
  await page.waitForFunction(() => onionDiff !== before && onionDiff.complete);
};

// Opens the page on a new server. It leaves the page before the server stops, so nothing is still loading then.
const withRemotePage = check => tools => withRemote(async ({ start, ...places }) => {
  const page = await tools.open(FAST);
  await page.goto(await start());
  await check({ page, ...tools, ...places });
  await page.goto('about:blank');
});

export default {
  'local and remote branches are split by a divider': withRemotePage(async ({ page, equal, shot, git, yours }) => {
    await page.waitForFunction(() => document.querySelector('#branch hr'));
    const both = ['feature/one', 'feature/two', 'master', '---', 'origin/feature/one', 'origin/feature/theirs', 'origin/feature/two', 'origin/master'];
    equal(await options(page, 'branch'), both, 'branches');
    equal(await options(page, 'target'), both, 'target branches');
    await shot(page, 'branches');
    const target = () => page.locator('#target').evaluate(s => s.selectedOptions[0].text);
    equal(await target(), 'master', 'target');
    git(yours, 'checkout', '-q', 'feature/one');
    git(yours, 'branch', '-qD', 'master');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#branch hr'));
    equal(await target(), 'origin/master', 'target without a local master');
  }),
  'refreshing a remote branch fetches it': withRemotePage(async ({ page, ok, equal, push }) => {
    await load(page, 'origin/feature/one');
    push('feature/one', 'fff6', { 'hello.txt': 'newer\n' });
    await refresh(page);
    equal(await commits(page), ['Change two files', 'fff6'], 'commits');
    await load(page, 'feature/one');
    await page.waitForFunction(() => onionDiff.complete && onionDiff.history.length === 2, null, { timeout: 5000 }).catch(() => ok(false, 'the local branch moved too'));
  }),
  'refreshing a local branch pulls it': withRemotePage(async ({ page, equal, push }) => {
    await load(page, 'feature/one');
    push('feature/one', 'fff6', { 'hello.txt': 'newer\n' });
    await refresh(page);
    equal(await commits(page), ['Change two files', 'fff6'], 'commits');
    equal(await page.locator('.notification').count(), 0, 'notifications');
  }),
  'refreshing keeps me on the commit I was on': withRemotePage(async ({ page, equal, push }) => {
    await load(page, 'feature/one');
    await page.evaluate(() => { // every panel that ever shows
      window.seen = [];
      new MutationObserver(all => seen.push(...all.flatMap(m => [...m.addedNodes]).filter(n => n.matches('.panel')).map(n => n.querySelector('h2').firstChild.data))).observe(document.querySelector('#strip'), { childList: true });
    });
    push('feature/one', 'fff6', { 'hello.txt': 'newer\n' });
    await refresh(page);
    equal(await selected(page), 'ALL', 'selected, after a refresh on ALL');
    await go(page, 2);
    const commit = await selected(page);
    push('feature/one', 'fff7', { 'goodbye.txt': 'newest\n' });
    await page.evaluate(() => { seen.length = 0; });
    await refresh(page);
    await page.waitForFunction(() => document.querySelector('.panel'));
    equal(await commits(page), ['Change two files', 'fff6', 'fff7'], 'commits');
    equal(await selected(page), commit, 'selected');
    equal(await panels(page), ['hello.txt'], 'panels');
    equal(await page.evaluate(() => seen), ['hello.txt'], 'panels that showed while it loaded');
    equal(await page.locator('#status').isVisible(), false, 'the status is still there');
    await page.evaluate(() => { window.before = onionDiff; });
    await page.selectOption('#branch', { label: 'feature/two' });
    await page.click('#refresh'); // right away, so this is the first time that feature/two loads
    await page.waitForFunction(() => onionDiff !== before && onionDiff.complete);
    equal(await selected(page), 'ALL', 'selected on another branch');
  }),
  'a local branch that can not be pulled cleanly says so, and still loads': withRemotePage(async ({ page, equal, shot, push, commit, yours }) => {
    await load(page, 'feature/one');
    push('feature/one', 'fff6', { 'hello.txt': 'newer\n' });
    commit(yours, 'feature/one', 'My own', { 'goodbye.txt': 'mine\n' });
    await refresh(page);
    equal(await page.locator('.notification').allTextContents(), ['Not possible to fast-forward: your branch and the one on the remote both have new commits.'], 'notifications');
    equal(await commits(page), ['Change two files', 'My own'], 'commits');
  }),
  'a pull that would overwrite my changes shows the error of git': withRemotePage(async ({ page, ok, shot, push, git, yours }) => {
    git(yours, 'checkout', '-q', 'feature/one');
    await load(page, 'feature/one');
    push('feature/one', 'fff6', { 'hello.txt': 'newer\n' });
    writeFileSync(join(yours, 'hello.txt'), 'half done\n');
    await refresh(page);
    const said = await page.locator('.notification').textContent();
    ok(said.includes('Your local changes') && said.includes('hello.txt'), `it says ${said}`);
    ok(readFileSync(join(yours, 'hello.txt'), 'utf8') === 'half done\n', 'my change is gone');
    await shot(page, 'can-not-be-pulled');
  }),
  'a remote branch that can not be fetched says why': withRemotePage(async ({ page, ok, equal, shot, git, yours }) => {
    await load(page, 'origin/feature/one');
    // The browser reports the failed request as an error of the page, so the answer is passed on without its status.
    await page.evaluate(() => { const real = fetch; window.fetch = async (url, ...rest) => { const r = await real(url, ...rest); return url === '/api/refresh' ? { ok: false, text: () => r.text() } : r; }; });
    await page.route('**/api/refresh', async route => { const r = await route.fetch(); ok(r.status() === 502, `status ${r.status()}`); await route.fulfill({ status: 200, body: await r.text() }); });
    git(yours, 'remote', 'set-url', 'origin', '/nowhere');
    await page.click('#refresh');
    await page.waitForFunction(() => document.querySelector('#status-text').textContent.startsWith("Can't load origin/feature/one: "));
    ok((await page.locator('#status-text').textContent()).includes('/nowhere'), 'it does not say why');
    equal(await page.locator('.notification').count(), 0, 'notifications');
    equal(await page.locator('.panel').count(), 2, 'the panels are gone');
    await shot(page, 'can-not-be-fetched');
  }),
};
