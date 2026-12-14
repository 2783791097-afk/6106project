# Impact, usability and manual acceptance

Status: procedure prepared; no participants recruited, no sessions conducted,
no survey responses collected. Automated browser execution is not user feedback.
Use local funds and a separate browser profile. Obtain consent before recording
screens, task times or quotes; identify participants as P01 etc., never by wallet
seed, email or real name. Allow withdrawal of consent and delete recordings on
the agreed retention date. Keep original work and confidential evidence off chain.

Suggested pilot: recruit at least two volunteers per role, with a mix of wallet
experience. This convenience sample supports formative observations only. Give
a brief neutral training example, then assign different task data. Rotate roles
to reduce prior-task effects and record task order. Do not coach until the
participant requests help; record assisted completions separately. Stop the
clock for infrastructure failures and record those failures explicitly.

| Scenario | Role and instruction | Success observation | Impact question |
|---|---|---|---|
| U-E | Employer: create and fund 200/500/300 order with provided distinct role addresses. Explain which funds remain in custody, then approve item 0 | Correct roles/amounts, confirmed funding, item 0 credited to freelancer | Does committed funding make payment status understandable? |
| U-F | Freelancer: inspect funded terms, submit item 0, wait for approval and withdraw | Delivery hash matches retained text; wallet gains 200; credit becomes zero | Can the user distinguish settlement from received tokens? |
| U-D | Employer/freelancer: dispute item 1 and submit different evidence texts | Only item 1 freezes; evidence transactions confirm; duplicate digest rejects | Is the evidence-retention responsibility clear? |
| U-A | Arbitrator: review supplied evidence, try an invalid total, then rule 350/150 | Invalid split disabled/rejected, correct ruling closes case | Can the arbitrator predict the allocation before signing? |
| U-R | Employer/freelancer: complete item 2 and withdraw remaining credits | Total payout 850/150 and original order total 1000 remain visible | Does the history explain the final outcome? |
| U-X | Unrelated account: attempt a forbidden action; use wrong network and reject a request | Wrong-role writes unavailable or revert; useful error guidance | Does rejection explain how to recover safely? |
| U-O | Operator: stop only the isolated API after a confirmed transaction, restore and retry sync | Chain receipt remains valid, index catches up without another send | Is index recovery operationally feasible? |

For each attempt collect participant code, role, prior wallet experience,
scenario, start/end, completion (unaided/assisted/failed), incorrect actions,
wallet confirmations, observed financial state, infrastructure interruptions,
and optional consented quote. Proposed pilot target: >=80% unaided completion,
all observed final allocations correct, all forbidden operations rejected.
These are future acceptance targets, not measured outcomes.

Questionnaire after each scenario (1 strongly disagree through 5 strongly agree):

1. I understood when funds entered escrow.
2. I could tell the difference between allocated credit and withdrawn tokens.
3. I understood the delivery and review deadlines.
4. The wallet confirmations matched the action I intended.
5. I understood who could decide a dispute at the displayed time.
6. The error messages helped me recover.
7. I could verify the final amounts independently.
8. I would need assistance to repeat this task (reverse interpretation).
9. What was the most confusing step?
10. What would prevent you from using a system like this in practice?

Report individual task outcomes and medians/ranges; include all failures and the
sample size. Do not calculate a SUS score from this custom questionnaire.
Adoption hypotheses to investigate: wallet installation and gas acquisition,
multiple signatures, timing mistakes, loss of off-chain evidence, privacy of
public addresses, lack of appeal, and final-arbitrator inactivity. Financial
transparency and deterministic allocation are demonstrated mechanisms, not
evidence of commercial demand, legal enforceability or reduced fraud.

## Real MetaMask manual gate (Pending)

Use README's separate node/deployment/app terminals. Add local chain 31337,
RPC `http://127.0.0.1:8545`, ETH currency. Import only the node's development
accounts into a disposable profile without recording their keys. Record the
public role addresses and confirm all three contract bindings via health.

1. Load the app without permission, connect, then inspect the requested account
   and site origin in MetaMask. Reject once and reconnect successfully.
2. Select an unsupported network and verify writes stop. Switch back and reconnect.
3. Switch employer/freelancer/primary/backup accounts. Verify old order actions
   clear and the displayed account matches MetaMask after reconnecting.
4. Execute U-E through U-R, inspecting token approval spender/amount and each
   recipient before confirming. Record actual receipt hashes, screenshots, gas
   and final wallet balance deltas. Never capture seed/private-key screens.
5. Reject one transaction. Confirm no new successful receipt or state transition.
   After a confirmed transaction, interrupt only the isolated API, restore and
   press Sync selected order. Verify the wallet does not request a second send.
6. Verify a pending order at dueAt refunds to employer; submitted item at
   reviewEnd credits freelancer; backup is eligible at switchAt. Use fresh local
   orders and controlled local mining, never system-clock assumptions.
7. Keyboard through controls, inspect focus and reading order at 200% zoom,
   use a screen reader for live transaction feedback and errors, and review
   contrast at desktop/mobile widths. Automated label checks alone do not
   establish WCAG compliance.

Record each step Passed/Failed/Blocked/Pending with date, build SHA, browser and
extension versions and evidence location. No actual extension execution is
claimed by the Playwright adapter tests.
