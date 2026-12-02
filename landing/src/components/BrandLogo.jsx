import Link from "next/link";
import Image from "next/image";

export default function BrandLogo({ size = 32 }) {
  return (
    <Link
      href="/"
      data-testid="brand-logo"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "10px",
        fontWeight: 700,
        fontSize: "1.25rem",
        letterSpacing: "-0.02em",
        color: "var(--ink-heading)",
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
        Stude<span style={{ color: "var(--brand-violet)" }}>Q</span>
      </span>
    </Link>
  );
}
