import Link from "next/link";
import { Mail, Shield, Sparkles } from "lucide-react";
import Breadcrumb from "@/components/Breadcrumb";
import ConversionBanner from "@/components/ConversionBanner";
import JsonLd from "@/components/JsonLd";
import { appHref, canonicalUrl } from "@/lib/appUrl";
import { breadcrumbSchema, buildGraph, buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Contact StudeQ — Student Support & Privacy Inquiries",
  description:
    "Reach StudeQ support for account help, billing questions, bug reports, or privacy requests.",
  path: "/contact",
  keywords: ["contact StudeQ", "StudeQ support email", "privacy@studeq.com"],
});

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "Contact", href: "/contact/" },
];

export default function ContactPage() {
  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    {
      "@type": "ContactPage",
      name: "Contact StudeQ",
      url: canonicalUrl("/contact"),
      description: metadata.description,
    },
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero" data-testid="contact-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
          <div style={{ maxWidth: "740px" }}>
            <span className="pill-badge">Support &amp; Trust</span>
            <h1 className="hero-h1" style={{ marginTop: "18px" }}>
              Get in Touch With <span className="violet-italic">StudeQ.</span>
            </h1>
            <p className="lead-copy" style={{ marginTop: "16px" }}>
              Need help with your study account, billing, or a data privacy
              request? Reach the right mailbox directly below.
            </p>
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "20px" }}>
        <div className="container">
          <div className="grid-3">
            <article className="surface-card" style={{ padding: "26px" }}>
              <Mail size={22} color="#7c3aed" aria-hidden="true" />
              <h2 style={{ fontSize: "19px", fontWeight: 600, marginTop: "14px" }}>
                General &amp; Account Support
              </h2>
              <p style={{ margin: "8px 0 14px", fontSize: "14.5px", color: "var(--ink-body)" }}>
                Questions about quizzes, flashcards, upgrades, or bug reports.
              </p>
              <a
                href="mailto:support@studeq.com"
                data-testid="contact-support-email"
                style={{ fontWeight: 600, color: "var(--brand-violet)" }}
              >
                support@studeq.com
              </a>
            </article>

            <article className="surface-card" style={{ padding: "26px" }}>
              <Shield size={22} color="#059669" aria-hidden="true" />
              <h2 style={{ fontSize: "19px", fontWeight: 600, marginTop: "14px" }}>
                Privacy &amp; Data Requests
              </h2>
              <p style={{ margin: "8px 0 14px", fontSize: "14.5px", color: "var(--ink-body)" }}>
                Account deletion, data export, or vector storage inquiries.
              </p>
              <a
                href="mailto:privacy@studeq.com"
                data-testid="contact-privacy-email"
                style={{ fontWeight: 600, color: "var(--brand-violet)" }}
              >
                privacy@studeq.com
              </a>
            </article>

            <article className="surface-card" style={{ padding: "26px" }}>
              <Sparkles size={22} color="#2563eb" aria-hidden="true" />
              <h2 style={{ fontSize: "19px", fontWeight: 600, marginTop: "14px" }}>
                Already Have an Account?
              </h2>
              <p style={{ margin: "8px 0 14px", fontSize: "14.5px", color: "var(--ink-body)" }}>
                Sign in to access your saved notes, SM-2 decks, and RAG notebook.
              </p>
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
                <a href={appHref("/login")} className="btn-primary">
                  Open StudeQ App
                </a>
                <Link href="/pricing/" className="btn-secondary">
                  View Pricing
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      <ConversionBanner />
    </>
  );
}
