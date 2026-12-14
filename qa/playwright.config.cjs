const { defineConfig } = require('@playwright/test');
const {output}=require('./lib.cjs');
const path=require('node:path');
module.exports = defineConfig({
  testDir: './browser', timeout: 90000, fullyParallel: false, workers: 1, retries: 0,
  reporter: [['list'], ['json', { outputFile: path.join(output,'playwright.json') }], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:15173', headless: true, trace: 'retain-on-failure', screenshot: 'only-on-failure' }
});
