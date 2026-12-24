import { apiFetch } from "./api.js";

async function parseResponse(res) {
  const json = await res.json().catch(() => null);
  return {
    ok: res.ok,
    status: res.status,
    code: json?.code || null,
    data: json?.data ?? null,
    message: json?.message || "",
  };
}

export async function fetchSettingsSnapshot() {
  const [balRes, ledgerRes, refRes, plansRes, paymentsRes] = await Promise.all([
    apiFetch("/api/billing/credits", { method: "GET" }).catch(() => null),
    apiFetch("/api/billing/credits/ledger?limit=50", { method: "GET" }).catch(() => null),
    apiFetch("/api/billing/referral/me", { method: "GET" }).catch(() => null),
    apiFetch("/api/billing/plans", { method: "GET" }).catch(() => null),
    apiFetch("/api/billing/payments?limit=25", { method: "GET" }).catch(() => null),
  ]);

  const balance = balRes?.ok ? (await balRes.json().catch(() => null))?.data ?? null : null;
  const ledgerJson = ledgerRes?.ok ? await ledgerRes.json().catch(() => null) : null;
  const referral = refRes?.ok ? (await refRes.json().catch(() => null))?.data ?? null : null;
  const plans = plansRes?.ok ? (await plansRes.json().catch(() => null))?.data ?? null : null;
  const paymentsJson = paymentsRes?.ok ? await paymentsRes.json().catch(() => null) : null;

  return {
    balance,
    transactions: Array.isArray(ledgerJson?.data?.transactions) ? ledgerJson.data.transactions : [],
    referral,
    plans,
    payments: Array.isArray(paymentsJson?.data?.payments) ? paymentsJson.data.payments : [],
  };
}

export async function updateUserProfileApi(payload) {
  const res = await apiFetch("/api/auth/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

export async function updateUserPasswordApi(payload) {
  const res = await apiFetch("/api/auth/change-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

export async function claimReferralCodeApi(referralCode) {
  const res = await apiFetch("/api/billing/referral/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ referralCode }),
  });
  return parseResponse(res);
}

export async function createBillingOrderApi(payload, idempotencyKey = "") {
  const headers = { "Content-Type": "application/json" };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await apiFetch("/api/billing/orders", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

export async function verifyBillingPaymentApi(payload) {
  const res = await apiFetch("/api/billing/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

export async function getOrderStatusApi(orderId) {
  const res = await apiFetch(`/api/billing/orders/${encodeURIComponent(orderId)}/status`, {
    method: "GET",
  });
  return parseResponse(res);
}

export async function exportUserDataApi() {
  const res = await apiFetch("/api/auth/export-data", { method: "GET" });
  return parseResponse(res);
}

export async function fetchActiveSessionsApi() {
  const res = await apiFetch("/api/auth/sessions", { method: "GET" });
  return parseResponse(res);
}

export async function revokeSessionApi(sessionId) {
  const res = await apiFetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
  });
  return parseResponse(res);
}

export async function revokeAllSessionsApi(includeCurrent = false) {
  const res = await apiFetch("/api/auth/sessions/revoke-all", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ includeCurrent }),
  });
  return parseResponse(res);
}

export async function fetchNotificationCatalogApi() {
  const res = await apiFetch("/api/notifications/catalog", { method: "GET" });
  return parseResponse(res);
}

export async function sendBlogBroadcastApi(payload) {
  const res = await apiFetch("/api/notifications/broadcast/blog", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

export async function sendFeatureBroadcastApi(payload) {
  const res = await apiFetch("/api/notifications/broadcast/feature", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}
