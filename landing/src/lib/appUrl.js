export const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://app-studeq.onrender.com"
).replace(/\/+$/, "");

export const appHref = (path = "/register") => {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${APP_URL}${normalized}`;
};
