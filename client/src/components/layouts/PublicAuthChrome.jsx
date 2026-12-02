import { useState } from "react";
import { Link } from "react-router-dom";
import { Menu, X, ShieldCheck, CheckCircle2, ArrowRight, Sparkles } from "lucide-react";

const LANDING_URL = (import.meta.env.VITE_LANDING_URL || "https://studeq.onrender.com").replace(/\/+$/, "");

const SHOWCASE_TILES = [
  {
    tag: "Notes Studio",
    color: "#2563eb",
    bg: "#eff6ff",
    title: "Cornell & Bionic Notes",
    body: "Convert PDFs and lectures into clean outlines & mind maps.",
  },
  {
    tag: "FSRS Memory",
    color: "#7c3aed",
    bg: "#efe9fd",
    title: "Spaced Repetition",
    body: "Review decks timed before forgetting with cloze & occlusion.",
  },
  {
    tag: "Adaptive Quiz",
    color: "#059669",
    bg: "#ecfdf5",
    title: "Smart Practice Tests",
    body: "Diagnose weak spots and spin up remediation flashcards.",
  },
  {
    tag: "Cited RAG [p. 19]",
    color: "#d97706",
    bg: "#fffbeb",
    title: "Grounded Textbook Chat",
    body: "Every answer links directly back to uploaded textbook pages.",
  },
];

export default function PublicAuthChrome({
  pillText = "15 Free Daily AI Credits · No Credit Card Required",
  titlePrefix,
  titleAccent,
  switchPrompt,
  children,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div
      className="min-h-screen flex flex-col bg-[#fbfaf6] text-[#3e3a47]"
      style={{
        backgroundImage:
          "radial-gradient(ellipse 80% 50% at 50% 0%, #efe9fd 0%, #fbfaf6 72%)",
      }}
    >
      {/* Synchronized Public Floating Pill Navbar */}
      <header className="sticky top-4 z-40 px-4 sm:px-6" data-testid="synced-public-navbar">
        <div className="mx-auto max-w-[1120px] rounded-full bg-white/90 backdrop-blur-md border border-[#e9e4d9] shadow-sm px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4">
          <a href={`${LANDING_URL}/`} className="inline-flex items-center gap-2.5 font-semibold text-[#1c1926]">
            <span className="w-8 h-8 rounded-lg bg-[#7c3aed] text-white font-bold inline-flex items-center justify-center shadow-[0_2px_0_#5b21b6]">
              Q
            </span>
            <span className="font-[Besley,Georgia,serif] text-lg tracking-tight text-[#1c1926]">
              Stude<span className="text-[#7c3aed]">Q</span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#3e3a47]" aria-label="Public links">
            <a href={`${LANDING_URL}/features/`} className="hover:text-[#7c3aed]">Features</a>
            <a href={`${LANDING_URL}/pricing/`} className="hover:text-[#7c3aed]">Pricing</a>
            <a href={`${LANDING_URL}/blog/`} className="hover:text-[#7c3aed]">Blog</a>
            <a href={`${LANDING_URL}/about/`} className="hover:text-[#7c3aed]">About</a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link to="/login" className="hidden sm:inline-flex whitespace-nowrap text-sm font-semibold !text-[#1c1926] hover:!text-[#7c3aed]">
              Log in
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full !bg-[#7c3aed] hover:!bg-[#6d28d9] !text-white text-xs sm:text-sm font-semibold px-4 py-2 shadow-[0_3px_0_#5b21b6] active:translate-y-0.5 transition"
            >
              <span>Start Free</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              className="md:hidden p-1.5 rounded-lg border border-[#e9e4d9] text-[#1c1926]"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="mx-auto max-w-[1120px] mt-2 rounded-2xl bg-white border border-[#e9e4d9] shadow-lg p-4 md:hidden space-y-2 text-sm">
            <a href={`${LANDING_URL}/features/`} className="block py-1.5 font-medium text-[#1c1926]">Features</a>
            <a href={`${LANDING_URL}/pricing/`} className="block py-1.5 font-medium text-[#1c1926]">Pricing</a>
            <a href={`${LANDING_URL}/blog/`} className="block py-1.5 font-medium text-[#1c1926]">Blog</a>
            <a href={`${LANDING_URL}/about/`} className="block py-1.5 font-medium text-[#1c1926]">About</a>
            <div className="flex gap-2 pt-2 border-t border-[#e9e4d9]">
              <Link to="/login" onClick={() => setMobileMenuOpen(false)} className="flex-1 text-center py-2 rounded-xl border border-[#d9d2c2] font-semibold text-[#1c1926]">Log in</Link>
              <Link to="/register" onClick={() => setMobileMenuOpen(false)} className="flex-1 text-center py-2 rounded-xl bg-[#7c3aed] text-white font-semibold">Start Free</Link>
            </div>
          </div>
        )}
      </header>

      {/* Main Split-Screen (Desktop) / Stacked (Mobile) Auth Content */}
      <main className="flex-1 mx-auto w-full max-w-[1160px] px-5 sm:px-8 pt-10 pb-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-stretch">
          <section className="lg:col-span-6 rounded-3xl bg-white border border-[#e9e4d9] shadow-[0_10px_30px_-12px_rgba(28,25,38,0.08)] p-6 sm:p-9 flex flex-col gap-5">
            <span className="self-start inline-flex items-center gap-2 rounded-full bg-[#efe9fd] border border-[#d9ccf8] px-3 py-1 text-xs font-semibold text-[#6d28d9]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {pillText}
            </span>

            <div>
              <h1 className="font-[Besley,Georgia,serif] text-2xl sm:text-4xl font-semibold tracking-tight text-[#1c1926] leading-tight">
                {titlePrefix}{" "}
                <span className="italic text-[#7c3aed]">{titleAccent}</span>
              </h1>
              {switchPrompt && <p className="mt-2 text-sm text-[#686274]">{switchPrompt}</p>}
            </div>

            {children}
          </section>

          <aside
            className="lg:col-span-6 rounded-3xl border border-[#d9ccf8] p-6 sm:p-9 flex flex-col justify-between gap-6"
            style={{
              background: "linear-gradient(155deg, #f5effe 0%, #ffffff 55%, #f3efe6 100%)",
            }}
            aria-label="StudeQ Highlights"
          >
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#e9e4d9] p-4 flex items-baseline gap-3">
                <span className="font-[Besley,Georgia,serif] text-3xl font-bold text-[#7c3aed] leading-none">
                  92%
                </span>
                <p className="text-sm text-[#3e3a47]">
                  of active StudeQ scholars recall more using{" "}
                  <strong>Cited RAG</strong> &amp; <strong>SM-2 Flashcards</strong>.
                </p>
              </div>

              <div>
                <h2 className="font-[Besley,Georgia,serif] text-xl font-semibold text-[#1c1926]">
                  Cognitive science meets verified active recall.
                </h2>
                <p className="mt-1 text-sm text-[#686274]">
                  Drop PDFs, lectures, or handwritten notes once—every device stays synchronized across desktop and mobile.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SHOWCASE_TILES.map((tile) => (
                  <div key={tile.tag} className="rounded-2xl bg-white border border-[#e9e4d9] p-3.5 space-y-1.5">
                    <span
                      className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{ color: tile.color, background: tile.bg }}
                    >
                      {tile.tag}
                    </span>
                    <p className="text-sm font-semibold text-[#1c1926]">{tile.title}</p>
                    <p className="text-xs text-[#686274] leading-relaxed">{tile.body}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#d9ccf8] flex flex-wrap items-center justify-between gap-2 text-xs text-[#686274]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1c1926]">
                <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
                Zero LLM training on your coursework
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#7c3aed]" aria-hidden="true" />
                Isolated per-user RAG namespaces
              </span>
            </div>
          </aside>
        </div>
      </main>

      {/* Synchronized 4-Column Public Footer */}
      <footer className="border-t border-[#e9e4d9] bg-white py-10 px-5 sm:px-8" data-testid="synced-public-footer">
        <div className="mx-auto max-w-[1160px] space-y-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-xs">
            <div className="space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#1c1926]">Features</h2>
              <ul className="space-y-1.5 text-[#686274]">
                <li><a href={`${LANDING_URL}/features/note/`} className="hover:text-[#7c3aed]">AI Smart Notes</a></li>
                <li><a href={`${LANDING_URL}/features/quiz/`} className="hover:text-[#7c3aed]">Adaptive Quiz Maker</a></li>
                <li><a href={`${LANDING_URL}/features/flashcard/`} className="hover:text-[#7c3aed]">SM-2 Flashcards</a></li>
                <li><a href={`${LANDING_URL}/features/notebook/`} className="hover:text-[#7c3aed]">Cited RAG Notebook</a></li>
              </ul>
            </div>
            <div className="space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#1c1926]">Study Guides</h2>
              <ul className="space-y-1.5 text-[#686274]">
                <li><a href={`${LANDING_URL}/blog/ai-study-faster/`} className="hover:text-[#7c3aed]">AI Study Faster</a></li>
                <li><a href={`${LANDING_URL}/blog/10-20-70-rule-of-ai/`} className="hover:text-[#7c3aed]">10/20/70 Rule of AI</a></li>
                <li><a href={`${LANDING_URL}/blog/quiz-from-notes/`} className="hover:text-[#7c3aed]">Quiz from Notes</a></li>
                <li><a href={`${LANDING_URL}/blog/`} className="hover:text-[#7c3aed]">All Blog Guides</a></li>
              </ul>
            </div>
            <div className="space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#1c1926]">Resources</h2>
              <ul className="space-y-1.5 text-[#686274]">
                <li><a href={`${LANDING_URL}/ai-for-study/`} className="hover:text-[#7c3aed]">AI for Study</a></li>
                <li><a href={`${LANDING_URL}/pricing/`} className="hover:text-[#7c3aed]">Pricing Plans</a></li>
                <li><Link to="/login" className="hover:text-[#7c3aed]">Log In</Link></li>
                <li><Link to="/register" className="hover:text-[#7c3aed]">Start Free</Link></li>
              </ul>
            </div>
            <div className="space-y-2.5">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#1c1926]">Company &amp; Legal</h2>
              <ul className="space-y-1.5 text-[#686274]">
                <li><a href={`${LANDING_URL}/about/`} className="hover:text-[#7c3aed]">About Us</a></li>
                <li><a href={`${LANDING_URL}/our-mission/`} className="hover:text-[#7c3aed]">Our Mission</a></li>
                <li><a href={`${LANDING_URL}/privacy-policy/`} className="hover:text-[#7c3aed]">Privacy Policy</a></li>
                <li><a href={`${LANDING_URL}/terms/`} className="hover:text-[#7c3aed]">Terms of Service</a></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-[#e9e4d9] flex flex-wrap items-center justify-between gap-4 text-xs text-[#686274]">
            <div className="flex items-center gap-2">
              <span className="font-[Besley,Georgia,serif] font-semibold text-sm text-[#1c1926]">
                Stude<span className="text-[#7c3aed]">Q</span>
              </span>
              <span>·</span>
              <span>© 2026 StudeQ Inc. Evidence-based academic technology.</span>
            </div>
            <a href={`${LANDING_URL}/contact/`} className="font-medium hover:text-[#7c3aed]">Contact Support</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
