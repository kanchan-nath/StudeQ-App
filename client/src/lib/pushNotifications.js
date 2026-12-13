import { apiFetch } from "./api.js";

export const PUSH_PERMISSION_CACHE_KEY = "studeq_push_permission_state_v1";

const recentBrowserNotifIds = new Set();

const safeReadCache = () => {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(PUSH_PERMISSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const safeWriteCache = (patch) => {
  try {
    if (typeof localStorage === "undefined") return;
    const current = safeReadCache() || {};
    localStorage.setItem(
      PUSH_PERMISSION_CACHE_KEY,
      JSON.stringify({ ...current, ...patch, updatedAt: Date.now() })
    );
  } catch {
    // non-fatal storage error (incognito / quota)
  }
};

export const getCachedPushState = () => safeReadCache();

export const isBrowserPushSupported = () => {
  if (typeof window === "undefined") return false;
  return typeof window.Notification !== "undefined";
};

export const isServiceWorkerPushSupported = () => {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  return Boolean(
    window.isSecureContext &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      typeof window.Notification !== "undefined"
  );
};

export const getEffectivePushPermission = () => {
  if (typeof window === "undefined") return "unsupported";
  if (typeof window.Notification === "undefined") return "unsupported";
  if (window.isSecureContext === false) return "insecure";

  const nativePerm = window.Notification.permission;
  if (nativePerm === "granted" || nativePerm === "denied") {
    return nativePerm;
  }

  const cached = safeReadCache();
  if (cached?.status === "dismissed") return "dismissed";
  return "default";
};

export const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

/**
 * Registers /sw.js, subscribes with the server's VAPID public key, and syncs the
 * subscription to POST /api/notifications/push/subscribe. Non-fatal on any failure.
 */
export const syncWebPushSubscription = async ({ apiFetchImpl = apiFetch } = {}) => {
  if (!isServiceWorkerPushSupported()) {
    return { subscribed: false, reason: "sw_unsupported" };
  }
  if (window.Notification.permission !== "granted") {
    return { subscribed: false, reason: "not_granted" };
  }

  try {
    const keyRes = await apiFetchImpl("/api/notifications/push/vapid-key", { method: "GET" });
    if (!keyRes?.ok) {
      return { subscribed: false, reason: "vapid_fetch_failed" };
    }
    const keyPayload =
      typeof keyRes.json === "function" ? await keyRes.json().catch(() => null) : keyRes;
    const publicKey = keyPayload?.data?.publicKey;
    if (!keyPayload?.data?.configured || !publicKey) {
      return { subscribed: false, reason: "vapid_unconfigured" };
    }

    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const jsonSub = typeof subscription.toJSON === "function" ? subscription.toJSON() : subscription;
    if (!jsonSub?.endpoint || !jsonSub?.keys?.p256dh || !jsonSub?.keys?.auth) {
      return { subscribed: false, reason: "invalid_subscription" };
    }

    const cached = safeReadCache();
    if (cached?.subscribedEndpoint === jsonSub.endpoint && cached?.status === "granted") {
      return { subscribed: true, endpoint: jsonSub.endpoint, fromCache: true };
    }

    const saveRes = await apiFetchImpl("/api/notifications/push/subscribe", {
      method: "POST",
      body: JSON.stringify({
        endpoint: jsonSub.endpoint,
        keys: {
          p256dh: jsonSub.keys.p256dh,
          auth: jsonSub.keys.auth,
        },
      }),
    });

    if (saveRes?.ok) {
      safeWriteCache({ status: "granted", subscribedEndpoint: jsonSub.endpoint });
      return { subscribed: true, endpoint: jsonSub.endpoint };
    }
    return { subscribed: false, reason: "server_save_failed" };
  } catch {
    return { subscribed: false, reason: "subscribe_error" };
  }
};

/**
 * First-visit auto-prompt logic for authenticated private pages:
 * - If already granted: silently syncs Web Push subscription without prompting.
 * - If already denied or dismissed in cache: does nothing (never nags).
 * - If default & never prompted: attempts native Notification.requestPermission().
 *   If browser blocks auto-prompt without a user gesture, returns needsGestureFallback: true.
 */
export const initializePrivatePushPermission = async ({
  userId,
  apiFetchImpl = apiFetch,
} = {}) => {
  if (!isBrowserPushSupported()) {
    safeWriteCache({ status: "unsupported", userId });
    return { status: "unsupported", needsGestureFallback: false };
  }

  if (window.isSecureContext === false) {
    safeWriteCache({ status: "insecure", userId });
    return { status: "insecure", needsGestureFallback: false };
  }

  const nativePerm = window.Notification.permission;
  if (nativePerm === "granted") {
    safeWriteCache({ status: "granted", userId });
    await syncWebPushSubscription({ apiFetchImpl });
    return { status: "granted", needsGestureFallback: false };
  }

  if (nativePerm === "denied") {
    safeWriteCache({ status: "denied", userId });
    return { status: "denied", needsGestureFallback: false };
  }

  const cached = safeReadCache();
  if (cached?.status === "dismissed" || cached?.promptedAt) {
    return {
      status: cached.status || "default",
      needsGestureFallback: cached.status === "needs_gesture",
    };
  }

  // First visit inside private page: attempt auto-triggering native browser dialog
  safeWriteCache({ promptedAt: Date.now(), userId });

  try {
    const result = await window.Notification.requestPermission();
    if (result === "granted") {
      safeWriteCache({ status: "granted", userId });
      await syncWebPushSubscription({ apiFetchImpl });
      return { status: "granted", needsGestureFallback: false };
    }
    if (result === "denied") {
      safeWriteCache({ status: "denied", userId });
      return { status: "denied", needsGestureFallback: false };
    }
    // Browser ignored/closed auto-prompt without user gesture -> show in-app fallback
    safeWriteCache({ status: "needs_gesture", userId });
    return { status: "default", needsGestureFallback: true };
  } catch {
    // Safari/Chrome threw due to missing user gesture -> show in-app fallback
    safeWriteCache({ status: "needs_gesture", userId });
    return { status: "default", needsGestureFallback: true };
  }
};

export const requestPushPermissionWithGesture = async ({
  userId,
  apiFetchImpl = apiFetch,
} = {}) => {
  if (!isBrowserPushSupported()) return "unsupported";
  if (window.isSecureContext === false) return "insecure";

  try {
    const result = await window.Notification.requestPermission();
    if (result === "granted") {
      safeWriteCache({ status: "granted", userId });
      await syncWebPushSubscription({ apiFetchImpl });
    } else if (result === "denied") {
      safeWriteCache({ status: "denied", userId });
    }
    return result;
  } catch {
    return "denied";
  }
};

export const dismissPushPermissionPrompt = (userId = null) => {
  safeWriteCache({ status: "dismissed", userId, dismissedAt: Date.now() });
};

/**
 * Displays a deduplicated native browser notification when the tab is backgrounded
 * (fallback/complement to Service Worker Web Push).
 */
export const showBrowserNotification = ({
  id = null,
  title,
  body,
  link = "/dashboard",
} = {}) => {
  if (!isBrowserPushSupported()) return false;
  if (window.Notification.permission !== "granted") return false;

  const dedupeKey = String(id || `${title}:${body}`);
  if (recentBrowserNotifIds.has(dedupeKey)) return false;
  recentBrowserNotifIds.add(dedupeKey);
  if (recentBrowserNotifIds.size > 50) {
    const first = recentBrowserNotifIds.values().next().value;
    recentBrowserNotifIds.delete(first);
  }

  try {
    const n = new window.Notification(title || "StudeQ Alert", {
      body: body || "",
      icon: "/favicon.svg",
      badge: "/favicon.svg",
      tag: dedupeKey,
    });
    if (link) {
      n.onclick = () => {
        window.focus();
        window.location.assign(link);
      };
    }
    return true;
  } catch {
    return false;
  }
};

export const resetPushStateForTest = () => {
  recentBrowserNotifIds.clear();
};
