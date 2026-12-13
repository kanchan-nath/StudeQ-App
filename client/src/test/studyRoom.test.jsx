import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";
import LoaderProvider from "../ContextApi/LoaderProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";

function renderAppAt(route, userOverrides = {}) {
  return render(
    <LoaderProvider>
      <UserContext.Provider
        value={{
          user: { id: "p-self", name: "Kanchan", isTrial: true, ...userOverrides },
          setUser: vi.fn(),
          loading: false,
          status: "success",
        }}
      >
        <MemoryRouter initialEntries={[route]}>
          <App />
        </MemoryRouter>
      </UserContext.Provider>
    </LoaderProvider>
  );
}

describe("Collaborative Study Rooms: Hub, Invite Deep-Link, Chat/Goals/Shared Library & Moderation", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
  });

  it("Hub creates a public study room and navigates directly into it", async () => {
    renderAppAt("/rooms");

    expect(await screen.findByText(/Study Together in/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Public$/i }));
    fireEvent.change(screen.getByPlaceholderText(/Room name/i), {
      target: { value: "Quantum Mechanics Bootcamp" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Short goal or topic description/i), {
      target: { value: "Wavefunctions and perturbation drill" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Room/i }));

    expect(await screen.findByRole("heading", { name: /Quantum Mechanics Bootcamp/i })).toBeInTheDocument();
    expect(screen.getByText(/Wavefunctions and perturbation drill/i)).toBeInTheDocument();
  });

  it("Hub extracts invite code from a pasted full invite URL and joins room", async () => {
    renderAppAt("/rooms");

    const joinInput = await screen.findByPlaceholderText(/Enter invite code or paste invite link/i);
    fireEvent.change(joinInput, {
      target: { value: "http://localhost:5173/rooms/join/ORGO-204-VS" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Join Room/i }));

    expect(await screen.findByRole("heading", { name: /Orgo II Final Sprint/i })).toBeInTheDocument();
  });

  it("Hub shows clear error for invalid invite code and supports Discover Public Rooms tab", async () => {
    renderAppAt("/rooms");

    const joinInput = await screen.findByPlaceholderText(/Enter invite code or paste invite link/i);
    fireEvent.change(joinInput, { target: { value: "STQ-INVALID" } });
    fireEvent.click(screen.getByRole("button", { name: /Join Room/i }));

    expect(await screen.findByText(/Invalid invite code/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Discover Public Rooms/i }));
    expect(await screen.findByPlaceholderText(/Search public study rooms/i)).toBeInTheDocument();
  });

  it("Invite deep-link (/rooms/join/:code) renders room preview and handles invalid codes", async () => {
    const { unmount } = renderAppAt("/rooms/join/ORGO-204-VS");

    expect(await screen.findByRole("heading", { name: /Orgo II Final Sprint/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Open Study Room/i })).toBeInTheDocument();
    unmount();

    renderAppAt("/rooms/join/NO-SUCH-CODE");
    expect(await screen.findByRole("heading", { name: /Invite Unavailable/i })).toBeInTheDocument();
  });

  it("Active Room supports chat mentions, emoji reactions, pin, reply, and soft delete", async () => {
    renderAppAt("/rooms/room-orgo-204");

    const msgInput = await screen.findByPlaceholderText(/Share a deck, ask a doubt/i);
    fireEvent.change(msgInput, { target: { value: "Hey @Aarav let's review E2 stereochemistry" } });
    fireEvent.click(screen.getByLabelText("Send Room Message"));

    expect(await screen.findByText("@Aarav")).toBeInTheDocument();

    // React with fire emoji on latest message
    const reactButtons = screen.getAllByLabelText("React 🔥");
    fireEvent.click(reactButtons[reactButtons.length - 1]);
    await waitFor(() => {
      expect(screen.getAllByText("🔥").length).toBeGreaterThan(0);
    });

    // Pin message
    const pinButtons = screen.getAllByLabelText("Pin message");
    fireEvent.click(pinButtons[pinButtons.length - 1]);
    expect(await screen.findByText(/Pinned \(1\)/i)).toBeInTheDocument();

    // Soft delete message
    const delButtons = screen.getAllByLabelText("Delete message");
    fireEvent.click(delButtons[delButtons.length - 1]);
    expect(await screen.findByText(/This message was deleted/i)).toBeInTheDocument();
  });

  it("Active Room supports collaborative Goals checklist and live Read-Only Shared Library", async () => {
    renderAppAt("/rooms/room-orgo-204");

    // Goals tab
    fireEvent.click(await screen.findByRole("button", { name: /Goals \(/i }));
    const goalInput = screen.getByPlaceholderText(/Add a shared study goal/i);
    fireEvent.change(goalInput, { target: { value: "Complete 25 SN1/SN2 flashcards" } });
    fireEvent.click(screen.getByRole("button", { name: /Add Goal/i }));

    expect(await screen.findByText("Complete 25 SN1/SN2 flashcards")).toBeInTheDocument();
    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);
    expect(await screen.findByText("100%")).toBeInTheDocument();

    // Shared Library tab
    fireEvent.click(screen.getByRole("button", { name: /Shared Library/i }));
    fireEvent.click(screen.getByRole("button", { name: /Share Read-Only/i }));

    const openBtn = await screen.findByRole("button", { name: /^Open$/i });
    fireEvent.click(openBtn);
    expect(await screen.findByRole("dialog", { name: /Read-Only Shared Asset Viewer/i })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Close Viewer"));

    fireEvent.click(screen.getByRole("button", { name: /Revoke/i }));
    expect(await screen.findByText(/No shared materials yet/i)).toBeInTheDocument();
  });

  it("Host settings toggle Lock Room, regenerate invite code, and Quiz Battle supports Rematch", async () => {
    const { unmount } = renderAppAt("/rooms/room-orgo-204");

    fireEvent.click(await screen.findByLabelText("Room Settings"));
    fireEvent.click(screen.getByRole("button", { name: /Lock Room/i }));
    expect(await screen.findByRole("button", { name: /Unlock Room/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Regenerate Invite Code/i }));
    fireEvent.click(screen.getByRole("button", { name: /Copy Invite Link/i }));
    expect(await screen.findByText(/Invite Link Copied/i)).toBeInTheDocument();
    unmount();

    renderAppAt("/rooms/room-orgo-204/battle");
    expect(await screen.findByText(/Round 1/i)).toBeInTheDocument();
    const firstOption = screen.getAllByRole("button").find((b) => b.textContent?.includes("A."));
    fireEvent.click(firstOption);
    expect(await screen.findByText(/Round 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Rematch/i }));
    expect(await screen.findByText(/Round 1/i)).toBeInTheDocument();
  });
});
