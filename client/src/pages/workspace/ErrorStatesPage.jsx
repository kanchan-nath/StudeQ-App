import { useNavigate } from "react-router-dom";
import { AlertTriangle, WifiOff, RefreshCw, Sparkles, Lock, ArrowLeft } from "lucide-react";
import useWorkspace from "../../ContextApi/useWorkspace.js";

/**
 * 8C: Resilient Error, Rate-Limit Cooldown (429), OCR Recovery, and Offline Sync Console.
 */
export default function ErrorStatesPage() {
  const navigate = useNavigate();
  const {
    triggerSimulatedError,
    setPaywallState,
    synthesizeMaterial,
  } = useWorkspace();

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-code-mono text-[#d97706]">RESILIENCE &amp; STATE STUDIO</span>
          <h1 className="font-display-serif text-2xl md:text-3xl font-semibold text-[#1c1926]">
            Error Recovery, Loaders &amp; <span className="italic text-[#7c3aed]">Quota States</span>
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          className="px-3.5 py-2 rounded-xl bg-white border border-[#e9e4d9] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Dashboard
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="card-paper p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-600 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4" />
            429 AI Cooldown / OCR Recovery
          </div>
          <p className="text-xs text-[#686274]">
            Preview non-destructive error banner with queued offline retry when AI rate limits hit.
          </p>
          <button
            type="button"
            onClick={() =>
              triggerSimulatedError({
                code: 429,
                title: "High Synthesis Traffic (429 Cooldown)",
                message: "Your Organic Chemistry PDF upload is safely cached locally. Retry in a moment without losing data.",
              })
            }
            className="w-full py-2 px-3 rounded-xl bg-[#fffbeb] border border-[#f5d061] text-xs font-semibold text-[#1c1926] inline-flex items-center justify-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Simulate 429 Error Banner
          </button>
        </div>

        <div className="card-paper p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#1c1926] font-semibold text-sm">
            <WifiOff className="w-4 h-4 text-[#d97706]" />
            Offline Queue Cache
          </div>
          <p className="text-xs text-[#686274]">
            FSRS flashcard reviews remain playable offline and sync automatically on reconnect.
          </p>
          <button
            type="button"
            onClick={() =>
              triggerSimulatedError({
                code: "OFFLINE",
                title: "Offline Mode Active",
                message: "FSRS card grades are queued in localStorage and will sync automatically when network returns.",
              })
            }
            className="w-full py-2 px-3 rounded-xl bg-[#f3efe6] text-xs font-semibold text-[#1c1926]"
          >
            Simulate Offline Recovery
          </button>
        </div>

        <div className="card-paper p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#7c3aed] font-semibold text-sm">
            <Sparkles className="w-4 h-4" />
            8A Motion-Graphic Pipeline
          </div>
          <p className="text-xs text-[#686274]">
            Launch animated CSS orbital + 4-stage AI synthesis overlay on demand.
          </p>
          <button
            type="button"
            onClick={() =>
              synthesizeMaterial({
                sourceType: "PDF",
                title: "Organic Chem Ch.7 Extraction",
                rawText: "SN2 kinetic derivation and aprotic solvent table.",
              })
            }
            className="btn-violet w-full py-2 px-3 text-xs"
          >
            Preview 8A Motion Loader
          </button>
        </div>

        <div className="card-paper p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#5b21b6] font-semibold text-sm">
            <Lock className="w-4 h-4" />
            8B Quota Reached (402) Paywall
          </div>
          <p className="text-xs text-[#686274]">
            Test Razorpay checkout modal with INR/USD toggle and SCHOLAR20 coupon code.
          </p>
          <button
            type="button"
            onClick={() =>
              setPaywallState({
                open: true,
                reason: "Monthly free quota reached (5/5). Upgrade for unlimited syntheses.",
              })
            }
            className="w-full py-2 px-3 rounded-xl bg-[#efe9fd] text-[#5b21b6] text-xs font-semibold"
          >
            Preview 8B Paywall Sheet
          </button>
        </div>
      </div>
    </div>
  );
}
