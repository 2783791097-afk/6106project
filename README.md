# TrustMilestone · SC6106 Escrow Marketplace

The employer deposits MockUSDC into Escrow once. Each milestone can settle independently by approval, timeout or a DisputeResolution (DR) ruling. Settlement creates a credit. Each party withdraws their own credit from Escrow. Use local or testnet funds only. See [BRANCH_MERGE_NOTES.md](BRANCH_MERGE_NOTES.md) and [INTEGRATED_PROJECT_MANIFEST.md](INTEGRATED_PROJECT_MANIFEST.md) for repository consolidation notes and the active component manifest.

## Run locally

Use Node.js 22, npm, Docker Compose and a separate MetaMask test profile. Start each PowerShell terminal in the project root. Leave the Hardhat node, backend and frontend running in separate terminals.

### 1. Start PostgreSQL 16

```powershell
docker compose up -d db
docker compose exec db pg_isready -U escrow -d escrow
```

Wait for `accepting connections`. Compose mounts [database/schema.sql](database/schema.sql) for initialization on a fresh volume. To add the projection tables to an existing starter volume, run the following once. It preserves the old table and does not import old ETH orders.

```powershell
Get-Content -Raw database/schema.sql | docker compose exec -T db psql -U escrow -d escrow -v ON_ERROR_STOP=1
```

### 2. Start Hardhat and deploy

In the node terminal run

```powershell
cd contracts
npm install
npx hardhat compile
npx hardhat node --hostname 127.0.0.1
```

In a new terminal run

```powershell
cd contracts
npm run deploy:local
```

Check for `CHAIN_ID=31337` and `BINDINGS_VERIFIED=true`. The deployer binds the resolver and checks all three links. Keep the three final address lines for the next step. Restarting the local node resets its chain. Redeploy, recheck addresses and use a fresh database or resync known orders. Old rows can survive a reset when the chain ID and addresses repeat.

### 3. Configure both clients

Create missing files only. Edit existing files in place and keep secrets out of the frontend.

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
```

Replace each placeholder with the full address from the **same** deployment.

| Deployment output | Backend variable | Frontend variable |
| --- | --- | --- |
| `MOCK_USDC_ADDRESS` | `TOKEN_ADDRESS` | `VITE_TOKEN_ADDRESS` |
| `ESCROW_ADDRESS` | `ESCROW_ADDRESS` | `VITE_ESCROW_ADDRESS` |
| `DISPUTE_RESOLUTION_ADDRESS` | `DISPUTE_ADDRESS` | `VITE_DISPUTE_ADDRESS` |

**backend/.env**

```dotenv
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://escrow:escrow@localhost:5432/escrow
RPC_URL=http://127.0.0.1:8545
ESCROW_ADDRESS=<ESCROW_ADDRESS>
DISPUTE_ADDRESS=<DISPUTE_RESOLUTION_ADDRESS>
TOKEN_ADDRESS=<MOCK_USDC_ADDRESS>
```

**frontend/.env**

```dotenv
VITE_API_BASE_URL=http://localhost:4000
VITE_ESCROW_ADDRESS=<ESCROW_ADDRESS>
VITE_DISPUTE_ADDRESS=<DISPUTE_RESOLUTION_ADDRESS>
VITE_TOKEN_ADDRESS=<MOCK_USDC_ADDRESS>
VITE_CHAIN_ID=31337
```

### 4. Start the application

In the backend terminal run

```powershell
cd backend
npm install
npm start
```

In the frontend terminal check health first, then start Vite.

```powershell
Invoke-RestMethod http://localhost:4000/api/health
cd frontend
npm install
npm run dev
```

Expect `status` to be `ok`. A 503 means to check the backend log, database, RPC, deployed code and contract bindings. Open `http://localhost:5173`. If Vite uses a different origin, update `CLIENT_ORIGIN`. Restart the affected processes after changing environment files.

### 5. Connect MetaMask

Add the local network with RPC `http://127.0.0.1:8545`, chain ID `31337` and currency symbol `ETH`. Use distinct Hardhat development accounts from the node terminal. An example is account 1 as employer, 2 as freelancer, 3 as primary arbitrator and 4 as backup. Reconnect and check the active address when switching roles. Hardhat accounts are publicly known. Never use them on public networks. ETH pays local gas only.

## Acceptance walkthrough

Use a fresh deployment with no other deposits to check the final Escrow balance. Wait for each receipt and sync the order after each confirmed change. Use the emitted `OrderCreated.orderId`. Milestone indices start at **0**.

1. **Employer** calls the MockUSDC faucet for 1,000 tokens. The cap is 10,000 per call. MockUSDC has six decimals, so 1,000 tokens are `1000000000` base units. For direct calls use `ethers.parseUnits("1000", 6)`.
2. **Employer** creates an order for the selected freelancer and arbitrators. Set the total to 1,000 and the milestones to 200, 500 and 300 with future deadlines, for example 7, 14 and 21 days from the latest block. Use a one-day review window and a two-day arbitration window. Use nonzero bytes32 hashes for terms, deliveries, reasons and evidence. Keep original files off chain.
3. **Employer** checks `Escrow.token()`, `Escrow.resolver()` and `DR.escrow()` against the configured deployment. Approve Escrow to spend 1,000 via MockUSDC, then call `fund(id)` before the earliest deadline. Check that all three milestones are Pending.
4. **Freelancer** verifies the terms and funding and submits item 0 before its deadline. **Employer** approves the submission before review ends. Freelancer credit is 200.
5. **Freelancer** submits item 1. Either party disputes it before review ends. Check `DR.getCase(id, 1)` for an Open case. While item 1 is frozen, submit and approve item 2 using the same roles. Freelancer credit reaches 500.
6. **Primary arbitrator** rules before the switch time. Call `DR.rule(id, 1, 350000000, 150000000)` in base units. The case closes and all three items are Settled. Check `claimableOf(id, account)` for 850 to the freelancer and 150 to the employer.
7. **Freelancer and employer** each call `withdraw(id)`. Verify wallet increases of 850 and 150 from immediately before withdrawal, both credits zero and `MockUSDC.balanceOf(escrowAddress)` zero. The indexed order retains its original 1,000 total and the allocation history.

## API and recovery

PostgreSQL holds the last synced snapshot per chain, Escrow address and order ID. The backend checks all three deployed contracts and their bindings and reads the financial state at one block. Sync uses only the path ID. The application never needs a signing key on the server.

| Request | Result |
| --- | --- |
| `GET /api/health` | Database and deployment check, `{"status":"ok"}` on success |
| `POST /api/orders/:id/sync` | Upsert one order and all milestones atomically. Returns `data.order` and `data.milestones` |
| `GET /api/orders/:id` | Same response shape from the index. 404 until first sync |
| `GET /api/orders` | `data` contains the latest 100 first-indexed orders, each with its own `milestones` array |

Amounts are decimal strings in base units. Status codes, counts and milestone indices are numbers. See [the contract interface](contracts/INTERFACE.md) for enums, exact deadlines and call signatures. Malformed IDs return 400 and sync returns 404 for an uncreated ID.

If sync fails after a confirmed transaction, retry **only the sync** once the service recovers. For example, for order 1 run

```powershell
Invoke-RestMethod -Method Post http://localhost:4000/api/orders/1/sync
Invoke-RestMethod http://localhost:4000/api/orders/1 | ConvertTo-Json -Depth 6
```

## Optional Sepolia deployment

The [contract quickstart](contracts/INTEGRATION-QUICKSTART.md) lists these Ethereum Sepolia addresses. To use them, switch the wallet and backend RPC to Sepolia, set `VITE_CHAIN_ID=11155111` and use the same mapping above in both files. Check health and bindings before approving tokens. Use a separate test wallet with Sepolia ETH.

| Contract | Address |
| --- | --- |
| MockUSDC | `0xe9be41b0a0AfE06C29f73a755987249D057E0cFa` |
| Escrow | `0xdc50f80954d13665898C1b1c988109eA438BA303` |
| DisputeResolution | `0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1` |

## Limits and verification

- This is an unaudited, testnet-only coursework demo. Each order uses a single primary arbitrator and an optional backup. There is no appeal. An inactive authorized arbitrator can leave a dispute frozen. Timeouts need explicit transactions.
- The backend has no authentication or rate limiting. Keep database credentials server-side and use the local Compose defaults only for development. The index has no background event replay or automatic reorg handling.
- Run `npm test` in `contracts`, `node --check src/server.js` in `backend` and `npm run build` in `frontend` after installing dependencies. See [the test plan](docs/TEST_PLAN.md) for integration checks and coverage gaps.


## Cloud deployment

The repository includes `frontend/vercel.json` for Vite single-page routing and a root `render.yaml` Blueprint for the backend API. Follow `DEPLOYMENT_READY_GUIDE.md` for Supabase schema setup, Render and Vercel configuration, and post-deployment checks.

Cloud deployment must use the same Sepolia chain ID and the same three contract
addresses in the backend and frontend. Never expose backend credentials or
private keys through `VITE_*` variables.

## Testing and evidence

- Contracts: `cd contracts && npm ci && npm run compile && npm test`
- Backend syntax: `cd backend && npm ci && node --check src/server.js`
- Frontend build: `cd frontend && npm install --no-package-lock && npm run build`
- Frontend unit tests: `cd frontend && bun install --frozen-lockfile && bun test`
- Full isolated Member 5 system QA: follow `qa/README.md`, then run `node qa/run.cjs`.

The previous Member 5 browser evidence was collected against the earlier
single-page UI. The merged branch uses the modular EscrowFlow frontend; its
current browser smoke checks must be rerun before claiming the merged UI passed.
