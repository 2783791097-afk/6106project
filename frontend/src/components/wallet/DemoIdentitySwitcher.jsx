import React from 'react';
import { FlaskConical, RotateCcw } from 'lucide-react';
import { useEscrowApp } from '../../hooks/useEscrowApp.js';
import { shortenAddress } from '../../utils/format.js';

export default function DemoIdentitySwitcher({ onSelect }) {
  const { isDemo, demoIdentities, activeDemoIdentity, setActiveDemoIdentity, resetDemoData } =
    useEscrowApp();

  if (!isDemo) return null;

  return (
    <div className="demo-switcher" aria-label="Demo identity switcher">
      <div className="demo-switcher-title">
        <FlaskConical size={14} />
        <span>Demo Identity (Simulated)</span>
      </div>

      <div className="demo-role-list" role="radiogroup" aria-label="Simulated demo role">
        {demoIdentities.map((identity) => {
          const active = identity.id === activeDemoIdentity.id;
          return (
            <button
              key={identity.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`demo-role-btn ${active ? 'active' : ''}`}
              onClick={() => {
                setActiveDemoIdentity(identity.id);
                onSelect?.();
              }}
              data-testid={`demo-identity-${identity.id}`}
            >
              <span>{identity.role}</span>
              <span className="demo-role-addr">{shortenAddress(identity.address, 4, 4)}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="btn btn-secondary btn-sm"
        style={{ width: '100%', justifyContent: 'center' }}
        onClick={resetDemoData}
        data-testid="reset-demo-data-btn"
      >
        <RotateCcw size={13} />
        Reset Demo Data
      </button>
    </div>
  );
}
