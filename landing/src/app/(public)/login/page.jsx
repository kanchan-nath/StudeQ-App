import JsonLd from "@/components/JsonLd";
import PublicAuthCard from "@/components/PublicAuthCard";
import { canonicalUrl } from "@/lib/appUrl";
import { breadcrumbSchema, buildGraph, buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Log In to StudeQ — AI Notes, Flashcards & Cited RAG Studio",
  description:
    "Sign in to your StudeQ workspace with Google, GitHub, email/password, or 6-digit email OTP across desktop and mobile.",
  path: "/login",
  keywords: ["StudeQ login", "AI study login", "StudeQ student sign in"],
});

export default function PublicLoginPage() {
  const schemaData = buildGraph([
    breadcrumbSchema([
      { name: "Home", href: "/" },
      { name: "Log In", href: "/login/" },
    ]),
    {
      "@type": "WebPage",
      name: "Log In to StudeQ",
      url: canonicalUrl("/login"),
      description: metadata.description,
    },
  ]);

  return (
    <>
      <JsonLd data={schemaData} />
      <PublicAuthCard initialMode="login" />
    </>
  );
}
