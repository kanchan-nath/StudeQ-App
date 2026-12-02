import FeaturePageTemplate from "@/components/FeaturePageTemplate";
import { FEATURE_BY_SLUG } from "@/data/features";
import { buildMetadata } from "@/lib/seo";

const feature = FEATURE_BY_SLUG.quiz;

export const metadata = buildMetadata({
  title: feature.seoTitle,
  description: feature.seoDescription,
  path: feature.route,
  keywords: ["AI quiz maker", "quiz from notes", "practice test generator", "StudeQ"],
});

export default function QuizFeaturePage() {
  return <FeaturePageTemplate feature={feature} />;
}
