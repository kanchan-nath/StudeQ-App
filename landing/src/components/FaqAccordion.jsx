"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

export default function FaqAccordion({ faqs, heading = "Frequently Asked Questions" }) {
  const [openIndex, setOpenIndex] = useState(0);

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
          {faqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className="surface-card"
                style={{ overflow: "hidden", borderRadius: "16px" }}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  style={{
                    width: "100%",
                    padding: "18px 22px",
                    background: "transparent",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "16px",
                    textAlign: "left",
                    fontSize: "16px",
                    fontWeight: 600,
                    color: "var(--ink-heading)",
                  }}
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    style={{
                      flexShrink: 0,
                      color: "var(--brand-violet)",
                      transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 160ms ease",
                    }}
                  />
                </button>
                {isOpen && (
                  <div
                    style={{
                      padding: "0 22px 18px",
                      fontSize: "15px",
                      color: "var(--ink-body)",
                      lineHeight: 1.65,
                    }}
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
