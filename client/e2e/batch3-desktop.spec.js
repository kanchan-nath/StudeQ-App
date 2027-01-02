import { test, expect } from "@playwright/test";

const REAL_EMAIL = "qa.e2e.tester@studeq.app";
const REAL_PASS = "QaTester@123";
const TRIAL_EMAIL = "trialtask@studeq.app";
const TRIAL_PASS = "TrialTask@123";
const SAMPLE_PDF = "/tmp/qa-rag-sample.pdf";

function attachErrorGuards(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const httpErrors = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && !res.url().includes("favicon")) {
      httpErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  return { consoleErrors, pageErrors, httpErrors };
}

async function assertNoHorizontalOverflow(page, label = "") {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow, `Horizontal overflow on ${label}: ${overflow}px`).toBeLessThanOrEqual(2);
}

async function loginAs(page, email, password) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"], input[name="email"]').first().fill(email);
  await page.locator('input[type="password"], input[name="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 25000 });
}

test.describe("Batch 3 Desktop (1440x900) — RAG Notebooks & Audio Podcasts", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("Real DB: Full PDF Upload -> Grounded RAG Q&A -> Multi-Source -> Studio Save -> Reload Persistence -> Cleanup", async ({ page }) => {
    const { consoleErrors, pageErrors, httpErrors } = attachErrorGuards(page);
    let createdDocTitle = "QA Thermodynamics & Bio E2E";

    await loginAs(page, REAL_EMAIL, REAL_PASS);
    await page.goto("/rag", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /RAG Notebooks/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, "/rag hub");

    // 1. Upload real multi-page PDF
    await page.getByRole("button", { name: /^PDF$/i }).click();
    await page.locator("#rag-hub-pdf-input").setInputFiles(SAMPLE_PDF);
    await expect(page.locator('input[placeholder*="Document title"]')).toHaveValue(/qa-rag-sample/i);
    await page.getByRole("button", { name: /Index Source for Cited RAG/i }).click();

    // Wait for either direct navigation to /rag/:id OR background indexing completion on /rag
    await page.waitForFunction(
      () => {
        if (window.location.pathname.startsWith("/rag/")) return true;
        const text = document.body.innerText || "";
        return /qa-rag-sample/i.test(text) && /Open Split Studio/i.test(text);
      },
      { timeout: 60000 }
    );

    if (!page.url().includes("/rag/")) {
      const card = page.locator("div.card-paper", { hasText: /qa-rag-sample/i }).first();
      await card.getByRole("button", { name: /Open Split Studio/i }).click();
      await page.waitForURL(/\/rag\/.+/, { timeout: 20000 });
    }

    await expect(page.getByText(/Strict Grounded-Only/i)).toBeVisible();
    await assertNoHorizontalOverflow(page, "/rag/:id studio");

    // Verify extracted PDF text is present in Source Inspector
    await expect(page.getByText(/Thermodynamics|RuBisCO|Calvin Cycle/i).first()).toBeVisible({ timeout: 15000 });

    // 2. Ask a REAL grounded RAG question
    const qInput = page.locator('input[placeholder*="Ask a question grounded"]');
    await qInput.fill("What enzyme fixes carbon dioxide in the Calvin Cycle and what is the equation for Gibbs Free Energy?");
    await page.getByRole("button", { name: "Send RAG query" }).click();

    // Wait for real AI answer containing RuBisCO or Gibbs
    await expect(page.getByText(/RuBisCO|Gibbs|delta G|ΔG/i).nth(1)).toBeVisible({ timeout: 45000 });

    // Click a citation pill [p. N]
    const citeBtn = page.locator('button', { hasText: /^\[p\.\s*\d+\]$/ }).first();
    if (await citeBtn.isVisible()) {
      await citeBtn.click();
      await expect(page.getByText(/Viewing Cited Page/i)).toBeVisible();
    }

    // 3. Pin assistant message to Notes
    const pinBtn = page.getByRole("button", { name: /Pin to Notes/i }).first();
    await pinBtn.click();
    await expect(page.getByRole("link", { name: /Pinned to Notes/i }).first()).toBeVisible({ timeout: 15000 });

    // 4. Add a 2nd source (Paste) inside Split Studio
    await page.getByRole("button", { name: /^Add$/i }).click();
    await page.locator('aside textarea[placeholder*="Paste additional notes"]').fill(
      "Mitosis consists of prophase, metaphase, anaphase, and telophase. Cytokinesis divides the cytoplasm into two identical diploid daughter cells."
    );
    await page.getByRole("button", { name: /Add Source/i }).click();
    const sourcesPane = page.getByRole("complementary", { name: "Notebook Sources" });
    await expect(sourcesPane.getByText(/Sources \(2\)/i)).toBeVisible({ timeout: 25000 });

    // Toggle 2nd source off and back on
    const checkboxes = sourcesPane.locator('button[role="checkbox"]');
    await checkboxes.nth(1).click();
    await expect(page.getByText(/1 \/ 2 sources active/i)).toBeVisible({ timeout: 10000 });
    await checkboxes.nth(1).click();
    await expect(page.getByText(/2 \/ 2 sources active/i)).toBeVisible({ timeout: 10000 });

    // 5. Inline rename notebook
    await page.getByRole("button", { name: "Rename notebook" }).click();
    await page.getByLabel("Edit notebook title").fill(createdDocTitle);
    await page.getByRole("button", { name: "Save notebook title" }).click();
    await expect(page.getByRole("heading", { name: createdDocTitle })).toBeVisible({ timeout: 15000 });

    // 6. Generate REAL Studio artifact (Study Guide) & Save to Workspace
    await page.getByRole("button", { name: /Notebook Studio/i }).click();
    await page.getByRole("button", { name: /Study Guide/i }).click();
    await expect(page.getByRole("button", { name: /Save to Workspace/i }).first()).toBeVisible({ timeout: 45000 });
    await page.getByRole("button", { name: /Save to Workspace/i }).first().click();
    await expect(page.getByRole("link", { name: /Saved to Workspace/i }).first()).toBeVisible({ timeout: 20000 });

    // 7. Full Page Reload -> Verify MongoDB persistence!
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: createdDocTitle })).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole("complementary", { name: "Notebook Sources" }).getByText(/Sources \(2\)/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /Pinned to Notes/i }).first()).toBeVisible();
    await page.getByRole("button", { name: /Notebook Studio/i }).click();
    await expect(page.getByRole("link", { name: /Saved to Workspace/i }).first()).toBeVisible();

    // 8. Return to /rag, test AI Essay Grader, and clean up created notebook via 2-click Delete
    await page.goto("/rag", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /AI Essay Grader/i }).click();
    await expect(page.getByText(/Essay Grader/i).first()).toBeVisible();
    await page.getByRole("button", { name: /Hide Essay Grader/i }).click();

    // Two-step delete guard verification
    const deleteBtn = page.getByRole("button", { name: `Delete notebook ${createdDocTitle}` });
    await deleteBtn.click();
    await expect(page.getByRole("button", { name: `Confirm delete notebook ${createdDocTitle}` })).toBeVisible();
    await page.getByRole("button", { name: `Confirm delete notebook ${createdDocTitle}` }).click();
    await expect(page.getByRole("heading", { name: createdDocTitle })).toHaveCount(0, { timeout: 15000 });

    // Reload /rag to confirm deletion persisted
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: createdDocTitle })).toHaveCount(0);

    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(httpErrors, `HTTP errors: ${httpErrors.join(" | ")}`).toEqual([]);
  });

  test("Real DB: Podcast Generation -> Play/Timer/Speed/Seek -> Real Host Interrupt -> Reload Persistence", async ({ page }) => {
    const { consoleErrors, pageErrors, httpErrors } = attachErrorGuards(page);

    await loginAs(page, REAL_EMAIL, REAL_PASS);
    await page.goto("/podcasts", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/podcasts");

    // If an episode already exists, open the New Episode generator form
    const newEpBtn = page.getByRole("button", { name: /New Episode/i });
    if (await newEpBtn.isVisible()) {
      await newEpBtn.click();
    }

    const topicInput = page.locator('input[placeholder*="generate"]');
    await topicInput.fill("First Law of Thermodynamics and Calvin Cycle");
    await page.getByRole("button", { name: /Generate Episode/i }).click();

    // Wait for real AI podcast generation and navigation to /podcasts/:id
    await page.waitForURL(/\/podcasts\/.+/, { timeout: 60000 });
    await expect(page.getByText(/Synchronized Citation Transcript/i)).toBeVisible({ timeout: 20000 });
    await assertNoHorizontalOverflow(page, "/podcasts/:id");

    // Test real Play button & live timer advancing
    const playBtn = page.getByRole("button", { name: "Play Podcast" });
    await playBtn.click();
    await expect(page.getByRole("button", { name: "Pause Podcast" })).toBeVisible();
    await page.waitForTimeout(2200);
    await page.getByRole("button", { name: "Pause Podcast" }).click();

    // Timer should have advanced past 00:00
    const timerText = await page.locator("p.font-code-mono").first().innerText();
    expect(timerText).not.toMatch(/^00:00\s*\//);

    // Switch playback speed & seek via transcript timestamp
    await page.getByRole("button", { name: "1.5x" }).click();
    await page.getByRole("button", { name: "2x" }).click();
    const tsBtn = page.locator("button", { hasText: /^\[\d{2}:\d{2}\]$/ }).nth(1);
    if (await tsBtn.isVisible()) {
      await tsBtn.click();
    }

    // Real Live Host Interrupt
    await page.locator('input[placeholder*="Interrupt hosts"]').fill("Why does a negative delta G mean a reaction is spontaneous?");
    await page.getByRole("button", { name: /Ask Host/i }).click();
    await expect(page.locator("p.bg-\\[\\#ecfdf5\\]")).toBeVisible({ timeout: 30000 });

    // Reload persistence check
    const episodeHeading = await page.locator("h1").first().innerText();
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("h1").first()).toHaveText(episodeHeading, { timeout: 15000 });
    await expect(page.getByText(/Synchronized Citation Transcript/i)).toBeVisible();

    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(httpErrors, `HTTP errors: ${httpErrors.join(" | ")}`).toEqual([]);
  });

  test("Trial Mode: All 6 Source Validations, Route Aliases, Tutor Controls & Strict Grounded Guards", async ({ page }) => {
    const { consoleErrors, pageErrors, httpErrors } = attachErrorGuards(page);

    await loginAs(page, TRIAL_EMAIL, TRIAL_PASS);
    await page.evaluate(() => localStorage.removeItem("studeq_workspace_trial_v1"));
    await page.goto("/rag", { waitUntil: "networkidle" });

    // Paste validation (< 20 chars)
    await page.getByRole("button", { name: /Paste Text/i }).click();
    await page.getByRole("button", { name: /Index Source for Cited RAG/i }).click();
    await expect(page.getByRole("alert")).toContainText(/20 characters/i);

    // YouTube validation (noValidate ensures inline React alert, not browser tooltip)
    await page.getByRole("button", { name: /^YouTube$/i }).click();
    await page.locator('input[type="url"]').fill("not-a-valid-url");
    await page.getByRole("button", { name: /Index Source for Cited RAG/i }).click();
    await expect(page.getByRole("alert")).toContainText(/valid YouTube/i);

    // PDF validation (empty)
    await page.getByRole("button", { name: /^PDF$/i }).click();
    await page.getByRole("button", { name: /Index Source for Cited RAG/i }).click();
    await expect(page.getByText(/select a PDF/i)).toBeVisible();

    // Route aliases: /notebook, /pdf-summary, /tutor
    for (const alias of ["/notebook", "/pdf-summary", "/tutor"]) {
      await page.goto(alias, { waitUntil: "networkidle" });
      await expect(page.getByText(/Strict Grounded-Only/i)).toBeVisible();
      await assertNoHorizontalOverflow(page, alias);
    }

    // Deselect All shows strict grounded alert & disables ask input
    await page.getByRole("button", { name: /Deselect All/i }).click();
    await expect(page.getByRole("alert")).toContainText(/Select at least one source/i);
    await expect(page.locator('input[placeholder*="Check at least one source"]')).toBeDisabled();
    await page.getByRole("button", { name: /Select All/i }).click();
    await expect(page.locator('input[placeholder*="Ask a question grounded"]')).toBeEnabled();

    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(httpErrors, `HTTP errors: ${httpErrors.join(" | ")}`).toEqual([]);
  });
});
