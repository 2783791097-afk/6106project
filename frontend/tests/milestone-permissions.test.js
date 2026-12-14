import { describe, expect, test } from 'bun:test';
import { ethers } from 'ethers';
import { CASE_STATUS, MILESTONE_STATUS, ORDER_STATUS } from '../src/constants/orders.js';
import {
  computeDashboardMetrics,
  filterOrdersByRole,
  getEligibleArbitrator,
  getMilestoneActions,
  getOrderLevelActions,
  getUserOrderRoles,
} from '../src/utils/permissions.js';

const EMP = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const FREE = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const PRIM = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const BACK = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const OUTSIDER = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

describe('Canonical enum mappings & permission boundaries', () => {
  test('matches Solidity OrderStatus, MilestoneStatus, and CaseStatus enum values exactly', () => {
    expect(ORDER_STATUS).toEqual({
      AWAITING_FUNDING: 0,
      ACTIVE: 1,
      SETTLED: 2,
      CANCELLED: 3,
    });
    expect(MILESTONE_STATUS).toEqual({
      PLANNED: 0,
      PENDING: 1,
      SUBMITTED: 2,
      DISPUTED: 3,
      SETTLED: 4,
    });
    expect(CASE_STATUS).toEqual({
      NONE: 0,
      OPEN: 1,
      CLOSED: 2,
    });
  });

  test('evaluates primary vs backup arbitrator eligibility at exact switchAt boundary', () => {
    const disputeWithBackup = {
      primaryArbitrator: PRIM,
      backupArbitrator: BACK,
      switchAt: 2000,
      status: CASE_STATUS.OPEN,
    };

    // Strictly before switchAt -> Primary
    const before = getEligibleArbitrator(disputeWithBackup, 1999);
    expect(before.activeArbitrator).toBe(PRIM);
    expect(before.isBackupActive).toBe(false);

    // At or after switchAt -> Backup
    const exact = getEligibleArbitrator(disputeWithBackup, 2000);
    expect(exact.activeArbitrator).toBe(BACK);
    expect(exact.isBackupActive).toBe(true);

    // When backup is ZeroAddress -> Primary remains eligible forever
    const noBackup = getEligibleArbitrator(
      { ...disputeWithBackup, backupArbitrator: ethers.ZeroAddress },
      999_999,
    );
    expect(noBackup.activeArbitrator).toBe(PRIM);
    expect(noBackup.isBackupActive).toBe(false);
  });

  test('enforces exact < vs >= contract boundaries for submit, refundOverdue, approve, dispute, and reviewTimeout', () => {
    const order = {
      id: '1',
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: BACK,
      status: ORDER_STATUS.ACTIVE,
      milestones: [],
    };

    const pendingM = {
      idx: 0,
      amount: '100000000',
      dueAt: 5000,
      reviewEnd: 0,
      status: MILESTONE_STATUS.PENDING,
    };

    // t = 4999 (< dueAt): freelancer can submit, employer cannot refundOverdue
    expect(getMilestoneActions(order, pendingM, null, FREE, 4999).canSubmit).toBe(true);
    expect(getMilestoneActions(order, pendingM, null, EMP, 4999).canRefundOverdue).toBe(false);

    // t = 5000 (== dueAt): freelancer cannot submit, employer CAN refundOverdue
    expect(getMilestoneActions(order, pendingM, null, FREE, 5000).canSubmit).toBe(false);
    expect(getMilestoneActions(order, pendingM, null, EMP, 5000).canRefundOverdue).toBe(true);

    const submittedM = {
      idx: 1,
      amount: '200000000',
      dueAt: 5000,
      reviewEnd: 7000,
      status: MILESTONE_STATUS.SUBMITTED,
    };

    // t = 6999 (< reviewEnd): employer can approve, either party can dispute, freelancer cannot claim timeout
    expect(getMilestoneActions(order, submittedM, null, EMP, 6999).canApprove).toBe(true);
    expect(getMilestoneActions(order, submittedM, null, EMP, 6999).canRaiseDispute).toBe(true);
    expect(getMilestoneActions(order, submittedM, null, FREE, 6999).canRaiseDispute).toBe(true);
    expect(getMilestoneActions(order, submittedM, null, FREE, 6999).canClaimReviewTimeout).toBe(false);

    // t = 7000 (== reviewEnd): approve & dispute close, freelancer CAN claim review timeout
    expect(getMilestoneActions(order, submittedM, null, EMP, 7000).canApprove).toBe(false);
    expect(getMilestoneActions(order, submittedM, null, EMP, 7000).canRaiseDispute).toBe(false);
    expect(getMilestoneActions(order, submittedM, null, FREE, 7000).canClaimReviewTimeout).toBe(true);

    // Outsider can never perform any action
    const outsider = getMilestoneActions(order, submittedM, null, OUTSIDER, 6999);
    expect(Object.values(outsider).every((v) => v === false)).toBe(true);
  });

  test('enforces order-level approval, funding expiry, cancel, and withdrawal gates', () => {
    const unfunded = {
      id: '2',
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: ethers.ZeroAddress,
      totalAmount: '500000000',
      status: ORDER_STATUS.AWAITING_FUNDING,
      employerClaimable: '0',
      freelancerClaimable: '0',
      milestones: [{ dueAt: 10_000 }, { dueAt: 20_000 }],
    };

    // Needs approval when allowance < total
    const needApprove = getOrderLevelActions(unfunded, EMP, {
      tokenBalance: 1_000_000_000n,
      tokenAllowance: 0n,
      chainNow: 5000,
    });
    expect(needApprove.canApproveToken).toBe(true);
    expect(needApprove.canFund).toBe(false);
    expect(needApprove.canCancel).toBe(true);

    // Ready to fund once exact allowance >= total and balance >= total
    const readyFund = getOrderLevelActions(unfunded, EMP, {
      tokenBalance: 500_000_000n,
      tokenAllowance: 500_000_000n,
      chainNow: 9999,
    });
    expect(readyFund.canApproveToken).toBe(false);
    expect(readyFund.canFund).toBe(true);

    // Expired funding once chainNow >= earliest dueAt
    const expired = getOrderLevelActions(unfunded, EMP, {
      tokenBalance: 500_000_000n,
      tokenAllowance: 500_000_000n,
      chainNow: 10_000,
    });
    expect(expired.fundingExpired).toBe(true);
    expect(expired.canFund).toBe(false);
    expect(expired.canCancel).toBe(true);
  });

  test('computeDashboardMetrics never double-counts locked milestones vs claimable vs withdrawn credits', () => {
    const orders = [
      {
        id: '1',
        employer: EMP,
        freelancer: FREE,
        primaryArbitrator: PRIM,
        backupArbitrator: BACK,
        status: ORDER_STATUS.ACTIVE,
        totalAmount: '1000000000',
        employerClaimable: '0',
        freelancerClaimable: '200000000', // M0 settled & still claimable
        milestones: [
          { amount: '200000000', status: MILESTONE_STATUS.SETTLED },
          { amount: '500000000', status: MILESTONE_STATUS.DISPUTED },
          { amount: '300000000', status: MILESTONE_STATUS.PENDING },
        ],
      },
      {
        id: '2',
        employer: EMP,
        freelancer: FREE,
        primaryArbitrator: PRIM,
        backupArbitrator: ethers.ZeroAddress,
        status: ORDER_STATUS.SETTLED,
        totalAmount: '400000000',
        employerClaimable: '0',
        freelancerClaimable: '0', // Already withdrawn
        milestones: [{ amount: '400000000', status: MILESTONE_STATUS.SETTLED }],
      },
    ];

    const freeMetrics = computeDashboardMetrics(orders, FREE);
    // Locked must ONLY sum Active order's unallocated milestones: 500 + 300 = 800 mUSDC (NOT 1000, NOT 1400!)
    expect(freeMetrics.lockedMilestoneUnits).toBe(800_000_000n);
    // Claimable must ONLY sum unwithdrawn credit owed to FREE: 200 mUSDC
    expect(freeMetrics.claimableUnits).toBe(200_000_000n);
    expect(freeMetrics.activeProjectsCount).toBe(1);
    expect(freeMetrics.settledProjectsCount).toBe(1);
    expect(freeMetrics.disputedMilestones).toBe(1);
    expect(freeMetrics.pendingMilestones).toBe(1);
    expect(freeMetrics.settledMilestones).toBe(2);

    expect(getUserOrderRoles(orders[0], BACK).roleLabels).toEqual(['Backup Arbitrator']);
    expect(filterOrdersByRole(orders, BACK, 'arbitrator').length).toBe(1);
  });
});
