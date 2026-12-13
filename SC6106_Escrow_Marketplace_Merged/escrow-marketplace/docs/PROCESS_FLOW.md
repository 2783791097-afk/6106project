# Process Flow

## Order creation and funding

1. Employer connects MetaMask and enters freelancer, arbitrator addresses,
   agreed terms, review/arbitration windows and 1–10 milestone amounts/deadlines.
2. Frontend hashes the terms off-chain; the hash is passed to `Escrow.createOrder`.
3. Employer approves Escrow to spend the exact MockUSDC total.
4. Employer calls `Escrow.fund(orderId)` before the earliest milestone deadline.
5. Each milestone becomes Pending.

## Milestone delivery and approval

1. Freelancer selects a Pending milestone and submits a delivery hash with
   `Escrow.submit(orderId, index, deliveryHash)` before its due date.
2. Milestone becomes Submitted and a review deadline is set.
3. Employer approves before the review deadline using
   `Escrow.approveMilestone(orderId, index)`.
4. The amount is credited to the freelancer; the freelancer later calls
   `Escrow.withdraw(orderId)` to receive the available credit.

## Timeout paths

- If a Pending milestone reaches its due date without submission, the employer
  may call `Escrow.refundOverdue`.
- If a Submitted milestone reaches its review deadline without approval or
  dispute, the freelancer may call `Escrow.claimReviewTimeout`.
- Eligible settlement credits are withdrawn by the relevant party.

## Dispute path

1. Employer or freelancer raises a dispute on a Submitted milestone using
   `Escrow.raiseDispute`.
2. DisputeResolution records the case and its arbitration window.
3. The parties may add evidence digests using `DisputeResolution.addEvidence`.
4. The primary arbitrator is eligible before the configured switch time. If a
   backup arbitrator is configured, authority switches to the backup at the
   boundary described in `contracts/INTERFACE.md`.
5. The eligible arbitrator calls `DisputeResolution.rule` with the amount
   allocated to the freelancer and employer.
6. Escrow credits the two parties; each party withdraws their own credit.

## State summary

- Order: AwaitingFunding → Active → Settled; AwaitingFunding → Cancelled.
- Milestone: Planned → Pending → Submitted → Settled; Pending may settle by
  overdue refund; Submitted may become Disputed and then Settled.
- Dispute case: None → Open → Closed.

For exact boundary conditions and caller permissions, follow
`contracts/INTERFACE.md`; it is the detailed contract interface specification.
