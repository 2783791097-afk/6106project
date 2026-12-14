const { spawn } = require('node:child_process');
const path = require('node:path');
const { root, write } = require('./lib.cjs');
const args = ['--test', '--test-reporter=spec', path.join(__dirname, 'system.test.cjs')];
const p = spawn(process.execPath, args, { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
for (const stream of [p.stdout, p.stderr]) stream.on('data', b => { log += b; process.stdout.write(b); });
p.on('exit', code => { write('system.log', log); process.exitCode = code || 0; });
