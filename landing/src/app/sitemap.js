import { canonicalUrl } from "@/lib/appUrl";
import { BLOG_POSTS } from "@/data/articles";

export const dynamic = "force-static";

const STATIC_ROUTES = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/features", changeFrequency: "weekly", priority: 0.9 },
  { path: "/features/note", changeFrequency: "monthly", priority: 0.85 },
  { path: "/features/quiz", changeFrequency: "monthly", priority: 0.85 },
  { path: "/features/flashcard", changeFrequency: "monthly", priority: 0.85 },
  { path: "/features/notebook", changeFrequency: "monthly", priority: 0.85 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.9 },
  { path: "/blog", changeFrequency: "daily", priority: 0.85 },
  { path: "/ai-for-study", changeFrequency: "monthly", priority: 0.8 },
  { path: "/best-free-ai-tools", changeFrequency: "monthly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.75 },
  { path: "/our-mission", changeFrequency: "monthly", priority: 0.7 },
  { path: "/login", changeFrequency: "monthly", priority: 0.7 },
  { path: "/register", changeFrequency: "monthly", priority: 0.75 },
  { path: "/privacy-policy", changeFrequency: "yearly", priority: 0.5 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.5 },
  { path: "/contact", changeFrequency: "yearly", priority: 0.6 },
];

export default function sitemap() {
  const defaultDate = new Date("2026-12-02T00:00:00.000Z");
  const staticEntries = STATIC_ROUTES.map((entry) => ({
    url: canonicalUrl(entry.path),
    lastModified: defaultDate,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));

  const blogEntries = BLOG_POSTS.map((post) => ({
    url: canonicalUrl(post.route),
    lastModified: post.updatedAt ? new Date(`${post.updatedAt}T00:00:00.000Z`) : defaultDate,
    changeFrequency: "monthly",
    priority: post.featured ? 0.8 : 0.75,
  }));

  return [...staticEntries, ...blogEntries];
}
