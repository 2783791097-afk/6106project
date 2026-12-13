import React, { useState } from 'react';
import { Coins, Fuel, Sparkles } from 'lucide-react';
import { TOKEN_SYMBOL } from '../../constants/orders.js';
import { useEscrowApp } from '../../hooks/useEscrowApp.js';
import { formatEthGas, formatTokenUnits } from '../../utils/format.js';
import { validateFaucetAmount } from '../../utils/validation.js';
import { validateConfirmationContext } from '../../utils/walletSession.js';
import ConfirmDialog from '../common/ConfirmDialog.jsx';

export default function TokenBalanceCard() {
  const {
    isDemo,
    isConnected,
    liveDataAvailable,
    canPerformLiveWrites,
    walletNetwork,
    tokenBalance,
    tokenAllowance,
    gasBalanceWei,
    tokenMeta,
    confirmationContext,
    executeEscrowAction,
    isBusy,
  } = useEscrowApp();

  const [faucetInput, setFaucetInput] = useState('1000');
  const [faucetError, setFaucetError] = useState('');
  const [pendingFaucet, setPendingFaucet] = useState(null);

  const symbol = tokenMeta?.symbol || TOKEN_SYMBOL;
  const gasLabel = isDemo
    ? 'Not required in Demo'
    : walletNetwork?.currencySymbol || 'Sepolia ETH';

  const handleRequestFaucet = (e) => {
    e.preventDefault();
    const check = validateFaucetAmount(faucetInput);
    if (!check.valid) {
      setFaucetError(check.error);
      return;
    }
    setFaucetError('');
    setPendingFaucet({
      units: check.units,
      display: faucetInput.trim(),
      capturedContext: { ...confirmationContext },
    });
  };

  const confirmValidity = pendingFaucet
    ? validateConfirmationContext(pendingFaucet.capturedContext, confirmationContext)
    : { valid: true, reason: '' };

  const handleConfirmFaucet = async () => {
    if (!pendingFaucet) return;
    const check = validateConfirmationContext(pendingFaucet.capturedContext, confirmationContext);
    if (!check.valid) return;
    const payload = pendingFaucet;
    setPendingFaucet(null);
    await executeEscrowAction(
      'faucet',
      { amountUnits: payload.units },
      `Mint ${payload.display} ${symbol}`,
      payload.capturedContext,
    );
  };

  return (
    <section className="card" data-testid="token-balance-card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Testnet Payment Token & Gas</h2>
          <p className="card-subtitle">
            {symbol} is a 6-decimal test payment token (not real USDC); native ETH covers network
            gas only.
          </p>
        </div>
        <span className="badge badge-info">{symbol} · 6 Decimals</span>
      </div>

      <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="token-metrics-row">
          <div className="token-metric-box">
            <div className="token-metric-label">
              <Coins size={14} />
              <span>{symbol} Balance (Test Payment Token)</span>
            </div>
            <div className="token-metric-val mono tabular" data-testid="wallet-musdc-balance">
              {liveDataAvailable && tokenBalance !== null
                ? `${formatTokenUnits(tokenBalance)} ${symbol}`
                : '—'}
            </div>
            <div className="token-metric-sub">
              Escrow Allowance:{' '}
              <span className="mono tabular">
                {liveDataAvailable && tokenAllowance !== null
                  ? `${formatTokenUnits(tokenAllowance)} ${symbol}`
                  : '—'}
              </span>
            </div>
          </div>

          <div className="token-metric-box">
            <div className="token-metric-label">
              <Fuel size={14} />
              <span>Native Gas Balance ({gasLabel})</span>
            </div>
            <div className="token-metric-val mono tabular" data-testid="wallet-gas-balance">
              {isDemo
                ? 'Simulated (0 gas)'
                : liveDataAvailable && gasBalanceWei !== null
                  ? `${formatEthGas(gasBalanceWei)} ${gasLabel}`
                  : '—'}
            </div>
            <div className="token-metric-sub">
              {isDemo
                ? 'Demo Mode simulates MockUSDC transfers locally.'
                : 'Used strictly for network transaction gas fees.'}
            </div>
          </div>
        </div>

        <form onSubmit={handleRequestFaucet} className="faucet-row" noValidate>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label htmlFor="faucet-amount-input" className="form-label" style={{ marginBottom: 4 }}>
              MockUSDC Test Faucet (max 10,000 {symbol} per call)
            </label>
            <input
              id="faucet-amount-input"
              type="text"
              inputMode="decimal"
              className={`form-input mono ${faucetError ? 'invalid' : ''}`}
              value={faucetInput}
              onChange={(e) => {
                setFaucetInput(e.target.value);
                setFaucetError('');
              }}
              placeholder="1000"
              disabled={isBusy || (!isDemo && !canPerformLiveWrites)}
              data-testid="faucet-amount-input"
            />
            {faucetError && <div className="form-error">{faucetError}</div>}
          </div>
          <button
            type="submit"
            className="btn btn-secondary"
            style={{ alignSelf: 'flex-end' }}
            disabled={isBusy || (!isDemo && !canPerformLiveWrites)}
            data-testid="faucet-mint-btn"
          >
            <Sparkles size={15} />
            Mint Test {symbol}
          </button>
        </form>

        {!isDemo && !canPerformLiveWrites && (
          <p className="form-hint" style={{ marginTop: -6 }}>
            {isConnected
              ? 'MockUSDC faucet is disabled until network and all 3 contracts are verified.'
              : 'Connect MetaMask on a supported testnet to check balances or mint test MockUSDC.'}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingFaucet)}
        title={`Mint ${pendingFaucet?.display || ''} ${symbol} (Test Token)`}
        description={
          isDemo
            ? `Mint ${pendingFaucet?.display || ''} simulated ${symbol} into the active Demo identity's local balance.`
            : `Call MockUSDC.faucet(${pendingFaucet?.display || ''} ${symbol}) on ${walletNetwork?.name || 'the connected testnet'}. MockUSDC has no real monetary value.`
        }
        confirmLabel={isDemo ? 'Mint Simulated mUSDC' : 'Sign & Mint in MetaMask'}
        confirmDisabled={!confirmValidity.valid}
        invalidationReason={confirmValidity.valid ? '' : confirmValidity.reason}
        onConfirm={handleConfirmFaucet}
        onCancel={() => setPendingFaucet(null)}
        isBusy={isBusy}
      />
    </section>
  );
}
