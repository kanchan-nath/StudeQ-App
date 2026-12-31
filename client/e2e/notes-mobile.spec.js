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

// Keep serial within this file so auth logins stay minimal (2 total) under loopback rate limits.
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
      page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))
    )
    .toSatisfy(({ scrollWidth, innerWidth }) => scrollWidth <= innerWidth + 1);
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

async function expectKeyboardFocusVisible(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const rest = await locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      outlineStyle: s.outlineStyle,
      outlineWidth: s.outlineWidth,
      boxShadow: s.boxShadow,
      borderColor: s.borderColor,
      backgroundColor: s.backgroundColor,
    };
  });
  await locator.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  const probe = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const cx = Math.min(window.innerWidth - 2, Math.max(2, r.left + r.width / 2));
    const cy = Math.min(window.innerHeight - 2, Math.max(2, r.top + r.height / 2));
    const hit = document.elementFromPoint(cx, cy);
    return {
      outlineStyle: s.outlineStyle,
      outlineWidth: parseFloat(s.outlineWidth) || 0,
      boxShadow: s.boxShadow,
      borderColor: s.borderColor,
      backgroundColor: s.backgroundColor,
      obscured: !(hit && (hit === el || el.contains(hit))),
    };
  });
  expect(probe).not.toBeNull();
  const hasRing =
    (probe.outlineStyle !== "none" && probe.outlineWidth > 0) ||
    (probe.boxShadow && probe.boxShadow !== "none" && probe.boxShadow !== rest.boxShadow) ||
    probe.borderColor !== rest.borderColor;
  expect(hasRing).toBe(true);
  expect(probe.obscured).toBe(false);
}

async function createAuthStorageState(browser, creds) {
  const context = await browser.newContext({ viewport: MOBILE_390, hasTouch: true });
  const page = await context.newPage();
  await page.goto(`${BASE_URL}/login`);
  await page.getByLabel("University or Personal Email").fill(creds.email);
  await page.getByLabel("Password", { exact: true }).fill(creds.password);
  await page.getByRole("button", { name: /Log in to Studio/i }).click();
  await expect(page).toHaveURL(/\/(dashboard|notes|onboarding)/);
  const state = await context.storageState();
  await context.close();
  return state;
}

class MobileNotesPage {
  constructor(page) {
    this.page = page;
    this.heading = page.getByRole("heading", { name: /Notes & Concept Maps/i });
    this.curatedLibraryBtn = page.getByRole("button", { name: /Curated Library|Hide Catalog/i });
    this.slideStudioBtn = page.getByRole("button", { name: /Slide Studio|Hide Slides/i });
    this.todaysNoteBtn = page.getByRole("button", { name: /Today's Note/i });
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
    await expect(this.heading).toBeVisible();
  }

  async openDrawerAndVerify() {
    await expectMinTouchTarget(this.hamburgerBtn, 32, 32);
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
    await expect(this.page.getByRole("button", { name: new RegExp(name, "i") })).toBeVisible();
  }

  async renameFolder(oldName, newName) {
    const renameBtn = this.page.getByRole("button", { name: `Rename ${oldName}` });
    await expectMinTouchTarget(renameBtn, 24, 24);
    await renameBtn.click();
    await this.page.getByLabel("Edit folder name").fill(newName);
    await this.page.getByRole("button", { name: "Save folder name" }).click();
    await expect(this.page.getByRole("button", { name: new RegExp(newName, "i") })).toBeVisible();
  }

  async deleteFolder(name) {
    const delBtn = this.page.getByRole("button", { name: `Delete ${name}` });
    await expectMinTouchTarget(delBtn, 24, 24);
    await delBtn.click();
    await expect(this.page.getByText(/Notes in this folder will move to/i)).toBeVisible();
    await this.page.getByRole("button", { name: "Confirm Delete" }).click();
    await expect(this.page.getByRole("button", { name: new RegExp(name, "i") })).toBeHidden();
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
    this.historyBtn = page.getByRole("button", { name: /Version History/i });
    this.mindMapBtn = page.getByRole("button", { name: /Mind Map View/i });
    this.convertQuizBtn = page.getByRole("button", { name: /Convert to Quiz/i });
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

    // Zoom controls fit and scale without page overflow
    await expectMinTouchTarget(this.zoomOutBtn, 24, 24);
    await expectMinTouchTarget(this.zoomInBtn, 24, 24);
    await this.zoomInBtn.click();
    await expect(this.page.getByText("110%")).toBeVisible();
    await expectNoHorizontalOverflow(this.page);
    await this.zoomOutBtn.click();
    await expect(this.page.getByText("100%")).toBeVisible();

    // Node drawer stacks cleanly below SVG on mobile
    const [svgBox, drawerBox] = await Promise.all([
      this.svg.boundingBox(),
      this.drawerHeading.boundingBox(),
    ]);
    expect(svgBox).not.toBeNull();
    expect(drawerBox).not.toBeNull();
    expect(drawerBox.y).toBeGreaterThan(svgBox.y + svgBox.height - 8);

    // Keyboard accessibility on SVG concept nodes
    const nodes = this.svg.getByRole("button");
    await expect(nodes.first()).toBeVisible();
    const secondNode = nodes.nth(1);
    if ((await nodes.count()) > 1) {
      await secondNode.focus();
      await this.page.keyboard.press("Enter");
      const label = await secondNode.getAttribute("aria-label");
      if (label) {
        await expect(this.page.getByRole("heading", { level: 2, name: label })).toBeVisible();
      }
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
    const notesTab = notesPage.bottomNav.getByRole("link", { name: "Notes" });
    await expect(notesTab).toHaveAttribute("aria-current", "page");
    await expectNoHorizontalOverflow(page);
    await notesPage.openDrawerAndVerify();

    // Verify bottom-most card actions and footer clear bottom nav when scrolled
    await expectAboveBottomNav(page, page.getByRole("link", { name: "Upgrade Plan" }));

    // 320x568 WCAG 1.4.10 Reflow check
    await page.setViewportSize(REFLOW_320);
    await expectNoHorizontalOverflow(page);
    await expectMinTouchTarget(notesPage.hamburgerBtn, 24, 24);
    await expectMinTouchTarget(notesPage.curatedLibraryBtn, 24, 24);
    await expectMinTouchTarget(notesPage.slideStudioBtn, 24, 24);
    await expectMinTouchTarget(notesPage.todaysNoteBtn, 24, 24);
    await expectMinTouchTarget(notesPage.newSynthesizedBtn, 24, 24);
    watchers.assertClean();
  });

  test("FolderSidebarStrip CRUD, touch targets, and search/sort wrap cleanly", async () => {
    const notesPage = new MobileNotesPage(page);
    await notesPage.goto();

    const firstFolderBtn = page.getByRole("button", { name: /Organic Chemistry/i }).first();
    await expectMinTouchTarget(firstFolderBtn, 24, 24);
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

  test("NoteActionMenu remains visible above bottom nav and all actions work on mobile", async () => {
    const notesPage = new MobileNotesPage(page);
    await notesPage.goto();

    const actionButtons = page.getByRole("button", { name: "Note actions" });
    const lastActionBtn = actionButtons.last();
    await lastActionBtn.scrollIntoViewIfNeeded();
    await lastActionBtn.click();

    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await page.getByRole("menuitem", { name: /Move to folder/i }).click();

    const shareItem = page.getByRole("menuitem", { name: /Share link/i });
    const deleteItem = page.getByRole("menuitem", { name: /Delete/i });
    await expect(shareItem).toBeVisible();
    await expect(deleteItem).toBeVisible();
    await expectAboveBottomNav(page, deleteItem);

    await shareItem.click();
    await expect(page.getByText(/Share link copied/i)).toBeVisible();
    watchers.assertClean();
  });

  test("Curated Library and Slide Studio panels fit cleanly on 390px and 320px", async () => {
    const notesPage = new MobileNotesPage(page);
    await notesPage.goto();

    await notesPage.curatedLibraryBtn.click();
    await expect(page.getByRole("region", { name: "Curated Study Catalog" })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    const cloneBtn = page.getByRole("button", { name: /Clone to My Workspace/i }).first();
    await expectAboveBottomNav(page, cloneBtn);
    await notesPage.curatedLibraryBtn.click();

    await notesPage.slideStudioBtn.click();
    const slideRegion = page.getByRole("region", { name: "AI Slide Deck Studio" });
    await expect(slideRegion).toBeVisible();
    await page.getByPlaceholder("Presentation topic or title...").fill("SN2 Kinetics Slides");
    await page.getByPlaceholder("Paste lecture notes or key points to turn into slides...").fill(
      "Concerted backside attack with 100% Walden inversion favored by polar aprotic solvents."
    );
    await page.getByRole("button", { name: /Generate Slide Deck/i }).click();
    await expect(page.getByRole("button", { name: "Next slide" })).toBeVisible();
    await page.getByRole("button", { name: "Next slide" }).click();
    await expect(page.getByText("2 / 5")).toBeVisible();

    await page.setViewportSize(REFLOW_320);
    await expectNoHorizontalOverflow(page);
    watchers.assertClean();
  });

  test("Note Detail tabs, Focused Reading, Version History, and keyboard focus pass WCAG checks", async () => {
    const notesPage = new MobileNotesPage(page);
    const detailPage = new MobileNoteDetailPage(page);
    await notesPage.goto();

    await expectKeyboardFocusVisible(page, notesPage.curatedLibraryBtn);
    await page.getByRole("button", { name: /Open Studio/i }).first().click();
    await expect(page).toHaveURL(/\/notes\/.+/);

    await detailPage.verifyTabsAndFocusedReading();

    await detailPage.historyBtn.click();
    const historyDialog = page.getByRole("dialog", { name: /Note Version History/i });
    await expect(historyDialog).toBeVisible();
    const closeHistoryBtn = page.getByRole("button", { name: "Close version history" });
    await expectMinTouchTarget(closeHistoryBtn, 32, 32);
    await closeHistoryBtn.click();
    await expect(historyDialog).toBeHidden();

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

test.describe("Mobile Notes & Mind Maps QA — Real DB User", () => {
  let context;
  let page;
  let watchers;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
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

  test("real user directory loads cleanly on 390x844 and 320x568 without errors", async () => {
    const notesPage = new MobileNotesPage(page);
    await notesPage.goto();

    await expect(notesPage.bottomNav).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.setViewportSize(REFLOW_320);
    await expectNoHorizontalOverflow(page);
    await expectMinTouchTarget(notesPage.hamburgerBtn, 24, 24);
    watchers.assertClean();
  });

  test("real user Today's Note opens, Version History & Mind Map render without overflow", async () => {
    const notesPage = new MobileNotesPage(page);
    const detailPage = new MobileNoteDetailPage(page);
    const mindMapPage = new MobileMindMapPage(page);
    await notesPage.goto();

    await notesPage.todaysNoteBtn.click();
    await expect(page).toHaveURL(/\/notes\/[a-f0-9]+/i);
    await expect(detailPage.cornellTab).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await detailPage.historyBtn.click();
    await expect(page.getByRole("dialog", { name: /Note Version History/i })).toBeVisible();
    await page.getByRole("button", { name: "Close version history" }).click();

    await detailPage.mindMapBtn.click();
    await expect(page).toHaveURL(/\/notes\/.+\/mindmap/);
    await mindMapPage.verifyMobileMindMap();
    watchers.assertClean();
  });
});
