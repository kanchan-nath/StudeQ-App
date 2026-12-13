import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import UserContext from "../ContextApi/UserContext.js";
import WorkspaceProvider from "../ContextApi/WorkspaceProvider.jsx";
import RagNotebookPage from "../pages/workspace/RagNotebookPage.jsx";
import { createInitialWorkspaceStore } from "../lib/workspaceApi.js";

function renderRag(initialRoute = "/rag", customStore = null) {
  const store = customStore || createInitialWorkspaceStore();
  return render(
    <UserContext.Provider value={{ user: { id: 1, name: "Trial", isTrial: true } }}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <WorkspaceProvider initialStore={store}>
          <Routes>
            <Route path="/rag" element={<RagNotebookPage />} />
            <Route path="/rag/:id" element={<RagNotebookPage forceMode="detail" />} />
            <Route path="/podcasts" element={<RagNotebookPage forceMode="podcast" />} />
            <Route path="/podcasts/:id" element={<RagNotebookPage forceMode="podcast" />} />
          </Routes>
        </WorkspaceProvider>
      </MemoryRouter>
    </UserContext.Provider>
  );
}

describe("RAG Notebook — 6-Source Hub, 3-Pane Split Studio, Strict Grounding & Notebook Studio", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders all 6 source tabs on Hub and validates PDF selection (rejects non-PDF, accepts valid PDF & auto-fills title)", async () => {
    renderRag("/rag");

    expect(screen.getByText(/Strict Grounded-Only Mode/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^PDF$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Photo OCR/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^YouTube$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Audio$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Paste Text/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /StudeQ Note/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /^PDF$/i }));
    const fileInput = document.getElementById("rag-hub-pdf-input");
    expect(fileInput).toBeTruthy();

    // Reject non-PDF file
    const badFile = new File(["plain text"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByText(/Only PDF files are supported/i)).toBeTruthy();

    // Accept valid PDF and auto-populate title
    const validPdf = new File(["%PDF-1.4 sample"], "Quantum_Mechanics_Ch2.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(fileInput, { target: { files: [validPdf] } });
    await waitFor(() => {
      expect(screen.getByText(/Quantum_Mechanics_Ch2\.pdf/i)).toBeTruthy();
    });
    const titleInput = screen.getByPlaceholderText(/Document title/i);
    expect(titleInput.value).toBe("Quantum_Mechanics_Ch2");
  });

  it("creates a new notebook from Paste Text and opens the 3-Pane Split Studio cleanly", async () => {
    renderRag("/rag");

    const titleInput = screen.getByPlaceholderText(/Document title/i);
    fireEvent.change(titleInput, { target: { value: "Cellular Respiration Notes" } });

    const pasteArea = screen.getByPlaceholderText(/Paste lecture notes/i);
    fireEvent.change(pasteArea, {
      target: {
        value:
          "Glycolysis converts glucose into pyruvate in the cytoplasm, yielding 2 net ATP and 2 NADH molecules.",
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /Index Source for Cited RAG/i }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Cellular Respiration Notes/i })).toBeTruthy();
      expect(screen.getByText(/1 \/ 1 sources active/i)).toBeTruthy();
    });
    expect(screen.getAllByText(/Strict Grounded-Only/i).length).toBeGreaterThan(0);
  });

  it("supports multi-source management: adding a 2nd source, Deselect All zero-source lock, Select All, and removing a source", async () => {
    const store = createInitialWorkspaceStore();
    const docId = store.ragDocs[0].id;
    renderRag(`/rag/${docId}`, store);

    expect(screen.getByText(/1 \/ 1 sources active/i)).toBeTruthy();

    // Add a 2nd source via inline Add drawer
    fireEvent.click(screen.getByRole("button", { name: /^Add$/i }));
    fireEvent.change(screen.getByPlaceholderText(/Source title \(optional\)/i), {
      target: { value: "Enzyme Kinetics Supplement" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Paste additional notes or excerpt/i), {
      target: {
        value:
          "Michaelis-Menten kinetics defines Km as the substrate concentration at half Vmax.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add Source/i }));

    await waitFor(() => {
      expect(screen.getByText(/2 \/ 2 sources active/i)).toBeTruthy();
      expect(screen.getByText(/Enzyme Kinetics Supplement/i)).toBeTruthy();
    });

    // Deselect All triggers zero-selected-sources alert & disables Send
    fireEvent.click(screen.getByRole("button", { name: /Deselect All/i }));

    await waitFor(() => {
      expect(screen.getByText(/0 \/ 2 sources active/i)).toBeTruthy();
      expect(screen.getByRole("alert")).toBeTruthy();
    });
    const sendBtn = screen.getByLabelText(/Send RAG query/i);
    expect(sendBtn.disabled).toBe(true);

    // Re-select all sources
    fireEvent.click(screen.getByRole("button", { name: /Select All/i }));
    await waitFor(() => {
      expect(screen.getByText(/2 \/ 2 sources active/i)).toBeTruthy();
      expect(sendBtn.disabled).toBe(false);
    });

    // Remove the 2nd source
    fireEvent.click(screen.getByLabelText(/Remove source Enzyme Kinetics Supplement/i));
    await waitFor(() => {
      expect(screen.getByText(/1 \/ 1 sources active/i)).toBeTruthy();
      expect(screen.queryByText(/Enzyme Kinetics Supplement/i)).toBeNull();
    });
  });

  it("enforces Strict Grounded-Only Q&A: cites matching pages, refuses off-topic queries, and displays deleted-source snapshot safely", async () => {
    const store = createInitialWorkspaceStore();
    const doc = store.ragDocs[0];
    // Add a historical message citing a source that was later removed
    doc.messages.push({
      id: "msg-deleted-src",
      role: "assistant",
      text: "Historical insight from an archived handout.",
      citations: [4],
      citationDetails: [
        {
          citationNum: 1,
          sourceId: "src-removed-999",
          sourceTitle: "Deleted Lab Handout.pdf",
          pageNumber: 4,
          snippet: "Archived excerpt preserved even after source removal.",
        },
      ],
      grounded: true,
    });

    renderRag(`/rag/${doc.id}`, store);

    // Clicking existing citation pill [p. 19] updates Source Inspector
    const p19Btn = screen.getAllByRole("button", { name: /\[p\. 19\]/i })[0];
    fireEvent.click(p19Btn);
    expect(screen.getByText(/Viewing Cited Page \[p\. 19\]/i)).toBeTruthy();

    // Clicking citation from removed source renders snapshot + "Source removed" badge with zero crash
    const p4Btn = screen.getByRole("button", { name: /\[p\. 4\]/i });
    fireEvent.click(p4Btn);
    expect(screen.getByText(/Source removed/i)).toBeTruthy();
    expect(screen.getByText(/Archived excerpt preserved even after source removal\./i)).toBeTruthy();

    // Ask an off-topic question -> Strict Grounded-Only refusal
    const input = screen.getByPlaceholderText(/Ask a question grounded strictly/i);
    fireEvent.change(input, { target: { value: "Who won the 1998 FIFA World Cup?" } });
    fireEvent.click(screen.getByLabelText(/Send RAG query/i));

    await waitFor(() => {
      expect(screen.getByText(/Outside Selected Sources/i)).toBeTruthy();
      expect(screen.getByText(/Not found in your selected sources/i)).toBeTruthy();
    });
  });

  it("generates Notebook Studio artifacts inside the notebook first, then promotes them via Save to Workspace", async () => {
    const store = createInitialWorkspaceStore();
    const docId = store.ragDocs[0].id;
    renderRag(`/rag/${docId}`, store);

    // Switch right pane to Notebook Studio
    fireEvent.click(screen.getByRole("button", { name: /Notebook Studio/i }));

    // Generate Study Guide
    fireEvent.click(screen.getByRole("button", { name: /Study Guide/i }));
    await waitFor(() => {
      expect(screen.getByText(/Study Guide —/i)).toBeTruthy();
    });
    expect(screen.getAllByRole("button", { name: /Save to Workspace/i }).length).toBe(1);

    // Generate Flashcard Deck
    fireEvent.click(screen.getByRole("button", { name: /Flashcard Deck/i }));
    await waitFor(() => {
      expect(screen.getByText(/Flashcard Deck Draft —/i)).toBeTruthy();
    });
    expect(screen.getAllByRole("button", { name: /Save to Workspace/i }).length).toBe(2);

    // Manually promote first artifact to Workspace
    const saveBtns = screen.getAllByRole("button", { name: /Save to Workspace/i });
    fireEvent.click(saveBtns[0]);

    await waitFor(() => {
      expect(screen.getByText(/Saved to Workspace →/i)).toBeTruthy();
    });
  });

  it("supports pinning an insight to Notes, inline renaming, clearing chat, and Hub <-> Split Studio <-> Podcast transitions without hook crashes", async () => {
    renderRag("/rag");

    // Hub -> Split Studio
    const openBtns = screen.getAllByRole("button", { name: /Open Split Studio/i });
    fireEvent.click(openBtns[0]);
    await waitFor(() => {
      expect(screen.getByLabelText(/Rename notebook/i)).toBeTruthy();
    });

    // Inline Rename
    fireEvent.click(screen.getByLabelText(/Rename notebook/i));
    const titleEdit = screen.getByLabelText(/Edit notebook title/i);
    fireEvent.change(titleEdit, { target: { value: "Organic Chem Master Notebook" } });
    fireEvent.click(screen.getByLabelText(/Save notebook title/i));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /Organic Chem Master Notebook/i })).toBeTruthy();
    });

    // Pin an assistant message to Notes
    const pinBtns = screen.getAllByRole("button", { name: /Pin to Notes/i });
    fireEvent.click(pinBtns[0]);
    await waitFor(() => {
      expect(screen.getByText(/Pinned to Notes/i)).toBeTruthy();
    });

    // Clear Chat
    fireEvent.click(screen.getByRole("button", { name: /Clear Chat/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Pinned to Notes/i)).toBeNull();
    });

    // Split Studio -> Podcast Studio -> Hub (tests React hooks order across all 3 views)
    fireEvent.click(screen.getByRole("button", { name: /Audio Overview/i }));
    await waitFor(() => {
      expect(screen.getByText(/DUAL-HOST AI PODCAST STUDIO/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByText(/View Grounded PDFs/i));
    await waitFor(() => {
      expect(screen.getByText(/Create Grounded Notebook/i)).toBeTruthy();
    });
  });
});
