import { SITE_URL, canonicalUrl } from "./appUrl.js";

export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const SOFTWARE_ID = `${SITE_URL}/#software`;

export function buildMetadata({
  title,
  description,
  path = "/",
  keywords = [],
  ogImage = "/og-image.png",
  type = "website",
  publishedTime,
  modifiedTime,
}) {
  const canonical = canonicalUrl(path);
  const plainTitle = typeof title === "string" ? title : title?.absolute || "StudeQ";
  return {
    title,
    description,
    ...(keywords.length ? { keywords } : {}),
    alternates: { canonical },
    openGraph: {
      type,
      locale: "en_US",
      siteName: "StudeQ",
      title: plainTitle,
      description,
      url: canonical,
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
      images: [
        {
          url: ogImage.startsWith("http") ? ogImage : `${SITE_URL}${ogImage}`,
          width: 1200,
          height: 630,
          alt: plainTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: plainTitle,
      description,
      images: [ogImage.startsWith("http") ? ogImage : `${SITE_URL}${ogImage}`],
    },
  };
}

export function organizationSchema() {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: "StudeQ",
    url: `${SITE_URL}/`,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/icons/icon-512.png`,
      width: 512,
      height: 512,
    },
    founder: {
      "@type": "Person",
      name: "Kanchan Nath",
    },
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@studeq.com",
        url: canonicalUrl("/contact"),
      },
      {
        "@type": "ContactPoint",
        contactType: "privacy",
        email: "privacy@studeq.com",
        url: canonicalUrl("/privacy-policy"),
      },
    ],
    sameAs: [
      "https://www.linkedin.com/company/studeq",
      "https://www.instagram.com/studeqapp/",
      "https://www.youtube.com/channel/UCA8_l72xjqa2BT7NzTPBI0A",
      "https://www.facebook.com/people/StudeQ/61597598327742/",
    ],
  };
}

export function websiteSchema() {
  const siteHost = new URL(SITE_URL).hostname.toLowerCase();
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: "StudeQ",
    alternateName: ["StudeQ AI", siteHost],
    url: `${SITE_URL}/`,
    description:
      "AI study platform for structured notes, adaptive quizzes, SM-2 spaced repetition flashcards, and source-cited RAG answers.",
    inLanguage: "en",
    publisher: { "@id": ORG_ID },
  };
}

export function siteNavSchema() {
  return {
    "@type": "SiteNavigationElement",
    "@id": `${SITE_URL}/#navigation`,
    name: "Primary Navigation",
    hasPart: [
      { "@type": "WebPage", name: "Features", url: canonicalUrl("/features") },
      { "@type": "WebPage", name: "AI Smart Notes", url: canonicalUrl("/features/note") },
      { "@type": "WebPage", name: "Smart Quiz Maker", url: canonicalUrl("/features/quiz") },
      { "@type": "WebPage", name: "SM-2 Flashcards", url: canonicalUrl("/features/flashcard") },
      { "@type": "WebPage", name: "Cited RAG Notebook", url: canonicalUrl("/features/notebook") },
      { "@type": "WebPage", name: "Pricing", url: canonicalUrl("/pricing") },
      { "@type": "WebPage", name: "Study Guides & Blog", url: canonicalUrl("/blog") },
      { "@type": "WebPage", name: "About StudeQ", url: canonicalUrl("/about") },
    ],
  };
}

export function softwareAppSchema({
  name = "StudeQ",
  description = "AI study platform for turning PDFs, notes, and images into structured summaries, adaptive quizzes, spaced repetition flashcards, and source-cited RAG answers.",
  path = "/",
  featureList = [
    "AI Smart Notes",
    "Adaptive Quiz Maker",
    "SM-2 Spaced Repetition Flashcards",
    "Source-Cited RAG Notebook",
    "AI Study Tutor",
    "Study Timetable & Assignment Scheduler",
  ],
  offers,
} = {}) {
  return {
    "@type": "SoftwareApplication",
    "@id": path === "/" ? SOFTWARE_ID : `${canonicalUrl(path)}#software`,
    name,
    url: canonicalUrl(path),
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    inLanguage: "en",
    description,
    featureList,
    publisher: { "@id": ORG_ID },
    offers: offers || {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Free starter tier available",
    },
  };
}

export function breadcrumbSchema(items) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: canonicalUrl(item.href),
    })),
  };
}

export function faqSchema(faqs) {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.a,
      },
    })),
  };
}

export function howToSchema({ name, description, steps }) {
  return {
    "@type": "HowTo",
    name,
    description,
    step: steps.map((step, idx) => ({
      "@type": "HowToStep",
      position: idx + 1,
      name: step.title,
      text: step.description,
    })),
  };
}

export function pricingOffersSchema(plans) {
  const offers = [];
  for (const plan of plans) {
    if (plan.priceMonthly === 0) {
      offers.push({
        "@type": "Offer",
        name: `${plan.name} Plan`,
        price: "0",
        priceCurrency: "USD",
        description: plan.description,
      });
    } else {
      offers.push({
        "@type": "Offer",
        name: `${plan.name} Monthly`,
        price: String(plan.priceMonthly),
        priceCurrency: "USD",
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: plan.priceMonthly,
          priceCurrency: "USD",
          unitCode: "MON",
        },
        description: plan.description,
      });
      offers.push({
        "@type": "Offer",
        name: `${plan.name} Yearly`,
        price: String(plan.priceYearly),
        priceCurrency: "USD",
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          price: plan.priceYearly,
          priceCurrency: "USD",
          unitCode: "ANN",
        },
        description: `${plan.description} (annual billing)`,
      });
    }
  }
  return softwareAppSchema({
    path: "/pricing",
    offers,
  });
}

export function blogHubSchema(articles) {
  return [
    {
      "@type": "Blog",
      "@id": `${canonicalUrl("/blog")}#blog`,
      name: "StudeQ Study Science & AI Guides",
      url: canonicalUrl("/blog"),
      publisher: { "@id": ORG_ID },
    },
    {
      "@type": "ItemList",
      itemListElement: articles.map((article, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: canonicalUrl(article.route),
        name: article.h1,
      })),
    },
  ];
}

export function articleSchema(article) {
  const url = canonicalUrl(article.route);
  return {
    "@type": article.route.startsWith("/blog/") ? "BlogPosting" : "Article",
    "@id": `${url}#article`,
    headline: article.h1,
    description: article.description,
    url,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    image: `${SITE_URL}/og-image.png`,
    author: {
      "@type": "Person",
      name: article.author || "Kanchan Nath",
    },
    publisher: { "@id": ORG_ID },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
  };
}

export function buildGraph(nodes) {
  return {
    "@context": "https://schema.org",
    "@graph": nodes.filter(Boolean),
  };
}
