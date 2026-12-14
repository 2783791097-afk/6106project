# EscrowFlow — Frontend UI Architecture & Interaction Diagrams (Member 3)

**Course:** SC6106 — Enterprise Financial Decentralized Application  
**Module:** Frontend Application (`frontend/`)  
**Target Architecture:** Milestone-Based Escrow (`Escrow.sol`), ERC-20 `MockUSDC.sol` (6 decimals), and `DisputeResolution.sol` (Primary & Backup Arbitrators)

This document presents the actual UI navigation, modular React architecture, decoupled wallet/contract state machine, multi-step transaction lifecycle, and role-based action matrix implemented in `frontend/src/`.

---

## 1. Application Sitemap & Route Navigation

EscrowFlow separates its public entry experience (`PublicLayout`) from the authenticated sidebar workspace (`AppLayout`) using React Router 6 client-side navigation (`frontend/src/App.jsx`).

```mermaid
flowchart TD
    Root["/ — LandingPage (PublicLayout)"]
    Root -->|"Try Demo (No Wallet)"| Dash
    Root -->|"Connect Wallet (MetaMask)"| Dash
    Root -->|"Help & Guide Link"| Help

    subgraph Workspace["Authenticated Workspace (/app — AppLayout: Sidebar + Topbar)"]
        Dash["/app/dashboard — DashboardPage"]
        Orders["/app/orders — OrdersPage"]
        Create["/app/create — CreateOrderPage"]
        Details["/app/orders/:orderId — OrderDetailsPage"]
        Disputes["/app/disputes — DisputesPage"]
        Help["/app/help — HelpPage"]
    end

    Dash -->|"Create Order CTA"| Create
    Dash -->|"View All / Order Row / Withdraw CTA"| Orders
    Dash -->|"Direct Order Link"| Details
    Orders -->|"Row Click or Direct Order ID Lookup"| Details
    Create -->|"Step 3: Fund Confirmed"| Details
    Details -->|"Back to Orders"| Orders
    Disputes -->|"Open Order Link"| Details
    Help -->|"Back to Overview"| Dash
```

---

## 2. Modular React Component, Context & Service Architecture

The frontend replaces the original monolithic component with a layered separation between pages, reusable UI components, centralized state (`AppContext`), pure domain utilities (`format`, `validation`, `permissions`, `walletSession`), and external I/O services (`walletProvider`, `blockchain`, `api`, `demo`).

```mermaid
flowchart LR
    subgraph Pages["Pages (src/pages/)"]
        P1["LandingPage"]
        P2["DashboardPage"]
        P3["OrdersPage"]
        P4["CreateOrderPage"]
        P5["OrderDetailsPage"]
        P6["DisputesPage"]
        P7["HelpPage"]
    end

    subgraph Components["Reusable Components (src/components/)"]
        C1["AppLayout & PublicLayout"]
        C2["WalletStatusCard & TokenBalanceCard"]
        C3["OrderTable & MilestoneCard"]
        C4["ConfirmDialog & TransactionFeedback"]
        C5["AddressDisplay, StatusBadge, DemoIdentitySwitcher"]
    end

    subgraph State["Centralized State & Hook"]
        Hook["useEscrowApp()"]
        Ctx["AppContext (src/context/AppContext.jsx)"]
    end

    subgraph Utils["Pure Utilities (src/utils/)"]
        U1["format.js (6-dec BigInt mUSDC & gas ETH)"]
        U2["validation.js (Roles, 1-10 Milestones, Split Sum)"]
        U3["permissions.js (dueAt, reviewEnd, switchAt)"]
        U4["walletSession.js (Session Gen & Dialog Binding)"]
    end

    subgraph Services["Service Adapters (src/services/)"]
        S1["walletProvider.js (EIP-6963 io.metamask)"]
        S2["blockchain.js (ethers.js 6, 3-Contract Triad)"]
        S3["api.js (Express /api/orders & AbortController)"]
        S4["demo.js (Local v2 Sandbox, 4 Roles)"]
    end

    subgraph External["External Dependencies"]
        MM["MetaMask EIP-1193 Provider"]
        Chain["Sepolia / Hardhat RPC (Escrow, DisputeResolution, MockUSDC)"]
        BE["Express Backend + PostgreSQL Projection"]
        LS["Browser localStorage / sessionStorage"]
    end

    Pages --> Components
    Pages --> Hook
    Components --> Hook
    Hook --> Ctx
    Ctx --> Utils
    Ctx --> Services
    S1 --> MM
    S2 --> MM
    S2 --> Chain
    S3 --> BE
    S4 --> LS
```

---

## 3. Decoupled Wallet, Network, 3-Contract & Backend Readiness State Machine

Wallet authorization is strictly decoupled from network compatibility, 3-contract deployment/binding checks, and off-chain backend availability. A connected MetaMask account remains visible even when the network mismatches, contracts are unconfigured, or the backend indexer is offline.

```mermaid
stateDiagram-v2
    [*] --> ProviderDiscovery: "EIP-6963 announceProvider / legacy fallback"
    ProviderDiscovery --> NoMetaMask: "MetaMask absent (Brave Wallet excluded)"
    ProviderDiscovery --> Disconnected: "MetaMask detected (eth_accounts = [] or Disconnect flag set)"
    ProviderDiscovery --> WalletConnected: "eth_accounts hydrated without popup"
    Disconnected --> Connecting: "User clicks Connect Wallet (eth_requestAccounts)"
    Connecting --> Disconnected: "User rejects (code 4001) or error"
    Connecting --> WalletConnected: "Account authorized"

    state WalletConnected {
        [*] --> NetworkCheck
        NetworkCheck --> MainnetBlocked: "chainId == 1 (Mainnet prohibited)"
        NetworkCheck --> WrongNetwork: "chainId != VITE_CHAIN_ID (Switch Network CTA)"
        NetworkCheck --> ContractVerification: "Allowlisted chain (31337 or 11155111) matches"

        ContractVerification --> ConfigMissing: "Missing or invalid env addresses"
        ContractVerification --> BytecodeMissing: "Any of 3 contracts has 0x bytecode"
        ContractVerification --> BindingMismatch: "decimals != 6 or Escrow/Dispute/Token link mismatch"
        ContractVerification --> ContractsReady: "3 bytecodes + 6 decimals + 3 cross-bindings verified"

        ContractsReady --> LiveSnapshotLoaded: "Fetch mUSDC balance, allowance, gas ETH, recent <=100 orders"
    }

    WalletConnected --> Disconnected: "App Disconnect (persists) or accountsChanged([])"
    MainnetBlocked --> NetworkCheck: "chainChanged event"
    WrongNetwork --> NetworkCheck: "wallet_switchEthereumChain + chainChanged"
```

---

## 4. Multi-Step Transaction Lifecycle & Partial-Success Recovery Flow

Order creation and funding execute as three explicit transactions (`Create -> Exact Approve -> Fund`) to prevent unlimited ERC-20 allowances and avoid duplicate order creation when Step 2 or Step 3 is rejected or interrupted. On-chain confirmation is kept independent of off-chain backend synchronization.

```mermaid
sequenceDiagram
    actor Employer
    participant UI as "CreateOrderPage & ConfirmDialog"
    participant Ctx as "AppContext (Session Guard)"
    participant MM as "MetaMask (EIP-1193)"
    participant Chain as "MockUSDC & Escrow.sol"
    participant API as "Express Backend (/api/orders/:id/sync)"

    Employer->>UI: "Configure 1-10 milestones & click Step 1: Create Order"
    UI->>Ctx: "Validate confirmationContext (account, chain, 3 contract addrs, sessionGen)"
    Ctx->>MM: "Escrow.createOrder(OrderInput)"
    MM-->>Chain: "Broadcast & mine OrderCreated(orderId)"
    Chain-->>Ctx: "Receipt confirmed -> parse OrderCreated from expected Escrow address"
    Ctx->>API: "POST /api/orders/:id/sync (non-blocking)"
    alt "Backend Online"
        API-->>Ctx: "HTTP 200 (TX_STATE.COMPLETED)"
    else "Backend Offline / 5xx"
        API-->>Ctx: "Sync failed -> TX_STATE.CONFIRMED_ON_CHAIN + Retry Sync CTA"
    end
    Ctx-->>UI: "Transition to Resume Funding Sequence for created orderId"

    Employer->>UI: "Click Step 2: Approve Exact mUSDC"
    UI->>MM: "MockUSDC.approve(Escrow, exactTotal)"
    alt "User Rejects in MetaMask (4001)"
        MM-->>UI: "TX_STATE.USER_REJECTED — Order # preserved; no duplicate order created"
    else "User Confirms"
        MM-->>Chain: "Allowance set to exactTotal"
        Chain-->>UI: "Unlock Step 3: Fund Order"
    end

    Employer->>UI: "Click Step 3: Fund Order"
    UI->>MM: "Escrow.fund(orderId)"
    MM-->>Chain: "safeTransferFrom(exactTotal) -> Order Active, Milestones Pending"
    Chain-->>UI: "Navigate to /app/orders/:orderId"
```

---

## 5. Milestone & Dispute UI Role-Action Matrix

All write controls on `OrderDetailsPage` and `DisputesPage` are strictly gated by on-chain role bindings and the latest blockchain timestamp (`chainNow`), mirroring `Escrow.sol` and `DisputeResolution.sol`.

```mermaid
flowchart TD
    OrderState["Order & Milestone State + Chain Time (chainNow)"]

    OrderState --> S0["Order: AwaitingFunding"]
    S0 -->|"Employer + allowance < total + now < min(dueAt)"| A1["Approve Exact mUSDC"]
    S0 -->|"Employer + allowance >= total + bal >= total + now < min(dueAt)"| A2["Fund Order -> Active"]
    S0 -->|"Employer"| A3["Cancel Order -> Cancelled"]

    OrderState --> S1["Milestone: Pending (Order Active)"]
    S1 -->|"Freelancer + now < dueAt"| A4["Submit Delivery Hash -> Submitted"]
    S1 -->|"Employer + now >= dueAt"| A5["Refund Overdue -> Settled (Employer credit)"]

    OrderState --> S2["Milestone: Submitted (Order Active)"]
    S2 -->|"Employer + now < reviewEnd"| A6["Approve Milestone -> Settled (Freelancer credit)"]
    S2 -->|"Employer or Freelancer + now < reviewEnd"| A7["Raise Dispute -> Disputed (Case Open)"]
    S2 -->|"Freelancer + now >= reviewEnd"| A8["Claim Review Timeout -> Settled (Freelancer credit)"]

    OrderState --> S3["Milestone: Disputed (Case Open)"]
    S3 -->|"Employer or Freelancer"| A9["Add Evidence Digest (bytes32, deduplicated)"]
    S3 -->|"Primary Arbitrator (before switchAt or no backup)"| A10["Issue Split Ruling: toFreelancer + toEmployer == amount"]
    S3 -->|"Backup Arbitrator (backup != 0x0 and now >= switchAt)"| A11["Backup Escalated Split Ruling"]

    OrderState --> S4["Claimable Credits > 0 (Any Status)"]
    S4 -->|"Employer or Freelancer (credits[orderId][party] > 0)"| A12["Withdraw Claimable mUSDC (Pull-Payment)"]
```
