const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const http=require('node:http');
const {spawnSync}=require('node:child_process');const {randomUUID}=require('node:crypto');
const {load,validate,validateMetrics,gasSummary}=require('./evidence.cjs');
const {exitStatus,root}=require('./lib.cjs');const {sample}=require('./benchmark.cjs');
const recorded=path.join(__dirname,'results/recorded');
const fixture=()=>load(recorded,{historical:true});
test('audit tooling: historical raw API and gas summaries reproduce exactly',()=>{
  const data=fixture();
  assert.deepEqual(gasSummary(data.transactions),JSON.parse(fs.readFileSync(path.join(recorded,'gas-summary.json'))).transactions);
});
test('audit tooling: baseline failure cannot produce a successful report',()=>{
  const dir=path.join(__dirname,'results/audit/.scratch',randomUUID());fs.mkdirSync(dir,{recursive:true});
  for(const name of ['baseline.json','source-manifest.json','environment.json','system-results.json','playwright.json','transactions.json','api-benchmark.json','retrieval-scalability.json','existing-contract-tests.log'])fs.copyFileSync(path.join(recorded,name),path.join(dir,name));
  const base=JSON.parse(fs.readFileSync(path.join(dir,'baseline.json')));base.results.find(r=>r.name==='existing-contract-tests').exitCode=1;
  fs.writeFileSync(path.join(dir,'baseline.json'),JSON.stringify(base));
  const child=spawnSync(process.execPath,['qa/report.cjs'],{cwd:root,env:{...process.env,QA_RESULTS_DIR:path.relative(root,dir)},encoding:'utf8'});
  assert.notEqual(child.status,0);assert.match(child.stderr,/baseline failed or missing/);
  assert.equal(fs.existsSync(path.join(dir,'reports/TEST_REPORT.md')),false);
});
test('audit tooling: signal termination and unknown child exit fail closed',()=>{
  assert.equal(exitStatus(null,'SIGTERM'),1);assert.equal(exitStatus(null,null),1);
  assert.equal(exitStatus(1,null),1);assert.equal(exitStatus(0,null),0);
});
test('audit tooling: failed, empty and duplicate system results reject',()=>{
  const data=fixture();data.system[0].status='failed';assert.throws(()=>validate(data),/failed\/incomplete/);
  data.system=[];assert.throws(()=>validate(data),/no system checks/);
  const duplicate=fixture();duplicate.system.push(duplicate.system[0]);assert.throws(()=>validate(duplicate),/duplicate test/);
});
test('audit tooling: skipped or absent browser execution rejects',()=>{
  const data=fixture();data.browser.stats.skipped=1;assert.throws(()=>validate(data),/browser skipped/);
  const absent=fixture();absent.browser.suites=[];assert.throws(()=>validate(absent),/browser leaf count/);
});
test('audit tooling: altered percentile, throughput and sample count reject',()=>{
  for(const field of ['p95Ms','throughputRps','requests']){
    const data=fixture().api;data.rows[0][field]+=1;assert.throws(()=>validateMetrics(data));
  }
});
test('audit tooling: truncated HTTP 200 body counts as failure, complete body succeeds',async()=>{
  const server=http.createServer((req,res)=>{
    if(req.url==='/broken'){res.writeHead(200,{'content-length':'100'});res.flushHeaders();res.write('x');setTimeout(()=>res.destroy(),25);}
    else res.end('complete');
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try {const url=`http://127.0.0.1:${server.address().port}`;
    const broken=await sample(url+'/broken');assert.equal(broken.status,0);assert.ok(broken.error);
    assert.equal((await sample(url+'/ok')).status,200);
  } finally {server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('audit tooling: inherited public network setting is overridden before Hardhat loads',()=>{
  const child=spawnSync(process.execPath,['-e',"require('./qa/harness.cjs'); const {createRequire}=require('node:module'); console.log(createRequire(process.cwd()+'/contracts/package.json')('hardhat').network.name)"],
    {cwd:root,env:{...process.env,HARDHAT_NETWORK:'sepolia'},encoding:'utf8'});
  assert.equal(child.status,0,child.stderr);assert.equal(child.stdout.trim(),'hardhat');
});
test('audit tooling: mixed source revisions reject',()=>{
  const data=fixture();data.baseline.testedCommit='different';assert.throws(()=>validate(data),/source revisions/);
});
