# Complete English presentation content

## Slide 1: TrustMilestone

SC6106 Enterprise Financial DApp

- Milestone escrow marketplace
- Member 5 system verification and evaluation





Speaker notes: Our question is whether confirmed escrow outcomes remain correct and understandable across the application.

Sources: README.md and docs/PROJECT_SCOPE.md

## Slide 2: Payment commitment before delivery



- Employers need evidence of acceptable work before releasing payment.
- Freelancers need proof that the agreed budget is available.
- Disagreements about quality and deadlines can delay settlement.





Speaker notes: Frame this as the design problem. We have not measured marketplace demand or reductions in fraud.

Sources: docs/PROJECT_SCOPE.md

## Slide 3: A deposit supports independent milestones



- The employer deposits the full MockUSDC budget once.
- Each milestone can settle through approval, timeout or arbitration.
- Settlement creates credit. Each party withdraws their own tokens.
- MockUSDC is a demonstration token with no monetary value.





Speaker notes: Explain the distinction between allocation and token receipt before showing the workflow.

Sources: contracts/INTERFACE.md and Escrow.sol

## Slide 4: Financial state stays on chain



- Wallet signatures authorize transactions.
- The API verifies deployed code and contract bindings before indexing.

Architecture nodes: React UI and injected wallet, MockUSDC / Escrow / DisputeResolution, Express API, PostgreSQL snapshots



Speaker notes: Show the UI-to-wallet transaction path and separate API projection path. The frontend reads order state directly from contracts.

Sources: docs/ARCHITECTURE.md, frontend/src/App.jsx, backend/src/server.js

## Slide 5: The 1000-token acceptance workflow







| Milestone | Decision | Freelancer | Employer |
| --- | --- | --- | --- |
| 200 | Approval | 200 | 0 |
| 500 | Arbitration | 350 | 150 |
| 300 | Approval | 300 | 0 |
| 1000 total | Final allocation | 850 | 150 |

Speaker notes: Walk through the table. The disputed item freezes independently while another item can settle. The system test checks wallet deltas after both withdrawals.

Sources: qa/system.test.cjs M5-SYS-01 and recorded transactions.json

## Slide 6: Arbitration enforces authority and totals



- Parties submit evidence digests while the case is open.
- A ruling must allocate exactly the disputed milestone amount.
- The primary rules before switchAt. A configured backup rules from that time.
- With no backup, the primary remains eligible indefinitely.





Speaker notes: An inactive final arbitrator can leave a dispute frozen. A hash does not prove that work is satisfactory.

Sources: contracts/DisputeResolution.sol and contracts/INTERFACE.md

## Slide 7: Verify each application boundary



- Compare confirmed contract fields with HTTP responses and direct SQL.
- Inject faults only into a unique local test database and RPC bridge.
- Exercise the production UI in Chromium with a local wallet adapter.
- Retain raw samples, receipts, source digests and failure evidence.





Speaker notes: The adapter forwards real local transactions. Wrong-network and rejection cases are simulated. Actual MetaMask UI acceptance remains manual.

Sources: qa/harness.cjs, qa/assert-snapshot.cjs, qa/browser/marketplace.spec.cjs

## Slide 8: Verified local test results







| Evidence | Executed result |
| --- | --- |
| Existing team contract tests | 57 passed |
| Solidity compilation | 20 files, version 0.8.24 |
| Member 5 system checks | 10/10 passed |
| Browser scenarios | 6/6 passed |
| Client JSON errors | 400 invalid JSON, 413 oversized body |

Speaker notes: Do not count the browser aggregate twice. The original parser returned 503. The defect reproduction remains archived alongside the corrected regression result.

Sources: docs/member5/TEST_REPORT.md and qa/results/recorded/source-manifest.json

## Slide 9: Local API latency and retrieval



- 60 measured requests per cell. 0 errors across 540 API requests.
- Retrieval also tested 1004 indexed rows. The response remains capped at 100.



| List workers | P50 ms | P95 ms | P99 ms | Requests/s |
| --- | --- | --- | --- | --- |
| 1 | 89.7 | 105.5 | 119.4 | 11.0 |
| 4 | 131.1 | 241.1 | 246.1 | 28.2 |
| 8 | 154.8 | 185.2 | 191.3 | 47.6 |

Speaker notes: All services share a local Windows host. SQL scaling rows are synthetic index fixtures. Short closed-loop cells do not establish production capacity or Ethereum performance.

Sources: qa/results/recorded/api-benchmark.json and retrieval-scalability.json

## Slide 10: Gas depends on transaction state



- Receipt gas comes from actual local transactions.
- Local send-to-receipt times measure Hardhat automining.



| Call | Samples | Min gas | Max gas |
| --- | --- | --- | --- |
| createOrder | 4 | 315458 | 468176 |
| fund | 3 | 100018 | 191152 |
| submit | 6 | 92066 | 92090 |
| raiseDispute | 3 | 309702 | 309714 |
| rule.primary | 2 | 166619 | 196370 |
| withdraw.freelancer | 1 | 63776 | 63776 |

Speaker notes: Use the full report for exact receipt hashes and time definitions. No public testnet confirmation times were measured by Member 5.

Sources: qa/results/recorded/transactions.json and gas-summary.json

## Slide 11: Usability needs observed user tasks



- Employers inspect funding and approve deliveries.
- Freelancers distinguish earned credit from withdrawn tokens.
- Arbitrators understand evidence, eligibility and the exact split.
- The study procedure and questionnaire are ready. No participant sessions have run.





Speaker notes: Proposed pilot metrics are unaided completion, task time, errors and 1-5 feedback. Do not imply stakeholder satisfaction from automated tests.

Sources: docs/member5/USER_TESTING.md

## Slide 12: Remaining release gates



- Execute actual MetaMask and accessibility acceptance.
- Observe users and validate public deployment separately.
- Add replay and reorganization recovery, pagination and deployment hardening.
- Address inactive final arbitrators and evidence retention before practical adoption.





Speaker notes: Close by distinguishing the verified local mechanism from production readiness. The 10-minute live script supplies fallback steps when a dependency is unavailable.

Sources: docs/member5/BUG_REPORT.md, USER_TESTING.md and DEMO_SCRIPT.md
