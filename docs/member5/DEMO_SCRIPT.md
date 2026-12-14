# Timed 10-minute English demonstration

Responsibilities below identify roles, not unconfirmed team assignments. Assign
names during rehearsal. Use the verified build and local funds. Prepare a fresh
deployment and manually accepted MetaMask profile beforehand. The demonstration
does not include installing dependencies. One operator may switch accounts if
the team has only one screen, announcing each role before acting.

| Time | Presenter responsibility | Spoken cue and live action | Expected outcome / backup |
|---|---|---|---|
| 00:00-00:45 | Problem / Member 1 | “Employers want accepted work before paying. Freelancers want proof that funds are committed. Our prototype escrows a fixed project budget and releases each milestone independently.” | Show problem slide. Explain MockUSDC has no value |
| 00:45-01:30 | Architecture / Member 1 | “The wallet signs transactions. Escrow holds tokens and allocates credits. DisputeResolution checks the eligible arbitrator. The API stores a verified snapshot in PostgreSQL.” Show diagram and successful health request | Show matching deployment addresses. If health fails, use saved evidence and state live dependency failure |
| 01:30-03:00 | Employer / Member 3 | Connect employer, verify account/network, create default 200/500/300 order with freelancer and arbitrators. Confirm create, allowance and fund separately. “Funding commits 1000 tokens. The original order ID comes from its receipt.” | Active order, three Pending items, real hash. If a wallet action fails, inspect receipt before retrying. Fund existing order rather than creating another |
| 03:00-04:00 | Freelancer / Member 4 | Switch and reconnect. Submit item 0 with a retained delivery note. Employer reconnects and approves. “Approval creates credit. Withdrawal moves tokens to the freelancer.” | Settled item 0, credit 200. If switch is slow, show the account reset and continue from prepared local order |
| 04:00-05:30 | Parties / Members 3 and 4 | Freelancer submits item 1. Employer disputes and adds evidence. Submit and approve item 2 while item 1 is frozen. “The dispute affects one milestone. The others can still settle.” | [Settled,Disputed,Settled], credit 500, Open case. Use saved screenshot/receipt sequence if extension blocks |
| 05:30-06:30 | Arbitrator / Member 2 | Switch primary, reconnect, enter 350/149 to show disabled invalid split. Correct to 350/150 and rule. “The split must conserve the disputed amount. At the switch time only the backup may rule.” | Closed case, three settled items, credits 850/150. Show deadline test evidence for switch boundary rather than waiting live |
| 06:30-07:30 | Parties / Members 3 and 4 | Withdraw as freelancer, then employer. “The order total stays 1000. The freelancer receives 850 and employer recovers 150.” | Both credits zero and fully paid indicator. Compare wallet deltas and API snapshot. Never claim escrow zero if unrelated orders remain funded |
| 07:30-08:30 | QA / Member 5 | Show current TEST_REPORT and raw machine evidence. “The existing 57 contract tests are team work. Member 5 adds HTTP, database, recovery and browser integration. Browser sends reach real local contracts through a test adapter. Actual MetaMask acceptance is a separate gate.” | Explain actual pass/fail counts from the report. If time allows, show one API sync; avoid running entire suite live |
| 08:30-09:15 | Evaluation / Member 5 | Show measured API percentiles and gas table. “These timings measure local Hardhat and Docker. They do not estimate Ethereum finality or production capacity.” Explain 100-row cap and direct chain dashboard reads | Show JSON/CSV source. If measurement file unavailable, omit numbers and label it unavailable |
| 09:15-10:00 | Impact / Member 5 and close | “The mechanism makes deposits and allocations inspectable. Human arbitration still judges work. Wallet friction, evidence retention, no appeal and inactive arbitrators limit adoption. Our questionnaire is ready, but no participants have tested it yet.” | List next steps: manual wallet study, replay/reorg handling, pagination, deployment hardening. Finish by 10:00 |

Backup rules: a confirmed transaction is never resent merely because sync fails.
Use Sync selected order after recovery. Show saved evidence as a recorded run,
including its date and tested SHA. Never present it as a successful live operation.
If local chain resets, redeploy all three contracts and update both clients
together. Do not spend demonstration time repairing stale deployment/database
state; use the clearly labeled recording/screenshots and log the incident.
