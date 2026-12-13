# Test Plan

The feature branch includes detailed contract tests and a scenario-based
integration plan. Run the actual commands and record fresh results before
submission; documentation coverage labels are not a substitute for rerunning
the tests on the final merged commit.

## Contract tests

From `contracts/`:

```bash
npm ci
npx hardhat compile
npm test
```

Coverage should include:
- order creation and input validation;
- token approval and exact funding;
- milestone submission, approval and settlement;
- overdue refund and review-timeout paths;
- dispute creation, evidence and arbitrator authority switching;
- split allocation and withdrawals;
- unauthorized actions, duplicate actions and invalid states;
- invariant and failure-path tests.

## Frontend and integration tests

From `frontend/`:

```bash
npm ci
npm run build
```

Then verify with MetaMask on the configured local chain:
- wallet connect and account/network changes;
- employer creates and funds an order;
- freelancer submits a milestone;
- employer approves a milestone;
- parties open a dispute and add evidence;
- eligible arbitrator rules a split;
- each party withdraws its credit;
- timeout and refund actions are available only at valid chain times.

## Backend and database tests

From `backend/`:

```bash
npm ci
npm test
```

Verify PostgreSQL schema initialization, API health, order sync, list/detail
responses, invalid IDs, database outage recovery and consistency against
on-chain reads.

## Performance and user evaluation

Record measured:
- gas used for representative contract actions;
- transaction confirmation time and network;
- API response time;
- successful end-to-end scenario rate;
- task completion time and user feedback.

Do not invent results. Include environment, date, test case, expected result,
actual result, pass/fail, transaction hash and screenshots where appropriate.
