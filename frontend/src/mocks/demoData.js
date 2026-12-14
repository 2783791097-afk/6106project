import { ethers } from 'ethers';
import {
  CASE_STATUS,
  DAY_SECONDS,
  MILESTONE_STATUS,
  ORDER_STATUS,
} from '../constants/orders.js';

export const DEMO_STORAGE_KEY = 'escrowflow_milestone_demo_v2';

// Four deterministic simulated identities matching all canonical contract roles.
export const DEMO_IDENTITIES = [
  {
    id: 'employer',
    role: 'Employer',
    label: 'Demo Employer',
    organization: 'Northwind Digital (Simulated)',
    address: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
    summary: 'Mints MockUSDC, creates & funds milestone orders, approves work, opens disputes, withdraws refunds.',
  },
  {
    id: 'freelancer',
    role: 'Freelancer',
    label: 'Demo Freelancer',
    organization: 'Studio Kestrel (Simulated)',
    address: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
    summary: 'Submits milestone delivery hashes, claims review timeouts, adds dispute evidence, withdraws earned mUSDC.',
  },
  {
    id: 'primary_arbitrator',
    role: 'Primary Arbitrator',
    label: 'Demo Primary Arbitrator',
    organization: 'Primary Arbitration Desk (Simulated)',
    address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
    summary: 'Issues split rulings on open milestone disputes prior to the backup switch deadline.',
  },
  {
    id: 'backup_arbitrator',
    role: 'Backup Arbitrator',
    label: 'Demo Backup Arbitrator',
    organization: 'Backup Arbitration Desk (Simulated)',
    address: '0x90F79bf6EB2c4f870365E785982E1f101E93b906',
    summary: 'Assumes ruling authority once an open dispute reaches or passes switchAt.',
  },
];

const EMP = DEMO_IDENTITIES[0].address;
const FREE = DEMO_IDENTITIES[1].address;
const PRIM = DEMO_IDENTITIES[2].address;
const BACK = DEMO_IDENTITIES[3].address;

export function createInitialDemoState(nowSeconds = Math.floor(Date.now() / 1000)) {
  const now = Number(nowSeconds);

  const orders = [
    // Order #1: Active — 3 milestones (Settled with claimable credit, Disputed open for primary, Pending future)
    {
      id: '1',
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: BACK,
      termsHash: ethers.id('Enterprise billing dashboard milestone agreement v1.0'),
      termsLabel: 'Enterprise billing dashboard milestone agreement (Demo off-chain note)',
      reviewWindow: 2 * DAY_SECONDS,
      arbitrationWindow: 3 * DAY_SECONDS,
      totalAmount: '1000000000', // 1,000 mUSDC
      milestoneCount: 3,
      settledCount: 1,
      status: ORDER_STATUS.ACTIVE,
      employerClaimable: '0',
      freelancerClaimable: '200000000', // 200 mUSDC ready to withdraw!
      milestones: [
        {
          idx: 0,
          amount: '200000000',
          dueAt: now + 5 * DAY_SECONDS,
          deliveryHash: ethers.id('ipfs://demo-m0/architecture-spec-v1.pdf'),
          reviewEnd: now + 1 * DAY_SECONDS,
          toFreelancer: '200000000',
          toEmployer: '0',
          status: MILESTONE_STATUS.SETTLED,
          disputeCase: null,
        },
        {
          idx: 1,
          amount: '500000000',
          dueAt: now + 10 * DAY_SECONDS,
          deliveryHash: ethers.id('ipfs://demo-m1/frontend-milestone-bundle.tar.gz'),
          reviewEnd: now + 2 * DAY_SECONDS,
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.DISPUTED,
          disputeCase: {
            orderId: '1',
            milestoneIndex: 1,
            employer: EMP,
            freelancer: FREE,
            primaryArbitrator: PRIM,
            backupArbitrator: BACK,
            opener: EMP,
            reasonHash: ethers.id('Responsive mobile invoice export missing CSV rounding fixtures'),
            amount: '500000000',
            arbitrationWindow: 3 * DAY_SECONDS,
            switchAt: now + 3 * DAY_SECONDS,
            toFreelancer: '0',
            toEmployer: '0',
            status: CASE_STATUS.OPEN,
            evidence: [
              {
                author: EMP,
                digest: ethers.id('qa-defect-report-rounding-v1.json'),
              },
            ],
          },
        },
        {
          idx: 2,
          amount: '300000000',
          dueAt: now + 18 * DAY_SECONDS,
          deliveryHash: ethers.ZeroHash,
          reviewEnd: 0,
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.PENDING,
          disputeCase: null,
        },
      ],
      source: 'demo',
    },

    // Order #2: AwaitingFunding — ready to demonstrate Approve + Fund or Cancel
    {
      id: '2',
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: ethers.ZeroAddress,
      termsHash: ethers.id('Smart contract gas audit & integration checklist v2'),
      termsLabel: 'Smart contract gas audit & integration checklist (Awaiting Funding)',
      reviewWindow: 1 * DAY_SECONDS,
      arbitrationWindow: 2 * DAY_SECONDS,
      totalAmount: '1000000000', // 1,000 mUSDC
      milestoneCount: 2,
      settledCount: 0,
      status: ORDER_STATUS.AWAITING_FUNDING,
      employerClaimable: '0',
      freelancerClaimable: '0',
      milestones: [
        {
          idx: 0,
          amount: '400000000',
          dueAt: now + 7 * DAY_SECONDS,
          deliveryHash: ethers.ZeroHash,
          reviewEnd: 0,
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.PLANNED,
          disputeCase: null,
        },
        {
          idx: 1,
          amount: '600000000',
          dueAt: now + 14 * DAY_SECONDS,
          deliveryHash: ethers.ZeroHash,
          reviewEnd: 0,
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.PLANNED,
          disputeCase: null,
        },
      ],
      source: 'demo',
    },

    // Order #3: Active — Deadline & Timeout paths (Overdue refund, Review timeout claim, Reviewable submission)
    {
      id: '3',
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: BACK,
      termsHash: ethers.id('PostgreSQL projection & SLA timeout test package'),
      termsLabel: 'PostgreSQL projection & SLA timeout test package',
      reviewWindow: 1 * DAY_SECONDS,
      arbitrationWindow: 2 * DAY_SECONDS,
      totalAmount: '600000000', // 600 mUSDC
      milestoneCount: 3,
      settledCount: 0,
      status: ORDER_STATUS.ACTIVE,
      employerClaimable: '0',
      freelancerClaimable: '0',
      milestones: [
        {
          idx: 0,
          amount: '150000000',
          dueAt: now - 3600, // Overdue by 1h -> employer can refundOverdue
          deliveryHash: ethers.ZeroHash,
          reviewEnd: 0,
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.PENDING,
          disputeCase: null,
        },
        {
          idx: 1,
          amount: '250000000',
          dueAt: now + 3 * DAY_SECONDS,
          deliveryHash: ethers.id('ipfs://demo-order3/m1-deliverable.zip'),
          reviewEnd: now - 1800, // Review expired 30m ago -> freelancer can claimReviewTimeout
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.SUBMITTED,
          disputeCase: null,
        },
        {
          idx: 2,
          amount: '200000000',
          dueAt: now + 6 * DAY_SECONDS,
          deliveryHash: ethers.id('ipfs://demo-order3/m2-api-docs.md'),
          reviewEnd: now + 1 * DAY_SECONDS, // Within review -> employer can approve or raiseDispute
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.SUBMITTED,
          disputeCase: null,
        },
      ],
      source: 'demo',
    },

    // Order #4: Active — Backup Arbitrator Escalation (switchAt already passed)
    {
      id: '4',
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: BACK,
      termsHash: ethers.id('Cross-browser MetaMask wallet UX audit'),
      termsLabel: 'Cross-browser MetaMask wallet UX audit (Backup Arbitrator Active)',
      reviewWindow: 1 * DAY_SECONDS,
      arbitrationWindow: 2 * DAY_SECONDS,
      totalAmount: '500000000', // 500 mUSDC
      milestoneCount: 1,
      settledCount: 0,
      status: ORDER_STATUS.ACTIVE,
      employerClaimable: '0',
      freelancerClaimable: '0',
      milestones: [
        {
          idx: 0,
          amount: '500000000',
          dueAt: now + 4 * DAY_SECONDS,
          deliveryHash: ethers.id('ipfs://demo-order4/ux-audit-v1.pdf'),
          reviewEnd: now + 12 * 3600,
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.DISPUTED,
          disputeCase: {
            orderId: '4',
            milestoneIndex: 0,
            employer: EMP,
            freelancer: FREE,
            primaryArbitrator: PRIM,
            backupArbitrator: BACK,
            opener: FREE,
            reasonHash: ethers.id('Primary arbitrator unresponsive past arbitration window'),
            amount: '500000000',
            arbitrationWindow: 2 * DAY_SECONDS,
            switchAt: now - 7200, // Passed 2h ago -> Backup Arbitrator is now eligible!
            toFreelancer: '0',
            toEmployer: '0',
            status: CASE_STATUS.OPEN,
            evidence: [],
          },
        },
      ],
      source: 'demo',
    },

    // Order #5: Settled (split dispute resolved + both credits withdrawn)
    {
      id: '5',
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: ethers.ZeroAddress,
      termsHash: ethers.id('OpenAPI specification & Sepolia deployment verification'),
      termsLabel: 'OpenAPI specification & Sepolia deployment verification (Settled)',
      reviewWindow: 1 * DAY_SECONDS,
      arbitrationWindow: 2 * DAY_SECONDS,
      totalAmount: '500000000',
      milestoneCount: 2,
      settledCount: 2,
      status: ORDER_STATUS.SETTLED,
      employerClaimable: '0',
      freelancerClaimable: '0',
      milestones: [
        {
          idx: 0,
          amount: '300000000',
          dueAt: now - 5 * DAY_SECONDS,
          deliveryHash: ethers.id('ipfs://demo-order5/openapi.yaml'),
          reviewEnd: now - 4 * DAY_SECONDS,
          toFreelancer: '300000000',
          toEmployer: '0',
          status: MILESTONE_STATUS.SETTLED,
          disputeCase: null,
        },
        {
          idx: 1,
          amount: '200000000',
          dueAt: now - 2 * DAY_SECONDS,
          deliveryHash: ethers.id('ipfs://demo-order5/sepolia-check.md'),
          reviewEnd: now - 1 * DAY_SECONDS,
          toFreelancer: '120000000',
          toEmployer: '80000000',
          status: MILESTONE_STATUS.SETTLED,
          disputeCase: {
            orderId: '5',
            milestoneIndex: 1,
            employer: EMP,
            freelancer: FREE,
            primaryArbitrator: PRIM,
            backupArbitrator: ethers.ZeroAddress,
            opener: EMP,
            reasonHash: ethers.id('Partial delivery accepted under split ruling'),
            amount: '200000000',
            arbitrationWindow: 2 * DAY_SECONDS,
            switchAt: now + DAY_SECONDS,
            toFreelancer: '120000000',
            toEmployer: '80000000',
            status: CASE_STATUS.CLOSED,
            evidence: [],
          },
        },
      ],
      source: 'demo',
    },

    // Order #6: Cancelled (unfunded order cancelled by employer)
    {
      id: '6',
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: ethers.ZeroAddress,
      termsHash: ethers.id('Superseded design prototype scope'),
      termsLabel: 'Superseded design prototype scope (Cancelled)',
      reviewWindow: 1 * DAY_SECONDS,
      arbitrationWindow: 2 * DAY_SECONDS,
      totalAmount: '500000000',
      milestoneCount: 2,
      settledCount: 0,
      status: ORDER_STATUS.CANCELLED,
      employerClaimable: '0',
      freelancerClaimable: '0',
      milestones: [
        {
          idx: 0,
          amount: '250000000',
          dueAt: now + 7 * DAY_SECONDS,
          deliveryHash: ethers.ZeroHash,
          reviewEnd: 0,
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.PLANNED,
          disputeCase: null,
        },
        {
          idx: 1,
          amount: '250000000',
          dueAt: now + 14 * DAY_SECONDS,
          deliveryHash: ethers.ZeroHash,
          reviewEnd: 0,
          toFreelancer: '0',
          toEmployer: '0',
          status: MILESTONE_STATUS.PLANNED,
          disputeCase: null,
        },
      ],
      source: 'demo',
    },
  ];

  return {
    version: 2,
    activeIdentityId: 'employer',
    nextOrderId: orders.length + 1,
    simSequence: 1,
    // Per-identity MockUSDC balances (6 decimals) & Escrow allowances
    tokenBalances: {
      [EMP.toLowerCase()]: '25000000000', // 25,000 mUSDC
      [FREE.toLowerCase()]: '1500000000', // 1,500 mUSDC
      [PRIM.toLowerCase()]: '0',
      [BACK.toLowerCase()]: '0',
    },
    tokenAllowances: {
      [EMP.toLowerCase()]: '0',
      [FREE.toLowerCase()]: '0',
      [PRIM.toLowerCase()]: '0',
      [BACK.toLowerCase()]: '0',
    },
    orders: orders.reverse(),
  };
}
