const { ethers } = require('hardhat');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const SEED_WALLETS_PATH = 'D:/Codex/SC6106/contracts/seed-wallets.env';
const units = n => ethers.parseUnits(String(n), 6);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function loadOrCreateSeedWallets() {
  if (fs.existsSync(SEED_WALLETS_PATH)) {
    const env = {};
    for (const line of fs.readFileSync(SEED_WALLETS_PATH, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].trim();
    }
    if (env.FREELANCER_PRIVATE_KEY && env.ARBITRATOR_PRIVATE_KEY) {
      console.log('SEED_WALLETS=reused');
      return {
        freelancer: new ethers.Wallet(env.FREELANCER_PRIVATE_KEY, ethers.provider),
        arbitrator: new ethers.Wallet(env.ARBITRATOR_PRIVATE_KEY, ethers.provider)
      };
    }
  }
  const freelancer = ethers.Wallet.createRandom().connect(ethers.provider);
  const arbitrator = ethers.Wallet.createRandom().connect(ethers.provider);
  fs.writeFileSync(
    SEED_WALLETS_PATH,
    `FREELANCER_PRIVATE_KEY=${freelancer.privateKey}\nARBITRATOR_PRIVATE_KEY=${arbitrator.privateKey}\n`,
    { mode: 0o600 }
  );
  console.log('SEED_WALLETS=created');
  return { freelancer, arbitrator };
}

// Public RPC nodes can lag on nonce state (notably with EIP-7702 delegated
// deployer accounts). Send with an explicit pending nonce and retry on
// nonce-gap style rejections.
async function step(name, signer, sendFn) {
  let lastError;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const nonce = await ethers.provider.getTransactionCount(signer.address, 'pending');
      const tx = await sendFn({ nonce });
      const receipt = await tx.wait();
      console.log(`STEP=${name} TX=${tx.hash} BLOCK=${receipt.blockNumber} GAS_USED=${receipt.gasUsed.toString()}`);
      await sleep(2000);
      return receipt;
    } catch (e) {
      lastError = e;
      const msg = (e.shortMessage || e.message || '').slice(0, 160);
      console.log(`STEP=${name} ATTEMPT=${attempt} ERROR=${msg}`);
      if (!/nonce|gapped|already known|replacement/i.test(msg)) throw e;
      await sleep(6000);
    }
  }
  throw lastError;
}

async function main() {
  const tokenAddress = process.env.MOCK_USDC_ADDRESS;
  const escrowAddress = process.env.ESCROW_ADDRESS;
  const drAddress = process.env.DISPUTE_RESOLUTION_ADDRESS;
  assert.ok(tokenAddress && escrowAddress && drAddress, 'contract addresses required via env');

  const [client] = await ethers.getSigners();
  const { freelancer, arbitrator } = loadOrCreateSeedWallets();
  console.log('CLIENT_ADDRESS=' + client.address);
  console.log('FREELANCER_ADDRESS=' + freelancer.address);
  console.log('ARBITRATOR_ADDRESS=' + arbitrator.address);
  console.log('CLIENT_BALANCE_BEFORE_ETH=' + ethers.formatEther(await ethers.provider.getBalance(client.address)));

  const token = await ethers.getContractAt('MockUSDC', tokenAddress);
  const escrow = await ethers.getContractAt('Escrow', escrowAddress);
  const dr = await ethers.getContractAt('DisputeResolution', drAddress);

  assert.equal(await escrow.token(), tokenAddress);
  assert.equal(await escrow.resolver(), drAddress);
  assert.equal(await dr.escrow(), escrowAddress);
  console.log('BINDINGS_VERIFIED=true');

  for (const [name, wallet] of [['fundFreelancerGas', freelancer], ['fundArbitratorGas', arbitrator]]) {
    const bal = await ethers.provider.getBalance(wallet.address);
    if (bal < ethers.parseEther('0.002')) {
      await step(name, client, ov => client.sendTransaction({ to: wallet.address, value: ethers.parseEther('0.003'), ...ov }));
    } else {
      console.log(`STEP=${name} SKIPPED balance=${ethers.formatEther(bal)}`);
    }
  }

  let orderId = process.env.ORDER_ID ? BigInt(process.env.ORDER_ID) : undefined;
  if (orderId === undefined) {
    const clientTokenBefore = await token.balanceOf(client.address);
    console.log('CLIENT_TOKEN_BEFORE=' + ethers.formatUnits(clientTokenBefore, 6));
    assert.ok(clientTokenBefore >= units(1000), 'client needs at least 1000 MockUSDC');
    const now = (await ethers.provider.getBlock('latest')).timestamp;
    const input = {
      freelancer: freelancer.address,
      primaryArbitrator: arbitrator.address,
      backupArbitrator: ethers.ZeroAddress,
      termsHash: ethers.keccak256(ethers.toUtf8Bytes('TrustMilestone seeded acceptance order v1')),
      reviewWindow: 86400,
      arbitrationWindow: 172800,
      totalAmount: units(1000),
      milestones: [200, 500, 300].map((n, i) => ({
        amount: units(n),
        dueAt: now + (i + 1) * 604800
      }))
    };
    const createReceipt = await step('createOrder', client, ov => escrow.connect(client).createOrder(input, ov));
    for (const log of createReceipt.logs) {
      try {
        const parsed = escrow.interface.parseLog(log);
        if (parsed && parsed.name === 'OrderCreated') orderId = parsed.args.orderId;
      } catch {}
    }
    assert.ok(orderId !== undefined, 'OrderCreated event not found');
  }
  console.log('ORDER_ID=' + orderId.toString());

  const delivery = i => ethers.keccak256(ethers.toUtf8Bytes(`TrustMilestone seeded delivery milestone ${i}`));
  const milestoneStatus = async i => Number((await escrow.getMilestone(orderId, i)).status);
  // Public RPC reads can lag behind receipts; poll until the state shows up.
  const waitStatus = async (i, target) => {
    for (let t = 0; t < 30; t++) {
      const s = await milestoneStatus(i);
      if (s === target) return s;
      await sleep(3000);
    }
    return milestoneStatus(i);
  };
  // MilestoneStatus: Planned 0, Pending 1, Submitted 2, Disputed 3, Settled 4

  let { order } = await escrow.getOrderWithMilestones(orderId);
  console.log('ORDER_STATUS_BEFORE=' + order.status.toString());
  if (Number(order.status) === 0) { // AwaitingFunding
    const allowance = await token.allowance(client.address, escrowAddress);
    if (allowance < units(1000)) {
      await step('approveToken', client, ov => token.connect(client).approve(escrowAddress, units(1000), ov));
    } else {
      console.log('STEP=approveToken SKIPPED allowance=' + ethers.formatUnits(allowance, 6));
    }
    await step('fund', client, ov => escrow.connect(client).fund(orderId, ov));
  } else {
    console.log('STEP=fund SKIPPED order already funded');
  }
  const clientTokenAfterFund = await token.balanceOf(client.address);
  console.log('CLIENT_TOKEN_AFTER_FUND=' + ethers.formatUnits(clientTokenAfterFund, 6));

  // Milestone 0 (200): submit + approve
  if ((await milestoneStatus(0)) === 1) {
    await step('submitMilestone0', freelancer, ov => escrow.connect(freelancer).submit(orderId, 0, delivery(0), ov));
    await waitStatus(0, 2);
  }
  if ((await milestoneStatus(0)) === 2) {
    await step('approveMilestone0', client, ov => escrow.connect(client).approveMilestone(orderId, 0, ov));
  }
  assert.equal(await waitStatus(0, 4), 4);

  // Milestone 1 (500): submit + dispute + rule 350/150
  if ((await milestoneStatus(1)) === 1) {
    await step('submitMilestone1', freelancer, ov => escrow.connect(freelancer).submit(orderId, 1, delivery(1), ov));
    await waitStatus(1, 2);
  }
  if ((await milestoneStatus(1)) === 2) {
    const reasonHash = ethers.keccak256(ethers.toUtf8Bytes('TrustMilestone seeded dispute reason milestone 1'));
    await step('raiseDisputeMilestone1', client, ov => escrow.connect(client).raiseDispute(orderId, 1, reasonHash, ov));
    await waitStatus(1, 3);
  }
  if ((await milestoneStatus(1)) === 3) {
    await step('ruleMilestone1', arbitrator, ov => dr.connect(arbitrator).rule(orderId, 1, units(350), units(150), ov));
  }
  assert.equal(await waitStatus(1, 4), 4);

  // Milestone 2 (300): submit + approve
  if ((await milestoneStatus(2)) === 1) {
    await step('submitMilestone2', freelancer, ov => escrow.connect(freelancer).submit(orderId, 2, delivery(2), ov));
    await waitStatus(2, 2);
  }
  if ((await milestoneStatus(2)) === 2) {
    await step('approveMilestone2', client, ov => escrow.connect(client).approveMilestone(orderId, 2, ov));
  }
  assert.equal(await waitStatus(2, 4), 4);

  const claimFreelancer = await escrow.claimableOf(orderId, freelancer.address);
  const claimClient = await escrow.claimableOf(orderId, client.address);
  console.log('CLAIMABLE_FREELANCER=' + ethers.formatUnits(claimFreelancer, 6));
  console.log('CLAIMABLE_CLIENT=' + ethers.formatUnits(claimClient, 6));

  let clientWithdrewThisRun = false;
  if (claimFreelancer > 0n) {
    assert.equal(claimFreelancer, units(850));
    await step('withdrawFreelancer', freelancer, ov => escrow.connect(freelancer).withdraw(orderId, ov));
  }
  if (claimClient > 0n) {
    assert.equal(claimClient, units(150));
    await step('withdrawClient', client, ov => escrow.connect(client).withdraw(orderId, ov));
    clientWithdrewThisRun = true;
  }

  const freelancerToken = await token.balanceOf(freelancer.address);
  const clientTokenAfter = await token.balanceOf(client.address);
  const escrowToken = await token.balanceOf(escrowAddress);
  console.log('FREELANCER_TOKEN_FINAL=' + ethers.formatUnits(freelancerToken, 6));
  console.log('CLIENT_TOKEN_FINAL=' + ethers.formatUnits(clientTokenAfter, 6));
  console.log('ESCROW_TOKEN_FINAL=' + ethers.formatUnits(escrowToken, 6));
  assert.equal(freelancerToken, units(850));
  if (clientWithdrewThisRun) {
    console.log('CLIENT_RECOVERED=' + ethers.formatUnits(clientTokenAfter - clientTokenAfterFund, 6));
    assert.equal(clientTokenAfter - clientTokenAfterFund, units(150));
  }
  assert.equal(escrowToken, 0n);
  assert.equal(await escrow.claimableOf(orderId, freelancer.address), 0n);
  assert.equal(await escrow.claimableOf(orderId, client.address), 0n);

  ({ order } = await escrow.getOrderWithMilestones(orderId));
  console.log('ORDER_STATUS=' + order.status.toString() + ' (2=Settled)');
  assert.equal(Number(order.status), 2);

  console.log('CLIENT_BALANCE_AFTER_ETH=' + ethers.formatEther(await ethers.provider.getBalance(client.address)));
  console.log('SEED_RESULT=OK');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
