# Evaluation metrics and acceptance criteria

| Measure | Calculation / collection | Local acceptance or interpretation |
|---|---|---|
| Contract regression | Passed / executed tests, compile exit code | All existing 57 pass; Solidity 0.8.24 optimizer 200 runs |
| New system checks | Status per explicit M5 identifier, failures kept | All executable checks green after defect disposition; never include Pending as Passed |
| Projection correctness | Exact field equality chain to API to SQL | 100% for checked snapshots, including large integers, hashes, times and allocations |
| Fund conservation | Escrow balance plus participant deltas and credits | 1000 deposited, allocations 850/150, withdrawals 850/150, zero residual for isolated acceptance order |
| Unauthorized rejection | Rejected invalid calls / attempted invalid calls | All tested calls reject with unchanged allocation; existing randomized checks broaden coverage |
| Sync idempotency | Row cardinality and financial state after six concurrent syncs | Exactly one order and one child per index, stable created_at |
| Outage recovery | Fail during injected fault, retry after restore | HTTP 503 during fault, successful reindex without resending confirmed transaction |
| Latency | Monotonic time from fetch initiation through response-body completion | Nearest-rank P50/P95/P99 on all samples including errors, milliseconds |
| Throughput | Completed requests / measured wall seconds | Closed-loop 1/4/8 workers, no universal release threshold |
| Error rate | Non-200 responses or transport errors / attempts | Zero for healthy local benchmark; fault tests reported separately |
| Gas | Actual receipt.gasUsed, grouped by call label | JSON retains every receipt; summary min/median/max and n; no invented fiat conversion |
| Confirmation | Send factory invocation through successful receipt, monotonic ms | Includes local client/RPC execution; Hardhat automining, excludes propagation/finality on public Ethereum |
| Retrieval scalability | Latency versus indexed row count and cap | Report SQL fixture size explicitly; current list capped at 100 and UI reads latest 100 on-chain orders |
| Human task completion | Tasks completed unaided / attempted, assisted separately | Proposed target >=80% in a small pilot, not measured or statistically validated |
| Human task time | Start after scenario instruction to correct final state | Median and range per role, record failures and interruptions |
| Usability rating | 1-5 item ratings and verbatim consented comments | Exploratory questionnaire, not a validated SUS score; no data collected yet |

Performance protocol: idle local machine, record hardware/OS, versions, database
size, endpoint, workers, warmups and sample count; run separately from human study.
Keep raw samples, failures and command exit codes. Repeat on another host before
generalizing. Small P99 samples estimate the tail poorly; 60-request cells are
coursework smoke measurements, not a capacity study. The PostgreSQL container,
Hardhat EVM and clients share host resources. Fault injection and browser runs
must not overlap timed API cells. Public testnet measurements require chain ID,
RPC provider, receipt block, gas, confirmations and send/receipt clock definitions
in a separate dataset; none are claimed by this local run.
