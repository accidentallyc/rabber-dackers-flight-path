// Runs the scenarios in features/ in a real browser: npm run features
import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

export default defineConfig({
  testDir: defineBddConfig({
    features: 'features/*.feature',
    steps: 'features/steps/*.steps.feature.mjs',
    // A scenario without all of its steps shows up as skipped, so the scenarios can be wired one at a time.
    missingSteps: 'skip-scenario',
  }),
});
