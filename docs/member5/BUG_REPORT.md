# Defects and limitations

## M5-B01: parser failures return service-unavailable status

Severity: medium. Component: `backend/src/server.js` error middleware.
Reproduced against base source at 75da529 with the production server and real
PostgreSQL/Hardhat dependencies. POST `/api/orders/1/sync` with content-type
application/json and body `{` returns 503. A JSON object containing a 17,000
character string also returns 503. Both requests fail before route execution.
Expected: 400 invalid JSON and 413 payload too large, with safe JSON messages.
Impact: monitoring misclassifies client errors and clients may retry invalid
requests as dependency outages. The generic handler discards body-parser's
error type. Initial observations are preserved in
`qa/results/initial/api-body-observations.json`.

Fix: recognize `entity.parse.failed` and `entity.too.large` before the dependency
error branch. Other RPC/database failures retain 503. M5-API-02 asserts the
two correct statuses, response messages and healthy service after rejection.
Final executed disposition is recorded in TEST_REPORT.md.

## M5-T01 / M5-T02: initial browser test selectors

Test defects, corrected. M5-UI-05 initially searched for a standalone address
text node, while the actual account paragraph includes an `Account` label.
M5-UI-06 searched for `Approve` while the actual button is `Approve & release`.
Initial run: four browser passes and two failures; these failures did not imply
product defects. The corrected selectors match the rendered source. Original
failure log and system results remain under `qa/results/initial/`. Final retest
results are recorded separately; initial failures were not erased or relabeled.

## Existing architecture limitations, not newly fixed defects

| Item | Evidence and consequence | Disposition |
|---|---|---|
| No case/evidence projection | schema has only orders/milestones; API cannot return case reason/switch/evidence history | Query DR and events directly; future schema/API work |
| No API authentication/rate limiting | all four actual routes are public; sync writes only verified chain reads | Local demo only; deployment hardening remains |
| No automatic replay/reorg recovery | snapshot sync is explicitly requested; chain reset can reuse deployment keys | Operator runbook and explicit sync; future event indexing |
| Finite list/dashboard cap | API returns latest 100 first-indexed records; UI reads latest 100 on-chain orders | No pagination; measure separately from full-market capacity |
| Last arbitrator may remain inactive | no appeal or final dispute timeout | Disclose to participants; design work outside Member 5 scope |

Environment observations: sandbox blocked npm network/cache and esbuild ancestor
access. Retrying outside the sandbox succeeded. Docker was installed under the
user profile rather than Program Files. Git identity was initially absent. These
are environment issues, not application failures. No production funds, shared
databases, main-branch changes, fabricated hashes or invented feedback were used.

## M5-CI01: floating runner exceeds locked browser support

The first hosted run 49229913440 at cd66ba5 selected Ubuntu 26.04 for
`ubuntu-latest`. Playwright 1.58.2 explicitly rejected that platform during
browser installation, so system tests were skipped on that run, not passed.
The existing contract job passed its contract step. Pin the new system job to
Ubuntu 24.04, which is supported by the locked package. This affects CI setup
only; Windows local test results remain unchanged. Hosted retest status is
recorded separately from local evidence in [CI_REPORT.md](CI_REPORT.md): both
jobs passed on the rerun at 2f05af0.
