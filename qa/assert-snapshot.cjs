const assert = require('node:assert/strict');
// Independent field-by-field oracle across contract -> POST -> GET -> SQL.
async function snapshot(c, id) {
  const { order: o, milestones: ms } = await c.escrow.getOrderWithMilestones(id);
  const response = await c.http(`/api/orders/${id}/sync`, 'POST', { status: 99, total_amount: '1', employer_claimable: '999999' });
  assert.equal(response.status, 200, response.text);
  const { order, milestones } = response.json.data;
  const mapped = { id: String(id), chain_id: '31337', contract_address: c.escrow.target,
    employer_address: o.employer, freelancer_address: o.freelancer, primary_arbitrator: o.primaryArbitrator,
    backup_arbitrator: o.backupArbitrator, terms_hash: o.termsHash, review_window: String(o.reviewWindow),
    arbitration_window: String(o.arbitrationWindow), total_amount: String(o.totalAmount),
    milestone_count: Number(o.milestoneCount), settled_count: Number(o.settledCount), status: Number(o.status),
    employer_claimable: String(await c.escrow.claimableOf(id, o.employer)),
    freelancer_claimable: String(await c.escrow.claimableOf(id, o.freelancer)) };
  for (const [key, value] of Object.entries(mapped)) assert.equal(order[key], value, `order.${key}`);
  assert.equal(milestones.length, ms.length);
  const fields = { amount: 'amount', due_at: 'dueAt', delivery_hash: 'deliveryHash', review_end: 'reviewEnd',
    to_freelancer: 'toFreelancer', to_employer: 'toEmployer', status: 'status' };
  const key = ['31337', c.escrow.target, String(id)];
  const orders = (await c.db.query('SELECT * FROM orders WHERE chain_id=$1 AND contract_address=$2 AND id=$3', key)).rows;
  assert.equal(orders.length,1);
  const sqlOrder = orders[0];
  for (const [key, value] of Object.entries(mapped)) assert.equal(sqlOrder[key], value, `SQL order.${key}`);
  const sqlMs = (await c.db.query('SELECT * FROM milestones WHERE chain_id=$1 AND contract_address=$2 AND order_id=$3 ORDER BY idx', key)).rows;
  assert.equal(sqlMs.length, ms.length);
  for (let i = 0; i < ms.length; i++) {
    assert.equal(milestones[i].idx, i);
    assert.equal(sqlMs[i].idx,i);
    for(const row of [milestones[i],sqlMs[i]]) {
      assert.equal(row.chain_id,key[0]); assert.equal(row.contract_address,key[1]); assert.equal(row.order_id,key[2]);
    }
    for (const [db, chain] of Object.entries(fields)) {
      const expected = db === 'status' ? Number(ms[i][chain]) : String(ms[i][chain]);
      assert.equal(milestones[i][db], expected, `milestones[${i}].${db}`);
      assert.equal(sqlMs[i][db], expected, `SQL milestones[${i}].${db}`);
    }
  }
  assert.deepEqual((await c.http(`/api/orders/${id}`)).json.data, response.json.data);
  const listed = (await c.http('/api/orders')).json.data.find(row => row.id === String(id));
  assert.deepEqual(listed, { ...order, milestones });
  return response.json.data;
}
module.exports = { snapshot };
