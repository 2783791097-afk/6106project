import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Coins,
  Lock,
  RefreshCw,
  Shield,
  XCircle,
} from 'lucide-react';
import { ethers } from 'ethers';
import { ORDER_STATUS, TOKEN_SYMBOL } from '../constants/orders.js';
import { useEscrowApp } from '../hooks/useEscrowApp.js';
import {
  formatDurationSeconds,
  formatTokenUnits,
  shortenHash,
  toBigIntSafe,
} from '../utils/format.js';
import {
  getOrderLevelActions,
  getUserOrderRoles,
  hasBackupArbitrator,
} from '../utils/permissions.js';
import { validateConfirmationContext } from '../utils/walletSession.js';
import AddressDisplay from '../components/common/AddressDisplay.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingSkeleton from '../components/common/LoadingSkeleton.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import MilestoneCard from '../components/orders/MilestoneCard.jsx';

export default function OrderDetailsPage() {
  const { orderId } = useParams();
  const {
    isDemo,
    isConnected,
    isContractReady,
    canPerformLiveWrites,
    account,
    walletChainId,
    sessionGen,
    orders,
    ordersStatus,
    liveDataAvailable,
    tokenBalance,
    tokenAllowance,
    tokenMeta,
    chainNow,
    confirmationContext,
    isLoading,
    isBusy,
    loadOrderById,
    refreshOrders,
    retryBackendSync,
    executeEscrowAction,
  } = useEscrowApp();

  const [pendingAction, setPendingAction] = useState(null);
  const [directOrderState, setDirectOrderState] = useState({
    loading: false,
    order: null,
    error: '',
  });

  const symbol = tokenMeta?.symbol || TOKEN_SYMBOL;
  const effectiveNow = chainNow || Math.floor(Date.now() / 1000);
  const canWrite = isDemo || canPerformLiveWrites;

  const listOrder = useMemo(
    () => orders.find((o) => String(o.id) === String(orderId)) || null,
    [orders, orderId],
  );

  // Direct on-chain lookup by ID when an order lies outside the 100-order recent discovery window
  useEffect(() => {
    if (isDemo || listOrder || !isContractReady || !orderId) {
      setDirectOrderState({ loading: false, order: null, error: '' });
      return undefined;
    }

    let cancelled = false;
    setDirectOrderState({ loading: true, order: null, error: '' });

    loadOrderById(orderId).then((res) => {
      if (cancelled || res?.stale) return;
      if (res?.ok && res.order) {
        setDirectOrderState({ loading: false, order: res.order, error: '' });
      } else {
        setDirectOrderState({
          loading: false,
          order: null,
          error: res?.error || `Order #${orderId} was not found on-chain.`,
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isDemo, listOrder, isContractReady, orderId, sessionGen, loadOrderById]);

  const order = listOrder || directOrderState.order;

  const roles = useMemo(() => getUserOrderRoles(order, account), [order, account]);
  const orderActions = useMemo(
    () =>
      getOrderLevelActions(order, account, {
        tokenBalance: toBigIntSafe(tokenBalance),
        tokenAllowance: toBigIntSafe(tokenAllowance),
        chainNow: effectiveNow,
      }),
    [order, account, tokenBalance, tokenAllowance, effectiveNow],
  );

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

  if (((isLoading && ordersStatus === 'loading') || directOrderState.loading) && !order) {
    return (
      <div className="card">
        <div className="card-body">
          <LoadingSkeleton variant="table" rows={5} />
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Link to="/app/orders" className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
          <ArrowLeft size={14} />
          Back to Orders
        </Link>
        <div className="card">
          <EmptyState
            icon={AlertTriangle}
            title={`Order #${orderId} Not Found`}
            description={
              directOrderState.error ||
              (liveDataAvailable
                ? 'This order ID does not exist on-chain or could not be retrieved.'
                : 'Connect MetaMask on the expected network with verified contracts, or switch to Demo Mode.')
            }
          />
        </div>
      </div>
    );
  }

  const totalUnits = toBigIntSafe(order.totalAmount);
  const progressPct =
    order.milestoneCount > 0 ? Math.round((order.settledCount / order.milestoneCount) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Top Bar */}
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/app/orders" className="btn btn-ghost btn-sm" style={{ paddingLeft: 4 }}>
              <ArrowLeft size={14} />
              Orders
            </Link>
            <h2 className="mono tabular">Order #{order.id}</h2>
            <StatusBadge status={order.status} kind="order" />
            {roles.roleLabels.map((role) => (
              <span key={role} className="badge badge-info">
                Your Role: {role}
              </span>
            ))}
          </div>
          {order.termsLabel && (
            <p style={{ marginTop: 6 }}>{order.termsLabel}</p>
          )}
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={refreshOrders}
            disabled={isLoading || isBusy}
          >
            <RefreshCw size={14} className={isLoading ? 'spin' : ''} />
            Refresh
          </button>
          {!isDemo && isConnected && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => retryBackendSync(order.id)}
              disabled={isBusy}
            >
              Sync Backend
            </button>
          )}
        </div>
      </div>

      {/* Pull-Payment Withdrawal Banner (whenever current party has claimable credit) */}
      {orderActions.canWithdraw && (
        <div className="claimable-callout" data-testid="order-claimable-callout">
          <div>
            <div style={{ fontWeight: 700, color: 'var(--success-text)' }}>
              Claimable Balance Ready to Withdraw:{' '}
              <span className="mono tabular">
                {formatTokenUnits(orderActions.claimableUnits)} {symbol}
              </span>
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
              Pull-payment credit accrued from settled milestones in Order #{order.id}.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={isBusy || !canWrite}
            onClick={() =>
              requestAction({
                action: 'withdraw',
                actionLabel: `Withdraw ${formatTokenUnits(orderActions.claimableUnits)} ${symbol}`,
                params: { orderId: order.id },
                title: `Withdraw ${formatTokenUnits(orderActions.claimableUnits)} ${symbol}?`,
                description: `Calls Escrow.withdraw(${order.id}) to transfer your claimable ${symbol} directly to your wallet.`,
                confirmLabel: isDemo ? 'Withdraw (Demo)' : 'Sign & Withdraw in MetaMask',
              })
            }
            data-testid="withdraw-order-btn"
          >
            <Coins size={15} />
            Withdraw {formatTokenUnits(orderActions.claimableUnits)} {symbol}
          </button>
        </div>
      )}

      {/* Unfunded Order Funding / Cancellation Panel */}
      {Number(order.status) === ORDER_STATUS.AWAITING_FUNDING && roles.isEmployer && (
        <section className="card" data-testid="order-funding-panel">
          <div className="card-header">
            <div>
              <h3 className="card-title">Funding Required (Awaiting Deposit)</h3>
              <p className="card-subtitle">
                Approve exact MockUSDC allowance ({formatTokenUnits(totalUnits)} {symbol}) and then
                call <code className="mono">fund({order.id})</code> before the earliest milestone
                deadline, or cancel this unfunded order.
              </p>
            </div>
          </div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {orderActions.fundingExpired && (
              <div className="banner banner-danger">
                <AlertTriangle size={17} className="banner-icon" />
                <div className="banner-body">
                  <span className="banner-title">Milestone Deadline Passed</span>
                  <span className="banner-text">
                    At least one milestone due date has already passed. Escrow.fund() will revert
                    with DeadlinePassed; you may cancel this order.
                  </span>
                </div>
              </div>
            )}

            {orderActions.insufficientBalance && (
              <div className="banner banner-warning">
                <AlertTriangle size={17} className="banner-icon" />
                <div className="banner-body">
                  <span className="banner-title">Insufficient {symbol} Balance</span>
                  <span className="banner-text">
                    Your wallet holds {formatTokenUnits(tokenBalance)} {symbol}, but{' '}
                    {formatTokenUnits(totalUnits)} {symbol} is required. Mint test {symbol} from the
                    Dashboard faucet first.
                  </span>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {orderActions.canApproveToken && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isBusy || !canWrite}
                  onClick={() =>
                    requestAction({
                      action: 'approve',
                      actionLabel: `Approve ${formatTokenUnits(totalUnits)} ${symbol}`,
                      params: { orderId: order.id, amountUnits: totalUnits },
                      title: `Approve Exact ${symbol} Allowance?`,
                      description: `Approves Escrow.sol to spend exactly ${formatTokenUnits(totalUnits)} ${symbol} for Order #${order.id}.`,
                      confirmLabel: isDemo ? 'Approve Allowance (Demo)' : 'Sign Approval in MetaMask',
                    })
                  }
                  data-testid="order-approve-token-btn"
                >
                  <Coins size={15} />
                  1. Approve {formatTokenUnits(totalUnits)} {symbol}
                </button>
              )}

              <button
                type="button"
                className={orderActions.canFund ? 'btn btn-primary' : 'btn btn-secondary'}
                disabled={isBusy || !canWrite || !orderActions.canFund}
                onClick={() =>
                  requestAction({
                    action: 'fund',
                    actionLabel: `Fund Order #${order.id}`,
                    params: { orderId: order.id },
                    title: `Fund Order #${order.id} with ${formatTokenUnits(totalUnits)} ${symbol}?`,
                    description: `Deposits ${formatTokenUnits(totalUnits)} ${symbol} into Escrow.sol and transitions all ${order.milestoneCount} milestones to Pending.`,
                    confirmLabel: isDemo ? 'Fund Order (Demo)' : 'Sign & Fund in MetaMask',
                  })
                }
                data-testid="order-fund-btn"
              >
                <Lock size={15} />
                2. Fund Order ({formatTokenUnits(totalUnits)} {symbol})
              </button>

              {orderActions.canCancel && (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={isBusy || !canWrite}
                  onClick={() =>
                    requestAction({
                      action: 'cancelOrder',
                      actionLabel: `Cancel Order #${order.id}`,
                      params: { orderId: order.id },
                      title: `Cancel Unfunded Order #${order.id}?`,
                      description:
                        'Permanently marks this unfunded order as Cancelled. No funds have been deposited.',
                      confirmLabel: isDemo ? 'Cancel Order (Demo)' : 'Sign & Cancel Order',
                      tone: 'danger',
                    })
                  }
                  data-testid="order-cancel-btn"
                >
                  <XCircle size={15} />
                  Cancel Order
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Order Overview & Parties Grid */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Order Terms & Financial Summary</h3>
              <p className="card-subtitle">Authoritative fields read from Escrow.sol</p>
            </div>
          </div>
          <div className="card-body">
            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-label">Total Value</span>
                <span className="kv-value mono tabular" style={{ fontWeight: 700, fontSize: '1rem' }}>
                  {formatTokenUnits(order.totalAmount)} {symbol}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Milestone Progress</span>
                <div className="kv-value" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="mono tabular" style={{ fontWeight: 600 }}>
                    {order.settledCount} / {order.milestoneCount} settled ({progressPct}%)
                  </span>
                  <div className="progress-track" style={{ maxWidth: 160 }}>
                    <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                  </div>
                </div>
              </div>
              <div className="kv-row">
                <span className="kv-label">Terms Hash (bytes32)</span>
                <span className="kv-value mono" title={order.termsHash} style={{ fontSize: '0.78rem' }}>
                  {shortenHash(order.termsHash, 14, 10)}
                </span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Review Window</span>
                <span className="kv-value">{formatDurationSeconds(order.reviewWindow)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Arbitration Window</span>
                <span className="kv-value">{formatDurationSeconds(order.arbitrationWindow)}</span>
              </div>
              <div className="kv-row">
                <span className="kv-label">Claimable Credits</span>
                <span className="kv-value mono tabular" style={{ fontSize: '0.82rem' }}>
                  Employer: <strong>{formatTokenUnits(order.employerClaimable)}</strong> ·
                  Freelancer: <strong>{formatTokenUnits(order.freelancerClaimable)}</strong> {symbol}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Order Parties & Arbitrators</h3>
              <p className="card-subtitle">Distinct role bindings enforced by Escrow._validate()</p>
            </div>
            <Shield size={16} color="var(--text-muted)" />
          </div>
          <div className="card-body">
            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-label">Employer</span>
                <div className="kv-value">
                  <AddressDisplay
                    address={order.employer}
                    boxed
                    chainId={walletChainId}
                    showExplorer={!isDemo}
                    label="employer address"
                  />
                </div>
              </div>
              <div className="kv-row">
                <span className="kv-label">Freelancer</span>
                <div className="kv-value">
                  <AddressDisplay
                    address={order.freelancer}
                    boxed
                    chainId={walletChainId}
                    showExplorer={!isDemo}
                    label="freelancer address"
                  />
                </div>
              </div>
              <div className="kv-row">
                <span className="kv-label">Primary Arbitrator</span>
                <div className="kv-value">
                  <AddressDisplay
                    address={order.primaryArbitrator}
                    boxed
                    chainId={walletChainId}
                    showExplorer={!isDemo}
                    label="primary arbitrator address"
                  />
                </div>
              </div>
              <div className="kv-row">
                <span className="kv-label">Backup Arbitrator</span>
                <div className="kv-value">
                  {hasBackupArbitrator(order) ? (
                    <AddressDisplay
                      address={order.backupArbitrator}
                      boxed
                      chainId={walletChainId}
                      showExplorer={!isDemo}
                      label="backup arbitrator address"
                    />
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      None configured ({ethers.ZeroAddress.slice(0, 10)}…)
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Milestones List */}
      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Milestones ({order.milestones.length})</h3>
            <p className="card-subtitle">
              Deadlines and review/arbitration windows are evaluated against the latest{' '}
              {isDemo ? 'sandbox' : 'on-chain block'} timestamp. The smart contract remains final
              authority.
            </p>
          </div>
        </div>
        <div className="card-body">
          <div className="milestone-list">
            {order.milestones.map((milestone) => (
              <MilestoneCard
                key={`${order.id}-${milestone.idx}`}
                order={order}
                milestone={milestone}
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
        </div>
      </section>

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
