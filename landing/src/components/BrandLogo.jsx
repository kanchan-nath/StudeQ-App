import Link from "next/link";
import Image from "next/image";

export default function BrandLogo({ size = 32, theme = "light" }) {
  const isDark = theme === "dark";

  return (
    <Link
      href="/"
      data-testid="brand-logo"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "10px",
        fontFamily: "var(--font-inter), Inter, system-ui, sans-serif",
        fontWeight: 800,
        fontSize: "1.25rem",
        letterSpacing: "-0.03em",
        color: isDark ? "#fbfaf6" : "var(--ink-heading, #1c1926)",
        textDecoration: "none",
      }}
    >
      <Image
        src="/logo.svg"
        alt="StudeQ logo"
        width={size}
        height={size}
        priority
        style={{ borderRadius: "8px", flexShrink: 0 }}
      />
      <span>
        Stude
        <span style={{ color: isDark ? "#c4b5fd" : "var(--brand-violet, #7c3aed)" }}>
          Q
        </span>
      </span>
    </Link>
  );
}
