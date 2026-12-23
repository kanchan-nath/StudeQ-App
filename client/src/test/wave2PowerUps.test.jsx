import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { matchesCardStatus, filterCardsByStatus, computeStatusCounts } from "../lib/flashcardStatus.js";
import { parseAnkiTsv, parseQuizletText, exportAnkiTsv } from "../lib/flashcardImportExport.js";
import { evaluateStreakWithFreezes, buildStudyHeatmap } from "../lib/streakHeatmap.js";
import { buildStudyForestState } from "../lib/studyForest.js";
import CardsBrowserTable from "../components/flashcards/CardsBrowserTable.jsx";
import StreakFreezeBadge from "../components/analytics/StreakFreezeBadge.jsx";
import StudyHeatmapCard from "../components/analytics/StudyHeatmapCard.jsx";
import StudyForestCard from "../components/workspace/StudyForestCard.jsx";

describe("Wave 2 Power-Ups — Engines & UI", () => {
  it("classifies flashcard statuses and filters accurately across 11 states", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    const cards = [
      { id: "c1", front: "New", back: "A", reps: 0, dueNow: true },
      { id: "c2", front: "Disabled", back: "B", disabled: true },
      { id: "c3", front: "EditLater", back: "C", editLater: true, reps: 2, intervalDays: 3 },
      { id: "c4", front: "Stale", back: "D", reps: 4, intervalDays: 25, lastReviewedAt: new Date("2026-11-01T00:00:00Z"), dueNow: false },
    ];
    expect(matchesCardStatus(cards[0], "new", now)).toBe(true);
    expect(matchesCardStatus(cards[1], "disabled", now)).toBe(true);
    expect(matchesCardStatus(cards[2], "edit_later", now)).toBe(true);
    expect(matchesCardStatus(cards[3], "stale", now)).toBe(true);
    expect(filterCardsByStatus(cards, "disabled", now).map((c) => c.id)).toEqual(["c2"]);
    expect(filterCardsByStatus(cards, "edit_later", now).map((c) => c.id)).toEqual(["c3"]);
    const counts = computeStatusCounts(cards, now);
    expect(counts.all).toBe(4);
    expect(counts.disabled).toBe(1);
  });

  it("parses Anki TSV & Quizlet text and exports Anki TSV", () => {
    const anki = parseAnkiTsv("#separator:tab\nATP\tEnergy currency\tbio\nDNA\tGenetic code\tgenetics");
    expect(anki.length).toBe(2);
    expect(anki[0].front).toBe("ATP");
    expect(anki[0].tags).toContain("bio");

    const quizlet = parseQuizletText("Mitosis - Cell division\nOsmosis - Water diffusion");
    expect(quizlet.length).toBe(2);
    expect(quizlet[1].front).toBe("Osmosis");

    const exported = exportAnkiTsv({
      cards: [{ front: "Q1", back: "A1", tags: ["bio"], hint: "H1" }],
    });
    expect(exported).toContain("Q1\tA1\tbio\tH1");
  });

  it("computes streak freezes and builds calendar heatmap grids", () => {
    const dates = [
      "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15",
      "2026-12-17",
    ];
    const res = evaluateStreakWithFreezes(dates, { todayYmd: "2026-12-17" });
    expect(res.currentStreak).toBeGreaterThanOrEqual(7);
    expect(res.freezeDates).toContain("2026-12-16");

    const grid = buildStudyHeatmap([{ date: "2026-12-17", count: 5 }], { weeks: 12, todayYmd: "2026-12-17" });
    expect(grid.days.length).toBe(84);
    expect(grid.days[grid.days.length - 1].level).toBeGreaterThan(0);
  });

  it("builds a Study Forest from completed tasks, timetable blocks, notes, and decks", () => {
    const forest = buildStudyForestState({
      tasks: [{ id: "t1", title: "Finish Bio", done: true }],
      timetableEvents: [{ id: "e1", title: "Deep Work", status: "completed" }],
      notes: [{ id: "n1", title: "Lecture 1" }],
      decks: [{ id: "d1", title: "Deck 1", cards: [{ id: "c1", reps: 3 }] }],
    });
    expect(forest.totalCompletions).toBeGreaterThan(0);
    expect(forest.treesPlanted).toBeGreaterThan(0);
  });

  it("renders CardsBrowserTable and dispatches bulk actions", () => {
    const onBulkAction = vi.fn();
    const deck = {
      id: "deck-1",
      title: "Bio Deck",
      cards: [
        { id: "c1", front: "Cell", back: "Basic unit", topic: "Bio", reps: 0, dueNow: true },
        { id: "c2", front: "Gene", back: "DNA unit", topic: "Bio", reps: 1, disabled: true },
      ],
    };
    render(<CardsBrowserTable deck={deck} onBulkAction={onBulkAction} onToggleStar={vi.fn()} />);
    expect(screen.getByText("Cell")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Select card Cell" }));
    fireEvent.click(screen.getByRole("button", { name: /^Disable$/i }));
    expect(onBulkAction).toHaveBeenCalledWith("deck-1", expect.objectContaining({ action: "disable", cardIds: ["c1"] }));
  });

  it("renders StreakFreezeBadge, StudyHeatmapCard, and StudyForestCard cleanly", () => {
    render(
      <div>
        <StreakFreezeBadge streakFreeze={{ currentStreak: 8, freezesAvailable: 2, maxFreezes: 3, daysUntilNextFreeze: 4 }} />
        <StudyHeatmapCard entries={[{ date: "2026-12-23", count: 4 }]} freezeDates={["2026-12-22"]} />
        <StudyForestCard tasks={[{ id: "t1", done: true }]} timetableEvents={[]} notes={[{ id: "n1" }]} decks={[]} />
      </div>
    );
    expect(screen.getAllByText(/Streak/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Heatmap/i)).toBeInTheDocument();
    expect(screen.getByText(/Study Forest/i)).toBeInTheDocument();
  });
});
