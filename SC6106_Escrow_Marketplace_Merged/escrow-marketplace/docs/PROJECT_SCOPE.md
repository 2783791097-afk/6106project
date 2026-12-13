# Project Scope — TrustMilestone / Freelance Escrow Marketplace

## Problem

Clients and freelancers make reciprocal commitments at different points in a
fixed-price project. Clients want to avoid releasing payment before acceptable
work is delivered; freelancers want confidence that the agreed funds are
committed. Disagreements about delivery, deadlines or acceptance can delay
settlement.

This project demonstrates a milestone-based escrow workflow. It does not claim
that a smart contract can judge work quality or eliminate fraud.

## Stakeholders

- **Employer / Client:** defines terms, creates and funds an order, reviews
  milestone submissions, raises disputes where eligible and withdraws credits.
- **Freelancer:** reviews the agreed terms, submits milestone delivery hashes,
  may raise disputes and withdraws earned credits.
- **Primary / Backup Arbitrator:** reviews dispute evidence and issues an
  allocation ruling according to the contract's authority-switch rules.
- **Platform operator:** maintains the frontend, API and database projection.
- **Evaluator / Tester:** verifies contract behavior, integration and usability.

## MVP functionality

1. Employer creates an order with 1–10 milestones, milestone amounts and due
   dates, a terms hash, review window and arbitration window.
2. Employer approves MockUSDC spending and funds the order.
3. Freelancer submits a delivery hash for an eligible pending milestone.
4. Employer approves a submitted milestone before its review deadline, or
   either party raises a dispute.
5. Eligible parties may add evidence to an open dispute.
6. The eligible arbitrator rules how the disputed milestone amount is split
   between freelancer and employer.
7. Overdue and review-timeout paths settle eligible milestones according to
   contract rules.
8. Settlement creates withdrawable credits; each party withdraws their own
   credit from Escrow.
9. Frontend reads authoritative contract state; backend indexes verified
   on-chain order and milestone state in PostgreSQL.

## Scope boundaries

- MockUSDC is a valueless demonstration token, not real USDC.
- No fiat payments, cross-chain settlement, credit scoring, lending or insurance.
- No claim of legally binding arbitration.
- No claim that the backend database is authoritative for balances or status.
- No production custody of real customer funds.

## Evaluation indicators

- Contract test pass rate and access-control test outcomes.
- Correctness of milestone settlement allocations and withdrawals.
- Gas used by key contract functions.
- Transaction confirmation time on the selected network.
- API health, sync success and chain/database projection consistency.
- User task completion rate and task completion time.

## Risks and limitations

- A delivery hash proves only that a digest was submitted, not that work is
  authentic or satisfactory.
- Public-chain addresses and transactions are observable.
- Deadline outcomes depend on block timestamps and transaction inclusion.
- An unavailable final arbitrator can leave a dispute unresolved.
- Users need a compatible wallet and test-network gas.
