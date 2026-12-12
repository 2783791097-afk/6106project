# Project Scope — Decentralized Freelance Escrow Marketplace

## Problem statement
Clients and freelancers may face counterparty risk: a client may pay without receiving acceptable work, while a freelancer may deliver work without receiving payment. This project explores programmable escrow as a transparent way to hold and release funds according to agreed workflow rules. Support this problem statement with credible research, industry evidence or stakeholder interviews before final submission.

## Stakeholders
- Client: creates a work order and deposits funds.
- Freelancer: receives the order and submits work evidence.
- Arbitrator: resolves a disputed order under the simplified project model.
- Platform operator: maintains the interface and service infrastructure.

## MVP features
1. Client creates an order and deposits native testnet currency.
2. Freelancer submits a work-evidence URI.
3. Client releases payment after reviewing the submission.
4. Either party can open a dispute while the order is eligible.
5. Configured arbitrator resolves the dispute; Dispute calls Escrow to pay the selected party.

## Out of scope
Fiat on/off ramps, cross-chain settlement, credit scoring, lending, insurance, legally binding arbitration and production custody of funds.

## Suggested measurable indicators
- Core workflow completion rate across test scenarios.
- Smart contract test pass rate and access-control test results.
- Transaction confirmation time and gas consumption on selected test network.
- User task completion time and usability feedback.
- Correctness of settlement outcomes in dispute scenarios.

## Risks and limitations
Transactions may be irreversible; a URI does not prove work quality; a single arbitrator creates trust and availability risks; legal treatment varies by jurisdiction; public-chain transactions expose wallet addresses and transaction metadata.
