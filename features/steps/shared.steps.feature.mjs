// What every feature file shares.
import { createBdd } from 'playwright-bdd';

const { Before } = createBdd();

// Every scenario starts with the app open.
Before(async ({ page }) => {
  await page.goto('/');
});
