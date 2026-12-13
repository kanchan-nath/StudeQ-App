import { useState, useEffect } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowRight, BookOpen, Eye, EyeOff, Gift, Lock, Mail, User } from "lucide-react";
import { apiFetch } from "../lib/api.js";
import { landingHref } from "../lib/siteUrls.js";
import { signInWithFirebaseProvider } from "../lib/firebase.js";
import { connectSocket } from "../lib/socket.js";
import useUser from "../ContextApi/useUser.js";
import PublicAuthChrome from "../components/layouts/PublicAuthChrome.jsx";

const REF_STORAGE_KEY = "studeq_ref_code";

export default function Register() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setUser } = useUser();
  const [showPassword, setShowPassword] = useState(false);

  const initialRef = (() => {
    const fromUrl = searchParams.get("ref") || searchParams.get("referralCode") || "";
    if (fromUrl.trim()) {
      const normalized = fromUrl.trim().toUpperCase();
      try {
        localStorage.setItem(REF_STORAGE_KEY, normalized);
      } catch {
        // ignore storage errors
      }
      return normalized;
    }
    try {
      return localStorage.getItem(REF_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  })();

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    grade: "",
    referralCode: initialRef,
  });
  const [referrerInfo, setReferrerInfo] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const code = formData.referralCode.trim().toUpperCase();
    if (code.length < 4) {
      setReferrerInfo(null);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/billing/referral/validate/${encodeURIComponent(code)}`);
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        if (active && json?.data?.valid) {
          setReferrerInfo(json.data);
          try {
            localStorage.setItem(REF_STORAGE_KEY, code);
          } catch {
            // ignore
          }
        } else if (active) {
          setReferrerInfo(null);
        }
      } catch {
        if (active) setReferrerInfo(null);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [formData.referralCode]);

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const clearStoredRef = () => {
    try {
      localStorage.removeItem(REF_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleSocialSignUp = async (providerName) => {
    setError("");
    setLoading(true);
    try {
      const data = await signInWithFirebaseProvider(providerName, {
        referralCode: formData.referralCode?.trim().toUpperCase() || "",
      });
      clearStoredRef();
      setUser(data?.user ?? data);
      connectSocket();
      navigate("/dashboard");
    } catch (err) {
      setError(err?.message || `${providerName} signup failed`);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          ...formData,
          ...(formData.referralCode?.trim()
            ? { referralCode: formData.referralCode.trim().toUpperCase() }
            : {}),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return setError(data.message || "Registration failed");
      }
      clearStoredRef();
      await apiFetch("/api/auth/request-otp", {
        method: "POST",
        body: JSON.stringify({ email: formData.email, purpose: "verify_email" }),
      }).catch(() => null);

      navigate(`/verify-email?email=${encodeURIComponent(formData.email)}&sent=1`);
    } catch {
      setError("Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <PublicAuthChrome
        pillText="Start Free · 15 Daily Credits + 50 Welcome Bonus"
        titlePrefix="Create your"
        titleAccent="scholar account"
        switchPrompt={
          <>
            Already have an account?{" "}
            <Link to="/login" className="font-semibold text-[#7c3aed] hover:underline">
              Log in →
            </Link>
          </>
        }
      >
        {referrerInfo?.valid && (
          <div
            data-testid="referral-welcome-banner"
            className="rounded-2xl bg-[#efe9fd] border border-[#d9ccf8] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#5b21b6]"
          >
            <Gift className="w-4 h-4 shrink-0 text-[#7c3aed]" />
            <span>
              Invited by <strong>{referrerInfo.referrerFirstName}</strong> —{" "}
              <strong>+{referrerInfo.rewardCredits || 100} bonus credits</strong> unlock for both of you after
              verification &amp; your 1st AI action!
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => handleSocialSignUp("google")}
            style={{ border: "1px solid #d9d2c2" }}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold !text-[#1c1926] hover:!bg-[#efe9fd] transition disabled:opacity-60"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Continue with Google
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleSocialSignUp("github")}
            style={{ border: "1px solid #d9d2c2" }}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold !text-[#1c1926] hover:!bg-[#efe9fd] transition disabled:opacity-60"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.08 11.08 0 0 1 5.8 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.07.78 2.15v3.19c0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
            </svg>
            Continue with GitHub
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-[#686274]">
          <span className="h-px flex-1 bg-[#e9e4d9]" />
          <span>or register with email</span>
          <span className="h-px flex-1 bg-[#e9e4d9]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div role="alert" className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs font-medium text-[#991b1b]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="name" className="block text-xs font-semibold text-[#1c1926]">
                Full Name
              </label>
              <div className="relative flex items-center">
                <User className="w-4 h-4 text-[#686274] absolute left-3 pointer-events-none" />
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Kanchan Nath"
                  className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] pl-9 pr-3 py-2 text-sm text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="grade" className="block text-xs font-semibold text-[#1c1926]">
                Academic Level
              </label>
              <div className="relative flex items-center">
                <BookOpen className="w-4 h-4 text-[#686274] absolute left-3 pointer-events-none" />
                <input
                  id="grade"
                  name="grade"
                  type="text"
                  value={formData.grade}
                  onChange={handleChange}
                  placeholder="STEM / Med / UG"
                  className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] pl-9 pr-3 py-2 text-sm text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="email" className="block text-xs font-semibold text-[#1c1926]">
                University or Personal Email
              </label>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-[#ecfdf5] text-[#059669] px-2 py-0.5 text-[11px] font-semibold">
                +50 Welcome Credits
              </span>
            </div>
            <div className="relative flex items-center">
              <Mail className="w-4 h-4 text-[#686274] absolute left-3 pointer-events-none" />
              <input
                id="email"
                name="email"
                type="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="you@university.edu"
                className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] pl-9 pr-3 py-2 text-sm text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="text-xs font-semibold text-[#1c1926]">
                Password
              </label>
              <span className="text-[11px] text-[#686274]">Use 8+ chars</span>
            </div>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-[#686274] absolute left-3 pointer-events-none" />
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={formData.password}
                onChange={handleChange}
                placeholder="Create a strong password"
                className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] pl-9 pr-10 py-2 text-sm text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 p-1 text-[#686274]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="referralCode" className="text-xs font-semibold text-[#1c1926]">
                Referral Code (Optional)
              </label>
              <span className="rounded-full bg-[#ecfdf5] text-[#059669] px-2 py-0.5 text-[11px] font-semibold">
                +100 Bonus Credits Each
              </span>
            </div>
            <input
              id="referralCode"
              name="referralCode"
              type="text"
              value={formData.referralCode}
              onChange={handleChange}
              placeholder="STQ-XXXXXX"
              className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] px-3 py-2 text-sm uppercase text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-semibold py-3 px-4 text-sm shadow-[0_3px_0_#5b21b6] active:translate-y-0.5 transition disabled:opacity-60"
          >
            <span>{loading ? "Creating account..." : "Create Free Account"}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>

        <div className="pt-3 border-t border-[#e9e4d9] flex flex-wrap items-center justify-between gap-2 text-xs text-[#686274]">
          <Link to="/verify-email" className="font-semibold !text-[#7c3aed] hover:underline">
            Verify email with 6-digit OTP
          </Link>
          <span>
            <a href={landingHref("/terms/")} className="underline">Terms</a> &amp;{" "}
            <a href={landingHref("/privacy-policy/")} className="underline">Privacy</a>
          </span>
        </div>
      </PublicAuthChrome>
    </>
  );
}
