# Requirements traceability

| Requirement | Actual interface / invariant | Automated evidence | Remaining acceptance |
|---|---|---|---|
| R01 deterministic deployment | token/resolver/escrow bindings, health | M5-API-01, REC-01 | Public deployment revalidation |
| R02 order creation/funding | OrderCreated ID; token approval; fund | SYS-01, UI-06 | MetaMask confirmation prompts |
| R03 submission and approval | submit, approveMilestone | SYS-01, UI-06 | Human comprehension of deadlines |
| R04 dispute and evidence | raiseDispute, getCase, EvidenceAdded | SYS-01/02, UI-06; existing Disputes suite | Evidence history absent from API/DB |
| R05 fair split / pull payment | rule, claimableOf, withdraw | SYS-01, UI-06 | Explain allocation versus withdrawal to users |
| R06 unauthorized / duplicate rejection | caller roles, case/milestone status | SYS-01/02; existing Validation/Disputes | No API authentication by design |
| R07 timeouts and arbitration switch | dueAt, reviewEnd, switchAt | SYS-02; existing Deadlines | Real inclusion delay near deadlines |
| R08 database projection correctness | GET/POST financial strings and enums | snapshot oracle in SYS-01/02, DB-01 | No automatic replay/reorg recovery |
| R09 idempotency and atomicity | advisory lock and SQL transaction | DB-01 | Wide-area RPC latency and stress |
| R10 restart / dependency recovery | HTTP 503, persisted snapshots | REC-01 | Host/container restart manual |
| R11 validation / error behavior | app.param and 16 KiB JSON parser | API-01/02, UI-05/07 | See BUG_REPORT.md |
| R12 wallet and dashboard | getContracts, account/network listeners | UI-02 through UI-07 | Actual MetaMask and accessibility audit |
| R13 local performance / gas | response body completion, receipts | PERF-01, transactions.json, API JSON/CSV | Public-network timings and sustained load |
| R14 reproducible deployment and CI | locked installs, service readiness | baseline.json, CI workflow, qa/README.md, successful hosted run in CI_REPORT.md | Public/hosted application deployment remains separate |
| R15 stakeholder impact and adoption | role scenarios and questionnaire | Procedure only, USER_TESTING.md | Recruit and observe participants |

Statuses and counts come from TEST_REPORT.md and its evidence manifest. A requirement
with both automated and manual coverage is only partially accepted until its manual
gate is recorded. Earlier team documentation is supporting context, not new evidence.
