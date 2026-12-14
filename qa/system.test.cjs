const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { start } = require('./harness.cjs');
const { snapshot } = require('./assert-snapshot.cjs');
const { write, root, child, stop, waitFor } = require('./lib.cjs');
let c;
const results = [];
const check = (id, title, fn) => test(`${id} ${title}`, { timeout: 180000 }, async () => {
  const started = performance.now();
  try { await fn(); results.push({ id, title, status: 'passed', elapsedMs: performance.now() - started }); }
  catch (e) { results.push({ id, title, status: 'failed', error: e.message }); throw e; }
});
before(async () => { c = await start(); }, { timeout: 60000 });
after(async () => { try { if(c) await c.close(); } finally { write('system-results.json',results); } });

check('M5-API-01', 'health, schema reapplication, malformed IDs and missing resources', async () => {
  assert.deepEqual((await c.http('/api/health')).json, { status: 'ok' });
  const rls = await c.db.query("SELECT relrowsecurity FROM pg_class WHERE relname IN ('orders','milestones')");
  assert.equal(rls.rowCount, 2); assert.ok(rls.rows.every(r => r.relrowsecurity));
  for (const id of ['0', '-1', '01', '1.2', 'abc', '9'.repeat(79), '1%20OR%201=1']) {
    for (const [suffix, method] of [['', 'GET'], ['/sync', 'POST']]) {
      const r = await c.http(`/api/orders/${id}${suffix}`, method);
      assert.equal(r.status, 400, `${method} ${id}`);
      assert.equal(r.json.error, 'Invalid order ID');
    }
  }
  // Largest uint256 is syntactically valid but uncreated; no rounding or overflow.
  const max = c.hre.ethers.MaxUint256.toString();
  assert.equal((await c.http(`/api/orders/${max}/sync`, 'POST')).status, 404);
  assert.equal((await c.http('/api/orders/1')).status, 404);
  assert.equal((await c.http('/api/orders/1/sync', 'POST')).status, 404);
  assert.equal((await c.http('/not-a-route')).status, 404);
  assert.equal((await c.http('/api/orders', 'PUT')).status, 404);
});

check('M5-SYS-01', 'fund, approve, dispute, evidence, split and withdrawals agree across API and SQL', async () => {
  const { ethers } = c.hre;
  const u = n => ethers.parseUnits(String(n), 6);
  const order = await c.newOrder(); const { id } = order;
  assert.equal((await c.http(`/api/orders/${id}`)).status, 404);
  await snapshot(c, id); await c.fund(order); await snapshot(c, id);
  const worker = c.escrow.connect(c.freelancer);
  await assert.rejects(c.escrow.connect(c.other).submit(id, 0, ethers.id('bad')), /Unauthorized/);
  await c.tx('submit', () => worker.submit(id, 0, ethers.id('delivery 0'))); await snapshot(c, id);
  await c.tx('approveMilestone', () => c.escrow.approveMilestone(id, 0)); await snapshot(c, id);
  await c.tx('submit', () => worker.submit(id, 1, ethers.id('delivery 1')));
  await c.tx('raiseDispute', () => c.escrow.raiseDispute(id, 1, ethers.id('reason'))); await snapshot(c, id);
  assert.equal((await c.dr.getCase(id, 1)).status, 1n);
  await c.tx('addEvidence', () => c.dr.addEvidence(id, 1, ethers.id('evidence')));
  await assert.rejects(c.dr.connect(c.freelancer).addEvidence(id, 1, ethers.id('evidence')), /DuplicateEvidence/);
  const evidence = await c.dr.queryFilter(c.dr.filters.EvidenceAdded(id, 1));
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0].args.digest, ethers.id('evidence'));
  // The actual schema stores milestone status, not DR cases or evidence records.
  await c.tx('submit', () => worker.submit(id, 2, ethers.id('delivery 2')));
  await c.tx('approveMilestone', () => c.escrow.approveMilestone(id, 2)); await snapshot(c, id);
  await assert.rejects(c.dr.connect(c.primary).rule(id, 1, u(350), u(149)), /InvalidSplit/);
  await snapshot(c, id);
  await c.tx('rule.primary', () => c.dr.connect(c.primary).rule(id, 1, u(350), u(150)));
  let s = await snapshot(c, id);
  assert.equal(s.order.freelancer_claimable, String(u(850)));
  assert.equal(s.order.employer_claimable, String(u(150)));
  assert.equal((await c.dr.getCase(id, 1)).status, 2n);
  await assert.rejects(c.dr.connect(c.primary).rule(id, 1, u(350), u(150)), /CaseNotOpen/);
  const beforeF = await c.token.balanceOf(c.freelancer.address);
  const beforeE = await c.token.balanceOf(c.employer.address);
  await c.tx('withdraw.freelancer', () => worker.withdraw(id)); await snapshot(c, id);
  await c.tx('withdraw.employer', () => c.escrow.withdraw(id)); s = await snapshot(c, id);
  assert.equal(await c.token.balanceOf(c.freelancer.address) - beforeF, u(850));
  assert.equal(await c.token.balanceOf(c.employer.address) - beforeE, u(150));
  assert.equal(await c.token.balanceOf(c.escrow.target), 0n);
  assert.equal(s.order.total_amount, String(u(1000)));
  assert.equal(s.order.freelancer_claimable, '0'); assert.equal(s.order.employer_claimable, '0');
  await assert.rejects(worker.withdraw(id), /NothingToWithdraw/);
});

check('M5-SYS-02', 'deadline and backup transitions project correctly; concurrent cases stay isolated', async () => {
  const { ethers, network } = c.hre;
  const u = n => ethers.parseUnits(String(n), 6);
  const order = await c.newOrder([10, 20, 30, 40]); const { id } = order;
  await c.fund(order); const w = c.escrow.connect(c.freelancer);
  for (const i of [0, 1, 2]) await c.tx('submit', () => w.submit(id, i, ethers.id('delivery')));
  for (const i of [0, 1]) await c.tx('raiseDispute', () => c.escrow.raiseDispute(id, i, ethers.id('reason')));
  await c.tx('rule.primary', () => c.dr.connect(c.primary).rule(id, 0, u(10), 0));
  assert.equal((await c.dr.getCase(id, 1)).status, 1n); await snapshot(c, id);
  const reviewEnd=(await c.escrow.getMilestone(id,2)).reviewEnd;
  await network.provider.send('evm_setNextBlockTimestamp',[Number(reviewEnd)]);
  const reviewReceipt=await c.tx('claimReviewTimeout',()=>w.claimReviewTimeout(id,2));
  assert.equal((await ethers.provider.getBlock(reviewReceipt.blockNumber)).timestamp,Number(reviewEnd)); await snapshot(c,id);
  const switchAt = (await c.dr.getCase(id, 1)).switchAt;
  const beforeSwitch = await network.provider.send('evm_snapshot');
  await network.provider.send('evm_setNextBlockTimestamp', [Number(switchAt)]);
  await network.provider.send('evm_mine');
  await assert.rejects(c.dr.connect(c.primary).rule.staticCall(id, 1, u(20), 0), /Unauthorized/);
  await network.provider.send('evm_revert',[beforeSwitch]);
  await network.provider.send('evm_setNextBlockTimestamp',[Number(switchAt)]);
  const backupReceipt = await c.tx('rule.backup', () => c.dr.connect(c.backup).rule(id, 1, u(12), u(8)));
  assert.equal((await ethers.provider.getBlock(backupReceipt.blockNumber)).timestamp,Number(switchAt)); await snapshot(c, id);
  const beforeDue = await network.provider.send('evm_snapshot');
  await network.provider.send('evm_setNextBlockTimestamp', [Number(order.input.milestones[3].dueAt)]);
  await network.provider.send('evm_mine');
  await assert.rejects(w.submit.staticCall(id, 3, ethers.id('late')), /DeadlinePassed/);
  await network.provider.send('evm_revert',[beforeDue]);
  await network.provider.send('evm_setNextBlockTimestamp',[Number(order.input.milestones[3].dueAt)]);
  const refundReceipt = await c.tx('refundOverdue', () => c.escrow.refundOverdue(id, 3));
  assert.equal((await ethers.provider.getBlock(refundReceipt.blockNumber)).timestamp,Number(order.input.milestones[3].dueAt));
  assert.equal((await snapshot(c, id)).order.status, 2);
});

check('M5-DB-01', 'idempotent and concurrent sync, exact uint256, foreign keys and rollback', async () => {
  const max = c.hre.ethers.MaxUint256;
  const now = (await c.hre.ethers.provider.getBlock('latest')).timestamp;
  const { id } = await c.newOrder([1], { totalAmount: max, milestones: [
    { amount: max - 1n, dueAt: now + 3600 }, { amount: 1n, dueAt: now + 3601 } ] });
  const initial = await snapshot(c, id);
  assert.equal(initial.order.total_amount, String(max));
  const responses = await Promise.all(Array.from({ length: 6 }, () => c.http(`/api/orders/${id}/sync`, 'POST')));
  assert.ok(responses.every(r => r.status === 200));
  for (const r of responses) {
    assert.equal(r.json.data.order.total_amount, String(max));
    assert.equal(r.json.data.order.created_at, initial.order.created_at);
    assert.equal(r.json.data.milestones.length, 2);
    const financial = value => JSON.parse(JSON.stringify(value, (key,v)=>key==='updated_at'?undefined:v));
    assert.deepEqual(financial(r.json.data),financial(initial));
  }
  assert.equal((await c.db.query('SELECT * FROM orders WHERE id=$1', [String(id)])).rowCount, 1);
  assert.equal((await c.db.query('SELECT * FROM milestones WHERE order_id=$1', [String(id)])).rowCount, 2);
  // Deliberately reject updates to the second item after the first item and parent write.
  await c.db.query(`CREATE FUNCTION member5_fail() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.order_id = '${id}' AND NEW.idx = 1 THEN RAISE EXCEPTION 'Member5 injected failure'; END IF; RETURN NEW; END $$`);
  await c.db.query('CREATE TRIGGER member5_failure BEFORE UPDATE ON milestones FOR EACH ROW EXECUTE FUNCTION member5_fail()');
  const before = await c.http(`/api/orders/${id}`);
  assert.equal((await c.http(`/api/orders/${id}/sync`, 'POST')).status, 503);
  assert.deepEqual((await c.http(`/api/orders/${id}`)).json, before.json);
  await c.db.query('DROP TRIGGER member5_failure ON milestones; DROP FUNCTION member5_fail()');
  await snapshot(c, id);
  await assert.rejects(c.db.query("INSERT INTO milestones SELECT chain_id, contract_address, '999999', idx, amount, due_at, delivery_hash, review_end, to_freelancer, to_employer, status, updated_at FROM milestones WHERE order_id=$1", [String(id)]), /foreign key/);
  await c.db.query('DELETE FROM orders WHERE id=$1', [String(id)]);
  assert.equal((await c.db.query('SELECT * FROM milestones WHERE order_id=$1', [String(id)])).rowCount, 0);
  await snapshot(c, id);
});

check('M5-DB-02', 'list limit and deployment namespace exclude foreign-chain fixtures', async () => {
  const source = (await c.db.query('SELECT id FROM orders LIMIT 1')).rows[0].id;
  // SQL-only retrieval fixtures; these are not claimed to be confirmed chain orders.
  await c.db.query(`INSERT INTO orders SELECT chain_id, contract_address, (100000+n)::text,
    employer_address, freelancer_address, primary_arbitrator, backup_arbitrator, terms_hash,
    review_window, arbitration_window, total_amount, milestone_count, settled_count, status,
    employer_claimable, freelancer_claimable, now() + n * interval '1 second', now()
    FROM orders CROSS JOIN generate_series(1,101) AS n WHERE id=$1`, [source]);
  await c.db.query(`INSERT INTO orders SELECT '999', contract_address, '999999',
    employer_address, freelancer_address, primary_arbitrator, backup_arbitrator, terms_hash,
    review_window, arbitration_window, total_amount, milestone_count, settled_count, status,
    employer_claimable, freelancer_claimable, now() + interval '1 day', now() FROM orders WHERE id=$1`, [source]);
  await c.db.query(`INSERT INTO orders SELECT chain_id, $2, '888888',
    employer_address, freelancer_address, primary_arbitrator, backup_arbitrator, terms_hash,
    review_window, arbitration_window, total_amount, milestone_count, settled_count, status,
    employer_claimable, freelancer_claimable, now() + interval '1 day', now() FROM orders WHERE id=$1`, [source, c.other.address]);
  const list = await c.http('/api/orders');
  assert.equal(list.json.data.length, 100); assert.equal(list.json.data[0].id, '100101');
  assert.ok(list.json.data.every(o => o.chain_id === '31337'));
  assert.equal((await c.http('/api/orders/999999')).status, 404);
  assert.equal((await c.http('/api/orders/888888')).status, 404);
  await c.db.query("DELETE FROM orders WHERE id::numeric >= 100000");
  for(const [chain,address] of [['999',c.escrow.target],['31337',c.other.address]]) {
    await c.db.query(`INSERT INTO orders SELECT $2,$3,id, employer_address,freelancer_address,
      primary_arbitrator,backup_arbitrator,terms_hash,review_window,arbitration_window,total_amount+1,
      milestone_count,settled_count,status,employer_claimable,freelancer_claimable,now(),now()
      FROM orders WHERE id=$1 AND chain_id='31337' AND contract_address=$4`,[source,chain,address,c.escrow.target]);
  }
  assert.equal((await c.db.query('SELECT * FROM orders WHERE id=$1',[source])).rowCount,3);
  await snapshot(c,source);
  await c.db.query('DELETE FROM orders WHERE id=$1 AND (chain_id<>$2 OR contract_address<>$3)',[source,'31337',c.escrow.target]);
});

check('M5-REC-01', 'database and RPC interruption recover without resending chain transactions', async () => {
  const order = await c.newOrder([1]); const { id } = order;
  await snapshot(c, id);
  c.rpcDown = true;
  try {
    assert.equal((await c.http('/api/health')).status, 503);
    assert.equal((await c.http(`/api/orders/${id}/sync`, 'POST')).status, 503);
  } finally { c.rpcDown = false; }
  await snapshot(c, id);
  await c.admin.query(`ALTER DATABASE "${c.name}" ALLOW_CONNECTIONS false`);
  await c.admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1', [c.name]);
  try {
    await c.fund(order); // chain progresses while the database is down
    assert.equal((await c.http('/api/health')).status, 503);
    assert.equal((await c.http(`/api/orders/${id}/sync`, 'POST')).status, 503);
  } finally { await c.admin.query(`ALTER DATABASE "${c.name}" ALLOW_CONNECTIONS true`); }
  assert.equal((await snapshot(c, id)).order.status, 1);
  const before = (await c.http(`/api/orders/${id}`)).json;
  await stop(c.backend); c.backend = await c.startBackend();
  assert.deepEqual((await c.http(`/api/orders/${id}`)).json, before);
  await stop(c.backend);
  c.backend = await c.startBackend({ TOKEN_ADDRESS: c.other.address });
  assert.equal((await c.http('/api/health')).status, 503);
  await stop(c.backend); c.backend = await c.startBackend(); await snapshot(c, id);
});

check('M5-API-02', 'JSON body errors and oversized bodies are observable', async () => {
  const malformed = await c.http('/api/orders/1/sync', 'POST', '{');
  const oversized = await c.http('/api/orders/1/sync', 'POST', { text: 'x'.repeat(17000) });
  write('api-body-observations.json', { malformed: malformed.status, oversized: oversized.status,
    expectedMalformed: 400, expectedOversized: 413 });
  assert.equal(malformed.status, 400); assert.equal(oversized.status, 413);
  assert.equal(malformed.json.error, 'Invalid JSON body');
  assert.equal(oversized.json.error, 'Request body too large');
  const exact=JSON.stringify({pad:'x'.repeat(16384-JSON.stringify({pad:''}).length)});
  assert.equal(Buffer.byteLength(exact),16384);
  assert.equal((await c.http('/api/orders/1/sync','POST',exact)).status,200);
  assert.equal((await c.http('/api/orders/1/sync','POST',exact+' ')).status,413);
  assert.equal((await c.http('/api/health')).status, 200);
});

check('M5-PERF-01', 'controlled API concurrency exports measured distributions', async () => {
  const { benchmark } = require('./benchmark.cjs');
  const result = await benchmark(c.api);
  assert.ok(result.every(r => r.errors === 0));
});

check('M5-SEC-01', 'wrong roles and direct callbacks preserve the complete indexed financial snapshot', async()=>{
  const order=await c.newOrder([5]); const {id}=order; const h=c.hre.ethers.id('unauthorized attempt');
  const financial=value=>JSON.parse(JSON.stringify(value,(key,v)=>key==='updated_at'?undefined:v));
  let before=await snapshot(c,id);
  await assert.rejects(c.escrow.connect(c.other).fund(id),/Unauthorized/);
  assert.deepEqual(financial(await snapshot(c,id)),financial(before));
  await c.fund(order); await c.tx('submit',()=>c.escrow.connect(c.freelancer).submit(id,0,h));
  before=await snapshot(c,id);
  for(const send of [()=>c.escrow.connect(c.other).approveMilestone(id,0),()=>c.escrow.connect(c.other).raiseDispute(id,0,h),
    ()=>c.escrow.connect(c.other).withdraw(id),()=>c.escrow.connect(c.other).resolve(id,0,5000000,0)]) {
    await assert.rejects(send(),/Unauthorized/);
    assert.deepEqual(financial(await snapshot(c,id)),financial(before));
  }
  await c.tx('raiseDispute',()=>c.escrow.raiseDispute(id,0,h)); before=await snapshot(c,id);
  await assert.rejects(c.dr.connect(c.other).addEvidence(id,0,h),/Unauthorized/);
  await assert.rejects(c.dr.connect(c.other).rule(id,0,5000000,0),/Unauthorized/);
  assert.deepEqual(financial(await snapshot(c,id)),financial(before));
});

check('M5-PERF-02', 'retrieval scales across bounded SQL fixture sizes', async () => {
  const rows = await require('./scalability.cjs').scalability(c);
  assert.ok(rows.every(r => r.errors === 0));
});

check('M5-UI-01', 'browser suite against real local contracts and production frontend', async () => {
  const env = { ...process.env, VITE_API_BASE_URL: c.api, VITE_CHAIN_ID: '31337',
    VITE_TOKEN_ADDRESS: c.token.target, VITE_ESCROW_ADDRESS: c.escrow.target, VITE_DISPUTE_ADDRESS: c.dr.target };
  const vite = child(['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '15173', '--strictPort'],
    { cwd: path.join(root, 'frontend'), env });
  c.children.push(vite); vite.stdout.resume(); vite.stderr.resume();
  await waitFor(async () => (await fetch('http://127.0.0.1:15173')).ok);
  fs.writeFileSync(path.join(__dirname, 'runtime.json'), JSON.stringify({ api: c.api, rpc: c.rpcUrl,
    accounts: c.accounts.slice(0,5).map(a => a.address), token: c.token.target, escrow: c.escrow.target, dispute: c.dr.target }));
  const p = child(['node_modules/@playwright/test/cli.js', 'test'], { cwd: __dirname });
  c.children.push(p);
  let log = ''; p.stdout.on('data', b => { log += b; process.stdout.write(b); }); p.stderr.on('data', b => { log += b; });
  const code = await new Promise(r => p.once('exit', r)); write('browser.log', log);
  assert.equal(code, 0, log);
});
