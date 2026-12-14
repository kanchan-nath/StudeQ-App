import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appHref, canonicalUrl } from "../src/lib/appUrl.js";
import { BLOG_POSTS } from "../src/data/articles.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const landingRoot = path.resolve(__dirname, "..");
const outDir = path.join(landingRoot, "out");

const ROUTE_HTML_FILES = [
  "index.html",
  "features/index.html",
  "features/note/index.html",
  "features/quiz/index.html",
  "features/flashcard/index.html",
  "features/notebook/index.html",
  "pricing/index.html",
  "blog/index.html",
  ...BLOG_POSTS.map((post) => `blog/${post.slug}/index.html`),
  "ai-for-study/index.html",
  "best-free-ai-tools/index.html",
  "about/index.html",
  "our-mission/index.html",
  "login/index.html",
  "register/index.html",
  "privacy-policy/index.html",
  "terms/index.html",
  "contact/index.html",
];

test("appHref and canonicalUrl normalize paths cleanly", () => {
  assert.equal(appHref("/register"), "https://app-studeq.onrender.com/register");
  assert.equal(appHref("login"), "https://app-studeq.onrender.com/login");
  assert.equal(canonicalUrl("/"), "https://studeq.onrender.com/");
  assert.equal(canonicalUrl("/pricing"), "https://studeq.onrender.com/pricing/");
});

test("static export generates all 23 public HTML routes and required SEO assets", () => {
  assert.ok(fs.existsSync(outDir), "Expected landing/out directory from `npm run build`");

  const requiredAssets = [
    "robots.txt",
    "sitemap.xml",
    "manifest.json",
    "og-image.png",
    "apple-touch-icon.png",
    "google2c8f1c912f7fc167.html",
  ];

  for (const rel of [...ROUTE_HTML_FILES, ...requiredAssets]) {
    const full = path.join(outDir, rel);
    assert.ok(fs.existsSync(full), `Missing static export file: out/${rel}`);
  }
});

test("sitemap.xml contains valid trailing-slash routes and excludes legacy pillar typo", () => {
  const sitemap = fs.readFileSync(path.join(outDir, "sitemap.xml"), "utf8");
  assert.match(sitemap, /https:\/\/studeq\.onrender\.com\/features\/note\//);
  assert.match(sitemap, /https:\/\/studeq\.onrender\.com\/blog\/10-20-70-rule-of-ai\//);
  assert.match(sitemap, /https:\/\/studeq\.onrender\.com\/ai-for-study\//);
  assert.match(sitemap, /https:\/\/studeq\.onrender\.com\/terms\//);
  assert.match(sitemap, /https:\/\/studeq\.onrender\.com\/contact\//);
  assert.doesNotMatch(sitemap, /\/blog\/ai-for-study/);
});

test("every exported HTML route has exactly one H1, canonical tag, valid JSON-LD, and synced nav/footer", () => {
  for (const rel of ROUTE_HTML_FILES) {
    const html = fs.readFileSync(path.join(outDir, rel), "utf8");

    const h1Matches = html.match(/<h1\b[^>]*>/g) || [];
    assert.equal(h1Matches.length, 1, `${rel} must contain exactly one <h1>, found ${h1Matches.length}`);

    assert.match(html, /<link rel="canonical" href="https:\/\/studeq\.onrender\.com\/[^"]*"/, `${rel} missing canonical URL`);
    assert.match(html, /data-testid="public-navbar"/, `${rel} missing synchronized navbar`);
    assert.match(html, /data-testid="public-footer"/, `${rel} missing synchronized footer`);

    const ldScripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(ldScripts.length >= 1, `${rel} missing Schema.org JSON-LD`);
    for (const match of ldScripts) {
      assert.doesNotThrow(() => JSON.parse(match[1]), `${rel} contains invalid JSON-LD`);
    }

    assert.doesNotMatch(html, /href="\/(register|login|signup)"/, `${rel} contains broken relative auth href`);
    assert.doesNotMatch(html, /href="\/dashboard\//, `${rel} contains broken relative /dashboard/ href`);
  }
});

test("Google Search site name signals are properly scoped to the homepage with alternateName fallback", () => {
  const homeHtml = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
  const expectedHomeUrl = canonicalUrl("/");
  const expectedHost = new URL(expectedHomeUrl).hostname.toLowerCase();

  assert.match(homeHtml, /<meta property="og:site_name" content="StudeQ"/);
  assert.match(homeHtml, /<meta name="application-name" content="StudeQ"/);
  assert.match(homeHtml, /<meta name="apple-mobile-web-app-title" content="StudeQ"/);

  const extractNodes = (html) => {
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    return scripts.flatMap((m) => {
      const parsed = JSON.parse(m[1]);
      return Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
    });
  };

  const homeWebSiteNodes = extractNodes(homeHtml).filter((n) => n["@type"] === "WebSite");
  assert.equal(homeWebSiteNodes.length, 1, "Homepage must emit exactly one WebSite schema node");
  assert.equal(homeWebSiteNodes[0].name, "StudeQ");
  assert.equal(homeWebSiteNodes[0].url, expectedHomeUrl);
  assert.ok(
    Array.isArray(homeWebSiteNodes[0].alternateName) &&
      homeWebSiteNodes[0].alternateName.includes(expectedHost),
    "WebSite schema must include lowercase subdomain in alternateName as Google Search fallback"
  );

  for (const subRoute of ["pricing/index.html", "blog/index.html", "about/index.html"]) {
    const subHtml = fs.readFileSync(path.join(outDir, subRoute), "utf8");
    const subWebSiteNodes = extractNodes(subHtml).filter((n) => n["@type"] === "WebSite");
    assert.equal(
      subWebSiteNodes.length,
      0,
      `${subRoute} should not duplicate homepage-only WebSite schema`
    );
  }
});
