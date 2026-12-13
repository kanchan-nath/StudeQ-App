import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../App.jsx";
import LoaderProvider from "../ContextApi/LoaderProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";

function renderAppAt(route, user = { id: "u1", name: "Trial Task", isTrial: true }) {
  return render(
    <LoaderProvider>
      <UserContext.Provider value={{ user, setUser: vi.fn(), loading: false, status: "success" }}>
        <MemoryRouter initialEntries={[route]}>
          <App />
        </MemoryRouter>
      </UserContext.Provider>
    </LoaderProvider>
  );
}

describe("PDF Capture Dropzone (Capture Modal & Dashboard)", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline local fallback mode")));
  });

  it("Capture Modal shows manual title + PDF dropbox (and hides textarea) when PDF is selected", async () => {
    renderAppAt("/notes");

    const openBtn = await screen.findByRole("button", { name: /New Synthesized Note/i });
    fireEvent.click(openBtn);

    expect(await screen.findByRole("dialog", { name: /Universal Capture and Command Search/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Title for PDF module/i)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Paste lecture notes/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Drop your PDF here or click to browse/i)).toBeInTheDocument();

    // Switching to Paste reveals the PasteCaptureInput textarea and hides the PDF dropzone
    fireEvent.click(screen.getByRole("button", { name: /^Paste$/i }));
    expect(screen.getByPlaceholderText(/Paste lecture notes/i)).toBeInTheDocument();
    expect(screen.queryByText(/Drop your PDF here or click to browse/i)).not.toBeInTheDocument();
  });

  it("Capture Modal auto-fills title from dropped/selected PDF if empty, allows manual edit, and rejects non-PDF files", async () => {
    renderAppAt("/notes");

    fireEvent.click(await screen.findByRole("button", { name: /New Synthesized Note/i }));
    const fileInput = await screen.findByLabelText(/Select PDF file/i);

    // Reject non-PDF file
    const badFile = new File(["plain text"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(/Only PDF files are supported/i);

    // Accept valid PDF file and auto-fill empty title
    const pdfFile = new File(["%PDF-1.4 content"], "Organic_Chem_Ch7.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const titleInput = screen.getByPlaceholderText(/Title for PDF module/i);
    expect(titleInput).toHaveValue("Organic_Chem_Ch7");
    expect(screen.getByText("Organic_Chem_Ch7.pdf")).toBeInTheDocument();

    // User can manually edit the title
    fireEvent.change(titleInput, { target: { value: "My Custom Organic Chem Notes" } });
    expect(titleInput).toHaveValue("My Custom Organic Chem Notes");

    fireEvent.click(screen.getByRole("button", { name: /Synthesize Study Suite/i }));

    await waitFor(
      () => {
        expect(screen.getByRole("heading", { name: /My Custom Organic Chem Notes/i })).toBeInTheDocument();
      },
      { timeout: 2500 }
    );
  });

  it("Capture Modal requires a PDF file before submitting in PDF mode", async () => {
    renderAppAt("/notes");

    fireEvent.click(await screen.findByRole("button", { name: /New Synthesized Note/i }));
    fireEvent.click(screen.getByRole("button", { name: /Synthesize Study Suite/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Please drop or select a PDF file/i);
    expect(screen.getByRole("dialog", { name: /Universal Capture and Command Search/i })).toBeInTheDocument();
  });

  it("Capture Modal sends FormData with the uploaded PDF file to /api/capture/synthesize for real users", async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes("/api/capture/synthesize")) {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              note: {
                _id: "note-pdf-123",
                title: "Manual PDF Title",
                course: "General",
                summary: "Extracted from PDF",
                cues: ["Cue 1?"],
                sections: [{ heading: "Section 1", body: "PDF body" }],
                keyTakeaway: "Key takeaway",
                mindMap: { center: "Manual PDF Title", nodes: [] },
              },
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ data: [] }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAppAt("/notes", { id: "real-1", name: "Kanchan", isTrial: false });

    const createFirstBtn = await screen.findByRole("button", { name: /Create Your First Note/i });
    fireEvent.click(createFirstBtn);

    const fileInput = await screen.findByLabelText(/Select PDF file/i);
    const pdfFile = new File(["%PDF-1.4 lecture"], "Lecture1.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const titleInput = screen.getByPlaceholderText(/Title for PDF module/i);
    fireEvent.change(titleInput, { target: { value: "Manual PDF Title" } });

    fireEvent.click(screen.getByRole("button", { name: /Synthesize Study Suite/i }));

    await waitFor(() => {
      const synthCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/capture/synthesize"));
      expect(synthCall).toBeDefined();
      const [, opts] = synthCall;
      expect(opts.body).toBeInstanceOf(FormData);
      expect(opts.body.get("sourceType")).toBe("PDF");
      expect(opts.body.get("title")).toBe("Manual PDF Title");
      expect(opts.body.get("file")).toBeInstanceOf(File);
    });
  });

  it("Capture Modal handles 202 Accepted queued PDF pipeline, shows real stages, and minimizes to background pill", async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes("/api/capture/synthesize")) {
        return {
          ok: true,
          status: 202,
          json: async () => ({
            data: {
              jobId: "job-pdf-202",
              status: "queued",
              sourceType: "PDF",
              title: "Queued PDF Notes",
              course: "General",
            },
          }),
        };
      }
      if (String(url).includes("/api/notifications")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              notifications: [
                {
                  _id: "notif-1",
                  type: "synthesis_completed",
                  title: "Study Suite Ready: Previous PDF",
                  message: "Your PDF has been synthesized into Cornell Notes.",
                  link: "/notes/prev-1",
                  read: false,
                },
              ],
              unreadCount: 1,
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ data: [] }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    renderAppAt("/notes", { id: "real-2", name: "Kanchan", isTrial: false });

    const createFirstBtn = await screen.findByRole("button", { name: /Create Your First Note/i });
    fireEvent.click(createFirstBtn);

    const fileInput = await screen.findByLabelText(/Select PDF file/i);
    const pdfFile = new File(["%PDF-1.4 lecture"], "Queued_Lecture.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    fireEvent.click(screen.getByRole("button", { name: /Synthesize Study Suite/i }));

    expect(await screen.findByText(/1\. Validating PDF Signature & Structure/i)).toBeInTheDocument();
    expect(screen.getByText(/Queued for PDF synthesis pipeline/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Run in Background & Notify Me/i }));
    expect(await screen.findByText(/Synthesizing Queued PDF Notes/i)).toBeInTheDocument();

    const bellBtn = screen.getByRole("button", { name: /^Notifications$/i });
    fireEvent.click(bellBtn);
    expect(await screen.findByText(/Study Suite Ready: Previous PDF/i)).toBeInTheDocument();
  });

  it("Dashboard quick-synthesize card shows title + PDF dropzone when PDF is active and switches to textarea for Topic", async () => {
    renderAppAt("/dashboard");

    expect(await screen.findByText(/What are we mastering today/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Title for PDF module/i)).toBeInTheDocument();
    expect(screen.getByText(/Drop your PDF here or click to browse/i)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Drop your syllabus/i)).not.toBeInTheDocument();

    const fileInput = screen.getByLabelText(/Select PDF file/i);
    const pdfFile = new File(["%PDF-1.4 syllabus"], "Quantum_Ch4.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const titleInput = screen.getByPlaceholderText(/Title for PDF module/i);
    expect(titleInput).toHaveValue("Quantum_Ch4");

    fireEvent.click(screen.getByRole("button", { name: /^Synthesize$/i }));

    await waitFor(
      () => {
        expect(screen.getByRole("heading", { name: /Quantum_Ch4/i })).toBeInTheDocument();
      },
      { timeout: 2500 }
    );
  });
});
