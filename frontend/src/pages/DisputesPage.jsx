import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FilePlus2,
  RefreshCw,
  Scale,
  Shield,
  Wallet,
} from 'lucide-react';
import { CASE_STATUS, MILESTONE_STATUS, TOKEN_SYMBOL } from '../constants/orders.js';
import { useEscrowApp } from '../hooks/useEscrowApp.js';
import {
  formatRelativeDeadline,
  formatTokenExact,
  formatTokenUnits,
  formatUnixTimestamp,
  shortenHash,
  toBigIntSafe,
} from '../utils/format.js';
import {
  getEligibleArbitrator,
  getMilestoneActions,
  hasBackupArbitrator,
  sameAddress,
} from '../utils/permissions.js';
import { validateHashOrText, validateSplitAllocation } from '../utils/validation.js';
import { validateConfirmationContext } from '../utils/walletSession.js';
import AddressDisplay from '../components/common/AddressDisplay.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingSkeleton from '../components/common/LoadingSkeleton.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

function DisputeCaseCard({
  item,
  account,
  chainNow,
  chainId,
  isDemo,
  canWrite,
  isBusy,
  tokenSymbol,
  onRequestAction,
}) {
  const { order, milestone, disputeCase } = item;
  const milestoneUnits = toBigIntSafe(milestone.amount);
  const half = milestoneUnits / 2n;

  const [evidenceInput, setEvidenceInput] = useState('');
  const [evidenceErr, setEvidenceErr] = useState('');
  const [toFreeInput, setToFreeInput] = useState(() => formatTokenExact(half));
  const [toEmpInput, setToEmpInput] = useState(() => formatTokenExact(milestoneUnits - half));
  const [splitErr, setSplitErr] = useState('');

  const arbInfo = useMemo(
    () => getEligibleArbitrator(disputeCase, chainNow),
    [disputeCase, chainNow],
  );
  const actions = useMemo(
    () => getMilestoneActions(order, milestone, disputeCase, account, chainNow),
    [order, milestone, disputeCase, account, chainNow],
  );

  const isOpen = Number(disputeCase.status) === CASE_STATUS.OPEN;
  const disabledWrites = isBusy || !canWrite;

  const applyPreset = (freelancerUnits) => {
    setToFreeInput(formatTokenExact(freelancerUnits));
    setToEmpInput(formatTokenExact(milestoneUnits - freelancerUnits));
    setSplitErr('');
  };

  const handleAddEvidence = (e) => {
    e.preventDefault();
    const check = validateHashOrText(evidenceInput, 'Evidence reference');
    if (!check.valid) {
      setEvidenceErr(check.error);
      return;
    }
    setEvidenceErr('');
    onRequestAction({
      action: 'addEvidence',
      actionLabel: `Add Evidence (Order #${order.id} M#${milestone.idx + 1})`,
      params: { orderId: order.id, milestoneIndex: milestone.idx, digest: check.hash },
      title: `Submit Evidence Digest for Order #${order.id} · Milestone #${milestone.idx + 1}?`,
      description: `Records bytes32 evidence digest ${shortenHash(check.hash)} on DisputeResolution. Duplicate digests revert.`,
      confirmLabel: isDemo ? 'Add Evidence (Demo)' : 'Sign & Add Evidence',
    });
  };

  const handleRule = (e) => {
    e.preventDefault();
    const check = validateSplitAllocation(toFreeInput, toEmpInput, milestoneUnits);
    if (!check.valid) {
      setSplitErr(
        check.errors.split ||
          check.errors.toFreelancer ||
          check.errors.toEmployer ||
          'Invalid split allocation.',
      );
      return;
    }
    setSplitErr('');
    onRequestAction({
      action: 'rule',
      actionLabel: `Rule on Order #${order.id} M#${milestone.idx + 1}`,
      params: {
        orderId: order.id,
        milestoneIndex: milestone.idx,
        toFreelancerUnits: check.normalized.toFreelancer,
        toEmployerUnits: check.normalized.toEmployer,
        toFreelancerDisplay: toFreeInput.trim(),
        toEmployerDisplay: toEmpInput.trim(),
      },
      title: `Finalize Split Ruling (Order #${order.id} · Milestone #${milestone.idx + 1})?`,
      description: `Allocates ${formatTokenUnits(check.normalized.toFreelancer)} ${tokenSymbol} to the freelancer and ${formatTokenUnits(check.normalized.toEmployer)} ${tokenSymbol} to the employer. This ruling is final and cannot be reversed.`,
      confirmLabel: isDemo ? 'Finalize Ruling (Demo)' : 'Sign & Finalize Ruling',
      tone: 'danger',
    });
  };

  return (
    <article
      className="card"
      data-testid={`dispute-card-${order.id}-${milestone.idx}`}
    >
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link to={`/app/orders/${order.id}`} className="mono tabular" style={{ fontWeight: 700 }}>
            Order #{order.id} · Milestone #{milestone.idx + 1}
          </Link>
          <StatusBadge status={disputeCase.status} kind="case" />
          <span className="mono tabular" style={{ fontWeight: 700 }}>
            {formatTokenUnits(milestone.amount)} {tokenSymbol}
          </span>
        </div>

        <Link to={`/app/orders/${order.id}`} className="btn btn-secondary btn-sm">
          Open Order
          <ArrowRight size={13} />
        </Link>
      </div>

      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="milestone-card-meta" style={{ borderTop: 'none', paddingTop: 0 }}>
          <div>
            <span className="kv-label">Employer</span>
            <div style={{ marginTop: 2 }}>
              <AddressDisplay address={order.employer} chainId={chainId} showExplorer={!isDemo} />
            </div>
          </div>
          <div>
            <span className="kv-label">Freelancer</span>
            <div style={{ marginTop: 2 }}>
              <AddressDisplay address={order.freelancer} chainId={chainId} showExplorer={!isDemo} />
            </div>
          </div>
          <div>
            <span className="kv-label">Reason Hash (bytes32)</span>
            <div className="mono" style={{ fontSize: '0.78rem', marginTop: 2 }} title={disputeCase.reasonHash}>
              {shortenHash(disputeCase.reasonHash, 12, 10)}
            </div>
          </div>
          <div>
            <span className="kv-label">Delivery Hash (bytes32)</span>
            <div className="mono" style={{ fontSize: '0.78rem', marginTop: 2 }} title={milestone.deliveryHash}>
              {shortenHash(milestone.deliveryHash, 12, 10)}
            </div>
          </div>
        </div>

        {/* Arbitrator Authority & Backup Escalation Box */}
        <div
          style={{
            background: 'var(--bg-subtle)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-sm)',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', fontWeight: 600 }}>
              <Shield size={14} color="var(--accent-primary)" />
              <span>Arbitrator Jurisdiction</span>
            </div>
            {isOpen && (
              <span
                className={`badge ${arbInfo.isBackupActive ? 'badge-warning' : 'badge-info'}`}
                data-testid={`eligible-arb-badge-${order.id}-${milestone.idx}`}
              >
                {arbInfo.isBackupActive ? 'Backup Arbitrator Eligible Now' : 'Primary Arbitrator Eligible'}
              </span>
            )}
          </div>

          <div className="milestone-dispute-grid">
            <div>
              <span className="kv-label">Primary Arbitrator</span>
              <div style={{ marginTop: 2 }}>
                <AddressDisplay address={disputeCase.primaryArbitrator} chainId={chainId} showExplorer={!isDemo} />
              </div>
            </div>
            <div>
              <span className="kv-label">Backup Arbitrator</span>
              <div style={{ marginTop: 2 }}>
                {hasBackupArbitrator(disputeCase) ? (
                  <AddressDisplay address={disputeCase.backupArbitrator} chainId={chainId} showExplorer={!isDemo} />
                ) : (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>None configured</span>
                )}
              </div>
            </div>
            <div>
              <span className="kv-label">Backup Switch (`switchAt`)</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.8rem', marginTop: 2 }}>
                <Clock size={12} />
                <span>
                  {formatUnixTimestamp(disputeCase.switchAt)}{' '}
                  ({formatRelativeDeadline(disputeCase.switchAt, chainNow)})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Evidence List */}
        {Array.isArray(disputeCase.evidence) && disputeCase.evidence.length > 0 && (
          <div>
            <span className="kv-label">Evidence Digests ({disputeCase.evidence.length})</span>
            <ul className="evidence-list">
              {disputeCase.evidence.map((ev, i) => (
                <li key={`${ev.digest}-${i}`} className="mono">
                  {shortenHash(ev.digest, 12, 10)}{' '}
                  <span style={{ color: 'var(--text-muted)' }}>
                    by {ev.author ? `${ev.author.slice(0, 6)}…${ev.author.slice(-4)}` : 'party'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Closed Allocation */}
        {!isOpen && (
          <div className="banner banner-info">
            <Scale size={16} className="banner-icon" />
            <div className="banner-body">
              <span className="banner-title">Ruling Finalized</span>
              <span className="banner-text mono tabular">
                Freelancer: {formatTokenUnits(disputeCase.toFreelancer)} {tokenSymbol} · Employer:{' '}
                {formatTokenUnits(disputeCase.toEmployer)} {tokenSymbol}
              </span>
            </div>
          </div>
        )}

        {/* Add Evidence Form (Employer or Freelancer on Open Case) */}
        {actions.canAddEvidence && (
          <form onSubmit={handleAddEvidence} className="milestone-inline-form" noValidate>
            <div style={{ flex: 1 }}>
              <label htmlFor={`disp-ev-${order.id}-${milestone.idx}`} className="form-label">
                Submit Evidence Digest (plain text hashed via keccak256, or raw 0x bytes32)
              </label>
              <input
                id={`disp-ev-${order.id}-${milestone.idx}`}
                type="text"
                className={`form-input ${evidenceErr ? 'invalid' : ''}`}
                value={evidenceInput}
                onChange={(e) => {
                  setEvidenceInput(e.target.value);
                  setEvidenceErr('');
                }}
                placeholder="e.g. ipfs://evidence-bundle-02.pdf"
                disabled={disabledWrites}
              />
              {evidenceErr && <div className="form-error">{evidenceErr}</div>}
            </div>
            <button
              type="submit"
              className="btn btn-secondary btn-sm"
              style={{ alignSelf: 'flex-end' }}
              disabled={disabledWrites}
            >
              <FilePlus2 size={14} />
              Add Evidence
            </button>
          </form>
        )}

        {/* Split Ruling Form (Strictly restricted to currently eligible arbitrator!) */}
        {actions.canRule ? (
          <form onSubmit={handleRule} className="ruling-form-box" noValidate>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.85rem' }}>
                Issue Split Ruling — Must sum to {formatTokenUnits(milestone.amount)} {tokenSymbol}
              </strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applyPreset(milestoneUnits)}
                >
                  100% Freelancer
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applyPreset(milestoneUnits / 2n)}
                >
                  50 / 50 Split
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applyPreset(0n)}
                >
                  100% Employer
                </button>
              </div>
            </div>

            <div className="ruling-inputs-grid">
              <div>
                <label htmlFor={`dp-free-${order.id}-${milestone.idx}`} className="form-label">
                  To Freelancer ({tokenSymbol})
                </label>
                <input
                  id={`dp-free-${order.id}-${milestone.idx}`}
                  type="text"
                  inputMode="decimal"
                  className="form-input mono"
                  value={toFreeInput}
                  onChange={(e) => {
                    setToFreeInput(e.target.value);
                    setSplitErr('');
                  }}
                  disabled={disabledWrites}
                  data-testid={`disputes-rule-free-${order.id}-${milestone.idx}`}
                />
              </div>
              <div>
                <label htmlFor={`dp-emp-${order.id}-${milestone.idx}`} className="form-label">
                  To Employer ({tokenSymbol})
                </label>
                <input
                  id={`dp-emp-${order.id}-${milestone.idx}`}
                  type="text"
                  inputMode="decimal"
                  className="form-input mono"
                  value={toEmpInput}
                  onChange={(e) => {
                    setToEmpInput(e.target.value);
                    setSplitErr('');
                  }}
                  disabled={disabledWrites}
                  data-testid={`disputes-rule-emp-${order.id}-${milestone.idx}`}
                />
              </div>
            </div>

            {splitErr && <div className="form-error">{splitErr}</div>}

            <div>
              <button
                type="submit"
                className="btn btn-danger btn-sm"
                disabled={disabledWrites}
                data-testid={`disputes-rule-submit-${order.id}-${milestone.idx}`}
              >
                <Scale size={14} />
                Finalize Split Ruling
              </button>
            </div>
          </form>
        ) : isOpen ? (
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Ruling controls are restricted to the currently eligible arbitrator (
            <span className="mono">
              {arbInfo.activeArbitrator
                ? `${arbInfo.activeArbitrator.slice(0, 6)}…${arbInfo.activeArbitrator.slice(-4)}`
                : 'none'}
            </span>
            ).
            {sameAddress(account, disputeCase.primaryArbitrator) && arbInfo.isBackupActive
              ? ' The primary arbitration window has elapsed and authority escalated to the backup arbitrator.'
              : sameAddress(account, disputeCase.backupArbitrator) && !arbInfo.isBackupActive
                ? ' Backup arbitrator authority activates once chain time reaches switchAt.'
                : ''}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export default function DisputesPage() {
  const {
    isDemo,
    isConnected,
    walletStatus,
    canPerformLiveWrites,
    account,
    walletChainId,
    orders,
    ordersStatus,
    liveDataAvailable,
    tokenMeta,
    chainNow,
    confirmationContext,
    isLoading,
    isBusy,
    connectLiveWallet,
    refreshOrders,
    enterDemoMode,
    executeEscrowAction,
  } = useEscrowApp();

  const [tab, setTab] = useState('open');
  const [pendingAction, setPendingAction] = useState(null);

  const symbol = tokenMeta?.symbol || TOKEN_SYMBOL;
  const effectiveNow = chainNow || Math.floor(Date.now() / 1000);
  const canWrite = isDemo || canPerformLiveWrites;

  const allCases = useMemo(() => {
    const list = [];
    for (const order of orders) {
      const milestones = Array.isArray(order.milestones) ? order.milestones : [];
      for (const m of milestones) {
        if (m.disputeCase && Number(m.disputeCase.status) !== CASE_STATUS.NONE) {
          list.push({ order, milestone: m, disputeCase: m.disputeCase });
        } else if (Number(m.status) === MILESTONE_STATUS.DISPUTED) {
          list.push({
            order,
            milestone: m,
            disputeCase: {
              orderId: order.id,
              milestoneIndex: m.idx,
              employer: order.employer,
              freelancer: order.freelancer,
              primaryArbitrator: order.primaryArbitrator,
              backupArbitrator: order.backupArbitrator,
              reasonHash: '',
              amount: m.amount,
              switchAt: 0,
              toFreelancer: m.toFreelancer,
              toEmployer: m.toEmployer,
              status: CASE_STATUS.OPEN,
              evidence: [],
            },
          });
        }
      }
    }
    return list;
  }, [orders]);

  const openCases = useMemo(
    () => allCases.filter((c) => Number(c.disputeCase.status) === CASE_STATUS.OPEN),
    [allCases],
  );
  const closedCases = useMemo(
    () => allCases.filter((c) => Number(c.disputeCase.status) === CASE_STATUS.CLOSED),
    [allCases],
  );

  const visibleCases = tab === 'open' ? openCases : closedCases;

  const requestAction = (config) => {
    setPendingAction({
      ...config,
      capturedContext: { ...confirmationContext },
    });
  };

  const dialogValidity = pendingAction
    ? validateConfirmationContext(pendingAction.capturedContext, confirmationContext)
    : { valid: true, reason: '' };

  const handleConfirm = async () => {
    if (!pendingAction) return;
    const check = validateConfirmationContext(pendingAction.capturedContext, confirmationContext);
    if (!check.valid) return;
    const req = pendingAction;
    setPendingAction(null);
    await executeEscrowAction(req.action, req.params, req.actionLabel, req.capturedContext);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header">
        <div>
          <h2>Disputes & Split Arbitration</h2>
          <p>
            Per-milestone dispute cases managed by <code className="mono">DisputeResolution.sol</code>{' '}
            with primary and optional time-escalated backup arbitrators.
          </p>
        </div>

        {isConnected && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={refreshOrders}
            disabled={isLoading}
          >
            <RefreshCw size={14} className={isLoading ? 'spin' : ''} />
            Refresh
          </button>
        )}
      </div>

      {/* Prototype Arbitration Notice */}
      <div className="banner banner-warning" role="note">
        <AlertTriangle size={17} className="banner-icon" />
        <div className="banner-body">
          <span className="banner-title">Prototype Arbitration Model Notice</span>
          <span className="banner-text">
            Each order appoints a primary arbitrator and optional backup arbitrator on-chain.
            Rulings split the disputed milestone between employer and freelancer as claimable
            withdrawal credits. This academic prototype does not provide legally binding arbitration.
          </span>
        </div>
      </div>

      {/* Open / Closed Filter Tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'open' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('open')}
          data-testid="disputes-tab-open"
        >
          Open Disputes ({openCases.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'closed' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('closed')}
          data-testid="disputes-tab-closed"
        >
          Resolved Disputes ({closedCases.length})
        </button>
      </div>

      {/* Content */}
      {!isDemo && !isConnected ? (
        <div className="card">
          <EmptyState
            icon={Wallet}
            title="Connect Wallet to Inspect Live Disputes"
            description="Authorize MetaMask on a supported testnet to inspect per-milestone dispute cases, or switch to Demo Mode to test Primary and Backup arbitrator split rulings."
            action={
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={connectLiveWallet}
                  disabled={walletStatus === 'connecting'}
                >
                  Connect Wallet
                </button>
                <button type="button" className="btn btn-secondary" onClick={enterDemoMode}>
                  Try Demo Mode
                </button>
              </>
            }
          />
        </div>
      ) : isLoading && ordersStatus === 'loading' ? (
        <div className="card">
          <div className="card-body">
            <LoadingSkeleton variant="table" rows={4} />
          </div>
        </div>
      ) : !liveDataAvailable ? (
        <div className="card">
          <EmptyState
            icon={Scale}
            title="Live Dispute Data Unavailable"
            description="Verify your active network and all three deployed contract addresses before inspecting disputes."
          />
        </div>
      ) : visibleCases.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Scale}
            title={tab === 'open' ? 'No Open Milestone Disputes' : 'No Resolved Disputes Loaded'}
            description={
              tab === 'open'
                ? 'There are currently no open milestone disputes in the loaded orders.'
                : 'No closed dispute rulings are present in the loaded orders.'
            }
          />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {visibleCases.map((item) => (
            <DisputeCaseCard
              key={`${item.order.id}-${item.milestone.idx}`}
              item={item}
              account={account}
              chainNow={effectiveNow}
              chainId={walletChainId}
              isDemo={isDemo}
              canWrite={canWrite}
              isBusy={isBusy}
              tokenSymbol={symbol}
              onRequestAction={requestAction}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title || ''}
        description={pendingAction?.description || ''}
        confirmLabel={pendingAction?.confirmLabel || 'Confirm'}
        tone={pendingAction?.tone || 'primary'}
        confirmDisabled={!dialogValidity.valid}
        invalidationReason={dialogValidity.valid ? '' : dialogValidity.reason}
        onConfirm={handleConfirm}
        onCancel={() => setPendingAction(null)}
        isBusy={isBusy}
      />
    </div>
  );
}
