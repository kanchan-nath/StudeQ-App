import FeaturePageTemplate from "@/components/FeaturePageTemplate";
import { FEATURE_BY_SLUG } from "@/data/features";
import { buildMetadata } from "@/lib/seo";

const feature = FEATURE_BY_SLUG.notebook;

export const metadata = buildMetadata({
  title: feature.seoTitle,
  description: feature.seoDescription,
  path: feature.route,
  keywords: ["RAG notebook", "chat with PDF", "source cited study AI", "StudeQ"],
});

export default function NotebookFeaturePage() {
  return <FeaturePageTemplate feature={feature} />;
}
