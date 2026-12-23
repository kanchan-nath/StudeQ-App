import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  buildSpeedMatchPairs,
  build2048Round,
  buildJeoPartyBoard,
  computeArcadeXp,
} from "../lib/studyArcade.js";
import { filterCatalogItems, CATALOG_ITEMS } from "../lib/studyCatalog.js";
import StudyArcadeHub from "../components/arcade/StudyArcadeHub.jsx";
import CuratedCatalogPanel from "../components/library/CuratedCatalogPanel.jsx";
import SlideDeckStudioPanel from "../components/studio/SlideDeckStudioPanel.jsx";
import LanguagePromoFeedbackCard from "../components/settings/LanguagePromoFeedbackCard.jsx";

describe("Wave 4 Power-Ups: Study Arcade, Curated Catalog, Slide Studio, Language, Promo & Feedback", () => {
  it("builds Speed Match pairs, 2048 Quiz rounds, Jeo-Party board, and computes XP", () => {
    const match = buildSpeedMatchPairs([], 4);
    expect(match.prompts).toHaveLength(4);
    expect(match.answers).toHaveLength(4);

    const round = build2048Round([], 0);
    expect(round.options).toContain(round.correctAnswer);

    const board = buildJeoPartyBoard([]);
    expect(board.length).toBeGreaterThanOrEqual(3);
    expect(board[0].clues).toHaveLength(3);

    expect(computeArcadeXp(200, 3)).toBe(65);
  });

  it("filters curated catalog items by subject, type, and search query", () => {
    const csOnly = filterCatalogItems(CATALOG_ITEMS, { subject: "Computer Science" });
    expect(csOnly.every((i) => i.subject === "Computer Science")).toBe(true);

    const qBanks = filterCatalogItems(CATALOG_ITEMS, { type: "Question Bank" });
    expect(qBanks.every((i) => i.type === "Question Bank")).toBe(true);

    const byQuery = filterCatalogItems(CATALOG_ITEMS, { query: "SN2" });
    expect(byQuery.length).toBeGreaterThanOrEqual(1);
  });

  it("plays StudyArcadeHub across Speed Match, 2048 Quiz, and Jeo-Party!", () => {
    render(<StudyArcadeHub decks={[]} />);
    expect(screen.getByText("Study Arcade")).toBeInTheDocument();

    // Switch to 2048 Quiz
    fireEvent.click(screen.getByText("2048 Quiz"));
    expect(screen.getByText(/Tile: 2/)).toBeInTheDocument();

    // Switch to Jeo-Party!
    fireEvent.click(screen.getByText("Jeo-Party!"));
    const clues = screen.getAllByText("$100");
    fireEvent.click(clues[0]);
    fireEvent.click(screen.getByRole("button", { name: /Reveal Answer/i }));
    fireEvent.click(screen.getByRole("button", { name: /I Got It/i }));
    expect(screen.getByText(/Score: 100/)).toBeInTheDocument();
  });

  it("clones packs in CuratedCatalogPanel", async () => {
    const onClonePack = vi.fn();
    render(<CuratedCatalogPanel onClonePack={onClonePack} />);
    const cloneBtns = screen.getAllByRole("button", { name: /Clone to My Workspace/i });
    fireEvent.click(cloneBtns[0]);
    await waitFor(() => {
      expect(onClonePack).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText("Added to Workspace")).toBeInTheDocument();
  });

  it("generates and navigates slides in SlideDeckStudioPanel", async () => {
    render(<SlideDeckStudioPanel />);
    fireEvent.change(screen.getByPlaceholderText(/Presentation topic or title/i), {
      target: { value: "Mitochondrial Bioenergetics" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Paste lecture notes/i), {
      target: {
        value:
          "Glycolysis produces pyruvate in the cytosol. The Krebs cycle generates NADH and FADH2 in the matrix.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Generate Slide Deck/i }));

    await waitFor(() => {
      expect(screen.getByText(/Export Printable HTML/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Next slide/i }));
    expect(screen.getByText(/2 \//)).toBeInTheDocument();
  });

  it("updates language, redeems promo code, and submits feedback in LanguagePromoFeedbackCard", async () => {
    render(<LanguagePromoFeedbackCard />);

    fireEvent.change(screen.getByLabelText(/Select AI generation language/i), {
      target: { value: "es" },
    });
    await waitFor(() => {
      expect(screen.getByText(/AI generation language updated/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Enter code/i), {
      target: { value: "studeq50" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Redeem Code/i }));
    await waitFor(() => {
      expect(screen.getByText(/Redeemed STUDEQ50/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Tell us what would make StudeQ/i), {
      target: { value: "Love the Study Arcade and Slide Studio!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Submit Feedback/i }));
    await waitFor(() => {
      expect(screen.getByText(/categorized feedback has been recorded/i)).toBeInTheDocument();
    });
  });
});
