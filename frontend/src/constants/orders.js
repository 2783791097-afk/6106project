export const TOKEN_DECIMALS = 6;
export const TOKEN_SYMBOL = 'mUSDC';
export const TOKEN_NAME = 'MockUSDC';
export const FAUCET_LIMIT_UNITS = 10_000_000_000n; // 10,000 mUSDC (6 decimals)
export const MAX_MILESTONES = 10;
export const MAX_WINDOW_SECONDS = 31_536_000; // 365 days
export const DAY_SECONDS = 86_400;
export const RECENT_ORDERS_LIMIT = 100;

// IEscrow.OrderStatus
export const ORDER_STATUS = Object.freeze({
  AWAITING_FUNDING: 0,
  ACTIVE: 1,
  SETTLED: 2,
  CANCELLED: 3,
});

export const ORDER_STATUS_META = Object.freeze({
  [ORDER_STATUS.AWAITING_FUNDING]: {
    code: 0,
    key: 'awaiting_funding',
    label: 'Awaiting Funding',
    description: 'Order created on-chain. Employer must approve MockUSDC and fund before the earliest milestone deadline.',
    tone: 'warning',
    isActive: true,
    isTerminal: false,
  },
  [ORDER_STATUS.ACTIVE]: {
    code: 1,
    key: 'active',
    label: 'Active',
    description: 'Funded with MockUSDC. Individual milestones are active for delivery, review, or dispute settlement.',
    tone: 'info',
    isActive: true,
    isTerminal: false,
  },
  [ORDER_STATUS.SETTLED]: {
    code: 2,
    key: 'settled',
    label: 'Settled',
    description: 'All milestones have been allocated. Parties can withdraw any remaining claimable credits.',
    tone: 'success',
    isActive: false,
    isTerminal: true,
  },
  [ORDER_STATUS.CANCELLED]: {
    code: 3,
    key: 'cancelled',
    label: 'Cancelled',
    description: 'Unfunded order cancelled by the employer. Planned milestones remain inactive.',
    tone: 'neutral',
    isActive: false,
    isTerminal: true,
  },
});

export const ORDER_STATUS_LIST = [
  ORDER_STATUS_META[ORDER_STATUS.AWAITING_FUNDING],
  ORDER_STATUS_META[ORDER_STATUS.ACTIVE],
  ORDER_STATUS_META[ORDER_STATUS.SETTLED],
  ORDER_STATUS_META[ORDER_STATUS.CANCELLED],
];

// IEscrow.MilestoneStatus
export const MILESTONE_STATUS = Object.freeze({
  PLANNED: 0,
  PENDING: 1,
  SUBMITTED: 2,
  DISPUTED: 3,
  SETTLED: 4,
});

export const MILESTONE_STATUS_META = Object.freeze({
  [MILESTONE_STATUS.PLANNED]: {
    code: 0,
    label: 'Planned',
    tone: 'neutral',
  },
  [MILESTONE_STATUS.PENDING]: {
    code: 1,
    label: 'Pending',
    tone: 'info',
  },
  [MILESTONE_STATUS.SUBMITTED]: {
    code: 2,
    label: 'Submitted',
    tone: 'warning',
  },
  [MILESTONE_STATUS.DISPUTED]: {
    code: 3,
    label: 'Disputed',
    tone: 'danger',
  },
  [MILESTONE_STATUS.SETTLED]: {
    code: 4,
    label: 'Settled',
    tone: 'success',
  },
});

// IDisputeResolution.CaseStatus
export const CASE_STATUS = Object.freeze({
  NONE: 0,
  OPEN: 1,
  CLOSED: 2,
});

export const CASE_STATUS_META = Object.freeze({
  [CASE_STATUS.NONE]: { code: 0, label: 'None', tone: 'neutral' },
  [CASE_STATUS.OPEN]: { code: 1, label: 'Open', tone: 'danger' },
  [CASE_STATUS.CLOSED]: { code: 2, label: 'Closed', tone: 'success' },
});

export const TX_STATE = Object.freeze({
  IDLE: 'idle',
  VALIDATING: 'validating',
  AWAITING_WALLET: 'awaiting_wallet',
  SUBMITTED: 'submitted',
  CONFIRMING: 'confirming',
  CONFIRMED_ON_CHAIN: 'confirmed_on_chain',
  SYNCHRONIZING_BACKEND: 'synchronizing_backend',
  COMPLETED: 'completed',
  FAILED: 'failed',
  USER_REJECTED: 'user_rejected',
});

export const TX_STATE_LABELS = Object.freeze({
  [TX_STATE.IDLE]: 'Idle',
  [TX_STATE.VALIDATING]: 'Preparing & Validating',
  [TX_STATE.AWAITING_WALLET]: 'Awaiting Wallet Confirmation',
  [TX_STATE.SUBMITTED]: 'Submitted',
  [TX_STATE.CONFIRMING]: 'Confirming',
  [TX_STATE.CONFIRMED_ON_CHAIN]: 'Confirmed On-Chain',
  [TX_STATE.SYNCHRONIZING_BACKEND]: 'Synchronizing Backend',
  [TX_STATE.COMPLETED]: 'Completed',
  [TX_STATE.FAILED]: 'Failed',
  [TX_STATE.USER_REJECTED]: 'Rejected',
});
