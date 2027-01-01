import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LAUNCH_BADGES } from "../src/data/site.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const landingRoot = path.resolve(__dirname, "..");
const outDir = path.join(landingRoot, "out");

test("LAUNCH_BADGES registry includes both Fazier badges with valid URLs", () => {
  assert.ok(Array.isArray(LAUNCH_BADGES));
  const fazierLaunched = LAUNCH_BADGES.find((b) => b.id === "fazier-launched");
  const fazierFeatured = LAUNCH_BADGES.find((b) => b.id === "fazier-featured");

  assert.ok(fazierLaunched, "Missing fazier-launched badge entry");
  assert.equal(fazierLaunched.href, "https://fazier.com/launches/studeq.onrender.com");
  assert.equal(fazierLaunched.width, 120);
  assert.match(fazierLaunched.imgSrc, /badge_type=launched&theme=light/);

  assert.ok(fazierFeatured, "Missing fazier-featured badge entry");
  assert.equal(fazierFeatured.href, "https://fazier.com/launches/studeq.onrender.com");
  assert.equal(fazierFeatured.width, 250);
  assert.match(fazierFeatured.imgSrc, /badge_type=featured&theme=light/);
});

test("static export renders both Fazier dofollow backlinks in footer across public pages", () => {
  assert.ok(fs.existsSync(outDir), "Expected landing/out directory from `npm run build`");

  for (const rel of ["index.html", "pricing/index.html", "blog/index.html"]) {
    const html = fs.readFileSync(path.join(outDir, rel), "utf8");
    assert.match(html, /data-testid="launch-badges"/, `${rel} missing launch badges section`);

    for (const badge of LAUNCH_BADGES) {
      assert.ok(
        html.includes(`href="${badge.href}"`),
        `${rel} missing backlink href for ${badge.id}`
      );
      assert.ok(
        html.includes(`badge_type=${badge.id.replace("fazier-", "")}`),
        `${rel} missing image src for ${badge.id}`
      );
    }

    assert.doesNotMatch(
      html,
      /<a[^>]*href="https:\/\/fazier\.com\/launches\/studeq\.onrender\.com"[^>]*rel="[^"]*nofollow/i,
      `${rel} must keep Fazier backlink dofollow (no rel="nofollow")`
    );
  }
});
