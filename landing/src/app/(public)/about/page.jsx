import Link from "next/link";
import { ArrowRight, BookOpen, Lock, Sparkles } from "lucide-react";
import Breadcrumb from "@/components/Breadcrumb";
import ConversionBanner from "@/components/ConversionBanner";
import JsonLd from "@/components/JsonLd";
import { canonicalUrl } from "@/lib/appUrl";
import { breadcrumbSchema, buildGraph, buildMetadata, ORG_ID } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "About StudeQ — Built for Focused Active Recall & RAG Study",
  description:
    "Learn who builds StudeQ, why it exists, and how its engineering principles combine SM-2 spaced repetition with source-isolated RAG notebooks.",
  path: "/about",
  keywords: ["About StudeQ", "Kanchan Nath", "StudeQ team", "AI study architecture"],
});

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "About", href: "/about/" },
];

const PRINCIPLES = [
  {
    icon: BookOpen,
    title: "Grounded in Your Course Material",
    desc: "Instead of giving students generic chat replies, Notebook mode chunks and indexes your uploaded PDFs inside isolated per-user namespaces.",
  },
  {
    icon: Sparkles,
    title: "Cognitive Science Over Passive Cramming",
    desc: "Active recall quizzes and SM-2 spaced repetition force retrieval effort—where durable exam memory actually forms.",
  },
  {
    icon: Lock,
    title: "Transparent & Student-First Pricing",
    desc: "Every learner starts free with 5 AI quizzes per month, structured notes, and basic flashcard decks—without putting a credit card on file.",
  },
];

export default function AboutPage() {
  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    {
      "@type": "AboutPage",
      name: "About StudeQ",
      url: canonicalUrl("/about"),
      about: { "@id": ORG_ID },
      description: metadata.description,
    },
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero" data-testid="about-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
          <div style={{ maxWidth: "780px" }}>
            <span className="pill-badge">About StudeQ</span>
            <h1 className="hero-h1" style={{ marginTop: "18px" }}>
              Study Software Designed Around{" "}
              <span className="violet-italic">How Memory Actually Works.</span>
            </h1>
            <p className="lead-copy" style={{ marginTop: "16px" }}>
              StudeQ turns heavy PDFs, lecture transcripts, and handwritten notes
              into structured outlines, adaptive quizzes, SM-2 flashcards, and
              source-cited answers in one focused workspace.
            </p>
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "20px" }}>
        <div className="container">
          <div className="grid-3">
            {PRINCIPLES.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="surface-card" style={{ padding: "26px" }}>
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
                  <h2 style={{ fontSize: "19px", fontWeight: 600 }}>{item.title}</h2>
                  <p style={{ margin: "10px 0 0", fontSize: "14.5px", color: "var(--ink-body)" }}>
                    {item.desc}
                  </p>
                </article>
              );
            })}
          </div>

          <article
            className="surface-card"
            style={{
              padding: "32px",
              marginTop: "36px",
              display: "grid",
              gap: "20px",
            }}
            data-testid="founder-card"
          >
            <div>
              <span className="mono-tag" style={{ color: "var(--brand-violet)" }}>
                FOUNDER &amp; ARCHITECTURE TRANSPARENCY
              </span>
              <h2 className="section-h2" style={{ marginTop: "8px" }}>
                Built by Kanchan Nath
              </h2>
            </div>
            <p style={{ margin: 0, maxWidth: "780px" }}>
              StudeQ is built and maintained independently by Kanchan Nath with a
              clear goal: give students a calm, structured study workspace instead
              of bloated chat windows or expensive manual flashcard setup. The
              platform separates document parsing, adaptive quiz generation, SM-2
              spaced repetition intervals, and Pinecone/RAG vector retrieval into
              clean, predictable workflows.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
              <Link href="/our-mission/" className="btn-secondary">
                <span>Read Our Mission</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/contact/" className="btn-secondary">
                <span>Contact Support</span>
              </Link>
            </div>
          </article>
        </div>
      </section>

      <ConversionBanner />
    </>
  );
}
