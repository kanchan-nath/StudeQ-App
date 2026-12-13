import {
  Check,
  Clock,
  Sparkles,
  ArrowUpRight,
  Zap,
  Award,
} from "lucide-react";
import { formatMoney } from "../../lib/creditPricing.js";

export function CreditsLedgerPanel({
  effTotal,
  effDailyRem,
  effDailyLimit,
  effBonus,
  effBuckets,
  utcCountdown,
  ledger,
  ledgerFilter,
  setLedgerFilter,
  onOpenBilling,
}) {
  const filteredLedger =
    ledgerFilter === "all"
      ? ledger
      : ledgerFilter === "grants"
      ? ledger.filter((tx) => Number(tx.delta) > 0)
      : ledgerFilter === "usage"
      ? ledger.filter(
          (tx) => Number(tx.delta) < 0 && !String(tx.reason || "").includes("expired")
        )
      : ledger.filter((tx) => String(tx.reason || "").includes("expired"));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#686274]">Total Available Credits</p>
          <p className="text-3xl font-code-mono font-bold text-[#7c3aed]">{effTotal}</p>
          <p className="text-xs text-[#686274]">Spendable across all AI tools</p>
        </div>

        <div className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#686274]">Daily Free Pool</p>
            <span className="inline-flex items-center gap-1 text-[11px] font-code-mono text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
              <Clock className="w-3 h-3" /> {utcCountdown}
            </span>
          </div>
          <p className="text-3xl font-code-mono font-bold text-[#1c1926]">
            {effDailyRem}
            <span className="text-base font-normal text-[#686274]">/{effDailyLimit}</span>
          </p>
          <p className="text-xs text-[#686274]">Unused daily credits expire at 00:00 UTC</p>
        </div>

        <div className="bg-white border border-[#e9e4d9] rounded-2xl p-5 space-y-1.5">
          <p className="text-xs font-medium text-[#686274]">Bonus, Plan &amp; Top-Up Pool</p>
          <p className="text-3xl font-code-mono font-bold text-[#059669]">+{effBonus}</p>
          <p className="text-xs text-[#686274]">Welcome, Referral, Plan &amp; Top-Up grants</p>
        </div>
      </div>

      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#1c1926]">Expiring Credit Buckets</h2>
            <p className="text-xs text-[#686274]">
              Credits are automatically consumed in soonest-expiring order so you never waste balance.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBilling}
            className="text-xs font-semibold text-[#7c3aed] hover:underline inline-flex items-center gap-1"
          >
            Get Top-Up Pack <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: "1. Daily Free", val: effDailyRem, exp: "00:00 UTC" },
            { label: "2. Welcome Bonus", val: effBuckets.welcome || 0, exp: "14d expiry" },
            { label: "3. Referral Bonus", val: effBuckets.referral || 0, exp: "30d expiry" },
            {
              label: "4. Plan Credits",
              val: (effBuckets.planRollover || 0) + (effBuckets.planMonthly || 0),
              exp: "25% rollover",
            },
            { label: "5. Top-Up Packs", val: effBuckets.topup || 0, exp: "12m validity" },
          ].map((b) => (
            <div key={b.label} className="p-3 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9]">
              <p className="text-[11px] font-semibold text-[#1c1926]">{b.label}</p>
              <p className="text-lg font-code-mono font-bold text-[#7c3aed] mt-0.5">{b.val} cr</p>
              <p className="text-[10px] text-[#686274] mt-0.5">{b.exp}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#1c1926]">Credit Ledger &amp; Audit History</h2>
          <div className="flex items-center gap-1.5">
            {[
              { id: "all", label: "All" },
              { id: "grants", label: "Grants" },
              { id: "usage", label: "Usage" },
              { id: "expired", label: "Expired" },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLedgerFilter(f.id)}
                className={`px-3 py-1 rounded-lg text-xs font-medium ${
                  ledgerFilter === f.id
                    ? "bg-[#7c3aed] text-white"
                    : "bg-[#fbfaf6] text-[#3e3a47] border border-[#e9e4d9]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredLedger.length === 0 ? (
          <p className="text-sm text-[#686274] py-6 text-center bg-[#fbfaf6] rounded-xl border border-dashed border-[#e9e4d9]">
            No credit transactions recorded for this filter yet. Run any AI tool or claim a referral to see live ledger entries.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e9e4d9] text-[#686274]">
                  <th className="py-2.5 pr-4 font-semibold">Date</th>
                  <th className="py-2.5 pr-4 font-semibold">Action / Reason</th>
                  <th className="py-2.5 pr-4 font-semibold">Bucket</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Change</th>
                  <th className="py-2.5 font-semibold text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e9e4d9]/60">
                {filteredLedger.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 pr-4 font-code-mono text-[#686274] whitespace-nowrap">
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString() : "Today"}
                    </td>
                    <td className="py-2.5 pr-4 font-medium text-[#1c1926]">{tx.reason}</td>
                    <td className="py-2.5 pr-4">
                      <span className="px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-code-mono text-[10px]">
                        {tx.bucket}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right font-code-mono font-semibold ${
                        Number(tx.delta) >= 0 ? "text-[#059669]" : "text-[#dc2626]"
                      }`}
                    >
                      {Number(tx.delta) >= 0 ? `+${tx.delta}` : tx.delta} cr
                    </td>
                    <td className="py-2.5 text-right font-code-mono text-[#1c1926]">
                      {tx.balanceAfter !== null && tx.balanceAfter !== undefined
                        ? `${tx.balanceAfter} cr`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function BillingPlansPanel({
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
  effPlanId,
  checkingOutId,
  onCheckout,
}) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#686274]">Currency:</span>
          <div className="inline-flex rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] p-1">
            {["INR", "USD"].map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setCurrency(curr)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  currency === curr ? "bg-[#7c3aed] text-white" : "text-[#3e3a47]"
                }`}
              >
                {curr === "INR" ? "INR (₹)" : "USD ($)"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[#686274]">Billing Cycle:</span>
          <div className="inline-flex rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] p-1">
            {[
              { id: "monthly", label: "Monthly" },
              { id: "yearly", label: "Yearly (Save 33%)" },
            ].map((cyc) => (
              <button
                key={cyc.id}
                type="button"
                onClick={() => setBillingCycle(cyc.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  billingCycle === cyc.id ? "bg-[#7c3aed] text-white" : "text-[#3e3a47]"
                }`}
              >
                {cyc.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-[#3e3a47]">
          <Sparkles className="w-4 h-4 text-[#7c3aed]" />
          <span>Student Promo Code:</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Try SCHOLAR20"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[#e9e4d9] bg-[#fbfaf6] text-xs font-code-mono"
          />
          {couponValid && (
            <span className="text-xs font-semibold text-[#059669]">20% OFF Applied</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((plan) => {
          const basePrice =
            currency === "USD"
              ? billingCycle === "yearly"
                ? plan.yearlyUsd
                : plan.monthlyUsd
              : billingCycle === "yearly"
              ? plan.yearlyInr
              : plan.monthlyInr;
          const finalPrice = couponValid && basePrice > 0 ? basePrice * 0.8 : basePrice;
          const isCurrent = effPlanId === plan.id;

          return (
            <div
              key={plan.id}
              className={`rounded-2xl p-5 flex flex-col justify-between border ${
                plan.popular
                  ? "bg-white border-[#7c3aed] shadow-[0_4px_20px_rgba(124,58,237,0.1)]"
                  : "bg-white border-[#e9e4d9]"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#1c1926]">{plan.name}</h3>
                  {plan.popular && (
                    <span className="text-[10px] font-code-mono uppercase px-2 py-0.5 rounded-full bg-[#efe9fd] text-[#5b21b6] font-semibold">
                      Most Popular
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#686274]">{plan.tagline}</p>

                <div className="pt-1">
                  <span className="text-3xl font-display font-bold text-[#1c1926]">
                    {formatMoney(finalPrice, currency)}
                  </span>
                  {basePrice > 0 && (
                    <span className="text-xs text-[#686274]">
                      /{billingCycle === "yearly" ? "year" : "month"}
                    </span>
                  )}
                  <p className="text-xs font-code-mono font-semibold text-[#7c3aed] mt-1">
                    {plan.monthlyCredits > 0
                      ? `${plan.monthlyCredits.toLocaleString()} AI credits / month`
                      : `${plan.dailyCredits || 15} daily credits + 50 welcome`}
                  </p>
                </div>

                <ul className="space-y-2 pt-2 border-t border-[#e9e4d9]">
                  {(plan.features || []).map((f) => (
                    <li key={f} className="flex items-start gap-2 text-xs text-[#3e3a47]">
                      <Check className="w-3.5 h-3.5 text-[#059669] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-5">
                {isCurrent ? (
                  <span className="block w-full text-center py-2.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-xs font-semibold text-[#686274]">
                    Current Active Plan
                  </span>
                ) : plan.id === "free" ? (
                  <span className="block w-full text-center py-2.5 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] text-xs font-semibold text-[#686274]">
                    Included Free
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={checkingOutId === plan.id}
                    onClick={() => onCheckout({ planId: plan.id })}
                    className="btn-violet w-full py-2.5 text-xs font-semibold"
                  >
                    {checkingOutId === plan.id ? "Creating Order..." : `Upgrade to ${plan.name}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-[#7c3aed]" />
          <h2 className="text-base font-bold text-[#1c1926]">One-Time Top-Up Credit Packs</h2>
        </div>
        <p className="text-xs text-[#686274]">
          Need extra credits for finals week without a recurring subscription? Top-Up packs work on Free, Pro, and Scholar plans and stay valid for 12 months.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {topupPacks.map((pack) => {
            const price = currency === "USD" ? pack.priceUsd : pack.priceInr;
            return (
              <div
                key={pack.id}
                className="p-4 rounded-xl bg-[#fbfaf6] border border-[#e9e4d9] flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-[#1c1926]">{pack.name}</p>
                    {pack.badge && (
                      <span className="text-[10px] font-code-mono px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#059669] font-semibold">
                        {pack.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-code-mono font-semibold text-[#7c3aed]">
                    +{pack.credits.toLocaleString()} AI Credits · 12-month validity
                  </p>
                  <p className="text-xs text-[#686274]">{pack.tagline}</p>
                </div>

                <button
                  type="button"
                  disabled={checkingOutId === pack.id}
                  onClick={() => onCheckout({ packId: pack.id })}
                  className="btn-violet px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {checkingOutId === pack.id ? "..." : `Buy ${formatMoney(price, currency)}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-[#e9e4d9] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-[#7c3aed]" />
          <h2 className="text-base font-bold text-[#1c1926]">Feature-to-Credit Cost Chart</h2>
        </div>
        <p className="text-xs text-[#686274]">
          Transparent credit pricing for every AI and manual feature across StudeQ. Failed AI generations are automatically refunded to your exact bucket.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#e9e4d9] text-[#686274]">
                <th className="py-2.5 pr-4 font-semibold">Category</th>
                <th className="py-2.5 pr-4 font-semibold">Feature / Action</th>
                <th className="py-2.5 font-semibold text-right">Credit Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e9e4d9]/60">
              {featureChart.map((row, idx) => (
                <tr key={`${row.feature}-${idx}`}>
                  <td className="py-2.5 pr-4 font-code-mono text-[11px] text-[#686274] whitespace-nowrap">
                    {row.category}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-[#1c1926]">{row.feature}</td>
                  <td className="py-2.5 text-right font-code-mono font-semibold whitespace-nowrap">
                    {row.cost === 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#059669]">
                        FREE (0 cr)
                      </span>
                    ) : (
                      <span className="text-[#7c3aed]">{row.cost} cr</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
