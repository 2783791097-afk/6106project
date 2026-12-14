# EscrowFlow — Frontend Application (Member 3)

**SC6106 Enterprise Financial Decentralized Application — Academic Testnet Prototype**

EscrowFlow is the modular React 18 + Vite 5 + ethers.js 6 frontend for the team's canonical **Milestone / MockUSDC / DisputeResolution** freelance escrow architecture.

> **Academic Prototype Disclaimer:** This application is an academic testnet prototype for SC6106. **MockUSDC (`mUSDC`)** is a 6-decimal test ERC-20 token with no real monetary value, and **Ethereum Mainnet transactions are strictly prohibited**. Never enter seed phrases, private keys, or confidential data.

---

## Architecture Highlights

- **Canonical 3-Contract Integration (`src/services/blockchain.js`)**:
  - `Escrow.sol`: `createOrder`, `fund`, `cancelOrder`, `submit`, `approveMilestone`, `raiseDispute`, `refundOverdue`, `claimReviewTimeout`, `withdraw`, `claimableOf`, `getOrderWithMilestones`.
  - `DisputeResolution.sol`: `getCase`, `addEvidence`, `rule` (primary & time-escalated backup arbitrator split rulings).
  - `MockUSDC.sol`: 6-decimal ERC-20 (`balanceOf`, `allowance`, exact `approve`, `faucet` up to `10,000 mUSDC`).
- **Financial Precision**: Pure `BigInt` + `ethers.parseUnits`/`formatUnits(..., 6)` arithmetic with exact-allowance approvals (no unlimited `MaxUint256` approvals) and pull-payment withdrawal flows.
- **Hardened MetaMask Wallet Integration**:
  - EIP-6963 provider discovery prioritizing `io.metamask` with safe legacy fallback (excludes Brave Wallet conflicts).
  - Non-prompting `eth_accounts` / `eth_chainId` startup hydration with explicit app-level Disconnect persistence.
  - Decoupled wallet, network, 3-contract readiness (bytecode + `decimals() === 6` + `Escrow.token()`, `Escrow.resolver()`, `DisputeResolution.escrow()`), and off-chain backend projection states.
  - Strict testnet allowlist (`31337` Hardhat Local, `11155111` Ethereum Sepolia); Ethereum Mainnet (`1`) is blocked even if misconfigured.
  - Session-generation race guards, `AbortController` cancellation, and 3-contract confirmation-dialog context invalidation.
- **7-Page Enterprise FinTech UI**:
  - `/` Landing Page
  - `/app/dashboard` Financial & Milestone Overview (with MockUSDC Faucet & Gas card)
  - `/app/orders` Filterable Milestone Orders (`Awaiting Funding`, `Active`, `Settled`, `Cancelled`)
  - `/app/create` Dynamic 1–10 Milestone Creator + 3-Step Funding Stepper (`Create -> Approve -> Fund`)
  - `/app/orders/:orderId` Milestone Cards, Deadlines/Timeouts, Evidence & Pull-Payment Withdrawal
  - `/app/disputes` Per-Milestone Open/Resolved Disputes with Primary/Backup Split Arbitration
  - `/app/help` Setup, MockUSDC Faucet, Workflow & Troubleshooting Guide
- **Self-Contained Demo Mode (`src/services/demo.js`, `src/mocks/demoData.js`)**:
  - Runs locally without MetaMask, RPC, or backend across 4 simulated identities (`Employer`, `Freelancer`, `Primary Arbitrator`, `Backup Arbitrator`), covering faucet, partial-funding resume, timeouts, evidence deduplication, backup escalation, split rulings, and withdrawals.

---

## Runtime & CI Compatibility

- **Local Development (Bun-Only):** Configured with `frontend/bunfig.toml` (`[run]\nbun = true`) and a committed `frontend/bun.lock` so `bun install --frozen-lockfile`, `bun run dev`, `bun run build`, `bun run preview`, and `bun test` execute exclusively under **Bun** without requiring Node.js locally.
- **GitHub Actions CI (Node 22 + npm):** `package.json` uses portable Vite scripts (`vite build`) compatible with `.github/workflows/ci.yml` (`npm install && npm run build`). No browser production bundle dependency uses Bun-specific runtime APIs.
- **Dependency Reproducibility Trade-Off:** Because the local Member 3 environment is Bun-only, `bun.lock` pins exact local dependency versions, while the shared npm-based GitHub Actions workflow resolves versions independently from `package.json` ranges (stale legacy `package-lock.json` was removed rather than fabricated). Actual GitHub CI execution validates npm compatibility on push and pull request.

### Quick Start (Bun — Nushell-Compatible)

```nu
cd frontend
cp .env.example .env
bun install --frozen-lockfile
bun run dev
```

### Verification Commands

```nu
cd frontend
bun test
bun run build
bun run preview
```

---

## Environment Configuration

Copy `frontend/.env.example` to `frontend/.env` (never commit `.env`):

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Off-chain backend indexer URL (default `http://localhost:4000`) |
| `VITE_CHAIN_ID` | Expected allowlisted chain ID: `11155111` (Sepolia) or `31337` (Hardhat Local) |
| `VITE_ESCROW_ADDRESS` | Deployed `Escrow.sol` contract address |
| `VITE_DISPUTE_ADDRESS` | Deployed `DisputeResolution.sol` contract address |
| `VITE_TOKEN_ADDRESS` | Deployed `MockUSDC.sol` (6-decimal ERC-20) contract address |

### Reference Sepolia Deployment (`Chain ID 11155111`)

Verified read-only on-chain against deployed bytecode and cross-contract bindings:

- `MockUSDC`: `0xe9be41b0a0AfE06C29f73a755987249D057E0cFa` (`mUSDC`, 6 decimals)
- `Escrow`: `0xdc50f80954d13665898C1b1c988109eA438BA303`
- `DisputeResolution`: `0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1`
