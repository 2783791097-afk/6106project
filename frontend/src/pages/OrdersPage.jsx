import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, FilePlus2, ListChecks, RefreshCw, Search, Wallet } from 'lucide-react';
import { ORDER_STATUS_LIST, TOKEN_SYMBOL } from '../constants/orders.js';
import { useEscrowApp } from '../hooks/useEscrowApp.js';
import { filterOrdersByRole } from '../utils/permissions.js';
import { validateOrderId } from '../utils/validation.js';
import EmptyState from '../components/common/EmptyState.jsx';
import LoadingSkeleton from '../components/common/LoadingSkeleton.jsx';
import OrderTable from '../components/orders/OrderTable.jsx';

export default function OrdersPage() {
  const navigate = useNavigate();
  const {
    isDemo,
    isConnected,
    walletStatus,
    account,
    walletChainId,
    orders,
    ordersStatus,
    liveDataAvailable,
    totalOrdersCount,
    isTruncated,
    windowSize,
    contractError,
    tokenMeta,
    isLoading,
    connectLiveWallet,
    refreshOrders,
    enterDemoMode,
  } = useEscrowApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [directIdInput, setDirectIdInput] = useState('');
  const [directIdError, setDirectIdError] = useState('');

  const symbol = tokenMeta?.symbol || TOKEN_SYMBOL;

  const handleDirectLookup = (e) => {
    e.preventDefault();
    const check = validateOrderId(directIdInput);
    if (!check.valid) {
      setDirectIdError(check.error);
      return;
    }
    setDirectIdError('');
    navigate(`/app/orders/${check.value}`);
  };

  const filteredOrders = useMemo(() => {
    const byRole = filterOrdersByRole(orders, account, roleFilter);
    const byStatus =
      statusFilter === 'all'
        ? byRole
        : byRole.filter((o) => String(o.status) === String(statusFilter));

    const q = searchQuery.trim().toLowerCase();
    if (!q) return byStatus;

    return byStatus.filter((o) => {
      return (
        String(o.id).toLowerCase().includes(q) ||
        String(o.termsHash || '').toLowerCase().includes(q) ||
        String(o.termsLabel || '').toLowerCase().includes(q) ||
        String(o.employer || '').toLowerCase().includes(q) ||
        String(o.freelancer || '').toLowerCase().includes(q) ||
        String(o.primaryArbitrator || '').toLowerCase().includes(q) ||
        String(o.backupArbitrator || '').toLowerCase().includes(q)
      );
    });
  }, [orders, account, roleFilter, statusFilter, searchQuery]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header">
        <div>
          <h2>Milestone Orders</h2>
          <p>
            {liveDataAvailable
              ? isTruncated
                ? `Displaying recent ${windowSize} of ${totalOrdersCount} on-chain orders.`
                : `${orders.length} ${isDemo ? 'simulated' : 'on-chain'} milestone orders loaded.`
              : 'Inspect and filter multi-milestone escrow agreements by canonical order status and role.'}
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

      {!isDemo && isTruncated && (
        <div className="banner banner-warning" role="note" data-testid="orders-truncated-banner">
          <AlertTriangle size={17} className="banner-icon" />
          <div className="banner-body">
            <span className="banner-title">
              Showing Most Recent {windowSize} of {totalOrdersCount} On-Chain Orders
            </span>
            <span className="banner-text">
              To keep RPC requests bounded, this list loads up to {windowSize} recent orders. Use
              the direct Order ID lookup below to inspect any older order by ID.
            </span>
          </div>
        </div>
      )}

      {/* Filters Toolbar */}
      <section className="card">
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="toolbar">
            <div className="toolbar-search">
              <Search size={15} className="toolbar-search-icon" />
              <input
                type="search"
                className="form-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Order ID, terms hash, or wallet address…"
                aria-label="Search orders"
                data-testid="orders-search-input"
              />
            </div>

            <select
              className="form-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by order status"
              data-testid="orders-status-filter"
            >
              <option value="all">All Order Statuses</option>
              {ORDER_STATUS_LIST.map((st) => (
                <option key={st.code} value={String(st.code)}>
                  {st.label}
                </option>
              ))}
            </select>

            <select
              className="form-select"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by wallet role"
              data-testid="orders-role-filter"
            >
              <option value="all">All Loaded Orders</option>
              <option value="mine">All My Orders</option>
              <option value="employer">As Employer</option>
              <option value="freelancer">As Freelancer</option>
              <option value="arbitrator">As Arbitrator</option>
            </select>
          </div>

          <form
            onSubmit={handleDirectLookup}
            style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
            noValidate
          >
            <label htmlFor="direct-order-id-input" className="form-label" style={{ margin: 0, fontSize: '0.8rem' }}>
              Direct Order ID Lookup:
            </label>
            <input
              id="direct-order-id-input"
              type="text"
              inputMode="numeric"
              className={`form-input mono ${directIdError ? 'invalid' : ''}`}
              style={{ width: 130 }}
              value={directIdInput}
              onChange={(e) => {
                setDirectIdInput(e.target.value);
                setDirectIdError('');
              }}
              placeholder="e.g. 1"
              data-testid="direct-order-id-input"
            />
            <button type="submit" className="btn btn-secondary btn-sm" data-testid="direct-order-id-btn">
              Open Order
              <ArrowRight size={13} />
            </button>
            {directIdError && <span className="form-error">{directIdError}</span>}
          </form>
        </div>

        {/* Table Content */}
        {!isDemo && !isConnected ? (
          <EmptyState
            icon={Wallet}
            title="Wallet Not Connected"
            description="Connect MetaMask to load live milestone orders from the configured Escrow contract, or explore Demo Mode."
            action={
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={connectLiveWallet}
                  disabled={walletStatus === 'connecting'}
                >
                  <Wallet size={15} />
                  Connect Wallet
                </button>
                <button type="button" className="btn btn-secondary" onClick={enterDemoMode}>
                  Try Demo Mode
                </button>
              </>
            }
          />
        ) : isLoading && ordersStatus === 'loading' ? (
          <div className="card-body">
            <LoadingSkeleton variant="table" rows={5} />
          </div>
        ) : !liveDataAvailable ? (
          <EmptyState
            icon={ListChecks}
            title="Live Contract Data Unavailable"
            description={
              contractError || 'Switch to the expected network and ensure all 3 contracts are verified.'
            }
          />
        ) : filteredOrders.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="No Matching Orders"
            description="No orders match your current search query, status filter, or role selection."
            action={
              (searchQuery || statusFilter !== 'all' || roleFilter !== 'all') && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setRoleFilter('all');
                  }}
                >
                  Reset Filters
                </button>
              )
            }
          />
        ) : (
          <OrderTable
            orders={filteredOrders}
            account={account}
            tokenSymbol={symbol}
            chainId={walletChainId}
            isDemo={isDemo}
          />
        )}
      </section>
    </div>
  );
}
