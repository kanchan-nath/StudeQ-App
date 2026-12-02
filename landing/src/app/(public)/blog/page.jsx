import Breadcrumb from "@/components/Breadcrumb";
import ConversionBanner from "@/components/ConversionBanner";
import JsonLd from "@/components/JsonLd";
import BlogHubClient from "./BlogHubClient";
import { ARTICLES } from "@/data/articles";
import { blogHubSchema, breadcrumbSchema, buildGraph, buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "StudeQ Study Blog — Evidence-Based Learning & AI Study Guides",
  description:
    "Practical guides on active recall, spaced repetition, AI quiz workflows, PDF-to-notes methods, and free AI study tools for students.",
  path: "/blog",
  keywords: [
    "AI study guides",
    "active recall blog",
    "spaced repetition guide",
    "StudeQ blog",
  ],
});

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "Blog", href: "/blog/" },
];

export default function BlogPage() {
  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    ...blogHubSchema(ARTICLES),
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
          <div style={{ textAlign: "center", maxWidth: "740px", marginInline: "auto" }}>
            <span className="pill-badge">Study Science &amp; Playbooks</span>
            <h1 className="hero-h1" style={{ marginTop: "18px" }}>
              Practical Guides to Learn{" "}
              <span className="violet-italic">Deeply and Faster.</span>
            </h1>
            <p className="lead-copy" style={{ marginTop: "16px" }}>
              Evidence-backed study techniques paired with modern AI workflows for
              notes, practice tests, and spaced repetition.
            </p>
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "24px" }}>
        <div className="container">
          <BlogHubClient />
        </div>
      </section>

      <ConversionBanner
        eyebrow="Apply What You Read"
        title="Turn Any Guide Strategy Into Real Exam Prep"
        subtitle="Upload your lecture notes into StudeQ and put active recall and SM-2 spaced repetition into practice today."
      />
    </>
  );
}
