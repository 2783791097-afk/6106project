# Baseline validation report

Tested source: `519001a30fbe4a24a52fad053a769da0885962a0`. Recorded 2026-12-14T06:41:25.483Z.
Branch: feature/member5-testing. Initial working tree was clean. No main branch
modifications or production credentials were used. Node v24.18.0, npm
11.16.0, Windows x64. Docker Desktop 4.102.0 / Engine 29.10.1, WSL 3.0.5.0.
README targets Node 22; Windows used Node 24.18.0 and CI targets Node 22.

| Check | Exact command (relative to directory) | Exit code | Result |
|---|---|---:|---|
| compile (contracts) | `node node_modules/hardhat/internal/cli/cli.js compile --force` | 0 | Passed |
| existing-contract-tests (contracts) | `node node_modules/hardhat/internal/cli/cli.js test` | 0 | Passed |
| frontend-build (frontend) | `node node_modules/vite/bin/vite.js build` | 0 | Passed |
| backend-syntax (backend) | `node --check src/server.js` | 0 | Passed |

Compile forced a fresh build of 20 Solidity files with 0.8.24. The existing suite
completed with 57 passing, including 800 seeded attempts. These are pre-existing
team tests, rerun independently. Frontend Vite 5.4.21
built 179 modules. Backend syntax passed. See the original baseline logs.

Runtime baseline was established by the isolated harness against the same
production modules: PostgreSQL 16.16 (Debian 16.16-1.pgdg13+1) started, schema initialized twice,
MockUSDC/Escrow/DR deployed on local chain 31337, bindings verified through health,
production Express server started and healthy, and Vite was reachable in Chromium.
Local deployment receipts and actual hashes are in transactions.json. No persistent
application .env or shared volume was changed. qa/compose.yaml starts a separate
test PostgreSQL container on 55432, with a unique per-run database. The normal
application compose.yaml at 5432 was inspected but not started against its shared
volume. The runner uses an HTTP bridge to an actual Hardhat EVM rather than the
README's separately launched node process. Public Sepolia was not revalidated.

Initial environment blockers and resolutions: npm.ps1 execution policy was
avoided using npm.cmd; sandbox EACCES during dependency download and esbuild
ancestor access required approved execution outside the sandbox; Docker was found
under the user-profile DockerDesktop resources/bin path. WSL access also required
execution outside the sandbox. Git index writes required approved access and Git
initially lacked author configuration. All application baselines above eventually
executed successfully. Hosted CI, real wallet extension and human acceptance
remain unexecuted local-environment gates, not passed baselines.

Commands: install locked packages with `npm.cmd ci --prefix contracts`, backend,
frontend and qa; install Chromium with `npx.cmd --prefix qa playwright install chromium`;
`docker compose -p member5-qa -f qa/compose.yaml up -d --wait`;
`node qa/baseline.cjs`; `node qa/run.cjs`. Full reproduction and cleanup are
in [qa/README.md](../../qa/README.md). Evidence metadata retains actual execution
timestamps; final documentation commit dates are not substituted for test dates.
Hosted CI later passed at 2f05af0; see [CI_REPORT.md](CI_REPORT.md) for that
separate Linux verification and its earlier runner-compatibility failure.
