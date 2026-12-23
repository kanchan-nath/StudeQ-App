import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import AppShell from "../components/layouts/AppShell.jsx";
import { APP_VERSION_TAG } from "../lib/appVersion.js";
import UserContext from "../ContextApi/UserContext.js";
import WorkspaceProvider from "../ContextApi/WorkspaceProvider.jsx";

function renderShell(initialPath = "/dashboard") {
  return render(
    <UserContext.Provider
      value={{ user: { id: "u1", name: "Kanchan Nath" }, setUser: vi.fn(), loading: false, status: "success" }}
    >
      <WorkspaceProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<div>Dashboard Content</div>} />
              <Route path="/rooms/:roomId/battle" element={<div>Battle Content</div>} />
              <Route path="/notes" element={<div>Notes Content</div>} />
              <Route path="/quizzes" element={<div>Quizzes Content</div>} />
              <Route path="/flashcards" element={<div>Flashcards Content</div>} />
              <Route path="/rag" element={<div>RAG Content</div>} />
              <Route path="/settings/billing" element={<div>Billing Content</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </WorkspaceProvider>
    </UserContext.Provider>
  );
}

describe("Component & Synchronization Suite: AppShell (Desktop & Mobile)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders all synchronized Desktop sidebar links, single '+ New Session' CTA, and 2026 footer", () => {
    renderShell("/dashboard");

    const sidebar = screen.getByLabelText("Workspace Sidebar");
    expect(sidebar).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^New Session$/i })).toBeInTheDocument();

    for (const label of [
      "Dashboard",
      "Notes & Maps",
      "Quizzes",
      "Flashcards",
      "RAG Notebook",
      "Audio Podcasts",
      "Study Rooms",
      "Timetable",
      "Exam Plan & Tasks",
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(1);
    }

    expect(screen.getByText(/StudeQ Workspace · © 2026 StudeQ Inc\./i)).toBeInTheDocument();
    expect(screen.getByTestId("app-version-tag")).toHaveTextContent(APP_VERSION_TAG);
    expect(screen.getByRole("link", { name: /Upgrade Plan/i })).toBeInTheDocument();
  });

  it("renders synchronized Mobile 5-tab bottom bar and toggles mobile slide-out drawer", () => {
    renderShell("/dashboard");

    const mobileNav = screen.getByLabelText("Mobile Bottom Navigation");
    for (const tab of ["Home", "Notes", "Quiz", "Cards", "RAG"]) {
      expect(mobileNav).toHaveTextContent(tab);
    }

    fireEvent.click(screen.getByLabelText("Open navigation menu"));
    expect(screen.getByLabelText("Mobile Course Filter")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Close navigation menu"));
    expect(screen.queryByLabelText("Mobile Course Filter")).not.toBeInTheDocument();
  });

  it("opens 1C Capture Command modal via Ctrl+K and closes on Close button", () => {
    renderShell("/dashboard");

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByRole("dialog", { name: /Universal Capture/i })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Close capture modal"));
    expect(screen.queryByRole("dialog", { name: /Universal Capture/i })).not.toBeInTheDocument();
  });

  it("hides standard sidebar and mobile bottom nav inside distraction-free Quiz Battle Arena", () => {
    renderShell("/rooms/room-orgo-204/battle");
    expect(screen.getByText("Battle Content")).toBeInTheDocument();
    expect(screen.queryByLabelText("Workspace Sidebar")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Mobile Bottom Navigation")).not.toBeInTheDocument();
  });
});
