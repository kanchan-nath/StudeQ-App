import { describe, it, expect, vi, beforeEach } from "vitest";
import ErrorPage from "../errors/components/ErrorPage.jsx";
import ErrorBoundary from "../errors/components/ErrorBoundary.jsx";
import { ERROR_TYPES } from "../errors/config/errorConfig.js";

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import UserContext from "../ContextApi/UserContext.js";
import WorkspaceProvider from "../ContextApi/WorkspaceProvider.jsx";
import FlashcardsStudioPage from "../pages/workspace/FlashcardsStudioPage.jsx";
import { createInitialWorkspaceStore } from "../lib/workspaceApi.js";

function renderFlashcards(initialRoute = "/flashcards", customStore = null) {
  const store = customStore || createInitialWorkspaceStore();
  return render(
    <UserContext.Provider value={{ user: { id: 1, name: "Trial", isTrial: true } }}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <WorkspaceProvider initialStore={store}>
          <Routes>
            <Route path="/flashcards" element={<FlashcardsStudioPage />} />
            <Route path="/flashcards/new" element={<FlashcardsStudioPage forceView="builder" />} />
            <Route path="/flashcards/:id/study" element={<FlashcardsStudioPage forceView="runner" />} />
            <Route path="/flashcards/occlusion" element={<FlashcardsStudioPage forceView="occlusion" />} />
          </Routes>
        </WorkspaceProvider>
      </MemoryRouter>
    </UserContext.Provider>
  );
}

describe("Flashcards Studio — 7-Source AI Generator, CRUD, Study Modes & Occlusion", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders all 7 AI source tabs and validates PDF selection properly (accepts valid PDF, rejects non-PDF)", async () => {
    renderFlashcards("/flashcards");

    expect(screen.getByRole("button", { name: /^Topic$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^PDF$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Photo OCR/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^YouTube$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Audio$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Paste Text/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /StudeQ Note/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^PDF$/i }));
    const fileInput = document.getElementById("flashcards-pdf-input");
    expect(fileInput).toBeTruthy();

    // Reject non-PDF file
    const badFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByText(/Only PDF files are supported/i)).toBeTruthy();

    // Accept valid PDF file and auto-populate title
    const validPdf = new File(["%PDF-1.4 sample content"], "Genetics_Ch3.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [validPdf] } });
    await waitFor(() => {
      expect(screen.getByText(/Genetics_Ch3\.pdf/i)).toBeTruthy();
    });
  });

  it("generates an AI flashcard deck from a Topic and adds it to the deck library", async () => {
    renderFlashcards("/flashcards");

    const topicInput = screen.getByPlaceholderText(/Enter topic or concept/i);
    fireEvent.change(topicInput, { target: { value: "JavaScript Event Loop" } });
    fireEvent.click(screen.getByRole("button", { name: /Cloze \[\[Blank\]\]/i }));
    fireEvent.click(screen.getByRole("button", { name: /Generate Flashcard Deck/i }));

    await waitFor(() => {
      expect(screen.getByText(/JavaScript Event Loop Deck/i)).toBeTruthy();
    });
  });

  it("imports a CSV deck and supports adding, starring, editing, and deleting cards in Card Manager", async () => {
    renderFlashcards("/flashcards");

    // Import CSV
    fireEvent.click(screen.getByRole("button", { name: /Import CSV/i }));
    fireEvent.change(screen.getByPlaceholderText(/Pharmacology Week 4/i), {
      target: { value: "Pharmacology Core" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Front,Back,Topic,Hint/i), {
      target: { value: "Front,Back,Topic,Hint\nBeta blocker mechanism?,Blocks beta-adrenergic receptors,Cardio,Reduces HR" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Import Deck/i }));

    await waitFor(() => {
      expect(screen.getByText("Pharmacology Core")).toBeTruthy();
    });

    // Open Card Manager for Pharmacology Core (first deck in list)
    const manageBtns = screen.getAllByRole("button", { name: /Manage Cards/i });
    fireEvent.click(manageBtns[0]);

    expect(screen.getByText(/DECK CARD MANAGER/i)).toBeTruthy();
    expect(screen.getByText(/Beta blocker mechanism\?/i)).toBeTruthy();

    // Add a new card
    fireEvent.change(screen.getByPlaceholderText(/Front question or prompt/i), {
      target: { value: "What does `ACE` inhibit?" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Back answer/i), {
      target: { value: "Angiotensin-converting enzyme" },
    });
    fireEvent.click(screen.getByRole("button", { name: /\+ Add Card/i }));

    await waitFor(() => {
      expect(screen.getByText(/Angiotensin-converting enzyme/i)).toBeTruthy();
    });

    // Star the imported card
    fireEvent.click(screen.getByLabelText(/Star Beta blocker mechanism\?/i));
    expect(screen.getByLabelText(/Unstar Beta blocker mechanism\?/i)).toBeTruthy();

    // Edit the imported card
    fireEvent.click(screen.getByLabelText(/Edit Beta blocker mechanism\?/i));
    const frontEdit = screen.getByLabelText(/Edit card front/i);
    fireEvent.change(frontEdit, { target: { value: "Beta-1 blocker effect?" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Card/i }));

    await waitFor(() => {
      expect(screen.getByText(/Beta-1 blocker effect\?/i)).toBeTruthy();
    });

    // Delete the edited card
    fireEvent.click(screen.getByLabelText(/Delete Beta-1 blocker effect\?/i));
    await waitFor(() => {
      expect(screen.queryByText(/Beta-1 blocker effect\?/i)).toBeNull();
    });
  });

  it("supports FSRS Study Runner keyboard shortcuts (Space, 1-4, H, S), inline code, Front/Back swap, and Type Answer mode", async () => {
    const store = createInitialWorkspaceStore();
    store.decks[0].cards[0].front = "What does `SN2` produce at a chiral center?";
    store.decks[0].cards[0].hint = "Think umbrella flipping in the wind";

    renderFlashcards(`/flashcards/${store.decks[0].id}/study`, store);

    // Inline code pill rendered without raw backticks
    const codeEl = document.querySelector("code");
    expect(codeEl?.textContent).toBe("SN2");

    // Press H to toggle hint
    fireEvent.keyDown(window, { key: "h" });
    expect(screen.getByText(/Think umbrella flipping in the wind/i)).toBeTruthy();

    // Press S to star card
    fireEvent.keyDown(window, { key: "s" });
    expect(screen.getByLabelText(/Unstar card/i)).toBeTruthy();

    // Swap Front <-> Back
    fireEvent.click(screen.getByLabelText(/Swap front and back/i));
    expect(screen.getByText(/Back → Front/i)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/Swap front and back/i));

    // Switch to Type Answer mode and check recall
    fireEvent.click(screen.getByRole("button", { name: /Type Answer/i }));
    const typeInput = screen.getByPlaceholderText(/Type your answer/i);
    fireEvent.change(typeInput, { target: { value: "100% Walden inversion backside attack" } });
    fireEvent.click(screen.getByRole("button", { name: /Check Answer/i }));

    await waitFor(() => {
      expect(screen.getByText(/Strong recall match/i)).toBeTruthy();
    });

    // Rate with keyboard shortcut '3' (Good)
    fireEvent.keyDown(window, { key: "3" });
    await waitFor(() => {
      expect(screen.getByText(/Card 2 of/i)).toBeTruthy();
    });
  });

  it("supports Image Occlusion mask toggling, adding a new mask, and deleting a mask", async () => {
    renderFlashcards("/flashcards/occlusion");

    const revealBtns = screen.getAllByRole("button", { name: /Click to Reveal/i });
    expect(revealBtns.length).toBeGreaterThan(0);

    fireEvent.click(revealBtns[0]);
    expect(screen.getByText(/Nucleophile \(HOMO\)/i)).toBeTruthy();

    // Add a new mask and wait for async save
    fireEvent.change(screen.getByPlaceholderText(/Add occlusion label/i), {
      target: { value: "Equatorial C-H Bond" },
    });
    fireEvent.click(screen.getByRole("button", { name: /\+ Add Mask Box/i }));

    const deleteNewBtn = await screen.findByTitle(/Delete Equatorial C-H Bond/i);
    fireEvent.click(screen.getByRole("button", { name: /Reveal All/i }));
    await waitFor(() => {
      expect(screen.getByText(/Equatorial C-H Bond/i)).toBeTruthy();
    });

    // Remove the newly added mask
    fireEvent.click(deleteNewBtn);
    await waitFor(() => {
      expect(screen.queryByText(/Equatorial C-H Bond/i)).toBeNull();
    });
  });

  it("navigates smoothly from Hub to Study Runner and Image Occlusion without triggering React hook-order crashes", async () => {
    renderFlashcards("/flashcards");

    // Click Study Due Queue → from Hub (previously crashed with 'Rendered fewer hooks than expected')
    const studyBtns = screen.getAllByRole("button", { name: /Study Due Queue/i });
    fireEvent.click(studyBtns[0]);

    await waitFor(() => {
      expect(screen.getByText(/Exit Study Runner/i)).toBeTruthy();
    });

    // Return to Hub
    fireEvent.click(screen.getByText(/Exit Study Runner/i));
    await waitFor(() => {
      expect(screen.getByText(/Flashcards Hub/i)).toBeTruthy();
    });

    // Navigate to Image Occlusion
    fireEvent.click(screen.getByRole("button", { name: /Image Occlusion/i }));
    await waitFor(() => {
      expect(screen.getByText(/IMAGE OCCLUSION STUDIO/i)).toBeTruthy();
    });
  });

  it("renders the redesigned Academic Violet Studio ErrorPage and ErrorBoundary safely even outside a Router", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const BrokenChild = () => {
      throw new Error("Simulated render crash");
    };

    const { unmount } = render(
      <ErrorBoundary>
        <BrokenChild />
      </ErrorBoundary>
    );

    expect(screen.getByText(/StudeQ Workspace/i)).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Something crashed/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Refresh/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Go home/i })).toBeTruthy();
    unmount();

    render(
      <MemoryRouter>
        <ErrorPage type={ERROR_TYPES.NOT_FOUND} />
      </MemoryRouter>
    );
    expect(screen.getByText("404")).toBeTruthy();
    spy.mockRestore();
  });
});
