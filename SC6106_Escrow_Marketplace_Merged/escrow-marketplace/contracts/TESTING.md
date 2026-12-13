# TrustMilestone test evidence

Run from the contracts package with the locked dependencies. Measurements used Node 26.14.0, Hardhat 2.30.0, Solidity 0.8.24 (Paris target), optimizer enabled with 200 runs, and OpenZeppelin Contracts 5.6.1.

## Seeded stateful model-based test

`npm test` includes test/Invariant.test.js. Use `npm run test:invariant` to replay it alone. Each seed (1, 7, 42, 1337, 20261213) starts from the same fixture with two employers, two freelancers and two arbitrators. Mulberry32 selects actions for 160 attempts per seed. The handler plans from the ledger with up to three live orders and schedules the next block explicitly, sometimes jumping to a delivery or review cutoff. When invalid actions are available it samples one with probability 24%, choosing the error category first.

The oracle derives the next state from inputs, caller and scheduled time. It applies transitions only after successful receipts. For expected custom errors it leaves the model unchanged, including the case data written before a rejected split. Every attempt checks:

- Escrow token balance equals remaining funded principal plus all unwithdrawn credits.
- Each participant holds initial tokens minus funding plus cumulative withdrawals.
- The next ID, all orders, milestones, cases and credits for all six accounts match the model. Expected ABI values are cached between changes. Chain responses are read again on every step, including settled items whose allocations must stay fixed.

The model assumes ordinary MockUSDC transfers with no unsolicited deposits. These finite traces do not prove correctness for all inputs. Separate example tests cover malicious transfers, callback rollback, evidence deduplication and exact deadline boundaries. Failures print JSON histories keyed by seed with caller, method, arguments, block time and expected error. The aggregate gates apply across all five seeds.

The full suite passed 57 tests. The 800 randomized attempts included 606 successes and 194 expected reverts.

| Successful call or expected custom error | Observed | Minimum |
|---|---:|---:|
| createOrder | 59 | 20 |
| fund | 49 | 20 |
| submit | 140 | 30 |
| approveMilestone | 33 | 10 |
| raiseDispute | 38 | 10 |
| rule | 33 | 10 |
| refundOverdue | 47 | 10 |
| claimReviewTimeout | 68 | 10 |
| withdraw | 132 | 30 |
| cancelOrder | 7 | 0 |
| Unauthorized | 57 | 10 |
| InvalidMilestoneStatus | 54 | 5 |
| InvalidSplit | 15 | 5 |
| NothingToWithdraw | 62 | 5 |
| DeadlinePassed | 6 | 0 |

## Coverage

The initial `npx hardhat coverage` smoke test passed with solidity-coverage 0.8.17. Instrumenting every randomized state read made the expanded run slow enough to stop after the first seed. The reproducible figures below come from the 56 passing example tests using `npx hardhat coverage --testfiles "test/{Deadlines,Disputes,Escrow,Validation}.test.js"`. The randomized suite ran separately under normal Hardhat execution. Production file results exclude interface and mock rows.

| File | Lines | Branches |
|---|---:|---:|
| Escrow.sol | 100% | 90% |
| DisputeResolution.sol | 100% | 84.62% |
| MockUSDC.sol | 100% | 100% |

## Gas per transaction

Measured `receipt.gasUsed` on a fresh, uninstrumented Hardhat network after `npx hardhat compile`. These figures include transaction overhead and depend on storage state and calldata. Deployment, binding and token allowance approval are outside the table.

| Call in execution order | Gas |
|---|---:|
| Escrow.createOrder (200 / 500 / 300 MockUSDC) | 417,262 |
| Escrow.fund | 166,474 |
| Escrow.submit (0) | 92,066 |
| Escrow.approveMilestone (0) | 120,902 |
| Escrow.submit (1) | 92,078 |
| Escrow.raiseDispute (1, employer) | 309,714 |
| Escrow.submit (2) | 92,078 |
| Escrow.approveMilestone (2) | 86,714 |
| DisputeResolution.rule (1, primary, 350 / 150), including Escrow.resolve | 196,370 |
| Escrow.withdraw (freelancer, 850) | 63,776 |
| Escrow.withdraw (employer, 150) | 41,712 |

The employer funded 1,000 from an initial 1,000,000 and ended with 999,150. The freelancer ended with 850 and escrow with zero. The following PowerShell command reproduces the receipt sequence and prints final balances in six-decimal base units.

```powershell
@'
const { setup, usdc, delivery, reason } = require('./test/fixtures');

async function measure() {
  const { token, escrow, freelancer, employer, primary, dr, input } = await setup();
  const worker = escrow.connect(freelancer);
  async function log(pending) {
    const tx = await pending;
    console.log(tx.data.slice(0, 10), String((await tx.wait()).gasUsed));
  }
  const milestones = [200, 500, 300].map((n, i) => ({
    amount: usdc(n), dueAt: input.milestones[0].dueAt + i,
  }));
  await log(escrow.createOrder({ ...input, totalAmount: usdc(1000), milestones }));
  await token.approve(escrow.target, usdc(1000));
  await log(escrow.fund(1));
  for (let i = 0; i < 3; i++) {
    await log(worker.submit(1, i, delivery));
    await log(i === 1 ? escrow.raiseDispute(1, i, reason) : escrow.approveMilestone(1, i));
  }
  await log(dr.connect(primary).rule(1, 1, usdc(350), usdc(150)));
  await log(worker.withdraw(1));
  await log(escrow.withdraw(1));
  for (const a of [escrow.target, freelancer.address, employer.address]) {
    console.log(String(await token.balanceOf(a)));
  }
}

measure().catch(err => { console.error(err); process.exitCode = 1; });
'@ | node
```
