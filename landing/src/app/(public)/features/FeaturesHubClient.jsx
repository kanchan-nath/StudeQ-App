"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { CORE_FEATURES, HUB_EXTRA_TOOLS, WORKFLOW_COMPARISON } from "@/data/features";
import { appHref } from "@/lib/appUrl";

const FEATURE_CATEGORIES = [
  { id: "all", label: "All Tools" },
  { id: "capture", label: "Notes & RAG" },
  { id: "practice", label: "Quizzes & Flashcards" },
];

const SLUG_CATEGORY = {
  note: "capture",
  notebook: "capture",
  quiz: "practice",
  flashcard: "practice",
};

const ACCENT_MAP = {
  blue: { bg: "var(--accent-blue-bg)", color: "var(--accent-blue)" },
  emerald: { bg: "var(--accent-emerald-bg)", color: "var(--accent-emerald)" },
  violet: { bg: "var(--bg-lavender-tint)", color: "var(--brand-violet-hover)" },
  amber: { bg: "var(--accent-amber-bg)", color: "var(--accent-amber)" },
};

export default function FeaturesHubClient() {
  const [category, setCategory] = useState("all");

  const visibleFeatures =
    category === "all"
      ? CORE_FEATURES
      : CORE_FEATURES.filter((feature) => SLUG_CATEGORY[feature.slug] === category);

  return (
    <div data-testid="features-hub">
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
          justifyContent: "center",
          marginBottom: "32px",
        }}
        role="tablist"
        aria-label="Filter study tools by workflow"
      >
        {FEATURE_CATEGORIES.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(tab.id)}
              data-testid={`feature-filter-${tab.id}`}
              style={{
                padding: "9px 18px",
                borderRadius: "9999px",
                fontSize: "14px",
                fontWeight: 600,
                border: active
                  ? "1px solid var(--brand-violet)"
                  : "1px solid var(--border-strong)",
                background: active ? "var(--brand-violet)" : "var(--bg-surface)",
                color: active ? "#ffffff" : "var(--ink-heading)",
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid-2">
        {visibleFeatures.map((feature) => {
          const accent = ACCENT_MAP[feature.accent] || ACCENT_MAP.violet;
          return (
            <article
              key={feature.slug}
              className="surface-card"
              style={{
                padding: "28px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "18px",
              }}
              data-testid={`feature-card-${feature.slug}`}
            >
              <div>
                <span
                  className="mono-tag"
                  style={{
                    display: "inline-block",
                    padding: "4px 10px",
                    borderRadius: "9999px",
                    background: accent.bg,
                    color: accent.color,
                  }}
                >
                  {feature.badge}
                </span>
                <h2 className="display-serif" style={{ fontSize: "24px", marginTop: "12px" }}>
                  {feature.name}
                </h2>
                <p style={{ margin: "10px 0 0", fontSize: "15px", color: "var(--ink-body)" }}>
                  {feature.subtitle}
                </p>
                <ul
                  style={{
                    listStyle: "none",
                    padding: 0,
                    margin: "16px 0 0",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    fontSize: "14px",
                  }}
                >
                  {feature.capabilities.slice(0, 3).map((cap) => (
                    <li
                      key={cap.title}
                      style={{ display: "flex", alignItems: "center", gap: "8px" }}
                    >
                      <CheckCircle2 size={15} color="#059669" aria-hidden="true" />
                      <span>{cap.title}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
                <Link href={`${feature.route}/`} className="btn-primary">
                  <span>Explore {feature.name}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <a
                  href={appHref(feature.ctaPath)}
                  style={{ fontSize: "14px", fontWeight: 600, color: "var(--brand-violet)" }}
                >
                  {feature.ctaLabel}
                </a>
              </div>
            </article>
          );
        })}
      </div>

      <div style={{ marginTop: "48px" }}>
        <h2 className="section-h2" style={{ textAlign: "center", marginBottom: "24px" }}>
          Supporting Workspace Tools
        </h2>
        <div className="grid-2">
          {HUB_EXTRA_TOOLS.map((tool) => (
            <article key={tool.name} className="surface-card" style={{ padding: "24px" }}>
              <span className="pill-badge">
                <Sparkles size={13} aria-hidden="true" />
                <span>{tool.badge}</span>
              </span>
              <h3 style={{ fontSize: "19px", fontWeight: 600, marginTop: "12px" }}>
                {tool.name}
              </h3>
              <p style={{ margin: "8px 0 0", fontSize: "14.5px", color: "var(--ink-body)" }}>
                {tool.description}
              </p>
            </article>
          ))}
        </div>
      </div>

      <div style={{ marginTop: "56px" }}>
        <h2 className="section-h2" style={{ textAlign: "center", marginBottom: "24px" }}>
          Manual Cramming vs. StudeQ Workflow
        </h2>
        <div className="surface-card" style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "14.5px",
              textAlign: "left",
            }}
          >
            <thead>
              <tr style={{ background: "var(--bg-surface-muted)", borderBottom: "1px solid var(--border-subtle)" }}>
                <th style={{ padding: "14px 18px", color: "var(--ink-heading)" }}>Study Task</th>
                <th style={{ padding: "14px 18px", color: "var(--ink-muted)" }}>Traditional Studying</th>
                <th style={{ padding: "14px 18px", color: "var(--brand-violet-hover)" }}>With StudeQ</th>
              </tr>
            </thead>
            <tbody>
              {WORKFLOW_COMPARISON.map((row) => (
                <tr key={row.dimension} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                  <td style={{ padding: "14px 18px", fontWeight: 600, color: "var(--ink-heading)" }}>
                    {row.dimension}
                  </td>
                  <td style={{ padding: "14px 18px", color: "var(--ink-muted)" }}>
                    {row.traditional}
                  </td>
                  <td style={{ padding: "14px 18px", color: "var(--ink-body)", fontWeight: 500 }}>
                    {row.studeq}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
