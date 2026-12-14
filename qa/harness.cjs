const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const os = require('node:os');
const { Pool } = require('pg');
const { root, write, waitFor, child, stop } = require('./lib.cjs');
process.env.HARDHAT_CONFIG = path.join(root, 'contracts/hardhat.config.js');
// Never inherit a public deployment network or its configured signer.
process.env.HARDHAT_NETWORK = 'hardhat';
const hre = createRequire(path.join(root, 'contracts/package.json'))('hardhat');
const listen = server => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => resolve(server.address().port));
});

async function start() {
  const adminUrl = new URL(process.env.TEST_DATABASE_ADMIN_URL || 'postgresql://member5:local_member5_only@127.0.0.1:55432/postgres');
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(adminUrl.hostname)) throw Error('QA requires a loopback PostgreSQL administrator');
  const name = `member5_qa_${Date.now()}_${process.pid}`;
  if (!/^member5_qa_[0-9]+_[0-9]+$/.test(name)) throw Error('Unsafe test database name');
  const ctx = { name, hre, rpcDown: false, receipts: [], children: [], admin: new Pool({ connectionString: adminUrl.href, connectionTimeoutMillis: 3000 }) };
  ctx.close = async () => {
    const errors = [];
    const attempt = async fn => { try { await fn(); } catch(e) { errors.push(e.message); } };
    for (const p of ctx.children) await attempt(()=>stop(p));
    if (ctx.rpc) await attempt(()=>new Promise(r => { ctx.rpc.close(r); ctx.rpc.closeAllConnections(); }));
    if (ctx.db) await attempt(()=>ctx.db.end());
    // Only the database this invocation created is ever dropped.
    if (ctx.created) {
      await attempt(()=>ctx.admin.query(`ALTER DATABASE "${name}" ALLOW_CONNECTIONS true`));
      await attempt(()=>ctx.admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1', [name]));
      await attempt(()=>ctx.admin.query(`DROP DATABASE "${name}"`));
    }
    await attempt(()=>ctx.admin.end());
    const runtime = path.join(__dirname,'runtime.json');
    if(fs.existsSync(runtime) && JSON.parse(fs.readFileSync(runtime,'utf8')).rpc===ctx.rpcUrl) fs.unlinkSync(runtime);
    write('transactions.json', ctx.receipts);
    write('cleanup.json', { runId:process.env.QA_RUN_ID, database:name, removed:ctx.created && errors.length===0,
      ownedChildrenStopped:ctx.children.every(p=>p.exitCode!==null || p.signalCode), errors });
    if(errors.length) throw Error('QA cleanup failed: '+errors.join('; '));
  };
  try {
    await ctx.admin.query(`CREATE DATABASE "${name}"`);
    ctx.created = true;
    const url = new URL(adminUrl); url.pathname = '/' + name;
    ctx.db = new Pool({ connectionString: url.href, connectionTimeoutMillis: 3000 });
    ctx.db.on('error', () => {});
    const schema = fs.readFileSync(path.join(root, 'database/schema.sql'), 'utf8');
    await ctx.db.query(schema); await ctx.db.query(schema);
    ctx.rpc = http.createServer(async (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', 'content-type');
      if (req.method === 'OPTIONS') { res.end(); return; }
      if (ctx.rpcDown) { res.writeHead(503); res.end('{"error":"injected RPC outage"}'); return; }
      try {
        let data = ''; for await (const part of req) data += part;
        const payload = JSON.parse(data);
        const call = async item => {
          try { return { jsonrpc: '2.0', id: item.id, result: await hre.network.provider.request({ method: item.method, params: item.params || [] }) }; }
          catch (e) { return { jsonrpc: '2.0', id: item.id, error: { code: e.code || -32000, message: e.message, data: e.data } }; }
        };
        res.end(JSON.stringify(Array.isArray(payload) ? await Promise.all(payload.map(call)) : await call(payload)));
      } catch { res.writeHead(400); res.end('{}'); }
    });
    ctx.rpcUrl = `http://127.0.0.1:${await listen(ctx.rpc)}`;
    const { ethers } = hre;
    if(hre.network.name!=='hardhat' || (await ethers.provider.getNetwork()).chainId!==31337n) throw Error('Local Hardhat network required');
    ctx.accounts = await ethers.getSigners();
    [ctx.employer, ctx.freelancer, ctx.primary, ctx.backup, ctx.other] = ctx.accounts;
    ctx.tx = async (label, factory) => {
      const start = performance.now();
      const tx = await factory(); const r = await tx.wait();
      const confirmationMs = performance.now() - start;
      if (r.status !== 1) throw Error('Unsuccessful receipt: ' + label);
      const reread = await ethers.provider.getTransactionReceipt(tx.hash);
      if(reread.status!==1 || reread.gasUsed!==r.gasUsed || reread.blockHash!==r.blockHash) throw Error('Receipt verification failed');
      ctx.receipts.push({ label, network: 'local-hardhat', chainId: '31337', hash: tx.hash,
        blockNumber: r.blockNumber, gasUsed: r.gasUsed.toString(), confirmationMs, receipt:r.toJSON(),
        blockTimestamp:(await ethers.provider.getBlock(r.blockNumber)).timestamp, independentlyReread:true });
      return r;
    };
    async function deploy(name, args = []) {
      const contract = await ethers.deployContract(name, args);
      await contract.waitForDeployment();
      const receipt = await contract.deploymentTransaction().wait();
      ctx.receipts.push({ label: 'deploy.' + name, network: 'local-hardhat', chainId: '31337',
        hash: receipt.hash, blockNumber: receipt.blockNumber, gasUsed: receipt.gasUsed.toString(),
        receipt:receipt.toJSON(), blockTimestamp:(await ethers.provider.getBlock(receipt.blockNumber)).timestamp });
      return contract;
    }
    ctx.token = await deploy('MockUSDC');
    ctx.escrow = await deploy('Escrow', [ctx.token.target]);
    ctx.dr = await deploy('DisputeResolution', [ctx.escrow.target]);
    await ctx.tx('bindResolver', () => ctx.escrow.bindResolver(ctx.dr.target));
    ctx.env = { ...process.env, DATABASE_URL: url.href, RPC_URL: ctx.rpcUrl,
      ESCROW_ADDRESS: ctx.escrow.target, DISPUTE_ADDRESS: ctx.dr.target, TOKEN_ADDRESS: ctx.token.target,
      CLIENT_ORIGIN: 'http://127.0.0.1:15173' };
    // Reserve a random free port, then close before the production server binds.
    const reservation = http.createServer();
    ctx.port = await listen(reservation); await new Promise(r => reservation.close(r));
    ctx.api = `http://127.0.0.1:${ctx.port}`;
    ctx.startBackend = async (override = {}) => {
      const p = child(['backend/src/server.js'], { env: { ...ctx.env, PORT: String(ctx.port), ...override } });
      ctx.children.push(p);
      p.stdout.resume(); p.stderr.resume(); // no configuration or secret dumps
      await waitFor(async () => { const r = await fetch(ctx.api + '/api/health',{signal:AbortSignal.timeout(3000)}); return r.status === (override.TOKEN_ADDRESS ? 503 : 200); });
      return p;
    };
    ctx.backend = await ctx.startBackend();
    ctx.http = async (route, method = 'GET', body) => {
      const response = await fetch(ctx.api + route, { method, signal: AbortSignal.timeout(15000),
        ...(body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) });
      const text = await response.text();
      let json; try { json = JSON.parse(text); } catch { json = null; }
      return { status: response.status, json, text };
    };
    ctx.newOrder = async (amounts = [200, 500, 300], options = {}) => {
      const now = (await ethers.provider.getBlock('latest')).timestamp;
      const u = n => ethers.parseUnits(String(n), 6);
      const input = { freelancer: ctx.freelancer.address, primaryArbitrator: ctx.primary.address,
        backupArbitrator: ctx.backup.address, termsHash: ethers.id('Member 5 isolated terms'),
        reviewWindow: 600, arbitrationWindow: 900, totalAmount: amounts.reduce((s,n) => s + u(n), 0n),
        milestones: amounts.map((n,i) => ({ amount: u(n), dueAt: now + 3600 + i * 60 })), ...options };
      const r = await ctx.tx('createOrder', () => ctx.escrow.createOrder(input));
      const id = r.logs.map(l => { try { return ctx.escrow.interface.parseLog(l); } catch { return null; } })
        .find(l => l?.name === 'OrderCreated').args.orderId;
      return { id, input };
    };
    ctx.fund = async ({ id, input }) => {
      await ctx.tx('approveToken', () => ctx.token.approve(ctx.escrow.target, input.totalAmount));
      await ctx.tx('fund', () => ctx.escrow.fund(id));
    };
    write('environment.json', { timestamp: new Date().toISOString(), node: process.version,
      testedCommit: spawnSync('git', ['-c', `safe.directory=${root.replaceAll('\\', '/')}`, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim(),
      os: `${os.type()} ${os.release()}`, cpu: os.cpus()[0].model, logicalCpus: os.cpus().length, memoryGiB: os.totalmem() / 2**30,
      hardhat: require(path.join(root, 'contracts/node_modules/hardhat/package.json')).version,
      postgres: (await ctx.db.query('SHOW server_version')).rows[0].server_version,
      network: 'local-hardhat', chainId: '31337', deployment: {
        token: ctx.token.target, escrow: ctx.escrow.target, dispute: ctx.dr.target },
      databaseIsolation: 'unique database per run; removed after tests', rpc: 'HTTP bridge to real in-process Hardhat EVM' });
    return ctx;
  } catch (e) { await ctx.close(); throw e; }
}
module.exports = { start };
