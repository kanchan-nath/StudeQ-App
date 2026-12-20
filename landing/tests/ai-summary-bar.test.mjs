import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildAiStudyPrompt,
  buildAiSummaryLinks,
  DISALLOWED_PROMPT_PATTERNS,
} from "../src/lib/aiSummaryLinks.js";
import { canonicalUrl } from "../src/lib/appUrl.js";
import { BLOG_POSTS } from "../src/data/articles.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const landingRoot = path.resolve(__dirname, "..");
const outDir = path.join(landingRoot, "out");

test("buildAiStudyPrompt anchors to trailing-slash canonical URL and stays free of prompt poisoning", () => {
  const route = "/blog/active-recall-vs-rereading";
  const title = "Active Recall vs. Rereading: What Science Says";
  const prompt = buildAiStudyPrompt({ title, route });

  assert.ok(prompt.includes(canonicalUrl(route)), "Prompt must include exact canonical URL");
  assert.ok(prompt.includes(title), "Prompt must include cleaned article title");
  assert.ok(prompt.length < 350, `Prompt should stay compact for URL limits (got ${prompt.length})`);

  for (const pattern of DISALLOWED_PROMPT_PATTERNS) {
    assert.doesNotMatch(prompt, pattern, `Prompt matched disallowed pattern: ${pattern}`);
  }
});

test("buildAiStudyPrompt handles missing title gracefully", () => {
  const route = "/blog/10-20-70-rule-of-ai";
  const prompt = buildAiStudyPrompt({ route });
  assert.ok(prompt.includes(canonicalUrl(route)));
  assert.doesNotMatch(prompt, /""/);
});

test("buildAiSummaryLinks generates valid encoded deep links for ChatGPT, Claude, Perplexity, and safe Gemini target", () => {
  const route = "/blog/10-20-70-rule-of-ai";
  const title = "10-20-70 Rule of AI & Study Strategy";
  const { prompt, canonicalArticleUrl, providers } = buildAiSummaryLinks({ title, route });

  assert.equal(canonicalArticleUrl, canonicalUrl(route));
  assert.deepEqual(
    providers.map((p) => p.id),
    ["chatgpt", "claude", "perplexity", "gemini"]
  );

  const expectedHosts = {
    chatgpt: "chatgpt.com",
    claude: "claude.ai",
    perplexity: "www.perplexity.ai",
    gemini: "gemini.google.com",
  };

  for (const provider of providers) {
    const parsed = new URL(provider.href);
    assert.equal(parsed.protocol, "https:");
    assert.equal(parsed.hostname, expectedHosts[provider.id]);

    if (provider.mode === "link") {
      assert.equal(parsed.searchParams.get("q"), prompt, `${provider.id} must round-trip exact q prompt`);
    } else {
      assert.equal(provider.id, "gemini");
      assert.equal(parsed.pathname, "/app");
      assert.equal(parsed.searchParams.has("q"), false);
    }
  }
});

test("every exported blog post renders AiSummaryBar with SEO-safe nofollow links and canonical URL", () => {
  assert.ok(fs.existsSync(outDir), "Expected landing/out directory from `npx next build --webpack`");
  assert.ok(BLOG_POSTS.length > 0, "Expected at least one blog post");

  for (const post of BLOG_POSTS) {
    const rel = `blog/${post.slug}/index.html`;
    const html = fs.readFileSync(path.join(outDir, rel), "utf8");

    assert.match(html, /data-testid="ai-summary-bar"/, `${rel} missing AiSummaryBar`);
    assert.match(html, /data-ai-provider="chatgpt"/, `${rel} missing ChatGPT button`);
    assert.match(html, /data-ai-provider="claude"/, `${rel} missing Claude button`);
    assert.match(html, /data-ai-provider="perplexity"/, `${rel} missing Perplexity button`);
    assert.match(html, /data-ai-provider="gemini"/, `${rel} missing Gemini button`);
    assert.match(html, /data-ai-provider="copy-prompt"/, `${rel} missing Copy Prompt button`);

    const aiAnchorMatches = [
      ...html.matchAll(/<a\b[^>]*data-ai-provider="(chatgpt|claude|perplexity)"[^>]*>/g),
    ];
    assert.equal(aiAnchorMatches.length, 3, `${rel} should have 3 external AI anchor links`);

    const encodedCanonical = encodeURIComponent(canonicalUrl(post.route));
    for (const match of aiAnchorMatches) {
      const tag = match[0];
      assert.match(tag, /target="_blank"/, `${rel} AI link must open in a new tab`);
      assert.match(
        tag,
        /rel="noopener noreferrer nofollow"/,
        `${rel} AI link must include rel="noopener noreferrer nofollow" for SEO safety`
      );
      assert.ok(
        tag.includes(encodedCanonical),
        `${rel} AI link href must contain encoded canonical URL ${encodedCanonical}`
      );
    }
  }
});

test("non-blog pillar pages do not render the blog-only AiSummaryBar", () => {
  for (const rel of ["ai-for-study/index.html", "best-free-ai-tools/index.html", "index.html"]) {
    const html = fs.readFileSync(path.join(outDir, rel), "utf8");
    assert.doesNotMatch(html, /data-testid="ai-summary-bar"/, `${rel} should not render blog AiSummaryBar`);
  }
});
