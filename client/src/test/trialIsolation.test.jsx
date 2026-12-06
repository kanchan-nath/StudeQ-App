import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import UserContext from "../ContextApi/UserContext.js";
import WorkspaceProvider from "../ContextApi/WorkspaceProvider.jsx";
import DashboardPage from "../pages/workspace/DashboardPage.jsx";
import NotesStudioPage from "../pages/workspace/NotesStudioPage.jsx";
import PlanningStudioPage from "../pages/workspace/PlanningStudioPage.jsx";
import CollabBillingPage from "../pages/workspace/CollabBillingPage.jsx";
import { createEmptyWorkspaceStore, createInitialWorkspaceStore } from "../lib/workspaceApi.js";

vi.mock("../lib/api.js", () => ({
  apiFetch: vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ success: true, data: [] }),
  })),
  registerUnauthorizedHandler: vi.fn(),
  setAccessToken: vi.fn(),
}));

describe("Trial User vs Real User Workspace Isolation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("creates completely empty workspace store with zero hardcoded Organic Chemistry data for real users", () => {
    const store = createEmptyWorkspaceStore({ id: 42, name: "QA Real", email: "qa.realuser@studeq.app", isTrial: false });
    expect(store.isTrialMode).toBe(false);
    expect(store.notes).toEqual([]);
    expect(store.decks).toEqual([]);
    expect(store.quizzes).toEqual([]);
    expect(store.ragDocs).toEqual([]);
    expect(store.podcasts).toEqual([]);
    expect(store.timetableEvents).toEqual([]);
    expect(store.studyRooms).toEqual([]);
    expect(store.doiCatalog).toEqual([]);
    expect(store.xp).toBe(0);
    expect(store.streakDays).toBe(0);
    expect(store.analytics.meanRetention).toBe(0);
    expect(store.analytics.cardsStabilized).toBe(0);
  });

  it("renders zero hardcoded Organic Chemistry data on Dashboard, Notes, Analytics, and Rooms for a real user", async () => {
    const realUser = { id: 42, name: "QA Real", email: "qa.realuser@studeq.app", isTrial: false };

    render(
      <MemoryRouter>
        <UserContext.Provider value={{ user: realUser, setUser: vi.fn(), loading: false, status: "success" }}>
          <WorkspaceProvider>
            <DashboardPage />
            <NotesStudioPage />
            <PlanningStudioPage activeSection="analytics" />
            <CollabBillingPage forceView="rooms" />
          </WorkspaceProvider>
        </UserContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/QA\?/i)).toBeInTheDocument();
    });

    expect(screen.queryByText(/Organic Chemistry Reaction Mechanisms/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Orgo II Final Sprint/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Your study studio is clean and ready/i)).toBeInTheDocument();
    expect(screen.getByText(/No notes yet/i)).toBeInTheDocument();
    expect(screen.getAllByText(/0%/).length).toBeGreaterThanOrEqual(2);
  });

  it("renders full seeded presentation dataset ONLY when user.isTrial is true", async () => {
    const trialUser = { id: 999, name: "Trial Task", email: "trialtask@studeq.app", isTrial: true };
    const trialStore = createInitialWorkspaceStore();

    render(
      <MemoryRouter>
        <UserContext.Provider value={{ user: trialUser, setUser: vi.fn(), loading: false, status: "success" }}>
          <WorkspaceProvider initialStore={trialStore}>
            <DashboardPage />
            <CollabBillingPage forceView="rooms" />
          </WorkspaceProvider>
        </UserContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Organic Chemistry Reaction Mechanisms/i)).toBeInTheDocument();
    expect(screen.getByText(/Orgo II Final Sprint/i)).toBeInTheDocument();
  });
});
