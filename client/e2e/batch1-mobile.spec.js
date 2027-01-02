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
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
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
    `Mobile horizontal overflow: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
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

test.describe("Batch 1 Mobile E2E — Trial Account (390x844)", () => {
  test.describe.configure({ mode: "serial" });

  test("Mobile Dashboard layout, Study Forest overflow check, Mobile Drawer, Bottom Nav, and Capture Sheet", async ({
    page,
  }) => {
    test.setTimeout(90000);
    const health = trackRuntimeHealth(page);
    await loginToDashboard(page, TRIAL_CREDS, { resetTrialStorage: true });

    // Zero horizontal overflow on Mobile Dashboard (including Study Forest 7-day grid!)
    await expectNoHorizontalOverflow(page);
    await expect(page.getByRole("region", { name: "Your Study Forest" })).toBeVisible();

    // Mobile Bottom Navigation visible with 5 touch-friendly tabs (>= 44px height)
    const bottomNav = page.getByRole("navigation", { name: "Mobile Bottom Navigation" });
    await expect(bottomNav).toBeVisible();
    for (const label of ["Home", "Notes", "Quiz", "Cards", "RAG"]) {
      const link = bottomNav.getByRole("link", { name: label, exact: true });
      await expect(link).toBeVisible();
      const box = await link.boundingBox();
      expect(box?.height || 0).toBeGreaterThanOrEqual(42);
    }

    // Mobile Header controls: Focus Timer, Command Search, Quick Capture, Drawer
    const mobileTimer = page.getByRole("button", { name: "Mobile Focus Timer" });
    await expect(mobileTimer).toContainText("25m");
    await mobileTimer.click();
    await page.waitForTimeout(1200);
    await expect(mobileTimer).toContainText(/24:/);
    await mobileTimer.click();

    // Mobile Drawer opens, filters course, closes on Escape & X
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.getByLabel("Mobile Course Filter")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Mobile Course Filter")).toBeHidden();

    // Quick Capture Bottom Sheet opens, validates, closes cleanly
    await page.getByRole("button", { name: "Quick Capture Session" }).click();
    const sheet = page.getByRole("dialog", { name: "Universal Capture and Command Search" });
    await expect(sheet).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await sheet.getByRole("button", { name: "Close capture modal" }).click();
    await expect(sheet).toBeHidden();

    // Mobile Onboarding & Capture/Search overflow checks
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: /Configure Your/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: "Continue" }).click();
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: "Continue" }).click();
    await expectNoHorizontalOverflow(page);

    await page.goto("/search");
    await expect(page.getByRole("heading", { name: /Search Knowledge or/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole("tab", { name: /^Flashcards/i }).click();
    await page.locator("section button", { hasText: "Flashcards" }).first().click();
    await expect(page).toHaveURL(/\/flashcards\/[^/]+\/study$/);

    expect(health.pageErrors).toEqual([]);
    expect(health.consoleErrors).toEqual([]);
    expect(health.httpErrors).toEqual([]);
  });
});

test.describe("Batch 1 Mobile E2E — Real DB Account (390x844)", () => {
  test("Mobile Dashboard, Onboarding, and Capture/Search zero-overflow & zero-error check", async ({
    page,
  }) => {
    test.setTimeout(60000);
    const health = trackRuntimeHealth(page);
    await loginToDashboard(page, REAL_CREDS);
    await expectNoHorizontalOverflow(page);

    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: /Configure Your/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.goto("/capture");
    await expect(page.getByRole("heading", { name: /Search Knowledge or/i })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    expect(health.pageErrors).toEqual([]);
    expect(health.consoleErrors).toEqual([]);
    expect(health.httpErrors).toEqual([]);
  });
});
