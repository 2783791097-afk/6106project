# System verification and evaluation

This section is intended for approximately two to three pages of the group
report, depending on formatting. Insert the measured tables from TEST_REPORT.md
at their final publication size and retain the evidence references.

## Verification scope and system model

TrustMilestone addresses the timing mismatch between an employer's payment
commitment and a freelancer's delivery obligation. The employer commits a fixed
MockUSDC budget, while individual milestones can settle independently. A contract
enforces authorization and accounting, but a human arbitrator still decides
disagreements about work quality. Verification therefore needs to check both the
financial state machine and the interfaces through which users observe it.

The authoritative financial state resides in Escrow and DisputeResolution.
Settlement allocates credit and withdrawal transfers tokens. These are distinct
steps: an order can be fully allocated while a participant has not yet received
the tokens in their wallet. The React application reads contracts directly,
whereas Express maintains an explicitly synchronized PostgreSQL projection. This
architecture introduces a second correctness question beyond Solidity behavior:
whether a confirmed transition appears consistently in API responses, persistent
rows and the user interface.

Member 5 inspected the current source, actual routes, tuple interfaces, database
schema and existing tests before adding checks. The existing 57-test Hardhat
suite, including seeded model-based invariants and exact deadline tests, remains
team work. It was independently rerun successfully after a forced compilation of
20 Solidity files. The new contribution concentrates on system boundaries rather
than reproducing those contract unit tests. Baseline versions, commands, source
revision and exit codes are retained in BASELINE_REPORT.md and the raw logs.

## Reproducible integration method

The system harness deploys fresh MockUSDC, Escrow and DisputeResolution instances
to the real local Hardhat EVM and binds the resolver. An HTTP JSON-RPC bridge
exposes that EVM to the unmodified production API and the test browser. PostgreSQL
16 runs in a separate Docker Compose project on a different port from the
application database. Each invocation creates a uniquely named database, applies
the actual schema twice, and removes only its own database after execution.
This design allows deliberate faults without interrupting shared services.
No server signing key or production wallet is required.

A field-by-field oracle compares the confirmed contract order, milestones and
claimable balances with the sync response, indexed detail response, list entry
and direct SQL records. It verifies participant addresses, terms and delivery
hashes, amounts, counts, status codes, due dates, review deadlines and allocation
results. Amounts remain decimal strings in token base units. An unfunded order
whose total equals the maximum uint256 tests precision through PostgreSQL numeric
storage and JSON parsing, rather than relying only on small demo values.

The principal scenario creates and funds a 1000-token order with amounts
200/500/300. The freelancer submits work, the employer approves the first item,
and a dispute freezes the second item while the third settles independently.
A 350/149 split rejects without closing the case; a 350/150 primary ruling
completes it. The oracle verifies 850/150 credits, then wallet increases of
850/150 after separate withdrawals, zero credits and zero residual escrow for
that isolated scenario. Duplicate rulings and withdrawals reject. Evidence
deduplication is verified through the resolver and its emitted events. The
current schema has no case/evidence tables, so the evaluation does not claim
that PostgreSQL stores that history.

A second scenario checks independent simultaneous disputes, the primary-to-backup
authority boundary, review timeout settlement and employer refund at a delivery
deadline. The existing unit suite supplies broader -1/0/+1 deadline coverage,
zero-backup behavior, adversarial tokens and callback rollback. Combining these
levels gives useful evidence without equating finite examples with a proof of
correctness.

## Persistence, resilience and browser behavior

Six simultaneous sync requests must leave one parent and one child per milestone,
with stable first-indexed time and matching financial state. A database trigger
deliberately rejects the second milestone update; the failed sync must preserve
the entire earlier snapshot, including timestamps. Foreign-key rejection and
cascade behavior are checked on isolated fixtures. Additional list fixtures
verify the latest-100 cap and deployment namespace filtering.

The harness interrupts its RPC bridge and temporarily rejects connections only
to its own database. Health and sync return service-unavailable responses during
the fault. Blockchain funding can still confirm while the database is unavailable.
After recovery, retrying sync indexes the original transaction without submitting
another funding call. Restarting the backend preserves the indexed snapshot.
A token address without deployed code fails health, demonstrating that mismatched
configuration fails closed.

Six Playwright scenarios exercise the production frontend in Chromium. They cover
loading, labeled controls, missing-wallet guidance, network and rejection feedback,
account resets, milestone limits, invalid forms, and a complete create/fund,
submission, dispute, evidence, ruling and withdrawal sequence. A test-only
EIP-1193 adapter forwards transaction requests to unlocked local accounts, so
the full workflow executes actual contract transactions. Unsupported-network
and rejection responses are simulated. This establishes local UI/contract
integration, while actual MetaMask permissions, confirmation windows and account
handling remain a separate manual acceptance procedure. Basic label checks do
not establish comprehensive accessibility compliance.

The first execution also found that generic API error middleware returned 503
for malformed and oversized JSON. A small fix classifies those parser errors
as 400 and 413. Regression checks assert both safe error messages and successful
health afterward. Initial observations and two corrected browser-selector test
failures remain archived rather than being replaced with final success claims.
The final exact counts and defect disposition appear in TEST_REPORT.md.

## Performance, impact and limitations

The API benchmark uses bounded closed-loop concurrency of one, four and eight
workers. Each endpoint/concurrency cell includes five warmups and 60 timed
requests, recording completion of the response body. JSON and CSV retain raw
status/latency samples, P50/P95/P99, throughput and error rate. A separate retrieval
experiment adds 50, 100 and 1000 SQL-only order clones with milestones and measures
40 requests per size at four workers. These fixtures assess index retrieval,
not additional confirmed blockchain activity. Since the API returns at most
100 entries and the UI independently reads recent contracts, neither experiment
establishes unlimited dashboard scalability.

Every instrumented transaction retains its actual receipt hash, block and gas
usage. The send-to-receipt interval measures local client execution and Hardhat
automining. Gas varies with calldata and storage state, so summaries show sample
counts and ranges as well as medians. These local observations do not measure
Ethereum propagation, congestion or economic finality. Small smoke-test samples
also provide weak tail-latency estimates. Public testnet measurements would need
a separately recorded network, RPC provider, inclusion time and confirmation
policy; no new public-network timing is claimed here.

The evaluation demonstrates inspectable deposits, enforced allocation totals
and rejection of tested unauthorized actions. It does not establish stakeholder
satisfaction or practical adoption. USER_TESTING.md supplies employer, freelancer,
arbitrator and operator scenarios, task-completion definitions, task-time
collection and a custom questionnaire. No human sessions or responses have been
invented. Future evaluation should investigate wallet setup, repeated signatures,
gas acquisition, evidence retention, deadline comprehension and the distinction
between credit and payment.

Operational limits remain: there is no automatic event replay or reorganization
recovery, no API authentication/rate limiting, no pagination, and no appeal or
guaranteed fallback if the last authorized arbitrator remains inactive. CI now
retains the original build/regression job and adds isolated PostgreSQL/Chromium
system verification with artifact upload. A successful local run supports a
coursework demonstration; real wallet acceptance, human usability assessment,
public deployment validation remain explicit release gates. Hosted CI passed
both jobs at 2f05af0; CI_REPORT.md records that separate Linux execution.
