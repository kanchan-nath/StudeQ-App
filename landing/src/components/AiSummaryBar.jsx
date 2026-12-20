"use client";

import { useState, useRef, useEffect } from "react";
import { Sparkles, ExternalLink, Copy, Check } from "lucide-react";
import { buildAiSummaryLinks } from "@/lib/aiSummaryLinks";
import styles from "./AiSummaryBar.module.css";

function ProviderIcon({ id }) {
  switch (id) {
    case "chatgpt":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3.2a4.6 4.6 0 0 1 4.1 2.5 4.6 4.6 0 0 1 3.7 4.5 4.6 4.6 0 0 1-1.3 3.2 4.6 4.6 0 0 1-2.4 6.2 4.6 4.6 0 0 1-4.1 1.2 4.6 4.6 0 0 1-4.1-2.5 4.6 4.6 0 0 1-3.7-4.5 4.6 4.6 0 0 1 1.3-3.2 4.6 4.6 0 0 1 2.4-6.2A4.6 4.6 0 0 1 12 3.2Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case "claude":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3 5.3 18.7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "perplexity":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3v18M6.5 6.5 12 12l5.5-5.5M5 10.5h14v7H5v-7Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "gemini":
      return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 2.5c.8 5.2 4.3 8.7 9.5 9.5-5.2.8-8.7 4.3-9.5 9.5-.8-5.2-4.3-8.7-9.5-9.5 5.2-.8 8.7-4.3 9.5-9.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return null;
  }
}

async function copyTextToClipboard(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy for restricted mobile contexts.
    }
  }

  if (typeof document !== "undefined") {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.top = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  }

  return false;
}

export default function AiSummaryBar({ title, route }) {
  const { prompt, providers } = buildAiSummaryLinks({ title, route });
  const [statusMessage, setStatusMessage] = useState("");
  const [copiedOnly, setCopiedOnly] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const flashStatus = (msg, isCopyBtn = false, duration = 3500) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatusMessage(msg);
    setCopiedOnly(isCopyBtn);
    timerRef.current = setTimeout(() => {
      setStatusMessage("");
      setCopiedOnly(false);
    }, duration);
  };

  const handleGeminiClick = async (href) => {
    const copied = await copyTextToClipboard(prompt);
    if (typeof window !== "undefined") {
      window.open(href, "_blank", "noopener,noreferrer");
    }
    flashStatus(
      copied
        ? "Prompt copied — paste it in Gemini to study this guide."
        : "Gemini opened — tap Copy Prompt below if your browser blocked clipboard access.",
      false,
      4500
    );
  };

  const handleCopyPrompt = async () => {
    const copied = await copyTextToClipboard(prompt);
    flashStatus(
      copied
        ? "Study prompt copied — paste it into any AI assistant."
        : "Could not access clipboard automatically.",
      copied,
      2800
    );
  };

  return (
    <aside
      className={styles.wrapper}
      aria-label="Summarize or study this guide with AI"
      data-testid="ai-summary-bar"
    >
      <div className={styles.headerRow}>
        <div className={styles.badgeRow}>
          <span className={styles.kicker}>
            <Sparkles size={12} aria-hidden="true" />
            <span>Quick AI Study</span>
          </span>
          <span className={styles.title}>
            Short on time? Summarize or quiz yourself with your AI
          </span>
        </div>
        <p className={styles.subtitle}>
          Opens your own AI session with a study prompt and a link back to this full guide.
        </p>
      </div>

      <div className={styles.actions}>
        {providers.map((provider) =>
          provider.mode === "link" ? (
            <a
              key={provider.id}
              href={provider.href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={styles.actionBtn}
              aria-label={provider.ariaLabel}
              data-ai-provider={provider.id}
            >
              <span className={styles.icon}>
                <ProviderIcon id={provider.id} />
              </span>
              <span>{provider.name}</span>
              <ExternalLink size={12} className={styles.extIcon} aria-hidden="true" />
            </a>
          ) : (
            <button
              key={provider.id}
              type="button"
              onClick={() => handleGeminiClick(provider.href)}
              className={styles.actionBtn}
              aria-label={provider.ariaLabel}
              data-ai-provider={provider.id}
            >
              <span className={styles.icon}>
                <ProviderIcon id={provider.id} />
              </span>
              <span>{provider.name}</span>
              <ExternalLink size={12} className={styles.extIcon} aria-hidden="true" />
            </button>
          )
        )}

        <button
          type="button"
          onClick={handleCopyPrompt}
          className={`${styles.actionBtn} ${styles.copyBtn}`}
          aria-label="Copy study prompt for any AI tool"
          data-ai-provider="copy-prompt"
        >
          {copiedOnly ? (
            <Check size={14} className={styles.icon} aria-hidden="true" />
          ) : (
            <Copy size={14} className={styles.icon} aria-hidden="true" />
          )}
          <span>{copiedOnly ? "Prompt Copied" : "Copy Prompt"}</span>
        </button>
      </div>

      {statusMessage && (
        <p className={styles.status} role="status" aria-live="polite">
          {statusMessage}
        </p>
      )}
    </aside>
  );
}
