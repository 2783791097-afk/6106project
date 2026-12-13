import { describe, expect, test } from 'bun:test';
import {
  attachProviderListeners,
  createWalletProviderDiscovery,
  selectMetaMaskProvider,
} from '../src/services/walletProvider.js';

function createMockProvider(props = {}) {
  const listeners = new Map();
  return {
    request: async () => [],
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    removeListener(event, fn) {
      listeners.get(event)?.delete(fn);
    },
    _listenerCount(event) {
      return listeners.get(event)?.size || 0;
    },
    ...props,
  };
}

function createMockWindow(legacyEthereum = null) {
  const eventMap = new Map();
  let requestDispatches = 0;

  return {
    ethereum: legacyEthereum,
    addEventListener(name, fn) {
      if (!eventMap.has(name)) eventMap.set(name, new Set());
      eventMap.get(name).add(fn);
    },
    removeEventListener(name, fn) {
      eventMap.get(name)?.delete(fn);
    },
    dispatchEvent(evt) {
      if (evt?.type === 'eip6963:requestProvider') {
        requestDispatches += 1;
      }
      for (const fn of eventMap.get(evt?.type) || []) {
        fn(evt);
      }
      return true;
    },
    _emitAnnounce(detail) {
      this.dispatchEvent({ type: 'eip6963:announceProvider', detail });
    },
    _getRequestDispatches: () => requestDispatches,
    _listenerCount: (name) => eventMap.get(name)?.size || 0,
  };
}

describe('EIP-6963 provider discovery & selection', () => {
  test('prefers EIP-6963 io.metamask over Brave Wallet and other wallets', () => {
    const braveProvider = createMockProvider({ isBraveWallet: true, isMetaMask: true });
    const metamaskProvider = createMockProvider({ isMetaMask: true });

    const selected = selectMetaMaskProvider(
      [
        { uuid: 'brave-1', rdns: 'com.brave.wallet', name: 'Brave Wallet', provider: braveProvider },
        { uuid: 'mm-1', rdns: 'io.metamask', name: 'MetaMask', provider: metamaskProvider },
      ],
      braveProvider,
    );

    expect(selected.available).toBe(true);
    expect(selected.source).toBe('eip6963');
    expect(selected.rdns).toBe('io.metamask');
    expect(selected.provider).toBe(metamaskProvider);
  });

  test('never silently selects Brave Wallet when MetaMask is absent', () => {
    const braveProvider = createMockProvider({ isBraveWallet: true, isMetaMask: true });
    const selected = selectMetaMaskProvider(
      [{ uuid: 'brave-1', rdns: 'com.brave.wallet', name: 'Brave Wallet', provider: braveProvider }],
      braveProvider,
    );

    expect(selected.available).toBe(false);
    expect(selected.provider).toBeNull();
    expect(selected.source).toBe('none');
  });

  test('handles legacy window.ethereum.providers and single legacy MetaMask fallback', () => {
    const coinbase = createMockProvider({ isCoinbaseWallet: true, isMetaMask: false });
    const brave = createMockProvider({ isBraveWallet: true, isMetaMask: true });
    const metamask = createMockProvider({ isMetaMask: true });

    const multiSelected = selectMetaMaskProvider([], { providers: [coinbase, brave, metamask] });
    expect(multiSelected.available).toBe(true);
    expect(multiSelected.source).toBe('legacy_providers');
    expect(multiSelected.provider).toBe(metamask);

    const singleSelected = selectMetaMaskProvider([], metamask);
    expect(singleSelected.available).toBe(true);
    expect(singleSelected.source).toBe('legacy_window_ethereum');
    expect(singleSelected.provider).toBe(metamask);
  });

  test('deduplicates EIP-6963 announcements and supports late async announcements', () => {
    const mockWin = createMockWindow();
    const mmProvider = createMockProvider({ isMetaMask: true });
    const notifications = [];

    const discovery = createWalletProviderDiscovery(mockWin);
    expect(mockWin._getRequestDispatches()).toBe(1);

    discovery.subscribe((snap) => notifications.push(snap));

    mockWin._emitAnnounce({
      info: { uuid: 'u1', rdns: 'io.metamask', name: 'MetaMask' },
      provider: mmProvider,
    });
    mockWin._emitAnnounce({
      info: { uuid: 'u1', rdns: 'io.metamask', name: 'MetaMask' },
      provider: mmProvider,
    });
    mockWin._emitAnnounce({
      info: { uuid: 'u2', rdns: 'io.metamask', name: 'MetaMask' },
      provider: mmProvider,
    });

    const snap = discovery.getSnapshot();
    expect(snap.announced.length).toBe(1);
    expect(snap.selected.provider).toBe(mmProvider);
    expect(notifications.length).toBe(1);

    discovery.destroy();
    expect(mockWin._listenerCount('eip6963:announceProvider')).toBe(0);
  });
});

describe('EIP-1193 provider listener lifecycle & cleanup', () => {
  test('attaches and cleans up listeners cleanly via removeListener and off (StrictMode safe)', () => {
    const providerA = createMockProvider();
    const cleanupA = attachProviderListeners(providerA, {
      onAccountsChanged: () => {},
      onChainChanged: () => {},
      onConnect: () => {},
      onDisconnect: () => {},
    });

    expect(providerA._listenerCount('accountsChanged')).toBe(1);
    expect(providerA._listenerCount('chainChanged')).toBe(1);
    expect(providerA._listenerCount('connect')).toBe(1);
    expect(providerA._listenerCount('disconnect')).toBe(1);

    cleanupA();
    cleanupA();

    expect(providerA._listenerCount('accountsChanged')).toBe(0);
    expect(providerA._listenerCount('chainChanged')).toBe(0);
    expect(providerA._listenerCount('connect')).toBe(0);
    expect(providerA._listenerCount('disconnect')).toBe(0);

    const offRemoved = [];
    const providerB = {
      on() {},
      off(evt) {
        offRemoved.push(evt);
      },
    };
    const cleanupB = attachProviderListeners(providerB, {
      onAccountsChanged: () => {},
      onChainChanged: () => {},
    });
    cleanupB();
    expect(offRemoved).toEqual(['accountsChanged', 'chainChanged']);
  });
});
