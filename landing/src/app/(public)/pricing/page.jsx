import Breadcrumb from "@/components/Breadcrumb";
import ConversionBanner from "@/components/ConversionBanner";
import FaqAccordion from "@/components/FaqAccordion";
import JsonLd from "@/components/JsonLd";
import PricingClient from "./PricingClient";
import { PRICING_FAQS, PRICING_PLANS } from "@/data/pricing";
import {
  breadcrumbSchema,
  buildGraph,
  buildMetadata,
  faqSchema,
  pricingOffersSchema,
} from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Pricing — Free, Pro & Premium Student Plans",
  description:
    "Compare StudeQ Free, Pro ($9/month), and Premium ($19/month) student plans with 20% annual savings, USD/INR estimates, and full feature quotas.",
  path: "/pricing",
  keywords: ["StudeQ pricing", "AI study platform cost", "free AI quiz maker"],
});

const breadcrumbItems = [
  { name: "Home", href: "/" },
  { name: "Pricing", href: "/pricing/" },
];

export default function PricingPage() {
  const schemaData = buildGraph([
    breadcrumbSchema(breadcrumbItems),
    pricingOffersSchema(PRICING_PLANS),
    faqSchema(PRICING_FAQS),
  ]);

  return (
    <>
      <JsonLd data={schemaData} />

      <section className="hero-wash page-hero">
        <div className="container">
          <Breadcrumb items={breadcrumbItems} />
          <div style={{ textAlign: "center", maxWidth: "740px", marginInline: "auto" }}>
            <span className="pill-badge">Transparent Student Pricing</span>
            <h1 className="hero-h1" style={{ marginTop: "18px" }}>
              Start Free. Upgrade Only When Your{" "}
              <span className="violet-italic">Course Load Grows.</span>
            </h1>
            <p className="lead-copy" style={{ marginTop: "16px" }}>
              Begin with 5 AI quizzes per month and basic SM-2 flashcard decks
              for $0, or unlock unlimited active recall and cited RAG notebooks.
            </p>
          </div>
        </div>
      </section>

      <section className="section-pad" style={{ paddingTop: "24px" }}>
        <div className="container">
          <PricingClient />
        </div>
      </section>

      <FaqAccordion faqs={PRICING_FAQS} heading="Pricing Questions Answered" />

      <ConversionBanner
        eyebrow="No Credit Card Required"
        title="Create Your Free StudeQ Account in 30 Seconds"
        subtitle="Test AI smart notes, adaptive quizzes, and SM-2 spaced repetition before deciding whether to upgrade."
      />
    </>
  );
}
