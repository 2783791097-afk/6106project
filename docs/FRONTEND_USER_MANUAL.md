# EscrowFlow — Frontend User Manual (Member 3)

**Course:** SC6106 — Enterprise Financial Decentralized Application  
**Application:** EscrowFlow — Decentralized Freelance Escrow Marketplace  
**Architecture:** Milestone-Based Escrow (`Escrow.sol`), ERC-20 `MockUSDC.sol` (6 decimals), and `DisputeResolution.sol`

> **Academic Testnet Prototype Disclaimer:** EscrowFlow is an academic prototype built for SC6106. **MockUSDC (`mUSDC`)** is a 6-decimal ERC-20 test token with **no real monetary value**. Native **Sepolia ETH** is used strictly for testnet gas fees. **Ethereum Mainnet (`Chain ID 1`) is strictly prohibited and blocked.** Never share your recovery phrase, seed phrase, or private keys with anyone or paste confidential secrets into the application.

---

## 1. Prerequisites & Supported Environment

### To Explore Demo Mode (No Wallet Required)
- Any modern desktop or mobile browser (Chrome, Brave, Firefox, Safari).
- No MetaMask extension, testnet ETH, RPC node, or backend server is required.

### To Use Live Mode on Ethereum Sepolia
1. **Browser & Wallet:** Chrome or Brave with the official **MetaMask** browser extension installed.
2. **Disposable Test Wallet:** Create disposable test accounts inside MetaMask strictly for testnet experimentation. Never use a wallet holding real funds.
3. **Network Selection:** In MetaMask, enable **Show test networks** and select **Ethereum Sepolia (`Chain ID 11155111`)** (or **Hardhat Local (`Chain ID 31337`)** for local contract development).
4. **Testnet Gas (`Sepolia ETH`):** Obtain free Sepolia ETH from a public Sepolia faucet so your test accounts can pay network gas fees.
5. **Brave Browser Users:** If using Brave, EscrowFlow uses EIP-6963 provider discovery to target **MetaMask (`io.metamask`)** explicitly and avoid Brave Wallet conflicts. For cleanest behavior, set Brave's default Ethereum wallet setting to *Extensions (no fallback)*.

---

## 2. Demo Mode vs. Live Sepolia Mode

| Capability | Demo Mode | Live Mode (Ethereum Sepolia / Hardhat) |
| --- | --- | --- |
| **Wallet Requirement** | None (4 simulated identities built in) | MetaMask extension required |
| **Data Storage** | Browser `localStorage` (`escrowflow_milestone_demo_v2`) | Ethereum Sepolia (`11155111`) or Hardhat Local (`31337`) smart contracts |
| **MockUSDC & Gas** | Simulated 6-decimal `mUSDC`; `0` gas | Real testnet `MockUSDC.sol` + Sepolia ETH gas fees |
| **Role Switching** | Instant sidebar identity switcher (`Employer`, `Freelancer`, `Primary Arbitrator`, `Backup Arbitrator`) | Switch active account inside MetaMask |
| **Backend Sync** | Disabled locally | Non-blocking `POST /api/orders/:id/sync` (with manual `Retry Sync` if offline) |
| **Reset** | **Reset Demo Data** restores 6 seed orders & balances | Permanent public blockchain transactions |

You can switch between **Demo Mode** and **Live Mode** at any time from the bottom of the left sidebar. Demo data never leaks into Live Mode, and Live failures never silently fall back to Demo Mode.

---

## 3. Getting Started: Connecting, Switching & Disconnecting MetaMask

1. **Connect Wallet:** Click **Connect Wallet** on the Landing Page or in the top navigation bar and approve the site connection request inside MetaMask.
2. **Verify Connection & Contracts:** Open **Overview (`/app/dashboard`)** and inspect the **Connection, Network & Contracts** card:
   - **Wallet:** Shows your shortened public address, one-click copy button, and Sepolia Etherscan link.
   - **Wallet Network vs. Expected Network:** Always displays MetaMask's actual active chain alongside the application's expected chain. If mismatched, click **Switch Network** in the warning banner.
   - **Contracts:** Confirms **`Ready (3 Contracts & Bindings Verified)`** after verifying deployed bytecode at `Escrow`, `DisputeResolution`, and `MockUSDC`, `6`-decimal token precision, and all three cross-contract links (`Escrow.token()`, `Escrow.resolver()`, `DisputeResolution.escrow()`).
   - **Financial Actions:** Remains **Disabled** until wallet, allowlisted network, and all 3 contracts pass verification.
3. **Switching Accounts:** Change accounts inside MetaMask; EscrowFlow automatically clears previous account state, reloads balances and orders, and updates role permissions.
4. **Disconnecting:** Click **Disconnect** in the top bar or Connection card. This clears your EscrowFlow session and persists across page reloads until you explicitly click **Connect Wallet** again. *(To revoke site permission completely, manage Connected Sites inside MetaMask.)*

---

## 4. Step-by-Step Operational Workflows

### 4.1 Mint MockUSDC (`mUSDC`) Test Tokens
1. Navigate to **Overview (`/app/dashboard`)**.
2. Locate the **Testnet Payment Token & Gas** card.
3. Enter a positive amount up to **`10,000 mUSDC`** (at most 6 decimal places) in **MockUSDC Test Faucet**.
4. Click **Mint Test mUSDC**, review the confirmation dialog, and approve the transaction in MetaMask.
5. Once confirmed, your **`mUSDC` Balance** updates automatically.

### 4.2 Create & Fund a Milestone Order (3 Explicit Steps)
1. Navigate to **Create Order (`/app/create`)**.
2. Enter the four role addresses (Employer is your connected wallet):
   - **Freelancer Wallet Address** (required; must differ from Employer)
   - **Primary Arbitrator Address** (required; distinct from Employer and Freelancer)
   - **Backup Arbitrator Address** (optional; leave blank for none, or provide a 4th distinct address)
3. Enter a **Project Terms Reference** (plain text hashed locally via `keccak256`, or a precomputed 66-character `0x…` `bytes32` digest). Only the 32-byte digest is stored on-chain—keep your off-chain contract document separately.
4. Set the **Review Window** and **Arbitration Window** (each between `1` second and `365` days; selectable in Days, Hours, or Seconds).
5. Configure **`1` to `10` Milestones**, each with a positive `mUSDC` amount and a strictly future delivery due date. The **Transaction Summary** computes the exact 6-decimal total using `BigInt`.
6. Execute the **3-Step Funding Sequence**:
   - **Step 1 — Create Order On-Chain:** Click **Step 1: Create Order**, review the modal summary, and confirm in MetaMask. No tokens move in Step 1; the order enters **`Awaiting Funding`**.
   - **Step 2 — Approve Exact `mUSDC`:** Click **Step 2: Approve `<total>` mUSDC**. EscrowFlow requests **only** the exact order deposit (never an unlimited allowance).
   - **Step 3 — Fund Escrow Deposit:** Click **Step 3: Fund Order `#<id>`**. This transfers `<total> mUSDC` into `Escrow.sol` and activates all milestones to **`Pending`**.
7. **Partial-Success Safety:** If Step 2 or Step 3 is rejected or interrupted, **Order `#<id>` is preserved** in `Awaiting Funding`. Resume funding directly on the **Resume Funding Sequence** card or on `/app/orders/<id>` without creating a duplicate order. If you switch MetaMask accounts after Step 1, Steps 2 & 3 disable with a warning until you switch back to the creating Employer account.

### 4.3 Cancel an Unfunded Order (Employer)
1. Open an order in **`Awaiting Funding`** status (`/app/orders/<id>`).
2. Click **Cancel Order** and confirm in MetaMask.
3. The order transitions to **`Cancelled`** permanently (only possible before `fund()` is called).

### 4.4 Submit Work Deliverable (Freelancer)
1. Switch MetaMask to the order's **Freelancer** address and open `/app/orders/<id>`.
2. On any **`Pending`** milestone whose due date (`dueAt`) has not passed, enter a deliverable reference (e.g., IPFS CID, commit hash, or raw `0x` `bytes32`) in **Submit Work Deliverable**.
3. Click **Submit Work** and confirm in MetaMask.
4. The milestone transitions to **`Submitted`** and begins the Employer's review countdown (`reviewEnd = block.timestamp + reviewWindow`).

### 4.5 Approve a Milestone (Employer)
1. Switch MetaMask to the **Employer** address and open `/app/orders/<id>`.
2. On a **`Submitted`** milestone before `reviewEnd`, click **Approve & Credit (`<amount>` mUSDC)** and confirm in MetaMask.
3. The milestone transitions to **`Settled`** and credits `<amount> mUSDC` to the Freelancer's pull-payment balance (`claimableOf`).

### 4.6 Timeout Protections (Overdue Refund & Review Timeout)
- **Overdue Refund (Employer):** If a **`Pending`** milestone passes its due date (`chainNow >= dueAt`) without submission, click **Refresh** to update chain time, then click **Refund Overdue (`<amount>` mUSDC)** to credit the refund to the Employer.
- **Review Timeout Claim (Freelancer):** If a **`Submitted`** milestone passes `reviewEnd` (`chainNow >= reviewEnd`) without Employer approval or dispute, click **Refresh**, then click **Claim Review Timeout (`<amount>` mUSDC)** to credit payment to the Freelancer.

### 4.7 Raise a Dispute & Submit Evidence (Employer or Freelancer)
1. On a **`Submitted`** milestone before `reviewEnd`, click **Raise Dispute**, enter a dispute reason reference (hashed locally to `bytes32`), and confirm in MetaMask. The milestone enters **`Disputed`** (`CaseStatus.Open`) and starts the arbitration window (`switchAt = block.timestamp + arbitrationWindow`).
2. While the case is **Open**, either Employer or Freelancer may submit unique evidence digests via **Add Evidence** on Order Details or **Disputes (`/app/disputes`)**. Submitting the exact same digest twice reverts with `DuplicateEvidence`.

### 4.8 Arbitrator Split Ruling (Primary & Backup Escalation)
1. Navigate to **Disputes (`/app/disputes`)** and switch MetaMask to the currently eligible arbitrator:
   - **Before `switchAt`** (or when no backup arbitrator was configured): Only the **Primary Arbitrator** sees ruling controls (`Primary Arbitrator Eligible`).
   - **At or after `switchAt`** (when a backup arbitrator was configured): Authority transfers exclusively to the **Backup Arbitrator** (`Backup Arbitrator Eligible Now`).
2. Enter the **To Freelancer (`mUSDC`)** and **To Employer (`mUSDC`)** shares (or choose `100% Freelancer`, `50 / 50 Split`, or `100% Employer`). Shares must sum **exactly** to the milestone amount.
3. Click **Finalize Split Ruling**, confirm the modal dialog, and sign in MetaMask. The dispute closes, credits both parties' claimable balances, and transitions the order to **`Settled`** once all milestones settle.

### 4.9 Withdraw Claimable Funds (Pull-Payment)
1. EscrowFlow uses pull-payment accounting—settled payments and refunds accrue in `claimableOf(orderId, account)` rather than pushing tokens automatically.
2. Whenever you have claimable credits, a green **Claimable Credits Ready to Withdraw** callout appears on **Overview (`/app/dashboard`)** and **Order Details (`/app/orders/<id>`)**.
3. Click **Withdraw `<amount>` mUSDC**, confirm in MetaMask, and verify the funds arrive in your wallet's `mUSDC` balance.

### 4.10 Finding Historical Orders Beyond 100 Orders
To keep RPC queries bounded, **Overview** and **My Orders** load up to the **100 most recent** on-chain orders and display a truncation notice if more exist. To inspect any older order directly, enter its positive integer ID in **Direct Order ID Lookup** on `/app/orders` or navigate directly to `/app/orders/<orderId>`.

---

## 5. Troubleshooting

| Symptom | Likely Cause | Resolution |
| --- | --- | --- |
| *"MetaMask is not available"* | Extension not installed, disabled, or Brave Wallet intercepting | Install/enable MetaMask; in Brave set default Ethereum wallet to Extensions (no fallback) and reload. |
| **Mainnet Detected — Prohibited** | MetaMask is connected to Ethereum Mainnet (`Chain ID 1`) | Click **Switch to Ethereum Sepolia** in the red banner (financial actions remain strictly locked on Mainnet). |
| **Network Mismatch** | MetaMask is on a different chain than `VITE_CHAIN_ID` | Click **Switch Network** in the warning banner or switch manually inside MetaMask. |
| **Contracts Not Configured / Binding Mismatch** | Missing or mismatched `VITE_ESCROW_ADDRESS`, `VITE_DISPUTE_ADDRESS`, or `VITE_TOKEN_ADDRESS` | Verify all 3 addresses in `frontend/.env` match the deployed contracts on the active chain, then click **Retry Verification**. |
| **Insufficient `mUSDC` Balance / Allowance** | Balance below deposit or Step 2 skipped | Mint test `mUSDC` on Dashboard and complete **Step 2: Approve** before **Step 3: Fund**. |
| **Transaction Rejected in MetaMask** | User declined MetaMask prompt (code `4001`) | Safe—no funds moved and no duplicate order was created. Retry whenever ready. |
| **Confirmed On-Chain, Backend Sync Failed** | Express backend or PostgreSQL indexer is offline | On-chain settlement is authoritative and complete. Click **Retry Sync** once the backend is running. |
| **Timeout / Backup Button Not Visible Yet** | Local page still shows previous block timestamp | Click **Refresh** on Order Details or Disputes to fetch the latest on-chain `block.timestamp`. |

---

## 6. Security & Privacy Reminders
- EscrowFlow will **never** ask for your seed phrase, mnemonic, private key, or MetaMask password.
- All on-chain wallet addresses, amounts, statuses, and `bytes32` digests are permanently public on the blockchain. Do not encode personally identifiable information or confidential business secrets into public references.
- Always double-check recipient contract address, network (`Sepolia`), and token amount inside MetaMask before clicking **Confirm**.
