const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
process.env.QA_RUN_ID = crypto.randomUUID();
const { root, output, write, exitStatus } = require('./lib.cjs');
const gitArgs = ['-c', `safe.directory=${root.replaceAll('\\', '/')}`];
const files = [
  'backend/src/server.js', 'database/schema.sql', '.github/workflows/ci.yml',
  'contracts/hardhat.config.js', 'contracts/package-lock.json', 'backend/package-lock.json',
  'frontend/package-lock.json', 'qa/package-lock.json', 'frontend/src/App.jsx', 'frontend/src/contract.js',
  ...fs.readdirSync(path.join(root, 'contracts/contracts')).filter(n => n.endsWith('.sol')).map(n=>'contracts/contracts/'+n),
  'contracts/contracts/interfaces/IEscrow.sol', 'contracts/contracts/interfaces/IDisputeResolution.sol',
  ...fs.readdirSync(__dirname).filter(n => n.endsWith('.cjs')).map(n=>'qa/'+n), 'qa/browser/marketplace.spec.cjs'
];
write('source-manifest.json', {
  runId: process.env.QA_RUN_ID,
  timestamp: new Date().toISOString(),
  testedCommit: spawnSync('git', [...gitArgs, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim(),
  workingTree: spawnSync('git', [...gitArgs, 'status', '--short'], { encoding: 'utf8' }).stdout,
  files: files.map(name => ({ path: name, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex') }))
});
const args = ['--test', '--test-reporter=spec', path.join(__dirname, 'system.test.cjs')];
const p = spawn(process.execPath, args, { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
for (const stream of [p.stdout, p.stderr]) stream.on('data', b => { log += b; process.stdout.write(b); });
p.on('error', error => { log += '\nChild process could not start: ' + error.message; });
p.on('close', (code, signal) => {
  write('system.log', log);
  const names = ['system-results.json', 'environment.json', 'source-manifest.json', 'playwright.json',
    'transactions.json', 'api-benchmark.json', 'api-benchmark.csv', 'retrieval-scalability.json', 'cleanup.json'];
  write('execution.json', { runId: process.env.QA_RUN_ID, finishedAt: new Date().toISOString(),
    exitCode: exitStatus(code, signal), signal, artifacts: names.filter(n=>fs.existsSync(path.join(output,n))).map(name=>({
      path:name, sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(output,name))).digest('hex') })) });
  process.exitCode = exitStatus(code, signal);
});
