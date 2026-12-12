const { expect } = require('chai');
const { ethers } = require('hardhat');
const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');
const {
  usdc, delivery, reason, Order, Item, Case, setup, fundOrder,
} = require('./fixtures');

describe('TrustMilestone acceptance', function () {
  it('funds, approves and withdraws a single 200 USDC milestone', async function () {
    const { employer, freelancer, token, escrow, input } = await loadFixture(setup);
    const total = usdc(200);
    const initial = await token.balanceOf(employer.address);
    expect(await escrow.nextOrderId()).to.equal(1);
    await expect(escrow.createOrder(input))
      .to.emit(escrow, 'OrderCreated').withArgs(1, employer.address, freelancer.address,
        input.primaryArbitrator, input.backupArbitrator, input.termsHash, 600, 900, total, 1)
      .and.to.emit(escrow, 'MilestonePlanned').withArgs(1, 0, total, input.milestones[0].dueAt);
    expect(await escrow.nextOrderId()).to.equal(2);
    expect((await escrow.getOrder(1)).status).to.equal(Order.AwaitingFunding);
    expect((await escrow.getMilestone(1, 0)).status).to.equal(Item.Planned);

    await token.approve(escrow.target, total);
    await expect(escrow.fund(1)).to.emit(escrow, 'Funded').withArgs(1, total);
    expect(await token.balanceOf(employer.address)).to.equal(initial - total);
    expect(await token.balanceOf(escrow.target)).to.equal(total);
    expect((await escrow.getMilestone(1, 0)).status).to.equal(Item.Pending);
    const tx = await escrow.connect(freelancer).submit(1, 0, delivery);
    const reviewEnd = (await ethers.provider.getBlock(tx.blockNumber)).timestamp + input.reviewWindow;
    await expect(tx).to.emit(escrow, 'Submitted').withArgs(1, 0, total, delivery, reviewEnd);
    expect((await escrow.getMilestone(1, 0)).status).to.equal(Item.Submitted);
    await expect(escrow.approveMilestone(1, 0))
      .to.emit(escrow, 'Allocated').withArgs(1, 0, total, total, 0, 0)
      .and.to.emit(escrow, 'OrderSettled').withArgs(1);
    expect((await escrow.getOrder(1)).status).to.equal(Order.Settled);
    expect(await escrow.claimableOf(1, freelancer.address)).to.equal(total);
    expect(await token.balanceOf(freelancer.address)).to.equal(0);
    expect(await token.balanceOf(escrow.target)).to.equal(total);
    await expect(escrow.connect(freelancer).withdraw(1))
      .to.emit(escrow, 'Withdrawn').withArgs(1, freelancer.address, total);
    expect(await escrow.claimableOf(1, freelancer.address)).to.equal(0);
    expect(await token.balanceOf(freelancer.address)).to.equal(total);
    expect(await token.balanceOf(employer.address)).to.equal(initial - total);
    expect(await token.balanceOf(escrow.target)).to.equal(0);
    await expect(escrow.connect(freelancer).withdraw(1)).to.be.revertedWithCustomError(escrow, 'NothingToWithdraw');
  });

  it('settles 200 / 500 / 300 independently and pays 850 to freelancer, 150 back to employer', async function () {
    const ctx = await loadFixture(setup);
    const { token, employer, freelancer, primary, backup, escrow, dr, input } = ctx;
    const before = await token.balanceOf(employer.address);
    const fBefore = await token.balanceOf(freelancer.address);
    const milestones = [200, 500, 300].map((n, i) => ({ amount: usdc(n), dueAt: input.milestones[0].dueAt + i }));
    await fundOrder(ctx, { totalAmount: usdc(1000), milestones });
    expect(await token.balanceOf(escrow.target)).to.equal(usdc(1000));
    const fundedBalance = await token.balanceOf(employer.address);
    expect(before - fundedBalance).to.equal(usdc(1000));
    const worker = escrow.connect(freelancer);
    await worker.submit(1, 0, delivery);
    await escrow.approveMilestone(1, 0);
    await worker.submit(1, 1, delivery);
    const tx = await escrow.raiseDispute(1, 1, reason);
    const switchAt = (await ethers.provider.getBlock(tx.blockNumber)).timestamp + input.arbitrationWindow;
    await expect(tx).to.emit(escrow, 'DisputeRaised').withArgs(1, 1, usdc(500), employer.address, reason)
      .and.to.emit(dr, 'CaseOpened').withArgs(1, 1, usdc(500), employer.address, reason, switchAt);
    const c = await dr.getCase(1, 1);
    expect([c.employer, c.freelancer, c.primaryArbitrator, c.backupArbitrator])
      .to.deep.equal([employer.address, freelancer.address, primary.address, backup.address]);
    expect(c.status).to.equal(Case.Open);
    expect(c.arbitrationWindow).to.equal(input.arbitrationWindow);
    expect(c.amount).to.equal(usdc(500));
    expect(c.switchAt).to.equal(switchAt);

    await worker.submit(1, 2, delivery);
    await escrow.approveMilestone(1, 2);
    const { order, milestones: items } = await escrow.getOrderWithMilestones(1);
    expect(order.status).to.equal(Order.Active);
    expect(order.settledCount).to.equal(2);
    expect(items.map(m => m.status)).to.deep.equal([Item.Settled, Item.Disputed, Item.Settled]);
    expect(await escrow.claimableOf(1, freelancer.address)).to.equal(usdc(500));
    expect(await escrow.claimableOf(1, employer.address)).to.equal(0);

    for (const wrong of [usdc(499), usdc(501), usdc(500) - 1n, usdc(500) + 1n]) {
      await expect(dr.connect(primary).rule(1, 1, usdc(350), wrong - usdc(350)))
        .to.be.revertedWithCustomError(escrow, 'InvalidSplit');
      expect(await dr.getCase(1, 1)).to.deep.equal(c);
      expect(await escrow.getMilestone(1, 1)).to.deep.equal(items[1]);
    }
    await expect(dr.connect(primary).rule(1, 1, usdc(350), usdc(150)))
      .to.emit(dr, 'CaseClosed').withArgs(1, 1, usdc(500), primary.address, usdc(350), usdc(150))
      .and.to.emit(escrow, 'Allocated').withArgs(1, 1, usdc(500), usdc(350), usdc(150), 3)
      .and.to.emit(escrow, 'OrderSettled').withArgs(1);
    const ruled = await escrow.getMilestone(1, 1);
    expect(ruled.toFreelancer).to.equal(usdc(350));
    expect(ruled.toEmployer).to.equal(usdc(150));
    expect((await escrow.getOrder(1)).status).to.equal(Order.Settled);
    expect(await escrow.claimableOf(1, freelancer.address)).to.equal(usdc(850));
    expect(await escrow.claimableOf(1, employer.address)).to.equal(usdc(150));
    expect(await token.balanceOf(escrow.target)).to.equal(usdc(1000));
    await worker.withdraw(1);
    expect(await token.balanceOf(escrow.target)).to.equal(usdc(150));
    await escrow.withdraw(1);
    expect(await token.balanceOf(freelancer.address) - fBefore).to.equal(usdc(850));
    expect(await token.balanceOf(employer.address) - fundedBalance).to.equal(usdc(150));
    expect(await token.balanceOf(escrow.target)).to.equal(0);
    expect(await token.balanceOf(dr.target)).to.equal(0);
    for (const party of [employer, freelancer]) expect(await escrow.claimableOf(1, party.address)).to.equal(0);
  });

  it('allows intermediate withdrawals and keeps credits separate across orders', async function () {
    const ctx = await loadFixture(setup);
    const { input, escrow, freelancer, token } = ctx;
    await fundOrder(ctx, { totalAmount: usdc(400), milestones: [...input.milestones, ...input.milestones] });
    await fundOrder(ctx);
    const worker = escrow.connect(freelancer);
    for (const [id, i] of [[2, 0], [1, 1]]) {
      await worker.submit(id, i, delivery);
      await escrow.approveMilestone(id, i);
    }
    await worker.withdraw(1);
    expect((await escrow.getOrder(1)).status).to.equal(Order.Active);
    expect(await escrow.claimableOf(2, freelancer.address)).to.equal(usdc(200));
    await worker.submit(1, 0, delivery);
    await escrow.approveMilestone(1, 0);
    await worker.withdraw(1);
    await worker.withdraw(2);
    expect(await token.balanceOf(freelancer.address)).to.equal(usdc(600));
    expect(await token.balanceOf(escrow.target)).to.equal(0);
  });
});
