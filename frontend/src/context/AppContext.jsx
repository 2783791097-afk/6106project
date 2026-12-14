import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getNetworkMeta,
  getRuntimeConfig,
  isAllowedLiveChainId,
  isMainnetChainId,
  isNetworkCompatible,
  parseChainId,
} from '../constants/networks.js';
import {
  FAUCET_LIMIT_UNITS,
  TOKEN_DECIMALS,
  TOKEN_NAME,
  TOKEN_SYMBOL,
  TX_STATE,
} from '../constants/orders.js';
import { DEMO_IDENTITIES } from '../mocks/demoData.js';
import {
  getDemoIdentityById,
  getDemoTokenAllowance,
  getDemoTokenBalance,
  loadDemoState,
  resetDemoState,
  runDemoAction,
  saveDemoState,
  switchDemoIdentity,
} from '../services/demo.js';
import {
  executeLiveAction,
  fetchLiveChainSnapshot,
  fetchSingleOnChainOrder,
  formatWalletError,
  inspectContractReadiness,
  isWalletRejectedError,
  normalizeAccountAddress,
  readWalletState,
  requestWalletAccounts,
  switchWalletNetwork,
  validateLiveContractConfig,
} from '../services/blockchain.js';
import {
  attachProviderListeners,
  createWalletProviderDiscovery,
} from '../services/walletProvider.js';
import { checkBackendHealth, syncOrderWithBackend } from '../services/api.js';
import { shortenAddress } from '../utils/format.js';
import { sameAddress } from '../utils/permissions.js';
import {
  createSessionController,
  readUserDisconnectedFlag,
  writeUserDisconnectedFlag,
} from '../utils/walletSession.js';

const SESSION_MODE_KEY = 'escrowflow_session_mode';

const INITIAL_TX_FEEDBACK = {
  state: TX_STATE.IDLE,
  actionLabel: '',
  message: '',
  txHash: '',
  simRef: '',
  chainId: null,
  orderId: null,
  syncFailed: false,
  isDemo: false,
};

const DEFAULT_TOKEN_META = {
  name: TOKEN_NAME,
  symbol: TOKEN_SYMBOL,
  decimals: TOKEN_DECIMALS,
  faucetLimit: FAUCET_LIMIT_UNITS,
};

const INITIAL_LIVE_STATE = {
  // Wallet authorization layer (strictly independent of contracts & backend)
  walletStatus: 'disconnected', // 'disconnected' | 'connecting' | 'connected'
  account: '',
  walletChainId: null,
  walletError: '',
  walletErrorTone: 'danger',
  walletNotice: '',
  switchingNetwork: false,

  // Three-contract readiness layer (Escrow, DisputeResolution, MockUSDC)
  contractStatus: 'idle', // 'idle' | 'checking' | 'ready' | 'wrong_network' | 'mainnet_blocked' | 'unconfigured' | 'invalid_config' | 'undeployed' | 'binding_mismatch' | 'rpc_error' | 'no_provider'
  contractError: '',
  contractChecks: null,
  escrowAddress: '',
  disputeAddress: '',
  tokenAddress: '',
  tokenMeta: DEFAULT_TOKEN_META,

  // Live chain balances & orders layer (null when unavailable — never fake zeros)
  ordersStatus: 'idle', // 'idle' | 'loading' | 'loaded' | 'unavailable' | 'error'
  orders: [],
  totalOrdersCount: 0,
  isTruncated: false,
  windowSize: 100,
  chainNow: null,
  tokenBalance: null,
  tokenAllowance: null,
  gasBalanceWei: null,
  lastRefreshedAt: null,

  // Off-chain backend projection layer
  backendStatus: 'unknown', // 'unknown' | 'checking' | 'online' | 'offline'
  backendMessage: '',
};

function readInitialMode() {
  if (typeof window === 'undefined') return 'live';
  try {
    return window.sessionStorage.getItem(SESSION_MODE_KEY) === 'demo' ? 'demo' : 'live';
  } catch {
    return 'live';
  }
}

export const AppContext = createContext(null);

export function AppProvider({ children }) {
  const runtimeConfig = useMemo(() => getRuntimeConfig(), []);
  const contractConfigCheck = useMemo(
    () => validateLiveContractConfig(runtimeConfig),
    [runtimeConfig],
  );

  const [mode, setMode] = useState(readInitialMode);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  // Isolated Demo Mode state
  const [demoState, setDemoState] = useState(() => loadDemoState());
  const [demoNow, setDemoNow] = useState(() => Math.floor(Date.now() / 1000));

  // Selected EIP-1193 provider state (EIP-6963 io.metamask preferred, safe legacy fallback)
  const [providerState, setProviderState] = useState({
    provider: null,
    name: '',
    rdns: '',
    uuid: '',
    source: 'none',
    available: false,
    announcedCount: 0,
  });
  const selectedProviderRef = useRef(null);

  // Isolated Live Mode state
  const [liveState, setLiveState] = useState(INITIAL_LIVE_STATE);
  const liveStateRef = useRef(liveState);
  useEffect(() => {
    liveStateRef.current = liveState;
  }, [liveState]);

  const [sessionGen, setSessionGen] = useState(1);
  const sessionControllerRef = useRef(null);
  if (!sessionControllerRef.current) {
    sessionControllerRef.current = createSessionController();
  }

  const invalidateLiveSession = useCallback(() => {
    const next = sessionControllerRef.current.invalidateSession();
    setSessionGen(next.sessionGen);
    return next;
  }, []);

  const healthAbortRef = useRef(null);
  const isAuthorizingRef = useRef(false);
  const [txFeedback, setTxFeedback] = useState(INITIAL_TX_FEEDBACK);
  const busyRef = useRef(false);
  const [isBusy, setIsBusy] = useState(false);

  const persistSessionMode = useCallback((nextMode) => {
    try {
      window.sessionStorage.setItem(SESSION_MODE_KEY, nextMode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const clearTxFeedback = useCallback(() => {
    setTxFeedback(INITIAL_TX_FEEDBACK);
  }, []);

  const clearWalletMessages = useCallback(() => {
    setLiveState((prev) => ({
      ...prev,
      walletError: '',
      walletNotice: '',
    }));
  }, []);

  // Cancelable backend health check (non-blocking, session-guarded)
  const refreshBackendHealth = useCallback(
    async (sessionToken) => {
      if (healthAbortRef.current) {
        healthAbortRef.current.abort();
      }
      const abortController = new AbortController();
      healthAbortRef.current = abortController;

      setLiveState((prev) => ({ ...prev, backendStatus: 'checking' }));
      const health = await checkBackendHealth(runtimeConfig.apiBaseUrl, {
        signal: abortController.signal,
      });

      if (health.aborted || !sessionControllerRef.current.isCurrentSession(sessionToken)) {
        return false;
      }

      setLiveState((prev) => ({
        ...prev,
        backendStatus: health.available ? 'online' : 'offline',
        backendMessage: health.available
          ? 'Off-chain indexer projection is reachable.'
          : health.error || 'Off-chain indexer unavailable. On-chain contract state remains authoritative.',
      }));
      return health.available;
    },
    [runtimeConfig.apiBaseUrl],
  );

  /**
   * Evaluates network compatibility, verifies all 3 deployed contracts + bindings,
   * and loads live token/gas balances, chain timestamp, and on-chain milestone orders.
   * NEVER clears wallet connection state (`account`, `walletStatus`) on contract/network/RPC failure.
   */
  const evaluateContractAndLoadOrders = useCallback(
    async (provider, accountAddress, knownChainId = null) => {
      const token = sessionControllerRef.current.beginRequest();

      if (!provider || !accountAddress) {
        setLiveState((prev) => ({
          ...prev,
          contractStatus: 'idle',
          contractError: '',
          contractChecks: null,
          escrowAddress: '',
          disputeAddress: '',
          tokenAddress: '',
          ordersStatus: 'idle',
          orders: [],
          totalOrdersCount: 0,
          isTruncated: false,
          chainNow: null,
          tokenBalance: null,
          tokenAllowance: null,
          gasBalanceWei: null,
        }));
        return { ok: false };
      }

      setLiveState((prev) => ({
        ...prev,
        contractStatus: 'checking',
        contractError: '',
        ordersStatus: 'loading',
      }));

      try {
        const readiness = await inspectContractReadiness(provider, runtimeConfig, knownChainId);

        if (!sessionControllerRef.current.isCurrentRequest(token)) {
          return { ok: false, stale: true };
        }

        if (readiness.walletChainId !== null) {
          setLiveState((prev) => ({
            ...prev,
            walletChainId: readiness.walletChainId,
          }));
        }

        if (!readiness.ready || !readiness.ctx) {
          setLiveState((prev) => ({
            ...prev,
            walletChainId: readiness.walletChainId ?? prev.walletChainId,
            contractStatus: readiness.status,
            contractError: readiness.error,
            contractChecks: readiness.checks || null,
            escrowAddress: '',
            disputeAddress: '',
            tokenAddress: '',
            ordersStatus: 'unavailable',
            orders: [],
            totalOrdersCount: 0,
            isTruncated: false,
            chainNow: null,
            tokenBalance: null,
            tokenAllowance: null,
            gasBalanceWei: null,
          }));
          return { ok: false, status: readiness.status, error: readiness.error };
        }

        const fetched = await fetchLiveChainSnapshot(readiness.ctx);
        if (!sessionControllerRef.current.isCurrentRequest(token)) {
          return { ok: false, stale: true };
        }

        setLiveState((prev) => ({
          ...prev,
          account: readiness.ctx.account,
          walletChainId: readiness.ctx.chainId,
          contractStatus: 'ready',
          contractError: '',
          contractChecks: readiness.checks || null,
          escrowAddress: readiness.ctx.addresses.escrow,
          disputeAddress: readiness.ctx.addresses.dispute,
          tokenAddress: readiness.ctx.addresses.token,
          tokenMeta: readiness.ctx.tokenMeta || DEFAULT_TOKEN_META,
          ordersStatus: 'loaded',
          orders: fetched.orders,
          totalOrdersCount: fetched.totalOrdersCount,
          isTruncated: fetched.isTruncated,
          windowSize: fetched.windowSize,
          chainNow: fetched.chainNow,
          tokenBalance: fetched.tokenBalance,
          tokenAllowance: fetched.tokenAllowance,
          gasBalanceWei: fetched.gasBalanceWei,
          lastRefreshedAt: new Date().toISOString(),
        }));

        // Non-blocking backend projection health check
        refreshBackendHealth(token);
        return { ok: true, ctx: readiness.ctx };
      } catch (err) {
        if (!sessionControllerRef.current.isCurrentRequest(token)) {
          return { ok: false, stale: true };
        }
        const message = formatWalletError(err, 'contract');
        setLiveState((prev) => ({
          ...prev,
          contractStatus: 'rpc_error',
          contractError: message,
          contractChecks: null,
          escrowAddress: '',
          disputeAddress: '',
          tokenAddress: '',
          ordersStatus: 'error',
          orders: [],
          totalOrdersCount: 0,
          isTruncated: false,
          chainNow: null,
          tokenBalance: null,
          tokenAllowance: null,
          gasBalanceWei: null,
        }));
        return { ok: false, error: message };
      }
    },
    [refreshBackendHealth, runtimeConfig],
  );

  /**
   * Non-prompting wallet hydration via eth_accounts & eth_chainId.
   * Respects explicit app-level Disconnect across page reloads.
   */
  const hydrateWalletFromProvider = useCallback(
    async (provider) => {
      if (!provider) return;
      const token = sessionControllerRef.current.beginRequest();

      const state = await readWalletState(provider);
      if (!sessionControllerRef.current.isCurrentRequest(token)) {
        return;
      }

      const userExplicitlyDisconnected = readUserDisconnectedFlag();

      if (userExplicitlyDisconnected || !state.account) {
        setLiveState((prev) => ({
          ...prev,
          walletStatus: 'disconnected',
          account: '',
          walletChainId: state.chainId,
          contractStatus: 'idle',
          contractError: '',
          contractChecks: null,
          escrowAddress: '',
          disputeAddress: '',
          tokenAddress: '',
          ordersStatus: 'idle',
          orders: [],
          totalOrdersCount: 0,
          isTruncated: false,
          chainNow: null,
          tokenBalance: null,
          tokenAllowance: null,
          gasBalanceWei: null,
        }));
        return;
      }

      setLiveState((prev) => ({
        ...prev,
        walletStatus: 'connected',
        account: state.account,
        walletChainId: state.chainId,
        walletError: '',
        walletNotice: '',
      }));

      if (modeRef.current === 'live') {
        await evaluateContractAndLoadOrders(provider, state.account, state.chainId);
      }
    },
    [evaluateContractAndLoadOrders],
  );

  // 1. Discover EIP-6963 MetaMask provider (with safe legacy fallback)
  useEffect(() => {
    const discovery = createWalletProviderDiscovery(
      typeof window !== 'undefined' ? window : null,
    );

    const applySnapshot = (snapshot) => {
      const sel = snapshot.selected;
      const prevProvider = selectedProviderRef.current;

      setProviderState({
        provider: sel.provider,
        name: sel.name,
        rdns: sel.rdns,
        uuid: sel.uuid,
        source: sel.source,
        available: sel.available,
        announcedCount: snapshot.announced.length,
      });

      if (sel.provider !== prevProvider) {
        selectedProviderRef.current = sel.provider;
        invalidateLiveSession();
        if (sel.provider) {
          hydrateWalletFromProvider(sel.provider);
        }
      }
    };

    const unsubscribe = discovery.subscribe(applySnapshot);
    applySnapshot(discovery.getSnapshot());

    return () => {
      unsubscribe();
      discovery.destroy();
      if (healthAbortRef.current) {
        healthAbortRef.current.abort();
      }
    };
  }, [hydrateWalletFromProvider, invalidateLiveSession]);

  // 2. Attach EIP-1193 listeners strictly to the selected provider object
  useEffect(() => {
    const provider = providerState.provider;
    if (!provider) return undefined;

    const cleanup = attachProviderListeners(provider, {
      onAccountsChanged: (rawAccounts) => {
        const accounts = Array.isArray(rawAccounts)
          ? rawAccounts.map(normalizeAccountAddress).filter(Boolean)
          : [];
        const nextAccount = accounts[0] || '';
        const prevAccount = liveStateRef.current.account;

        if (isAuthorizingRef.current && nextAccount) {
          return;
        }
        if (nextAccount && prevAccount && sameAddress(nextAccount, prevAccount)) {
          return;
        }
        if (!prevAccount && readUserDisconnectedFlag() && nextAccount) {
          return;
        }

        invalidateLiveSession();

        if (!nextAccount) {
          writeUserDisconnectedFlag(false);
          setLiveState((prev) => ({
            ...prev,
            walletStatus: 'disconnected',
            account: '',
            walletError: '',
            walletNotice:
              modeRef.current === 'live'
                ? 'MetaMask disconnected or locked. Connect Wallet when you are ready.'
                : '',
            contractStatus: 'idle',
            contractError: '',
            contractChecks: null,
            escrowAddress: '',
            disputeAddress: '',
            tokenAddress: '',
            ordersStatus: 'idle',
            orders: [],
            totalOrdersCount: 0,
            isTruncated: false,
            chainNow: null,
            tokenBalance: null,
            tokenAllowance: null,
            gasBalanceWei: null,
          }));
          setTxFeedback((prev) => (prev.isDemo ? prev : INITIAL_TX_FEEDBACK));
          return;
        }

        const notice =
          prevAccount && modeRef.current === 'live'
            ? `Active MetaMask account switched to ${shortenAddress(nextAccount)}. Balances, orders, and permissions were reloaded.`
            : '';

        setLiveState((prev) => ({
          ...prev,
          walletStatus: 'connected',
          account: nextAccount,
          walletError: '',
          walletNotice: notice,
          contractStatus: 'idle',
          contractError: '',
          contractChecks: null,
          escrowAddress: '',
          disputeAddress: '',
          tokenAddress: '',
          ordersStatus: 'idle',
          orders: [],
          totalOrdersCount: 0,
          isTruncated: false,
          chainNow: null,
          tokenBalance: null,
          tokenAllowance: null,
          gasBalanceWei: null,
        }));

        if (modeRef.current === 'live') {
          evaluateContractAndLoadOrders(provider, nextAccount, liveStateRef.current.walletChainId);
        }
      },

      onChainChanged: (rawChainId) => {
        const nextChainId = parseChainId(rawChainId);
        invalidateLiveSession();

        setLiveState((prev) => ({
          ...prev,
          walletChainId: nextChainId,
          walletError: '',
          switchingNetwork: false,
          contractStatus: 'idle',
          contractError: '',
          contractChecks: null,
          escrowAddress: '',
          disputeAddress: '',
          tokenAddress: '',
          ordersStatus: 'idle',
          orders: [],
          totalOrdersCount: 0,
          isTruncated: false,
          chainNow: null,
          tokenBalance: null,
          tokenAllowance: null,
          gasBalanceWei: null,
        }));

        const activeAccount = liveStateRef.current.account;
        if (modeRef.current === 'live' && activeAccount && !readUserDisconnectedFlag()) {
          evaluateContractAndLoadOrders(provider, activeAccount, nextChainId);
        }
      },

      onConnect: (connectInfo) => {
        const connectedChain = parseChainId(connectInfo?.chainId);
        if (connectedChain !== null) {
          setLiveState((prev) => ({
            ...prev,
            walletChainId: connectedChain,
          }));
        }
      },

      onDisconnect: () => {
        if (modeRef.current === 'live' && liveStateRef.current.account) {
          invalidateLiveSession();
          setLiveState((prev) => ({
            ...prev,
            contractStatus: 'rpc_error',
            contractError:
              'MetaMask lost connection to the active network RPC. Verify your network connection and retry.',
            ordersStatus: 'unavailable',
            orders: [],
            tokenBalance: null,
            tokenAllowance: null,
            gasBalanceWei: null,
          }));
        }
      },
    });

    return cleanup;
  }, [providerState.provider, evaluateContractAndLoadOrders, invalidateLiveSession]);

  // Mode transitions
  const enterDemoMode = useCallback(() => {
    invalidateLiveSession();
    if (healthAbortRef.current) healthAbortRef.current.abort();
    setMode('demo');
    persistSessionMode('demo');
    setDemoState(loadDemoState());
    setDemoNow(Math.floor(Date.now() / 1000));
    setTxFeedback(INITIAL_TX_FEEDBACK);
  }, [invalidateLiveSession, persistSessionMode]);

  const enterLiveMode = useCallback(() => {
    invalidateLiveSession();
    setMode('live');
    persistSessionMode('live');
    setTxFeedback(INITIAL_TX_FEEDBACK);
    const provider = selectedProviderRef.current;
    if (provider) {
      hydrateWalletFromProvider(provider);
    }
  }, [hydrateWalletFromProvider, invalidateLiveSession, persistSessionMode]);

  // Explicit user-initiated MetaMask connection (eth_requestAccounts)
  const connectLiveWallet = useCallback(async () => {
    setMode('live');
    persistSessionMode('live');
    setTxFeedback(INITIAL_TX_FEEDBACK);

    const provider = selectedProviderRef.current;
    if (!provider) {
      setLiveState((prev) => ({
        ...prev,
        walletStatus: 'disconnected',
        walletError: 'MetaMask is not available. Install or enable the extension to use Live Mode.',
        walletErrorTone: 'danger',
        walletNotice: '',
      }));
      return { ok: false, error: 'MetaMask not available.' };
    }

    const token = invalidateLiveSession();
    isAuthorizingRef.current = true;
    setLiveState((prev) => ({
      ...prev,
      walletStatus: 'connecting',
      walletError: '',
      walletNotice: '',
    }));

    try {
      const auth = await requestWalletAccounts(provider);

      if (!sessionControllerRef.current.isCurrentSession(token)) {
        return { ok: false, stale: true };
      }

      writeUserDisconnectedFlag(false);

      setLiveState((prev) => ({
        ...prev,
        walletStatus: 'connected',
        account: auth.account,
        walletChainId: auth.chainId,
        walletError: '',
        walletNotice: '',
      }));

      // Evaluate network & all 3 contracts independently (never clears wallet account!)
      await evaluateContractAndLoadOrders(provider, auth.account, auth.chainId);
      return { ok: true, account: auth.account, chainId: auth.chainId };
    } catch (err) {
      if (!sessionControllerRef.current.isCurrentSession(token)) {
        return { ok: false, stale: true };
      }
      const rejected = isWalletRejectedError(err);
      const message = formatWalletError(err, 'connect');
      setLiveState((prev) => ({
        ...prev,
        walletStatus: prev.account ? 'connected' : 'disconnected',
        walletError: message,
        walletErrorTone: rejected ? 'warning' : 'danger',
      }));
      return { ok: false, error: message, rejected };
    } finally {
      isAuthorizingRef.current = false;
    }
  }, [evaluateContractAndLoadOrders, invalidateLiveSession, persistSessionMode]);

  // Application-level disconnect (persists across reload without falsely claiming MetaMask revocation)
  const disconnectLiveSession = useCallback(() => {
    invalidateLiveSession();
    if (healthAbortRef.current) healthAbortRef.current.abort();
    writeUserDisconnectedFlag(true);
    setLiveState((prev) => ({
      ...INITIAL_LIVE_STATE,
      walletChainId: prev.walletChainId,
      walletNotice:
        'Disconnected from EscrowFlow for this session. MetaMask site permissions remain managed inside the MetaMask extension.',
    }));
    setTxFeedback(INITIAL_TX_FEEDBACK);
  }, [invalidateLiveSession]);

  // Explicit user-initiated network switch to the expected allowlisted network
  const switchToExpectedNetwork = useCallback(async () => {
    const provider = selectedProviderRef.current;
    if (!provider) {
      setLiveState((prev) => ({
        ...prev,
        walletError: 'MetaMask is not available. Install or enable the extension to switch networks.',
        walletErrorTone: 'danger',
      }));
      return { ok: false };
    }

    if (!runtimeConfig.isExpectedChainAllowed) {
      const msg = runtimeConfig.isExpectedChainMainnet
        ? 'Ethereum Mainnet is not supported by this academic prototype. No financial transactions are allowed on this network.'
        : `Configured VITE_CHAIN_ID (${runtimeConfig.chainId}) is not in the supported testnet allowlist (31337 or 11155111).`;
      setLiveState((prev) => ({
        ...prev,
        walletError: msg,
        walletErrorTone: 'danger',
      }));
      return { ok: false, error: msg };
    }

    setLiveState((prev) => ({
      ...prev,
      switchingNetwork: true,
      walletError: '',
    }));

    try {
      await switchWalletNetwork(provider, runtimeConfig.chainId);
      const latest = await readWalletState(provider);
      setLiveState((prev) => ({
        ...prev,
        switchingNetwork: false,
        walletChainId: latest.chainId ?? runtimeConfig.chainId,
        walletError: '',
      }));
      if (liveStateRef.current.account) {
        await evaluateContractAndLoadOrders(
          provider,
          liveStateRef.current.account,
          latest.chainId ?? runtimeConfig.chainId,
        );
      }
      return { ok: true };
    } catch (err) {
      const rejected = isWalletRejectedError(err);
      const message = formatWalletError(err, 'network_switch');
      setLiveState((prev) => ({
        ...prev,
        switchingNetwork: false,
        walletError: message,
        walletErrorTone: rejected ? 'warning' : 'danger',
      }));
      return { ok: false, error: message, rejected };
    }
  }, [evaluateContractAndLoadOrders, runtimeConfig]);

  // Demo Mode identity & reset helpers
  const setActiveDemoIdentity = useCallback((identityId) => {
    setDemoState((prev) => {
      const next = switchDemoIdentity(prev, identityId);
      saveDemoState(next);
      return next;
    });
    setDemoNow(Math.floor(Date.now() / 1000));
    setTxFeedback(INITIAL_TX_FEEDBACK);
  }, []);

  const handleResetDemoData = useCallback(() => {
    const now = Math.floor(Date.now() / 1000);
    const fresh = resetDemoState(undefined, now);
    setDemoState(fresh);
    setDemoNow(now);
    setTxFeedback({
      state: TX_STATE.COMPLETED,
      actionLabel: 'Reset Demo Data',
      message:
        'Demo milestone orders, MockUSDC balances, and simulated identities have been restored to their initial state.',
      txHash: '',
      simRef: 'DEMO-RESET',
      chainId: null,
      orderId: null,
      syncFailed: false,
      isDemo: true,
    });
  }, []);

  // Backend sync retry (explicitly separate from on-chain confirmation)
  const retryBackendSync = useCallback(
    async (orderId) => {
      if (mode !== 'live' || !orderId) return { ok: false };
      if (busyRef.current) return { ok: false };
      busyRef.current = true;
      setIsBusy(true);

      setTxFeedback((prev) => ({
        ...prev,
        state: TX_STATE.SYNCHRONIZING_BACKEND,
        message: `Synchronizing Order #${orderId} with the off-chain backend projection…`,
        syncFailed: false,
      }));

      try {
        const res = await syncOrderWithBackend(orderId, runtimeConfig.apiBaseUrl);
        if (res.ok) {
          setTxFeedback((prev) => ({
            ...prev,
            state: TX_STATE.COMPLETED,
            message: `Order #${orderId} synchronized with the off-chain backend projection.`,
            syncFailed: false,
          }));
          setLiveState((prev) => ({ ...prev, backendStatus: 'online' }));
          return { ok: true };
        }
        setTxFeedback((prev) => ({
          ...prev,
          state: TX_STATE.CONFIRMED_ON_CHAIN,
          message:
            'On-chain state is authoritative, but backend synchronization failed. You can retry synchronization when the backend is online.',
          syncFailed: true,
        }));
        setLiveState((prev) => ({ ...prev, backendStatus: 'offline' }));
        return { ok: false, error: res.error };
      } finally {
        busyRef.current = false;
        setIsBusy(false);
      }
    },
    [mode, runtimeConfig.apiBaseUrl],
  );

  // Unified Escrow / MockUSDC / DisputeResolution Action Runner
  const executeEscrowAction = useCallback(
    async (action, params, actionLabel, expectedContext = null) => {
      if (busyRef.current) {
        return { ok: false, error: 'Another action is currently in progress.' };
      }
      busyRef.current = true;
      setIsBusy(true);

      try {
        if (mode === 'demo') {
          const now = Math.floor(Date.now() / 1000);
          setDemoNow(now);

          setTxFeedback({
            state: TX_STATE.VALIDATING,
            actionLabel,
            message: 'Validating inputs against milestone escrow contract rules (Demo Mode)…',
            txHash: '',
            simRef: '',
            chainId: null,
            orderId: params?.orderId ? String(params.orderId) : null,
            syncFailed: false,
            isDemo: true,
          });

          const current = loadDemoState();
          const result = runDemoAction(current, action, params, now);
          saveDemoState(result.state);
          setDemoState(result.state);

          const orderSuffix = result.orderId ? ` for Order #${result.orderId}` : '';
          setTxFeedback({
            state: TX_STATE.COMPLETED,
            actionLabel,
            message: `Simulated ${actionLabel.toLowerCase()} completed${orderSuffix} (Demo Mode — no blockchain transaction was broadcast).`,
            txHash: '',
            simRef: result.simRef,
            chainId: null,
            orderId: result.orderId,
            syncFailed: false,
            isDemo: true,
          });
          return { ok: true, orderId: result.orderId, order: result.order || null };
        }

        // LIVE MODE — Hardened pre-flight & session-guarded execution
        const provider = selectedProviderRef.current;
        const submitGen = sessionControllerRef.current.getSessionGen();
        const currentLive = liveStateRef.current;

        const expectedAccount = expectedContext?.account || currentLive.account;
        const expectedChainId = expectedContext?.walletChainId ?? runtimeConfig.chainId;
        const expectedAddresses = {
          escrow: expectedContext?.escrowAddress || currentLive.escrowAddress,
          dispute: expectedContext?.disputeAddress || currentLive.disputeAddress,
          token: expectedContext?.tokenAddress || currentLive.tokenAddress,
        };

        setTxFeedback({
          state: TX_STATE.VALIDATING,
          actionLabel,
          message:
            'Verifying signer, network allowlist, contract bindings, token precision, and live on-chain state…',
          txHash: '',
          simRef: '',
          chainId: expectedChainId,
          orderId: params?.orderId ? String(params.orderId) : null,
          syncFailed: false,
          isDemo: false,
        });

        const liveResult = await executeLiveAction(action, params, {
          provider,
          expectedAccount,
          expectedChainId,
          expectedAddresses,
          config: runtimeConfig,
          onState: ({ phase, txHash, chainId, orderId }) => {
            if (phase === 'awaiting_wallet') {
              setTxFeedback((prev) => ({
                ...prev,
                state: TX_STATE.AWAITING_WALLET,
                message: 'Review and confirm the transaction in MetaMask.',
              }));
            } else if (phase === 'submitted') {
              setTxFeedback((prev) => ({
                ...prev,
                state: TX_STATE.SUBMITTED,
                txHash: txHash || prev.txHash,
                chainId: chainId ?? prev.chainId,
                message: 'Transaction broadcast to the network.',
              }));
            } else if (phase === 'confirming') {
              setTxFeedback((prev) => ({
                ...prev,
                state: TX_STATE.CONFIRMING,
                txHash: txHash || prev.txHash,
                chainId: chainId ?? prev.chainId,
                message: 'Waiting for on-chain block confirmation…',
              }));
            } else if (phase === 'confirmed_on_chain') {
              setTxFeedback((prev) => ({
                ...prev,
                state: TX_STATE.CONFIRMED_ON_CHAIN,
                txHash: txHash || prev.txHash,
                chainId: chainId ?? prev.chainId,
                orderId: orderId ?? prev.orderId,
                message: 'Transaction confirmed on-chain.',
              }));
            }
          },
        });

        const sameSession = sessionControllerRef.current.getSessionGen() === submitGen;

        // If account/network changed while confirming, preserve genuine tx hash without corrupting new session
        if (!sameSession) {
          setTxFeedback({
            state: TX_STATE.CONFIRMED_ON_CHAIN,
            actionLabel,
            message: `Previous session transaction confirmed on-chain (account ${shortenAddress(liveResult.signerAccount)}). Current view was not overwritten.`,
            txHash: liveResult.txHash,
            simRef: '',
            chainId: liveResult.chainId,
            orderId: liveResult.orderId,
            syncFailed: false,
            isDemo: false,
          });
          return { ok: true, orderId: liveResult.orderId, txHash: liveResult.txHash };
        }

        // Refresh authoritative on-chain balances & milestone orders
        await evaluateContractAndLoadOrders(provider, liveResult.signerAccount, liveResult.chainId);

        // Token-only actions (faucet, approve) do not correspond to an indexed backend order record
        if (!liveResult.shouldSyncOrder) {
          setTxFeedback({
            state: TX_STATE.COMPLETED,
            actionLabel,
            message: `${actionLabel} confirmed on-chain. Updated MockUSDC balance and allowance loaded.`,
            txHash: liveResult.txHash,
            simRef: '',
            chainId: liveResult.chainId,
            orderId: liveResult.orderId,
            syncFailed: false,
            isDemo: false,
          });
          return { ok: true, orderId: liveResult.orderId, txHash: liveResult.txHash };
        }

        if (!liveResult.orderId) {
          setTxFeedback({
            state: TX_STATE.CONFIRMED_ON_CHAIN,
            actionLabel,
            message:
              'Transaction confirmed on-chain, but OrderCreated could not be parsed for automatic backend indexing. Refresh orders to view it.',
            txHash: liveResult.txHash,
            simRef: '',
            chainId: liveResult.chainId,
            orderId: null,
            syncFailed: false,
            isDemo: false,
          });
          return { ok: true, orderId: null, txHash: liveResult.txHash };
        }

        setTxFeedback((prev) => ({
          ...prev,
          state: TX_STATE.SYNCHRONIZING_BACKEND,
          orderId: liveResult.orderId,
          message: `Transaction confirmed on-chain. Synchronizing Order #${liveResult.orderId} with backend…`,
        }));

        const syncRes = await syncOrderWithBackend(liveResult.orderId, runtimeConfig.apiBaseUrl);
        if (syncRes.ok) {
          setTxFeedback({
            state: TX_STATE.COMPLETED,
            actionLabel,
            message: `Transaction confirmed on-chain and Order #${liveResult.orderId} synchronized with the backend projection.`,
            txHash: liveResult.txHash,
            simRef: '',
            chainId: liveResult.chainId,
            orderId: liveResult.orderId,
            syncFailed: false,
            isDemo: false,
          });
          if (sessionControllerRef.current.getSessionGen() === submitGen) {
            setLiveState((prev) => ({ ...prev, backendStatus: 'online' }));
          }
        } else {
          setTxFeedback({
            state: TX_STATE.CONFIRMED_ON_CHAIN,
            actionLabel,
            message:
              'Transaction confirmed on-chain. Backend synchronization failed — blockchain state remains authoritative and you can retry sync.',
            txHash: liveResult.txHash,
            simRef: '',
            chainId: liveResult.chainId,
            orderId: liveResult.orderId,
            syncFailed: true,
            isDemo: false,
          });
          if (sessionControllerRef.current.getSessionGen() === submitGen) {
            setLiveState((prev) => ({ ...prev, backendStatus: 'offline' }));
          }
        }

        return { ok: true, orderId: liveResult.orderId, txHash: liveResult.txHash };
      } catch (err) {
        const rejected = mode === 'live' && isWalletRejectedError(err);
        const message = formatWalletError(err, 'transaction');
        setTxFeedback({
          state: rejected ? TX_STATE.USER_REJECTED : TX_STATE.FAILED,
          actionLabel,
          message,
          txHash: '',
          simRef: '',
          chainId: mode === 'live' ? liveStateRef.current.walletChainId : null,
          orderId: params?.orderId ? String(params.orderId) : null,
          syncFailed: false,
          isDemo: mode === 'demo',
        });
        return { ok: false, error: message, rejected };
      } finally {
        busyRef.current = false;
        setIsBusy(false);
      }
    },
    [evaluateContractAndLoadOrders, mode, runtimeConfig],
  );

  const activeDemoIdentity = useMemo(
    () => getDemoIdentityById(demoState.activeIdentityId),
    [demoState.activeIdentityId],
  );

  const value = useMemo(() => {
    const isDemo = mode === 'demo';
    const isWalletConnected =
      !isDemo && liveState.walletStatus === 'connected' && Boolean(liveState.account);
    const walletNetwork =
      liveState.walletChainId !== null ? getNetworkMeta(liveState.walletChainId) : null;
    const expectedNetwork = runtimeConfig.network;
    const networkCompatible = isDemo
      ? true
      : isNetworkCompatible(liveState.walletChainId, runtimeConfig.chainId);
    const isWalletOnMainnet = !isDemo && isMainnetChainId(liveState.walletChainId);
    const isWalletChainAllowed = isDemo ? true : isAllowedLiveChainId(liveState.walletChainId);
    const isContractReady = isDemo ? true : liveState.contractStatus === 'ready';
    const canPerformLiveWrites = isDemo
      ? true
      : isWalletConnected && networkCompatible && isContractReady && !isWalletOnMainnet;

    const liveDataAvailable = isDemo ? true : liveState.ordersStatus === 'loaded';

    const demoNetwork = {
      chainId: 0,
      name: 'Demo Sandbox (Local)',
      shortName: 'Demo Sandbox',
      currencySymbol: 'Demo Gas',
      isTestnet: true,
      isMainnet: false,
      isSupportedForPrototype: true,
      explorerUrl: null,
    };

    const currentAccount = isDemo ? activeDemoIdentity.address : liveState.account;
    const tokenBalance = isDemo
      ? getDemoTokenBalance(demoState, activeDemoIdentity.address)
      : liveState.tokenBalance;
    const tokenAllowance = isDemo
      ? getDemoTokenAllowance(demoState, activeDemoIdentity.address)
      : liveState.tokenAllowance;
    const gasBalanceWei = isDemo ? null : liveState.gasBalanceWei;
    const chainNow = isDemo ? demoNow : liveState.chainNow;
    const tokenMeta = isDemo
      ? {
          name: 'MockUSDC (Demo)',
          symbol: TOKEN_SYMBOL,
          decimals: TOKEN_DECIMALS,
          faucetLimit: FAUCET_LIMIT_UNITS,
        }
      : liveState.tokenMeta;

    return {
      mode,
      isDemo,
      isLive: !isDemo,
      runtimeConfig,
      contractConfigCheck,
      sessionGen,

      // Provider discovery metadata
      walletProviderInfo: providerState,
      hasWallet: providerState.available,

      // Decoupled wallet & network state
      walletStatus: isDemo ? 'connected' : liveState.walletStatus,
      isConnected: isDemo ? true : isWalletConnected,
      account: currentAccount,
      walletChainId: isDemo ? null : liveState.walletChainId,
      walletNetwork: isDemo ? demoNetwork : walletNetwork,
      expectedChainId: runtimeConfig.chainId,
      expectedNetwork,
      isNetworkCompatible: networkCompatible,
      isWalletOnMainnet,
      isWalletChainAllowed,
      switchingNetwork: isDemo ? false : liveState.switchingNetwork,
      network: isDemo ? demoNetwork : walletNetwork || expectedNetwork,
      chainId: isDemo ? null : liveState.walletChainId,

      // Three-contract readiness & live balances
      contractStatus: isDemo ? 'ready' : liveState.contractStatus,
      contractError: isDemo ? '' : liveState.contractError,
      contractChecks: isDemo
        ? {
            escrowBytecode: true,
            disputeBytecode: true,
            tokenBytecode: true,
            bindingsVerified: true,
            tokenDecimals: TOKEN_DECIMALS,
            tokenSymbol: TOKEN_SYMBOL,
          }
        : liveState.contractChecks,
      isContractReady,
      canPerformLiveWrites,
      escrowAddress: isDemo ? '' : liveState.escrowAddress || runtimeConfig.escrowAddress,
      disputeAddress: isDemo ? '' : liveState.disputeAddress || runtimeConfig.disputeAddress,
      tokenAddress: isDemo ? '' : liveState.tokenAddress || runtimeConfig.tokenAddress,
      tokenMeta,
      tokenBalance,
      tokenAllowance,
      gasBalanceWei,
      chainNow,

      // Orders
      ordersStatus: isDemo ? 'loaded' : liveState.ordersStatus,
      liveDataAvailable,
      orders: isDemo ? demoState.orders : liveState.orders,
      totalOrdersCount: isDemo ? demoState.orders.length : liveState.totalOrdersCount,
      isTruncated: isDemo ? false : liveState.isTruncated,
      windowSize: liveState.windowSize,

      // Distinct wallet errors vs. contract errors
      walletError: isDemo ? '' : liveState.walletError,
      walletErrorTone: isDemo ? 'info' : liveState.walletErrorTone,
      walletNotice: isDemo ? '' : liveState.walletNotice,
      error: isDemo ? '' : liveState.walletError || liveState.contractError,

      isLoading: isDemo
        ? false
        : liveState.walletStatus === 'connecting' ||
          liveState.contractStatus === 'checking' ||
          liveState.ordersStatus === 'loading',

      // Backend projection layer
      backendStatus: isDemo ? 'disabled_demo' : liveState.backendStatus,
      backendMessage: isDemo
        ? 'Demo Mode runs locally in your browser without backend requests.'
        : liveState.backendMessage,
      lastRefreshedAt: isDemo ? null : liveState.lastRefreshedAt,

      // Snapshot for confirmation dialog context binding (covers all 3 contract addresses)
      confirmationContext: {
        mode,
        sessionGen,
        isConnected: isDemo ? true : isWalletConnected,
        account: currentAccount,
        walletChainId: isDemo ? null : liveState.walletChainId,
        expectedChainId: runtimeConfig.chainId,
        escrowAddress: isDemo ? '' : liveState.escrowAddress,
        disputeAddress: isDemo ? '' : liveState.disputeAddress,
        tokenAddress: isDemo ? '' : liveState.tokenAddress,
        canPerformLiveWrites,
      },

      // Demo helpers
      demoIdentities: DEMO_IDENTITIES,
      activeDemoIdentity,
      setActiveDemoIdentity,
      resetDemoData: handleResetDemoData,

      // Mode transitions & live actions
      enterDemoMode,
      enterLiveMode,
      connectLiveWallet,
      disconnectLiveSession,
      switchToExpectedNetwork,
      clearWalletMessages,
      loadOrderById: async (orderId) => {
        if (isDemo) {
          const found = demoState.orders.find((o) => String(o.id) === String(orderId)) || null;
          return found
            ? { ok: true, order: found, error: '' }
            : { ok: false, order: null, error: `Demo Order #${orderId} was not found.` };
        }
        const provider = selectedProviderRef.current;
        if (!provider || !liveStateRef.current.account) {
          return { ok: false, order: null, error: 'Wallet is not connected.' };
        }
        const token = { sessionGen: sessionControllerRef.current.getSessionGen() };
        const res = await fetchSingleOnChainOrder(
          provider,
          orderId,
          runtimeConfig,
          liveStateRef.current.walletChainId,
        );
        if (!sessionControllerRef.current.isCurrentSession(token)) {
          return { ok: false, order: null, stale: true, error: '' };
        }
        return res;
      },
      refreshOrders: async () => {
        if (isDemo) {
          setDemoState(loadDemoState());
          setDemoNow(Math.floor(Date.now() / 1000));
          return { ok: true };
        }
        const provider = selectedProviderRef.current;
        if (!provider || !liveStateRef.current.account) {
          return { ok: false };
        }
        return evaluateContractAndLoadOrders(
          provider,
          liveStateRef.current.account,
          liveStateRef.current.walletChainId,
        );
      },
      retryBackendSync,
      executeEscrowAction,

      // Transaction feedback
      txFeedback,
      clearTxFeedback,
      isBusy,
    };
  }, [
    mode,
    runtimeConfig,
    contractConfigCheck,
    sessionGen,
    providerState,
    activeDemoIdentity,
    liveState,
    demoState,
    demoNow,
    setActiveDemoIdentity,
    handleResetDemoData,
    enterDemoMode,
    enterLiveMode,
    connectLiveWallet,
    disconnectLiveSession,
    switchToExpectedNetwork,
    clearWalletMessages,
    evaluateContractAndLoadOrders,
    retryBackendSync,
    executeEscrowAction,
    txFeedback,
    clearTxFeedback,
    isBusy,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
