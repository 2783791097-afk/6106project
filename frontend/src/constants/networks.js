export const ALLOWED_LIVE_CHAIN_IDS = Object.freeze([31337, 11155111]);

export const KNOWN_NETWORKS = Object.freeze({
  1: Object.freeze({
    chainId: 1,
    chainIdHex: '0x1',
    name: 'Ethereum Mainnet',
    shortName: 'Mainnet (1)',
    gasSymbol: 'ETH',
    isTestnet: false,
    isMainnet: true,
    isLocal: false,
    isSupportedForPrototype: false,
    explorerUrl: 'https://etherscan.io',
    addChainParams: null,
  }),
  31337: Object.freeze({
    chainId: 31337,
    chainIdHex: '0x7a69',
    name: 'Hardhat Local',
    shortName: 'Hardhat (31337)',
    gasSymbol: 'ETH',
    isTestnet: true,
    isMainnet: false,
    isLocal: true,
    isSupportedForPrototype: true,
    explorerUrl: null,
    addChainParams: Object.freeze({
      chainId: '0x7a69',
      chainName: 'Hardhat Local',
      nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: ['http://127.0.0.1:8545'],
    }),
  }),
  11155111: Object.freeze({
    chainId: 11155111,
    chainIdHex: '0xaa36a7',
    name: 'Ethereum Sepolia',
    shortName: 'Sepolia (11155111)',
    gasSymbol: 'Sepolia ETH',
    isTestnet: true,
    isMainnet: false,
    isLocal: false,
    isSupportedForPrototype: true,
    explorerUrl: 'https://sepolia.etherscan.io',
    addChainParams: null,
  }),
});

export function parseChainId(value) {
  if (typeof value === 'bigint') {
    const n = Number(value);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^0x[0-9a-fA-F]+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 16);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number.parseInt(trimmed, 10);
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
    }
  }
  return null;
}

export function isMainnetChainId(chainId) {
  return parseChainId(chainId) === 1;
}

export function isAllowedLiveChainId(chainId) {
  const parsed = parseChainId(chainId);
  return parsed !== null && ALLOWED_LIVE_CHAIN_IDS.includes(parsed);
}

export function isNetworkCompatible(walletChainId, expectedChainId) {
  const actual = parseChainId(walletChainId);
  const expected = parseChainId(expectedChainId);
  if (actual === null || expected === null) return false;
  if (!isAllowedLiveChainId(actual) || !isAllowedLiveChainId(expected)) return false;
  return actual === expected;
}

export function getNetworkMeta(chainId) {
  const numericId = parseChainId(chainId);
  if (numericId !== null && KNOWN_NETWORKS[numericId]) {
    return KNOWN_NETWORKS[numericId];
  }
  return {
    chainId: numericId ?? 0,
    chainIdHex: numericId !== null ? `0x${numericId.toString(16)}` : '0x0',
    name: numericId !== null ? `Unknown Network (Chain ${numericId})` : 'Unknown Network',
    shortName: numericId !== null ? `Chain ${numericId}` : 'Unknown',
    gasSymbol: 'ETH',
    isTestnet: false,
    isMainnet: false,
    isLocal: false,
    isSupportedForPrototype: false,
    explorerUrl: null,
    addChainParams: null,
  };
}

export function getExplorerTxUrl(chainId, txHash) {
  if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) return null;
  const meta = getNetworkMeta(chainId);
  if (!meta.explorerUrl || !meta.isSupportedForPrototype) return null;
  return `${meta.explorerUrl}/tx/${txHash}`;
}

export function getExplorerAddressUrl(chainId, address) {
  if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) return null;
  const meta = getNetworkMeta(chainId);
  if (!meta.explorerUrl || !meta.isSupportedForPrototype) return null;
  return `${meta.explorerUrl}/address/${address}`;
}

export function getRuntimeConfig(env = import.meta.env) {
  const rawChainId = env?.VITE_CHAIN_ID ?? '31337';
  const parsedChainId = parseChainId(rawChainId);
  const chainId = parsedChainId ?? 31337;
  const apiBaseUrl = (env?.VITE_API_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');
  const escrowAddress = (env?.VITE_ESCROW_ADDRESS || '').trim();
  const disputeAddress = (env?.VITE_DISPUTE_ADDRESS || '').trim();
  const tokenAddress = (env?.VITE_TOKEN_ADDRESS || '').trim();

  return {
    chainId,
    chainIdBigInt: BigInt(chainId),
    network: getNetworkMeta(chainId),
    isExpectedChainAllowed: isAllowedLiveChainId(chainId),
    isExpectedChainMainnet: isMainnetChainId(chainId),
    apiBaseUrl,
    escrowAddress,
    disputeAddress,
    tokenAddress,
  };
}
