import React from 'react';

export function TableSkeleton({ rows = 4 }) {
  return (
    <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }} aria-busy="true" aria-label="Loading orders">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          style={{
            display: 'grid',
            gridTemplateColumns: '64px 1.6fr 120px 110px 100px',
            gap: 12,
            alignItems: 'center',
          }}
        >
          <div className="skeleton" style={{ height: 18 }} />
          <div className="skeleton" style={{ height: 18 }} />
          <div className="skeleton" style={{ height: 22 }} />
          <div className="skeleton" style={{ height: 18 }} />
          <div className="skeleton" style={{ height: 28 }} />
        </div>
      ))}
    </div>
  );
}

export function KpiSkeleton() {
  return (
    <div className="kpi-grid" aria-busy="true" aria-label="Loading summary metrics">
      {Array.from({ length: 4 }).map((_, idx) => (
        <div className="kpi-card" key={idx}>
          <div className="skeleton" style={{ height: 14, width: '55%' }} />
          <div className="skeleton" style={{ height: 28, width: '42%' }} />
          <div className="skeleton" style={{ height: 12, width: '75%' }} />
        </div>
      ))}
    </div>
  );
}

export default function LoadingSkeleton({ variant = 'table', rows = 4 }) {
  if (variant === 'kpis') {
    return <KpiSkeleton />;
  }
  return <TableSkeleton rows={rows} />;
}
