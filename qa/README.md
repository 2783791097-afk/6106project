# Member 5 executable system QA

Run in PowerShell from the repository root. Node 22 is the repository target;
the recorded Windows run used Node 24.18.0. Use `npm.cmd` / `npx.cmd` when
PowerShell blocks npm.ps1. Linux CI uses `npm` and `npx`.

```powershell
npm.cmd ci --prefix contracts
npm.cmd ci --prefix backend
npm.cmd install --no-package-lock --prefix frontend
npm.cmd ci --prefix qa
npx.cmd --prefix qa playwright install chromium
docker compose -p member5-qa -f qa/compose.yaml up -d --wait
node qa/baseline.cjs
node qa/run.cjs
```

If Docker is missing from PATH, use the actual Docker Desktop executable path.
On the recorded host it is
`C:\Users\Zimeng Tang\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe`.
Do not change PowerShell's system execution policy to run npm.

The merged frontend also has a Bun-based unit suite. Run `bun install --frozen-lockfile && bun test` from `frontend/` before the browser checks. The Playwright browser checks in this merged branch are smoke checks for the modular EscrowFlow UI; the earlier six-scenario browser evidence in `docs/member5/TEST_REPORT.md` was collected against the previous single-page UI and must be treated as historical baseline evidence.

The harness connects to loopback PostgreSQL port 55432 using only the disposable
Compose credentials in `qa/compose.yaml`. Optional `TEST_DATABASE_ADMIN_URL` must
point to a dedicated loopback test server with permission to create databases.
Never point it at the application's database server. Each invocation creates a
unique database, applies the real schema twice and destroys that database after
closing its own server processes. Fault injection changes only that database.
If abruptly interrupted, inspect the unique database name before manual cleanup.
The harness rejects non-loopback administrators and remote benchmark targets.

The local chain is the real Hardhat in-process EVM, exposed to the production
backend and browser through an HTTP JSON-RPC bridge. It deploys fresh contracts
and verifies their bindings via the production health check. No signing key is
read from `.env` or written to evidence. Browser accounts are unlocked local test
accounts behind a test-only injected adapter. This is genuine local contract
execution, but it does not automate the MetaMask extension or its permission UI.

Tests run serially because timestamps and infrastructure faults share a fixture.
They use receipts and emitted IDs, not assumed future IDs. They assert chain,
POST response, GET detail, GET list and SQL fields independently. Dispute cases
and evidence are checked on-chain: the actual API/schema does not index them.

`results/latest/` contains baseline logs, structured system results, complete
transaction receipts with gas, API samples/percentiles, browser JSON and screenshots.
Failure traces are in `test-results/`. Reports never treat a skipped or blocked
check as passed. Saved submission evidence lives under `results/recorded/`.

The integrated run executes benchmarks with 60 measured requests at each of
1, 4 and 8 workers, after five warmups per endpoint/cell. To measure an already
running local application separately:

```powershell
$env:QA_API_URL = 'http://127.0.0.1:4000'
$env:QA_REQUESTS = '100'
node qa/benchmark.cjs
Remove-Item Env:QA_API_URL, Env:QA_REQUESTS
```

Do not run the standalone benchmark against a stopped harness. Integrated
browser tests require its generated, ignored `runtime.json` and live servers;
use `node qa/run.cjs` for a complete run. Port 15173 must be free. Other servers
use random free ports. To stop the dedicated test container when finished:

```powershell
docker compose -p member5-qa -f qa/compose.yaml down
```

See [the report](../docs/member5/TEST_REPORT.md),
[manual wallet acceptance](../docs/member5/USER_TESTING.md) and
[the demonstration checklist](../docs/member5/DEMO_CHECKLIST.md).

After a complete run, regenerate and archive evidence with `node qa/report.cjs`.
Then run `node qa/presentation.cjs` to update the complete 12-slide Markdown,
JSON source, speaker notes and offline HTML presentation in `docs/member5/`.
Use Left/Right arrow keys in the HTML presentation to move between slides.
To generate an editable PowerPoint file on a Windows machine with PowerPoint
desktop installed:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File qa/Generate-Presentation.ps1
```

That command applies execution policy only to its process. The script uses native
PowerPoint text and tables, includes speaker notes, refuses to overwrite an
existing output and closes only its own COM instance. PowerPoint was not installed
on the recorded host, so PPTX generation is a reproducible manual step, not an
executed validation. The HTML presentation and complete content are available
without Office. Review slide fit in the generated PPTX before presenting.
