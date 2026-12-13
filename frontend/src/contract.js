import { ethers } from 'ethers';

export const TOKEN_DECIMALS = 6;
export const ORDER_STATUS = ['AwaitingFunding', 'Active', 'Settled', 'Cancelled'];
export const MILESTONE_STATUS = ['Planned', 'Pending', 'Submitted', 'Disputed', 'Settled'];
export const CASE_STATUS = ['None', 'Open', 'Closed'];

function parseChainId(value) {
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

const rawChainId = import.meta.env.VITE_CHAIN_ID || '31337';

export const config = {
  apiBase: (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/+$/, ''),
  chainIdText: rawChainId,
  chainId: parseChainId(rawChainId),
  escrow: import.meta.env.VITE_ESCROW_ADDRESS || '',
  dispute: import.meta.env.VITE_DISPUTE_ADDRESS || '',
  token: import.meta.env.VITE_TOKEN_ADDRESS || ''
};

const ORDER_INPUT =
  'tuple(address freelancer,address primaryArbitrator,address backupArbitrator,bytes32 termsHash,uint256 reviewWindow,uint256 arbitrationWindow,uint256 totalAmount,tuple(uint256 amount,uint256 dueAt)[] milestones)';
const ORDER =
  'tuple(address employer,address freelancer,address primaryArbitrator,address backupArbitrator,bytes32 termsHash,uint256 reviewWindow,uint256 arbitrationWindow,uint256 totalAmount,uint256 milestoneCount,uint256 settledCount,uint8 status)';
const MILESTONE =
  'tuple(uint256 amount,uint256 dueAt,bytes32 deliveryHash,uint256 reviewEnd,uint256 toFreelancer,uint256 toEmployer,uint8 status)';
const CASE =
  'tuple(address employer,address freelancer,address primaryArbitrator,address backupArbitrator,address opener,bytes32 reasonHash,uint256 amount,uint256 arbitrationWindow,uint256 switchAt,uint256 toFreelancer,uint256 toEmployer,uint8 status)';

// Custom errors of all three contracts. Token and callback errors bubble up,
// so every contract instance knows every error and can decode any revert.
export const errorFragments = [
  'error AlreadyBound()',
  'error DeadlinePassed()',
  'error EmptyHash()',
  'error FundingMismatch()',
  'error InvalidAmount()',
  'error InvalidDeadline()',
  'error InvalidMilestoneCount()',
  'error InvalidMilestoneStatus()',
  'error InvalidOrderStatus()',
  'error InvalidResolver()',
  'error InvalidRoles()',
  'error InvalidSplit()',
  'error InvalidToken()',
  'error InvalidWindow()',
  'error NothingToWithdraw()',
  'error ReentrancyGuardReentrantCall()',
  'error ResolverNotBound()',
  'error SafeERC20FailedOperation(address token)',
  'error TooEarly()',
  'error TotalMismatch()',
  'error Unauthorized()',
  'error UnknownMilestone()',
  'error UnknownOrder()',
  'error CaseAlreadyExists()',
  'error CaseNotOpen()',
  'error DuplicateEvidence()',
  'error InvalidEscrow()',
  'error ERC20InsufficientAllowance(address spender,uint256 allowance,uint256 needed)',
  'error ERC20InsufficientBalance(address sender,uint256 balance,uint256 needed)',
  'error ERC20InvalidApprover(address approver)',
  'error ERC20InvalidReceiver(address receiver)',
  'error ERC20InvalidSender(address sender)',
  'error ERC20InvalidSpender(address spender)',
  'error FaucetLimitExceeded()'
];

export const escrowAbi = [
  'function MAX_WINDOW() view returns (uint256)',
  'function token() view returns (address)',
  'function resolver() view returns (address)',
  'function nextOrderId() view returns (uint256)',
  `function createOrder(${ORDER_INPUT} input) returns (uint256 orderId)`,
  'function fund(uint256 orderId)',
  'function cancelOrder(uint256 orderId)',
  'function submit(uint256 orderId,uint256 i,bytes32 deliveryHash)',
  'function approveMilestone(uint256 orderId,uint256 i)',
  'function raiseDispute(uint256 orderId,uint256 i,bytes32 reasonHash)',
  'function refundOverdue(uint256 orderId,uint256 i)',
  'function claimReviewTimeout(uint256 orderId,uint256 i)',
  'function withdraw(uint256 orderId)',
  'function claimableOf(uint256 orderId,address account) view returns (uint256)',
  `function getOrder(uint256 orderId) view returns (${ORDER})`,
  `function getMilestone(uint256 orderId,uint256 i) view returns (${MILESTONE})`,
  `function getOrderWithMilestones(uint256 orderId) view returns (${ORDER} order,${MILESTONE}[] milestones)`,
  'event OrderCreated(uint256 indexed orderId,address indexed employer,address indexed freelancer,address primaryArbitrator,address backupArbitrator,bytes32 termsHash,uint256 reviewWindow,uint256 arbitrationWindow,uint256 totalAmount,uint256 milestoneCount)',
  'event MilestonePlanned(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,uint256 dueAt)',
  'event Funded(uint256 indexed orderId,uint256 amount)',
  'event OrderCancelled(uint256 indexed orderId)',
  'event Submitted(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,bytes32 deliveryHash,uint256 reviewEnd)',
  'event DisputeRaised(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,address indexed opener,bytes32 reasonHash)',
  'event Allocated(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,uint256 toFreelancer,uint256 toEmployer,uint8 kind)',
  'event OrderSettled(uint256 indexed orderId)',
  'event Withdrawn(uint256 indexed orderId,address indexed account,uint256 amount)',
  'event ResolverBound(uint256 indexed orderId,address indexed resolver)',
  ...errorFragments
];

export const disputeAbi = [
  'function escrow() view returns (address)',
  `function getCase(uint256 orderId,uint256 i) view returns (${CASE})`,
  'function addEvidence(uint256 orderId,uint256 i,bytes32 digest)',
  'function rule(uint256 orderId,uint256 i,uint256 toFreelancer,uint256 toEmployer)',
  'event CaseOpened(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,address indexed opener,bytes32 reasonHash,uint256 switchAt)',
  'event EvidenceAdded(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,address indexed author,bytes32 digest)',
  'event CaseClosed(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,address indexed arbitrator,uint256 toFreelancer,uint256 toEmployer)',
  ...errorFragments
];

export const tokenAbi = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() pure returns (uint8)',
  'function FAUCET_LIMIT() view returns (uint256)',
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner,address spender) view returns (uint256)',
  'function approve(address spender,uint256 value) returns (bool)',
  'function faucet(uint256 amount)',
  'event Transfer(address indexed from,address indexed to,uint256 value)',
  'event Approval(address indexed owner,address indexed spender,uint256 value)',
  ...errorFragments
];

const errorsInterface = new ethers.Interface(errorFragments);

export function units(value) {
  return ethers.parseUnits(String(value).trim(), TOKEN_DECIMALS);
}

export function fmt(value) {
  if (value === null || value === undefined) return '—';
  const text = ethers.formatUnits(value, TOKEN_DECIMALS);
  return text.endsWith('.0') ? text.slice(0, -2) : text;
}

// Off-chain text is hashed in the browser; only the bytes32 digest goes on chain.
export function hashText(text) {
  return ethers.id(text);
}

export function sameAddress(a, b) {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}

export function shortAddress(address) {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '';
}

function requireAddress(name, value) {
  if (!value || !ethers.isAddress(value)) {
    throw new Error(`${name} is missing or not a valid address. Set it in frontend/.env and restart Vite.`);
  }
  const address = ethers.getAddress(value);
  if (address === ethers.ZeroAddress) {
    throw new Error(`${name} is the zero address. Set the deployed address in frontend/.env and restart Vite.`);
  }
  return address;
}

export async function getContracts({ requestAccounts = false } = {}) {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('MetaMask not detected. Install MetaMask (or another injected wallet) and reload the page.');
  }
  if (config.chainId === null) {
    throw new Error(`VITE_CHAIN_ID "${config.chainIdText}" is not a valid integer.`);
  }
  const addresses = {
    escrow: requireAddress('VITE_ESCROW_ADDRESS', config.escrow),
    dispute: requireAddress('VITE_DISPUTE_ADDRESS', config.dispute),
    token: requireAddress('VITE_TOKEN_ADDRESS', config.token)
  };

  const provider = new ethers.BrowserProvider(window.ethereum);
  if (requestAccounts) await provider.send('eth_requestAccounts', []);

  const network = await provider.getNetwork();
  if (network.chainId !== config.chainId) {
    throw new Error(
      `Wrong network: MetaMask is on chain ${network.chainId}, but this app expects chain ${config.chainId}. Switch networks in MetaMask and reconnect.`
    );
  }

  const labels = { escrow: 'Escrow', dispute: 'DisputeResolution', token: 'MockUSDC' };
  const keys = ['escrow', 'dispute', 'token'];
  const codes = await Promise.all(keys.map((key) => provider.getCode(addresses[key])));
  keys.forEach((key, index) => {
    if (!codes[index] || codes[index] === '0x') {
      throw new Error(
        `No contract code for ${labels[key]} at ${addresses[key]} on chain ${config.chainId}. Redeploy (or restart the node) and update frontend/.env.`
      );
    }
  });

  const signer = await provider.getSigner();
  const escrow = new ethers.Contract(addresses.escrow, escrowAbi, signer);
  const dispute = new ethers.Contract(addresses.dispute, disputeAbi, signer);
  const token = new ethers.Contract(addresses.token, tokenAbi, signer);

  let bound;
  try {
    bound = await Promise.all([escrow.token(), escrow.resolver(), dispute.escrow()]);
  } catch (e) {
    throw new Error(`Configured addresses do not look like the TrustMilestone contracts: ${errorText(e)}`);
  }
  const [boundToken, boundResolver, drEscrow] = bound;
  if (!sameAddress(boundToken, addresses.token)) {
    throw new Error(`Deployment mismatch: Escrow.token() is ${boundToken} but VITE_TOKEN_ADDRESS is ${addresses.token}.`);
  }
  if (boundResolver === ethers.ZeroAddress) {
    throw new Error('Escrow has no resolver bound yet (bindResolver was not called). Finish the deployment first.');
  }
  if (!sameAddress(boundResolver, addresses.dispute)) {
    throw new Error(`Deployment mismatch: Escrow.resolver() is ${boundResolver} but VITE_DISPUTE_ADDRESS is ${addresses.dispute}.`);
  }
  if (!sameAddress(drEscrow, addresses.escrow)) {
    throw new Error(`Deployment mismatch: DisputeResolution.escrow() is ${drEscrow} but VITE_ESCROW_ADDRESS is ${addresses.escrow}.`);
  }

  return { provider, signer, escrow, dispute, token, addresses };
}

const ERROR_HINTS = {
  Unauthorized: 'the connected account is not allowed to perform this action',
  TooEarly: 'it is too early for this action',
  DeadlinePassed: 'the deadline for this action has passed',
  InvalidMilestoneStatus: 'the milestone is not in the required status (refresh and check)',
  InvalidOrderStatus: 'the order is not in the required status (refresh and check)',
  InvalidSplit: 'toFreelancer + toEmployer must equal the milestone amount',
  NothingToWithdraw: 'there is nothing to withdraw for this account',
  InvalidRoles: 'employer, freelancer and arbitrators must be distinct non-zero addresses',
  TotalMismatch: 'milestone amounts must add up to the total',
  InvalidDeadline: 'every milestone due date must be in the future',
  InvalidWindow: 'review and arbitration windows must be between 1 second and 365 days',
  InvalidMilestoneCount: 'an order needs 1 to 10 milestones',
  InvalidAmount: 'amounts must be positive',
  EmptyHash: 'the hash must be non-zero',
  ResolverNotBound: 'the escrow has no dispute resolver bound',
  UnknownOrder: 'the order does not exist',
  UnknownMilestone: 'the milestone does not exist',
  FundingMismatch: 'the escrow did not receive the exact total',
  CaseAlreadyExists: 'a case already exists for this milestone',
  CaseNotOpen: 'the dispute case is not open',
  DuplicateEvidence: 'this evidence digest was already recorded for the case',
  FaucetLimitExceeded: 'the faucet gives at most 10,000 per call',
  ERC20InsufficientAllowance: 'token allowance is too low — approve first',
  ERC20InsufficientBalance: 'not enough MockUSDC — use the faucet first'
};

function findRevertData(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 5) return null;
  const data = value.data;
  if (typeof data === 'string' && /^0x[0-9a-fA-F]{8}/.test(data)) return data;
  for (const key of ['data', 'error', 'info', 'cause']) {
    const found = findRevertData(value[key], depth + 1);
    if (found) return found;
  }
  return null;
}

export function errorText(e) {
  if (!e) return 'Unknown error.';
  if (e.code === 'ACTION_REJECTED' || e.info?.error?.code === 4001 || e.error?.code === 4001) {
    return 'Request rejected in the wallet.';
  }
  let revert = e.revert;
  if (!revert?.name) {
    const data = findRevertData(e);
    if (data) {
      try {
        const parsed = errorsInterface.parseError(data);
        if (parsed) revert = { name: parsed.name, signature: parsed.signature };
      } catch {
        // not a known custom error
      }
    }
  }
  if (revert?.name) {
    const hint = ERROR_HINTS[revert.name];
    return `Transaction reverted: ${revert.name}${hint ? ` — ${hint}` : ''}.`;
  }
  if (e.reason) return `Transaction reverted: ${e.reason}`;
  return e.shortMessage || e.message || String(e);
}
