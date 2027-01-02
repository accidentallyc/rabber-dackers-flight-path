// Checks for how a notification works. It is called straight from the page, whatever sends it.
const notify = (page, text) => page.evaluate(async text => (await import('/notifications.js')).notify(text), text);
const note = page => page.locator('.notification');
const shade = page => note(page).evaluate(n => n.querySelector('i').getBoundingClientRect().width / n.clientWidth);
const goneAfter = async (page, since, ms) => {
  await note(page).waitFor({ state: 'detached', timeout: ms });
  return Date.now() - since;
};

export default {
  'a notification is on the top right, and leaves when its shade is full': async ({ open, ok, equal, shot }) => {
    const page = await open({ reducedMotion: 'reduce' }); // the timer doesn't depend on it
    const since = Date.now();
    await notify(page, 'Something happened <b>');
    equal(await note(page).textContent(), 'Something happened <b>', 'text');
    const box = await note(page).boundingBox(), { width } = page.viewportSize();
    ok(box.y < 40 && width - box.x - box.width < 40 && box.x > width / 2, 'it is not on the top right');
    ok(await shade(page) < 0.2, 'the shade does not start at 0%');
    await page.waitForTimeout(2500 - (Date.now() - since));
    const half = await shade(page);
    ok(half > 0.4 && half < 0.65, `after 2.5 seconds the shade is at ${half}`);
    await shot(page, 'notification');
    const gone = await goneAfter(page, since, 4000);
    ok(gone > 4800 && gone < 5700, `it was gone after ${gone} ms`);
  },
  'hovering over a notification pauses its timer': async ({ open, ok }) => {
    const page = await open();
    await notify(page, 'Something happened');
    await page.waitForTimeout(2000);
    await note(page).hover();
    const before = await shade(page);
    await page.waitForTimeout(3500);
    ok(await note(page).isVisible(), 'it disappeared');
    ok(Math.abs(await shade(page) - before) < 0.01, 'the shade went on');
    await page.mouse.move(10, 400);
    const since = Date.now(), gone = await goneAfter(page, since, 5000), left = (1 - before) * 5000;
    ok(Math.abs(gone - left) < 600, `it had ${left} ms left, and was gone after ${gone} ms`);
  },
  'a notification can be closed': async ({ open, equal }) => {
    const page = await open();
    await notify(page, 'Something happened');
    await page.getByRole('button', { name: 'Close the notification' }).click();
    equal(await note(page).count(), 0, 'notifications');
  },
};
