import { Component, useEffect, useRef, useState } from 'react';
import { ethers } from 'ethers';
import {
  CASE_STATUS,
  MILESTONE_STATUS,
  ORDER_STATUS,
  config,
  errorText,
  fmt,
  getContracts,
  hashText,
  sameAddress,
  shortAddress,
  units
} from './contract';

const API = config.apiBase;
const DAY = 86400;
const MAX_WINDOW = 31536000;
const MAX_MILESTONES = 10;
const FAUCET_AMOUNT = '10000';
const RECENT_LIMIT = 100;
const HAS_WALLET = typeof window !== 'undefined' && !!window.ethereum;
const DEFAULT_MILESTONES = [
  { amount: '200', dueDays: '7' },
  { amount: '500', dueDays: '14' },
  { amount: '300', dueDays: '21' }
];
const ORDER_TONE = ['warn', 'ok', 'done', 'muted'];
const MILESTONE_TONE = ['muted', 'ok', 'warn', 'bad', 'done'];
const CASE_TONE = ['muted', 'bad', 'done'];

function formatTime(ts) {
  if (!ts) return '—';
  return new Date(Number(ts) * 1000).toLocaleString();
}

function formatDays(seconds) {
  const days = Number(seconds) / DAY;
  return `${Number.isInteger(days) ? days : days.toFixed(2)} day(s)`;
}

function wallClock() {
  return BigInt(Math.floor(Date.now() / 1000));
}

function safeUnits(value) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  try {
    return units(value);
  } catch {
    return null;
  }
}

function parseAddress(value, label) {
  const text = value.trim();
  if (!ethers.isAddress(text)) throw new Error(`${label}: enter a valid 0x address.`);
  const address = ethers.getAddress(text);
  if (address === ethers.ZeroAddress) throw new Error(`${label}: the zero address is not allowed.`);
  return address;
}

function durationSeconds(value, label, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label}: enter a positive number of days.`);
  const seconds = Math.round(n * DAY);
  if (seconds < 1) throw new Error(`${label}: must be at least one second.`);
  if (max && seconds > max) throw new Error(`${label}: at most ${max / DAY} days.`);
  return seconds;
}

function normalizeOrder(id, o) {
  return {
    id: id.toString(),
    employer: o.employer,
    freelancer: o.freelancer,
    primaryArbitrator: o.primaryArbitrator,
    backupArbitrator: o.backupArbitrator,
    termsHash: o.termsHash,
    reviewWindow: o.reviewWindow,
    arbitrationWindow: o.arbitrationWindow,
    totalAmount: o.totalAmount,
    milestoneCount: Number(o.milestoneCount),
    settledCount: Number(o.settledCount),
    status: Number(o.status)
  };
}

function normalizeMilestone(m, index) {
  return {
    index,
    amount: m.amount,
    dueAt: m.dueAt,
    deliveryHash: m.deliveryHash,
    reviewEnd: m.reviewEnd,
    toFreelancer: m.toFreelancer,
    toEmployer: m.toEmployer,
    status: Number(m.status)
  };
}

function normalizeCase(c) {
  return {
    primaryArbitrator: c.primaryArbitrator,
    backupArbitrator: c.backupArbitrator,
    opener: c.opener,
    reasonHash: c.reasonHash,
    amount: c.amount,
    arbitrationWindow: c.arbitrationWindow,
    switchAt: c.switchAt,
    toFreelancer: c.toFreelancer,
    toEmployer: c.toEmployer,
    status: Number(c.status)
  };
}

// Primary rules until switchAt; from switchAt on only the backup (if configured).
// `now` must be the latest block timestamp (never the browser clock).
function currentArbitrator(caseInfo, now) {
  if (!caseInfo || !now) return null;
  if (caseInfo.backupArbitrator === ethers.ZeroAddress) return caseInfo.primaryArbitrator;
  return now < caseInfo.switchAt ? caseInfo.primaryArbitrator : caseInfo.backupArbitrator;
}

async function syncOrder(id) {
  try {
    const response = await fetch(`${API}/api/orders/${id}/sync`, { method: 'POST' });
    return response.ok;
  } catch {
    return false;
  }
}

function Badge({ tone, children }) {
  return <span className={`badge ${tone || ''}`}>{children}</span>;
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <main className="wrap">
          <section className="status">
            <h2>Something went wrong</h2>
            <p>{String(this.state.error?.message || this.state.error)}</p>
            <button onClick={() => window.location.reload()}>Reload</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <EscrowApp />
    </ErrorBoundary>
  );
}

function EscrowApp() {
  const [ctx, setCtx] = useState(null);
  const [account, setAccount] = useState('');
  const [message, setMessage] = useState(
    HAS_WALLET
      ? 'Connect MetaMask on the configured test network.'
      : 'MetaMask not detected. Install MetaMask (or another injected wallet) and reload to use this app.'
  );
  const [txHash, setTxHash] = useState('');
  const [busy, setBusy] = useState(false);
  const [chainTime, setChainTime] = useState(0n);
  const [balance, setBalance] = useState(null);
  const [orders, setOrders] = useState([]);
  // draftId: what the user typed / clicked. loaded: the detail actually fetched, tagged with the
  // request key it was fetched for. Actions render only when loaded.requestKey === draftId.
  const [draftId, setDraftId] = useState('1');
  const [loaded, setLoaded] = useState(null);
  const [detailError, setDetailError] = useState('');
  const requestRef = useRef('');
  const loadedIdRef = useRef('');

  const [freelancer, setFreelancer] = useState('');
  const [primaryArb, setPrimaryArb] = useState('');
  const [backupArb, setBackupArb] = useState('');
  const [terms, setTerms] = useState('');
  const [reviewDays, setReviewDays] = useState('1');
  const [arbitrationDays, setArbitrationDays] = useState('2');
  const [milestoneRows, setMilestoneRows] = useState(DEFAULT_MILESTONES);

  const [delivery, setDelivery] = useState({});
  const [reasons, setReasons] = useState({});
  const [evidence, setEvidence] = useState({});
  const [rulings, setRulings] = useState({});

  useEffect(() => {
    const eth = typeof window !== 'undefined' ? window.ethereum : undefined;
    if (!eth?.on) return undefined;
    const reset = () => {
      setCtx(null);
      setAccount('');
      setOrders([]);
      requestRef.current = '';
      loadedIdRef.current = '';
      setLoaded(null);
      setChainTime(0n);
      setBalance(null);
      setTxHash('');
      setMessage('Wallet account or network changed. Reconnect.');
    };
    eth.on('accountsChanged', reset);
    eth.on('chainChanged', reset);
    return () => {
      eth.removeListener?.('accountsChanged', reset);
      eth.removeListener?.('chainChanged', reset);
    };
  }, []);

  // All authorization and deadline checks use the latest block timestamp (INTERFACES.md).
  // 0n means chain time is unknown: every time-gated action stays disabled.
  const now = chainTime;
  const timeKnown = now > 0n;

  function requireCtx() {
    if (!ctx) throw new Error('Connect MetaMask first.');
    return ctx;
  }

  async function latestChainTime(c) {
    const block = await c.provider.getBlock('latest');
    if (!block) throw new Error('Could not read the latest block.');
    const t = BigInt(block.timestamp);
    setChainTime(t);
    return t;
  }

  function clearDetail() {
    loadedIdRef.current = '';
    setLoaded(null);
  }

  function changeDraft(value) {
    setDraftId(value);
    requestRef.current = String(value).trim();
    clearDetail();
    setDetailError('');
  }

  function assertLoaded(orderId) {
    if (!loadedIdRef.current || loadedIdRef.current !== String(orderId)) {
      throw new Error(`Order #${orderId} is no longer the loaded order. Load it again before acting.`);
    }
  }

  async function run(fn) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function loadDetail(c, acct, id) {
    const key = String(id).trim();
    requestRef.current = key;
    let orderId;
    try {
      orderId = BigInt(key);
    } catch {
      clearDetail();
      setDetailError('Enter a numeric order ID.');
      return;
    }
    if (orderId < 1n) {
      clearDetail();
      setDetailError('Order IDs start at 1.');
      return;
    }
    // A different order was requested: drop the old detail immediately so it can never stay actionable.
    if (loadedIdRef.current !== orderId.toString()) clearDetail();
    try {
      const result = await c.escrow.getOrderWithMilestones(orderId);
      const order = normalizeOrder(orderId, result.order);
      const milestones = Array.from(result.milestones, normalizeMilestone);
      const cases = {};
      await Promise.all(
        milestones
          .filter((m) => m.status === 3)
          .map(async (m) => {
            cases[m.index] = normalizeCase(await c.dispute.getCase(orderId, m.index));
          })
      );
      const [claimable, employerCredit, freelancerCredit] = await Promise.all([
        c.escrow.claimableOf(orderId, acct),
        c.escrow.claimableOf(orderId, order.employer),
        c.escrow.claimableOf(orderId, order.freelancer)
      ]);
      if (requestRef.current !== key) return; // selection changed while loading
      loadedIdRef.current = order.id;
      setLoaded({ requestKey: key, order, milestones, cases, claimable, employerCredit, freelancerCredit });
      setDetailError('');
    } catch (e) {
      if (requestRef.current !== key) return;
      clearDetail();
      setDetailError(`Order #${orderId} could not be loaded: ${errorText(e)}`);
    }
  }

  async function loadOrders(c) {
    const next = await c.escrow.nextOrderId();
    const ids = [];
    for (let i = next - 1n; i >= 1n && ids.length < RECENT_LIMIT; i -= 1n) ids.push(i);
    const rows = await Promise.all(
      ids.map(async (i) => {
        const result = await c.escrow.getOrderWithMilestones(i);
        return { ...normalizeOrder(i, result.order), milestones: Array.from(result.milestones, normalizeMilestone) };
      })
    );
    setOrders(rows);
  }

  async function loadView(c, acct, id) {
    await latestChainTime(c);
    await loadDetail(c, acct, id);
  }

  async function refreshAll(c, acct, id) {
    await loadView(c, acct, id);
    setBalance(await c.token.balanceOf(acct));
    await loadOrders(c);
  }

  async function send(label, factory) {
    setTxHash('');
    setMessage(`${label}: confirm in MetaMask…`);
    const tx = await factory();
    setTxHash(tx.hash);
    setMessage(`${label}: waiting for confirmation…`);
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error(`${label}: transaction failed.`);
    return receipt;
  }

  async function finishTx(c, label, orderId, viewId) {
    let note = '';
    if (orderId !== null && orderId !== undefined) {
      const ok = await syncOrder(orderId);
      note = ok
        ? ' Backend indexed.'
        : ' Backend sync failed — the on-chain state is still valid; press "Sync selected order" to retry.';
    }
    const id = String(viewId ?? draftId).trim();
    if (id !== requestRef.current) changeDraft(id);
    setMessage(`${label}: confirmed.${note}`);
    try {
      await refreshAll(c, account, id);
    } catch (e) {
      setMessage(`${label}: confirmed.${note} Refresh failed: ${errorText(e)}`);
    }
  }

  // Order-scoped transaction: the order must still be the loaded one, and `check` (if any) is
  // re-evaluated against a freshly fetched latest block timestamp right before sending.
  function orderTx(label, orderId, factory, { onDone, check } = {}) {
    return run(async () => {
      const c = requireCtx();
      assertLoaded(orderId);
      const t = await latestChainTime(c);
      const problem = check ? check(t) : '';
      if (problem) throw new Error(`${label}: ${problem} (latest block ${formatTime(t)})`);
      assertLoaded(orderId);
      await send(label, () => factory(c));
      if (onDone) onDone();
      await finishTx(c, label, orderId, orderId);
    });
  }

  async function approveAndFund(c, orderId, total, approveLabel, fundLabel) {
    const owned = await c.token.balanceOf(account);
    if (owned < total) {
      throw new Error(`Not enough MockUSDC: you have ${fmt(owned)}, the order needs ${fmt(total)}. Use the faucet first.`);
    }
    const allowance = await c.token.allowance(account, c.addresses.escrow);
    if (allowance < total) {
      await send(`${approveLabel} · Approve ${fmt(total)} USDC for escrow`, () => c.token.approve(c.addresses.escrow, total));
    }
    await send(`${fundLabel} · Fund order #${orderId}`, () => c.escrow.fund(orderId));
  }

  const connect = () =>
    run(async () => {
      const c = await getContracts({ requestAccounts: true });
      const acct = await c.signer.getAddress();
      setCtx(c);
      setAccount(acct);
      setMessage(`Connected as ${shortAddress(acct)}. Loading…`);
      await refreshAll(c, acct, draftId);
      setMessage(`Connected as ${shortAddress(acct)}.`);
    });

  const refreshClick = () =>
    run(async () => {
      const c = requireCtx();
      await refreshAll(c, account, draftId);
      setMessage('Refreshed from chain.');
    });

  const loadSelected = () =>
    run(async () => {
      const c = requireCtx();
      await loadView(c, account, draftId);
    });

  const selectOrder = (id) =>
    run(async () => {
      const c = requireCtx();
      changeDraft(id);
      await loadView(c, account, id);
    });

  const claimFaucet = () =>
    run(async () => {
      const c = requireCtx();
      await send('Faucet', () => c.token.faucet(units(FAUCET_AMOUNT)));
      await finishTx(c, 'Claimed 10,000 test USDC', null, draftId);
    });

  const manualSync = () =>
    run(async () => {
      if (!detail) throw new Error('Load an order first.');
      assertLoaded(detail.order.id);
      const ok = await syncOrder(detail.order.id);
      setMessage(ok ? `Order #${detail.order.id} indexed by backend.` : `Backend sync failed for order #${detail.order.id}. The chain state is unaffected.`);
    });

  async function buildOrderInput(c) {
    const fl = parseAddress(freelancer, 'Freelancer');
    const pa = parseAddress(primaryArb, 'Primary arbitrator');
    const ba = backupArb.trim() ? parseAddress(backupArb, 'Backup arbitrator') : ethers.ZeroAddress;
    const roles = [account, fl, pa];
    if (ba !== ethers.ZeroAddress) roles.push(ba);
    if (new Set(roles.map((a) => a.toLowerCase())).size !== roles.length) {
      throw new Error('You (employer), the freelancer, the primary and the backup arbitrator must all be different addresses.');
    }
    if (!terms.trim()) throw new Error('Enter the agreed terms text (only its hash goes on chain).');
    const reviewWindow = durationSeconds(reviewDays, 'Review window', MAX_WINDOW);
    const arbitrationWindow = durationSeconds(arbitrationDays, 'Arbitration window', MAX_WINDOW);
    if (milestoneRows.length < 1 || milestoneRows.length > MAX_MILESTONES) {
      throw new Error(`An order needs 1 to ${MAX_MILESTONES} milestones.`);
    }
    // Due dates are future deadlines, so wall clock may serve as the base (never earlier than chain time).
    const blockTime = await latestChainTime(c);
    const base = blockTime > wallClock() ? blockTime : wallClock();
    const milestones = milestoneRows.map((row, i) => {
      const amount = safeUnits(row.amount);
      if (amount === null || amount <= 0n) throw new Error(`Milestone #${i}: enter a positive amount (max 6 decimals).`);
      const due = durationSeconds(row.dueDays, `Milestone #${i} due-in`);
      return { amount, dueAt: base + BigInt(due) };
    });
    const totalAmount = milestones.reduce((sum, m) => sum + m.amount, 0n);
    return {
      freelancer: fl,
      primaryArbitrator: pa,
      backupArbitrator: ba,
      termsHash: hashText(terms),
      reviewWindow: BigInt(reviewWindow),
      arbitrationWindow: BigInt(arbitrationWindow),
      totalAmount,
      milestones
    };
  }

  function findOrderId(c, receipt) {
    for (const log of receipt.logs) {
      if (!sameAddress(log.address, c.addresses.escrow)) continue;
      try {
        const parsed = c.escrow.interface.parseLog(log);
        if (parsed?.name === 'OrderCreated') return parsed.args.orderId;
      } catch {
        // not an escrow event we know
      }
    }
    return null;
  }

  const createOrder = (event) => {
    event.preventDefault();
    run(async () => {
      const c = requireCtx();
      const input = await buildOrderInput(c);
      const receipt = await send('Step 1/3 · Create order', () => c.escrow.createOrder(input));
      const orderId = findOrderId(c, receipt);
      if (orderId === null) {
        throw new Error('The order transaction confirmed but no OrderCreated event was found. Check Recent orders.');
      }
      const id = orderId.toString();
      changeDraft(id);
      await syncOrder(id);
      try {
        await approveAndFund(c, id, input.totalAmount, 'Step 2/3', 'Step 3/3');
      } catch (e) {
        setMessage(`Order #${id} was created, but funding did not complete: ${errorText(e)} You can finish funding from the Manage order card.`);
        try {
          await refreshAll(c, account, id);
        } catch {
          // keep the funding message visible
        }
        return;
      }
      setTerms('');
      await finishTx(c, `Order #${id} created and funded`, id, id);
    });
  };

  // Only the detail fetched for the currently requested ID is ever rendered or actionable.
  const draftKey = String(draftId).trim();
  const detail = loaded && loaded.requestKey === draftKey ? loaded : null;
  const order = detail?.order;
  const isEmployer = !!order && sameAddress(account, order.employer);
  const isFreelancer = !!order && sameAddress(account, order.freelancer);
  const isParty = isEmployer || isFreelancer;
  const isPrimary = !!order && sameAddress(account, order.primaryArbitrator);
  const isBackup = !!order && order.backupArbitrator !== ethers.ZeroAddress && sameAddress(account, order.backupArbitrator);
  const roles = [
    isEmployer && 'employer',
    isFreelancer && 'freelancer',
    isPrimary && 'primary arbitrator',
    isBackup && 'backup arbitrator'
  ].filter(Boolean);
  const earliestDue = detail?.milestones.length
    ? detail.milestones.reduce((min, m) => (m.dueAt < min ? m.dueAt : min), detail.milestones[0].dueAt)
    : 0n;
  const fundOpen = !!detail && timeKnown && now < earliestDue;
  const fullyPaid = !!detail && order.status === 2 && detail.employerCredit === 0n && detail.freelancerCredit === 0n;

  const amounts = milestoneRows.map((row) => safeUnits(row.amount));
  const totalPreview = amounts.every((a) => a !== null && a > 0n) ? amounts.reduce((s, a) => s + a, 0n) : null;

  const who = (address) => `${address}${sameAddress(address, account) ? ' (you)' : ''}`;

  function updateRow(index, field, value) {
    setMilestoneRows((rows) => rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function addRow() {
    setMilestoneRows((rows) => (rows.length >= MAX_MILESTONES ? rows : [...rows, { amount: '', dueDays: '7' }]));
  }

  function removeRow(index) {
    setMilestoneRows((rows) => (rows.length <= 1 ? rows : rows.filter((_, i) => i !== index)));
  }

  function setKeyed(setter, key, value) {
    setter((prev) => ({ ...prev, [key]: value }));
  }

  function renderDispute(m, key) {
    const caseInfo = detail.cases[m.index];
    if (!caseInfo) {
      return (
        <div className="dispute-panel">
          <p>Case data unavailable. Refresh.</p>
        </div>
      );
    }
    const arbitrator = currentArbitrator(caseInfo, now);
    const isCurrentArbitrator = sameAddress(account, arbitrator);
    const open = caseInfo.status === 1;
    const ruling = rulings[key] || { toFreelancer: '', toEmployer: '' };
    const tf = safeUnits(ruling.toFreelancer);
    const te = safeUnits(ruling.toEmployer);
    const parsed = tf !== null && te !== null && tf >= 0n && te >= 0n;
    const sumOk = parsed && tf + te === m.amount;
    const evidenceText = evidence[key] || '';
    const noBackup = caseInfo.backupArbitrator === ethers.ZeroAddress;

    return (
      <div className="dispute-panel">
        <div className="milestone-head">
          <h3>Dispute case</h3>
          <Badge tone={CASE_TONE[caseInfo.status]}>{CASE_STATUS[caseInfo.status]}</Badge>
        </div>
        <p className="kv">
          <span>Opened by</span>
          {who(caseInfo.opener)}
          {sameAddress(caseInfo.opener, order.employer) ? ' — employer' : sameAddress(caseInfo.opener, order.freelancer) ? ' — freelancer' : ''}
        </p>
        <p className="kv mono">
          <span>Reason hash</span>
          {caseInfo.reasonHash}
        </p>
        <p className="kv">
          <span>Switch time</span>
          {noBackup
            ? 'No backup arbitrator — the primary arbitrator can rule indefinitely.'
            : `Primary can rule until ${formatTime(caseInfo.switchAt)}; from then on only the backup.`}
        </p>
        <p className="kv">
          <span>Current arbitrator</span>
          {who(arbitrator)}
        </p>

        {isParty && open && (
          <div className="action-row">
            <label>
              Evidence (text or link — hashed, only the hash goes on chain)
              <input value={evidenceText} onChange={(e) => setKeyed(setEvidence, key, e.target.value)} />
            </label>
            <button
              className="secondary"
              disabled={busy || !evidenceText.trim()}
              onClick={() =>
                orderTx(`Add evidence to milestone #${m.index}`, order.id, (c) => c.dispute.addEvidence(order.id, m.index, hashText(evidenceText)), {
                  onDone: () => setKeyed(setEvidence, key, '')
                })
              }
            >
              Add evidence
            </button>
          </div>
        )}

        {isCurrentArbitrator && open && (
          <>
            <div className="split">
              <label>
                To freelancer (USDC)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={ruling.toFreelancer}
                  onChange={(e) => setKeyed(setRulings, key, { ...ruling, toFreelancer: e.target.value })}
                />
              </label>
              <label>
                To employer (USDC)
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={ruling.toEmployer}
                  onChange={(e) => setKeyed(setRulings, key, { ...ruling, toEmployer: e.target.value })}
                />
              </label>
            </div>
            <p className={sumOk ? 'hint ok-text' : 'hint'}>
              The split must sum to exactly {fmt(m.amount)} USDC
              {parsed ? ` (currently ${fmt(tf + te)})` : ''}.
            </p>
            <button
              disabled={busy || !sumOk}
              onClick={() =>
                orderTx(`Rule on milestone #${m.index}`, order.id, (c) => c.dispute.rule(order.id, m.index, tf, te), {
                  check: (t) =>
                    sameAddress(account, currentArbitrator(caseInfo, t))
                      ? ''
                      : 'at the latest block time you are no longer the authorised arbitrator for this case.',
                  onDone: () => setKeyed(setRulings, key, { toFreelancer: '', toEmployer: '' })
                })
              }
            >
              Rule
            </button>
          </>
        )}
        {!isCurrentArbitrator && (isPrimary || isBackup) && open && (
          <p className="hint">You are not the authorised arbitrator for this case at the current time.</p>
        )}
      </div>
    );
  }

  function renderMilestone(m) {
    const key = `${order.id}:${m.index}`;
    // Gating compares against the latest block timestamp only; unknown chain time disables everything.
    const beforeDue = timeKnown && now < m.dueAt;
    const afterDue = timeKnown && now >= m.dueAt;
    const reviewSet = m.reviewEnd > 0n;
    const beforeReview = timeKnown && reviewSet && now < m.reviewEnd;
    const afterReview = timeKnown && reviewSet && now >= m.reviewEnd;
    const canSubmit = isFreelancer && m.status === 1 && beforeDue;
    const canApprove = isEmployer && m.status === 2 && beforeReview;
    const canDispute = isParty && m.status === 2 && beforeReview;
    const canRefund = isEmployer && m.status === 1 && afterDue;
    const canClaim = isFreelancer && m.status === 2 && afterReview;
    const dueCheck = (t) => (t < m.dueAt ? '' : 'the delivery deadline has passed.');
    const overdueCheck = (t) => (t >= m.dueAt ? '' : 'the due date has not passed yet.');
    const reviewCheck = (t) => (reviewSet && t < m.reviewEnd ? '' : 'the review window is over.');
    const reviewOverCheck = (t) => (reviewSet && t >= m.reviewEnd ? '' : 'the review window has not ended yet.');
    const deliveryText = delivery[key] || '';
    const reasonText = reasons[key] || '';

    return (
      <div className="milestone" key={key}>
        <div className="milestone-head">
          <strong>
            Milestone #{m.index} · {fmt(m.amount)} USDC
          </strong>
          <Badge tone={MILESTONE_TONE[m.status]}>{MILESTONE_STATUS[m.status]}</Badge>
        </div>
        <p className="kv">
          <span>Due</span>
          {formatTime(m.dueAt)}
          {m.status === 1 && afterDue ? ' (overdue)' : ''}
        </p>
        {reviewSet && (m.status === 2 || m.status === 3) && (
          <p className="kv">
            <span>Review ends</span>
            {formatTime(m.reviewEnd)}
            {m.status === 2 && afterReview ? ' (review window over)' : ''}
          </p>
        )}
        {m.deliveryHash !== ethers.ZeroHash && (
          <p className="kv mono">
            <span>Delivery hash</span>
            {m.deliveryHash}
          </p>
        )}
        {m.status === 4 && (
          <p className="kv">
            <span>Allocation</span>
            freelancer {fmt(m.toFreelancer)} USDC · employer {fmt(m.toEmployer)} USDC
          </p>
        )}

        {isFreelancer && m.status === 1 && (
          canSubmit ? (
            <div className="action-row">
              <label>
                Delivery note or link (hashed — only the hash goes on chain)
                <input value={deliveryText} onChange={(e) => setKeyed(setDelivery, key, e.target.value)} />
              </label>
              <button
                disabled={busy || !deliveryText.trim()}
                onClick={() =>
                  orderTx(`Submit milestone #${m.index}`, order.id, (c) => c.escrow.submit(order.id, m.index, hashText(deliveryText)), {
                    check: dueCheck,
                    onDone: () => setKeyed(setDelivery, key, '')
                  })
                }
              >
                Submit delivery
              </button>
            </div>
          ) : (
            <p className="hint">The delivery deadline has passed; the employer may refund this milestone.</p>
          )
        )}

        {isEmployer && m.status === 1 && (
          <div className="actions">
            <button
              className="secondary"
              disabled={busy || !canRefund}
              onClick={() =>
                orderTx(`Refund overdue milestone #${m.index}`, order.id, (c) => c.escrow.refundOverdue(order.id, m.index), { check: overdueCheck })
              }
            >
              Refund overdue
            </button>
            {!canRefund && <span className="hint">Available once the due date has passed.</span>}
          </div>
        )}

        {m.status === 2 && isParty && (
          <div className="actions">
            {isEmployer && (
              <button
                disabled={busy || !canApprove}
                onClick={() =>
                  orderTx(`Approve milestone #${m.index}`, order.id, (c) => c.escrow.approveMilestone(order.id, m.index), { check: reviewCheck })
                }
              >
                Approve & release
              </button>
            )}
            {isFreelancer && (
              <button
                className="secondary"
                disabled={busy || !canClaim}
                onClick={() =>
                  orderTx(`Claim review timeout for milestone #${m.index}`, order.id, (c) => c.escrow.claimReviewTimeout(order.id, m.index), {
                    check: reviewOverCheck
                  })
                }
              >
                Claim review timeout
              </button>
            )}
            {isFreelancer && !canClaim && <span className="hint">Review timeout can be claimed once the review window ends.</span>}
            {isEmployer && !canApprove && <span className="hint">The review window is over.</span>}
          </div>
        )}

        {canDispute && (
          <div className="action-row">
            <label>
              Dispute reason (hashed — only the hash goes on chain)
              <input value={reasonText} onChange={(e) => setKeyed(setReasons, key, e.target.value)} />
            </label>
            <button
              className="danger"
              disabled={busy || !reasonText.trim()}
              onClick={() =>
                orderTx(`Raise dispute on milestone #${m.index}`, order.id, (c) => c.escrow.raiseDispute(order.id, m.index, hashText(reasonText)), {
                  check: reviewCheck,
                  onDone: () => setKeyed(setReasons, key, '')
                })
              }
            >
              Raise dispute
            </button>
          </div>
        )}

        {m.status === 3 && renderDispute(m, key)}
      </div>
    );
  }

  return (
    <main className="wrap">
      <header>
        <div>
          <p className="eyebrow">SC6106 · TESTNET PROTOTYPE</p>
          <h1>Freelance Escrow</h1>
          <p>Milestone-based MockUSDC escrow with arbitration</p>
        </div>
        <button disabled={busy || !HAS_WALLET} onClick={connect}>
          {account ? shortAddress(account) : 'Connect MetaMask'}
        </button>
      </header>

      <section className="status" aria-live="polite">
        {message}
        {txHash && <p className="mono">Transaction: {txHash}</p>}
      </section>

      <section className="card token-panel">
        <div className="panel-row">
          <div>
            <h2>Test token</h2>
            <p className="kv">
              <span>Account</span>
              {account || 'not connected'}
            </p>
            <p className="kv">
              <span>MockUSDC balance</span>
              {balance === null ? '—' : `${fmt(balance)} USDC`}
            </p>
            <p className="kv">
              <span>Network</span>
              chain {config.chainIdText} · latest block {chainTime === 0n ? '—' : formatTime(chainTime)}
            </p>
          </div>
          <button disabled={!ctx || busy} onClick={claimFaucet}>
            Claim 10,000 test USDC
          </button>
        </div>
      </section>

      <section className="grid">
        <article className="card">
          <h2>Create order</h2>
          <form onSubmit={createOrder}>
            <label>
              Freelancer address
              <input required value={freelancer} onChange={(e) => setFreelancer(e.target.value)} />
            </label>
            <label>
              Primary arbitrator address
              <input required value={primaryArb} onChange={(e) => setPrimaryArb(e.target.value)} />
            </label>
            <label>
              Backup arbitrator address (optional)
              <input placeholder="Leave empty for none" value={backupArb} onChange={(e) => setBackupArb(e.target.value)} />
            </label>
            <label>
              Agreed terms (hashed in your browser — only the hash goes on chain; keep the exact text)
              <textarea required value={terms} onChange={(e) => setTerms(e.target.value)} />
            </label>
            <div className="split">
              <label>
                Review window (days)
                <input required type="number" min="0" step="any" value={reviewDays} onChange={(e) => setReviewDays(e.target.value)} />
              </label>
              <label>
                Arbitration window (days)
                <input
                  required
                  type="number"
                  min="0"
                  step="any"
                  value={arbitrationDays}
                  onChange={(e) => setArbitrationDays(e.target.value)}
                />
              </label>
            </div>
            <h3>
              Milestones ({milestoneRows.length}/{MAX_MILESTONES})
            </h3>
            {milestoneRows.map((row, i) => (
              <div className="ms-input-row" key={i}>
                <label>
                  #{i} amount (USDC)
                  <input required type="number" min="0" step="any" value={row.amount} onChange={(e) => updateRow(i, 'amount', e.target.value)} />
                </label>
                <label>
                  Due in (days)
                  <input required type="number" min="0" step="any" value={row.dueDays} onChange={(e) => updateRow(i, 'dueDays', e.target.value)} />
                </label>
                <button type="button" className="secondary small" disabled={milestoneRows.length <= 1} onClick={() => removeRow(i)}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="secondary small" disabled={milestoneRows.length >= MAX_MILESTONES} onClick={addRow}>
              Add milestone
            </button>
            <p className="total">Total: {totalPreview === null ? 'enter positive amounts' : `${fmt(totalPreview)} USDC`}</p>
            <p className="hint">Submitting runs three wallet transactions: create order → approve MockUSDC → fund.</p>
            <button type="submit" disabled={!ctx || busy}>
              Create, approve & fund
            </button>
          </form>
        </article>

        <article className="card">
          <h2>Manage order</h2>
          <div className="inline">
            <label>
              Order ID
              <input value={draftId} onChange={(e) => changeDraft(e.target.value)} />
            </label>
            <button disabled={busy || !ctx} onClick={loadSelected}>
              Load
            </button>
          </div>
          {detailError && <p className="error-text">{detailError}</p>}
          {order ? (
            <>
              <p>
                <Badge tone={ORDER_TONE[order.status]}>{ORDER_STATUS[order.status]}</Badge> · Total {fmt(order.totalAmount)} USDC ·{' '}
                {order.settledCount}/{order.milestoneCount} milestones settled
              </p>
              <p className="kv">
                <span>Employer</span>
                {who(order.employer)}
              </p>
              <p className="kv">
                <span>Freelancer</span>
                {who(order.freelancer)}
              </p>
              <p className="kv">
                <span>Primary arbitrator</span>
                {who(order.primaryArbitrator)}
              </p>
              <p className="kv">
                <span>Backup arbitrator</span>
                {order.backupArbitrator === ethers.ZeroAddress ? 'none — primary rules indefinitely' : who(order.backupArbitrator)}
              </p>
              <p className="kv">
                <span>Windows</span>
                review {formatDays(order.reviewWindow)} · arbitration {formatDays(order.arbitrationWindow)}
              </p>
              <p className="kv mono">
                <span>Terms hash</span>
                {order.termsHash}
              </p>
              <p className="kv">
                <span>Your role</span>
                {roles.length ? roles.join(', ') : 'not a participant'}
              </p>
              <hr />
              <p className="kv">
                <span>Your claimable</span>
                {fmt(detail.claimable)} USDC
              </p>
              <p className="hint">
                Credits — freelancer {fmt(detail.freelancerCredit)} USDC · employer {fmt(detail.employerCredit)} USDC
                {fullyPaid ? ' · fully paid out' : ''}
              </p>
              <button
                disabled={busy || detail.claimable === 0n}
                onClick={() => orderTx(`Withdraw from order #${order.id}`, order.id, (c) => c.escrow.withdraw(order.id))}
              >
                Withdraw {fmt(detail.claimable)} USDC
              </button>
              {order.status === 0 && isEmployer && (
                <>
                  <button
                    disabled={busy || !fundOpen}
                    onClick={() =>
                      run(async () => {
                        const c = requireCtx();
                        assertLoaded(order.id);
                        const t = await latestChainTime(c);
                        if (t >= earliestDue) {
                          throw new Error(`Funding is closed: the earliest milestone deadline has passed (latest block ${formatTime(t)}).`);
                        }
                        assertLoaded(order.id);
                        await approveAndFund(c, order.id, order.totalAmount, 'Step 1/2', 'Step 2/2');
                        await finishTx(c, `Order #${order.id} funded`, order.id, order.id);
                      })
                    }
                  >
                    Approve & fund {fmt(order.totalAmount)} USDC
                  </button>
                  <button
                    className="danger"
                    disabled={busy}
                    onClick={() => orderTx(`Cancel order #${order.id}`, order.id, (c) => c.escrow.cancelOrder(order.id))}
                  >
                    Cancel order
                  </button>
                  {!fundOpen && <p className="hint">Funding is closed: the earliest milestone deadline has passed. Cancel the order instead.</p>}
                </>
              )}
              {order.status === 0 && !isEmployer && <p className="hint">Waiting for the employer to fund this order.</p>}
            </>
          ) : (
            !detailError && (
              <p className="muted">
                {!ctx
                  ? 'Connect your wallet to load orders.'
                  : busy && draftKey
                    ? `Loading order #${draftKey}…`
                    : draftKey
                      ? `Press Load to view order #${draftKey}.`
                      : 'Load an order to manage it.'}
              </p>
            )
          )}
          <div>
            <button className="secondary" disabled={busy || !order} onClick={manualSync}>
              Sync selected order
            </button>
          </div>
        </article>
      </section>

      {order && (
        <section className="card section-gap">
          <h2>Milestones · order #{order.id}</h2>
          <p className="hint">
            Time checks use the latest block time ({formatTime(chainTime)}); press Refresh to update. Delivery notes, dispute
            reasons and evidence are hashed in your browser with keccak256 — only the hashes go on chain, so keep the originals.
          </p>
          {detail.milestones.map(renderMilestone)}
        </section>
      )}

      <section className="card">
        <div className="section-head">
          <h2>Recent on-chain orders</h2>
          <button disabled={!ctx || busy} onClick={refreshClick}>
            Refresh
          </button>
        </div>
        {orders.length === 0 && <p className="muted">{ctx ? 'No orders yet.' : 'Connect to load orders.'}</p>}
        {orders.map((o) => (
          <article className={`order${o.id === draftKey ? ' selected' : ''}`} key={o.id}>
            <button className="small" disabled={busy} onClick={() => selectOrder(o.id)}>
              #{o.id} · {ORDER_STATUS[o.status]}
            </button>
            <strong>{fmt(o.totalAmount)} USDC</strong>
            <p>
              Employer: {o.employer} · Freelancer: {o.freelancer}
            </p>
            <ul className="order-ms">
              {o.milestones.map((m) => (
                <li key={m.index}>
                  #{m.index} · {fmt(m.amount)} USDC · {MILESTONE_STATUS[m.status]}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <footer>
        Testnet only. MockUSDC has no value. Only hashes of terms, deliveries, reasons and evidence are stored on chain. Never enter
        private keys or confidential work.
      </footer>
    </main>
  );
}
