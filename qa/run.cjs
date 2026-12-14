const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { root, write } = require('./lib.cjs');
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
  timestamp: new Date().toISOString(),
  testedCommit: spawnSync('git', [...gitArgs, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim(),
  workingTree: spawnSync('git', [...gitArgs, 'status', '--short'], { encoding: 'utf8' }).stdout,
  files: files.map(name => ({ path: name, sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex') }))
});
const args = ['--test', '--test-reporter=spec', path.join(__dirname, 'system.test.cjs')];
const p = spawn(process.execPath, args, { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
for (const stream of [p.stdout, p.stderr]) stream.on('data', b => { log += b; process.stdout.write(b); });
p.on('exit', code => { write('system.log', log); process.exitCode = code || 0; });
