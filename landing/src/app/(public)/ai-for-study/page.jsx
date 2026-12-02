import ArticleTemplate from "@/components/ArticleTemplate";
import { PILLAR_BY_SLUG } from "@/data/articles";
import { buildMetadata } from "@/lib/seo";

const article = PILLAR_BY_SLUG["ai-for-study"];

export const metadata = buildMetadata({
  title: article.title,
  description: article.description,
  path: article.route,
  type: "article",
  publishedTime: article.publishedAt,
  modifiedTime: article.updatedAt,
  keywords: ["AI for study", "active recall AI", "spaced repetition AI", "StudeQ"],
});

export default function AiForStudyPage() {
  return <ArticleTemplate article={article} />;
}
