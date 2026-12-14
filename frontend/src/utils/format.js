import { ethers } from 'ethers';
import { DAY_SECONDS, TOKEN_DECIMALS } from '../constants/orders.js';

export function shortenAddress(address, startChars = 6, endChars = 4) {
  if (!address || typeof address !== 'string') return '—';
  if (address === ethers.ZeroAddress) return 'None (0x0000…0000)';
  if (address.length <= startChars + endChars + 2) return address;
  return `${address.slice(0, startChars)}…${address.slice(-endChars)}`;
}

export function shortenHash(hash, head = 10, tail = 8) {
  if (!hash || typeof hash !== 'string' || hash === ethers.ZeroHash) return '—';
  if (hash.length <= head + tail + 2) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

export function toBigIntSafe(value) {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return BigInt(value);
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return BigInt(value.trim());
  }
  return 0n;
}

export function sumBigInts(values) {
  return (Array.isArray(values) ? values : []).reduce((acc, item) => acc + toBigIntSafe(item), 0n);
}

/**
 * Formats MockUSDC base units (10^6) cleanly without floating-point arithmetic.
 */
export function formatTokenUnits(unitsValue, decimals = TOKEN_DECIMALS, maxFractionDigits = 6) {
  if (unitsValue === null || unitsValue === undefined) return '—';
  const units = toBigIntSafe(unitsValue);
  if (units === 0n) return '0';

  const raw = ethers.formatUnits(units, decimals);
  const [whole, frac = ''] = raw.split('.');
  const formattedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  if (!frac) return formattedWhole;
  const trimmedFrac = frac.slice(0, maxFractionDigits).replace(/0+$/, '');
  if (!trimmedFrac) return formattedWhole;
  return `${formattedWhole}.${trimmedFrac}`;
}

export function formatTokenExact(unitsValue, decimals = TOKEN_DECIMALS) {
  if (unitsValue === null || unitsValue === undefined) return '0';
  const raw = ethers.formatUnits(toBigIntSafe(unitsValue), decimals);
  return raw.endsWith('.0') ? raw.slice(0, -2) : raw;
}

/**
 * Formats native ETH gas balance (wei, 18 decimals) using pure string manipulation.
 */
export function formatEthGas(weiValue, maxDecimals = 5) {
  if (weiValue === null || weiValue === undefined) return '—';
  const wei = toBigIntSafe(weiValue);
  if (wei === 0n) return '0';

  const raw = ethers.formatEther(wei);
  const [whole, frac = ''] = raw.split('.');
  const trimmedFrac = frac.slice(0, maxDecimals).replace(/0+$/, '');
  if (!trimmedFrac) {
    if (whole === '0') return `<0.${'0'.repeat(Math.max(0, maxDecimals - 1))}1`;
    return whole;
  }
  return `${whole}.${trimmedFrac}`;
}

/**
 * Off-chain text is hashed locally using keccak256 (ethers.id); only bytes32 goes on-chain.
 */
export function hashOffChainText(text) {
  return ethers.id(String(text));
}

export function formatUnixTimestamp(unixSeconds) {
  const ts = Number(unixSeconds);
  if (!Number.isFinite(ts) || ts <= 0) return '—';
  return new Date(ts * 1000).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDurationSeconds(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return '—';
  if (s % DAY_SECONDS === 0) {
    const days = s / DAY_SECONDS;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  if (s >= 3600 && s % 3600 === 0) {
    const hours = s / 3600;
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  if (s >= 60 && s % 60 === 0) {
    const mins = s / 60;
    return `${mins} ${mins === 1 ? 'min' : 'mins'}`;
  }
  return `${s} sec`;
}

export function formatRelativeDeadline(targetUnixSeconds, chainNowSeconds) {
  const target = Number(targetUnixSeconds);
  const now = Number(chainNowSeconds);
  if (!Number.isFinite(target) || target <= 0) return 'Not set';
  if (!Number.isFinite(now) || now <= 0) return formatUnixTimestamp(target);

  const delta = target - now;
  const abs = Math.abs(delta);
  const days = Math.floor(abs / DAY_SECONDS);
  const hours = Math.floor((abs % DAY_SECONDS) / 3600);
  const mins = Math.floor((abs % 3600) / 60);

  let span;
  if (days > 0) span = `${days}d ${hours}h`;
  else if (hours > 0) span = `${hours}h ${mins}m`;
  else if (mins > 0) span = `${mins}m`;
  else span = `${abs}s`;

  return delta > 0 ? `in ${span}` : `${span} ago`;
}
