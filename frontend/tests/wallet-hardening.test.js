import { describe, expect, test } from 'bun:test';
import { ethers } from 'ethers';
import {
  ALLOWED_LIVE_CHAIN_IDS,
  getExplorerTxUrl,
  getNetworkMeta,
  getRuntimeConfig,
  isAllowedLiveChainId,
  isMainnetChainId,
  isNetworkCompatible,
  parseChainId,
} from '../src/constants/networks.js';
import {
  decodeCustomRevert,
  errorFragments,
  executeLiveAction,
  formatWalletError,
  inspectContractReadiness,
  readWalletState,
  switchWalletNetwork,
  validateLiveContractConfig,
} from '../src/services/blockchain.js';
import {
  createSessionController,
  readUserDisconnectedFlag,
  validateConfirmationContext,
  writeUserDisconnectedFlag,
} from '../src/utils/walletSession.js';

const ACCOUNT_A = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const ACCOUNT_B = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const ESCROW_ADDR = '0xdc50f80954d13665898C1b1c988109eA438BA303';
const DISPUTE_ADDR = '0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1';
const TOKEN_ADDR = '0xe9be41b0a0AfE06C29f73a755987249D057E0cFa';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('Network metadata, allowlist & Mainnet prohibition', () => {
  test('explicitly identifies Mainnet, Hardhat Local, Sepolia, and unknown networks', () => {
    const mainnet = getNetworkMeta(1);
    expect(mainnet.name).toBe('Ethereum Mainnet');
    expect(mainnet.isTestnet).toBe(false);
    expect(mainnet.isMainnet).toBe(true);
    expect(mainnet.isSupportedForPrototype).toBe(false);

    const hardhat = getNetworkMeta(31337);
    expect(hardhat.isTestnet).toBe(true);
    expect(hardhat.isSupportedForPrototype).toBe(true);

    const sepolia = getNetworkMeta(11155111);
    expect(sepolia.isTestnet).toBe(true);
    expect(sepolia.isSupportedForPrototype).toBe(true);

    // Unknown network must NOT be automatically classified as a testnet
    const unknown = getNetworkMeta(137);
    expect(unknown.isTestnet).toBe(false);
    expect(unknown.isSupportedForPrototype).toBe(false);
  });

  test('enforces strict allowlist and prohibits Mainnet even if VITE_CHAIN_ID=1', () => {
    expect(ALLOWED_LIVE_CHAIN_IDS).toEqual([31337, 11155111]);
    expect(isMainnetChainId('0x1')).toBe(true);
    expect(isAllowedLiveChainId(1)).toBe(false);
    expect(isAllowedLiveChainId(137)).toBe(false);
    expect(isAllowedLiveChainId(31337)).toBe(true);
    expect(isAllowedLiveChainId(11155111)).toBe(true);

    expect(isNetworkCompatible(1, 1)).toBe(false);
    expect(isNetworkCompatible(137, 137)).toBe(false);
    expect(isNetworkCompatible(11155111, 31337)).toBe(false);
    expect(isNetworkCompatible(31337, 31337)).toBe(true);
    expect(isNetworkCompatible('0xaa36a7', 11155111)).toBe(true);

    const misconfigured = getRuntimeConfig({ VITE_CHAIN_ID: '1' });
    expect(misconfigured.isExpectedChainAllowed).toBe(false);
    expect(misconfigured.isExpectedChainMainnet).toBe(true);

    expect(getExplorerTxUrl(1, '0x' + 'a'.repeat(64))).toBeNull();
    expect(getExplorerTxUrl(11155111, '0x' + 'a'.repeat(64))).toContain('sepolia.etherscan.io');
  });

  test('parses hex, decimal, and BigInt chain IDs safely', () => {
    expect(parseChainId('0x7a69')).toBe(31337);
    expect(parseChainId('0xaa36a7')).toBe(11155111);
    expect(parseChainId(31337n)).toBe(31337);
    expect(parseChainId('invalid')).toBeNull();
    expect(parseChainId(0)).toBeNull();
  });
});

describe('Three-contract readiness & decoupled wallet hydration', () => {
  test('readWalletState uses non-prompting eth_accounts and eth_chainId only', async () => {
    const calledMethods = [];
    const mockProvider = {
      async request({ method }) {
        calledMethods.push(method);
        if (method === 'eth_accounts') return [ACCOUNT_A.toLowerCase()];
        if (method === 'eth_chainId') return '0xaa36a7';
        throw new Error(`Unexpected method ${method}`);
      },
    };

    const state = await readWalletState(mockProvider);
    expect(calledMethods).toEqual(['eth_accounts', 'eth_chainId']);
    expect(state.account).toBe(ACCOUNT_A);
    expect(state.chainId).toBe(11155111);
  });

  test('persists explicit app-level disconnect flag cleanly', () => {
    const storage = createMemoryStorage();
    expect(readUserDisconnectedFlag(storage)).toBe(false);
    writeUserDisconnectedFlag(true, storage);
    expect(readUserDisconnectedFlag(storage)).toBe(true);
    writeUserDisconnectedFlag(false, storage);
    expect(readUserDisconnectedFlag(storage)).toBe(false);
  });

  test('validateLiveContractConfig checks all three required addresses (Escrow, DisputeResolution, MockUSDC)', () => {
    const allValid = validateLiveContractConfig(
      getRuntimeConfig({
        VITE_ESCROW_ADDRESS: ESCROW_ADDR,
        VITE_DISPUTE_ADDRESS: DISPUTE_ADDR,
        VITE_TOKEN_ADDRESS: TOKEN_ADDR,
      }),
    );
    expect(allValid.valid).toBe(true);
    expect(allValid.addresses.escrow).toBe(ESCROW_ADDR);
    expect(allValid.addresses.dispute).toBe(DISPUTE_ADDR);
    expect(allValid.addresses.token).toBe(TOKEN_ADDR);

    const missingDispute = validateLiveContractConfig(
      getRuntimeConfig({
        VITE_ESCROW_ADDRESS: ESCROW_ADDR,
        VITE_DISPUTE_ADDRESS: '',
        VITE_TOKEN_ADDRESS: TOKEN_ADDR,
      }),
    );
    expect(missingDispute.valid).toBe(false);
    expect(missingDispute.status).toBe('unconfigured');
    expect(missingDispute.missing).toEqual(['VITE_DISPUTE_ADDRESS']);

    const badFormat = validateLiveContractConfig(
      getRuntimeConfig({
        VITE_ESCROW_ADDRESS: 'not-an-address',
        VITE_DISPUTE_ADDRESS: DISPUTE_ADDR,
        VITE_TOKEN_ADDRESS: TOKEN_ADDR,
      }),
    );
    expect(badFormat.valid).toBe(false);
    expect(badFormat.status).toBe('invalid_config');
  });

  test('inspectContractReadiness returns structured status on Mainnet, wrong network, or missing contract addresses', async () => {
    const sepoliaProvider = {
      async request({ method }) {
        if (method === 'eth_chainId') return '0xaa36a7';
        return null;
      },
    };

    const wrongNet = await inspectContractReadiness(
      sepoliaProvider,
      getRuntimeConfig({ VITE_CHAIN_ID: '31337' }),
    );
    expect(wrongNet.ready).toBe(false);
    expect(wrongNet.status).toBe('wrong_network');
    expect(wrongNet.walletChainId).toBe(11155111);

    const mainnetProvider = {
      async request({ method }) {
        if (method === 'eth_chainId') return '0x1';
        return null;
      },
    };
    const mainnetRes = await inspectContractReadiness(
      mainnetProvider,
      getRuntimeConfig({
        VITE_CHAIN_ID: '1',
        VITE_ESCROW_ADDRESS: ESCROW_ADDR,
        VITE_DISPUTE_ADDRESS: DISPUTE_ADDR,
        VITE_TOKEN_ADDRESS: TOKEN_ADDR,
      }),
    );
    expect(mainnetRes.ready).toBe(false);
    expect(mainnetRes.status).toBe('mainnet_blocked');

    const unconfiguredRes = await inspectContractReadiness(
      sepoliaProvider,
      getRuntimeConfig({
        VITE_CHAIN_ID: '11155111',
        VITE_ESCROW_ADDRESS: ESCROW_ADDR,
        VITE_DISPUTE_ADDRESS: '',
        VITE_TOKEN_ADDRESS: '',
      }),
    );
    expect(unconfiguredRes.ready).toBe(false);
    expect(unconfiguredRes.status).toBe('unconfigured');
    expect(unconfiguredRes.error).toContain('VITE_DISPUTE_ADDRESS');
    expect(unconfiguredRes.error).toContain('VITE_TOKEN_ADDRESS');
  });
});

describe('Network switching & Mainnet safety', () => {
  test('switches chain via wallet_switchEthereumChain and adds Hardhat on 4902', async () => {
    const calls = [];
    const provider = {
      async request(req) {
        calls.push(req);
        if (req.method === 'wallet_switchEthereumChain') {
          const err = new Error('Unrecognized chain ID');
          err.code = 4902;
          throw err;
        }
        return null;
      },
    };

    const res = await switchWalletNetwork(provider, 31337);
    expect(res.ok).toBe(true);
    expect(res.added).toBe(true);
    expect(calls[0]).toEqual({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x7a69' }],
    });
    expect(calls[1].method).toBe('wallet_addEthereumChain');
  });

  test('prohibits switching to Mainnet/unknown and never invents Sepolia RPC on 4902', async () => {
    const provider = {
      async request({ method }) {
        if (method === 'wallet_switchEthereumChain') {
          const err = new Error('Missing chain');
          err.code = 4902;
          throw err;
        }
        throw new Error('Should not add Sepolia with invented RPC');
      },
    };
    await expect(switchWalletNetwork(provider, 1)).rejects.toThrow('Ethereum Mainnet is not supported');
    await expect(switchWalletNetwork(provider, 137)).rejects.toThrow('supported testnet allowlist');
    await expect(switchWalletNetwork(provider, 11155111)).rejects.toThrow('Show test networks');
  });
});

describe('Session race-condition guards & 3-contract confirmation context invalidation', () => {
  test('discards stale async responses after newer request or session invalidation', () => {
    const ctrl = createSessionController();
    const req1 = ctrl.beginRequest();
    const req2 = ctrl.beginRequest();

    expect(ctrl.isCurrentRequest(req1)).toBe(false);
    expect(ctrl.isCurrentRequest(req2)).toBe(true);

    ctrl.invalidateSession();
    expect(ctrl.isCurrentRequest(req2)).toBe(false);
    expect(ctrl.isCurrentSession(req2)).toBe(false);
  });

  test('invalidates confirmation if account, chain, any of the 3 contract addresses, mode, or session changes', () => {
    const base = {
      mode: 'live',
      sessionGen: 2,
      isConnected: true,
      account: ACCOUNT_A,
      walletChainId: 11155111,
      expectedChainId: 11155111,
      escrowAddress: ESCROW_ADDR,
      disputeAddress: DISPUTE_ADDR,
      tokenAddress: TOKEN_ADDR,
      canPerformLiveWrites: true,
    };

    expect(validateConfirmationContext(base, { ...base }).valid).toBe(true);
    expect(validateConfirmationContext(base, { ...base, account: ACCOUNT_B }).valid).toBe(false);
    expect(validateConfirmationContext(base, { ...base, walletChainId: 31337 }).valid).toBe(false);
    expect(validateConfirmationContext(base, { ...base, escrowAddress: ACCOUNT_B }).valid).toBe(false);
    expect(validateConfirmationContext(base, { ...base, disputeAddress: ACCOUNT_B }).valid).toBe(false);
    expect(validateConfirmationContext(base, { ...base, tokenAddress: ACCOUNT_B }).valid).toBe(false);
    expect(validateConfirmationContext(base, { ...base, mode: 'demo' }).valid).toBe(false);
    expect(validateConfirmationContext(base, { ...base, sessionGen: 3 }).valid).toBe(false);
    expect(validateConfirmationContext(base, { ...base, canPerformLiveWrites: false }).valid).toBe(false);
  });
});

describe('Hardened executeLiveAction pre-flight & custom revert decoding', () => {
  test('rejects write if active signer drifted or wallet is on Mainnet', async () => {
    const driftedProvider = {
      async request({ method }) {
        if (method === 'eth_accounts') return [ACCOUNT_B];
        if (method === 'eth_chainId') return '0xaa36a7';
        return null;
      },
    };

    await expect(
      executeLiveAction(
        'withdraw',
        { orderId: '1' },
        {
          provider: driftedProvider,
          expectedAccount: ACCOUNT_A,
          expectedChainId: 11155111,
          config: getRuntimeConfig({
            VITE_CHAIN_ID: '11155111',
            VITE_ESCROW_ADDRESS: ESCROW_ADDR,
            VITE_DISPUTE_ADDRESS: DISPUTE_ADDR,
            VITE_TOKEN_ADDRESS: TOKEN_ADDR,
          }),
        },
      ),
    ).rejects.toThrow('Active MetaMask account changed before signing');

    const mainnetProvider = {
      async request({ method }) {
        if (method === 'eth_accounts') return [ACCOUNT_A];
        if (method === 'eth_chainId') return '0x1';
        return null;
      },
    };

    await expect(
      executeLiveAction(
        'withdraw',
        { orderId: '1' },
        {
          provider: mainnetProvider,
          expectedAccount: ACCOUNT_A,
          expectedChainId: 1,
          config: getRuntimeConfig({
            VITE_CHAIN_ID: '1',
            VITE_ESCROW_ADDRESS: ESCROW_ADDR,
            VITE_DISPUTE_ADDRESS: DISPUTE_ADDR,
            VITE_TOKEN_ADDRESS: TOKEN_ADDR,
          }),
        },
      ),
    ).rejects.toThrow('Ethereum Mainnet is not supported');
  });

  test('decodes canonical Solidity custom errors and formats context-aware messages', () => {
    const iface = new ethers.Interface(errorFragments);

    const invalidSplitData = iface.encodeErrorResult('InvalidSplit', []);
    const decodedSplit = decodeCustomRevert({ data: invalidSplitData });
    expect(decodedSplit?.name).toBe('InvalidSplit');
    expect(formatWalletError({ data: invalidSplitData }, 'transaction')).toContain('InvalidSplit');

    const dupEvData = iface.encodeErrorResult('DuplicateEvidence', []);
    expect(formatWalletError({ info: { error: { data: dupEvData } } }, 'transaction')).toContain(
      'DuplicateEvidence',
    );

    const allowData = iface.encodeErrorResult('ERC20InsufficientAllowance', [
      ESCROW_ADDR,
      100n,
      500n,
    ]);
    expect(formatWalletError({ data: allowData }, 'transaction')).toContain('allowance');

    const err4001 = { code: 4001, message: 'User rejected' };
    expect(formatWalletError(err4001, 'connect')).toBe(
      "Wallet connection was declined. You can reconnect whenever you're ready.",
    );
    expect(formatWalletError(err4001, 'network_switch')).toBe('Network switch was cancelled.');
    expect(formatWalletError(err4001, 'transaction')).toBe(
      'Transaction request was rejected in MetaMask.',
    );
  });
});
