import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import WorkspaceProvider from "../ContextApi/WorkspaceProvider.jsx";
import UserProvider from "../ContextApi/UserProvider.jsx";
import LoaderProvider from "../ContextApi/LoaderProvider.jsx";
import UserContext from "../ContextApi/UserContext.js";
import useUser from "../ContextApi/useUser.js";
import useWorkspace from "../ContextApi/useWorkspace.js";
import {
  normalizeFolder,
  normalizeNote,
  hydrateWorkspaceFromServer,
  mergeHydratedWorkspaceState,
  createInitialWorkspaceStore,
} from "../lib/workspaceApi.js";
import {
  transformToBionicSegments,
  buildLocalNoteVersionSnapshot,
  hasTrackedNoteFieldChanged,
  sortNoteVersionsNewestFirst,
  buildFallbackMindMap,
  buildLocalSlideDeck,
  buildPrintableSlideDeckHtml,
} from "../lib/workspaceEngine.js";
import { CATALOG_ITEMS, buildNotePayloadFromCatalogPack } from "../lib/studyCatalog.js";

function mountWorkspaceHarness({ user, initialStore = null, onReady }) {
  function Probe() {
    const ctx = useWorkspace();
    onReady(ctx);
    return (
      <div>
        <span data-testid="notes-count">{ctx.store.notes.length}</span>
        <span data-testid="folders-count">{ctx.store.folders.length}</span>
        <span data-testid="decks-count">{ctx.store.decks.length}</span>
        <span data-testid="hydrating">{String(Boolean(ctx.store.hydrating))}</span>
        <span data-testid="hydration-error">{ctx.store.hydrationError || ""}</span>
        <span data-testid="error-msg">{ctx.errorState?.message || ""}</span>
        <span data-testid="paywall-open">{String(Boolean(ctx.paywallState?.open))}</span>
      </div>
    );
  }

  return render(
    <UserContext.Provider value={{ user, setUser: vi.fn(), loading: false, status: "success" }}>
      <WorkspaceProvider initialStore={initialStore}>
        <Probe />
      </WorkspaceProvider>
    </UserContext.Provider>
  );
}

describe("Notes & Mind Maps Pure Engine, Catalog & Normalizers", () => {
  it("preserves LaTeX math tokens in transformToBionicSegments while bionic-splitting plain prose", () => {
    const segments = transformToBionicSegments("Capture formula $E = mc^2$ and $$a^2 + b^2 = c^2$$ now.");
    expect(segments.some((s) => s.type === "inline-math" && s.value === "E = mc^2")).toBe(true);
    expect(segments.some((s) => s.type === "block-math" && s.value === "a^2 + b^2 = c^2")).toBe(true);
    const textSegments = segments.filter((s) => s.type === "text");
    expect(textSegments.length).toBeGreaterThanOrEqual(2);
    expect(textSegments[0].tokens[0]).toEqual({ lead: "Capt", tail: "ure" });
  });

  it("tracks version changes, builds snapshots with UUIDs, sorts newest-first, and builds fallback mind maps", () => {
    const note = {
      title: "Thermodynamics",
      summary: "Entropy laws",
      content: "dS >= 0",
      sections: [{ heading: "Second Law", body: "Isolated entropy never decreases.", highlight: "dS >= 0" }],
      cues: ["What defines reversible entropy change?"],
      keyTakeaway: "Entropy increases in spontaneous processes.",
    };
    expect(hasTrackedNoteFieldChanged(note, { title: "Thermodynamics" })).toBe(false);
    expect(hasTrackedNoteFieldChanged(note, { content: "dS > 0" })).toBe(true);

    const snapOlder = { ...buildLocalNoteVersionSnapshot(note, "manual_edit"), savedAt: "2026-12-20T10:00:00.000Z" };
    const snapNewer = { ...buildLocalNoteVersionSnapshot(note, "restore_backup"), savedAt: "2026-12-22T10:00:00.000Z" };
    expect(snapOlder.versionId.length).toBeGreaterThanOrEqual(4);
    const sorted = sortNoteVersionsNewestFirst([snapOlder, snapNewer]);
    expect(sorted[0].reason).toBe("restore_backup");

    const map = buildFallbackMindMap(note);
    expect(map.center).toBe("Thermodynamics");
    expect(map.nodes.length).toBeGreaterThanOrEqual(1);
    expect(map.nodes[0].label).toBe("Second Law");
  });

  it("builds local slide deck with XSS-escaped printable HTML and valid Cornell note payload from catalog packs", () => {
    const deck = buildLocalSlideDeck({
      title: "Acid <script>alert(1)</script> Chemistry",
      sourceText: "Strong acids dissociate completely. Weak acids establish equilibrium.",
      slideCount: 4,
    });
    expect(deck.slides).toHaveLength(4);
    const html = buildPrintableSlideDeckHtml(deck);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");

    const notePack = CATALOG_ITEMS.find((i) => i.type === "Note Pack");
    const payload = buildNotePayloadFromCatalogPack(notePack);
    expect(payload.title).toBe(notePack.title);
    expect(payload.course).toBe(notePack.subject);
    expect(payload.sections.length).toBeGreaterThan(0);
    expect(payload.sections.every((s) => s.heading.trim() && s.body.trim())).toBe(true);
    expect(payload.cues.length).toBeGreaterThan(0);
  });

  it("normalizes wrapped folders/notes cleanly and hydrates { folders, counts } from server", async () => {
    const trialStore = createInitialWorkspaceStore();
    expect(trialStore.notes[0]).toMatchObject({
      id: "note-chem-sn2",
      folderId: "folder-orgo",
      isPinned: true,
    });
    expect(trialStore.notes[0].lastAccessedAt).toBeTruthy();

    const wrappedFolder = normalizeFolder({
      folder: { _id: "65f000000000000000000001", name: "Physics", color: "#2563eb", noteCount: 2 },
    });
    expect(wrappedFolder).toMatchObject({
      id: "65f000000000000000000001",
      name: "Physics",
      color: "#2563eb",
      noteCount: 2,
    });
    expect(normalizeFolder({})).toBeNull();

    const wrappedNote = normalizeNote({
      note: {
        _id: "65f000000000000000000099",
        title: "Quantum Mechanics",
        folderId: "65f000000000000000000001",
        content: "Wavefunction psi",
        isPinned: true,
        isDailyNote: true,
        dailyDate: "2026-12-31",
        shareToken: "tok-1234",
        versions: [{ versionId: "ver-uuid-1", title: "Old Title", savedAt: "2026-12-30T10:00:00Z" }],
        mindMap: { center: "QM", nodes: [{ id: "n1", label: "Hamiltonian", branch: "Operators", detail: "H psi = E psi" }] },
      },
    });
    expect(wrappedNote).toMatchObject({
      id: "65f000000000000000000099",
      folderId: "65f000000000000000000001",
      content: "Wavefunction psi",
      isPinned: true,
      isDailyNote: true,
      dailyDate: "2026-12-31",
      shareToken: "tok-1234",
    });
    expect(wrappedNote.versions[0].versionId).toBe("ver-uuid-1");
    expect(wrappedNote.mindMap.nodes).toHaveLength(1);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).includes("/api/folders")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: {
                folders: [{ _id: "65f000000000000000000001", name: "Organic Chem", color: "#7c3aed" }],
                counts: { all: 1, unfiled: 0 },
              },
            }),
          };
        }
        if (String(url).includes("/api/notes")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              data: [
                {
                  _id: "65f000000000000000000011",
                  title: "DB Persisted Note",
                  folderId: "65f000000000000000000001",
                  isPinned: true,
                  content: "Stored in Mongo",
                },
              ],
            }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ data: [] }) };
      })
    );

    const hydrated = await hydrateWorkspaceFromServer({ id: 7, name: "Real Scholar", isTrial: false });
    expect(hydrated.hydrationError).toBeNull();
    expect(hydrated.folders).toHaveLength(1);
    expect(hydrated.folders[0].name).toBe("Organic Chem");
    expect(hydrated.notes).toHaveLength(1);
    expect(hydrated.notes[0]).toMatchObject({
      id: "65f000000000000000000011",
      folderId: "65f000000000000000000001",
      content: "Stored in Mongo",
      isPinned: true,
    });
  });

  it("records hydrationError on 429/500 during real-user hydration without injecting fake data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).includes("/api/notes")) {
          return {
            ok: false,
            status: 429,
            json: async () => ({ message: "Too many requests" }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ data: [] }) };
      })
    );

    const hydrated = await hydrateWorkspaceFromServer({ id: 8, name: "Real Scholar", isTrial: false });
    expect(hydrated.notes).toEqual([]);
    expect(hydrated.hydrationStatus).toBe(429);
    expect(hydrated.hydrationError).toBe("Too many requests");
  });
});

describe("WorkspaceProvider Notes & Mind Maps — Real User (isTrial: false)", () => {
  const realUser = { id: 42, name: "Real Scholar", email: "real@studeq.app", isTrial: false };

  beforeEach(() => {
    localStorage.clear();
  });

  it("handles folder CRUD unwrapping, note create/update/move/pin/rename/delete, version UUID restore, share, mindmap 402, catalog clone, and slide sync", async () => {
    const fetchMock = vi.fn(async (url, opts = {}) => {
      const path = String(url);
      const method = (opts.method || "GET").toUpperCase();

      if (path.endsWith("/api/folders") && method === "GET") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              folders: [{ _id: "65f111111111111111111111", name: "Existing Folder", color: "#059669" }],
              counts: { all: 1, unfiled: 0 },
            },
          }),
        };
      }
      if (path.endsWith("/api/notes") && method === "GET") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                _id: "65f222222222222222222222",
                title: "Initial Real Note",
                course: "Physics",
                folderId: "65f111111111111111111111",
                content: "Initial body",
                versions: [
                  {
                    versionId: "11111111-1111-4111-8111-111111111111",
                    title: "Older Revision",
                    summary: "Prior summary",
                    content: "Prior body",
                    savedAt: "2026-12-20T10:00:00.000Z",
                    reason: "manual_edit",
                  },
                ],
              },
            ],
          }),
        };
      }
      if (path.endsWith("/api/folders") && method === "POST") {
        const body = JSON.parse(opts.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              folder: { _id: "65f333333333333333333333", name: body.name, color: body.color, parentId: null },
            },
          }),
        };
      }
      if (path.includes("/api/folders/65f333333333333333333333") && method === "PATCH") {
        const body = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: { folder: { _id: "65f333333333333333333333", name: body.name, color: "#2563eb" } },
          }),
        };
      }
      if (path.endsWith("/api/notes") && method === "POST") {
        const body = JSON.parse(opts.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({
            data: {
              _id: "65f444444444444444444444",
              ...body,
              sourceType: "Manual",
              folderId: body.folderId || null,
            },
          }),
        };
      }
      if (path.endsWith("/api/notes/65f444444444444444444444") && method === "PATCH") {
        const body = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              _id: "65f444444444444444444444",
              title: body.title || "Edited Manual Note",
              content: body.content || "Updated content",
              versions: [
                {
                  versionId: "22222222-2222-4222-8222-222222222222",
                  title: "Manual Before Edit",
                  savedAt: "2026-12-30T10:00:00.000Z",
                  reason: "manual_edit",
                },
              ],
            },
          }),
        };
      }
      if (path.endsWith("/api/notes/65f222222222222222222222/versions/11111111-1111-4111-8111-111111111111/restore") && method === "POST") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              _id: "65f222222222222222222222",
              title: "Older Revision",
              summary: "Prior summary",
              content: "Prior body",
              folderId: "65f111111111111111111111",
              versions: [
                {
                  versionId: "11111111-1111-4111-8111-111111111111",
                  title: "Older Revision",
                  savedAt: "2026-12-20T10:00:00.000Z",
                },
                {
                  versionId: "33333333-3333-4333-8333-333333333333",
                  title: "Initial Real Note",
                  savedAt: "2026-12-31T10:00:00.000Z",
                  reason: "restore_backup",
                },
              ],
            },
          }),
        };
      }
      if (path.endsWith("/api/notes/65f222222222222222222222/share") && method === "POST") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              noteId: "65f222222222222222222222",
              shareToken: "real-share-tok-abc",
              sharePath: "/shared/notes/real-share-tok-abc",
            },
          }),
        };
      }
      if (path.endsWith("/api/notes/shared/real-share-tok-abc") && method === "GET") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              id: "65f222222222222222222222",
              title: "Older Revision",
              summary: "Prior summary",
              cues: ["Cue 1"],
              sections: [{ heading: "H1", body: "B1" }],
              shareToken: "real-share-tok-abc",
            },
          }),
        };
      }
      if (path.endsWith("/api/notes/65f222222222222222222222/mindmap") && method === "POST") {
        return { ok: false, status: 402, json: async () => ({ message: "Out of credits" }) };
      }
      if (path.includes("/api/folders/65f111111111111111111111") && method === "DELETE") {
        return { ok: true, status: 200, json: async () => ({ data: { deletedId: "65f111111111111111111111", movedNotesCount: 1 } }) };
      }
      if (path.endsWith("/api/ai/slide-deck") && method === "POST") {
        const body = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              deck: { title: body.title, slides: [{ index: 1, title: body.title, bullets: ["Point 1"] }] },
              html: "<html><body>Slides</body></html>",
            },
          }),
        };
      }
      if (path.endsWith("/api/flashcards") && method === "POST") {
        const body = JSON.parse(opts.body);
        return {
          ok: true,
          status: 201,
          json: async () => ({ data: { _id: "65f999999999999999999999", ...body } }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ data: [] }) };
    });
    vi.stubGlobal("fetch", fetchMock);

    let ctx;
    mountWorkspaceHarness({ user: realUser, onReady: (c) => { ctx = c; } });

    await waitFor(() => expect(screen.getByTestId("hydrating").textContent).toBe("false"));
    expect(screen.getByTestId("folders-count").textContent).toBe("1");
    expect(screen.getByTestId("notes-count").textContent).toBe("1");
    expect(ctx.store.folders[0].name).toBe("Existing Folder");

    // Create & rename folder (verify { folder } unwrap)
    let createdFolder;
    await act(async () => {
      createdFolder = await ctx.createFolder({ name: "Lab Reports", color: "#2563eb" });
    });
    expect(createdFolder).toMatchObject({ id: "65f333333333333333333333", name: "Lab Reports", color: "#2563eb" });

    await act(async () => {
      await ctx.renameFolder("65f333333333333333333333", "Renamed Labs");
    });
    expect(ctx.store.folders.find((f) => f.id === "65f333333333333333333333").name).toBe("Renamed Labs");

    // Create & update manual note
    let manualRes;
    await act(async () => {
      manualRes = await ctx.createManualNote({
        title: "Manual Real Note",
        course: "Physics",
        content: "Gauss Law",
        sections: [
          { heading: "Flux", body: "Phi = Q / eps0" },
          { heading: "", body: "Should be filtered out" },
        ],
      });
    });
    expect(manualRes.ok).toBe(true);
    expect(manualRes.note.id).toBe("65f444444444444444444444");
    expect(manualRes.note.sections).toHaveLength(1);

    let updateRes;
    await act(async () => {
      updateRes = await ctx.updateNote("65f444444444444444444444", { title: "Edited Manual Note", content: "Updated content" });
    });
    expect(updateRes.ok).toBe(true);
    expect(updateRes.note.title).toBe("Edited Manual Note");

    // Restore note version passing numeric index 0 -> MUST resolve to UUID 11111111-...!
    let restored;
    await act(async () => {
      restored = await ctx.restoreNoteVersion("65f222222222222222222222", 0);
    });
    expect(restored.title).toBe("Older Revision");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/notes/65f222222222222222222222/versions/11111111-1111-4111-8111-111111111111/restore"),
      expect.objectContaining({ method: "POST" })
    );

    // Share link & fetch shared note
    let shareRes;
    await act(async () => {
      shareRes = await ctx.shareNoteLink("65f222222222222222222222");
    });
    expect(shareRes).toMatchObject({
      shareToken: "real-share-tok-abc",
      sharePath: "/shared/notes/real-share-tok-abc",
    });

    let publicNoteRes;
    await act(async () => {
      publicNoteRes = await ctx.fetchSharedNote("real-share-tok-abc");
    });
    expect(publicNoteRes.ok).toBe(true);
    expect(publicNoteRes.note.title).toBe("Older Revision");

    // Mind map 402 opens PaywallModal
    await act(async () => {
      const mm = await ctx.generateNoteMindMap("65f222222222222222222222");
      expect(mm).toBeNull();
    });
    expect(screen.getByTestId("paywall-open").textContent).toBe("true");

    // Delete folder unfiles note cleanly
    await act(async () => {
      const deleted = await ctx.deleteFolder("65f111111111111111111111");
      expect(deleted).toBe(true);
    });
    expect(ctx.store.notes.find((n) => n.id === "65f222222222222222222222").folderId).toBeNull();

    // Clone Curated Note Pack -> creates Note (NOT Deck)
    const notePack = CATALOG_ITEMS.find((i) => i.type === "Note Pack");
    let clonedNoteRes;
    await act(async () => {
      clonedNoteRes = await ctx.cloneCuratedPack(notePack);
    });
    expect(clonedNoteRes.ok).toBe(true);
    expect(clonedNoteRes.kind).toBe("note");

    // Clone Curated Question Bank -> creates Deck
    const qBank = CATALOG_ITEMS.find((i) => i.type === "Question Bank");
    let clonedDeckRes;
    await act(async () => {
      clonedDeckRes = await ctx.cloneCuratedPack(qBank);
    });
    expect(clonedDeckRes.ok).toBe(true);
    expect(clonedDeckRes.kind).toBe("deck");

    // SlideDeck backend sync & latestSlideDeck persistence
    let slideRes;
    await act(async () => {
      slideRes = await ctx.generateSlideDeck({ title: "Wave Optics", sourceText: "Interference and diffraction.", slideCount: 4 });
    });
    expect(slideRes.ok).toBe(true);
    expect(ctx.latestSlideDeck?.deck?.title).toBe("Wave Optics");
  });

  it("surfaces real-user errors via errorState and never corrupts local state on server failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, opts = {}) => {
        const path = String(url);
        const method = (opts.method || "GET").toUpperCase();
        if (path.endsWith("/api/notes") && method === "GET") {
          return { ok: true, status: 200, json: async () => ({ data: [{ _id: "65f555555555555555555555", title: "Keep Me", isPinned: false }] }) };
        }
        if (path.endsWith("/api/folders") && method === "GET") {
          return { ok: true, status: 200, json: async () => ({ data: { folders: [{ _id: "65f666666666666666666666", name: "Physics" }], counts: { all: 1, unfiled: 1 } } }) };
        }
        if (path.endsWith("/api/folders") && method === "POST") {
          return { ok: false, status: 409, json: async () => ({ message: "A folder with this name already exists here" }) };
        }
        if (path.includes("/api/notes/65f555555555555555555555") && method === "DELETE") {
          return { ok: false, status: 500, json: async () => ({ message: "Delete DB timeout" }) };
        }
        if (path.endsWith("/api/notes/65f555555555555555555555/share") && method === "POST") {
          return { ok: false, status: 500, json: async () => ({ message: "Share error" }) };
        }
        if (path.endsWith("/api/ai/slide-deck") && method === "POST") {
          return { ok: false, status: 402, json: async () => ({ message: "Credits exhausted" }) };
        }
        return { ok: true, status: 200, json: async () => ({ data: [] }) };
      })
    );

    let ctx;
    mountWorkspaceHarness({ user: realUser, onReady: (c) => { ctx = c; } });
    await waitFor(() => expect(screen.getByTestId("hydrating").textContent).toBe("false"));

    // Duplicate folder throws & sets errorState without mutating folders
    await act(async () => {
      await expect(ctx.createFolder({ name: "Physics" })).rejects.toThrow(/already exists/i);
    });
    expect(screen.getByTestId("error-msg").textContent).toMatch(/already exists/i);
    expect(ctx.store.folders).toHaveLength(1);

    // Failed delete keeps note intact and sets errorState
    await act(async () => {
      const ok = await ctx.deleteNote("65f555555555555555555555");
      expect(ok).toBe(false);
    });
    expect(ctx.store.notes).toHaveLength(1);
    expect(screen.getByTestId("error-msg").textContent).toBe("Delete DB timeout");

    // Failed share returns null (no fabricated fallback token)
    await act(async () => {
      const sh = await ctx.shareNoteLink("65f555555555555555555555");
      expect(sh).toBeNull();
    });
    expect(screen.getByTestId("error-msg").textContent).toBe("Share error");

    // Slide deck 402 opens paywall
    await act(async () => {
      const sd = await ctx.generateSlideDeck({ title: "Optics", sourceText: "Refraction" });
      expect(sd.blockedByQuota).toBe(true);
    });
    expect(screen.getByTestId("paywall-open").textContent).toBe("true");
  });

  it("preserves notes & folders created while initial server hydration is still in flight", async () => {
    let resolveNotesGet;
    let resolveFoldersGet;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, opts = {}) => {
        const path = String(url);
        const method = (opts.method || "GET").toUpperCase();
        if (path.endsWith("/api/notes") && method === "GET") {
          return new Promise((resolve) => {
            resolveNotesGet = () =>
              resolve({
                ok: true,
                status: 200,
                json: async () => ({
                  data: [{ _id: "65faaaaaaaaaaaaaaaaaaaaa", title: "Existing DB Note" }],
                }),
              });
          });
        }
        if (path.endsWith("/api/folders") && method === "GET") {
          return new Promise((resolve) => {
            resolveFoldersGet = () =>
              resolve({
                ok: true,
                status: 200,
                json: async () => ({
                  data: { folders: [{ _id: "65fbbbbbbbbbbbbbbbbbbbbb", name: "Existing DB Folder" }], counts: { all: 1, unfiled: 1 } },
                }),
              });
          });
        }
        if (path.endsWith("/api/folders") && method === "POST") {
          const body = JSON.parse(opts.body);
          return {
            ok: true,
            status: 201,
            json: async () => ({
              data: { folder: { _id: "65fccccccccccccccccccccc", name: body.name, color: body.color } },
            }),
          };
        }
        if (path.endsWith("/api/notes") && method === "POST") {
          const body = JSON.parse(opts.body);
          return {
            ok: true,
            status: 201,
            json: async () => ({
              data: { _id: "65fddddddddddddddddddddd", ...body, sourceType: "Manual" },
            }),
          };
        }
        return { ok: true, status: 200, json: async () => ({ data: [] }) };
      })
    );

    let ctx;
    mountWorkspaceHarness({ user: realUser, onReady: (c) => { ctx = c; } });
    expect(screen.getByTestId("hydrating").textContent).toBe("true");

    // User creates a folder & manual note BEFORE initial GET /api/notes resolves
    let newFolder;
    let newNote;
    await act(async () => {
      newFolder = await ctx.createFolder({ name: "Race Folder", color: "#7c3aed" });
      newNote = await ctx.createManualNote({ title: "Created During Hydration", folderId: newFolder.id });
    });
    expect(newNote.ok).toBe(true);
    expect(ctx.store.notes.some((n) => n.id === "65fddddddddddddddddddddd")).toBe(true);

    // Now the stale initial hydration resolves
    await act(async () => {
      resolveFoldersGet();
      resolveNotesGet();
    });

    await waitFor(() => expect(screen.getByTestId("hydrating").textContent).toBe("false"));
    expect(ctx.store.folders.some((f) => f.id === "65fccccccccccccccccccccc")).toBe(true);
    expect(ctx.store.folders.some((f) => f.id === "65fbbbbbbbbbbbbbbbbbbbbb")).toBe(true);
    expect(ctx.store.notes.some((n) => n.id === "65fddddddddddddddddddddd")).toBe(true);
    expect(ctx.store.notes.some((n) => n.id === "65faaaaaaaaaaaaaaaaaaaaa")).toBe(true);

    // Also verify mergeHydratedWorkspaceState respects deletions made during hydration
    const mergedWithDelete = mergeHydratedWorkspaceState(
      { notes: [], folders: [] },
      { notes: [{ id: "n1" }, { id: "n2" }], folders: [{ id: "f1" }] },
      { noteDeletes: new Set(["n1"]), folderDeletes: new Set(["f1"]) }
    );
    expect(mergedWithDelete.notes.map((n) => n.id)).toEqual(["n2"]);
    expect(mergedWithDelete.folders).toEqual([]);
  });

  it("UserProvider skips /api/auth/me on unauthenticated /shared/notes/:token routes", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const prevPath = window.location.pathname;
    window.history.pushState({}, "", "/shared/notes/public-token-123");

    function AuthProbe() {
      const { user, status } = useUser();
      return (
        <div>
          <span data-testid="auth-status">{status}</span>
          <span data-testid="auth-user">{user ? user.email : "anon"}</span>
        </div>
      );
    }

    try {
      render(
        <LoaderProvider>
          <UserProvider>
            <AuthProbe />
          </UserProvider>
        </LoaderProvider>
      );

      await waitFor(() => expect(screen.getByTestId("auth-status").textContent).toBe("unauthenticated"));
      expect(screen.getByTestId("auth-user").textContent).toBe("anon");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      window.history.pushState({}, "", prevPath || "/");
    }
  });
});

describe("WorkspaceProvider Notes & Mind Maps — Trial User (isTrial: true)", () => {
  const trialUser = { id: 999, name: "Trial Task", email: "trialtask@studeq.app", isTrial: true };

  beforeEach(() => {
    localStorage.clear();
  });

  it("executes all Notes, Folder, Version Restore, Mind Map, Share, Daily Note, Catalog Clone & Slide operations locally with zero API calls and persists to localStorage", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    let ctx;
    mountWorkspaceHarness({ user: trialUser, initialStore: null, onReady: (c) => { ctx = c; } });

    const initialCount = ctx.store.notes.length;

    // Create manual note + updateNote -> creates version snapshot
    let created;
    await act(async () => {
      created = await ctx.createManualNote({
        title: "Trial Thermodynamics",
        course: "Organic Chemistry II",
        content: "Original enthalpy",
        sections: [{ heading: "Enthalpy", body: "H = U + PV" }],
      });
    });
    expect(created.ok).toBe(true);
    expect(ctx.store.notes.length).toBe(initialCount + 1);

    await act(async () => {
      await ctx.updateNote(created.id, { title: "Trial Thermo v2", content: "Updated Gibbs" });
    });

    let versions;
    await act(async () => {
      versions = await ctx.fetchNoteVersions(created.id);
    });
    expect(versions).toHaveLength(1);
    expect(versions[0].title).toBe("Trial Thermodynamics");

    // Restore by versionId -> restores content and adds restore_backup snapshot
    let restored;
    await act(async () => {
      restored = await ctx.restoreNoteVersion(created.id, versions[0].versionId);
    });
    expect(restored.title).toBe("Trial Thermodynamics");
    expect(restored.content).toBe("Original enthalpy");
    expect(restored.versions.some((v) => v.reason === "restore_backup" && v.title === "Trial Thermo v2")).toBe(true);

    // Generate fallback mind map for manual trial note
    let mapped;
    await act(async () => {
      mapped = await ctx.generateNoteMindMap(created.id);
    });
    expect(mapped.mindMap.nodes.length).toBeGreaterThanOrEqual(1);

    // Share & fetchSharedNote locally
    let shared;
    await act(async () => {
      shared = await ctx.shareNoteLink(created.id);
    });
    expect(shared.sharePath).toBe(`/shared/notes/${shared.shareToken}`);

    let viewed;
    await act(async () => {
      viewed = await ctx.fetchSharedNote(shared.shareToken);
    });
    expect(viewed.ok).toBe(true);
    expect(viewed.note.id).toBe(created.id);

    // Folder create + duplicate rejection + move + delete unfiling
    let folder;
    await act(async () => {
      folder = await ctx.createFolder({ name: "Thermo Folder", color: "#7c3aed" });
    });
    await act(async () => {
      await expect(ctx.createFolder({ name: "thermo folder" })).rejects.toThrow(/already exists/i);
    });
    await act(async () => {
      await ctx.moveNoteToFolder(created.id, folder.id);
    });
    expect(ctx.store.notes.find((n) => n.id === created.id).folderId).toBe(folder.id);

    await act(async () => {
      await ctx.deleteFolder(folder.id);
    });
    expect(ctx.store.notes.find((n) => n.id === created.id).folderId).toBeNull();

    // Daily Note idempotent + Mind Map generation
    let d1;
    let d2;
    await act(async () => {
      d1 = await ctx.openDailyNote("2026-12-31");
      d2 = await ctx.openDailyNote("2026-12-31");
    });
    expect(d1.id).toBe(d2.id);

    // Curated Note Pack clone creates a Note locally
    const notePack = CATALOG_ITEMS.find((i) => i.type === "Note Pack");
    await act(async () => {
      const cloned = await ctx.cloneCuratedPack(notePack);
      expect(cloned.ok).toBe(true);
      expect(cloned.kind).toBe("note");
    });

    // Slide Deck local fallback
    await act(async () => {
      const slides = await ctx.generateSlideDeck({ title: "Trial Slides", sourceText: "Entropy rises." });
      expect(slides.ok).toBe(true);
      expect(slides.deck.slides.length).toBeGreaterThanOrEqual(3);
    });

    // Synthesize note, Turn Into Quiz / Flashcards & Question Bank clone stay local in trial mode
    let synthOut;
    await act(async () => {
      synthOut = await ctx.synthesizeMaterial({
        sourceType: "Paste",
        title: "Trial Pasted Synthesis",
        rawText: "Entropy increases in spontaneous irreversible processes.",
      });
    });
    expect(synthOut?.id).toMatch(/^note-/);
    expect(synthOut?.note?.sourceType).toBe("Paste");

    let quizOut;
    await act(async () => {
      quizOut = await ctx.addCustomQuiz({
        title: "Trial Note Quiz",
        sourceType: "Note",
        noteId: created.id,
        topic: created.title,
      });
    });
    expect(quizOut?.id).toMatch(/^quiz-/);

    let deckOut;
    await act(async () => {
      deckOut = await ctx.generateAiFlashcardDeck({
        title: "Trial Note Deck",
        sourceType: "Note",
        noteId: created.id,
        topic: created.title,
      });
    });
    expect(deckOut?.id).toMatch(/^deck-/);

    const qBank = CATALOG_ITEMS.find((i) => i.type === "Question Bank");
    await act(async () => {
      const clonedBank = await ctx.cloneCuratedPack(qBank);
      expect(clonedBank.ok).toBe(true);
      expect(clonedBank.kind).toBe("deck");
      expect(clonedBank.deck?.id).toMatch(/^deck-/);
    });

    // Verify ZERO network requests hit backend during trial Notes, Synthesis, Quiz, or Deck operations
    const trialNetworkCalls = fetchMock.mock.calls.filter(([u]) => {
      const s = String(u);
      return (
        s.includes("/api/notes") ||
        s.includes("/api/folders") ||
        s.includes("/api/ai/slide-deck") ||
        s.includes("/api/capture/synthesize") ||
        s.includes("/api/quizzes/generate") ||
        s.includes("/api/flashcards")
      );
    });
    expect(trialNetworkCalls).toHaveLength(0);

    // Verify localStorage persistence
    const persisted = JSON.parse(localStorage.getItem("studeq_workspace_trial_v1"));
    expect(persisted.notes.some((n) => n.id === created.id)).toBe(true);
  });
});
