import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Coins,
  FilePlus2,
  Lock,
  RefreshCw,
  Scale,
  Wallet,
} from 'lucide-react';
import { MILESTONE_STATUS, TOKEN_SYMBOL } from '../constants/orders.js';
import { useEscrowApp } from '../hooks/useEscrowApp.js';
import { formatTokenUnits, toBigIntSafe } from '../utils/format.js';
import { computeDashboardMetrics, getUserOrderRoles } from '../utils/permissions.js';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingSkeleton from '../components/common/LoadingSkeleton.jsx';
import OrderTable from '../components/orders/OrderTable.jsx';
import TokenBalanceCard from '../components/wallet/TokenBalanceCard.jsx';
import WalletStatusCard from '../components/wallet/WalletStatusCard.jsx';

export default function DashboardPage() {
  const {
    isDemo,
    isConnected,
    walletStatus,
    account,
    walletChainId,
    isNetworkCompatible,
    isWalletOnMainnet,
    contractStatus,
    contractError,
    orders,
    ordersStatus,
    liveDataAvailable,
    totalOrdersCount,
    isTruncated,
    windowSize,
    tokenMeta,
    isLoading,
    connectLiveWallet,
    refreshOrders,
    enterDemoMode,
  } = useEscrowApp();

  const symbol = tokenMeta?.symbol || TOKEN_SYMBOL;

  const metrics = useMemo(() => computeDashboardMetrics(orders, account), [orders, account]);
  const recentOrders = useMemo(() => metrics.scopeOrders.slice(0, 6), [metrics.scopeOrders]);

  const withdrawableOrders = useMemo(() => {
    if (!account) return [];
    return metrics.scopeOrders.filter((order) => {
      const roles = getUserOrderRoles(order, account);
      const claim = roles.isEmployer
        ? toBigIntSafe(order.employerClaimable)
        : roles.isFreelancer
          ? toBigIntSafe(order.freelancerClaimable)
          : 0n;
      return claim > 0n;
    });
  }, [metrics.scopeOrders, account]);

  const showContractReadinessAlert =
    !isDemo &&
    isConnected &&
    !isWalletOnMainnet &&
    isNetworkCompatible &&
    contractStatus !== 'ready' &&
    contractStatus !== 'checking' &&
    contractStatus !== 'idle';

  const totalMilestonesCount =
    metrics.pendingMilestones +
    metrics.submittedMilestones +
    metrics.disputedMilestones +
    metrics.settledMilestones;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header & Quick Actions */}
      <div className="page-header">
        <div>
          <h2>Financial & Milestone Overview</h2>
          <p>
            {isDemo
              ? 'Metrics reflect simulated MockUSDC orders associated with the active Demo identity.'
              : isConnected && liveDataAvailable
                ? isTruncated
                  ? `Showing wallet-associated orders from the most recent ${windowSize} of ${totalOrdersCount} on-chain orders.`
                  : `Showing wallet-associated orders from all ${totalOrdersCount} on-chain orders.`
                : isConnected
                  ? 'Wallet connected. Financial metrics will appear once network and all 3 contracts are verified.'
                  : 'Connect MetaMask to view live Sepolia / Hardhat balances, or switch to Demo Mode.'}
          </p>
        </div>

        <div className="page-header-actions">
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
          <Link to="/app/create" className="btn btn-primary btn-sm">
            <FilePlus2 size={14} />
            Create Order
          </Link>
        </div>
      </div>

      {/* Disconnected Live Mode Prompt */}
      {!isDemo && !isConnected && (
        <div className="card">
          <EmptyState
            icon={Wallet}
            title="Connect MetaMask to Inspect Live Milestone Escrow"
            description="Authorize MetaMask on Ethereum Sepolia (11155111) or Hardhat Local (31337) to inspect MockUSDC balances and on-chain orders, or try Demo Mode without a wallet."
            action={
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={connectLiveWallet}
                  disabled={walletStatus === 'connecting'}
                >
                  <Wallet size={15} />
                  {walletStatus === 'connecting' ? 'Connecting…' : 'Connect Wallet'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={enterDemoMode}>
                  Try Demo Mode
                </button>
              </>
            }
          />
        </div>
      )}

      {/* Contract / Deployment Readiness Banner (wallet remains connected!) */}
      {showContractReadinessAlert && (
        <div className="banner banner-warning" role="alert" data-testid="contract-readiness-banner">
          <AlertCircle size={18} className="banner-icon" />
          <div className="banner-body">
            <span className="banner-title">
              {contractStatus === 'unconfigured'
                ? 'Contracts Not Configured — Wallet Connected'
                : contractStatus === 'undeployed'
                  ? 'Contract Bytecode Not Found on Active Network'
                  : contractStatus === 'binding_mismatch'
                    ? 'Contract Binding / Precision Check Failed'
                    : 'Live Contract Data Unavailable'}
            </span>
            <span className="banner-text">{contractError}</span>
          </div>
          <div className="banner-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={refreshOrders}>
              Retry Verification
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={enterDemoMode}>
              Try Demo Mode
            </button>
          </div>
        </div>
      )}

      {/* Order Window Truncation Notice */}
      {!isDemo && liveDataAvailable && isTruncated && (
        <div className="banner banner-warning" role="note" data-testid="dashboard-truncated-banner">
          <AlertTriangle size={17} className="banner-icon" />
          <div className="banner-body">
            <span className="banner-title">
              Dashboard Metrics Reflect Recent {windowSize} of {totalOrdersCount} On-Chain Orders
            </span>
            <span className="banner-text">
              To avoid unbounded RPC calls, Dashboard totals are computed from the most recent{' '}
              {windowSize} orders rather than full historical activity. Use Direct Order ID Lookup
              on My Orders to inspect older orders.
            </span>
          </div>
        </div>
      )}

      {/* Claimable Funds Callout */}
      {liveDataAvailable && metrics.claimableUnits > 0n && (
        <div className="claimable-callout" data-testid="dashboard-claimable-callout">
          <div>
            <div style={{ fontWeight: 700, color: 'var(--success-text)', fontSize: '0.95rem' }}>
              Claimable Credits Ready to Withdraw:{' '}
              <span className="mono tabular">
                {formatTokenUnits(metrics.claimableUnits)} {symbol}
              </span>
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
              Escrow uses pull-payment withdrawals. Open any credited order below to withdraw your{' '}
              {symbol}.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {withdrawableOrders.slice(0, 3).map((ord) => (
              <Link key={ord.id} to={`/app/orders/${ord.id}`} className="btn btn-primary btn-sm">
                Withdraw Order #{ord.id}
                <ArrowRight size={13} />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* KPI Summary Cards (Never double-counted; '—' when live data unavailable) */}
      {isLoading && ordersStatus === 'loading' ? (
        <LoadingSkeleton variant="kpis" />
      ) : (
        <section className="kpi-grid" aria-label="Escrow summary metrics">
          <div className="kpi-card">
            <div className="kpi-label">
              <span>Locked in Active Milestones</span>
              <Lock size={15} />
            </div>
            <div className="kpi-value mono tabular" data-testid="kpi-locked-musdc">
              {liveDataAvailable
                ? `${formatTokenUnits(metrics.lockedMilestoneUnits)} ${symbol}`
                : '—'}
            </div>
            <div className="kpi-sub">
              {liveDataAvailable
                ? 'Unallocated Pending/Submitted/Disputed milestones only (excludes claimable credits)'
                : 'Unavailable until all 3 contracts are verified'}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">
              <span>Claimable to Withdraw</span>
              <Coins size={15} />
            </div>
            <div className="kpi-value mono tabular" data-testid="kpi-claimable-musdc">
              {liveDataAvailable
                ? `${formatTokenUnits(metrics.claimableUnits)} ${symbol}`
                : '—'}
            </div>
            <div className="kpi-sub">
              {liveDataAvailable
                ? 'Settled pull-payment credits owed to your connected address'
                : 'Unavailable until live read succeeds'}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">
              <span>Active Projects</span>
              <Briefcase size={15} />
            </div>
            <div className="kpi-value tabular" data-testid="kpi-active-projects">
              {liveDataAvailable ? metrics.activeProjectsCount : '—'}
            </div>
            <div className="kpi-sub">
              {liveDataAvailable
                ? `${metrics.awaitingFundingCount} awaiting funding · ${metrics.settledProjectsCount} settled`
                : 'Unavailable'}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-label">
              <span>Disputed Milestones</span>
              <Scale size={15} />
            </div>
            <div className="kpi-value tabular" data-testid="kpi-disputed-milestones">
              {liveDataAvailable ? metrics.disputedMilestones : '—'}
            </div>
            <div className="kpi-sub">
              {liveDataAvailable
                ? `${metrics.pendingMilestones} pending · ${metrics.submittedMilestones} submitted · ${metrics.settledMilestones} settled`
                : 'Unavailable'}
            </div>
          </div>
        </section>
      )}

      {/* Token Balance & Faucet + Wallet & Contract Readiness */}
      <div className="dashboard-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <TokenBalanceCard />

          {/* Recent Associated Orders */}
          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Recent Associated Orders</h2>
                <p className="card-subtitle">
                  {liveDataAvailable
                    ? `Orders where your active address is Employer, Freelancer, or Arbitrator (${metrics.totalInScope} total)`
                    : 'Connect to verified contracts to inspect on-chain orders'}
                </p>
              </div>
              <Link to="/app/orders" className="btn btn-secondary btn-sm">
                View All
                <ArrowRight size={13} />
              </Link>
            </div>

            {isLoading && ordersStatus === 'loading' ? (
              <div className="card-body">
                <LoadingSkeleton variant="table" rows={4} />
              </div>
            ) : !liveDataAvailable ? (
              <EmptyState
                icon={AlertTriangle}
                title="Live Order Data Unavailable"
                description={
                  !isConnected
                    ? 'Connect MetaMask or switch to Demo Mode to view orders.'
                    : contractError || 'Verify your network and deployed contract addresses.'
                }
              />
            ) : recentOrders.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No Associated Milestone Orders Yet"
                description="No loaded orders include your current address as Employer, Freelancer, or Arbitrator. Create a new order or browse all loaded orders."
                action={
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Link to="/app/create" className="btn btn-primary btn-sm">
                      <FilePlus2 size={14} />
                      Create Milestone Order
                    </Link>
                    <Link to="/app/orders" className="btn btn-secondary btn-sm">
                      Browse All Orders ({orders.length})
                    </Link>
                  </div>
                }
              />
            ) : (
              <OrderTable
                orders={recentOrders}
                account={account}
                tokenSymbol={symbol}
                chainId={walletChainId}
                isDemo={isDemo}
                compact
              />
            )}
          </section>
        </div>

        {/* Right Column: Connection/Contracts + Milestone Distribution */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <WalletStatusCard />

          <section className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Milestone Breakdown</h2>
                <p className="card-subtitle">
                  Status distribution across your associated milestone orders
                </p>
              </div>
            </div>
            <div className="card-body">
              {!liveDataAvailable ? (
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Milestone breakdown is unavailable until contract data loads.
                </p>
              ) : totalMilestonesCount === 0 ? (
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  No funded or settled milestones in your current scope yet.
                </p>
              ) : (
                <div className="status-dist-list">
                  {[
                    {
                      label: 'Pending Delivery',
                      count: metrics.pendingMilestones,
                      color: 'var(--info-solid)',
                      status: MILESTONE_STATUS.PENDING,
                    },
                    {
                      label: 'Submitted (In Review)',
                      count: metrics.submittedMilestones,
                      color: 'var(--warning-solid)',
                      status: MILESTONE_STATUS.SUBMITTED,
                    },
                    {
                      label: 'Disputed',
                      count: metrics.disputedMilestones,
                      color: 'var(--danger-solid)',
                      status: MILESTONE_STATUS.DISPUTED,
                    },
                    {
                      label: 'Settled',
                      count: metrics.settledMilestones,
                      color: 'var(--success-solid)',
                      status: MILESTONE_STATUS.SETTLED,
                    },
                  ].map((row) => {
                    const pct =
                      totalMilestonesCount > 0
                        ? Math.round((row.count / totalMilestonesCount) * 100)
                        : 0;
                    return (
                      <div className="status-dist-item" key={row.status}>
                        <div className="status-dist-row">
                          <span>{row.label}</span>
                          <span className="mono tabular" style={{ fontWeight: 600 }}>
                            {row.count} ({pct}%)
                          </span>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{ width: `${pct}%`, background: row.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
