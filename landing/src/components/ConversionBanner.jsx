import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { appHref } from "@/lib/appUrl";

export default function ConversionBanner({
  eyebrow = "Academic Violet Studio",
  title = "Turn Your Next Lecture or PDF Into Active Recall.",
  subtitle = "Start free with AI notes, adaptive quizzes, SM-2 flashcards, and source-cited RAG.",
  primaryLabel = "Get Started Free",
  primaryPath = "/register",
  secondaryLabel = "Compare Plans",
  secondaryHref = "/pricing/",
}) {
  return (
    <section className="section-pad" style={{ paddingTop: "24px" }}>
      <div className="container">
        <div
          style={{
            borderRadius: "28px",
            padding: "56px 28px",
            textAlign: "center",
            color: "#ffffff",
            background:
              "linear-gradient(135deg, #6d28d9 0%, #7c3aed 55%, #5b21b6 100%)",
            boxShadow: "0 24px 50px -18px rgba(109, 40, 217, 0.45)",
          }}
        >
          <span
            style={{
              display: "inline-block",
              padding: "5px 14px",
              borderRadius: "9999px",
              background: "rgba(255,255,255,0.16)",
              fontSize: "12.5px",
              fontWeight: 600,
              marginBottom: "16px",
            }}
          >
            {eyebrow}
          </span>
          <h2
            className="display-serif"
            style={{
              color: "#ffffff",
              fontSize: "clamp(1.85rem, 3.6vw, 2.85rem)",
              lineHeight: 1.15,
              maxWidth: "740px",
              margin: "0 auto",
            }}
          >
            {title}
          </h2>
          <p
            style={{
              color: "rgba(255,255,255,0.9)",
              maxWidth: "580px",
              margin: "16px auto 0",
              fontSize: "16px",
            }}
          >
            {subtitle}
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "12px",
              marginTop: "28px",
            }}
          >
            <a
              href={appHref(primaryPath)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "13px 24px",
                borderRadius: "14px",
                background: "#ffffff",
                color: "#5b21b6",
                fontWeight: 700,
                fontSize: "15px",
              }}
            >
              <span>{primaryLabel}</span>
              <ArrowRight size={16} aria-hidden="true" />
            </a>
            {secondaryLabel && secondaryHref && (
              <Link
                href={secondaryHref}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "13px 22px",
                  borderRadius: "14px",
                  border: "1px solid rgba(255,255,255,0.35)",
                  background: "rgba(255,255,255,0.1)",
                  color: "#ffffff",
                  fontWeight: 600,
                  fontSize: "15px",
                }}
              >
                {secondaryLabel}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
