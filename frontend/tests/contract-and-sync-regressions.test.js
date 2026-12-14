import { describe, expect, test } from 'bun:test';
import { ethers } from 'ethers';
import { getRuntimeConfig } from '../src/constants/networks.js';
import { ORDER_STATUS } from '../src/constants/orders.js';
import { createInitialDemoState, DEMO_IDENTITIES, DEMO_STORAGE_KEY } from '../src/mocks/demoData.js';
import { syncOrderWithBackend } from '../src/services/api.js';
import {
  disputeAbi,
  escrowAbi,
  executeLiveAction,
  fetchSingleOnChainOrder,
  inspectContractReadiness,
  tokenAbi,
} from '../src/services/blockchain.js';
import { loadDemoState, runDemoAction, switchDemoIdentity } from '../src/services/demo.js';

const ACCOUNT_A = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const ESCROW_ADDR = '0xdc50f80954d13665898C1b1c988109eA438BA303';
const DISPUTE_ADDR = '0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1';
const TOKEN_ADDR = '0xe9be41b0a0AfE06C29f73a755987249D057E0cFa';
const WRONG_ADDR = '0x000000000000000000000000000000000000dEaD';

const escrowIface = new ethers.Interface(escrowAbi);
const disputeIface = new ethers.Interface(disputeAbi);
const tokenIface = new ethers.Interface(tokenAbi);

function createTriadMockProvider(overrides = {}) {
  const {
    chainIdHex = '0xaa36a7',
    accounts = [ACCOUNT_A],
    escrowCode = '0x6001',
    disputeCode = '0x6001',
    tokenCode = '0x6001',
    boundToken = TOKEN_ADDR,
    boundResolver = DISPUTE_ADDR,
    drEscrow = ESCROW_ADDR,
    tokenDecimals = 6,
    tokenSymbol = 'mUSDC',
    tokenName = 'MockUSDC',
    faucetLimit = 10_000_000_000n,
  } = overrides;

  return {
    async request({ method, params = [] }) {
      if (method === 'eth_chainId') return chainIdHex;
      if (method === 'eth_accounts') return accounts;
      if (method === 'eth_getCode') {
        const target = String(params[0] || '').toLowerCase();
        if (target === ESCROW_ADDR.toLowerCase()) return escrowCode;
        if (target === DISPUTE_ADDR.toLowerCase()) return disputeCode;
        if (target === TOKEN_ADDR.toLowerCase()) return tokenCode;
        return '0x';
      }
      if (method === 'eth_call') {
        const tx = params[0] || {};
        const to = String(tx.to || '').toLowerCase();
        const data = String(tx.data || '');

        if (to === ESCROW_ADDR.toLowerCase()) {
          if (data.startsWith(escrowIface.getFunction('token').selector)) {
            return escrowIface.encodeFunctionResult('token', [boundToken]);
          }
          if (data.startsWith(escrowIface.getFunction('resolver').selector)) {
            return escrowIface.encodeFunctionResult('resolver', [boundResolver]);
          }
        }
        if (to === DISPUTE_ADDR.toLowerCase()) {
          if (data.startsWith(disputeIface.getFunction('escrow').selector)) {
            return disputeIface.encodeFunctionResult('escrow', [drEscrow]);
          }
        }
        if (to === TOKEN_ADDR.toLowerCase()) {
          if (data.startsWith(tokenIface.getFunction('decimals').selector)) {
            return tokenIface.encodeFunctionResult('decimals', [tokenDecimals]);
          }
          if (data.startsWith(tokenIface.getFunction('symbol').selector)) {
            return tokenIface.encodeFunctionResult('symbol', [tokenSymbol]);
          }
          if (data.startsWith(tokenIface.getFunction('name').selector)) {
            return tokenIface.encodeFunctionResult('name', [tokenName]);
          }
          if (data.startsWith(tokenIface.getFunction('FAUCET_LIMIT').selector)) {
            return tokenIface.encodeFunctionResult('FAUCET_LIMIT', [faucetLimit]);
          }
        }
      }
      throw new Error(`Unexpected mock RPC method: ${method}`);
    },
  };
}

const SEPOLIA_CONFIG = getRuntimeConfig({
  VITE_CHAIN_ID: '11155111',
  VITE_ESCROW_ADDRESS: ESCROW_ADDR,
  VITE_DISPUTE_ADDRESS: DISPUTE_ADDR,
  VITE_TOKEN_ADDRESS: TOKEN_ADDR,
});

describe('Three-contract cross-binding & precision verification', () => {
  test('succeeds only when all 3 bytecodes, 6 decimals, and all 3 cross-bindings match', async () => {
    const ok = await inspectContractReadiness(createTriadMockProvider(), SEPOLIA_CONFIG);
    expect(ok.ready).toBe(true);
    expect(ok.status).toBe('ready');
    expect(ok.checks.bindingsVerified).toBe(true);
    expect(ok.checks.tokenDecimals).toBe(6);
    expect(ok.checks.tokenSymbol).toBe('mUSDC');
  });

  test('fails with undeployed when any of Escrow, DisputeResolution, or MockUSDC lacks bytecode', async () => {
    const missingDispute = await inspectContractReadiness(
      createTriadMockProvider({ disputeCode: '0x' }),
      SEPOLIA_CONFIG,
    );
    expect(missingDispute.ready).toBe(false);
    expect(missingDispute.status).toBe('undeployed');
    expect(missingDispute.checks.disputeBytecode).toBe(false);
    expect(missingDispute.checks.escrowBytecode).toBe(true);
  });

  test('fails with binding_mismatch on wrong token decimals, unbound resolver, or mismatched cross-links', async () => {
    const badDecimals = await inspectContractReadiness(
      createTriadMockProvider({ tokenDecimals: 18 }),
      SEPOLIA_CONFIG,
    );
    expect(badDecimals.ready).toBe(false);
    expect(badDecimals.status).toBe('binding_mismatch');
    expect(badDecimals.error).toContain('Token precision mismatch');

    const badToken = await inspectContractReadiness(
      createTriadMockProvider({ boundToken: WRONG_ADDR }),
      SEPOLIA_CONFIG,
    );
    expect(badToken.ready).toBe(false);
    expect(badToken.status).toBe('binding_mismatch');
    expect(badToken.error).toContain('Escrow.token()');

    const unboundResolver = await inspectContractReadiness(
      createTriadMockProvider({ boundResolver: ethers.ZeroAddress }),
      SEPOLIA_CONFIG,
    );
    expect(unboundResolver.ready).toBe(false);
    expect(unboundResolver.status).toBe('binding_mismatch');
    expect(unboundResolver.error).toContain('bindResolver');

    const badResolver = await inspectContractReadiness(
      createTriadMockProvider({ boundResolver: WRONG_ADDR }),
      SEPOLIA_CONFIG,
    );
    expect(badResolver.ready).toBe(false);
    expect(badResolver.status).toBe('binding_mismatch');
    expect(badResolver.error).toContain('Escrow.resolver()');

    const badDrEscrow = await inspectContractReadiness(
      createTriadMockProvider({ drEscrow: WRONG_ADDR }),
      SEPOLIA_CONFIG,
    );
    expect(badDrEscrow.ready).toBe(false);
    expect(badDrEscrow.status).toBe('binding_mismatch');
    expect(badDrEscrow.error).toContain('DisputeResolution.escrow()');
  });
});

describe('Wrong-network blocking, direct order lookup & account switch between funding steps', () => {
  test('blocks live financial writes when wallet chain does not match expected testnet', async () => {
    const sepoliaWallet = createTriadMockProvider({ chainIdHex: '0xaa36a7' });
    const hardhatConfig = getRuntimeConfig({
      VITE_CHAIN_ID: '31337',
      VITE_ESCROW_ADDRESS: ESCROW_ADDR,
      VITE_DISPUTE_ADDRESS: DISPUTE_ADDR,
      VITE_TOKEN_ADDRESS: TOKEN_ADDR,
    });

    await expect(
      executeLiveAction(
        'fund',
        { orderId: '1' },
        {
          provider: sepoliaWallet,
          expectedAccount: ACCOUNT_A,
          expectedChainId: 31337,
          config: hardhatConfig,
        },
      ),
    ).rejects.toThrow('Your wallet is connected to Ethereum Sepolia');
  });

  test('fetchSingleOnChainOrder rejects invalid order IDs before issuing RPC requests', async () => {
    let rpcCalled = false;
    const guardProvider = {
      async request() {
        rpcCalled = true;
        return null;
      },
    };

    const zeroRes = await fetchSingleOnChainOrder(guardProvider, '0', SEPOLIA_CONFIG);
    expect(zeroRes.ok).toBe(false);
    expect(zeroRes.error).toContain('positive integer');

    const badRes = await fetchSingleOnChainOrder(guardProvider, 'abc', SEPOLIA_CONFIG);
    expect(badRes.ok).toBe(false);
    expect(rpcCalled).toBe(false);
  });

  test('blocks funding if account switches after Step 1 and resumes cleanly without duplicate orders on employer return', () => {
    const now = 1_760_000_000;
    let state = createInitialDemoState(now);
    const initialCount = state.orders.length;

    const created = runDemoAction(
      state,
      'createOrder',
      {
        freelancer: DEMO_IDENTITIES[1].address,
        primaryArbitrator: DEMO_IDENTITIES[2].address,
        backupArbitrator: DEMO_IDENTITIES[3].address,
        termsHash: ethers.id('Step switch safety test'),
        reviewWindow: 86400,
        arbitrationWindow: 172800,
        totalAmount: 400_000_000n,
        milestones: [{ amount: 400_000_000n, dueAt: now + 86400 * 5 }],
      },
      now,
    );
    state = created.state;
    const orderId = created.orderId;
    expect(state.orders.length).toBe(initialCount + 1);

    // Switch to Freelancer between Step 1 and Step 2/3 -> funding must be rejected
    state = switchDemoIdentity(state, 'freelancer');
    expect(() => runDemoAction(state, 'fund', { orderId }, now)).toThrow('Only the employer');
    expect(state.orders.length).toBe(initialCount + 1);

    // Return to Employer -> approve exact amount & fund the SAME order without creating a duplicate
    state = switchDemoIdentity(state, 'employer');
    state = runDemoAction(state, 'approve', { orderId, amountUnits: 400_000_000n }, now).state;
    const funded = runDemoAction(state, 'fund', { orderId }, now);
    expect(funded.order.id).toBe(orderId);
    expect(funded.order.status).toBe(ORDER_STATUS.ACTIVE);
    expect(funded.state.orders.length).toBe(initialCount + 1);
  });
});

describe('Failed backend sync retry & Demo/Live storage isolation', () => {
  test('retries backend synchronization safely after HTTP 503 without repeating on-chain transactions', async () => {
    const originalFetch = globalThis.fetch;
    let fetchCalls = 0;

    globalThis.fetch = async () => {
      fetchCalls += 1;
      if (fetchCalls === 1) {
        return new Response(JSON.stringify({ error: 'Database temporarily unavailable' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          data: {
            order: {
              chain_id: '11155111',
              contract_address: ESCROW_ADDR,
              id: 1,
              employer_address: DEMO_IDENTITIES[0].address,
              freelancer_address: DEMO_IDENTITIES[1].address,
              primary_arbitrator: DEMO_IDENTITIES[2].address,
              backup_arbitrator: DEMO_IDENTITIES[3].address,
              terms_hash: ethers.id('terms'),
              review_window: 86400,
              arbitration_window: 172800,
              total_amount: '1000000000',
              milestone_count: 1,
              settled_count: 0,
              status: 1,
            },
            milestones: [
              {
                idx: 0,
                amount: '1000000000',
                due_at: 1800000000,
                delivery_hash: ethers.ZeroHash,
                review_end: 0,
                to_freelancer: '0',
                to_employer: '0',
                status: 1,
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    try {
      const firstAttempt = await syncOrderWithBackend('1', 'http://127.0.0.1:4000');
      expect(firstAttempt.ok).toBe(false);
      expect(firstAttempt.error).toContain('Database temporarily unavailable');

      const retryAttempt = await syncOrderWithBackend('1', 'http://127.0.0.1:4000');
      expect(retryAttempt.ok).toBe(true);
      expect(retryAttempt.order?.id).toBe('1');
      expect(retryAttempt.order?.source).toBe('backend_projection');
      expect(fetchCalls).toBe(2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('loadDemoState discards legacy v1 or corrupted storage cleanly without leaking invalid data', () => {
    const map = new Map();
    const storage = {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
    };

    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ version: 1, orders: [{ id: '99' }] }));
    const loaded = loadDemoState(storage);
    expect(loaded.version).toBe(2);
    expect(loaded.orders.length).toBe(6);

    storage.setItem(DEMO_STORAGE_KEY, '{not-valid-json');
    const recovered = loadDemoState(storage);
    expect(recovered.version).toBe(2);
    expect(recovered.orders.length).toBe(6);
  });
});
