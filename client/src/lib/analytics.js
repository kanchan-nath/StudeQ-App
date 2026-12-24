import posthog from "posthog-js";

export const DEFAULT_GA_ID = "G-EPFWDB8HYE";
export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

const ROUTE_GROUP_ALIASES = {
  dashboard: "dashboard",
  onboarding: "onboarding",
  capture: "capture",
  search: "search",
  notes: "notes",
  rag: "rag",
  notebook: "rag",
  "pdf-summary": "rag",
  tutor: "rag",
  podcasts: "podcasts",
  flashcards: "flashcards",
  "image-analyzer": "flashcards",
  quizzes: "quizzes",
  quiz: "quizzes",
  timetable: "timetable",
  "time-table": "timetable",
  "exam-plan": "exam_plan",
  scheduler: "exam_plan",
  "event-scheduling": "exam_plan",
  analytics: "analytics",
  rooms: "rooms",
  "study-room": "rooms",
  settings: "settings",
  upgrade: "billing",
  login: "auth",
  register: "auth",
  "verify-email": "auth",
  "reset-password": "auth",
};

let posthogInitialized = false;

const getWindowGtag = () =>
  typeof window !== "undefined" && typeof window.gtag === "function"
    ? window.gtag
    : null;

export const getRouteGroup = (pathname = "/") => {
  const cleaned = String(pathname || "/").split("?")[0].replace(/^\/+/, "");
  if (!cleaned) return "root";
  const firstSegment = cleaned.split("/")[0].toLowerCase();
  return ROUTE_GROUP_ALIASES[firstSegment] || firstSegment;
};

export const initAnalytics = ({
  key = import.meta.env?.VITE_POSTHOG_KEY || "",
  host = import.meta.env?.VITE_POSTHOG_HOST || DEFAULT_POSTHOG_HOST,
  posthogClient = posthog,
} = {}) => {
  const trimmedKey = String(key || "").trim();
  if (!trimmedKey) return false;
  if (posthogInitialized) return true;

  try {
    posthogClient.init(trimmedKey, {
      api_host: String(host || DEFAULT_POSTHOG_HOST).trim(),
      capture_pageview: false,
      capture_pageleave: true,
      autocapture: true,
      person_profiles: "identified_only",
      persistence: "localStorage+cookie",
      session_recording: {
        maskAllInputs: true,
        maskInputOptions: {
          password: true,
        },
        maskTextSelector: "*",
      },
    });
    posthogInitialized = true;
    return true;
  } catch {
    return false;
  }
};

export const isPostHogInitialized = () => posthogInitialized;

export const identifyAnalyticsUser = (
  user,
  {
    posthogClient = posthog,
    gtagFn = getWindowGtag(),
    gaId = import.meta.env?.VITE_GA_MEASUREMENT_ID || DEFAULT_GA_ID,
  } = {}
) => {
  if (!user || user.id === undefined || user.id === null || user.id === "") {
    return;
  }
  const safeUserId = String(user.id);

  // Strictly non-PII product traits (never send email, name, or password)
  const safeTraits = {};
  if (user.planId) safeTraits.plan_id = String(user.planId);
  if (user.country) safeTraits.country = String(user.country).toUpperCase();
  if (user.onboardingGoal) safeTraits.onboarding_goal = String(user.onboardingGoal);
  if (user.createdAt) safeTraits.created_at = String(user.createdAt);

  if (posthogInitialized && typeof posthogClient?.identify === "function") {
    try {
      posthogClient.identify(safeUserId, safeTraits);
    } catch {
      // non-fatal
    }
  }

  if (typeof gtagFn === "function" && gaId) {
    try {
      gtagFn("config", gaId, { user_id: safeUserId });
    } catch {
      // non-fatal
    }
  }
};

export const resetAnalyticsUser = ({
  posthogClient = posthog,
  gtagFn = getWindowGtag(),
  gaId = import.meta.env?.VITE_GA_MEASUREMENT_ID || DEFAULT_GA_ID,
} = {}) => {
  if (posthogInitialized && typeof posthogClient?.reset === "function") {
    try {
      posthogClient.reset();
    } catch {
      // non-fatal
    }
  }

  if (typeof gtagFn === "function" && gaId) {
    try {
      gtagFn("config", gaId, { user_id: null });
    } catch {
      // non-fatal
    }
  }
};

export const trackPageView = (
  pathname,
  search = "",
  {
    posthogClient = posthog,
    gtagFn = getWindowGtag(),
    gaId = import.meta.env?.VITE_GA_MEASUREMENT_ID || DEFAULT_GA_ID,
  } = {}
) => {
  const safePath = String(pathname || "/");
  const safeSearch = String(search || "");
  const routeGroup = getRouteGroup(safePath);
  const fullPath = `${safePath}${safeSearch}`;
  const currentUrl =
    typeof window !== "undefined" && window.location?.origin
      ? `${window.location.origin}${fullPath}`
      : fullPath;

  if (posthogInitialized && typeof posthogClient?.capture === "function") {
    try {
      posthogClient.capture("$pageview", {
        $current_url: currentUrl,
        route_path: safePath,
        route_group: routeGroup,
      });
    } catch {
      // non-fatal
    }
  }

  if (typeof gtagFn === "function" && gaId) {
    try {
      gtagFn("event", "page_view", {
        page_path: fullPath,
        page_location: currentUrl,
        send_to: gaId,
      });
    } catch {
      // non-fatal
    }
  }
};

export const trackEvent = (
  eventName,
  properties = {},
  { posthogClient = posthog, gtagFn = getWindowGtag() } = {}
) => {
  if (!eventName || typeof eventName !== "string") return;

  if (posthogInitialized && typeof posthogClient?.capture === "function") {
    try {
      posthogClient.capture(eventName, properties);
    } catch {
      // non-fatal
    }
  }

  if (typeof gtagFn === "function") {
    try {
      gtagFn("event", eventName, properties);
    } catch {
      // non-fatal
    }
  }
};

export const __resetAnalyticsStateForTests = () => {
  posthogInitialized = false;
};
