const { expect } = require('chai');
const { ethers } = require('hardhat');
const { loadFixture, time } = require('@nomicfoundation/hardhat-network-helpers');
const { usdc, delivery, reason, Case, setup, fundOrder, funded, submitted, disputed } = require('./fixtures');

describe('Deadline ownership', function () {
  it('permits submission one second before dueAt', async function () {
    const { escrow, freelancer, input } = await loadFixture(funded);
    await time.setNextBlockTimestamp(input.milestones[0].dueAt - 1);
    await expect(escrow.connect(freelancer).submit(1, 0, delivery)).to.emit(escrow, 'Submitted');
  });

  it('refunds the employer starting exactly at dueAt', async function () {
    const { escrow, employer, token, input } = await loadFixture(funded);
    const due = input.milestones[0].dueAt;
    await time.setNextBlockTimestamp(due - 1);
    await expect(escrow.refundOverdue(1, 0)).to.be.revertedWithCustomError(escrow, 'TooEarly');
    await time.setNextBlockTimestamp(due);
    await expect(escrow.refundOverdue(1, 0)).to.emit(escrow, 'Allocated').withArgs(1, 0, usdc(200), 0, usdc(200), 1);
    expect(await escrow.claimableOf(1, employer.address)).to.equal(usdc(200));
    await escrow.withdraw(1);
    expect(await token.balanceOf(employer.address)).to.equal(usdc(1000000));
    expect(await token.balanceOf(escrow.target)).to.equal(0);
  });

  it('credits the freelancer starting exactly at reviewEnd', async function () {
    const { escrow, freelancer, token } = await loadFixture(submitted);
    const { reviewEnd } = await escrow.getMilestone(1, 0);
    const worker = escrow.connect(freelancer);
    await time.setNextBlockTimestamp(reviewEnd - 1n);
    await expect(worker.claimReviewTimeout(1, 0)).to.be.revertedWithCustomError(escrow, 'TooEarly');
    await time.setNextBlockTimestamp(reviewEnd);
    await expect(worker.claimReviewTimeout(1, 0)).to.emit(escrow, 'Allocated').withArgs(1, 0, usdc(200), usdc(200), 0, 2);
    expect(await escrow.claimableOf(1, freelancer.address)).to.equal(usdc(200));
    await worker.withdraw(1);
    expect(await token.balanceOf(freelancer.address)).to.equal(usdc(200));
    expect(await token.balanceOf(escrow.target)).to.equal(0);
  });

  for (const offset of [0, 1]) {
    it('blocks submission at dueAt + ' + offset, async function () {
      const { escrow, freelancer, input } = await loadFixture(funded);
      await time.setNextBlockTimestamp(input.milestones[0].dueAt + offset);
      await expect(escrow.connect(freelancer).submit(1, 0, delivery)).to.be.revertedWithCustomError(escrow, 'DeadlinePassed');
      await escrow.refundOverdue(1, 0);
    });
  }

  for (const [name, action] of [
    ['approval', e => e.approveMilestone(1, 0)],
    ['dispute', e => e.raiseDispute(1, 0, reason)],
  ]) {
    for (const offset of [-1, 0, 1]) {
      it(name + ' at reviewEnd offset ' + offset, async function () {
        const { escrow } = await loadFixture(submitted);
        const { reviewEnd } = await escrow.getMilestone(1, 0);
        await time.setNextBlockTimestamp(reviewEnd + BigInt(offset));
        if (offset < 0) await expect(action(escrow)).not.to.be.reverted;
        else await expect(action(escrow)).to.be.revertedWithCustomError(escrow, 'DeadlinePassed');
      });
    }
  }

  for (const offset of [-1, 0, 1]) {
    for (const role of ['primary', 'backup']) {
      it(role + ' ruling at switchAt offset ' + offset, async function () {
        const ctx = await loadFixture(disputed);
        const { dr, employer, escrow } = ctx;
        const { switchAt } = await dr.getCase(1, 0);
        await time.setNextBlockTimestamp(switchAt + BigInt(offset));
        const ruling = dr.connect(ctx[role]).rule(1, 0, 0, usdc(200));
        if ((role === 'primary') === (offset < 0)) {
          await expect(ruling).to.emit(dr, 'CaseClosed');
          expect(await escrow.claimableOf(1, employer.address)).to.equal(usdc(200));
        } else {
          await expect(ruling).to.be.revertedWithCustomError(dr, 'Unauthorized');
          expect((await dr.getCase(1, 0)).status).to.equal(Case.Open);
        }
      });
    }
  }

  it('keeps the primary authorized indefinitely when there is no backup', async function () {
    const ctx = await loadFixture(setup);
    const { dr, escrow, freelancer, primary, backup } = ctx;
    await fundOrder(ctx, { backupArbitrator: ethers.ZeroAddress });
    await escrow.connect(freelancer).submit(1, 0, delivery);
    await escrow.connect(freelancer).raiseDispute(1, 0, reason);
    const c = await dr.getCase(1, 0);
    expect(c.opener).to.equal(freelancer.address);
    await time.increaseTo(c.switchAt + 86400n);
    await expect(dr.connect(backup).rule(1, 0, usdc(200), 0)).to.be.revertedWithCustomError(dr, 'Unauthorized');
    await dr.connect(primary).rule(1, 0, usdc(200), 0);
    expect(await escrow.claimableOf(1, freelancer.address)).to.equal(usdc(200));
  });
});
