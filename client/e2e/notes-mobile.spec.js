/* global process */
import { test, expect } from "@playwright/test";

const BASE_URL = process.env.E2E_BASE_URL || process.env.BASE_URL || "http://127.0.0.1:5173";

const TRIAL_USER = {
  email: process.env.E2E_TRIAL_EMAIL || "trialtask@studeq.app",
  password: process.env.E2E_TRIAL_PASSWORD || "TrialTask@123",
};

const REAL_USER = {
  email: process.env.E2E_REAL_EMAIL || "qa.e2e.tester@studeq.app",
  password: process.env.E2E_REAL_PASSWORD || "QaTester@123",
};

const MOBILE_390 = { width: 390, height: 844 };
const REFLOW_320 = { width: 320, height: 568 };

test.use({
  baseURL: BASE_URL,
  viewport: MOBILE_390,
  hasTouch: true,
});

// Keep serial within this file to minimize auth logins and isolate DB mutations cleanly.
test.describe.configure({ mode: "serial" });

function attachErrorWatchers(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err));
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  return {
    assertClean() {
      expect(pageErrors, `Unexpected page errors: ${pageErrors.join("; ")}`).toEqual([]);
      expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join("; ")}`).toEqual([]);
      expect(failedRequests, `Unexpected HTTP >=400 errors: ${failedRequests.join("; ")}`).toEqual([]);
    },
  };
}

async function expectNoHorizontalOverflow(page) {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
    )
    .toBe(true);
}

async function expectMinTouchTarget(locator, minW = 24, minH = 24) {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  expect(box.width).toBeGreaterThanOrEqual(minW);
  expect(box.height).toBeGreaterThanOrEqual(minH);
}

async function expectAboveBottomNav(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const nav = page.getByRole("navigation", { name: "Mobile Bottom Navigation" });
  const [navBox, targetBox] = await Promise.all([nav.boundingBox(), locator.boundingBox()]);
  expect(navBox).not.toBeNull();
  expect(targetBox).not.toBeNull();
  expect(targetBox.y + targetBox.height).toBeLessThanOrEqual(navBox.y + 2);
}

async function expectTappableInsideViewport(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const hit = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const topEl = document.elementFromPoint(cx, cy);
    return {
      inBounds: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
      clickable: Boolean(topEl && (topEl === el || el.contains(topEl))),
    };
  });
  expect(hit.inBounds).toBe(true);
  expect(hit.clickable).toBe(true);
}

async function expectKeyboardFocusVisible(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const rest = await locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      outlineStyle: s.outlineStyle,
      outlineWidth: parseFloat(s.outlineWidth) || 0,
      boxShadow: s.boxShadow,
      borderColor: s.borderColor,
    };
  });
  await locator.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect
    .poll(() =>
      page.evaluate((prev) => {
        const el = document.activeElement;
        if (!el) return { hasRing: false, obscured: true };
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const cx = Math.min(window.innerWidth - 2, Math.max(2, r.left + r.width / 2));
        const cy = Math.min(window.innerHeight - 2, Math.max(2, r.top + r.height / 2));
        const hit = document.elementFromPoint(cx, cy);
        const outlineWidth = parseFloat(s.outlineWidth) || 0;
        const hasRing =
          (s.outlineStyle !== "none" && outlineWidth > 0) ||
          (s.boxShadow && s.boxShadow !== "none" && s.boxShadow !== prev.boxShadow) ||
          s.borderColor !== prev.borderColor;
        return {
          hasRing,
          obscured: !(hit && (hit === el || el.contains(hit))),
        };
      }, rest)
    )
    .toEqual({ hasRing: true, obscured: false });
}

async function createAuthStorageState(browser, creds) {
  const context = await browser.newContext({ baseURL: BASE_URL, viewport: MOBILE_390, hasTouch: true });
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("University or Personal Email").fill(creds.email);
  await page.getByLabel("Password", { exact: true }).fill(creds.password);
  await page.getByRole("button", { name: /Log in to Studio/i }).click();
  await expect(page).toHaveURL(/\/(dashboard|notes|onboarding)/, { timeout: 15000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

async function verifySharedLinkPublicly(browser, shareHref, expectedTitle) {
  const anonCtx = await browser.newContext({ baseURL: BASE_URL, viewport: REFLOW_320, hasTouch: true });
  const anonPage = await anonCtx.newPage();
  const anonWatchers = attachErrorWatchers(anonPage);
  await anonPage.goto(shareHref);
  await expect(anonPage.getByText("Read-Only View")).toBeVisible();
  await expect(anonPage.getByRole("heading", { name: expectedTitle })).toBeVisible();
  await expectNoHorizontalOverflow(anonPage);
  anonWatchers.assertClean();
  await anonCtx.close();
}

class MobileNotesPage {
  constructor(page) {
    this.page = page;
    this.heading = page.getByRole("heading", { name: /Notes & Concept Maps/i });
    this.curatedLibraryBtn = page.getByRole("button", { name: /Curated Library|Hide Catalog/i });
    this.slideStudioBtn = page.getByRole("button", { name: /Slide Studio|Hide Slides/i });
    this.todaysNoteBtn = page.getByRole("button", { name: /Today's Note/i });
    this.writeNoteBtn = page.getByRole("button", { name: /^Write Note$/i });
    this.newSynthesizedBtn = page.getByRole("button", { name: /New Synthesized Note/i });
    this.searchInput = page.getByPlaceholder("Filter notes by title or topic...");
    this.sortSelect = page.getByLabel("Sort notes by");
    this.sortDirBtn = page.getByRole("button", { name: /Sort direction/i });
    this.newFolderBtn = page.getByRole("button", { name: /\+ New Folder/i });
    this.hamburgerBtn = page.getByRole("button", { name: "Open navigation menu" });
    this.closeDrawerBtn = page.getByRole("button", { name: "Close navigation menu" });
    this.bottomNav = page.getByRole("navigation", { name: "Mobile Bottom Navigation" });
  }

  async goto() {
    await this.page.goto("/notes");
    await expect(this.heading).toBeVisible({ timeout: 15000 });
    await expect(this.page.getByRole("status", { name: /Loading workspace/i })).toBeHidden({ timeout: 10000 });
    await expect(this.page.getByLabel("Loading notes")).toBeHidden({ timeout: 15000 });
  }

  async openDrawerAndVerify() {
    await expectMinTouchTarget(this.hamburgerBtn, 36, 36);
    await this.hamburgerBtn.click();
    await expect(this.page.getByLabel("Mobile Course Filter")).toBeVisible();
    await expectNoHorizontalOverflow(this.page);
    await this.closeDrawerBtn.click();
    await expect(this.page.getByLabel("Mobile Course Filter")).toBeHidden();
  }

  async createFolder(name, hex = "#2563eb") {
    await this.newFolderBtn.click();
    const swatch = this.page.getByRole("button", { name: `Select color ${hex}` });
    await expectMinTouchTarget(swatch, 24, 24);
    await swatch.click();
    await this.page.getByLabel("Folder name").fill(name);
    await this.page.getByRole("button", { name: /^Save$/i }).click();
    await expect(this.page.getByRole("button", { name: new RegExp(`^${name}\\s+\\d+$`, "i") })).toBeVisible({ timeout: 10000 });
  }

  async renameFolder(oldName, newName) {
    const renameBtn = this.page.getByRole("button", { name: `Rename ${oldName}` });
    await expectMinTouchTarget(renameBtn, 24, 24);
    await renameBtn.click();
    await this.page.getByLabel("Edit folder name").fill(newName);
    await this.page.getByRole("button", { name: "Save folder name" }).click();
    await expect(this.page.getByRole("button", { name: new RegExp(`^${newName}\\s+\\d+$`, "i") })).toBeVisible({ timeout: 10000 });
  }

  async deleteFolder(name) {
    const delBtn = this.page.getByRole("button", { name: `Delete ${name}` });
    await expectMinTouchTarget(delBtn, 24, 24);
    await delBtn.click();
    await expect(this.page.getByText(/Notes in this folder will move to/i)).toBeVisible();
    await this.page.getByRole("button", { name: "Confirm Delete" }).click();
    await expect(this.page.getByRole("button", { name: new RegExp(`^${name}\\s+\\d+$`, "i") })).toBeHidden({ timeout: 10000 });
  }

  async createManualNote({ title, course = "Organic Chemistry II", summary, cue, heading, body, takeaway }) {
    await this.writeNoteBtn.click();
    await expect(this.page).toHaveURL(/\/notes\/new$/);
    await expect(this.page.getByRole("heading", { name: /Create New Note/i })).toBeVisible();
    await expectNoHorizontalOverflow(this.page);

    await this.page.getByLabel(/Note Title/i).fill(title);
    await this.page.getByLabel(/^Course$/i).fill(course);
    if (summary) await this.page.getByLabel(/Summary Overview/i).fill(summary);
    if (cue) await this.page.getByLabel("Recall cue 1").fill(cue);
    if (heading) await this.page.getByLabel("Section 1 heading").fill(heading);
    if (body) await this.page.getByLabel("Section 1 body").fill(body);
    if (takeaway) await this.page.getByLabel(/Summary Synthesis/i).fill(takeaway);

    const submitBtn = this.page.getByRole("button", { name: /^Create Note$/i });
    await expectAboveBottomNav(this.page, submitBtn);
    await submitBtn.click();
    await expect(this.page).toHaveURL(/\/notes\/(?!new)[^/]+$/, { timeout: 15000 });
    await expect(this.page.getByRole("heading", { name: title })).toBeVisible({ timeout: 10000 });
  }
}

class MobileNoteDetailPage {
  constructor(page) {
    this.page = page;
    this.backLink = page.getByRole("link", { name: "All Notes" });
    this.cornellTab = page.getByRole("tab", { name: /Cornell View/i });
    this.outlineTab = page.getByRole("tab", { name: /Outline/i });
    this.bionicTab = page.getByRole("tab", { name: /Bionic Reading/i });
    this.focusBtn = page.getByRole("button", { name: /Focused Reading/i });
    this.editBtn = page.getByRole("button", { name: /^Edit Note$/i });
    this.historyBtn = page.getByRole("button", { name: /Version History/i });
    this.mindMapBtn = page.getByRole("button", { name: /Mind Map View/i });
    this.convertQuizBtn = page.getByRole("button", { name: /Convert to Quiz/i });
    this.shareBtn = page.getByRole("button", { name: /^Share$/i });
    this.deleteBtn = page.getByRole("button", { name: "Delete note" });
  }

  async verifyTabsAndFocusedReading() {
    await expect(this.cornellTab).toHaveAttribute("aria-selected", "true");
    await this.outlineTab.click();
    await expect(this.page.getByRole("heading", { name: /Hierarchical Study Outline/i })).toBeVisible();
    await this.bionicTab.click();
    await expect(this.page.getByText(/Bionic Reading Mode/i)).toBeVisible();
    await this.cornellTab.click();

    await this.focusBtn.click();
    const exitFocusBtn = this.page.getByRole("button", { name: /Exit Focused Reading/i });
    await expectMinTouchTarget(exitFocusBtn, 32, 32);
    await expectNoHorizontalOverflow(this.page);
    await exitFocusBtn.click();
    await expect(this.historyBtn).toBeVisible();
  }

  async editAndSave({ title, summary }) {
    await this.editBtn.click();
    await expect(this.page).toHaveURL(/\/notes\/[^/]+\/edit$/);
    await expect(this.page.getByRole("heading", { name: /Edit Cornell Note/i })).toBeVisible();
    await expectNoHorizontalOverflow(this.page);
    if (title) await this.page.getByLabel(/Note Title/i).fill(title);
    if (summary) await this.page.getByLabel(/Summary Overview/i).fill(summary);
    const saveBtn = this.page.getByRole("button", { name: /^Save Changes$/i });
    await expectAboveBottomNav(this.page, saveBtn);
    await saveBtn.click();
    await expect(this.page).toHaveURL(/\/notes\/[^/]+$/, { timeout: 15000 });
    if (title) await expect(this.page.getByRole("heading", { name: title })).toBeVisible({ timeout: 10000 });
  }

  async deleteCurrentNote() {
    await this.deleteBtn.click();
    const confirmBtn = this.page.getByRole("button", { name: "Confirm Delete" });
    await expectAboveBottomNav(this.page, confirmBtn);
    await confirmBtn.click();
    await expect(this.page).toHaveURL(/\/notes$/, { timeout: 15000 });
  }
}

class MobileMindMapPage {
  constructor(page) {
    this.page = page;
    this.svg = page.getByLabel("Concept Mind Map");
    this.zoomOutBtn = page.getByRole("button", { name: "Zoom out mind map" });
    this.zoomInBtn = page.getByRole("button", { name: "Zoom in mind map" });
    this.regenerateBtn = page.getByRole("button", { name: /Regenerate Map/i });
    this.drawerHeading = page.getByText(/Node Concept Drawer/i);
  }

  async verifyMobileMindMap() {
    await expect(this.svg).toBeVisible();
    await expect(this.drawerHeading).toBeVisible();
    await expectNoHorizontalOverflow(this.page);

    await expectMinTouchTarget(this.zoomOutBtn, 24, 24);
    await expectMinTouchTarget(this.zoomInBtn, 24, 24);
    await this.zoomInBtn.click();
    await expect(this.page.getByText("110%")).toBeVisible();
    await expectNoHorizontalOverflow(this.page);
    await this.zoomOutBtn.click();
    await expect(this.page.getByText("100%")).toBeVisible();

    const [svgBox, drawerBox] = await Promise.all([
      this.svg.boundingBox(),
      this.drawerHeading.boundingBox(),
    ]);
    expect(svgBox).not.toBeNull();
    expect(drawerBox).not.toBeNull();
    expect(drawerBox.y).toBeGreaterThan(svgBox.y + svgBox.height - 8);

    const nodes = this.svg.getByRole("button");
    await expect(nodes.first()).toBeVisible();
    const secondNode = nodes.nth(1);
    if ((await nodes.count()) > 1) {
      await expect(secondNode).toHaveAccessibleName(/.+/);
      await secondNode.focus();
      await this.page.keyboard.press("Enter");
      const label = (await secondNode.getAttribute("aria-label")).replace(/^Inspect concept:\s*/i, "");
      await expect(this.page.getByRole("heading", { level: 2, name: label })).toBeVisible();
    }
  }
}

let trialStorageState;
let realStorageState;

test.beforeAll(async ({ browser }) => {
  trialStorageState = await createAuthStorageState(browser, TRIAL_USER);
  realStorageState = await createAuthStorageState(browser, REAL_USER);
});

test.describe("Mobile Notes & Mind Maps QA — Trial User", () => {
  let context;
  let page;
  let watchers;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      baseURL: BASE_URL,
      storageState: trialStorageState,
      viewport: MOBILE_390,
      hasTouch: true,
    });
    page = await context.newPage();
    watchers = attachErrorWatchers(page);
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("mobile chrome, bottom nav active state, and 320px reflow stay overflow-free", async () => {
    const notesPage = new MobileNotesPage(page);
    await notesPage.goto();

    await expect(notesPage.bottomNav).toBeVisible();
    await expect(notesPage.bottomNav.getByRole("link", { name: "Notes" })).toHaveAttribute("aria-current", "page");
    await expectNoHorizontalOverflow(page);
    await notesPage.openDrawerAndVerify();
    await expectAboveBottomNav(page, page.getByRole("link", { name: "Upgrade Plan" }));

    await page.setViewportSize(REFLOW_320);
    await expectNoHorizontalOverflow(page);
    await expectMinTouchTarget(notesPage.hamburgerBtn, 36, 36);
    await expectMinTouchTarget(notesPage.curatedLibraryBtn, 24, 24);
    await expectMinTouchTarget(notesPage.slideStudioBtn, 24, 24);
    await expectMinTouchTarget(notesPage.todaysNoteBtn, 24, 24);
    await expectMinTouchTarget(notesPage.writeNoteBtn, 24, 24);
    await expectMinTouchTarget(notesPage.newSynthesizedBtn, 24, 24);
    watchers.assertClean();
  });

  test("FolderSidebarStrip CRUD, touch targets, and search/sort wrap cleanly", async () => {
    const notesPage = new MobileNotesPage(page);
    await notesPage.goto();

    await expectMinTouchTarget(page.getByRole("button", { name: /Organic Chemistry/i }).first(), 24, 24);
    await expectMinTouchTarget(page.getByRole("button", { name: "Rename Organic Chemistry" }), 24, 24);
    await expectMinTouchTarget(page.getByRole("button", { name: "Delete Organic Chemistry" }), 24, 24);

    await notesPage.createFolder("Mobile Physics", "#2563eb");
    await notesPage.renameFolder("Mobile Physics", "Mobile Mechanics");
    await notesPage.deleteFolder("Mobile Mechanics");

    await notesPage.searchInput.fill("SN2");
    await expect(page.getByRole("heading", { name: /Organic Chemistry Reaction Mechanisms/i })).toBeVisible();
    await notesPage.searchInput.fill("");
    await notesPage.sortSelect.selectOption("title");
    await notesPage.sortDirBtn.click();
    await expectNoHorizontalOverflow(page);
    watchers.assertClean();
  });

  test("NoteActionMenu opens as mobile bottom sheet above bottom nav and covers all actions", async () => {
    const notesPage = new MobileNotesPage(page);
    await notesPage.goto();

    const lastActionBtn = page.getByRole("button", { name: "Note actions" }).last();
    await lastActionBtn.scrollIntoViewIfNeeded();
    await lastActionBtn.click();

    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await page.getByRole("menuitem", { name: /Move to folder/i }).click();

    const shareItem = page.getByRole("menuitem", { name: /Share link/i });
    const deleteItem = page.getByRole("menuitem", { name: /^Delete$/i });
    await expectTappableInsideViewport(page, shareItem);
    await expectTappableInsideViewport(page, deleteItem);

    await deleteItem.click();
    await expect(page.getByRole("button", { name: "Confirm Delete" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();

    await shareItem.click();
    await expect(page.getByText(/Share link copied/i)).toBeVisible();
    watchers.assertClean();
  });

  test("Curated Library clones Note Pack as Cornell Note and Slide Studio validates & persists", async () => {
    const notesPage = new MobileNotesPage(page);
    await notesPage.goto();

    await notesPage.curatedLibraryBtn.click();
    const catalog = page.getByRole("region", { name: "Curated Study Catalog" });
    await expect(catalog).toBeVisible();
    await catalog.getByRole("button", { name: "Note Pack", exact: true }).click();
    await catalog.getByRole("button", { name: /Clone to My Workspace/i }).first().click();
    await expect(catalog.getByRole("button", { name: "Open Cloned Note" })).toBeVisible();
    await notesPage.curatedLibraryBtn.click();

    await notesPage.slideStudioBtn.click();
    const slideRegion = page.getByRole("region", { name: "AI Slide Deck Studio" });
    await slideRegion.getByRole("button", { name: /Generate Slide Deck/i }).click();
    await expect(slideRegion.getByRole("alert")).toBeVisible();

    await slideRegion.getByLabel("Presentation topic or title").fill("SN2 Kinetics Slides");
    await slideRegion.getByLabel("Lecture notes or key points").fill(
      "Concerted backside attack with 100% Walden inversion favored by polar aprotic solvents."
    );
    await slideRegion.getByRole("button", { name: /Generate Slide Deck/i }).click();
    await expect(slideRegion.getByRole("button", { name: "Next slide" })).toBeVisible();

    await notesPage.slideStudioBtn.click();
    await notesPage.slideStudioBtn.click();
    await expect(slideRegion.getByRole("button", { name: /Export Printable HTML/i })).toBeVisible();

    await page.setViewportSize(REFLOW_320);
    await expectNoHorizontalOverflow(page);
    watchers.assertClean();
  });

  test("Manual create, edit, Bionic KaTeX math, Version History restore, Focused Reading, and focus rings pass", async () => {
    const notesPage = new MobileNotesPage(page);
    const detailPage = new MobileNoteDetailPage(page);
    await notesPage.goto();

    await expectKeyboardFocusVisible(page, notesPage.curatedLibraryBtn);
    await notesPage.createManualNote({
      title: "Mobile Trial Kinetics",
      summary: "Energy relation $E = mc^2$ in reaction states.",
      cue: "What is the rate formula?",
      heading: "Rate Expression",
      body: "Energy equation $E = mc^2$ governs relativistic state energy.",
      takeaway: "Use rate law and $E = mc^2$ together.",
    });

    await detailPage.bionicTab.click();
    await expect(page.getByText(/Bionic Reading Mode/i)).toBeVisible();
    await expect(page.getByTestId("inline-math").first()).toBeVisible();
    await expect(page.getByText("$E = mc^2$")).toBeHidden();
    await detailPage.cornellTab.click();

    await detailPage.editAndSave({ title: "Mobile Trial Kinetics v2" });

    await detailPage.historyBtn.click();
    const historyDialog = page.getByRole("dialog", { name: /Note Version History/i });
    await expect(historyDialog).toBeVisible();
    const restoreBtn = historyDialog.getByRole("button", { name: /Restore/i }).first();
    await expectTappableInsideViewport(page, restoreBtn);
    await restoreBtn.click();
    await expect(historyDialog.getByText(/Snapshot restored/i)).toBeVisible();
    await page.getByRole("button", { name: "Close version history" }).click();

    await detailPage.verifyTabsAndFocusedReading();

    await page.setViewportSize(REFLOW_320);
    await expectNoHorizontalOverflow(page);
    watchers.assertClean();
  });

  test("Mind Map SVG scales, zooms, and stacks Node Concept Drawer cleanly on 390px and 320px", async () => {
    const notesPage = new MobileNotesPage(page);
    const mindMapPage = new MobileMindMapPage(page);
    await notesPage.goto();

    await page.getByRole("button", { name: /^Map$/i }).first().click();
    await expect(page).toHaveURL(/\/notes\/.+\/mindmap/);

    await mindMapPage.verifyMobileMindMap();
    await expectAboveBottomNav(page, page.getByRole("button", { name: /Quiz on/i }));

    await page.setViewportSize(REFLOW_320);
    await expectNoHorizontalOverflow(page);
    watchers.assertClean();
  });
});

test.describe("Mobile Notes & Mind Maps QA — Real DB User & Public Share", () => {
  let context;
  let page;
  let watchers;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      baseURL: BASE_URL,
      storageState: realStorageState,
      viewport: MOBILE_390,
      hasTouch: true,
    });
    page = await context.newPage();
    watchers = attachErrorWatchers(page);
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("real user folder CRUD + manual note create/edit/restore/share/delete persist and clean up on mobile", async ({
    browser,
  }) => {
    test.setTimeout(60000);
    const suffix = Date.now().toString().slice(-5);
    const folderName = `MobFolder-${suffix}`;
    const noteTitle = `MobNote-${suffix}`;
    const editedTitle = `MobNoteEdited-${suffix}`;

    const notesPage = new MobileNotesPage(page);
    const detailPage = new MobileNoteDetailPage(page);
    await notesPage.goto();
    await expectNoHorizontalOverflow(page);

    await notesPage.createFolder(folderName, "#2563eb");
    await notesPage.createManualNote({
      title: noteTitle,
      course: "Organic Chemistry II",
      summary: "Real DB mobile manual note summary with $E = mc^2$.",
      cue: "Key mobile cue?",
      heading: "Core Mechanism",
      body: "Concerted pathway verified on mobile with $E = mc^2$.",
      takeaway: "Verified end to end.",
    });

    await detailPage.editAndSave({ title: editedTitle, summary: "Updated summary v2" });
    await page.reload();
    await expect(page.getByRole("heading", { name: editedTitle })).toBeVisible({ timeout: 15000 });

    await detailPage.historyBtn.click();
    const historyDialog = page.getByRole("dialog", { name: /Note Version History/i });
    await expect(historyDialog).toBeVisible();
    await historyDialog.getByRole("button", { name: /Restore/i }).first().click();
    await expect(historyDialog.getByText(/Snapshot restored/i)).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Close version history" }).click();
    await expect(page.getByRole("heading", { name: noteTitle })).toBeVisible({ timeout: 10000 });

    await detailPage.shareBtn.click();
    const openSharedLink = page.getByRole("link", { name: /Open Shared View/i });
    await expect(openSharedLink).toBeVisible({ timeout: 10000 });
    const shareHref = await openSharedLink.getAttribute("href");
    expect(shareHref).toMatch(/^\/shared\/notes\/.+/);
    await verifySharedLinkPublicly(browser, shareHref, noteTitle);

    await detailPage.deleteCurrentNote();
    await notesPage.deleteFolder(folderName);
    watchers.assertClean();
  });

  test("real user Today's Note, Mind Map, and 320px reflow render without errors", async () => {
    const notesPage = new MobileNotesPage(page);
    const detailPage = new MobileNoteDetailPage(page);
    const mindMapPage = new MobileMindMapPage(page);
    await notesPage.goto();

    await notesPage.todaysNoteBtn.click();
    await expect(page).toHaveURL(/\/notes\/[a-f0-9]+/i, { timeout: 15000 });
    await expect(detailPage.cornellTab).toBeVisible({ timeout: 10000 });
    await expectNoHorizontalOverflow(page);

    await detailPage.mindMapBtn.click();
    await expect(page).toHaveURL(/\/notes\/.+\/mindmap/, { timeout: 15000 });
    await mindMapPage.verifyMobileMindMap();

    await page.setViewportSize(REFLOW_320);
    await expectNoHorizontalOverflow(page);
    await expectMinTouchTarget(notesPage.hamburgerBtn, 36, 36);
    watchers.assertClean();
  });
});
