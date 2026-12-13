import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { TOKEN_SYMBOL } from '../../constants/orders.js';
import { formatTokenUnits, shortenHash } from '../../utils/format.js';
import { getUserOrderRoles } from '../../utils/permissions.js';
import AddressDisplay from '../common/AddressDisplay.jsx';
import StatusBadge from '../common/StatusBadge.jsx';

export default function OrderTable({
  orders,
  account,
  tokenSymbol = TOKEN_SYMBOL,
  chainId = null,
  isDemo = false,
  compact = false,
}) {
  return (
    <>
      <div className="table-wrap desktop-table-only">
        <table className="data-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Terms Digest / Scope</th>
              <th>Status</th>
              <th>Total Value</th>
              <th>Milestones</th>
              {!compact && <th>Employer</th>}
              {!compact && <th>Freelancer</th>}
              <th>Your Role</th>
              <th style={{ textAlign: 'right' }}>Details</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const roles = getUserOrderRoles(order, account);
              const totalDisplay = formatTokenUnits(order.totalAmount);
              const pct =
                order.milestoneCount > 0
                  ? Math.round((order.settledCount / order.milestoneCount) * 100)
                  : 0;

              return (
                <tr key={order.id}>
                  <td>
                    <Link
                      to={`/app/orders/${order.id}`}
                      className="mono tabular"
                      style={{ fontWeight: 600 }}
                    >
                      #{order.id}
                    </Link>
                  </td>
                  <td className="order-desc-cell">
                    {order.termsLabel ? (
                      <div className="order-desc-text" title={order.termsLabel}>
                        {order.termsLabel}
                      </div>
                    ) : null}
                    <div
                      className="mono"
                      style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}
                      title={order.termsHash}
                    >
                      {shortenHash(order.termsHash, 10, 8)}
                    </div>
                  </td>
                  <td>
                    <StatusBadge status={order.status} kind="order" />
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className="mono tabular" style={{ fontWeight: 600 }}>
                      {totalDisplay} {tokenSymbol}
                    </span>
                  </td>
                  <td style={{ minWidth: 112 }}>
                    <div className="milestone-mini-progress">
                      <span className="mono tabular" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                        {order.settledCount}/{order.milestoneCount}
                      </span>
                      <div className="progress-track" aria-hidden="true">
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </td>
                  {!compact && (
                    <td>
                      <AddressDisplay
                        address={order.employer}
                        chainId={chainId}
                        showExplorer={!isDemo}
                        label="employer address"
                      />
                    </td>
                  )}
                  {!compact && (
                    <td>
                      <AddressDisplay
                        address={order.freelancer}
                        chainId={chainId}
                        showExplorer={!isDemo}
                        label="freelancer address"
                      />
                    </td>
                  )}
                  <td>
                    {roles.roleLabels.length > 0 ? (
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {roles.roleLabels.map((role) => (
                          <span key={role} className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                            {role}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Observer</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <Link to={`/app/orders/${order.id}`} className="btn btn-secondary btn-sm">
                      View
                      <ArrowRight size={13} />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Responsive card layout for smaller viewports */}
      <div className="mobile-order-list">
        {orders.map((order) => {
          const roles = getUserOrderRoles(order, account);
          const totalDisplay = formatTokenUnits(order.totalAmount);
          return (
            <article className="mobile-order-card" key={order.id}>
              <div className="mobile-order-top">
                <Link
                  to={`/app/orders/${order.id}`}
                  className="mono tabular"
                  style={{ fontWeight: 700 }}
                >
                  Order #{order.id}
                </Link>
                <StatusBadge status={order.status} kind="order" />
              </div>

              {order.termsLabel && (
                <p className="order-desc-text" style={{ fontSize: '0.875rem' }}>
                  {order.termsLabel}
                </p>
              )}
              <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Terms hash: {shortenHash(order.termsHash, 10, 8)}
              </div>

              <div className="mobile-order-meta">
                <div>
                  <div className="kv-label">Total Value</div>
                  <div className="mono tabular" style={{ fontWeight: 600, marginTop: 2 }}>
                    {totalDisplay} {tokenSymbol}
                  </div>
                </div>
                <div>
                  <div className="kv-label">Milestones</div>
                  <div className="mono tabular" style={{ fontWeight: 600, marginTop: 2 }}>
                    {order.settledCount} / {order.milestoneCount} settled
                  </div>
                </div>
                <div>
                  <div className="kv-label">Employer</div>
                  <div style={{ marginTop: 2 }}>
                    <AddressDisplay address={order.employer} label="employer address" />
                  </div>
                </div>
                <div>
                  <div className="kv-label">Your Role</div>
                  <div style={{ marginTop: 2 }}>
                    {roles.roleLabels.length > 0 ? roles.roleLabels.join(', ') : 'Observer'}
                  </div>
                </div>
              </div>

              <Link
                to={`/app/orders/${order.id}`}
                className="btn btn-secondary btn-sm"
                style={{ width: '100%' }}
              >
                Open Order Details
                <ArrowRight size={13} />
              </Link>
            </article>
          );
        })}
      </div>
    </>
  );
}
