require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const { ethers } = require('ethers');

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '16kb' }));

const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
pool.on('error', err => console.error('Idle PostgreSQL connection:', err.message));
const provider = new ethers.JsonRpcProvider(
  process.env.RPC_URL || 'http://127.0.0.1:8545', undefined, { cacheTimeout: -1 }
);
const escrowAbi = [
  'function token() view returns (address)',
  'function resolver() view returns (address)',
  'function nextOrderId() view returns (uint256)',
  'function claimableOf(uint256 orderId, address account) view returns (uint256)',
  `function getOrderWithMilestones(uint256 orderId) view returns (
    tuple(address employer, address freelancer, address primaryArbitrator,
      address backupArbitrator, bytes32 termsHash, uint256 reviewWindow,
      uint256 arbitrationWindow, uint256 totalAmount, uint256 milestoneCount,
      uint256 settledCount, uint8 status) order,
    tuple(uint256 amount, uint256 dueAt, bytes32 deliveryHash, uint256 reviewEnd,
      uint256 toFreelancer, uint256 toEmployer, uint8 status)[] milestones
  )`
];
const disputeAbi = ['function escrow() view returns (address)'];
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

function configuredAddress(name) {
  const value = process.env[name];
  if (!ethers.isAddress(value)) throw Error(`Missing or invalid ${name}`);
  return ethers.getAddress(value);
}

async function context() {
  const address = configuredAddress('ESCROW_ADDRESS');
  const dispute = configuredAddress('DISPUTE_ADDRESS');
  const token = configuredAddress('TOKEN_ADDRESS');
  const network = await provider.getNetwork();
  const blockTag = await provider.getBlockNumber();
  const chain = network.chainId.toString();
  const addresses = { ESCROW_ADDRESS: address, DISPUTE_ADDRESS: dispute, TOKEN_ADDRESS: token };
  await Promise.all(Object.entries(addresses).map(async ([name, target]) => {
    if (await provider.getCode(target, blockTag) === '0x') {
      throw Error(`No contract code at ${name}=${target} on chain ${chain}`);
    }
  }));

  const escrow = new ethers.Contract(address, escrowAbi, provider);
  const dr = new ethers.Contract(dispute, disputeAbi, provider);
  await Promise.all([
    ['Escrow.token()', escrow.token({ blockTag }), token],
    ['Escrow.resolver()', escrow.resolver({ blockTag }), dispute],
    ['DisputeResolution.escrow()', dr.escrow({ blockTag }), address]
  ].map(async ([name, read, expected]) => {
    const actual = await read;
    if (actual !== expected) throw Error(`${name} mismatch on chain ${chain}: expected ${expected}, got ${actual}`);
  }));
  return { chain, address, escrow, blockTag };
}

app.get('/api/health', wrap(async (req, res) => {
  await pool.query('SELECT 1');
  await context();
  res.json({ status: 'ok' });
}));

app.param('id', (req, res, next, id) => {
  if (!/^[1-9][0-9]{0,77}$/.test(id)) return res.status(400).json({ error: 'Invalid order ID' });
  next();
});

const upsertOrder = `
  INSERT INTO orders (
    chain_id, contract_address, id, employer_address, freelancer_address,
    primary_arbitrator, backup_arbitrator, terms_hash, review_window, arbitration_window,
    total_amount, milestone_count, settled_count, status, employer_claimable, freelancer_claimable
  ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
  ON CONFLICT (chain_id, contract_address, id) DO UPDATE SET
    employer_address = EXCLUDED.employer_address, freelancer_address = EXCLUDED.freelancer_address,
    primary_arbitrator = EXCLUDED.primary_arbitrator, backup_arbitrator = EXCLUDED.backup_arbitrator,
    terms_hash = EXCLUDED.terms_hash, review_window = EXCLUDED.review_window,
    arbitration_window = EXCLUDED.arbitration_window, total_amount = EXCLUDED.total_amount,
    milestone_count = EXCLUDED.milestone_count, settled_count = EXCLUDED.settled_count,
    status = EXCLUDED.status, employer_claimable = EXCLUDED.employer_claimable,
    freelancer_claimable = EXCLUDED.freelancer_claimable, updated_at = now()`;

const upsertMilestone = `
  INSERT INTO milestones (
    chain_id, contract_address, order_id, idx, amount, due_at, delivery_hash,
    review_end, to_freelancer, to_employer, status
  ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
  ON CONFLICT (chain_id, contract_address, order_id, idx) DO UPDATE SET
    amount = EXCLUDED.amount, due_at = EXCLUDED.due_at, delivery_hash = EXCLUDED.delivery_hash,
    review_end = EXCLUDED.review_end, to_freelancer = EXCLUDED.to_freelancer,
    to_employer = EXCLUDED.to_employer, status = EXCLUDED.status, updated_at = now()`;

// Serialize syncs per order before choosing a block. An older, slower RPC
// response must not overwrite a newer withdrawal or ruling.
async function syncOrder(id) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
      [`${configuredAddress('ESCROW_ADDRESS')}:${id}`]);
    const { chain, address, escrow, blockTag } = await context();
    if (BigInt(id) >= await escrow.nextOrderId({ blockTag })) {
      await client.query('DELETE FROM orders WHERE chain_id=$1 AND contract_address=$2 AND id=$3',
        [chain, address, id]);
      await client.query('COMMIT');
      return null;
    }

    const { order: o, milestones } = await escrow.getOrderWithMilestones(id, { blockTag });
    const [employerCredit, freelancerCredit] = await Promise.all([
      escrow.claimableOf(id, o.employer, { blockTag }),
      escrow.claimableOf(id, o.freelancer, { blockTag })
    ]);
    const key = [chain, address, id];
    await client.query(upsertOrder, [
      ...key, o.employer, o.freelancer, o.primaryArbitrator, o.backupArbitrator, o.termsHash,
      o.reviewWindow.toString(), o.arbitrationWindow.toString(), o.totalAmount.toString(),
      Number(o.milestoneCount), Number(o.settledCount), Number(o.status),
      employerCredit.toString(), freelancerCredit.toString()
    ]);
    for (const [idx, m] of milestones.entries()) {
      await client.query(upsertMilestone, [
        ...key, idx, m.amount.toString(), m.dueAt.toString(), m.deliveryHash,
        m.reviewEnd.toString(), m.toFreelancer.toString(), m.toEmployer.toString(), Number(m.status)
      ]);
    }
    // A fresh local deployment can reuse a chain ID, address and order ID.
    await client.query(`DELETE FROM milestones
      WHERE chain_id=$1 AND contract_address=$2 AND order_id=$3 AND idx >= $4`,
      [...key, milestones.length]);
    const [snapshot] = await indexedOrders({ chain, address }, id, client);
    await client.query('COMMIT');
    return snapshot;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// One statement gives both tables the same snapshot. Cast numerics before JSON
// aggregation so pg's JSON parser cannot round a uint256 to a JavaScript number.
async function indexedOrders({ chain, address }, id = null, db = pool) {
  const result = await db.query(`
    SELECT o.*, COALESCE((
      SELECT json_agg(item ORDER BY item.idx) FROM (
        SELECT chain_id, contract_address, order_id, idx, amount::text, due_at::text,
               delivery_hash, review_end::text, to_freelancer::text, to_employer::text,
               status, updated_at
        FROM milestones
        WHERE chain_id=o.chain_id AND contract_address=o.contract_address AND order_id=o.id
      ) item
    ), '[]'::json) AS milestones
    FROM orders o
    WHERE o.chain_id=$1 AND o.contract_address=$2 AND ($3::text IS NULL OR o.id=$3)
    ORDER BY o.created_at DESC, o.id DESC LIMIT 100`, [chain, address, id]);
  return result.rows;
}

function detail({ milestones, ...order }) {
  return { order, milestones };
}

// Only the path ID is input. All financial data comes from the verified deployment.
app.post('/api/orders/:id/sync', wrap(async (req, res) => {
  const row = await syncOrder(req.params.id);
  if (!row) return res.status(404).json({ error: 'Order not found' });
  res.json({ data: detail(row) });
}));

app.get('/api/orders', wrap(async (req, res) => {
  res.json({ data: await indexedOrders(await context()) });
}));

app.get('/api/orders/:id', wrap(async (req, res) => {
  const [row] = await indexedOrders(await context(), req.params.id);
  if (!row) return res.status(404).json({ error: 'Not indexed' });
  res.json({ data: detail(row) });
}));

app.use((err, req, res, next) => {
  // Body-parser errors describe the request, not RPC/database availability.
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });
  console.error(err.message);
  res.status(503).json({ error: 'Service unavailable; check RPC and database configuration' });
});

if (require.main === module) app.listen(process.env.PORT || 4000, '0.0.0.0');
module.exports = app;
