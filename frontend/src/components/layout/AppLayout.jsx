import React, { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  FilePlus2,
  FlaskConical,
  HelpCircle,
  Info,
  LayoutDashboard,
  ListChecks,
  Menu,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { BRAND } from '../../constants/branding.js';
import { CASE_STATUS, MILESTONE_STATUS } from '../../constants/orders.js';
import { useEscrowApp } from '../../hooks/useEscrowApp.js';
import AddressDisplay from '../common/AddressDisplay.jsx';
import DemoIdentitySwitcher from '../wallet/DemoIdentitySwitcher.jsx';
import TransactionFeedback from '../transactions/TransactionFeedback.jsx';

const NAV_ITEMS = [
  { to: '/app/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/app/orders', label: 'My Orders', icon: ListChecks },
  { to: '/app/create', label: 'Create Order', icon: FilePlus2 },
  { to: '/app/disputes', label: 'Disputes', icon: Scale, showDisputeBadge: true },
  { to: '/app/help', label: 'Help & Guide', icon: HelpCircle },
];

function getPageTitle(pathname) {
  if (pathname.startsWith('/app/dashboard')) return 'Overview';
  if (pathname.startsWith('/app/orders/')) return 'Order Details';
  if (pathname.startsWith('/app/orders')) return 'My Orders';
  if (pathname.startsWith('/app/create')) return 'Create Milestone Order';
  if (pathname.startsWith('/app/disputes')) return 'Disputes & Arbitration';
  if (pathname.startsWith('/app/help')) return 'Help & Guide';
  return BRAND.name;
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const {
    isDemo,
    isConnected,
    walletStatus,
    account,
    orders,
    walletNetwork,
    expectedNetwork,
    expectedChainId,
    walletChainId,
    isNetworkCompatible,
    isWalletOnMainnet,
    runtimeConfig,
    switchingNetwork,
    activeDemoIdentity,
    enterDemoMode,
    enterLiveMode,
    connectLiveWallet,
    disconnectLiveSession,
    switchToExpectedNetwork,
    walletError,
    walletErrorTone,
    walletNotice,
    clearWalletMessages,
    txFeedback,
    clearTxFeedback,
    retryBackendSync,
    isBusy,
  } = useEscrowApp();

  // Count open milestone-level disputes across loaded orders
  const openDisputesCount = useMemo(() => {
    let count = 0;
    for (const order of orders) {
      const milestones = Array.isArray(order.milestones) ? order.milestones : [];
      for (const m of milestones) {
        if (
          Number(m.status) === MILESTONE_STATUS.DISPUTED ||
          Number(m.disputeCase?.status) === CASE_STATUS.OPEN
        ) {
          count += 1;
        }
      }
    }
    return count;
  }, [orders]);

  const pageTitle = getPageTitle(location.pathname);

  const topbarNetworkLabel = isDemo
    ? 'Demo Sandbox'
    : walletNetwork
      ? `Wallet: ${walletNetwork.shortName}`
      : `Expected: ${expectedNetwork.shortName}`;

  const topbarNetworkTone = isDemo
    ? 'badge-neutral'
    : isWalletOnMainnet
      ? 'badge-danger'
      : walletNetwork && !isNetworkCompatible
        ? 'badge-warning'
        : walletNetwork && isNetworkCompatible
          ? 'badge-success'
          : 'badge-neutral';

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Primary navigation">
        <div className="sidebar-header">
          <Link
            to="/"
            className="brand-mark"
            onClick={() => setSidebarOpen(false)}
            aria-label={`${BRAND.name} landing page`}
          >
            <span className="brand-icon" aria-hidden="true">
              <ShieldCheck size={18} />
            </span>
            <span>
              {BRAND.name}
              <span className="brand-subtitle">{BRAND.courseCode} · Milestone Escrow</span>
            </span>
          </Link>

          <button
            type="button"
            className="btn btn-ghost btn-icon sidebar-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-section-label">Workspace</div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
                {item.showDisputeBadge && openDisputesCount > 0 && (
                  <span
                    className="nav-badge tabular"
                    aria-label={`${openDisputesCount} open disputed milestones`}
                  >
                    {openDisputesCount}
                  </span>
                )}
              </NavLink>
            );
          })}

          {isDemo && (
            <div style={{ marginTop: 14 }}>
              <DemoIdentitySwitcher onSelect={() => setSidebarOpen(false)} />
            </div>
          )}
        </nav>

        <div className="sidebar-footer">
          {isDemo ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ width: '100%' }}
              onClick={() => {
                enterLiveMode();
                setSidebarOpen(false);
              }}
              data-testid="switch-to-live-btn"
            >
              <ArrowLeftRight size={14} />
              Switch to Live Mode
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ width: '100%' }}
              onClick={() => {
                enterDemoMode();
                setSidebarOpen(false);
              }}
              data-testid="switch-to-demo-btn"
            >
              <FlaskConical size={14} />
              Switch to Demo Mode
            </button>
          )}

          <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {BRAND.disclaimerShort}
          </p>
        </div>
      </aside>

      <div className="app-main-wrap">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-icon mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">{pageTitle}</h1>
          </div>

          <div className="topbar-right">
            <span
              className={`badge ${isDemo ? 'badge-demo' : 'badge-info'}`}
              data-testid="mode-indicator"
            >
              <span className="badge-dot" aria-hidden="true" />
              {isDemo ? 'Demo Mode' : 'Live Mode'}
            </span>

            <span
              className={`badge ${topbarNetworkTone}`}
              title={
                isDemo
                  ? 'Local Demo Sandbox'
                  : walletNetwork
                    ? `Connected wallet network: ${walletNetwork.name} (Expected: ${expectedNetwork.name})`
                    : `Expected network: ${expectedNetwork.name}`
              }
              data-testid="topbar-network-badge"
            >
              {topbarNetworkLabel}
            </span>

            {isDemo ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span className="badge badge-demo" style={{ fontWeight: 600 }}>
                  {activeDemoIdentity.role}
                </span>
                <AddressDisplay address={account} boxed label="demo wallet address" />
              </div>
            ) : isConnected ? (
              <div
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                data-testid="topbar-connected-wallet"
              >
                <AddressDisplay
                  address={account}
                  boxed
                  chainId={walletChainId}
                  showExplorer={isNetworkCompatible}
                  label="connected wallet address"
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={disconnectLiveSession}
                  title="Disconnect wallet from EscrowFlow for this session"
                  data-testid="topbar-disconnect-btn"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={connectLiveWallet}
                disabled={walletStatus === 'connecting'}
                data-testid="topbar-connect-wallet-btn"
              >
                <Wallet size={14} />
                {walletStatus === 'connecting' ? 'Connecting…' : 'Connect Wallet'}
              </button>
            )}
          </div>
        </header>

        <main className="app-content">
          {isDemo && (
            <div className="banner banner-demo" role="note" data-testid="demo-mode-banner">
              <FlaskConical size={17} className="banner-icon" />
              <div className="banner-body">
                <span className="banner-title">
                  Demo Mode Active — Viewing as {activeDemoIdentity.label} (Simulated MockUSDC)
                </span>
                <span className="banner-text">
                  All MockUSDC balances, milestone orders, disputes, and withdrawals are stored
                  locally in your browser. No MetaMask signatures, blockchain transactions, or
                  backend API calls occur in Demo Mode.
                </span>
              </div>
              <div className="banner-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate('/app/help')}
                >
                  How Demo Works
                </button>
              </div>
            </div>
          )}

          {!isDemo && isWalletOnMainnet && (
            <div className="banner banner-danger" role="alert" data-testid="mainnet-warning-banner">
              <ShieldAlert size={18} className="banner-icon" />
              <div className="banner-body">
                <span className="banner-title">Ethereum Mainnet Detected — Prohibited</span>
                <span className="banner-text">
                  Ethereum Mainnet is not supported by this academic prototype. No financial
                  transactions are allowed on this network. Switch MetaMask to{' '}
                  {expectedNetwork.name} (Chain ID {expectedChainId}).
                </span>
              </div>
              {runtimeConfig.isExpectedChainAllowed && (
                <div className="banner-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={switchToExpectedNetwork}
                    disabled={switchingNetwork}
                    data-testid="switch-network-btn"
                  >
                    {switchingNetwork ? 'Switching…' : `Switch to ${expectedNetwork.name}`}
                  </button>
                </div>
              )}
            </div>
          )}

          {!isDemo && isConnected && !isWalletOnMainnet && !isNetworkCompatible && (
            <div className="banner banner-warning" role="alert" data-testid="network-mismatch-banner">
              <AlertTriangle size={18} className="banner-icon" />
              <div className="banner-body">
                <span className="banner-title">Network Mismatch — Financial Actions Disabled</span>
                <span className="banner-text">
                  Your wallet is connected to{' '}
                  <strong>{walletNetwork?.name || `Chain ${walletChainId}`}</strong>. This
                  application currently expects{' '}
                  <strong>
                    {expectedNetwork.name} (Chain ID {expectedChainId})
                  </strong>
                  .
                </span>
              </div>
              {runtimeConfig.isExpectedChainAllowed && (
                <div className="banner-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={switchToExpectedNetwork}
                    disabled={switchingNetwork}
                    data-testid="switch-network-btn"
                  >
                    {switchingNetwork ? 'Switching…' : `Switch to ${expectedNetwork.name}`}
                  </button>
                </div>
              )}
            </div>
          )}

          {!isDemo && walletError && (
            <div
              className={`banner banner-${walletErrorTone === 'warning' ? 'warning' : 'danger'}`}
              role="alert"
              data-testid="wallet-error-banner"
            >
              {walletErrorTone === 'warning' ? (
                <AlertTriangle size={17} className="banner-icon" />
              ) : (
                <AlertCircle size={17} className="banner-icon" />
              )}
              <div className="banner-body">
                <span className="banner-title">
                  {walletErrorTone === 'warning' ? 'Wallet Request Cancelled' : 'Wallet Notice'}
                </span>
                <span className="banner-text">{walletError}</span>
              </div>
              <div className="banner-actions">
                {!isConnected && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={connectLiveWallet}
                    disabled={walletStatus === 'connecting'}
                  >
                    Connect Wallet
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={clearWalletMessages}
                  aria-label="Dismiss wallet error"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          )}

          {!isDemo && walletNotice && (
            <div className="banner banner-info" role="status" data-testid="wallet-notice-banner">
              <Info size={17} className="banner-icon" />
              <div className="banner-body">
                <span className="banner-title">Wallet Session Update</span>
                <span className="banner-text">{walletNotice}</span>
              </div>
              <div className="banner-actions">
                {!isConnected && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={connectLiveWallet}
                    disabled={walletStatus === 'connecting'}
                  >
                    Connect Wallet
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  onClick={clearWalletMessages}
                  aria-label="Dismiss wallet notice"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          )}

          <TransactionFeedback
            feedback={txFeedback}
            onDismiss={clearTxFeedback}
            onRetrySync={retryBackendSync}
            isBusy={isBusy}
          />

          <Outlet />
        </main>
      </div>
    </div>
  );
}
