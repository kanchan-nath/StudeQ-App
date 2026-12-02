import { canonicalUrl } from "@/lib/appUrl";

export const dynamic = "force-static";

const STATIC_ROUTES = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/features", changeFrequency: "weekly", priority: 0.9 },
  { path: "/features/note", changeFrequency: "monthly", priority: 0.85 },
  { path: "/features/quiz", changeFrequency: "monthly", priority: 0.85 },
  { path: "/features/flashcard", changeFrequency: "monthly", priority: 0.85 },
  { path: "/features/notebook", changeFrequency: "monthly", priority: 0.85 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.9 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.85 },
  { path: "/blog/10-20-70-rule-of-ai", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/ai-quiz-for-teacher", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/ai-quiz-generator", changeFrequency: "monthly", priority: 0.75 },
  { path: "/blog/ai-study-faster", changeFrequency: "monthly", priority: 0.75 },
  { path: "/blog/best-ai-tools-for-teachers", changeFrequency: "monthly", priority: 0.7 },
  {
    path: "/blog/how-ai-is-changing-the-way-students-learn-in-2026",
    changeFrequency: "monthly",
    priority: 0.7,
  },
  { path: "/blog/how-to-memorize-10x-faster", changeFrequency: "monthly", priority: 0.75 },
  { path: "/blog/quiz-from-notes", changeFrequency: "monthly", priority: 0.75 },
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
  const lastModified = new Date("2026-12-02T00:00:00.000Z");
  return STATIC_ROUTES.map((entry) => ({
    url: canonicalUrl(entry.path),
    lastModified,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));
}
