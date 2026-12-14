# Member 5 individual contribution

Member 5 implemented executable system QA rather than replacing the team's
contracts or claiming their existing unit tests. Work began on the clean
feature/member5-testing branch at 75da529b1b615e491355e60401030d6dec75b07c.

Completed implementation:

- Isolated PostgreSQL 16 Compose configuration and a Windows-compatible Node
  harness deploying real local contracts, exposing HTTP JSON-RPC, starting the
  production API/frontend, and cleaning up only its own database/processes.
- Exact chain/API/SQL snapshot oracle; HTTP input/missing-resource checks;
  approval, dispute, evidence, split, withdrawal, timeout and arbitrator
  transition integration; transaction receipt and gas capture.
- Idempotent/concurrent sync, uint256 precision, FK/cascade/atomic rollback,
  deployment namespace, list cap, backend restart and DB/RPC recovery tests.
- Six Playwright browser scenarios, including full local-chain settlement
  through an injected test adapter. Network and rejection responses are
  simulated; the adapter does not implement MetaMask's extension UI.
- API latency/throughput/error benchmarking with JSON/CSV and human summaries,
  retrieval fixture scaling, baseline logging, and receipt metrics.
- Parser-error defect reproduction and a minimal response-status fix with
  regression assertions. Original 503 observations and initial selector
  failures remain separate from final retest evidence.
- Extension of existing CI with locked installs, isolated PostgreSQL, Chromium,
  system tests and failure artifact upload, preserving the existing build job.
- Test planning/traceability, detailed cases, metrics, defect/report materials,
  impact questionnaire, presentation content/generation procedure and timed demo.

Executed validation and exact counts are in TEST_REPORT.md and BASELINE_REPORT.md.
The source SHA and evidence hashes identify the tested revision, rather than
attributing later documentation commits to earlier executions. Git commit and
push outcomes are supplied in the delivery summary and repository history.

Existing team work retained: Solidity implementation, deployment/ABI scripts,
57-test Hardhat suite (including seeded invariants), React components, Express
projection logic and PostgreSQL schema. Existing report claims, coverage figures,
Sepolia hashes and prior feedback were not adopted as new Member 5 evidence.
No new smart-contract unit suite was added because the gap was cross-component
verification.

Outstanding: actual MetaMask extension acceptance, participant recruitment and
questionnaire sessions, full accessibility review, public testnet retiming,
cloud/hosted deployment. Hosted CI passed both jobs at 2f05af0; see CI_REPORT.md.
No participants, survey
responses or public-network measurements are invented. Case/evidence history,
automatic event replay/reorg support and pagination require separate product
changes. See BUG_REPORT.md for the scope and disposition of limitations.
