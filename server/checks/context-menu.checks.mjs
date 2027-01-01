// Checks for the prototype of the right-click menu, on the repository from fixture.mjs.
import { go, load, plays } from './helpers.mjs';

const ready = async open => {
  const page = await open({ reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  // Runs last, so it knows if the browser would still have shown its own menu.
  await page.evaluate(() => addEventListener('contextmenu', e => { window.native = !e.defaultPrevented; }));
  await load(page, 'feature/one');
  await go(page, 3);
  await plays(page, 'hello.txt', await page.evaluate(() => onionDiff.textAt('hello.txt', 3)));
  return page;
};
const panelOf = (page, name) => page.locator('.panel', { has: page.locator(`h2:text-is("${name}")`) });
const menu = page => page.locator('.context-menu');
const item = (page, label) => menu(page).getByRole('menuitem', { name: label, exact: true });
const clipboard = page => page.evaluate(() => navigator.clipboard.readText());

export default {
  'a right-click opens our menu and not the one of the browser': async ({ open, ok, equal, shot }) => {
    const page = await ready(open);
    await panelOf(page, 'hello.txt').locator('.row').nth(2).click({ button: 'right' });
    ok(await menu(page).isVisible(), 'our menu is not there');
    equal(await page.evaluate(() => native), false, 'the menu of the browser');
    await shot(page, 'menu');
    await item(page, 'Comment here').click();
    equal(await page.locator('.comment').getAttribute('aria-label'), 'Comment on line 3 of hello.txt', 'message box');
    await page.locator('.comment textarea').click({ button: 'right' });
    equal(await page.evaluate(() => native), true, 'the menu of the browser in a text box');
  },
  'copying the selected text and the file name': async ({ open, equal }) => {
    const page = await ready(open), row = panelOf(page, 'hello.txt').locator('.row').nth(2);
    await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.panel')].at(-1).querySelectorAll('.row');
      getSelection().setBaseAndExtent(rows[2].text, 0, rows[3].text, rows[3].text.childNodes.length);
    });
    await row.locator('.text').click({ button: 'right', position: { x: 20, y: 12 } });
    await item(page, 'Copy').click();
    equal((await clipboard(page)).replace(/\r/g, ''), 'new foo baz qux\n1 3 5', 'copied text');
    await row.click({ button: 'right' });
    await item(page, 'Copy file name').click();
    equal(await clipboard(page), 'hello.txt', 'copied name');
  },
  'the menu stays on screen, works with keys, and closes': async ({ open, ok, equal }) => {
    const page = await ready(open), { width, height } = page.viewportSize();
    await page.mouse.click(width - 2, height - 2, { button: 'right' });
    const box = await menu(page).boundingBox();
    ok(box.x + box.width <= width && box.y + box.height <= height, 'it is partly off screen');
    await page.keyboard.press('Escape');
    ok(!await menu(page).isVisible(), 'Escape does not close it');
    const title = panelOf(page, 'hello.txt').locator('h2');
    await title.click({ button: 'right' });
    await page.keyboard.press('ArrowUp');
    equal(await page.evaluate(() => document.activeElement.textContent), 'Load the latest commits', 'the last item');
    await page.mouse.click(width / 2, 4);
    ok(!await menu(page).isVisible(), 'a click beside it does not close it');
  },
  'copying works where the browser refuses the clipboard': async ({ open, equal }) => {
    const page = await ready(open);
    await page.evaluate(() => { Clipboard.prototype.writeText = () => Promise.reject(new DOMException('refused', 'NotAllowedError')); });
    await panelOf(page, 'hello.txt').locator('h2').click({ button: 'right' });
    await item(page, 'Copy file name').click();
    await page.waitForTimeout(100);
    equal(await clipboard(page), 'hello.txt', 'copied name');
  },
};
