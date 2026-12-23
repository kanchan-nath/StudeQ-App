import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import InteractiveWorkbench from "@/components/InteractiveWorkbench";
import FaqAccordion from "@/components/FaqAccordion";
import ConversionBanner from "@/components/ConversionBanner";
import JsonLd from "@/components/JsonLd";
import { appHref } from "@/lib/appUrl";
import {
  buildGraph,
  buildMetadata,
  faqSchema,
  siteNavSchema,
  softwareAppSchema,
  websiteSchema,
} from "@/lib/seo";
import { BENTO_CARDS, COGNITIVE_PILLARS, HOME_FAQS } from "@/data/site";
import styles from "./home.module.css";

export const metadata = buildMetadata({
  title: { absolute: "StudeQ — AI Notes, Quizzes, Flashcards & RAG Notebook" },
  description:
    "Turn lecture notes, PDFs, and textbook chapters into structured study guides, adaptive quizzes, SM-2 spaced repetition flashcards, and source-cited RAG answers.",
  path: "/",
  keywords: [
    "AI study platform",
    "AI quiz maker",
    "spaced repetition flashcards",
    "AI note taker",
    "source cited RAG notebook",
    "StudeQ",
  ],
});

const ACCENT_STYLES = {
  blue: { bg: "var(--accent-blue-bg)", color: "var(--accent-blue)" },
  violet: { bg: "var(--bg-lavender-tint)", color: "var(--brand-violet-hover)" },
  emerald: { bg: "var(--accent-emerald-bg)", color: "var(--accent-emerald)" },
  amber: { bg: "var(--accent-amber-bg)", color: "var(--accent-amber)" },
};

export default function HomePage() {
  const schemaData = buildGraph([
    websiteSchema(),
    siteNavSchema(),
    softwareAppSchema({ path: "/" }),
    faqSchema(HOME_FAQS),
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className={`hero-wash ${styles.heroSection}`} data-testid="home-hero">
        <div className="container">
          <div className={styles.heroInner}>
            <span className="pill-badge">
              <Sparkles size={14} aria-hidden="true" />
              <span>Academic Violet Studio · Active Recall</span>
            </span>

            <h1 className="hero-h1" style={{ marginTop: "20px" }}>
              Turn Dense Lectures Into{" "}
              <span className="butter-mark">Active Recall</span> That{" "}
              <span className="violet-italic">Actually Sticks.</span>
            </h1>

            <p className={`lead-copy ${styles.heroLead}`}>
              Upload PDFs, handwritten note photos, or transcripts. StudeQ converts
              your course materials into structured study notes, adaptive quizzes,
              SM-2 flashcards, and source-cited RAG Q&amp;A.
            </p>

            <div className={styles.heroActions}>
              <a
                href={appHref("/register")}
                className="btn-primary"
                data-testid="home-primary-cta"
              >
                <span>Start Studying Free</span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
              <Link
                href="/features/"
                className="btn-secondary"
                data-testid="home-secondary-cta"
              >
                Explore Study Suite
              </Link>
            </div>

            <div className={styles.heroFacts}>
              <span className={styles.heroFactItem}>
                <CheckCircle2 size={15} color="#059669" aria-hidden="true" />
                15 daily free AI credits + 50 welcome bonus
              </span>
              <span className={styles.heroFactItem}>
                <CheckCircle2 size={15} color="#059669" aria-hidden="true" />
                No credit card required
              </span>
              <span className={styles.heroFactItem}>
                <CheckCircle2 size={15} color="#059669" aria-hidden="true" />
                Isolated per-user RAG namespaces
              </span>
            </div>
          </div>

          <div className={styles.workbenchWrap}>
            <InteractiveWorkbench />
          </div>
        </div>
      </section>

      <section className="section-pad" data-testid="cognitive-pillars">
        <div className="container">
          <div className={styles.sectionHeader}>
            <span className="pill-badge">Cognitive Science Loop</span>
            <h2 className="section-h2" style={{ marginTop: "14px" }}>
              Built Around Memory Science, Not Passive Highlighting
            </h2>
            <p className="lead-copy" style={{ marginTop: "12px" }}>
              Every StudeQ workflow moves you from passive reading to retrieval,
              timed review, and targeted gap fixing.
            </p>
          </div>

          <div className="grid-4">
            {COGNITIVE_PILLARS.map((pillar) => (
              <article key={pillar.step} className={`surface-card ${styles.pillarCard}`}>
                <div className={styles.pillarStep}>
                  <span className={`mono-tag ${styles.stepNum}`}>
                    STEP {pillar.step}
                  </span>
                  <span className={styles.tagPill}>{pillar.tag}</span>
                </div>
                <h3 style={{ fontSize: "19px", fontWeight: 600 }}>{pillar.title}</h3>
                <p style={{ margin: 0, fontSize: "14.5px", color: "var(--ink-body)" }}>
                  {pillar.summary}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        className="section-pad"
        style={{ background: "var(--bg-surface-muted)" }}
        data-testid="bento-grid"
      >
        <div className="container">
          <div className={styles.sectionHeader}>
            <span className="pill-badge">Unified Study Workspace</span>
            <h2 className="section-h2" style={{ marginTop: "14px" }}>
              Five Focused Tools. Zero Context Switching.
            </h2>
            <p className="lead-copy" style={{ marginTop: "12px" }}>
              Keep your notes, practice tests, spaced repetition decks, RAG
              notebook, and study schedule connected in one place.
            </p>
          </div>

          <div className={styles.bentoGrid}>
            {BENTO_CARDS.map((card) => {
              const badgeStyle = ACCENT_STYLES[card.accent] || ACCENT_STYLES.violet;
              return (
                <article
                  key={card.id}
                  className={`surface-card ${styles.bentoCard} ${
                    card.wide ? styles.bentoWide : ""
                  }`}
                >
                  <div>
                    <span
                      className="mono-tag"
                      style={{
                        display: "inline-block",
                        padding: "4px 10px",
                        borderRadius: "9999px",
                        background: badgeStyle.bg,
                        color: badgeStyle.color,
                      }}
                    >
                      {card.badge}
                    </span>
                    <h3 className={`display-serif ${styles.bentoTitle}`}>
                      {card.title}
                    </h3>
                    <p className={styles.bentoDesc}>{card.description}</p>
                  </div>
                  <Link href={card.href} className={styles.bentoLink}>
                    <span>{card.cta}</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <FaqAccordion faqs={HOME_FAQS} heading="Frequently Asked Questions" />

      <ConversionBanner
        eyebrow="Start Free Today"
        title="Ready to Study With Structured Notes & Active Recall?"
        subtitle="Create a free StudeQ account with no credit card required and turn your next PDF into practice quizzes and SM-2 flashcards."
        primaryLabel="Get Started Free"
        primaryPath="/register"
        secondaryLabel="View Pricing"
        secondaryHref="/pricing/"
      />
    </>
  );
}
