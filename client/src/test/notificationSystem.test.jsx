import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import WorkspaceContext from "../ContextApi/WorkspaceContext.js";
import NotificationCenter, { NotificationPermissionPrompt } from "../components/workspace/NotificationCenter.jsx";
import {
  isNotificationSoundEnabled,
  setNotificationSoundEnabled,
  playNotificationSound,
  resetNotificationSoundForTest,
} from "../lib/notificationSound.js";
import {
  PUSH_PERMISSION_CACHE_KEY,
  initializePrivatePushPermission,
  requestPushPermissionWithGesture,
  dismissPushPermissionPrompt,
  showBrowserNotification,
  resetPushStateForTest,
} from "../lib/pushNotifications.js";

describe("1. Notification Sound Engine (Web Audio API)", () => {
  beforeEach(() => {
    localStorage.clear();
    resetNotificationSoundForTest();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defaults to sound enabled, persists mute toggle, and plays synthesized chime", () => {
    const startMock = vi.fn();
    const stopMock = vi.fn();
    class FakeAudioContext {
      constructor() {
        this.state = "running";
        this.currentTime = 0;
        this.destination = {};
      }
      createOscillator() {
        return {
          type: "sine",
          frequency: { setValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: startMock,
          stop: stopMock,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
    }
    vi.stubGlobal("AudioContext", FakeAudioContext);

    expect(isNotificationSoundEnabled()).toBe(true);
    expect(playNotificationSound("success")).toBe(true);
    expect(startMock).toHaveBeenCalledTimes(3); // C5 -> E5 -> G5 triad

    // Burst throttling prevents rapid overlapping chime within 400ms
    expect(playNotificationSound("info")).toBe(false);

    // Muting persists in localStorage and blocks playback
    expect(setNotificationSoundEnabled(false)).toBe(false);
    expect(isNotificationSoundEnabled()).toBe(false);
    expect(playNotificationSound("error")).toBe(false);
  });

  it("fails silently without throwing when AudioContext is unavailable", () => {
    vi.stubGlobal("AudioContext", undefined);
    vi.stubGlobal("webkitAudioContext", undefined);
    expect(() => playNotificationSound("success", { force: true })).not.toThrow();
    expect(playNotificationSound("success", { force: true })).toBe(false);
  });
});

describe("2. Browser Push Permission Cache & Edge Cases", () => {
  beforeEach(() => {
    localStorage.clear();
    resetPushStateForTest();
    Object.defineProperty(window, "isSecureContext", {
      value: true,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("auto-prompts on first private visit, caches granted status, and never asks again on revisit", async () => {
    const reqPerm = vi.fn().mockResolvedValue("granted");
    const FakeNotif = vi.fn();
    FakeNotif.permission = "default";
    FakeNotif.requestPermission = reqPerm;
    vi.stubGlobal("Notification", FakeNotif);

    const first = await initializePrivatePushPermission({
      userId: 101,
      apiFetchImpl: vi.fn().mockResolvedValue({ ok: false }),
    });
    expect(first).toEqual({ status: "granted", needsGestureFallback: false });
    expect(reqPerm).toHaveBeenCalledTimes(1);

    const cached = JSON.parse(localStorage.getItem(PUSH_PERMISSION_CACHE_KEY));
    expect(cached.status).toBe("granted");

    // Simulate second visit after browser remembers granted
    FakeNotif.permission = "granted";
    const second = await initializePrivatePushPermission({
      userId: 101,
      apiFetchImpl: vi.fn().mockResolvedValue({ ok: false }),
    });
    expect(second).toEqual({ status: "granted", needsGestureFallback: false });
    expect(reqPerm).toHaveBeenCalledTimes(1); // Not asked again
  });

  it("activates in-app fallback when browser blocks auto-prompt without user gesture, and caches dismissal", async () => {
    const reqPerm = vi.fn().mockRejectedValue(new Error("Requires user gesture"));
    const FakeNotif = vi.fn();
    FakeNotif.permission = "default";
    FakeNotif.requestPermission = reqPerm;
    vi.stubGlobal("Notification", FakeNotif);

    const first = await initializePrivatePushPermission({ userId: 202 });
    expect(first).toEqual({ status: "default", needsGestureFallback: true });

    // User clicks "Not now" -> cached as dismissed
    dismissPushPermissionPrompt(202);
    const second = await initializePrivatePushPermission({ userId: 202 });
    expect(second).toEqual({ status: "dismissed", needsGestureFallback: false });
    expect(reqPerm).toHaveBeenCalledTimes(1);
  });

  it("handles unsupported Notification API and insecure HTTP contexts gracefully", async () => {
    vi.stubGlobal("Notification", undefined);
    const unsupported = await initializePrivatePushPermission({ userId: 303 });
    expect(unsupported).toEqual({ status: "unsupported", needsGestureFallback: false });

    const FakeNotif = vi.fn();
    FakeNotif.permission = "default";
    vi.stubGlobal("Notification", FakeNotif);
    Object.defineProperty(window, "isSecureContext", {
      value: false,
      configurable: true,
    });
    const insecure = await initializePrivatePushPermission({ userId: 303 });
    expect(insecure).toEqual({ status: "insecure", needsGestureFallback: false });
  });

  it("deduplicates browser notifications by ID and respects gesture request", async () => {
    const notifInstances = [];
    const FakeNotif = vi.fn(function (title, opts) {
      notifInstances.push({ title, opts });
    });
    FakeNotif.permission = "default";
    FakeNotif.requestPermission = vi.fn().mockResolvedValue("granted");
    vi.stubGlobal("Notification", FakeNotif);

    const granted = await requestPushPermissionWithGesture({
      userId: 404,
      apiFetchImpl: vi.fn().mockResolvedValue({ ok: false }),
    });
    expect(granted).toBe("granted");

    FakeNotif.permission = "granted";
    expect(showBrowserNotification({ id: "dup-1", title: "Ready", body: "Done" })).toBe(true);
    expect(showBrowserNotification({ id: "dup-1", title: "Ready", body: "Done" })).toBe(false);
    expect(notifInstances).toHaveLength(1);
  });
});

describe("3. NotificationCenter & Permission Fallback UI", () => {
  const renderWithCtx = (overrides = {}) => {
    const ctx = {
      notifications: [
        {
          _id: "n-1",
          type: "synthesis_completed",
          title: "Study Suite Ready: Quantum Physics",
          message: "Your YouTube lecture has been synthesized into Cornell Notes.",
          link: "/notes/n-1",
          read: false,
          createdAt: new Date().toISOString(),
          meta: { sourceType: "YouTube" },
        },
        {
          _id: "n-2",
          type: "synthesis_failed",
          title: "PDF Synthesis Failed: Corrupted File",
          message: "Unable to parse encrypted PDF.",
          link: "/notes",
          read: true,
          createdAt: new Date(Date.now() - 3600_000).toISOString(),
          meta: { sourceType: "PDF" },
        },
      ],
      unreadNotificationsCount: 1,
      totalDueCards: 4,
      markNotificationRead: vi.fn(),
      markAllNotificationsRead: vi.fn(),
      deleteNotification: vi.fn(),
      clearNotifications: vi.fn(),
      soundEnabled: true,
      toggleNotificationSound: vi.fn(),
      pushPermission: "default",
      showPushFallbackPrompt: true,
      dismissPushFallbackPrompt: vi.fn(),
      requestBrowserNotifications: vi.fn(),
      ...overrides,
    };

    return {
      ctx,
      ...render(
        <WorkspaceContext.Provider value={ctx}>
          <MemoryRouter>
            <NotificationPermissionPrompt />
            <NotificationCenter />
          </MemoryRouter>
        </WorkspaceContext.Provider>
      ),
    };
  };

  it("renders fallback prompt, opens NotificationCenter, filters Unread, toggles sound, deletes, and clears", () => {
    const { ctx } = renderWithCtx();

    // First-visit fallback banner visible
    expect(screen.getByRole("region", { name: /Enable Desktop Notifications/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Enable Alerts/i }));
    expect(ctx.requestBrowserNotifications).toHaveBeenCalledTimes(1);

    // Open bell popover
    fireEvent.click(screen.getByRole("button", { name: /^Notifications$/i }));
    expect(screen.getByRole("dialog", { name: /Workspace Alerts/i })).toBeInTheDocument();
    expect(screen.getByText(/Study Suite Ready: Quantum Physics/i)).toBeInTheDocument();
    expect(screen.getByText(/PDF Synthesis Failed: Corrupted File/i)).toBeInTheDocument();

    // Filter to Unread hides read item
    fireEvent.click(screen.getByRole("button", { name: /Unread \(1\)/i }));
    expect(screen.getByText(/Study Suite Ready: Quantum Physics/i)).toBeInTheDocument();
    expect(screen.queryByText(/PDF Synthesis Failed: Corrupted File/i)).not.toBeInTheDocument();

    // Toggle sound mute
    fireEvent.click(screen.getByRole("button", { name: /Mute notification sounds/i }));
    expect(ctx.toggleNotificationSound).toHaveBeenCalledTimes(1);

    // Mark all read
    fireEvent.click(screen.getByRole("button", { name: /Mark all read/i }));
    expect(ctx.markAllNotificationsRead).toHaveBeenCalledTimes(1);

    // Delete single notification
    fireEvent.click(screen.getByRole("button", { name: /Delete notification Study Suite Ready: Quantum Physics/i }));
    expect(ctx.deleteNotification).toHaveBeenCalledWith("n-1");

    // Clear all
    fireEvent.click(screen.getByRole("button", { name: /Clear all/i }));
    expect(ctx.clearNotifications).toHaveBeenCalledTimes(1);

    // Escape closes popover
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /Workspace Alerts/i })).not.toBeInTheDocument();
  });
});
