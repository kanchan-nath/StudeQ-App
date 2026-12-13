import { resolveApiUrl } from "./siteUrls.js";

const BASE_URL = resolveApiUrl();
export default BASE_URL;

const TOKEN_STORAGE_KEY = "studeq_access_token";
let inMemoryToken = null;
let onUnauthorized = null;
let refreshInFlight = null;

export const registerUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export const getAccessToken = () => {
    if (inMemoryToken) return inMemoryToken;
    try {
        return typeof sessionStorage !== "undefined" ? sessionStorage.getItem(TOKEN_STORAGE_KEY) : null;
    } catch {
        return null;
    }
};

export const setAccessToken = (token) => {
    inMemoryToken = token || null;
    try {
        if (typeof sessionStorage === "undefined") return;
        if (token) sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
        else sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
        // ignore storage errors in restricted contexts
    }
};

export const clearAccessToken = () => setAccessToken(null);

const NO_REFRESH_PATHS = new Set([
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/firebase",
    "/api/auth/refresh-token",
]);

const tryRefreshSession = async () => {
    if (!refreshInFlight) {
        refreshInFlight = fetch(`${BASE_URL}/api/auth/refresh-token`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
        })
            .then(async (refreshRes) => {
                if (!refreshRes?.ok) return false;
                const payload = await refreshRes.json().catch(() => null);
                if (payload?.data?.accessToken) {
                    setAccessToken(payload.data.accessToken);
                }
                return true;
            })
            .catch(() => false)
            .finally(() => {
                refreshInFlight = null;
            });
    }
    return refreshInFlight;
};

export const apiFetch = async (path, options = {}) => {
    const isFormData = options.body instanceof FormData;
    const { _retried = false, ...fetchOptions } = options;
    const token = getAccessToken();

    const res = await fetch(`${BASE_URL}${path}`, {
        ...fetchOptions,
        credentials: "include",
        headers: {
            ...(isFormData ? {} : { "Content-Type": "application/json" }),
            ...(token && !fetchOptions.headers?.Authorization ? { Authorization: `Bearer ${token}` } : {}),
            ...fetchOptions.headers,
        },
    });

    if (res.status === 401) {
        if (!_retried && !NO_REFRESH_PATHS.has(path)) {
            const refreshed = await tryRefreshSession();
            if (refreshed) {
                return apiFetch(path, { ...fetchOptions, _retried: true });
            }
        }
        clearAccessToken();
        onUnauthorized?.();
    }

    return res;
};