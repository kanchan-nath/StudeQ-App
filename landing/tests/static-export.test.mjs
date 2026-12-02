import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appHref } from "../src/lib/appUrl.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const landingRoot = path.resolve(__dirname, "..");
const outDir = path.join(landingRoot, "out");

test("appHref builds clean app URLs without double slashes", () => {
  assert.equal(appHref("/register"), "https://app-studeq.onrender.com/register");
  assert.equal(appHref("login"), "https://app-studeq.onrender.com/login");
});

test("static export generates all public routes and SEO files", () => {
  assert.ok(fs.existsSync(outDir), "Expected landing/out directory from `npm run build`");

  const requiredFiles = [
    "index.html",
    "robots.txt",
    "sitemap.xml",
    "features/index.html",
    "features/note/index.html",
    "features/quiz/index.html",
    "features/flashcard/index.html",
    "features/notebook/index.html",
    "pricing/index.html",
    "about/index.html",
    "our-mission/index.html",
    "blog/ai-quiz-generator/index.html",
    "privacy-policy/index.html",
  ];

  for (const rel of requiredFiles) {
    const full = path.join(outDir, rel);
    assert.ok(fs.existsSync(full), `Missing static export file: out/${rel}`);
  }
});

test("exported HTML links auth CTAs to app-studeq rather than broken local routes", () => {
  const htmlFiles = [
    "index.html",
    "features/index.html",
    "features/note/index.html",
    "features/quiz/index.html",
    "features/flashcard/index.html",
    "features/notebook/index.html",
    "our-mission/index.html",
  ];

  for (const rel of htmlFiles) {
    const html = fs.readFileSync(path.join(outDir, rel), "utf8");
    assert.match(html, /https:\/\/app-studeq\.onrender\.com\//, `${rel} should link to app-studeq.onrender.com`);
    assert.doesNotMatch(html, /href="\/(register|login|signup)"/, `${rel} contains broken relative auth href`);
    assert.doesNotMatch(html, /href="\/dashboard\//, `${rel} contains broken relative /dashboard/ href`);
  }
});
