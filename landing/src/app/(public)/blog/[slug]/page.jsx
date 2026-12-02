import { notFound } from "next/navigation";
import ArticleTemplate from "@/components/ArticleTemplate";
import { ARTICLE_BY_BLOG_SLUG, BLOG_POSTS } from "@/data/articles";
import { buildMetadata } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const article = ARTICLE_BY_BLOG_SLUG[slug];
  if (!article) return {};

  const fullTitle =
    article.title.length <= 50
      ? article.title
      : {
          absolute:
            article.title.length <= 60
              ? article.title
              : article.title.slice(0, 60).replace(/\s+\S*$/, ""),
        };

  return buildMetadata({
    title: fullTitle,
    description: article.description,
    path: article.route,
    type: "article",
    publishedTime: article.publishedAt,
    modifiedTime: article.updatedAt,
    keywords: [article.category, "StudeQ", "active recall", "study guide"],
  });
}

export default async function BlogPostPage({ params }) {
  const { slug } = await params;
  const article = ARTICLE_BY_BLOG_SLUG[slug];
  if (!article) notFound();
  return <ArticleTemplate article={article} />;
}
