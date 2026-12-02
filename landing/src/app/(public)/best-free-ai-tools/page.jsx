import ArticleTemplate from "@/components/ArticleTemplate";
import { PILLAR_BY_SLUG } from "@/data/articles";
import { buildMetadata } from "@/lib/seo";

const article = PILLAR_BY_SLUG["best-free-ai-tools"];

export const metadata = buildMetadata({
  title: article.title,
  description: article.description,
  path: article.route,
  type: "article",
  publishedTime: article.publishedAt,
  modifiedTime: article.updatedAt,
  keywords: ["best free AI study tools", "free AI quiz generator", "StudeQ"],
});

export default function BestFreeAiToolsPage() {
  return <ArticleTemplate article={article} />;
}
