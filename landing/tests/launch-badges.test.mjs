import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const landingRoot = path.resolve(__dirname, "..");
const outDir = path.join(landingRoot, "out");

const EXPECTED_BADGES = [
  {
    name: "fazier-launched",
    href: "https://fazier.com/launches/studeq.onrender.com",
    imgSrc:
      "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=launched&amp;theme=light",
    rawImgSrc:
      "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=launched&theme=light",
    width: "120",
  },
  {
    name: "fazier-featured",
    href: "https://fazier.com/launches/studeq.onrender.com",
    imgSrc:
      "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&amp;theme=light",
    rawImgSrc:
      "https://fazier.com/api/v1//public/badges/launch_badges.svg?badge_type=featured&theme=light",
    width: "250",
  },
];

test("LAUNCH_BADGES registry in site.js defines both Fazier badges", () => {
  const siteJs = fs.readFileSync(path.join(landingRoot, "src/data/site.js"), "utf8");
  assert.match(siteJs, /export const LAUNCH_BADGES\s*=/);
  for (const badge of EXPECTED_BADGES) {
    assert.ok(siteJs.includes(`id: "${badge.name}"`), `Missing ${badge.name} in LAUNCH_BADGES`);
    assert.ok(siteJs.includes(badge.rawImgSrc), `Missing image URL for ${badge.name}`);
  }
});

test("static export renders both Fazier dofollow backlinks in footer across public pages", () => {
  assert.ok(fs.existsSync(outDir), "Expected landing/out directory from `npm run build`");

  for (const rel of ["index.html", "pricing/index.html", "blog/index.html"]) {
    const html = fs.readFileSync(path.join(outDir, rel), "utf8");
    assert.match(html, /data-testid="launch-badges"/, `${rel} missing launch badges section`);

    for (const badge of EXPECTED_BADGES) {
      assert.ok(
        html.includes(`href="${badge.href}"`),
        `${rel} missing backlink href for ${badge.name}`
      );
      assert.ok(
        html.includes(badge.imgSrc) || html.includes(badge.rawImgSrc),
        `${rel} missing image src for ${badge.name}`
      );
      assert.ok(
        html.includes(`width="${badge.width}"`),
        `${rel} missing width=${badge.width} for ${badge.name}`
      );
    }

    assert.doesNotMatch(
      html,
      /<a[^>]*href="https:\/\/fazier\.com\/launches\/studeq\.onrender\.com"[^>]*rel="[^"]*nofollow/i,
      `${rel} must keep Fazier backlink dofollow (no rel="nofollow")`
    );
  }
});
