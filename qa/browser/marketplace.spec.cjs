const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const {output}=require('../lib.cjs');
const {ethers}=require('ethers');
const runtime = JSON.parse(fs.readFileSync(path.join(__dirname, '../runtime.json')));

async function wallet(page, mode = 'chain') {
  await page.exposeFunction('localRpc', async ({ method, params }) => {
    const response = await fetch(runtime.rpc, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || [] }) });
    return response.json();
  });
  await page.addInitScript(({ accounts, mode }) => {
    let index = 0; let wrong = mode === 'wrong'; let reject = mode === 'reject';
    const handlers = {};
    window.ethereum = {
      on(name, fn) { (handlers[name] ||= []).push(fn); },
      removeListener(name, fn) { handlers[name] = (handlers[name] || []).filter(f => f !== fn); },
      async request({ method, params }) {
        if (method === 'eth_requestAccounts' && reject) { const e = Error('User rejected request'); e.code = 4001; throw e; }
        if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [accounts[index]];
        if (method === 'eth_chainId' && wrong) return '0x1';
        if (method === 'eth_sendTransaction' && window.walletTest.rejectTransaction) {
          window.walletTest.rejectTransaction = false; const e = Error('User rejected request'); e.code = 4001; throw e;
        }
        if (method === 'eth_sendTransaction') window.walletTest.sentTransactions++;
        const response = await window.localRpc({ method, params });
        if (response.error) { const e = Error(response.error.message); Object.assign(e, response.error); throw e; }
        return response.result;
      }
    };
    window.walletTest = {
      switchAccount(i) { index = i; for (const fn of handlers.accountsChanged || []) fn([accounts[index]]); },
      switchNetwork() { wrong = !wrong; for (const fn of handlers.chainChanged || []) fn(wrong ? '0x1' : '0x7a69'); },
      rejectTransaction: false,
      sentTransactions: 0
    };
  }, { accounts: runtime.accounts, mode });
}
async function connect(page) {
  await page.getByRole('button', { name: 'Connect MetaMask', exact: true }).click();
  await expect(page.locator('.status')).toContainText('Connected as');
  await expect(page.locator('.status')).not.toContainText('Loading');
}
async function role(page, index) {
  await page.evaluate(i => window.walletTest.switchAccount(i), index);
  await expect(page.locator('.status')).toContainText('Reconnect');
  await connect(page);
}
const manage = page => page.locator('article').filter({ has: page.getByRole('heading', { name: 'Manage order', exact: true }) });
const milestone = (page, i) => page.locator('.milestone').filter({ has: page.locator('.milestone-head strong').filter({ hasText: `Milestone #${i}` }) });

test('M5-UI-02 application loads without wallet and has accessible form labels', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Freelance Escrow', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect MetaMask' })).toBeDisabled();
  await expect(page.locator('.status')).toContainText('MetaMask not detected');
  await expect(page.getByLabel('Freelancer address', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Order ID', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create, approve & fund' })).toBeDisabled();
  expect(errors).toEqual([]);
  await page.screenshot({ path: path.join(output,'application.png'), fullPage: true });
});

test('M5-UI-03 simulated unsupported network prevents connection', async ({ page }) => {
  await wallet(page, 'wrong'); await page.goto('/');
  await page.getByRole('button', { name: 'Connect MetaMask' }).click();
  await expect(page.locator('.status')).toContainText('Wrong network');
  await expect(page.getByRole('button', { name: 'Create, approve & fund' })).toBeDisabled();
});

test('M5-UI-04 simulated wallet rejection gives actionable feedback', async ({ page }) => {
  await wallet(page, 'reject'); await page.goto('/');
  await page.getByRole('button', { name: 'Connect MetaMask' }).click();
  await expect(page.locator('.status')).toContainText('Request rejected in the wallet');
});

test('M5-UI-05 real-chain connection, account/network switches, form limits and validation', async ({ page }) => {
  await wallet(page); await page.goto('/'); await connect(page);
  for (let i=0;i<7;i++) await page.getByRole('button', { name: 'Add milestone', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Add milestone', exact: true })).toBeDisabled();
  for (let i=0;i<9;i++) await page.getByRole('button', { name: 'Remove', exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Remove', exact: true })).toBeDisabled();
  await page.getByLabel('Freelancer address', { exact: true }).fill('invalid');
  await page.getByLabel('Primary arbitrator address', { exact: true }).fill(runtime.accounts[2]);
  await page.getByLabel(/Agreed terms/).fill('Member 5 validation terms');
  await page.getByRole('button', { name: 'Create, approve & fund' }).click();
  await expect(page.locator('.status')).toContainText('enter a valid 0x address');
  await role(page, 1);
  await expect(page.locator('.token-panel')).toContainText(runtime.accounts[1]);
  await page.evaluate(() => window.walletTest.switchNetwork());
  await expect(page.locator('.status')).toContainText('Reconnect');
  await expect(page.getByRole('button', { name: 'Create, approve & fund' })).toBeDisabled();
});

test('M5-UI-06 real-chain create/fund, deliveries, dispute/evidence, ruling and withdrawal', async ({ page }) => {
  await wallet(page); await page.goto('/'); await connect(page);
  await page.getByLabel('Freelancer address', { exact: true }).fill(runtime.accounts[1]);
  await page.getByLabel('Primary arbitrator address', { exact: true }).fill(runtime.accounts[2]);
  await page.getByLabel('Backup arbitrator address (optional)', { exact: true }).fill(runtime.accounts[3]);
  await page.getByLabel(/Agreed terms/).fill('Member 5 browser acceptance');
  await page.getByRole('button', { name: 'Create, approve & fund' }).click();
  await expect(page.locator('.status')).toContainText('created and funded: confirmed', { timeout: 30000 });
  const id = await page.getByLabel('Order ID', { exact: true }).inputValue();
  await expect(manage(page)).toContainText('1000 USDC');
  await expect(page.locator('.status')).toContainText('Transaction: 0x');
  await role(page, 1);
  for (let i=0;i<3;i++) {
    const card = milestone(page, i);
    await card.getByLabel(/Delivery note or link/).fill(`Browser delivery ${i}`);
    await card.getByRole('button', { name: 'Submit delivery', exact: true }).click();
    await expect(page.locator('.status')).toContainText(`Submit milestone #${i}: confirmed`);
  }
  await role(page, 0);
  for (const i of [0, 2]) {
    await milestone(page, i).getByRole('button', { name: 'Approve & release', exact: true }).click();
    await expect(page.locator('.status')).toContainText('confirmed');
    await expect(milestone(page, i).locator('.badge').first()).toHaveText('Settled');
  }
  await milestone(page, 1).getByLabel(/Dispute reason/).fill('Browser disagreement');
  await milestone(page, 1).getByRole('button', { name: 'Raise dispute', exact: true }).click();
  await expect(milestone(page, 1).getByRole('heading', { name: 'Dispute case' })).toBeVisible();
  await milestone(page, 1).getByLabel(/Evidence \(text/).fill('Browser evidence');
  await milestone(page, 1).getByRole('button', { name: 'Add evidence', exact: true }).click();
  await expect(page.locator('.status')).toContainText('Add evidence to milestone #1: confirmed');
  await role(page, 2);
  const disputed = milestone(page, 1);
  await disputed.getByLabel('To freelancer (USDC)', { exact: true }).fill('350');
  await disputed.getByLabel('To employer (USDC)', { exact: true }).fill('149');
  await expect(disputed.getByRole('button', { name: 'Rule', exact: true })).toBeDisabled();
  await disputed.getByLabel('To employer (USDC)', { exact: true }).fill('150');
  await disputed.getByRole('button', { name: 'Rule', exact: true }).click();
  await expect(page.locator('.status')).toContainText('Rule on milestone #1: confirmed');
  const provider=new ethers.JsonRpcProvider(runtime.rpc,undefined,{cacheTimeout:-1});
  const token=new ethers.Contract(runtime.token,['function balanceOf(address) view returns(uint256)'],provider);
  const beforeF=await token.balanceOf(runtime.accounts[1]); const beforeE=await token.balanceOf(runtime.accounts[0]);
  await role(page, 1);
  await manage(page).getByRole('button', { name: 'Withdraw 850 USDC', exact: true }).click();
  await expect(page.locator('.status')).toContainText('confirmed');
  await expect(manage(page).getByRole('button', { name: 'Withdraw 0 USDC', exact: true })).toBeDisabled();
  await role(page, 0);
  await manage(page).getByRole('button', { name: 'Withdraw 150 USDC', exact: true }).click();
  await expect(manage(page)).toContainText('fully paid out');
  const response = await fetch(`${runtime.api}/api/orders/${id}`); const { data } = await response.json();
  expect(data.order.status).toBe(2); expect(data.order.freelancer_claimable).toBe('0');
  expect(data.order.employer_claimable).toBe('0');
  expect(await token.balanceOf(runtime.accounts[1])-beforeF).toBe(850000000n);
  expect(await token.balanceOf(runtime.accounts[0])-beforeE).toBe(150000000n);
  provider.destroy();
  expect(data.milestones.map(m => m.status)).toEqual([4,4,4]);
  await page.screenshot({ path: path.join(output,'browser-settlement.png'), fullPage: true });
});

test('M5-UI-07 sync failure retries only indexing; rejected transaction leaves chain unchanged', async ({ page }) => {
  await wallet(page); await page.goto('/'); await connect(page);
  await page.route('**/api/orders/*/sync', route => route.fulfill({ status: 503, body: '{}' }));
  await page.getByLabel('Freelancer address', { exact: true }).fill(runtime.accounts[1]);
  await page.getByLabel('Primary arbitrator address', { exact: true }).fill(runtime.accounts[2]);
  await page.getByLabel(/Agreed terms/).fill('Confirmed funding despite unavailable index');
  for (let i=0;i<2;i++) await page.getByRole('button', { name: 'Remove', exact: true }).last().click();
  await page.getByRole('button', { name: 'Create, approve & fund' }).click();
  await expect(page.locator('.status')).toContainText('created and funded: confirmed');
  await expect(page.locator('.status')).toContainText('Backend sync failed');
  const id = await page.getByLabel('Order ID', { exact: true }).inputValue();
  expect((await fetch(`${runtime.api}/api/orders/${id}`)).status).toBe(404);
  const sends = await page.evaluate(() => window.walletTest.sentTransactions);
  await page.getByRole('button', { name: 'Sync selected order', exact: true }).click();
  await expect(page.locator('.status')).toContainText('Backend sync failed');
  await page.unroute('**/api/orders/*/sync');
  await page.getByRole('button', { name: 'Sync selected order', exact: true }).click();
  await expect(page.locator('.status')).toContainText('indexed by backend');
  expect(await page.evaluate(() => window.walletTest.sentTransactions)).toBe(sends);
  expect((await (await fetch(`${runtime.api}/api/orders/${id}`)).json()).data.order.status).toBe(1);
  await page.evaluate(() => { window.walletTest.rejectTransaction = true; });
  const rpc=new ethers.JsonRpcProvider(runtime.rpc,undefined,{cacheTimeout:-1});
  const beforeNonce=await rpc.getTransactionCount(runtime.accounts[0]);
  await page.getByRole('button', { name: 'Claim 10,000 test USDC' }).click();
  await expect(page.locator('.status')).toContainText('Request rejected in the wallet');
  expect(await page.evaluate(() => window.walletTest.sentTransactions)).toBe(sends);
  expect(await rpc.getTransactionCount(runtime.accounts[0])).toBe(beforeNonce); rpc.destroy();
  await page.getByLabel('Order ID', { exact: true }).fill('999999');
  await expect(page.getByRole('button', { name: 'Sync selected order', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await expect(page.locator('.error-text')).toContainText('could not be loaded');
});
