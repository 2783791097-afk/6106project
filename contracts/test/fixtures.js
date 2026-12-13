const { ethers } = require('hardhat');
const { time } = require('@nomicfoundation/hardhat-network-helpers');

const usdc = n => ethers.parseUnits(String(n), 6);
const delivery = ethers.id('delivery');
const reason = ethers.id('reason');
const Order = { AwaitingFunding: 0n, Active: 1n, Settled: 2n, Cancelled: 3n };
const Item = { Planned: 0n, Pending: 1n, Submitted: 2n, Disputed: 3n, Settled: 4n };
const Case = { None: 0n, Open: 1n, Closed: 2n };

async function deploy(name, ...args) {
  const contract = await ethers.deployContract(name, args);
  return contract.waitForDeployment();
}

async function unbound(tokenName = 'MockUSDC') {
  const [employer, freelancer, primary, backup, other] = await ethers.getSigners();
  const token = await deploy(tokenName);
  const escrow = await deploy('Escrow', token.target);
  const dr = await deploy('DisputeResolution', escrow.target);
  const now = await time.latest();
  const input = {
    freelancer: freelancer.address,
    primaryArbitrator: primary.address,
    backupArbitrator: backup.address,
    termsHash: ethers.id('terms'),
    reviewWindow: 600,
    arbitrationWindow: 900,
    totalAmount: usdc(200),
    milestones: [{ amount: usdc(200), dueAt: now + 3600 }],
  };
  return { employer, freelancer, primary, backup, other, token, escrow, dr, input };
}

async function setup() {
  const ctx = await unbound();
  await ctx.escrow.bindResolver(ctx.dr.target);
  return ctx;
}

async function fundOrder({ token, escrow, input }, overrides = {}) {
  const order = { ...input, ...overrides };
  const id = await escrow.nextOrderId();
  await escrow.createOrder(order);
  await token.approve(escrow.target, order.totalAmount);
  await escrow.fund(id);
  return id;
}

async function funded() {
  const ctx = await setup();
  await fundOrder(ctx);
  return ctx;
}

async function submitted() {
  const ctx = await funded();
  await ctx.escrow.connect(ctx.freelancer).submit(1, 0, delivery);
  return ctx;
}

async function disputed() {
  const ctx = await submitted();
  await ctx.escrow.raiseDispute(1, 0, reason);
  return ctx;
}

module.exports = {
  usdc, delivery, reason, Order, Item, Case, deploy, unbound, setup, fundOrder, funded, submitted, disputed,
};
