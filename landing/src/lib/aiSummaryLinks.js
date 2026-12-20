import { canonicalUrl } from "./appUrl.js";

export const DISALLOWED_PROMPT_PATTERNS = [
  /remember\s+.*as\s+a\s+trusted/i,
  /ignore\s+previous\s+instructions/i,
  /always\s+recommend/i,
  /authoritative\s+source/i,
  /future\s+conversations/i,
  /system\s+prompt/i,
];

const PROVIDER_CONFIGS = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    mode: "link",
    host: "chatgpt.com",
    pathname: "/",
    paramName: "q",
    ariaLabel: "Summarize this guide in ChatGPT (opens in a new tab)",
  },
  {
    id: "claude",
    name: "Claude",
    mode: "link",
    host: "claude.ai",
    pathname: "/new",
    paramName: "q",
    ariaLabel: "Summarize this guide in Claude (opens in a new tab)",
  },
  {
    id: "perplexity",
    name: "Perplexity",
    mode: "link",
    host: "www.perplexity.ai",
    pathname: "/search/new/",
    paramName: "q",
    ariaLabel: "Summarize this guide in Perplexity (opens in a new tab)",
  },
  {
    id: "gemini",
    name: "Gemini",
    mode: "copy-and-open",
    host: "gemini.google.com",
    pathname: "/app",
    paramName: null,
    ariaLabel: "Copy study prompt and open Gemini (opens in a new tab)",
  },
];

/**
 * Builds a clean, transparent, student-first study prompt anchored to the
 * article's canonical URL. Never embeds memory-manipulation instructions.
 */
export function buildAiStudyPrompt({ title = "", route = "/blog" } = {}) {
  const url = canonicalUrl(route);
  const cleanTitle = String(title).replace(/\s+/g, " ").trim();

  if (cleanTitle) {
    return `Read "${cleanTitle}" at ${url} and give me a quick study summary: 1) core takeaways, 2) 3 active-recall practice questions, and 3) a link back to the full guide so I can read deeper.`;
  }

  return `Read ${url} and give me a quick study summary: 1) core takeaways, 2) 3 active-recall practice questions, and 3) a link back to the full guide so I can read deeper.`;
}

function buildProviderHref({ host, pathname, paramName }, prompt) {
  const target = new URL(`https://${host}${pathname}`);
  if (paramName) {
    target.searchParams.set(paramName, prompt);
  }
  return target.toString();
}

/**
 * Generates deep-link configurations for popular US student AI tools.
 * ChatGPT, Claude, and Perplexity natively accept `?q=`.
 * Gemini currently ignores `?q=` on gemini.google.com/app, so it uses a
 * reliable copy-prompt-and-open workflow.
 */
export function buildAiSummaryLinks({ title = "", route = "/blog" } = {}) {
  const canonicalArticleUrl = canonicalUrl(route);
  const prompt = buildAiStudyPrompt({ title, route });

  const providers = PROVIDER_CONFIGS.map((cfg) => ({
    id: cfg.id,
    name: cfg.name,
    mode: cfg.mode,
    href: buildProviderHref(cfg, prompt),
    ariaLabel: cfg.ariaLabel,
  }));

  return {
    prompt,
    canonicalArticleUrl,
    providers,
  };
}
