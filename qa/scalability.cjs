const assert = require('node:assert/strict');
const { write } = require('./lib.cjs');
async function scalability(c) {
  const rows = []; const samples = [];
  for (const added of [0, 50, 100, 1000]) {
    try {
      if (added) {
        await c.db.query(`INSERT INTO orders SELECT chain_id, contract_address, (200000+n)::text,
          employer_address, freelancer_address, primary_arbitrator, backup_arbitrator, terms_hash,
          review_window, arbitration_window, total_amount, milestone_count, settled_count, status,
          employer_claimable, freelancer_claimable, now() + n * interval '1 second', now()
          FROM orders CROSS JOIN generate_series(1,$1::int) AS n WHERE id='1'`, [added]);
        await c.db.query(`INSERT INTO milestones SELECT chain_id, contract_address, (200000+n)::text,
          idx, amount, due_at, delivery_hash, review_end, to_freelancer, to_employer, status, now()
          FROM milestones CROSS JOIN generate_series(1,$1::int) AS n WHERE order_id='1'`, [added]);
      }
      const indexedOrders = Number((await c.db.query('SELECT count(*) FROM orders')).rows[0].count);
      for (let i=0;i<5;i++) assert.equal((await c.http('/api/orders')).status,200);
      let next = 0; const times = []; let errors = 0; const start = performance.now();
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (next < 40) {
          const index = next++; const begin = performance.now();
          const r = await c.http('/api/orders'); const ms = performance.now() - begin;
          if (r.status !== 200) errors++;
          else assert.equal(r.json.data.length, Math.min(indexedOrders, 100));
          times.push(ms); samples.push({ addedSqlFixtures: added, indexedOrders, index, status: r.status, latencyMs: ms });
        }
      }));
      const elapsedMs = performance.now() - start; times.sort((a,b)=>a-b);
      rows.push({ addedSqlFixtures: added, indexedOrders, requests: 40, concurrency: 4,
        returnedOrders: Math.min(indexedOrders,100), p50Ms: times[19], p95Ms: times[37], p99Ms: times[39],
        throughputRps: 40000/elapsedMs, elapsedMs, errors });
    } finally { await c.db.query("DELETE FROM orders WHERE id::numeric BETWEEN 200001 AND 201000"); }
  }
  write('retrieval-scalability.json', { fixtureType: 'SQL-only clones with milestones, not additional confirmed blockchain orders', rows, samples });
  return rows;
}
module.exports = { scalability };
