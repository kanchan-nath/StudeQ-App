import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import UserContext from "../ContextApi/UserContext.js";
import WorkspaceProvider from "../ContextApi/WorkspaceProvider.jsx";
import PlanningStudioPage from "../pages/workspace/PlanningStudioPage.jsx";
import { createEmptyWorkspaceStore } from "../lib/workspaceApi.js";
import { formatYmdLocal, getDayOfWeekYmd } from "../lib/timetableEngine.js";

vi.mock("../lib/api.js", () => ({
  apiFetch: vi.fn(async () => {
    throw new Error("Offline test mode");
  }),
  registerUnauthorizedHandler: vi.fn(),
  setAccessToken: vi.fn(),
}));

function renderTimetable(events = [], extraStore = {}) {
  const today = formatYmdLocal(new Date());
  const trialUser = { id: 999, name: "Trial Task", email: "trialtask@studeq.app", isTrial: true };
  const base = createEmptyWorkspaceStore(trialUser);
  const initialStore = {
    ...base,
    isTrialMode: true,
    preferences: { courses: ["CS 201", "Organic Chem"] },
    timetableEvents: events,
    examPlan: {
      examName: "Final",
      daysRemaining: 7,
      tasks: [{ id: "t1", title: "Review Graph Algorithms", done: false, weight: 3, due: today }],
      generatedDays: [],
    },
    ...extraStore,
  };

  return render(
    <MemoryRouter>
      <UserContext.Provider value={{ user: trialUser, setUser: vi.fn(), loading: false, status: "success" }}>
        <WorkspaceProvider initialStore={initialStore}>
          <PlanningStudioPage activeSection="timetable" />
        </WorkspaceProvider>
      </UserContext.Provider>
    </MemoryRouter>
  );
}

describe("Timetable Studio Views & Workflows", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("switches across Week, Day, Agenda, and Month views and renders Adherence Analytics", async () => {
    const today = formatYmdLocal(new Date());
    renderTimetable([
      {
        id: "ev-1",
        title: "Algorithms Lecture",
        course: "CS 201",
        day: getDayOfWeekYmd(today),
        startDate: today,
        time: "10:00",
        durationMin: 60,
        type: "lecture",
        status: "completed",
      },
    ]);

    expect(screen.getByText(/Adherence Rate/i)).toBeInTheDocument();
    expect(screen.getByText(/1 \/ 1/)).toBeInTheDocument();
    expect(screen.getByText("Algorithms Lecture")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Day" }));
    expect(screen.getByText(/Day's Queue/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Agenda" }));
    expect(screen.getByText(/Upcoming 14-Day Agenda/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(screen.getAllByText(/Algorithms Lecture/).length).toBeGreaterThanOrEqual(1);
  });

  it("filters blocks by search query and course", () => {
    const today = formatYmdLocal(new Date());
    const dow = getDayOfWeekYmd(today);
    renderTimetable([
      {
        id: "ev-1",
        title: "Algorithms Lecture",
        course: "CS 201",
        day: dow,
        startDate: today,
        time: "10:00",
        durationMin: 60,
        type: "lecture",
        status: "scheduled",
      },
      {
        id: "ev-2",
        title: "Orgo Lab Prep",
        course: "Organic Chem",
        day: dow,
        startDate: today,
        time: "14:00",
        durationMin: 45,
        type: "lab",
        status: "scheduled",
      },
    ]);

    fireEvent.change(screen.getByPlaceholderText(/Filter blocks/i), {
      target: { value: "Orgo" },
    });
    expect(screen.queryByText("Algorithms Lecture")).not.toBeInTheDocument();
    expect(screen.getByText("Orgo Lab Prep")).toBeInTheDocument();
  });

  it("warns on overlapping block and allows 1-click Schedule Anyway override", async () => {
    const today = formatYmdLocal(new Date());
    const dow = getDayOfWeekYmd(today);
    renderTimetable([
      {
        id: "ev-1",
        title: "Existing Study Block",
        course: "CS 201",
        day: dow,
        startDate: today,
        time: "16:00",
        durationMin: 60,
        type: "study_block",
        status: "scheduled",
      },
    ]);

    fireEvent.change(screen.getByPlaceholderText(/New study block title/i), {
      target: { value: "Overlapping Quiz Prep" },
    });
    fireEvent.change(screen.getByLabelText("Quick add weekday"), { target: { value: dow } });
    fireEvent.change(screen.getByLabelText("Quick add time"), { target: { value: "16:15" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Block" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByText(/Schedule Overlap Detected/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Schedule Anyway/i }));

    await waitFor(() => {
      expect(screen.getByText("Overlapping Quiz Prep")).toBeInTheDocument();
    });
  });

  it("prompts for series scope when deleting a recurring block", async () => {
    const today = formatYmdLocal(new Date());
    const dow = getDayOfWeekYmd(today);
    renderTimetable([
      {
        id: "ev-rec",
        title: "Weekly Recitation",
        course: "CS 201",
        day: dow,
        startDate: today,
        time: "09:00",
        durationMin: 50,
        type: "lecture",
        status: "scheduled",
        recurrence: { freq: "weekly", interval: 1, byDay: [dow], excludeDates: [] },
      },
    ]);

    fireEvent.click(screen.getByLabelText("Delete Weekly Recitation"));
    expect(screen.getByText(/Delete Recurring Block/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /This occurrence only/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Delete Recurring Block/i)).not.toBeInTheDocument();
    });
  });

  it("opens Smart Free-Slot Finder, Auto-Scheduler, and .ics Import/Export", async () => {
    const today = formatYmdLocal(new Date());
    const dow = getDayOfWeekYmd(today);
    renderTimetable([
      {
        id: "ev-1",
        title: "Morning Block",
        course: "CS 201",
        day: dow,
        startDate: today,
        time: "09:00",
        durationMin: 60,
        type: "study_block",
        status: "scheduled",
      },
    ]);

    // Free Slots
    fireEvent.click(screen.getByRole("button", { name: /Free Slots/i }));
    await waitFor(() => {
      expect(screen.getByText(/Smart Free-Slot Finder/i)).toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: /Schedule Here/i }).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByLabelText("Close free slots"));

    // Auto-Scheduler
    fireEvent.click(screen.getByRole("button", { name: /Auto-Schedule/i }));
    expect(screen.getByText(/Auto-Schedule Study Week/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Generate Preview/i }));
    await waitFor(() => {
      expect(screen.getByText(/Review Graph Algorithms/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Commit to Timetable/i }));
    fireEvent.click(screen.getByRole("button", { name: "Agenda" }));
    await waitFor(() => {
      expect(screen.getByText("Review Graph Algorithms")).toBeInTheDocument();
    });

    // ICS Export
    fireEvent.click(screen.getByRole("button", { name: /Export .ics Calendar/i }));
    expect(screen.getByLabelText("ICS Calendar Export Output")).toBeInTheDocument();

    // ICS Import
    fireEvent.click(screen.getByRole("button", { name: /Import .ics/i }));
    fireEvent.change(screen.getByPlaceholderText(/Paste BEGIN:VCALENDAR/i), {
      target: {
        value:
          "BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Imported Physics\nDTSTART:20261220T180000Z\nDTEND:20261220T190000Z\nEND:VEVENT\nEND:VCALENDAR",
      },
    });
    const importBtns = screen.getAllByRole("button", { name: /^Import \.ics$/i });
    fireEvent.submit(importBtns[importBtns.length - 1].closest("form"));
    await waitFor(() => {
      expect(screen.getByText(/Imported 1 event\(s\)/i)).toBeInTheDocument();
    });
  });

  it("launches Focus Timer from a timetable block and marks it active", async () => {
    const today = formatYmdLocal(new Date());
    const dow = getDayOfWeekYmd(today);
    renderTimetable([
      {
        id: "ev-focus",
        title: "Deep Work Block",
        course: "CS 201",
        day: dow,
        startDate: today,
        time: "11:00",
        durationMin: 25,
        type: "study_block",
        status: "scheduled",
      },
    ]);

    fireEvent.click(screen.getByLabelText("Focus Deep Work Block"));
    await waitFor(() => {
      expect(screen.getAllByText("Deep Work Block").length).toBeGreaterThanOrEqual(2);
    });
  });
});
