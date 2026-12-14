import { ethers } from 'ethers';
import {
  CASE_STATUS,
  FAUCET_LIMIT_UNITS,
  MILESTONE_STATUS,
  ORDER_STATUS,
} from '../constants/orders.js';
import {
  createInitialDemoState,
  DEMO_IDENTITIES,
  DEMO_STORAGE_KEY,
} from '../mocks/demoData.js';
import { toBigIntSafe } from '../utils/format.js';
import {
  getMilestoneActions,
  getOrderLevelActions,
  sameAddress,
} from '../utils/permissions.js';
import {
  validateOrderRoles,
  validateSplitAllocation,
  validateWindowSeconds,
} from '../utils/validation.js';

export function getDemoIdentityById(identityId) {
  return DEMO_IDENTITIES.find((item) => item.id === identityId) || DEMO_IDENTITIES[0];
}

export function loadDemoState(
  storage = typeof window !== 'undefined' ? window.localStorage : null,
) {
  if (!storage) return createInitialDemoState();
  try {
    const raw = storage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return createInitialDemoState();
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      parsed.version !== 2 ||
      !Array.isArray(parsed.orders) ||
      typeof parsed.nextOrderId !== 'number' ||
      !parsed.tokenBalances ||
      !parsed.tokenAllowances
    ) {
      return createInitialDemoState();
    }
    return parsed;
  } catch {
    return createInitialDemoState();
  }
}

export function saveDemoState(
  state,
  storage = typeof window !== 'undefined' ? window.localStorage : null,
) {
  if (!storage) return;
  try {
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetDemoState(
  storage = typeof window !== 'undefined' ? window.localStorage : null,
  nowSeconds = Math.floor(Date.now() / 1000),
) {
  const fresh = createInitialDemoState(nowSeconds);
  saveDemoState(fresh, storage);
  return fresh;
}

export function getDemoTokenBalance(state, address) {
  if (!state?.tokenBalances || !address) return '0';
  return state.tokenBalances[address.toLowerCase()] || '0';
}

export function getDemoTokenAllowance(state, address) {
  if (!state?.tokenAllowances || !address) return '0';
  return state.tokenAllowances[address.toLowerCase()] || '0';
}

function makeSimRef(seq) {
  return `DEMO-SIM-${String(seq).padStart(4, '0')}`;
}

export function switchDemoIdentity(state, identityId) {
  const valid = getDemoIdentityById(identityId);
  return { ...state, activeIdentityId: valid.id };
}

export function runDemoAction(state, action, params = {}, nowSeconds = Math.floor(Date.now() / 1000)) {
  const actor = getDemoIdentityById(state.activeIdentityId);
  const addrKey = actor.address.toLowerCase();
  const now = Number(nowSeconds);
  const simRef = makeSimRef(state.simSequence || 1);
  const nextSeq = (state.simSequence || 1) + 1;

  if (action === 'faucet') {
    const amount = toBigIntSafe(params.amountUnits);
    if (amount <= 0n || amount > FAUCET_LIMIT_UNITS) {
      throw new Error('Faucet amount must be between 0.000001 and 10,000 mUSDC.');
    }
    const prevBal = toBigIntSafe(getDemoTokenBalance(state, actor.address));
    const nextState = {
      ...state,
      simSequence: nextSeq,
      tokenBalances: {
        ...state.tokenBalances,
        [addrKey]: (prevBal + amount).toString(),
      },
    };
    return { state: nextState, orderId: null, simRef };
  }

  if (action === 'approve') {
    const amount = toBigIntSafe(params.amountUnits);
    if (amount <= 0n) {
      throw new Error('Approval amount must be strictly greater than 0.');
    }
    const nextState = {
      ...state,
      simSequence: nextSeq,
      tokenAllowances: {
        ...state.tokenAllowances,
        [addrKey]: amount.toString(),
      },
    };
    return { state: nextState, orderId: params.orderId ? String(params.orderId) : null, simRef };
  }

  if (action === 'createOrder') {
    const rolesCheck = validateOrderRoles({
      employer: actor.address,
      freelancer: params.freelancer,
      primaryArbitrator: params.primaryArbitrator,
      backupArbitrator: params.backupArbitrator,
    });
    if (!rolesCheck.valid) {
      throw new Error(Object.values(rolesCheck.errors)[0]);
    }

    const revCheck = validateWindowSeconds(params.reviewWindow, 'Review window');
    if (!revCheck.valid) throw new Error(revCheck.error);
    const arbCheck = validateWindowSeconds(params.arbitrationWindow, 'Arbitration window');
    if (!arbCheck.valid) throw new Error(arbCheck.error);
    if (!params.termsHash || params.termsHash === ethers.ZeroHash) {
      throw new Error('Terms hash must be a non-zero bytes32 digest.');
    }
    if (!Array.isArray(params.milestones) || params.milestones.length < 1 || params.milestones.length > 10) {
      throw new Error('An order must contain between 1 and 10 milestones.');
    }

    let sum = 0n;
    const builtMilestones = params.milestones.map((m, idx) => {
      const amt = toBigIntSafe(m.amount);
      const due = Number(m.dueAt);
      if (amt <= 0n) throw new Error(`Milestone #${idx + 1} amount must be positive.`);
      if (!Number.isFinite(due) || due <= now) {
        throw new Error(`Milestone #${idx + 1} deadline must be in the future.`);
      }
      sum += amt;
      return {
        idx,
        amount: amt.toString(),
        dueAt: due,
        deliveryHash: ethers.ZeroHash,
        reviewEnd: 0,
        toFreelancer: '0',
        toEmployer: '0',
        status: MILESTONE_STATUS.PLANNED,
        disputeCase: null,
      };
    });

    const declaredTotal = toBigIntSafe(params.totalAmount);
    if (sum !== declaredTotal) {
      throw new Error('Milestone amounts must sum exactly to totalAmount.');
    }

    const newId = String(state.nextOrderId);
    const newOrder = {
      id: newId,
      employer: actor.address,
      freelancer: rolesCheck.normalized.freelancer,
      primaryArbitrator: rolesCheck.normalized.primaryArbitrator,
      backupArbitrator: rolesCheck.normalized.backupArbitrator,
      termsHash: params.termsHash,
      termsLabel: params.termsLabel || '',
      reviewWindow: Number(revCheck.seconds),
      arbitrationWindow: Number(arbCheck.seconds),
      totalAmount: sum.toString(),
      milestoneCount: builtMilestones.length,
      settledCount: 0,
      status: ORDER_STATUS.AWAITING_FUNDING,
      employerClaimable: '0',
      freelancerClaimable: '0',
      milestones: builtMilestones,
      source: 'demo',
    };

    const nextState = {
      ...state,
      nextOrderId: state.nextOrderId + 1,
      simSequence: nextSeq,
      orders: [newOrder, ...state.orders],
    };
    return { state: nextState, order: newOrder, orderId: newId, simRef };
  }

  // Order-targeted operations
  const targetId = String(params.orderId ?? '');
  const order = state.orders.find((o) => o.id === targetId);
  if (!order) throw new Error(`Order #${targetId} was not found.`);

  const curBal = toBigIntSafe(getDemoTokenBalance(state, actor.address));
  const curAllow = toBigIntSafe(getDemoTokenAllowance(state, actor.address));
  const orderActions = getOrderLevelActions(order, actor.address, {
    tokenBalance: curBal,
    tokenAllowance: curAllow,
    chainNow: now,
  });

  if (action === 'cancelOrder') {
    if (!orderActions.canCancel) {
      throw new Error('Only the employer can cancel an order while Awaiting Funding.');
    }
    const updated = { ...order, status: ORDER_STATUS.CANCELLED };
    return {
      state: {
        ...state,
        simSequence: nextSeq,
        orders: state.orders.map((o) => (o.id === order.id ? updated : o)),
      },
      order: updated,
      orderId: order.id,
      simRef,
    };
  }

  if (action === 'fund') {
    if (!orderActions.canFund) {
      if (orderActions.fundingExpired) throw new Error('DeadlinePassed: a milestone due date has already passed.');
      if (orderActions.insufficientBalance) throw new Error('ERC20InsufficientBalance: mint MockUSDC from the faucet first.');
      if (orderActions.needsApproval) throw new Error('ERC20InsufficientAllowance: approve the exact MockUSDC total first.');
      throw new Error('Only the employer can fund an unfunded order.');
    }
    const total = toBigIntSafe(order.totalAmount);
    const updated = {
      ...order,
      status: ORDER_STATUS.ACTIVE,
      milestones: order.milestones.map((m) => ({ ...m, status: MILESTONE_STATUS.PENDING })),
    };
    return {
      state: {
        ...state,
        simSequence: nextSeq,
        tokenBalances: {
          ...state.tokenBalances,
          [addrKey]: (curBal - total).toString(),
        },
        tokenAllowances: {
          ...state.tokenAllowances,
          [addrKey]: (curAllow - total).toString(),
        },
        orders: state.orders.map((o) => (o.id === order.id ? updated : o)),
      },
      order: updated,
      orderId: order.id,
      simRef,
    };
  }

  if (action === 'withdraw') {
    if (!orderActions.canWithdraw) {
      throw new Error('NothingToWithdraw: no claimable MockUSDC balance for this account.');
    }
    const isEmployer = sameAddress(actor.address, order.employer);
    const credit = orderActions.claimableUnits;
    const updated = {
      ...order,
      employerClaimable: isEmployer ? '0' : order.employerClaimable,
      freelancerClaimable: isEmployer ? order.freelancerClaimable : '0',
    };
    return {
      state: {
        ...state,
        simSequence: nextSeq,
        tokenBalances: {
          ...state.tokenBalances,
          [addrKey]: (curBal + credit).toString(),
        },
        orders: state.orders.map((o) => (o.id === order.id ? updated : o)),
      },
      order: updated,
      orderId: order.id,
      simRef,
    };
  }

  // Milestone-targeted actions
  const idx = Number(params.milestoneIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= order.milestones.length) {
    throw new Error('UnknownMilestone: invalid milestone index.');
  }
  const m = order.milestones[idx];
  const mActions = getMilestoneActions(order, m, m.disputeCase, actor.address, now);

  const allocateMilestone = (toFreelancerUnits, toEmployerUnits, closedCase = null) => {
    const newSettled = order.settledCount + 1;
    const nextOrderStatus =
      newSettled === order.milestoneCount ? ORDER_STATUS.SETTLED : order.status;
    const nextFreeCredit = toBigIntSafe(order.freelancerClaimable) + toFreelancerUnits;
    const nextEmpCredit = toBigIntSafe(order.employerClaimable) + toEmployerUnits;

    const updatedMilestone = {
      ...m,
      status: MILESTONE_STATUS.SETTLED,
      toFreelancer: toFreelancerUnits.toString(),
      toEmployer: toEmployerUnits.toString(),
      disputeCase: closedCase !== null ? closedCase : m.disputeCase,
    };

    const updatedOrder = {
      ...order,
      settledCount: newSettled,
      status: nextOrderStatus,
      freelancerClaimable: nextFreeCredit.toString(),
      employerClaimable: nextEmpCredit.toString(),
      milestones: order.milestones.map((item, i) => (i === idx ? updatedMilestone : item)),
    };

    return {
      state: {
        ...state,
        simSequence: nextSeq,
        orders: state.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
      },
      order: updatedOrder,
      orderId: order.id,
      simRef,
    };
  };

  if (action === 'submit') {
    if (!mActions.canSubmit) {
      throw new Error('Only the freelancer can submit a Pending milestone before its due date.');
    }
    if (!params.deliveryHash || params.deliveryHash === ethers.ZeroHash) {
      throw new Error('EmptyHash: delivery hash must be non-zero.');
    }
    const updatedMilestone = {
      ...m,
      status: MILESTONE_STATUS.SUBMITTED,
      deliveryHash: params.deliveryHash,
      reviewEnd: now + order.reviewWindow,
    };
    const updatedOrder = {
      ...order,
      milestones: order.milestones.map((item, i) => (i === idx ? updatedMilestone : item)),
    };
    return {
      state: {
        ...state,
        simSequence: nextSeq,
        orders: state.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
      },
      order: updatedOrder,
      orderId: order.id,
      simRef,
    };
  }

  if (action === 'approveMilestone') {
    if (!mActions.canApprove) {
      throw new Error('Only the employer can approve a Submitted milestone before reviewEnd.');
    }
    return allocateMilestone(toBigIntSafe(m.amount), 0n);
  }

  if (action === 'claimReviewTimeout') {
    if (!mActions.canClaimReviewTimeout) {
      throw new Error('Only the freelancer can claim review timeout once reviewEnd has elapsed.');
    }
    return allocateMilestone(toBigIntSafe(m.amount), 0n);
  }

  if (action === 'refundOverdue') {
    if (!mActions.canRefundOverdue) {
      throw new Error('Only the employer can refund an overdue Pending milestone.');
    }
    return allocateMilestone(0n, toBigIntSafe(m.amount));
  }

  if (action === 'raiseDispute') {
    if (!mActions.canRaiseDispute) {
      throw new Error('Only employer or freelancer can raise a dispute on a Submitted milestone before reviewEnd.');
    }
    if (!params.reasonHash || params.reasonHash === ethers.ZeroHash) {
      throw new Error('EmptyHash: dispute reason hash must be non-zero.');
    }
    const newCase = {
      orderId: order.id,
      milestoneIndex: idx,
      employer: order.employer,
      freelancer: order.freelancer,
      primaryArbitrator: order.primaryArbitrator,
      backupArbitrator: order.backupArbitrator,
      opener: actor.address,
      reasonHash: params.reasonHash,
      amount: m.amount,
      arbitrationWindow: order.arbitrationWindow,
      switchAt: now + order.arbitrationWindow,
      toFreelancer: '0',
      toEmployer: '0',
      status: CASE_STATUS.OPEN,
      evidence: [],
    };
    const updatedMilestone = {
      ...m,
      status: MILESTONE_STATUS.DISPUTED,
      disputeCase: newCase,
    };
    const updatedOrder = {
      ...order,
      milestones: order.milestones.map((item, i) => (i === idx ? updatedMilestone : item)),
    };
    return {
      state: {
        ...state,
        simSequence: nextSeq,
        orders: state.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
      },
      order: updatedOrder,
      orderId: order.id,
      simRef,
    };
  }

  if (action === 'addEvidence') {
    if (!mActions.canAddEvidence) {
      throw new Error('Only employer or freelancer can add evidence to an open dispute.');
    }
    if (!params.digest || params.digest === ethers.ZeroHash) {
      throw new Error('EmptyHash: evidence digest must be non-zero.');
    }
    const existing = Array.isArray(m.disputeCase?.evidence) ? m.disputeCase.evidence : [];
    if (existing.some((e) => e.digest.toLowerCase() === params.digest.toLowerCase())) {
      throw new Error('DuplicateEvidence: this evidence digest was already submitted.');
    }
    const updatedCase = {
      ...m.disputeCase,
      evidence: [...existing, { author: actor.address, digest: params.digest }],
    };
    const updatedMilestone = { ...m, disputeCase: updatedCase };
    const updatedOrder = {
      ...order,
      milestones: order.milestones.map((item, i) => (i === idx ? updatedMilestone : item)),
    };
    return {
      state: {
        ...state,
        simSequence: nextSeq,
        orders: state.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
      },
      order: updatedOrder,
      orderId: order.id,
      simRef,
    };
  }

  if (action === 'rule') {
    if (!mActions.canRule) {
      throw new Error('Unauthorized: connected identity is not the currently eligible arbitrator.');
    }
    const toFree = toBigIntSafe(params.toFreelancerUnits);
    const toEmp = toBigIntSafe(params.toEmployerUnits);
    const check = validateSplitAllocation(
      ethers.formatUnits(toFree, 6),
      ethers.formatUnits(toEmp, 6),
      toBigIntSafe(m.amount),
    );
    if (!check.valid) {
      throw new Error(check.errors.split || 'InvalidSplit: shares must sum to milestone amount.');
    }
    const closedCase = {
      ...m.disputeCase,
      status: CASE_STATUS.CLOSED,
      toFreelancer: toFree.toString(),
      toEmployer: toEmp.toString(),
    };
    return allocateMilestone(toFree, toEmp, closedCase);
  }

  throw new Error(`Unsupported demo action: ${action}`);
}
