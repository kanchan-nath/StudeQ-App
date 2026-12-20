import Link from "next/link";
import { ArrowRight } from "lucide-react";
import Breadcrumb from "./Breadcrumb";
import FaqAccordion from "./FaqAccordion";
import ConversionBanner from "./ConversionBanner";
import AiSummaryBar from "./AiSummaryBar";
import JsonLd from "./JsonLd";
import { appHref } from "@/lib/appUrl";
import {
  articleSchema,
  breadcrumbSchema,
  buildGraph,
  faqSchema,
} from "@/lib/seo";
import { BLOG_POSTS } from "@/data/articles";
import styles from "./ArticleTemplate.module.css";

function renderInlineLinks(text) {
  if (typeof text !== "string" || !text.includes("[")) return text;
  const parts = [];
  const regex = /\[([^\]]+)\]\(([^)]+)\)/g;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const label = match[1];
    const url = match[2];
    const isInternal = url.startsWith("/");
    parts.push(
      isInternal ? (
        <Link
          key={`${match.index}-${url}`}
          href={url}
          style={{ color: "var(--brand-violet)", fontWeight: 600, textDecoration: "underline" }}
        >
          {label}
        </Link>
      ) : (
        <a
          key={`${match.index}-${url}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: "var(--brand-violet)", fontWeight: 600, textDecoration: "underline" }}
        >
          {label}
        </a>
      )
    );
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length ? parts : text;
}

export default function ArticleTemplate({ article }) {
  const isBlog = article.kind === "blog";
  const breadcrumbItems = isBlog
    ? [
        { name: "Home", href: "/" },
        { name: "Blog", href: "/blog" },
        { name: article.h1, href: article.route },
      ]
    : [
        { name: "Home", href: "/" },
        { name: article.h1, href: article.route },
      ];

  const graphNodes = [
    breadcrumbSchema(breadcrumbItems),
    articleSchema(article),
    ...(article.faqs?.length ? [faqSchema(article.faqs)] : []),
  ];

  const stopWords = new Set([
    "how", "to", "the", "a", "an", "for", "of", "in", "on", "with", "and",
    "or", "is", "are", "best", "way", "your", "study", "studying", "pdf",
  ]);
  const getTokens = (item) =>
    new Set(
      `${item.slug || ""} ${item.title || ""} ${item.h1 || ""}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2 && !stopWords.has(w))
    );
  const currentTokens = getTokens(article);

  const related = BLOG_POSTS.filter((p) => p.slug !== article.slug)
    .map((p) => {
      const pTokens = getTokens(p);
      let overlap = 0;
      for (const tok of currentTokens) {
        if (pTokens.has(tok)) overlap += 1;
      }
      const categoryBonus = p.category === article.category ? 2 : 0;
      return { post: p, score: overlap * 3 + categoryBonus };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((entry) => entry.post);

  return (
    <>
      <JsonLd data={buildGraph(graphNodes)} />

      <section className="hero-wash page-hero" style={{ paddingBottom: "36px" }}>
        <div className="container" style={{ maxWidth: "920px" }}>
          <Breadcrumb items={breadcrumbItems} />

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "10px",
              marginBottom: "14px",
            }}
          >
            <span className="pill-badge">{article.category}</span>
            <span className="mono-tag" style={{ color: "var(--ink-muted)" }}>
              {article.readingTime} · Updated {article.updatedAt}
            </span>
          </div>

          <h1 className="hero-h1" style={{ fontSize: "clamp(2rem, 4vw, 3.1rem)" }}>
            {article.h1}
          </h1>
          <p className="lead-copy" style={{ marginTop: "14px" }}>
            {article.description}
          </p>
          <p
            style={{
              marginTop: "12px",
              fontSize: "14px",
              color: "var(--ink-muted)",
            }}
          >
            By <strong style={{ color: "var(--ink-heading)" }}>{article.author}</strong> ·
            StudeQ Study Engineering
          </p>

          {isBlog && <AiSummaryBar title={article.h1} route={article.route} />}
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "24px" }}>
        <div className="container">
          <div className={styles.layout}>
            <aside className={styles.tocCard} aria-label="Table of contents">
              <div className={styles.tocTitle}>On This Page</div>
              <ul className={styles.tocList}>
                {article.sections.map((sec) => (
                  <li key={sec.id}>
                    <a href={`#${sec.id}`} className={styles.tocLink}>
                      {sec.heading}
                    </a>
                  </li>
                ))}
              </ul>
              <div
                style={{
                  marginTop: "18px",
                  paddingTop: "14px",
                  borderTop: "1px solid var(--border-subtle)",
                }}
              >
                <a
                  href={appHref("/register")}
                  className="btn-primary"
                  style={{ width: "100%", padding: "10px 14px", fontSize: "13.5px" }}
                >
                  <span>Try StudeQ Free</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </a>
              </div>
            </aside>

            <article className={styles.articleBody}>
              <div className={styles.takeawayBox}>
                <div
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    marginBottom: "6px",
                    color: "var(--ink-heading)",
                  }}
                >
                  Key Takeaway
                </div>
                <p style={{ margin: 0, fontSize: "15px", color: "var(--ink-heading)" }}>
                  {article.takeaway}
                </p>
              </div>

              {article.sections.map((sec, idx) => (
                <section
                  key={sec.id}
                  id={sec.id}
                  className={idx === 0 ? "" : styles.sectionBlock}
                >
                  <h2 className={styles.sectionHeading}>{sec.heading}</h2>
                  {sec.paragraphs.map((para) => (
                    <p
                      key={para.slice(0, 40)}
                      style={{ margin: "0 0 14px", color: "var(--ink-body)" }}
                    >
                      {renderInlineLinks(para)}
                    </p>
                  ))}
                  {sec.items?.length > 0 && (
                    <ul className={styles.bulletList}>
                      {sec.items.map((item) => (
                        <li key={item}>{renderInlineLinks(item)}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}

              <div
                style={{
                  marginTop: "36px",
                  padding: "22px",
                  borderRadius: "16px",
                  background: "var(--bg-lavender-tint)",
                  border: "1px solid var(--border-lavender)",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "16px",
                }}
              >
                <div>
                  <h3 style={{ fontSize: "17px", fontWeight: 700 }}>
                    Put this study workflow into practice
                  </h3>
                  <p style={{ margin: "4px 0 0", fontSize: "14px" }}>
                    Upload a PDF or paste lecture notes to generate quizzes & SM-2
                    flashcards in seconds.
                  </p>
                </div>
                <a href={appHref("/register")} className="btn-primary">
                  <span>Start Free</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              </div>
            </article>
          </div>
        </div>
      </section>

      {article.faqs?.length > 0 && <FaqAccordion faqs={article.faqs} />}

      <section className="section-pad" style={{ paddingTop: "12px" }}>
        <div className="container">
          <h2 className="section-h2" style={{ marginBottom: "24px" }}>
            Related Study Guides
          </h2>
          <div className="grid-3">
            {related.map((post) => (
              <Link
                key={post.slug}
                href={`${post.route}/`}
                className="surface-card"
                style={{ padding: "22px", display: "block" }}
              >
                <span className="pill-badge mono-tag">{post.category}</span>
                <h3 style={{ fontSize: "17px", fontWeight: 700, marginTop: "12px" }}>
                  {post.h1}
                </h3>
                <p
                  style={{
                    margin: "8px 0 0",
                    fontSize: "14px",
                    color: "var(--ink-muted)",
                  }}
                >
                  {post.description}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <ConversionBanner />
    </>
  );
}
