import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { TX_STATE, TX_STATE_LABELS } from '../../constants/orders.js';
import { getExplorerTxUrl } from '../../constants/networks.js';

function getToneForState(state, syncFailed) {
  if (state === TX_STATE.FAILED) return 'danger';
  if (state === TX_STATE.USER_REJECTED) return 'warning';
  if (state === TX_STATE.CONFIRMED_ON_CHAIN && syncFailed) return 'warning';
  if (state === TX_STATE.COMPLETED || state === TX_STATE.CONFIRMED_ON_CHAIN) return 'success';
  return 'info';
}

function isProgressState(state) {
  return (
    state === TX_STATE.VALIDATING ||
    state === TX_STATE.AWAITING_WALLET ||
    state === TX_STATE.SUBMITTED ||
    state === TX_STATE.CONFIRMING ||
    state === TX_STATE.SYNCHRONIZING_BACKEND
  );
}

export default function TransactionFeedback({ feedback, onDismiss, onRetrySync, isBusy }) {
  const [copied, setCopied] = useState(false);

  if (!feedback || feedback.state === TX_STATE.IDLE) {
    return null;
  }

  const tone = getToneForState(feedback.state, feedback.syncFailed);
  const inProgress = isProgressState(feedback.state);
  const explorerUrl =
    !feedback.isDemo && feedback.txHash && feedback.chainId
      ? getExplorerTxUrl(feedback.chainId, feedback.txHash)
      : null;

  const handleCopyHash = async () => {
    if (!feedback.txHash) return;
    try {
      await navigator.clipboard.writeText(feedback.txHash);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const renderIcon = () => {
    if (inProgress) return <Loader2 size={18} className="spin banner-icon" />;
    if (tone === 'danger') return <AlertCircle size={18} className="banner-icon" />;
    if (tone === 'warning') return <AlertTriangle size={18} className="banner-icon" />;
    return <CheckCircle2 size={18} className="banner-icon" />;
  };

  return (
    <section
      className={`banner banner-${tone}`}
      role={tone === 'danger' ? 'alert' : 'status'}
      aria-live="polite"
      data-testid="transaction-feedback"
    >
      {renderIcon()}
      <div className="banner-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="banner-title">
            {feedback.actionLabel ? `${feedback.actionLabel} — ` : ''}
            {TX_STATE_LABELS[feedback.state] || feedback.state}
          </span>
          {feedback.isDemo && (
            <span className="badge badge-demo" style={{ fontSize: '0.7rem' }}>
              Simulated Demo Action
            </span>
          )}
        </div>

        <p className="banner-text">{feedback.message}</p>

        {/* Live transaction hash (only shown for genuine submitted live transactions) */}
        {!feedback.isDemo && feedback.txHash && (
          <div className="tx-card-meta" style={{ marginTop: 4 }}>
            <span className="mono wrap-anywhere" style={{ fontSize: '0.78rem' }}>
              Tx Hash: {feedback.txHash}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleCopyHash}
              aria-label="Copy transaction hash"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy hash'}
            </button>
            {explorerUrl && (
              <a
                href={explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <ExternalLink size={13} />
                View on Explorer
              </a>
            )}
          </div>
        )}

        {/* Simulated demo reference — clearly labeled, never a 0x tx hash */}
        {feedback.isDemo && feedback.simRef && (
          <div className="tx-card-meta" style={{ marginTop: 2 }}>
            <span className="mono" style={{ fontSize: '0.76rem' }}>
              Reference: {feedback.simRef} (local simulation only)
            </span>
          </div>
        )}
      </div>

      <div className="banner-actions">
        {feedback.syncFailed && feedback.orderId && onRetrySync && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onRetrySync(feedback.orderId)}
            disabled={isBusy}
          >
            <RefreshCw size={14} />
            Retry Sync
          </button>
        )}
        {!inProgress && onDismiss && (
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onDismiss}
            aria-label="Dismiss transaction notification"
          >
            <X size={15} />
          </button>
        )}
      </div>
    </section>
  );
}
