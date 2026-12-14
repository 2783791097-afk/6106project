import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Coins,
  Eye,
  FileCode2,
  FlaskConical,
  Scale,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import PublicLayout from '../components/layout/PublicLayout.jsx';
import { BRAND } from '../constants/branding.js';
import { useEscrowApp } from '../hooks/useEscrowApp.js';

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Create & Fund Milestones',
    desc: 'The employer defines 1–10 milestones with deadlines, approves exact MockUSDC allowance, and locks funds into Escrow.sol.',
  },
  {
    num: '02',
    title: 'Submit Delivery Digest',
    desc: 'Before each milestone due date, the freelancer submits a bytes32 delivery hash on-chain to start the review window.',
  },
  {
    num: '03',
    title: 'Approve or Resolve Disputes',
    desc: 'The employer approves payment, timeouts resolve inactive reviews/deliveries, or primary/backup arbitrators issue split rulings.',
  },
  {
    num: '04',
    title: 'Withdraw Claimable Credits',
    desc: 'Settled allocations credit each party via pull-payment accounting. Parties withdraw MockUSDC directly from the Escrow contract.',
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const { enterDemoMode, connectLiveWallet, hasWallet, isLoading } = useEscrowApp();

  const handleTryDemo = () => {
    enterDemoMode();
    navigate('/app/dashboard');
  };

  const handleConnectWallet = async () => {
    await connectLiveWallet();
    navigate('/app/dashboard');
  };

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="hero-section">
        <div className="hero-eyebrow">
          <ShieldCheck size={14} />
          <span>{BRAND.courseCode} · Milestone ERC-20 Escrow Prototype</span>
        </div>

        <h1 className="hero-title">
          Milestone-based freelance escrow with on-chain arbitration.
        </h1>

        <p className="hero-lead">
          {BRAND.name} protects employers and freelancers against payment default and delivery risk.
          Orders are divided into verifiable milestones funded with 6-decimal MockUSDC test tokens,
          backed by review windows, evidence digests, split dispute rulings, and pull-payment
          withdrawals.
        </p>

        <div className="hero-cta-row">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={handleConnectWallet}
            disabled={isLoading}
            data-testid="hero-connect-wallet-btn"
          >
            <Wallet size={17} />
            {isLoading ? 'Connecting MetaMask…' : 'Connect Wallet (Live Mode)'}
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-lg"
            onClick={handleTryDemo}
            data-testid="hero-try-demo-btn"
          >
            <FlaskConical size={17} />
            Try Demo (No Wallet Needed)
            <ArrowRight size={15} />
          </button>
        </div>

        <div className="hero-meta-note">
          <span>
            <strong>Demo Mode:</strong> Explore all 4 roles, MockUSDC faucet, milestone funding,
            timeouts, split arbitration, and withdrawals locally.
          </span>
          <span>·</span>
          <span>
            <strong>Live Mode:</strong>{' '}
            {hasWallet
              ? 'MetaMask detected — connect on Ethereum Sepolia (11155111) or Hardhat Local (31337).'
              : 'Install MetaMask to connect on Ethereum Sepolia (11155111) or Hardhat Local (31337).'}
          </span>
        </div>
      </section>

      {/* Academic Disclaimer */}
      <div className="landing-section" style={{ paddingTop: 0, paddingBottom: 20 }}>
        <div className="banner banner-warning" role="note">
          <AlertTriangle size={18} className="banner-icon" />
          <div className="banner-body">
            <span className="banner-title">Academic Testnet Prototype Disclaimer</span>
            <span className="banner-text">
              {BRAND.disclaimerFull} MockUSDC (mUSDC) is a test ERC-20 token with no real monetary
              value. Ethereum Mainnet transactions are strictly prohibited.
            </span>
          </div>
        </div>
      </div>

      {/* Escrow Workflow */}
      <section id="workflow" className="landing-section">
        <div className="landing-section-head">
          <h2>How Milestone Escrow Works</h2>
          <p>
            Funds move strictly through deterministic states enforced by{' '}
            <code className="mono">Escrow.sol</code>,{' '}
            <code className="mono">DisputeResolution.sol</code>, and{' '}
            <code className="mono">MockUSDC.sol</code>.
          </p>
        </div>

        <div className="workflow-grid">
          {WORKFLOW_STEPS.map((step) => (
            <article className="workflow-step" key={step.num}>
              <span className="workflow-step-num">{step.num}</span>
              <h3>{step.title}</h3>
              <p>{step.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Roles */}
      <section id="roles" className="landing-section">
        <div className="landing-section-head">
          <h2>Four Distinct On-Chain Roles</h2>
          <p>
            Roles are assigned per order—an Ethereum address can act as an Employer in one order
            and a Freelancer or Arbitrator in another.
          </p>
        </div>

        <div className="roles-grid">
          <article className="role-card">
            <div className="role-icon">
              <Users size={19} />
            </div>
            <h3>Employer</h3>
            <p>
              Creates multi-milestone orders, approves exact MockUSDC allowance, deposits funds,
              reviews submitted deliverables, approves releases, or claims overdue refunds.
            </p>
            <ul className="role-list">
              <li>Cancel unfunded orders before deposit</li>
              <li>Approve milestones or raise disputes within review window</li>
              <li>Withdraw refunded credits via pull-payment</li>
            </ul>
          </article>

          <article className="role-card">
            <div className="role-icon">
              <UserCheck size={19} />
            </div>
            <h3>Freelancer</h3>
            <p>
              Executes funded milestones, commits bytes32 delivery digests before each due date,
              and collects earned MockUSDC without counterparty custody risk.
            </p>
            <ul className="role-list">
              <li>Submit delivery hashes per milestone</li>
              <li>Claim review-timeout payout if employer is unresponsive</li>
              <li>Submit evidence digests and withdraw settled earnings</li>
            </ul>
          </article>

          <article className="role-card">
            <div className="role-icon">
              <Scale size={19} />
            </div>
            <h3>Primary & Backup Arbitrators</h3>
            <p>
              Each order designates a primary arbitrator and an optional backup arbitrator who
              automatically becomes eligible if a dispute remains open past{' '}
              <code className="mono">switchAt</code>.
            </p>
            <ul className="role-list">
              <li>Issue exact split allocations summing to milestone value</li>
              <li>Time-bounded backup escalation prevents indefinite lockups</li>
              <li>Cannot modify orders outside open dispute rulings</li>
            </ul>
          </article>
        </div>
      </section>

      {/* Transparency & Architecture */}
      <section id="transparency" className="landing-section">
        <div className="landing-section-head">
          <h2>Security & Transparency Design</h2>
          <p>
            Built around verifiable smart contract guarantees rather than custodial trust.
          </p>
        </div>

        <div className="features-grid">
          <div className="feature-item">
            <div className="feature-icon">
              <Coins size={18} />
            </div>
            <div>
              <h3>Exact 6-Decimal Token Accounting</h3>
              <p>
                All MockUSDC calculations use BigInt base units (10⁶). Approvals request the exact
                order deposit rather than unlimited token allowances.
              </p>
            </div>
          </div>

          <div className="feature-item">
            <div className="feature-icon">
              <FileCode2 size={18} />
            </div>
            <div>
              <h3>Hash-Only On-Chain Metadata</h3>
              <p>
                Project terms, deliverables, dispute reasons, and evidence are hashed locally with
                keccak256. Only bytes32 digests are written on-chain.
              </p>
            </div>
          </div>

          <div className="feature-item">
            <div className="feature-icon">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <h3>Pull-Payment Withdrawals</h3>
              <p>
                Approved milestones, timeouts, and split rulings credit per-order claimable
                balances so transfers never fail due to recipient reverts.
              </p>
            </div>
          </div>

          <div className="feature-item">
            <div className="feature-icon">
              <Eye size={18} />
            </div>
            <div>
              <h3>Three-Contract Verification & Mainnet Guard</h3>
              <p>
                Before enabling live writes, EscrowFlow verifies bytecode, 6-decimal token
                precision, cross-contract bindings, and blocks Ethereum Mainnet.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
