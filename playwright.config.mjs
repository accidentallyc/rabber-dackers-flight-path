// Runs the scenarios in features/ in a real browser: npm run features
import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';
import { defineBddConfig } from 'playwright-bdd';

if (existsSync('.env')) process.loadEnvFile('.env'); // a variable that is set already wins
if (!process.env.DUMMY_REPO) throw new Error('DUMMY_REPO is not set. Copy .env.example to .env, and fill in your own dummy repository.');

export default defineConfig({
  testDir: defineBddConfig({
    features: 'features/*.feature',
    steps: 'features/steps/*.steps.feature.mjs',
    // A scenario without all of its steps shows up as skipped, so the scenarios can be wired one at a time.
    missingSteps: 'skip-scenario',
  }),
  webServer: {
    // Reviews a new clone of the dummy repository. Playwright empties test-results before every run.
    command: `git clone "${process.env.DUMMY_REPO}" ../test-results/dummy-repo && go run . ../test-results/dummy-repo`,
    cwd: 'server',
    // The server picks a random open port and prints it. Playwright puts it in the variable that baseURL reads.
    wait: { stdout: /Open http:\/\/localhost:(?<flight_path_port>\d+)/ },
  },
  use: { baseURL: `http://localhost:${process.env.FLIGHT_PATH_PORT}` },
});
