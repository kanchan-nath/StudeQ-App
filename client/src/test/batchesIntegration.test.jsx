import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";
import LoaderProvider from "../ContextApi/LoaderProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";

function renderAppAt(route) {
  return render(
    <LoaderProvider>
      <UserContext.Provider
        value={{ user: { id: "u1", name: "Trial Task", isTrial: true }, setUser: vi.fn(), loading: false, status: "success" }}
      >
        <MemoryRouter initialEntries={[route]}>
          <App />
        </MemoryRouter>
      </UserContext.Provider>
    </LoaderProvider>
  );
}

describe("Integration Flow Suite: Batches 1 through 8 End-to-End", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Offline local fallback mode"))
    );
  });

  it("Batch 1 (Onboarding & Dashboard): walks 3-step onboarding and triggers 8A Motion Loader on synthesis", async () => {
    renderAppAt("/onboarding");

    expect(await screen.findByText(/Step 1 of 3/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(screen.getByText(/Step 2 of 3/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(screen.getByText(/Step 3 of 3/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Finish & Launch Dashboard/i }));

    expect(await screen.findByText(/What are we mastering today/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Topic$/i }));
    const topicInput = screen.getByPlaceholderText(/What topic do you want to master/i);
    fireEvent.change(topicInput, { target: { value: "Quantum Wavefunctions" } });
    fireEvent.click(screen.getByRole("button", { name: /^Synthesize$/i }));

    expect(await screen.findByText(/Synthesizing Your/i)).toBeInTheDocument();
    await waitFor(
      () => {
        expect(screen.getByRole("heading", { name: /Quantum Wavefunctions/i })).toBeInTheDocument();
      },
      { timeout: 2500 }
    );
  });

  it("Batch 2 (Notes Studio & Mind Map): switches Cornell -> Bionic Reading and interacts with Mind Map node", async () => {
    renderAppAt("/notes/note-chem-sn2");

    expect(await screen.findByText(/Organic Chemistry Reaction Mechanisms/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Bionic Reading/i }));
    expect(screen.getByText(/Bionic Reading Mode/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Mind Map View/i }));
    expect(await screen.findByText(/CONCEPT MIND MAP/i)).toBeInTheDocument();
    expect(screen.getByText(/Node Concept Drawer/i)).toBeInTheDocument();
  });

  it("Batch 3 (RAG Notebook & Podcast Studio): switches cited PDF page [p. 19] and tests live podcast host interrupt", async () => {
    renderAppAt("/rag/rag-chem-ch7");

    expect(await screen.findByText(/Viewing Cited Page \[p\. 14\]/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "[p. 19]" }));
    expect(screen.getByText(/Viewing Cited Page \[p\. 19\]/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Audio Overview/i }));
    expect(await screen.findByText(/DUAL-HOST AI PODCAST STUDIO/i)).toBeInTheDocument();

    const askInput = screen.getByPlaceholderText(/Interrupt hosts/i);
    fireEvent.change(askInput, { target: { value: "Why DMSO over water?" } });
    fireEvent.click(screen.getByRole("button", { name: /Ask Host/i }));
    expect(await screen.findByText(/Why DMSO over water\?/i)).toBeInTheDocument();
  });

  it("Batch 4 (FSRS Flashcards & Image Occlusion): flips card, grades Good, and toggles occlusion mask", async () => {
    renderAppAt("/flashcards/deck-chem-fsrs/study");

    expect(await screen.findByText(/Card 1 of/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reveal Answer/i }));
    expect(screen.getByText(/100% Walden inversion/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Good/i }));
    expect(screen.getByText(/Card 2 of/i)).toBeInTheDocument();

    renderAppAt("/flashcards/occlusion");
    expect(await screen.findByText(/IMAGE OCCLUSION STUDIO/i)).toBeInTheDocument();
    const hiddenBtns = screen.getAllByRole("button", { name: /Click to Reveal/i });
    fireEvent.click(hiddenBtns[0]);
    expect(screen.getByRole("button", { name: /Nucleophile \(HOMO\)/i })).toBeInTheDocument();
  });

  it("Batch 5 (Quiz Simulator & Diagnostics): completes quiz, scores answers, and reveals remediation", async () => {
    renderAppAt("/quizzes/quiz-chem-1/run");

    expect(await screen.findByText(/SN1 \/ SN2 & Stereochemistry Checkpoint/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /C\.\s*6x/i }));
    fireEvent.click(screen.getByRole("button", { name: /Next Question/i }));
    fireEvent.click(screen.getByRole("button", { name: /B\.\s*DMSO \/ Acetone/i }));
    fireEvent.click(screen.getByRole("button", { name: /Finish & Submit/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm & Submit Exam/i }));

    expect(await screen.findByText(/Quiz Diagnostics Report/i)).toBeInTheDocument();
    expect(screen.getByText(/2 \/ 3/)).toBeInTheDocument();
    expect(screen.getByText(/AI Performance Analysis & Coaching/i)).toBeInTheDocument();
  });

  it("Batch 6 (Timetable, Exam Plan & Analytics): exports ICS calendar, generates exam day plan, pins DOI", async () => {
    renderAppAt("/timetable");
    fireEvent.click(await screen.findByRole("button", { name: /Export \.ics Calendar/i }));
    expect(screen.getByLabelText("ICS Calendar Export Output")).toHaveTextContent("BEGIN:VCALENDAR");

    renderAppAt("/exam-plan");
    fireEvent.click(await screen.findByRole("button", { name: /Generate AI Study Plan/i }));
    expect((await screen.findAllByText(/Day 1/i)).length).toBeGreaterThanOrEqual(1);

    renderAppAt("/analytics");
    expect(await screen.findByText(/DOI Citation Search/i)).toBeInTheDocument();
  });

  it("Batch 7 & 8 (Study Room, Battle, Billing, Paywall & Errors): plays battle round, applies SCHOLAR20, dismisses 429 error", async () => {
    renderAppAt("/rooms/room-orgo-204/battle");
    expect(await screen.findByText(/Round 1/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /C\.\s*6x/i }));
    expect(screen.getByText(/Round 2/i)).toBeInTheDocument();

    renderAppAt("/error-studio");
    fireEvent.click(await screen.findByRole("button", { name: /Simulate 429 Error Banner/i }));
    expect(screen.getByRole("alert")).toHaveTextContent("High Synthesis Traffic");
    fireEvent.click(screen.getByRole("button", { name: /Retry & Sync/i }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Preview 8B Paywall Sheet/i }));
    const promo = screen.getByPlaceholderText(/SCHOLAR20/i);
    fireEvent.change(promo, { target: { value: "SCHOLAR20" } });
    expect(screen.getByText(/20% OFF Applied/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Activate Pro via Razorpay/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
