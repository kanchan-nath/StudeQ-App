import { test, expect } from "@playwright/test";

async function stubAuthAndApi(page) {
  await page.route("**/api/auth/me", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          id: "u1",
          name: "Kanchan Nath",
          email: "kanchan@studeq.app",
          planId: "free",
        },
      }),
    });
  });

  await page.route("**/api/**", async (route) => {
    if (route.request().url().includes("/api/auth/me")) {
      return route.fallback();
    }
    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ message: "Local workspace fallback active" }),
    });
  });
}

test.describe("StudeQ Private Workspace E2E (Desktop 1440px & Mobile 390px)", () => {
  test.beforeEach(async ({ page }) => {
    await stubAuthAndApi(page);
  });

  test("Synchronized AppShell renders cleanly with zero horizontal overflow", async ({ page, isMobile }) => {
    await page.goto("/dashboard");

    await expect(page.getByRole("heading", { name: /What are we mastering today/i })).toBeVisible();
    await expect(page.getByText(/StudeQ Workspace · © 2026 StudeQ Inc\./i)).toBeVisible();

    if (isMobile) {
      await expect(page.getByLabel("Mobile Bottom Navigation")).toBeVisible();
      await page.getByLabel("Open navigation menu").click();
      await expect(page.getByLabel("Mobile Course Filter")).toBeVisible();
      await page.getByLabel("Close navigation menu").click();
    } else {
      await expect(page.getByLabel("Workspace Sidebar")).toBeVisible();
      await expect(page.getByRole("button", { name: /^New Session$/i })).toBeVisible();
    }

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow).toBe(false);
  });

  test("Batch 1 -> Batch 8 interactive synthesis, notes bionic/mindmap, RAG citation, FSRS, Quiz, Billing & Paywall", async ({ page }) => {
    await page.goto("/dashboard");

    // 1B -> 8A Motion Loader -> 2B Note Studio
    await page.getByPlaceholder(/Drop your syllabus/i).fill("Reaction Coordinates");
    await page.getByRole("button", { name: /^Synthesize$/i }).click();
    await expect(page.getByRole("heading", { name: /Reaction Coordinates/i })).toBeVisible({ timeout: 5000 });

    // 2B Bionic Reading & 2C Mind Map
    await page.getByRole("tab", { name: /Bionic Reading/i }).click();
    await expect(page.getByText(/Bionic Reading Mode/i)).toBeVisible();
    await page.getByRole("button", { name: /Mind Map View/i }).click();
    await expect(page.getByText(/Node Concept Drawer/i)).toBeVisible();

    // 3B RAG Citation Click
    await page.goto("/rag/rag-chem-ch7");
    await page.getByRole("button", { name: "[p. 19]" }).click();
    await expect(page.getByText(/Viewing Cited Page \[p\. 19\]/i).first()).toBeVisible();

    // 4C FSRS Flip & Grading + 4D Occlusion
    await page.goto("/flashcards/deck-chem-fsrs/study");
    await page.getByRole("button", { name: /Reveal Answer/i }).click();
    await page.getByRole("button", { name: /Good/i }).click();
    await expect(page.getByText(/Card 2 of/i)).toBeVisible();

    await page.goto("/flashcards/occlusion");
    await page.getByRole("button", { name: /Click to Reveal/i }).first().click();
    await expect(page.getByRole("button", { name: /Nucleophile \(HOMO\)/i })).toBeVisible();

    // 5B Quiz Simulator -> 5C Diagnostics
    await page.goto("/quizzes/quiz-chem-1/run");
    await page.getByRole("button", { name: /C\.\s*6x/i }).click();
    await page.getByRole("button", { name: /Submit Exam & View Diagnostics/i }).click();
    await expect(page.getByText(/Quiz Diagnostics Report/i)).toBeVisible();

    // 8B Paywall + 8C Error Studio
    await page.goto("/error-studio");
    await page.getByRole("button", { name: /Simulate 429 Error Banner/i }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await page.getByRole("button", { name: /Retry & Sync/i }).click();
    await expect(page.getByRole("alert")).toBeHidden();

    await page.getByRole("button", { name: /Preview 8B Paywall Sheet/i }).click();
    await page.getByPlaceholder(/SCHOLAR20/i).fill("SCHOLAR20");
    await expect(page.getByText(/20% OFF Applied/i)).toBeVisible();
  });
});
