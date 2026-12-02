import JsonLd from "@/components/JsonLd";
import PublicAuthCard from "@/components/PublicAuthCard";
import { canonicalUrl } from "@/lib/appUrl";
import { breadcrumbSchema, buildGraph, buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Create Free Account — StudeQ AI Study Studio",
  description:
    "Create your free StudeQ account to unlock 15 daily AI credits, Cited RAG Notebooks, FSRS flashcards, and adaptive practice quizzes.",
  path: "/register",
  keywords: ["StudeQ register", "StudeQ free signup", "AI study studio account"],
});

export default function PublicRegisterPage() {
  const schemaData = buildGraph([
    breadcrumbSchema([
      { name: "Home", href: "/" },
      { name: "Register", href: "/register/" },
    ]),
    {
      "@type": "WebPage",
      name: "Create Free StudeQ Account",
      url: canonicalUrl("/register"),
      description: metadata.description,
    },
  ]);

  return (
    <>
      <JsonLd data={schemaData} />
      <PublicAuthCard initialMode="register" />
    </>
  );
}
