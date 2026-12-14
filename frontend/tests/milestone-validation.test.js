import { describe, expect, test } from 'bun:test';
import { ethers } from 'ethers';
import { escrowAbi, extractCreatedOrderId } from '../src/services/blockchain.js';
import {
  formatEthGas,
  formatTokenExact,
  formatTokenUnits,
  hashOffChainText,
  sumBigInts,
} from '../src/utils/format.js';
import {
  validateFaucetAmount,
  validateHashOrText,
  validateMilestones,
  validateOrderId,
  validateOrderRoles,
  validateSplitAllocation,
  validateTokenAmount,
  validateWindowSeconds,
} from '../src/utils/validation.js';

const EMP = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const FREE = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const PRIM = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const BACK = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

describe('MockUSDC 6-decimal formatting & BigInt validation', () => {
  test('parses and formats 6-decimal mUSDC strictly via BigInt without floating-point errors', () => {
    const a = validateTokenAmount('0.1');
    const b = validateTokenAmount('0.2');
    expect(a.valid).toBe(true);
    expect(b.valid).toBe(true);
    expect(a.units).toBe(100_000n);
    expect(b.units).toBe(200_000n);
    expect(sumBigInts([a.units, b.units])).toBe(300_000n);
    expect(formatTokenUnits(300_000n)).toBe('0.3');
    expect(formatTokenUnits(1_234_567_890n)).toBe('1,234.56789');
    expect(formatTokenExact(1_000_000n)).toBe('1');
    expect(formatTokenUnits(null)).toBe('—');
  });

  test('rejects negative, zero, malformed, and >6 decimal mUSDC inputs', () => {
    expect(validateTokenAmount('0').valid).toBe(false);
    expect(validateTokenAmount('0', { allowZero: true }).valid).toBe(true);
    expect(validateTokenAmount('-10').valid).toBe(false);
    expect(validateTokenAmount('1.1234567').valid).toBe(false);
    expect(validateTokenAmount('1.123456').valid).toBe(true);
    expect(validateTokenAmount('1e5').valid).toBe(false);
  });

  test('enforces MockUSDC 10,000 mUSDC faucet limit and formats gas ETH separately', () => {
    expect(validateFaucetAmount('10000').valid).toBe(true);
    expect(validateFaucetAmount('10000.000001').valid).toBe(false);
    expect(formatEthGas('50000000000000000')).toBe('0.05');
    expect(formatEthGas(null)).toBe('—');
  });
});

describe('Order role, window, hash, milestone & split validation', () => {
  test('enforces 4-way distinct role addresses with optional ZeroAddress backup arbitrator', () => {
    const okNoBackup = validateOrderRoles({
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: '',
    });
    expect(okNoBackup.valid).toBe(true);
    expect(okNoBackup.normalized.backupArbitrator).toBe(ethers.ZeroAddress);

    const okWithBackup = validateOrderRoles({
      employer: EMP,
      freelancer: FREE,
      primaryArbitrator: PRIM,
      backupArbitrator: BACK,
    });
    expect(okWithBackup.valid).toBe(true);

    // Self-payment rejected
    expect(
      validateOrderRoles({ employer: EMP, freelancer: EMP, primaryArbitrator: PRIM }).valid,
    ).toBe(false);

    // Primary arbitrator cannot match employer or freelancer
    expect(
      validateOrderRoles({ employer: EMP, freelancer: FREE, primaryArbitrator: FREE }).valid,
    ).toBe(false);

    // Backup arbitrator cannot duplicate primary
    expect(
      validateOrderRoles({
        employer: EMP,
        freelancer: FREE,
        primaryArbitrator: PRIM,
        backupArbitrator: PRIM,
      }).valid,
    ).toBe(false);
  });

  test('validates review/arbitration window bounds (1s..365d)', () => {
    expect(validateWindowSeconds('1').valid).toBe(true);
    expect(validateWindowSeconds('31536000').valid).toBe(true);
    expect(validateWindowSeconds('0').valid).toBe(false);
    expect(validateWindowSeconds('31536001').valid).toBe(false);
    expect(validateWindowSeconds('86400.5').valid).toBe(false);
  });

  test('validates off-chain text hashing vs raw bytes32 digests and rejects ZeroHash', () => {
    const fromText = validateHashOrText('Agreement v1');
    expect(fromText.valid).toBe(true);
    expect(fromText.isRawHash).toBe(false);
    expect(fromText.hash).toBe(hashOffChainText('Agreement v1'));

    const rawValid = validateHashOrText(ethers.id('direct-hash'));
    expect(rawValid.valid).toBe(true);
    expect(rawValid.isRawHash).toBe(true);

    expect(validateHashOrText(ethers.ZeroHash).valid).toBe(false);
    expect(validateHashOrText('0x1234').valid).toBe(false);
    expect(validateHashOrText('   ').valid).toBe(false);
  });

  test('validates 1..10 milestones, future dueAt vs chainNow, and exact BigInt sum', () => {
    const now = 1_700_000_000;
    expect(validateMilestones([], now).valid).toBe(false);

    const eleven = Array.from({ length: 11 }, (_, i) => ({
      amount: '10',
      dueAtUnix: now + (i + 1) * 3600,
    }));
    expect(validateMilestones(eleven, now).valid).toBe(false);

    const pastDue = validateMilestones([{ amount: '100', dueAtUnix: now }], now);
    expect(pastDue.valid).toBe(false);
    expect(pastDue.rowErrors[0].dueAt).toContain('strictly in the future');

    const ok = validateMilestones(
      [
        { amount: '200.5', dueAtUnix: now + 3600 },
        { amount: '300.25', dueAtUnix: now + 7200 },
      ],
      now,
    );
    expect(ok.valid).toBe(true);
    expect(ok.totalUnits).toBe(500_750_000n);
  });

  test('validates split allocations summing strictly to disputed milestone amount', () => {
    const milestoneUnits = 500_000_000n; // 500 mUSDC
    expect(validateSplitAllocation('350', '150', milestoneUnits).valid).toBe(true);
    expect(validateSplitAllocation('500', '0', milestoneUnits).valid).toBe(true);
    expect(validateSplitAllocation('0', '500', milestoneUnits).valid).toBe(true);
    expect(validateSplitAllocation('350', '149.999999', milestoneUnits).valid).toBe(false);
    expect(validateSplitAllocation('350', '151', milestoneUnits).valid).toBe(false);
    expect(validateOrderId('42').valid).toBe(true);
    expect(validateOrderId('0').valid).toBe(false);
  });

  test('extractCreatedOrderId parses OrderCreated strictly from the expected Escrow contract', () => {
    const iface = new ethers.Interface(escrowAbi);
    const escrowAddress = '0xdc50f80954d13665898C1b1c988109eA438BA303';
    const decoyAddress = '0x000000000000000000000000000000000000dEaD';

    const encoded = iface.encodeEventLog(iface.getEvent('OrderCreated'), [
      7n,
      EMP,
      FREE,
      PRIM,
      BACK,
      ethers.id('terms'),
      86400n,
      172800n,
      1_000_000_000n,
      3n,
    ]);

    const receiptWithDecoyOnly = {
      logs: [{ address: decoyAddress, topics: encoded.topics, data: encoded.data }],
    };
    expect(extractCreatedOrderId(receiptWithDecoyOnly, iface, escrowAddress)).toBeNull();

    const receiptValid = {
      logs: [{ address: escrowAddress.toLowerCase(), topics: encoded.topics, data: encoded.data }],
    };
    expect(extractCreatedOrderId(receiptValid, iface, escrowAddress)).toBe('7');
  });
});
