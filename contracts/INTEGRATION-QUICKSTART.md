# TrustMilestone integration quickstart

Use [INTERFACE.md](INTERFACE.md) for full call semantics, state codes and input examples.

## Sepolia deployment

Ethereum Sepolia chain ID **11155111**. MockUSDC is a valueless test token with **6 decimals**.

| Contract | Verified source on Etherscan | ABI from repository root |
| --- | --- | --- |
| MockUSDC | [`0xe9be41b0a0AfE06C29f73a755987249D057E0cFa`](https://sepolia.etherscan.io/address/0xe9be41b0a0AfE06C29f73a755987249D057E0cFa#code) | `contracts/abi/MockUSDC.json` |
| Escrow | [`0xdc50f80954d13665898C1b1c988109eA438BA303`](https://sepolia.etherscan.io/address/0xdc50f80954d13665898C1b1c988109eA438BA303#code) | `contracts/abi/Escrow.json` |
| DisputeResolution (DR) | [`0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1`](https://sepolia.etherscan.io/address/0x27968a1ebFb5A6F8fE133a9A36759b4036c83df1#code) | `contracts/abi/DisputeResolution.json` |

Use `contracts/abi/errors.json` to decode custom errors from the called contract and its dependencies.

## Local run-through

Open both PowerShell terminals in `contracts/`. In **Terminal 1**, install dependencies and leave the node running.

```powershell
npm install
npx hardhat node
```

In **Terminal 2**, deploy to that node.

```powershell
npm run deploy:local
```

The script binds the resolver and asserts all three bindings. Look for `BINDINGS_VERIFIED=true` and use the three addresses printed immediately afterward for both local clients and the seed script.

**Before seeding**, check `SEED_WALLETS_PATH` in `scripts/seed-sepolia.js`. It reuses
`D:/Codex/SC6106/contracts/seed-wallets.env` when both freelancer and arbitrator keys are present.
Otherwise it generates both wallets and creates or overwrites the file. The parent directory
must exist and allow writes for creation. If this path is unsuitable, adjust it in the script
before use. **Never commit the wallet file or any private key.**

For a fresh order, leave `ORDER_ID` unset. The first signer is the employer and needs 1,000 MockUSDC plus ETH for gas and wallet top-ups. In **Terminal 2**, paste only the corresponding local address at each prompt.

```powershell
$env:MOCK_USDC_ADDRESS = Read-Host 'MOCK_USDC_ADDRESS'
$env:ESCROW_ADDRESS = Read-Host 'ESCROW_ADDRESS'
$env:DISPUTE_RESOLUTION_ADDRESS = Read-Host 'DISPUTE_RESOLUTION_ADDRESS'
npx hardhat run scripts/seed-sepolia.js --network localhost
```

Look for `SEED_RESULT=OK`. The [documented Sepolia order](DEPLOYMENT.md#seeded-acceptance-order)
used milestones of 200 / 500 / 300 MockUSDC. The disputed 500 split 350 to the freelancer
and 150 to the employer. After withdrawals, the freelancer received 850, the employer
recovered 150 and Escrow held 0. The script checks final wallet and Escrow balances,
so existing token balances can affect a repeat run.

## Member 3 · Frontend call sequence

Wait for each transaction receipt. Use milestone indices `i` starting at 0.
Send no ETH to Escrow. Use `ethers.parseUnits("350", 6)` for input and
`ethers.formatUnits(amount, 6)` for display.

1. **Employer (client)** calls `Escrow.createOrder(input)`. Read `orderId` from the receipt's `OrderCreated` event. Never predict it from `nextOrderId()`.
2. **Before prompting for approval**, check that `Escrow.token()` matches MockUSDC, `Escrow.resolver()` matches DR and `DR.escrow()` matches Escrow on the selected deployment.
3. **Employer** calls `MockUSDC.approve(escrowAddress, input.totalAmount)`, then `Escrow.fund(orderId)` strictly before the earliest milestone deadline.
4. **Freelancer** checks terms and funding, then calls `Escrow.submit(orderId, i, deliveryHash)` on a Pending milestone before `dueAt`. There is no freelancer confirmation transaction.
5. **Before `reviewEnd`**, the employer calls `Escrow.approveMilestone(orderId, i)` or either party calls `Escrow.raiseDispute(orderId, i, reasonHash)` on the Submitted milestone. Only that milestone freezes during a dispute. Others can continue.
6. **For an Open case**, either party may call `DR.addEvidence(orderId, i, digest)`. The current arbitrator calls `DR.rule(orderId, i, toFreelancer, toEmployer)` with a split totaling the milestone amount.
7. **Each credited party** calls `Escrow.withdraw(orderId)` to collect their entire current order credit, even if other milestones remain active.

Use `Escrow.getOrderWithMilestones(orderId)` for details and `DR.getCase(orderId, i)` for disputes.
Enable withdrawal when `Escrow.claimableOf(orderId, account)` is positive.

## Member 4 · Backend event sync

- Replay Escrow and DR together in block, transaction and log order.
- Key records by chain, deployment, `orderId` and, where applicable, `milestoneId`.
- Deduplicate by transaction hash plus log index. Roll back removed logs on reorgs.

| Contract | Event | Record or update |
| --- | --- | --- |
| Escrow | `ResolverBound` | Resolver binding with reserved `orderId` 0 |
| Escrow | `OrderCreated` | Parties, arbitrators, terms hash, windows, total and milestone count |
| Escrow | `MilestonePlanned` | Milestone amount and `dueAt` |
| Escrow | `OrderCancelled` | Unfunded order cancelled |
| Escrow | `Funded` | All planned milestones become Pending |
| Escrow | `Submitted` | Delivery hash and `reviewEnd` |
| Escrow | `DisputeRaised` | Milestone becomes Disputed |
| DR | `CaseOpened` | Opener, reason hash and `switchAt` |
| DR | `EvidenceAdded` | Author and evidence digest |
| DR | `CaseClosed` | Arbitrator and ruling split |
| Escrow | `Allocated` | Store split, credit parties, mark milestone Settled and increment `settledCount` |
| Escrow | `OrderSettled` | Final allocation complete |
| Escrow | `Withdrawn` | Subtract withdrawn amount from the specified account's credit |

**Only `Allocated` credits balances.** Never credit the `CaseClosed` split again or derive order balances from ERC-20 `Transfer` or `Approval` logs.

## Common pitfalls

- **Timing.** The mining block's timestamp controls deadlines. Approval must precede funding, and one expired milestone blocks funding. Timeouts require transactions.
  - At or after `dueAt`, the employer can call `refundOverdue(orderId, i)` on a Pending item.
  - At or after `reviewEnd`, the freelancer can call `claimReviewTimeout(orderId, i)` on a Submitted item.
  - At or after `switchAt`, only the configured backup can rule. With a zero backup address, the primary remains authorized indefinitely.
- **Payment.** Settlement credits the order first. Withdrawal transfers tokens later. `claimableOf` measures order credit separately from wallet balance. Settled means fully allocated. Show fully paid only when Settled and both parties' credits are zero.
- **Units.** Use 6 decimals everywhere. MockUSDC's `faucet(amount)` caps each call at 10,000 MockUSDC.
- **Privacy.** Keep original terms, deliveries, reasons and evidence off-chain. Submit only nonzero `bytes32` hashes for these materials.
