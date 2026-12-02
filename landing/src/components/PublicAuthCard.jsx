"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSearch,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import {
  authRequest,
  redirectToWorkspace,
  signInWithProvider,
} from "@/lib/authApi";
import styles from "./PublicAuthCard.module.css";

const SHOWCASE_TILES = [
  {
    tag: "Notes Studio",
    color: "#2563eb",
    bg: "#eff6ff",
    title: "Cornell & Bionic Notes",
    body: "Turn dense lecture slides into scannable outlines & mind maps.",
  },
  {
    tag: "FSRS Memory",
    color: "#7c3aed",
    bg: "#efe9fd",
    title: "Spaced Repetition",
    body: "Surface flashcards right before decay with cloze & occlusion.",
  },
  {
    tag: "Adaptive Quiz",
    color: "#059669",
    bg: "#ecfdf5",
    title: "Smart Practice Tests",
    body: "Pinpoint weak concepts and auto-build remediation decks.",
  },
  {
    tag: "Cited RAG [p. 19]",
    color: "#d97706",
    bg: "#fffbeb",
    title: "Grounded Textbook Chat",
    body: "Every AI answer links back to your exact uploaded PDF page.",
  },
];

export default function PublicAuthCard({ initialMode = "login" }) {
  const [mode, setMode] = useState(initialMode); // "login" | "register" | "otp" | "forgot"
  const [otpPurpose, setOtpPurpose] = useState("verify_email");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    name: "",
    grade: "",
    email: "",
    password: "",
    referralCode: "",
    otp: "",
  });

  const setField = (key, val) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const handleOAuth = async (provider) => {
    setError("");
    setNotice("");
    setLoading(true);
    try {
      await signInWithProvider(provider, {
        referralCode: form.referralCode.trim(),
      });
      setNotice("Signed in! Launching your StudeQ workspace...");
      redirectToWorkspace();
    } catch (err) {
      setError(err.message || `${provider} login failed`);
    } finally {
      setLoading(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      if (mode === "login") {
        await authRequest("/api/auth/login", {
          email: form.email,
          password: form.password,
        });
        setNotice("Welcome back! Opening your study studio...");
        redirectToWorkspace();
        return;
      }

      if (mode === "register") {
        await authRequest("/api/auth/register", {
          name: form.name,
          email: form.email,
          password: form.password,
          grade: form.grade,
          ...(form.referralCode.trim()
            ? { referralCode: form.referralCode.trim() }
            : {}),
        });
        await authRequest("/api/auth/request-otp", {
          email: form.email,
          purpose: "verify_email",
        }).catch(() => null);
        setOtpPurpose("verify_email");
        setMode("otp");
        setNotice(
          "Account created! Enter the 6-digit verification OTP sent to your email."
        );
        return;
      }

      if (mode === "forgot") {
        await authRequest("/api/auth/forgot-password", {
          email: form.email,
          purpose: "reset_password",
        });
        setOtpPurpose("reset_password");
        setMode("otp");
        setNotice("6-digit password reset OTP sent via email.");
        return;
      }

      if (mode === "otp") {
        if (otpPurpose === "reset_password") {
          await authRequest("/api/auth/reset-password", {
            email: form.email,
            otp: form.otp.trim(),
            newPassword: form.password,
          });
          setNotice("Password updated! Sign in with your new credentials.");
          setMode("login");
          setField("password", "");
          setField("otp", "");
        } else {
          await authRequest("/api/auth/verify-otp", {
            email: form.email,
            otp: form.otp.trim(),
            purpose: "verify_email",
          });
          setNotice("Email verified! You can now sign in to your studio.");
          setMode("login");
          setField("otp", "");
        }
      }
    } catch (err) {
      setError(err.message || "Request failed. Please check your details.");
    } finally {
      setLoading(false);
    }
  };

  const isRegister = mode === "register";

  return (
    <section className={`hero-wash ${styles.authSection}`} data-testid="public-auth-section">
      <div className="container">
        <div className={styles.authGrid}>
          {/* Left: Synchronized Auth Card (OAuth-first + Email/Password + OTP) */}
          <div className={styles.authCard}>
            <span className={styles.topPill}>
              <Sparkles size={14} aria-hidden="true" />
              {isRegister
                ? "15 Free Daily AI Credits · No Credit Card Required"
                : "Academic Violet Studio · Synced Across Devices"}
            </span>

            <div>
              {mode === "login" && (
                <>
                  <h1 className={styles.heading}>
                    Welcome back to your{" "}
                    <span className={styles.headingAccent}>study studio</span>
                  </h1>
                  <p className={styles.switchText}>
                    New to StudeQ?{" "}
                    <Link href="/register/" className={styles.inlineLink}>
                      Create a free account →
                    </Link>
                  </p>
                </>
              )}

              {mode === "register" && (
                <>
                  <h1 className={styles.heading}>
                    Create your{" "}
                    <span className={styles.headingAccent}>scholar account</span>
                  </h1>
                  <p className={styles.switchText}>
                    Already have an account?{" "}
                    <Link href="/login/" className={styles.inlineLink}>
                      Log in →
                    </Link>
                  </p>
                </>
              )}

              {mode === "forgot" && (
                <>
                  <h1 className={styles.heading}>
                    Reset your{" "}
                    <span className={styles.headingAccent}>studio password</span>
                  </h1>
                  <p className={styles.switchText}>
                    Remembered it?{" "}
                    <button
                      type="button"
                      onClick={() => setMode("login")}
                      className={styles.modeLinkBtn}
                    >
                      Back to log in
                    </button>
                  </p>
                </>
              )}

              {mode === "otp" && (
                <>
                  <h1 className={styles.heading}>
                    Verify with{" "}
                    <span className={styles.headingAccent}>6-digit OTP</span>
                  </h1>
                  <p className={styles.switchText}>
                    Sent to {form.email || "your inbox"} via Nodemailer.{" "}
                    <button
                      type="button"
                      onClick={() => setMode("login")}
                      className={styles.modeLinkBtn}
                    >
                      Back to log in
                    </button>
                  </p>
                </>
              )}
            </div>

            {(mode === "login" || mode === "register") && (
              <>
                <div className={styles.socialRow}>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleOAuth("google")}
                    className={styles.socialBtn}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                    Continue with Google
                  </button>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleOAuth("github")}
                    className={styles.socialBtn}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.08 11.08 0 0 1 5.8 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.07.78 2.15v3.19c0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
                    </svg>
                    Continue with GitHub
                  </button>
                </div>

                <div className={styles.divider}>
                  <span>or continue with email</span>
                </div>
              </>
            )}

            {error && (
              <div className={styles.alertError} role="alert">
                {error}
              </div>
            )}
            {notice && (
              <div className={styles.alertSuccess} role="status">
                {notice}
              </div>
            )}

            <form className={styles.form} onSubmit={handleManualSubmit}>
              {isRegister && (
                <div className={styles.rowTwo}>
                  <div className={styles.field}>
                    <label htmlFor="auth-name" className={styles.label}>
                      Full Name
                    </label>
                    <div className={styles.inputWrap}>
                      <User size={16} className={styles.inputIcon} aria-hidden="true" />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => setField("name", e.target.value)}
                        placeholder="Kanchan Nath"
                        className={styles.input}
                      />
                    </div>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="auth-grade" className={styles.label}>
                      Academic Level
                    </label>
                    <div className={styles.inputWrap}>
                      <BookOpen size={16} className={styles.inputIcon} aria-hidden="true" />
                      <input
                        id="auth-grade"
                        type="text"
                        value={form.grade}
                        onChange={(e) => setField("grade", e.target.value)}
                        placeholder="Undergraduate / NEET / STEM"
                        className={styles.input}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className={styles.field}>
                <div className={styles.labelRow}>
                  <label htmlFor="auth-email" className={styles.label}>
                    University or Personal Email
                  </label>
                  {isRegister && (
                    <span className={styles.hintBadge}>20% SCHOLAR20 ready</span>
                  )}
                </div>
                <div className={styles.inputWrap}>
                  <Mail size={16} className={styles.inputIcon} aria-hidden="true" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setField("email", e.target.value)}
                    placeholder="you@university.edu"
                    className={styles.input}
                  />
                </div>
              </div>

              {mode === "otp" && (
                <div className={styles.field}>
                  <label htmlFor="auth-otp" className={styles.label}>
                    6-Digit OTP Code
                  </label>
                  <input
                    id="auth-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={form.otp}
                    onChange={(e) => setField("otp", e.target.value)}
                    placeholder="123456"
                    className={`${styles.input} ${styles.inputPlain}`}
                  />
                </div>
              )}

              {(mode === "login" ||
                mode === "register" ||
                (mode === "otp" && otpPurpose === "reset_password")) && (
                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <label htmlFor="auth-password" className={styles.label}>
                      {mode === "otp" ? "New Password" : "Password"}
                    </label>
                    {mode === "login" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setNotice("");
                          setMode("forgot");
                        }}
                        className={styles.modeLinkBtn}
                      >
                        Forgot password?
                      </button>
                    ) : (
                      <span className={styles.hintText}>Use 8+ chars</span>
                    )}
                  </div>
                  <div className={styles.inputWrap}>
                    <Lock size={16} className={styles.inputIcon} aria-hidden="true" />
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      minLength={8}
                      required
                      value={form.password}
                      onChange={(e) => setField("password", e.target.value)}
                      placeholder="Enter your password"
                      className={`${styles.input} ${styles.inputPassword}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className={styles.eyeBtn}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              )}

              {isRegister && (
                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <label htmlFor="auth-referral" className={styles.label}>
                      Peer Referral Code (Optional)
                    </label>
                    <span className={styles.hintBadge}>+5 Bonus Credits</span>
                  </div>
                  <input
                    id="auth-referral"
                    type="text"
                    value={form.referralCode}
                    onChange={(e) => setField("referralCode", e.target.value)}
                    placeholder="STQ-XXXXXX"
                    className={`${styles.input} ${styles.inputPlain}`}
                  />
                </div>
              )}

              <button type="submit" disabled={loading} className={styles.submitBtn}>
                <span>
                  {loading
                    ? "Authenticating..."
                    : mode === "login"
                    ? "Log in to Studio"
                    : mode === "register"
                    ? "Create Free Account"
                    : mode === "forgot"
                    ? "Send 6-Digit Reset OTP"
                    : otpPurpose === "reset_password"
                    ? "Confirm New Password"
                    : "Verify Email OTP"}
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </form>

            <div className={styles.cardFooterMeta}>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setNotice("");
                  setOtpPurpose("verify_email");
                  setMode("otp");
                }}
                className={styles.modeLinkBtn}
              >
                Verify email with 6-digit OTP
              </button>

              <span>
                By continuing you accept our{" "}
                <Link href="/terms/" className={styles.inlineLink}>
                  Terms
                </Link>{" "}
                &amp;{" "}
                <Link href="/privacy-policy/" className={styles.inlineLink}>
                  Privacy
                </Link>
              </span>
            </div>
          </div>

          {/* Right: Editorial Social Proof & Feature Showcase (matches Desktop & stacks cleanly on Mobile) */}
          <aside className={styles.showcasePanel} aria-label="StudeQ Study Highlights">
            <div className={styles.showcaseTop}>
              <div className={styles.statCallout}>
                <span className={styles.statBig}>92%</span>
                <p className={styles.statDesc}>
                  of active StudeQ scholars recall concepts faster using{" "}
                  <strong>Cited RAG</strong> and <strong>SM-2 Flashcards</strong>.
                </p>
              </div>

              <div>
                <h2 className={styles.showcaseHeading}>
                  Cognitive science meets cited active recall.
                </h2>
                <p className={styles.showcaseSub}>
                  Upload PDFs, YouTube lectures, or handwritten notes once—every device stays synced across desktop and mobile.
                </p>
              </div>

              <div className={styles.featureGrid}>
                {SHOWCASE_TILES.map((tile) => (
                  <div key={tile.tag} className={styles.featureTile}>
                    <span
                      className={styles.featureTag}
                      style={{ color: tile.color, background: tile.bg }}
                    >
                      {tile.tag}
                    </span>
                    <div className={styles.featureTitle}>{tile.title}</div>
                    <p className={styles.featureBody}>{tile.body}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className={styles.trustStrip}>
              <span className={styles.trustItem}>
                <ShieldCheck size={15} color="#059669" aria-hidden="true" />
                Zero LLM training on your coursework
              </span>
              <span className={styles.trustItem}>
                <CheckCircle2 size={14} color="#7c3aed" aria-hidden="true" />
                Isolated per-user RAG namespaces
              </span>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
