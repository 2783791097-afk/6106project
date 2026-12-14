# Merged-branch applicability note

The recorded 10/10 backend/system checks and contract regression results below
were collected against the milestone contract and backend implementation that
remain the basis of this merged repository. The recorded six browser scenarios,
however, exercised the earlier single-page frontend, not the modular EscrowFlow
frontend imported from the Member 3 feature branch. They are historical baseline
evidence and must not be represented as testing the current UI. The merged
repository replaces those old browser selectors with three Playwright smoke
checks for the current landing page, Demo Mode dashboard and Help guide. Those
new checks require a fresh run of `node qa/run.cjs` before they can be claimed as
passed. The modular frontend also adds a Bun unit-test suite; run `bun test` in
`frontend/` and record the result separately.

# Member 5 test report

Run date: 2026-12-14T06:41:29.138Z. System source HEAD: `519001a30fbe4a24a52fad053a769da0885962a0`.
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
| M5-API-01 | passed | 603.7 |
| M5-SYS-01 | passed | 3590.4 |
| M5-SYS-02 | passed | 1562.2 |
| M5-DB-01 | passed | 2315.2 |
| M5-DB-02 | passed | 327.5 |
| M5-REC-01 | passed | 4453.9 |
| M5-API-02 | passed | 96.8 |
| M5-PERF-01 | passed | 25755.3 |
| M5-PERF-02 | passed | 6184.2 |
| M5-UI-01 | passed | 25353.7 |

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
| /api/health | 1 | 60 | 82.87 | 99.41 | 112.80 | 11.99 | 0 |
| /api/health | 4 | 60 | 81.88 | 101.69 | 106.07 | 47.93 | 0 |
| /api/health | 8 | 60 | 95.87 | 134.97 | 137.08 | 78.09 | 0 |
| /api/orders | 1 | 60 | 84.01 | 98.46 | 100.97 | 11.80 | 0 |
| /api/orders | 4 | 60 | 94.93 | 100.72 | 102.31 | 42.80 | 0 |
| /api/orders | 8 | 60 | 118.10 | 128.03 | 132.22 | 64.14 | 0 |
| /api/orders/1 | 1 | 60 | 83.79 | 99.91 | 103.92 | 11.84 | 0 |
| /api/orders/1 | 4 | 60 | 99.50 | 117.52 | 119.94 | 40.85 | 0 |
| /api/orders/1 | 8 | 60 | 116.68 | 130.87 | 131.07 | 66.34 | 0 |


Each cell has 60 requests after five warmups, using bounded closed-loop workers.
Total measured requests: 540, errors: 0.
Percentiles use nearest rank and include complete response bodies. These short
local cells do not establish sustained capacity or a reliable production P99.

## Retrieval scaling

| Indexed orders | Returned | P50 ms | P95 ms | P99 ms | req/s | Errors |
|---|---:|---:|---:|---:|---:|---:|
| 4 | 4 | 99.29 | 105.10 | 107.42 | 41.22 | 0 |
| 54 | 54 | 103.90 | 117.25 | 117.94 | 38.00 | 0 |
| 104 | 100 | 103.50 | 116.69 | 119.45 | 38.42 | 0 |
| 1004 | 100 | 107.08 | 120.65 | 128.62 | 36.93 | 0 |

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
| bindResolver | 1 | 51610 | 51610 | 51610 | 3.91 |
| createOrder | 4 | 315458 | 417262 | 468176 | 4.43 |
| approveToken | 3 | 46335 | 46335 | 46335 | 3.02 |
| fund | 3 | 100018 | 166474 | 191152 | 2.37 |
| submit | 6 | 92066 | 92078 | 92090 | 2.47 |
| approveMilestone | 2 | 86714 | 120902 | 120902 | 3.42 |
| raiseDispute | 3 | 309702 | 309714 | 309714 | 2.41 |
| addEvidence | 1 | 56350 | 56350 | 56350 | 2.25 |
| rule.primary | 2 | 166619 | 196370 | 196370 | 3.81 |
| withdraw.freelancer | 1 | 63776 | 63776 | 63776 | 2.47 |
| withdraw.employer | 1 | 41712 | 41712 | 41712 | 2.37 |
| rule.backup | 1 | 190133 | 190133 | 190133 | 2.60 |
| claimReviewTimeout | 1 | 86700 | 86700 | 86700 | 3.69 |
| refundOverdue | 1 | 90900 | 90900 | 90900 | 2.44 |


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
cloud deployment. Hosted CI subsequently passed at 2f05af0, as recorded in
[CI_REPORT.md](CI_REPORT.md). Case/evidence DB history,
automatic replay/reorg recovery, authentication/rate limits and pagination remain
architecture limitations. No Pending item is included in the pass count.

Reproduce with the exact commands in [qa/README.md](../../qa/README.md).
Run `node qa/report.cjs` after a complete test run to regenerate summaries.
Logs, raw API JSON/CSV, source hashes and screenshots are committed under
[qa/results/recorded](../../qa/results/recorded). Do not infer test results from
old team documentation or use local timing as public Ethereum evidence.
