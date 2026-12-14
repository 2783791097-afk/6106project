const { test, expect } = require('@playwright/test');

test('M5-UI-MERGED-01 landing page loads with academic prototype disclosure', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', {
    name: /Milestone-based freelance escrow with on-chain arbitration/i,
  })).toBeVisible();
  await expect(page.getByRole('button', {
    name: /Try Demo \(No Wallet Needed\)/i,
  })).toBeVisible();
  await expect(page.getByText(/Academic Testnet Prototype Disclaimer/i)).toBeVisible();
  expect(errors).toEqual([]);
});

test('M5-UI-MERGED-02 demo mode opens dashboard without MetaMask or RPC', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Try Demo \(No Wallet Needed\)/i }).click();
  await expect(page).toHaveURL(/\/app\/dashboard$/);
  await expect(page.getByRole('heading', {
    name: 'Financial & Milestone Overview',
  })).toBeVisible();
  await expect(page.getByTestId('demo-mode-banner')).toBeVisible();
  await expect(page.getByTestId('mode-indicator')).toContainText('Demo Mode');
});

test('M5-UI-MERGED-03 help guide is reachable from the application shell', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Try Demo \(No Wallet Needed\)/i }).click();
  await page.getByRole('link', { name: /Help & Guide/i }).click();
  await expect(page).toHaveURL(/\/app\/help$/);
  await expect(page.getByRole('heading', { name: 'Help & User Guide' })).toBeVisible();
});
