import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import useUser from "../ContextApi/useUser.js";
import {
  initAnalytics,
  identifyAnalyticsUser,
  resetAnalyticsUser,
  trackPageView,
} from "../lib/analytics.js";

const AnalyticsTracker = () => {
  const location = useLocation();
  const { user, status } = useUser();
  const lastIdentifiedIdRef = useRef(null);

  useEffect(() => {
    initAnalytics();
  }, []);

  useEffect(() => {
    trackPageView(location.pathname, location.search);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (user?.id !== undefined && user?.id !== null && user?.id !== "") {
      const normalizedId = String(user.id);
      if (lastIdentifiedIdRef.current !== normalizedId) {
        identifyAnalyticsUser(user);
        lastIdentifiedIdRef.current = normalizedId;
      }
      return;
    }

    if (status === "unauthenticated" && lastIdentifiedIdRef.current !== null) {
      resetAnalyticsUser();
      lastIdentifiedIdRef.current = null;
    }
  }, [user, status]);

  return null;
};

export default AnalyticsTracker;
