import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import WorkspaceProvider from "../ContextApi/WorkspaceProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";
import NotesStudioPage from "../pages/workspace/NotesStudioPage.jsx";
import MathText from "../components/ui/MathText.jsx";
import { tokenizeMathText, parseLatexExpression } from "../lib/mathRenderer.js";
import {
  saveAudioDraft,
  listAudioDrafts,
  deleteAudioDraft,
  clearAllAudioDrafts,
} from "../lib/audioDraftRecovery.js";
import AudioDraftRecoveryPanel from "../components/workspace/AudioDraftRecoveryPanel.jsx";
import FolderSidebarStrip from "../components/workspace/FolderSidebarStrip.jsx";
import NoteActionMenu from "../components/workspace/NoteActionMenu.jsx";
import { createInitialWorkspaceStore } from "../lib/workspaceApi.js";

function renderWithWorkspace(ui, { initialRoute = "/notes", storeOverride = null } = {}) {
  const baseStore = storeOverride || createInitialWorkspaceStore();
  return render(
    <UserContext.Provider value={{ user: { id: "u1", name: "Kanchan", isTrial: true }, setUser: vi.fn() }}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <WorkspaceProvider initialStore={baseStore}>{ui}</WorkspaceProvider>
      </MemoryRouter>
    </UserContext.Provider>
  );
}

describe("Wave 1 — Safe Math / LaTeX Renderer", () => {
  it("parses inline $...$ and display $$...$$ segments safely without HTML injection", () => {
    const input = "Energy is $E = mc^2$ and quadratic is $$\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$";
    const tokens = tokenizeMathText(input);
    expect(tokens.some((t) => t.type === "inline-math" && t.value === "E = mc^2")).toBe(true);
    expect(tokens.some((t) => t.type === "block-math")).toBe(true);
    const parsed = parseLatexExpression("\\alpha + \\beta \\leq \\infty");
    expect(parsed.some((n) => n.value === "α")).toBe(true);
    expect(parsed.some((n) => n.value === "∞")).toBe(true);
  });

  it("renders MathText cleanly and escapes script tags as plain text", () => {
    const { container } = render(
      <MathText text={'Formula: $\\alpha^2 + \\beta^2$ <script>alert(1)</script>'} />
    );
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/α/)).toBeInTheDocument();
  });
});

describe("Wave 1 — Draft Audio Recording Recovery", () => {
  beforeEach(async () => {
    await clearAllAudioDrafts();
  });

  it("persists, lists, and deletes audio drafts cleanly", async () => {
    const blob = new Blob(["fake-audio-bytes"], { type: "audio/webm" });
    const saved = await saveAudioDraft({
      id: "draft-1",
      title: "Thermo Lecture Part 1",
      blob,
      durationSec: 42,
      mimeType: "audio/webm",
    });
    expect(saved.id).toBe("draft-1");
    const list = await listAudioDrafts();
    expect(list.length).toBe(1);
    expect(list[0].title).toBe("Thermo Lecture Part 1");

    await deleteAudioDraft("draft-1");
    const after = await listAudioDrafts();
    expect(after.length).toBe(0);
  });

  it("renders AudioDraftRecoveryPanel and surfaces saved drafts for recovery", async () => {
    const blob = new Blob(["audio-chunk"], { type: "audio/webm" });
    await saveAudioDraft({
      id: "draft-rec-1",
      title: "Organic Chem Audio Draft",
      blob,
      durationSec: 65,
      mimeType: "audio/webm",
    });
    const onSynthesize = vi.fn();
    render(<AudioDraftRecoveryPanel onSynthesize={onSynthesize} />);
    expect(await screen.findByText(/Organic Chem Audio Draft/i)).toBeInTheDocument();
    const synthBtn = screen.getByRole("button", { name: /Resume and synthesize/i });
    fireEvent.click(synthBtn);
    await waitFor(() => expect(onSynthesize).toHaveBeenCalledTimes(1));
  });
});

describe("Wave 1 — Folders, Sorting, 3-Dot Actions, Daily Note, Focused Reading & Version History", () => {
  it("renders FolderSidebarStrip and triggers folder creation", async () => {
    const onCreate = vi.fn();
    const onSelect = vi.fn();
    render(
      <FolderSidebarStrip
        folders={[{ id: "f1", name: "Physics", color: "#7c3aed", noteCount: 1 }]}
        counts={{ all: 1, unfiled: 0 }}
        selectedFolderId="all"
        onSelectFolder={onSelect}
        onCreateFolder={onCreate}
        onRenameFolder={vi.fn()}
        onDeleteFolder={vi.fn()}
      />
    );
    expect(screen.getByText("Physics")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /\+ New Folder/i }));
    const input = screen.getByPlaceholderText(/Folder name/i);
    fireEvent.change(input, { target: { value: "Algorithms" } });
    fireEvent.submit(input.closest("form"));
    await waitFor(() => expect(onCreate).toHaveBeenCalledWith({ name: "Algorithms", color: "#7c3aed" }));
  });

  it("renders NoteActionMenu with Pin, Rename, Move, Share, and Delete actions", () => {
    const onTogglePin = vi.fn();
    const onShare = vi.fn();
    render(
      <NoteActionMenu
        note={{ id: "n1", title: "SN2 Mechanisms", isPinned: false, folderId: null }}
        folders={[{ id: "f1", name: "Orgo" }]}
        onTogglePin={onTogglePin}
        onRename={vi.fn()}
        onMove={vi.fn()}
        onShare={onShare}
        onDelete={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Note actions/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Pin/i }));
    expect(onTogglePin).toHaveBeenCalledWith("n1");
  });

  it("supports Today's Note, sorting, Focused Reading mode (Esc exit), and Version History drawer in NotesStudioPage", async () => {
    const store = createInitialWorkspaceStore();
    store.notes[0].versions = [
      { title: "SN2 v1 Snapshot", summary: "Earlier revision", savedAt: "2026-12-22T10:00:00Z", reason: "edit" },
    ];

    renderWithWorkspace(
      <Routes>
        <Route path="/notes" element={<NotesStudioPage />} />
        <Route path="/notes/:id" element={<NotesStudioPage forceView="detail" />} />
      </Routes>,
      { initialRoute: "/notes", storeOverride: store }
    );

    expect(screen.getByRole("button", { name: /Today's Note/i })).toBeInTheDocument();
    const sortSelect = screen.getByLabelText(/Sort notes by/i);
    fireEvent.change(sortSelect, { target: { value: "title" } });
    expect(sortSelect.value).toBe("title");

    // Open Today's Note and verify navigation into detail studio
    fireEvent.click(screen.getByRole("button", { name: /Today's Note/i }));
    expect(await screen.findByRole("button", { name: /Focused Reading/i })).toBeInTheDocument();

    // Enter Focused Reading and exit via Escape
    fireEvent.click(screen.getByRole("button", { name: /Focused Reading/i }));
    expect(screen.getByRole("button", { name: /Exit Focused Reading/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("button", { name: /^Focused Reading$/i })).toBeInTheDocument();

    // Open Version History drawer
    fireEvent.click(screen.getByRole("button", { name: /Version History/i }));
    expect(await screen.findByRole("dialog", { name: /Note Version History/i })).toBeInTheDocument();
  });
});
