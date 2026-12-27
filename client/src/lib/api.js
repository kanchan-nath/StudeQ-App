import { resolveApiUrl } from "./siteUrls.js";

const BASE_URL = resolveApiUrl();
export default BASE_URL;

const TOKEN_STORAGE_KEY = "studeq_access_token";
const REFRESH_TOKEN_STORAGE_KEY = "studeq_refresh_token";
let inMemoryToken = null;
let inMemoryRefreshToken = null;
let onUnauthorized = null;
let refreshInFlight = null;

export const registerUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

const readStorage = (key) => {
    try {
        if (typeof localStorage !== "undefined") {
            const val = localStorage.getItem(key);
            if (val) return val;
        }
    } catch {
        // ignore storage errors
    }
    try {
        if (typeof sessionStorage !== "undefined") {
            return sessionStorage.getItem(key);
        }
    } catch {
        // ignore storage errors
    }
    return null;
};

const writeStorage = (key, value) => {
    try {
        if (typeof localStorage !== "undefined") {
            if (value) localStorage.setItem(key, value);
            else localStorage.removeItem(key);
        }
    } catch {
        // ignore storage errors
    }
    try {
        if (typeof sessionStorage !== "undefined") {
            if (value) sessionStorage.setItem(key, value);
            else sessionStorage.removeItem(key);
        }
    } catch {
        // ignore storage errors
    }
};

export const getAccessToken = () => {
    if (inMemoryToken) return inMemoryToken;
    const stored = readStorage(TOKEN_STORAGE_KEY);
    if (stored) inMemoryToken = stored;
    return stored;
};

export const setAccessToken = (token) => {
    inMemoryToken = token || null;
    writeStorage(TOKEN_STORAGE_KEY, token || null);
};

export const getRefreshToken = () => {
    if (inMemoryRefreshToken) return inMemoryRefreshToken;
    const stored = readStorage(REFRESH_TOKEN_STORAGE_KEY);
    if (stored) inMemoryRefreshToken = stored;
    return stored;
};

export const setRefreshToken = (token) => {
    inMemoryRefreshToken = token || null;
    writeStorage(REFRESH_TOKEN_STORAGE_KEY, token || null);
};

export const setAuthTokens = ({ accessToken = null, refreshToken = null } = {}) => {
    if (accessToken !== undefined && accessToken !== null) {
        setAccessToken(accessToken);
    }
    if (refreshToken !== undefined && refreshToken !== null) {
        setRefreshToken(refreshToken);
    }
};

export const clearAuthTokens = () => {
    setAccessToken(null);
    setRefreshToken(null);
};

export const clearAccessToken = () => clearAuthTokens();

const NO_REFRESH_PATHS = new Set([
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/firebase",
    "/api/auth/refresh-token",
]);

const tryRefreshSession = async () => {
    if (!refreshInFlight) {
        const storedRefreshToken = getRefreshToken();
        refreshInFlight = fetch(`${BASE_URL}/api/auth/refresh-token`, {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(storedRefreshToken ? { refreshToken: storedRefreshToken } : {}),
        })
            .then(async (refreshRes) => {
                if (!refreshRes?.ok) return false;
                const payload = await refreshRes.json().catch(() => null);
                if (payload?.data?.accessToken) {
                    setAccessToken(payload.data.accessToken);
                }
                if (payload?.data?.refreshToken) {
                    setRefreshToken(payload.data.refreshToken);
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
        clearAuthTokens();
        onUnauthorized?.();
    }

    return res;
};
