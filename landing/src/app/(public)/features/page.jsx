import Breadcrumb from "@/components/Breadcrumb";
import ConversionBanner from "@/components/ConversionBanner";
import JsonLd from "@/components/JsonLd";
import FeaturesHubClient from "./FeaturesHubClient";
import { canonicalUrl } from "@/lib/appUrl";
import {
  breadcrumbSchema,
  buildGraph,
  buildMetadata,
  softwareAppSchema,
} from "@/lib/seo";

export const metadata = buildMetadata({
  title: "StudeQ Study Tools — AI Notes, Quizzes, SM-2 Flashcards & RAG",
  description:
    "Explore the complete StudeQ AI study suite: smart lecture notes, adaptive quiz maker, SM-2 spaced repetition flashcards, and source-cited RAG notebook.",
  path: "/features",
  keywords: [
    "AI study suite",
    "AI note generator",
    "AI flashcard maker",
    "RAG textbook assistant",
  ],
});

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "Features", href: "/features/" },
];

export default function FeaturesPage() {
  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    {
      "@type": "CollectionPage",
      name: "StudeQ Study Suite",
      url: canonicalUrl("/features"),
      description: metadata.description,
    },
    softwareAppSchema({ path: "/features" }),
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
          <div style={{ textAlign: "center", maxWidth: "760px", marginInline: "auto" }}>
            <span className="pill-badge">Complete AI Study Suite</span>
            <h1 className="hero-h1" style={{ marginTop: "18px" }}>
              Every Tool You Need From{" "}
              <span className="butter-mark">First Lecture</span> to{" "}
              <span className="violet-italic">Exam Day.</span>
            </h1>
            <p className="lead-copy" style={{ marginTop: "16px" }}>
              Convert raw materials into structured notes, test weak areas with
              adaptive quizzes, and schedule retention automatically.
            </p>
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "24px" }}>
        <div className="container">
          <FeaturesHubClient />
        </div>
      </section>

      <ConversionBanner
        eyebrow="All-In-One Workspace"
        title="Try All StudeQ Study Tools Free"
        subtitle="Start with AI notes, adaptive quizzes, SM-2 flashcards, and source-cited RAG with zero credit card needed."
      />
    </>
  );
}
