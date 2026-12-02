import Link from "next/link";
import { ChevronRight } from "lucide-react";

export default function Breadcrumb({ items }) {
  return (
    <nav
      aria-label="Breadcrumb"
      data-testid="breadcrumb"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: "6px",
        fontSize: "13.5px",
        color: "var(--ink-muted)",
        marginBottom: "20px",
      }}
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span
            key={item.href}
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            {idx > 0 && <ChevronRight size={14} aria-hidden="true" />}
            {isLast ? (
              <span style={{ color: "var(--ink-heading)", fontWeight: 600 }}>
                {item.name}
              </span>
            ) : (
              <Link href={item.href} style={{ color: "var(--ink-muted)" }}>
                {item.name}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
