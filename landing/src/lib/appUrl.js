const DEFAULT_DEV_APP_URL = "http://localhost:5173";
const DEFAULT_PROD_APP_URL = "https://app-studeq.onrender.com";
const DEFAULT_PROD_SITE_URL = "https://studeq.onrender.com";

const stripTrailingSlashes = (url = "") => String(url).trim().replace(/\/+$/, "");

export const resolveSiteUrl = (envUrl = process.env.NEXT_PUBLIC_SITE_URL) => {
  const configured = stripTrailingSlashes(envUrl || "");
  return configured || DEFAULT_PROD_SITE_URL;
};

export const resolveAppUrl = (
  envUrl = process.env.NEXT_PUBLIC_APP_URL,
  nodeEnv = process.env.NODE_ENV
) => {
  const configured = stripTrailingSlashes(envUrl || "");
  if (configured) return configured;
  if (nodeEnv === "development") return DEFAULT_DEV_APP_URL;
  return DEFAULT_PROD_APP_URL;
};

export const SITE_URL = resolveSiteUrl();

export const APP_URL = resolveAppUrl();

export const appHref = (path = "/register") => {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${APP_URL}${normalized}`;
};

export const canonicalUrl = (routePath = "/") => {
  if (!routePath || routePath === "/") return `${SITE_URL}/`;
  const trimmed = routePath.replace(/^\/+|\/+$/g, "");
  return `${SITE_URL}/${trimmed}/`;
};
