import { expect } from '@playwright/test';
import { createBdd } from 'playwright-bdd';

const { Before, When, Then } = createBdd();

const navPane = page => page.getByRole('complementary', { name: 'Nav pane' });

// Every scenario starts with the app open.
Before(async ({ page }) => {
  await page.goto('/');
});

When('I select the {string} icon', async ({ page }, name) => {
  await navPane(page).getByRole('button', { name }).click();
});

Then('the panel shows the {string}', async ({ page }, name) => {
  const panel = navPane(page).getByRole('region'); // only finds visible ones
  await expect(panel).toHaveCount(1);
  await expect(panel).toHaveAccessibleName(name, { ignoreCase: true });
});
