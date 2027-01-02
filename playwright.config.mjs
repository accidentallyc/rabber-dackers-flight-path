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
  webServer: {
    command: 'go run . ..', // reviews this repository
    cwd: 'server',
    // The server picks a random open port and prints it. Playwright puts it in the variable that baseURL reads.
    wait: { stdout: /Open http:\/\/localhost:(?<flight_path_port>\d+)/ },
  },
  use: { baseURL: `http://localhost:${process.env.FLIGHT_PATH_PORT}` },
});
