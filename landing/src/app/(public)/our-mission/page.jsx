import Link from "next/link";
import { ArrowRight, Compass, Layers, ShieldCheck } from "lucide-react";
import Breadcrumb from "@/components/Breadcrumb";
import ConversionBanner from "@/components/ConversionBanner";
import JsonLd from "@/components/JsonLd";
import { canonicalUrl } from "@/lib/appUrl";
import { breadcrumbSchema, buildGraph, buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Our Mission — Accessible Active Recall for Every Student | StudeQ",
  description:
    "StudeQ exists to make evidence-based learning tools—active recall, spaced repetition, and source-grounded RAG—accessible to students everywhere.",
  path: "/our-mission",
  keywords: ["StudeQ mission", "academic equity", "spaced repetition access"],
});

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "Our Mission", href: "/our-mission/" },
];

const PILLARS = [
  {
    icon: Compass,
    title: "1. Replace Cramming With Calm Mastery",
    body: "High-stakes exams should reward deep understanding, not who stayed up rereading 200 highlighted PDF pages. StudeQ shortens prep friction so active recall becomes a daily 15-minute habit.",
  },
  {
    icon: Layers,
    title: "2. Keep Study Materials Grounded & Verifiable",
    body: "Students deserve explanations tied back to their actual syllabus and textbooks rather than generic web answers that drift from course terminology.",
  },
  {
    icon: ShieldCheck,
    title: "3. Make Core Tools Free to Start",
    body: "A capable starter tier—free quizzes, flashcard decks, and structured note summaries—ensures students can build better study habits without paywall barriers.",
  },
];

export default function OurMissionPage() {
  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    {
      "@type": "WebPage",
      name: "Our Mission — StudeQ",
      url: canonicalUrl("/our-mission"),
      description: metadata.description,
    },
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero" data-testid="mission-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
          <div style={{ maxWidth: "780px" }}>
            <span className="pill-badge">Our Mission</span>
            <h1 className="hero-h1" style={{ marginTop: "18px" }}>
              Academic Tools Should Teach You{" "}
              <span className="butter-mark">How to Think</span>, Not Just Generate{" "}
              <span className="violet-italic">Shortcuts.</span>
            </h1>
            <p className="lead-copy" style={{ marginTop: "16px" }}>
              AI study tools work best when they sharpen your recall instead of
              doing the thinking for you. StudeQ is built around genuine
              comprehension, retrieval practice, and spaced retention.
            </p>
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "20px" }}>
        <div className="container">
          <div className="grid-3">
            {PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article key={pillar.title} className="surface-card" style={{ padding: "26px" }}>
                  <div
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "12px",
                      background: "var(--bg-lavender-tint)",
                      color: "var(--brand-violet)",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "14px",
                    }}
                  >
                    <Icon size={20} aria-hidden="true" />
                  </div>
                  <h2 style={{ fontSize: "19px", fontWeight: 600 }}>{pillar.title}</h2>
                  <p style={{ margin: "10px 0 0", fontSize: "14.5px", color: "var(--ink-body)" }}>
                    {pillar.body}
                  </p>
                </article>
              );
            })}
          </div>

          <div
            className="surface-card"
            style={{
              padding: "28px",
              marginTop: "32px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "16px",
            }}
          >
            <div>
              <h2 style={{ fontSize: "20px", fontWeight: 600 }}>
                Explore the Cognitive Guides Behind StudeQ
              </h2>
              <p style={{ margin: "6px 0 0", fontSize: "14.5px", color: "var(--ink-muted)" }}>
                Read our breakdowns on spaced repetition, RAG workflows, and
                evidence-backed study schedules.
              </p>
            </div>
            <Link href="/blog/" className="btn-primary">
              <span>Browse Study Blog</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <ConversionBanner />
    </>
  );
}
