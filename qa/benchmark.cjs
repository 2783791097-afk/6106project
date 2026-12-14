const { write } = require('./lib.cjs');
const percentile = (sorted, p) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
async function sample(url) {
  const begin = performance.now(); let status = 0; let error;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    await response.arrayBuffer(); // A header-only 200 is not a completed successful response.
    status = response.status;
  } catch (e) { error = e.name; }
  return { status, latencyMs:performance.now()-begin, ...(error ? { error } : {}) };
}
async function benchmark(api) {
  const target = new URL(api);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)) throw Error('Benchmark requires loopback API');
  const n = Number(process.env.QA_REQUESTS || 60);
  if (!Number.isInteger(n) || n < 20 || n > 10000) throw Error('QA_REQUESTS must be 20..10000');
  const rows = []; const samples = [];
  for (const route of ['/api/health', '/api/orders', '/api/orders/1']) {
    for (const concurrency of [1, 4, 8]) {
      for (let i=0;i<5;i++) {
        const warmup = await sample(api + route);
        if (warmup.status !== 200) throw Error(`Benchmark warmup failed for ${route}: ${warmup.status}`);
      }
      let next = 0; let errors = 0; const times = [];
      const start = performance.now();
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (next < n) {
          const index = next++; const measured = await sample(api + route);
          if (measured.status !== 200) errors++;
          times.push(measured.latencyMs); samples.push({ route, concurrency, index, ...measured });
        }
      }));
      const elapsedMs = performance.now() - start; times.sort((a,b) => a-b);
      rows.push({ route, concurrency, requests: n, errors, errorRate: errors/n,
        p50Ms: percentile(times,.5), p95Ms: percentile(times,.95), p99Ms: percentile(times,.99),
        throughputRps: n/(elapsedMs/1000), elapsedMs, network: 'local-hardhat' });
    }
  }
  write('api-benchmark.json', { timestamp: new Date().toISOString(), method: 'closed-loop workers, 5 warmups per cell; complete response body; nearest-rank percentiles', rows, samples });
  const columns = Object.keys(rows[0]);
  write('api-benchmark.csv', columns.join(',')+'\n'+rows.map(r=>columns.map(k=>r[k]).join(',')).join('\n')+'\n');
  write('api-benchmark.md', '| Route | Workers | n | P50 ms | P95 ms | P99 ms | req/s | Errors |\n|---|---:|---:|---:|---:|---:|---:|---:|\n'+
    rows.map(r=>`| ${r.route} | ${r.concurrency} | ${r.requests} | ${r.p50Ms.toFixed(2)} | ${r.p95Ms.toFixed(2)} | ${r.p99Ms.toFixed(2)} | ${r.throughputRps.toFixed(2)} | ${r.errors} |`).join('\n')+'\n');
  return rows;
}
if (require.main === module) benchmark(process.env.QA_API_URL || 'http://127.0.0.1:4000').catch(e => { console.error(e.message); process.exitCode=1; });
module.exports = { benchmark, sample, percentile };
