import React from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Coins,
  FlaskConical,
  HelpCircle,
  Lock,
  Scale,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { BRAND } from '../constants/branding.js';

export default function HelpPage() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2>Help & User Guide</h2>
          <p>
            End-to-end guide to {BRAND.name}’s milestone escrow workflow, MockUSDC test tokens,
            MetaMask configuration on Ethereum Sepolia, and troubleshooting.
          </p>
        </div>
        <Link to="/app/dashboard" className="btn btn-secondary btn-sm">
          Back to Overview
        </Link>
      </div>

      {/* Security Reminder */}
      <div className="banner banner-danger" role="note">
        <ShieldCheck size={18} className="banner-icon" />
        <div className="banner-body">
          <span className="banner-title">Wallet Security & Academic Prototype Notice</span>
          <span className="banner-text">
            {BRAND.name} will <strong>never</strong> ask for your seed phrase, recovery phrase, or
            private key. Always use a disposable test wallet on Ethereum Sepolia (11155111) or
            Hardhat Local (31337). Ethereum Mainnet transactions are blocked.
          </span>
        </div>
      </div>

      <div className="help-grid">
        {/* 1. MetaMask & Sepolia Setup */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Wallet size={16} />
              1. MetaMask & Testnet Gas Setup
            </h3>
          </div>
          <div className="card-body help-body">
            <ol className="help-list">
              <li>Install the official MetaMask browser extension and create a dedicated test wallet.</li>
              <li>Enable <strong>Show test networks</strong> in MetaMask and select <strong>Ethereum Sepolia (Chain ID 11155111)</strong> or <strong>Hardhat Local (31337)</strong>.</li>
              <li>Obtain free <strong>Sepolia ETH</strong> from a public Sepolia faucet to pay network gas fees.</li>
              <li>Click <strong>Connect Wallet</strong> in EscrowFlow. EscrowFlow uses EIP-6963 discovery to target MetaMask without Brave Wallet conflicts.</li>
            </ol>
          </div>
        </section>

        {/* 2. MockUSDC Test Token */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Coins size={16} />
              2. MockUSDC (mUSDC) Test Payments
            </h3>
          </div>
          <div className="card-body help-body">
            <p>
              Orders are denominated in <strong>MockUSDC (mUSDC)</strong>, a 6-decimal ERC-20 test
              token with no monetary value. Native Sepolia ETH is used exclusively for gas fees.
            </p>
            <ol className="help-list">
              <li>Open the <strong>Overview</strong> page and use the <strong>MockUSDC Test Faucet</strong> card to mint up to 10,000 mUSDC per transaction.</li>
              <li>Before funding an order, EscrowFlow requests an <strong>exact token allowance</strong> matching the order total—never an unlimited approval.</li>
            </ol>
          </div>
        </section>

        {/* 3. Milestone Lifecycle */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <BookOpen size={16} />
              3. Creating, Funding & Completing Milestones
            </h3>
          </div>
          <div className="card-body help-body">
            <ol className="help-list">
              <li><strong>Create Order (Step 1):</strong> Employer specifies Freelancer, Primary Arbitrator, optional Backup Arbitrator, review/arbitration windows, terms reference, and 1–10 milestones.</li>
              <li><strong>Approve & Fund (Steps 2–3):</strong> Employer approves exact mUSDC and calls <code className="mono">fund()</code> before the earliest milestone deadline. If Step 2 or 3 is cancelled, resume safely on Order Details without duplicating the order.</li>
              <li><strong>Submit Work:</strong> Freelancer submits a delivery hash before each milestone’s <code className="mono">dueAt</code>, starting the employer review window (<code className="mono">reviewEnd</code>).</li>
              <li><strong>Approve or Timeout:</strong> Employer approves before <code className="mono">reviewEnd</code>; if the freelancer misses <code className="mono">dueAt</code>, the employer can claim <code className="mono">refundOverdue</code>; if the employer misses <code className="mono">reviewEnd</code>, the freelancer can call <code className="mono">claimReviewTimeout</code>.</li>
            </ol>
          </div>
        </section>

        {/* 4. Disputes & Pull-Payment Withdrawals */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Scale size={16} />
              4. Disputes, Evidence & Withdrawals
            </h3>
          </div>
          <div className="card-body help-body">
            <ol className="help-list">
              <li><strong>Raise Dispute:</strong> Either Employer or Freelancer may dispute a <em>Submitted</em> milestone before <code className="mono">reviewEnd</code>.</li>
              <li><strong>Add Evidence:</strong> Both parties may submit unique bytes32 evidence digests while the case is <em>Open</em>.</li>
              <li><strong>Primary & Backup Split Rulings:</strong> The Primary Arbitrator rules before <code className="mono">switchAt</code>; if a Backup Arbitrator was set and <code className="mono">switchAt</code> passes, authority shifts to the Backup Arbitrator. Shares must sum exactly to the milestone amount.</li>
              <li><strong>Pull-Payment Withdrawal:</strong> Settled amounts credit each party’s <code className="mono">claimableOf</code> balance. Click <strong>Withdraw</strong> on Order Details to transfer mUSDC to your wallet.</li>
            </ol>
          </div>
        </section>

        {/* 5. Demo Mode vs Live Mode & Privacy */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <FlaskConical size={16} />
              5. Demo Mode vs. Live Mode & Privacy
            </h3>
          </div>
          <div className="card-body help-body">
            <p>
              <strong>Demo Mode</strong> simulates all 4 roles (Employer, Freelancer, Primary
              Arbitrator, Backup Arbitrator), MockUSDC balances, timeouts, split rulings, and
              withdrawals locally in <code className="mono">localStorage</code> with zero MetaMask
              or backend dependency.
            </p>
            <p>
              <strong>On-Chain Privacy:</strong> Only <code className="mono">bytes32</code> keccak256
              hashes of terms, deliverables, dispute reasons, and evidence are written to the public
              blockchain. Original files remain off-chain; never paste confidential secrets.
            </p>
          </div>
        </section>

        {/* 6. Troubleshooting */}
        <section className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <HelpCircle size={16} />
              6. Common Troubleshooting
            </h3>
          </div>
          <div className="card-body help-body">
            <ul className="help-list">
              <li><strong>Wrong Network:</strong> Use the <strong>Switch Network</strong> button in the header banner to switch MetaMask to Sepolia (11155111) or Hardhat Local (31337).</li>
              <li><strong>Contracts Not Ready:</strong> Confirm <code className="mono">VITE_ESCROW_ADDRESS</code>, <code className="mono">VITE_DISPUTE_ADDRESS</code>, and <code className="mono">VITE_TOKEN_ADDRESS</code> are set in <code className="mono">frontend/.env</code> and deployed on the active chain.</li>
              <li><strong>Insufficient Allowance / Balance:</strong> Mint test mUSDC from the faucet and complete Step 2 (Approve) before calling Fund.</li>
              <li><strong>Backend Offline:</strong> Off-chain indexer outages do not block valid on-chain reads or transactions; use <strong>Sync Backend</strong> once the backend service is running.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
