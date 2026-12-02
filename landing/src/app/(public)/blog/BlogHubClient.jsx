"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { ARTICLES } from "@/data/articles";

export default function BlogHubClient() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");

  const categories = useMemo(() => {
    const set = new Set(["All"]);
    ARTICLES.forEach((article) => {
      if (article.category) set.add(article.category);
    });
    return Array.from(set);
  }, []);

  const featured = ARTICLES.find((a) => a.slug === "10-20-70-rule-of-ai") || ARTICLES[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ARTICLES.filter((article) => {
      const catMatch = category === "All" || article.category === category;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        article.h1.toLowerCase().includes(q) ||
        article.description.toLowerCase().includes(q) ||
        article.category.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <div data-testid="blog-hub">
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          marginBottom: "36px",
        }}
      >
        <div style={{ position: "relative", maxWidth: "460px", width: "100%", marginInline: "auto" }}>
          <Search
            size={17}
            aria-hidden="true"
            style={{
              position: "absolute",
              left: "14px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--ink-muted)",
            }}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search study techniques, RAG, spaced repetition..."
            aria-label="Search study guides"
            data-testid="blog-search-input"
            style={{
              width: "100%",
              padding: "12px 16px 12px 42px",
              borderRadius: "9999px",
              border: "1px solid var(--border-strong)",
              background: "var(--bg-surface)",
              fontSize: "14.5px",
              color: "var(--ink-heading)",
            }}
          />
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "center" }}>
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                data-testid={`blog-category-${cat.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                style={{
                  padding: "7px 15px",
                  borderRadius: "9999px",
                  fontSize: "13px",
                  fontWeight: 600,
                  border: active
                    ? "1px solid var(--brand-violet)"
                    : "1px solid var(--border-strong)",
                  background: active ? "var(--brand-violet)" : "var(--bg-surface)",
                  color: active ? "#ffffff" : "var(--ink-body)",
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {featured && category === "All" && !query.trim() && (
        <article
          className="surface-card"
          style={{
            padding: "32px",
            marginBottom: "36px",
            background: "linear-gradient(135deg, #ffffff 0%, #f7f4ff 100%)",
            borderColor: "var(--border-lavender)",
          }}
          data-testid="blog-featured-card"
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
            <span className="pill-badge">Featured Guide</span>
            <span className="mono-tag" style={{ color: "var(--ink-muted)" }}>
              {featured.category} · {featured.readingTime}
            </span>
          </div>
          <h2 className="display-serif" style={{ fontSize: "clamp(1.5rem, 2.5vw, 2.1rem)", marginTop: "14px" }}>
            {featured.h1}
          </h2>
          <p style={{ margin: "12px 0 0", color: "var(--ink-body)", maxWidth: "740px" }}>
            {featured.description}
          </p>
          <div style={{ marginTop: "20px" }}>
            <Link href={`${featured.route}/`} className="btn-primary">
              <span>Read Featured Guide</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </article>
      )}

      {filtered.length === 0 ? (
        <div className="surface-card" style={{ padding: "36px", textAlign: "center" }}>
          <p style={{ margin: 0, fontWeight: 600, color: "var(--ink-heading)" }}>
            No guides match &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            className="btn-secondary"
            style={{ marginTop: "14px" }}
            onClick={() => {
              setQuery("");
              setCategory("All");
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid-3">
          {filtered.map((article) => (
            <article
              key={article.slug}
              className="surface-card"
              style={{
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "16px",
              }}
              data-testid={`blog-card-${article.slug}`}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    marginBottom: "10px",
                  }}
                >
                  <span
                    className="mono-tag"
                    style={{
                      padding: "3px 9px",
                      borderRadius: "9999px",
                      background: "var(--bg-lavender-tint)",
                      color: "var(--brand-violet-hover)",
                    }}
                  >
                    {article.category}
                  </span>
                  <span className="mono-tag" style={{ color: "var(--ink-muted)" }}>
                    {article.readingTime}
                  </span>
                </div>
                <h2 className="display-serif" style={{ fontSize: "19.5px", lineHeight: 1.28 }}>
                  {article.h1}
                </h2>
                <p style={{ margin: "10px 0 0", fontSize: "14px", color: "var(--ink-body)" }}>
                  {article.description}
                </p>
              </div>

              <Link
                href={`${article.route}/`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "14px",
                  fontWeight: 600,
                  color: "var(--brand-violet)",
                }}
              >
                <span>Read Guide</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
