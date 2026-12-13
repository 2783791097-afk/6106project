# TrustMilestone security review

Scope: local Hardhat build of Escrow, DisputeResolution, MockUSDC and their interfaces at c628165. Slice 2 changes tests and documentation only. No deployment or independent audit is implied.

## Static analysis

From the contracts package on Windows, with Python 3.12.10, Slither 0.11.6, Hardhat 2.30.0 and Solidity 0.8.24:

```powershell
python -m venv ..\..\.slither-env
..\..\.slither-env\Scripts\python.exe -m pip install --no-cache-dir slither-analyzer
$env:PATH="$(Resolve-Path ..\..\.slither-env\Scripts);$env:PATH"
$env:PYTHONUTF8='1'
slither . --compile-force-framework hardhat --exclude-dependencies --filter-paths mocks --disable-color
```

The recorded run compiled the Hardhat project, filtered dependencies and test mocks from findings, and reported 20 contracts analyzed, 102 detectors and 9 results. Raw output is local at `D:\Codex\sc6106-contracts\slither-raw.txt`. All nine are accepted below. No Solidity fix or regression for a contract defect was indicated.

| # | Detector and location | Disposition and rationale |
|---|---|---|
| 1 | timestamp, DisputeResolution.rule L49 | Accepted. At switchAt the configured backup takes over. With a zero backup the primary stays authorized. A primary ruling mined late may lose authority. |
| 2 | timestamp, Escrow._validate L82 | Accepted. Every dueAt must still be in the future at inclusion. A stale plan reverts before an order is created. |
| 3 | timestamp, Escrow.fund L101 | Accepted. One expired item blocks the entire funding transaction before transfer. The employer can cancel the unfunded order. |
| 4 | timestamp, Escrow.submit L115 | Accepted. Delivery must land strictly before dueAt. A late submission leaves the pending item refundable. |
| 5 | timestamp, Escrow.approveMilestone L126 | Accepted. Approval closes at reviewEnd, when the freelancer's timeout route becomes available. |
| 6 | timestamp, Escrow.claimReviewTimeout L133 | Accepted. Only the freelancer can settle a still-submitted item at or after reviewEnd. A disputed item cannot use this route. |
| 7 | timestamp, Escrow.refundOverdue L140 | Accepted. At dueAt only an undelivered pending item can be refunded by the employer. The submission interval ends at that same boundary. |
| 8 | timestamp, Escrow.raiseDispute L147 | Accepted. Either party can dispute before reviewEnd. A dispute mined at the cutoff fails, preserving the timeout route. |
| 9 | naming-convention, IEscrow.MAX_WINDOW L110 | Accepted style exception. The interface matches the generated getter for the public constant. Renaming would change the frozen selector. |

The eight clock checks use block time for deadlines. Inclusion delays and block timing can change the outcome near a cutoff. Allow a margin when choosing windows and sending transactions. See test/Deadlines.test.js for boundary cases and test/Validation.test.js for expired or unsorted plans. Arbitration still depends on the eligible arbitrator acting. An inactive last arbitrator can leave a disputed item locked.

## Dependency audit

Run `npm audit`, `npm audit --json` for dependency effects, and `npm audit --omit=dev` in this package. Snapshot with npm 11.21.3 and the checked-in lockfile:

| Scope | Critical | High | Moderate | Low | Info | Total |
|---|---:|---:|---:|---:|---:|---:|
| Full | 0 | 12 | 16 | 22 | 0 | 50 |
| Production only | 0 | 0 | 0 | 0 | 0 | 0 |

The 50 counts include dependent packages flagged through their dependencies. The two flagged direct roots are the starter's @nomicfoundation/hardhat-toolbox (high) and hardhat (low), present at 9357ab4. The other 48 are indirect in the development tree. Neither dotenv nor the added @openzeppelin/contracts was flagged. This attributes the dependency paths to the starter, without assuming its historical audit count.

These packages run on the development host during compilation, testing or deployment. Their JavaScript is absent from deployed EVM bytecode. A compromised toolchain could still affect artifacts or signing operations. Keep test keys isolated, review dependency updates separately and rerun both audits before deployment. No dependency versions changed. Advisory counts can change over time.

## Independent blind review (slice 3)

An independent reviewer received only the spec and the `.sol` sources (no test results, no prior dispositions) and returned **no P0** and a deployable verdict. The eight P1 items below are recorded, not fixed, per the review cap policy; none blocks Sepolia deployment.

| # | Location | Item | Disposition |
|---|---|---|---|
| 1 | DisputeResolution.rule | With no backup arbitrator, the primary stays authorized past `switchAt`; spec wording said backup-only after `switchAt` | Accepted behavior (also noted in Slither #1 above); align spec/report wording: zero backup means no time limit on the primary |
| 2 | Escrow.resolve | No `kind` parameter; `AllocationKind.Ruling` is hardcoded instead of caller-supplied `kind == 3` | Accepted, safer than spec; align design docs |
| 3 | Escrow._validate | Role addresses are not checked against `address(this)` / `resolver`; a party or arbitrator set to a contract address locks funds | Recorded; frontend must display arbitrators prominently and prompt off-chain confirmation before work starts |
| 4 | Escrow._validate | `dueAt` has no upper bound (windows are capped, due dates are not) | Recorded; only the employer's own funds can be locked this way |
| 5 | IEscrow.MAX_WINDOW | 365 days is large for a demo/testnet deployment | Recorded; state the value in the report |
| 6 | Views | No on-chain cumulative funded/withdrawn counters and no `getLedger` / `getOrderSummary`; `getOrderWithMilestones` + `claimableOf` are provided instead | Recorded; conservation is asserted by the seeded invariant tests against a ledger oracle |
| 7 | Tests | Reviewer could not see tests and listed boundary/negative cases to prove | Already covered by the 57-test suite (deadline boundaries, unauthorized resolve, repeat case/ruling, acceptance order 850/150, faulty-token modes, dispute isolation) |
| 8 | Deployment | Binding cannot exclude a malicious resolver chosen by the initializer | Accepted deployer-trust item; deploy and bind in one script run, verify resolver source on Etherscan, show `resolver()` in the demo |
