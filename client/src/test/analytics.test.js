import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  initAnalytics,
  identifyAnalyticsUser,
  resetAnalyticsUser,
  trackPageView,
  trackEvent,
  getRouteGroup,
  __resetAnalyticsStateForTests,
} from "../lib/analytics.js";

describe("client analytics adapter (PostHog + GA4)", () => {
  beforeEach(() => {
    __resetAnalyticsStateForTests();
  });

  it("normalizes private SPA routes into clean route groups", () => {
    expect(getRouteGroup("/dashboard")).toBe("dashboard");
    expect(getRouteGroup("/notes/676a9b1234/mindmap")).toBe("notes");
    expect(getRouteGroup("/quizzes/abc123/run")).toBe("quizzes");
    expect(getRouteGroup("/rag/doc-42")).toBe("rag");
    expect(getRouteGroup("/flashcards/deck-1/study")).toBe("flashcards");
    expect(getRouteGroup("/rooms/join/XYZ99")).toBe("rooms");
    expect(getRouteGroup("/")).toBe("root");
  });

  it("skips PostHog init when API key is missing", () => {
    const mockPosthog = { init: vi.fn() };
    const initialized = initAnalytics({ key: "", host: "https://us.i.posthog.com", posthogClient: mockPosthog });
    expect(initialized).toBe(false);
    expect(mockPosthog.init).not.toHaveBeenCalled();
  });

  it("initializes PostHog with strict privacy masking and manual SPA pageviews", () => {
    const mockPosthog = { init: vi.fn() };
    const initialized = initAnalytics({
      key: "phc_test_key",
      host: "https://us.i.posthog.com",
      posthogClient: mockPosthog,
    });
    expect(initialized).toBe(true);
    expect(mockPosthog.init).toHaveBeenCalledTimes(1);
    const [key, config] = mockPosthog.init.mock.calls[0];
    expect(key).toBe("phc_test_key");
    expect(config.api_host).toBe("https://us.i.posthog.com");
    expect(config.capture_pageview).toBe(false);
    expect(config.capture_pageleave).toBe(true);
    expect(config.person_profiles).toBe("identified_only");
    expect(config.session_recording.maskAllInputs).toBe(true);
    expect(config.session_recording.maskTextSelector).toBe("*");
  });

  it("identifies authenticated user by internal database ID only (no PII) in PostHog and GA4", () => {
    const mockPosthog = { init: vi.fn(), identify: vi.fn() };
    const mockGtag = vi.fn();

    initAnalytics({ key: "phc_test_key", posthogClient: mockPosthog });
    identifyAnalyticsUser(
      {
        id: 42,
        email: "student@example.com",
        name: "Secret Name",
        planId: "pro",
        country: "IN",
        onboardingGoal: "exam_prep",
        createdAt: "2026-12-01T00:00:00Z",
      },
      { posthogClient: mockPosthog, gtagFn: mockGtag, gaId: "G-EPFWDB8HYE" }
    );

    expect(mockPosthog.identify).toHaveBeenCalledWith("42", {
      plan_id: "pro",
      country: "IN",
      onboarding_goal: "exam_prep",
      created_at: "2026-12-01T00:00:00Z",
    });
    const posthogTraits = mockPosthog.identify.mock.calls[0][1];
    expect(posthogTraits.email).toBeUndefined();
    expect(posthogTraits.name).toBeUndefined();

    expect(mockGtag).toHaveBeenCalledWith("config", "G-EPFWDB8HYE", {
      user_id: "42",
    });
  });

  it("resets PostHog session and clears GA4 user_id on logout", () => {
    const mockPosthog = { init: vi.fn(), reset: vi.fn() };
    const mockGtag = vi.fn();

    initAnalytics({ key: "phc_test_key", posthogClient: mockPosthog });
    resetAnalyticsUser({ posthogClient: mockPosthog, gtagFn: mockGtag, gaId: "G-EPFWDB8HYE" });

    expect(mockPosthog.reset).toHaveBeenCalledTimes(1);
    expect(mockGtag).toHaveBeenCalledWith("config", "G-EPFWDB8HYE", {
      user_id: null,
    });
  });

  it("tracks SPA route pageviews and custom events to both PostHog and GA4", () => {
    const mockPosthog = { init: vi.fn(), capture: vi.fn() };
    const mockGtag = vi.fn();

    initAnalytics({ key: "phc_test_key", posthogClient: mockPosthog });
    trackPageView("/quizzes/123/run", "?mode=timed", {
      posthogClient: mockPosthog,
      gtagFn: mockGtag,
      gaId: "G-EPFWDB8HYE",
    });

    expect(mockPosthog.capture).toHaveBeenCalledWith(
      "$pageview",
      expect.objectContaining({
        route_path: "/quizzes/123/run",
        route_group: "quizzes",
      })
    );
    expect(mockGtag).toHaveBeenCalledWith(
      "event",
      "page_view",
      expect.objectContaining({
        page_path: "/quizzes/123/run?mode=timed",
      })
    );

    trackEvent("quiz_started", { mode: "timed" }, { posthogClient: mockPosthog, gtagFn: mockGtag });
    expect(mockPosthog.capture).toHaveBeenCalledWith("quiz_started", { mode: "timed" });
    expect(mockGtag).toHaveBeenCalledWith("event", "quiz_started", { mode: "timed" });
  });
});
