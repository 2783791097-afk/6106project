const { expect } = require('chai');
const { ethers } = require('hardhat');
const {
  usdc, delivery, reason, Case, Item, Order, deploy, unbound, setup, fundOrder,
} = require('./fixtures');

describe('Cases and evidence', function () {
  it('isolates concurrent cases, deduplicates evidence per case and keeps switchAt fixed', async function () {
    const ctx = await setup();
    const { escrow, dr, input, employer, freelancer, primary, other } = ctx;
    const digest = ethers.id('evidence');
    await fundOrder(ctx, { totalAmount: usdc(400), milestones: [...input.milestones, ...input.milestones] });
    expect((await dr.getCase(1, 0)).status).to.equal(Case.None);
    await expect(dr.addEvidence(1, 0, digest)).to.be.revertedWithCustomError(dr, 'CaseNotOpen');
    await expect(dr.connect(primary).rule(1, 0, 0, usdc(200))).to.be.revertedWithCustomError(dr, 'CaseNotOpen');
    for (const i of [0, 1]) {
      await escrow.connect(freelancer).submit(1, i, delivery);
      await escrow.raiseDispute(1, i, reason);
    }
    const { switchAt } = await dr.getCase(1, 0);
    await expect(dr.connect(other).addEvidence(1, 0, digest)).to.be.revertedWithCustomError(dr, 'Unauthorized');
    await expect(dr.addEvidence(1, 0, ethers.ZeroHash)).to.be.revertedWithCustomError(dr, 'EmptyHash');
    await expect(dr.addEvidence(1, 0, digest)).to.emit(dr, 'EvidenceAdded')
      .withArgs(1, 0, usdc(200), employer.address, digest);
    await expect(dr.connect(freelancer).addEvidence(1, 0, digest)).to.be.revertedWithCustomError(dr, 'DuplicateEvidence');
    await dr.connect(freelancer).addEvidence(1, 0, ethers.id('reply'));
    await dr.connect(freelancer).addEvidence(1, 1, digest);
    expect((await dr.getCase(1, 0)).switchAt).to.equal(switchAt);
    await expect(dr.rule(1, 0, 0, usdc(200))).to.be.revertedWithCustomError(dr, 'Unauthorized');
    await dr.connect(primary).rule(1, 0, 0, usdc(200));
    expect((await dr.getCase(1, 0)).status).to.equal(Case.Closed);
    expect((await dr.getCase(1, 1)).status).to.equal(Case.Open);
    await expect(dr.addEvidence(1, 0, digest)).to.be.revertedWithCustomError(dr, 'CaseNotOpen');
    await expect(dr.connect(primary).rule(1, 0, 0, usdc(200))).to.be.revertedWithCustomError(dr, 'CaseNotOpen');
    await dr.connect(primary).rule(1, 1, usdc(200), 0);
    expect((await escrow.getOrder(1)).status).to.equal(Order.Settled);
  });
});

describe('Atomic rollback', function () {
  it('restores Submitted when openCase fails, then permits approval', async function () {
    const ctx = await unbound();
    const { escrow, freelancer } = ctx;
    const resolver = await deploy('RevertingResolver', escrow.target);
    await escrow.bindResolver(resolver.target);
    await fundOrder(ctx);
    await escrow.connect(freelancer).submit(1, 0, delivery);
    const before = await escrow.getOrderWithMilestones(1);
    await expect(escrow.raiseDispute(1, 0, reason)).to.be.revertedWithCustomError(resolver, 'OpenFailed');
    expect(await escrow.getOrderWithMilestones(1)).to.deep.equal(before);
    expect((await escrow.getMilestone(1, 0)).status).to.equal(Item.Submitted);
    expect(await escrow.queryFilter(escrow.filters.DisputeRaised())).to.have.length(0);
    await escrow.approveMilestone(1, 0);
    expect(await escrow.claimableOf(1, freelancer.address)).to.equal(usdc(200));
  });

  it('rejects duplicate opens, restores Open on callback failure and allows a retry', async function () {
    const [, freelancer, primary] = await ethers.getSigners();
    const mock = await deploy('RejectingEscrow', freelancer.address, primary.address);
    const dr = await deploy('DisputeResolution', mock.target);
    await mock.open(dr.target);
    await expect(mock.open(dr.target)).to.be.revertedWithCustomError(dr, 'CaseAlreadyExists');
    const before = await dr.getCase(1, 0);
    expect(before.status).to.equal(Case.Open);
    const rule = () => dr.connect(primary).rule(1, 0, usdc(350), usdc(150));
    await expect(rule()).to.be.revertedWithCustomError(mock, 'ResolveFailed');
    expect(await dr.getCase(1, 0)).to.deep.equal(before);
    expect(await dr.queryFilter(dr.filters.CaseClosed())).to.have.length(0);
    await mock.allowResolve();
    await expect(rule()).to.emit(mock, 'Resolved').withArgs(1, 0, usdc(350), usdc(150));
    expect((await dr.getCase(1, 0)).status).to.equal(Case.Closed);
    await expect(mock.open(dr.target)).to.be.revertedWithCustomError(dr, 'CaseAlreadyExists');
  });

  for (const [mode, name, error] of [
    [1, 'short payment', 'FundingMismatch'],
    [2, 'excess payment', 'FundingMismatch'],
    [3, 'false return', 'SafeERC20FailedOperation'],
    [4, 'reentrant funding', 'ReentrancyGuardReentrantCall'],
  ]) {
    it('restores balances, allowance and order on ' + name, async function () {
      const { escrow, token, dr, employer, input } = await unbound('FaultyToken');
      await escrow.bindResolver(dr.target);
      await escrow.createOrder(input);
      await token.approve(escrow.target, input.totalAmount);
      await token.setFault(mode);
      const before = await escrow.getOrderWithMilestones(1);
      await expect(escrow.fund(1)).to.be.revertedWithCustomError(escrow, error);
      expect(await escrow.getOrderWithMilestones(1)).to.deep.equal(before);
      expect(await token.balanceOf(escrow.target)).to.equal(0);
      expect(await token.balanceOf(employer.address)).to.equal(usdc(1000));
      expect(await token.allowance(employer.address, escrow.target)).to.equal(input.totalAmount);
    });
  }

  it('restores credit after a failed withdrawal and permits a retry', async function () {
    const ctx = await unbound('FaultyToken');
    const { escrow, token, dr, freelancer } = ctx;
    await escrow.bindResolver(dr.target);
    await fundOrder(ctx);
    const worker = escrow.connect(freelancer);
    await worker.submit(1, 0, delivery);
    await escrow.approveMilestone(1, 0);
    await token.setFault(5);
    await expect(worker.withdraw(1)).to.be.revertedWithCustomError(escrow, 'SafeERC20FailedOperation');
    expect(await escrow.claimableOf(1, freelancer.address)).to.equal(usdc(200));
    await token.setFault(0);
    await worker.withdraw(1);
    expect(await token.balanceOf(freelancer.address)).to.equal(usdc(200));
  });
});
