const fs=require('node:fs');const path=require('node:path');
const {output,root,write}=require('./lib.cjs');
const {load,gasSummary,hash}=require('./evidence.cjs');
// Fail before creating reports if a baseline, hook, cleanup or browser run failed.
const data=load(output);
const {baseline,environment:env,source,system,browser,api,scale,contractCounts}=data;
const gas=gasSummary(data.transactions);
write('gas-summary.json',{network:env.network,chainId:env.chainId,transactions:gas});
write('gas-summary.csv','label,n,minGas,medianGas,maxGas,medianConfirmationMs\n'+gas.map(r=>Object.values(r).join(',')).join('\n')+'\n');
const table=(headers,rows)=>'| '+headers.join(' | ')+' |\n| '+headers.map(()=> '---').join(' | ')+' |\n'+rows.map(r=>'| '+r.join(' | ')+' |').join('\n')+'\n';
const gasTable=table(['Transaction','n','Min gas','Median gas','Max gas','Median local ms'],gas.map(r=>[r.label,r.n,r.minGas,r.medianGas,r.maxGas,r.medianConfirmationMs?.toFixed(2)??'n/a']));
write('gas-summary.md',gasTable);
const reports=process.env.QA_REPORT_DIR?path.resolve(root,process.env.QA_REPORT_DIR):path.join(output,'reports');
if(!reports.startsWith(root+path.sep))throw Error('Report directory must be inside the repository');
fs.mkdirSync(reports,{recursive:true});
const relative=path.relative(root,output).replaceAll('\\','/');
const report=`# Member 5 independently generated test report

Run ID: ${source.runId}. Tested source: \`${source.testedCommit}\`.
Recorded ${env.timestamp}. Exact source bytes and working-tree state are in
\`${relative}/source-manifest.json\`. Runner completion and artifact hashes are
in execution.json. The earlier results/recorded snapshot is preserved.

Environment: ${env.os}, Node ${env.node}, Hardhat ${env.hardhat}, PostgreSQL
${env.postgres}, ${env.cpu}, ${env.logicalCpus} logical CPUs, ${env.memoryGiB.toFixed(1)} GiB RAM.
Playwright ${baseline.playwright}. Browser version is recorded by Playwright installation/runtime evidence.
Network: ${env.network}, chain ${env.chainId}. All measurements are local.

## Actual execution counts

Existing team contract suite: ${contractCounts.passed} passed, ${contractCounts.failed} failed,
${contractCounts.skipped} skipped. New system checks: ${system.length} passed, 0 failed,
0 skipped. This includes the browser launcher. Browser leaf scenarios:
${browser.stats.expected} passed, ${browser.stats.unexpected} failed, ${browser.stats.skipped} skipped.
Compilation, frontend build and backend syntax are build/static checks, not functional test counts.
Tooling regression checks are reported separately in tooling.log and tooling-results.json.

${table(['Check','Result','Elapsed ms'],system.map(s=>[s.id,s.status,s.elapsedMs.toFixed(1)]))}

The full order workflow checks chain/API/SQL equality and actual wallet deltas.
Wrong callers and repeated settlement reject. The browser uses an injected
adapter forwarding transactions to the real Hardhat EVM. Network and rejection
responses are simulated. Actual MetaMask UI acceptance remains manual.
The schema does not store DR evidence/case history; those checks use on-chain reads/events.

## API measurements

${table(['Route','Workers','n','P50 ms','P95 ms','P99 ms','req/s','Errors'],api.rows.map(r=>[r.route,r.concurrency,r.requests,r.p50Ms.toFixed(2),r.p95Ms.toFixed(2),r.p99Ms.toFixed(2),r.throughputRps.toFixed(2),r.errors]))}

${api.samples.length} measured requests, ${api.rows.reduce((s,r)=>s+r.errors,0)} errors.
Five warmups per cell, complete response bodies, nearest-rank percentiles,
closed-loop workers. Truncated/failed response bodies count as transport errors.
Raw samples and elapsed times independently reproduce these calculations.

## Retrieval scalability

${table(['Indexed','Returned','n','P50 ms','P95 ms','P99 ms','req/s','Errors'],scale.rows.map(r=>[r.indexedOrders,r.returnedOrders,r.requests,r.p50Ms.toFixed(2),r.p95Ms.toFixed(2),r.p99Ms.toFixed(2),r.throughputRps.toFixed(2),r.errors]))}

Additional rows are SQL-only clones with milestones. They are not new confirmed
orders. Responses cap at 100. This measures index retrieval, not dashboard RPC
fan-out or unlimited market capacity. Raw elapsedMs now supports throughput verification.

## Gas and confirmation time

${gasTable}

Complete receipt JSON, status, block hash/timestamp and gas are retained for the
instrumented transactions. Successful receipts are independently read again
while the EVM is live. Upper-middle medians are used. Local confirmation time
starts before the send factory and ends at receipt arrival, excluding later
audit reads. Deployments are not timed. Browser transactions are additional
workflow checks and are not included in the instrumented gas table.

## Acceptance limits

This report is emitted only after a successful runner exit and verified cleanup.
No failed input is converted to a pass. Short local measurements cannot establish
public Ethereum inclusion/finality, production capacity or user satisfaction.
Manual/not executed: real MetaMask, full accessibility, participant study,
container/host restart and public deployment/network evaluation. The final audit
report assigns requirement-level statuses and records these gates separately.
Hosted CI evidence in CI_REPORT.md refers to its own commit/run, not this local execution.
`;
fs.writeFileSync(path.join(reports,'TEST_REPORT.md'),report);
const compile=baseline.results.find(r=>r.name==='compile');const build=baseline.results.find(r=>r.name==='frontend-build');
fs.writeFileSync(path.join(reports,'BASELINE_REPORT.md'),`# Independent baseline report

Tested source: ${baseline.testedCommit}. Recorded ${baseline.timestamp}.
Environment: ${baseline.os}, Node ${baseline.node}, ${baseline.arch}.
Working-tree state is explicitly recorded in baseline.json; a clean tree is not assumed.

${table(['Check','Directory','Command','Exit','Classification'],baseline.results.map(r=>[r.name,r.directory,r.command,r.exitCode,r.name==='existing-contract-tests'?'functional regression':'build/static']))}

Compiled files: ${compile.compiledFiles}. Existing tests: ${contractCounts.passed} passed,
${contractCounts.failed} failed, ${contractCounts.skipped} skipped. Frontend Vite
${baseline.vite}: ${build.modules} modules transformed. Backend syntax is a static check.
Runtime health, schema application, local deployment and service recovery were
executed by the separate system run. See its report and transaction evidence.
Docker/npm/WSL versions are not inferred or filled with values from a prior machine.
`);
const files=fs.readdirSync(output).filter(n=>n!=='evidence-manifest.json' && fs.statSync(path.join(output,n)).isFile());
write('evidence-manifest.json',{generated:new Date().toISOString(),runId:source.runId,files:files.map(name=>({path:name,sha256:hash(fs.readFileSync(path.join(output,name)))}))});
console.log('Validated reports generated at '+path.relative(root,reports)+'; historical evidence unchanged');
