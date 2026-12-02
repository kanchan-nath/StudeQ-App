"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PRICING_COMPARISON, PRICING_PLANS } from "@/data/pricing";
import { appHref } from "@/lib/appUrl";
import styles from "./pricing.module.css";

function formatPrice(plan, billing, currency) {
  const isYearly = billing === "yearly";
  const amount =
    currency === "INR"
      ? isYearly
        ? plan.inrYearly
        : plan.inrMonthly
      : isYearly
        ? plan.priceYearly
        : plan.priceMonthly;

  const symbol = currency === "INR" ? "₹" : "$";
  if (amount === 0) return { display: `${symbol}0`, period: "forever" };
  return {
    display: `${symbol}${amount.toLocaleString("en-US")}`,
    period: isYearly ? "/ year" : "/ month",
  };
}

export default function PricingClient() {
  const [billing, setBilling] = useState("monthly");
  const [currency, setCurrency] = useState("USD");

  return (
    <div data-testid="pricing-page">
      <div className={styles.toggleBar}>
        <div className={styles.segmented} role="group" aria-label="Billing interval">
          <button
            type="button"
            onClick={() => setBilling("monthly")}
            data-testid="billing-monthly"
            className={`${styles.segmentBtn} ${
              billing === "monthly" ? styles.segmentBtnActive : ""
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setBilling("yearly")}
            data-testid="billing-yearly"
            className={`${styles.segmentBtn} ${
              billing === "yearly" ? styles.segmentBtnActive : ""
            }`}
          >
            <span>Yearly</span>
            <span className={styles.savePill}>Save 20%</span>
          </button>
        </div>

        <div className={styles.segmented} role="group" aria-label="Currency selector">
          <button
            type="button"
            onClick={() => setCurrency("USD")}
            data-testid="currency-usd"
            className={`${styles.segmentBtn} ${
              currency === "USD" ? styles.segmentBtnActive : ""
            }`}
          >
            USD ($)
          </button>
          <button
            type="button"
            onClick={() => setCurrency("INR")}
            data-testid="currency-inr"
            className={`${styles.segmentBtn} ${
              currency === "INR" ? styles.segmentBtnActive : ""
            }`}
          >
            INR (₹)
          </button>
        </div>
      </div>

      <div className="grid-3">
        {PRICING_PLANS.map((plan) => {
          const { display, period } = formatPrice(plan, billing, currency);
          return (
            <article
              key={plan.planId}
              className={`surface-card ${styles.tierCard} ${
                plan.isPopular ? styles.tierPopular : ""
              }`}
              data-testid={`pricing-tier-${plan.planId}`}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <h2 className="display-serif" style={{ fontSize: "24px" }}>
                    {plan.name}
                  </h2>
                  <span
                    className="mono-tag"
                    style={{
                      padding: "4px 10px",
                      borderRadius: "9999px",
                      background: plan.isPopular
                        ? "var(--bg-lavender-tint)"
                        : "var(--bg-surface-muted)",
                      color: plan.isPopular
                        ? "var(--brand-violet-hover)"
                        : "var(--ink-muted)",
                    }}
                  >
                    {plan.badge}
                  </span>
                </div>

                <p style={{ margin: "10px 0 0", fontSize: "14.5px", color: "var(--ink-body)" }}>
                  {plan.description}
                </p>

                <div className={styles.priceRow}>
                  <span className={styles.priceNum} data-testid={`price-${plan.planId}`}>
                    {display}
                  </span>
                  <span className={styles.pricePeriod}>{period}</span>
                </div>

                <ul className={styles.featureList}>
                  {plan.features.map((feat) => (
                    <li key={feat} className={styles.featureItem}>
                      <CheckCircle2
                        size={16}
                        color="#059669"
                        style={{ flexShrink: 0, marginTop: "3px" }}
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href={appHref(plan.ctaPath)}
                className={plan.isPopular ? "btn-primary" : "btn-secondary"}
                style={{ width: "100%" }}
                data-testid={`cta-${plan.planId}`}
              >
                <span>{plan.ctaLabel}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </a>
            </article>
          );
        })}
      </div>

      <div className={`surface-card ${styles.tableWrap}`}>
        <table className={styles.matrixTable} aria-label="Plan comparison matrix">
          <thead>
            <tr>
              <th>Capability</th>
              <th>Free</th>
              <th style={{ color: "var(--brand-violet-hover)" }}>Pro</th>
              <th>Premium</th>
            </tr>
          </thead>
          <tbody>
            {PRICING_COMPARISON.map((row) => (
              <tr key={row.label}>
                <td style={{ fontWeight: 600, color: "var(--ink-heading)" }}>
                  {row.label}
                </td>
                <td style={{ color: "var(--ink-muted)" }}>{row.free}</td>
                <td style={{ color: "var(--ink-heading)", fontWeight: 600 }}>
                  {row.pro}
                </td>
                <td style={{ color: "var(--ink-body)" }}>{row.premium}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
