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
  verifyBillingPaymentApi,
  getOrderStatusApi,
} from "../lib/settingsApi.js";
import { openRazorpayCheckout } from "../lib/razorpayCheckout.js";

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
  const [gstRatePercent, setGstRatePercent] = useState(18);
  const [razorpayMode, setRazorpayMode] = useState("test");
  const [paypalEnabled, setPaypalEnabled] = useState(false);

  const [payments, setPayments] = useState([]);
  const [pendingOrder, setPendingOrder] = useState(null);
  const [reconcilingOrderId, setReconcilingOrderId] = useState("");
  const [usdComingSoonModal, setUsdComingSoonModal] = useState(null);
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
      if (snap.payments) setPayments(snap.payments);
      if (snap.plans) {
        if (snap.plans.plans?.length) setPlans(snap.plans.plans);
        if (snap.plans.topupPacks?.length) setTopupPacks(snap.plans.topupPacks);
        if (snap.plans.featureCreditChart?.length) setFeatureChart(snap.plans.featureCreditChart);
        if (typeof snap.plans.gstRatePercent === "number") setGstRatePercent(snap.plans.gstRatePercent);
        if (snap.plans.razorpayMode) setRazorpayMode(snap.plans.razorpayMode);
        if (typeof snap.plans.paypalEnabled === "boolean") setPaypalEnabled(snap.plans.paypalEnabled);
      }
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

  const handleReconcileOrder = async (orderId) => {
    if (!orderId) return;
    setReconcilingOrderId(orderId);
    setBanner(null);
    try {
      const res = await getOrderStatusApi(orderId);
      if (!res.ok) {
        showBanner("error", res.message || "Could not check payment status.");
        return;
      }
      const receipt = res.data?.receipt;
      if (receipt?.status === "fulfilled") {
        setPendingOrder(null);
        showBanner(
          "success",
          `Payment verified (${receipt.receiptNumber}). Credits & plan are active!`
        );
        await loadLiveSettingsData();
      } else if (receipt?.status === "failed") {
        setPendingOrder(null);
        showBanner("error", `Payment failed: ${receipt.failureReason || "Transaction declined."}`);
        await loadLiveSettingsData();
      } else {
        showBanner(
          "success",
          `Order ${orderId} is still ${receipt?.status || "pending"}. If debited, check again in a moment.`
        );
      }
    } catch {
      showBanner("error", "Network error while checking payment status.");
    } finally {
      setReconcilingOrderId("");
    }
  };

  const handleCheckout = async ({ planId, packId }) => {
    const key = packId || planId;
    setBanner(null);

    if (store?.isTrialMode) {
      setCheckingOutId(key);
      try {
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
      } finally {
        setCheckingOutId("");
      }
      return;
    }

    // International USD -> Show "Coming Soon" modal until PayPal is enabled
    if (currency === "USD" && !paypalEnabled) {
      const targetItem = packId
        ? topupPacks.find((p) => p.id === packId)
        : plans.find((p) => p.id === planId);
      setUsdComingSoonModal({
        itemName: targetItem?.name || (packId ? "Credit Top-Up Pack" : "Paid Plan"),
        planId: planId || null,
        packId: packId || null,
      });
      return;
    }

    setCheckingOutId(key);
    try {
      const idempotencyKey = `stq_${user?.id || "u"}_${key}_${billingCycle}_${Date.now()}`;
      const payload = packId
        ? { packId, currency, country: country || "IN" }
        : {
            planId,
            billingCycle,
            currency,
            country: country || "IN",
            couponCode: couponValid ? "SCHOLAR20" : undefined,
          };

      const res = await createBillingOrderApi(payload, idempotencyKey);
      if (!res.ok) {
        if (res.code === "USD_COMING_SOON") {
          setUsdComingSoonModal({ itemName: key, planId: planId || null, packId: packId || null });
          return;
        }
        showBanner("error", res.message || "Could not create checkout order.");
        return;
      }

      const order = res.data;
      if (order?.provider === "paypal" && order?.approveUrl) {
        window.location.assign(order.approveUrl);
        return;
      }

      setPendingOrder(order);

      // Launch Razorpay Checkout modal for INR
      const outcome = await openRazorpayCheckout({ order, user });
      if (outcome.status === "dismissed") {
        showBanner(
          "error",
          `Checkout closed before payment completed. If funds were debited, click "Check Payment Status" for ${order.receiptNumber}.`
        );
        return;
      }
      if (outcome.status === "failed") {
        showBanner("error", outcome.error || "Payment failed. Please try again.");
        return;
      }

      const verifyRes = await verifyBillingPaymentApi({
        planId: order.planId || undefined,
        packId: order.packId || undefined,
        billingCycle: order.billingCycle || "monthly",
        razorpay_order_id: outcome.response.razorpay_order_id,
        razorpay_payment_id: outcome.response.razorpay_payment_id,
        razorpay_signature: outcome.response.razorpay_signature,
      });

      if (!verifyRes.ok) {
        showBanner(
          "error",
          verifyRes.message ||
            "Payment signature verification failed. Click Check Payment Status if debited."
        );
        return;
      }

      setPendingOrder(null);
      showBanner(
        "success",
        `Payment confirmed (${order.receiptNumber} · ${formatMoney(order.totalInr, "INR")} incl. ${
          order.gstRatePercent || 18
        }% GST). Credits & plan activated!`
      );
      await loadLiveSettingsData();
    } catch (err) {
      showBanner("error", err?.message || "Network error during checkout.");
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
    gstRatePercent,
    razorpayMode,
    paypalEnabled,
    payments,
    pendingOrder,
    reconcilingOrderId,
    usdComingSoonModal,
    setUsdComingSoonModal,
    checkingOutId,
    handleClaimReferral,
    handleCheckout,
    handleReconcileOrder,
  };
}
