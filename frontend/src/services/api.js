import { getRuntimeConfig } from '../constants/networks.js';

const DEFAULT_TIMEOUT_MS = 8000;

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const externalSignal = options.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      return { ok: false, status: 0, aborted: true, error: 'Request cancelled.', data: null };
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        aborted: false,
        error: payload?.error || `Request failed with HTTP ${response.status}`,
        data: null,
      };
    }

    return {
      ok: true,
      status: response.status,
      aborted: false,
      error: null,
      data: payload?.data ?? payload,
    };
  } catch (err) {
    const isAbort = err?.name === 'AbortError';
    const externallyAborted = Boolean(externalSignal?.aborted);
    return {
      ok: false,
      status: 0,
      aborted: externallyAborted,
      error: externallyAborted
        ? 'Request cancelled.'
        : isAbort
          ? 'Backend request timed out.'
          : 'Backend API is unreachable. On-chain state remains authoritative.',
      data: null,
    };
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export function normalizeProjectedMilestone(row) {
  if (!row) return null;
  return {
    idx: Number(row.idx),
    amount: String(row.amount ?? '0'),
    dueAt: Number(row.due_at ?? 0),
    deliveryHash: String(row.delivery_hash ?? ''),
    reviewEnd: Number(row.review_end ?? 0),
    toFreelancer: String(row.to_freelancer ?? '0'),
    toEmployer: String(row.to_employer ?? '0'),
    status: Number(row.status),
    updatedAt: row.updated_at || null,
  };
}

/**
 * Normalizes both GET /api/orders rows ({ ...order, milestones: [...] })
 * and GET/POST /api/orders/:id payloads ({ order: {...}, milestones: [...] }).
 */
export function normalizeProjectedOrder(payload) {
  if (!payload) return null;
  const orderRow = payload.order ? payload.order : payload;
  const rawMilestones = Array.isArray(payload.milestones)
    ? payload.milestones
    : Array.isArray(orderRow.milestones)
      ? orderRow.milestones
      : [];

  return {
    chainId: String(orderRow.chain_id ?? ''),
    contractAddress: String(orderRow.contract_address ?? ''),
    id: String(orderRow.id ?? ''),
    employer: String(orderRow.employer_address ?? ''),
    freelancer: String(orderRow.freelancer_address ?? ''),
    primaryArbitrator: String(orderRow.primary_arbitrator ?? ''),
    backupArbitrator: String(orderRow.backup_arbitrator ?? ''),
    termsHash: String(orderRow.terms_hash ?? ''),
    reviewWindow: Number(orderRow.review_window ?? 0),
    arbitrationWindow: Number(orderRow.arbitration_window ?? 0),
    totalAmount: String(orderRow.total_amount ?? '0'),
    milestoneCount: Number(orderRow.milestone_count ?? rawMilestones.length),
    settledCount: Number(orderRow.settled_count ?? 0),
    status: Number(orderRow.status),
    employerClaimable: String(orderRow.employer_claimable ?? '0'),
    freelancerClaimable: String(orderRow.freelancer_claimable ?? '0'),
    milestones: rawMilestones.map(normalizeProjectedMilestone).filter(Boolean),
    createdAt: orderRow.created_at || null,
    updatedAt: orderRow.updated_at || null,
    source: 'backend_projection',
  };
}

export async function checkBackendHealth(
  baseUrl = getRuntimeConfig().apiBaseUrl,
  options = {},
) {
  const result = await fetchJson(`${baseUrl}/api/health`, {
    method: 'GET',
    signal: options.signal,
  });
  return {
    available: result.ok && result.data?.status === 'ok',
    aborted: Boolean(result.aborted),
    error: result.error,
  };
}

export async function fetchProjectedOrders(
  baseUrl = getRuntimeConfig().apiBaseUrl,
  options = {},
) {
  const result = await fetchJson(`${baseUrl}/api/orders`, {
    method: 'GET',
    signal: options.signal,
  });
  if (!result.ok) {
    return { ok: false, aborted: Boolean(result.aborted), orders: [], error: result.error };
  }
  const rows = Array.isArray(result.data) ? result.data : [];
  return {
    ok: true,
    aborted: false,
    orders: rows.map(normalizeProjectedOrder).filter(Boolean),
    error: null,
  };
}

export async function fetchProjectedOrderById(
  orderId,
  baseUrl = getRuntimeConfig().apiBaseUrl,
  options = {},
) {
  const id = String(orderId ?? '').trim();
  if (!/^[1-9][0-9]{0,77}$/.test(id)) {
    return { ok: false, aborted: false, order: null, error: 'Invalid order ID.' };
  }
  const result = await fetchJson(`${baseUrl}/api/orders/${encodeURIComponent(id)}`, {
    method: 'GET',
    signal: options.signal,
  });
  if (!result.ok) {
    return { ok: false, aborted: Boolean(result.aborted), order: null, error: result.error };
  }
  return {
    ok: true,
    aborted: false,
    order: normalizeProjectedOrder(result.data),
    error: null,
  };
}

export async function syncOrderWithBackend(
  orderId,
  baseUrl = getRuntimeConfig().apiBaseUrl,
  options = {},
) {
  const id = String(orderId ?? '').trim();
  if (!/^[1-9][0-9]{0,77}$/.test(id)) {
    return {
      ok: false,
      aborted: false,
      order: null,
      error: 'Cannot synchronize invalid order ID.',
    };
  }
  const result = await fetchJson(`${baseUrl}/api/orders/${encodeURIComponent(id)}/sync`, {
    method: 'POST',
    signal: options.signal,
  });
  if (!result.ok) {
    return { ok: false, aborted: Boolean(result.aborted), order: null, error: result.error };
  }
  return {
    ok: true,
    aborted: false,
    order: normalizeProjectedOrder(result.data),
    error: null,
  };
}
