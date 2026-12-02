import Breadcrumb from "@/components/Breadcrumb";
import JsonLd from "@/components/JsonLd";
import { canonicalUrl } from "@/lib/appUrl";
import { breadcrumbSchema, buildGraph, buildMetadata } from "@/lib/seo";
import styles from "../privacy-policy/trust.module.css";

export const metadata = buildMetadata({
  title: "Terms of Service — StudeQ",
  description:
    "Terms of Service governing acceptable use, student content ownership, subscriptions, and service availability for the StudeQ AI study platform.",
  path: "/terms",
  keywords: ["StudeQ terms of service", "acceptable use", "student content ownership"],
});

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "Terms of Service", href: "/terms/" },
];

const TERMS_SECTIONS = [
  {
    id: "eligibility",
    title: "1. Account & Eligibility",
    paragraphs: [
      "By creating an account on StudeQ, you agree to provide accurate registration information and keep your login credentials secure.",
    ],
  },
  {
    id: "ownership",
    title: "2. Your Study Materials & Ownership",
    paragraphs: [
      "You retain ownership of the notes, lecture transcripts, PDFs, and study materials you upload to StudeQ. You confirm that you hold the necessary rights or classroom permission to process materials you upload.",
    ],
  },
  {
    id: "acceptable-use",
    title: "3. Academic Integrity & Acceptable Use",
    paragraphs: [
      "StudeQ is built as a study aid for comprehension, active recall, and exam preparation. You are responsible for following your institution's academic integrity policies and never abusing automated endpoints or rate limits.",
    ],
  },
  {
    id: "billing",
    title: "4. Subscriptions & Upgrades",
    paragraphs: [
      "Free tier access includes monthly usage allowances without payment details. Paid upgrades (Pro and Premium) unlock expanded quotas under the billing cadence selected at checkout.",
    ],
  },
  {
    id: "contact",
    title: "5. Questions About These Terms",
    paragraphs: [
      "For questions regarding these Terms of Service, write to support@studeq.com.",
    ],
  },
];

export default function TermsPage() {
  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    {
      "@type": "WebPage",
      name: "StudeQ Terms of Service",
      url: canonicalUrl("/terms"),
      dateModified: "2026-12-02",
    },
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero" data-testid="terms-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
          <div style={{ maxWidth: "760px" }}>
            <span className="pill-badge">Legal &amp; Usage</span>
            <h1 className="hero-h1" style={{ marginTop: "18px" }}>
              Terms of Service
            </h1>
            <p className="lead-copy" style={{ marginTop: "14px" }}>
              Effective Date: December 2, 2026 · Support:{" "}
              <a
                href="mailto:support@studeq.com"
                style={{ color: "var(--brand-violet)", fontWeight: 600 }}
              >
                support@studeq.com
              </a>
            </p>
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "20px" }}>
        <div className="container">
          <div className={styles.trustLayout}>
            <aside className={`surface-card ${styles.tocCard} ${styles.tocSticky}`}>
              <div className={styles.tocTitle}>Terms Sections</div>
              <ul className={styles.tocList}>
                {TERMS_SECTIONS.map((sec) => (
                  <li key={sec.id}>
                    <a href={`#${sec.id}`} className={styles.tocLink}>
                      {sec.title}
                    </a>
                  </li>
                ))}
              </ul>
            </aside>

            <div className={`surface-card ${styles.policyCard}`}>
              {TERMS_SECTIONS.map((sec) => (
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
