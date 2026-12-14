const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const nearest=(values,p)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*p)-1];
function validateMetrics(data) {
  for(const row of data.rows) {
    const samples=data.samples.filter(s=>row.route!==undefined ? s.route===row.route && s.concurrency===row.concurrency : s.indexedOrders===row.indexedOrders);
    assert.equal(samples.length,row.requests,'raw sample count');
    assert.equal(new Set(samples.map(s=>s.index)).size,row.requests,'unique sample indices');
    assert.ok(samples.every(s=>Number.isFinite(s.latencyMs)&&s.latencyMs>=0));
    for(const [name,p] of [['p50Ms',.5],['p95Ms',.95],['p99Ms',.99]]) assert.equal(row[name],nearest(samples.map(s=>s.latencyMs),p),name);
    assert.equal(row.errors,samples.filter(s=>s.status!==200).length,'error count');
    if(row.errorRate!==undefined)assert.equal(row.errorRate,row.errors/row.requests);
    if(row.elapsedMs!==undefined) assert.ok(Math.abs(row.throughputRps-row.requests*1000/row.elapsedMs)<1e-8,'throughput calculation');
  }
}
function load(directory,options={}) {
  const read=name=>JSON.parse(fs.readFileSync(path.join(directory,name),'utf8'));
  const data={directory,baseline:read('baseline.json'),source:read('source-manifest.json'),environment:read('environment.json'),
    system:read('system-results.json'),browser:read('playwright.json'),transactions:read('transactions.json'),
    api:read('api-benchmark.json'),scale:read('retrieval-scalability.json')};
  const contract=data.baseline.results.find(r=>r.name==='existing-contract-tests');
  const log=fs.readFileSync(path.join(directory,'existing-contract-tests.log'),'utf8');
  data.contractCounts=contract?.counts||{passed:Number(log.match(/(\d+)\s+passing/)?.[1]||0),failed:Number(log.match(/(\d+)\s+failing/)?.[1]||0),skipped:Number(log.match(/(\d+)\s+pending/)?.[1]||0)};
  validate(data);
  if(!options.historical) {
    data.execution=read('execution.json');
    assert.equal(data.execution.exitCode,0,'system runner must exit successfully');
    assert.equal(data.execution.signal,null,'signal-terminated runs are not accepted');
    assert.equal(data.execution.runId,data.source.runId,'run identity');
    for(const name of ['system-results.json','environment.json','source-manifest.json','playwright.json','transactions.json','api-benchmark.json','api-benchmark.csv','retrieval-scalability.json','cleanup.json'])
      assert.ok(data.execution.artifacts.some(f=>f.path===name),'missing artifact fingerprint: '+name);
    for(const file of data.execution.artifacts) assert.equal(hash(fs.readFileSync(path.join(directory,file.path))),file.sha256,'artifact integrity: '+file.path);
    const cleanup=read('cleanup.json');
    assert.equal(cleanup.removed,true,'isolated database removed');
    assert.equal(cleanup.ownedChildrenStopped,true,'owned server processes stopped');
    assert.deepEqual(cleanup.errors,[],'cleanup errors');
    const runner=fs.readFileSync(path.join(directory,'system.log'),'utf8').replace(/\x1b\[[0-9;]*m/g,'');
    const total=Number(runner.match(/(?:ℹ|#)\s+tests\s+(\d+)/)?.[1]);
    assert.equal(total,data.system.length,'runner count must match recorded checks');
  }
  return data;
}
function validate(data) {
  for(const name of ['compile','existing-contract-tests','frontend-build','backend-syntax']) assert.equal(data.baseline.results.find(r=>r.name===name)?.exitCode,0,'baseline failed or missing: '+name);
  assert.ok(data.contractCounts.passed>0,'contract count must come from executed output');
  assert.equal(data.contractCounts.failed,0,'contract failures');
  assert.equal(data.source.testedCommit,data.baseline.testedCommit,'baseline and system source revisions');
  assert.ok(data.system.length>0,'no system checks executed');
  assert.equal(new Set(data.system.map(s=>s.id)).size,data.system.length,'duplicate test identifiers');
  assert.ok(data.system.every(s=>s.status==='passed'),'failed/incomplete system checks');
  assert.ok(data.browser.stats.expected>0,'no browser scenarios executed');
  for(const name of ['unexpected','skipped','flaky']) assert.equal(data.browser.stats[name],0,'browser '+name);
  assert.deepEqual(data.browser.errors,[],'browser runner errors');
  const leaves=[]; const visit=s=>{ for(const spec of s.specs||[])leaves.push(...spec.tests); for(const child of s.suites||[])visit(child); };
  for(const suite of data.browser.suites)visit(suite);
  assert.equal(leaves.length,data.browser.stats.expected,'browser leaf count');
  assert.ok(leaves.every(t=>t.results.length===1 && t.results[0].status==='passed'),'browser leaf outcomes');
  validateMetrics(data.api); validateMetrics(data.scale);
  assert.ok(data.transactions.length>0,'no transaction receipts');
  assert.equal(new Set(data.transactions.map(tx=>tx.hash)).size,data.transactions.length,'duplicate receipt hashes');
  for(const tx of data.transactions) {
    assert.match(tx.hash,/^0x[0-9a-fA-F]{64}$/); assert.ok(BigInt(tx.gasUsed)>0n);
    if(tx.confirmationMs!==undefined)assert.ok(Number.isFinite(tx.confirmationMs)&&tx.confirmationMs>=0);
    if(tx.receipt) { assert.equal(tx.receipt.status,1); assert.equal(tx.receipt.hash,tx.hash); assert.equal(String(tx.receipt.gasUsed),tx.gasUsed); assert.equal(tx.receipt.blockNumber,tx.blockNumber); }
  }
  return data;
}
function gasSummary(transactions) {
  const groups={};for(const tx of transactions)(groups[tx.label]||=[]).push(tx);
  return Object.entries(groups).map(([label,txs])=>{
    const gas=txs.map(tx=>Number(tx.gasUsed)).sort((a,b)=>a-b);
    assert.ok(gas.every(Number.isSafeInteger),'gas summary precision');
    const times=txs.filter(tx=>tx.confirmationMs!==undefined).map(tx=>tx.confirmationMs).sort((a,b)=>a-b);
    return {label,n:gas.length,minGas:gas[0],medianGas:gas[Math.floor(gas.length/2)],maxGas:gas.at(-1),medianConfirmationMs:times.length?times[Math.floor(times.length/2)]:null};
  });
}
module.exports={load,validate,validateMetrics,gasSummary,hash,nearest};
