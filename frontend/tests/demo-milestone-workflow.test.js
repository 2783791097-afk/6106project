import { describe, expect, test } from 'bun:test';
import { ethers } from 'ethers';
import { CASE_STATUS, MILESTONE_STATUS, ORDER_STATUS } from '../src/constants/orders.js';
import { createInitialDemoState, DEMO_IDENTITIES } from '../src/mocks/demoData.js';
import { checkBackendHealth, normalizeProjectedOrder } from '../src/services/api.js';
import {
  getDemoTokenAllowance,
  getDemoTokenBalance,
  runDemoAction,
  switchDemoIdentity,
} from '../src/services/demo.js';

const NOW = 1_750_000_000;
const EMP = DEMO_IDENTITIES[0].address;
const FREE = DEMO_IDENTITIES[1].address;
const PRIM = DEMO_IDENTITIES[2].address;
const BACK = DEMO_IDENTITIES[3].address;

describe('Demo Mode full Milestone / MockUSDC / DisputeResolution lifecycle', () => {
  test('supports MockUSDC faucet, partial-success funding resume, submit, approve, and pull-payment withdraw', () => {
    let state = createInitialDemoState(NOW);
    const startBal = BigInt(getDemoTokenBalance(state, EMP));

    // 1. Mint 1,000 mUSDC via faucet
    let res = runDemoAction(state, 'faucet', { amountUnits: 1_000_000_000n }, NOW);
    state = res.state;
    expect(BigInt(getDemoTokenBalance(state, EMP))).toBe(startBal + 1_000_000_000n);

    // Over faucet limit must fail
    expect(() =>
      runDemoAction(state, 'faucet', { amountUnits: 10_000_000_001n }, NOW),
    ).toThrow('10,000 mUSDC');

    // 2. Step 1: Create a 2-milestone order (total 500 mUSDC)
    res = runDemoAction(
      state,
      'createOrder',
      {
        freelancer: FREE,
        primaryArbitrator: PRIM,
        backupArbitrator: BACK,
        termsHash: ethers.id('Milestone agreement test'),
        reviewWindow: 86400,
        arbitrationWindow: 172800,
        totalAmount: 500_000_000n,
        milestones: [
          { amount: 200_000_000n, dueAt: NOW + 7 * 86400 },
          { amount: 300_000_000n, dueAt: NOW + 14 * 86400 },
        ],
      },
      NOW,
    );
    state = res.state;
    const orderId = res.orderId;
    expect(res.order.status).toBe(ORDER_STATUS.AWAITING_FUNDING);

    // Trying to fund before approval must fail (partial success keeps order intact)
    expect(() => runDemoAction(state, 'fund', { orderId }, NOW)).toThrow('ERC20InsufficientAllowance');

    // 3. Step 2: Approve exact 500 mUSDC allowance
    res = runDemoAction(state, 'approve', { orderId, amountUnits: 500_000_000n }, NOW);
    state = res.state;
    expect(BigInt(getDemoTokenAllowance(state, EMP))).toBe(500_000_000n);

    // 4. Step 3: Fund the existing order
    res = runDemoAction(state, 'fund', { orderId }, NOW);
    state = res.state;
    expect(res.order.status).toBe(ORDER_STATUS.ACTIVE);
    expect(res.order.milestones[0].status).toBe(MILESTONE_STATUS.PENDING);
    expect(BigInt(getDemoTokenAllowance(state, EMP))).toBe(0n);

    // 5. Freelancer submits milestone 0
    state = switchDemoIdentity(state, 'freelancer');
    res = runDemoAction(
      state,
      'submit',
      { orderId, milestoneIndex: 0, deliveryHash: ethers.id('ipfs://m0-deliverable') },
      NOW + 100,
    );
    state = res.state;
    expect(res.order.milestones[0].status).toBe(MILESTONE_STATUS.SUBMITTED);

    // 6. Employer approves milestone 0 -> credits freelancerClaimable (not auto-transferred!)
    state = switchDemoIdentity(state, 'employer');
    res = runDemoAction(state, 'approveMilestone', { orderId, milestoneIndex: 0 }, NOW + 200);
    state = res.state;
    expect(res.order.milestones[0].status).toBe(MILESTONE_STATUS.SETTLED);
    expect(res.order.freelancerClaimable).toBe('200000000');

    // 7. Freelancer withdraws 200 mUSDC via pull-payment
    state = switchDemoIdentity(state, 'freelancer');
    const freeBefore = BigInt(getDemoTokenBalance(state, FREE));
    res = runDemoAction(state, 'withdraw', { orderId }, NOW + 300);
    state = res.state;
    expect(res.order.freelancerClaimable).toBe('0');
    expect(BigInt(getDemoTokenBalance(state, FREE))).toBe(freeBefore + 200_000_000n);
  });

  test('supports overdue refund, review timeout, duplicate evidence rejection, and primary/backup split rulings', () => {
    let state = createInitialDemoState(NOW);

    // Order #3 M0 is overdue -> Employer claims refundOverdue (150 mUSDC)
    let res = runDemoAction(state, 'refundOverdue', { orderId: '3', milestoneIndex: 0 }, NOW);
    state = res.state;
    expect(res.order.milestones[0].status).toBe(MILESTONE_STATUS.SETTLED);
    expect(res.order.employerClaimable).toBe('150000000');

    // Order #3 M1 review expired -> Freelancer claims claimReviewTimeout (250 mUSDC)
    state = switchDemoIdentity(state, 'freelancer');
    res = runDemoAction(state, 'claimReviewTimeout', { orderId: '3', milestoneIndex: 1 }, NOW);
    state = res.state;
    expect(res.order.milestones[1].status).toBe(MILESTONE_STATUS.SETTLED);
    expect(res.order.freelancerClaimable).toBe('250000000');

    // Order #1 M1 is Disputed (primary active): Freelancer adds evidence; duplicate digest reverts
    const evDigest = ethers.id('freelancer-qa-proof-v1');
    res = runDemoAction(state, 'addEvidence', { orderId: '1', milestoneIndex: 1, digest: evDigest }, NOW);
    state = res.state;
    expect(res.order.milestones[1].disputeCase.evidence.length).toBe(2);
    expect(() =>
      runDemoAction(state, 'addEvidence', { orderId: '1', milestoneIndex: 1, digest: evDigest }, NOW),
    ).toThrow('DuplicateEvidence');

    // Backup arbitrator CANNOT rule on Order #1 M1 before switchAt
    state = switchDemoIdentity(state, 'backup_arbitrator');
    expect(() =>
      runDemoAction(
        state,
        'rule',
        { orderId: '1', milestoneIndex: 1, toFreelancerUnits: 350_000_000n, toEmployerUnits: 150_000_000n },
        NOW,
      ),
    ).toThrow('Unauthorized');

    // Primary arbitrator rules 350/150 split on Order #1 M1
    state = switchDemoIdentity(state, 'primary_arbitrator');
    res = runDemoAction(
      state,
      'rule',
      { orderId: '1', milestoneIndex: 1, toFreelancerUnits: 350_000_000n, toEmployerUnits: 150_000_000n },
      NOW,
    );
    state = res.state;
    expect(res.order.milestones[1].disputeCase.status).toBe(CASE_STATUS.CLOSED);
    expect(res.order.milestones[1].toFreelancer).toBe('350000000');
    expect(res.order.milestones[1].toEmployer).toBe('150000000');

    // Order #4 M0 has switchAt in the past -> Primary is blocked, Backup CAN rule!
    expect(() =>
      runDemoAction(
        state,
        'rule',
        { orderId: '4', milestoneIndex: 0, toFreelancerUnits: 250_000_000n, toEmployerUnits: 250_000_000n },
        NOW,
      ),
    ).toThrow('Unauthorized');

    state = switchDemoIdentity(state, 'backup_arbitrator');
    res = runDemoAction(
      state,
      'rule',
      { orderId: '4', milestoneIndex: 0, toFreelancerUnits: 250_000_000n, toEmployerUnits: 250_000_000n },
      NOW,
    );
    expect(res.order.status).toBe(ORDER_STATUS.SETTLED);
    expect(res.order.milestones[0].disputeCase.status).toBe(CASE_STATUS.CLOSED);

    // Order #2 AwaitingFunding can be cancelled by employer
    state = switchDemoIdentity(state, 'employer');
    res = runDemoAction(state, 'cancelOrder', { orderId: '2' }, NOW);
    expect(res.order.status).toBe(ORDER_STATUS.CANCELLED);
  });

  test('normalizeProjectedOrder maps canonical PostgreSQL orders + milestones projection cleanly', async () => {
    const normalized = normalizeProjectedOrder({
      order: {
        chain_id: '11155111',
        contract_address: '0xdc50f80954d13665898C1b1c988109eA438BA303',
        id: 1,
        employer_address: EMP,
        freelancer_address: FREE,
        primary_arbitrator: PRIM,
        backup_arbitrator: BACK,
        terms_hash: ethers.id('terms'),
        review_window: 86400,
        arbitration_window: 172800,
        total_amount: '1000000000',
        milestone_count: 1,
        settled_count: 1,
        status: 2,
        employer_claimable: '0',
        freelancer_claimable: '0',
      },
      milestones: [
        {
          idx: 0,
          amount: '1000000000',
          due_at: 1750000000,
          delivery_hash: ethers.id('deliv'),
          review_end: 1750086400,
          to_freelancer: '700000000',
          to_employer: '300000000',
          status: 4,
        },
      ],
    });

    expect(normalized.id).toBe('1');
    expect(normalized.chainId).toBe('11155111');
    expect(normalized.status).toBe(ORDER_STATUS.SETTLED);
    expect(normalized.milestones.length).toBe(1);
    expect(normalized.milestones[0].idx).toBe(0);
    expect(normalized.milestones[0].toFreelancer).toBe('700000000');
    expect(normalized.milestones[0].toEmployer).toBe('300000000');
    expect(normalized.source).toBe('backend_projection');

    // Verify pre-aborted AbortController cancels cleanly without hanging
    const ac = new AbortController();
    ac.abort();
    const health = await checkBackendHealth('http://127.0.0.1:4000', { signal: ac.signal });
    expect(health.available).toBe(false);
    expect(health.aborted).toBe(true);
  });
});
