import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Coins,
  FilePlus2,
  Lock,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { ethers } from 'ethers';
import {
  DAY_SECONDS,
  MAX_MILESTONES,
  ORDER_STATUS,
  TOKEN_SYMBOL,
} from '../constants/orders.js';
import { DEMO_IDENTITIES } from '../mocks/demoData.js';
import { useEscrowApp } from '../hooks/useEscrowApp.js';
import {
  formatDurationSeconds,
  formatTokenUnits,
  shortenHash,
  toBigIntSafe,
} from '../utils/format.js';
import { sameAddress } from '../utils/permissions.js';
import {
  validateHashOrText,
  validateMilestones,
  validateOrderRoles,
  validateWindowSeconds,
} from '../utils/validation.js';
import { validateConfirmationContext } from '../utils/walletSession.js';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';

function defaultFutureDateTime(daysFromNow) {
  const dt = new Date(Date.now() + daysFromNow * DAY_SECONDS * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export default function CreateOrderPage() {
  const navigate = useNavigate();
  const {
    isDemo,
    isConnected,
    walletStatus,
    canPerformLiveWrites,
    account,
    walletNetwork,
    tokenBalance,
    tokenAllowance,
    tokenMeta,
    chainNow,
    orders,
    confirmationContext,
    connectLiveWallet,
    executeEscrowAction,
    isBusy,
  } = useEscrowApp();

  const symbol = tokenMeta?.symbol || TOKEN_SYMBOL;

  const [freelancer, setFreelancer] = useState('');
  const [primaryArbitrator, setPrimaryArbitrator] = useState('');
  const [backupArbitrator, setBackupArbitrator] = useState('');
  const [termsInput, setTermsInput] = useState('');
  const [reviewWindowValue, setReviewWindowValue] = useState('2');
  const [reviewWindowUnit, setReviewWindowUnit] = useState('days');
  const [arbWindowValue, setArbWindowValue] = useState('3');
  const [arbWindowUnit, setArbWindowUnit] = useState('days');

  const [milestones, setMilestones] = useState(() => [
    { id: 1, amount: '200', dueDate: defaultFutureDateTime(7) },
    { id: 2, amount: '300', dueDate: defaultFutureDateTime(14) },
  ]);

  const [errors, setErrors] = useState({});
  const [milestoneRowErrors, setMilestoneRowErrors] = useState([]);
  const [pendingDialog, setPendingDialog] = useState(null);

  // Preserves created order ID across Approve & Fund steps so partial failure never creates a duplicate order!
  const [createdOrderId, setCreatedOrderId] = useState(null);

  // Never carry a created order ID across Demo <-> Live mode transitions
  useEffect(() => {
    setCreatedOrderId(null);
  }, [isDemo]);

  const createdOrder = useMemo(
    () => (createdOrderId ? orders.find((o) => o.id === String(createdOrderId)) || null : null),
    [orders, createdOrderId],
  );
  const isCreatedOrderEmployer = Boolean(
    createdOrder && account && sameAddress(account, createdOrder.employer),
  );

  const effectiveNow = chainNow || Math.floor(Date.now() / 1000);

  const toSeconds = (val, unit) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0 || !Number.isInteger(n)) return '';
    if (unit === 'days') return String(n * DAY_SECONDS);
    if (unit === 'hours') return String(n * 3600);
    return String(n);
  };

  const reviewSecondsStr = toSeconds(reviewWindowValue, reviewWindowUnit);
  const arbSecondsStr = toSeconds(arbWindowValue, arbWindowUnit);

  const termsPreview = useMemo(() => {
    if (!termsInput.trim()) return null;
    return validateHashOrText(termsInput, 'Project terms');
  }, [termsInput]);

  const liveMilestoneCheck = useMemo(
    () => validateMilestones(milestones, effectiveNow),
    [milestones, effectiveNow],
  );

  const addMilestoneRow = () => {
    if (milestones.length >= MAX_MILESTONES) return;
    setMilestones((prev) => [
      ...prev,
      {
        id: Date.now() + Math.random(),
        amount: '100',
        dueDate: defaultFutureDateTime((prev.length + 1) * 7),
      },
    ]);
  };

  const removeMilestoneRow = (index) => {
    if (milestones.length <= 1) return;
    setMilestones((prev) => prev.filter((_, idx) => idx !== index));
    setMilestoneRowErrors((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateMilestoneRow = (index, field, value) => {
    setMilestones((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)),
    );
  };

  const fillDemoSample = () => {
    const free = DEMO_IDENTITIES.find((d) => d.id === 'freelancer');
    const prim = DEMO_IDENTITIES.find((d) => d.id === 'primary_arbitrator');
    const back = DEMO_IDENTITIES.find((d) => d.id === 'backup_arbitrator');
    setFreelancer(free?.address || '');
    setPrimaryArbitrator(prim?.address || '');
    setBackupArbitrator(back?.address || '');
    setTermsInput('Milestone-based Web3 billing dashboard implementation agreement v1.0');
    setReviewWindowValue('2');
    setReviewWindowUnit('days');
    setArbWindowValue('3');
    setArbWindowUnit('days');
    setMilestones([
      { id: 101, amount: '250', dueDate: defaultFutureDateTime(7) },
      { id: 102, amount: '350', dueDate: defaultFutureDateTime(14) },
    ]);
    setErrors({});
    setMilestoneRowErrors([]);
  };

  const handleSubmitCreate = (e) => {
    e.preventDefault();
    const nextErrors = {};

    const rolesCheck = validateOrderRoles({
      employer: account,
      freelancer,
      primaryArbitrator,
      backupArbitrator,
    });
    if (!rolesCheck.valid) {
      Object.assign(nextErrors, rolesCheck.errors);
    }

    const termsCheck = validateHashOrText(termsInput, 'Project terms');
    if (!termsCheck.valid) nextErrors.terms = termsCheck.error;

    const revCheck = validateWindowSeconds(reviewSecondsStr, 'Review window');
    if (!revCheck.valid) nextErrors.reviewWindow = revCheck.error;

    const arbCheck = validateWindowSeconds(arbSecondsStr, 'Arbitration window');
    if (!arbCheck.valid) nextErrors.arbitrationWindow = arbCheck.error;

    const mCheck = validateMilestones(milestones, effectiveNow);
    if (mCheck.listError) nextErrors.milestones = mCheck.listError;
    setMilestoneRowErrors(mCheck.rowErrors);

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !mCheck.valid) {
      return;
    }

    setPendingDialog({
      action: 'createOrder',
      actionLabel: 'Create Milestone Order',
      title: 'Step 1 of 3 — Create Milestone Order?',
      description: isDemo
        ? `Creates a simulated ${mCheck.normalized.length}-milestone order totaling ${formatTokenUnits(mCheck.totalUnits)} ${symbol} in Awaiting Funding status.`
        : `Calls Escrow.createOrder() on ${walletNetwork?.name || 'the connected testnet'}. No tokens move during Step 1 — you will approve exact ${symbol} allowance and fund in Steps 2 and 3.`,
      confirmLabel: isDemo ? 'Create Order (Demo)' : 'Sign & Create Order',
      params: {
        freelancer: rolesCheck.normalized.freelancer,
        primaryArbitrator: rolesCheck.normalized.primaryArbitrator,
        backupArbitrator: rolesCheck.normalized.backupArbitrator,
        termsHash: termsCheck.hash,
        termsLabel: termsCheck.isRawHash ? '' : termsInput.trim().slice(0, 120),
        reviewWindow: Number(revCheck.seconds),
        arbitrationWindow: Number(arbCheck.seconds),
        totalAmount: mCheck.totalUnits,
        milestones: mCheck.normalized,
      },
      summaryRows: [
        { label: 'Milestones', value: `${mCheck.normalized.length}` },
        { label: 'Total Order Value', value: `${formatTokenUnits(mCheck.totalUnits)} ${symbol}` },
        { label: 'Terms Digest (bytes32)', value: shortenHash(termsCheck.hash, 10, 8) },
        { label: 'Review / Arbitration', value: `${formatDurationSeconds(Number(revCheck.seconds))} / ${formatDurationSeconds(Number(arbCheck.seconds))}` },
      ],
      capturedContext: { ...confirmationContext },
    });
  };

  const handleRequestApproveCreated = () => {
    if (!createdOrder) return;
    const totalUnits = toBigIntSafe(createdOrder.totalAmount);
    setPendingDialog({
      action: 'approve',
      actionLabel: `Approve ${formatTokenUnits(totalUnits)} ${symbol}`,
      title: `Step 2 of 3 — Approve Exact ${symbol} Allowance?`,
      description: `Grants the Escrow contract an exact allowance of ${formatTokenUnits(totalUnits)} ${symbol} for Order #${createdOrder.id}. Unlimited approvals are never requested.`,
      confirmLabel: isDemo ? 'Approve Allowance (Demo)' : 'Sign Approval in MetaMask',
      params: {
        orderId: createdOrder.id,
        amountUnits: totalUnits,
      },
      capturedContext: { ...confirmationContext },
    });
  };

  const handleRequestFundCreated = () => {
    if (!createdOrder) return;
    const totalUnits = toBigIntSafe(createdOrder.totalAmount);
    setPendingDialog({
      action: 'fund',
      actionLabel: `Fund Order #${createdOrder.id}`,
      title: `Step 3 of 3 — Fund Order #${createdOrder.id}?`,
      description: `Transfers ${formatTokenUnits(totalUnits)} ${symbol} into Escrow.sol and activates all ${createdOrder.milestoneCount} milestones to Pending.`,
      confirmLabel: isDemo ? 'Fund Order (Demo)' : 'Sign & Fund in MetaMask',
      params: {
        orderId: createdOrder.id,
      },
      capturedContext: { ...confirmationContext },
    });
  };

  const dialogValidity = pendingDialog
    ? validateConfirmationContext(pendingDialog.capturedContext, confirmationContext)
    : { valid: true, reason: '' };

  const handleConfirmDialog = async () => {
    if (!pendingDialog) return;
    const check = validateConfirmationContext(pendingDialog.capturedContext, confirmationContext);
    if (!check.valid) return;

    const req = pendingDialog;
    setPendingDialog(null);

    const res = await executeEscrowAction(
      req.action,
      req.params,
      req.actionLabel,
      req.capturedContext,
    );

    if (res.ok && req.action === 'createOrder' && res.orderId) {
      setCreatedOrderId(String(res.orderId));
    } else if (res.ok && req.action === 'fund' && res.orderId) {
      navigate(`/app/orders/${res.orderId}`);
    }
  };

  const curBal = toBigIntSafe(tokenBalance);
  const curAllow = toBigIntSafe(tokenAllowance);
  const createdTotal = createdOrder ? toBigIntSafe(createdOrder.totalAmount) : 0n;
  const createdNeedsApproval = createdOrder ? curAllow < createdTotal : false;
  const createdInsufficientBal = createdOrder ? curBal < createdTotal : false;
  const createdIsFunded =
    createdOrder && Number(createdOrder.status) !== ORDER_STATUS.AWAITING_FUNDING;

  const canWrite = isDemo || canPerformLiveWrites;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2>Create Milestone Escrow Order</h2>
          <p>
            Configure up to {MAX_MILESTONES} milestones denominated in 6-decimal MockUSDC ({symbol}).
            Creation, exact token approval, and funding execute as explicit separate steps.
          </p>
        </div>

        {isDemo && !createdOrderId && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={fillDemoSample}
            data-testid="fill-demo-order-btn"
          >
            Fill Demo Sample
          </button>
        )}
      </div>

      {/* Explicit 3-Step Funding Stepper */}
      <section className="funding-stepper" aria-label="Order funding sequence">
        <div className={`funding-step ${createdOrderId ? 'done' : 'active'}`}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="mono" style={{ fontSize: '0.74rem', fontWeight: 700 }}>STEP 1</span>
            {createdOrderId && <CheckCircle2 size={15} color="var(--success-solid)" />}
          </div>
          <strong style={{ fontSize: '0.88rem' }}>Create Order On-Chain</strong>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Registers milestones, roles, windows & bytes32 terms digest (`Awaiting Funding`).
          </span>
        </div>

        <div
          className={`funding-step ${
            createdOrderId
              ? !createdNeedsApproval || createdIsFunded
                ? 'done'
                : 'active'
              : ''
          }`}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="mono" style={{ fontSize: '0.74rem', fontWeight: 700 }}>STEP 2</span>
            {createdOrderId && (!createdNeedsApproval || createdIsFunded) && (
              <CheckCircle2 size={15} color="var(--success-solid)" />
            )}
          </div>
          <strong style={{ fontSize: '0.88rem' }}>Approve Exact {symbol}</strong>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Approves only the exact order total for Escrow.sol — never unlimited allowance.
          </span>
        </div>

        <div
          className={`funding-step ${
            createdIsFunded
              ? 'done'
              : createdOrderId && !createdNeedsApproval
                ? 'active'
                : ''
          }`}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="mono" style={{ fontSize: '0.74rem', fontWeight: 700 }}>STEP 3</span>
            {createdIsFunded && <CheckCircle2 size={15} color="var(--success-solid)" />}
          </div>
          <strong style={{ fontSize: '0.88rem' }}>Fund Escrow Deposit</strong>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Transfers {symbol} into Escrow and activates milestones to `Pending`.
          </span>
        </div>
      </section>

      {/* Post-Creation Resume Panel (Preserves created order if Step 2 or 3 is cancelled!) */}
      {createdOrder && (
        <section className="card" data-testid="resume-funding-card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                Order #{createdOrder.id} Created — Resume Funding Sequence
              </h3>
              <p className="card-subtitle">
                Your order is preserved on-{isDemo ? 'sandbox' : 'chain'} in Awaiting Funding state.
                Cancelling approval or funding will not create a duplicate order.
              </p>
            </div>
            <Link to={`/app/orders/${createdOrder.id}`} className="btn btn-secondary btn-sm">
              Open Order #{createdOrder.id}
              <ArrowRight size={13} />
            </Link>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-label">Required Deposit</span>
                <span className="kv-value mono tabular" style={{ fontWeight: 700 }}>
                  {formatTokenUnits(createdTotal)} {symbol}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Your {symbol} Balance</span>
                <span className="kv-value mono tabular">
                  {formatTokenUnits(curBal)} {symbol}
                  {createdInsufficientBal && (
                    <span className="badge badge-danger" style={{ marginLeft: 8 }}>
                      Insufficient — mint from faucet on Dashboard
                    </span>
                  )}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Current Escrow Allowance</span>
                <span className="kv-value mono tabular">
                  {formatTokenUnits(curAllow)} {symbol}
                </span>
              </div>
            </div>

            {!isCreatedOrderEmployer && (
              <div className="banner banner-warning" role="alert" data-testid="resume-account-mismatch">
                <AlertTriangle size={17} className="banner-icon" />
                <div className="banner-body">
                  <span className="banner-title">Active Account Changed After Order Creation</span>
                  <span className="banner-text">
                    Order #{createdOrder.id} was created by employer{' '}
                    <span className="mono">{createdOrder.employer}</span>. Switch back to that
                    account to approve and fund without creating a duplicate order.
                  </span>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {createdNeedsApproval && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isBusy || !canWrite || !isCreatedOrderEmployer}
                  onClick={handleRequestApproveCreated}
                  data-testid="step2-approve-btn"
                >
                  <Coins size={15} />
                  Step 2: Approve {formatTokenUnits(createdTotal)} {symbol}
                </button>
              )}

              <button
                type="button"
                className={createdNeedsApproval ? 'btn btn-secondary' : 'btn btn-primary'}
                disabled={
                  isBusy ||
                  !canWrite ||
                  !isCreatedOrderEmployer ||
                  createdNeedsApproval ||
                  createdInsufficientBal
                }
                onClick={handleRequestFundCreated}
                data-testid="step3-fund-btn"
              >
                <Lock size={15} />
                Step 3: Fund Order #{createdOrder.id}
              </button>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setCreatedOrderId(null)}
              >
                Create Another Order
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Privacy / Hash-Only Notice */}
      <div className="banner banner-info" role="note">
        <AlertTriangle size={17} className="banner-icon" />
        <div className="banner-body">
          <span className="banner-title">On-Chain Hash Privacy Notice</span>
          <span className="banner-text">
            Only the 32-byte <code className="mono">keccak256</code> digest of your project terms is
            stored in <code className="mono">Escrow.sol</code>. The original text is not stored
            on-chain—retain your off-chain agreement document separately, and avoid entering secrets.
          </span>
        </div>
      </div>

      {/* Main Form */}
      {!createdOrder && (
        <div className="create-grid">
          <form className="card" onSubmit={handleSubmitCreate} noValidate>
            <div className="card-header">
              <div>
                <h3 className="card-title">Order Specification (`OrderInput`)</h3>
                <p className="card-subtitle">
                  Employer address is your connected wallet ({account ? `${account.slice(0, 8)}…` : 'not connected'}).
                </p>
              </div>
            </div>

            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {!isDemo && !isConnected && (
                <div className="banner banner-warning">
                  <Wallet size={17} className="banner-icon" />
                  <div className="banner-body">
                    <span className="banner-title">Connect Wallet to Submit Live Order</span>
                    <span className="banner-text">
                      Connect MetaMask on Sepolia (11155111) or Hardhat Local (31337), or switch to
                      Demo Mode to test locally.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={connectLiveWallet}
                    disabled={walletStatus === 'connecting'}
                  >
                    Connect Wallet
                  </button>
                </div>
              )}

              {/* Role Addresses */}
              <div className="form-group">
                <label htmlFor="freelancer-address" className="form-label">
                  Freelancer Wallet Address *
                </label>
                <input
                  id="freelancer-address"
                  type="text"
                  className={`form-input mono ${errors.freelancer ? 'invalid' : ''}`}
                  value={freelancer}
                  onChange={(e) => setFreelancer(e.target.value)}
                  placeholder="0x…"
                  data-testid="create-freelancer-input"
                />
                {errors.freelancer && <div className="form-error">{errors.freelancer}</div>}
              </div>

              <div className="form-group">
                <label htmlFor="primary-arbitrator" className="form-label">
                  Primary Arbitrator Address *
                </label>
                <input
                  id="primary-arbitrator"
                  type="text"
                  className={`form-input mono ${errors.primaryArbitrator ? 'invalid' : ''}`}
                  value={primaryArbitrator}
                  onChange={(e) => setPrimaryArbitrator(e.target.value)}
                  placeholder="0x… (must be distinct from Employer and Freelancer)"
                  data-testid="create-primary-arb-input"
                />
                {errors.primaryArbitrator && (
                  <div className="form-error">{errors.primaryArbitrator}</div>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="backup-arbitrator" className="form-label">
                  Backup Arbitrator Address (Optional)
                </label>
                <input
                  id="backup-arbitrator"
                  type="text"
                  className={`form-input mono ${errors.backupArbitrator ? 'invalid' : ''}`}
                  value={backupArbitrator}
                  onChange={(e) => setBackupArbitrator(e.target.value)}
                  placeholder="Leave blank for none (0x0000…0000), or enter a 4th distinct 0x address"
                  data-testid="create-backup-arb-input"
                />
                {errors.backupArbitrator && (
                  <div className="form-error">{errors.backupArbitrator}</div>
                )}
              </div>

              {/* Project Terms / bytes32 Hash */}
              <div className="form-group">
                <label htmlFor="terms-input" className="form-label">
                  Project Terms Reference or Precomputed bytes32 Hash *
                </label>
                <textarea
                  id="terms-input"
                  rows={3}
                  className={`form-textarea ${errors.terms ? 'invalid' : ''}`}
                  value={termsInput}
                  onChange={(e) => setTermsInput(e.target.value)}
                  placeholder="Enter agreement reference text (hashed locally with keccak256) or paste a 66-character 0x… bytes32 hash"
                  data-testid="create-terms-input"
                />
                {errors.terms && <div className="form-error">{errors.terms}</div>}
                {termsPreview?.valid && (
                  <div className="form-hint mono">
                    On-chain termsHash:{' '}
                    <span title={termsPreview.hash}>{shortenHash(termsPreview.hash, 14, 10)}</span>{' '}
                    ({termsPreview.isRawHash ? 'raw bytes32' : 'keccak256 of off-chain text'})
                  </div>
                )}
              </div>

              {/* Review & Arbitration Windows */}
              <div className="ruling-inputs-grid">
                <div className="form-group">
                  <label htmlFor="review-window" className="form-label">
                    Review Window (1s – 365d) *
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      id="review-window"
                      type="number"
                      min="1"
                      step="1"
                      className={`form-input mono ${errors.reviewWindow ? 'invalid' : ''}`}
                      value={reviewWindowValue}
                      onChange={(e) => setReviewWindowValue(e.target.value)}
                      data-testid="create-review-window-input"
                    />
                    <select
                      className="form-select"
                      value={reviewWindowUnit}
                      onChange={(e) => setReviewWindowUnit(e.target.value)}
                      aria-label="Review window unit"
                    >
                      <option value="days">Days</option>
                      <option value="hours">Hours</option>
                      <option value="seconds">Seconds</option>
                    </select>
                  </div>
                  {errors.reviewWindow && <div className="form-error">{errors.reviewWindow}</div>}
                </div>

                <div className="form-group">
                  <label htmlFor="arb-window" className="form-label">
                    Arbitration Window (1s – 365d) *
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      id="arb-window"
                      type="number"
                      min="1"
                      step="1"
                      className={`form-input mono ${errors.arbitrationWindow ? 'invalid' : ''}`}
                      value={arbWindowValue}
                      onChange={(e) => setArbWindowValue(e.target.value)}
                      data-testid="create-arb-window-input"
                    />
                    <select
                      className="form-select"
                      value={arbWindowUnit}
                      onChange={(e) => setArbWindowUnit(e.target.value)}
                      aria-label="Arbitration window unit"
                    >
                      <option value="days">Days</option>
                      <option value="hours">Hours</option>
                      <option value="seconds">Seconds</option>
                    </select>
                  </div>
                  {errors.arbitrationWindow && (
                    <div className="form-error">{errors.arbitrationWindow}</div>
                  )}
                </div>
              </div>

              {/* Dynamic Milestones Editor (1..10) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label className="form-label" style={{ margin: 0 }}>
                    Milestones ({milestones.length} / {MAX_MILESTONES}) *
                  </label>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={addMilestoneRow}
                    disabled={milestones.length >= MAX_MILESTONES}
                    data-testid="add-milestone-btn"
                  >
                    <Plus size={14} />
                    Add Milestone
                  </button>
                </div>

                {errors.milestones && <div className="form-error">{errors.milestones}</div>}

                {milestones.map((row, idx) => {
                  const rErr = milestoneRowErrors[idx] || {};
                  return (
                    <div className="milestone-editor-row" key={row.id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="milestone-index-pill mono">Milestone #{idx + 1}</span>
                        {milestones.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => removeMilestoneRow(idx)}
                            aria-label={`Remove milestone ${idx + 1}`}
                          >
                            <Trash2 size={14} />
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="milestone-editor-grid">
                        <div>
                          <label htmlFor={`m-amt-${idx}`} className="form-label">
                            Amount ({symbol})
                          </label>
                          <input
                            id={`m-amt-${idx}`}
                            type="text"
                            inputMode="decimal"
                            className={`form-input mono ${rErr.amount ? 'invalid' : ''}`}
                            value={row.amount}
                            onChange={(e) => updateMilestoneRow(idx, 'amount', e.target.value)}
                            placeholder="250.00"
                            data-testid={`milestone-amount-${idx}`}
                          />
                          {rErr.amount && <div className="form-error">{rErr.amount}</div>}
                        </div>

                        <div>
                          <label htmlFor={`m-due-${idx}`} className="form-label">
                            Delivery Due Date (Local Time)
                          </label>
                          <input
                            id={`m-due-${idx}`}
                            type="datetime-local"
                            className={`form-input ${rErr.dueAt ? 'invalid' : ''}`}
                            value={row.dueDate}
                            onChange={(e) => updateMilestoneRow(idx, 'dueDate', e.target.value)}
                            data-testid={`milestone-due-${idx}`}
                          />
                          {rErr.dueAt && <div className="form-error">{rErr.dueAt}</div>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isBusy || !canWrite}
                  data-testid="create-order-submit-btn"
                >
                  <FilePlus2 size={15} />
                  Step 1: Create Order ({formatTokenUnits(liveMilestoneCheck.totalUnits)} {symbol})
                </button>
                {!canWrite && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Connect MetaMask on a verified testnet to submit live orders.
                  </span>
                )}
              </div>
            </div>
          </form>

          {/* Right Column: Live Order Summary */}
          <aside className="card" style={{ height: 'fit-content' }}>
            <div className="card-header">
              <div>
                <h3 className="card-title">Transaction Summary</h3>
                <p className="card-subtitle">Exact 6-decimal BigInt total (no floating-point math)</p>
              </div>
            </div>
            <div className="card-body">
              <div className="kv-list">
                <div className="kv-row">
                  <span className="kv-label">Mode / Network</span>
                  <span className="kv-value">
                    {isDemo ? 'Demo Sandbox' : walletNetwork?.name || 'Not connected'}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Payment Token</span>
                  <span className="kv-value mono">{symbol} (Testnet ERC-20, 6 decimals)</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Milestones</span>
                  <span className="kv-value mono tabular">{milestones.length}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Total Deposit Required</span>
                  <span className="kv-value mono tabular" style={{ fontWeight: 700, fontSize: '1rem' }} data-testid="create-total-display">
                    {formatTokenUnits(liveMilestoneCheck.totalUnits)} {symbol}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Your {symbol} Balance</span>
                  <span className="kv-value mono tabular">
                    {tokenBalance !== null ? `${formatTokenUnits(tokenBalance)} ${symbol}` : '—'}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-label">Backup Arbitrator</span>
                  <span className="kv-value">
                    {backupArbitrator.trim() && backupArbitrator.trim() !== ethers.ZeroAddress
                      ? 'Configured'
                      : 'None (Primary only)'}
                  </span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDialog)}
        title={pendingDialog?.title || ''}
        description={pendingDialog?.description || ''}
        summaryRows={pendingDialog?.summaryRows || []}
        confirmLabel={pendingDialog?.confirmLabel || 'Confirm'}
        confirmDisabled={!dialogValidity.valid}
        invalidationReason={dialogValidity.valid ? '' : dialogValidity.reason}
        onConfirm={handleConfirmDialog}
        onCancel={() => setPendingDialog(null)}
        isBusy={isBusy}
      />
    </div>
  );
}
