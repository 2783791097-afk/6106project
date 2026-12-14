import React from 'react';
import {
  CASE_STATUS_META,
  MILESTONE_STATUS_META,
  ORDER_STATUS_META,
} from '../../constants/orders.js';

export default function StatusBadge({ status, kind = 'order' }) {
  const table =
    kind === 'milestone'
      ? MILESTONE_STATUS_META
      : kind === 'case'
        ? CASE_STATUS_META
        : ORDER_STATUS_META;

  const meta = table[Number(status)] || {
    label: 'Unknown',
    tone: 'neutral',
  };

  return (
    <span className={`badge badge-${meta.tone}`}>
      <span className="badge-dot" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
