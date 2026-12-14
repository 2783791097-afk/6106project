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

## Phase 5 (5A + 5B): Controlled Live Ethereum Sepolia Transaction Verification

Executed live end-to-end transaction verification on **Ethereum Sepolia (`Chain ID 11155111`)** through the EscrowFlow frontend using 4 disposable MetaMask test accounts (`Employer`, `Freelancer`, `Primary Arbitrator`, `Backup Arbitrator`) with manual wallet approvals for every transaction.

- **Verified Contracts:**
  - `MockUSDC`: `0xe9be41b0a0AfE06C29f73a755987249D057E0cFa`
  - `Escrow`: `0xdc50f80954d13665898C1b1c988109eA438BA303`
  - `DisputeResolution`: `0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1`
- **Coverage Achieved:** **13 / 13 canonical write actions confirmed live on-chain (`28` confirmed receipts, `1` MetaMask rejection recovery test, `1` on-chain `DeadlinePassed` revert check)**:
  1. `MockUSDC.faucet`
  2. `MockUSDC.approve` (exact order allowance; never unlimited)
  3. `Escrow.createOrder`
  4. `Escrow.fund`
  5. `Escrow.cancelOrder`
  6. `Escrow.submit`
  7. `Escrow.approveMilestone`
  8. `Escrow.raiseDispute` (both Employer and Freelancer paths)
  9. `Escrow.refundOverdue`
  10. `Escrow.claimReviewTimeout`
  11. `Escrow.withdraw` (both Freelancer and Employer pull-payment withdrawals)
  12. `DisputeResolution.addEvidence`
  13. `DisputeResolution.rule` (both **Primary Arbitrator** before `switchAt` and **Backup Arbitrator** after `switchAt` escalation)

### Phase 5A — Happy Path, Rejection Recovery, Evidence & Primary Arbitrator Split (Order #2)

| Step | Action | Role | Block | Gas Used | Confirmed (UTC) | Sepolia Etherscan |
| --- | --- | --- | ---: | ---: | --- | --- |
| TX #1 | `MockUSDC.faucet(1000 mUSDC)` | Employer | `12334574` | `396,141` | `2026-12-14 07:50:24` | [`0x4c1553…c467cb`](https://sepolia.etherscan.io/tx/0x4c1553a74735ba13d05664b313ed68b8eb035d0e2444f1b62cd29a8c4cc467cb) |
| TX #2 | `Escrow.createOrder` (Order #2, 2 milestones, `600 mUSDC`) | Employer | `12334582` | `1,778,813` | `2026-12-14 07:52:24` | [`0x60f629…6bc2ae`](https://sepolia.etherscan.io/tx/0x60f6295bd256c5d953191b9b53236e50bd72c118d8b6aa8cd7bea56d296bc2ae) |
| Test #3A | `MockUSDC.approve(600 mUSDC)` — User Rejected in MetaMask | Employer | — | `0` | `2026-12-14 07:53:59` | Clean UI recovery; Order #2 preserved without duplication |
| TX #3B | `MockUSDC.approve(Escrow, 600 mUSDC)` | Employer | `12334597` | `128,255` | `2026-12-14 07:55:36` | [`0x1f2e6a…926d9f`](https://sepolia.etherscan.io/tx/0x1f2e6a5727a17026279d5c08f7e26c0b5627e8f15f40f61d2c52a247c8926d9f) |
| TX #4 | `Escrow.fund(2)` (`600 mUSDC` -> `Active`) | Employer | `12334606` | `816,892` | `2026-12-14 07:57:36` | [`0x6982f1…d293b8`](https://sepolia.etherscan.io/tx/0x6982f10760c1a6dfc6c0757a227fc84d08d9bdd6c10c1e044185c2aeb9d293b8) |
| TX #5 | `Escrow.submit(2, 0, deliveryHash)` (M1 `250 mUSDC`) | Freelancer | `12334647` | `491,514` | `2026-12-14 08:06:12` | [`0x57f132…7b7096`](https://sepolia.etherscan.io/tx/0x57f1329cd478d5e3276b1d5f58e7c7499bff277bcd1f69f47222bd68d47b7096) |
| TX #6 | `Escrow.submit(2, 1, deliveryHash)` (M2 `350 mUSDC`) | Freelancer | `12334658` | `448,520` | `2026-12-14 08:08:36` | [`0x498470…c957fc`](https://sepolia.etherscan.io/tx/0x498470632e60d7a6ac6ec6df8547bf79072d1b14aa6f417f895f9788e3c957fc) |
| TX #7 | `Escrow.approveMilestone(2, 0)` (`250 mUSDC`) | Employer | `12334670` | `565,346` | `2026-12-14 08:11:00` | [`0x5474b4…8e581c`](https://sepolia.etherscan.io/tx/0x5474b4b294c6e1ce1ee4bcee6878b3403457d14373bde84543dca0ede98e581c) |
| TX #8 | `Escrow.raiseDispute(2, 1, reasonHash)` | Employer | `12334673` | `1,370,604` | `2026-12-14 08:11:48` | [`0x14a874…5c3cb1b`](https://sepolia.etherscan.io/tx/0x14a874e5b4cba2e3a0f336dd7b0fbe74d803eeb5dd87e30ab196a7f425c3cb1b) |
| TX #9 | `DisputeResolution.addEvidence(2, 1, digest)` | Employer | `12334679` | `317,748` | `2026-12-14 08:13:24` | [`0x05713f…87a2f6`](https://sepolia.etherscan.io/tx/0x05713f7a1056d971b90642f676c8fbb2a6b4a85d445092a3090ad6ef0487a2f6) |
| TX #10 | `DisputeResolution.rule(2, 1, 200, 150)` | Primary Arb | `12334696` | `888,960` | `2026-12-14 08:16:48` | [`0x17b541…d9fcb5`](https://sepolia.etherscan.io/tx/0x17b541b5057fc428d0ab22bd3b55fcab7c4d9e274448d71e9321e57c81d9fcb5) |
| TX #11 | `Escrow.withdraw(2)` (`450 mUSDC`) | Freelancer | `12334703` | `366,869` | `2026-12-14 08:18:12` | [`0x39fd0f…48b4bf`](https://sepolia.etherscan.io/tx/0x39fd0f148df6fb24cbe4e2b7e04c4109916b7856ac24a95e526961584c48b4bf) |
| TX #12 | `Escrow.withdraw(2)` (`150 mUSDC`) | Employer | `12334710` | `363,116` | `2026-12-14 08:19:36` | [`0x584c9c…45e1bd`](https://sepolia.etherscan.io/tx/0x584c9c834dcbc0ee58dc88f4fd9cb55a4c725dc290efd9a7a4ae65689e45e1bd) |

### Phase 5B — Cancellation, Timeouts & Backup Arbitrator Escalation (Orders #3–#6)

| Step | Action | Role | Block | Gas Used | Confirmed (UTC) | Sepolia Etherscan |
| --- | --- | --- | ---: | ---: | --- | --- |
| TX #13 | `Escrow.createOrder` (Order #3, `10 mUSDC`, unfunded) | Employer | `12334762` | `1,551,998` | `2026-12-14 08:30:12` | [`0x10e4ad…5b3adfe`](https://sepolia.etherscan.io/tx/0x10e4ada64bedb39ca4814ecd0bd524905283da3cd8515c156eb90621b5b3adfe) |
| TX #14 | `Escrow.cancelOrder(3)` (`AwaitingFunding` -> `Cancelled`) | Employer | `12334766` | `311,252` | `2026-12-14 08:31:00` | [`0xd2da77…39f892`](https://sepolia.etherscan.io/tx/0xd2da77f73c7abf6eb0636f343f7e6a277c4459d07ed537f219b84ab1f939f892) |
| TX #15 | `Escrow.createOrder` (Order #4, `30 mUSDC`, `120s` review) | Employer | `12334774` | `2,005,520` | `2026-12-14 08:32:36` | [`0x905eee…75728ad`](https://sepolia.etherscan.io/tx/0x905eee7b7c0f84d3a2b36538fa4d89a378ac2ffe57682d9d8f27e1dba75728ad) |
| TX #16 | `MockUSDC.approve(Escrow, 30 mUSDC)` | Employer | `12334780` | `128,267` | `2026-12-14 08:33:48` | [`0x299029…3b4c64e`](https://sepolia.etherscan.io/tx/0x299029059c5ff4046cf222e038f46abdf99d6c1142b6eed09fd4458e23b4c64e) |
| TX #17 | `Escrow.fund(4)` (`30 mUSDC`) | Employer | `12334786` | `929,602` | `2026-12-14 08:35:00` | [`0x18c7fd…e5e722`](https://sepolia.etherscan.io/tx/0x18c7fd19094d49db301568e355287747de9331aeccb987d294db7d9c45e5e722) |
| TX #18 | `Escrow.submit(4, 1, deliveryHash)` (M2 `10 mUSDC`) | Freelancer | `12334796` | `448,532` | `2026-12-14 08:37:00` | [`0x8d8b54…7a3908`](https://sepolia.etherscan.io/tx/0x8d8b545347511123d5723a64e24742fa1f4081cf4aac9391ea49e93cef7a3908) |
| TX #19 | `Escrow.submit(4, 2, deliveryHash)` (M3 `10 mUSDC`) | Freelancer | `12334803` | `448,532` | `2026-12-14 08:38:24` | [`0x00b596…e97408`](https://sepolia.etherscan.io/tx/0x00b5963f736d152db8342f207ce2ebec3c71a8198684950f8acc6240d0e97408) |
| TX #20 | `Escrow.raiseDispute(4, 2)` after `120s` review expired | Freelancer | — | — | `2026-12-14 08:41:08` | On-chain revert verified (`DeadlinePassed`); UI recovered cleanly |
| TX #21 | `Escrow.claimReviewTimeout(4, 1)` (`10 mUSDC` -> `Settled`) | Freelancer | `12334829` | `565,332` | `2026-12-14 08:43:36` | [`0xbfb83e…50a61e`](https://sepolia.etherscan.io/tx/0xbfb83e5b6c02be6bdf8f3191e9d5ec02eb542833f067a19e3733283ef550a61e) |
| TX #22 | `Escrow.createOrder` (Order #5, `20 mUSDC`, `16:48` dueAt) | Employer | `12334843` | `1,778,753` | `2026-12-14 08:46:36` | [`0xe5380b…9ed4e5`](https://sepolia.etherscan.io/tx/0xe5380bd8bab39c56e0f7413fdd3df8a2beb7228c0c9db84495b24561e39ed4e5) |
| TX #23 | `MockUSDC.approve(Escrow, 20 mUSDC)` (reused for Order #6) | Employer | `12334849` | `128,255` | `2026-12-14 08:47:48` | [`0x04347e…c209a7`](https://sepolia.etherscan.io/tx/0x04347ed6ef49c4779041e8dec1ab656dc4757d6953fa818b2cf1ad206dc209a7) |
| TX #24 | `Escrow.createOrder` (Order #6, `20 mUSDC`, `600s` rev / `60s` arb) | Employer | `12334860` | `1,778,765` | `2026-12-14 08:50:12` | [`0xb09c9c…89edea`](https://sepolia.etherscan.io/tx/0xb09c9c0526dd7625b20338e06d2883c107530cac13d830f6ed2a02254a89edea) |
| TX #25 | `Escrow.fund(6)` (`20 mUSDC` -> `Active`) | Employer | `12334866` | `718,984` | `2026-12-14 08:51:24` | [`0x31fad7…d05731`](https://sepolia.etherscan.io/tx/0x31fad7f4e57845005d678d863a1ea349bc63fb439d9a8f41ad39947e4ad05731) |
| TX #26 | `Escrow.submit(6, 1, deliveryHash)` (M2 `10 mUSDC`) | Freelancer | `12334873` | `448,520` | `2026-12-14 08:52:48` | [`0xbe9e85…36cadf`](https://sepolia.etherscan.io/tx/0xbe9e85e529019444eb7c43ee17f04daf8fa8aa8bed14c771bb82c0abf136cadf) |
| TX #27 | `Escrow.raiseDispute(6, 1, reasonHash)` (`switchAt = +60s`) | Freelancer | `12334878` | `1,370,753` | `2026-12-14 08:53:48` | [`0xe0a5e8…a2e4b81`](https://sepolia.etherscan.io/tx/0xe0a5e87cd53b10309d96925e3bc4c607c8a10e96cd14de14d093e4c87a2e4b81) |
| TX #28 | `Escrow.refundOverdue(6, 0)` (`10 mUSDC` overdue refund) | Employer | `12334883` | `565,353` | `2026-12-14 08:54:48` | [`0xe38010…01c121e`](https://sepolia.etherscan.io/tx/0xe380109c74031baea85f3875d022346386de88620a7e49c8d7a01886601c121e) |
| TX #29 | `DisputeResolution.rule(6, 1, 6, 4)` (**Backup Arbitrator**) | Backup Arb | `12334889` | `886,938` | `2026-12-14 08:56:00` | [`0x07b84a…4302a5`](https://sepolia.etherscan.io/tx/0x07b84a9385db6bcca0688e2b6b54adbcb227f261128a8e869cc36d286a4302a5) |
| TX #30 | `Escrow.withdraw(6)` (`6 mUSDC`) | Freelancer | `12334895` | `376,869` | `2026-12-14 08:57:12` | [`0x6a652d…62832a`](https://sepolia.etherscan.io/tx/0x6a652d6bf63abc3a61e6170e52319d83094d46e6524d799ff364761ac162832a) |

### Phase 5 On-Chain Token Conservation Proof (6-Decimal `mUSDC`)
- **Total Minted (`MockUSDC.faucet`):** `1,000.000000 mUSDC`
- **Final Balances Verified On-Chain:**
  - Employer wallet: `500.0 mUSDC` (`allowance = 0.0 mUSDC`)
  - Freelancer wallet: `456.0 mUSDC` (`250 + 200` from Order #2 + `6` from Order #6)
  - Escrow contract: `44.0 mUSDC` = `20.0 mUSDC` (Order #4 active M0/M2) + `10.0 mUSDC` (Order #4 Freelancer claimable from `claimReviewTimeout`) + `14.0 mUSDC` (Order #6 Employer claimable: `10.0` `refundOverdue` + `4.0` Backup Arbitrator split)
- **Conservation Check:** `500.0 + 456.0 + 44.0 = 1,000.0 mUSDC` (zero discrepancy, zero rounding dust).
- **Order #2 Isolated Conservation (Phase 5A):** `Employer 550.0 + Freelancer 450.0 + Escrow 0.0 = 1,000.0 mUSDC`.

---

## Remaining Dependencies / Not Yet Executed

- **Live Express Backend & PostgreSQL Synchronization**: End-to-end `GET /api/health`, `GET /api/orders`, `GET /api/orders/:id`, and `POST /api/orders/:id/sync` verification remains pending a live deployed Render/Supabase backend URL (`docs/CLOUD_DEPLOYMENT.md` currently configures a placeholder `VITE_API_BASE_URL=https://api-placeholder.invalid`). Offline graceful degradation and HTTP 503 sync retry are verified.
- **Public Production URL**: Vercel preview deployment (`frontend/vercel.json`) is `Ready`; production custom/public access without SSO protection awaits final Render + Vercel wiring.
- **Completed Member 3 Repository Deliverables**: `docs/FRONTEND_UI_DIAGRAM.md`, `docs/FRONTEND_USER_MANUAL.md`, `docs/FRONTEND_TEST_REPORT.md`, and `docs/FRONTEND_DEVELOPMENT_LOG.md`.
