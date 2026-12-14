const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = path.resolve(root, process.env.QA_RESULTS_DIR || 'qa/results/latest');
if (!output.startsWith(root + path.sep)) throw Error('QA_RESULTS_DIR must stay inside the repository');
fs.mkdirSync(output, { recursive: true });
const write = (name, value) => fs.writeFileSync(path.join(output, name),
  typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n');
async function waitFor(check, timeout = 30000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    try { const value = await check(); if (value) return value; } catch (e) { last = e; }
    await new Promise(r => setTimeout(r, 150));
  }
  throw Error(`Readiness timeout${last ? ': ' + last.message : ''}`);
}
function child(args, options = {}) {
  return spawn(process.execPath, args, { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...options });
}
async function stop(proc) {
  if (!proc || proc.exitCode !== null || proc.signalCode) return;
  proc.kill();
  await Promise.race([new Promise(r => proc.once('exit', r)), new Promise(r => setTimeout(r, 3000))]);
}
const exitStatus = (code, signal) => !signal && Number.isInteger(code) ? code : 1;
module.exports = { root, output, write, waitFor, child, stop, exitStatus };
