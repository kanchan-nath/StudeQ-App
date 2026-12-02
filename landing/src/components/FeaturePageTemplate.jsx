import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import Breadcrumb from "./Breadcrumb";
import FaqAccordion from "./FaqAccordion";
import ConversionBanner from "./ConversionBanner";
import JsonLd from "./JsonLd";
import { appHref } from "@/lib/appUrl";
import {
  buildGraph,
  breadcrumbSchema,
  faqSchema,
  howToSchema,
  softwareAppSchema,
} from "@/lib/seo";
import { CORE_FEATURES } from "@/data/features";

const ACCENT_MAP = {
  blue: { bg: "var(--accent-blue-bg)", text: "var(--accent-blue)" },
  emerald: { bg: "var(--accent-emerald-bg)", text: "var(--accent-emerald)" },
  violet: { bg: "var(--bg-lavender-tint)", text: "var(--brand-violet)" },
  amber: { bg: "var(--accent-amber-bg)", text: "var(--accent-amber)" },
};

export default function FeaturePageTemplate({ feature }) {
  const accent = ACCENT_MAP[feature.accent] || ACCENT_MAP.violet;
  const breadcrumbItems = [
    { name: "Home", href: "/" },
    { name: "Features", href: "/features" },
    { name: feature.name, href: feature.route },
  ];

  const related = CORE_FEATURES.filter((item) => item.slug !== feature.slug);

  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    softwareAppSchema({
      name: `StudeQ ${feature.name}`,
      description: feature.seoDescription,
      path: feature.route,
    }),
    howToSchema({
      name: `How to use StudeQ ${feature.name}`,
      description: feature.subtitle,
      steps: feature.howToSteps,
    }),
    faqSchema(feature.faqs),
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />

          <div className="grid-2" style={{ alignItems: "center", gap: "36px" }}>
            <div>
              <span
                className="pill-badge"
                style={{ background: accent.bg, color: accent.text }}
              >
                {feature.badge}
              </span>
              <h1 className="hero-h1" style={{ marginTop: "16px" }}>
                {feature.h1Prefix}
                <span className="violet-italic">{feature.h1Highlight}</span>
                {feature.h1Suffix || ""}
              </h1>
              <p className="lead-copy" style={{ marginTop: "16px" }}>
                {feature.subtitle}
              </p>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "12px",
                  marginTop: "24px",
                }}
              >
                <a href={appHref(feature.ctaPath)} className="btn-primary">
                  <span>{feature.ctaLabel}</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </a>
                <Link href="/pricing/" className="btn-secondary">
                  View Pricing
                </Link>
              </div>
            </div>

            <div className="surface-card" style={{ padding: "24px", minWidth: 0 }}>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  paddingBottom: "14px",
                  marginBottom: "16px",
                  borderBottom: "1px solid var(--border-subtle)",
                }}
              >
                <span
                  className="mono-tag"
                  style={{
                    color: "var(--ink-muted)",
                    overflowWrap: "anywhere",
                    wordBreak: "break-word",
                    minWidth: 0,
                  }}
                >
                  {feature.preview.sourceLabel}
                </span>
                <span
                  className="pill-badge mono-tag"
                  style={{ background: accent.bg, color: accent.text, flexShrink: 0 }}
                >
                  {feature.preview.modeLabel}
                </span>
              </div>

              <h2
                style={{
                  fontSize: "18px",
                  fontWeight: 700,
                  marginBottom: "12px",
                }}
              >
                {feature.preview.heading}
              </h2>

              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                {feature.preview.bullets.map((bullet) => (
                  <li
                    key={bullet}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "8px",
                      fontSize: "14px",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      background: "var(--bg-canvas)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <CheckCircle2
                      size={16}
                      style={{
                        color: accent.text,
                        flexShrink: 0,
                        marginTop: "3px",
                      }}
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              <div
                style={{
                  marginTop: "14px",
                  padding: "12px 14px",
                  borderRadius: "10px",
                  background: "var(--bg-butter)",
                  fontSize: "13.5px",
                  fontWeight: 500,
                  color: "var(--ink-heading)",
                }}
              >
                {feature.preview.highlight}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad">
        <div className="container">
          <div style={{ textAlign: "center", marginBottom: "40px" }}>
            <span className="pill-badge">Capabilities</span>
            <h2 className="section-h2" style={{ marginTop: "14px" }}>
              Built for Fast, Accurate Study Sessions
            </h2>
          </div>

          <div className="grid-2">
            {feature.capabilities.map((cap) => (
              <div key={cap.title} className="surface-card" style={{ padding: "24px" }}>
                <h3 style={{ fontSize: "18px", fontWeight: 700, marginBottom: "8px" }}>
                  {cap.title}
                </h3>
                <p style={{ margin: 0, fontSize: "15px", color: "var(--ink-body)" }}>
                  {cap.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "16px" }}>
        <div className="container">
          <div style={{ textAlign: "center", marginBottom: "36px" }}>
            <span className="pill-badge">Workflow</span>
            <h2 className="section-h2" style={{ marginTop: "14px" }}>
              How {feature.name} Works in 3 Steps
            </h2>
          </div>

          <div className="grid-3">
            {feature.howToSteps.map((step, idx) => (
              <div key={step.title} className="surface-card" style={{ padding: "24px" }}>
                <span
                  className="pill-badge mono-tag"
                  style={{ marginBottom: "12px" }}
                >
                  Step 0{idx + 1}
                </span>
                <h3 style={{ fontSize: "18px", fontWeight: 700, marginBottom: "8px" }}>
                  {step.title}
                </h3>
                <p style={{ margin: 0, fontSize: "14.5px", color: "var(--ink-body)" }}>
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "16px" }}>
        <div className="container">
          <h2 className="section-h2" style={{ textAlign: "center", marginBottom: "28px" }}>
            Explore Other StudeQ Study Tools
          </h2>
          <div className="grid-3">
            {related.map((item) => (
              <Link
                key={item.slug}
                href={`${item.route}/`}
                className="surface-card"
                style={{ padding: "22px", display: "block" }}
              >
                <span className="pill-badge mono-tag">{item.badge}</span>
                <h3 style={{ fontSize: "17px", fontWeight: 700, marginTop: "12px" }}>
                  {item.name}
                </h3>
                <p
                  style={{
                    margin: "8px 0 0",
                    fontSize: "14px",
                    color: "var(--ink-muted)",
                  }}
                >
                  {item.seoDescription}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <FaqAccordion faqs={feature.faqs} />
      <ConversionBanner />
    </>
  );
}
