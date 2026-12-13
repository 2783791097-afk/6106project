const { expect } = require('chai');
const { ethers, network } = require('hardhat');
const { time, loadFixture } = require('@nomicfoundation/hardhat-network-helpers');
const { setup, usdc, delivery, reason, Order, Item, Case } = require('./fixtures');

const seeds = [1, 7, 42, 1337, 20261213];
const steps = 160;
const minimum = {
  createOrder: 20, fund: 20, submit: 30, approveMilestone: 10, raiseDispute: 10,
  rule: 10, refundOverdue: 10, claimReviewTimeout: 10, withdraw: 30,
  Unauthorized: 10, InvalidMilestoneStatus: 5, InvalidSplit: 5, NothingToWithdraw: 5,
};

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Cache encoded expectations between mutations, never the response. Every check
// performs a fresh read, including for cancelled orders and terminal milestones.
function check(contract, method, args, result) {
  const data = contract.interface.encodeFunctionData(method, args);
  const expected = contract.interface.encodeFunctionResult(method, result);
  return async () => {
    const actual = await network.provider.send('eth_call', [{ to: contract.target, data }, 'latest']);
    if (actual !== expected) {
      const decode = hex => contract.interface.decodeFunctionResult(method, hex).toArray(true);
      expect(decode(actual), method + '(' + args + ')').to.deep.equal(decode(expected));
    }
  };
}

function orderChecks({ escrow, dr }, o, accounts) {
  const { id, order, items, cases, credit } = o;
  return [
    check(escrow, 'getOrderWithMilestones', [id], [order, items]),
    ...accounts.map(a => check(escrow, 'claimableOf', [id, a], [credit[a] ?? 0n])),
    ...items.map((_, i) => check(dr, 'getCase', [id, i], [cases[i] ?? [
      ...Array(5).fill(ethers.ZeroAddress), ethers.ZeroHash, 0, 0, 0, 0, 0, Case.None,
    ]])),
  ];
}

async function runSeed(seed, hits, history) {
  const ctx = await loadFixture(setup);
  const { escrow, token, dr, primary, backup } = ctx;
  const [e1, f1, , , e2, f2] = await ethers.getSigners();
  const employers = [e1, e2], workers = [f1, f2];
  const accounts = [...employers, ...workers, primary, backup].map(s => s.address);
  const paid = {}, funded = {}, initial = {};
  for (const a of accounts) paid[a] = funded[a] = initial[a] = 0n;
  initial[e1.address] = usdc(1000000);
  initial[e2.address] = usdc(100000);
  await token.transfer(e2.address, initial[e2.address]);
  initial[e1.address] -= initial[e2.address];
  for (const e of employers) await token.connect(e).approve(escrow.target, ethers.MaxUint256);

  const random = mulberry32(seed);
  const pick = list => list[Math.floor(random() * list.length)];
  const orders = [];
  let now = await time.latest();

  async function verify() {
    let unsettled = 0n, credits = 0n;
    for (const o of orders) {
      unsettled += o.remaining;
      credits += o.credit[o.e.address] + o.credit[o.f.address];
      await Promise.all(o.checks.map(read => read()));
    }
    expect(await escrow.nextOrderId()).to.equal(orders.length + 1);
    expect(await token.balanceOf(escrow.target)).to.equal(unsettled + credits);
    for (const a of accounts) {
      expect(await token.balanceOf(a), a).to.equal(initial[a] - funded[a] + paid[a]);
    }
  }

  for (let step = 0; step < steps; step++) {
    const valid = [], invalid = [];
    const at = now + 1;
    function offer(o, actor, method, args, apply, when = at) {
      const error = typeof apply === 'string' ? apply : null;
      (error ? invalid : valid).push({ o, actor, method, args, apply, when, error });
    }

    // Allow overlapping orders. Only create when fewer than three are live.
    const live = orders.filter(o => [Order.Active, Order.AwaitingFunding].includes(o.order.status));
    if (live.length < 3) {
      const e = pick(employers), f = pick(workers);
      const milestones = Array.from({ length: pick([3, 4, 5]) }, (_, i) => ({
        amount: usdc(1 + Math.floor(random() * 200)), dueAt: at + 100 + i * 100,
      }));
      const input = {
        ...ctx.input, freelancer: f.address, milestones, reviewWindow: 60, arbitrationWindow: 90,
        totalAmount: milestones.reduce((sum, m) => sum + m.amount, 0n),
        backupArbitrator: pick([backup.address, ethers.ZeroAddress]),
      };
      const o = {
        id: orders.length + 1, e, f, remaining: 0n, cases: [],
        credit: { [e.address]: 0n, [f.address]: 0n },
        order: { ...input, employer: e.address, milestoneCount: milestones.length,
          settledCount: 0, status: Order.AwaitingFunding },
        items: milestones.map(m => ({ ...m, deliveryHash: ethers.ZeroHash, reviewEnd: 0,
          toFreelancer: 0n, toEmployer: 0n, status: Item.Planned })),
      };
      offer(o, e, 'createOrder', [input], () => orders.push(o));
    }

    for (const o of orders) {
      const { id, order, e, f, items, credit, cases } = o;
      if (order.status === Order.AwaitingFunding) {
        offer(o, f, 'fund', [id], 'Unauthorized');
        if (at >= items[0].dueAt) {
          offer(o, e, 'fund', [id], 'DeadlinePassed');
          offer(o, e, 'cancelOrder', [id], () => { order.status = Order.Cancelled; });
        } else {
          offer(o, e, 'fund', [id], () => {
            order.status = Order.Active;
            o.remaining = order.totalAmount;
            funded[e.address] += o.remaining;
            for (const m of items) m.status = Item.Pending;
          });
        }
        continue;
      }
      for (const party of [e, f]) {
        const a = party.address;
        if (credit[a]) {
          offer(o, party, 'withdraw', [id], () => {
            paid[a] += credit[a];
            credit[a] = 0n;
            (o.withdrawn ??= new Set()).add(a);
          });
        } else if (o.withdrawn?.has(a)) {
          offer(o, party, 'withdraw', [id], 'NothingToWithdraw');
        }
      }
      if (order.status !== Order.Active) continue;

      items.forEach((m, i) => {
        function settle(workerShare) {
          expect(m.status).not.to.equal(Item.Settled);
          m.status = Item.Settled;
          m.toFreelancer = workerShare;
          m.toEmployer = m.amount - workerShare;
          credit[f.address] += workerShare;
          credit[e.address] += m.toEmployer;
          o.remaining -= m.amount;
          if (++order.settledCount === items.length) order.status = Order.Settled;
        }
        if (m.status === Item.Pending) {
          offer(o, e, 'approveMilestone', [id, i], 'InvalidMilestoneStatus');
          if (at < m.dueAt) {
            offer(o, e, 'submit', [id, i, delivery], 'Unauthorized');
            offer(o, f, 'submit', [id, i, delivery], () => {
              m.status = Item.Submitted;
              m.deliveryHash = delivery;
              m.reviewEnd = at + order.reviewWindow;
            });
            if (random() < 0.14) offer(o, e, 'refundOverdue', [id, i], () => settle(0n), m.dueAt);
          } else offer(o, e, 'refundOverdue', [id, i], () => settle(0n));
        } else if (m.status === Item.Submitted) {
          if (at < m.reviewEnd) {
            offer(o, e, 'approveMilestone', [id, i], () => settle(m.amount));
            const opener = pick([e, f]);
            offer(o, opener, 'raiseDispute', [id, i, reason], () => {
              m.status = Item.Disputed;
              cases[i] = { ...order, opener: opener.address, reasonHash: reason, amount: m.amount,
                switchAt: at + order.arbitrationWindow, toFreelancer: 0n, toEmployer: 0n, status: Case.Open };
            });
          }
          offer(o, f, 'claimReviewTimeout', [id, i], () => settle(m.amount), Math.max(at, m.reviewEnd));
        } else if (m.status === Item.Disputed) {
          const c = cases[i];
          const judge = c.backupArbitrator !== ethers.ZeroAddress && at >= c.switchAt ? backup : primary;
          const share = BigInt(Math.floor(random() * (Number(m.amount) + 1)));
          offer(o, judge, 'rule', [id, i, m.amount + 1n, 0n], 'InvalidSplit');
          offer(o, judge, 'rule', [id, i, share, m.amount - share], () => {
            settle(share);
            Object.assign(c, { status: Case.Closed, toFreelancer: share, toEmployer: m.amount - share });
          });
        } else {
          offer(o, e, 'approveMilestone', [id, i], 'InvalidMilestoneStatus');
        }
      });
    }

    // Sample invalid categories uniformly so accumulated old withdrawals don't dominate.
    const category = pick([...new Set(invalid.map(x => x.error))]);
    const action = category && random() < 0.24 ? pick(invalid.filter(x => x.error === category)) : pick(valid);
    const { o, actor, method, args, apply, when, error } = action;
    history.push({ when, caller: actor.address, method, args, error });
    await time.setNextBlockTimestamp(when);
    const target = method === 'rule' ? dr : escrow;
    const tx = target.connect(actor)[method](...args);
    if (error) {
      await expect(tx).to.be.revertedWithCustomError(escrow, error);
    } else {
      await (await tx).wait();
      apply();
      o.checks = orderChecks(ctx, o, accounts);
    }
    now = when;
    await verify();
    const key = error || method;
    hits[key] = (hits[key] || 0) + 1;
  }
}

describe('Seeded stateful model-based invariants', function () {
  // Instrumented eth_call traces are much slower than ordinary Hardhat reads.
  this.timeout(require('hardhat').__SOLIDITY_COVERAGE_RUNNING ? 1200000 : 240000);
  it('matches the independent ledger after every success and revert', async function () {
    const hits = {}, traces = {};
    try {
      for (const seed of seeds) {
        traces[seed] = [];
        await runSeed(seed, hits, traces[seed]);
        console.log('seed=%d attempts=%d', seed, traces[seed].length);
      }
      for (const [name, limit] of Object.entries(minimum)) {
        expect(hits[name] || 0, name).to.be.at.least(limit);
      }
    } catch (err) {
      console.log(JSON.stringify(traces, (_, v) => typeof v === 'bigint' ? String(v) : v));
      throw err;
    } finally {
      console.table(Object.fromEntries(Object.keys({ ...minimum, ...hits }).map(name =>
        [name, { hits: hits[name] || 0, minimum: minimum[name] || 0 }])));
    }
  });
});
