import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";
import LoaderProvider from "../ContextApi/LoaderProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";

function renderAppAt(route, user = { id: "u1", name: "Trial Task", isTrial: true }) {
  return render(
    <LoaderProvider>
      <UserContext.Provider
        value={{ user, setUser: vi.fn(), loading: false, status: "success" }}
      >
        <MemoryRouter initialEntries={[route]}>
          <App />
        </MemoryRouter>
      </UserContext.Provider>
    </LoaderProvider>
  );
}

describe("Extended Workspace Flows: Capture, Card Builder, Study Room Chat, Billing & Server 402", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
  });

  it("1C Capture & Search filters workspace assets and synthesizes new topic", async () => {
    renderAppAt("/search");

    const filterInput = await screen.findByPlaceholderText(/Filter notes, flashcard decks/i);
    fireEvent.change(filterInput, { target: { value: "Mitosis" } });
    expect(screen.getByText(/Cell Cycle Checkpoints & Mitosis/i)).toBeInTheDocument();

    const quickInput = screen.getByPlaceholderText(/Type any topic, lecture link/i);
    fireEvent.change(quickInput, { target: { value: "Stereoisomers Chirality" } });
    fireEvent.click(screen.getByRole("button", { name: /Synthesize Now/i }));

    await waitFor(
      () => {
        expect(screen.getByRole("heading", { name: /Stereoisomers Chirality/i })).toBeInTheDocument();
      },
      { timeout: 2000 }
    );
  });

  it("4B Cloze Flashcard Builder parses live [[bracket]] previews and launches runner", async () => {
    renderAppAt("/flashcards/new");

    const titleInput = await screen.findByPlaceholderText(/Deck Title/i);
    fireEvent.change(titleInput, { target: { value: "Solvent Flash Deck" } });
    expect(screen.getByText(/100% Walden inversion, backside attack/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save Deck & Launch FSRS Runner/i }));
    expect(await screen.findByText(/Card 1 of 1/i)).toBeInTheDocument();
  });

  it("7A Study Room appends peer chat messages and toggles shared focus timer", async () => {
    renderAppAt("/rooms/room-orgo-204");

    const msgInput = await screen.findByPlaceholderText(/Share a deck, ask a doubt/i);
    fireEvent.change(msgInput, { target: { value: "Ready for timed Ch.7 drill!" } });
    fireEvent.click(screen.getByLabelText("Send Room Message"));
    expect(await screen.findByText("Ready for timed Ch.7 drill!")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Start Group Focus/i }));
    expect(await screen.findByRole("button", { name: /Pause Synced Timer/i })).toBeInTheDocument();
  });

  it("7C Billing toggles INR/USD & Monthly/Yearly and upgrades user plan cleanly", async () => {
    renderAppAt("/settings/billing");

    expect(await screen.findByRole("heading", { name: /Student Pro/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /USD \(\$\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Monthly$/i }));
    expect(screen.getByText(/\$7\.99/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /INR \(₹\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Upgrade to Student Pro/i }));
    expect(await screen.findByText(/PRO plan activated/i)).toBeInTheDocument();
  });

  it("Server 402 response triggers instant 8B Paywall dialog cleanly", async () => {
    fetch.mockResolvedValue({ status: 402, ok: false });
    renderAppAt("/dashboard", { id: "real-402", name: "Real Scholar", isTrial: false });

    fireEvent.click(await screen.findByRole("button", { name: /^Topic$/i }));
    const topicInput = await screen.findByPlaceholderText(/What topic do you want to master/i);
    fireEvent.change(topicInput, { target: { value: "Quota Test Prompt" } });
    fireEvent.click(screen.getByRole("button", { name: /^Synthesize$/i }));

    expect(await screen.findByRole("dialog", { name: /Upgrade StudeQ Plan/i })).toBeInTheDocument();
  });
});
