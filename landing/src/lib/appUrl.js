export const SITE_URL = "https://studeq.onrender.com";

export const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://app-studeq.onrender.com"
).replace(/\/+$/, "");

export const appHref = (path = "/register") => {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${APP_URL}${normalized}`;
};

export const canonicalUrl = (routePath = "/") => {
  if (!routePath || routePath === "/") return `${SITE_URL}/`;
  const trimmed = routePath.replace(/^\/+|\/+$/g, "");
  return `${SITE_URL}/${trimmed}/`;
};
