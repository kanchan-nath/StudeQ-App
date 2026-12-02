import Link from "next/link";
import { Globe, Mail, BookOpen } from "lucide-react";
import BrandLogo from "./BrandLogo";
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
              href="https://www.linkedin.com/company/studeq/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="StudeQ on LinkedIn"
              className={styles.socialBtn}
            >
              <Globe size={16} />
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
