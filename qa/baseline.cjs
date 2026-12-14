// Run before changing production source; logs contain no environment dumps or wallet keys.
const { spawnSync } = require('node:child_process');
const { root, write } = require('./lib.cjs');
const path = require('node:path');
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
  const r = spawnSync(process.execPath, args, { cwd: path.join(root, dir), encoding: 'utf8', timeout: 180000, windowsHide: true });
  write(`${name}.log`, (r.stdout || '') + (r.stderr || '') + (r.error ? '\n' + r.error.message : ''));
  results.push({ name, command: `node ${args.join(' ')}`, directory: dir, exitCode: r.status, elapsedMs: Date.now() - start });
  console.log(name, r.status === 0 ? 'PASS' : 'FAIL');
}
write('baseline.json', { testedCommit: sha, timestamp: new Date().toISOString(), node: process.version,
  platform: process.platform, arch: process.arch, results });
process.exitCode = results.some(r => r.exitCode !== 0) ? 1 : 0;
