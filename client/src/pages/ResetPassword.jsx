import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { apiFetch } from "../lib/api.js";
import PublicAuthChrome from "../components/layouts/PublicAuthChrome.jsx";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState("request");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleSendResetCode = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email, purpose: "reset_password" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || "Failed to send reset code");
      setStep("reset");
      setMessage("If that email exists, a 6-digit reset OTP was sent to your inbox.");
    } catch (err) {
      setError(err.message || "Request failed");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, otp: otp.trim(), newPassword }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || "Unable to reset password");
      setMessage("Password updated! Redirecting to login...");
      setTimeout(() => navigate("/login"), 1200);
    } catch (err) {
      setError(err.message || "Password reset failed");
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
        pillText="Account Recovery · 6-Digit Email OTP"
        titlePrefix="Reset your"
        titleAccent="studio password"
        switchPrompt={
          <>
            Remembered it?{" "}
            <Link to="/login" className="font-semibold text-[#7c3aed] hover:underline">
              Back to Login →
            </Link>
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={step === "request" ? handleSendResetCode : handleResetPassword}
        >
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
            <label htmlFor="reset-email" className="block text-xs font-semibold text-[#1c1926]">
              Your Email
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your account email"
              className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] px-3.5 py-2.5 text-sm text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
            />
          </div>

          {step === "reset" && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="reset-otp" className="block text-xs font-semibold text-[#1c1926]">
                  6-Digit OTP Code
                </label>
                <input
                  id="reset-otp"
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
              <div className="space-y-1.5">
                <label htmlFor="reset-password" className="block text-xs font-semibold text-[#1c1926]">
                  New Password (8+ chars)
                </label>
                <input
                  id="reset-password"
                  type="password"
                  minLength={8}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Create a strong new password"
                  className="w-full rounded-xl border border-[#e9e4d9] bg-[#fcfbf8] px-3.5 py-2.5 text-sm text-[#1c1926] focus:border-[#7c3aed] focus:bg-white focus:outline-none"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white font-semibold py-3 px-4 text-sm shadow-[0_3px_0_#5b21b6] active:translate-y-0.5 transition disabled:opacity-60"
          >
            {loading
              ? "Processing..."
              : step === "request"
              ? "Send Reset OTP"
              : "Update Password"}
          </button>
        </form>
      </PublicAuthChrome>
    </>
  );
}
