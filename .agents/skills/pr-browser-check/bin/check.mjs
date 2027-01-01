#!/usr/bin/env node
// Opens a page in a real browser and checks it. Works on any HTML file or URL.
//   node check.mjs <file or url> [--checks <file>] [--shots <folder>] [--only <text>]
// It always checks for page errors and sideways overflow, on a desktop and a phone, in light and dark.
// It also runs <page>.checks.mjs when that file sits next to the page. See ../SKILL.md.
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), options = {};
let target;
while (args.length) { const a = args.shift(); if (a.startsWith('--')) options[a.slice(2)] = args.shift(); else target = a; }
if (!target) { console.error('usage: check.mjs <file or url> [--checks <file>] [--shots <folder>] [--only <text>]'); process.exit(2); }
const isUrl = /^https?:/.test(target);
if (!isUrl && !existsSync(target)) { console.error('No such file: ' + target); process.exit(2); }
const url = isUrl ? target : pathToFileURL(resolve(target)).href;
const checksFile = options.checks || (!isUrl && target.replace(/\.html?$/, '.checks.mjs'));

const load = () => {
  // From the project first, then from a global install.
  for (const from of [join(process.cwd(), 'x.js'), import.meta.url]) {
    try { return createRequire(from)('playwright'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  console.error('Playwright is missing. Install it with: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
};
// Playwright hides scrollbars by default, but people see them and they take up room.
const browser = await load().chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
if (options.shots) mkdirSync(options.shots, { recursive: true });

const DESKTOP = { width: 1280, height: 800 }, PHONE = { width: 390, height: 720 };
const checks = {};
for (const [size, viewport] of Object.entries({ desktop: DESKTOP, phone: PHONE })) for (const colorScheme of ['light', 'dark']) {
  checks[`opens on a ${size}, ${colorScheme}`] = async ({ open, ok, shot }) => {
    const page = await open({ viewport, colorScheme });
    await page.waitForTimeout(1500);
    await shot(page, `${size}-${colorScheme}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(wide <= 0, `the page is ${wide}px wider than the screen`);
  };
}
if (checksFile && existsSync(checksFile)) Object.assign(checks, (await import(pathToFileURL(resolve(checksFile)))).default);

const run = async ([name, check]) => {
  const problems = [], contexts = [];
  const open = async (o = {}) => {
    const context = await browser.newContext({ viewport: DESKTOP, ...o });
    contexts.push(context);
    const page = await context.newPage();
    page.on('pageerror', e => problems.push('page error: ' + e.message));
    page.on('console', m => m.type() === 'error' && problems.push('console error: ' + m.text()));
    await page.goto(url);
    return page;
  };
  const ok = (good, problem) => { if (!good) problems.push(problem); };
  const equal = (got, want, what) => ok(JSON.stringify(got) === JSON.stringify(want), `${what}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  const shot = async (page, file) => options.shots && page.screenshot({ path: join(options.shots, file + '.png') });
  try { await check({ open, ok, equal, shot, DESKTOP, PHONE }); } catch (e) { problems.push(e.message.split('\n')[0]); }
  await Promise.all(contexts.map(c => c.close()));
  console.log(problems.length ? `FAIL  ${name}\n${[...new Set(problems)].map(p => '      ' + p).join('\n')}` : `ok    ${name}`);
  return !problems.length;
};

// A few at a time, so animations keep their real speed.
const queue = Object.entries(checks).filter(([name]) => !options.only || name.includes(options.only)), results = [];
if (!queue.length) { console.error('No check matches: ' + options.only); process.exit(2); }
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) results.push(await run(queue.shift())); }));
await browser.close();
const failed = results.filter(r => !r).length;
console.log(failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`);
process.exit(failed ? 1 : 0);
