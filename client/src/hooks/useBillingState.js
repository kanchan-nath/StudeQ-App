import { useState, useEffect, useCallback } from "react";
import {
  DEFAULT_PLANS,
  DEFAULT_TOPUP_PACKS,
  DEFAULT_FEATURE_CHART,
  formatMoney,
} from "../lib/creditPricing.js";
import {
  fetchSettingsSnapshot,
  claimReferralCodeApi,
  createBillingOrderApi,
} from "../lib/settingsApi.js";

function getUtcCountdown(targetIso) {
  const now = new Date();
  let target = targetIso ? new Date(targetIso) : null;
  if (!target || Number.isNaN(target.getTime()) || target <= now) {
    target = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0)
    );
  }
  const diffSec = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  const s = String(diffSec % 60).padStart(2, "0");
  return `${h}h ${m}m ${s}s`;
}

export default function useBillingState({ user, store, setStore, country, showBanner, setBanner }) {
  const [creditBalance, setCreditBalance] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [ledgerFilter, setLedgerFilter] = useState("all");
  const [utcCountdown, setUtcCountdown] = useState(() => getUtcCountdown());

  const [referralData, setReferralData] = useState(null);
  const [claimCode, setClaimCode] = useState("");
  const [claimingCode, setClaimingCode] = useState(false);

  const [currency, setCurrency] = useState(user?.preferredCurrency || "INR");
  const [billingCycle, setBillingCycle] = useState("monthly");
  const [couponCode, setCouponCode] = useState("");
  const [plans, setPlans] = useState(DEFAULT_PLANS);
  const [topupPacks, setTopupPacks] = useState(DEFAULT_TOPUP_PACKS);
  const [featureChart, setFeatureChart] = useState(DEFAULT_FEATURE_CHART);
  const [checkingOutId, setCheckingOutId] = useState("");

  useEffect(() => {
    const id = setInterval(() => {
      setUtcCountdown(getUtcCountdown(creditBalance?.dailyResetsAt || store?.quota?.dailyResetsAt));
    }, 1000);
    return () => clearInterval(id);
  }, [creditBalance?.dailyResetsAt, store?.quota?.dailyResetsAt]);

  const loadLiveSettingsData = useCallback(async () => {
    if (store?.isTrialMode) return;
    try {
      const snap = await fetchSettingsSnapshot();
      if (snap.balance) {
        setCreditBalance(snap.balance);
        setStore((prev) => ({
          ...prev,
          quota: {
            ...prev.quota,
            planId: snap.balance.planId || prev.quota.planId,
            dailyRemaining: Number(snap.balance.dailyRemaining ?? prev.quota.dailyRemaining),
            dailyLimit: Number(snap.balance.dailyLimit ?? prev.quota.dailyLimit),
            dailyUsed: Number(snap.balance.dailyUsed ?? prev.quota.dailyUsed),
            bonusCredits: Number(snap.balance.bonusCredits ?? prev.quota.bonusCredits),
            totalCredits: Number(snap.balance.totalCredits ?? prev.quota.totalCredits),
            dailyResetsAt: snap.balance.dailyResetsAt || prev.quota.dailyResetsAt,
            buckets: snap.balance.buckets || prev.quota.buckets,
            referralCode: snap.balance.referralCode || prev.quota.referralCode,
          },
        }));
      }
      if (snap.transactions.length) setLedger(snap.transactions);
      if (snap.referral) setReferralData(snap.referral);
      if (snap.plans?.plans?.length) setPlans(snap.plans.plans);
      if (snap.plans?.topupPacks?.length) setTopupPacks(snap.plans.topupPacks);
      if (snap.plans?.featureCreditChart?.length) setFeatureChart(snap.plans.featureCreditChart);
    } catch {
      // Offline graceful defaults
    }
  }, [store?.isTrialMode, setStore]);

  useEffect(() => {
    loadLiveSettingsData();
  }, [loadLiveSettingsData]);

  const effDailyLimit = Number(creditBalance?.dailyLimit ?? store?.quota?.dailyLimit ?? 15);
  const effDailyRem = Number(creditBalance?.dailyRemaining ?? store?.quota?.dailyRemaining ?? 15);
  const effBonus = Number(creditBalance?.bonusCredits ?? store?.quota?.bonusCredits ?? 0);
  const effTotal = Number(
    creditBalance?.totalCredits ?? store?.quota?.totalCredits ?? effDailyRem + effBonus
  );
  const effBuckets = creditBalance?.buckets ||
    store?.quota?.buckets || {
      welcome: 0,
      referral: 0,
      planRollover: 0,
      planMonthly: 0,
      topup: 0,
    };
  const effPlanId = creditBalance?.planId || store?.quota?.planId || user?.planId || "free";
  const effReferralCode =
    referralData?.referralCode ||
    creditBalance?.referralCode ||
    store?.quota?.referralCode ||
    user?.referralCode ||
    "STQ-SCHOLAR";
  const baseOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = `${baseOrigin}/register?ref=${effReferralCode}`;
  const couponValid = couponCode.trim().toUpperCase() === "SCHOLAR20";

  const handleClaimReferral = async (e) => {
    e.preventDefault();
    if (!claimCode.trim()) return;
    setClaimingCode(true);
    setBanner(null);
    try {
      const res = await claimReferralCodeApi(claimCode.trim().toUpperCase());
      if (!res.ok) {
        showBanner("error", res.message || "Could not claim referral code.");
        return;
      }
      setClaimCode("");
      showBanner("success", res.message || "Referral claimed! +100 AI credits added.");
      await loadLiveSettingsData();
    } catch {
      showBanner("error", "Network error while claiming referral code.");
    } finally {
      setClaimingCode(false);
    }
  };

  const handleCheckout = async ({ planId, packId }) => {
    const key = packId || planId;
    setCheckingOutId(key);
    setBanner(null);
    try {
      if (store?.isTrialMode) {
        if (packId) {
          const pack = topupPacks.find((p) => p.id === packId);
          const added = pack?.credits || 300;
          setStore((prev) => ({
            ...prev,
            quota: {
              ...prev.quota,
              bonusCredits: (prev.quota.bonusCredits || 0) + added,
              totalCredits: (prev.quota.totalCredits || 0) + added,
            },
          }));
          showBanner("success", `${pack?.name || "Top-Up Pack"} activated (+${added} credits).`);
        } else {
          const newLimit = planId === "premium" ? 1800 : 600;
          setStore((prev) => ({
            ...prev,
            quota: {
              ...prev.quota,
              planId,
              dailyLimit: newLimit,
              dailyRemaining: newLimit,
              totalCredits: newLimit + (prev.quota.bonusCredits || 0),
            },
          }));
          showBanner("success", `${planId.toUpperCase()} plan activated in Trial Mode.`);
        }
        return;
      }

      const payload = packId
        ? { packId, currency, country: country || "IN" }
        : {
            planId,
            billingCycle,
            currency,
            country: country || "IN",
            couponCode: couponValid ? "SCHOLAR20" : undefined,
          };

      const res = await createBillingOrderApi(payload);
      if (!res.ok) {
        showBanner("error", res.message || "Could not create checkout order.");
        return;
      }
      const order = res.data;
      showBanner(
        "success",
        `Checkout order ${order?.orderId || "created"} (${formatMoney(
          currency === "USD" ? order?.totalUsd : order?.totalInr,
          currency
        )}) is ready.`
      );
    } catch {
      showBanner("error", "Network error during checkout.");
    } finally {
      setCheckingOutId("");
    }
  };

  return {
    effDailyLimit,
    effDailyRem,
    effBonus,
    effTotal,
    effBuckets,
    effPlanId,
    effReferralCode,
    shareUrl,
    ledger,
    ledgerFilter,
    setLedgerFilter,
    utcCountdown,
    referralData,
    claimCode,
    setClaimCode,
    claimingCode,
    currency,
    setCurrency,
    billingCycle,
    setBillingCycle,
    couponCode,
    setCouponCode,
    couponValid,
    plans,
    topupPacks,
    featureChart,
    checkingOutId,
    handleClaimReferral,
    handleCheckout,
  };
}
