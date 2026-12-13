# TrustMilestone integration guide

Use `abi/MockUSDC.json`, `abi/Escrow.json` and `abi/DisputeResolution.json` with ethers v6.
`abi/errors.json` lists custom errors by contract, signature and selector. Decode a revert
against the called contract and its dependencies, since token and callback errors bubble up.

## Local setup

Run `npm install` and `npm test` in this directory. Start `npx hardhat node` in one
terminal and run `npm run deploy:local` in another. Use the three printed addresses
on that node. Regenerate the ABI files with `npm run export:abi`.
The deployer calls `Escrow.bindResolver(dr)` once after deploying the token, Escrow
and DisputeResolution (DR). Verify `token()`, `resolver()` and DR's `escrow()` before
prompting for approval. The `initializer()` has no further controls after binding.

## Amounts and order creation

- All amounts are unsigned integers in **millionths of a MockUSDC**. Use
  `ethers.parseUnits("350", 6)` and `ethers.formatUnits(amount, 6)`. Send no ETH.
  The deployer receives 1,000,000 tokens. Anyone can call `faucet(amount)` for up
  to 10,000 per call. This token is for demonstrations only.
- Times are Unix UTC seconds. Use the latest block timestamp for comparisons.
  Both windows are durations in seconds from 1 through `MAX_WINDOW()` (31,536,000).
  Deadlines use the timestamp of the block that mines the transaction.
- Agree on the exact bytes to hash off chain. Use nonzero bytes32 values for
  terms, deliveries, reasons and evidence. Keep the originals off chain.
  There is no freelancer confirmation transaction. Verify the immutable terms
  and funded status before working.

The employer calls `createOrder(input)`. Employer, freelancer and primary arbitrator
must be distinct nonzero addresses. Use a fourth distinct address for the backup
or `ethers.ZeroAddress` to disable switching. Supply 1–10 positive amounts that sum
to the total, each with a future deadline. The array need not be sorted.

```js
const units = n => ethers.parseUnits(String(n), 6);
const now = (await provider.getBlock("latest")).timestamp;
const input = {
  freelancer, primaryArbitrator, backupArbitrator, termsHash,
  reviewWindow: 86400, arbitrationWindow: 172800, totalAmount: units(1000),
  milestones: [200, 500, 300].map((n, i) => ({
    amount: units(n), dueAt: now + (i + 1) * 604800
  }))
};
const receipt = await (await escrow.connect(employer).createOrder(input)).wait();
const id = receipt.logs.find(log => log.fragment?.name === "OrderCreated").args.orderId;
await (await token.connect(employer).approve(await escrow.getAddress(), input.totalAmount)).wait();
await (await escrow.connect(employer).fund(id)).wait();
```

Use the emitted ID, since another order may consume `nextOrderId()` first.
Order IDs start at 1. Milestone indices start at 0. Wait for each receipt.

## State and calls

Enum codes follow the listed order starting at zero.

| Entity | Codes | Transitions |
| --- | --- | --- |
| Order | AwaitingFunding, Active, Settled, Cancelled | AwaitingFunding → Active → Settled or AwaitingFunding → Cancelled |
| Milestone | Planned, Pending, Submitted, Disputed, Settled | Planned → Pending → Submitted → Settled. Pending can time out to Settled. Submitted can go through Disputed → Settled. |
| Case keyed by (id, i) | None, Open, Closed | None → Open → Closed |

| Call | Signer and effect |
| --- | --- |
| `cancelOrder(id)` | Employer only while awaiting funding. Planned items remain inactive. |
| `fund(id)` | Employer after token approval, strictly before the earliest deadline. Exact receipt of the total activates all items. |
| `submit(id, i, deliveryHash)` | Freelancer on Pending before dueAt. Sets reviewEnd to submission time plus reviewWindow. |
| `refundOverdue(id, i)` | Employer on Pending at or after dueAt. Credits employer. |
| `approveMilestone(id, i)` | Employer on Submitted before reviewEnd. Credits freelancer. |
| `claimReviewTimeout(id, i)` | Freelancer on Submitted at or after reviewEnd. Credits freelancer. |
| `raiseDispute(id, i, reasonHash)` | Either party on Submitted before reviewEnd. Freezes only this item and calls DR's Escrow-only `openCase(id, i, opener, reasonHash)` atomically. |
| DR `addEvidence(id, i, digest)` | Either party while Open. Each evidence digest may appear once per case. The switch time stays fixed. |
| DR `rule(id, i, toFreelancer, toEmployer)` | Current arbitrator while Open. Both amounts must sum to the item amount. Closes and calls Escrow's DR-only `resolve(id, i, toFreelancer, toEmployer)` atomically. Failure leaves the case Open. |
| `withdraw(id)` | Either party with a positive credit can collect their entire current balance for this order, even while other items remain active. Only the caller receives funds. |

The primary can rule until `switchAt = openedAt + arbitrationWindow`. At that second
and later only the backup can rule if configured. With zero backup the primary
retains authority indefinitely. A dispute remains frozen if the authorized arbitrator
never rules. Timeouts require transactions.

For the example, submit and approve item 0, submit and dispute item 1, then submit
and approve item 2 while the case is open. Call `rule(id, 1, units(350), units(150))`.
After both withdrawals the freelancer has received 850 and the employer has recovered 150.

## Reads and indexing

Use `const { order, milestones } = await escrow.getOrderWithMilestones(id)` for a detail
screen. The same records are available via `getOrder(id)` and `getMilestone(id, i)`.
Use `claimableOf(id, account)` for each withdraw button and DR's `getCase(id, i)` for
the snapshot, switch time and ruling. Missing cases return status None. Invalid
order or milestone reads revert. Settled means fully allocated. Show fully paid
only when the order is Settled and both credits are zero.

Replay both contract addresses in block, transaction and log order. Key records
by chain and deployment, then orderId and milestoneId where applicable. Deduplicate
by transaction hash and log index, and roll back removed logs on reorgs.

- `ResolverBound` uses reserved orderId 0. `OrderCreated` records the parties,
  arbitrators, terms, windows, total and count. `MilestonePlanned` supplies each
  amount and dueAt. `OrderCancelled` ends an unfunded order. `Funded` makes all
  planned items Pending.
- `Submitted` records the delivery hash and reviewEnd. `DisputeRaised` marks the
  item Disputed. DR's `CaseOpened` gives opener, reason and switchAt. Join the
  immutable order fields for the case snapshot. `EvidenceAdded` records the author
  and digest. `CaseClosed` records the arbitrator and split.
- Only `Allocated` credits the two balances and increments settledCount. Store the
  split and mark the item Settled. Kinds are 0 approval, 1 delivery timeout,
  2 review timeout and 3 ruling. `OrderSettled` marks the last allocation.
  Subtract `Withdrawn` from the specified account. Never double count a
  `CaseClosed` split or derive order balances from ERC-20 `Transfer` or `Approval` logs.
