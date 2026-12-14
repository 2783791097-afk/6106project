import { ethers } from 'ethers';
import {
  FAUCET_LIMIT_UNITS,
  MAX_MILESTONES,
  MAX_WINDOW_SECONDS,
  TOKEN_DECIMALS,
} from '../constants/orders.js';
import { sumBigInts } from './format.js';

export function validateEthereumAddress(rawAddress, options = {}) {
  const { required = true, allowZero = false, label = 'Wallet address' } = options;
  const trimmed = typeof rawAddress === 'string' ? rawAddress.trim() : '';

  if (!trimmed) {
    if (!required && allowZero) {
      return { valid: true, normalized: ethers.ZeroAddress, error: '' };
    }
    return { valid: false, normalized: '', error: `${label} is required.` };
  }

  if (!ethers.isAddress(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: `${label} must be a valid 0x Ethereum address.`,
    };
  }

  let normalized;
  try {
    normalized = ethers.getAddress(trimmed);
  } catch {
    return { valid: false, normalized: '', error: `${label} failed EIP-55 checksum check.` };
  }

  if (normalized === ethers.ZeroAddress && !allowZero) {
    return {
      valid: false,
      normalized: '',
      error: `${label} cannot be the zero address (0x0000…0000).`,
    };
  }

  return { valid: true, normalized, error: '' };
}

/**
 * Validates all 4 order role addresses according to Escrow._validate:
 * employer, freelancer, primaryArbitrator must be distinct non-zero addresses.
 * backupArbitrator may be ZeroAddress (disabled) or a 4th distinct non-zero address.
 */
export function validateOrderRoles({
  employer,
  freelancer,
  primaryArbitrator,
  backupArbitrator = '',
}) {
  const errors = {};

  const empCheck = validateEthereumAddress(employer, {
    required: true,
    allowZero: false,
    label: 'Employer address',
  });
  const freeCheck = validateEthereumAddress(freelancer, {
    required: true,
    allowZero: false,
    label: 'Freelancer address',
  });
  const primCheck = validateEthereumAddress(primaryArbitrator, {
    required: true,
    allowZero: false,
    label: 'Primary arbitrator address',
  });
  const backCheck = validateEthereumAddress(backupArbitrator, {
    required: false,
    allowZero: true,
    label: 'Backup arbitrator address',
  });

  if (!empCheck.valid) errors.employer = empCheck.error;
  if (!freeCheck.valid) errors.freelancer = freeCheck.error;
  if (!primCheck.valid) errors.primaryArbitrator = primCheck.error;
  if (!backCheck.valid) errors.backupArbitrator = backCheck.error;

  const same = (a, b) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());

  if (empCheck.valid && freeCheck.valid && same(empCheck.normalized, freeCheck.normalized)) {
    errors.freelancer = 'Freelancer address cannot match the employer (connected wallet).';
  }
  if (empCheck.valid && primCheck.valid && same(empCheck.normalized, primCheck.normalized)) {
    errors.primaryArbitrator = 'Primary arbitrator cannot match the employer.';
  }
  if (freeCheck.valid && primCheck.valid && same(freeCheck.normalized, primCheck.normalized)) {
    errors.primaryArbitrator = 'Primary arbitrator must be distinct from the freelancer.';
  }

  if (backCheck.valid && backCheck.normalized !== ethers.ZeroAddress) {
    if (empCheck.valid && same(backCheck.normalized, empCheck.normalized)) {
      errors.backupArbitrator = 'Backup arbitrator cannot match the employer.';
    } else if (freeCheck.valid && same(backCheck.normalized, freeCheck.normalized)) {
      errors.backupArbitrator = 'Backup arbitrator cannot match the freelancer.';
    } else if (primCheck.valid && same(backCheck.normalized, primCheck.normalized)) {
      errors.backupArbitrator = 'Backup arbitrator must be distinct from the primary arbitrator.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: {
      employer: empCheck.normalized,
      freelancer: freeCheck.normalized,
      primaryArbitrator: primCheck.normalized,
      backupArbitrator: backCheck.normalized || ethers.ZeroAddress,
    },
  };
}

/**
 * Parses a decimal MockUSDC amount (6 decimals) strictly into BigInt micro-units.
 */
export function validateTokenAmount(rawAmount, options = {}) {
  const {
    allowZero = false,
    maxUnits = null,
    decimals = TOKEN_DECIMALS,
    label = 'Amount',
  } = options;

  const trimmed = typeof rawAmount === 'string' ? rawAmount.trim() : String(rawAmount ?? '').trim();

  if (!trimmed) {
    return { valid: false, units: 0n, error: `${label} is required.` };
  }

  if (trimmed.startsWith('-')) {
    return { valid: false, units: 0n, error: `${label} cannot be negative.` };
  }

  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    return {
      valid: false,
      units: 0n,
      error: `Enter a valid decimal MockUSDC amount (for example, 250 or 125.50).`,
    };
  }

  const parts = trimmed.split('.');
  if (parts[1] && parts[1].length > decimals) {
    return {
      valid: false,
      units: 0n,
      error: `MockUSDC supports at most ${decimals} decimal places.`,
    };
  }

  let units;
  try {
    units = ethers.parseUnits(trimmed, decimals);
  } catch {
    return { valid: false, units: 0n, error: `Unable to parse ${label.toLowerCase()}.` };
  }

  if (!allowZero && units <= 0n) {
    return { valid: false, units: 0n, error: `${label} must be strictly greater than 0.` };
  }

  if (maxUnits !== null && units > maxUnits) {
    return {
      valid: false,
      units: 0n,
      error: `${label} exceeds the maximum allowed (${ethers.formatUnits(maxUnits, decimals)} mUSDC).`,
    };
  }

  return { valid: true, units, error: '' };
}

export function validateFaucetAmount(rawAmount) {
  return validateTokenAmount(rawAmount, {
    allowZero: false,
    maxUnits: FAUCET_LIMIT_UNITS,
    label: 'Faucet amount',
  });
}

export function validateWindowSeconds(rawSeconds, label = 'Window') {
  const trimmed = String(rawSeconds ?? '').trim();
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, seconds: 0n, error: `${label} must be a positive integer in seconds.` };
  }
  const value = BigInt(trimmed);
  if (value < 1n || value > BigInt(MAX_WINDOW_SECONDS)) {
    return {
      valid: false,
      seconds: 0n,
      error: `${label} must be between 1 second and 365 days (${MAX_WINDOW_SECONDS.toLocaleString()} s).`,
    };
  }
  return { valid: true, seconds: value, error: '' };
}

/**
 * Accepts either a precomputed non-zero bytes32 hex digest OR plain off-chain text
 * which is hashed locally via keccak256 (ethers.id). Only the bytes32 digest goes on-chain.
 */
export function validateHashOrText(rawInput, label = 'Reference') {
  const trimmed = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!trimmed) {
    return { valid: false, hash: '', isRawHash: false, error: `${label} is required.` };
  }

  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    if (trimmed.toLowerCase() === ethers.ZeroHash) {
      return { valid: false, hash: '', isRawHash: true, error: `${label} cannot be the zero bytes32 hash.` };
    }
    return { valid: true, hash: trimmed.toLowerCase(), isRawHash: true, error: '' };
  }

  if (trimmed.startsWith('0x') && /^0x[0-9a-fA-F]+$/.test(trimmed) && trimmed.length !== 66) {
    return {
      valid: false,
      hash: '',
      isRawHash: false,
      error: `${label} looks like an incomplete hex hash. Enter a full 66-character bytes32 hex string or plain text to hash off-chain.`,
    };
  }

  return { valid: true, hash: ethers.id(trimmed), isRawHash: false, error: '' };
}

export function validateMilestones(rows, chainNowSeconds) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      valid: false,
      totalUnits: 0n,
      normalized: [],
      listError: 'Add at least 1 milestone (maximum 10).',
      rowErrors: [],
    };
  }

  if (rows.length > MAX_MILESTONES) {
    return {
      valid: false,
      totalUnits: 0n,
      normalized: [],
      listError: `An order can have at most ${MAX_MILESTONES} milestones.`,
      rowErrors: [],
    };
  }

  const now = BigInt(Math.floor(Number(chainNowSeconds) || Date.now() / 1000));
  const rowErrors = [];
  const normalized = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i] || {};
    const err = {};
    const amtCheck = validateTokenAmount(row.amount, { label: `Milestone #${i + 1} amount` });
    if (!amtCheck.valid) err.amount = amtCheck.error;

    let dueAt = 0n;
    if (row.dueAtUnix !== undefined && row.dueAtUnix !== null && row.dueAtUnix !== '') {
      const s = String(row.dueAtUnix).trim();
      if (!/^\d+$/.test(s)) {
        err.dueAt = 'Enter a valid Unix timestamp or future date.';
      } else {
        dueAt = BigInt(s);
      }
    } else if (row.dueDate) {
      const ms = Date.parse(row.dueDate);
      if (Number.isNaN(ms)) {
        err.dueAt = 'Enter a valid future deadline date and time.';
      } else {
        dueAt = BigInt(Math.floor(ms / 1000));
      }
    } else {
      err.dueAt = `Milestone #${i + 1} deadline is required.`;
    }

    if (!err.dueAt && dueAt <= now) {
      err.dueAt = 'Milestone deadline must be strictly in the future.';
    }

    rowErrors.push(err);
    normalized.push({
      amount: amtCheck.units,
      dueAt,
    });
  }

  const hasRowErr = rowErrors.some((e) => Object.keys(e).length > 0);
  const totalUnits = sumBigInts(normalized.map((m) => m.amount));

  return {
    valid: !hasRowErr && totalUnits > 0n,
    totalUnits,
    normalized,
    listError: '',
    rowErrors,
  };
}

export function validateSplitAllocation(toFreelancerRaw, toEmployerRaw, milestoneAmountUnits) {
  const total = BigInt(milestoneAmountUnits ?? 0n);
  const freeCheck = validateTokenAmount(toFreelancerRaw, {
    allowZero: true,
    label: 'Freelancer share',
  });
  const empCheck = validateTokenAmount(toEmployerRaw, {
    allowZero: true,
    label: 'Employer share',
  });

  const errors = {};
  if (!freeCheck.valid) errors.toFreelancer = freeCheck.error;
  if (!empCheck.valid) errors.toEmployer = empCheck.error;

  if (freeCheck.valid && empCheck.valid) {
    const sum = freeCheck.units + empCheck.units;
    if (sum !== total) {
      errors.split = `Freelancer share + Employer share must equal the exact milestone amount (${ethers.formatUnits(total, TOKEN_DECIMALS)} mUSDC).`;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: {
      toFreelancer: freeCheck.units,
      toEmployer: empCheck.units,
    },
  };
}

export function validateOrderId(id) {
  const str = String(id ?? '').trim();
  if (!/^[1-9][0-9]{0,77}$/.test(str)) {
    return { valid: false, value: '', error: 'Order ID must be a positive integer.' };
  }
  return { valid: true, value: str, error: '' };
}
