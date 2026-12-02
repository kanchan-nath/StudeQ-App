import FeaturePageTemplate from "@/components/FeaturePageTemplate";
import { FEATURE_BY_SLUG } from "@/data/features";
import { buildMetadata } from "@/lib/seo";

const feature = FEATURE_BY_SLUG.note;

export const metadata = buildMetadata({
  title: feature.seoTitle,
  description: feature.seoDescription,
  path: feature.route,
  keywords: ["AI note taker", "PDF to notes", "handwritten notes OCR", "StudeQ"],
});

export default function NoteFeaturePage() {
  return <FeaturePageTemplate feature={feature} />;
}
