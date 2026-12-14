# TrustMilestone acceptance tests

## Member 5 executable verification

The coverage labels below preserve the team's earlier acceptance record. They
are historical observations, not results newly produced by Member 5. Current
Member 5 evidence, execution dates and limitations are in
[member5/TEST_REPORT.md](member5/TEST_REPORT.md). Use
[the executable QA guide](../qa/README.md) to reproduce the checks.

Member 5 adds a system boundary around the unchanged Solidity unit suite:
confirmed Hardhat EVM state, the production Express HTTP server, an isolated
PostgreSQL 16 database, and the production React UI in Chromium. The API has no
authentication, so authorization tests target on-chain caller permissions.
Browser transactions use an injected EIP-1193 adapter forwarding to real local
Hardhat accounts. Wallet rejection and wrong-network responses are simulated.
Real MetaMask extension acceptance remains a separate manual gate.

Entry criteria: locked package installs, compiled artifacts, Chromium installed,
and dedicated loopback PostgreSQL administrator access. Each run creates and
removes only a uniquely named `member5_qa_*` database. Exit criteria: all new
executable checks pass, financial fields match chain and SQL exactly, all
failures have a disposition, and manual gates retain an explicit Pending label.
CI uses a disposable PostgreSQL service and uploads logs even after failure.

Functional and integration checks follow E01-E08 below and compare snapshots
after each transition. Security checks reject wrong callers and duplicate
settlement, ignore fabricated financial JSON, and test parser limits. Database
checks cover constraints, rollback, exact uint256 values, concurrency, namespaces,
restart and outage recovery. Browser checks cover role changes, validation,
transactions and retry feedback. Performance uses bounded closed-loop workers,
raw JSON/CSV samples and receipt gas. Usability uses the unexecuted role scenarios
and questionnaire in [member5/USER_TESTING.md](member5/USER_TESTING.md).

Test identifiers, explicit oracles and acceptance criteria are in
[member5/TEST_CASES.md](member5/TEST_CASES.md) and
[member5/REQUIREMENTS_TRACEABILITY.md](member5/REQUIREMENTS_TRACEABILITY.md).
Public network behavior, reorganization handling, real user studies, full WCAG
conformance and production load capacity are outside these local measurements.

Use the [local setup](../README.md) and [contract interface](../contracts/INTERFACE.md). Run the main scenario on a fresh local chain with separate employer, freelancer, primary and backup accounts. Use an isolated PostgreSQL database for fault injection. Never interrupt a shared service.

**Coverage key** — Local means executed directly with Hardhat, ethers v6, the Express API and PostgreSQL 16 as applicable. Contract means covered by the Hardhat suite only. Pending means the stated check has not been performed. Local checks used a disposable database and direct HTTP requests. Browser, MetaMask and public-network behavior require separate verification.

## Main scenario

Wait for every receipt. Record the emitted order ID, transaction hashes and relevant block timestamps. Use indices 0, 1 and 2. The table shows whole MockUSDC. Multiply by 1,000,000 for contract calls and indexed amounts.

| ID | Action | Expected observation | Coverage |
| --- | --- | --- | --- |
| E01 | Deploy locally and call health | Binding verification succeeds. Health returns 200 and `{"status":"ok"}` | Local passed |
| E02 | Employer faucets 1,000 and creates an order with future deadlines and amounts 200, 500, 300 | Order AwaitingFunding (0), three Planned items (0), zero credits. GET detail returns 404 until sync | Local passed |
| E03 | Approve Escrow for exactly 1,000, then fund before the earliest deadline | Order Active (1), three Pending items (1), 1,000 deposited | Local passed |
| E04 | Freelancer submits item 0. Employer approves before review ends | Submitted (2) then Settled (4). Freelancer credit 200, settled count 1 | Local passed |
| E05 | Freelancer submits item 1. Employer disputes before review ends | Item 1 Disputed (3), DR case Open (1). Item 2 remains Pending | Local passed |
| E06 | Submit and approve item 2 while item 1 is disputed | Statuses [4, 3, 4], order Active, freelancer credit 500 | Local passed |
| E07 | Primary simulates a 350/149 ruling, then rules 350/150 before the switch | Invalid total reverts and leaves case Open. Valid ruling closes case (2), item 1 records both shares, order Settled (2), credits 850/150 | Local passed |
| E08 | Freelancer withdraws, then employer withdraws | Credits move from 850/150 to 0/150 to 0/0. Wallets gain 850 and 150. Escrow holds zero and total amount stays 1,000 | Local passed |

## Deadlines and authorization

Use fresh orders and the mining block timestamp. In local Hardhat tests, set the next block timestamp explicitly. Check the affected item, both credits and the settled count after each successful call.

| ID | Action | Expected observation | Coverage |
| --- | --- | --- | --- |
| T01 | Employer calls `refundOverdue` on a Pending item at `dueAt` | Item settles and employer gets the item amount | Local passed |
| T02 | Freelancer calls `claimReviewTimeout` on a Submitted item at `reviewEnd` | Item settles and freelancer gets the item amount | Local passed |
| T03 | Attempt submission at the deadline and approval or dispute at review end | All three revert. The corresponding actions are allowed one second earlier | Contract passed |
| T04 | Rule immediately before and at `switchAt`, with and without backup | Authority transfers to the backup at the boundary. With zero backup the primary stays authorized | Contract passed |
| T05 | Try unapproved funding, wrong callers, duplicate submission, allocations on a frozen item and withdrawal with no credit | Reverts preserve order state and credits | Contract passed |
| T06 | Cancel before funding and resync | Order Cancelled (3), items Planned and credits zero | Local passed |

## Projection and recovery

For each snapshot compare both GET formats and the POST response with `getOrderWithMilestones` and both `claimableOf` reads. Compare roles, hashes, times, amounts, allocations, statuses and counts. Query DR separately for case details.

| ID | Action | Expected observation | Coverage |
| --- | --- | --- | --- |
| P01 | Apply the schema twice on an isolated database, inspect RLS, delete a fixture parent | Both applications succeed, RLS enabled on both tables, children cascade only for the matching parent | Local passed |
| P02 | POST a sync with fabricated financial fields through E02–E08. Read list and detail after sync | Request body has no effect. Numeric statuses and indices, string amounts, ordered milestones and both credits match chain | Local passed |
| P03 | Create an unfunded two-item order totaling the maximum uint256. Read the snapshot | The total and large item round-trip as exact decimal strings | Local passed |
| P04 | Try 0, negative, fractional, leading-zero, nonnumeric and overlong IDs. Sync a future ID | Malformed IDs return 400. A valid uncreated ID returns 404 | Local passed |
| P05 | Try an invalid token address, an address without code, another deployed token target or a different DR instance | 503 with a diagnostic in the server log. Correct configuration recovers | Local passed |
| P06 | Reject new DB connections, confirm creation on chain and request health and sync. Restore connections and retry sync only | Both calls return 503 during the outage. The original order indexes after recovery without another transaction | Local passed |
| P07 | Force a check violation on item 1 during resync. Remove the test constraint and retry | No partial updates to order or items. Retry succeeds | Local passed |
| P08 | Run six parallel syncs on one order | All return the same financial state. One order and one row per index remain | Local passed |
| P09 | Seed 101 same-deployment rows and newer fixtures for a different chain and contract | List returns the latest 100 in descending first-indexed order. Other deployments are excluded from list and detail | Local passed |
| P10 | Sync on a fresh Compose volume, then start another backend process against the same volume | Tables initialize on first start. Detail remains available without another sync | Local passed |

## Browser and deployment checks

| ID | Action | Expected observation | Coverage |
| --- | --- | --- | --- |
| U01 | Build the frontend and repeat E01–E08 through MetaMask, switching accounts | Only eligible roles can act. The UI distinguishes settled credits from withdrawn tokens | Pending |
| U02 | Select the wrong network, then decline a transaction on the correct network | Wrong-chain actions are blocked. Rejected requests leave the projection unchanged | Pending |
| U03 | Simulate API unavailability after a confirmed transaction in the browser | UI reports the sync issue and retries without prompting for a second transaction | Pending |
| U04 | Launch the browser app with the documented environment files | The frontend reaches the configured API from the allowed origin | Pending |
| U05 | Check the documented Sepolia deployment with a Sepolia provider | Chain ID 11155111, deployed code and all three bindings match | Pending |

For manual runs record environment, actual results, transaction hashes, gas used, confirmation times and screenshots where relevant. Exclude private keys, credentials and off-chain originals.

## Re-verification commands and performance evaluation

Run the actual test and build commands on the final commit before submission; documentation coverage labels are not a substitute for fresh verification runs:

- **Contracts (`contracts/`):** `npm ci && npx hardhat compile && npm test`
- **Frontend (`frontend/`):** `npm ci && npm run build` (or Bun equivalents in Bun-only developer environments), followed by MetaMask browser checks for wallet connect, account/network switching, milestone actions, disputes, timeouts, and withdrawals
- **Backend (`backend/`):** `npm ci && node --check src/server.js` and database projection checks against PostgreSQL

Record measured metrics where applicable without inventing results:
- gas used for representative contract actions;
- transaction confirmation time and network;
- API response time;
- successful end-to-end scenario rate;
- user task completion time and usability feedback.
