import { ethers } from 'ethers';
import { CASE_STATUS, MILESTONE_STATUS, ORDER_STATUS } from '../constants/orders.js';
import { sumBigInts, toBigIntSafe } from './format.js';

export function sameAddress(a, b) {
  return Boolean(
    a && b && typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase(),
  );
}

export function hasBackupArbitrator(orderOrCase) {
  return Boolean(
    orderOrCase?.backupArbitrator &&
      orderOrCase.backupArbitrator !== ethers.ZeroAddress,
  );
}

export function getUserOrderRoles(order, account) {
  if (!order || !account) {
    return {
      isEmployer: false,
      isFreelancer: false,
      isPrimaryArbitrator: false,
      isBackupArbitrator: false,
      isArbitrator: false,
      isParty: false,
      roleLabels: [],
    };
  }

  const isEmployer = sameAddress(account, order.employer);
  const isFreelancer = sameAddress(account, order.freelancer);
  const isPrimaryArbitrator = sameAddress(account, order.primaryArbitrator);
  const isBackupArbitrator =
    hasBackupArbitrator(order) && sameAddress(account, order.backupArbitrator);
  const isArbitrator = isPrimaryArbitrator || isBackupArbitrator;
  const isParty = isEmployer || isFreelancer;

  const roleLabels = [];
  if (isEmployer) roleLabels.push('Employer');
  if (isFreelancer) roleLabels.push('Freelancer');
  if (isPrimaryArbitrator) roleLabels.push('Primary Arbitrator');
  if (isBackupArbitrator) roleLabels.push('Backup Arbitrator');

  return {
    isEmployer,
    isFreelancer,
    isPrimaryArbitrator,
    isBackupArbitrator,
    isArbitrator,
    isParty,
    roleLabels,
  };
}

/**
 * Mirrors DisputeResolution.rule():
 * bool useBackup = c.backupArbitrator != address(0) && block.timestamp >= c.switchAt;
 * eligible = useBackup ? c.backupArbitrator : c.primaryArbitrator;
 */
export function getEligibleArbitrator(disputeCase, chainNowSeconds) {
  if (!disputeCase || Number(disputeCase.status) === CASE_STATUS.NONE) {
    return {
      activeArbitrator: '',
      isBackupActive: false,
      hasBackup: false,
      switchAt: 0,
    };
  }

  const hasBackup = hasBackupArbitrator(disputeCase);
  const switchAt = Number(disputeCase.switchAt || 0);
  const now = Number(chainNowSeconds || 0);
  const isBackupActive = hasBackup && now >= switchAt && switchAt > 0;

  return {
    activeArbitrator: isBackupActive
      ? disputeCase.backupArbitrator
      : disputeCase.primaryArbitrator,
    isBackupActive,
    hasBackup,
    switchAt,
  };
}

export function getOrderLevelActions(order, account, context = {}) {
  const { tokenBalance = 0n, tokenAllowance = 0n, chainNow = 0 } = context;

  if (!order || !account) {
    return {
      canApproveToken: false,
      canFund: false,
      canCancel: false,
      canWithdraw: false,
      fundingExpired: false,
      needsApproval: false,
      insufficientBalance: false,
      claimableUnits: 0n,
    };
  }

  const roles = getUserOrderRoles(order, account);
  const status = Number(order.status);
  const totalAmount = toBigIntSafe(order.totalAmount);
  const now = Number(chainNow || 0);

  const milestones = Array.isArray(order.milestones) ? order.milestones : [];
  const earliestDueAt = milestones.reduce((min, m) => {
    const due = Number(m.dueAt || 0);
    if (due <= 0) return min;
    return min === null ? due : Math.min(min, due);
  }, null);

  // Escrow.fund reverts with DeadlinePassed if block.timestamp >= m.dueAt for any milestone
  const fundingExpired = earliestDueAt !== null && now > 0 && now >= earliestDueAt;
  const isUnfundedEmployer = roles.isEmployer && status === ORDER_STATUS.AWAITING_FUNDING;

  const balance = toBigIntSafe(tokenBalance);
  const allowance = toBigIntSafe(tokenAllowance);
  const insufficientBalance = isUnfundedEmployer && balance < totalAmount;
  const needsApproval = isUnfundedEmployer && allowance < totalAmount;

  const claimableUnits = roles.isEmployer
    ? toBigIntSafe(order.employerClaimable)
    : roles.isFreelancer
      ? toBigIntSafe(order.freelancerClaimable)
      : 0n;

  return {
    canApproveToken: isUnfundedEmployer && !fundingExpired && needsApproval,
    canFund: isUnfundedEmployer && !fundingExpired && !insufficientBalance && !needsApproval,
    canCancel: isUnfundedEmployer,
    canWithdraw: roles.isParty && claimableUnits > 0n,
    fundingExpired,
    needsApproval,
    insufficientBalance,
    claimableUnits,
  };
}

/**
 * Exact contract boundary checks matching Escrow.sol & DisputeResolution.sol.
 */
export function getMilestoneActions(order, milestone, disputeCase, account, chainNowSeconds) {
  if (!order || !milestone || !account) {
    return {
      canSubmit: false,
      canApprove: false,
      canRaiseDispute: false,
      canRefundOverdue: false,
      canClaimReviewTimeout: false,
      canAddEvidence: false,
      canRule: false,
    };
  }

  const roles = getUserOrderRoles(order, account);
  const orderActive = Number(order.status) === ORDER_STATUS.ACTIVE;
  const mStatus = Number(milestone.status);
  const now = Number(chainNowSeconds || 0);
  const dueAt = Number(milestone.dueAt || 0);
  const reviewEnd = Number(milestone.reviewEnd || 0);

  const caseOpen = disputeCase && Number(disputeCase.status) === CASE_STATUS.OPEN;
  const arbInfo = getEligibleArbitrator(disputeCase, now);

  return {
    canSubmit:
      orderActive && roles.isFreelancer && mStatus === MILESTONE_STATUS.PENDING && now < dueAt,
    canRefundOverdue:
      orderActive &&
      roles.isEmployer &&
      mStatus === MILESTONE_STATUS.PENDING &&
      dueAt > 0 &&
      now >= dueAt,
    canApprove:
      orderActive &&
      roles.isEmployer &&
      mStatus === MILESTONE_STATUS.SUBMITTED &&
      now < reviewEnd,
    canClaimReviewTimeout:
      orderActive &&
      roles.isFreelancer &&
      mStatus === MILESTONE_STATUS.SUBMITTED &&
      reviewEnd > 0 &&
      now >= reviewEnd,
    canRaiseDispute:
      orderActive &&
      roles.isParty &&
      mStatus === MILESTONE_STATUS.SUBMITTED &&
      now < reviewEnd,
    canAddEvidence: Boolean(caseOpen && roles.isParty),
    canRule: Boolean(caseOpen && sameAddress(account, arbInfo.activeArbitrator)),
  };
}

export function filterOrdersByRole(orders, account, roleFilter) {
  if (!Array.isArray(orders)) return [];
  if (roleFilter === 'all') return orders;
  if (!account) return [];

  if (roleFilter === 'employer') {
    return orders.filter((o) => sameAddress(o.employer, account));
  }
  if (roleFilter === 'freelancer') {
    return orders.filter((o) => sameAddress(o.freelancer, account));
  }
  if (roleFilter === 'arbitrator') {
    return orders.filter(
      (o) =>
        sameAddress(o.primaryArbitrator, account) ||
        (hasBackupArbitrator(o) && sameAddress(o.backupArbitrator, account)),
    );
  }
  // 'mine' — any role in the order
  return orders.filter((o) => {
    const r = getUserOrderRoles(o, account);
    return r.isParty || r.isArbitrator;
  });
}

/**
 * Computes non-double-counted financial and milestone metrics strictly from
 * the wallet-associated orders in the active data source.
 */
export function computeDashboardMetrics(orders, account) {
  const safeOrders = Array.isArray(orders) ? orders : [];
  const associated = filterOrdersByRole(safeOrders, account, 'mine');

  let activeProjectsCount = 0;
  let awaitingFundingCount = 0;
  let settledProjectsCount = 0;
  let cancelledProjectsCount = 0;

  let pendingMilestones = 0;
  let submittedMilestones = 0;
  let disputedMilestones = 0;
  let settledMilestones = 0;

  // Unallocated locked mUSDC (Active orders -> Pending/Submitted/Disputed milestones only;
  // excludes Settled milestones whose value moved to claimable/withdrawn to prevent double-counting!)
  const lockedUnallocatedList = [];
  const claimableList = [];

  for (const order of associated) {
    const status = Number(order.status);
    if (status === ORDER_STATUS.AWAITING_FUNDING) awaitingFundingCount += 1;
    else if (status === ORDER_STATUS.ACTIVE) activeProjectsCount += 1;
    else if (status === ORDER_STATUS.SETTLED) settledProjectsCount += 1;
    else if (status === ORDER_STATUS.CANCELLED) cancelledProjectsCount += 1;

    const roles = getUserOrderRoles(order, account);
    if (roles.isEmployer) {
      claimableList.push(order.employerClaimable);
    } else if (roles.isFreelancer) {
      claimableList.push(order.freelancerClaimable);
    }

    const milestones = Array.isArray(order.milestones) ? order.milestones : [];
    for (const m of milestones) {
      const ms = Number(m.status);
      if (ms === MILESTONE_STATUS.PENDING) {
        pendingMilestones += 1;
        if (status === ORDER_STATUS.ACTIVE) lockedUnallocatedList.push(m.amount);
      } else if (ms === MILESTONE_STATUS.SUBMITTED) {
        submittedMilestones += 1;
        if (status === ORDER_STATUS.ACTIVE) lockedUnallocatedList.push(m.amount);
      } else if (ms === MILESTONE_STATUS.DISPUTED) {
        disputedMilestones += 1;
        if (status === ORDER_STATUS.ACTIVE) lockedUnallocatedList.push(m.amount);
      } else if (ms === MILESTONE_STATUS.SETTLED) {
        settledMilestones += 1;
      }
    }
  }

  return {
    scopeOrders: associated,
    totalInScope: associated.length,
    totalLoaded: safeOrders.length,
    activeProjectsCount,
    awaitingFundingCount,
    settledProjectsCount,
    cancelledProjectsCount,
    pendingMilestones,
    submittedMilestones,
    disputedMilestones,
    settledMilestones,
    lockedMilestoneUnits: sumBigInts(lockedUnallocatedList),
    claimableUnits: sumBigInts(claimableList),
  };
}
