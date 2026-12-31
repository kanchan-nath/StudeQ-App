/* global process */
import { test, expect } from "@playwright/test";
import path from "node:path";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:5173";
const ARTIFACT_DIR =
  process.env.E2E_SCREENSHOT_DIR ||
  "/Users/kanchannath/.gemini/antigravity/brain/4d0b0ea5-3a9f-4484-8be8-d7ef8dfeb589";
const CAPTURE_SHOTS = process.env.CAPTURE_E2E_SHOTS === "1";

const TRIAL_CREDS = {
  email: process.env.E2E_TRIAL_EMAIL || "trialtask@studeq.app",
  password: process.env.E2E_TRIAL_PASSWORD || "TrialTask@123",
};

const REAL_CREDS = {
  email: process.env.E2E_REAL_EMAIL || "qa.e2e.tester@studeq.app",
  password: process.env.E2E_REAL_PASSWORD || "QaTester@123",
};

test.use({
  baseURL: BASE_URL,
  viewport: { width: 1440, height: 900 },
  isMobile: false,
});

function trackRuntimeHealth(page) {
  const errors = {
    consoleErrors: [],
    pageErrors: [],
    httpErrors: [],
  };

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    errors.pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      errors.httpErrors.push({
        status: res.status(),
        method: res.request().method(),
        url: res.url(),
      });
    }
  });

  return errors;
}

async function expectNoHorizontalOverflow(page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow detected: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

async function maybeShot(page, name, fullPage = false) {
  if (!CAPTURE_SHOTS) return;
  await page.screenshot({ path: path.join(ARTIFACT_DIR, name), fullPage });
}

async function loginAs(page, creds, { resetTrialStorage = false } = {}) {
  await page.goto("/login");
  if (resetTrialStorage) {
    await page.evaluate(() => {
      try {
        localStorage.removeItem("studeq_workspace_trial_v1");
      } catch {
        // ignore
      }
    });
  }
  await page.getByLabel(/University or Personal Email/i).fill(creds.email);
  await page.getByLabel(/^Password$/i).fill(creds.password);
  const loginResPromise = page.waitForResponse(
    (r) => r.url().includes("/api/auth/login") && r.request().method() === "POST"
  );
  await page.getByRole("button", { name: /Log in to Studio/i }).click();
  const loginRes = await loginResPromise;
  expect(loginRes.ok(), `Login failed with status ${loginRes.status()}`).toBe(true);
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 15000 });
  await page.getByRole("link", { name: /Notes & Maps/i }).click();
  await expect(page).toHaveURL(/\/notes$/);
  await expect(page.getByRole("heading", { name: /Notes &/i })).toBeVisible({ timeout: 15000 });
}

async function checkMindMapSvgBounds(page) {
  const svg = page.locator("svg[aria-label='Concept Mind Map']");
  await expect(svg).toBeVisible();
  const report = await svg.evaluate((el) => {
    const svgRect = el.getBoundingClientRect();
    const groups = Array.from(el.querySelectorAll("g[role='button']"));
    const rects = groups.map((g) => {
      const r = g.querySelector("rect")?.getBoundingClientRect();
      const t = g.querySelector("text")?.getBoundingClientRect();
      return {
        label: g.getAttribute("aria-label") || "",
        rect: r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height } : null,
        text: t ? { left: t.left, right: t.right, top: t.top, bottom: t.bottom, w: t.width, h: t.height } : null,
      };
    });

    const overflows = rects.filter(
      (item) => item.rect && item.text && item.text.w > item.rect.w + 2
    );

    const overlaps = [];
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i].rect;
        const b = rects[j].rect;
        if (!a || !b) continue;
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 2 && overlapY > 2) {
          overlaps.push([rects[i].label, rects[j].label]);
        }
      }
    }

    return {
      width: svgRect.width,
      height: svgRect.height,
      nodeCount: rects.length,
      overflows,
      overlaps,
    };
  });
  expect(report.nodeCount).toBeGreaterThan(0);
  expect(report.overflows, `SVG text overflowed node rect: ${JSON.stringify(report.overflows)}`).toEqual([]);
  expect(report.overlaps, `SVG node rects overlapped: ${JSON.stringify(report.overlaps)}`).toEqual([]);
}

test.describe("Notes & Mind Maps Desktop E2E — Trial User (1440x900)", () => {
  test.describe.configure({ mode: "serial" });

  test("Directory filters, sort, folders, note menu, share, delete safety, and daily note", async ({
    page,
  }) => {
    test.setTimeout(60000);
    const health = trackRuntimeHealth(page);
    await loginAs(page, TRIAL_CREDS, { resetTrialStorage: true });

    await expect(page.getByRole("heading", { name: "Organic Chemistry Reaction Mechanisms" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^All Notes\s*3$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Unfiled\s*1$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Organic Chemistry\s*1$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Biology & Exams\s*1$/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await maybeShot(page, "verified-trial-desktop-notes-dir.png", true);

    // Course switcher filter
    await page.getByLabel("Course Filter").selectOption("Macroeconomics");
    await expect(page.getByRole("heading", { name: "Fiscal Multipliers & IS-LM Equilibrium" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Cell Cycle Checkpoints & Mitosis" })).toBeHidden();
    await page.getByLabel("Course Filter").selectOption("All Courses");

    // Search filter & empty state
    const searchInput = page.getByPlaceholder("Filter notes by title or topic...");
    await searchInput.fill("no-such-note-token-xyz");
    await expect(page.getByText("No notes yet")).toBeVisible();
    await searchInput.fill("");

    // Sort dropdown & Asc/Desc while keeping pinned note first
    const sortSelect = page.getByLabel("Sort notes by");
    await sortSelect.selectOption("title");
    await page.getByRole("button", { name: /Sort direction/i }).click();
    await expect(page.getByRole("button", { name: "Sort direction asc" })).toBeVisible();
    await expect(page.locator("main h2").first()).toHaveText("Organic Chemistry Reaction Mechanisms");
    await sortSelect.selectOption("lastAccessedAt");

    // Folder CRUD: validation, swatch, create, rename, delete + confirm banner
    await page.getByRole("button", { name: "+ New Folder" }).click();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await page.getByLabel("Folder name").fill("Trial Desktop Folder");
    await page.getByRole("button", { name: "Select color #2563eb" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: /^Trial Desktop Folder\s*0$/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Untitled Folder/i })).toHaveCount(0);

    await page.getByRole("button", { name: "Rename Trial Desktop Folder" }).click();
    await page.getByLabel("Edit folder name").fill("Trial Renamed Folder");
    await page.getByRole("button", { name: "Save folder name" }).click();
    await expect(page.getByRole("button", { name: /^Trial Renamed Folder\s*0$/i })).toBeVisible();

    // Move a note into the folder via NoteActionMenu, filter by folder, then delete folder
    const mitosisCard = page.locator(".card-paper", { hasText: "Cell Cycle Checkpoints & Mitosis" });
    await mitosisCard.getByRole("button", { name: "Note actions" }).click();
    await page.getByRole("menuitem", { name: "Move to folder" }).click();
    await page.getByRole("menu").getByRole("button", { name: /Trial Renamed Folder/i }).click();
    await expect(page.getByRole("button", { name: /^Trial Renamed Folder\s*1$/i })).toBeVisible();

    await page.getByRole("button", { name: /^Trial Renamed Folder\s*1$/i }).click();
    await expect(page.getByRole("heading", { name: "Cell Cycle Checkpoints & Mitosis" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Organic Chemistry Reaction Mechanisms" })).toBeHidden();

    await page.getByRole("button", { name: "Delete Trial Renamed Folder" }).click();
    await expect(page.getByText(/Notes in this folder will move to/i)).toBeVisible();
    await page.getByRole("button", { name: "Confirm Delete" }).click();
    await expect(page.getByRole("button", { name: /^Trial Renamed Folder\s*\d*$/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Unfiled\s*2$/i })).toBeVisible();

    // NoteActionMenu: Rename, Pin/Unpin, Share link + open shared view, Delete safety
    await mitosisCard.getByRole("button", { name: "Note actions" }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await page.getByLabel("New note title").fill("Mitosis & Cyclin Checkpoints");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const renamedCard = page.locator(".card-paper", { hasText: "Mitosis & Cyclin Checkpoints" });
    await expect(renamedCard).toBeVisible();

    await renamedCard.getByRole("button", { name: "Note actions" }).click();
    await page.getByRole("menuitem", { name: "Pin" }).click();
    await expect(renamedCard.getByText("Pinned")).toBeVisible();

    await renamedCard.getByRole("button", { name: "Note actions" }).click();
    await page.getByRole("menuitem", { name: "Share link" }).click();
    await expect(page.getByRole("status")).toContainText(/Share link copied/i);
    await page.getByRole("link", { name: /Open Shared View/i }).click();
    await expect(page).toHaveURL(/\/shared\/notes\//);
    await expect(page.getByRole("heading", { name: "Mitosis & Cyclin Checkpoints" })).toBeVisible();
    await expect(page.getByText("Read-Only View")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole("link", { name: /Open StudeQ Workspace/i }).click();
    await expect(page).toHaveURL(/\/notes$/);

    // Delete safety: Cancel keeps note, Confirm Delete removes it
    const macroCard = page.locator(".card-paper", {
      hasText: "Fiscal Multipliers & IS-LM Equilibrium",
    });
    await macroCard.getByRole("button", { name: "Note actions" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(page.getByText(/This cannot be undone/i)).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(macroCard).toBeVisible();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Confirm Delete" }).click();
    await expect(macroCard).toHaveCount(0);

    // Today's Note creates/opens daily note and persists across reload in trial localStorage
    await page.getByRole("button", { name: /Today's Note/i }).click();
    await expect(page).toHaveURL(/\/notes\/daily-/);
    await expect(page.getByRole("heading", { name: /Daily Study Note/i })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: /Daily Study Note/i })).toBeVisible({ timeout: 15000 });

    // Trial mode must NOT call backend on mock note endpoints (zero 4xx/5xx)
    expect(health.pageErrors).toEqual([]);
    expect(health.consoleErrors).toEqual([]);
    expect(health.httpErrors).toEqual([]);
  });

  test("Manual create (/notes/new), edit (/notes/:id/edit), synthesize modal, catalog, slides, detail, and mind map", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const health = trackRuntimeHealth(page);
    await loginAs(page, TRIAL_CREDS, { resetTrialStorage: true });

    // /notes/new manual creation + validation
    await page.getByRole("button", { name: "Write Note" }).click();
    await expect(page).toHaveURL(/\/notes\/new$/);
    await expect(page.getByRole("heading", { name: "Create New Note" })).toBeVisible();
    await page.getByRole("button", { name: "Create Note" }).click();
    await expect(page.getByRole("alert")).toContainText(/enter a note title/i);

    await page.getByLabel(/Note Title/i).fill("Quantum Energy Formula");
    await page.getByLabel(/Summary Overview/i).fill("Mass-energy equivalence and relativistic momentum.");
    await page.getByLabel("Recall cue 1").fill("What does $E = mc^2$ represent?");
    await page.getByLabel("Section 1 heading").fill("Rest Energy");
    await page.getByLabel("Section 1 body").fill("Rest energy follows $E = mc^2$ in inertial frames.");
    await page.getByLabel("Section 1 key focus highlight").fill("$E = mc^2$");
    await page.getByLabel(/Summary Synthesis/i).fill("Energy and mass are equivalent.");
    await maybeShot(page, "verified-trial-desktop-notes-new.png", true);
    await page.getByRole("button", { name: "Create Note" }).click();

    await expect(page).toHaveURL(/\/notes\/note-/);
    await expect(page.getByRole("heading", { name: "Quantum Energy Formula" })).toBeVisible();
    await expect(page.getByTestId("inline-math").first()).toBeVisible();

    // Outline & Bionic Reading (math parsed, no raw $E = mc^2$)
    await page.getByRole("tab", { name: "Outline" }).click();
    await expect(page.getByText("Hierarchical Study Outline")).toBeVisible();
    await page.getByRole("tab", { name: "Bionic Reading" }).click();
    await expect(page.getByText(/Bionic Reading Mode/i)).toBeVisible();
    await expect(page.locator("main")).not.toContainText("$E = mc^2$");
    await expect(page.getByTestId("inline-math").first()).toBeVisible();
    await maybeShot(page, "verified-trial-desktop-bionic.png");
    await page.getByRole("tab", { name: "Cornell View" }).click();

    // Focused Reading mode + Escape exit
    await page.getByRole("button", { name: "Focused Reading" }).click();
    await expect(page.getByRole("button", { name: /Exit Focused Reading/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Focused Reading" })).toBeVisible();

    // Export .md download
    const [mdDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export .md" }).click(),
    ]);
    expect(mdDownload.suggestedFilename()).toMatch(/\.md$/);

    // Edit note (/notes/:id/edit) -> creates version snapshot -> Restore
    await page.getByRole("button", { name: "Edit Note" }).click();
    await expect(page).toHaveURL(/\/notes\/[^/]+\/edit$/);
    await expect(page.getByRole("heading", { name: "Edit Cornell Note" })).toBeVisible();
    await page.getByLabel(/Note Title/i).fill("Quantum Energy Formula v2");
    await expect(page.getByLabel(/Note Title/i)).toHaveValue("Quantum Energy Formula v2");
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByRole("heading", { name: "Quantum Energy Formula v2" })).toBeVisible();

    await page.getByRole("button", { name: "Version History" }).click();
    const historyDialog = page.getByRole("dialog", { name: "Note Version History" });
    await expect(historyDialog).toBeVisible();
    await expect(historyDialog.getByText("Quantum Energy Formula", { exact: true })).toBeVisible();
    await historyDialog.getByRole("button", { name: "Restore" }).first().click();
    await expect(historyDialog.getByRole("status")).toContainText(/Snapshot restored/i);
    await historyDialog.getByRole("button", { name: "Close version history" }).click();
    await expect(page.getByRole("heading", { name: "Quantum Energy Formula", exact: true })).toBeVisible();

    // Mind Map view: zoom 80-130%, click + keyboard select, drawer, SVG bounds
    await page.getByRole("button", { name: "Mind Map View" }).click();
    await expect(page).toHaveURL(/\/mindmap$/);
    await checkMindMapSvgBounds(page);
    await expectNoHorizontalOverflow(page);
    await maybeShot(page, "verified-trial-desktop-mindmap.png", true);

    await page.getByRole("button", { name: "Zoom in mind map" }).click();
    await expect(page.getByText("110%")).toBeVisible();
    await page.getByRole("button", { name: "Zoom out mind map" }).click();
    await page.getByRole("button", { name: "Zoom out mind map" }).click();
    await expect(page.getByText("90%")).toBeVisible();
    await page.getByRole("button", { name: "Regenerate Map" }).click();
    await checkMindMapSvgBounds(page);

    const svgNodes = page.locator("svg[aria-label='Concept Mind Map'] g[role='button']");
    const nodeCount = await svgNodes.count();
    if (nodeCount > 1) {
      await svgNodes.nth(1).click();
      await svgNodes.nth(0).focus();
      await page.keyboard.press("Enter");
    }
    await expect(page.getByText("Node Concept Drawer")).toBeVisible();
    await page.getByRole("button", { name: "Open Source Cornell Note" }).click();
    await expect(page).toHaveURL(/\/notes\/note-[^/]+$/);

    // Turn Into menu + Convert to Quiz button navigate with generated quiz context
    await page.getByRole("button", { name: "Turn Into" }).click();
    await expect(page.getByRole("menuitem", { name: "Practice Quiz" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "FSRS Flashcards" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Concept Mind Map" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Practice Quiz" }).click();
    await expect(page).toHaveURL(/\/quizzes\/.+\/run$/);

    // Return to /notes for Curated Catalog, Slide Studio, and Synthesize modal
    await page.getByRole("link", { name: /Notes & Maps/i }).click();
    await expect(page).toHaveURL(/\/notes$/);

    // Curated Library: filters, empty state, Note Pack creates Note (not Deck!)
    await page.getByRole("button", { name: "Curated Library" }).click();
    const catalog = page.getByRole("region", { name: "Curated Study Catalog" });
    await catalog.getByRole("button", { name: "Biology" }).click();
    await catalog.getByRole("button", { name: "Note Pack" }).click();
    await expect(catalog.getByText("Cellular Respiration & ATP Yield Breakdown")).toBeVisible();
    await catalog.getByPlaceholder("Search curated packs...").fill("nonexistent-pack-999");
    await expect(catalog.getByText("No curated packs match your filters")).toBeVisible();
    await catalog.getByRole("button", { name: "Reset Filters" }).click();
    await catalog.getByRole("button", { name: "Note Pack" }).click();
    await catalog.getByRole("button", { name: "Computer Science" }).click();

    const allNotesBefore = await page.getByRole("button", { name: /^All Notes\s*\d+$/i }).innerText();
    await catalog.getByRole("button", { name: /Clone to My Workspace/i }).first().click();
    await expect(catalog.getByRole("button", { name: /Added to Workspace/i })).toBeVisible();
    await expect(catalog.getByRole("button", { name: "Open Cloned Note" })).toBeVisible();
    const allNotesAfter = await page.getByRole("button", { name: /^All Notes\s*\d+$/i }).innerText();
    expect(allNotesAfter).not.toBe(allNotesBefore);
    await page.getByRole("button", { name: "Hide Catalog" }).click();

    // Slide Studio: validation, load from note, generate, prev/next, speaker notes, export HTML
    await page.getByRole("button", { name: "Slide Studio" }).click();
    const slides = page.getByRole("region", { name: "AI Slide Deck Studio" });
    await slides.getByRole("button", { name: "Generate Slide Deck" }).click();
    await expect(slides.getByRole("alert")).toContainText(/enter a presentation title/i);
    await slides.getByLabel("Load from existing note").selectOption({ index: 1 });
    await slides.getByRole("button", { name: "Generate Slide Deck" }).click();
    await expect(slides.getByRole("button", { name: "Export Printable HTML" })).toBeVisible();
    await expect(slides.getByText(/Speaker Notes:/i)).toBeVisible();
    await slides.getByRole("button", { name: "Next slide" }).click();
    await expect(slides.getByText(/^2\s*\//)).toBeVisible();
    await slides.getByRole("button", { name: "Previous slide" }).click();
    await expect(slides.getByText(/^1\s*\//)).toBeVisible();
    const [slideDl] = await Promise.all([
      page.waitForEvent("download"),
      slides.getByRole("button", { name: "Export Printable HTML" }).click(),
    ]);
    expect(slideDl.suggestedFilename()).toMatch(/\.html$/);
    await page.getByRole("button", { name: "Hide Slides" }).click();

    // New Synthesized Note modal: all 6 input chips, validation, and Paste synthesis (trial local)
    await page.getByRole("button", { name: "New Synthesized Note" }).click();
    const dialog = page.getByRole("dialog", { name: "Universal Capture and Command Search" });
    for (const chip of ["PDF", "Photo OCR", "YouTube", "Audio Rec", "Paste", "Topic"]) {
      await expect(dialog.getByRole("button", { name: chip, exact: true })).toBeVisible();
    }
    await dialog.getByRole("button", { name: "Paste", exact: true }).click();
    await dialog.getByPlaceholder(/Paste lecture notes, textbook excerpts/i).fill("Too short");
    await dialog.getByRole("button", { name: /Synthesize Study Suite/i }).click();
    await expect(dialog.getByText(/Please paste at least 20 characters of study material/i)).toBeVisible();

    await dialog.getByPlaceholder(/Title for Paste module/i).fill("Desktop Synth Note");
    await dialog
      .getByPlaceholder(/Paste lecture notes, textbook excerpts/i)
      .fill("Action potentials propagate via voltage-gated sodium channels opening rapidly along the axon membrane.");
    await dialog.getByRole("button", { name: /Synthesize Study Suite/i }).click();
    await expect(page).toHaveURL(/\/notes\/note-/);
    await expect(page.getByRole("heading", { name: "Desktop Synth Note" })).toBeVisible();

    expect(health.pageErrors).toEqual([]);
    expect(health.consoleErrors).toEqual([]);
    expect(health.httpErrors).toEqual([]);
  });
});

test.describe("Notes & Mind Maps Desktop E2E — Real DB User (1440x900)", () => {
  test.describe.configure({ mode: "serial" });

  test("Full DB persistence: folders, manual note CRUD, versions UUID restore, public share, daily note, catalog, slides & cleanup", async ({
    page,
    browser,
  }) => {
    test.setTimeout(120000);
    const runTag = `${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 5)}`;
    const folderName = `QA Folder ${runTag}`;
    const renamedFolderName = `QA Renamed ${runTag}`;
    const noteTitle = `QA Note ${runTag}`;
    const editedTitle = `QA Note Edited ${runTag}`;
    const createdNoteTitles = [editedTitle, noteTitle];

    const health = trackRuntimeHealth(page);
    await loginAs(page, REAL_CREDS);
    await expectNoHorizontalOverflow(page);

    try {
      // Folder CRUD + reload persistence
      await page.getByRole("button", { name: "+ New Folder" }).click();
      await page.getByLabel("Folder name").fill(folderName);
      await page.getByRole("button", { name: "Select color #2563eb" }).click();
      const folderCreateP = page.waitForResponse(
        (r) => r.url().includes("/api/folders") && r.request().method() === "POST"
      );
      await page.getByRole("button", { name: "Save", exact: true }).click();
      const folderCreateRes = await folderCreateP;
      expect(folderCreateRes.status()).toBe(201);
      await expect(page.getByRole("button", { name: new RegExp(`^${folderName}\\s*0$`) })).toBeVisible();
      await expect(page.getByRole("button", { name: /Untitled Folder/i })).toHaveCount(0);

      // Reload verifies GET /api/folders { folders, counts } unwrapping
      await page.reload();
      await expect(page.getByRole("button", { name: new RegExp(`^${folderName}\\s*0$`) })).toBeVisible({
        timeout: 15000,
      });

      // Empty folder state check
      await page.getByRole("button", { name: new RegExp(`^${folderName}\\s*0$`) }).click();
      await expect(page.getByText("No notes yet")).toBeVisible();
      await page.getByRole("button", { name: /^All Notes\s*\d+$/i }).click();

      // Rename folder
      await page.getByRole("button", { name: `Rename ${folderName}` }).click();
      await page.getByLabel("Edit folder name").fill(renamedFolderName);
      await page.getByRole("button", { name: "Save folder name" }).click();
      await expect(page.getByRole("button", { name: new RegExp(`^${renamedFolderName}\\s*0$`) })).toBeVisible({
        timeout: 15000,
      });

      // Manual Create (/notes/new) inside folder + reload persistence
      await page.getByRole("button", { name: "Write Note" }).click();
      await expect(page).toHaveURL(/\/notes\/new$/);
      await page.getByLabel(/Note Title/i).fill(noteTitle);
      await page.locator("main").getByLabel("Course", { exact: true }).fill("Physics 101");
      await page.getByLabel("Folder").selectOption({ label: renamedFolderName });
      await page.getByLabel(/Summary Overview/i).fill("Conservation laws and $E = mc^2$ derivation.");
      await page.getByLabel("Recall cue 1").fill("State energy-mass equivalence.");
      await page.getByLabel("Section 1 heading").fill("Special Relativity");
      await page.getByLabel("Section 1 body").fill("Rest energy equals $E = mc^2$ for stationary mass.");
      await page.getByLabel("Section 1 key focus highlight").fill("$E = mc^2$");
      await page.getByLabel(/Summary Synthesis/i).fill("Mass converts to energy by $c^2$.");
      const createNoteP = page.waitForResponse(
        (r) => r.url().endsWith("/api/notes") && r.request().method() === "POST"
      );
      await page.getByRole("button", { name: "Create Note" }).click();
      const createNoteRes = await createNoteP;
      expect(createNoteRes.status()).toBe(201);
      await expect(page).toHaveURL(/\/notes\/[a-f0-9]{24}$/);
      const noteUrl = page.url();

      await page.reload();
      await expect(page.getByRole("heading", { name: noteTitle })).toBeVisible({ timeout: 15000 });
      await page.getByRole("tab", { name: "Bionic Reading" }).click();
      await expect(page.locator("main")).not.toContainText("$E = mc^2$");
      await expect(page.getByTestId("inline-math").first()).toBeVisible();
      await page.getByRole("tab", { name: "Cornell View" }).click();

      // Edit (/notes/:id/edit) -> creates DB snapshot -> Restore via versionId UUID (HTTP 200)
      await page.getByRole("button", { name: "Edit Note" }).click();
      await expect(page).toHaveURL(/\/notes\/[a-f0-9]{24}\/edit$/);
      await page.getByLabel(/Note Title/i).fill(editedTitle);
      const patchNoteP = page.waitForResponse(
        (r) => r.url().includes("/api/notes/") && r.request().method() === "PATCH"
      );
      await page.getByRole("button", { name: "Save Changes" }).click();
      const patchRes = await patchNoteP;
      expect(patchRes.status()).toBe(200);
      await expect(page.getByRole("heading", { name: editedTitle })).toBeVisible();
      await maybeShot(page, "verified-real-desktop-detail.png", true);

      await page.getByRole("button", { name: "Version History" }).click();
      const historyDialog = page.getByRole("dialog", { name: "Note Version History" });
      await expect(historyDialog.getByRole("button", { name: "Restore" }).first()).toBeVisible();
      const restoreP = page.waitForResponse(
        (r) => /\/api\/notes\/[^/]+\/versions\/[^/]+\/restore$/.test(r.url()) && r.request().method() === "POST"
      );
      await historyDialog.getByRole("button", { name: "Restore" }).first().click();
      const restoreRes = await restoreP;
      expect(restoreRes.status()).toBe(200);
      await expect(historyDialog.getByRole("status")).toContainText(/Snapshot restored/i);
      await historyDialog.getByRole("button", { name: "Close version history" }).click();
      await expect(page.getByRole("heading", { name: noteTitle, exact: true })).toBeVisible();

      // Share link + verify unauthenticated public viewer in fresh browser context
      const shareP = page.waitForResponse(
        (r) => /\/api\/notes\/[^/]+\/share$/.test(r.url()) && r.request().method() === "POST"
      );
      await page.getByRole("button", { name: "Share", exact: true }).click();
      const shareRes = await shareP;
      expect(shareRes.status()).toBe(200);
      const shareJson = await shareRes.json();
      const sharePath = shareJson?.data?.sharePath;
      expect(sharePath).toMatch(/^\/shared\/notes\/.+/);

      const anonContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const anonPage = await anonContext.newPage();
        const anonHealth = trackRuntimeHealth(anonPage);
        await anonPage.goto(sharePath);
        await expect(anonPage.getByRole("heading", { name: noteTitle })).toBeVisible({ timeout: 15000 });
        await expect(anonPage.getByText("Read-Only View")).toBeVisible();
        await expectNoHorizontalOverflow(anonPage);
        expect(anonHealth.pageErrors).toEqual([]);
        expect(anonHealth.consoleErrors).toEqual([]);
        expect(anonHealth.httpErrors).toEqual([]);
        await maybeShot(anonPage, "verified-real-desktop-shared.png", true);
        await anonPage.goto("/shared/notes/invalid-nonexistent-token-qa");
        await expect(anonPage.getByRole("heading", { name: "Shared Note Unavailable" })).toBeVisible();
      } finally {
        await anonContext.close();
      }

      // Today's Note DB persistence
      await page.goto("/notes");
      await expect(page.getByRole("heading", { name: /Notes &/i })).toBeVisible({ timeout: 15000 });
      await page.getByRole("button", { name: /Today's Note/i }).click();
      await expect(page).toHaveURL(/\/notes\/[a-f0-9]{24}$/, { timeout: 15000 });
      await page.reload();
      await expect(page.getByRole("heading", { name: /Daily Note/i })).toBeVisible({ timeout: 15000 });
      await page.getByRole("tab", { name: "Bionic Reading" }).click();
      await expect(page.locator("main")).not.toContainText("$E = mc^2$");

      // Slide Studio backend sync + persistence across Hide/Show
      await page.goto("/notes");
      await expect(page.getByRole("heading", { name: /Notes &/i })).toBeVisible({ timeout: 15000 });
      await page.getByRole("button", { name: "Slide Studio" }).click();
      const slides = page.getByRole("region", { name: "AI Slide Deck Studio" });
      await slides.getByPlaceholder("Presentation topic or title...").fill(`QA Slides ${runTag}`);
      await slides
        .getByPlaceholder("Paste lecture notes or key points to turn into slides...")
        .fill("Energy equals mass times speed of light squared. Momentum is conserved.");
      const slideP = page.waitForResponse(
        (r) => r.url().includes("/api/ai/slide-deck") && r.request().method() === "POST"
      );
      await slides.getByRole("button", { name: "Generate Slide Deck" }).click();
      expect((await slideP).status()).toBe(200);
      await expect(slides.getByRole("button", { name: "Export Printable HTML" })).toBeVisible();
      await page.getByRole("button", { name: "Hide Slides" }).click();
      await page.getByRole("button", { name: "Slide Studio" }).click();
      await expect(slides.getByRole("button", { name: "Export Printable HTML" })).toBeVisible();
      await page.getByRole("button", { name: "Hide Slides" }).click();

      // Curated Library Note Pack clones real DB Note
      await page.getByRole("button", { name: "Curated Library" }).click();
      const catalog = page.getByRole("region", { name: "Curated Study Catalog" });
      await catalog.getByRole("button", { name: "Note Pack" }).click();
      await catalog.getByRole("button", { name: "Economics" }).click();
      const cloneP = page.waitForResponse(
        (r) => r.url().endsWith("/api/notes") && r.request().method() === "POST"
      );
      await catalog.getByRole("button", { name: /Clone to My Workspace/i }).first().click();
      expect((await cloneP).status()).toBe(201);
      await expect(catalog.getByRole("button", { name: "Open Cloned Note" })).toBeVisible();
      createdNoteTitles.push("Macroeconomics: AD-AS, Monetary & Fiscal Policy");
      await page.getByRole("button", { name: "Hide Catalog" }).click();

      // Clean delete folder -> unfiles note cleanly
      await page.getByRole("button", { name: `Delete ${renamedFolderName}` }).click();
      await page.getByRole("button", { name: "Confirm Delete" }).click();
      await expect(page.getByRole("button", { name: new RegExp(`^${renamedFolderName}\\s*\\d*$`) })).toHaveCount(0);

      // Clean up created QA note via UI Confirm Delete
      await page.goto(noteUrl);
      await expect(page.getByRole("heading", { name: noteTitle })).toBeVisible({ timeout: 15000 });
      await page.getByRole("button", { name: "Delete note" }).click();
      await page.getByRole("button", { name: "Confirm Delete" }).click();
      await expect(page).toHaveURL(/\/notes$/);

      // Clean up cloned Economics Note Pack card via NoteActionMenu Confirm Delete
      const econCard = page.locator(".card-paper", {
        hasText: "Macroeconomics: AD-AS, Monetary & Fiscal Policy",
      });
      await expect(econCard.first()).toBeVisible();
      const beforeEconCount = await econCard.count();
      await econCard.first().getByRole("button", { name: "Note actions" }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await page.getByRole("button", { name: "Confirm Delete" }).click();
      await expect(econCard).toHaveCount(beforeEconCount - 1);
    } finally {
      // Ensure folder & notes created by this run are cleaned up even on assertion failure
      await page.goto("/notes").catch(() => {});
      await expect(page.getByRole("heading", { name: /Notes &/i })).toBeVisible({ timeout: 10000 }).catch(() => {});
      const leftoverFolder = page.getByRole("button", {
        name: new RegExp(`Delete ${renamedFolderName}|Delete ${folderName}`),
      });
      if ((await leftoverFolder.count().catch(() => 0)) > 0) {
        await leftoverFolder.first().click().catch(() => {});
        await page.getByRole("button", { name: "Confirm Delete" }).click().catch(() => {});
      }
      for (const title of createdNoteTitles) {
        const card = page.locator(".card-paper", { hasText: title });
        if ((await card.count().catch(() => 0)) > 0) {
          await card.first().getByRole("button", { name: "Note actions" }).click().catch(() => {});
          await page.getByRole("menuitem", { name: "Delete" }).click().catch(() => {});
          await page.getByRole("button", { name: "Confirm Delete" }).click().catch(() => {});
        }
      }
    }

    expect(health.pageErrors).toEqual([]);
    expect(health.consoleErrors).toEqual([]);
    expect(health.httpErrors).toEqual([]);
  });
});
