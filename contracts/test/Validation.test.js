const { expect } = require('chai');
const { ethers } = require('hardhat');
const { loadFixture, time } = require('@nomicfoundation/hardhat-network-helpers');
const { usdc, delivery, reason, Order, Item, deploy, unbound, setup, funded, submitted, disputed } = require('./fixtures');

describe('Token and binding', function () {
  it('mints six-decimal initial supply and caps each faucet call', async function () {
    const { token, employer, other } = await loadFixture(setup);
    expect(await token.decimals()).to.equal(6);
    expect(await token.totalSupply()).to.equal(usdc(1000000));
    expect(await token.balanceOf(employer.address)).to.equal(usdc(1000000));
    await token.connect(other).faucet(usdc(10000));
    await token.connect(other).faucet(1);
    await expect(token.connect(other).faucet(usdc(10000) + 1n)).to.be.revertedWithCustomError(token, 'FaucetLimitExceeded');
    expect(await token.balanceOf(other.address)).to.equal(usdc(10000) + 1n);
  });

  it('requires a matching, one-time resolver binding by the initializer before creation', async function () {
    const { token, escrow, dr, input, employer, other } = await loadFixture(unbound);
    const second = await deploy('Escrow', token.target);
    expect(await escrow.initializer()).to.equal(employer.address);
    expect(await escrow.token()).to.equal(token.target);
    expect(await dr.escrow()).to.equal(escrow.target);
    await expect(escrow.createOrder(input)).to.be.revertedWithCustomError(escrow, 'ResolverNotBound');
    await expect(escrow.connect(other).bindResolver(dr.target)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(escrow.bindResolver(ethers.ZeroAddress)).to.be.revertedWithCustomError(escrow, 'InvalidResolver');
    await expect(second.bindResolver(dr.target)).to.be.revertedWithCustomError(second, 'InvalidResolver');
    await expect(escrow.bindResolver(dr.target)).to.emit(escrow, 'ResolverBound').withArgs(0, dr.target);
    await expect(escrow.bindResolver(dr.target)).to.be.revertedWithCustomError(escrow, 'AlreadyBound');
    expect(await escrow.resolver()).to.equal(dr.target);
  });
});

describe('Order input', function () {
  const max = 365 * 86400;
  const invalid = [
    ['zero freelancer', 'InvalidRoles', () => ({ freelancer: ethers.ZeroAddress })],
    ['zero primary', 'InvalidRoles', () => ({ primaryArbitrator: ethers.ZeroAddress })],
    ['employer as freelancer', 'InvalidRoles', c => ({ freelancer: c.employer.address })],
    ['employer as primary', 'InvalidRoles', c => ({ primaryArbitrator: c.employer.address })],
    ['freelancer as primary', 'InvalidRoles', c => ({ primaryArbitrator: c.freelancer.address })],
    ...['employer', 'freelancer', 'primary'].map(role =>
      [role + ' as backup', 'InvalidRoles', c => ({ backupArbitrator: c[role].address })]),
    ['empty terms', 'EmptyHash', () => ({ termsHash: ethers.ZeroHash })],
    ['zero items', 'InvalidMilestoneCount', () => ({ milestones: [] })],
    ['eleven items', 'InvalidMilestoneCount', c => ({
      milestones: Array(11).fill(c.input.milestones[0]), totalAmount: usdc(2200),
    })],
    ['zero amount', 'InvalidAmount', c => ({ milestones: [{ ...c.input.milestones[0], amount: 0 }], totalAmount: 0 })],
    ['past dueAt', 'InvalidDeadline', c => ({ milestones: [{ ...c.input.milestones[0], dueAt: 1 }] })],
    ['total short by one unit', 'TotalMismatch', c => ({ totalAmount: c.input.totalAmount - 1n })],
    ['total over by one unit', 'TotalMismatch', c => ({ totalAmount: c.input.totalAmount + 1n })],
    ...['reviewWindow', 'arbitrationWindow'].flatMap(field =>
      [0, max + 1].map(n => [field + ' = ' + n, 'InvalidWindow', () => ({ [field]: n })])),
  ];
  for (const [label, error, patch] of invalid) {
    it('rejects ' + label, async function () {
      const ctx = await loadFixture(setup);
      await expect(ctx.escrow.createOrder({ ...ctx.input, ...patch(ctx) })).to.be.revertedWithCustomError(ctx.escrow, error);
      expect(await ctx.escrow.nextOrderId()).to.equal(1);
    });
  }

  it('accepts ten items and the maximum windows, and rejects missing IDs', async function () {
    const { escrow, input } = await loadFixture(setup);
    expect(await escrow.MAX_WINDOW()).to.equal(max);
    await escrow.createOrder({ ...input, milestones: Array(10).fill(input.milestones[0]),
      totalAmount: usdc(2000), reviewWindow: max, arbitrationWindow: max });
    expect((await escrow.getOrderWithMilestones(1)).milestones).to.have.length(10);
    await expect(escrow.getOrder(0)).to.be.revertedWithCustomError(escrow, 'UnknownOrder');
    await expect(escrow.getOrderWithMilestones(2)).to.be.revertedWithCustomError(escrow, 'UnknownOrder');
    await expect(escrow.getMilestone(1, 10)).to.be.revertedWithCustomError(escrow, 'UnknownMilestone');
  });
});

describe('Caller and state checks', function () {
  it('restricts cancellation and funding to the employer, and cancellation is terminal', async function () {
    const { escrow, input, freelancer } = await loadFixture(setup);
    await escrow.createOrder(input);
    await expect(escrow.connect(freelancer).cancelOrder(1)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(escrow.connect(freelancer).fund(1)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(escrow.connect(freelancer).submit(1, 0, delivery)).to.be.revertedWithCustomError(escrow, 'InvalidOrderStatus');
    await expect(escrow.cancelOrder(1)).to.emit(escrow, 'OrderCancelled').withArgs(1);
    expect((await escrow.getOrder(1)).status).to.equal(Order.Cancelled);
    await expect(escrow.fund(1)).to.be.revertedWithCustomError(escrow, 'InvalidOrderStatus');
    await expect(escrow.cancelOrder(1)).to.be.revertedWithCustomError(escrow, 'InvalidOrderStatus');
  });

  it('rolls back unapproved funding and checks the earliest dueAt even in unsorted plans', async function () {
    const { escrow, input, token } = await loadFixture(setup);
    const dueAt = (await time.latest()) + 60;
    // A restored fixture can lag wall time after a long randomized run.
    await time.setNextBlockTimestamp(dueAt - 59);
    await escrow.createOrder({ ...input, totalAmount: usdc(400),
      milestones: [...input.milestones, { amount: usdc(200), dueAt }] });
    await expect(escrow.fund(1)).to.be.revertedWithCustomError(token, 'ERC20InsufficientAllowance');
    await token.approve(escrow.target, usdc(400));
    await time.setNextBlockTimestamp(dueAt);
    await expect(escrow.fund(1)).to.be.revertedWithCustomError(escrow, 'DeadlinePassed');
    const { order, milestones } = await escrow.getOrderWithMilestones(1);
    expect(order.status).to.equal(Order.AwaitingFunding);
    expect(milestones.map(m => m.status)).to.deep.equal([Item.Planned, Item.Planned]);
    expect(await token.balanceOf(escrow.target)).to.equal(0);
    await escrow.cancelOrder(1);
  });

  it('blocks repeat funding, late cancellation, invalid submissions and premature settlement', async function () {
    const { escrow, freelancer } = await loadFixture(funded);
    const worker = escrow.connect(freelancer);
    await expect(escrow.fund(1)).to.be.revertedWithCustomError(escrow, 'InvalidOrderStatus');
    await expect(escrow.cancelOrder(1)).to.be.revertedWithCustomError(escrow, 'InvalidOrderStatus');
    await expect(escrow.submit(1, 0, delivery)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(worker.submit(1, 1, delivery)).to.be.revertedWithCustomError(escrow, 'UnknownMilestone');
    await expect(worker.submit(1, 0, ethers.ZeroHash)).to.be.revertedWithCustomError(escrow, 'EmptyHash');
    await expect(worker.refundOverdue(1, 0)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(escrow.approveMilestone(1, 0)).to.be.revertedWithCustomError(escrow, 'InvalidMilestoneStatus');
    await expect(escrow.raiseDispute(1, 0, reason)).to.be.revertedWithCustomError(escrow, 'InvalidMilestoneStatus');
    await expect(worker.claimReviewTimeout(1, 0)).to.be.revertedWithCustomError(escrow, 'InvalidMilestoneStatus');
  });

  it('checks submitted item roles, reason, repeat submission and withdrawals', async function () {
    const { escrow, freelancer, other } = await loadFixture(submitted);
    const worker = escrow.connect(freelancer);
    await expect(worker.submit(1, 0, delivery)).to.be.revertedWithCustomError(escrow, 'InvalidMilestoneStatus');
    await expect(worker.approveMilestone(1, 0)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(escrow.claimReviewTimeout(1, 0)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(escrow.connect(other).raiseDispute(1, 0, reason)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(escrow.raiseDispute(1, 0, ethers.ZeroHash)).to.be.revertedWithCustomError(escrow, 'EmptyHash');
    await escrow.approveMilestone(1, 0);
    await expect(escrow.approveMilestone(1, 0)).to.be.revertedWithCustomError(escrow, 'InvalidOrderStatus');
    await expect(escrow.connect(other).withdraw(1)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    await expect(escrow.withdraw(1)).to.be.revertedWithCustomError(escrow, 'NothingToWithdraw');
  });

  it('freezes disputed items, blocks fake callbacks and refuses direct case creation', async function () {
    const { escrow, dr, freelancer, primary, employer } = await loadFixture(disputed);
    const worker = escrow.connect(freelancer);
    await expect(dr.openCase(1, 0, employer.address, reason)).to.be.revertedWithCustomError(dr, 'Unauthorized');
    await expect(escrow.connect(primary).resolve(1, 0, usdc(200), 0)).to.be.revertedWithCustomError(escrow, 'Unauthorized');
    for (const call of [
      () => worker.submit(1, 0, delivery), () => escrow.approveMilestone(1, 0),
      () => escrow.raiseDispute(1, 0, reason), () => escrow.refundOverdue(1, 0),
      () => worker.claimReviewTimeout(1, 0),
    ]) await expect(call()).to.be.revertedWithCustomError(escrow, 'InvalidMilestoneStatus');
    expect((await escrow.getMilestone(1, 0)).status).to.equal(Item.Disputed);
  });
});
