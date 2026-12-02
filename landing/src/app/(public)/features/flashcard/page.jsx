import FeaturePageTemplate from "@/components/FeaturePageTemplate";
import { FEATURE_BY_SLUG } from "@/data/features";
import { buildMetadata } from "@/lib/seo";

const feature = FEATURE_BY_SLUG.flashcard;

export const metadata = buildMetadata({
  title: feature.seoTitle,
  description: feature.seoDescription,
  path: feature.route,
  keywords: ["SM-2 flashcards", "spaced repetition AI", "flashcards from PDF", "StudeQ"],
});

export default function FlashcardFeaturePage() {
  return <FeaturePageTemplate feature={feature} />;
}
