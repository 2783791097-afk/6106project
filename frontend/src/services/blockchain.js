import { ethers } from 'ethers';
import {
  getNetworkMeta,
  getRuntimeConfig,
  isAllowedLiveChainId,
  isMainnetChainId,
  parseChainId,
} from '../constants/networks.js';
import {
  CASE_STATUS,
  FAUCET_LIMIT_UNITS,
  MILESTONE_STATUS,
  ORDER_STATUS,
  RECENT_ORDERS_LIMIT,
  TOKEN_DECIMALS,
} from '../constants/orders.js';
import {
  getMilestoneActions,
  getOrderLevelActions,
  sameAddress,
} from '../utils/permissions.js';
import {
  validateOrderId,
  validateOrderRoles,
  validateSplitAllocation,
  validateWindowSeconds,
} from '../utils/validation.js';

const ORDER_INPUT_TUPLE =
  'tuple(address freelancer,address primaryArbitrator,address backupArbitrator,bytes32 termsHash,uint256 reviewWindow,uint256 arbitrationWindow,uint256 totalAmount,tuple(uint256 amount,uint256 dueAt)[] milestones)';
const ORDER_TUPLE =
  'tuple(address employer,address freelancer,address primaryArbitrator,address backupArbitrator,bytes32 termsHash,uint256 reviewWindow,uint256 arbitrationWindow,uint256 totalAmount,uint256 milestoneCount,uint256 settledCount,uint8 status)';
const MILESTONE_TUPLE =
  'tuple(uint256 amount,uint256 dueAt,bytes32 deliveryHash,uint256 reviewEnd,uint256 toFreelancer,uint256 toEmployer,uint8 status)';
const CASE_TUPLE =
  'tuple(address employer,address freelancer,address primaryArbitrator,address backupArbitrator,address opener,bytes32 reasonHash,uint256 amount,uint256 arbitrationWindow,uint256 switchAt,uint256 toFreelancer,uint256 toEmployer,uint8 status)';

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
  'error FaucetLimitExceeded()',
];

export const escrowAbi = [
  'function MAX_WINDOW() view returns (uint256)',
  'function token() view returns (address)',
  'function resolver() view returns (address)',
  'function nextOrderId() view returns (uint256)',
  `function createOrder(${ORDER_INPUT_TUPLE} input) returns (uint256 orderId)`,
  'function fund(uint256 orderId)',
  'function cancelOrder(uint256 orderId)',
  'function submit(uint256 orderId,uint256 i,bytes32 deliveryHash)',
  'function approveMilestone(uint256 orderId,uint256 i)',
  'function raiseDispute(uint256 orderId,uint256 i,bytes32 reasonHash)',
  'function refundOverdue(uint256 orderId,uint256 i)',
  'function claimReviewTimeout(uint256 orderId,uint256 i)',
  'function withdraw(uint256 orderId)',
  'function claimableOf(uint256 orderId,address account) view returns (uint256)',
  `function getOrder(uint256 orderId) view returns (${ORDER_TUPLE})`,
  `function getMilestone(uint256 orderId,uint256 i) view returns (${MILESTONE_TUPLE})`,
  `function getOrderWithMilestones(uint256 orderId) view returns (${ORDER_TUPLE} order,${MILESTONE_TUPLE}[] milestones)`,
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
  ...errorFragments,
];

export const disputeAbi = [
  'function escrow() view returns (address)',
  `function getCase(uint256 orderId,uint256 i) view returns (${CASE_TUPLE})`,
  'function addEvidence(uint256 orderId,uint256 i,bytes32 digest)',
  'function rule(uint256 orderId,uint256 i,uint256 toFreelancer,uint256 toEmployer)',
  'event CaseOpened(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,address indexed opener,bytes32 reasonHash,uint256 switchAt)',
  'event EvidenceAdded(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,address indexed author,bytes32 digest)',
  'event CaseClosed(uint256 indexed orderId,uint256 indexed milestoneId,uint256 amount,address indexed arbitrator,uint256 toFreelancer,uint256 toEmployer)',
  ...errorFragments,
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
  ...errorFragments,
];

const errorsInterface = new ethers.Interface(errorFragments);

const CUSTOM_ERROR_HINTS = {
  Unauthorized: 'The connected account is not authorized to perform this action.',
  TooEarly: 'It is too early for this timeout or deadline action.',
  DeadlinePassed: 'The deadline for this action has already passed on-chain.',
  InvalidMilestoneStatus: 'The milestone is no longer in the required status. Refresh and check.',
  InvalidOrderStatus: 'The order is not in the required status. Refresh and check.',
  InvalidSplit: 'Freelancer share + employer share must equal the exact milestone amount.',
  NothingToWithdraw: 'There is no claimable MockUSDC balance to withdraw for this account.',
  InvalidRoles: 'Employer, freelancer, primary arbitrator, and optional backup arbitrator must be distinct addresses.',
  TotalMismatch: 'Milestone amounts must sum exactly to the order total.',
  InvalidDeadline: 'Every milestone deadline must be strictly in the future.',
  InvalidWindow: 'Review and arbitration windows must be between 1 second and 365 days.',
  InvalidMilestoneCount: 'An order must include between 1 and 10 milestones.',
  InvalidAmount: 'Amounts must be strictly positive.',
  EmptyHash: 'The bytes32 digest must be non-zero.',
  ResolverNotBound: 'The Escrow contract does not have DisputeResolution bound yet.',
  UnknownOrder: 'The requested order ID does not exist on-chain.',
  UnknownMilestone: 'The requested milestone index does not exist.',
  FundingMismatch: 'Escrow did not receive the exact required MockUSDC deposit.',
  CaseAlreadyExists: 'A dispute case already exists for this milestone.',
  CaseNotOpen: 'This dispute case is no longer open.',
  DuplicateEvidence: 'This exact evidence digest was already submitted for this case.',
  FaucetLimitExceeded: 'The MockUSDC faucet mints at most 10,000 mUSDC per call.',
  ERC20InsufficientAllowance: 'MockUSDC allowance is too low. Approve the required allowance first.',
  ERC20InsufficientBalance: 'Insufficient MockUSDC balance. Mint test tokens from the faucet first.',
};

export function extractErrorCode(error) {
  if (!error || typeof error !== 'object') return null;
  if (error.code !== undefined && error.code !== null) return error.code;
  if (error.error?.code !== undefined) return error.error.code;
  if (error.info?.error?.code !== undefined) return error.info.error.code;
  if (error.cause?.code !== undefined) return error.cause.code;
  return null;
}

export function isWalletRejectedError(error) {
  if (!error) return false;
  const code = extractErrorCode(error);
  if (code === 'ACTION_REJECTED' || code === 4001) return true;
  if (error.info?.error?.code === 4001) return true;
  const msg = String(error.shortMessage || error.message || '').toLowerCase();
  return (
    msg.includes('user rejected') ||
    msg.includes('user denied') ||
    msg.includes('rejected the request')
  );
}

export function isInsufficientGasError(error) {
  if (!error) return false;
  const code = extractErrorCode(error);
  if (code === 'INSUFFICIENT_FUNDS') return true;
  const msg = String(error.shortMessage || error.message || '').toLowerCase();
  return msg.includes('insufficient funds for gas') || msg.includes('insufficient funds for intrinsic');
}

export function isRpcUnavailableError(error) {
  if (!error) return false;
  const code = extractErrorCode(error);
  const msg = String(error.shortMessage || error.message || '').toLowerCase();
  if (code === -32603 || code === 'NETWORK_ERROR' || code === 'SERVER_ERROR') {
    return (
      msg.includes('failed to fetch') ||
      msg.includes('could not coalesce') ||
      msg.includes('network') ||
      msg.includes('econnrefused') ||
      msg.includes('connection refused') ||
      msg.includes('timeout') ||
      msg.includes('internal json-rpc')
    );
  }
  return (
    msg.includes('failed to fetch') ||
    msg.includes('econnrefused') ||
    msg.includes('connection refused') ||
    msg.includes('could not detect network')
  );
}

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

export function decodeCustomRevert(error) {
  if (!error) return null;
  if (error.revert?.name) {
    return {
      name: error.revert.name,
      hint: CUSTOM_ERROR_HINTS[error.revert.name] || '',
    };
  }
  const raw = findRevertData(error);
  if (!raw) return null;
  try {
    const parsed = errorsInterface.parseError(raw);
    if (parsed?.name) {
      return {
        name: parsed.name,
        hint: CUSTOM_ERROR_HINTS[parsed.name] || '',
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function formatWalletError(error, context = 'general') {
  if (!error) return 'An unexpected wallet error occurred.';
  const code = extractErrorCode(error);

  if (isWalletRejectedError(error)) {
    if (context === 'connect') {
      return "Wallet connection was declined. You can reconnect whenever you're ready.";
    }
    if (context === 'network_switch') {
      return 'Network switch was cancelled.';
    }
    return 'Transaction request was rejected in MetaMask.';
  }

  if (isInsufficientGasError(error)) {
    return 'Insufficient native ETH balance to cover network gas fees. Obtain testnet gas ETH before submitting.';
  }

  const decoded = decodeCustomRevert(error);
  if (decoded) {
    return decoded.hint
      ? `Contract reverted (${decoded.name}): ${decoded.hint}`
      : `Contract reverted: ${decoded.name}.`;
  }

  if (code === -32002) {
    return 'A MetaMask request is already pending. Open the MetaMask extension to review it.';
  }

  if (code === 4902) {
    return 'The requested network is not added in MetaMask.';
  }

  if (code === 4200 || code === -32601) {
    return 'Your wallet does not support this network switching method. Please switch networks manually in MetaMask.';
  }

  if (isRpcUnavailableError(error)) {
    return 'Unable to reach the configured network RPC endpoint. If using Hardhat Local (31337), verify that the local Hardhat node is running.';
  }

  if (error.reason) return String(error.reason);
  if (error.shortMessage) return String(error.shortMessage);
  if (error.message) return String(error.message);
  return 'Wallet or blockchain operation failed.';
}

export function formatBlockchainError(error, context = 'transaction') {
  return formatWalletError(error, context);
}

export function normalizeAccountAddress(raw) {
  if (!raw || typeof raw !== 'string') return '';
  try {
    return ethers.getAddress(raw.trim());
  } catch {
    return '';
  }
}

function checkSingleContractAddress(envName, rawValue) {
  const trimmed = typeof rawValue === 'string' ? rawValue.trim() : '';
  if (!trimmed) {
    return { valid: false, status: 'unconfigured', address: '', envName };
  }
  let checksum;
  try {
    checksum = ethers.getAddress(trimmed);
  } catch {
    return { valid: false, status: 'invalid_config', address: '', envName };
  }
  if (checksum === ethers.ZeroAddress) {
    return { valid: false, status: 'unconfigured', address: '', envName };
  }
  return { valid: true, status: 'configured', address: checksum, envName };
}

/**
 * Validates all three required contract addresses (Escrow, DisputeResolution, MockUSDC).
 */
export function validateLiveContractConfig(config = getRuntimeConfig()) {
  const escrow = checkSingleContractAddress('VITE_ESCROW_ADDRESS', config.escrowAddress);
  const dispute = checkSingleContractAddress('VITE_DISPUTE_ADDRESS', config.disputeAddress);
  const token = checkSingleContractAddress('VITE_TOKEN_ADDRESS', config.tokenAddress);

  const checks = { escrow, dispute, token };
  const invalid = Object.values(checks).filter((c) => c.status === 'invalid_config');
  if (invalid.length > 0) {
    return {
      valid: false,
      status: 'invalid_config',
      addresses: { escrow: escrow.address, dispute: dispute.address, token: token.address },
      missing: invalid.map((c) => c.envName),
      error: `Invalid contract address format in frontend/.env: ${invalid.map((c) => c.envName).join(', ')}.`,
    };
  }

  const missing = Object.values(checks).filter((c) => !c.valid);
  if (missing.length > 0) {
    return {
      valid: false,
      status: 'unconfigured',
      addresses: { escrow: escrow.address, dispute: dispute.address, token: token.address },
      missing: missing.map((c) => c.envName),
      error: `Your wallet is connected, but required contract addresses are not configured in frontend/.env (${missing.map((c) => c.envName).join(', ')}).`,
    };
  }

  return {
    valid: true,
    status: 'configured',
    addresses: {
      escrow: escrow.address,
      dispute: dispute.address,
      token: token.address,
    },
    missing: [],
    error: '',
  };
}

export async function readWalletState(provider) {
  if (!provider || typeof provider.request !== 'function') {
    return { account: '', accounts: [], chainId: null };
  }

  const [accountsRaw, chainIdRaw] = await Promise.all([
    provider.request({ method: 'eth_accounts' }).catch(() => []),
    provider.request({ method: 'eth_chainId' }).catch(() => null),
  ]);

  const accounts = Array.isArray(accountsRaw)
    ? accountsRaw.map(normalizeAccountAddress).filter(Boolean)
    : [];

  return {
    account: accounts[0] || '',
    accounts,
    chainId: parseChainId(chainIdRaw),
  };
}

export async function requestWalletAccounts(provider) {
  if (!provider || typeof provider.request !== 'function') {
    throw new Error(
      'MetaMask is not available. Install or enable the extension to use Live Mode.',
    );
  }

  const accountsRaw = await provider.request({ method: 'eth_requestAccounts' });
  const chainIdRaw = await provider.request({ method: 'eth_chainId' }).catch(() => null);

  const accounts = Array.isArray(accountsRaw)
    ? accountsRaw.map(normalizeAccountAddress).filter(Boolean)
    : [];

  if (accounts.length === 0) {
    throw new Error('No authorized MetaMask account was returned.');
  }

  return {
    account: accounts[0],
    accounts,
    chainId: parseChainId(chainIdRaw),
  };
}

export async function switchWalletNetwork(provider, targetChainId) {
  if (!provider || typeof provider.request !== 'function') {
    throw new Error(
      'MetaMask is not available. Install or enable the extension to switch networks.',
    );
  }

  const targetId = parseChainId(targetChainId);
  if (isMainnetChainId(targetId)) {
    throw new Error(
      'Ethereum Mainnet is not supported by this academic prototype. No financial transactions are allowed on this network.',
    );
  }

  if (!isAllowedLiveChainId(targetId)) {
    throw new Error(
      `Chain ID ${targetChainId} is not in the supported testnet allowlist (31337 or 11155111).`,
    );
  }

  const targetMeta = getNetworkMeta(targetId);

  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: targetMeta.chainIdHex }],
    });
    return { ok: true, chainId: targetId };
  } catch (err) {
    const code = extractErrorCode(err);
    if (code === 4902) {
      if (targetMeta.addChainParams) {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [targetMeta.addChainParams],
        });
        return { ok: true, chainId: targetId, added: true };
      }
      throw new Error(
        `${targetMeta.name} (${targetId}) is not enabled in MetaMask. Open MetaMask network settings, enable "Show test networks", and select ${targetMeta.name}.`,
      );
    }
    throw err;
  }
}

/**
 * Verifies all three contracts (Escrow, DisputeResolution, MockUSDC):
 * allowlisted chain, non-zero addresses, deployed bytecode, 6-decimal token precision,
 * and all three cross-contract bindings (Escrow.token, Escrow.resolver, DR.escrow).
 */
export async function inspectContractReadiness(
  provider,
  config = getRuntimeConfig(),
  knownWalletChainId = null,
) {
  if (!provider || typeof provider.request !== 'function') {
    return {
      ready: false,
      status: 'no_provider',
      error: 'MetaMask is not available. Install or enable the extension to use Live Mode.',
      ctx: null,
      walletChainId: null,
      checks: null,
    };
  }

  let walletChainId = parseChainId(knownWalletChainId);
  if (walletChainId === null) {
    const chainIdRaw = await provider.request({ method: 'eth_chainId' }).catch(() => null);
    walletChainId = parseChainId(chainIdRaw);
  }

  if (isMainnetChainId(walletChainId)) {
    return {
      ready: false,
      status: 'mainnet_blocked',
      error:
        'Ethereum Mainnet is not supported by this academic prototype. No financial transactions are allowed on this network.',
      ctx: null,
      walletChainId,
      checks: null,
    };
  }

  if (isMainnetChainId(config.chainId)) {
    return {
      ready: false,
      status: 'mainnet_blocked',
      error:
        'Ethereum Mainnet is prohibited even if configured in VITE_CHAIN_ID. Update frontend/.env to Hardhat Local (31337) or Sepolia (11155111).',
      ctx: null,
      walletChainId,
      checks: null,
    };
  }

  if (!isAllowedLiveChainId(config.chainId)) {
    return {
      ready: false,
      status: 'wrong_network',
      error: `Configured VITE_CHAIN_ID (${config.chainId}) is not in the supported testnet allowlist (31337 or 11155111).`,
      ctx: null,
      walletChainId,
      checks: null,
    };
  }

  if (walletChainId === null || walletChainId !== config.chainId) {
    const actualMeta = getNetworkMeta(walletChainId);
    const expectedMeta = getNetworkMeta(config.chainId);
    return {
      ready: false,
      status: 'wrong_network',
      error: `Your wallet is connected to ${actualMeta.name}. This application currently expects ${expectedMeta.name} (Chain ID ${config.chainId}).`,
      ctx: null,
      walletChainId,
      checks: null,
    };
  }

  const configCheck = validateLiveContractConfig(config);
  if (!configCheck.valid) {
    return {
      ready: false,
      status: configCheck.status,
      error: configCheck.error,
      ctx: null,
      walletChainId,
      checks: null,
    };
  }

  const { escrow: escrowAddr, dispute: disputeAddr, token: tokenAddr } = configCheck.addresses;

  try {
    const browserProvider = new ethers.BrowserProvider(provider);
    const network = await browserProvider.getNetwork();
    const verifiedChainId = parseChainId(network.chainId);

    if (verifiedChainId !== config.chainId || !isAllowedLiveChainId(verifiedChainId)) {
      const actualMeta = getNetworkMeta(verifiedChainId);
      const expectedMeta = getNetworkMeta(config.chainId);
      return {
        ready: false,
        status: isMainnetChainId(verifiedChainId) ? 'mainnet_blocked' : 'wrong_network',
        error: isMainnetChainId(verifiedChainId)
          ? 'Ethereum Mainnet is not supported by this academic prototype. No financial transactions are allowed on this network.'
          : `Your wallet is connected to ${actualMeta.name}. This application currently expects ${expectedMeta.name} (Chain ID ${config.chainId}).`,
        ctx: null,
        walletChainId: verifiedChainId,
        checks: null,
      };
    }

    // 1. Verify bytecode at all 3 contract addresses
    const [escrowCode, disputeCode, tokenCode] = await Promise.all([
      browserProvider.getCode(escrowAddr),
      browserProvider.getCode(disputeAddr),
      browserProvider.getCode(tokenAddr),
    ]);

    const missingCode = [];
    if (!escrowCode || escrowCode === '0x') missingCode.push(`Escrow (${escrowAddr})`);
    if (!disputeCode || disputeCode === '0x') missingCode.push(`DisputeResolution (${disputeAddr})`);
    if (!tokenCode || tokenCode === '0x') missingCode.push(`MockUSDC (${tokenAddr})`);

    if (missingCode.length > 0) {
      return {
        ready: false,
        status: 'undeployed',
        error: `No contract bytecode found on ${config.network.name} (Chain ID ${config.chainId}) for: ${missingCode.join(', ')}.`,
        ctx: null,
        walletChainId: verifiedChainId,
        checks: {
          escrowBytecode: Boolean(escrowCode && escrowCode !== '0x'),
          disputeBytecode: Boolean(disputeCode && disputeCode !== '0x'),
          tokenBytecode: Boolean(tokenCode && tokenCode !== '0x'),
          bindingsVerified: false,
        },
      };
    }

    const signer = await browserProvider.getSigner();
    const account = await signer.getAddress();
    const escrow = new ethers.Contract(escrowAddr, escrowAbi, signer);
    const dispute = new ethers.Contract(disputeAddr, disputeAbi, signer);
    const token = new ethers.Contract(tokenAddr, tokenAbi, signer);

    // 2. Verify token precision & all 3 cross-contract bindings
    const [boundToken, boundResolver, drEscrow, tokenDecimals, tokenSymbol, tokenName, faucetLimit] =
      await Promise.all([
        escrow.token(),
        escrow.resolver(),
        dispute.escrow(),
        token.decimals(),
        token.symbol(),
        token.name(),
        token.FAUCET_LIMIT().catch(() => FAUCET_LIMIT_UNITS),
      ]);

    const decimalsNum = Number(tokenDecimals);
    if (decimalsNum !== TOKEN_DECIMALS) {
      return {
        ready: false,
        status: 'binding_mismatch',
        error: `Token precision mismatch: expected ${TOKEN_DECIMALS} decimals for MockUSDC, got ${decimalsNum}.`,
        ctx: null,
        walletChainId: verifiedChainId,
        checks: { escrowBytecode: true, disputeBytecode: true, tokenBytecode: true, bindingsVerified: false },
      };
    }

    if (!sameAddress(boundToken, tokenAddr)) {
      return {
        ready: false,
        status: 'binding_mismatch',
        error: `Cross-contract mismatch: Escrow.token() is ${boundToken}, but VITE_TOKEN_ADDRESS is ${tokenAddr}.`,
        ctx: null,
        walletChainId: verifiedChainId,
        checks: { escrowBytecode: true, disputeBytecode: true, tokenBytecode: true, bindingsVerified: false },
      };
    }

    if (!boundResolver || boundResolver === ethers.ZeroAddress) {
      return {
        ready: false,
        status: 'binding_mismatch',
        error: 'Escrow.resolver() is not bound yet (bindResolver has not been called).',
        ctx: null,
        walletChainId: verifiedChainId,
        checks: { escrowBytecode: true, disputeBytecode: true, tokenBytecode: true, bindingsVerified: false },
      };
    }

    if (!sameAddress(boundResolver, disputeAddr)) {
      return {
        ready: false,
        status: 'binding_mismatch',
        error: `Cross-contract mismatch: Escrow.resolver() is ${boundResolver}, but VITE_DISPUTE_ADDRESS is ${disputeAddr}.`,
        ctx: null,
        walletChainId: verifiedChainId,
        checks: { escrowBytecode: true, disputeBytecode: true, tokenBytecode: true, bindingsVerified: false },
      };
    }

    if (!sameAddress(drEscrow, escrowAddr)) {
      return {
        ready: false,
        status: 'binding_mismatch',
        error: `Cross-contract mismatch: DisputeResolution.escrow() is ${drEscrow}, but VITE_ESCROW_ADDRESS is ${escrowAddr}.`,
        ctx: null,
        walletChainId: verifiedChainId,
        checks: { escrowBytecode: true, disputeBytecode: true, tokenBytecode: true, bindingsVerified: false },
      };
    }

    return {
      ready: true,
      status: 'ready',
      error: '',
      walletChainId: verifiedChainId,
      checks: {
        escrowBytecode: true,
        disputeBytecode: true,
        tokenBytecode: true,
        bindingsVerified: true,
        tokenDecimals: decimalsNum,
        tokenSymbol: String(tokenSymbol),
        tokenName: String(tokenName),
      },
      ctx: {
        provider: browserProvider,
        eip1193Provider: provider,
        signer,
        account,
        chainId: verifiedChainId,
        network: getNetworkMeta(verifiedChainId),
        addresses: {
          escrow: escrowAddr,
          dispute: disputeAddr,
          token: tokenAddr,
        },
        tokenMeta: {
          name: String(tokenName),
          symbol: String(tokenSymbol),
          decimals: decimalsNum,
          faucetLimit: BigInt(faucetLimit),
        },
        escrow,
        dispute,
        token,
      },
    };
  } catch (err) {
    return {
      ready: false,
      status: 'rpc_error',
      error: formatWalletError(err, 'contract'),
      ctx: null,
      walletChainId,
      checks: null,
    };
  }
}

function mapOnChainOrder(idStr, rawOrder, rawMilestones, employerClaimable, freelancerClaimable, casesByIdx) {
  const milestones = rawMilestones.map((m, idx) => {
    const disputeCase = casesByIdx.get(idx) || null;
    return {
      idx,
      amount: m.amount.toString(),
      dueAt: Number(m.dueAt),
      deliveryHash: String(m.deliveryHash),
      reviewEnd: Number(m.reviewEnd),
      toFreelancer: m.toFreelancer.toString(),
      toEmployer: m.toEmployer.toString(),
      status: Number(m.status),
      disputeCase,
    };
  });

  return {
    id: idStr,
    employer: rawOrder.employer,
    freelancer: rawOrder.freelancer,
    primaryArbitrator: rawOrder.primaryArbitrator,
    backupArbitrator: rawOrder.backupArbitrator,
    termsHash: String(rawOrder.termsHash),
    reviewWindow: Number(rawOrder.reviewWindow),
    arbitrationWindow: Number(rawOrder.arbitrationWindow),
    totalAmount: rawOrder.totalAmount.toString(),
    milestoneCount: Number(rawOrder.milestoneCount),
    settledCount: Number(rawOrder.settledCount),
    status: Number(rawOrder.status),
    employerClaimable: employerClaimable.toString(),
    freelancerClaimable: freelancerClaimable.toString(),
    milestones,
    source: 'blockchain',
  };
}

async function fetchOrderRecordWithCases(ctx, idStr) {
  const id = BigInt(idStr);
  const { order: rawOrder, milestones: rawMilestones } =
    await ctx.escrow.getOrderWithMilestones(id);

  const [employerClaimable, freelancerClaimable] = await Promise.all([
    ctx.escrow.claimableOf(id, rawOrder.employer),
    ctx.escrow.claimableOf(id, rawOrder.freelancer),
  ]);

  const casesByIdx = new Map();
  await Promise.all(
    rawMilestones.map(async (m, idx) => {
      const ms = Number(m.status);
      if (ms === MILESTONE_STATUS.DISPUTED || ms === MILESTONE_STATUS.SETTLED) {
        try {
          const c = await ctx.dispute.getCase(id, idx);
          if (c && Number(c.status) !== CASE_STATUS.NONE) {
            casesByIdx.set(idx, {
              orderId: idStr,
              milestoneIndex: idx,
              employer: c.employer,
              freelancer: c.freelancer,
              primaryArbitrator: c.primaryArbitrator,
              backupArbitrator: c.backupArbitrator,
              opener: c.opener,
              reasonHash: String(c.reasonHash),
              amount: c.amount.toString(),
              arbitrationWindow: Number(c.arbitrationWindow),
              switchAt: Number(c.switchAt),
              toFreelancer: c.toFreelancer.toString(),
              toEmployer: c.toEmployer.toString(),
              status: Number(c.status),
              evidence: [],
            });
          }
        } catch {
          // Case not present
        }
      }
    }),
  );

  return mapOnChainOrder(
    idStr,
    rawOrder,
    rawMilestones,
    employerClaimable,
    freelancerClaimable,
    casesByIdx,
  );
}

/**
 * Directly retrieves a single order by positive integer ID from Escrow + DisputeResolution
 * (supports looking up historical orders outside the 100-order recent discovery window).
 */
export async function fetchSingleOnChainOrder(
  provider,
  orderId,
  config = getRuntimeConfig(),
  knownWalletChainId = null,
) {
  const idCheck = validateOrderId(orderId);
  if (!idCheck.valid) {
    return { ok: false, order: null, error: idCheck.error };
  }

  const readiness = await inspectContractReadiness(provider, config, knownWalletChainId);
  if (!readiness.ready || !readiness.ctx) {
    return {
      ok: false,
      order: null,
      error: readiness.error || 'Configured contracts are not ready.',
    };
  }

  try {
    const order = await fetchOrderRecordWithCases(readiness.ctx, idCheck.value);
    return { ok: true, order, error: '' };
  } catch (err) {
    return {
      ok: false,
      order: null,
      error: formatWalletError(err, 'contract'),
    };
  }
}

/**
 * Fetches wallet token balance, allowance, native gas ETH balance, latest chain timestamp,
 * and recent on-chain orders (bounded to RECENT_ORDERS_LIMIT) with milestones, claimable credits,
 * and dispute cases.
 */
export async function fetchLiveChainSnapshot(ctx) {
  const [block, tokenBalance, tokenAllowance, gasBalanceWei, nextId] = await Promise.all([
    ctx.provider.getBlock('latest'),
    ctx.token.balanceOf(ctx.account),
    ctx.token.allowance(ctx.account, ctx.addresses.escrow),
    ctx.provider.getBalance(ctx.account),
    ctx.escrow.nextOrderId(),
  ]);

  const chainNow = block?.timestamp ? Number(block.timestamp) : Math.floor(Date.now() / 1000);
  const totalOrdersCount = nextId > 1n ? nextId - 1n : 0n;
  const limitBigInt = BigInt(RECENT_ORDERS_LIMIT);
  const start = nextId > limitBigInt + 1n ? nextId - limitBigInt : 1n;
  const isTruncated = totalOrdersCount > limitBigInt;

  const orders = [];

  for (let id = start; id < nextId; id += 1n) {
    const order = await fetchOrderRecordWithCases(ctx, id.toString());
    orders.push(order);
  }

  return {
    chainNow,
    tokenBalance: tokenBalance.toString(),
    tokenAllowance: tokenAllowance.toString(),
    gasBalanceWei: gasBalanceWei.toString(),
    orders: orders.reverse(),
    totalOrdersCount: Number(totalOrdersCount),
    isTruncated,
    windowSize: RECENT_ORDERS_LIMIT,
  };
}

/**
 * Extracts OrderCreated orderId strictly from a log emitted by the configured Escrow contract.
 */
export function extractCreatedOrderId(receipt, escrowContractInterface, expectedEscrowAddress) {
  if (!receipt?.logs || !Array.isArray(receipt.logs)) return null;
  const expected = String(expectedEscrowAddress || '').toLowerCase();

  for (const log of receipt.logs) {
    if (!log?.address || log.address.toLowerCase() !== expected) continue;
    try {
      const parsed = escrowContractInterface.parseLog(log);
      if (parsed?.name === 'OrderCreated' && parsed.args?.orderId != null) {
        return parsed.args.orderId.toString();
      }
    } catch {
      // Non-matching log
    }
  }
  return null;
}

/**
 * Hardened live write executor supporting all canonical MockUSDC, Escrow, and DisputeResolution calls.
 * Re-verifies account, chain allowlist, Mainnet prohibition, all 3 contracts + bindings,
 * and fresh on-chain order/milestone/case/token state right before wallet confirmation.
 */
export async function executeLiveAction(action, params, options = {}) {
  const {
    provider,
    expectedAccount,
    expectedChainId,
    expectedAddresses = {},
    config = getRuntimeConfig(),
    onState,
  } = options;

  if (!provider || typeof provider.request !== 'function') {
    throw new Error(
      'MetaMask is not available. Install or enable the extension to use Live Mode.',
    );
  }

  const walletState = await readWalletState(provider);
  if (!walletState.account) {
    throw new Error('Wallet is no longer connected. Reconnect MetaMask before submitting.');
  }
  if (expectedAccount && !sameAddress(walletState.account, expectedAccount)) {
    throw new Error(
      'Active MetaMask account changed before signing. Review the action under your current account and confirm again.',
    );
  }
  if (isMainnetChainId(walletState.chainId) || isMainnetChainId(config.chainId)) {
    throw new Error(
      'Ethereum Mainnet is not supported by this academic prototype. No financial transactions are allowed on this network.',
    );
  }
  if (!isAllowedLiveChainId(walletState.chainId)) {
    throw new Error(
      `Unsupported network (Chain ID ${walletState.chainId ?? 'unknown'}). Only Hardhat Local (31337) and Sepolia (11155111) are allowed.`,
    );
  }
  if (
    (expectedChainId && walletState.chainId !== parseChainId(expectedChainId)) ||
    walletState.chainId !== config.chainId
  ) {
    const actualMeta = getNetworkMeta(walletState.chainId);
    const expectedMeta = getNetworkMeta(config.chainId);
    throw new Error(
      `Your wallet is connected to ${actualMeta.name}. This application currently expects ${expectedMeta.name}.`,
    );
  }

  const readiness = await inspectContractReadiness(provider, config, walletState.chainId);
  if (!readiness.ready || !readiness.ctx) {
    throw new Error(readiness.error || 'Configured contracts are not ready for live transactions.');
  }

  const ctx = readiness.ctx;
  if (expectedAccount && !sameAddress(ctx.account, expectedAccount)) {
    throw new Error('MetaMask signer address drifted from the reviewed account. Confirm again.');
  }
  if (expectedAddresses.escrow && !sameAddress(ctx.addresses.escrow, expectedAddresses.escrow)) {
    throw new Error('Escrow contract address changed before confirmation.');
  }
  if (expectedAddresses.dispute && !sameAddress(ctx.addresses.dispute, expectedAddresses.dispute)) {
    throw new Error('DisputeResolution contract address changed before confirmation.');
  }
  if (expectedAddresses.token && !sameAddress(ctx.addresses.token, expectedAddresses.token)) {
    throw new Error('MockUSDC contract address changed before confirmation.');
  }

  // Fresh block timestamp for deadline/window pre-flight checks
  const latestBlock = await ctx.provider.getBlock('latest');
  const chainNow = latestBlock?.timestamp ? Number(latestBlock.timestamp) : Math.floor(Date.now() / 1000);

  let targetOrderId = params?.orderId ? String(params.orderId) : null;
  let shouldSyncOrder = false;

  // Pre-flight parameter + fresh on-chain state checks
  if (action === 'faucet') {
    const amt = BigInt(params?.amountUnits ?? 0n);
    if (amt <= 0n || amt > ctx.tokenMeta.faucetLimit) {
      throw new Error('Faucet amount must be between 0.000001 and 10,000 mUSDC.');
    }
  } else if (action === 'approve') {
    const amt = BigInt(params?.amountUnits ?? 0n);
    if (amt <= 0n) {
      throw new Error('Approval amount must be strictly greater than 0.');
    }
  } else if (action === 'createOrder') {
    const rolesCheck = validateOrderRoles({
      employer: ctx.account,
      freelancer: params?.freelancer,
      primaryArbitrator: params?.primaryArbitrator,
      backupArbitrator: params?.backupArbitrator,
    });
    if (!rolesCheck.valid) {
      throw new Error(Object.values(rolesCheck.errors)[0]);
    }
    const revCheck = validateWindowSeconds(params?.reviewWindow, 'Review window');
    if (!revCheck.valid) throw new Error(revCheck.error);
    const arbCheck = validateWindowSeconds(params?.arbitrationWindow, 'Arbitration window');
    if (!arbCheck.valid) throw new Error(arbCheck.error);
    if (!params?.termsHash || params.termsHash === ethers.ZeroHash) {
      throw new Error('Terms hash must be a non-zero bytes32 digest.');
    }
    if (!Array.isArray(params?.milestones) || params.milestones.length < 1 || params.milestones.length > 10) {
      throw new Error('An order must include between 1 and 10 milestones.');
    }
    let milestoneSum = 0n;
    for (let i = 0; i < params.milestones.length; i += 1) {
      const mAmt = BigInt(params.milestones[i]?.amount ?? 0n);
      const mDue = Number(params.milestones[i]?.dueAt ?? 0);
      if (mAmt <= 0n) throw new Error(`Milestone #${i + 1} amount must be strictly positive.`);
      if (!Number.isFinite(mDue) || mDue <= chainNow) {
        throw new Error(`Milestone #${i + 1} deadline must be strictly in the future on-chain.`);
      }
      milestoneSum += mAmt;
    }
    if (milestoneSum !== BigInt(params?.totalAmount ?? 0n)) {
      throw new Error('Milestone amounts must sum exactly to totalAmount.');
    }
    shouldSyncOrder = true;
  } else {
    const idCheck = validateOrderId(params?.orderId);
    if (!idCheck.valid) throw new Error(idCheck.error);
    targetOrderId = idCheck.value;
    shouldSyncOrder = true;

    const { order: rawOrder, milestones: rawMilestones } =
      await ctx.escrow.getOrderWithMilestones(targetOrderId);
    const [empClaim, freeClaim, bal, allow] = await Promise.all([
      ctx.escrow.claimableOf(targetOrderId, rawOrder.employer),
      ctx.escrow.claimableOf(targetOrderId, rawOrder.freelancer),
      ctx.token.balanceOf(ctx.account),
      ctx.token.allowance(ctx.account, ctx.addresses.escrow),
    ]);

    const freshOrder = mapOnChainOrder(
      targetOrderId,
      rawOrder,
      rawMilestones,
      empClaim,
      freeClaim,
      new Map(),
    );
    const orderActions = getOrderLevelActions(freshOrder, ctx.account, {
      tokenBalance: bal,
      tokenAllowance: allow,
      chainNow,
    });

    if (action === 'fund') {
      if (!orderActions.canFund) {
        if (orderActions.fundingExpired) throw new Error('A milestone deadline has already passed; this order can no longer be funded.');
        if (orderActions.insufficientBalance) throw new Error('Insufficient MockUSDC balance to fund this order.');
        if (orderActions.needsApproval) throw new Error('MockUSDC allowance is below the required total. Approve exact allowance first.');
        throw new Error('Only the employer can fund an order while Awaiting Funding.');
      }
    } else if (action === 'cancelOrder') {
      if (!orderActions.canCancel) {
        throw new Error('Only the employer can cancel an order while Awaiting Funding.');
      }
    } else if (action === 'withdraw') {
      if (!orderActions.canWithdraw) {
        throw new Error('There is no claimable MockUSDC balance to withdraw for this account.');
      }
    } else {
      // Milestone-level action
      const idx = Number(params?.milestoneIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= freshOrder.milestones.length) {
        throw new Error('Invalid milestone index.');
      }
      const m = freshOrder.milestones[idx];
      let dCase = null;
      if (action === 'addEvidence' || action === 'rule') {
        const rawCase = await ctx.dispute.getCase(targetOrderId, idx);
        dCase = {
          employer: rawCase.employer,
          freelancer: rawCase.freelancer,
          primaryArbitrator: rawCase.primaryArbitrator,
          backupArbitrator: rawCase.backupArbitrator,
          switchAt: Number(rawCase.switchAt),
          status: Number(rawCase.status),
        };
      }
      const mActions = getMilestoneActions(freshOrder, m, dCase, ctx.account, chainNow);
      if (action === 'submit' && !mActions.canSubmit) {
        throw new Error('On-chain check failed: freelancer can submit only while Pending and before dueAt.');
      }
      if (action === 'approveMilestone' && !mActions.canApprove) {
        throw new Error('On-chain check failed: employer can approve only while Submitted and before reviewEnd.');
      }
      if (action === 'raiseDispute' && !mActions.canRaiseDispute) {
        throw new Error('On-chain check failed: party can raise a dispute only while Submitted and before reviewEnd.');
      }
      if (action === 'refundOverdue' && !mActions.canRefundOverdue) {
        throw new Error('On-chain check failed: overdue refund requires employer, Pending status, and chain time >= dueAt.');
      }
      if (action === 'claimReviewTimeout' && !mActions.canClaimReviewTimeout) {
        throw new Error('On-chain check failed: review timeout claim requires freelancer, Submitted status, and chain time >= reviewEnd.');
      }
      if (action === 'addEvidence' && !mActions.canAddEvidence) {
        throw new Error('On-chain check failed: only employer or freelancer can add evidence while the dispute case is Open.');
      }
      if (action === 'rule') {
        if (!mActions.canRule) {
          throw new Error('On-chain check failed: connected account is not the currently eligible arbitrator for this open case.');
        }
        const splitCheck = validateSplitAllocation(
          params?.toFreelancerDisplay ?? ethers.formatUnits(params?.toFreelancerUnits ?? 0n, TOKEN_DECIMALS),
          params?.toEmployerDisplay ?? ethers.formatUnits(params?.toEmployerUnits ?? 0n, TOKEN_DECIMALS),
          BigInt(m.amount),
        );
        if (!splitCheck.valid) {
          throw new Error(splitCheck.errors.split || 'Invalid split allocation.');
        }
      }
    }
  }

  onState?.({ phase: 'awaiting_wallet' });

  let tx;
  if (action === 'faucet') {
    tx = await ctx.token.faucet(BigInt(params.amountUnits));
  } else if (action === 'approve') {
    // Exact allowance requested — never unlimited MaxUint256
    tx = await ctx.token.approve(ctx.addresses.escrow, BigInt(params.amountUnits));
  } else if (action === 'createOrder') {
    tx = await ctx.escrow.createOrder({
      freelancer: params.freelancer,
      primaryArbitrator: params.primaryArbitrator,
      backupArbitrator: params.backupArbitrator || ethers.ZeroAddress,
      termsHash: params.termsHash,
      reviewWindow: BigInt(params.reviewWindow),
      arbitrationWindow: BigInt(params.arbitrationWindow),
      totalAmount: BigInt(params.totalAmount),
      milestones: params.milestones.map((m) => ({
        amount: BigInt(m.amount),
        dueAt: BigInt(m.dueAt),
      })),
    });
  } else if (action === 'fund') {
    tx = await ctx.escrow.fund(targetOrderId);
  } else if (action === 'cancelOrder') {
    tx = await ctx.escrow.cancelOrder(targetOrderId);
  } else if (action === 'submit') {
    tx = await ctx.escrow.submit(targetOrderId, params.milestoneIndex, params.deliveryHash);
  } else if (action === 'approveMilestone') {
    tx = await ctx.escrow.approveMilestone(targetOrderId, params.milestoneIndex);
  } else if (action === 'raiseDispute') {
    tx = await ctx.escrow.raiseDispute(targetOrderId, params.milestoneIndex, params.reasonHash);
  } else if (action === 'refundOverdue') {
    tx = await ctx.escrow.refundOverdue(targetOrderId, params.milestoneIndex);
  } else if (action === 'claimReviewTimeout') {
    tx = await ctx.escrow.claimReviewTimeout(targetOrderId, params.milestoneIndex);
  } else if (action === 'withdraw') {
    tx = await ctx.escrow.withdraw(targetOrderId);
  } else if (action === 'addEvidence') {
    tx = await ctx.dispute.addEvidence(targetOrderId, params.milestoneIndex, params.digest);
  } else if (action === 'rule') {
    tx = await ctx.dispute.rule(
      targetOrderId,
      params.milestoneIndex,
      BigInt(params.toFreelancerUnits),
      BigInt(params.toEmployerUnits),
    );
  } else {
    throw new Error(`Unsupported live action: ${action}`);
  }

  onState?.({ phase: 'submitted', txHash: tx.hash, chainId: ctx.chainId });
  onState?.({ phase: 'confirming', txHash: tx.hash, chainId: ctx.chainId });

  const receipt = await tx.wait();
  if (!receipt || receipt.status === 0) {
    throw new Error('Transaction reverted on-chain.');
  }

  if (action === 'createOrder') {
    targetOrderId = extractCreatedOrderId(receipt, ctx.escrow.interface, ctx.addresses.escrow);
  }

  onState?.({
    phase: 'confirmed_on_chain',
    txHash: tx.hash,
    chainId: ctx.chainId,
    orderId: targetOrderId,
  });

  return {
    ctx,
    txHash: tx.hash,
    receipt,
    orderId: targetOrderId,
    shouldSyncOrder,
    chainId: ctx.chainId,
    signerAccount: ctx.account,
  };
}
