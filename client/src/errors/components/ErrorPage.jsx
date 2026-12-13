import React, { useCallback } from "react";
import { useInRouterContext, useNavigate, useRouteError } from "react-router-dom";
import styles from "../Error.module.css";
import ErrorIllustration from "./ErrorIllustration.jsx";
import {
  ERROR_CONFIG,
  ERROR_TYPES,
  resolveErrorType,
} from "../config/errorConfig.js";

// ── Router-safe CTA button factory ────────────────────────────────────────────
const RouterCTAButton = ({ label, action, onRetry, index }) => {
  const navigate = useNavigate();

  const handleClick = useCallback(() => {
    if (action === "back") navigate(-1);
    else if (action === "home") navigate("/dashboard");
    else if (action === "login") navigate("/login");
    else if (action === "retry" && onRetry) onRetry();
    else if (action === "retry") window.location.reload();
  }, [action, navigate, onRetry]);

  const isPrimary = index === 0;

  return (
    <button
      type="button"
      className={isPrimary ? styles.btnPrimary : styles.btnSecondary}
      onClick={handleClick}
    >
      {label}
    </button>
  );
};

const FallbackCTAButton = ({ label, action, onRetry, index }) => {
  const handleClick = useCallback(() => {
    if (action === "back") window.history.back();
    else if (action === "home") window.location.assign("/dashboard");
    else if (action === "login") window.location.assign("/login");
    else if (action === "retry" && onRetry) onRetry();
    else if (action === "retry") window.location.reload();
  }, [action, onRetry]);

  const isPrimary = index === 0;

  return (
    <button
      type="button"
      className={isPrimary ? styles.btnPrimary : styles.btnSecondary}
      onClick={handleClick}
    >
      {label}
    </button>
  );
};

const CTAButton = (props) => {
  const inRouter = useInRouterContext();
  return inRouter ? <RouterCTAButton {...props} /> : <FallbackCTAButton {...props} />;
};

// ── Main ErrorPage ────────────────────────────────────────────────────────────
/**
 * ErrorPage — full-page error display styled in StudeQ Academic Violet Studio.
 */
const ErrorPage = ({
  type,
  error,
  onRetry,
  inline = false,
  emptyState = false,
  customHeadline,
  customDescription,
  children,
}) => {
  const resolvedType = type ?? resolveErrorType(error) ?? ERROR_TYPES.UNKNOWN;
  const config = ERROR_CONFIG[resolvedType] || ERROR_CONFIG[ERROR_TYPES.UNKNOWN];

  const headline = customHeadline ?? config.headline;
  const description = customDescription ?? config.description;

  // ── Empty state variant ───────────────────────────────────────────────────
  if (emptyState) {
    return (
      <div
        className={styles.emptyState}
        role="status"
        aria-label={headline}
      >
        <ErrorIllustration
          icon="empty"
          className={styles.emptyIllustration}
        />
        <p className={styles.emptyHeadline}>{headline}</p>
        {description && <p className={styles.emptyDesc}>{description}</p>}
        {children}
      </div>
    );
  }

  // ── Inline variant ────────────────────────────────────────────────────────
  if (inline) {
    return (
      <div
        className={styles.inlineError}
        role="alert"
        aria-label={`Error: ${headline}`}
      >
        <ErrorIllustration
          icon={config.icon}
          className={styles.inlineIcon}
        />
        <p className={styles.inlineHeadline}>{headline}</p>
        {description && <p className={styles.inlineDesc}>{description}</p>}
        {config.ctas.length > 0 && (
          <div className={styles.actions}>
            {config.ctas.map((cta, i) => (
              <CTAButton
                key={cta.action}
                {...cta}
                index={i}
                onRetry={onRetry}
              />
            ))}
          </div>
        )}
        {children}
      </div>
    );
  }

  // ── Full-page variant ─────────────────────────────────────────────────────
  return (
    <main
      className={styles.errorPage}
      role="main"
      aria-label={`Error page: ${headline}`}
    >
      <div
        className={styles.orb}
        aria-hidden="true"
      >
        <div className={styles.orb1} />
        <div className={styles.orb2} />
      </div>

      <div
        className={styles.card}
        tabIndex={-1}
      >
        {resolvedType === ERROR_TYPES.SERVER_ERROR && (
          <div
            className={styles.scanEffect}
            aria-hidden="true"
          />
        )}

        <div className={styles.brandRow} aria-hidden="true">
          <span className={styles.brandMark}>S</span>
          <span className={styles.brandName}>StudeQ Workspace</span>
        </div>

        <div>
          {config.code && (
            <div
              className={styles.codeBadge}
              aria-label={`Error code ${config.code}`}
            >
              {config.code}
            </div>
          )}
        </div>

        <ErrorIllustration
          icon={config.icon}
          className={styles.illustration}
        />

        <h1 className={styles.headline}>{headline}</h1>
        <p className={styles.description}>{description}</p>

        {config.ctas.length > 0 && (
          <div
            className={styles.actions}
            role="group"
            aria-label="Recovery options"
          >
            {config.ctas.map((cta, i) => (
              <CTAButton
                key={cta.action}
                {...cta}
                index={i}
                onRetry={onRetry}
              />
            ))}
          </div>
        )}
        {children}
      </div>
    </main>
  );
};

export default ErrorPage;

// ── Route-aware wrapper for React Router errorElement ────────────────────────
export const RouteErrorPage = ({ onRetry }) => {
  const routeError = useRouteError?.();
  return (
    <ErrorPage
      error={routeError}
      onRetry={onRetry}
    />
  );
};
