import "./globals.css";
import localFont from "next/font/local";
import { GoogleAnalytics } from "@next/third-parties/google";
import { SITE_URL } from "@/lib/appUrl";
import JsonLd from "@/components/JsonLd";
import { buildGraph, organizationSchema } from "@/lib/seo";

const besley = localFont({
  src: [
    { path: "./fonts/besley-latin.woff2", weight: "500 700", style: "normal" },
    { path: "./fonts/besley-latin-italic.woff2", weight: "500 700", style: "italic" },
  ],
  variable: "--font-besley",
  display: "swap",
  fallback: ["Georgia", "serif"],
  adjustFontFallback: "Times New Roman",
});

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "400 800",
  style: "normal",
  variable: "--font-inter",
  display: "swap",
  fallback: ["system-ui", "-apple-system", "sans-serif"],
  adjustFontFallback: "Arial",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "400 500",
  style: "normal",
  variable: "--font-mono",
  display: "swap",
  fallback: ["ui-monospace", "monospace"],
  adjustFontFallback: false,
});

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "StudeQ — AI Study Platform for Notes, Quizzes & Flashcards",
    template: "%s | StudeQ",
  },
  description:
    "Turn PDFs, lecture notes, and images into structured summaries, adaptive quizzes, SM-2 spaced repetition flashcards, and source-cited AI answers.",
  applicationName: "StudeQ",
  appleWebApp: {
    title: "StudeQ",
  },
  manifest: "/manifest.json",
  authors: [{ name: "Kanchan Nath", url: `${SITE_URL}/about/` }],
  creator: "Kanchan Nath",
  publisher: "StudeQ",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  verification: {
    google: "nuIuORa0PeSDcS_sze1GxUt1ET5hyhVBU5Vh3x1HWrc",
    other: {
      "msvalidate.01": "84C19D9F44AD40DB58C75CE622092E5A",
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "StudeQ",
    title: "StudeQ — AI Study Platform for Notes, Quizzes & Flashcards",
    description:
      "Turn PDFs, lecture notes, and images into structured summaries, adaptive quizzes, SM-2 flashcards, and source-cited AI answers.",
    url: `${SITE_URL}/`,
    images: [
      {
        url: `${SITE_URL}/og-image.png`,
        width: 1200,
        height: 630,
        alt: "StudeQ AI Study Studio",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "StudeQ — AI Study Platform",
    description:
      "Turn PDFs, lecture notes, and images into smart quizzes, flashcards, and source-cited notes.",
    creator: "Kanchan Nath",
    images: [`${SITE_URL}/og-image.png`],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
      { url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${besley.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body suppressHydrationWarning>
        <JsonLd data={buildGraph([organizationSchema()])} />
        {children}
        <GoogleAnalytics gaId="G-EPFWDB8HYE" />
      </body>
    </html>
  );
}
