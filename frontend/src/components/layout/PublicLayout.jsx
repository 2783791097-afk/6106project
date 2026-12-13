import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FlaskConical, ShieldCheck, Wallet } from 'lucide-react';
import { BRAND } from '../../constants/branding.js';
import { useEscrowApp } from '../../hooks/useEscrowApp.js';

export default function PublicLayout({ children }) {
  const navigate = useNavigate();
  const { enterDemoMode, connectLiveWallet, isLoading } = useEscrowApp();

  const handleTryDemo = () => {
    enterDemoMode();
    navigate('/app/dashboard');
  };

  const handleConnectWallet = async () => {
    await connectLiveWallet();
    navigate('/app/dashboard');
  };

  return (
    <div className="public-shell">
      <header className="public-header">
        <div className="public-header-inner">
          <Link to="/" className="brand-mark" aria-label={`${BRAND.name} home`}>
            <span className="brand-icon" aria-hidden="true">
              <ShieldCheck size={18} />
            </span>
            <span>
              {BRAND.name}
              <span className="brand-subtitle">{BRAND.courseCode} · Testnet Prototype</span>
            </span>
          </Link>

          <nav className="public-nav" aria-label="Landing page sections">
            <a href="#workflow">Workflow</a>
            <a href="#roles">Roles</a>
            <a href="#transparency">Security</a>
            <Link to="/app/help">Help & Guide</Link>
          </nav>

          <div className="public-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleTryDemo}
              data-testid="header-try-demo-btn"
            >
              <FlaskConical size={15} />
              Try Demo
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleConnectWallet}
              disabled={isLoading}
              data-testid="header-connect-wallet-btn"
            >
              <Wallet size={15} />
              {isLoading ? 'Connecting…' : 'Connect Wallet'}
            </button>
          </div>
        </div>
      </header>

      <main className="public-main">{children}</main>

      <footer className="public-footer">
        <div className="public-footer-inner">
          <div>
            <strong style={{ color: 'var(--text-primary)' }}>{BRAND.name}</strong> — {BRAND.subtitle} ({BRAND.courseCode})
          </div>
          <div>{BRAND.disclaimerShort}</div>
        </div>
      </footer>
    </div>
  );
}
