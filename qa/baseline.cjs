// Run before changing production source; logs contain no environment dumps or wallet keys.
const { spawnSync } = require('node:child_process');
const { root, write } = require('./lib.cjs');
const path = require('node:path');
const os = require('node:os');
const git = ['-c', `safe.directory=${root.replaceAll('\\', '/')}`];
const sha = spawnSync('git', [...git, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
const steps = [
  ['compile', 'contracts', ['node_modules/hardhat/internal/cli/cli.js', 'compile', '--force']],
  ['existing-contract-tests', 'contracts', ['node_modules/hardhat/internal/cli/cli.js', 'test']],
  ['frontend-build', 'frontend', ['node_modules/vite/bin/vite.js', 'build']],
  ['backend-syntax', 'backend', ['--check', 'src/server.js']]
];
const results = [];
for (const [name, dir, args] of steps) {
  const start = Date.now();
  const r = spawnSync(process.execPath, args, { cwd: path.join(root, dir), env:{...process.env,HARDHAT_NETWORK:'hardhat'}, encoding: 'utf8', timeout: 180000, windowsHide: true });
  write(`${name}.log`, (r.stdout || '') + (r.stderr || '') + (r.error ? '\n' + r.error.message : ''));
  const clean = (r.stdout || '').replace(/\x1b\[[0-9;]*m/g, '');
  const count = word => Number(clean.match(new RegExp('(\\d+)\\s+'+word))?.[1] || 0);
  results.push({ name, command: `node ${args.join(' ')}`, directory: dir, exitCode: r.status,
    signal:r.signal, error:r.error?.message, elapsedMs: Date.now() - start,
    ...(name==='existing-contract-tests' ? { counts:{ passed:count('passing'), failed:count('failing'), skipped:count('pending') } } : {}),
    ...(name==='compile' ? { compiledFiles:Number(clean.match(/Compiled (\d+) Solidity files/)?.[1] || 0) } : {}),
    ...(name==='frontend-build' ? { modules:Number(clean.match(/(\d+) modules transformed/)?.[1] || 0) } : {}) });
  console.log(name, r.status === 0 ? 'PASS' : 'FAIL');
}
write('baseline.json', { testedCommit: sha, timestamp: new Date().toISOString(), node: process.version,
  platform: process.platform, arch: process.arch, os:`${os.type()} ${os.release()}`,
  workingTree:spawnSync('git',[...git,'status','--short'],{encoding:'utf8'}).stdout,
  hardhat:require(path.join(root,'contracts/node_modules/hardhat/package.json')).version,
  playwright:require(path.join(root,'qa/node_modules/@playwright/test/package.json')).version,
  vite:require(path.join(root,'frontend/node_modules/vite/package.json')).version, results });
process.exitCode = results.some(r => r.exitCode !== 0) ? 1 : 0;
