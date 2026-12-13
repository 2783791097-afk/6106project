import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  Scale,
  Send,
  TimerReset,
} from 'lucide-react';
import { ethers } from 'ethers';
import { CASE_STATUS, MILESTONE_STATUS, TOKEN_SYMBOL } from '../../constants/orders.js';
import {
  formatRelativeDeadline,
  formatTokenExact,
  formatTokenUnits,
  formatUnixTimestamp,
  shortenHash,
  toBigIntSafe,
} from '../../utils/format.js';
import { getEligibleArbitrator, getMilestoneActions } from '../../utils/permissions.js';
import { validateHashOrText, validateSplitAllocation } from '../../utils/validation.js';
import AddressDisplay from '../common/AddressDisplay.jsx';
import StatusBadge from '../common/StatusBadge.jsx';

export default function MilestoneCard({
  order,
  milestone,
  account,
  chainNow,
  chainId,
  isDemo,
  canWrite,
  isBusy,
  tokenSymbol = TOKEN_SYMBOL,
  onRequestAction,
}) {
  const [deliveryInput, setDeliveryInput] = useState('');
  const [deliveryErr, setDeliveryErr] = useState('');
  const [disputeReasonInput, setDisputeReasonInput] = useState('');
  const [disputeErr, setDisputeErr] = useState('');
  const [evidenceInput, setEvidenceInput] = useState('');
  const [evidenceErr, setEvidenceErr] = useState('');
  const [showDisputeForm, setShowDisputeForm] = useState(false);

  // Split ruling state (default 50/50 split calculated strictly in BigInt)
  const milestoneUnits = toBigIntSafe(milestone.amount);
  const halfUnits = milestoneUnits / 2n;
  const [toFreelancerInput, setToFreelancerInput] = useState(() => formatTokenExact(halfUnits));
  const [toEmployerInput, setToEmployerInput] = useState(() =>
    formatTokenExact(milestoneUnits - halfUnits),
  );
  const [splitErr, setSplitErr] = useState('');

  const disputeCase = milestone.disputeCase || null;
  const actions = useMemo(
    () => getMilestoneActions(order, milestone, disputeCase, account, chainNow),
    [order, milestone, disputeCase, account, chainNow],
  );
  const arbInfo = useMemo(
    () => getEligibleArbitrator(disputeCase, chainNow),
    [disputeCase, chainNow],
  );

  const mStatus = Number(milestone.status);
  const hasDeliveryHash =
    milestone.deliveryHash && milestone.deliveryHash !== ethers.ZeroHash;
  const disabledWrites = isBusy || !canWrite;

  const handleSubmitDelivery = (e) => {
    e.preventDefault();
    const check = validateHashOrText(deliveryInput, 'Delivery reference');
    if (!check.valid) {
      setDeliveryErr(check.error);
      return;
    }
    setDeliveryErr('');
    onRequestAction({
      action: 'submit',
      actionLabel: `Submit Milestone #${milestone.idx + 1}`,
      params: {
        orderId: order.id,
        milestoneIndex: milestone.idx,
        deliveryHash: check.hash,
      },
      title: `Submit Work for Milestone #${milestone.idx + 1}?`,
      description: check.isRawHash
        ? `Submits bytes32 delivery digest ${shortenHash(check.hash)} on-chain and starts the employer review window.`
        : `Hashes your delivery reference off-chain with keccak256 (${shortenHash(check.hash)}) and records only the digest on-chain.`,
      confirmLabel: isDemo ? 'Submit Deliverable (Demo)' : 'Sign & Submit in MetaMask',
    });
  };

  const handleRaiseDispute = (e) => {
    e.preventDefault();
    const check = validateHashOrText(disputeReasonInput, 'Dispute reason');
    if (!check.valid) {
      setDisputeErr(check.error);
      return;
    }
    setDisputeErr('');
    onRequestAction({
      action: 'raiseDispute',
      actionLabel: `Raise Dispute (Milestone #${milestone.idx + 1})`,
      params: {
        orderId: order.id,
        milestoneIndex: milestone.idx,
        reasonHash: check.hash,
      },
      title: `Open Dispute for Milestone #${milestone.idx + 1}?`,
      description: `Freezes ${formatTokenUnits(milestone.amount)} ${tokenSymbol} in DisputeResolution using reason digest ${shortenHash(check.hash)}. Only the bytes32 digest is stored on-chain.`,
      confirmLabel: isDemo ? 'Open Dispute (Demo)' : 'Sign & Open Dispute',
      tone: 'danger',
    });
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
      actionLabel: `Add Evidence (Milestone #${milestone.idx + 1})`,
      params: {
        orderId: order.id,
        milestoneIndex: milestone.idx,
        digest: check.hash,
      },
      title: `Record Evidence Digest for Milestone #${milestone.idx + 1}?`,
      description: `Records bytes32 evidence digest ${shortenHash(check.hash)} on DisputeResolution. Duplicate digests are rejected by the contract.`,
      confirmLabel: isDemo ? 'Add Evidence (Demo)' : 'Sign & Submit Evidence',
    });
  };

  const handleSubmitRuling = (e) => {
    e.preventDefault();
    const check = validateSplitAllocation(toFreelancerInput, toEmployerInput, milestoneUnits);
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
      actionLabel: `Issue Split Ruling (Milestone #${milestone.idx + 1})`,
      params: {
        orderId: order.id,
        milestoneIndex: milestone.idx,
        toFreelancerUnits: check.normalized.toFreelancer,
        toEmployerUnits: check.normalized.toEmployer,
        toFreelancerDisplay: toFreelancerInput.trim(),
        toEmployerDisplay: toEmployerInput.trim(),
      },
      title: `Finalize Ruling for Milestone #${milestone.idx + 1}?`,
      description: `Allocates ${formatTokenUnits(check.normalized.toFreelancer)} ${tokenSymbol} to the freelancer and ${formatTokenUnits(check.normalized.toEmployer)} ${tokenSymbol} to the employer as claimable withdrawal credits. This ruling is final.`,
      confirmLabel: isDemo ? 'Issue Ruling (Demo)' : 'Sign & Finalize Ruling',
      tone: 'danger',
    });
  };

  const applySplitPreset = (freelancerUnits) => {
    const employerUnits = milestoneUnits - freelancerUnits;
    setToFreelancerInput(formatTokenExact(freelancerUnits));
    setToEmployerInput(formatTokenExact(employerUnits));
    setSplitErr('');
  };

  return (
    <article
      className={`milestone-card ${mStatus === MILESTONE_STATUS.DISPUTED ? 'milestone-card-disputed' : ''}`}
      data-testid={`milestone-card-${order.id}-${milestone.idx}`}
    >
      <div className="milestone-card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="milestone-index-pill mono">Milestone #{milestone.idx + 1}</span>
          <StatusBadge status={milestone.status} kind="milestone" />
          <span className="mono tabular" style={{ fontWeight: 700, fontSize: '0.95rem' }}>
            {formatTokenUnits(milestone.amount)} {tokenSymbol}
          </span>
        </div>

        <div className="milestone-deadline-tag">
          <Clock size={13} />
          <span>
            Due {formatUnixTimestamp(milestone.dueAt)}{' '}
            {chainNow ? `(${formatRelativeDeadline(milestone.dueAt, chainNow)})` : ''}
          </span>
        </div>
      </div>

      <div className="milestone-card-meta">
        <div>
          <span className="kv-label">Delivery Hash</span>
          <div className="mono" style={{ fontSize: '0.78rem', marginTop: 2 }} title={milestone.deliveryHash}>
            {hasDeliveryHash ? shortenHash(milestone.deliveryHash, 12, 10) : 'Not submitted'}
          </div>
        </div>

        <div>
          <span className="kv-label">Review Window Ends</span>
          <div style={{ fontSize: '0.8rem', marginTop: 2 }}>
            {milestone.reviewEnd > 0 ? (
              <>
                {formatUnixTimestamp(milestone.reviewEnd)}{' '}
                <span style={{ color: 'var(--text-muted)' }}>
                  ({formatRelativeDeadline(milestone.reviewEnd, chainNow)})
                </span>
              </>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>Starts upon submission</span>
            )}
          </div>
        </div>

        {mStatus === MILESTONE_STATUS.SETTLED && (
          <div>
            <span className="kv-label">Final Allocation</span>
            <div className="mono tabular" style={{ fontSize: '0.8rem', marginTop: 2 }}>
              Freelancer: <strong>{formatTokenUnits(milestone.toFreelancer)}</strong> · Employer:{' '}
              <strong>{formatTokenUnits(milestone.toEmployer)}</strong> {tokenSymbol}
            </div>
          </div>
        )}
      </div>

      {/* Dispute Case Details (when Open or Closed) */}
      {disputeCase && Number(disputeCase.status) !== CASE_STATUS.NONE && (
        <div className="milestone-dispute-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: '0.84rem' }}>
              <Scale size={14} color="var(--danger-solid)" />
              <span>Dispute Case</span>
              <StatusBadge status={disputeCase.status} kind="case" />
            </div>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              {arbInfo.isBackupActive
                ? 'Backup Arbitrator Active (switchAt passed)'
                : arbInfo.hasBackup
                  ? `Backup switch: ${formatUnixTimestamp(arbInfo.switchAt)}`
                  : 'Primary Arbitrator only'}
            </span>
          </div>

          <div className="milestone-dispute-grid">
            <div>
              <span className="kv-label">Reason Digest</span>
              <div className="mono" style={{ fontSize: '0.76rem', marginTop: 2 }} title={disputeCase.reasonHash}>
                {shortenHash(disputeCase.reasonHash, 12, 10)}
              </div>
            </div>
            <div>
              <span className="kv-label">Eligible Arbitrator</span>
              <div style={{ marginTop: 2 }}>
                <AddressDisplay
                  address={arbInfo.activeArbitrator}
                  chainId={chainId}
                  showExplorer={!isDemo}
                  label="eligible arbitrator"
                />
              </div>
            </div>
          </div>

          {Array.isArray(disputeCase.evidence) && disputeCase.evidence.length > 0 ? (
            <div style={{ marginTop: 8 }}>
              <span className="kv-label">Submitted Evidence Digests ({disputeCase.evidence.length})</span>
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
          ) : !isDemo ? (
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Evidence digests are emitted via <code className="mono">EvidenceAdded</code> events on{' '}
              <code className="mono">DisputeResolution.sol</code> (not stored as an enumerable
              on-chain array).
            </p>
          ) : null}
        </div>
      )}

      {/* Role- & Time-Gated Action Controls */}
      <div className="milestone-actions-area">
        {/* 1. Freelancer Submit Work */}
        {actions.canSubmit && (
          <form onSubmit={handleSubmitDelivery} className="milestone-inline-form" noValidate>
            <div style={{ flex: 1 }}>
              <label htmlFor={`delivery-${order.id}-${milestone.idx}`} className="form-label">
                Submit Work Deliverable (text hashed locally via keccak256, or raw 0x bytes32)
              </label>
              <input
                id={`delivery-${order.id}-${milestone.idx}`}
                type="text"
                className={`form-input ${deliveryErr ? 'invalid' : ''}`}
                value={deliveryInput}
                onChange={(e) => {
                  setDeliveryInput(e.target.value);
                  setDeliveryErr('');
                }}
                placeholder="e.g. ipfs://cid-or-release-tag-v1 (only keccak256 digest stored on-chain)"
                disabled={disabledWrites}
                data-testid={`submit-delivery-input-${milestone.idx}`}
              />
              {deliveryErr && <div className="form-error">{deliveryErr}</div>}
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ alignSelf: 'flex-end' }}
              disabled={disabledWrites}
              data-testid={`submit-delivery-btn-${milestone.idx}`}
            >
              <Send size={14} />
              Submit Work
            </button>
          </form>
        )}

        {/* 2. Employer Overdue Refund */}
        {actions.canRefundOverdue && (
          <div className="milestone-action-row">
            <span className="badge badge-warning">
              <AlertTriangle size={12} />
              Milestone overdue — employer refund available
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={disabledWrites}
              onClick={() =>
                onRequestAction({
                  action: 'refundOverdue',
                  actionLabel: `Refund Overdue Milestone #${milestone.idx + 1}`,
                  params: { orderId: order.id, milestoneIndex: milestone.idx },
                  title: `Claim Overdue Refund for Milestone #${milestone.idx + 1}?`,
                  description: `Credits ${formatTokenUnits(milestone.amount)} ${tokenSymbol} to the employer's claimable balance because the freelancer did not submit before the due date.`,
                  confirmLabel: isDemo ? 'Credit Refund (Demo)' : 'Sign & Refund Overdue',
                })
              }
              data-testid={`refund-overdue-btn-${milestone.idx}`}
            >
              <TimerReset size={14} />
              Refund Overdue ({formatTokenUnits(milestone.amount)} {tokenSymbol})
            </button>
          </div>
        )}

        {/* 3. Employer Approve or Party Dispute (during review window) */}
        {(actions.canApprove || actions.canRaiseDispute) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="milestone-action-row">
              {actions.canApprove && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={disabledWrites}
                  onClick={() =>
                    onRequestAction({
                      action: 'approveMilestone',
                      actionLabel: `Approve Milestone #${milestone.idx + 1}`,
                      params: { orderId: order.id, milestoneIndex: milestone.idx },
                      title: `Approve Milestone #${milestone.idx + 1}?`,
                      description: `Credits ${formatTokenUnits(milestone.amount)} ${tokenSymbol} to the freelancer's claimable withdrawal balance. This action is irreversible.`,
                      confirmLabel: isDemo ? 'Approve Milestone (Demo)' : 'Sign & Approve Milestone',
                    })
                  }
                  data-testid={`approve-milestone-btn-${milestone.idx}`}
                >
                  <CheckCircle2 size={14} />
                  Approve & Credit ({formatTokenUnits(milestone.amount)} {tokenSymbol})
                </button>
              )}

              {actions.canRaiseDispute && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={disabledWrites}
                  onClick={() => setShowDisputeForm((v) => !v)}
                  data-testid={`toggle-dispute-btn-${milestone.idx}`}
                >
                  <Scale size={14} />
                  {showDisputeForm ? 'Hide Dispute Form' : 'Raise Dispute'}
                </button>
              )}
            </div>

            {showDisputeForm && actions.canRaiseDispute && (
              <form onSubmit={handleRaiseDispute} className="milestone-inline-form" noValidate>
                <div style={{ flex: 1 }}>
                  <label htmlFor={`dispute-reason-${order.id}-${milestone.idx}`} className="form-label">
                    Dispute Reason (hashed locally via keccak256, or raw 0x bytes32)
                  </label>
                  <input
                    id={`dispute-reason-${order.id}-${milestone.idx}`}
                    type="text"
                    className={`form-input ${disputeErr ? 'invalid' : ''}`}
                    value={disputeReasonInput}
                    onChange={(e) => {
                      setDisputeReasonInput(e.target.value);
                      setDisputeErr('');
                    }}
                    placeholder="Describe the dispute reference (original text stays off-chain)"
                    disabled={disabledWrites}
                    data-testid={`dispute-reason-input-${milestone.idx}`}
                  />
                  {disputeErr && <div className="form-error">{disputeErr}</div>}
                </div>
                <button
                  type="submit"
                  className="btn btn-danger btn-sm"
                  style={{ alignSelf: 'flex-end' }}
                  disabled={disabledWrites}
                  data-testid={`raise-dispute-submit-btn-${milestone.idx}`}
                >
                  <Scale size={14} />
                  Open Dispute
                </button>
              </form>
            )}
          </div>
        )}

        {/* 4. Freelancer Claim Review Timeout */}
        {actions.canClaimReviewTimeout && (
          <div className="milestone-action-row">
            <span className="badge badge-success">
              <FileCheck2 size={12} />
              Review window elapsed — timeout claim eligible
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={disabledWrites}
              onClick={() =>
                onRequestAction({
                  action: 'claimReviewTimeout',
                  actionLabel: `Claim Review Timeout (Milestone #${milestone.idx + 1})`,
                  params: { orderId: order.id, milestoneIndex: milestone.idx },
                  title: `Claim Review Timeout for Milestone #${milestone.idx + 1}?`,
                  description: `Credits ${formatTokenUnits(milestone.amount)} ${tokenSymbol} to your claimable balance because the employer's review window elapsed without objection.`,
                  confirmLabel: isDemo ? 'Claim Timeout (Demo)' : 'Sign & Claim Timeout',
                })
              }
              data-testid={`claim-timeout-btn-${milestone.idx}`}
            >
              <TimerReset size={14} />
              Claim Review Timeout ({formatTokenUnits(milestone.amount)} {tokenSymbol})
            </button>
          </div>
        )}

        {/* 5. Add Evidence (Employer or Freelancer on Open Dispute) */}
        {actions.canAddEvidence && (
          <form onSubmit={handleAddEvidence} className="milestone-inline-form" noValidate>
            <div style={{ flex: 1 }}>
              <label htmlFor={`evidence-${order.id}-${milestone.idx}`} className="form-label">
                Add Dispute Evidence Digest (text hashed locally, or raw 0x bytes32)
              </label>
              <input
                id={`evidence-${order.id}-${milestone.idx}`}
                type="text"
                className={`form-input ${evidenceErr ? 'invalid' : ''}`}
                value={evidenceInput}
                onChange={(e) => {
                  setEvidenceInput(e.target.value);
                  setEvidenceErr('');
                }}
                placeholder="e.g. ipfs://evidence-bundle-v2.json"
                disabled={disabledWrites}
                data-testid={`add-evidence-input-${milestone.idx}`}
              />
              {evidenceErr && <div className="form-error">{evidenceErr}</div>}
            </div>
            <button
              type="submit"
              className="btn btn-secondary btn-sm"
              style={{ alignSelf: 'flex-end' }}
              disabled={disabledWrites}
              data-testid={`add-evidence-btn-${milestone.idx}`}
            >
              <FilePlus2 size={14} />
              Add Evidence
            </button>
          </form>
        )}

        {/* 6. Arbitrator Split Ruling (Strictly restricted to currently eligible arbitrator) */}
        {actions.canRule && (
          <form onSubmit={handleSubmitRuling} className="ruling-form-box" noValidate>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.84rem' }}>
                Arbitrator Split Ruling (Total must equal {formatTokenUnits(milestone.amount)}{' '}
                {tokenSymbol})
              </strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applySplitPreset(milestoneUnits)}
                >
                  100% Freelancer
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applySplitPreset(milestoneUnits / 2n)}
                >
                  50 / 50
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applySplitPreset(0n)}
                >
                  100% Employer
                </button>
              </div>
            </div>

            <div className="ruling-inputs-grid">
              <div>
                <label htmlFor={`split-free-${order.id}-${milestone.idx}`} className="form-label">
                  To Freelancer ({tokenSymbol})
                </label>
                <input
                  id={`split-free-${order.id}-${milestone.idx}`}
                  type="text"
                  inputMode="decimal"
                  className="form-input mono"
                  value={toFreelancerInput}
                  onChange={(e) => {
                    setToFreelancerInput(e.target.value);
                    setSplitErr('');
                  }}
                  disabled={disabledWrites}
                  data-testid={`rule-freelancer-input-${milestone.idx}`}
                />
              </div>
              <div>
                <label htmlFor={`split-emp-${order.id}-${milestone.idx}`} className="form-label">
                  To Employer ({tokenSymbol})
                </label>
                <input
                  id={`split-emp-${order.id}-${milestone.idx}`}
                  type="text"
                  inputMode="decimal"
                  className="form-input mono"
                  value={toEmployerInput}
                  onChange={(e) => {
                    setToEmployerInput(e.target.value);
                    setSplitErr('');
                  }}
                  disabled={disabledWrites}
                  data-testid={`rule-employer-input-${milestone.idx}`}
                />
              </div>
            </div>

            {splitErr && <div className="form-error">{splitErr}</div>}

            <div>
              <button
                type="submit"
                className="btn btn-danger btn-sm"
                disabled={disabledWrites}
                data-testid={`submit-ruling-btn-${milestone.idx}`}
              >
                <Scale size={14} />
                Finalize Split Ruling
              </button>
            </div>
          </form>
        )}
      </div>
    </article>
  );
}
