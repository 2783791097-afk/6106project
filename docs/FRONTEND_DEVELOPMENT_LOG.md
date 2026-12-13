# Member 3 — Frontend Development & Verification Log

**Role:** Member 3 — Frontend Architecture, UI/UX, MetaMask Wallet Integration & Verification  
**Product:** EscrowFlow (SC6106 Decentralized Freelance Escrow Marketplace)  
**Target Architecture:** Canonical Milestone / MockUSDC (6 decimals) / DisputeResolution (Primary & Backup Arbitrators)

---

## Phase History Summary

### Phases 1–3 (Foundation, FinTech UI & MetaMask Hardening — Legacy Native-ETH Baseline)
- Designed and built the modular React 18 + Vite 5 + ethers.js 6 enterprise FinTech frontend (7 pages, light theme, responsive layouts, Demo Mode).
- Hardened MetaMask integration: EIP-6963 `io.metamask` provider discovery, decoupled wallet vs. contract state, non-prompting startup hydration, explicit app-level disconnect persistence, Mainnet transaction prohibition, session-generation race-condition guards, confirmation dialog context invalidation, and operation-specific error messages.
- Note: Phases 1–3 were initially developed against the starter one-shot native ETH contract architecture (45 legacy automated tests). Those legacy native-ETH business flows were superseded in Phase 4 after repository consolidation (`PR #1` & `PR #2`).

### Phase 4 (Canonical Milestone / MockUSDC / DisputeResolution Migration)
Migrated the modular EscrowFlow frontend onto the consolidated canonical repository (`feature/frontend` branched from `main` at `75da529b1b615e491355e60401030d6dec75b07c`) without modifying `contracts/`, `backend/`, `database/`, `compose.yaml`, `.github/`, or shared project documentation.

#### Key Implemented Changes (`frontend/` Scope Only)
1. **Bun-Only Local Execution + Node 22 CI Compatibility**:
   - Portable Vite scripts in `frontend/package.json` paired with `frontend/bunfig.toml` (`[run]\nbun = true`) and synchronized `frontend/bun.lock`.
   - Removed stale legacy `frontend/package-lock.json` (which did not match the modular dependencies; CI runs `npm install && npm run build`).
2. **Three-Contract Blockchain Service (`src/services/blockchain.js`)**:
   - Implemented canonical ABIs and 34 Solidity custom error fragments (`Escrow.sol`, `DisputeResolution.sol`, `MockUSDC.sol`).
   - Expanded `inspectContractReadiness()` to verify bytecode at all three configured addresses, `MockUSDC.decimals() === 6`, and all three cross-contract bindings (`Escrow.token()`, `Escrow.resolver()`, `DisputeResolution.escrow()`).
   - Implemented `fetchLiveChainSnapshot()` reading latest block timestamp (`chainNow`), `balanceOf`, `allowance`, native ETH gas balance, up to 100 recent orders with milestones, `claimableOf`, and `getCase`.
   - Hardened `executeLiveAction()` for all 13 contract actions (`faucet`, `approve`, `createOrder`, `fund`, `cancelOrder`, `submit`, `approveMilestone`, `raiseDispute`, `refundOverdue`, `claimReviewTimeout`, `withdraw`, `addEvidence`, `rule`) with fresh signer, chain allowlist, Mainnet prohibition, and pre-flight on-chain state checks.
3. **Strict 6-Decimal Token Accounting & Role/Time Permissions**:
   - Pure `BigInt` parsing/formatting (`src/utils/format.js`, `src/utils/validation.js`) enforcing 6-decimal `mUSDC` precision, exact token approvals, `1..10` milestone bounds, `1s..365d` window bounds, 4-way distinct role validation, hash-only `bytes32` digests, and exact split-ruling sums.
   - Exact Solidity boundary logic (`src/utils/permissions.js`) for `< dueAt` vs `>= dueAt`, `< reviewEnd` vs `>= reviewEnd`, and `< switchAt` vs `>= switchAt` primary-to-backup arbitrator escalation, plus non-double-counted Dashboard metrics.
4. **Canonical 7-Page UI & Demo Mode v2**:
   - Migrated all 7 pages, `AppContext.jsx`, `WalletStatusCard.jsx`, `TokenBalanceCard.jsx`, `OrderTable.jsx`, `MilestoneCard.jsx`, and `ConfirmDialog.jsx` (with 3-contract confirmation context invalidation).
   - Implemented explicit 3-step funding stepper (`Create Order -> Approve Exact mUSDC -> Fund`) preserving partial success across cancellations.
   - Updated Demo Mode (`escrowflow_milestone_demo_v2`) with 4 simulated identities (`Employer`, `Freelancer`, `Primary Arbitrator`, `Backup Arbitrator`) and 6 seeded milestone orders covering every lifecycle path.
   - Updated `src/services/api.js` for the canonical `orders` + `milestones` backend projection with `AbortController` support.

---

## Phase 4 Verification Results

### 1. Automated Regression Suite (`bun test`)
- **Runtime:** Bun `1.4.5` (no Node.js installed; verified with `bun install --frozen-lockfile`)
- **Result:** **43 passed, 0 failed, 283 `expect()` assertions across 6 test files (`99ms`)**
  - `tests/wallet-provider.test.js` (5 tests) — EIP-6963 `io.metamask` priority, Brave Wallet exclusion, deduplication, legacy fallback, StrictMode-safe listener cleanup.
  - `tests/wallet-hardening.test.js` (13 tests) — Mainnet prohibition even when `VITE_CHAIN_ID=1`, unknown chain prohibition, 3-contract config/readiness checks, `wallet_switchEthereumChain`/`4902`, race-condition guards, 3-contract confirmation invalidation, signer drift rejection, Solidity custom error decoding, context-aware errors.
  - `tests/contract-and-sync-regressions.test.js` (8 tests) — 3-contract bytecode & cross-binding mismatch checks (`Escrow.token()`, `Escrow.resolver()`, `DisputeResolution.escrow()`, `MockUSDC.decimals()`), wrong-network transaction blocking, direct single-order lookup ID validation (`fetchSingleOnChainOrder`), account-switch guard between Create -> Approve -> Fund steps without duplicate order creation, failed backend sync HTTP 503 + safe retry without repeating on-chain transactions, and Demo v1/corrupted storage isolation.
  - `tests/milestone-validation.test.js` (9 tests) — 6-decimal `mUSDC` BigInt math, faucet limit, 4-way distinct roles, window bounds, `bytes32`/off-chain `keccak256` hashing, `1..10` milestone validation, split sum validation, `OrderCreated` receipt log filtering.
  - `tests/milestone-permissions.test.js` (5 tests) — Canonical enum parity, `switchAt` primary/backup boundary, `<` vs `>=` deadline/review boundaries, funding expiry/allowance gates, non-double-counted Dashboard metrics.
  - `tests/demo-milestone-workflow.test.js` (3 tests) — End-to-end Demo faucet, partial-success funding resume, submit/approve/withdraw, overdue refund, review timeout, duplicate evidence rejection, primary/backup split rulings, cancel order, backend projection normalization, and `AbortController` cancellation.

### 2. Production Build (`bun run build`) & Dependency Reproducibility Note
- **Result:** Passed (`vite v5.4.21`, 1,769 modules transformed, built in `899ms`).
- **Bundle Output:** `index.html` (`1.15 kB`), `index.css` (`29.01 kB`), `icons` (`18.55 kB`), `react` (`163.87 kB`), `index` (`216.16 kB`), `ethers` (`272.99 kB`).
- **Order Discovery & Direct Lookup:** Recent discovery is bounded to 100 orders to prevent unbounded RPC requests; Dashboard and Orders display explicit truncation notices when `totalOrdersCount > 100`, and any historical order can be retrieved directly by positive integer ID via `fetchSingleOnChainOrder` / Direct Order ID Lookup.
- **Lockfile Trade-Off:** Local Member 3 installs are pinned by `frontend/bun.lock`, while `.github/workflows/ci.yml` executes `npm install && npm run build` on Node 22 (resolving from `package.json` ranges without a fabricated `package-lock.json`).

### 3. Visible Browser Verification — Rio + `terminal-browser` (Demo Mode & UI)
- Verified Landing Page, Dashboard (`Locked: 1,900 mUSDC`, `Active: 3`, `Disputed: 2`, `Balance: 25,000 mUSDC`), MockUSDC Faucet (`25,000 -> 26,000 mUSDC`), Create Milestone Order (`Order #7` 3-step Create -> Exact Approve -> Fund), Freelancer Submit -> Employer Approve -> Freelancer Pull-Payment Withdraw (`250 mUSDC`), Primary Arbitrator 350/150 split ruling on Order #1 M2, Primary block & Backup Arbitrator 250/250 split ruling on Order #4 M1 (`Open Disputes: 0`, `Resolved Disputes: 3`), Orders table, Help & Guide, Demo Reset, and Live Mode isolation (`—` unavailable states, zero leaked Demo data, zero horizontal overflow).

### 4. Real Read-Only Ethereum Sepolia Verification — Isolated Brave + MetaMask
- **Network:** Ethereum Sepolia (`Chain ID 11155111`), **zero live financial write transactions executed**.
- Verified:
  - Non-prompting EIP-6963 MetaMask detection on page load (no unwanted popup; honest `—` balances while disconnected).
  - Manual user-approved connection hydrated cleanly with `Ready (3 Contracts & Bindings Verified)` across deployed `Escrow`, `DisputeResolution`, and `MockUSDC`.
  - Live on-chain reads: `mUSDC` balance, allowance, Sepolia ETH gas balance, and seeded **Order #1** (`Settled`, `1,000 mUSDC`, 3/3 milestones including Milestone #2's `350 / 150 mUSDC` closed dispute split).
  - Role enforcement: `0` unauthorized action controls displayed for an observer account.
  - Non-prompting reload persistence while connected, and explicit app-level Disconnect persistence across reload with zero stale balances retained.

---

## Remaining Dependencies / Not Yet Executed

The following end-to-end integration tests were intentionally **not executed** during Phase 4 and remain pending team coordination:

1. **Live On-Chain Write Transactions on Sepolia / Hardhat Local**: Faucet minting, `createOrder`, exact `approve`, `fund`, `submit`, `approveMilestone`, `raiseDispute`, `addEvidence`, `rule`, and `withdraw` require funded test accounts (Sepolia ETH gas) and explicit authorization for live write testing.
2. **Live Backend & PostgreSQL Synchronization**: End-to-end `GET /api/health`, `GET /api/orders`, and `POST /api/orders/:id/sync` verification requires a running Express backend and PostgreSQL database instance connected to the deployed Sepolia/Hardhat RPC.
