const METAMASK_RDNS = 'io.metamask';

function isBraveOrOtherWalletShim(provider) {
  if (!provider || typeof provider !== 'object') return false;
  return Boolean(
    provider.isBraveWallet ||
      provider.isRabby ||
      provider.isCoinbaseWallet ||
      provider.isTrust ||
      provider.isPhantom ||
      provider.isOkxWallet ||
      provider.isTokenPocket,
  );
}

function isValidEip1193Provider(provider) {
  return Boolean(provider && typeof provider === 'object' && typeof provider.request === 'function');
}

export function normalizeEip6963Detail(detail) {
  if (!detail || typeof detail !== 'object') return null;
  const { info, provider } = detail;
  if (!info || typeof info !== 'object' || !isValidEip1193Provider(provider)) return null;

  const rdns = typeof info.rdns === 'string' ? info.rdns.trim() : '';
  const uuid = typeof info.uuid === 'string' ? info.uuid.trim() : '';
  const name = typeof info.name === 'string' ? info.name.trim() : 'Injected Wallet';

  return {
    uuid,
    rdns,
    name,
    icon: typeof info.icon === 'string' ? info.icon : '',
    provider,
    source: 'eip6963',
    // Identification hint only (not a cryptographic guarantee of authenticity)
    isMetaMaskHint: rdns === METAMASK_RDNS && !provider.isBraveWallet,
  };
}

/**
 * Selects the preferred MetaMask provider from EIP-6963 announcements first,
 * then falls back safely to legacy window.ethereum(.providers) without
 * silently choosing Brave Wallet or unrelated wallets.
 */
export function selectMetaMaskProvider(announcedEntries = [], legacyEthereum = null) {
  const validEntries = Array.isArray(announcedEntries)
    ? announcedEntries.filter((entry) => entry && isValidEip1193Provider(entry.provider))
    : [];

  // 1. Exact EIP-6963 MetaMask rdns (excluding Brave Wallet shim)
  const exactMetaMask = validEntries.find(
    (entry) => entry.rdns === METAMASK_RDNS && !entry.provider.isBraveWallet,
  );
  if (exactMetaMask) {
    return {
      provider: exactMetaMask.provider,
      name: exactMetaMask.name || 'MetaMask',
      rdns: exactMetaMask.rdns,
      uuid: exactMetaMask.uuid,
      source: 'eip6963',
      available: true,
    };
  }

  // 2. MetaMask variant rdns (e.g., io.metamask.flask) excluding Brave Wallet
  const variantMetaMask = validEntries.find(
    (entry) =>
      typeof entry.rdns === 'string' &&
      entry.rdns.startsWith(`${METAMASK_RDNS}.`) &&
      !entry.provider.isBraveWallet,
  );
  if (variantMetaMask) {
    return {
      provider: variantMetaMask.provider,
      name: variantMetaMask.name || 'MetaMask',
      rdns: variantMetaMask.rdns,
      uuid: variantMetaMask.uuid,
      source: 'eip6963',
      available: true,
    };
  }

  // 3. Legacy EIP-1193 multi-provider array (window.ethereum.providers)
  if (legacyEthereum && Array.isArray(legacyEthereum.providers)) {
    const legacyMatch = legacyEthereum.providers.find(
      (p) => isValidEip1193Provider(p) && Boolean(p.isMetaMask) && !isBraveOrOtherWalletShim(p),
    );
    if (legacyMatch) {
      return {
        provider: legacyMatch,
        name: 'MetaMask (Legacy Provider)',
        rdns: '',
        uuid: '',
        source: 'legacy_providers',
        available: true,
      };
    }
  }

  // 4. Legacy single window.ethereum fallback (strictly excluding Brave Wallet / other shims)
  if (
    isValidEip1193Provider(legacyEthereum) &&
    Boolean(legacyEthereum.isMetaMask) &&
    !isBraveOrOtherWalletShim(legacyEthereum)
  ) {
    return {
      provider: legacyEthereum,
      name: 'MetaMask (Legacy Provider)',
      rdns: '',
      uuid: '',
      source: 'legacy_window_ethereum',
      available: true,
    };
  }

  return {
    provider: null,
    name: '',
    rdns: '',
    uuid: '',
    source: 'none',
    available: false,
  };
}

/**
 * Discovers EIP-6963 providers asynchronously and deduplicates announcements
 * safely across React StrictMode mount/unmount cycles.
 */
export function createWalletProviderDiscovery(
  targetWindow = typeof window !== 'undefined' ? window : null,
) {
  const byKey = new Map();
  const subscribers = new Set();
  let destroyed = false;

  const getAnnounced = () => Array.from(byKey.values());

  const getSelection = () =>
    selectMetaMaskProvider(getAnnounced(), targetWindow?.ethereum ?? null);

  const notify = () => {
    const snapshot = {
      announced: getAnnounced(),
      selected: getSelection(),
    };
    for (const cb of subscribers) {
      try {
        cb(snapshot);
      } catch {
        // Isolate subscriber errors
      }
    }
  };

  const handleAnnounce = (event) => {
    if (destroyed) return;
    const normalized = normalizeEip6963Detail(event?.detail);
    if (!normalized) return;

    const dedupeKey = normalized.uuid || `${normalized.rdns}:${normalized.name}`;
    const existing = byKey.get(dedupeKey);
    if (existing && existing.provider === normalized.provider) {
      return;
    }

    // Also deduplicate if the exact same provider reference was announced under another key
    for (const [key, item] of byKey.entries()) {
      if (item.provider === normalized.provider && key !== dedupeKey) {
        return;
      }
    }

    byKey.set(dedupeKey, normalized);
    notify();
  };

  const requestProviders = () => {
    if (destroyed || !targetWindow?.dispatchEvent) return;
    try {
      const evt =
        typeof CustomEvent === 'function'
          ? new CustomEvent('eip6963:requestProvider')
          : new Event('eip6963:requestProvider');
      targetWindow.dispatchEvent(evt);
    } catch {
      // Ignore environments without Event constructor support
    }
  };

  if (targetWindow?.addEventListener) {
    targetWindow.addEventListener('eip6963:announceProvider', handleAnnounce);
    requestProviders();
  }

  return {
    getSnapshot: () => ({
      announced: getAnnounced(),
      selected: getSelection(),
    }),
    requestProviders,
    subscribe: (callback) => {
      subscribers.add(callback);
      return () => {
        subscribers.delete(callback);
      };
    },
    destroy: () => {
      destroyed = true;
      subscribers.clear();
      if (targetWindow?.removeEventListener) {
        targetWindow.removeEventListener('eip6963:announceProvider', handleAnnounce);
      }
    },
  };
}

/**
 * Attaches EIP-1193 listeners cleanly to the exact selected provider instance
 * and returns a safe cleanup function supporting both removeListener and off.
 */
export function attachProviderListeners(provider, handlers = {}) {
  if (!provider || typeof provider.on !== 'function') {
    return () => {};
  }

  const eventEntries = [
    ['accountsChanged', handlers.onAccountsChanged],
    ['chainChanged', handlers.onChainChanged],
    ['connect', handlers.onConnect],
    ['disconnect', handlers.onDisconnect],
  ].filter(([, fn]) => typeof fn === 'function');

  for (const [eventName, fn] of eventEntries) {
    provider.on(eventName, fn);
  }

  let cleaned = false;
  return () => {
    if (cleaned) return;
    cleaned = true;
    for (const [eventName, fn] of eventEntries) {
      if (typeof provider.removeListener === 'function') {
        provider.removeListener(eventName, fn);
      } else if (typeof provider.off === 'function') {
        provider.off(eventName, fn);
      }
    }
  };
}
