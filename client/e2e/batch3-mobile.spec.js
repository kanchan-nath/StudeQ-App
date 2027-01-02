import { test, expect } from "@playwright/test";

const REAL_EMAIL = "qa.e2e.tester@studeq.app";
const REAL_PASS = "QaTester@123";
const TRIAL_EMAIL = "trialtask@studeq.app";
const TRIAL_PASS = "TrialTask@123";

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
  expect(overflow, `Horizontal overflow on ${label} (390px): ${overflow}px`).toBeLessThanOrEqual(2);
}

async function loginAs(page, email, password) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.locator('input[type="email"], input[name="email"]').first().fill(email);
  await page.locator('input[type="password"], input[name="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 25000 });
}

test.describe("Batch 3 Mobile (390x844) — RAG Notebooks & Audio Podcasts", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Mobile Real DB: Paste Notebook -> 3-Tab Switcher -> Real RAG Q&A -> Citation Auto-Switch -> Podcasts -> Cleanup", async ({ page }) => {
    const { consoleErrors, pageErrors, httpErrors } = attachErrorGuards(page);
    const title = "Mobile QA Osmosis Note";

    await loginAs(page, REAL_EMAIL, REAL_PASS);
    await page.goto("/rag", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "mobile /rag");

    // Create a real Paste notebook on mobile
    await page.getByRole("button", { name: /Paste Text/i }).click();
    await page.locator('input[placeholder*="Document title"]').fill(title);
    await page.locator("textarea").first().fill(
      "Osmosis is the passive movement of water molecules across a selectively permeable membrane from a region of lower solute concentration to higher solute concentration. Aquaporins facilitate rapid water transport."
    );
    await page.getByRole("button", { name: /Index Source for Cited RAG/i }).click();
    await page.waitForURL(/\/rag\/.+/, { timeout: 30000 });
    await assertNoHorizontalOverflow(page, "mobile /rag/:id chat tab");

    // Mobile 3-tab switcher: Sources -> Cited Chat -> Source/Studio
    await page.getByRole("button", { name: /^Sources \(/i }).click();
    await expect(page.getByRole("complementary", { name: "Notebook Sources" })).toBeVisible();
    await assertNoHorizontalOverflow(page, "mobile /rag/:id sources tab");

    await page.getByRole("button", { name: /^Cited Chat$/i }).click();
    const qInput = page.locator('input[placeholder*="Ask a question grounded"]');
    await qInput.fill("What proteins facilitate rapid water transport during osmosis?");
    await page.getByRole("button", { name: "Send RAG query" }).click();
    await expect(page.getByText(/Aquaporins/i).first()).toBeVisible({ timeout: 35000 });

    // Click citation pill -> should auto-switch mobile tab to Source Inspector
    const citeBtn = page.locator("button", { hasText: /^\[p\.\s*\d+\]$/ }).first();
    if (await citeBtn.isVisible()) {
      await citeBtn.click();
      await expect(page.getByText(/Viewing Cited Page/i)).toBeVisible();
      await assertNoHorizontalOverflow(page, "mobile /rag/:id source inspector");
    }

    // Switch to Notebook Studio tab on mobile
    await page.getByRole("button", { name: /Notebook Studio/i }).click();
    await assertNoHorizontalOverflow(page, "mobile /rag/:id studio tab");

    // Check /podcasts mobile layout
    await page.goto("/podcasts", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "mobile /podcasts");

    // Cleanup created notebook(s)
    await page.goto("/rag", { waitUntil: "networkidle" });
    const deleteBtns = page.getByRole("button", { name: `Delete notebook ${title}` });
    while ((await deleteBtns.count()) > 0) {
      const before = await deleteBtns.count();
      await deleteBtns.first().click();
      await page.getByRole("button", { name: `Confirm delete notebook ${title}` }).first().click();
      await expect(deleteBtns).toHaveCount(before - 1, { timeout: 15000 });
    }
    await expect(page.getByRole("heading", { name: title })).toHaveCount(0, { timeout: 15000 });

    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(httpErrors, `HTTP errors: ${httpErrors.join(" | ")}`).toEqual([]);
  });

  test("Mobile Trial: Responsive Layout & Zero Overflow Across RAG, Tutor & Podcasts", async ({ page }) => {
    const { consoleErrors, pageErrors, httpErrors } = attachErrorGuards(page);

    await loginAs(page, TRIAL_EMAIL, TRIAL_PASS);
    await page.evaluate(() => localStorage.removeItem("studeq_workspace_trial_v1"));

    for (const route of ["/rag", "/notebook", "/tutor", "/podcasts"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await assertNoHorizontalOverflow(page, `mobile trial ${route}`);
    }

    expect(consoleErrors, `Console errors: ${consoleErrors.join(" | ")}`).toEqual([]);
    expect(pageErrors, `Page errors: ${pageErrors.join(" | ")}`).toEqual([]);
    expect(httpErrors, `HTTP errors: ${httpErrors.join(" | ")}`).toEqual([]);
  });
});
