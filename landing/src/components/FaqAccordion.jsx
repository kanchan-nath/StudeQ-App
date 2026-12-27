import { ChevronDown } from "lucide-react";
import styles from "./FaqAccordion.module.css";

export default function FaqAccordion({ faqs, heading = "Frequently Asked Questions" }) {
  return (
    <section className="section-pad" data-testid="faq-accordion">
      <div className="container" style={{ maxWidth: "820px" }}>
        <div style={{ textAlign: "center", marginBottom: "36px" }}>
          <span className="pill-badge">FAQ</span>
          <h2 className="section-h2" style={{ marginTop: "14px" }}>
            {heading}
          </h2>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {faqs.map((item, idx) => (
            <details
              key={item.q}
              name="studeq-faq"
              open={idx === 0}
              className={`surface-card ${styles.faqItem}`}
            >
              <summary className={styles.faqSummary}>
                <span>{item.q}</span>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={styles.faqChevron}
                />
              </summary>
              <div className={styles.faqAnswer}>{item.a}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
