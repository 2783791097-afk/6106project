import { sameAddress } from './permissions.js';

export const LIVE_DISCONNECT_KEY = 'escrowflow_live_user_disconnected_v1';

export function readUserDisconnectedFlag(
  storage = typeof window !== 'undefined' ? window.sessionStorage : null,
) {
  if (!storage) return false;
  try {
    return storage.getItem(LIVE_DISCONNECT_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeUserDisconnectedFlag(
  disconnected,
  storage = typeof window !== 'undefined' ? window.sessionStorage : null,
) {
  if (!storage) return;
  try {
    if (disconnected) {
      storage.setItem(LIVE_DISCONNECT_KEY, '1');
    } else {
      storage.removeItem(LIVE_DISCONNECT_KEY);
    }
  } catch {
    // Ignore restricted storage environments
  }
}

export function createSessionController() {
  let sessionGen = 1;
  let requestSeq = 0;

  return {
    getSessionGen: () => sessionGen,
    getRequestSeq: () => requestSeq,

    invalidateSession: () => {
      sessionGen += 1;
      requestSeq += 1;
      return { sessionGen, requestSeq };
    },

    beginRequest: () => {
      requestSeq += 1;
      return { sessionGen, requestSeq };
    },

    isCurrentSession: (token) => Boolean(token && token.sessionGen === sessionGen),

    isCurrentRequest: (token) =>
      Boolean(token && token.sessionGen === sessionGen && token.requestSeq === requestSeq),
  };
}

/**
 * Validates that an open confirmation dialog's reviewed context (account, chain,
 * all three contract addresses, orderId, milestoneIndex, mode, sessionGen) still
 * matches the live active session before submitting any transaction.
 */
export function validateConfirmationContext(captured, current) {
  if (!captured || !current) {
    return { valid: false, reason: 'Confirmation context is missing. Please review and try again.' };
  }

  if (captured.mode !== current.mode) {
    return {
      valid: false,
      reason: 'Application mode changed while confirmation was open. Review the action again.',
    };
  }

  if (captured.mode === 'demo') {
    if (!sameAddress(captured.account, current.account)) {
      return {
        valid: false,
        reason: 'Active demo identity changed while confirmation was open. Review and confirm again.',
      };
    }
    return { valid: true, reason: '' };
  }

  if (!current.isConnected || !sameAddress(captured.account, current.account)) {
    return {
      valid: false,
      reason:
        'Connected MetaMask account changed or disconnected before confirmation. Review under your current account.',
    };
  }

  if (captured.walletChainId !== current.walletChainId) {
    return {
      valid: false,
      reason:
        'Active MetaMask network changed before confirmation. Verify the network and review the action again.',
    };
  }

  if (captured.escrowAddress && !sameAddress(captured.escrowAddress, current.escrowAddress)) {
    return {
      valid: false,
      reason: 'Escrow contract address changed before confirmation. Review and confirm again.',
    };
  }

  if (captured.disputeAddress && !sameAddress(captured.disputeAddress, current.disputeAddress)) {
    return {
      valid: false,
      reason:
        'DisputeResolution contract address changed before confirmation. Review and confirm again.',
    };
  }

  if (captured.tokenAddress && !sameAddress(captured.tokenAddress, current.tokenAddress)) {
    return {
      valid: false,
      reason: 'MockUSDC contract address changed before confirmation. Review and confirm again.',
    };
  }

  if (captured.sessionGen !== current.sessionGen) {
    return {
      valid: false,
      reason: 'Wallet session updated while confirmation was open. Review and confirm again.',
    };
  }

  if (!current.canPerformLiveWrites) {
    return {
      valid: false,
      reason: 'Wallet, network, or contract readiness changed. Financial actions are currently disabled.',
    };
  }

  return { valid: true, reason: '' };
}
