---
name: pr-browser-check
description: |
   Use after changing an HTML page or anything seen in a browser, before saying it works, and to take screenshots of a page.
---

Checks any HTML file or URL in a real browser with one command. Don't write one-off Playwright scripts, add a check instead.

## Run it

```
node .agents/skills/pr-browser-check/bin/check.mjs <file or url>
```

| Option | What it does |
| --- | --- |
| `--only <text>` | Runs only the checks with this in their name. Use it while you fix one |
| `--shots <folder>` | Saves screenshots, for a desktop and a phone in light and dark. Look at the ones you need, not all of them |
| `--checks <file>` | Uses this checks file. Needed for a URL |

It always looks for page errors and for a page that is wider than the screen. When `page.checks.mjs` sits next to `page.html`, it runs those checks too. It ends with exit code 1 if anything failed.

It needs Playwright. If that is missing, it prints how to install it.

## Add a check

Behaviour that belongs to one page goes in that page's own checks file, never in this skill. Take it from a scenario in the feature file, and name it after what a person sees.

```js
// login.checks.mjs, next to login.html
export default {
  'a wrong password shows an error': async ({ open, ok, equal, shot, PHONE }) => {
    const page = await open({ viewport: PHONE }); // the same options as Playwright's newContext
    await page.fill('#password', 'wrong');
    await page.click('button');
    ok(await page.locator('.error').isVisible(), 'no error is shown');
    equal(await page.locator('.error').textContent(), 'Wrong password', 'the error');
    await shot(page, 'wrong-password'); // only saved with --shots
  },
};
```

- `ok(good, problem)` and `equal(got, want, what)` note a problem and go on, so one run shows everything that is wrong.
- Wait for the result you expect, not for a fixed time. Animations take a while.
- `open({ reducedMotion: 'reduce' })` skips animations on pages that support it, which makes a check much faster.
- Four checks run at once, each in its own window.

## Tell the author

Say what ran and what failed. If you did not run it, say that.
