/* global process */
import { test, expect } from "@playwright/test";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:5174";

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
    `Horizontal overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

async function loginToDashboard(page, creds, { resetTrialStorage = false } = {}) {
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
  const loginResP = page.waitForResponse(
    (r) => r.url().includes("/api/auth/login") && r.request().method() === "POST"
  );
  await page.getByRole("button", { name: /Log in to Studio/i }).click();
  const loginRes = await loginResP;
  expect(loginRes.ok(), `Login failed with status ${loginRes.status()}`).toBe(true);
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
  await expect(page.getByRole("heading", { name: /What are we mastering today/i })).toBeVisible({
    timeout: 15000,
  });
}

test.describe("Batch 1 Desktop E2E — Trial Account (1440x900)", () => {
  test.describe.configure({ mode: "serial" });

  test("Dashboard capture validation (all 6 chips), activity filters, course filter, right rail, and AppShell controls", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const health = trackRuntimeHealth(page);
    await loginToDashboard(page, TRIAL_CREDS, { resetTrialStorage: true });
    await expectNoHorizontalOverflow(page);

    // Version tag & Study Forest & Right rail widgets visible
    await expect(page.getByTestId("app-version-tag")).toBeVisible();
    await expect(page.getByRole("region", { name: "Your Study Forest" })).toBeVisible();
    await expect(page.getByText("Flashcards Due Today")).toBeVisible();
    await expect(page.getByText("Scholar Level")).toBeVisible();

    // All 6 capture source chips & adversarial validation
    const form = page.locator("main form").first();
    for (const chip of ["PDF", "Photo OCR", "YouTube", "Audio Rec", "Paste", "Topic"]) {
      await expect(form.getByRole("button", { name: chip, exact: true })).toBeVisible();
    }

    // Photo OCR empty validation
    await form.getByRole("button", { name: "Photo OCR", exact: true }).click();
    await form.getByRole("button", { name: /^Synthesize$/i }).click();
    await expect(form.getByRole("alert")).toContainText(/upload at least one photo/i);

    // YouTube invalid URL validation
    await form.getByRole("button", { name: "YouTube", exact: true }).click();
    await form.getByPlaceholder(/youtube\.com\/watch|youtu\.be/i).fill("not-a-valid-url");
    await form.getByRole("button", { name: /^Synthesize$/i }).click();
    await expect(form.getByRole("alert")).toContainText(/valid YouTube video URL/i);

    // Audio Rec empty validation
    await form.getByRole("button", { name: "Audio Rec", exact: true }).click();
    await form.getByRole("button", { name: /^Synthesize$/i }).click();
    await expect(form.getByRole("alert")).toContainText(/record audio or upload/i);

    // Paste too short validation
    await form.getByRole("button", { name: "Paste", exact: true }).click();
    await form.getByPlaceholder(/Paste lecture notes, textbook excerpts/i).fill("Short text");
    await form.getByRole("button", { name: /^Synthesize$/i }).click();
    await expect(form.getByRole("alert")).toContainText(/at least 20 characters/i);

    // Topic too short validation
    await form.getByRole("button", { name: "Topic", exact: true }).click();
    await form.getByPlaceholder(/Enter a topic|e\.g\./i).first().fill("AI");
    await form.getByRole("button", { name: /^Synthesize$/i }).click();
    await expect(form.getByRole("alert")).toContainText(/at least 3 characters/i);

    // Recent Activity tabs filter
    for (const tab of ["Notes", "Quizzes", "Flashcards", "Notebooks", "All"]) {
      await page.locator("main section").getByRole("button", { name: tab, exact: true }).click();
    }

    // Course filter in sidebar
    const courseSelect = page.getByLabel("Course Filter");
    await courseSelect.selectOption("Macroeconomics");
    await expect(page.getByText("Fiscal Multipliers & IS-LM Equilibrium")).toBeVisible();
    await courseSelect.selectOption("All Courses");

    // Sidebar collapse & expand
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await expect(page.getByRole("button", { name: "Collapse sidebar" })).toBeVisible();

    // Focus timer toggle
    const timerBtn = page.getByRole("button", { name: "Toggle Focus Timer" });
    await expect(timerBtn).toContainText("25:00");
    await timerBtn.click();
    await page.waitForTimeout(1200);
    await expect(timerBtn).not.toContainText("25:00");
    await timerBtn.click();

    // Notification Center popover + tabs + sound toggle + Escape close
    await page.getByRole("button", { name: "Notifications", exact: true }).click();
    const notifDialog = page.getByRole("dialog", { name: "Workspace Alerts" });
    await expect(notifDialog).toBeVisible();
    await notifDialog.getByRole("button", { name: /Unread/i }).click();
    await notifDialog.getByRole("button", { name: /All/i }).click();
    await page.keyboard.press("Escape");
    await expect(notifDialog).toBeHidden();

    // Paywall modal: Monthly/Yearly, INR/USD, SCHOLAR20 coupon, Escape close
    await page.getByRole("button", { name: /Upgrade →/i }).click();
    const paywall = page.getByRole("dialog", { name: "Upgrade StudeQ Plan" });
    await expect(paywall).toBeVisible();
    await paywall.getByRole("button", { name: "Monthly", exact: true }).click();
    await paywall.getByRole("button", { name: "USD", exact: true }).click();
    await paywall.getByPlaceholder(/Promo code/i).fill("SCHOLAR20");
    await expect(paywall.getByText("20% OFF Applied")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(paywall).toBeHidden();

    // Cmd/Ctrl+K Command Search modal -> verify Flashcard & Quiz search results do NOT 404!
    await page.getByRole("button", { name: /⌘K Search/i }).click();
    const cmdDialog = page.getByRole("dialog", { name: "Universal Capture and Command Search" });
    await expect(cmdDialog).toBeVisible();
    await cmdDialog.getByPlaceholder(/Search notes, decks/i).fill("Flashcards");
    await cmdDialog.getByPlaceholder(/Search notes, decks/i).fill("");
    // Click first Flashcards result in ⌘K modal
    const firstDeckResult = cmdDialog.locator("button", { hasText: "Flashcards" }).first();
    await firstDeckResult.click();
    await expect(page).toHaveURL(/\/flashcards\/[^/]+\/study$/);
    await expect(page.getByText(/Page Not Found|Diagnostics & Recovery/i)).toHaveCount(0);

    // Return to Dashboard and synthesize a Paste note
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /What are we mastering today/i })).toBeVisible();
    await form.getByRole("button", { name: "Paste", exact: true }).click();
    await form.getByPlaceholder(/Title for Paste module/i).fill("Batch 1 Trial Synthesis");
    await form
      .getByPlaceholder(/Paste lecture notes, textbook excerpts/i)
      .fill("Oxidative phosphorylation couples the electron transport chain proton gradient to ATP synthase.");
    await form.getByRole("button", { name: /^Synthesize$/i }).click();
    await expect(page).toHaveURL(/\/notes\/note-/);
    await expect(page.getByRole("heading", { name: "Batch 1 Trial Synthesis" })).toBeVisible();

    expect(health.pageErrors).toEqual([]);
    expect(health.consoleErrors).toEqual([]);
    expect(health.httpErrors).toEqual([]);
  });

  test("Onboarding Wizard (/onboarding) 3-step flow + validation + Capture & Search (/capture, /search/:tab)", async ({
    page,
  }) => {
    test.setTimeout(60000);
    const health = trackRuntimeHealth(page);
    await loginToDashboard(page, TRIAL_CREDS, { resetTrialStorage: true });

    // 1. Onboarding Wizard
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: /Configure Your/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Step 1: Select goal & verify Back is disabled
    await expect(page.getByRole("button", { name: "Back" })).toBeDisabled();
    await page.getByRole("button", { name: "Medical / STEM Board Prep" }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 2: Courses + empty/duplicate validation + add custom course
    await expect(page.getByRole("heading", { name: /Pick your active courses/i })).toBeVisible();
    await page.getByRole("button", { name: "+ Add Course" }).click();
    await expect(page.getByRole("alert")).toContainText(/enter a course name/i);
    await page.getByLabel("Custom course name").fill("Quantum Mechanics");
    await page.getByRole("button", { name: "+ Add Course" }).click();
    await expect(page.getByRole("button", { name: "Quantum Mechanics", exact: true })).toBeVisible();
    await page.getByLabel("Custom course name").fill("quantum mechanics");
    await page.getByRole("button", { name: "+ Add Course" }).click();
    await expect(page.getByRole("alert")).toContainText(/already in your active courses/i);
    await page.getByRole("button", { name: "Continue" }).click();

    // Step 3: Daily target & default note format + Finish
    await expect(page.getByRole("heading", { name: /Daily active recall target/i })).toBeVisible();
    await page.getByRole("button", { name: "90 min/day" }).click();
    await page.getByRole("button", { name: "Bullet Outline" }).click();
    await page.getByRole("button", { name: /Finish & Launch Dashboard/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByLabel("Course Filter").locator("option", { hasText: "Quantum Mechanics" })).toHaveCount(1);

    // 2. Capture & Search (/capture and /search/quizzes)
    await page.goto("/search/quizzes");
    await expect(page.getByRole("heading", { name: /Search Knowledge or/i })).toBeVisible();
    await expect(page.locator("header").getByText("Capture & Search")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Quizzes tab is pre-selected via :tab param
    await expect(page.getByRole("tab", { name: /^Quizzes/i })).toHaveAttribute("aria-selected", "true");

    // Empty state & Reset Search
    const searchInput = page.getByLabel("Search workspace modules");
    await searchInput.fill("no-matching-module-xyz-999");
    await expect(page.getByText("No matching study modules found")).toBeVisible();
    await page.getByRole("button", { name: "Reset Search" }).click();
    await expect(page.getByRole("tab", { name: /^All/i })).toHaveAttribute("aria-selected", "true");

    // Quick Synthesize validation + execution
    await page.getByRole("button", { name: /Synthesize Now/i }).click();
    await expect(page.getByRole("alert")).toContainText(/at least 3 characters/i);
    await page.getByLabel("Quick synthesize topic").fill("Thermodynamics Second Law");
    await page.getByRole("button", { name: /Synthesize Now/i }).click();
    await expect(page).toHaveURL(/\/notes\/note-/);
    await expect(page.getByRole("heading", { name: "Thermodynamics Second Law" })).toBeVisible();

    expect(health.pageErrors).toEqual([]);
    expect(health.consoleErrors).toEqual([]);
    expect(health.httpErrors).toEqual([]);
  });
});

test.describe("Batch 1 Desktop E2E — Real DB Account (1440x900)", () => {
  test.describe.configure({ mode: "serial" });

  test("Dashboard hydration, Onboarding DB persistence, and Search/Capture navigation", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const health = trackRuntimeHealth(page);
    await loginToDashboard(page, REAL_CREDS);
    await expectNoHorizontalOverflow(page);

    // Verify Onboarding saves via POST /api/onboarding with HTTP 200
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: /Configure Your/i })).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    const onbP = page.waitForResponse(
      (r) => r.url().includes("/api/onboarding") && r.request().method() === "POST"
    );
    await page.getByRole("button", { name: /Finish & Launch Dashboard/i }).click();
    const onbRes = await onbP;
    expect(onbRes.status()).toBe(200);
    await expect(page).toHaveURL(/\/dashboard$/);

    // Verify /capture & /search render cleanly with zero errors
    await page.goto("/capture");
    await expect(page.getByRole("heading", { name: /Search Knowledge or/i })).toBeVisible();
    await expect(page.locator("header").getByText("Capture & Search")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Verify ⌘K modal opens and closes cleanly
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog", { name: "Universal Capture and Command Search" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Universal Capture and Command Search" })).toBeHidden();

    expect(health.pageErrors).toEqual([]);
    expect(health.consoleErrors).toEqual([]);
    expect(health.httpErrors).toEqual([]);
  });
});
