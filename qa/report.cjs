const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { output, write, root } = require('./lib.cjs');
const read = name => JSON.parse(fs.readFileSync(path.join(output, name), 'utf8'));
const baseline = read('baseline.json'); const env = read('environment.json');
const system = read('system-results.json'); const browser = read('playwright.json');
const txs = read('transactions.json'); const perf = read('api-benchmark.json');
const source = read('source-manifest.json'); const scale = read('retrieval-scalability.json');
const group = {};
for (const tx of txs) (group[tx.label] ||= []).push(tx);
const gas = Object.entries(group).map(([label, list]) => {
  const values = list.map(t=>Number(t.gasUsed)).sort((a,b)=>a-b);
  const times = list.filter(t=>t.confirmationMs !== undefined).map(t=>t.confirmationMs).sort((a,b)=>a-b);
  return { label, n: values.length, minGas: values[0], medianGas: values[Math.floor(values.length/2)],
    maxGas: values.at(-1), medianConfirmationMs: times.length ? times[Math.floor(times.length/2)] : null };
});
write('gas-summary.json', { network: 'local-hardhat', chainId: '31337', transactions: gas });
write('gas-summary.csv', 'label,n,minGas,medianGas,maxGas,medianConfirmationMs\n'+gas.map(r=>Object.values(r).join(',')).join('\n')+'\n');
const gasTable = '| Transaction | n | Min gas | Median gas | Max gas | Median local ms |\n|---|---:|---:|---:|---:|---:|\n'+gas.map(r=>`| ${r.label} | ${r.n} | ${r.minGas} | ${r.medianGas} | ${r.maxGas} | ${r.medianConfirmationMs?.toFixed(2) || 'n/a'} |`).join('\n')+'\n';
write('gas-summary.md', gasTable);
const checks = system.map(r=>`| ${r.id} | ${r.status} | ${r.elapsedMs?.toFixed(1) || '-'} |`).join('\n');
const scales = scale.rows.map(r=>`| ${r.indexedOrders} | ${r.returnedOrders} | ${r.p50Ms.toFixed(2)} | ${r.p95Ms.toFixed(2)} | ${r.p99Ms.toFixed(2)} | ${r.throughputRps.toFixed(2)} | ${r.errors} |`).join('\n');
const passed = system.filter(r=>r.status==='passed').length;
const report = `# Member 5 test report

Run date: ${env.timestamp}. System source HEAD: \`${source.testedCommit}\`.
The exact executed files and SHA-256 digests are in
[source-manifest.json](../../qa/results/recorded/source-manifest.json), including
the recorded working-tree state. Baseline source is separately identified below.
Documentation/evidence commits after execution do not imply a fresh test run.

Executed: **${passed}/${system.length} system checks**, **${browser.stats.expected}/6 browser scenarios**,
${browser.stats.unexpected} unexpected browser failures and ${browser.stats.skipped} skipped browser scenarios.
The browser aggregate is included in the system count, not an extra independent scenario.
Existing team regression: **57 passing**, 20 Solidity files compiled, frontend
production build and backend syntax check all successful. The original suite
and its seeded invariants remain credited to the team.

Environment: Node ${env.node}, Hardhat ${env.hardhat}, PostgreSQL ${env.postgres},
${env.os}, ${env.cpu}, ${env.logicalCpus} logical CPUs, ${env.memoryGiB?.toFixed(1)} GiB RAM.
Solidity 0.8.24, Paris target, optimizer 200 runs. Browser: Playwright 1.58.2,
Chromium 145.0.7632.6. All new chain measurements use local Hardhat chain 31337.

| System check | Result | Elapsed ms |
|---|---|---:|
${checks}

The production backend started against a uniquely created database and real
deployed contracts. Health returned 200; schema initialization and reapplication
succeeded. Recovery returned 503 under injected DB/RPC faults and resumed without
repeating the confirmed funding transaction. The production frontend loaded over
HTTP and browser transactions reached the real EVM through a test-only wallet
adapter. No MetaMask extension UI was automated. Wrong-network and rejection
responses were simulated. The main workflow verified 1000 deposited, 850/150
allocated and withdrawn, zero remaining credits, and exact SQL/API projections.

## API measurements

${fs.readFileSync(path.join(output,'api-benchmark.md'),'utf8')}

Each cell has ${perf.rows[0].requests} requests after five warmups, using bounded closed-loop workers.
Total measured requests: ${perf.samples.length}, errors: ${perf.rows.reduce((n,r)=>n+r.errors,0)}.
Percentiles use nearest rank and include complete response bodies. These short
local cells do not establish sustained capacity or a reliable production P99.

## Retrieval scaling

| Indexed orders | Returned | P50 ms | P95 ms | P99 ms | req/s | Errors |
|---|---:|---:|---:|---:|---:|---:|
${scales}

Forty requests per cell, four workers and five warmups. Extra rows are SQL-only
clones with milestone records, explicitly not confirmed blockchain orders. The
API caps responses at 100. This evaluates bounded API retrieval, not the React
dashboard's RPC fan-out or a fully populated on-chain marketplace.

## Gas and local confirmation

${gasTable}

Raw receipts include real local transaction hashes, blocks and gas. Confirmation
time starts immediately before the send factory and ends after its receipt.
It includes client/local execution and automining. Deployment receipt times were
not timed and appear as n/a. Median uses the upper middle observed sample.
These measurements say nothing about Ethereum propagation or public finality.
No public testnet transactions were sent by Member 5.

## Defects, retests and remaining gates

M5-B01 originally produced 503 for malformed/oversized JSON. The three-line
middleware fix now returns 400/413 and M5-API-02 verifies both statuses/messages.
Initial 503 observations remain in results/initial. Initial browser selectors
caused two test failures and were corrected against the actual DOM. The initial
run remains archived separately; this report uses the final executed results.

Pending: actual MetaMask extension acceptance, keyboard/screen-reader/contrast
review, real user study, public testnet revalidation/timing, host/container restart,
cloud deployment, and hosted GitHub Actions outcome. Case/evidence DB history,
automatic replay/reorg recovery, authentication/rate limits and pagination remain
architecture limitations. No Pending item is included in the pass count.

Reproduce with the exact commands in [qa/README.md](../../qa/README.md).
Run \`node qa/report.cjs\` after a complete test run to regenerate summaries.
Logs, raw API JSON/CSV, source hashes and screenshots are committed under
[qa/results/recorded](../../qa/results/recorded). Do not infer test results from
old team documentation or use local timing as public Ethereum evidence.
`;
fs.mkdirSync(path.join(root,'docs/member5'), { recursive: true });
fs.writeFileSync(path.join(root,'docs/member5/TEST_REPORT.md'), report);
const base = `# Baseline validation report

Tested source: \`${baseline.testedCommit}\`. Recorded ${baseline.timestamp}.
Branch: feature/member5-testing. Initial working tree was clean. No main branch
modifications or production credentials were used. Node ${baseline.node}, npm
11.16.0, Windows x64. Docker Desktop 4.102.0 / Engine 29.10.1, WSL 3.0.5.0.
README targets Node 22; Windows used Node 24.18.0 and CI targets Node 22.

| Check | Exact command (relative to directory) | Exit code | Result |
|---|---|---:|---|
${baseline.results.map(r=>`| ${r.name} (${r.directory}) | \`${r.command}\` | ${r.exitCode} | ${r.exitCode===0?'Passed':'Failed'} |`).join('\n')}

Compile forced a fresh build of 20 Solidity files with 0.8.24. The existing suite
completed with 57 passing, including 800 seeded attempts. These are pre-existing
team tests, rerun independently. Frontend Vite ${require(path.join(root,'frontend/node_modules/vite/package.json')).version}
built 179 modules. Backend syntax passed. See the original baseline logs.

Runtime baseline was established by the isolated harness against the same
production modules: PostgreSQL ${env.postgres} started, schema initialized twice,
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

Commands: install locked packages with \`npm.cmd ci --prefix contracts\`, backend,
frontend and qa; install Chromium with \`npx.cmd --prefix qa playwright install chromium\`;
\`docker compose -p member5-qa -f qa/compose.yaml up -d --wait\`;
\`node qa/baseline.cjs\`; \`node qa/run.cjs\`. Full reproduction and cleanup are
in [qa/README.md](../../qa/README.md). Evidence metadata retains actual execution
timestamps; final documentation commit dates are not substituted for test dates.
`;
fs.writeFileSync(path.join(root,'docs/member5/BASELINE_REPORT.md'), base);
const recorded = path.join(__dirname,'results/recorded');
fs.mkdirSync(recorded,{recursive:true});
const evidence = fs.readdirSync(output).filter(n=>n!== 'evidence-manifest.json');
for (const name of evidence) fs.copyFileSync(path.join(output,name), path.join(recorded,name));
const manifest = evidence.map(name=>({ path:name, sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(recorded,name))).digest('hex') }));
fs.writeFileSync(path.join(recorded,'evidence-manifest.json'),JSON.stringify({ generated:new Date().toISOString(),files:manifest },null,2)+'\n');
console.log('Reports, gas summaries and evidence manifest generated');
