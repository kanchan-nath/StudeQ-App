"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, Zap, Coins } from "lucide-react";
import {
  PRICING_COMPARISON,
  PRICING_PLANS,
  TOPUP_PACKS,
  FEATURE_CREDIT_CHART,
} from "@/data/pricing";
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
    display:
      currency === "INR"
        ? `${symbol}${Math.round(amount).toLocaleString("en-IN")}`
        : `${symbol}${Number(amount).toFixed(2)}`,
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
            <span className={styles.savePill}>Save 33%</span>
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

                <p
                  className="mono-tag"
                  style={{ margin: "4px 0 0", color: "var(--brand-violet-hover)", fontWeight: 600 }}
                >
                  {plan.creditsLabel}
                </p>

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

      {/* One-Time Top-Up Credit Packs */}
      <div style={{ marginTop: "40px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
          <Zap size={18} color="#7c3aed" aria-hidden="true" />
          <h2 className="display-serif" style={{ fontSize: "22px", margin: 0 }}>
            One-Time Top-Up Credit Packs
          </h2>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "18px",
          }}
        >
          {TOPUP_PACKS.map((pack) => {
            const packPrice =
              currency === "INR"
                ? `₹${pack.priceInr.toLocaleString("en-IN")}`
                : `$${pack.priceUsd.toFixed(2)}`;
            return (
              <div
                key={pack.packId}
                className="surface-card"
                style={{
                  padding: "22px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "16px",
                }}
                data-testid={`topup-pack-${pack.packId}`}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <h3 style={{ margin: 0, fontSize: "17px", color: "var(--ink-heading)" }}>
                      {pack.name}
                    </h3>
                    {pack.badge && (
                      <span
                        className="mono-tag"
                        style={{
                          padding: "2px 8px",
                          borderRadius: "9999px",
                          background: "#ecfdf5",
                          color: "#059669",
                          fontSize: "11px",
                        }}
                      >
                        {pack.badge}
                      </span>
                    )}
                  </div>
                  <p
                    className="mono-tag"
                    style={{ margin: "6px 0 4px", color: "var(--brand-violet-hover)", fontWeight: 600 }}
                  >
                    +{pack.credits.toLocaleString()} AI Credits · {pack.validity}
                  </p>
                  <p style={{ margin: 0, fontSize: "13.5px", color: "var(--ink-muted)" }}>
                    {pack.description}
                  </p>
                </div>
                <a
                  href={appHref("/settings/billing")}
                  className="btn-secondary"
                  style={{ whiteSpace: "nowrap" }}
                >
                  {packPrice}
                </a>
              </div>
            );
          })}
        </div>
      </div>

      {/* Feature-to-Credit Cost Chart */}
      <div className={`surface-card ${styles.tableWrap}`} style={{ marginTop: "36px" }}>
        <div style={{ padding: "18px 20px 6px", display: "flex", alignItems: "center", gap: "8px" }}>
          <Coins size={18} color="#7c3aed" aria-hidden="true" />
          <h2 className="display-serif" style={{ fontSize: "20px", margin: 0 }}>
            Feature-to-Credit Cost Chart
          </h2>
        </div>
        <table className={styles.matrixTable} aria-label="Feature credit cost chart">
          <thead>
            <tr>
              <th>Category</th>
              <th>Feature / Action</th>
              <th style={{ textAlign: "right", color: "var(--brand-violet-hover)" }}>Credit Cost</th>
            </tr>
          </thead>
          <tbody>
            {FEATURE_CREDIT_CHART.map((row) => (
              <tr key={row.feature}>
                <td className="mono-tag" style={{ color: "var(--ink-muted)" }}>
                  {row.category}
                </td>
                <td style={{ fontWeight: 500, color: "var(--ink-heading)" }}>{row.feature}</td>
                <td
                  className="mono-tag"
                  style={{ textAlign: "right", fontWeight: 700, color: "var(--brand-violet-hover)" }}
                >
                  {row.cost}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Plan Comparison Matrix */}
      <div className={`surface-card ${styles.tableWrap}`}>
        <table className={styles.matrixTable} aria-label="Plan comparison matrix">
          <thead>
            <tr>
              <th>Capability</th>
              <th>Free Scholar</th>
              <th style={{ color: "var(--brand-violet-hover)" }}>Student Pro</th>
              <th>Scholar</th>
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
