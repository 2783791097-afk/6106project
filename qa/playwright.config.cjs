const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './browser', timeout: 90000, fullyParallel: false, workers: 1, retries: 0,
  reporter: [['list'], ['json', { outputFile: 'results/latest/playwright.json' }], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:15173', headless: true, trace: 'retain-on-failure', screenshot: 'only-on-failure' }
});
