import Link from "next/link";
import { Mail, BookOpen } from "lucide-react";
import BrandLogo from "./BrandLogo";
import LaunchBadges from "./LaunchBadges";
import { FOOTER_COLUMNS } from "@/data/site";
import styles from "./PublicFooter.module.css";

export default function PublicFooter() {
  return (
    <footer className={styles.footer} data-testid="public-footer">
      <div className="container">
        <div className={styles.cols}>
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title}>
              <h2 className={styles.colTitle}>{col.title}</h2>
              <ul className={styles.linkList}>
                {col.links.map((item) => (
                  <li key={item.label}>
                    {item.external ? (
                      <a href={item.href} className={styles.link}>
                        {item.label}
                      </a>
                    ) : (
                      <Link href={item.href} className={styles.link}>
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <LaunchBadges />

        <div className={styles.bottomRow}>
          <div className={styles.brandCopy}>
            <BrandLogo size={26} />
            <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
              ·
            </span>
            <p className={styles.copyText}>
              © 2026 StudeQ Inc. Evidence-based academic technology.
            </p>
          </div>

          <div className={styles.socialRow}>
            <a
              href="https://www.linkedin.com/company/studeq"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="StudeQ on LinkedIn"
              className={styles.socialBtn}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                <rect width="4" height="12" x="2" y="9" />
                <circle cx="4" cy="4" r="2" />
              </svg>
            </a>
            <a
              href="https://www.instagram.com/studeqapp/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="StudeQ on Instagram"
              className={styles.socialBtn}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
            </a>
            <a
              href="https://www.youtube.com/channel/UCA8_l72xjqa2BT7NzTPBI0A"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="StudeQ on YouTube"
              className={styles.socialBtn}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17" />
                <path d="m10 15 5-3-5-3z" />
              </svg>
            </a>
            <a
              href="https://www.facebook.com/people/StudeQ/61597598327742/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="StudeQ on Facebook"
              className={styles.socialBtn}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
              </svg>
            </a>
            <Link
              href="/blog/"
              aria-label="StudeQ Study Guides"
              className={styles.socialBtn}
            >
              <BookOpen size={16} />
            </Link>
            <Link
              href="/contact/"
              aria-label="Contact StudeQ"
              className={styles.socialBtn}
            >
              <Mail size={16} />
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
