import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { apiFetch } from "../lib/api.js";
import PublicAuthChrome from "../components/layouts/PublicAuthChrome.jsx";

export default function VerifyOtp() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(Boolean(searchParams.get("sent")));
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleRequestOtp = async (e) => {
    e?.preventDefault?.();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/request-otp", {
        method: "POST",
        body: JSON.stringify({ email, purpose: "verify_email" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || "Unable to send OTP");
      setSent(true);
      setMessage("6-digit verification OTP sent via email (expires in 10 minutes).");
    } catch (err) {
      setError(err.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, otp: otp.trim(), purpose: "verify_email" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || "OTP verification failed");
      setMessage("Email verified! Redirecting to login...");
      setTimeout(() => navigate("/login"), 1200);
    } catch (err) {
      setError(err.message || "Invalid OTP code");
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
        pillText="Email Security · 6-Digit Nodemailer OTP"
        titlePrefix="Verify your"
        titleAccent="email address"
        switchPrompt={
          <>
            Already verified?{" "}
            <Link to="/login" className="font-semibold text-[#7c3aed] hover:underline">
              Back to Login →
            </Link>
          </>
        }
      >
        <form className="space-y-4" onSubmit={sent ? handleVerifyOtp : handleRequestOtp}>
          {error && (
            <div role="alert" className="rounded-xl bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs font-medium text-[#991b1b]">
              {error}
            </div>
          )}
          {message && (
            <div className="rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] px-3.5 py-2.5 text-xs font-medium text-[#065f46]">
              {message}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="verify-email" className="block text-xs font-semibold text-[#1c1926]">
              Account Email
            </label>
            <input
              id="verify-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@university.edu"
              className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] px-3.5 py-2.5 text-sm text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
            />
          </div>

          {sent && (
            <div className="space-y-1.5">
              <label htmlFor="verify-otp" className="block text-xs font-semibold text-[#1c1926]">
                6-Digit Verification Code
              </label>
              <input
                id="verify-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] px-3.5 py-2.5 text-sm text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-semibold py-3 px-4 text-sm shadow-[0_3px_0_#5b21b6] active:translate-y-0.5 transition disabled:opacity-60"
          >
            {loading ? "Processing..." : sent ? "Verify OTP" : "Send Verification Code"}
          </button>

          {sent && (
            <button
              type="button"
              onClick={handleRequestOtp}
              disabled={loading}
              className="text-xs font-semibold text-[#7c3aed] hover:underline"
            >
              Resend 6-digit code
            </button>
          )}
        </form>
      </PublicAuthChrome>
    </>
  );
}
