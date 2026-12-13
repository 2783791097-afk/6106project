import React, { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export default function ConfirmDialog({
  open,
  title,
  description,
  summaryRows = [],
  warningText = '',
  invalidationReason = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary', // 'primary' | 'success' | 'danger'
  tone,
  confirmDisabled = false,
  isBusy = false,
  onConfirm,
  onCancel,
}) {
  const confirmBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    confirmBtnRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isBusy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isBusy, onCancel]);

  if (!open) return null;

  const effectiveVariant = tone || variant;
  const confirmClass =
    effectiveVariant === 'danger'
      ? 'btn btn-danger'
      : effectiveVariant === 'success'
        ? 'btn btn-success'
        : 'btn btn-primary';
  const effectiveWarning = invalidationReason || warningText;
  const isConfirmBlocked = isBusy || confirmDisabled || Boolean(invalidationReason);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onCancel();
      }}
    >
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
      >
        <div className="modal-header">
          <h2 id="confirm-dialog-title" className="modal-title">
            {title}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="Close confirmation dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p id="confirm-dialog-desc">{description}</p>

          {summaryRows.length > 0 && (
            <div className="modal-summary">
              {summaryRows.map((row) => (
                <div className="modal-summary-row" key={row.label}>
                  <span style={{ color: 'var(--text-muted)' }}>{row.label}</span>
                  <strong className={row.mono ? 'mono tabular' : 'tabular'}>{row.value}</strong>
                </div>
              ))}
            </div>
          )}

          {effectiveWarning && (
            <div
              className={`banner ${invalidationReason ? 'banner-danger' : 'banner-warning'}`}
              role="alert"
            >
              <AlertTriangle size={16} className="banner-icon" />
              <div className="banner-body">
                <span className="banner-text">{effectiveWarning}</span>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={isBusy}>
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            className={confirmClass}
            onClick={onConfirm}
            disabled={isConfirmBlocked}
            data-testid="confirm-dialog-confirm-btn"
          >
            {isBusy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
