import Link from "next/link";
import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";

export default function NotFound() {
  return (
    <div className="hero-wash">
      <PublicNavbar />
      <main
        className="container"
        style={{
          paddingTop: "152px",
          paddingBottom: "96px",
          textAlign: "center",
          maxWidth: "640px",
        }}
      >
        <span className="pill-badge mono-tag">404 — Page Not Found</span>
        <h1 className="hero-h1" style={{ marginTop: "20px" }}>
          This study page <span className="violet-italic">moved</span>.
        </h1>
        <p className="lead-copy" style={{ marginTop: "16px" }}>
          Explore our study tools, transparent pricing, or evidence-based study
          guides below.
        </p>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            justifyContent: "center",
            marginTop: "28px",
          }}
        >
          <Link href="/" className="btn-primary">
            Back to Home
          </Link>
          <Link href="/features/" className="btn-secondary">
            Explore Features
          </Link>
          <Link href="/blog/" className="btn-secondary">
            Read Study Guides
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
