import { useId } from "react";
import { Link } from "react-router-dom";

const SIZE_MAP = {
  xs: { icon: 20, text: "text-sm", gap: "gap-1.5" },
  sm: { icon: 26, text: "text-base", gap: "gap-2" },
  md: { icon: 32, text: "text-[1.18rem]", gap: "gap-2.5" },
  lg: { icon: 40, text: "text-2xl", gap: "gap-3" },
  xl: { icon: 48, text: "text-3xl", gap: "gap-3.5" },
};

export function BrandMark({ size = 32, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const bgId = `studeq-bg-${uid}`;
  const sparkId = `studeq-spark-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="52%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#5b21b6" />
        </linearGradient>
        <linearGradient id={sparkId} x1="42" y1="10" x2="56" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#facc15" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${bgId})`} />
      <rect x="3" y="3" width="58" height="58" rx="15" stroke="#ffffff" strokeOpacity="0.2" strokeWidth="1.5" />

      <path
        d="M 33.58 45.23 A 14.8 14.8 0 1 1 43.73 35.08"
        stroke="#ffffff"
        strokeWidth="6.4"
        strokeLinecap="round"
      />
      <path
        d="M 35.4 36.9 L 47.8 49.3"
        stroke="#ffffff"
        strokeWidth="6.4"
        strokeLinecap="round"
      />
      <path
        d="M 48.2 9.0 C 48.8 13.8 50.4 15.4 55.2 16.0 C 50.4 16.6 48.8 18.2 48.2 23.0 C 47.6 18.2 46.0 16.6 41.2 16.0 C 46.0 15.4 47.6 13.8 48.2 9.0 Z"
        fill={`url(#${sparkId})`}
      />
    </svg>
  );
}

export default function BrandLogo({
  variant = "full",
  compact = false,
  size = "md",
  theme = "light",
  to,
  href,
  className = "",
  testId = "brand-logo",
}) {
  const effectiveVariant = compact ? "mark" : variant;
  const dims = SIZE_MAP[size] || SIZE_MAP.md;
  const isDark = theme === "dark";

  const inkClass = isDark ? "text-[#fbfaf6]" : "text-[#1c1926]";
  const accentClass = isDark ? "text-[#c4b5fd]" : "text-[#7c3aed]";

  const content = (
    <>
      {effectiveVariant !== "wordmark" && (
        <BrandMark
          size={dims.icon}
          className="transition-transform duration-150 group-hover:scale-[1.03]"
        />
      )}
      {effectiveVariant !== "mark" && (
        <span
          className={`font-sans font-extrabold tracking-[-0.03em] leading-none select-none ${dims.text} ${inkClass}`}
          style={{ fontFamily: "'Inter', system-ui, -apple-system, sans-serif" }}
        >
          Stude<span className={accentClass}>Q</span>
        </span>
      )}
    </>
  );

  const baseClass = `inline-flex items-center ${dims.gap} group no-underline ${className}`;
  const ariaLabel = effectiveVariant === "mark" ? "StudeQ" : undefined;

  if (to) {
    return (
      <Link to={to} className={baseClass} data-testid={testId} aria-label={ariaLabel}>
        {content}
      </Link>
    );
  }

  if (href) {
    return (
      <a href={href} className={baseClass} data-testid={testId} aria-label={ariaLabel}>
        {content}
      </a>
    );
  }

  return (
    <span className={baseClass} data-testid={testId} aria-label={ariaLabel}>
      {content}
    </span>
  );
}
