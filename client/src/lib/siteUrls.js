const DEFAULT_DEV_LANDING_URL = "http://localhost:3000";
const DEFAULT_PROD_LANDING_URL = "https://studeq.onrender.com";
const DEFAULT_DEV_API_URL = "http://localhost:2000";

const stripTrailingSlashes = (url = "") => String(url).trim().replace(/\/+$/, "");

export const isLocalHostRuntime = () => {
  if (typeof window === "undefined") return false;
  const host = window.location?.hostname || "";
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
};

export const resolveLandingUrl = (envUrl = import.meta.env.VITE_LANDING_URL, isDev = import.meta.env.DEV) => {
  const configured = stripTrailingSlashes(envUrl || "");
  if (configured) return configured;
  if (isDev || isLocalHostRuntime()) return DEFAULT_DEV_LANDING_URL;
  return DEFAULT_PROD_LANDING_URL;
};

export const resolveApiUrl = (envUrl = import.meta.env.VITE_API_URL, isDev = import.meta.env.DEV) => {
  const configured = stripTrailingSlashes(envUrl || "");
  if (configured) return configured;
  if (isDev || isLocalHostRuntime()) return DEFAULT_DEV_API_URL;
  return "";
};

export const LANDING_URL = resolveLandingUrl();

export const landingHref = (path = "/") => {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${LANDING_URL}${normalized}`;
};
