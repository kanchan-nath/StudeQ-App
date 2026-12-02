import Breadcrumb from "@/components/Breadcrumb";
import JsonLd from "@/components/JsonLd";
import { canonicalUrl } from "@/lib/appUrl";
import { breadcrumbSchema, buildGraph, buildMetadata } from "@/lib/seo";
import styles from "./trust.module.css";

export const metadata = buildMetadata({
  title: "Privacy Policy — How StudeQ Handles Student Data & Notes",
  description:
    "Plain-English summary and full privacy policy explaining what data StudeQ collects, isolated per-user RAG storage, third-party processors, and deletion rights.",
  path: "/privacy-policy",
  keywords: ["StudeQ privacy policy", "student data privacy", "RAG isolation"],
});

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "Privacy Policy", href: "/privacy-policy/" },
];

const SECTIONS = [
  {
    id: "data-collected",
    title: "1. Information We Collect",
    paragraphs: [
      "When you register for StudeQ, we collect your account details (name, email address, and authentication credentials or OAuth profile).",
      "When you use study features, we store the notes, PDFs, uploaded images, flashcard decks, quiz attempts, timetable blocks, and chat messages you choose to submit.",
    ],
  },
  {
    id: "how-used",
    title: "2. How We Use Your Data",
    paragraphs: [
      "Your materials are used solely to generate your requested notes, quizzes, SM-2 flashcard schedules, study timetables, and Notebook RAG answers.",
      "We do not sell your personal information or uploaded study materials to advertisers or data brokers.",
    ],
  },
  {
    id: "rag-isolation",
    title: "3. Isolated RAG Namespaces & Storage",
    paragraphs: [
      "Documents indexed into StudeQ Notebook are chunked and stored inside vector namespaces scoped to your user account ID so other users cannot query your uploaded textbooks or notes.",
    ],
  },
  {
    id: "processors",
    title: "4. Infrastructure & Service Providers",
    paragraphs: [
      "StudeQ relies on cloud hosting, database storage, payment processing (Razorpay), analytics (Google Analytics), and AI inference APIs solely to deliver core platform functionality.",
    ],
  },
  {
    id: "rights",
    title: "5. Deletion & Privacy Requests",
    paragraphs: [
      "You can request export or deletion of your account and stored study data at any time by emailing privacy@studeq.com.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    {
      "@type": "WebPage",
      name: "StudeQ Privacy Policy",
      url: canonicalUrl("/privacy-policy"),
      dateModified: "2026-12-02",
    },
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero" data-testid="privacy-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
          <div style={{ maxWidth: "760px" }}>
            <span className="pill-badge">Trust &amp; Privacy</span>
            <h1 className="hero-h1" style={{ marginTop: "18px" }}>
              Privacy Policy
            </h1>
            <p className="lead-copy" style={{ marginTop: "14px" }}>
              Effective Date: December 2, 2026 · Contact:{" "}
              <a
                href="mailto:privacy@studeq.com"
                style={{ color: "var(--brand-violet)", fontWeight: 600 }}
              >
                privacy@studeq.com
              </a>
            </p>
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "20px" }}>
        <div className="container">
          <div className={styles.summaryGrid}>
            <div className={styles.summaryCard}>
              <div className="mono-tag" style={{ color: "var(--brand-violet-hover)" }}>
                ISOLATED VECTORS
              </div>
              <p style={{ margin: "8px 0 0", fontSize: "14.5px", fontWeight: 600 }}>
                Uploaded Notebook PDFs are partitioned by your user ID namespace.
              </p>
            </div>
            <div className={styles.summaryCard}>
              <div className="mono-tag" style={{ color: "var(--brand-violet-hover)" }}>
                NO DATA SALES
              </div>
              <p style={{ margin: "8px 0 0", fontSize: "14.5px", fontWeight: 600 }}>
                StudeQ never sells student profiles, notes, or uploads to third parties.
              </p>
            </div>
            <div className={styles.summaryCard}>
              <div className="mono-tag" style={{ color: "var(--brand-violet-hover)" }}>
                DELETION CONTROL
              </div>
              <p style={{ margin: "8px 0 0", fontSize: "14.5px", fontWeight: 600 }}>
                Request account and study data removal anytime via privacy@studeq.com.
              </p>
            </div>
          </div>

          <div className={styles.trustLayout}>
            <aside className={`surface-card ${styles.tocCard} ${styles.tocSticky}`}>
              <div className={styles.tocTitle}>Policy Sections</div>
              <ul className={styles.tocList}>
                {SECTIONS.map((sec) => (
                  <li key={sec.id}>
                    <a href={`#${sec.id}`} className={styles.tocLink}>
                      {sec.title}
                    </a>
                  </li>
                ))}
              </ul>
            </aside>

            <div className={`surface-card ${styles.policyCard}`}>
              {SECTIONS.map((sec) => (
                <section key={sec.id} id={sec.id} className={styles.policySection}>
                  <h2>{sec.title}</h2>
                  {sec.paragraphs.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
