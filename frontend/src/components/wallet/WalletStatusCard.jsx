import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Lock,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { useEscrowApp } from '../../hooks/useEscrowApp.js';
import AddressDisplay from '../common/AddressDisplay.jsx';

function getContractStatusLabel(contractStatus, isConnected) {
  if (!isConnected) return { text: 'Waiting for wallet connection', tone: 'neutral' };
  switch (contractStatus) {
    case 'ready':
      return { text: 'Ready (3 Contracts & Bindings Verified)', tone: 'success' };
    case 'checking':
      return { text: 'Verifying bytecode & bindings…', tone: 'info' };
    case 'unconfigured':
      return { text: 'Not configured (missing contract address env)', tone: 'warning' };
    case 'invalid_config':
      return { text: 'Invalid contract address format', tone: 'danger' };
    case 'undeployed':
      return { text: 'Missing deployed bytecode on active chain', tone: 'warning' };
    case 'binding_mismatch':
      return { text: 'Cross-contract binding or precision mismatch', tone: 'danger' };
    case 'wrong_network':
      return { text: 'Paused (Wrong network)', tone: 'warning' };
    case 'mainnet_blocked':
      return { text: 'Blocked (Ethereum Mainnet prohibited)', tone: 'danger' };
    case 'rpc_error':
      return { text: 'RPC endpoint unavailable', tone: 'danger' };
    default:
      return { text: 'Unavailable', tone: 'neutral' };
  }
}

export default function WalletStatusCard() {
  const {
    isDemo,
    isConnected,
    walletStatus,
    walletProviderInfo,
    account,
    walletNetwork,
    walletChainId,
    expectedNetwork,
    expectedChainId,
    isNetworkCompatible,
    isWalletOnMainnet,
    runtimeConfig,
    switchingNetwork,
    escrowAddress,
    disputeAddress,
    tokenAddress,
    tokenMeta,
    contractStatus,
    contractChecks,
    contractConfigCheck,
    canPerformLiveWrites,
    backendStatus,
    backendMessage,
    activeDemoIdentity,
    connectLiveWallet,
    disconnectLiveSession,
    switchToExpectedNetwork,
  } = useEscrowApp();

  const contractBadge = getContractStatusLabel(contractStatus, isConnected);

  const financialDisabledReason = isDemo
    ? ''
    : !isConnected
      ? 'Connect MetaMask first'
      : isWalletOnMainnet
        ? 'Mainnet is prohibited'
        : !isNetworkCompatible
          ? `Switch to ${expectedNetwork.shortName}`
          : contractStatus !== 'ready'
            ? contractBadge.text
            : '';

  return (
    <section className="card" data-testid="wallet-status-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Connection, Network & Contracts</h2>
          <p className="card-subtitle">
            {isDemo
              ? 'Simulated local sandbox — no real wallet, RPC, or backend calls'
              : 'Decoupled MetaMask status, network check & 3-contract readiness'}
          </p>
        </div>
        <span
          className={`badge ${isDemo ? 'badge-demo' : isConnected ? 'badge-success' : 'badge-neutral'}`}
          data-testid="wallet-card-status-badge"
        >
          <span className="badge-dot" aria-hidden="true" />
          {isDemo ? 'Demo Mode' : isConnected ? 'Wallet Connected' : 'Disconnected'}
        </span>
      </div>

      <div className="card-body">
        <div className="kv-list">
          {/* Wallet / Active Identity */}
          <div className="kv-row">
            <span className="kv-label">Wallet</span>
            <div className="kv-value" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {isConnected ? (
                <>
                  {isDemo ? (
                    <span style={{ fontWeight: 600 }}>
                      {activeDemoIdentity.label}{' '}
                      <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                        · {activeDemoIdentity.organization}
                      </span>
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {walletProviderInfo.name || 'MetaMask'}{' '}
                      {walletProviderInfo.source === 'eip6963' ? '(EIP-6963)' : ''}
                    </span>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <AddressDisplay
                      address={account}
                      boxed
                      chainId={walletChainId}
                      showExplorer={!isDemo && isNetworkCompatible}
                      label="connected wallet address"
                    />
                    {!isDemo && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={disconnectLiveSession}
                        data-testid="card-disconnect-btn"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>
                    {walletProviderInfo.available
                      ? 'MetaMask detected · Not connected'
                      : 'MetaMask not detected'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={connectLiveWallet}
                    disabled={walletStatus === 'connecting'}
                  >
                    <Wallet size={14} />
                    {walletStatus === 'connecting' ? 'Connecting…' : 'Connect Wallet'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Wallet Network vs Expected Network */}
          <div className="kv-row">
            <span className="kv-label">{isDemo ? 'Environment' : 'Wallet Network'}</span>
            <div
              className="kv-value"
              style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
              data-testid="wallet-actual-network"
            >
              <Globe size={15} color="var(--text-muted)" />
              {isDemo ? (
                <span>Demo Sandbox (Local)</span>
              ) : walletNetwork ? (
                <>
                  <span style={{ fontWeight: 500 }}>{walletNetwork.name}</span>
                  <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Chain ID {walletChainId}
                  </span>
                  {isWalletOnMainnet ? (
                    <span className="badge badge-danger" style={{ fontSize: '0.7rem' }}>
                      Unsupported Mainnet
                    </span>
                  ) : isNetworkCompatible ? (
                    <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                      Compatible
                    </span>
                  ) : (
                    <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                      Mismatch
                    </span>
                  )}
                </>
              ) : (
                <span style={{ color: 'var(--text-muted)' }}>Not detected</span>
              )}
            </div>
          </div>

          {!isDemo && (
            <div className="kv-row">
              <span className="kv-label">Expected Network</span>
              <div
                className="kv-value"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
                data-testid="wallet-expected-network"
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <span>{expectedNetwork.name}</span>
                  <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Chain ID {expectedChainId}
                  </span>
                </div>
                {isConnected && !isNetworkCompatible && runtimeConfig.isExpectedChainAllowed && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={switchToExpectedNetwork}
                    disabled={switchingNetwork}
                  >
                    {switchingNetwork ? 'Switching…' : 'Switch Network'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Three-Contract Verification */}
          {!isDemo && (
            <div className="kv-row">
              <span className="kv-label">Contracts</span>
              <div className="kv-value" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span
                  className={`badge badge-${contractBadge.tone}`}
                  style={{ width: 'fit-content' }}
                  data-testid="wallet-contract-status"
                >
                  {contractBadge.text}
                </span>

                {contractConfigCheck.valid && (
                  <div className="contract-triad-list">
                    <div className="contract-triad-item">
                      <span className="contract-triad-label">Escrow</span>
                      <AddressDisplay
                        address={escrowAddress}
                        chainId={walletChainId}
                        showExplorer={isNetworkCompatible}
                        label="Escrow contract address"
                      />
                    </div>
                    <div className="contract-triad-item">
                      <span className="contract-triad-label">Dispute</span>
                      <AddressDisplay
                        address={disputeAddress}
                        chainId={walletChainId}
                        showExplorer={isNetworkCompatible}
                        label="DisputeResolution contract address"
                      />
                    </div>
                    <div className="contract-triad-item">
                      <span className="contract-triad-label">
                        {tokenMeta?.symbol || 'mUSDC'} ({tokenMeta?.decimals ?? 6}d)
                      </span>
                      <AddressDisplay
                        address={tokenAddress}
                        chainId={walletChainId}
                        showExplorer={isNetworkCompatible}
                        label="MockUSDC contract address"
                      />
                    </div>
                  </div>
                )}

                {contractChecks?.bindingsVerified && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--success-text)' }}>
                    Verified: Escrow.token(), Escrow.resolver(), DisputeResolution.escrow(), and{' '}
                    {contractChecks.tokenDecimals}-decimal precision.
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Financial Actions Gate */}
          {!isDemo && (
            <div className="kv-row">
              <span className="kv-label">Financial Actions</span>
              <div
                className="kv-value"
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem' }}
                data-testid="wallet-financial-actions-status"
              >
                {canPerformLiveWrites ? (
                  <>
                    <CheckCircle2 size={14} color="var(--success-solid)" />
                    <span style={{ color: 'var(--success-text)', fontWeight: 600 }}>Enabled</span>
                  </>
                ) : (
                  <>
                    {isWalletOnMainnet ? (
                      <ShieldAlert size={14} color="var(--danger-solid)" />
                    ) : (
                      <Lock size={14} color="var(--text-muted)" />
                    )}
                    <span style={{ color: 'var(--text-secondary)' }}>
                      <strong>Disabled</strong>
                      {financialDisabledReason ? ` — ${financialDisabledReason}` : ''}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Backend Projection */}
          <div className="kv-row">
            <span className="kv-label">Backend Projection</span>
            <div
              className="kv-value"
              style={{
                fontSize: '0.8125rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {isDemo ? (
                <span>Disabled in Demo Mode (local browser storage only)</span>
              ) : backendStatus === 'online' ? (
                <>
                  <CheckCircle2 size={14} color="var(--success-solid)" />
                  <span>Indexer online (off-chain orders & milestones projection)</span>
                </>
              ) : backendStatus === 'offline' ? (
                <>
                  <AlertTriangle size={14} color="var(--warning-text)" />
                  <span>
                    {backendMessage || 'Indexer unreachable — blockchain remains source of truth.'}
                  </span>
                </>
              ) : (
                <span>Checked once contract verification completes</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
