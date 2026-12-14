# Member 5 test report

Run date: 2026-12-14T06:31:49.130Z. System source HEAD: `75da529b1b615e491355e60401030d6dec75b07c`.
The exact executed files and SHA-256 digests are in
[source-manifest.json](../../qa/results/recorded/source-manifest.json), including
the recorded working-tree state. Baseline source is separately identified below.
Documentation/evidence commits after execution do not imply a fresh test run.

Executed: **10/10 system checks**, **6/6 browser scenarios**,
0 unexpected browser failures and 0 skipped browser scenarios.
The browser aggregate is included in the system count, not an extra independent scenario.
Existing team regression: **57 passing**, 20 Solidity files compiled, frontend
production build and backend syntax check all successful. The original suite
and its seeded invariants remain credited to the team.

Environment: Node v24.18.0, Hardhat 2.30.0, PostgreSQL 16.16 (Debian 16.16-1.pgdg13+1),
Windows_NT 10.0.26300, Intel(R) Core(TM) i7-10510U CPU @ 1.80GHz, 8 logical CPUs, 15.8 GiB RAM.
Solidity 0.8.24, Paris target, optimizer 200 runs. Browser: Playwright 1.58.2,
Chromium 145.0.7632.6. All new chain measurements use local Hardhat chain 31337.

| System check | Result | Elapsed ms |
|---|---|---:|
| M5-API-01 | passed | 523.3 |
| M5-SYS-01 | passed | 3518.9 |
| M5-SYS-02 | passed | 1397.0 |
| M5-DB-01 | passed | 2163.9 |
| M5-DB-02 | passed | 206.0 |
| M5-REC-01 | passed | 4115.1 |
| M5-API-02 | passed | 129.7 |
| M5-PERF-01 | passed | 28380.3 |
| M5-PERF-02 | passed | 7426.5 |
| M5-UI-01 | passed | 24807.9 |

The production backend started against a uniquely created database and real
deployed contracts. Health returned 200; schema initialization and reapplication
succeeded. Recovery returned 503 under injected DB/RPC faults and resumed without
repeating the confirmed funding transaction. The production frontend loaded over
HTTP and browser transactions reached the real EVM through a test-only wallet
adapter. No MetaMask extension UI was automated. Wrong-network and rejection
responses were simulated. The main workflow verified 1000 deposited, 850/150
allocated and withdrawn, zero remaining credits, and exact SQL/API projections.

## API measurements

| Route | Workers | n | P50 ms | P95 ms | P99 ms | req/s | Errors |
|---|---:|---:|---:|---:|---:|---:|---:|
| /api/health | 1 | 60 | 88.12 | 103.96 | 171.27 | 11.23 | 0 |
| /api/health | 4 | 60 | 83.98 | 105.00 | 120.79 | 45.42 | 0 |
| /api/health | 8 | 60 | 100.09 | 127.06 | 128.32 | 76.10 | 0 |
| /api/orders | 1 | 60 | 89.74 | 105.50 | 119.45 | 11.05 | 0 |
| /api/orders | 4 | 60 | 131.14 | 241.12 | 246.09 | 28.23 | 0 |
| /api/orders | 8 | 60 | 154.85 | 185.25 | 191.26 | 47.60 | 0 |
| /api/orders/1 | 1 | 60 | 93.61 | 102.84 | 145.33 | 10.64 | 0 |
| /api/orders/1 | 4 | 60 | 101.50 | 120.84 | 122.59 | 38.48 | 0 |
| /api/orders/1 | 8 | 60 | 121.12 | 145.10 | 146.65 | 61.57 | 0 |


Each cell has 60 requests after five warmups, using bounded closed-loop workers.
Total measured requests: 540, errors: 0.
Percentiles use nearest rank and include complete response bodies. These short
local cells do not establish sustained capacity or a reliable production P99.

## Retrieval scaling

| Indexed orders | Returned | P50 ms | P95 ms | P99 ms | req/s | Errors |
|---|---:|---:|---:|---:|---:|---:|
| 4 | 4 | 101.95 | 142.66 | 144.94 | 37.87 | 0 |
| 54 | 54 | 107.26 | 121.05 | 126.78 | 36.82 | 0 |
| 104 | 100 | 127.95 | 144.88 | 146.41 | 31.20 | 0 |
| 1004 | 100 | 119.10 | 134.21 | 136.91 | 33.22 | 0 |

Forty requests per cell, four workers and five warmups. Extra rows are SQL-only
clones with milestone records, explicitly not confirmed blockchain orders. The
API caps responses at 100. This evaluates bounded API retrieval, not the React
dashboard's RPC fan-out or a fully populated on-chain marketplace.

## Gas and local confirmation

| Transaction | n | Min gas | Median gas | Max gas | Median local ms |
|---|---:|---:|---:|---:|---:|
| deploy.MockUSDC | 1 | 593648 | 593648 | 593648 | n/a |
| deploy.Escrow | 1 | 1890426 | 1890426 | 1890426 | n/a |
| deploy.DisputeResolution | 1 | 785792 | 785792 | 785792 | n/a |
| bindResolver | 1 | 51610 | 51610 | 51610 | 5.91 |
| createOrder | 4 | 315458 | 417262 | 468176 | 3.12 |
| approveToken | 3 | 46335 | 46335 | 46335 | 2.92 |
| fund | 3 | 100018 | 166474 | 191152 | 1.99 |
| submit | 6 | 92066 | 92078 | 92090 | 2.12 |
| approveMilestone | 2 | 86714 | 120902 | 120902 | 2.53 |
| raiseDispute | 3 | 309702 | 309714 | 309714 | 2.11 |
| addEvidence | 1 | 56350 | 56350 | 56350 | 2.12 |
| rule.primary | 2 | 166619 | 196370 | 196370 | 2.95 |
| withdraw.freelancer | 1 | 63776 | 63776 | 63776 | 1.85 |
| withdraw.employer | 1 | 41712 | 41712 | 41712 | 1.90 |
| rule.backup | 1 | 190133 | 190133 | 190133 | 1.94 |
| claimReviewTimeout | 1 | 86700 | 86700 | 86700 | 1.91 |
| refundOverdue | 1 | 90900 | 90900 | 90900 | 1.81 |


Raw receipts include real local transaction hashes, blocks and gas. Confirmation
time starts immediately before the send factory and ends after its receipt.
It includes client/local execution and automining. Deployment receipt times were
not timed and appear as n/a. Median uses the upper middle observed sample.
These measurements say nothing about Ethereum propagation or public finality.
No public testnet transactions were sent by Member 5.

## Defects, retests and remaining gates

M5-B01 originally produced 503 for malformed/oversized JSON. The three-line
middleware fix now returns 400/413 and M5-API-02 verifies both statuses/messages.
Initial 503 observations remain in results/initial. Initial browser selectors
caused two test failures and were corrected against the actual DOM. The initial
run remains archived separately; this report uses the final executed results.

Pending: actual MetaMask extension acceptance, keyboard/screen-reader/contrast
review, real user study, public testnet revalidation/timing, host/container restart,
cloud deployment, and hosted GitHub Actions outcome. Case/evidence DB history,
automatic replay/reorg recovery, authentication/rate limits and pagination remain
architecture limitations. No Pending item is included in the pass count.

Reproduce with the exact commands in [qa/README.md](../../qa/README.md).
Run `node qa/report.cjs` after a complete test run to regenerate summaries.
Logs, raw API JSON/CSV, source hashes and screenshots are committed under
[qa/results/recorded](../../qa/results/recorded). Do not infer test results from
old team documentation or use local timing as public Ethereum evidence.
