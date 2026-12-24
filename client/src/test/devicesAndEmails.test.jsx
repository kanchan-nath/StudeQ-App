import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  ActiveDevicesSection,
  AdminBroadcastSection,
} from "../components/settings/DevicesAndBroadcastsSection.jsx";

describe("ActiveDevicesSection & AdminBroadcastSection", () => {
  it("renders active devices, allows revoking another device, and supports log out from all devices", () => {
    const onRevokeSession = vi.fn();
    const onRevokeAllSessions = vi.fn();
    const onRefreshSessions = vi.fn();

    render(
      <ActiveDevicesSection
        sessions={[
          {
            id: "sid-current",
            deviceName: "Chrome on macOS",
            deviceType: "desktop",
            ipAddress: "103.21.58.10",
            lastActiveAt: "2026-12-14T09:00:00Z",
            isCurrent: true,
          },
          {
            id: "sid-phone",
            deviceName: "Safari on iOS",
            deviceType: "mobile",
            ipAddress: "49.36.10.22",
            lastActiveAt: "2026-12-14T08:30:00Z",
            isCurrent: false,
          },
        ]}
        onRefreshSessions={onRefreshSessions}
        onRevokeSession={onRevokeSession}
        onRevokeAllSessions={onRevokeAllSessions}
      />
    );

    expect(screen.getByText("2 active")).toBeTruthy();
    expect(screen.getByText("Chrome on macOS")).toBeTruthy();
    expect(screen.getByText("This Device")).toBeTruthy();
    expect(screen.getByText("Safari on iOS")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Sign Out Device/i }));
    expect(onRevokeSession).toHaveBeenCalledWith("sid-phone");

    fireEvent.click(screen.getByRole("button", { name: /Log Out 1 Other Device/i }));
    expect(onRevokeAllSessions).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByRole("button", { name: /Log Out From All Devices/i }));
    expect(onRevokeAllSessions).toHaveBeenCalledWith(true);
  });

  it("switches between Blog Post and New Feature broadcast forms and submits cleanly", () => {
    const onSendBlogBroadcast = vi.fn();
    const onSendFeatureBroadcast = vi.fn();

    render(
      <AdminBroadcastSection
        onSendBlogBroadcast={onSendBlogBroadcast}
        onSendFeatureBroadcast={onSendFeatureBroadcast}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/How Spaced Repetition/i), {
      target: { value: "Active Recall Playbook" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Summarize why students/i), {
      target: { value: "Master exams faster with structured active recall and quizzes." },
    });
    fireEvent.change(screen.getByPlaceholderText(/studeq\.onrender\.com/i), {
      target: { value: ["https:", "", "studeq.local", "blog", "active-recall"].join("/") },
    });

    fireEvent.click(screen.getByRole("button", { name: /Broadcast Blog Post/i }));
    expect(onSendBlogBroadcast).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /New Feature/i }));
    fireEvent.change(screen.getByPlaceholderText(/Active Device Security/i), {
      target: { value: "Active Devices & Email Alerts" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Explain what's new/i), {
      target: { value: "Control every logged-in device from Settings with instant revocation." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Broadcast Feature Update/i }));
    expect(onSendFeatureBroadcast).toHaveBeenCalledTimes(1);
  });
});
