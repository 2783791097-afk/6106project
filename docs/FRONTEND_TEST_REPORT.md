# EscrowFlow — Frontend Functional Self-Testing Report (Member 3)

**Course:** SC6106 — Enterprise Financial Decentralized Application  
**Author:** Member 3 — Frontend Architecture, UI/UX, MetaMask & Blockchain Integration  
**Repository Branch:** `feature/frontend`  
**Target Architecture:** Milestone Escrow (`Escrow.sol`), ERC-20 `MockUSDC.sol` (6 decimals), and `DisputeResolution.sol`  
**Local Runtime:** Bun `1.4.5` (Node.js not installed locally; CI verified on Node 22 + npm)

---

## 1. Executive Summary

The migrated modular **EscrowFlow** frontend underwent five independent verification layers covering unit/regression logic, production bundling & CI, visible graphical browser UI/responsiveness, MetaMask EIP-6963 wallet hardening, and **full 13 / 13 canonical smart contract write execution on live Ethereum Sepolia (`Chain ID 11155111`)**:

| Verification Layer | Tooling / Environment | Outcome | Key Metric |
| --- | --- | --- | --- |
| **1. Automated Unit & Regression Suite** | `bun test` (Bun `1.4.5`) | **PASSED** | **43 / 43 passed, 0 failed, 283 assertions** across 6 files |
| **2. Production Build & CI** | `bun run build`, GitHub Actions (Node 22), Vercel | **PASSED** | Vite build `874ms`; CI `verify` passed (`38s`); Vercel `Ready` |
| **3. Visible Browser UI & Demo E2E** | Rio + `terminal-browser` | **PASSED** | All 7 pages, Demo workflows, 0 horizontal overflow |
| **4. Wallet Security & Read-Only Sepolia** | Isolated Brave + MetaMask (`127.0.0.1:9222`) | **PASSED** | EIP-6963 `io.metamask`, 3-contract triad verified, reload & Disconnect persistence |
| **5. Live Sepolia End-to-End Write Matrix** | Isolated Brave + MetaMask (4 test accounts, Sepolia) | **PASSED** | **13 / 13 write actions**, **28 confirmed receipts**, exact `1,000 mUSDC` conservation |
| **6. Live Backend + PostgreSQL Sync** | Express (`:4000`) / Render | **NOT EXECUTED** | Local `:4000` offline; no live Render URL published yet (graceful offline degradation verified) |

---

## 2. Automated Unit & Regression Test Suite (`bun test`)

Executed via `bun install --frozen-lockfile && bun test` inside `frontend/` (`43 pass, 0 fail, 283 expect() calls` in `95ms`):

| Test File | Tests | Scope Verified |
| --- | ---: | --- |
| `tests/wallet-provider.test.js` | 5 | EIP-6963 `io.metamask` preference, Brave Wallet exclusion, late async announcement deduplication, legacy `window.ethereum.providers` fallback, StrictMode-safe `removeListener`/`off` cleanup. |
| `tests/wallet-hardening.test.js` | 13 | Mainnet (`1`) & unknown chain (`137`) prohibition even if `VITE_CHAIN_ID=1`, hex/BigInt chain ID parsing, non-prompting `eth_accounts`/`eth_chainId` hydration, explicit disconnect flag persistence, 3-contract env validation, `wallet_switchEthereumChain` & `4902` handling without inventing Sepolia RPCs, session-generation race guards, 3-contract confirmation context invalidation, signer drift blocking, Solidity custom revert decoding (`InvalidSplit`, `DuplicateEvidence`, `ERC20InsufficientAllowance`), and operation-specific 4001 messages. |
| `tests/contract-and-sync-regressions.test.js` | 8 | Mock EIP-1193 RPC verification of 3-contract bytecode & cross-binding mismatches (`Escrow.token()`, `Escrow.resolver()`, `DisputeResolution.escrow()`, `MockUSDC.decimals() !== 6`), wrong-network transaction blocking, `fetchSingleOnChainOrder` invalid ID rejection before RPC, account-switch blocking between Create -> Approve -> Fund without duplicate order creation, HTTP 503 backend sync failure + safe retry without repeating on-chain txs, and Demo v1/corrupted storage isolation. |
| `tests/milestone-validation.test.js` | 9 | Pure `BigInt` 6-decimal `mUSDC` parsing/formatting (`0.1 + 0.2 === 0.3`), rejection of `>6` decimals/negatives/malformed numbers, `10,000 mUSDC` faucet cap, gas ETH formatting, 4-way distinct role validation with optional `ZeroAddress` backup, `1s..365d` window bounds, raw `bytes32` vs. local `keccak256` hashing, `1..10` milestone bounds & future `dueAt`, exact split allocation sum, and `OrderCreated` log filtering strictly from the configured Escrow address. |
| `tests/milestone-permissions.test.js` | 5 | Canonical Solidity enum parity (`OrderStatus 0..3`, `MilestoneStatus 0..4`, `CaseStatus 0..2`), exact `switchAt` primary/backup arbitrator handover boundary, `<` vs. `>=` deadline/review boundaries (`submit`, `refundOverdue`, `approveMilestone`, `raiseDispute`, `claimReviewTimeout`), funding expiry/allowance/cancel/withdraw gates, and non-double-counted Dashboard metrics. |
| `tests/demo-milestone-workflow.test.js` | 3 | Full local Demo Mode v2 lifecycle (`faucet`, partial-funding resume, `approve`, `fund`, `submit`, `approveMilestone`, `withdraw`, `refundOverdue`, `claimReviewTimeout`, `addEvidence` + `DuplicateEvidence` revert, Primary & Backup split `rule`, `cancelOrder`), canonical PostgreSQL `orders + milestones` projection normalization (`normalizeProjectedOrder`), and `AbortController` cancellation. |

---

## 3. Production Build, GitHub CI & Vercel Preview Verification

- **Local Bun Production Build (`bun run build`):** Passed (`vite v5.4.21`, 1,769 modules transformed, `874ms`):
  - `dist/index.html` (`1.15 kB`), `index.css` (`29.01 kB`), `icons` (`18.55 kB`), `react` (`163.87 kB`), `index` (`216.16 kB`), `ethers` (`272.99 kB`).
- **GitHub Actions CI (`Build, contract tests and system QA` on Node 22 + npm):**
  - Run `49249625896` (commit `cd7ac827c43237a16aacac2adde75d500c1c5ebb`): **PASSED (`38s`)** — verified `contracts` (`npm install && npm test`), `frontend` (`npm install && npm run build`), and `backend` (`npm install && node --check src/server.js`).
- **Vercel Preview Deployment:**
  - Status check on PR #3: **`Ready` (`SUCCESS`)** at `https://6106project-git-feature-frontend-6107.vercel.app`.
  - Direct read-only HTTP check returned `HTTP/2 302` redirecting to Vercel SSO (`vercel.com/sso-api`) because Vercel Deployment Protection is enabled on preview builds.

---

## 4. Visible Graphical Browser & MetaMask Hardening Verification

### A. Rio + `terminal-browser` (UI, Demo Workflows & Responsive Layout)
- Verified all 7 routes (`/`, `/app/dashboard`, `/app/orders`, `/app/create`, `/app/orders/:orderId`, `/app/disputes`, `/app/help`) with `overflowX: false` and zero console errors on fresh loads.
- Verified Demo Dashboard KPI accuracy (`Locked: 1,900 mUSDC`, `Active: 3`, `Disputed: 2`, `Balance: 25,000 mUSDC`), MockUSDC Faucet (`25,000 -> 26,000 mUSDC`), 3-step Create -> Exact Approve -> Fund (`Order #7`), Account-Switch Resume Guard (`mismatchBanner: true`, Steps 2 & 3 disabled), Direct Order ID Lookup (`1 -> /app/orders/1`), Submit -> Approve -> Pull-Payment Withdraw (`250 mUSDC`), Primary Arbitrator 350/150 ruling & Primary block / Backup Arbitrator 250/250 ruling (`Open Disputes: 0`, `Resolved Disputes: 3`), Demo Reset, and Live Mode isolation (`—` unavailable states, zero leaked Demo metrics).

### B. Isolated Brave + MetaMask Hardening (Read-Only & Event Lifecycle)
- Verified non-prompting EIP-6963 `io.metamask` detection on load (zero unwanted popups; Brave Wallet excluded).
- Verified live `accountsChanged` transitions across Employer, Freelancer, Primary Arbitrator, and Backup Arbitrator without stale signer permissions.
- Verified non-prompting page reload hydration while connected, and explicit app-level **Disconnect** persistence across reload with balances reset cleanly to `—`.
- Verified observer role enforcement on seeded live Sepolia **Order #1** (`0` unauthorized action controls rendered).

---

## 5. Phase 5 Live Ethereum Sepolia End-to-End Verification Matrix

Executed on **Ethereum Sepolia (`Chain ID 11155111`)** against the team's canonical deployed contracts using 4 disposable test accounts with manual MetaMask approval for every transaction:

- **Contracts:** `MockUSDC` (`0xe9be41b0a0AfE06C29f73a755987249D057E0cFa`), `Escrow` (`0xdc50f80954d13665898C1b1c988109eA438BA303`), `DisputeResolution` (`0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1`).
- **Test Roles:**
  - Account 1 (Employer): `0x598DA9042Cb6CA75647Bf935293042101699b129`
  - Account 2 (Freelancer): `0x9bd72C5fAFDB72c3DB43aEdb70e6893a22B44312`
  - Account 3 (Primary Arbitrator): `0x36Fc1B37EBeF8a8a18848B23856EE9Ec3769F256`
  - Account 4 (Backup Arbitrator): `0x9C943EE67472F674A04B083aFEb261220297918A`

### Complete Transaction Record (28 Confirmed On-Chain Receipts + 2 Negative Path Checks = 13/13 Functions)

| Step | Function / Scenario | Role | Block | Gas Used | Confirmed (UTC) | Status / Sepolia Etherscan |
| --- | --- | --- | ---: | ---: | --- | --- |
| TX #1 | `MockUSDC.faucet(1000 mUSDC)` | Employer | `12334574` | `396,141` | `2026-12-14 07:50:24` | Confirmed — [`0x4c1553…c467cb`](https://sepolia.etherscan.io/tx/0x4c1553a74735ba13d05664b313ed68b8eb035d0e2444f1b62cd29a8c4cc467cb) |
| TX #2 | `Escrow.createOrder` (Order #2, `600 mUSDC`) | Employer | `12334582` | `1,778,813` | `2026-12-14 07:52:24` | Confirmed — [`0x60f629…6bc2ae`](https://sepolia.etherscan.io/tx/0x60f6295bd256c5d953191b9b53236e50bd72c118d8b6aa8cd7bea56d296bc2ae) |
| Test #3A | `MockUSDC.approve(600 mUSDC)` — Rejected | Employer | — | `0` | `2026-12-14 07:53:59` | Passed (4001 handled; Order #2 preserved without duplicate) |
| TX #3B | `MockUSDC.approve(Escrow, 600 mUSDC)` | Employer | `12334597` | `128,255` | `2026-12-14 07:55:36` | Confirmed — [`0x1f2e6a…926d9f`](https://sepolia.etherscan.io/tx/0x1f2e6a5727a17026279d5c08f7e26c0b5627e8f15f40f61d2c52a247c8926d9f) |
| TX #4 | `Escrow.fund(2)` (`600 mUSDC`) | Employer | `12334606` | `816,892` | `2026-12-14 07:57:36` | Confirmed — [`0x6982f1…d293b8`](https://sepolia.etherscan.io/tx/0x6982f10760c1a6dfc6c0757a227fc84d08d9bdd6c10c1e044185c2aeb9d293b8) |
| TX #5 | `Escrow.submit(2, 0, deliveryHash)` | Freelancer | `12334647` | `491,514` | `2026-12-14 08:06:12` | Confirmed — [`0x57f132…7b7096`](https://sepolia.etherscan.io/tx/0x57f1329cd478d5e3276b1d5f58e7c7499bff277bcd1f69f47222bd68d47b7096) |
| TX #6 | `Escrow.submit(2, 1, deliveryHash)` | Freelancer | `12334658` | `448,520` | `2026-12-14 08:08:36` | Confirmed — [`0x498470…c957fc`](https://sepolia.etherscan.io/tx/0x498470632e60d7a6ac6ec6df8547bf79072d1b14aa6f417f895f9788e3c957fc) |
| TX #7 | `Escrow.approveMilestone(2, 0)` (`250 mUSDC`) | Employer | `12334670` | `565,346` | `2026-12-14 08:11:00` | Confirmed — [`0x5474b4…8e581c`](https://sepolia.etherscan.io/tx/0x5474b4b294c6e1ce1ee4bcee6878b3403457d14373bde84543dca0ede98e581c) |
| TX #8 | `Escrow.raiseDispute(2, 1, reasonHash)` | Employer | `12334673` | `1,370,604` | `2026-12-14 08:11:48` | Confirmed — [`0x14a874…5c3cb1b`](https://sepolia.etherscan.io/tx/0x14a874e5b4cba2e3a0f336dd7b0fbe74d803eeb5dd87e30ab196a7f425c3cb1b) |
| TX #9 | `DisputeResolution.addEvidence(2, 1, digest)` | Employer | `12334679` | `317,748` | `2026-12-14 08:13:24` | Confirmed — [`0x05713f…87a2f6`](https://sepolia.etherscan.io/tx/0x05713f7a1056d971b90642f676c8fbb2a6b4a85d445092a3090ad6ef0487a2f6) |
| TX #10 | `DisputeResolution.rule(2, 1, 200, 150)` | Primary Arb | `12334696` | `888,960` | `2026-12-14 08:16:48` | Confirmed — [`0x17b541…d9fcb5`](https://sepolia.etherscan.io/tx/0x17b541b5057fc428d0ab22bd3b55fcab7c4d9e274448d71e9321e57c81d9fcb5) |
| TX #11 | `Escrow.withdraw(2)` (`450 mUSDC`) | Freelancer | `12334703` | `366,869` | `2026-12-14 08:18:12` | Confirmed — [`0x39fd0f…48b4bf`](https://sepolia.etherscan.io/tx/0x39fd0f148df6fb24cbe4e2b7e04c4109916b7856ac24a95e526961584c48b4bf) |
| TX #12 | `Escrow.withdraw(2)` (`150 mUSDC`) | Employer | `12334710` | `363,116` | `2026-12-14 08:19:36` | Confirmed — [`0x584c9c…45e1bd`](https://sepolia.etherscan.io/tx/0x584c9c834dcbc0ee58dc88f4fd9cb55a4c725dc290efd9a7a4ae65689e45e1bd) |
| TX #13 | `Escrow.createOrder` (Order #3, `10 mUSDC`) | Employer | `12334762` | `1,551,998` | `2026-12-14 08:30:12` | Confirmed — [`0x10e4ad…5b3adfe`](https://sepolia.etherscan.io/tx/0x10e4ada64bedb39ca4814ecd0bd524905283da3cd8515c156eb90621b5b3adfe) |
| TX #14 | `Escrow.cancelOrder(3)` | Employer | `12334766` | `311,252` | `2026-12-14 08:31:00` | Confirmed — [`0xd2da77…39f892`](https://sepolia.etherscan.io/tx/0xd2da77f73c7abf6eb0636f343f7e6a277c4459d07ed537f219b84ab1f939f892) |
| TX #15 | `Escrow.createOrder` (Order #4, `30 mUSDC`) | Employer | `12334774` | `2,005,520` | `2026-12-14 08:32:36` | Confirmed — [`0x905eee…75728ad`](https://sepolia.etherscan.io/tx/0x905eee7b7c0f84d3a2b36538fa4d89a378ac2ffe57682d9d8f27e1dba75728ad) |
| TX #16 | `MockUSDC.approve(Escrow, 30 mUSDC)` | Employer | `12334780` | `128,267` | `2026-12-14 08:33:48` | Confirmed — [`0x299029…3b4c64e`](https://sepolia.etherscan.io/tx/0x299029059c5ff4046cf222e038f46abdf99d6c1142b6eed09fd4458e23b4c64e) |
| TX #17 | `Escrow.fund(4)` (`30 mUSDC`) | Employer | `12334786` | `929,602` | `2026-12-14 08:35:00` | Confirmed — [`0x18c7fd…e5e722`](https://sepolia.etherscan.io/tx/0x18c7fd19094d49db301568e355287747de9331aeccb987d294db7d9c45e5e722) |
| TX #18 | `Escrow.submit(4, 1, deliveryHash)` | Freelancer | `12334796` | `448,532` | `2026-12-14 08:37:00` | Confirmed — [`0x8d8b54…7a3908`](https://sepolia.etherscan.io/tx/0x8d8b545347511123d5723a64e24742fa1f4081cf4aac9391ea49e93cef7a3908) |
| TX #19 | `Escrow.submit(4, 2, deliveryHash)` | Freelancer | `12334803` | `448,532` | `2026-12-14 08:38:24` | Confirmed — [`0x00b596…e97408`](https://sepolia.etherscan.io/tx/0x00b5963f736d152db8342f207ce2ebec3c71a8198684950f8acc6240d0e97408) |
| TX #20 | `Escrow.raiseDispute(4, 2)` past `reviewEnd` | Freelancer | — | — | `2026-12-14 08:41:08` | Verified on-chain `DeadlinePassed` revert; UI recovered |
| TX #21 | `Escrow.claimReviewTimeout(4, 1)` (`10 mUSDC`) | Freelancer | `12334829` | `565,332` | `2026-12-14 08:43:36` | Confirmed — [`0xbfb83e…50a61e`](https://sepolia.etherscan.io/tx/0xbfb83e5b6c02be6bdf8f3191e9d5ec02eb542833f067a19e3733283ef550a61e) |
| TX #22 | `Escrow.createOrder` (Order #5, `20 mUSDC`) | Employer | `12334843` | `1,778,753` | `2026-12-14 08:46:36` | Confirmed — [`0xe5380b…9ed4e5`](https://sepolia.etherscan.io/tx/0xe5380bd8bab39c56e0f7413fdd3df8a2beb7228c0c9db84495b24561e39ed4e5) |
| TX #23 | `MockUSDC.approve(Escrow, 20 mUSDC)` | Employer | `12334849` | `128,255` | `2026-12-14 08:47:48` | Confirmed — [`0x04347e…c209a7`](https://sepolia.etherscan.io/tx/0x04347ed6ef49c4779041e8dec1ab656dc4757d6953fa818b2cf1ad206dc209a7) |
| TX #24 | `Escrow.createOrder` (Order #6, `20 mUSDC`) | Employer | `12334860` | `1,778,765` | `2026-12-14 08:50:12` | Confirmed — [`0xb09c9c…89edea`](https://sepolia.etherscan.io/tx/0xb09c9c0526dd7625b20338e06d2883c107530cac13d830f6ed2a02254a89edea) |
| TX #25 | `Escrow.fund(6)` (`20 mUSDC`) | Employer | `12334866` | `718,984` | `2026-12-14 08:51:24` | Confirmed — [`0x31fad7…d05731`](https://sepolia.etherscan.io/tx/0x31fad7f4e57845005d678d863a1ea349bc63fb439d9a8f41ad39947e4ad05731) |
| TX #26 | `Escrow.submit(6, 1, deliveryHash)` | Freelancer | `12334873` | `448,520` | `2026-12-14 08:52:48` | Confirmed — [`0xbe9e85…36cadf`](https://sepolia.etherscan.io/tx/0xbe9e85e529019444eb7c43ee17f04daf8fa8aa8bed14c771bb82c0abf136cadf) |
| TX #27 | `Escrow.raiseDispute(6, 1, reasonHash)` | Freelancer | `12334878` | `1,370,753` | `2026-12-14 08:53:48` | Confirmed — [`0xe0a5e8…a2e4b81`](https://sepolia.etherscan.io/tx/0xe0a5e87cd53b10309d96925e3bc4c607c8a10e96cd14de14d093e4c87a2e4b81) |
| TX #28 | `Escrow.refundOverdue(6, 0)` (`10 mUSDC`) | Employer | `12334883` | `565,353` | `2026-12-14 08:54:48` | Confirmed — [`0xe38010…01c121e`](https://sepolia.etherscan.io/tx/0xe380109c74031baea85f3875d022346386de88620a7e49c8d7a01886601c121e) |
| TX #29 | `DisputeResolution.rule(6, 1, 6, 4)` (**Backup Arb**) | Backup Arb | `12334889` | `886,938` | `2026-12-14 08:56:00` | Confirmed — [`0x07b84a…4302a5`](https://sepolia.etherscan.io/tx/0x07b84a9385db6bcca0688e2b6b54adbcb227f261128a8e869cc36d286a4302a5) |
| TX #30 | `Escrow.withdraw(6)` (`6 mUSDC`) | Freelancer | `12334895` | `376,869` | `2026-12-14 08:57:12` | Confirmed — [`0x6a652d…62832a`](https://sepolia.etherscan.io/tx/0x6a652d6bf63abc3a61e6170e52319d83094d46e6524d799ff364761ac162832a) |

### Exact 6-Decimal `MockUSDC` Conservation Proof
- **Total Minted (`MockUSDC.faucet`):** `1,000.000000 mUSDC`
- **Final On-Chain Distribution:**
  - Employer wallet: **`500.0 mUSDC`** (`allowance = 0.0 mUSDC`)
  - Freelancer wallet: **`456.0 mUSDC`** (`250 + 200` from Order #2 + `6` from Order #6)
  - Escrow contract: **`44.0 mUSDC`** = `20.0 mUSDC` (Order #4 active M0/M2) + `10.0 mUSDC` (Order #4 Freelancer claimable) + `14.0 mUSDC` (Order #6 Employer claimable: `10.0` `refundOverdue` + `4.0` Backup Arbitrator split)
- **Conservation Check:** `500.0 + 456.0 + 44.0 = 1,000.0 mUSDC` (zero discrepancy, zero rounding dust).
- **Order #2 Isolated Settlement (Phase 5A):** `550.0 Employer + 450.0 Freelancer + 0.0 Escrow = 1,000.0 mUSDC`.

---

## 6. Honest Scope & Limitations

1. **Live Express Backend + PostgreSQL Synchronization (Pending):** No local backend/PostgreSQL service was running on `127.0.0.1:4000` and no live deployed Render backend URL is published in the repository (`docs/CLOUD_DEPLOYMENT.md` currently uses a placeholder `VITE_API_BASE_URL=https://api-placeholder.invalid`). Accordingly, live end-to-end `POST /api/orders/:id/sync` verification against PostgreSQL has not been executed from the browser yet. Graceful offline degradation (on-chain confirmation preserved, `Retry Sync` CTA displayed, and automated HTTP 503 retry tests) is fully verified.
2. **Vercel Preview SSO Protection:** The PR #3 Vercel preview deployment built cleanly (`Ready`), but returns `HTTP/2 302` to Vercel SSO authentication when accessed unauthenticated.
3. **Academic Prototype Boundaries:** EscrowFlow uses a testnet ERC-20 (`MockUSDC`) and order-designated primary/backup arbitrators; it is not audited for production custody or Ethereum Mainnet use.
